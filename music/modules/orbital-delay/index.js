/* Excavationpro Studio — Orbital Grains (4-Tap Polyrhythmic Delay + 24-Planet Constellation Visualizer) */
import { clamp, createTapAnalyser, mountVisualModulePanel } from '../_shared/fx-visual-core.js';

const SPEC = {
  id: 'orbital-delay',
  xParam: 'orbit', xMin: 0, xMax: 100, xLabel: 'Orbit',
  yParam: 'feedback', yMin: 0, yMax: 85, yLabel: 'Feedback',
  renderVisual
};

export function renderVisual(ctx, w, h, t, params = {}) {
  const sec = (t.time || performance.now()) * 0.001;
  const orbit = clamp(params.orbit ?? 48, 0, 100) / 100;
  const fb = clamp(params.feedback ?? 44, 0, 85) / 85;
  const shimmer = clamp(params.shimmer ?? 58, 0, 100) / 100;
  const rms = t.rms || 0.16;
  const bass = t.bass || 0.2;

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 8, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
  bg.addColorStop(0, '#291018');
  bg.addColorStop(0.55, '#0e0712');
  bg.addColorStop(1, '#04040a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.44;

  // Concentric 16-step clock rings + emerald boundary ring.
  for (let r = 1; r <= 4; r += 1) {
    ctx.strokeStyle = r === 2 ? 'rgba(94, 245, 195, 0.45)' : 'rgba(255, 145, 110, 0.15)';
    ctx.lineWidth = r === 2 ? Math.max(1.8, w / 360) : Math.max(1, w / 520);
    ctx.beginPath();
    ctx.arc(cx, cy, (maxR * r) / 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 24 orbiting planets grouped into 4 rhythmic delay taps.
  const planets = 24;
  const palette = ['#ff7d5e', '#ffd166', '#5ef5c3', '#8cd3ff'];
  for (let i = 0; i < planets; i += 1) {
    const ring = i % 4;
    const speed = (0.35 + ring * 0.24) * (1.5 - orbit * 0.9);
    const angle = (i / planets) * Math.PI * 2 + sec * speed * (ring % 2 === 0 ? 1 : -1);
    const amp = t.fft ? t.fft[Math.min(t.fft.length - 1, 2 + i * 7)] / 255 : (0.24 + 0.18 * Math.sin(sec * 2.4 + i));
    const rad = maxR * (0.26 + ring * 0.22) + amp * maxR * 0.14 * (0.4 + fb);
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad * 0.9;
    const col = palette[ring];

    // Orbital strand connecting planet to neighboring grain tap.
    if (i % 2 === 0) {
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.14 + amp * 0.28 * shimmer;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.stroke();
    }

    const pr = Math.max(2.6, (w / 170) * (1.0 + amp * 2.0 + fb * 0.7));
    ctx.save();
    ctx.globalAlpha = 0.55 + amp * 0.45;
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 10 + amp * 16;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Glowing center gravity core (freeze pulse).
  const coreR = Math.max(7, maxR * (0.14 + bass * 0.08 + rms * 0.04));
  const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, coreR * 2.1);
  cg.addColorStop(0, '#fff7dc');
  cg.addColorStop(0.32, '#ff7d5e');
  cg.addColorStop(0.68, 'rgba(94, 245, 195, 0.24)');
  cg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 2.1, 0, Math.PI * 2);
  ctx.fill();
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();
  const merger = context.createChannelMerger(2);
  const shimmerFilter = context.createBiquadFilter();
  shimmerFilter.type = 'bandpass';
  shimmerFilter.Q.value = 0.9;

  const taps = [0.25, 0.375, 0.5, 0.75].map((ratio, idx) => {
    const d = context.createDelay(1.2);
    const g = context.createGain();
    const fb = context.createGain();
    input.connect(shimmerFilter);
    shimmerFilter.connect(d);
    d.connect(fb);
    fb.connect(d);
    d.connect(g);
    g.connect(merger, 0, idx % 2);
    return { d, g, fb, ratio };
  });

  // Cross-feedback ring for lush orbiting echoes.
  taps[0].d.connect(taps[2].fb);
  taps[1].d.connect(taps[3].fb);

  const wetHp = context.createBiquadFilter();
  wetHp.type = 'highpass';
  wetHp.frequency.value = 180;
  wetHp.Q.value = 0.707;

  input.connect(dry);
  dry.connect(output);
  merger.connect(wetHp);
  wetHp.connect(wet);
  wet.connect(output);

  const tap = createTapAnalyser(context, 512);
  if (tap) output.connect(tap.node);

  function update(next = {}) {
    const orbit = clamp(next.orbit ?? 48, 0, 100) / 100;
    const fb = clamp(next.feedback ?? 44, 0, 85) / 100;
    const shimmer = clamp(next.shimmer ?? 58, 0, 100) / 100;
    const mix = clamp(next.mix ?? 42, 0, 100) / 100;
    const baseSec = 0.14 + orbit * 0.56;
    taps.forEach((tp, i) => {
      tp.d.delayTime.value = clamp(baseSec * tp.ratio, 0.04, 1.15);
      tp.fb.gain.value = clamp(fb * (0.62 - i * 0.04), 0, 0.68);
      tp.g.gain.value = 0.34 - i * 0.03;
    });
    shimmerFilter.frequency.value = 700 + shimmer * 3200;
    dry.gain.value = 1 - mix * 0.45;
    wet.gain.value = mix * 0.52;
  }

  function readVisual() {
    return tap ? tap.read() : null;
  }

  function destroy() {
    taps.forEach((tp) => {
      [tp.d, tp.g, tp.fb].forEach((n) => { try { n.disconnect(); } catch (e) { /* ok */ } });
    });
    [input, dry, wet, merger, wetHp, shimmerFilter, output, tap?.node].filter(Boolean)
      .forEach((n) => { try { n.disconnect(); } catch (e) { /* ok */ } });
  }

  update(options.params || {});
  return { input, output, update, readVisual, destroy };
}

export function mountPanel(container, api) {
  mountVisualModulePanel(container, api, SPEC);
}
