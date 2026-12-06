/* Small WebAudio kit: UI clicks, a takeoff rumble, and a low desert wind.
   Nothing here loads a file; the radio is a separate <audio> element. */

let ctx = null, master = null, sfx = null, wind = null, windGain = null, rumbleGain = null;
let started = false;

export function init(settings){
  const S = settings || { master: 0.7, sfx: 0.8, wind: 0.35 };
  if (!ctx){
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    sfx = ctx.createGain();
    wind = ctx.createGain();
    master.gain.value = S.master;
    sfx.gain.value = S.sfx;
    wind.gain.value = S.wind * 0.5;
    sfx.connect(master); wind.connect(master); master.connect(ctx.destination);
  }
  return ctx;
}

export function setLevels(s){
  if (!ctx) return;
  master.gain.setTargetAtTime(s.master, ctx.currentTime, 0.15);
  sfx.gain.setTargetAtTime(s.sfx, ctx.currentTime, 0.15);
  wind.gain.setTargetAtTime(s.wind*0.5, ctx.currentTime, 0.15);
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
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 0.16;
  lfo.connect(lfoGain); lfoGain.connect(wind.gain);
  src.connect(hp); hp.connect(lp); lp.connect(wind);
  src.start(); lfo.start();

  // distant rumble
  const o1 = ctx.createOscillator(); o1.type='sine'; o1.frequency.value = 42;
  const o2 = ctx.createOscillator(); o2.type='sine'; o2.frequency.value = 57;
  rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0.05;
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
