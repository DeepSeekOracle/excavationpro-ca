/* Excavationpro Studio — Dual-Deck Scratch Turntable & Battle DJ Mixer (v2.1.0)
   Two independent AudioWorklet vinyl decks (Deck A + Deck B) feeding a summed battle crossfader,
   3-band isolator EQs, LPF/HPF filters, hot cues, loop rolls, BPM sync/nudge, and live mix recording. */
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

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function formatTime(s) {
    const t = Math.max(0, Number.isFinite(s) ? s : 0);
    return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t % 1) * 10)}`;
  }

  function computeWavePeaks(buffer, buckets) {
    const min = new Float32Array(buckets);
    const max = new Float32Array(buckets);
    const left = buffer.getChannelData(0);
    const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
    const step = Math.max(1, buffer.length / buckets);
    for (let i = 0; i < buckets; i += 1) {
      const a = Math.floor(i * step);
      const b = Math.min(buffer.length, Math.ceil((i + 1) * step));
      let lo = 0, hi = 0;
      for (let j = a; j < b; j += 1) {
        const v = (left[j] + right[j]) * 0.5;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      min[i] = lo; max[i] = hi;
    }
    return { min, max };
  }

  async function synthBattleSample(id, sampleRate, bpm) {
    const rate = sampleRate || 48000;
    const beat = 60 / clamp(bpm || 96, 50, 200);
    const dur = id === 'break' || id === 'acid303' ? beat * 4 : (id === 'fresh' ? 1.8 : 1.4);
    const off = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * rate)), rate);
    const addCrackle = (level) => {
      const buf = off.createBuffer(2, off.length, rate);
      for (let ch = 0; ch < 2; ch += 1) {
        const d = buf.getChannelData(ch);
        let seed = 0x517cc1b7 ^ (ch * 0x9e3779b9);
        for (let i = 0; i < off.length; i += 1) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const r = seed / 4294967296;
          d[i] = (r > 0.9985 ? (r - 0.9985) * 400 : 0) + (r - 0.5) * 0.015;
        }
      }
      const s = off.createBufferSource(); s.buffer = buf;
      const g = off.createGain(); g.gain.value = level;
      s.connect(g); g.connect(off.destination); s.start(0);
    };

    if (id === 'fresh') {
      const makeAhh = (start, len, baseFreq, f1, f2) => {
        const o1 = off.createOscillator(), o2 = off.createOscillator();
        o1.type = o2.type = 'sawtooth';
        o1.frequency.setValueAtTime(baseFreq, start); o1.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, start + len);
        o2.frequency.setValueAtTime(baseFreq * 1.006, start); o2.frequency.exponentialRampToValueAtTime(baseFreq * 0.925, start + len);
        const bp1 = off.createBiquadFilter(); bp1.type = 'bandpass'; bp1.frequency.value = f1; bp1.Q.value = 6.5;
        const bp2 = off.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = f2; bp2.Q.value = 7.5;
        const env = off.createGain();
        env.gain.setValueAtTime(0.0001, start); env.gain.linearRampToValueAtTime(0.85, start + 0.018);
        env.gain.setValueAtTime(0.72, start + len * 0.72); env.gain.exponentialRampToValueAtTime(0.0001, start + len);
        o1.connect(bp1); o2.connect(bp1); o1.connect(bp2); o2.connect(bp2);
        bp1.connect(env); bp2.connect(env); env.connect(off.destination);
        o1.start(start); o2.start(start); o1.stop(start + len + 0.02); o2.stop(start + len + 0.02);
      };
      makeAhh(0.04, 0.72, 165, 760, 1280);
      makeAhh(0.92, 0.24, 240, 1850, 2900);
      addCrackle(0.14);
    } else if (id === 'horn') {
      const m = off.createGain();
      m.gain.setValueAtTime(0.0001, 0.02); m.gain.linearRampToValueAtTime(0.32, 0.045);
      m.gain.exponentialRampToValueAtTime(0.0001, 1.18);
      const lp = off.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3400, 0.02); lp.frequency.exponentialRampToValueAtTime(650, 1.15); lp.Q.value = 2.8;
      m.connect(lp); lp.connect(off.destination);
      [220, 277.18, 329.63, 440, 554.37].forEach((f, idx) => {
        const o = off.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * (1 + (idx - 2) * 0.003);
        const p = off.createStereoPanner(); p.pan.value = (idx - 2) * 0.25;
        o.connect(p); p.connect(m); o.start(0.02); o.stop(1.22);
      });
      addCrackle(0.18);
    } else if (id === 'laser808') {
      const k = off.createOscillator(); k.type = 'sine';
      k.frequency.setValueAtTime(160, 0.02); k.frequency.exponentialRampToValueAtTime(36, 0.75);
      const kg = off.createGain(); kg.gain.setValueAtTime(0.0001, 0.02); kg.gain.linearRampToValueAtTime(0.95, 0.026); kg.gain.exponentialRampToValueAtTime(0.0001, 1.0);
      k.connect(kg); kg.connect(off.destination); k.start(0.02); k.stop(1.05);
      const z = off.createOscillator(); z.type = 'sawtooth'; z.frequency.setValueAtTime(1950, 0.56); z.frequency.exponentialRampToValueAtTime(140, 1.02);
      const lp = off.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(5200, 0.56); lp.frequency.exponentialRampToValueAtTime(420, 1.02); lp.Q.value = 10;
      const zg = off.createGain(); zg.gain.setValueAtTime(0.0001, 0.56); zg.gain.linearRampToValueAtTime(0.42, 0.575); zg.gain.exponentialRampToValueAtTime(0.0001, 1.06);
      z.connect(lp); lp.connect(zg); zg.connect(off.destination); z.start(0.56); z.stop(1.08);
    } else if (id === 'break') {
      const nBuf = off.createBuffer(1, Math.ceil(rate * 0.25), rate);
      const nd = nBuf.getChannelData(0); for (let i = 0; i < nd.length; i += 1) nd[i] = Math.random() * 2 - 1;
      const step = beat / 4;
      for (let s = 0; s < 16; s += 1) {
        const t = s * step;
        if ([0, 3, 6, 10].includes(s)) {
          const o = off.createOscillator(); o.frequency.setValueAtTime(148, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
          const g = off.createGain(); g.gain.setValueAtTime(0.95, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
          o.connect(g); g.connect(off.destination); o.start(t); o.stop(t + 0.2);
        }
        if ([4, 12, 14].includes(s)) {
          const src = off.createBufferSource(); src.buffer = nBuf;
          const bp = off.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1850; bp.Q.value = 0.9;
          const g = off.createGain(); g.gain.setValueAtTime(s === 14 ? 0.35 : 0.65, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
          src.connect(bp); bp.connect(g); g.connect(off.destination); src.start(t);
        }
        const hs = off.createBufferSource(); hs.buffer = nBuf;
        const hp = off.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7200;
        const hg = off.createGain(); hg.gain.setValueAtTime(s % 2 === 0 ? 0.2 : 0.1, t); hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        hs.connect(hp); hp.connect(hg); hg.connect(off.destination); hs.start(t);
      }
      addCrackle(0.1);
    } else {
      const step = beat / 4;
      [36, 36, 48, 36, 43, 36, 39, 41, 36, 48, 43, 39, 41, 36, 46, 43].forEach((m, i) => {
        const t = i * step;
        const o = off.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
        const lp = off.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 11.5; lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(240, t + step * 0.85);
        const g = off.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.45, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + step * 0.9);
        o.connect(lp); lp.connect(g); g.connect(off.destination); o.start(t); o.stop(t + step);
      });
    }
    return off.startRendering();
  }

  function createFallbackNode(ctx, onState) {
    const node = ctx.createScriptProcessor(1024, 0, 2);
    const st = { left: new Float32Array(0), right: new Float32Array(0), bufRate: ctx.sampleRate, length: 0, pos: 0, vel: 0, playing: false, pitchRate: 1, handDown: false, handVel: 0, brake: false, backspin: false, loopRoll: { active: false, start: 0, end: 0 } };
    const read = (arr, p) => {
      if (!st.length) return 0;
      const i = Math.floor(p), frac = p - i;
      const w = (k) => ((k % st.length) + st.length) % st.length;
      return arr[w(i)] * (1 - frac) + arr[w(i + 1)] * frac;
    };
    node.onaudioprocess = (ev) => {
      const oL = ev.outputBuffer.getChannelData(0), oR = ev.outputBuffer.getChannelData(1);
      if (!st.length) { oL.fill(0); oR.fill(0); return; }
      const scale = st.bufRate / ctx.sampleRate;
      for (let i = 0; i < oL.length; i += 1) {
        if (st.handDown) st.vel += (st.handVel - st.vel) * 0.25;
        else if (st.backspin) { st.vel *= 0.9999; if (Math.abs(st.vel) < 0.08) { st.backspin = false; st.vel = 0; } }
        else if (st.brake) { st.vel *= 0.9998; if (Math.abs(st.vel) < 0.01) { st.brake = false; st.vel = 0; } }
        else { st.vel += ((st.playing ? st.pitchRate : 0) - st.vel) * 0.004; }
        oL[i] = Math.abs(st.vel) > 0.0005 ? read(st.left, st.pos) : 0;
        oR[i] = Math.abs(st.vel) > 0.0005 ? read(st.right, st.pos) : 0;
        st.pos += st.vel * scale;
        if (st.loopRoll.active) {
          if (st.pos >= st.loopRoll.end) st.pos = st.loopRoll.start;
          else if (st.pos < st.loopRoll.start) st.pos = st.loopRoll.end - 1;
        } else {
          if (st.pos >= st.length) st.pos -= st.length;
          else if (st.pos < 0) st.pos += st.length;
        }
      }
      if (onState) onState({ pos: st.pos / st.bufRate, duration: st.length / st.bufRate, vel: st.vel, playing: st.playing });
    };
    return {
      node,
      post(msg) {
        if (msg.type === 'load') { st.left = msg.left; st.right = msg.right; st.bufRate = msg.sampleRate || ctx.sampleRate; st.length = Math.min(st.left.length, st.right.length); st.pos = 0; st.vel = 0; }
        else if (msg.type === 'play') { st.playing = true; st.brake = false; }
        else if (msg.type === 'stop') st.playing = false;
        else if (msg.type === 'brake') { st.brake = true; st.playing = false; }
        else if (msg.type === 'backspin') { st.backspin = true; st.vel = -(msg.velocity || 5.4); }
        else if (msg.type === 'pitch') st.pitchRate = msg.rate;
        else if (msg.type === 'hand') { st.handDown = !!msg.down; if (st.handDown && Number.isFinite(msg.vel)) st.handVel = msg.vel; }
        else if (msg.type === 'cue') { if (st.length) st.pos = clamp((msg.seconds || 0) * st.bufRate, 0, st.length - 1); }
        else if (msg.type === 'loopRoll') {
          if (msg.active && st.length) {
            const s = clamp((msg.start || 0) * st.bufRate, 0, st.length - 64);
            st.loopRoll = { active: true, start: s, end: Math.min(st.length, s + (msg.length || 0.25) * st.bufRate) };
          } else st.loopRoll.active = false;
        }
      }
    };
  }

  window.EPStudioTurntable = {
    init(api) {
      const dialog = document.getElementById('turntableDialog');
      if (!dialog) return null;

      const globalEl = {
        openBtn: document.getElementById('turntableBtn'),
        viewToggle: document.getElementById('ttViewToggle'),
        engineBadge: document.getElementById('ttEngineBadge'),
        crossfader: document.getElementById('ttCrossfader'),
        curveBtn: document.getElementById('ttCurveBtn'),
        hamsterBtn: document.getElementById('ttHamsterBtn'),
        syncCheck: document.getElementById('ttSyncCheck'),
        recBtn: document.getElementById('ttRecBtn'),
        recStatus: document.getElementById('ttRecStatus'),
        projectClipSelect: document.getElementById('ttProjectClipSelect')
      };

      const sampleCache = new Map();
      let workletLoaded = false;
      let engineReady = false;
      let sumGain = null;
      let recTap = null;
      let dualMode = true;
      let sharpCurve = true;
      let hamster = false;
      let recording = false;
      let recChunksL = [];
      let recChunksR = [];
      let recStartPos = 0;
      let rafId = 0;
      let lastFrame = performance.now();

      function makeDeckObj(id, accent) {
        const sfx = id.toUpperCase();
        return {
          id,
          accent,
          engineMode: 'uninit',
          node: null,
          post: null,
          eqLow: null,
          eqMid: null,
          eqHigh: null,
          djFilter: null,
          deckGain: null,
          xfadeGain: null,
          analyser: null,
          meterBuf: new Float32Array(256),
          pos: 0,
          duration: 0,
          vel: 0,
          angle: 0,
          playing: false,
          pitchRangeIdx: 0,
          pitchPct: 0,
          cutHeld: false,
          kills: { low: false, mid: false, high: false },
          cues: [0, null, null, null],
          activeRoll: null,
          peaks: null,
          loadedName: 'Empty',
          el: {
            platter: document.getElementById(`ttPlatter${sfx}`),
            wave: document.getElementById(`ttWave${sfx}`),
            name: document.getElementById(`ttName${sfx}`),
            time: document.getElementById(`ttTime${sfx}`),
            rpm: document.getElementById(`ttRpm${sfx}`),
            playBtn: document.getElementById(`ttPlay${sfx}`),
            brakeBtn: document.getElementById(`ttBrake${sfx}`),
            backspinBtn: document.getElementById(`ttBackspin${sfx}`),
            syncBtn: document.getElementById(`ttSync${sfx}`),
            nudgeMinus: document.getElementById(`ttNudgeMinus${sfx}`),
            nudgePlus: document.getElementById(`ttNudgePlus${sfx}`),
            pitch: document.getElementById(`ttPitch${sfx}`),
            pitchVal: document.getElementById(`ttPitchVal${sfx}`),
            pitchRangeBtn: document.getElementById(`ttPitchRange${sfx}`),
            eqLow: document.getElementById(`ttEqLow${sfx}`),
            eqMid: document.getElementById(`ttEqMid${sfx}`),
            eqHigh: document.getElementById(`ttEqHigh${sfx}`),
            killLow: document.getElementById(`ttKillLow${sfx}`),
            killMid: document.getElementById(`ttKillMid${sfx}`),
            killHigh: document.getElementById(`ttKillHigh${sfx}`),
            filter: document.getElementById(`ttFilter${sfx}`),
            filterVal: document.getElementById(`ttFilterVal${sfx}`),
            cutBtn: document.getElementById(`ttCut${sfx}`),
            level: document.getElementById(`ttLevel${sfx}`),
            meter: document.getElementById(`ttMeter${sfx}`),
            samples: document.getElementById(`ttSamples${sfx}`),
            loadClipBtn: document.getElementById(`ttLoadClip${sfx}`),
            loadFileBtn: document.getElementById(`ttLoadFile${sfx}`),
            fileInput: document.getElementById(`ttFile${sfx}`),
            cues: document.getElementById(`ttCues${sfx}`),
            rolls: document.getElementById(`ttRolls${sfx}`)
          }
        };
      }

      const decks = [makeDeckObj('a', '#e4ae61'), makeDeckObj('b', '#61d5ce')];
      const deckA = decks[0];
      const deckB = decks[1];

      function computeDeckCrossGains() {
        let x = clamp(parseFloat(globalEl.crossfader ? globalEl.crossfader.value : '0.5'), 0, 1);
        if (hamster) x = 1 - x;
        let gA, gB;
        if (!dualMode) {
          gA = 1;
          gB = 0;
        } else if (sharpCurve) {
          // Battle curve: both decks open full in the middle, sharp cut at outer edges.
          gA = x > 0.94 ? 0 : (x > 0.84 ? (0.94 - x) / 0.1 : 1);
          gB = x < 0.06 ? 0 : (x < 0.16 ? (x - 0.06) / 0.1 : 1);
        } else {
          gA = Math.cos(x * Math.PI * 0.5);
          gB = Math.sin(x * Math.PI * 0.5);
        }
        return [deckA.cutHeld ? 0 : gA, deckB.cutHeld ? 0 : gB];
      }

      function applyCrossfader() {
        if (!engineReady) return;
        const ctx = api.getAudioContext();
        const now = ctx ? ctx.currentTime : 0;
        const [gA, gB] = computeDeckCrossGains();
        if (deckA.xfadeGain) deckA.xfadeGain.gain.setTargetAtTime(gA, now, 0.0025);
        if (deckB.xfadeGain) deckB.xfadeGain.gain.setTargetAtTime(gB, now, 0.0025);
      }

      function applyDeckMixer(d) {
        if (!engineReady || !d.eqLow) return;
        const ctx = api.getAudioContext();
        const now = ctx ? ctx.currentTime : 0;
        d.eqLow.gain.setTargetAtTime(d.kills.low ? -40 : parseFloat(d.el.eqLow?.value || '0'), now, 0.01);
        d.eqMid.gain.setTargetAtTime(d.kills.mid ? -40 : parseFloat(d.el.eqMid?.value || '0'), now, 0.01);
        d.eqHigh.gain.setTargetAtTime(d.kills.high ? -40 : parseFloat(d.el.eqHigh?.value || '0'), now, 0.01);
        const f = clamp(parseFloat(d.el.filter?.value || '0'), -1, 1);
        if (Math.abs(f) < 0.04) {
          d.djFilter.type = 'allpass';
          if (d.el.filterVal) d.el.filterVal.textContent = 'Bypass';
        } else if (f < 0) {
          const freq = 180 * Math.pow(18000 / 180, 1 + f);
          d.djFilter.type = 'lowpass'; d.djFilter.frequency.setTargetAtTime(freq, now, 0.012); d.djFilter.Q.value = 3.2;
          if (d.el.filterVal) d.el.filterVal.textContent = `LPF ${Math.round(freq)}`;
        } else {
          const freq = 45 * Math.pow(6000 / 45, f);
          d.djFilter.type = 'highpass'; d.djFilter.frequency.setTargetAtTime(freq, now, 0.012); d.djFilter.Q.value = 3.2;
          if (d.el.filterVal) d.el.filterVal.textContent = `HPF ${Math.round(freq)}`;
        }
        d.deckGain.gain.setTargetAtTime(clamp(parseFloat(d.el.level?.value || '0.88'), 0, 1.4), now, 0.008);
        applyCrossfader();
      }

      async function ensureEngine() {
        const ctx = api.getAudioContext();
        if (!ctx) return false;
        if (ctx.state === 'suspended') {
          try { await ctx.resume(); } catch (e) { /* ok */ }
        }
        if (engineReady) {
          const masterIn = api.getMasterInput();
          if (masterIn && sumGain) {
            try { sumGain.disconnect(); } catch (e) { /* ok */ }
            sumGain.connect(masterIn);
            if (recTap) sumGain.connect(recTap);
          }
          return true;
        }
        sumGain = ctx.createGain();
        sumGain.gain.value = 0.9;
        recTap = ctx.createScriptProcessor(2048, 2, 2);
        recTap.onaudioprocess = (ev) => {
          ev.outputBuffer.getChannelData(0).fill(0);
          ev.outputBuffer.getChannelData(1).fill(0);
          if (!recording) return;
          recChunksL.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
          recChunksR.push(new Float32Array(ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : ev.inputBuffer.getChannelData(0)));
        };
        const sink = ctx.createGain(); sink.gain.value = 0;
        const masterIn = api.getMasterInput();
        sumGain.connect(masterIn || ctx.destination);
        sumGain.connect(recTap);
        recTap.connect(sink);
        sink.connect(ctx.destination);

        if (ctx.audioWorklet && !workletLoaded) {
          try {
            await ctx.audioWorklet.addModule('/music/scratch-worklet.js?v=2.1.0');
            workletLoaded = true;
          } catch (e) {
            workletLoaded = false;
          }
        }

        for (const d of decks) {
          const onState = (data) => {
            d.pos = data.pos || 0;
            d.duration = data.duration || 0;
            d.vel = data.vel || 0;
            d.playing = !!data.playing;
          };
          if (workletLoaded) {
            const w = new AudioWorkletNode(ctx, 'ep-scratch-processor', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
            w.port.onmessage = (ev) => { if (ev.data && ev.data.type === 'state') onState(ev.data); };
            d.node = w;
            d.post = (msg) => w.port.postMessage(msg);
            d.engineMode = 'AudioWorklet';
          } else {
            const fb = createFallbackNode(ctx, onState);
            d.node = fb.node;
            d.post = fb.post;
            d.engineMode = 'Fallback';
          }
          d.eqLow = ctx.createBiquadFilter(); d.eqLow.type = 'lowshelf'; d.eqLow.frequency.value = 260;
          d.eqMid = ctx.createBiquadFilter(); d.eqMid.type = 'peaking'; d.eqMid.frequency.value = 1100; d.eqMid.Q.value = 0.85;
          d.eqHigh = ctx.createBiquadFilter(); d.eqHigh.type = 'highshelf'; d.eqHigh.frequency.value = 3800;
          d.djFilter = ctx.createBiquadFilter(); d.djFilter.type = 'allpass';
          d.deckGain = ctx.createGain(); d.deckGain.gain.value = 0.88;
          d.xfadeGain = ctx.createGain(); d.xfadeGain.gain.value = 0.8;
          d.analyser = ctx.createAnalyser(); d.analyser.fftSize = 256;
          d.node.connect(d.eqLow);
          d.eqLow.connect(d.eqMid);
          d.eqMid.connect(d.eqHigh);
          d.eqHigh.connect(d.djFilter);
          d.djFilter.connect(d.deckGain);
          d.deckGain.connect(d.xfadeGain);
          d.xfadeGain.connect(sumGain);
          d.deckGain.connect(d.analyser);
        }

        engineReady = true;
        if (globalEl.engineBadge) globalEl.engineBadge.textContent = `${deckA.engineMode} ×2`;
        decks.forEach(applyDeckMixer);
        return true;
      }

      async function loadDeckBuffer(d, buf, name) {
        await ensureEngine();
        d.peaks = computeWavePeaks(buf, 220);
        d.duration = buf.duration;
        d.pos = 0;
        d.loadedName = name;
        d.cues = [0, buf.duration * 0.25, buf.duration * 0.5, buf.duration * 0.75];
        d.post({ type: 'load', left: new Float32Array(buf.getChannelData(0)), right: new Float32Array(buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0)), sampleRate: buf.sampleRate });
        d.post({ type: 'pitch', rate: 1 + d.pitchPct });
        if (d.el.name) d.el.name.textContent = name;
        renderCues(d);
      }

      async function loadDeckSample(d, id) {
        const def = SAMPLE_DEFS.find((s) => s.id === id);
        if (!def) return;
        const key = `${id}:${Math.round(api.getBpm() || 96)}`;
        let buf = sampleCache.get(key);
        if (!buf) {
          buf = await synthBattleSample(id, api.getAudioContext()?.sampleRate || 48000, api.getBpm());
          sampleCache.set(key, buf);
        }
        await loadDeckBuffer(d, buf, def.label);
        if (d.el.samples) {
          for (const b of d.el.samples.querySelectorAll('button')) b.classList.toggle('active', b.dataset.sample === id);
        }
      }

      function renderCues(d) {
        if (!d.el.cues) return;
        d.el.cues.querySelectorAll('button[data-cue]').forEach((b) => {
          const i = Number(b.dataset.cue);
          const v = d.cues[i];
          b.classList.toggle('set', v != null);
          b.innerHTML = `<span>${i + 1}</span><small>${v != null ? formatTime(v) : '—'}</small>`;
        });
      }

      function drawPlatter(d) {
        const c = d.el.platter;
        if (!c) return;
        const size = 216;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (c.width !== size * dpr || c.height !== size * dpr) { c.width = size * dpr; c.height = size * dpr; }
        const ctx = c.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const cx = size / 2, cy = size / 2, r = 96;
        ctx.clearRect(0, 0, size, size);
        ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
        ctx.fillStyle = '#090e14'; ctx.fill();
        ctx.strokeStyle = d.accent; ctx.globalAlpha = 0.45; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;

        ctx.save(); ctx.translate(cx, cy); ctx.rotate(d.angle);
        const g = ctx.createRadialGradient(0, 0, 26, 0, 0, r);
        g.addColorStop(0, '#0d1117'); g.addColorStop(0.55, '#19202a'); g.addColorStop(1, '#0b0e13');
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
        for (let gr = 36; gr < r - 3; gr += 4.5) { ctx.beginPath(); ctx.arc(0, 0, gr, 0, Math.PI * 2); ctx.stroke(); }
        ctx.fillStyle = '#fff'; ctx.fillRect(-3, -r + 8, 6, 26);
        ctx.fillStyle = d.accent; ctx.fillRect(-1.5, -r + 36, 3, 18);
        ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fillStyle = d.accent; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fillStyle = '#111922'; ctx.fill();
        ctx.fillStyle = '#ffefd4'; ctx.font = '700 8px ui-monospace, monospace'; ctx.textAlign = 'center';
        ctx.fillText(`DECK ${d.id.toUpperCase()}`, 0, -5);
        ctx.fillStyle = d.accent; ctx.font = '600 6.5px ui-monospace, monospace'; ctx.fillText('EP-1200', 0, 12);
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fillStyle = '#dce4ee'; ctx.fill();
        ctx.restore();

        // Tonearm.
        const prog = d.duration > 0 ? clamp(d.pos / d.duration, 0, 1) : 0;
        ctx.save(); ctx.translate(size - 18, 22); ctx.rotate(0.32 + prog * 0.22);
        ctx.strokeStyle = '#9aa8b8'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-8, 128); ctx.stroke();
        ctx.fillStyle = d.accent; ctx.fillRect(-12, 125, 9, 14);
        ctx.restore();
      }

      function drawWave(d) {
        const c = d.el.wave;
        if (!c) return;
        const w = Math.max(180, Math.round(c.getBoundingClientRect().width || 240));
        const h = 34;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (c.width !== w * dpr || c.height !== h * dpr) { c.width = w * dpr; c.height = h * dpr; }
        const ctx = c.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(6,10,16,0.92)'; ctx.fillRect(0, 0, w, h);
        if (d.peaks) {
          const n = d.peaks.min.length;
          ctx.fillStyle = d.accent; ctx.globalAlpha = 0.72;
          for (let x = 0; x < w; x += 1) {
            const idx = Math.floor((x / w) * n);
            const lo = d.peaks.min[idx], hi = d.peaks.max[idx];
            ctx.fillRect(x, h / 2 - hi * (h * 0.42), 1, Math.max(1, (hi - lo) * (h * 0.42)));
          }
          ctx.globalAlpha = 1;
        }
        if (d.duration > 0) {
          d.cues.forEach((cv) => { if (cv != null) { ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.5; ctx.fillRect((cv / d.duration) * w, 0, 1.5, h); ctx.globalAlpha = 1; } });
          ctx.fillStyle = '#fff'; ctx.fillRect((d.pos / d.duration) * w - 1, 0, 2, h);
        }
      }

      function frame(now) {
        if (!dialog.open) { rafId = 0; return; }
        const dt = Math.min(0.08, (now - lastFrame) / 1000);
        lastFrame = now;
        for (const d of decks) {
          d.angle += d.vel * 3.49 * dt;
          drawPlatter(d);
          drawWave(d);
          if (d.el.playBtn) { d.el.playBtn.classList.toggle('active', d.playing); d.el.playBtn.textContent = d.playing ? 'Stop' : 'Play'; }
          if (d.el.time) d.el.time.textContent = `${formatTime(d.pos)} / ${formatTime(d.duration)}`;
          if (d.el.rpm) d.el.rpm.textContent = `${(d.vel * 33.3).toFixed(1)} RPM`;
          if (d.analyser && d.el.meter) {
            d.analyser.getFloatTimeDomainData(d.meterBuf);
            let s = 0; for (let i = 0; i < d.meterBuf.length; i += 1) s += d.meterBuf[i] * d.meterBuf[i];
            const db = 20 * Math.log10(Math.sqrt(s / d.meterBuf.length) + 1e-9);
            d.el.meter.style.width = `${Math.round(clamp((db + 60) / 60, 0, 1) * 100)}%`;
          }
        }
        rafId = requestAnimationFrame(frame);
      }

      function populateClips() {
        if (!globalEl.projectClipSelect) return;
        const proj = api.getProject();
        const opts = ['<option value="">Pick a project clip…</option>'];
        for (const t of (proj && proj.tracks) || []) {
          for (const c of t.clips) opts.push(`<option value="${c.id}">${t.name} — ${c.name}</option>`);
        }
        globalEl.projectClipSelect.innerHTML = opts.join('');
      }

      // Bind both decks identically.
      decks.forEach((d) => {
        if (d.el.samples) {
          d.el.samples.innerHTML = SAMPLE_DEFS.map((s) => `<button type="button" class="tt-sample-btn" data-sample="${s.id}" title="${s.detail}">${s.label}</button>`).join('');
          d.el.samples.addEventListener('click', (ev) => {
            const b = ev.target.closest('button[data-sample]');
            if (b) loadDeckSample(d, b.dataset.sample);
          });
        }
        if (d.el.platter) {
          let dragging = false, lastA = 0, lastX = 0, lastY = 0, lastT = 0;
          const ang = (ev) => { const r = d.el.platter.getBoundingClientRect(); return Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2)); };
          const onMove = (ev) => {
            if (!dragging || !d.post) return;
            const now = performance.now(), dt = Math.max(0.004, (now - lastT) / 1000);
            let da = ang(ev) - lastA; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
            const r = d.el.platter.getBoundingClientRect();
            const dist = Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2));
            const vel = clamp(dist > 22 ? da / (3.49 * dt) : ((ev.clientX - lastX) * 0.012 + (lastY - ev.clientY) * 0.018) / dt, -10, 10);
            d.post({ type: 'hand', down: true, vel });
            lastA = ang(ev); lastX = ev.clientX; lastY = ev.clientY; lastT = now;
          };
          const onUp = () => {
            if (!dragging) return;
            dragging = false; d.el.platter.classList.remove('scratching');
            window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
            if (d.post) d.post({ type: 'hand', down: false });
          };
          d.el.platter.addEventListener('pointerdown', async (ev) => {
            if (ev.button !== 0) return; ev.preventDefault(); await ensureEngine();
            dragging = true; lastA = ang(ev); lastX = ev.clientX; lastY = ev.clientY; lastT = performance.now();
            d.el.platter.classList.add('scratching'); d.post({ type: 'hand', down: true, vel: 0 });
            window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
          });
        }
        if (d.el.wave) {
          d.el.wave.addEventListener('pointerdown', async (ev) => {
            if (!d.duration) return; await ensureEngine();
            const r = d.el.wave.getBoundingClientRect();
            d.post({ type: 'cue', seconds: clamp((ev.clientX - r.left) / r.width, 0, 1) * d.duration, play: d.playing });
          });
        }
        if (d.el.playBtn) d.el.playBtn.addEventListener('click', async () => { await ensureEngine(); d.playing = !d.playing; d.post({ type: d.playing ? 'play' : 'stop' }); });
        if (d.el.brakeBtn) d.el.brakeBtn.addEventListener('click', async () => { await ensureEngine(); d.post({ type: 'brake' }); });
        if (d.el.backspinBtn) d.el.backspinBtn.addEventListener('click', async () => { await ensureEngine(); d.post({ type: 'backspin', velocity: 5.8 }); });
        if (d.el.syncBtn) d.el.syncBtn.addEventListener('click', async () => {
          await ensureEngine();
          const other = d === deckA ? deckB : deckA;
          d.pitchPct = other.pitchPct;
          if (d.el.pitch) d.el.pitch.value = String(d.pitchPct / PITCH_RANGES[d.pitchRangeIdx]);
          if (d.el.pitchVal) d.el.pitchVal.textContent = `${d.pitchPct >= 0 ? '+' : ''}${(d.pitchPct * 100).toFixed(1)}%`;
          d.post({ type: 'pitch', rate: 1 + d.pitchPct });
          api.showToast(`Deck ${d.id.toUpperCase()} synced to Deck ${other.id.toUpperCase()}.`, 'ok', 1400);
        });
        const nudge = (dir) => {
          if (!d.post) return;
          d.post({ type: 'pitch', rate: 1 + d.pitchPct + dir * 0.04 });
          window.setTimeout(() => d.post({ type: 'pitch', rate: 1 + d.pitchPct }), 160);
        };
        if (d.el.nudgeMinus) d.el.nudgeMinus.addEventListener('click', () => nudge(-1));
        if (d.el.nudgePlus) d.el.nudgePlus.addEventListener('click', () => nudge(1));

        const updPitch = () => {
          d.pitchPct = parseFloat(d.el.pitch?.value || '0') * PITCH_RANGES[d.pitchRangeIdx];
          if (d.el.pitchVal) d.el.pitchVal.textContent = `${d.pitchPct >= 0 ? '+' : ''}${(d.pitchPct * 100).toFixed(1)}%`;
          if (d.post) d.post({ type: 'pitch', rate: 1 + d.pitchPct });
        };
        if (d.el.pitch) { d.el.pitch.addEventListener('input', updPitch); d.el.pitch.addEventListener('dblclick', () => { d.el.pitch.value = '0'; updPitch(); }); }
        if (d.el.pitchRangeBtn) d.el.pitchRangeBtn.addEventListener('click', () => {
          d.pitchRangeIdx = (d.pitchRangeIdx + 1) % PITCH_RANGES.length;
          d.el.pitchRangeBtn.textContent = `±${Math.round(PITCH_RANGES[d.pitchRangeIdx] * 100)}%`;
          updPitch();
        });
        [d.el.eqLow, d.el.eqMid, d.el.eqHigh, d.el.filter, d.el.level].forEach((s) => {
          if (s) s.addEventListener('input', () => applyDeckMixer(d));
          if (s) s.addEventListener('dblclick', () => { s.value = s === d.el.level ? '0.88' : '0'; applyDeckMixer(d); });
        });
        [['low', d.el.killLow], ['mid', d.el.killMid], ['high', d.el.killHigh]].forEach(([k, b]) => {
          if (b) b.addEventListener('click', () => { d.kills[k] = !d.kills[k]; b.classList.toggle('active', d.kills[k]); applyDeckMixer(d); });
        });
        if (d.el.cutBtn) {
          d.el.cutBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); d.cutHeld = true; d.el.cutBtn.classList.add('active'); applyCrossfader(); });
          window.addEventListener('pointerup', () => { if (d.cutHeld) { d.cutHeld = false; d.el.cutBtn.classList.remove('active'); applyCrossfader(); } });
        }
        if (d.el.cues) d.el.cues.addEventListener('click', async (ev) => {
          const b = ev.target.closest('button[data-cue]');
          if (!b || !d.duration) return; await ensureEngine();
          const i = Number(b.dataset.cue);
          if (ev.shiftKey || d.cues[i] == null) { d.cues[i] = d.pos; renderCues(d); }
          else d.post({ type: 'cue', seconds: d.cues[i], play: d.playing });
        });
        if (d.el.rolls) {
          d.el.rolls.addEventListener('pointerdown', async (ev) => {
            const b = ev.target.closest('button[data-roll]');
            if (!b) return; ev.preventDefault(); await ensureEngine();
            const len = Math.max(0.06, (60 / clamp(api.getBpm() || 96, 40, 240)) * 4 * parseFloat(b.dataset.roll));
            d.activeRoll = b; b.classList.add('active');
            d.post({ type: 'loopRoll', active: true, start: d.pos, length: len });
          });
          window.addEventListener('pointerup', () => {
            if (!d.activeRoll) return;
            d.activeRoll.classList.remove('active'); d.activeRoll = null;
            if (d.post) d.post({ type: 'loopRoll', active: false });
          });
        }
        if (d.el.loadClipBtn) d.el.loadClipBtn.addEventListener('click', async () => {
          const id = globalEl.projectClipSelect?.value;
          let target = null;
          if (id) { for (const t of api.getProject().tracks || []) { const c = t.clips.find((x) => x.id === id); if (c) { target = c; break; } } }
          else { const s = api.getSelectedClip(); if (s) target = s.clip; }
          if (!target) { api.showToast('Pick a clip first.'); return; }
          const rec = api.getBuffers().get(target.bufferId);
          if (rec && rec.buffer) await loadDeckBuffer(d, rec.buffer, target.name);
        });
        if (d.el.loadFileBtn && d.el.fileInput) {
          d.el.loadFileBtn.addEventListener('click', () => d.el.fileInput.click());
          d.el.fileInput.addEventListener('change', async () => {
            const f = d.el.fileInput.files?.[0]; if (!f) return;
            try { await ensureEngine(); const buf = await api.getAudioContext().decodeAudioData(await f.arrayBuffer()); await loadDeckBuffer(d, buf, f.name.replace(/\.[^.]+$/, '')); }
            catch (e) { api.showToast('Could not decode audio file.', 'error', 3400); }
            d.el.fileInput.value = '';
          });
        }
      });

      if (globalEl.crossfader) globalEl.crossfader.addEventListener('input', applyCrossfader);
      if (globalEl.curveBtn) globalEl.curveBtn.addEventListener('click', () => { sharpCurve = !sharpCurve; globalEl.curveBtn.textContent = sharpCurve ? 'Sharp cut' : 'Smooth'; globalEl.curveBtn.classList.toggle('active', sharpCurve); applyCrossfader(); });
      if (globalEl.hamsterBtn) globalEl.hamsterBtn.addEventListener('click', () => { hamster = !hamster; globalEl.hamsterBtn.classList.toggle('active', hamster); applyCrossfader(); });
      if (globalEl.viewToggle) globalEl.viewToggle.addEventListener('click', () => {
        dualMode = !dualMode;
        dialog.classList.toggle('single-deck', !dualMode);
        globalEl.viewToggle.textContent = dualMode ? 'Dual Deck' : 'Single Deck';
        applyCrossfader();
      });

      async function stopMixRecording() {
        if (!recording) return;
        recording = false;
        if (globalEl.recBtn) { globalEl.recBtn.classList.remove('active'); globalEl.recBtn.textContent = 'Rec Mix to Track'; }
        if (globalEl.syncCheck?.checked && api.isProjectPlaying()) api.stopProjectSynced();
        const total = recChunksL.reduce((s, a) => s + a.length, 0);
        if (total < 1024) { if (globalEl.recStatus) globalEl.recStatus.textContent = 'Too short — nothing saved.'; return; }
        const ctx = api.getAudioContext();
        const buf = ctx.createBuffer(2, total, ctx.sampleRate);
        const dstL = buf.getChannelData(0), dstR = buf.getChannelData(1);
        let off = 0;
        for (let i = 0; i < recChunksL.length; i += 1) { dstL.set(recChunksL[i], off); dstR.set(recChunksR[i], off); off += recChunksL[i].length; }
        recChunksL = []; recChunksR = [];
        api.addRecordedClipToTrack(buf, `DJ Mix · ${deckA.loadedName} × ${deckB.loadedName}`, recStartPos);
        if (globalEl.recStatus) globalEl.recStatus.textContent = `Saved ${formatTime(buf.duration)} dual-deck mix!`;
      }

      if (globalEl.recBtn) globalEl.recBtn.addEventListener('click', async () => {
        if (recording) { await stopMixRecording(); return; }
        await ensureEngine();
        recChunksL = []; recChunksR = [];
        recStartPos = api.getPlayhead ? api.getPlayhead() : 0;
        recording = true;
        globalEl.recBtn.classList.add('active'); globalEl.recBtn.textContent = 'Stop Rec';
        if (globalEl.recStatus) globalEl.recStatus.textContent = 'Recording dual-deck mix…';
        if (globalEl.syncCheck?.checked && !api.isProjectPlaying()) api.playProjectSynced();
      });

      async function open() {
        populateClips();
        if (!dialog.open) dialog.showModal();
        if (!rafId) { lastFrame = performance.now(); rafId = requestAnimationFrame(frame); }
        await ensureEngine();
        if (!deckA.duration) await loadDeckSample(deckA, 'fresh');
        if (!deckB.duration) await loadDeckSample(deckB, 'break');
      }
      if (globalEl.openBtn) globalEl.openBtn.addEventListener('click', open);
      dialog.addEventListener('close', () => {
        if (recording) stopMixRecording();
        decks.forEach((d) => { d.playing = false; if (d.post) d.post({ type: 'stop' }); });
      });
      dialog.addEventListener('keydown', (ev) => {
        const tag = ev.target?.tagName?.toLowerCase() || '';
        if (tag === 'input' || tag === 'select') return;
        const k = String(ev.key || '').toLowerCase();
        if (k === 'c') { ev.preventDefault(); deckA.cutHeld = true; deckA.el.cutBtn?.classList.add('active'); applyCrossfader(); }
        if (k === 'v') { ev.preventDefault(); deckB.cutHeld = true; deckB.el.cutBtn?.classList.add('active'); applyCrossfader(); }
      });
      dialog.addEventListener('keyup', (ev) => {
        const k = String(ev.key || '').toLowerCase();
        if (k === 'c') { deckA.cutHeld = false; deckA.el.cutBtn?.classList.remove('active'); applyCrossfader(); }
        if (k === 'v') { deckB.cutHeld = false; deckB.el.cutBtn?.classList.remove('active'); applyCrossfader(); }
      });

      return {
        open,
        loadDeckSample: (which, id) => loadDeckSample(which === 'b' ? deckB : deckA, id),
        isReady: () => engineReady,
        getState: () => ({
          open: dialog.open,
          dualMode,
          deckA: { engine: deckA.engineMode, name: deckA.loadedName, duration: deckA.duration, pos: deckA.pos, playing: deckA.playing },
          deckB: { engine: deckB.engineMode, name: deckB.loadedName, duration: deckB.duration, pos: deckB.pos, playing: deckB.playing },
          crossfader: parseFloat(globalEl.crossfader?.value || '0.5'),
          recording
        })
      };
    }
  };
})();
