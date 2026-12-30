/* Excavationpro Studio — Space Tape Echo (3-Head Tape Delay + 8-Tap Stereo Chamber Reverb) */
import { clamp, createTapAnalyser, makeTapeImpulse, mountVisualModulePanel } from '../_shared/fx-visual-core.js';

const SPEC = {
  id: 'space-heads',
  xParam: 'speed', xMin: 35, xMax: 165, xLabel: 'Speed',
  yParam: 'space', yMin: 0, yMax: 100, yLabel: 'Space',
  renderVisual
};

export function renderVisual(ctx, w, h, t, params = {}) {
  const sec = (t.time || performance.now()) * 0.001;
  const speed = clamp(params.speed ?? 100, 35, 165) / 100;
  const wear = clamp(params.wear ?? 32, 0, 100) / 100;
  const space = clamp(params.space ?? 52, 0, 100) / 100;
  const bass = t.bass || 0.25;
  const rms = t.rms || 0.18;
  const kick = t.kickHit || 0;

  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.54;
  const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.78);
  bg.addColorStop(0, '#22184a');
  bg.addColorStop(0.45, '#0b0e22');
  bg.addColorStop(1, '#020309');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Infinite radial star-streak lines rushing outward from vanishing point.
  for (let s = 0; s < 36; s += 1) {
    const ang = (s / 36) * Math.PI * 2 + Math.sin(sec * 0.2 + s) * 0.04;
    const u = ((sec * 0.45 * speed + s * 0.19) % 1);
    const r0 = Math.pow(u, 2.0) * maxR * 1.4;
    const r1 = r0 + (18 + speed * 32 + rms * 24) * u;
    ctx.strokeStyle = s % 2 === 0 ? '#56e8ff' : '#c6abff';
    ctx.globalAlpha = u * (0.28 + space * 0.35);
    ctx.lineWidth = Math.max(1, u * 2.4);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.stroke();
  }

  // 18 depth-projected 3D warp-tunnel rings rushing through space at tape speed!
  const rings = 18;
  for (let i = 0; i < rings; i += 1) {
    const u = ((sec * 0.36 * speed + i / rings) % 1);
    const persp = Math.pow(u, 2.2);
    const rad = persp * maxR * (1.28 + space * 0.25 + kick * 0.08);
    if (rad < 3) continue;
    const wx = cx + Math.sin(sec * 0.65 + i * 0.4) * wear * (1 - u) * w * 0.08;
    const wy = cy + Math.cos(sec * 0.55 + i * 0.5) * wear * (1 - u) * h * 0.06;
    ctx.strokeStyle = i % 3 === 0 ? '#bfa6ff' : (i % 3 === 1 ? '#56e8ff' : '#ffd88a');
    ctx.globalAlpha = Math.sin(u * Math.PI) * (0.28 + space * 0.45 + rms * 0.22);
    ctx.lineWidth = Math.max(1.2, 0.8 + persp * 5.2);
    ctx.beginPath();
    ctx.ellipse(wx, wy, rad * 1.24, rad * 0.88, Math.sin(sec * 0.3 + i) * wear * 0.14, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3 hovering liquid-mercury chrome tape-head spheres with glossy reflections!
  const heads = [-0.28, 0, 0.28];
  const hCols = ['#56e8ff', '#ffd88a', '#bfa6ff'];
  heads.forEach((ox, hi) => {
    const wobble = Math.sin(sec * (2.2 + hi * 0.6) + hi * 1.7) * (0.015 + wear * 0.05) * h;
    const hx = cx + ox * w;
    const hy = cy + wobble;
    const hr = Math.max(14, Math.min(w, h) * (0.085 + bass * 0.032 + kick * 0.02));

    // Iridescent echo halo.
    const halo = ctx.createRadialGradient(hx, hy, hr * 0.2, hx, hy, hr * 2.5);
    halo.addColorStop(0, hCols[hi]);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.45 + space * 0.3;
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(hx, hy, hr * 2.5, 0, Math.PI * 2); ctx.fill();

    // Liquid mercury sphere body.
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const chrome = ctx.createRadialGradient(hx - hr * 0.34, hy - hr * 0.36, hr * 0.08, hx, hy, hr);
    chrome.addColorStop(0, '#ffffff');
    chrome.addColorStop(0.28, hCols[hi]);
    chrome.addColorStop(0.72, '#1d2238');
    chrome.addColorStop(1, '#080914');
    ctx.fillStyle = chrome;
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.lineWidth = Math.max(1.5, hr * 0.05);
    ctx.beginPath(); ctx.arc(hx, hy, hr * 0.94, 0, Math.PI * 2); ctx.stroke();

    // Specular window glint.
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath(); ctx.ellipse(hx - hr * 0.3, hy - hr * 0.32, hr * 0.24, hr * 0.14, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
  });

  ctx.restore();
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();
  const tapeSum = context.createGain();

  const headTimes = [0.12, 0.24, 0.36];
  const heads = headTimes.map((bt, idx) => {
    const d = context.createDelay(1.4);
    const g = context.createGain();
    const fb = context.createGain();
    d.delayTime.value = bt;
    g.gain.value = 0.42 - idx * 0.08;
    fb.gain.value = 0.36 - idx * 0.05;
    input.connect(d);
    d.connect(fb);
    fb.connect(d);
    d.connect(g);
    g.connect(tapeSum);
    return { d, g, fb, bt };
  });

  // Motor wear flutter LFO modulating all 3 tape heads subtly.
  const lfo = context.createOscillator();
  const lfoDepth = context.createGain();
  lfo.type = 'sine';
  lfo.frequency.value = 0.85;
  lfo.connect(lfoDepth);
  heads.forEach((hd) => lfoDepth.connect(hd.d.delayTime));
  try { lfo.start(0); } catch (e) { /* ok */ }

  const wearLp = context.createBiquadFilter();
  wearLp.type = 'lowpass';
  wearLp.frequency.value = 11500;

  const wetHp = context.createBiquadFilter();
  wetHp.type = 'highpass';
  wetHp.frequency.value = 180;
  wetHp.Q.value = 0.707;

  const convolver = context.createConvolver();
  convolver.buffer = makeTapeImpulse(context, 2.3, 2.1, 8);
  const spaceSend = context.createGain();
  const spaceOut = context.createGain();

  tapeSum.connect(wearLp);
  wearLp.connect(wetHp);
  wetHp.connect(wet);
  wetHp.connect(spaceSend);
  spaceSend.connect(convolver);
  convolver.connect(spaceOut);
  spaceOut.connect(wet);

  input.connect(dry);
  dry.connect(output);
  wet.connect(output);

  const tap = createTapAnalyser(context, 512);
  if (tap) output.connect(tap.node);

  function update(next = {}) {
    const speed = clamp(next.speed ?? 100, 35, 165) / 100;
    const wear = clamp(next.wear ?? 32, 0, 100) / 100;
    const space = clamp(next.space ?? 52, 0, 100) / 100;
    const mix = clamp(next.mix ?? 44, 0, 100) / 100;

    heads.forEach((hd) => {
      hd.d.delayTime.value = clamp(hd.bt / speed, 0.04, 1.3);
      hd.fb.gain.value = clamp(0.24 + space * 0.28, 0, 0.62);
    });
    lfoDepth.gain.value = wear * 0.0042;
    wearLp.frequency.value = 15000 - wear * 9500;
    spaceSend.gain.value = space * 0.72;
    spaceOut.gain.value = 0.85;
    dry.gain.value = 1 - mix * 0.45;
    wet.gain.value = mix * 0.52;
  }

  function readVisual() {
    return tap ? tap.read() : null;
  }

  function destroy() {
    try { lfo.stop(); } catch (e) { /* ok */ }
    heads.forEach((hd) => { [hd.d, hd.g, hd.fb].forEach((n) => { try { n.disconnect(); } catch (e) { /* ok */ } }); });
    [lfo, lfoDepth, input, dry, wet, tapeSum, wearLp, wetHp, spaceSend, convolver, spaceOut, output, tap?.node]
      .filter(Boolean)
      .forEach((n) => { try { n.disconnect(); } catch (e) { /* ok */ } });
  }

  update(options.params || {});
  return { input, output, update, readVisual, destroy };
}

export function mountPanel(container, api) {
  mountVisualModulePanel(container, api, SPEC);
}
