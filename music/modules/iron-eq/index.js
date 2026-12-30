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

  ctx.fillStyle = '#0a090e';
  ctx.fillRect(0, 0, w, h);

  // Highlighted Iron band curtain where low end hits transformer.
  const ironX = w * (0.14 + freqNorm * 0.34);
  const ig = ctx.createLinearGradient(0, 0, ironX, 0);
  ig.addColorStop(0, `rgba(255, 148, 66, ${0.22 + drive * 0.28 + bass * 0.2})`);
  ig.addColorStop(1, 'rgba(255, 148, 66, 0.0)');
  ctx.fillStyle = ig;
  ctx.fillRect(0, 0, ironX, h);

  // Subtle logarithmic frequency grid.
  ctx.strokeStyle = 'rgba(255, 225, 185, 0.09)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i += 1) {
    ctx.beginPath(); ctx.moveTo((w / 6) * i, 0); ctx.lineTo((w / 6) * i, h); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5); ctx.stroke();

  // Dual-trace harmonic FFT bars behind curve.
  const bars = 40;
  const bw = w / bars;
  for (let i = 0; i < bars; i += 1) {
    const u = i / bars;
    const amp = t.fft
      ? t.fft[Math.min(t.fft.length - 1, Math.floor(u * 120) + 1)] / 255
      : (0.2 + 0.24 * Math.sin(u * 9 + sec * 2.5));
    const bh = amp * h * 0.58;
    ctx.fillStyle = u < (ironX / w) ? 'rgba(255, 168, 92, 0.55)' : 'rgba(130, 188, 255, 0.32)';
    ctx.fillRect(i * bw + 1, h - bh, Math.max(2, bw - 2), bh);
  }

  // Smooth EQ response trace curve.
  ctx.save();
  ctx.strokeStyle = '#ffbf7a';
  ctx.lineWidth = Math.max(2.6, w / 210);
  ctx.shadowColor = '#ff8c38';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  for (let i = 0; i <= 64; i += 1) {
    const u = i / 64;
    const lowBump = Math.exp(-Math.pow((u - freqNorm * 0.4) * 5.2, 2)) * (drive * 0.28 + bass * 0.14);
    const midBump = Math.exp(-Math.pow((u - 0.52) * 4.5, 2)) * (midTrim / 24);
    const airLift = Math.max(0, (u - 0.62) / 0.38) * (air / 26);
    const py = h * (0.54 - lowBump - midBump - airLift);
    if (i === 0) ctx.moveTo(u * w, py);
    else ctx.lineTo(u * w, py);
  }
  ctx.stroke();

  // Glowing Iron frequency node marker.
  const ny = h * (0.54 - drive * 0.28 - bass * 0.14);
  ctx.fillStyle = '#fff5dc';
  ctx.beginPath();
  ctx.arc(ironX * 0.72, ny, Math.max(6, w * 0.012), 0, Math.PI * 2);
  ctx.fill();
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
