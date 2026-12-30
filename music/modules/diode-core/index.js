/* Excavationpro Studio — Analog Diode Core (Asymmetric Saturation + Supply Sag + Lissajous Core) */
import { clamp, createTapAnalyser, makeAsymmetricDiodeCurve, mountVisualModulePanel } from '../_shared/fx-visual-core.js';

const SPEC = {
  id: 'diode-core',
  xParam: 'drive', xMin: 0, xMax: 100, xLabel: 'Drive',
  yParam: 'sag', yMin: 0, yMax: 100, yLabel: 'Sag',
  renderVisual
};

export function renderVisual(ctx, w, h, t, params = {}) {
  const sec = (t.time || performance.now()) * 0.001;
  const drive = clamp(params.drive ?? 44, 0, 100) / 100;
  const sag = clamp(params.sag ?? 36, 0, 100) / 100;
  const bass = t.bass || 0.28;
  const mid = t.mid || 0.24;
  const rms = t.rms || 0.18;
  const kick = t.kickHit || 0;

  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.41;

  const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.76);
  bg.addColorStop(0, '#321c07');
  bg.addColorStop(0.5, '#13090a');
  bg.addColorStop(1, '#040307');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Expanding electromagnetic pulse rings.
  for (let r = 0; r < 3; r += 1) {
    const u = ((sec * 0.55 + r * 0.33) % 1);
    ctx.strokeStyle = r % 2 === 0 ? '#ffe478' : '#ff6e54';
    ctx.globalAlpha = (1 - u) * (0.24 + kick * 0.35 + bass * 0.16);
    ctx.lineWidth = Math.max(1.5, (1 - u) * 5);
    ctx.beginPath(); ctx.arc(cx, cy, u * maxR * 1.35, 0, Math.PI * 2); ctx.stroke();
  }

  // 3D-projected rotating harmonic plasma torus knot!
  const rotY = sec * (0.48 + drive * 0.45);
  const rotX = sec * 0.28 + sag * 0.6;
  const cyA = Math.cos(rotY), syA = Math.sin(rotY);
  const cxA = Math.cos(rotX), sxA = Math.sin(rotX);
  const fov = maxR * 3.1;
  ctx.beginPath();
  const knotSteps = 128;
  for (let i = 0; i <= knotSteps; i += 1) {
    const u = (i / knotSteps) * Math.PI * 2;
    const kr = maxR * (0.56 + 0.22 * Math.cos(3 * u) + bass * 0.08);
    let x = kr * Math.cos(2 * u);
    let y = kr * Math.sin(2 * u);
    let z = maxR * 0.28 * Math.sin(3 * u);
    let x1 = x * cyA + z * syA, z1 = -x * syA + z * cyA; x = x1; z = z1;
    let y1 = y * cxA - z * sxA, z2 = y * sxA + z * cxA;
    const sc = fov / (fov + z2 + maxR * 0.8);
    const px = cx + x * sc, py = cy + y1 * sc;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = 'rgba(255,110,68,0.28)';
  ctx.lineWidth = Math.max(9, maxR * 0.085);
  ctx.stroke();
  ctx.strokeStyle = '#ffda78';
  ctx.lineWidth = Math.max(2, maxR * 0.018);
  ctx.stroke();

  // 3-layer chromatic Lissajous hysteresis loops driven by live timeWave!
  const loopCols = ['#ffe882', '#ff7152', '#ffd1a8'];
  for (let loop = 0; loop < 3; loop += 1) {
    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const wav = t.timeWave && t.timeWave.length ? t.timeWave[i % t.timeWave.length] * 0.55 : 0;
      const sx = Math.sin(a * (2 + (loop % 2)) + sec * (1.1 + drive * 1.2) + loop * 0.4) * (0.72 + drive * 0.25) + wav * 0.34;
      const sy = Math.tanh((Math.sin(a * 3 + sec * 0.85 + loop * 1.1) + sag * 0.42 * Math.cos(a)) * (1.2 + drive * 2.0));
      const px = cx + sx * maxR * (0.86 + bass * 0.14);
      const py = cy + sy * maxR * (0.78 + mid * 0.16);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = loopCols[loop];
    ctx.globalAlpha = 0.22 + rms * 0.25;
    ctx.lineWidth = Math.max(5, w / 220);
    ctx.stroke();
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = Math.max(1.5, w / 480);
    ctx.stroke();
  }

  // High-voltage jagged electric plasma arcs crackling across the core on kicks/snares!
  const arcCount = kick > 0.35 || drive > 0.5 ? 4 : 2;
  for (let ar = 0; ar < arcCount; ar += 1) {
    const a0 = sec * 2.3 + ar * (Math.PI * 2 / arcCount);
    const a1 = a0 + 1.8 + Math.sin(sec * 7 + ar) * 0.7;
    const x0 = cx + Math.cos(a0) * maxR * 0.18, y0 = cy + Math.sin(a0) * maxR * 0.18;
    const x1 = cx + Math.cos(a1) * maxR * 0.82, y1 = cy + Math.sin(a1) * maxR * 0.82;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let s = 1; s < 8; s += 1) {
      const f = s / 8;
      const jit = Math.sin(sec * 42 + s * 7.3 + ar * 13) * maxR * (0.09 + kick * 0.08 + drive * 0.06);
      ctx.lineTo(x0 + (x1 - x0) * f + jit, y0 + (y1 - y0) * f - jit * 0.7);
    }
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = '#fff9d6';
    ctx.globalAlpha = 0.45 + kick * 0.45;
    ctx.lineWidth = Math.max(1.4, w / 520);
    ctx.stroke();
  }

  // Incandescent diode plasma core.
  const cr = maxR * (0.17 + drive * 0.09 + bass * 0.08 + kick * 0.06);
  const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, cr * 2.6);
  cg.addColorStop(0, '#ffffff');
  cg.addColorStop(0.28, '#ffe478');
  cg.addColorStop(0.62, 'rgba(255,106,58,0.42)');
  cg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.arc(cx, cy, cr * 2.6, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();

  const bump = context.createBiquadFilter();
  bump.type = 'lowshelf';
  bump.frequency.value = 180;

  const driveGain = context.createGain();
  const shaper = context.createWaveShaper();
  shaper.oversample = '2x';

  const sagComp = context.createDynamicsCompressor();
  sagComp.attack.value = 0.012;
  sagComp.release.value = 0.28;
  sagComp.knee.value = 20;

  const toneLp = context.createBiquadFilter();
  toneLp.type = 'lowpass';

  input.connect(dry);
  dry.connect(output);
  input.connect(bump);
  bump.connect(driveGain);
  driveGain.connect(shaper);
  shaper.connect(sagComp);
  sagComp.connect(toneLp);
  toneLp.connect(wet);
  wet.connect(output);

  const tap = createTapAnalyser(context, 512);
  if (tap) output.connect(tap.node);
  let lastDrive = -1;

  function update(next = {}) {
    const drive = clamp(next.drive ?? 44, 0, 100) / 100;
    const sag = clamp(next.sag ?? 36, 0, 100) / 100;
    const tone = clamp(next.tone ?? 72, 0, 100) / 100;
    const mix = clamp(next.mix ?? 54, 0, 100) / 100;

    bump.gain.value = 0.3 + drive * 1.4;
    driveGain.gain.value = 1.0 + drive * 0.75;
    sagComp.threshold.value = -6 - sag * 22;
    sagComp.ratio.value = 2 + sag * 6;
    toneLp.frequency.value = 2200 + tone * 14500;
    if (Math.abs(drive - lastDrive) > 0.01) {
      shaper.curve = makeAsymmetricDiodeCurve(drive);
      lastDrive = drive;
    }
    dry.gain.value = 1 - mix;
    wet.gain.value = mix * (0.86 / (1 + drive * 0.38));
  }

  function readVisual() {
    return tap ? tap.read() : null;
  }

  function destroy() {
    [input, dry, wet, bump, driveGain, shaper, sagComp, toneLp, output, tap?.node]
      .filter(Boolean)
      .forEach((n) => { try { n.disconnect(); } catch (e) { /* ok */ } });
  }

  update(options.params || {});
  return { input, output, update, readVisual, destroy };
}

export function mountPanel(container, api) {
  mountVisualModulePanel(container, api, SPEC);
}
