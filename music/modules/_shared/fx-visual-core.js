/* Excavationpro Studio v3.0.0 — Shared Visual FX Core
   Clean-room Web Audio DSP utilities, OfflineAudioContext-safe analyser taps,
   and shared interactive HiDPI canvas mounter used by all 7 visual FX modules
   in both Music Architect (Add-ons tab) and Live DJ Show. */

export const VISUAL_FX_CREDIT = {
  label: 'Tomislav Rupić / Pixel Records desktop VSTs',
  url: 'https://tomislavrupic.github.io/Possessed-Plugins/'
};

export const VISUAL_FX_CATALOG = [
  {
    id: 'stereo-orbit',
    name: 'Stereo Orbit',
    short: 'Orbit',
    accent: '#8cb8ff',
    accent2: '#4cf0e2',
    xParam: 'pan', xMin: -100, xMax: 100, xLabel: 'Pan',
    yParam: 'width', yMin: 0, yMax: 200, yLabel: 'Width',
    defaultMix: 0.62,
    vibes: ['chill', 'rnb', 'edm', 'hiphop', 'rock']
  },
  {
    id: 'orbital-delay',
    name: 'Orbital Grains',
    short: 'Grains',
    accent: '#ff7d5e',
    accent2: '#ffd166',
    xParam: 'orbit', xMin: 0, xMax: 100, xLabel: 'Orbit',
    yParam: 'feedback', yMin: 0, yMax: 85, yLabel: 'Feedback',
    defaultMix: 0.44,
    vibes: ['edm', 'chill', 'rnb']
  },
  {
    id: 'dual-strata',
    name: 'Dual Strata Comp',
    short: 'Strata',
    accent: '#ffc374',
    accent2: '#ff7a45',
    xParam: 'drive', xMin: 0, xMax: 100, xLabel: 'Drive',
    yParam: 'squash', yMin: 0, yMax: 100, yLabel: 'Squash',
    defaultMix: 0.65,
    vibes: ['hiphop', 'rock', 'edm']
  },
  {
    id: 'tape-drift',
    name: 'Tape Drift',
    short: 'Drift',
    accent: '#63f2e3',
    accent2: '#89a8ff',
    xParam: 'viscosity', xMin: 0, xMax: 100, xLabel: 'Viscosity',
    yParam: 'prism', yMin: 0, yMax: 100, yLabel: 'Prism',
    defaultMix: 0.48,
    vibes: ['rnb', 'chill', 'hiphop']
  },
  {
    id: 'iron-eq',
    name: 'Iron Dynamic EQ',
    short: 'Iron',
    accent: '#ffaa6b',
    accent2: '#ffd89c',
    xParam: 'ironFreq', xMin: 60, xMax: 500, xLabel: 'Iron Hz',
    yParam: 'ironDrive', yMin: 0, yMax: 100, yLabel: 'Iron Drive',
    defaultMix: 0.6,
    vibes: ['hiphop', 'rock', 'rnb', 'edm']
  },
  {
    id: 'diode-core',
    name: 'Analog Diode Core',
    short: 'Diode',
    accent: '#ffe478',
    accent2: '#ff6e54',
    xParam: 'drive', xMin: 0, xMax: 100, xLabel: 'Drive',
    yParam: 'sag', xMin: 0, yMax: 100, yLabel: 'Sag',
    defaultMix: 0.52,
    vibes: ['rock', 'hiphop', 'edm']
  },
  {
    id: 'space-heads',
    name: 'Space Tape Echo',
    short: 'Space',
    accent: '#bfa6ff',
    accent2: '#56e8ff',
    xParam: 'speed', xMin: 35, xMax: 165, xLabel: 'Speed',
    yParam: 'space', yMin: 0, yMax: 100, yLabel: 'Space',
    defaultMix: 0.46,
    vibes: ['chill', 'rnb', 'edm']
  }
];

export function clamp(value, min, max) {
  const n = Number(value);
  return Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
}

export function isOfflineContext(context) {
  return typeof OfflineAudioContext !== 'undefined' && context instanceof OfflineAudioContext;
}

/** Safe analyser tap that becomes a no-op during OfflineAudioContext WAV export. */
export function createTapAnalyser(context, fftSize = 512) {
  if (!context || isOfflineContext(context) || typeof context.createAnalyser !== 'function') {
    return null;
  }
  const an = context.createAnalyser();
  an.fftSize = fftSize;
  an.smoothingTimeConstant = 0.72;
  const freq = new Uint8Array(an.frequencyBinCount);
  const time = new Float32Array(an.fftSize);
  return {
    node: an,
    read() {
      an.getByteFrequencyData(freq);
      an.getFloatTimeDomainData(time);
      let sum = 0;
      let peak = 0;
      let bassSum = 0;
      let midSum = 0;
      let highSum = 0;
      for (let i = 0; i < time.length; i += 1) {
        const v = time[i];
        sum += v * v;
        const av = Math.abs(v);
        if (av > peak) peak = av;
      }
      const n = freq.length;
      const bEnd = Math.max(2, Math.floor(n * 0.1));
      const mEnd = Math.max(bEnd + 2, Math.floor(n * 0.42));
      for (let i = 0; i < bEnd; i += 1) bassSum += freq[i];
      for (let i = bEnd; i < mEnd; i += 1) midSum += freq[i];
      for (let i = mEnd; i < n; i += 1) highSum += freq[i];
      const rms = Math.sqrt(sum / Math.max(1, time.length));
      return {
        time: performance.now(),
        rms,
        peak,
        bass: (bassSum / Math.max(1, bEnd)) / 255,
        mid: (midSum / Math.max(1, mEnd - bEnd)) / 255,
        high: (highSum / Math.max(1, n - mEnd)) / 255,
        fft: freq,
        timeWave: time,
        playing: rms > 0.0025
      };
    }
  };
}

export function makeSoftClipCurve(drive = 0.5, samples = 1024) {
  const curve = new Float32Array(samples);
  const k = 1 + drive * 6.5;
  const norm = Math.tanh(k);
  for (let i = 0; i < samples; i += 1) {
    const x = (i / (samples - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * k) / norm;
  }
  return curve;
}

export function makeAsymmetricDiodeCurve(drive = 0.5, bias = 0.18, samples = 1024) {
  const curve = new Float32Array(samples);
  const k = 1.4 + drive * 8.5;
  for (let i = 0; i < samples; i += 1) {
    const x = (i / (samples - 1)) * 2 - 1;
    const pos = Math.tanh((x + bias) * k);
    const neg = Math.tanh((x - bias * 0.45) * k * 0.78);
    const y = x >= 0 ? pos : neg;
    curve[i] = clamp(y * 0.96, -1, 1);
  }
  return curve;
}

export function makeIronHysteresisCurve(drive = 0.5, samples = 1024) {
  const curve = new Float32Array(samples);
  const k = 1.2 + drive * 5.2;
  for (let i = 0; i < samples; i += 1) {
    const x = (i / (samples - 1)) * 2 - 1;
    const s = Math.tanh(x * k);
    const h = 0.08 * drive * Math.sin(x * Math.PI * 2);
    curve[i] = clamp(s + h * (1 - x * x), -1, 1);
  }
  return curve;
}

/** Synthesizes a multi-tap stereo chamber impulse response for tape-to-space echo reverb. */
export function makeTapeImpulse(context, seconds = 2.4, decay = 2.2, taps = 8) {
  const rate = context.sampleRate || 44100;
  const len = Math.max(1024, Math.floor(rate * seconds));
  const buf = context.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch += 1) {
    const d = buf.getChannelData(ch);
    let seed = (ch === 0 ? 1337 : 7331) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };
    for (let i = 0; i < len; i += 1) {
      const env = Math.pow(1 - i / len, decay);
      d[i] = rand() * env * 0.34;
    }
    // Distinct early reflection taps mimicking an 8-tap chamber network.
    for (let k = 0; k < taps; k += 1) {
      const frac = 0.02 + (k / Math.max(1, taps)) * 0.34 + (ch * 0.017);
      const idx = Math.min(len - 1, Math.floor(frac * len));
      const amp = (0.48 - k * 0.04) * (k % 2 === ch ? 1 : 0.72);
      d[idx] += amp;
      if (idx + 1 < len) d[idx + 1] += amp * 0.45;
    }
  }
  return buf;
}

/** Generates subtle animated fallback telemetry when paused in Studio or idle mode. */
export function makeIdleTelemetry(now = performance.now()) {
  const sec = now * 0.001;
  return {
    time: now,
    rms: 0.14 + 0.06 * Math.sin(sec * 1.4),
    peak: 0.24 + 0.08 * Math.sin(sec * 2.1),
    bass: 0.28 + 0.14 * (Math.sin(sec * 1.1) * 0.5 + 0.5),
    mid: 0.24 + 0.12 * (Math.cos(sec * 1.5) * 0.5 + 0.5),
    high: 0.18 + 0.10 * (Math.sin(sec * 2.3) * 0.5 + 0.5),
    kickHit: 0.18 * Math.pow(Math.max(0, Math.sin(sec * 2.2)), 4),
    fft: null,
    timeWave: null,
    playing: false
  };
}

/** Reusable interactive Studio Add-ons canvas mounter with drag X/Y live control. */
export function mountVisualModulePanel(container, api, spec) {
  if (!container) return;
  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'ep-fx-canvas-wrap';
  const canvas = document.createElement('canvas');
  canvas.className = 'ep-fx-canvas';
  canvas.width = 520;
  canvas.height = 272;
  const hint = document.createElement('div');
  hint.className = 'ep-fx-canvas-hint';
  hint.textContent = `Drag to shape ${spec.xLabel} / ${spec.yLabel}`;
  wrap.appendChild(canvas);
  wrap.appendChild(hint);
  container.appendChild(wrap);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let dragging = false;
  let rafId = 0;

  const applyPointer = (ev) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ux = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
    const uy = clamp(1 - (ev.clientY - rect.top) / rect.height, 0, 1);
    const xVal = Math.round(spec.xMin + ux * (spec.xMax - spec.xMin));
    const yVal = Math.round(spec.yMin + uy * (spec.yMax - spec.yMin));
    if (typeof api.setParam === 'function') {
      api.setParam(spec.xParam, xVal);
      api.setParam(spec.yParam, yVal);
    }
  };

  canvas.addEventListener('pointerdown', (ev) => {
    dragging = true;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    applyPointer(ev);
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (dragging) applyPointer(ev);
  });
  const endDrag = () => { dragging = false; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  const draw = () => {
    if (!container.isConnected) {
      if (rafId) cancelAnimationFrame(rafId);
      return;
    }
    const insts = typeof api.getInstances === 'function' ? api.getInstances() : [];
    const liveRec = insts && insts[0] && insts[0].instance;
    const t = liveRec && typeof liveRec.readVisual === 'function'
      ? (liveRec.readVisual() || makeIdleTelemetry())
      : makeIdleTelemetry();
    const params = typeof api.getParams === 'function' ? (api.getParams() || {}) : {};
    spec.renderVisual(ctx, canvas.width, canvas.height, t, params);
    rafId = requestAnimationFrame(draw);
  };
  rafId = requestAnimationFrame(draw);
}
