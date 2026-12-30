/* Excavationpro Studio — Stereo Orbit (Mid/Side Imager + Mono Maker + 6-Band Arc Visualizer) */
import { clamp, createTapAnalyser, mountVisualModulePanel } from '../_shared/fx-visual-core.js';

const SPEC = {
  id: 'stereo-orbit',
  xParam: 'pan', xMin: -100, xMax: 100, xLabel: 'Pan',
  yParam: 'width', yMin: 0, yMax: 200, yLabel: 'Width',
  renderVisual
};

export function renderVisual(ctx, w, h, t, params = {}) {
  const sec = (t.time || performance.now()) * 0.001;
  const widthPct = clamp(params.width ?? 135, 0, 200) / 100;
  const pan = clamp(params.pan ?? 0, -100, 100) / 100;
  const room = clamp(params.room ?? 32, 0, 100) / 100;
  const bass = t.bass || 0.2;
  const mid = t.mid || 0.2;
  const high = t.high || 0.18;
  const rms = t.rms || 0.15;

  // Deep cosmic slate backdrop.
  const bg = ctx.createRadialGradient(w * (0.5 + pan * 0.22), h * 0.5, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#10213d');
  bg.addColorStop(0.55, '#070d1b');
  bg.addColorStop(1, '#04060d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5 + pan * w * 0.24;
  const cy = h * 0.52;
  const baseR = Math.min(w, h) * 0.42;

  // Subtle polar stereo field grid.
  ctx.strokeStyle = 'rgba(140, 184, 255, 0.14)';
  ctx.lineWidth = Math.max(1, w / 460);
  for (let r = 0.3; r <= 1.05; r += 0.25) {
    ctx.beginPath();
    ctx.ellipse(w * 0.5, cy, baseR * r * (1.2 + widthPct * 0.22), baseR * r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(w * 0.5, cy - baseR * 1.1);
  ctx.lineTo(w * 0.5, cy + baseR * 1.1);
  ctx.stroke();

  // 6 painted orbital frequency-band arcs.
  const bands = 6;
  const colors = ['#5ef5d5', '#68d5ff', '#8cb8ff', '#a89eff', '#d0a8ff', '#ffd166'];
  for (let i = 0; i < bands; i += 1) {
    const f = i / (bands - 1);
    const amp = t.fft
      ? t.fft[Math.min(t.fft.length - 1, 2 + i * 16)] / 255
      : (0.28 + 0.22 * Math.sin(sec * (1.2 + i * 0.35) + i));
    const rx = baseR * (0.22 + f * 0.78) * (0.65 + widthPct * 0.52 + amp * 0.18);
    const ry = baseR * (0.20 + f * 0.72) * (0.85 + room * 0.22 + amp * 0.12);
    const rot = sec * (0.24 + i * 0.06) * (i % 2 === 0 ? 1 : -1) + pan * 0.8;
    const sweep = 1.6 + amp * 1.9 + widthPct * 0.6;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.strokeStyle = colors[i];
    ctx.globalAlpha = 0.36 + amp * 0.58;
    ctx.lineWidth = Math.max(1.8, (w / 240) * (1.4 + amp * 1.6));
    ctx.shadowColor = colors[i];
    ctx.shadowBlur = 14 + amp * 18;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, -sweep * 0.5, sweep * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, Math.PI - sweep * 0.5, Math.PI + sweep * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // Mono-maker center bass anchor orb.
  const coreR = Math.max(6, Math.min(w, h) * (0.065 + bass * 0.06 + rms * 0.03));
  const coreG = ctx.createRadialGradient(w * 0.5, cy, 1, w * 0.5, cy, coreR * 2.4);
  coreG.addColorStop(0, '#ffffff');
  coreG.addColorStop(0.28, '#ffd166');
  coreG.addColorStop(0.65, 'rgba(140, 184, 255, 0.35)');
  coreG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(w * 0.5, cy, coreR * 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Binaural source beacon marker.
  const bx = cx;
  const by = cy - (widthPct - 1.0) * baseR * 0.42;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#68d5ff';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(bx, by, Math.max(4, w * 0.008 + high * 4 + mid * 2), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  input.channelCount = 2;
  input.channelCountMode = 'explicit';
  input.channelInterpretation = 'speakers';

  const split = context.createChannelSplitter(2);
  const merge = context.createChannelMerger(2);

  // Mid/Side encoding: M = 0.5*(L+R), S = 0.5*(L-R)
  const midBus = context.createGain();
  const sideBus = context.createGain();
  const invR = context.createGain(); invR.gain.value = -0.5;
  const halfL_M = context.createGain(); halfL_M.gain.value = 0.5;
  const halfR_M = context.createGain(); halfR_M.gain.value = 0.5;
  const halfL_S = context.createGain(); halfL_S.gain.value = 0.5;

  const monoHpf = context.createBiquadFilter();
  monoHpf.type = 'highpass';
  monoHpf.Q.value = 0.707;

  const widthGain = context.createGain();
  const airDelay = context.createDelay(0.05);
  airDelay.delayTime.value = 0.011;
  const airGain = context.createGain();

  // Decode back to stereo: L = M + S, R = M - S
  const outL = context.createGain();
  const outR = context.createGain();
  const sideInv = context.createGain(); sideInv.gain.value = -1;
  const panner = typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : null;

  input.connect(split);
  split.connect(halfL_M, 0);
  split.connect(halfR_M, 1);
  halfL_M.connect(midBus);
  halfR_M.connect(midBus);

  split.connect(halfL_S, 0);
  split.connect(invR, 1);
  halfL_S.connect(sideBus);
  invR.connect(sideBus);

  sideBus.connect(monoHpf);
  monoHpf.connect(widthGain);
  sideBus.connect(airDelay);
  airDelay.connect(airGain);
  airGain.connect(widthGain);

  midBus.connect(outL);
  widthGain.connect(outL);
  midBus.connect(outR);
  widthGain.connect(sideInv);
  sideInv.connect(outR);

  outL.connect(merge, 0, 0);
  outR.connect(merge, 0, 1);

  const tap = createTapAnalyser(context, 512);
  if (panner) {
    merge.connect(panner);
    panner.connect(output);
  } else {
    merge.connect(output);
  }
  if (tap) output.connect(tap.node);

  function update(next = {}) {
    const width = clamp(next.width ?? 135, 0, 200) / 100;
    const monoHz = clamp(next.monoMaker ?? 110, 40, 320);
    const pan = clamp(next.pan ?? 0, -100, 100) / 100;
    const room = clamp(next.room ?? 32, 0, 100) / 100;
    widthGain.gain.value = width;
    monoHpf.frequency.value = monoHz;
    airGain.gain.value = room * 0.28;
    airDelay.delayTime.value = 0.006 + room * 0.022;
    output.gain.value = clamp(1 / (1 + Math.max(0, width - 1) * 0.18 + room * 0.12), 0.76, 1.0);
    if (panner) panner.pan.value = pan;
  }

  function readVisual() {
    return tap ? tap.read() : null;
  }

  function destroy() {
    [input, split, halfL_M, halfR_M, halfL_S, invR, midBus, sideBus, monoHpf, widthGain, airDelay, airGain, outL, outR, sideInv, merge, panner, output, tap?.node]
      .filter(Boolean)
      .forEach((n) => { try { n.disconnect(); } catch (e) { /* ok */ } });
  }

  update(options.params || {});
  return { input, output, update, readVisual, destroy };
}

export function mountPanel(container, api) {
  mountVisualModulePanel(container, api, SPEC);
}
