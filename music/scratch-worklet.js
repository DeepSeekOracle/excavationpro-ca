/* Excavationpro Studio — Real-Time Scratch Turntable AudioWorklet
   Supports true forward & reverse varispeed scratching, slipmat inertia physics,
   Hermite interpolation, de-clicked hot cues, brake, backspin, and beat-synced loop rolls. */
class EPScratchProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.left = new Float32Array(0);
    this.right = new Float32Array(0);
    this.bufRate = sampleRate;
    this.length = 0;
    this.pos = 0;
    this.vel = 0;
    this.targetVel = 0;
    this.playing = false;
    this.pitchRate = 1.0;
    this.handDown = false;
    this.handVel = 0;
    this.brakeActive = false;
    this.backspinActive = false;
    this.loop = true;
    this.loopRoll = { active: false, start: 0, end: 0 };
    this.fadeSamples = 0;
    this.fadeTotal = Math.max(32, Math.round(sampleRate * 0.004));
    this.oldPos = 0;
    this.telemetryCount = 0;
    this.telemetryEvery = Math.max(128, Math.round(sampleRate / 60));

    this.port.onmessage = (event) => this.handleMessage(event.data || {});
  }

  handleMessage(msg) {
    switch (msg.type) {
      case 'load': {
        this.left = msg.left instanceof Float32Array ? msg.left : new Float32Array(0);
        this.right = msg.right instanceof Float32Array ? msg.right : this.left;
        this.bufRate = msg.sampleRate || sampleRate;
        this.length = Math.min(this.left.length, this.right.length);
        this.pos = 0;
        this.vel = 0;
        this.handDown = false;
        this.handVel = 0;
        this.brakeActive = false;
        this.backspinActive = false;
        this.loopRoll.active = false;
        this.sendTelemetry(true);
        break;
      }
      case 'play': {
        this.playing = true;
        this.brakeActive = false;
        this.backspinActive = false;
        break;
      }
      case 'stop': {
        this.playing = false;
        this.brakeActive = false;
        this.backspinActive = false;
        break;
      }
      case 'brake': {
        this.brakeActive = true;
        this.playing = false;
        this.backspinActive = false;
        break;
      }
      case 'backspin': {
        this.backspinActive = true;
        this.brakeActive = false;
        this.vel = -(Number.isFinite(msg.velocity) ? Math.abs(msg.velocity) : 5.2);
        break;
      }
      case 'pitch': {
        this.pitchRate = Math.max(0.25, Math.min(2.5, Number(msg.rate) || 1.0));
        break;
      }
      case 'hand': {
        this.handDown = !!msg.down;
        if (this.handDown) {
          this.brakeActive = false;
          this.backspinActive = false;
          if (Number.isFinite(msg.vel)) this.handVel = Math.max(-12, Math.min(12, msg.vel));
          if (Number.isFinite(msg.pos) && this.length > 0) {
            this.oldPos = this.pos;
            this.pos = this.wrapPos(msg.pos * this.bufRate);
            this.fadeSamples = Math.min(64, this.fadeTotal);
          }
        } else {
          this.handVel = 0;
        }
        break;
      }
      case 'cue': {
        if (this.length > 0) {
          this.oldPos = this.pos;
          this.pos = this.wrapPos((Number(msg.seconds) || 0) * this.bufRate);
          this.fadeSamples = this.fadeTotal;
          this.brakeActive = false;
          this.backspinActive = false;
          if (msg.play) this.playing = true;
          this.sendTelemetry(true);
        }
        break;
      }
      case 'loopRoll': {
        if (msg.active && this.length > 0) {
          const start = Math.max(0, Math.min(this.length - 64, Math.floor((Number(msg.start) || 0) * this.bufRate)));
          const len = Math.max(256, Math.floor((Number(msg.length) || 0.25) * this.bufRate));
          this.loopRoll.active = true;
          this.loopRoll.start = start;
          this.loopRoll.end = Math.min(this.length, start + len);
          if (this.loopRoll.end - this.loopRoll.start < 128) this.loopRoll.active = false;
        } else {
          this.loopRoll.active = false;
        }
        break;
      }
      case 'loop': {
        this.loop = !!msg.enabled;
        break;
      }
      default:
        break;
    }
  }

  wrapPos(p) {
    if (this.length <= 0) return 0;
    if (this.loopRoll.active) {
      const span = this.loopRoll.end - this.loopRoll.start;
      if (span > 0) {
        let r = (p - this.loopRoll.start) % span;
        if (r < 0) r += span;
        return this.loopRoll.start + r;
      }
    }
    if (this.loop) {
      let r = p % this.length;
      if (r < 0) r += this.length;
      return r;
    }
    return Math.max(0, Math.min(this.length - 1, p));
  }

  sampleHermite(chData, p) {
    const len = this.length;
    if (len < 4) return len > 0 ? chData[Math.max(0, Math.min(len - 1, p | 0))] : 0;
    const i1 = Math.floor(p);
    const frac = p - i1;
    const idx = (k) => {
      if (this.loop || this.loopRoll.active) {
        const m = k % len;
        return m < 0 ? m + len : m;
      }
      return Math.max(0, Math.min(len - 1, k));
    };
    const y0 = chData[idx(i1 - 1)];
    const y1 = chData[idx(i1)];
    const y2 = chData[idx(i1 + 1)];
    const y3 = chData[idx(i1 + 2)];
    const c0 = y1;
    const c1 = 0.5 * (y2 - y0);
    const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
    const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * frac + c2) * frac + c1) * frac + c0;
  }

  sendTelemetry(force) {
    if (!force && this.telemetryCount < this.telemetryEvery) return;
    this.telemetryCount = 0;
    const rate = this.bufRate || sampleRate;
    this.port.postMessage({
      type: 'state',
      pos: this.length > 0 ? this.pos / rate : 0,
      duration: this.length > 0 ? this.length / rate : 0,
      vel: this.vel,
      playing: this.playing,
      handDown: this.handDown
    });
  }

  process(inputs, outputs) {
    const output = outputs[0];
    if (!output || !output.length) return true;
    const outL = output[0];
    const outR = output[1] || outL;
    const frames = outL.length;

    if (this.length <= 0) {
      outL.fill(0);
      if (outR !== outL) outR.fill(0);
      return true;
    }

    const rateScale = this.bufRate / sampleRate;
    for (let i = 0; i < frames; i += 1) {
      if (this.handDown) {
        // Direct hand-on-vinyl tracking: snappy velocity response with light smoothing.
        this.vel += (this.handVel - this.vel) * 0.22;
      } else if (this.backspinActive) {
        this.vel *= 0.99991;
        if (Math.abs(this.vel) < 0.08) {
          this.backspinActive = false;
          this.vel = 0;
        }
      } else if (this.brakeActive) {
        this.vel *= 0.99982;
        if (Math.abs(this.vel) < 0.01) {
          this.brakeActive = false;
          this.vel = 0;
        }
      } else {
        const target = this.playing ? this.pitchRate : 0;
        const coeff = this.playing ? 0.0028 : 0.0045;
        this.vel += (target - this.vel) * coeff;
        if (!this.playing && Math.abs(this.vel) < 0.0008) this.vel = 0;
      }

      let sL = 0;
      let sR = 0;
      if (Math.abs(this.vel) > 0.0005 || this.fadeSamples > 0) {
        sL = this.sampleHermite(this.left, this.pos);
        sR = this.sampleHermite(this.right, this.pos);
        if (this.fadeSamples > 0) {
          const alpha = 1 - (this.fadeSamples / this.fadeTotal);
          const oL = this.sampleHermite(this.left, this.oldPos);
          const oR = this.sampleHermite(this.right, this.oldPos);
          sL = oL * (1 - alpha) + sL * alpha;
          sR = oR * (1 - alpha) + sR * alpha;
          this.fadeSamples -= 1;
        }
      }
      outL[i] = sL;
      if (outR !== outL) outR[i] = sR;

      this.pos += this.vel * rateScale;
      if (this.loopRoll.active) {
        if (this.pos >= this.loopRoll.end) this.pos = this.loopRoll.start + (this.pos - this.loopRoll.end);
        else if (this.pos < this.loopRoll.start) this.pos = this.loopRoll.end - (this.loopRoll.start - this.pos);
      } else if (this.loop) {
        if (this.pos >= this.length) this.pos -= this.length;
        else if (this.pos < 0) this.pos += this.length;
      } else if (this.pos >= this.length - 1 || this.pos < 0) {
        this.pos = Math.max(0, Math.min(this.length - 1, this.pos));
        this.vel = 0;
        this.playing = false;
      }
    }

    this.telemetryCount += frames;
    this.sendTelemetry(false);
    return true;
  }
}

registerProcessor('ep-scratch-processor', EPScratchProcessor);
