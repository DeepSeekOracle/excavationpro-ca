/* Persistent local profile: airframe unlocks, bounded Tier 0-3 upgrades, weapon loadout,
   Hall of Fame Top-5 leaderboard, and system settings. One localStorage key, no backend. */
const KEY = 'glitchwing.save.v1';

const DEFAULTS = {
  v: 1,
  callsign: 'PILOT',
  points: 0,
  level: 1,
  selectedPlane: 'kestrel',
  loadout: { gunConfig: 'auto', mslConfig: 'aoe' },
  upgrades: { armour: 0, bombs: 0, missiles: 0, gun: 0, burn: 0 },
  best: { score: 0, time: 0, objectives: 0, arcadeStage: 0, maxCombo: 1 },
  unlocks: { jets: ['kestrel', 'falcon', 'warthog'], bombs: ['mk82'], missiles: ['sidewinder'] },
  leaderboard: [],
  stats: { missions: 0, arcadeRuns: 0, wins: 0, kills: 0, deaths: 0, flightSeconds: 0 },
  settings: {
    master: 0.75, sfx: 0.85, comms: 0.85, wind: 0.35,
    commsMode: 'voice', subtitles: true,
    shake: true, scanlines: true, hitNumbers: true, autoFire: true,
    scale: 'auto'
  },
};

/* Firm Tier 0..3 cap on every upgrade so late-stage mastery stays skill-driven */
export const UPGRADES = {
  gun:     {
    name: 'VULCAN ARRAY',
    desc: 'Lv1 Triple · Lv2 45° Wing-Pods · Lv3 Heavy 5-Way Fan',
    tiers: ['TWIN NOSE', 'TRIPLE CORE', '45° WING-POD SPLIT', 'HEAVY 5-WAY FAN'],
    costs: [240, 480, 820], max: 3
  },
  missiles:{
    name: 'SIDEWINDER WARHEADS',
    desc: '+1 Cap & Expanding AOE Blast (26 → 48 → 70 → 94u) + Twin Salvo',
    tiers: ['26U IMPACT', '48U HE SPLASH', '70U TWIN SALVO', '94U THERMOBARIC'],
    costs: [220, 440, 780], max: 3
  },
  armour:  {
    name: 'TITANIUM PLATING',
    desc: '+15 Max Hull per tier (both modes, hard cap +45)',
    tiers: ['STANDARD', '+15 HULL', '+30 HULL', '+45 HULL'],
    costs: [220, 400, 680], max: 3
  },
  burn:    {
    name: 'THRUSTER & ROLL PACK',
    desc: '-12% Barrel Roll Cooldown per tier · +25% Afterburner',
    tiers: ['STANDARD', '-12% ROLL CD', '-24% ROLL CD', '-36% ROLL CD'],
    costs: [200, 380, 640], max: 3
  },
  bombs:   {
    name: 'MK-82 ORDNANCE RACK',
    desc: '+2 Bombs & +15% blast radius (Desert Sortie)',
    tiers: ['8 BOMBS', '10 BOMBS', '12 BOMBS', '14 BOMBS'],
    costs: [200, 340, 520], max: 3
  },
};

function clone(o){ return JSON.parse(JSON.stringify(o)); }

export function load(){
  const base = clone(DEFAULTS);
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const s = JSON.parse(raw);
    if (!s || s.v !== 1) return base;
    Object.assign(base.best, s.best || {});
    Object.assign(base.stats, s.stats || {});
    Object.assign(base.settings, s.settings || {});
    Object.assign(base.upgrades, s.upgrades || {});
    Object.assign(base.loadout, s.loadout || {});
    if (s.unlocks && Array.isArray(s.unlocks.jets)){
      base.unlocks.jets = Array.from(new Set(['kestrel', 'falcon', 'warthog', ...s.unlocks.jets]));
    }
    if (typeof s.selectedPlane === 'string' && base.unlocks.jets.includes(s.selectedPlane)){
      base.selectedPlane = s.selectedPlane;
    }
    if (Array.isArray(s.leaderboard)){
      base.leaderboard = s.leaderboard.slice(0, 8);
    }
    if (typeof s.points === 'number') base.points = Math.max(0, Math.round(s.points));
    if (typeof s.level === 'number') base.level = Math.max(1, Math.round(s.level));
    if (typeof s.callsign === 'string') base.callsign = s.callsign.slice(0,12).toUpperCase();
    return base;
  } catch (_) { return base; }
}

export function save(data){
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) {}
}

export function recordArcadeScore(store, entry){
  if (!store.leaderboard) store.leaderboard = [];
  if ((entry.score || 0) > 0){
    store.leaderboard.push({
      callsign: store.callsign || 'PILOT',
      plane: entry.plane || 'KESTREL PX-01',
      stage: entry.level || 1,
      score: entry.score || 0,
      combo: entry.maxCombo || 1,
      win: !!entry.win
    });
    store.leaderboard.sort((a, b) => b.score - a.score);
    store.leaderboard = store.leaderboard.slice(0, 5);
  }
  if ((entry.score || 0) > (store.best.score || 0)) store.best.score = entry.score;
  if ((entry.level || 0) > (store.best.arcadeStage || 0)) store.best.arcadeStage = entry.level;
  if ((entry.maxCombo || 0) > (store.best.maxCombo || 0)) store.best.maxCombo = entry.maxCombo;
  store.stats.arcadeRuns = (store.stats.arcadeRuns || 0) + 1;
  store.stats.kills = (store.stats.kills || 0) + (entry.kills || 0);
  if (entry.win) store.stats.wins = (store.stats.wins || 0) + 1;
  save(store);
}

export function wipe(){
  try { localStorage.removeItem(KEY); } catch (_) {}
}

export function pad6(n){
  return String(Math.max(0, Math.round(n))).padStart(6,'0');
}
