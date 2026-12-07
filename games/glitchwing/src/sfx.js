/* Procedural Arcade SFX: layered WebAudio synthesis with a master DynamicsCompressor
   so explosions, weapons, warnings and radio squelch hit hard without clipping. */

let ac = null;
let master = null;
let comp = null;
let gunBus = null;
let engineNode = null;
let engineGain = null;
let engineFilter = null;
let noiseBuf = null;
let lastGun = 0;
let gunPan = 0;
let masterLevel = 0.65;

function ctx(){
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  comp = ac.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 14;
  comp.ratio.value = 5;
  comp.attack.value = 0.003;
  comp.release.value = 0.14;

  master = ac.createGain();
  master.gain.value = masterLevel;
  master.connect(comp);
  comp.connect(ac.destination);

  // dedicated gun bus so explosions & radio warnings punch through rapid fire
  gunBus = ac.createGain();
  gunBus.gain.value = 1.0;
  gunBus.connect(master);

  const len = Math.floor(ac.sampleRate * 1.6);
  noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return ac;
}

export function unlock(){
  const c = ctx();
  if (c && c.state === 'suspended') c.resume();
}

export function setVolume(v){
  masterLevel = Math.max(0, Math.min(1.2, v));
  if (!master || !ac) return;
  master.gain.setTargetAtTime(masterLevel, ac.currentTime, 0.05);
}

function duckGun(amount, holdSec){
  if (!gunBus || !ac) return;
  const now = ac.currentTime;
  gunBus.gain.cancelScheduledValues(now);
  gunBus.gain.setValueAtTime(Math.max(0.18, Math.min(1, amount)), now);
  gunBus.gain.linearRampToValueAtTime(1.0, now + (holdSec || 0.24));
}

function noise(dur, gain, type, freq, q, sweepTo, delay, dest){
  const c = ctx(); if (!c) return;
  const t0 = c.currentTime + (delay || 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type || 'bandpass';
  f.frequency.setValueAtTime(freq || 1200, t0);
  f.Q.value = q || 1;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0008, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.008, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  src.connect(f); f.connect(g); g.connect(dest || master);
  src.start(t0);
  src.stop(t0 + dur + 0.03);
}

function tone(freq, dur, gain, type, slideTo, delay, dest){
  const c = ctx(); if (!c) return;
  const t0 = c.currentTime + (delay || 0);
  const o = c.createOscillator();
  o.type = type || 'square';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0008, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.005, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g); g.connect(dest || master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

export const sfx = {
  unlock,
  setVolume,

  /* M61 Vulcan rotary burst: tight mechanical crack + punchy low-mid body, stereo alternating */
  gun(){
    const c = ctx(); if (!c) return;
    const now = performance.now();
    if (now - lastGun < 78) return;
    lastGun = now;
    gunPan = -gunPan || 0.22;

    const dur = 0.052 + Math.random() * 0.012;
    const cut = 1150 + Math.random() * 240;

    let out = gunBus;
    if (c.createStereoPanner){
      const pan = c.createStereoPanner();
      pan.pan.value = gunPan;
      pan.connect(gunBus);
      out = pan;
    }

    // crisp bolt crack
    noise(dur, 0.24, 'bandpass', cut, 0.9, cut * 0.42, 0, out);
    // punchy chest thump
    tone(155 + Math.random() * 20, 0.055, 0.19, 'triangle', 54, 0, out);
    // tiny metallic rotary click
    tone(920 + Math.random() * 140, 0.018, 0.045, 'square', 420, 0, out);
  },

  /* Enemy pulse cannon: sharp distinct downward zap-pop so threats cut through audibly */
  enemyGun(){
    noise(0.05, 0.14, 'bandpass', 1100, 1.4, 520);
    tone(480 + Math.random() * 80, 0.06, 0.065, 'sawtooth', 190);
  },

  /* Sidewinder missile ignition + turbine whoosh */
  rocket(){
    duckGun(0.50, 0.24);
    noise(0.08, 0.36, 'bandpass', 2200, 0.8, 700);       // ignition crack
    noise(0.72, 0.34, 'bandpass', 1500, 0.65, 280, 0.02); // roaring exhaust tail
    tone(260, 0.28, 0.14, 'sawtooth', 85);                // thruster drop
    tone(920, 0.14, 0.05, 'triangle', 1480);              // seeker launch whine
  },

  /* MK-82 bomb release whistle */
  bombDrop(){
    tone(760, 0.42, 0.075, 'sine', 230);
    noise(0.10, 0.14, 'lowpass', 520, 0.8, 180);
  },

  /* Barrel roll aerodynamic jet whoosh */
  roll(){
    duckGun(0.55, 0.35);
    noise(0.42, 0.34, 'bandpass', 420, 1.3, 1850);
    noise(0.28, 0.22, 'bandpass', 1800, 1.2, 340, 0.20);
    tone(190, 0.34, 0.10, 'sawtooth', 380);
  },

  /* 3-tier layered arcade explosion: punchy sub-drop + shatter crackle + fire roar */
  boom(size){
    const k = Math.max(0.5, Math.min(2.4, (size || 120) / 120));
    duckGun(k > 1.1 ? 0.24 : 0.44, 0.25 * k);
    // initial white-hot blast snap
    noise(0.085 * k, 0.44, 'bandpass', 1750, 0.7, 360);
    // deep sub-bass shockwave punch
    tone(98, 0.44 * k, 0.38, 'sine', 26);
    tone(148, 0.24 * k, 0.20, 'triangle', 38);
    // roaring fireball tail
    noise(0.58 * k, 0.44, 'lowpass', 920, 0.85, 95, 0.015);
    // secondary crackling shrapnel burst for heavy kills / bombs / bosses
    if (k >= 1.15){
      noise(0.32 * k, 0.26, 'bandpass', 1200, 1.1, 240, 0.12);
      tone(68, 0.55 * k, 0.26, 'sawtooth', 22, 0.08);
      noise(0.85 * k, 0.24, 'lowpass', 460, 0.7, 65, 0.16);
    }
  },

  /* Heavy AA flak burst */
  flak(){
    noise(0.20, 0.28, 'bandpass', 720, 0.9, 180);
    tone(115, 0.22, 0.25, 'square', 36);
  },

  /* Crisp metallic arcade hit-marker tick */
  hit(){
    tone(1650 + Math.random() * 550, 0.032, 0.075, 'square', 920);
    noise(0.025, 0.11, 'highpass', 2400, 0.8);
  },

  /* Sidewinder lock-on tone */
  lock(){
    tone(1180, 0.045, 0.08, 'square', 1480);
    tone(1760, 0.065, 0.08, 'square', 1960, 0.05);
  },

  /* Incoming missile warning siren */
  alarm(){
    tone(920, 0.09, 0.11, 'square');
    tone(680, 0.10, 0.10, 'square', null, 0.10);
  },

  /* Cockpit low-hull master caution double beep */
  lowHull(){
    tone(1040, 0.08, 0.10, 'sawtooth');
    tone(880, 0.08, 0.10, 'sawtooth', null, 0.11);
  },

  /* Boss volley telegraph: rising charge whine (0.6s warning window) */
  telegraph(){
    tone(310, 0.40, 0.095, 'triangle', 840);
    tone(840, 0.13, 0.075, 'square', 1120, 0.27);
  },

  /* Boss signature special attack klaxon + turbine charge */
  bossSpecial(){
    duckGun(0.35, 0.65);
    tone(420, 0.18, 0.13, 'sawtooth', 880);
    tone(620, 0.22, 0.12, 'square', 1240, 0.18);
    noise(0.32, 0.16, 'bandpass', 950, 1.4, 2100, 0.05);
  },

  /* Heavy plasma beam / railgun / shockwave discharge */
  beam(){
    duckGun(0.24, 0.80);
    noise(0.14, 0.42, 'bandpass', 2400, 0.7, 420);
    tone(140, 0.75, 0.34, 'sawtooth', 46);
    tone(520, 0.42, 0.16, 'square', 110, 0.02);
    noise(0.70, 0.30, 'lowpass', 1100, 0.9, 180, 0.04);
  },

  /* Boss arrival klaxon */
  bossWarn(){
    duckGun(0.28, 0.85);
    tone(540, 0.22, 0.13, 'sawtooth', 390);
    tone(540, 0.22, 0.13, 'sawtooth', 390, 0.30);
    tone(660, 0.32, 0.14, 'sawtooth', 430, 0.60);
  },

  /* Retro arcade pickup arpeggio chime */
  pickup(){
    tone(660, 0.06, 0.10, 'square');
    tone(990, 0.07, 0.10, 'square', null, 0.055);
    tone(1320, 0.11, 0.09, 'square', null, 0.115);
  },

  /* Rising kill-chain combo ping */
  combo(mult){
    const f = 540 + Math.min(8, mult || 1) * 105;
    tone(f, 0.06, 0.07, 'triangle', f * 1.28);
  },

  /* Stage clear arcade victory fanfare */
  clear(){
    duckGun(0.2, 1.0);
    tone(523.25, 0.11, 0.11, 'square');
    tone(659.25, 0.11, 0.11, 'square', null, 0.11);
    tone(783.99, 0.11, 0.11, 'square', null, 0.22);
    tone(1046.5, 0.34, 0.12, 'square', null, 0.33);
    tone(523.25, 0.34, 0.08, 'triangle', null, 0.33);
  },

  /* Landing gear / hull impact thud */
  thud(){
    noise(0.22, 0.30, 'lowpass', 360, 0.8, 70);
    tone(68, 0.20, 0.26, 'sine', 30);
  },

  /* Aviation VHF radio mic squelch click (start/end of pilot transmissions) */
  squelch(isEnd){
    noise(isEnd ? 0.055 : 0.042, 0.11, 'bandpass', isEnd ? 2200 : 2800, 1.6, isEnd ? 900 : 1800);
    tone(isEnd ? 920 : 1480, 0.022, 0.045, 'square', isEnd ? 640 : 1620);
  },

  /* Retro radio blip-talk chirp (used in BLIPS mode or audio fallback) */
  blipTalk(baseFreq){
    const f = (baseFreq || 340) * (0.85 + Math.random() * 0.35);
    tone(f, 0.055, 0.07, 'square', f * (0.9 + Math.random() * 0.25));
  },

  /* --- continuous engine --- */
  engineStart(){
    const c = ctx(); if (!c || engineNode) return;
    const src = c.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    engineFilter = c.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 520;
    engineFilter.Q.value = 2.5;
    engineGain = c.createGain();
    engineGain.gain.value = 0.0;
    src.connect(engineFilter); engineFilter.connect(engineGain); engineGain.connect(master);
    src.start();
    engineNode = src;
  },

  engineSet(load, speed){
    if (!engineGain || !ac) return;
    const target = 0.055 + load * 0.075;
    engineGain.gain.setTargetAtTime(target, ac.currentTime, 0.12);
    engineFilter.frequency.setTargetAtTime(380 + speed * 0.55 + load * 500, ac.currentTime, 0.15);
  },

  engineStop(){
    if (!engineNode) return;
    try { engineNode.stop(); } catch(e){}
    engineNode = null; engineGain = null; engineFilter = null;
  }
};
