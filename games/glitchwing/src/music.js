/* Glitchwing Jet Fighter Dynamic Original Soundtrack (OST) Manager:
   - menu  -> ./assets/music/landing.mp3    (Title Screen & Loadout Hangar)
   - fight -> ./assets/music/intercept.mp3  (Normal Gameplay — Sea Assault waves & Desert Sortie)
   - boss  -> ./assets/music/engagement.mp3 (Boss Battles)
   Dual-deck crossfade (~650 ms), browser-gesture unlock, and instant clean handoff
   when the player switches to Haven Radio or turns Game Music off. */

export const TRACKS = {
  menu:  { file: './assets/music/landing.mp3',    title: 'GLITCHWING LANDING' },
  fight: { file: './assets/music/intercept.mp3',  title: 'GLITCHWING INTERCEPT' },
  boss:  { file: './assets/music/engagement.mp3', title: 'GLITCHWING ENGAGEMENT' }
};

function makeDeck(){
  const a = new Audio();
  a.loop = true;
  a.preload = 'metadata';
  a.volume = 0;
  return { el: a, scene: null, targetVol: 0, fadeFrom: 0, fadeT: 1, fadeDur: 0.65 };
}

const decks = [makeDeck(), makeDeck()];
let activeIdx = 0;
let enabled = true;        // true when musicSource === 'game'
let unlocked = false;      // armed on first user gesture
let curScene = 'menu';     // 'menu' | 'fight' | 'boss'
let masterVol = 0.75;
let ostVol = 0.55;
let rafId = 0;
let lastTs = 0;

function targetGain(){
  return Math.max(0, Math.min(1, masterVol * ostVol));
}

function tickFade(ts){
  const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0.016;
  lastTs = ts;
  let anyRunning = false;

  for (let i = 0; i < decks.length; i++){
    const d = decks[i];
    if (d.fadeT < 1){
      d.fadeT = Math.min(1, d.fadeT + dt / Math.max(0.05, d.fadeDur));
      const v = d.fadeFrom + (d.targetVol - d.fadeFrom) * d.fadeT;
      d.el.volume = Math.max(0, Math.min(1, v));
      if (d.fadeT >= 1 && d.targetVol <= 0.001){
        try { d.el.pause(); } catch (_) {}
      } else if (d.fadeT < 1){
        anyRunning = true;
      }
    }
  }

  if (anyRunning){
    rafId = requestAnimationFrame(tickFade);
  } else {
    rafId = 0;
    lastTs = 0;
  }
}

function kickFade(){
  if (!rafId){
    lastTs = 0;
    rafId = requestAnimationFrame(tickFade);
  }
}

function fadeTo(deck, vol, dur){
  deck.fadeFrom = deck.el.volume;
  deck.targetVol = Math.max(0, Math.min(1, vol));
  deck.fadeDur = dur == null ? 0.65 : dur;
  deck.fadeT = 0;
  kickFade();
}

function startActiveTrack(fadeDur){
  if (!enabled || !unlocked) return;
  const spec = TRACKS[curScene] || TRACKS.menu;
  const cur = decks[activeIdx];

  // Already playing the exact right scene track? Just ensure volume matches.
  if (cur.scene === curScene && !cur.el.paused){
    fadeTo(cur, targetGain(), fadeDur == null ? 0.35 : fadeDur);
    return;
  }

  // Same track was paused — resume cleanly on the same deck
  if (cur.scene === curScene && cur.el.src){
    cur.el.volume = 0;
    const p = cur.el.play();
    if (p && p.catch) p.catch(() => {});
    fadeTo(cur, targetGain(), fadeDur == null ? 0.45 : fadeDur);
    return;
  }

  // Crossfade to the alternate deck for seamless scene transition!
  const prev = cur;
  activeIdx = 1 - activeIdx;
  const next = decks[activeIdx];

  if (!prev.el.paused) fadeTo(prev, 0, fadeDur == null ? 0.65 : fadeDur);

  next.scene = curScene;
  next.el.src = spec.file;
  next.el.currentTime = 0;
  next.el.volume = 0;
  const p = next.el.play();
  if (p && p.catch) p.catch(() => {});
  fadeTo(next, targetGain(), fadeDur == null ? 0.65 : fadeDur);
}

export function setVolume(master, music){
  if (typeof master === 'number' && isFinite(master)) masterVol = Math.max(0, Math.min(1, master));
  if (typeof music === 'number' && isFinite(music)) ostVol = Math.max(0, Math.min(1, music));
  const cur = decks[activeIdx];
  if (enabled && cur.scene === curScene && !cur.el.paused){
    fadeTo(cur, targetGain(), 0.15);
  }
}

export function setEnabled(on){
  const want = !!on;
  if (enabled === want){
    if (want && unlocked) startActiveTrack(0.35);
    return;
  }
  enabled = want;
  if (!enabled){
    // Immediately stop both decks cleanly so Haven Radio has zero overlap
    for (const d of decks){
      d.fadeT = 1;
      d.targetVol = 0;
      d.el.volume = 0;
      try { d.el.pause(); } catch (_) {}
    }
  } else if (unlocked){
    startActiveTrack(0.5);
  }
}

export function setScene(sceneKey){
  const key = TRACKS[sceneKey] ? sceneKey : 'menu';
  const changed = key !== curScene;
  curScene = key;
  if (enabled && unlocked && (changed || decks[activeIdx].el.paused)){
    startActiveTrack(changed ? 0.65 : 0.4);
  }
}

export function unlock(){
  unlocked = true;
  if (enabled) startActiveTrack(0.5);
}

export function state(){
  const cur = decks[activeIdx];
  const spec = TRACKS[curScene] || TRACKS.menu;
  return {
    enabled,
    unlocked,
    scene: curScene,
    track: spec.title,
    file: spec.file,
    playing: enabled && unlocked && cur.scene === curScene && !cur.el.paused,
    volume: +targetGain().toFixed(3),
    ostVol: +ostVol.toFixed(3)
  };
}

export const music = { TRACKS, setVolume, setEnabled, setScene, unlock, state };
