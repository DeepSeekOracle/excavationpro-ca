/* Ring Announcer for GLITCHWING PVP Arena.
   Plays radio-processed Piper vocal clips from ./assets/announcer/*.mp3 with strict
   arcade announcer etiquette: global silence cooldowns, per-category cooldowns,
   no back-to-back clip repeats, and zero stale clip queuing. */

const BASE = './assets/announcer/';
const TAG = '?v=20261208b';

const BANK = {
  start:    ['start_1', 'start_2', 'start_3'],
  first:    ['first_1', 'first_2'],
  double:   ['double_1', 'double_2'],
  triple:   ['triple_1', 'triple_2'],
  spree:    ['spree_1'],
  ace:      ['ace_1', 'ace_2'],
  lead:     ['lead_1', 'lead_2'],
  nemesis:  ['nemesis_1'],
  revenge:  ['revenge_1'],
  shutdown: ['shutdown_1'],
  final:    ['final_1'],
  win:      ['win_1', 'win_2']
};

const CAT_CD = {
  lead:     20.0,
  double:   12.0,
  spree:    15.0,
  nemesis:  18.0,
  revenge:  12.0,
  shutdown: 12.0,
  triple:   10.0,
  ace:      14.0
};

let volume = 0.72;
let muted = false;
let currentAudio = null;
let playing = false;
let lastAnyAt = -999;
const lastCatAt = Object.create(null);
const lastPick = Object.create(null);
const cache = new Map();
let lastCallRec = null;

function getClip(id){
  let a = cache.get(id);
  if (!a){
    a = new Audio(BASE + id + '.mp3' + TAG);
    a.preload = 'auto';
    cache.set(id, a);
  }
  return a;
}

export const announcer = {
  preload(){
    // Lightly warm the first clip of start/first/double so match start is instant
    for (const id of ['start_1', 'first_1', 'double_1']){
      try { getClip(id); } catch (_) {}
    }
  },
  setVolume(v){
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (currentAudio) currentAudio.volume = muted ? 0 : volume;
  },
  state(){ return { volume, muted }; },
  setMuted(m){
    muted = !!m;
    if (muted && currentAudio){
      try { currentAudio.pause(); currentAudio.currentTime = 0; } catch (_) {}
      playing = false;
    }
  },
  reset(){
    lastAnyAt = -999;
    for (const k in lastCatAt) delete lastCatAt[k];
    if (currentAudio){
      try { currentAudio.pause(); currentAudio.currentTime = 0; } catch (_) {}
    }
    playing = false;
    lastCallRec = null;
  },
  say(cat, opts){
    const list = BANK[cat];
    if (!list || !list.length) return false;
    const now = performance.now() * 0.001;
    const prio = (opts && opts.priority) || 1; // 1 = normal, 2 = milestone, 3 = match start/end
    const force = prio >= 3;

    // Etiquette gates: never talk over ourselves unless force, respect global & category cooldowns
    if (playing && !force) return false;
    const globalGap = prio >= 2 ? 3.8 : 7.5;
    if (!force && (now - lastAnyAt) < globalGap) return false;
    const cGap = CAT_CD[cat] || 8.0;
    if (!force && lastCatAt[cat] != null && (now - lastCatAt[cat]) < cGap) return false;

    // Pick a clip without repeating the last one for this category
    let pick = list[Math.floor(Math.random() * list.length)];
    if (list.length > 1 && pick === lastPick[cat]){
      pick = list[(list.indexOf(pick) + 1) % list.length];
    }
    lastPick[cat] = pick;
    lastAnyAt = now;
    lastCatAt[cat] = now;
    lastCallRec = { cat, clip: pick, at: now };

    if (muted || volume <= 0.02) return true;
    try {
      if (currentAudio && playing){
        currentAudio.pause();
        currentAudio.currentTime = 0;
      }
      const a = getClip(pick);
      a.currentTime = 0;
      a.volume = volume;
      currentAudio = a;
      playing = true;
      a.onended = () => { if (currentAudio === a) playing = false; };
      a.onerror = () => { if (currentAudio === a) playing = false; };
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(() => { if (currentAudio === a) playing = false; });
      return true;
    } catch (_) {
      playing = false;
      return false;
    }
  },
  lastCall(){ return lastCallRec; }
};
