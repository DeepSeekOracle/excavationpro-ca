/* Pilot Cockpit Radio Comms System.
   Plays pre-rendered Piper VHF radio clips (with procedural squelch clicks & retro
   blip-talk mode / fallback) and renders a crisp animated pixel pilot portrait +
   waveform + typewriter radio box directly onto any 640x360 HUD canvas. */

import { sfx } from './sfx.js?v=20261206za';
import { drawPixelText, textWidth } from './wordmark.js?v=20261206za';

const SPEAKERS = {
  viper:    { call: 'VIPER-1',  role: 'LEAD',    col: '#FFB347', visor: '#FFB347', suit: '#46586A', pitch: 280 },
  falcon:   { call: 'FALCON-2', role: 'WINGMAN', col: '#63E0FF', visor: '#63E0FF', suit: '#2E5468', pitch: 440 },
  overlord: { call: 'OVERLORD', role: 'AWACS',   col: '#7FD08B', visor: '#7FD08B', suit: '#3C5446', pitch: 380 }
};

const BANK = {
  launch: [
    { id: 'launch_1', spk: 'overlord', text: 'VIPER ONE, CLEARED HOT. WEAPONS FREE!' },
    { id: 'launch_2', spk: 'viper',    text: 'AFTERBURNERS LIT. LETS TURN AND BURN!' },
    { id: 'launch_3', spk: 'falcon',   text: 'ON YOUR SIX, LEAD. STAY SHARP!' }
  ],
  incoming: [
    { id: 'inc_1',    spk: 'overlord', text: 'CONTACTS ON SCOPE! ENEMIES INCOMING!' },
    { id: 'inc_2',    spk: 'falcon',   text: 'BOGIES DEAD AHEAD! BREAK FORMATION!' },
    { id: 'inc_3',    spk: 'viper',    text: 'I SEE EM! SWITCHING TO GUNS!' }
  ],
  heavy: [
    { id: 'hvy_1',    spk: 'overlord', text: 'WARNING! HEAVY GUNSHIPS CLOSING FAST!' },
    { id: 'hvy_2',    spk: 'falcon',   text: 'STEALTH RAIDERS ON RADAR! WATCH LOCK!' }
  ],
  boss: [
    { id: 'boss_1',   spk: 'overlord', text: 'ALERT! MASSIVE BOMBER SIGNATURE AHEAD!' },
    { id: 'boss_2',   spk: 'viper',    text: 'BIG BIRD IN SIGHT. CLIPPING ITS WINGS!' },
    { id: 'boss_3',   spk: 'falcon',   text: 'WATCH THOSE TURRETS! DODGE THE FLASH!' }
  ],
  enraged: [
    { id: 'enr_1',    spk: 'overlord', text: 'TARGET CRITICAL! EXPECT HEAVY FLAK!' },
    { id: 'enr_2',    spk: 'viper',    text: 'SHES SMOKING! KEEP POURING IT ON!' }
  ],
  kill: [
    { id: 'kill_1',   spk: 'viper',    text: 'SPLASH ONE BANDIT!' },
    { id: 'kill_2',   spk: 'viper',    text: 'GOOD HIT! BANDIT DOWN!' },
    { id: 'kill_3',   spk: 'falcon',   text: 'NICE SHOOTING, VIPER! KEEP IT UP!' },
    { id: 'kill_4',   spk: 'viper',    text: 'CLOSING IN! OPEN FIRE WITH GUNS!' },
    { id: 'kill_5',   spk: 'falcon',   text: 'YOURE TEARING RIGHT THROUGH EM!' }
  ],
  roll: [
    { id: 'roll_1',   spk: 'falcon',   text: 'EVASIVE ROLL! SHAKE EM OFF!' },
    { id: 'roll_2',   spk: 'viper',    text: 'BREAKING HARD! EVADING FIRE!' }
  ],
  missile: [
    { id: 'msl_1',    spk: 'viper',    text: 'TONE LOCKED! FOX TWO!' },
    { id: 'msl_2',    spk: 'overlord', text: 'ORDNANCE RESUPPLY CONFIRMED.' }
  ],
  low_hp: [
    { id: 'low_1',    spk: 'overlord', text: 'HULL CRITICAL! EVASIVE MANEUVERS!' },
    { id: 'low_2',    spk: 'viper',    text: 'TAKING HEAVY FIRE! SHAKING APART!' },
    { id: 'low_3',    spk: 'falcon',   text: 'HANG IN THERE, LEAD! PULL UP!' }
  ],
  death: [
    { id: 'die_1',    spk: 'viper',    text: 'MAYDAY! MAYDAY! GOING DOWN!' },
    { id: 'die_2',    spk: 'overlord', text: 'AIRFRAME LOST! SCRAMBLING BACKUP!' }
  ],
  win: [
    { id: 'win_1',    spk: 'viper',    text: 'TARGET DESTROYED! SKIES ARE CLEAR!' },
    { id: 'win_2',    spk: 'overlord', text: 'OUTSTANDING FLYING, VIPER ONE!' },
    { id: 'win_3',    spk: 'falcon',   text: 'CONFIRMED KILL! GREAT JOB, ACE!' }
  ],
  fail: [
    { id: 'fail_1',   spk: 'overlord', text: 'ALL AIRFRAMES DOWN. MISSION SCRUBBED.' }
  ]
};

const COOLDOWN_MS = {
  launch: 2500, incoming: 9500, heavy: 7500, boss: 3500, enraged: 5000,
  kill: 8500, roll: 11000, missile: 8000, low_hp: 9500, death: 2200,
  win: 2200, fail: 2200
};

let cfg = { mode: 'voice', volume: 0.85, subtitles: true };
let current = null;      // { id, spk, text, startMs, durMs, prio, audio }
let queue = [];
const lastCat = Object.create(null);
const lastPick = Object.create(null);
const audioCache = new Map();
let blipTimer = 0;

function getAudio(id){
  if (audioCache.has(id)) return audioCache.get(id);
  const a = new Audio('./assets/comms/' + id + '.mp3');
  a.preload = 'auto';
  audioCache.set(id, a);
  return a;
}

function stopCurrent(){
  if (blipTimer){ clearInterval(blipTimer); blipTimer = 0; }
  if (current && current.audio){
    try { current.audio.pause(); current.audio.currentTime = 0; } catch (_) {}
  }
  current = null;
}

function startNext(){
  if (current || !queue.length) return;
  const item = queue.shift();
  const spk = SPEAKERS[item.spk] || SPEAKERS.viper;
  const estMs = Math.max(2100, Math.min(4000, item.text.length * 64 + 750));
  current = {
    id: item.id, spk: item.spk, text: item.text,
    startMs: performance.now(), durMs: estMs, prio: item.prio, audio: null
  };

  if (cfg.mode !== 'off' && cfg.volume > 0.01){
    sfx.squelch(false);
    if (cfg.mode === 'blips'){
      runBlips(spk.pitch, estMs - 300);
    } else {
      try {
        const a = getAudio(item.id);
        a.currentTime = 0;
        a.volume = Math.max(0, Math.min(1, cfg.volume));
        current.audio = a;
        const thisRef = current;
        a.onloadedmetadata = () => {
          if (current === thisRef && a.duration && isFinite(a.duration)){
            thisRef.durMs = Math.max(1800, a.duration * 1000 + 550);
          }
        };
        a.onended = () => {
          if (current === thisRef && cfg.mode !== 'off') sfx.squelch(true);
        };
        const p = a.play();
        if (p && p.catch) p.catch(() => {
          // autoplay blocked or missing file: fall back to retro radio blips seamlessly
          if (current === thisRef) runBlips(spk.pitch, Math.min(1800, estMs - 400));
        });
      } catch (_) {
        runBlips(spk.pitch, Math.min(1800, estMs - 400));
      }
    }
  }
}

function runBlips(pitch, ms){
  if (blipTimer) clearInterval(blipTimer);
  const end = performance.now() + ms;
  blipTimer = setInterval(() => {
    if (!current || performance.now() > end){
      clearInterval(blipTimer); blipTimer = 0;
      if (cfg.mode !== 'off') sfx.squelch(true);
      return;
    }
    if (Math.random() < 0.78) sfx.blipTalk(pitch);
  }, 85);
}

export const comms = {
  configure(next){
    if (!next) return;
    if (next.mode !== undefined) cfg.mode = next.mode;
    if (next.volume !== undefined) cfg.volume = Math.max(0, Math.min(1, next.volume));
    if (next.subtitles !== undefined) cfg.subtitles = !!next.subtitles;
    if (current && current.audio) current.audio.volume = cfg.volume;
    if (cfg.mode === 'off' && !cfg.subtitles) stopCurrent();
  },

  /* Queue a pilot transmission by category. High priority (prio >= 2) preempts casual chatter. */
  say(category, opts){
    const o = opts || {};
    if (cfg.mode === 'off' && !cfg.subtitles) return;
    const list = BANK[category];
    if (!list || !list.length) return;
    const now = performance.now();
    const cd = o.force ? 0 : (COOLDOWN_MS[category] || 6000);
    if (!o.force && lastCat[category] && now - lastCat[category] < cd) return;
    lastCat[category] = now;

    // pick a line avoiding immediate repeat
    let idx = o.index != null ? (o.index % list.length) : Math.floor(Math.random() * list.length);
    if (o.index == null && list.length > 1 && idx === lastPick[category]){
      idx = (idx + 1) % list.length;
    }
    lastPick[category] = idx;
    const line = list[idx];
    const prio = o.prio != null ? o.prio : (
      (category === 'boss' || category === 'death' || category === 'win' || category === 'fail' || category === 'low_hp') ? 3 :
      (category === 'launch' || category === 'enraged' || category === 'heavy') ? 2 : 1
    );

    if (current && prio >= 3 && current.prio < 3){
      stopCurrent();
      queue.length = 0;
    } else if (queue.length >= 2){
      if (prio <= 1) return; // drop low-priority chatter when radio is busy
      queue.shift();
    }
    queue.push({ id: line.id, spk: line.spk, text: line.text, prio });
    if (!current) startNext();
  },

  /* Trigger a sample transmission from Options to preview audio & portrait */
  test(){
    const cats = ['launch', 'incoming', 'roll', 'boss', 'kill'];
    const c = cats[Math.floor(Math.random() * cats.length)];
    this.say(c, { force: true, prio: 3 });
  },

  clear(){
    queue.length = 0;
    stopCurrent();
  },

  active(){
    if (!current) return null;
    const elapsed = performance.now() - current.startMs;
    if (elapsed >= current.durMs){
      stopCurrent();
      startNext();
      return current;
    }
    return current;
  }
};

/* ---------------- Pixel pilot portrait (24x24) ---------------- */
function drawPortrait(g, x, y, spkKey, talking, t){
  const spk = SPEAKERS[spkKey] || SPEAKERS.viper;
  // dark CRT radar portrait background + scanlines
  g.fillStyle = '#07121A';
  g.fillRect(x, y, 24, 24);
  g.fillStyle = 'rgba(99,224,255,0.08)';
  for (let sy = 1; sy < 24; sy += 2) g.fillRect(x, y + sy, 24, 1);

  const P = (dx, dy, w, h, c) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h); };

  if (spkKey === 'overlord'){
    // AWACS tactical commander with headset + mic boom
    P(4, 18, 16, 6, spk.suit);          // shoulders
    P(7, 19, 10, 5, '#223028');         // vest
    P(8, 5, 8, 3, '#4A545E');           // hair / cap
    P(7, 8, 10, 9, '#D8B494');          // face
    P(6, 7, 2, 7, '#2A343E');           // headset left
    P(16, 7, 2, 7, '#2A343E');          // headset right
    P(8, 3, 8, 2, '#6A7A88');           // headband
    P(9, 10, 2, 2, '#1A242C');          // eyes
    P(13, 10, 2, 2, '#1A242C');
    P(14, 14, 4, 1, '#7FD08B');         // mic boom
    // animated mouth
    const open = talking && (Math.floor(t * 14) % 2 === 0);
    P(10, 14, 4, open ? 2 : 1, open ? '#3A1E1E' : '#8A5A4A');
  } else {
    // Fighter pilot (VIPER-1 amber visor / FALCON-2 cyan visor)
    P(3, 18, 18, 6, spk.suit);          // flight suit shoulders
    P(6, 18, 12, 2, '#24303C');         // harness collar
    P(5, 3, 14, 13, '#D0DAE4');         // flight helmet shell
    P(7, 2, 10, 2, '#E8F1F8');          // helmet top highlight
    P(11, 3, 2, 4, spk.col);            // squadron helmet stripe
    P(6, 7, 12, 5, '#0C1620');          // visor recess
    P(7, 8, 10, 3, spk.visor);          // glowing tinted visor
    P(8, 8, 3, 1, '#FFFFFF');           // visor glint
    // oxygen mask / lower face with lip-sync pulse
    P(8, 12, 8, 6, '#36424E');
    const open = talking && (Math.floor(t * 15) % 2 === 0);
    P(10, 14, 4, 2, open ? spk.col : '#526272'); // comms mic LED + breath pulse
    P(9, 16, 6, 2, '#26303A');
  }

  // portrait inner border
  g.strokeStyle = spk.col;
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, 23, 23);
}

function wrapPixelLines(text, maxChars){
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words){
    if (!line){ line = w; }
    else if (line.length + 1 + w.length <= maxChars){ line += ' ' + w; }
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

/* Draw the cockpit comms overlay onto a 640x360 HUD canvas.
   256x36 fits cleanly between the left and right bottom cockpit panels with zero overlap. */
export function drawCommsHUD(g, x, y, t){
  if (!cfg.subtitles) return;
  const cur = comms.active();
  if (!cur) return;

  const spk = SPEAKERS[cur.spk] || SPEAKERS.viper;
  const elapsed = performance.now() - cur.startMs;
  const remain = cur.durMs - elapsed;
  const talking = remain > 350;

  const alpha = Math.min(1, elapsed / 120, remain / 200);
  g.save();
  g.globalAlpha = Math.max(0, Math.min(1, alpha));

  const bw = 256, bh = 36;
  const SH = '#05080E';

  // tactical cockpit comms frame
  g.fillStyle = 'rgba(6,11,18,0.92)';
  g.fillRect(x, y, bw, bh);
  g.fillStyle = '#243648';
  g.fillRect(x, y, bw, 1); g.fillRect(x, y + bh - 1, bw, 1);
  g.fillRect(x, y, 1, bh); g.fillRect(x + bw - 1, y, 1, bh);
  g.fillStyle = spk.col;
  g.fillRect(x, y, 5, 1); g.fillRect(x, y, 1, 5);
  g.fillRect(x + bw - 5, y, 5, 1); g.fillRect(x + bw - 1, y, 1, 5);
  g.fillRect(x, y + bh - 1, 5, 1); g.fillRect(x, y + bh - 5, 1, 5);
  g.fillRect(x + bw - 5, y + bh - 1, 5, 1); g.fillRect(x + bw - 1, y + bh - 5, 1, 5);

  // animated 24x24 pilot portrait centered vertically
  drawPortrait(g, x + 5, y + 6, cur.spk, talking, t);

  // callsign + role + animated audio waveform bars
  const tx = x + 34;
  drawPixelText(g, spk.call, tx, y + 4, 1, spk.col, SH);
  drawPixelText(g, spk.role, tx + textWidth(spk.call, 1) + 5, y + 4, 1, '#6E8296', SH);

  // live VHF radio waveform indicator on top-right of comms box
  for (let i = 0; i < 8; i++){
    const h = talking ? (2 + Math.floor(Math.abs(Math.sin(t * 22 + i * 1.4)) * 6)) : 1;
    g.fillStyle = talking ? spk.col : '#384A5C';
    g.fillRect(x + bw - 28 + i * 3, y + 10 - h, 2, h);
  }

  // typewriter 2-line wrapped pixel text reveal (fits 35 chars per line inside 216px)
  const chars = Math.min(cur.text.length, Math.floor(elapsed / 22) + 4);
  const shown = cur.text.slice(0, chars);
  const lines = wrapPixelLines(shown, 35);
  drawPixelText(g, lines[0] || '', tx, y + 15, 1, '#EDF5FC', SH);
  if (lines[1]) drawPixelText(g, lines[1], tx, y + 24, 1, '#CFE2F2', SH);

  g.restore();
}
