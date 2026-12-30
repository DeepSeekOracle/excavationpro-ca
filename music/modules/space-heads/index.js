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
  const rms = t.rms || 0.16;

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 12, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#1c1538');
  bg.addColorStop(0.55, '#0b0e1e');
  bg.addColorStop(1, '#04060d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.44;

  // 8-tap chamber reflection ripples.
  for (let i = 0; i < 8; i += 1) {
    const u = ((sec * 0.35 * speed + i / 8) % 1);
    const rad = u * maxR * (0.75 + space * 0.45);
    ctx.save();
    ctx.strokeStyle = i % 2 === 0 ? '#bfa6ff' : '#56e8ff';
    ctx.globalAlpha = (1 - u) * (0.34 + space * 0.44 + rms * 0.22);
    ctx.lineWidth = Math.max(1.4, (w / 320) * (1.2 + (1 - u) * 1.4));
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad * 1.24, rad * 0.86, Math.sin(sec * 0.4 + i) * wear * 0.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Three glowing mercury tape heads spanning left-center-right.
  const heads = [-0.28, 0, 0.28];
  const hCols = ['#56e8ff', '#ffd88a', '#bfa6ff'];
  heads.forEach((ox, hi) => {
    const wobble = Math.sin(sec * (2.6 + hi) + hi * 1.7) * wear * h * 0.045;
    const hx = cx + ox * w;
    const hy = cy + wobble;
    const hr = Math.max(8, Math.min(w, h) * (0.078 + bass * 0.036));
    const g = ctx.createRadialGradient(hx, hy, 1, hx, hy, hr * 2.2);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.32, hCols[hi]);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(hx, hy, hr * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(hx, hy, hr * 0.68, 0, Math.PI * 2); ctx.stroke();
  });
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
