/* Excavationpro Studio — Tape Drift (Liquid Wow/Flutter + Prism Air + Glass Capillary Pipes) */
import { clamp, createTapAnalyser, makeSoftClipCurve, mountVisualModulePanel } from '../_shared/fx-visual-core.js';

const SPEC = {
  id: 'tape-drift',
  xParam: 'viscosity', xMin: 0, xMax: 100, xLabel: 'Viscosity',
  yParam: 'prism', yMin: 0, yMax: 100, yLabel: 'Prism',
  renderVisual
};

export function renderVisual(ctx, w, h, t, params = {}) {
  const sec = (t.time || performance.now()) * 0.001;
  const visc = clamp(params.viscosity ?? 42, 0, 100) / 100;
  const prism = clamp(params.prism ?? 54, 0, 100) / 100;
  const rms = t.rms || 0.18;
  const bass = t.bass || 0.24;
  const high = t.high || 0.16;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#04121b');
  bg.addColorStop(0.5, '#071d29');
  bg.addColorStop(1, '#0d0d22');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 7 layered iridescent ferrofluid silk ribbons with chromatic RGB separation!
  const ribbons = 7;
  const pal = ['#5ef5d5', '#38e8ff', '#89a8ff', '#c99bff', '#ffd88a', '#4cf0e2', '#ff99c8'];
  for (let p = 0; p < ribbons; p += 1) {
    const f = (p + 0.5) / ribbons;
    const baseY = h * (0.18 + f * 0.64);
    const amp = h * (0.045 + visc * 0.08 + bass * 0.055) * (p % 2 === 0 ? 1 : -1);
    const thick = Math.max(6, h * (0.04 + rms * 0.025));

    const trace = (shiftX, yOff) => {
      ctx.beginPath();
      for (let i = 0; i <= 52; i += 1) {
        const u = i / 52;
        const x = u * w;
        const y = baseY + yOff
          + Math.sin(u * Math.PI * (2.2 + p * 0.35) + sec * (1.1 + visc * 1.9) + p * 1.1 + shiftX) * amp
          + Math.cos(u * Math.PI * 5.0 - sec * 1.7 + p) * amp * 0.24;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
    };

    // Chromatic bloom edge + glowing silk core.
    trace(0.08, -2);
    ctx.strokeStyle = 'rgba(80,235,255,0.16)';
    ctx.lineWidth = thick * 1.4;
    ctx.stroke();

    trace(0, 0);
    ctx.strokeStyle = pal[p];
    ctx.globalAlpha = 0.28 + prism * 0.36 + high * 0.22;
    ctx.lineWidth = thick * 0.55;
    ctx.stroke();
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = Math.max(1.6, thick * 0.14);
    ctx.stroke();

    // Floating refractive specular bubbles traveling along each ribbon.
    for (let b = 0; b < 3; b += 1) {
      const bu = (sec * (0.11 + p * 0.025 + prism * 0.1) + b * 0.33 + p * 0.19) % 1;
      const bx = bu * w;
      const by = baseY
        + Math.sin(bu * Math.PI * (2.2 + p * 0.35) + sec * (1.1 + visc * 1.9) + p * 1.1) * amp
        + Math.cos(bu * Math.PI * 5.0 - sec * 1.7 + p) * amp * 0.24;
      const br = Math.max(3, thick * 0.35);
      const bg2 = ctx.createRadialGradient(bx, by, 0.5, bx, by, br * 2.1);
      bg2.addColorStop(0, '#ffffff'); bg2.addColorStop(0.35, pal[p]); bg2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = bg2;
      ctx.beginPath(); ctx.arc(bx, by, br * 2.1, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Dual translucent spinning magnetic tape reels + vibrating live tape strand!
  const reelR = Math.min(w * 0.14, h * 0.22, 120);
  const reelY = h * 0.50;
  const reelL = w * 0.24;
  const reelRgt = w * 0.76;
  const flutter = Math.sin(sec * 7.2) * visc * 0.08 + Math.cos(sec * 1.6) * visc * 0.12;
  const rot = sec * (0.95 + prism * 0.45) + flutter;

  // Tape strand stretched between reels with subtle flutter vibration.
  ctx.beginPath();
  for (let i = 0; i <= 28; i += 1) {
    const u = i / 28;
    const x = reelL + u * (reelRgt - reelL);
    const y = reelY - reelR * 0.85 + Math.sin(u * Math.PI) * Math.sin(sec * 16 + u * 8) * (4 + visc * 10 + bass * 8);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = '#73f7e8';
  ctx.lineWidth = Math.max(2, w / 460);
  ctx.stroke();

  const drawReel = (rx, ry, phase) => {
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(rot + phase);
    ctx.globalAlpha = 0.48;
    ctx.strokeStyle = '#89f5ff';
    ctx.lineWidth = Math.max(2.2, reelR * 0.04);
    ctx.beginPath(); ctx.arc(0, 0, reelR, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,216,138,0.55)';
    ctx.beginPath(); ctx.arc(0, 0, reelR * 0.62, 0, Math.PI * 2); ctx.stroke();
    for (let s = 0; s < 3; s += 1) {
      const a = (s / 3) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * reelR * 0.24, Math.sin(a) * reelR * 0.24);
      ctx.lineTo(Math.cos(a) * reelR * 0.92, Math.sin(a) * reelR * 0.92);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawReel(reelL, reelY, 0);
  drawReel(reelRgt, reelY, 0.7);

  ctx.restore();
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();

  const delay = context.createDelay(0.12);
  delay.delayTime.value = 0.024;
  const wowLfo = context.createOscillator();
  const flutterLfo = context.createOscillator();
  const wowDepth = context.createGain();
  const flutterDepth = context.createGain();
  wowLfo.type = 'sine';
  flutterLfo.type = 'triangle';
  wowLfo.frequency.value = 0.58;
  flutterLfo.frequency.value = 4.6;

  wowLfo.connect(wowDepth);
  flutterLfo.connect(flutterDepth);
  wowDepth.connect(delay.delayTime);
  flutterDepth.connect(delay.delayTime);
  try {
    wowLfo.start(0);
    flutterLfo.start(0);
  } catch (e) { /* ok */ }

  const prismShelf = context.createBiquadFilter();
  prismShelf.type = 'highshelf';
  prismShelf.frequency.value = 3400;

  const toneLp = context.createBiquadFilter();
  toneLp.type = 'lowpass';
  toneLp.frequency.value = 12000;

  const shaper = context.createWaveShaper();
  shaper.oversample = '2x';

  input.connect(dry);
  dry.connect(output);
  input.connect(delay);
  delay.connect(shaper);
  shaper.connect(prismShelf);
  prismShelf.connect(toneLp);
  toneLp.connect(wet);
  wet.connect(output);

  const tap = createTapAnalyser(context, 512);
  if (tap) output.connect(tap.node);
  let lastWarm = -1;

  function update(next = {}) {
    const visc = clamp(next.viscosity ?? 42, 0, 100) / 100;
    const prism = clamp(next.prism ?? 54, 0, 100) / 100;
    const warmth = clamp(next.warmth ?? 38, 0, 100) / 100;
    const mix = clamp(next.mix ?? 50, 0, 100) / 100;

    wowDepth.gain.value = 0.0003 + visc * 0.0023;
    flutterDepth.gain.value = 0.0001 + visc * 0.0006;
    wowLfo.frequency.value = 0.38 + visc * 0.75;
    prismShelf.gain.value = -1.0 + prism * 4.2;
    toneLp.frequency.value = 16500 - warmth * 7500;
    if (Math.abs(warmth - lastWarm) > 0.01) {
      shaper.curve = makeSoftClipCurve(0.10 + warmth * 0.32);
      lastWarm = warmth;
    }
    output.gain.value = clamp(1 / (1 + warmth * 0.62 + Math.max(0, prismShelf.gain.value) * 0.05), 0.48, 0.96);
    dry.gain.value = 1 - mix;
    wet.gain.value = mix;
  }

  function readVisual() {
    return tap ? tap.read() : null;
  }

  function destroy() {
    try { wowLfo.stop(); } catch (e) { /* ok */ }
    try { flutterLfo.stop(); } catch (e) { /* ok */ }
    [wowLfo, flutterLfo, wowDepth, flutterDepth, input, dry, wet, delay, shaper, prismShelf, toneLp, output, tap?.node]
      .filter(Boolean)
      .forEach((n) => { try { n.disconnect(); } catch (e) { /* ok */ } });
  }

  update(options.params || {});
  return { input, output, update, readVisual, destroy };
}

export function mountPanel(container, api) {
  mountVisualModulePanel(container, api, SPEC);
}
