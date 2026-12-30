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
  const rms = t.rms || 0.16;
  const bass = t.bass || 0.22;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#041418');
  bg.addColorStop(0.5, '#071b24');
  bg.addColorStop(1, '#091022');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 5 flowing liquid-glass capillary pipes reacting smoothly to wobble & prism shimmer.
  const pipes = 5;
  const colors = ['#5ef5d5', '#38e8ff', '#89a8ff', '#7affd4', '#ffd88a'];
  for (let p = 0; p < pipes; p += 1) {
    const f = (p + 0.5) / pipes;
    const baseY = h * (0.20 + f * 0.60);
    const amp = h * (0.04 + visc * 0.07 + bass * 0.05) * (p % 2 === 0 ? 1 : -1);
    const pipeThick = Math.max(8, h * (0.055 + rms * 0.025));

    // Outer glass sheath.
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const u = i / 40;
      const x = u * w;
      const y = baseY + Math.sin(u * Math.PI * (2.2 + p * 0.4) + sec * (1.2 + visc * 2.2) + p * 1.1) * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(200, 245, 255, 0.12)';
    ctx.lineWidth = pipeThick + 4;
    ctx.stroke();

    // Glowing liquid core flowing through pipe.
    ctx.strokeStyle = colors[p];
    ctx.globalAlpha = 0.42 + prism * 0.44 + (t.high || 0.15) * 0.28;
    ctx.lineWidth = pipeThick * 0.52;
    ctx.shadowColor = colors[p];
    ctx.shadowBlur = 16 + prism * 14;
    ctx.stroke();

    // Traveling specular fluid bubbles.
    for (let b = 0; b < 3; b += 1) {
      const bu = ((sec * (0.14 + p * 0.04 + prism * 0.12) + b * 0.33 + p * 0.17) % 1);
      const bx = bu * w;
      const by = baseY + Math.sin(bu * Math.PI * (2.2 + p * 0.4) + sec * (1.2 + visc * 2.2) + p * 1.1) * amp;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.62;
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(2.2, pipeThick * 0.18), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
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
