/* Excavationpro Studio — Iron Dynamic EQ (Parallel Iron Low-End + Presence + Air Spectrometer) */
import { clamp, createTapAnalyser, makeIronHysteresisCurve, mountVisualModulePanel } from '../_shared/fx-visual-core.js';

const SPEC = {
  id: 'iron-eq',
  xParam: 'ironFreq', xMin: 60, xMax: 500, xLabel: 'Iron Hz',
  yParam: 'ironDrive', yMin: 0, yMax: 100, yLabel: 'Iron Drive',
  renderVisual
};

export function renderVisual(ctx, w, h, t, params = {}) {
  const sec = (t.time || performance.now()) * 0.001;
  const freqNorm = (clamp(params.ironFreq ?? 160, 60, 500) - 60) / 440;
  const drive = clamp(params.ironDrive ?? 48, 0, 100) / 100;
  const midTrim = clamp(params.midTrim ?? 1, -8, 8);
  const air = clamp(params.air ?? 2, -6, 9);
  const bass = t.bass || 0.28;
  const ironFrac = 0.16 + freqNorm * 0.30;

  // Molten iron forge backdrop.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#090a14');
  bg.addColorStop(0.45, '#120b0d');
  bg.addColorStop(1, '#1e0f07');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Highlighted Iron saturation heat curtain.
  const ironX = w * ironFrac;
  const ig = ctx.createLinearGradient(0, 0, ironX * 1.2, 0);
  ig.addColorStop(0, `rgba(255,140,48,${0.26 + drive * 0.28 + bass * 0.16})`);
  ig.addColorStop(1, 'rgba(255,140,48,0)');
  ctx.fillStyle = ig;
  ctx.fillRect(0, 0, ironX * 1.2, h);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 12 depth-receding 3D perspective FFT waterfall mountain horizon slices!
  const slices = 12;
  const horizonY = h * 0.26;
  const floorY = h * 0.94;
  for (let s = slices - 1; s >= 0; s -= 1) {
    const depth = (s + 0.4 + ((sec * 1.6) % 1)) / slices;
    const persp = Math.pow(depth, 1.55);
    const baseY = horizonY + (floorY - horizonY) * persp;
    const spanW = w * (0.50 + 0.56 * persp);
    const x0 = (w - spanW) * 0.5;
    const ampScale = h * (0.10 + 0.22 * persp);

    ctx.beginPath();
    const pts = 40;
    for (let i = 0; i <= pts; i += 1) {
      const u = i / pts;
      const binIdx = Math.min((t.fft ? t.fft.length - 1 : 63), Math.floor(u * 96) + 1);
      const live = t.fft ? t.fft[binIdx] / 255 : (0.24 + 0.22 * Math.sin(u * 10 + sec * 2.5));
      const wave = live * (0.65 + 0.35 * Math.sin(sec * 2.2 - s * 0.55 + u * 6.0));
      const py = baseY - wave * ampScale;
      const px = x0 + u * spanW;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    const alpha = clamp(0.18 + persp * 0.65, 0.14, 0.85);
    const lg = ctx.createLinearGradient(x0, 0, x0 + spanW, 0);
    lg.addColorStop(0, `rgba(255,165,68,${alpha})`);
    lg.addColorStop(clamp(ironFrac, 0.15, 0.6), `rgba(255,212,118,${alpha * 0.95})`);
    lg.addColorStop(1, `rgba(86,210,255,${alpha * 0.88})`);
    ctx.strokeStyle = lg;
    ctx.lineWidth = Math.max(1.4, 1.2 + persp * 2.6);
    ctx.stroke();
  }

  // Rising molten forge ember sparks inside Iron band.
  for (let e = 0; e < 26; e += 1) {
    const eu = (sec * (0.22 + (e % 5) * 0.08) + e * 0.17) % 1;
    const ex = (Math.sin(e * 47.3) * 0.5 + 0.5) * ironX * 1.15 + Math.sin(sec * 2.5 + e) * 14;
    const ey = h * (1 - eu);
    const er = Math.max(1.5, (1 - eu) * (2.5 + drive * 3.2));
    ctx.fillStyle = e % 2 === 0 ? `rgba(255,215,120,${(1 - eu) * 0.85})` : `rgba(255,118,48,${(1 - eu) * 0.78})`;
    ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.fill();
  }

  // Razor-sharp multi-pass Bezier EQ curve + illuminated control nodes (IRON, MID, AIR).
  const evalEqY = (u) => {
    const lowBump = Math.exp(-Math.pow((u - freqNorm * 0.42) * 5.2, 2)) * (drive * 0.25 + bass * 0.12);
    const midBump = Math.exp(-Math.pow((u - 0.52) * 4.5, 2)) * (midTrim / 24);
    const airLift = Math.max(0, (u - 0.62) / 0.38) * (air / 26);
    return h * (0.50 - lowBump - midBump - airLift);
  };
  ctx.beginPath();
  for (let i = 0; i <= 72; i += 1) {
    const u = i / 72;
    const px = u * w, py = evalEqY(u);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = 'rgba(255,152,58,0.38)';
  ctx.lineWidth = Math.max(8, w / 120);
  ctx.stroke();
  ctx.strokeStyle = '#ffe5ae';
  ctx.lineWidth = Math.max(2.2, w / 360);
  ctx.stroke();

  const nodes = [
    { u: clamp(freqNorm * 0.42, 0.08, 0.42), col: '#ffaa58', lbl: 'IRON' },
    { u: 0.52, col: '#ffe699', lbl: 'MID' },
    { u: 0.86, col: '#6bdcff', lbl: 'AIR' }
  ];
  nodes.forEach((nd) => {
    const nx = nd.u * w, ny = evalEqY(nd.u);
    const nr = Math.max(8, w * 0.014);
    const ng = ctx.createRadialGradient(nx, ny, 1, nx, ny, nr * 2.2);
    ng.addColorStop(0, '#ffffff'); ng.addColorStop(0.35, nd.col); ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng;
    ctx.beginPath(); ctx.arc(nx, ny, nr * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = `700 ${Math.max(10, Math.round(w * 0.016))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(nd.lbl, nx, ny - nr * 1.35);
  });

  ctx.restore();
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();

  const ironLp = context.createBiquadFilter();
  ironLp.type = 'lowpass';
  ironLp.Q.value = 0.7;
  const ironDriveGain = context.createGain();
  const ironShaper = context.createWaveShaper();
  ironShaper.oversample = '2x';
  const ironReturnHp = context.createBiquadFilter();
  ironReturnHp.type = 'highpass';
  ironReturnHp.frequency.value = 70;
  ironReturnHp.Q.value = 0.707;
  const ironMix = context.createGain();

  const midEq = context.createBiquadFilter();
  midEq.type = 'peaking';
  midEq.frequency.value = 1350;
  midEq.Q.value = 0.9;

  const airEq = context.createBiquadFilter();
  airEq.type = 'highshelf';
  airEq.frequency.value = 7200;

  // Main dry tonal path + parallel Iron low-end transformer path.
  input.connect(midEq);
  midEq.connect(airEq);
  airEq.connect(output);

  input.connect(ironLp);
  ironLp.connect(ironDriveGain);
  ironDriveGain.connect(ironShaper);
  ironShaper.connect(ironReturnHp);
  ironReturnHp.connect(ironMix);
  ironMix.connect(output);

  const tap = createTapAnalyser(context, 512);
  if (tap) output.connect(tap.node);
  let lastDrive = -1;

  function update(next = {}) {
    const freq = clamp(next.ironFreq ?? 160, 60, 500);
    const drive = clamp(next.ironDrive ?? 48, 0, 100) / 100;
    const midTrim = clamp(next.midTrim ?? 1, -8, 8);
    const air = clamp(next.air ?? 2, -6, 9);

    ironLp.frequency.value = freq;
    ironDriveGain.gain.value = 1 + drive * 0.75;
    ironMix.gain.value = drive * 0.20;
    midEq.gain.value = midTrim;
    airEq.gain.value = air;
    output.gain.value = clamp(1 / (1 + drive * 0.24 + Math.max(0, midTrim) * 0.032 + Math.max(0, air) * 0.024), 0.56, 1.0);
    if (Math.abs(drive - lastDrive) > 0.01) {
      ironShaper.curve = makeIronHysteresisCurve(drive);
      lastDrive = drive;
    }
  }

  function readVisual() {
    return tap ? tap.read() : null;
  }

  function destroy() {
    [input, ironLp, ironDriveGain, ironShaper, ironReturnHp, ironMix, midEq, airEq, output, tap?.node]
      .filter(Boolean)
      .forEach((n) => { try { n.disconnect(); } catch (e) { /* ok */ } });
  }

  update(options.params || {});
  return { input, output, update, readVisual, destroy };
}

export function mountPanel(container, api) {
  mountVisualModulePanel(container, api, SPEC);
}
