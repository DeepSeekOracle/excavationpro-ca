/* Small WebAudio kit: UI clicks, a takeoff rumble, and controllable ambient wind/whoosh.
   Nothing here loads a file; the radio is a separate <audio> element. */

let ctx = null, master = null, sfx = null, wind = null, windMod = null, rumbleGain = null;
let started = false;
let curWind = 0.18, curMaster = 0.75, curSfx = 0.85;

export function init(settings){
  const S = settings || { master: 0.75, sfx: 0.85, wind: 0.18 };
  curMaster = S.master == null ? 0.75 : S.master;
  curSfx    = S.sfx == null ? 0.85 : S.sfx;
  curWind   = S.wind == null ? 0.18 : S.wind;
  if (!ctx){
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    sfx = ctx.createGain();
    wind = ctx.createGain();
    master.gain.value = curMaster;
    sfx.gain.value = curSfx;
    wind.gain.value = curWind * 0.42;
    sfx.connect(master); wind.connect(master); master.connect(ctx.destination);
  }
  return ctx;
}

export function setLevels(s){
  if (!s) return;
  if (s.master != null) curMaster = Math.max(0, Math.min(1, s.master));
  if (s.sfx != null) curSfx = Math.max(0, Math.min(1, s.sfx));
  if (s.wind != null) curWind = Math.max(0, Math.min(1, s.wind));
  if (!ctx) return;
  const now = ctx.currentTime;
  master.gain.setTargetAtTime(curMaster, now, 0.06);
  sfx.gain.setTargetAtTime(curSfx, now, 0.06);
  // Pure volume gate: no LFO sums onto wind.gain, so 0% is truly 100% silent!
  wind.gain.setTargetAtTime(curWind * 0.42, now, 0.06);
}

export function levels(){
  return {
    master: curMaster,
    sfx: curSfx,
    wind: curWind,
    windGainTarget: +(curWind * 0.42).toFixed(4),
    windGainActual: wind ? +wind.gain.value.toFixed(4) : 0,
    started
  };
}

function noiseBuffer(seconds){
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i=0;i<n;i++){
    const white = Math.random()*2 - 1;
    last = (last + 0.02*white) / 1.02;
    d[i] = last * 3.2;
  }
  return buf;
}

export function startAmbience(){
  if (!ctx || started) return;
  started = true;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.4;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = 90;

  // LFO modulates windMod (pre-fader), NOT wind.gain — so setting ambient volume to 0 mutes completely!
  windMod = ctx.createGain();
  windMod.gain.value = 0.72;
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 0.24;
  lfo.connect(lfoGain); lfoGain.connect(windMod.gain);
  src.connect(hp); hp.connect(lp); lp.connect(windMod); windMod.connect(wind);
  src.start(); lfo.start();

  // distant rumble (also routed through wind master volume gate)
  const o1 = ctx.createOscillator(); o1.type='sine'; o1.frequency.value = 42;
  const o2 = ctx.createOscillator(); o2.type='sine'; o2.frequency.value = 57;
  rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0.04;
  o1.connect(rumbleGain); o2.connect(rumbleGain); rumbleGain.connect(wind);
  o1.start(); o2.start();
}

/* call on the first real gesture; browsers block audio before that */
export function unlock(){
  init();
  if (ctx && ctx.state === 'suspended') ctx.resume();
  startAmbience();
}

function blip(freq, dur, type, gain){
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(freq, ctx.currentTime);
  g.gain.setValueAtTime(gain == null ? 0.05 : gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  o.connect(g); g.connect(sfx);
  o.start(); o.stop(ctx.currentTime + dur + 0.02);
}

export function hover(){ blip(1240, 0.035, 'square', 0.022); }
export function click(){ blip(760, 0.06, 'square', 0.045); blip(1520, 0.03, 'square', 0.02); }
export function back(){ blip(420, 0.07, 'square', 0.04); }
export function deny(){ blip(180, 0.12, 'sawtooth', 0.035); }

export function launch(){
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(60, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 1.1);
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.10, ctx.currentTime + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.4);
  o.connect(g); g.connect(sfx);
  o.start(); o.stop(ctx.currentTime + 1.5);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(2);
  const bp = ctx.createBiquadFilter();
  bp.type='bandpass'; bp.frequency.setValueAtTime(300, ctx.currentTime);
  bp.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime+1.1);
  const ng = ctx.createGain(); ng.gain.value = 0.06;
  src.connect(bp); bp.connect(ng); ng.connect(sfx);
  src.start(); src.stop(ctx.currentTime + 1.5);
}
