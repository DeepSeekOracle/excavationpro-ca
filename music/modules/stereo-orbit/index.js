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
  const bass = t.bass || 0.24;
  const mid = t.mid || 0.2;
  const high = t.high || 0.18;
  const rms = t.rms || 0.16;
  const kick = t.kickHit || 0;

  // Deep cosmic nebula backdrop + radial stereo bloom.
  const cx = w * 0.5 + pan * w * 0.18;
  const cy = h * 0.50;
  const R = Math.min(w, h) * 0.40;
  const bg = ctx.createRadialGradient(cx, cy, R * 0.08, w * 0.5, cy, Math.max(w, h) * 0.78);
  bg.addColorStop(0, '#132a52');
  bg.addColorStop(0.38, '#0b1330');
  bg.addColorStop(0.75, '#050814');
  bg.addColorStop(1, '#020309');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Soft nebula clouds tinted by width & room.
  for (let n = 0; n < 3; n += 1) {
    const a = sec * (0.14 + n * 0.07) + n * 2.1;
    const nx = cx + Math.cos(a) * R * 0.42;
    const ny = cy + Math.sin(a * 0.8) * R * 0.26;
    const ng = ctx.createRadialGradient(nx, ny, 4, nx, ny, R * (0.7 + n * 0.18));
    ng.addColorStop(0, n === 0 ? 'rgba(56,232,255,0.16)' : (n === 1 ? 'rgba(130,105,255,0.14)' : 'rgba(94,245,213,0.11)'));
    ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng;
    ctx.beginPath(); ctx.arc(nx, ny, R * (0.7 + n * 0.18), 0, Math.PI * 2); ctx.fill();
  }

  // 55 twinkling parallax stars.
  for (let s = 0; s < 55; s += 1) {
    const sx = ((Math.sin(s * 127.1 + 1.3) * 0.5 + 0.5) * w + sec * (4 + (s % 4) * 3)) % w;
    const sy = ((Math.cos(s * 311.7 + 0.7) * 0.5 + 0.5) * h);
    const tw = 0.22 + 0.65 * Math.pow(Math.sin(sec * (1.8 + (s % 5) * 0.5) + s) * 0.5 + 0.5, 2);
    ctx.fillStyle = s % 3 === 0 ? `rgba(175,235,255,${tw})` : `rgba(255,245,215,${tw * 0.85})`;
    ctx.fillRect(sx, sy, s % 4 === 0 ? 2.5 : 1.5, s % 4 === 0 ? 2.5 : 1.5);
  }

  // 3D-projected gyroscopic astrolabe rings with true perspective depth.
  const fov = R * 2.9;
  const project = (x, y, z) => {
    const sc = fov / (fov + z + R * 0.8);
    return { x: cx + x * sc, y: cy + y * sc, sc, z };
  };
  const ringDefs = [
    { rad: R * (0.78 + widthPct * 0.14), tiltX: 0.58 + Math.sin(sec * 0.25) * 0.18, tiltY: sec * 0.42, tiltZ: 0.18, col: '#4cf0e2' },
    { rad: R * (0.64 + room * 0.16), tiltX: -0.72, tiltY: -sec * 0.55, tiltZ: 0.65 + Math.cos(sec * 0.2) * 0.2, col: '#8cb8ff' },
    { rad: R * (0.95 + widthPct * 0.08), tiltX: 1.15, tiltY: sec * 0.28, tiltZ: -0.32, col: '#d0a8ff' }
  ];
  ringDefs.forEach((rg, ri) => {
    const cxA = Math.cos(rg.tiltX), sxA = Math.sin(rg.tiltX);
    const cyA = Math.cos(rg.tiltY), syA = Math.sin(rg.tiltY);
    const czA = Math.cos(rg.tiltZ), szA = Math.sin(rg.tiltZ);
    const segs = 72;
    const pts = [];
    for (let i = 0; i <= segs; i += 1) {
      const th = (i / segs) * Math.PI * 2;
      const amp = t.fft ? (t.fft[Math.min(t.fft.length - 1, 2 + ((i * 2 + ri * 11) % 64))] / 255) : 0.25;
      const rr = rg.rad * (1 + amp * 0.09 + kick * 0.04);
      let x = Math.cos(th) * rr, y = 0, z = Math.sin(th) * rr;
      let y1 = y * cxA - z * sxA, z1 = y * sxA + z * cxA; y = y1; z = z1;
      let x1 = x * cyA + z * syA, z2 = -x * syA + z * cyA; x = x1; z = z2;
      let x2 = x * czA - y * szA, y2 = x * szA + y * czA;
      pts.push(project(x2, y2, z));
    }
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = rg.col;
    ctx.globalAlpha = 0.24 + rms * 0.24;
    ctx.lineWidth = Math.max(5, w / 160);
    ctx.stroke();
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(1.5, w / 460);
    ctx.stroke();

    // Orbiting harmonic satellite nodes with short glowing trail arcs.
    for (let k = 0; k < 2; k += 1) {
      const pi = Math.floor(((sec * (0.16 + ri * 0.05) + k * 0.5) % 1) * segs);
      const p = pts[pi];
      const nr = Math.max(3, 5.5 * p.sc + high * 3.5);
      const ng = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, nr * 3.2);
      ng.addColorStop(0, '#ffffff'); ng.addColorStop(0.35, rg.col); ng.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ng;
      ctx.beginPath(); ctx.arc(p.x, p.y, nr * 3.2, 0, Math.PI * 2); ctx.fill();
    }
  });

  // 64-bar radial circular FFT corona around central reactor orb.
  const bars = 64;
  const innerR = R * (0.30 + bass * 0.07 + kick * 0.05);
  for (let i = 0; i < bars; i += 1) {
    const th = (i / bars) * Math.PI * 2 - Math.PI * 0.5 + sec * 0.16;
    const bin = t.fft ? t.fft[Math.min(t.fft.length - 1, 1 + Math.floor((i / bars) * 90))] / 255 : (0.22 + 0.18 * Math.sin(sec * 3 + i * 0.4));
    const len = R * (0.04 + bin * 0.34);
    const x0 = cx + Math.cos(th) * innerR, y0 = cy + Math.sin(th) * innerR;
    const x1 = cx + Math.cos(th) * (innerR + len), y1 = cy + Math.sin(th) * (innerR + len);
    const hue = 175 + (i / bars) * 95;
    ctx.strokeStyle = `hsla(${hue}, 95%, 68%, ${0.42 + bin * 0.55})`;
    ctx.lineWidth = Math.max(1.8, (w / 320));
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }

  // Live horizontal stereo waveform ribbon threading across the field.
  ctx.beginPath();
  for (let i = 0; i <= 72; i += 1) {
    const u = i / 72;
    const px = u * w;
    const wav = t.timeWave && t.timeWave.length ? t.timeWave[Math.floor(u * (t.timeWave.length - 1))] : Math.sin(u * 18 + sec * 4) * 0.15;
    const py = cy + wav * h * (0.22 + widthPct * 0.08);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = 'rgba(255,215,120,0.28)';
  ctx.lineWidth = Math.max(5, w / 180);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,244,210,0.85)';
  ctx.lineWidth = Math.max(1.5, w / 520);
  ctx.stroke();

  // Central luminous reactor orb.
  const orbR = innerR * 0.92;
  const og = ctx.createRadialGradient(cx, cy, 1, cx, cy, orbR * 1.9);
  og.addColorStop(0, '#ffffff');
  og.addColorStop(0.24, '#ffd985');
  og.addColorStop(0.54, 'rgba(76,240,226,0.45)');
  og.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = og;
  ctx.beginPath(); ctx.arc(cx, cy, orbR * 1.9, 0, Math.PI * 2); ctx.fill();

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
