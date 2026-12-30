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
  const rms = t.rms || 0.20;
  const bass = t.bass || 0.26;
  const gr1 = clamp((rms * 1.9 + bass * 0.55) * (0.38 + squash), 0, 1);
  const gr2 = clamp(((t.kickHit || rms) * 1.2 + rms * 0.7) * (0.38 + peak), 0, 1);

  // Brushed obsidian analog rack faceplate.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#191410');
  bg.addColorStop(0.5, '#0c0b0e');
  bg.addColorStop(1, '#1a120b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,220,175,0.025)';
  for (let y = 0; y < h; y += Math.max(3, Math.round(h / 90))) ctx.fillRect(0, y, w, 1);

  const cx = w * 0.5;
  const cy = h * 0.52;
  const tubeW = Math.min(w * 0.52, h * 0.92, 560);
  const tubeH = Math.min(h * 0.36, tubeW * 0.38);
  const rx = cx - tubeW * 0.5;
  const ry = cy - tubeH * 0.5;

  // Ambient warm tube backlight bleed onto chassis.
  const bleed = ctx.createRadialGradient(cx, cy, tubeH * 0.2, cx, cy, tubeW * 0.85);
  bleed.addColorStop(0, `rgba(255,148,48,${0.26 + drive * 0.28 + gr1 * 0.22})`);
  bleed.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bleed;
  ctx.fillRect(0, 0, w, h);

  // Metallic end-caps anchoring the vacuum tube.
  const capW = Math.max(16, tubeW * 0.08);
  [rx - capW * 0.65, rx + tubeW - capW * 0.35].forEach((mx) => {
    const cg = ctx.createLinearGradient(0, ry, 0, ry + tubeH);
    cg.addColorStop(0, '#6a6560'); cg.addColorStop(0.3, '#c8c2ba'); cg.addColorStop(0.65, '#3b3733'); cg.addColorStop(1, '#1d1a18');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.roundRect(mx, ry + tubeH * 0.14, capW, tubeH * 0.72, 6); ctx.fill();
  });

  // Curved glass vacuum tube envelope + internal metal anode plates.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(rx, ry, tubeW, tubeH, tubeH * 0.44);
  ctx.fillStyle = 'rgba(255,175,92,0.08)';
  ctx.fill();
  ctx.clip();

  // Dark internal twin anode plates.
  ctx.fillStyle = 'rgba(42,36,34,0.72)';
  ctx.fillRect(rx + tubeW * 0.16, ry + tubeH * 0.14, tubeW * 0.68, tubeH * 0.14);
  ctx.fillRect(rx + tubeW * 0.16, ry + tubeH * 0.72, tubeW * 0.68, tubeH * 0.14);

  // Incandescent plasma core reacting to drive + opto GR.
  const heat = 0.32 + drive * 0.45 + gr1 * 0.45;
  const fg = ctx.createRadialGradient(cx, cy, 4, cx, cy, tubeW * 0.56);
  fg.addColorStop(0, `rgba(255,248,200,${clamp(heat, 0.3, 0.98)})`);
  fg.addColorStop(0.38, `rgba(255,148,48,${clamp(heat * 0.72, 0.2, 0.8)})`);
  fg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fg;
  ctx.fillRect(rx, ry, tubeW, tubeH);

  // Live glowing oscilloscope waveform ribbon inside the glass!
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  for (let i = 0; i <= 56; i += 1) {
    const u = i / 56;
    const px = rx + 20 + u * (tubeW - 40);
    const wv = t.timeWave && t.timeWave.length
      ? t.timeWave[Math.floor(u * (t.timeWave.length - 1))] * (tubeH * 0.74)
      : Math.sin(u * 18 + sec * 5.2) * tubeH * (0.14 + bass * 0.18);
    const py = cy + clamp(wv, -tubeH * 0.36, tubeH * 0.36);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = 'rgba(255,140,42,0.52)';
  ctx.lineWidth = Math.max(6, tubeH * 0.08);
  ctx.stroke();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = Math.max(2, tubeH * 0.022);
  ctx.stroke();

  // Top & bottom curved specular glass reflections.
  const spec = ctx.createLinearGradient(0, ry, 0, ry + tubeH * 0.32);
  spec.addColorStop(0, 'rgba(255,255,255,0.42)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(rx + 18, ry + 6, tubeW - 36, tubeH * 0.24);
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,224,170,0.58)';
  ctx.lineWidth = Math.max(2, w / 360);
  ctx.beginPath(); ctx.roundRect(rx, ry, tubeW, tubeH, tubeH * 0.44); ctx.stroke();

  // Twin Backlit Vintage Analog VU Meter Dials (OPTO & PEAK)!
  const dialR = Math.min(w * 0.145, h * 0.22, 130);
  if (w >= 260) {
    const drawVuDial = (dx, dy, val, label) => {
      const dw = dialR * 1.65;
      const dh = dialR * 1.15;
      // Backlit parchment glow face.
      const face = ctx.createRadialGradient(dx, dy + dh * 0.1, 4, dx, dy, dw * 0.72);
      face.addColorStop(0, '#fff2c4');
      face.addColorStop(0.68, '#d9b56c');
      face.addColorStop(1, '#614620');
      ctx.save();
      ctx.fillStyle = face;
      ctx.strokeStyle = '#3c342b';
      ctx.lineWidth = Math.max(4, dw * 0.04);
      ctx.beginPath(); ctx.roundRect(dx - dw * 0.5, dy - dh * 0.5, dw, dh, 12); ctx.fill(); ctx.stroke();
      ctx.clip();

      // Curved dB scale ticks (black normal, crimson +3 dB redline).
      const pivotX = dx;
      const pivotY = dy + dh * 0.44;
      const scaleR = dh * 0.74;
      for (let k = 0; k <= 10; k += 1) {
        const u = k / 10;
        const ang = -Math.PI * 0.78 + u * (Math.PI * 0.56);
        const r0 = scaleR * (k % 2 === 0 ? 0.80 : 0.87);
        ctx.strokeStyle = k >= 8 ? '#b81d18' : '#261d14';
        ctx.lineWidth = k % 2 === 0 ? 2.2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(pivotX + Math.cos(ang) * r0, pivotY + Math.sin(ang) * r0);
        ctx.lineTo(pivotX + Math.cos(ang) * scaleR, pivotY + Math.sin(ang) * scaleR);
        ctx.stroke();
      }
      ctx.fillStyle = '#2c2116';
      ctx.font = `800 ${Math.max(9, Math.round(dw * 0.11))}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(label, dx, dy + dh * 0.12);

      // Moving analog VU needle!
      const nAng = -Math.PI * 0.78 + clamp(val, 0.04, 0.98) * (Math.PI * 0.56);
      ctx.strokeStyle = '#191410';
      ctx.lineWidth = Math.max(1.8, dw * 0.016);
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX + Math.cos(nAng) * (scaleR * 0.98), pivotY + Math.sin(nAng) * (scaleR * 0.98));
      ctx.stroke();
      ctx.restore();
    };
    const sideOffset = tubeW * 0.5 + dialR * 1.15;
    if (sideOffset + dialR * 0.85 < w * 0.5) {
      drawVuDial(cx - sideOffset, cy, gr1, 'OPTO');
      drawVuDial(cx + sideOffset, cy, gr2, 'PEAK');
    } else {
      drawVuDial(cx - dialR * 1.0, ry + tubeH + dialR * 0.82, gr1, 'OPTO');
      drawVuDial(cx + dialR * 1.0, ry + tubeH + dialR * 0.82, gr2, 'PEAK');
    }
  }

  // Segmented LED Gain-Reduction bar above tube.
  const segs = 24;
  const barY = ry - Math.max(20, h * 0.075);
  const sw = (tubeW - (segs - 1) * 3) / segs;
  const lit = Math.round(clamp((gr1 + gr2) * 0.52, 0.05, 1) * segs);
  for (let i = 0; i < segs; i += 1) {
    ctx.fillStyle = i < lit ? (i > 18 ? '#ff5538' : (i > 13 ? '#ffc354' : '#ffe699')) : 'rgba(255,255,255,0.09)';
    ctx.fillRect(rx + i * (sw + 3), barY, Math.max(2, sw), 7);
  }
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
