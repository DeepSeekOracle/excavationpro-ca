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
  const rms = t.rms || 0.18;
  const bass = t.bass || 0.24;
  const kick = t.kickHit || 0;

  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.45;
  const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#321124');
  bg.addColorStop(0.45, '#12081a');
  bg.addColorStop(1, '#03030a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Swirling cosmic vortex spiral arms.
  const arms = 4;
  const armCols = ['#ff7d5e', '#ffd166', '#5ef5c3', '#8cd3ff'];
  for (let a = 0; a < arms; a += 1) {
    ctx.beginPath();
    for (let s = 0; s <= 48; s += 1) {
      const u = s / 48;
      const r = u * maxR * (1.05 + bass * 0.12);
      const ang = (a / arms) * Math.PI * 2 + u * (3.2 + orbit * 2.0) - sec * (0.35 + shimmer * 0.28);
      const px = cx + Math.cos(ang) * r * 1.15;
      const py = cy + Math.sin(ang) * r * 0.85;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = armCols[a];
    ctx.globalAlpha = 0.08 + shimmer * 0.10;
    ctx.lineWidth = Math.max(10, maxR * 0.12);
    ctx.stroke();
    ctx.globalAlpha = 0.28 + rms * 0.22;
    ctx.lineWidth = Math.max(1.5, w / 460);
    ctx.stroke();
  }

  // Kick-driven expanding gravitational shockwave rings.
  for (let wv = 0; wv < 4; wv += 1) {
    const u = ((sec * 0.42 + wv * 0.25) % 1);
    const rr = u * maxR * 1.18;
    ctx.strokeStyle = wv % 2 === 0 ? '#5ef5c3' : '#ff9a76';
    ctx.globalAlpha = (1 - u) * (0.28 + kick * 0.35 + bass * 0.18);
    ctx.lineWidth = Math.max(1.5, (1 - u) * 4.5);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr * 1.12, rr * 0.84, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 40 depth-layered glowing planets with curved velocity trails & constellation filaments.
  const count = 40;
  const pts = [];
  for (let i = 0; i < count; i += 1) {
    const ring = i % 4;
    const speed = (0.30 + ring * 0.18) * (1.45 - orbit * 0.85);
    const dir = ring % 2 === 0 ? 1 : -1;
    const ang = (i / count) * Math.PI * 2 + sec * speed * dir;
    const amp = t.fft ? t.fft[Math.min(t.fft.length - 1, 2 + i * 5)] / 255 : (0.25 + 0.15 * Math.sin(sec * 2 + i));
    const rad = maxR * (0.22 + ring * 0.21) + amp * maxR * (0.09 + fb * 0.08);
    const px = cx + Math.cos(ang) * rad * 1.14;
    const py = cy + Math.sin(ang) * rad * 0.82;
    const depth = 0.55 + 0.45 * Math.sin(ang);
    const col = armCols[ring];
    pts.push({ px, py, col, amp, depth, ring, ang, rad, dir });

    // Velocity trail arc.
    ctx.beginPath();
    const trailArc = 0.36 * dir * (0.5 + speed);
    for (let k = 0; k <= 6; k += 1) {
      const ta = ang - trailArc * (k / 6);
      const tx = cx + Math.cos(ta) * rad * 1.14;
      const ty = cy + Math.sin(ta) * rad * 0.82;
      if (k === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
    }
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.26 * depth;
    ctx.lineWidth = Math.max(1.2, 3.2 * depth);
    ctx.stroke();
  }

  // Constellation filaments linking neighboring rhythmic taps.
  ctx.lineWidth = 1;
  for (let i = 0; i < count; i += 2) {
    const a = pts[i];
    const b = pts[(i + 5) % count];
    ctx.strokeStyle = a.col;
    ctx.globalAlpha = 0.12 + a.amp * 0.24 * shimmer;
    ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
  }

  // Radiant planet cores (fast radial gradient bloom — zero slow shadowBlur!).
  for (let i = 0; i < count; i += 1) {
    const p = pts[i];
    const pr = Math.max(2.6, (w / 220) * (1.1 + p.amp * 1.9 + fb * 0.5) * p.depth);
    const pg = ctx.createRadialGradient(p.px, p.py, 0.5, p.px, p.py, pr * 2.8);
    pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.32, p.col); pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55 + p.amp * 0.45;
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.arc(p.px, p.py, pr * 2.8, 0, Math.PI * 2); ctx.fill();
  }

  // Central pulsar singularity core.
  const coreR = Math.max(10, maxR * (0.14 + bass * 0.08 + kick * 0.06));
  const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, coreR * 2.8);
  cg.addColorStop(0, '#ffffff');
  cg.addColorStop(0.22, '#ffe89c');
  cg.addColorStop(0.50, 'rgba(255,105,82,0.52)');
  cg.addColorStop(0.78, 'rgba(94,245,195,0.18)');
  cg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.arc(cx, cy, coreR * 2.8, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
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
