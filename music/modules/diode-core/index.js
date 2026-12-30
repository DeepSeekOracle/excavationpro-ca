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
  const rms = t.rms || 0.16;

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#2a1c08');
  bg.addColorStop(0.55, '#120a09');
  bg.addColorStop(1, '#050408');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.41;

  // Dual glowing Lissajous hysteresis loops.
  for (let loop = 0; loop < 2; loop += 1) {
    ctx.save();
    ctx.strokeStyle = loop === 0 ? '#ffe478' : '#ff6e54';
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 16 + drive * 16;
    ctx.lineWidth = Math.max(2.2, w / 230);
    ctx.globalAlpha = 0.55 + (loop === 0 ? rms : bass) * 0.42;
    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const wav = t.timeWave && t.timeWave.length ? t.timeWave[i % t.timeWave.length] * 0.55 : 0;
      const sx = Math.sin(a * (2 + loop) + sec * (1.2 + drive * 1.4)) * (0.72 + drive * 0.28) + wav * 0.35;
      const sy = Math.tanh((Math.sin(a * 3 + sec * 0.9 + loop) + sag * 0.45 * Math.cos(a)) * (1.2 + drive * 2.2));
      const px = cx + sx * maxR * (0.85 + bass * 0.16);
      const py = cy + sy * maxR * (0.78 + mid * 0.16);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Hot incandescent diode plasma core.
  const cr = maxR * (0.16 + drive * 0.1 + bass * 0.08);
  const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, cr * 2.4);
  cg.addColorStop(0, '#fff9d6');
  cg.addColorStop(0.35, '#ffe478');
  cg.addColorStop(0.7, 'rgba(255, 110, 68, 0.32)');
  cg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, cr * 2.4, 0, Math.PI * 2);
  ctx.fill();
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
