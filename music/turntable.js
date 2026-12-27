/* Excavationpro Studio — Interactive Scratch Turntable & Battle DJ Mixer
   Zero network dependencies. Connects to Studio Web Audio context via window.EPStudioTurntable.init(api). */
(function () {
  'use strict';

  const SAMPLE_DEFS = [
    { id: 'fresh', label: 'Ahh / Fresh', detail: 'Classic formant scratch vocal cut' },
    { id: 'horn', label: 'Horn Stab', detail: 'Warm brass stab + vinyl dust' },
    { id: 'laser808', label: '808 + Laser', detail: 'Sub drop & resonant zap sweep' },
    { id: 'break', label: 'Funk Break', detail: 'BPM-synced crisp breakbeat loop' },
    { id: 'acid303', label: 'Acid 303', detail: 'Squelchy resonant bassline riff' }
  ];

  const PITCH_RANGES = [0.08, 0.16, 0.5];

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function formatTime(s) {
    const t = Math.max(0, Number.isFinite(s) ? s : 0);
    const m = Math.floor(t / 60);
    const sec = Math.floor(t % 60);
    const tenth = Math.floor((t - Math.floor(t)) * 10);
    return `${m}:${String(sec).padStart(2, '0')}.${tenth}`;
  }

  function computeWavePeaks(buffer, buckets) {
    const len = buffer.length;
    const min = new Float32Array(buckets);
    const max = new Float32Array(buckets);
    const left = buffer.getChannelData(0);
    const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
    const step = Math.max(1, len / buckets);
    for (let i = 0; i < buckets; i += 1) {
      const a = Math.floor(i * step);
      const b = Math.min(len, Math.ceil((i + 1) * step));
      let lo = 0;
      let hi = 0;
      for (let j = a; j < b; j += 1) {
        const v = (left[j] + right[j]) * 0.5;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      min[i] = lo;
      max[i] = hi;
    }
    return { min, max };
  }

  async function synthBattleSample(id, sampleRate, bpm) {
    const rate = sampleRate || 48000;
    const beat = 60 / clamp(bpm || 96, 50, 200);
    const dur = id === 'break' || id === 'acid303' ? beat * 4 : (id === 'fresh' ? 1.8 : 1.4);
    const off = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * rate)), rate);

    const addCrackle = (dest, level) => {
      const len = off.length;
      const buf = off.createBuffer(2, len, rate);
      for (let ch = 0; ch < 2; ch += 1) {
        const d = buf.getChannelData(ch);
        let seed = 0x517cc1b7 ^ (ch * 0x9e3779b9);
        for (let i = 0; i < len; i += 1) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const r = seed / 4294967296;
          d[i] = (r > 0.9985 ? (r - 0.9985) * 400 : 0) + (r - 0.5) * 0.015;
        }
      }
      const src = off.createBufferSource();
      src.buffer = buf;
      const g = off.createGain();
      g.gain.value = level;
      src.connect(g);
      g.connect(dest);
      src.start(0);
    };

    if (id === 'fresh') {
      // Classic formant-filtered "Ahh... Fresh!" dual vocal scratch hit.
      const makeAhh = (start, len, baseFreq, f1, f2) => {
        const osc1 = off.createOscillator();
        const osc2 = off.createOscillator();
        osc1.type = 'sawtooth';
        osc2.type = 'sawtooth';
        osc1.frequency.setValueAtTime(baseFreq, start);
        osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, start + len);
        osc2.frequency.setValueAtTime(baseFreq * 1.006, start);
        osc2.frequency.exponentialRampToValueAtTime(baseFreq * 0.925, start + len);
        const bp1 = off.createBiquadFilter();
        bp1.type = 'bandpass';
        bp1.frequency.setValueAtTime(f1, start);
        bp1.frequency.linearRampToValueAtTime(f1 * 0.85, start + len);
        bp1.Q.value = 6.5;
        const bp2 = off.createBiquadFilter();
        bp2.type = 'bandpass';
        bp2.frequency.setValueAtTime(f2, start);
        bp2.Q.value = 7.5;
        const env = off.createGain();
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(0.85, start + 0.018);
        env.gain.setValueAtTime(0.72, start + len * 0.72);
        env.gain.exponentialRampToValueAtTime(0.0001, start + len);
        osc1.connect(bp1);
        osc2.connect(bp1);
        osc1.connect(bp2);
        osc2.connect(bp2);
        bp1.connect(env);
        bp2.connect(env);
        env.connect(off.destination);
        osc1.start(start);
        osc2.start(start);
        osc1.stop(start + len + 0.02);
        osc2.stop(start + len + 0.02);
      };
      makeAhh(0.04, 0.72, 165, 760, 1280);
      makeAhh(0.92, 0.24, 240, 1850, 2900);
      // Add crisp "sh" burst for the "Fresh" consonant.
      const nBuf = off.createBuffer(1, Math.ceil(rate * 0.14), rate);
      const nd = nBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i += 1) nd[i] = Math.random() * 2 - 1;
      const nSrc = off.createBufferSource();
      nSrc.buffer = nBuf;
      const hp = off.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 4200;
      hp.Q.value = 1.6;
      const nG = off.createGain();
      nG.gain.setValueAtTime(0.0001, 0.86);
      nG.gain.linearRampToValueAtTime(0.45, 0.89);
      nG.gain.exponentialRampToValueAtTime(0.0001, 1.0);
      nSrc.connect(hp);
      hp.connect(nG);
      nG.connect(off.destination);
      nSrc.start(0.86);
      addCrackle(off.destination, 0.16);
    } else if (id === 'horn') {
      const freqs = [220, 277.18, 329.63, 440, 554.37];
      const master = off.createGain();
      master.gain.setValueAtTime(0.0001, 0.02);
      master.gain.linearRampToValueAtTime(0.32, 0.045);
      master.gain.setValueAtTime(0.28, 0.42);
      master.gain.exponentialRampToValueAtTime(0.0001, 1.18);
      const lp = off.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, 0.02);
      lp.frequency.exponentialRampToValueAtTime(650, 1.15);
      lp.Q.value = 2.8;
      master.connect(lp);
      lp.connect(off.destination);
      freqs.forEach((f, idx) => {
        const osc = off.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f * (1 + (idx - 2) * 0.003);
        const pan = off.createStereoPanner();
        pan.pan.value = (idx - 2) * 0.25;
        osc.connect(pan);
        pan.connect(master);
        osc.start(0.02);
        osc.stop(1.22);
      });
      addCrackle(off.destination, 0.2);
    } else if (id === 'laser808') {
      const kick = off.createOscillator();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(160, 0.02);
      kick.frequency.exponentialRampToValueAtTime(42, 0.16);
      kick.frequency.exponentialRampToValueAtTime(34, 0.9);
      const kEnv = off.createGain();
      kEnv.gain.setValueAtTime(0.0001, 0.02);
      kEnv.gain.linearRampToValueAtTime(0.95, 0.026);
      kEnv.gain.exponentialRampToValueAtTime(0.0001, 1.0);
      kick.connect(kEnv);
      kEnv.connect(off.destination);
      kick.start(0.02);
      kick.stop(1.05);
      const zap = off.createOscillator();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(1950, 0.56);
      zap.frequency.exponentialRampToValueAtTime(140, 1.02);
      const zLp = off.createBiquadFilter();
      zLp.type = 'lowpass';
      zLp.frequency.setValueAtTime(5200, 0.56);
      zLp.frequency.exponentialRampToValueAtTime(420, 1.02);
      zLp.Q.value = 10;
      const zEnv = off.createGain();
      zEnv.gain.setValueAtTime(0.0001, 0.56);
      zEnv.gain.linearRampToValueAtTime(0.42, 0.575);
      zEnv.gain.exponentialRampToValueAtTime(0.0001, 1.06);
      zap.connect(zLp);
      zLp.connect(zEnv);
      zEnv.connect(off.destination);
      zap.start(0.56);
      zap.stop(1.08);
    } else if (id === 'break') {
      const nBuf = off.createBuffer(1, Math.ceil(rate * 0.25), rate);
      const nd = nBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i += 1) nd[i] = Math.random() * 2 - 1;
      const step = beat / 4;
      const kickSteps = [0, 3, 6, 10];
      const snareSteps = [4, 12, 14];
      for (let s = 0; s < 16; s += 1) {
        const t = s * step;
        if (kickSteps.includes(s)) {
          const o = off.createOscillator();
          o.frequency.setValueAtTime(148, t);
          o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
          const g = off.createGain();
          g.gain.setValueAtTime(0.95, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
          o.connect(g);
          g.connect(off.destination);
          o.start(t);
          o.stop(t + 0.2);
        }
        if (snareSteps.includes(s)) {
          const src = off.createBufferSource();
          src.buffer = nBuf;
          const bp = off.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1850;
          bp.Q.value = 0.9;
          const g = off.createGain();
          g.gain.setValueAtTime(s === 14 ? 0.35 : 0.65, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
          src.connect(bp);
          bp.connect(g);
          g.connect(off.destination);
          src.start(t);
        }
        const hSrc = off.createBufferSource();
        hSrc.buffer = nBuf;
        const hp = off.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 7200;
        const hg = off.createGain();
        hg.gain.setValueAtTime(s % 2 === 0 ? 0.2 : 0.1, t);
        hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        hSrc.connect(hp);
        hp.connect(hg);
        hg.connect(off.destination);
        hSrc.start(t);
      }
      addCrackle(off.destination, 0.12);
    } else {
      // Acid 303 riff.
      const step = beat / 4;
      const notes = [36, 36, 48, 36, 43, 36, 39, 41, 36, 48, 43, 39, 41, 36, 46, 43];
      for (let i = 0; i < notes.length; i += 1) {
        const t = i * step;
        const f = 440 * Math.pow(2, (notes[i] - 69) / 12);
        const o = off.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        const lp = off.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 11.5;
        lp.frequency.setValueAtTime(2200, t);
        lp.frequency.exponentialRampToValueAtTime(240, t + step * 0.85);
        const g = off.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.45, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + step * 0.9);
        o.connect(lp);
        lp.connect(g);
        g.connect(off.destination);
        o.start(t);
        o.stop(t + step);
      }
    }

    return off.startRendering();
  }

  function createFallbackScratchNode(ctx, onState) {
    const node = ctx.createScriptProcessor(1024, 0, 2);
    const st = {
      left: new Float32Array(0),
      right: new Float32Array(0),
      bufRate: ctx.sampleRate,
      length: 0,
      pos: 0,
      vel: 0,
      playing: false,
      pitchRate: 1,
      handDown: false,
      handVel: 0,
      brakeActive: false,
      backspinActive: false,
      loop: true,
      loopRoll: { active: false, start: 0, end: 0 }
    };
    const read = (arr, p) => {
      if (!st.length) return 0;
      const i = Math.floor(p);
      const frac = p - i;
      const wrap = (k) => {
        if (st.loop || st.loopRoll.active) {
          const m = k % st.length;
          return m < 0 ? m + st.length : m;
        }
        return clamp(k, 0, st.length - 1);
      };
      return arr[wrap(i)] * (1 - frac) + arr[wrap(i + 1)] * frac;
    };
    node.onaudioprocess = (ev) => {
      const outL = ev.outputBuffer.getChannelData(0);
      const outR = ev.outputBuffer.getChannelData(1);
      if (!st.length) {
        outL.fill(0);
        outR.fill(0);
        return;
      }
      const scale = st.bufRate / ctx.sampleRate;
      for (let i = 0; i < outL.length; i += 1) {
        if (st.handDown) st.vel += (st.handVel - st.vel) * 0.25;
        else if (st.backspinActive) { st.vel *= 0.9999; if (Math.abs(st.vel) < 0.08) { st.backspinActive = false; st.vel = 0; } }
        else if (st.brakeActive) { st.vel *= 0.9998; if (Math.abs(st.vel) < 0.01) { st.brakeActive = false; st.vel = 0; } }
        else { const target = st.playing ? st.pitchRate : 0; st.vel += (target - st.vel) * 0.004; }
        outL[i] = Math.abs(st.vel) > 0.0005 ? read(st.left, st.pos) : 0;
        outR[i] = Math.abs(st.vel) > 0.0005 ? read(st.right, st.pos) : 0;
        st.pos += st.vel * scale;
        if (st.loopRoll.active) {
          if (st.pos >= st.loopRoll.end) st.pos = st.loopRoll.start;
          else if (st.pos < st.loopRoll.start) st.pos = st.loopRoll.end - 1;
        } else if (st.loop) {
          if (st.pos >= st.length) st.pos -= st.length;
          else if (st.pos < 0) st.pos += st.length;
        }
      }
      if (onState) onState({ pos: st.pos / st.bufRate, duration: st.length / st.bufRate, vel: st.vel, playing: st.playing, handDown: st.handDown });
    };
    return {
      node,
      post(msg) {
        if (msg.type === 'load') {
          st.left = msg.left; st.right = msg.right; st.bufRate = msg.sampleRate || ctx.sampleRate;
          st.length = Math.min(st.left.length, st.right.length); st.pos = 0; st.vel = 0;
        } else if (msg.type === 'play') { st.playing = true; st.brakeActive = false; }
        else if (msg.type === 'stop') { st.playing = false; }
        else if (msg.type === 'brake') { st.brakeActive = true; st.playing = false; }
        else if (msg.type === 'backspin') { st.backspinActive = true; st.vel = -(msg.velocity || 5.2); }
        else if (msg.type === 'pitch') st.pitchRate = msg.rate;
        else if (msg.type === 'hand') { st.handDown = !!msg.down; if (st.handDown && Number.isFinite(msg.vel)) st.handVel = msg.vel; }
        else if (msg.type === 'cue') { if (st.length) st.pos = clamp((msg.seconds || 0) * st.bufRate, 0, st.length - 1); }
        else if (msg.type === 'loopRoll') {
          if (msg.active && st.length) {
            const s = clamp((msg.start || 0) * st.bufRate, 0, st.length - 64);
            st.loopRoll = { active: true, start: s, end: Math.min(st.length, s + (msg.length || 0.25) * st.bufRate) };
          } else st.loopRoll.active = false;
        } else if (msg.type === 'loop') st.loop = !!msg.enabled;
      }
    };
  }

  window.EPStudioTurntable = {
    init(api) {
      const dialog = document.getElementById('turntableDialog');
      if (!dialog) return null;

      const el = {
        openBtn: document.getElementById('turntableBtn'),
        platter: document.getElementById('ttPlatter'),
        wave: document.getElementById('ttWave'),
        sampleBtns: document.getElementById('ttSampleBtns'),
        projectClipSelect: document.getElementById('ttProjectClipSelect'),
        loadClipBtn: document.getElementById('ttLoadClipBtn'),
        loadFileBtn: document.getElementById('ttLoadFileBtn'),
        fileInput: document.getElementById('ttFileInput'),
        playBtn: document.getElementById('ttPlayBtn'),
        brakeBtn: document.getElementById('ttBrakeBtn'),
        spinUpBtn: document.getElementById('ttSpinUpBtn'),
        backspinBtn: document.getElementById('ttBackspinBtn'),
        pitchRange: document.getElementById('ttPitchRange'),
        pitchRangeBtn: document.getElementById('ttPitchRangeBtn'),
        pitchVal: document.getElementById('ttPitchVal'),
        timeVal: document.getElementById('ttTimeVal'),
        rpmVal: document.getElementById('ttRpmVal'),
        sampleName: document.getElementById('ttSampleName'),
        crossfader: document.getElementById('ttCrossfader'),
        curveBtn: document.getElementById('ttCurveBtn'),
        hamsterBtn: document.getElementById('ttHamsterBtn'),
        cutBtn: document.getElementById('ttCutBtn'),
        eqLow: document.getElementById('ttEqLow'),
        eqMid: document.getElementById('ttEqMid'),
        eqHigh: document.getElementById('ttEqHigh'),
        killLow: document.getElementById('ttKillLow'),
        killMid: document.getElementById('ttKillMid'),
        killHigh: document.getElementById('ttKillHigh'),
        filter: document.getElementById('ttFilter'),
        filterVal: document.getElementById('ttFilterVal'),
        level: document.getElementById('ttLevel'),
        meterBar: document.getElementById('ttMeterBar'),
        cueRow: document.getElementById('ttCueRow'),
        cueSetToggle: document.getElementById('ttCueSetToggle'),
        rollRow: document.getElementById('ttRollRow'),
        syncCheck: document.getElementById('ttSyncCheck'),
        recBtn: document.getElementById('ttRecBtn'),
        recStatus: document.getElementById('ttRecStatus'),
        engineBadge: document.getElementById('ttEngineBadge')
      };

      const state = {
        initialized: false,
        engineMode: 'uninit',
        workletLoaded: false,
        node: null,
        post: null,
        eqLow: null,
        eqMid: null,
        eqHigh: null,
        djFilter: null,
        deckGain: null,
        crossGain: null,
        analyser: null,
        recTap: null,
        recording: false,
        recChunksL: [],
        recChunksR: [],
        recStartPos: 0,
        recStartedAt: 0,
        pos: 0,
        duration: 0,
        vel: 0,
        angle: 0,
        playing: false,
        handDown: false,
        pitchRangeIdx: 0,
        pitchPct: 0,
        sharpCurve: true,
        hamster: false,
        cutHeld: false,
        kills: { low: false, mid: false, high: false },
        cues: [0, null, null, null],
        cueSetMode: false,
        activeRoll: null,
        peaks: null,
        sampleCache: new Map(),
        loadedName: 'None',
        rafId: 0,
        meterBuf: new Float32Array(512)
      };

      const sampleRateOf = () => {
        const ctx = api.getAudioContext();
        return ctx ? ctx.sampleRate : 48000;
      };

      async function ensureAudioEngine() {
        const ctx = api.getAudioContext();
        if (!ctx) return false;
        if (ctx.state === 'suspended') {
          try { await ctx.resume(); } catch (e) { /* will unlock on gesture */ }
        }
        if (state.initialized) {
          // Re-verify destination wiring in case Studio rebuilt its live graph.
          const masterIn = api.getMasterInput();
          if (masterIn && state.crossGain) {
            try { state.crossGain.disconnect(); } catch (e) { /* ignore */ }
            state.crossGain.connect(masterIn);
            if (state.analyser) state.crossGain.connect(state.analyser);
            if (state.recTap) state.crossGain.connect(state.recTap);
          }
          return true;
        }
        const onState = (data) => {
          state.pos = data.pos || 0;
          state.duration = data.duration || 0;
          state.vel = data.vel || 0;
          state.playing = !!data.playing;
          state.handDown = !!data.handDown;
        };
        try {
          if (ctx.audioWorklet) {
            if (!state.workletLoaded) {
              await ctx.audioWorklet.addModule('/music/scratch-worklet.js?v=2.0.0');
              state.workletLoaded = true;
            }
            const worklet = new AudioWorkletNode(ctx, 'ep-scratch-processor', {
              numberOfInputs: 0,
              numberOfOutputs: 1,
              outputChannelCount: [2]
            });
            worklet.port.onmessage = (ev) => {
              if (ev.data && ev.data.type === 'state') onState(ev.data);
            };
            state.node = worklet;
            state.post = (msg) => worklet.port.postMessage(msg);
            state.engineMode = 'AudioWorklet';
          } else {
            throw new Error('no-worklet');
          }
        } catch (err) {
          const fb = createFallbackScratchNode(ctx, onState);
          state.node = fb.node;
          state.post = fb.post;
          state.engineMode = 'Fallback';
        }

        state.eqLow = ctx.createBiquadFilter();
        state.eqLow.type = 'lowshelf';
        state.eqLow.frequency.value = 260;
        state.eqMid = ctx.createBiquadFilter();
        state.eqMid.type = 'peaking';
        state.eqMid.frequency.value = 1100;
        state.eqMid.Q.value = 0.85;
        state.eqHigh = ctx.createBiquadFilter();
        state.eqHigh.type = 'highshelf';
        state.eqHigh.frequency.value = 3800;

        state.djFilter = ctx.createBiquadFilter();
        state.djFilter.type = 'allpass';
        state.djFilter.frequency.value = 1000;
        state.djFilter.Q.value = 1.0;

        state.deckGain = ctx.createGain();
        state.deckGain.gain.value = 0.9;
        state.crossGain = ctx.createGain();
        state.crossGain.gain.value = 1;
        state.analyser = ctx.createAnalyser();
        state.analyser.fftSize = 512;

        // Recording tap placed post-crossfader so recorded stems contain clean scratches only.
        state.recTap = ctx.createScriptProcessor(2048, 2, 2);
        state.recTap.onaudioprocess = (ev) => {
          const outL = ev.outputBuffer.getChannelData(0);
          const outR = ev.outputBuffer.getChannelData(1);
          outL.fill(0);
          outR.fill(0);
          if (!state.recording) return;
          const inL = ev.inputBuffer.getChannelData(0);
          const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
          state.recChunksL.push(new Float32Array(inL));
          state.recChunksR.push(new Float32Array(inR));
        };
        const silentSink = ctx.createGain();
        silentSink.gain.value = 0;

        state.node.connect(state.eqLow);
        state.eqLow.connect(state.eqMid);
        state.eqMid.connect(state.eqHigh);
        state.eqHigh.connect(state.djFilter);
        state.djFilter.connect(state.deckGain);
        state.deckGain.connect(state.crossGain);
        const masterIn = api.getMasterInput();
        state.crossGain.connect(masterIn || ctx.destination);
        state.crossGain.connect(state.analyser);
        state.crossGain.connect(state.recTap);
        state.recTap.connect(silentSink);
        silentSink.connect(ctx.destination);

        state.initialized = true;
        if (el.engineBadge) el.engineBadge.textContent = state.engineMode;
        applyMixer();
        return true;
      }

      function computeCrossGain() {
        if (state.cutHeld) return 0;
        let x = clamp(parseFloat(el.crossfader ? el.crossfader.value : '1'), 0, 1);
        if (state.hamster) x = 1 - x;
        if (state.sharpCurve) {
          // Sharp battle scratch cut curve: opens steeply after 0.06.
          return x < 0.03 ? 0 : (x < 0.14 ? (x - 0.03) / 0.11 : 1);
        }
        return Math.sin(x * Math.PI * 0.5);
      }

      function applyMixer() {
        if (!state.initialized) return;
        const ctx = api.getAudioContext();
        const now = ctx ? ctx.currentTime : 0;
        const lowGain = state.kills.low ? -40 : parseFloat(el.eqLow.value || '0');
        const midGain = state.kills.mid ? -40 : parseFloat(el.eqMid.value || '0');
        const highGain = state.kills.high ? -40 : parseFloat(el.eqHigh.value || '0');
        state.eqLow.gain.setTargetAtTime(lowGain, now, 0.01);
        state.eqMid.gain.setTargetAtTime(midGain, now, 0.01);
        state.eqHigh.gain.setTargetAtTime(highGain, now, 0.01);

        const f = clamp(parseFloat(el.filter.value || '0'), -1, 1);
        if (Math.abs(f) < 0.04) {
          state.djFilter.type = 'allpass';
          state.djFilter.Q.value = 0.7;
          if (el.filterVal) el.filterVal.textContent = 'Bypass';
        } else if (f < 0) {
          state.djFilter.type = 'lowpass';
          const freq = 180 * Math.pow(18000 / 180, 1 + f);
          state.djFilter.frequency.setTargetAtTime(freq, now, 0.012);
          state.djFilter.Q.setTargetAtTime(3.2, now, 0.012);
          if (el.filterVal) el.filterVal.textContent = `LPF ${Math.round(freq)} Hz`;
        } else {
          state.djFilter.type = 'highpass';
          const freq = 45 * Math.pow(6000 / 45, f);
          state.djFilter.frequency.setTargetAtTime(freq, now, 0.012);
          state.djFilter.Q.setTargetAtTime(3.2, now, 0.012);
          if (el.filterVal) el.filterVal.textContent = `HPF ${Math.round(freq)} Hz`;
        }
        state.deckGain.gain.setTargetAtTime(clamp(parseFloat(el.level.value || '0.9'), 0, 1.5), now, 0.008);
        state.crossGain.gain.setTargetAtTime(computeCrossGain(), now, 0.0025);
      }

      async function loadAudioBuffer(buffer, name) {
        await ensureAudioEngine();
        const left = new Float32Array(buffer.getChannelData(0));
        const right = new Float32Array(buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : buffer.getChannelData(0));
        state.peaks = computeWavePeaks(buffer, 320);
        state.duration = buffer.duration;
        state.pos = 0;
        state.loadedName = name;
        state.cues = [0, buffer.duration * 0.25, buffer.duration * 0.5, buffer.duration * 0.75];
        state.post({ type: 'load', left, right, sampleRate: buffer.sampleRate });
        state.post({ type: 'pitch', rate: 1 + state.pitchPct });
        if (el.sampleName) el.sampleName.textContent = name;
        renderCues();
        drawWave();
      }

      async function loadBuiltinSample(id) {
        const def = SAMPLE_DEFS.find((d) => d.id === id);
        if (!def) return;
        for (const b of el.sampleBtns.querySelectorAll('button')) {
          b.classList.toggle('active', b.dataset.sample === id);
        }
        const key = `${id}:${Math.round(api.getBpm() || 96)}`;
        let buf = state.sampleCache.get(key);
        if (!buf) {
          buf = await synthBattleSample(id, sampleRateOf(), api.getBpm());
          state.sampleCache.set(key, buf);
        }
        await loadAudioBuffer(buf, def.label);
      }

      function populateProjectClips() {
        if (!el.projectClipSelect) return;
        const proj = api.getProject();
        const opts = ['<option value="">Pick a project clip…</option>'];
        if (proj && Array.isArray(proj.tracks)) {
          for (const t of proj.tracks) {
            for (const c of t.clips) {
              opts.push(`<option value="${c.id}">${t.name} — ${c.name}</option>`);
            }
          }
        }
        el.projectClipSelect.innerHTML = opts.join('');
      }

      function renderCues() {
        if (!el.cueRow) return;
        const btns = el.cueRow.querySelectorAll('button[data-cue]');
        btns.forEach((btn) => {
          const i = Number(btn.dataset.cue);
          const v = state.cues[i];
          btn.classList.toggle('set', v != null);
          btn.title = v != null ? `Cue ${i + 1}: ${formatTime(v)} (Shift+click to overwrite)` : `Click to store Cue ${i + 1}`;
          btn.innerHTML = `<span>CUE ${i + 1}</span><small>${v != null ? formatTime(v) : 'empty'}</small>`;
        });
      }

      function updateTransportUi() {
        if (el.playBtn) {
          el.playBtn.classList.toggle('active', state.playing);
          el.playBtn.textContent = state.playing ? 'Stop motor' : 'Start motor';
        }
        if (el.timeVal) el.timeVal.textContent = `${formatTime(state.pos)} / ${formatTime(state.duration)}`;
        if (el.rpmVal) el.rpmVal.textContent = `${(state.vel * 33.3).toFixed(1)} RPM`;
      }

      function drawPlatter() {
        const canvas = el.platter;
        if (!canvas) return;
        const size = 280;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
          canvas.width = size * dpr;
          canvas.height = size * dpr;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const cx = size / 2;
        const cy = size / 2;
        const r = 128;
        ctx.clearRect(0, 0, size, size);

        // Platter rim bezel + strobe dots.
        ctx.beginPath();
        ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
        ctx.fillStyle = '#0a0f15';
        ctx.fill();
        ctx.strokeStyle = 'rgba(228,174,97,0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();

        for (let i = 0; i < 48; i += 1) {
          const a = (i / 48) * Math.PI * 2 + state.angle * 0.4;
          const dx = cx + Math.cos(a) * (r + 4);
          const dy = cy + Math.sin(a) * (r + 4);
          ctx.fillStyle = i % 4 === 0 ? 'rgba(255,209,143,0.7)' : 'rgba(145,164,184,0.35)';
          ctx.fillRect(dx - 1, dy - 1, 2, 2);
        }

        // Vinyl disc.
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(state.angle);
        const vg = ctx.createRadialGradient(0, 0, 38, 0, 0, r);
        vg.addColorStop(0, '#0d1117');
        vg.addColorStop(0.5, '#181e27');
        vg.addColorStop(1, '#0b0e13');
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = vg;
        ctx.fill();

        // Micro grooves.
        ctx.strokeStyle = 'rgba(255,255,255,0.045)';
        ctx.lineWidth = 1;
        for (let gr = 48; gr < r - 4; gr += 4.5) {
          ctx.beginPath();
          ctx.arc(0, 0, gr, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Specular sheen wedges.
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r - 2, -0.5, 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r - 2, Math.PI - 0.5, Math.PI + 0.08);
        ctx.closePath();
        ctx.fill();

        // White battle cue tape marker!
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3.5, -r + 12, 7, 34);
        ctx.fillStyle = '#61d5ce';
        ctx.fillRect(-2, -r + 48, 4, 24);

        // Center amber/obsidian label.
        ctx.beginPath();
        ctx.arc(0, 0, 42, 0, Math.PI * 2);
        ctx.fillStyle = '#e4ae61';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.fillStyle = '#111922';
        ctx.fill();
        ctx.fillStyle = '#ffefd4';
        ctx.font = '700 8px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('EP-1200', 0, -14);
        ctx.fillStyle = '#61d5ce';
        ctx.font = '600 7px ui-monospace, monospace';
        ctx.fillText('SCRATCH', 0, 19);
        ctx.fillStyle = '#e4ae61';
        ctx.fillRect(-22, -2, 12, 4);
        ctx.fillRect(10, -2, 12, 4);

        // Spindle.
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#d7e0ea';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = '#070a0f';
        ctx.fill();
        ctx.restore();

        // Tonearm tracking progress across record radius.
        const progress = state.duration > 0 ? clamp(state.pos / state.duration, 0, 1) : 0;
        const armAngle = 0.34 + progress * 0.24;
        ctx.save();
        ctx.translate(size - 22, 30);
        ctx.rotate(armAngle);
        ctx.strokeStyle = '#9aa8b8';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-10, 170);
        ctx.stroke();
        ctx.fillStyle = '#e4ae61';
        ctx.fillRect(-15, 166, 11, 20);
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fillStyle = '#24313c';
        ctx.fill();
        ctx.strokeStyle = '#6b7e90';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      function drawWave() {
        const canvas = el.wave;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(200, Math.round(rect.width || 280));
        const h = 46;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr;
          canvas.height = h * dpr;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(6,10,16,0.9)';
        ctx.fillRect(0, 0, w, h);
        if (state.peaks) {
          const n = state.peaks.min.length;
          ctx.fillStyle = 'rgba(97,213,206,0.68)';
          for (let x = 0; x < w; x += 1) {
            const idx = Math.floor((x / w) * n);
            const lo = state.peaks.min[idx];
            const hi = state.peaks.max[idx];
            ctx.fillRect(x, h / 2 - hi * (h * 0.42), 1, Math.max(1, (hi - lo) * (h * 0.42)));
          }
        }
        // Hot cue pins.
        if (state.duration > 0) {
          state.cues.forEach((c, i) => {
            if (c == null) return;
            const cx = (c / state.duration) * w;
            ctx.fillStyle = '#e4ae61';
            ctx.fillRect(cx - 1, 0, 2, h);
            ctx.font = '700 8px ui-monospace, monospace';
            ctx.fillText(String(i + 1), cx + 3, 9);
          });
          // Playhead needle.
          const px = (state.pos / state.duration) * w;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 1, 0, 2, h);
        }
      }

      let lastFrame = performance.now();
      function frame(now) {
        if (!dialog.open) {
          state.rafId = 0;
          return;
        }
        const dt = Math.min(0.08, (now - lastFrame) / 1000);
        lastFrame = now;
        // 33.33 RPM ≈ 3.49 rad/sec.
        state.angle += state.vel * 3.49 * dt;
        drawPlatter();
        drawWave();
        updateTransportUi();
        if (state.analyser && el.meterBar) {
          state.analyser.getFloatTimeDomainData(state.meterBuf);
          let sum = 0;
          for (let i = 0; i < state.meterBuf.length; i += 1) sum += state.meterBuf[i] * state.meterBuf[i];
          const db = 20 * Math.log10(Math.sqrt(sum / state.meterBuf.length) + 1e-9);
          el.meterBar.style.width = `${Math.round(clamp((db + 60) / 60, 0, 1) * 100)}%`;
        }
        state.rafId = requestAnimationFrame(frame);
      }

      function startLoop() {
        if (state.rafId) return;
        lastFrame = performance.now();
        state.rafId = requestAnimationFrame(frame);
      }

      // Scratch pointer drag (works smoothly with circular OR vertical/horizontal scrub).
      if (el.platter) {
        let dragging = false;
        let lastAngle = 0;
        let lastX = 0;
        let lastY = 0;
        let lastT = 0;
        const angleAt = (ev) => {
          const r = el.platter.getBoundingClientRect();
          return Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2));
        };
        const onMove = (ev) => {
          if (!dragging || !state.post) return;
          const now = performance.now();
          const dt = Math.max(0.004, (now - lastT) / 1000);
          let da = angleAt(ev) - lastAngle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          const dy = lastY - ev.clientY;
          const dx = ev.clientX - lastX;
          // Blend radial angle drag with vertical/horizontal jog fallback near center.
          const angVel = da / (3.49 * dt);
          const linVel = (dx * 0.012 + dy * 0.018) / dt;
          const r = el.platter.getBoundingClientRect();
          const dist = Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2));
          const vel = clamp(dist > 28 ? angVel : linVel, -10, 10);
          state.post({ type: 'hand', down: true, vel });
          lastAngle = angleAt(ev);
          lastX = ev.clientX;
          lastY = ev.clientY;
          lastT = now;
        };
        const onUp = () => {
          if (!dragging) return;
          dragging = false;
          el.platter.classList.remove('scratching');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          if (state.post) state.post({ type: 'hand', down: false });
        };
        el.platter.addEventListener('pointerdown', async (ev) => {
          if (ev.button !== 0) return;
          ev.preventDefault();
          await ensureAudioEngine();
          dragging = true;
          lastAngle = angleAt(ev);
          lastX = ev.clientX;
          lastY = ev.clientY;
          lastT = performance.now();
          el.platter.classList.add('scratching');
          state.post({ type: 'hand', down: true, vel: 0 });
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
        });
      }

      // Click waveform bar to needle-drop.
      if (el.wave) {
        el.wave.addEventListener('pointerdown', async (ev) => {
          if (!state.duration) return;
          await ensureAudioEngine();
          const r = el.wave.getBoundingClientRect();
          const p = clamp((ev.clientX - r.left) / r.width, 0, 1);
          state.post({ type: 'cue', seconds: p * state.duration, play: state.playing });
        });
      }

      // Built-in battle samples.
      if (el.sampleBtns) {
        el.sampleBtns.innerHTML = SAMPLE_DEFS.map((d) =>
          `<button type="button" class="tt-sample-btn" data-sample="${d.id}" title="${d.detail}">${d.label}</button>`
        ).join('');
        el.sampleBtns.addEventListener('click', (ev) => {
          const btn = ev.target.closest('button[data-sample]');
          if (btn) loadBuiltinSample(btn.dataset.sample);
        });
      }

      if (el.loadClipBtn) {
        el.loadClipBtn.addEventListener('click', async () => {
          const id = el.projectClipSelect && el.projectClipSelect.value;
          let target = null;
          if (id) {
            const proj = api.getProject();
            for (const t of proj.tracks || []) {
              const found = t.clips.find((c) => c.id === id);
              if (found) { target = found; break; }
            }
          } else {
            const sel = api.getSelectedClip();
            if (sel) target = sel.clip;
          }
          if (!target) {
            api.showToast('Pick a project clip or select one on the timeline first.');
            return;
          }
          const rec = api.getBuffers().get(target.bufferId);
          if (!rec || !rec.buffer) {
            api.showToast('Selected clip audio is not ready.');
            return;
          }
          await loadAudioBuffer(rec.buffer, target.name);
          api.showToast(`Loaded “${target.name}” onto Turntable.`, 'ok', 1800);
        });
      }

      if (el.loadFileBtn && el.fileInput) {
        el.loadFileBtn.addEventListener('click', () => el.fileInput.click());
        el.fileInput.addEventListener('change', async () => {
          const file = el.fileInput.files && el.fileInput.files[0];
          if (!file) return;
          try {
            await ensureAudioEngine();
            const ctx = api.getAudioContext();
            const ab = await file.arrayBuffer();
            const buf = await ctx.decodeAudioData(ab);
            await loadAudioBuffer(buf, file.name.replace(/\.[^.]+$/, ''));
            api.showToast(`Loaded “${file.name}” onto Turntable.`, 'ok', 1800);
          } catch (err) {
            api.showToast('Could not decode audio file.', 'error', 3600);
          }
          el.fileInput.value = '';
        });
      }

      // Motor transport.
      if (el.playBtn) {
        el.playBtn.addEventListener('click', async () => {
          await ensureAudioEngine();
          const next = !state.playing;
          state.post({ type: next ? 'play' : 'stop' });
          state.playing = next;
          updateTransportUi();
        });
      }
      if (el.brakeBtn) el.brakeBtn.addEventListener('click', async () => { await ensureAudioEngine(); state.post({ type: 'brake' }); });
      if (el.spinUpBtn) el.spinUpBtn.addEventListener('click', async () => { await ensureAudioEngine(); state.post({ type: 'play' }); state.playing = true; });
      if (el.backspinBtn) el.backspinBtn.addEventListener('click', async () => { await ensureAudioEngine(); state.post({ type: 'backspin', velocity: 5.8 }); });

      const updatePitch = () => {
        const range = PITCH_RANGES[state.pitchRangeIdx];
        state.pitchPct = parseFloat(el.pitchRange.value || '0') * range;
        if (el.pitchVal) el.pitchVal.textContent = `${state.pitchPct >= 0 ? '+' : ''}${(state.pitchPct * 100).toFixed(1)}%`;
        if (state.post) state.post({ type: 'pitch', rate: 1 + state.pitchPct });
      };
      if (el.pitchRange) {
        el.pitchRange.addEventListener('input', updatePitch);
        el.pitchRange.addEventListener('dblclick', () => { el.pitchRange.value = '0'; updatePitch(); });
      }
      if (el.pitchRangeBtn) {
        el.pitchRangeBtn.addEventListener('click', () => {
          state.pitchRangeIdx = (state.pitchRangeIdx + 1) % PITCH_RANGES.length;
          el.pitchRangeBtn.textContent = `±${Math.round(PITCH_RANGES[state.pitchRangeIdx] * 100)}%`;
          updatePitch();
        });
      }

      // Mixer controls.
      if (el.crossfader) el.crossfader.addEventListener('input', applyMixer);
      if (el.curveBtn) {
        el.curveBtn.addEventListener('click', () => {
          state.sharpCurve = !state.sharpCurve;
          el.curveBtn.textContent = state.sharpCurve ? 'Sharp cut' : 'Smooth';
          el.curveBtn.classList.toggle('active', state.sharpCurve);
          applyMixer();
        });
      }
      if (el.hamsterBtn) {
        el.hamsterBtn.addEventListener('click', () => {
          state.hamster = !state.hamster;
          el.hamsterBtn.classList.toggle('active', state.hamster);
          applyMixer();
        });
      }
      if (el.cutBtn) {
        const setCut = (on) => {
          state.cutHeld = on;
          el.cutBtn.classList.toggle('active', on);
          applyMixer();
        };
        el.cutBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); setCut(true); });
        window.addEventListener('pointerup', () => { if (state.cutHeld) setCut(false); });
      }
      for (const s of [el.eqLow, el.eqMid, el.eqHigh, el.filter, el.level]) {
        if (s) s.addEventListener('input', applyMixer);
        if (s) s.addEventListener('dblclick', () => { s.value = s === el.level ? '0.9' : '0'; applyMixer(); });
      }
      [['low', el.killLow], ['mid', el.killMid], ['high', el.killHigh]].forEach(([band, btn]) => {
        if (!btn) return;
        btn.addEventListener('click', () => {
          state.kills[band] = !state.kills[band];
          btn.classList.toggle('active', state.kills[band]);
          applyMixer();
        });
      });

      // Hot cues.
      if (el.cueSetToggle) {
        el.cueSetToggle.addEventListener('click', () => {
          state.cueSetMode = !state.cueSetMode;
          el.cueSetToggle.classList.toggle('active', state.cueSetMode);
        });
      }
      if (el.cueRow) {
        el.cueRow.addEventListener('click', async (ev) => {
          const btn = ev.target.closest('button[data-cue]');
          if (!btn || !state.duration) return;
          await ensureAudioEngine();
          const i = Number(btn.dataset.cue);
          if (state.cueSetMode || ev.shiftKey || state.cues[i] == null) {
            state.cues[i] = state.pos;
            renderCues();
            api.showToast(`Cue ${i + 1} set at ${formatTime(state.pos)}.`, 'ok', 1400);
          } else {
            state.post({ type: 'cue', seconds: state.cues[i], play: state.playing });
          }
        });
      }

      // Beat-synced loop rolls.
      if (el.rollRow) {
        const startRoll = async (btn) => {
          await ensureAudioEngine();
          const div = parseFloat(btn.dataset.roll || '0.25');
          const barSec = (60 / clamp(api.getBpm() || 96, 40, 240)) * 4;
          const len = Math.max(0.06, barSec * div);
          state.activeRoll = btn;
          for (const b of el.rollRow.querySelectorAll('button')) b.classList.toggle('active', b === btn);
          state.post({ type: 'loopRoll', active: true, start: state.pos, length: len });
        };
        const stopRoll = () => {
          if (!state.activeRoll) return;
          state.activeRoll.classList.remove('active');
          state.activeRoll = null;
          if (state.post) state.post({ type: 'loopRoll', active: false });
        };
        el.rollRow.addEventListener('pointerdown', (ev) => {
          const btn = ev.target.closest('button[data-roll]');
          if (btn) { ev.preventDefault(); startRoll(btn); }
        });
        window.addEventListener('pointerup', stopRoll);
      }

      // Record scratches live to Studio timeline.
      async function stopScratchRecording() {
        if (!state.recording) return;
        state.recording = false;
        if (el.recBtn) { el.recBtn.classList.remove('active'); el.recBtn.textContent = 'Rec to Track'; }
        if (el.syncCheck && el.syncCheck.checked && api.isProjectPlaying()) api.stopProjectSynced();
        const total = state.recChunksL.reduce((sum, a) => sum + a.length, 0);
        if (total < 1024) {
          if (el.recStatus) el.recStatus.textContent = 'Too short — nothing saved.';
          return;
        }
        const ctx = api.getAudioContext();
        const buf = ctx.createBuffer(2, total, ctx.sampleRate);
        const dstL = buf.getChannelData(0);
        const dstR = buf.getChannelData(1);
        let off = 0;
        for (let i = 0; i < state.recChunksL.length; i += 1) {
          dstL.set(state.recChunksL[i], off);
          dstR.set(state.recChunksR[i], off);
          off += state.recChunksL[i].length;
        }
        state.recChunksL = [];
        state.recChunksR = [];
        const clipName = `Scratch · ${state.loadedName}`;
        api.addRecordedClipToTrack(buf, clipName, state.recStartPos);
        if (el.recStatus) el.recStatus.textContent = `Saved ${formatTime(buf.duration)} to timeline!`;
        api.showToast(`Recorded scratch clip (${formatTime(buf.duration)}) to timeline.`, 'ok', 2800);
      }

      if (el.recBtn) {
        el.recBtn.addEventListener('click', async () => {
          if (state.recording) {
            await stopScratchRecording();
            return;
          }
          await ensureAudioEngine();
          state.recChunksL = [];
          state.recChunksR = [];
          state.recStartPos = api.getPlayhead ? api.getPlayhead() : 0;
          state.recStartedAt = performance.now();
          state.recording = true;
          el.recBtn.classList.add('active');
          el.recBtn.textContent = 'Stop Rec';
          if (el.recStatus) el.recStatus.textContent = 'Recording scratch output…';
          if (el.syncCheck && el.syncCheck.checked && !api.isProjectPlaying()) api.playProjectSynced();
        });
      }

      // Dialog open / keyboard transform cuts.
      async function open() {
        populateProjectClips();
        if (!dialog.open) dialog.showModal();
        startLoop();
        await ensureAudioEngine();
        if (!state.duration) await loadBuiltinSample('fresh');
      }

      if (el.openBtn) el.openBtn.addEventListener('click', open);
      dialog.addEventListener('close', () => {
        if (state.recording) stopScratchRecording();
        if (state.post) state.post({ type: 'stop' });
        state.playing = false;
      });
      dialog.addEventListener('keydown', (ev) => {
        const tag = ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'select') return;
        const k = String(ev.key || '').toLowerCase();
        if (k === 'c' || ev.code === 'Space') {
          ev.preventDefault();
          if (!state.cutHeld) { state.cutHeld = true; if (el.cutBtn) el.cutBtn.classList.add('active'); applyMixer(); }
        } else if (k >= '1' && k <= '4' && state.duration) {
          const idx = Number(k) - 1;
          if (state.cues[idx] != null) state.post({ type: 'cue', seconds: state.cues[idx], play: state.playing });
        }
      });
      dialog.addEventListener('keyup', (ev) => {
        const k = String(ev.key || '').toLowerCase();
        if (k === 'c' || ev.code === 'Space') {
          state.cutHeld = false;
          if (el.cutBtn) el.cutBtn.classList.remove('active');
          applyMixer();
        }
      });

      return {
        open,
        isReady: () => state.initialized,
        getEngineMode: () => state.engineMode,
        getState: () => ({
          open: dialog.open,
          engine: state.engineMode,
          loadedName: state.loadedName,
          duration: state.duration,
          pos: state.pos,
          vel: state.vel,
          playing: state.playing,
          recording: state.recording
        })
      };
    }
  };
})();
