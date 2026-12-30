/* Excavationpro Studio — Dual Strata Comp (Opto + Discrete Peak + Transformer Glass Tube) */
import { clamp, createTapAnalyser, makeSoftClipCurve, mountVisualModulePanel } from '../_shared/fx-visual-core.js';

const SPEC = {
  id: 'dual-strata',
  xParam: 'drive', xMin: 0, xMax: 100, xLabel: 'Drive',
  yParam: 'squash', yMin: 0, yMax: 100, yLabel: 'Squash',
  renderVisual
};

export function renderVisual(ctx, w, h, t, params = {}) {
  const sec = (t.time || performance.now()) * 0.001;
  const squash = clamp(params.squash ?? 48, 0, 100) / 100;
  const drive = clamp(params.drive ?? 36, 0, 100) / 100;
  const peak = clamp(params.peak ?? 42, 0, 100) / 100;
  const rms = t.rms || 0.18;
  const bass = t.bass || 0.25;
  const gr1 = clamp((rms * 1.9 + bass * 0.6) * (0.4 + squash), 0, 1);
  const gr2 = clamp(((t.peak || rms) * 1.6) * (0.4 + peak), 0, 1);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#140f0a');
  bg.addColorStop(0.55, '#0b0a0c');
  bg.addColorStop(1, '#1a1108');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const tubeW = Math.min(w * 0.62, 420);
  const tubeH = Math.min(h * 0.34, 130);

  // Horizontal glass vacuum transformer tube housing.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 210, 140, 0.38)';
  ctx.lineWidth = Math.max(2, w / 280);
  const rx = cx - tubeW * 0.5;
  const ry = cy - tubeH * 0.5;
  ctx.beginPath();
  ctx.roundRect(rx, ry, tubeW, tubeH, tubeH * 0.5);
  ctx.fillStyle = 'rgba(255, 165, 68, 0.06)';
  ctx.fill();
  ctx.stroke();

  // Heated filament glow inside tube scaled by transformer drive & RMS!
  const heat = 0.25 + drive * 0.5 + gr1 * 0.45;
  const fg = ctx.createRadialGradient(cx, cy, 4, cx, cy, tubeW * 0.52);
  fg.addColorStop(0, `rgba(255, 240, 175, ${clamp(heat * 0.92, 0.2, 0.95)})`);
  fg.addColorStop(0.45, `rgba(255, 138, 42, ${clamp(heat * 0.65, 0.15, 0.72)})`);
  fg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.roundRect(rx + 6, ry + 6, tubeW - 12, tubeH - 12, tubeH * 0.45);
  ctx.fill();

  // Internal dual compression strata waveforms.
  ctx.strokeStyle = '#ffe5a3';
  ctx.lineWidth = Math.max(2, w / 280);
  ctx.beginPath();
  for (let i = 0; i <= 48; i += 1) {
    const u = i / 48;
    const px = rx + 18 + u * (tubeW - 36);
    const wave = t.timeWave && t.timeWave.length
      ? t.timeWave[Math.floor(u * (t.timeWave.length - 1))] * (tubeH * 0.72)
      : Math.sin(u * 16 + sec * 5.2) * tubeH * (0.14 + bass * 0.18);
    const py = cy + clamp(wave, -tubeH * 0.36, tubeH * 0.36);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();

  // Twin Amber Gain-Reduction Lamps flanking the glass tube.
  const drawLamp = (lx, ly, val, label) => {
    const r = Math.max(10, Math.min(w, h) * 0.085);
    const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, r * 2.1);
    lg.addColorStop(0, `rgba(255, 245, 200, ${0.3 + val * 0.7})`);
    lg.addColorStop(0.45, `rgba(255, 162, 52, ${0.18 + val * 0.65})`);
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(lx, ly, r * 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 200, 120, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(lx, ly, r * 0.72, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 224, 170, 0.75)';
    ctx.font = `700 ${Math.max(10, Math.round(w * 0.022))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly + r * 1.48);
  };
  drawLamp(cx - tubeW * 0.58, cy, gr1, 'OPTO');
  drawLamp(cx + tubeW * 0.58, cy, gr2, 'PEAK');

  // Top compression gain-reduction bar arcs.
  const barY = ry - Math.max(18, h * 0.08);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(rx, barY, tubeW, 6);
  ctx.fillStyle = '#ffc374';
  ctx.fillRect(rx, barY, tubeW * clamp((gr1 + gr2) * 0.55, 0.06, 1), 6);
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();

  const opto = context.createDynamicsCompressor();
  opto.knee.value = 18;
  opto.attack.value = 0.028;
  opto.release.value = 0.34;

  const peakComp = context.createDynamicsCompressor();
  peakComp.knee.value = 6;
  peakComp.attack.value = 0.003;
  peakComp.release.value = 0.09;

  const driveGain = context.createGain();
  const shaper = context.createWaveShaper();
  shaper.oversample = '2x';
  const makeup = context.createGain();

  input.connect(dry);
  dry.connect(output);
  input.connect(opto);
  opto.connect(peakComp);
  peakComp.connect(driveGain);
  driveGain.connect(shaper);
  shaper.connect(makeup);
  makeup.connect(wet);
  wet.connect(output);

  const tap = createTapAnalyser(context, 512);
  if (tap) output.connect(tap.node);
  let lastDrive = -1;

  function update(next = {}) {
    const squash = clamp(next.squash ?? 48, 0, 100) / 100;
    const peak = clamp(next.peak ?? 42, 0, 100) / 100;
    const drive = clamp(next.drive ?? 36, 0, 100) / 100;
    const mix = clamp(next.mix ?? 80, 0, 100) / 100;

    opto.threshold.value = -8 - squash * 24;
    opto.ratio.value = 2.0 + squash * 4.5;
    peakComp.threshold.value = -4 - peak * 18;
    peakComp.ratio.value = 4.0 + peak * 8.0;
    driveGain.gain.value = 0.95 + drive * 0.55;
    makeup.gain.value = clamp(0.90 / (1 + drive * 0.48 + squash * 0.42), 0.44, 0.92);
    if (Math.abs(drive - lastDrive) > 0.01) {
      shaper.curve = makeSoftClipCurve(drive * 0.42);
      lastDrive = drive;
    }
    dry.gain.value = 1 - mix;
    wet.gain.value = mix * 0.86;
  }

  function readVisual() {
    return tap ? tap.read() : null;
  }

  function destroy() {
    [input, dry, wet, opto, peakComp, driveGain, shaper, makeup, output, tap?.node]
      .filter(Boolean)
      .forEach((n) => { try { n.disconnect(); } catch (e) { /* ok */ } });
  }

  update(options.params || {});
  return { input, output, update, readVisual, destroy };
}

export function mountPanel(container, api) {
  mountVisualModulePanel(container, api, SPEC);
}
