/* Persistent local profile: airframe unlocks, bounded Tier 0-3 upgrades, weapon loadout,
   Hall of Fame Top-5 leaderboard, and system settings. One localStorage key, no backend. */
const KEY = 'glitchwing.save.v1';

const DEFAULTS = {
  v: 1,
  callsign: 'PILOT',
  points: 0,
  level: 1,
  unlockedTier: 1,
  selectedTier: 1,
  tierStage: 1,
  selectedStage: 1,
  selectedPlane: 'kestrel',
  loadout: { gunConfig: 'auto', mslConfig: 'aoe' },
  upgrades: { armour: 0, bombs: 0, clusters: 0, missiles: 0, gun: 0, firerate: 0, burn: 0 },
  best: { score: 0, time: 0, objectives: 0, arcadeStage: 0, maxCombo: 1 },
  unlocks: { jets: ['kestrel', 'falcon', 'warthog'], bombs: ['mk82'], missiles: ['sidewinder'] },
  desert: { campaign: 1, clearedTowns: [], clearedBunkers: [], destroyedKeys: [], lastBase: 'home', totalClearedRuns: 0, bestPoints: 0 },
  leaderboard: [],
  stats: { missions: 0, arcadeRuns: 0, wins: 0, kills: 0, deaths: 0, flightSeconds: 0 },
  settings: {
    master: 0.75, sfx: 0.85, comms: 0.85, announcer: 0.7, wind: 0.18,
    musicSource: 'game', musicVol: 0.55,
    commsMode: 'voice', subtitles: true,
    shake: true, scanlines: true, hitNumbers: true, autoFire: true,
    scale: 'auto', flashFx: true
  },
};

export const TIER_MAX = 20;

export function tierLabel(tier){
  const t = Math.max(1, Math.min(TIER_MAX, Math.round(tier || 1)));
  if (t >= 20) return 'INSANE MODE';
  if (t >= 15) return 'APEX';
  if (t >= 10) return 'NIGHTMARE';
  if (t >= 5)  return 'ACE';
  if (t >= 2)  return 'VETERAN';
  return 'STANDARD';
}

/* Rebalanced armory progression: ~1-2 early upgrades per solid run across both modes */
export const UPGRADES = {
  gun:     {
    name: 'VULCAN ARRAY',
    desc: 'Lv1 Triple · Lv2 45° Wing-Pods · Lv3 Heavy 5-Way Fan',
    tiers: ['TWIN NOSE', 'TRIPLE CORE', '45° WING-POD SPLIT', 'HEAVY 5-WAY FAN'],
    costs: [650, 1400, 2600], max: 3
  },
  firerate:{
    name: 'VULCAN FIRE RATE',
    desc: 'Starts at 50% RPM · +10% cyclic speed per tier up to 100% max',
    tiers: ['50% RPM', '60% RPM', '70% RPM', '80% RPM', '90% RPM', '100% MAX RPM'],
    costs: [350, 600, 950, 1400, 2000], max: 5
  },
  missiles:{
    name: 'SIDEWINDER WARHEADS',
    desc: '+1 Cap & Expanding AOE Blast (26 → 48 → 70 → 94u) + Twin Salvo',
    tiers: ['26U IMPACT', '48U HE SPLASH', '70U TWIN SALVO', '94U THERMOBARIC'],
    costs: [600, 1250, 2300], max: 3
  },
  armour:  {
    name: 'TITANIUM PLATING',
    desc: '+15 Max Hull per tier (both modes, hard cap +45)',
    tiers: ['STANDARD', '+15 HULL', '+30 HULL', '+45 HULL'],
    costs: [550, 1150, 2100], max: 3
  },
  burn:    {
    name: 'THRUSTER & ROLL PACK',
    desc: '-12% Barrel Roll Cooldown per tier · +25% Afterburner',
    tiers: ['STANDARD', '-12% ROLL CD', '-24% ROLL CD', '-36% ROLL CD'],
    costs: [500, 1050, 1900], max: 3
  },
  bombs:   {
    name: 'MK-82 ORDNANCE RACK',
    desc: '+2 Bombs & +15% blast radius · Lv2 adds +1 Cluster Bomb',
    tiers: ['8 BOMBS', '10 BOMBS', '12 BOMBS +1 CLU', '14 BOMBS +1 CLU'],
    costs: [500, 950, 1700], max: 3
  },
  clusters:{
    name: 'CLUSTER & FLARE POD',
    desc: '+1 Cluster Bomb & +2 Flares per tier · Lv2-3 +2 Bomblets / +2s Cloak',
    tiers: ['2 CLU · 6 FLR', '3 CLU · 8 FLR', '4 CLU · 10 FLR', '5 CLU · 12 FLR'],
    costs: [600, 1300, 2400], max: 3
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
      const filtered = s.unlocks.jets.filter(id => id !== 'predator');
      base.unlocks.jets = Array.from(new Set(['kestrel', 'falcon', 'warthog', ...filtered]));
      const allSix = ['kestrel', 'falcon', 'warthog', 'spectre', 'viper', 'valkyrie'].every(id => base.unlocks.jets.includes(id));
      if (allSix) base.unlocks.jets.push('predator');
    }
    if (typeof s.selectedPlane === 'string' && base.unlocks.jets.includes(s.selectedPlane)){
      base.selectedPlane = s.selectedPlane;
    }
    if (Array.isArray(s.leaderboard)){
      base.leaderboard = s.leaderboard.slice(0, 8);
    }
    if (s.desert && typeof s.desert === 'object'){
      base.desert.campaign = Math.max(1, Math.round(s.desert.campaign || 1));
      base.desert.clearedTowns = Array.isArray(s.desert.clearedTowns) ? Array.from(new Set(s.desert.clearedTowns.filter(n => typeof n === 'number' && n >= 0 && n < 32))) : [];
      base.desert.clearedBunkers = Array.isArray(s.desert.clearedBunkers) ? Array.from(new Set(s.desert.clearedBunkers.filter(id => typeof id === 'string'))) : [];
      base.desert.destroyedKeys = Array.isArray(s.desert.destroyedKeys) ? Array.from(new Set(s.desert.destroyedKeys.filter(k => typeof k === 'string'))).slice(0, 1500) : [];
      if (typeof s.desert.lastBase === 'string') base.desert.lastBase = s.desert.lastBase;
      base.desert.totalClearedRuns = Math.max(0, Math.round(s.desert.totalClearedRuns || 0));
      base.desert.bestPoints = Math.max(0, Math.round(s.desert.bestPoints || 0));
    }
    if (typeof s.points === 'number') base.points = Math.max(0, Math.round(s.points));
    if (typeof s.level === 'number') base.level = Math.max(1, Math.round(s.level));
    if (typeof s.unlockedTier === 'number') base.unlockedTier = Math.max(1, Math.min(TIER_MAX, Math.round(s.unlockedTier)));
    if (typeof s.selectedTier === 'number') base.selectedTier = Math.max(1, Math.min(base.unlockedTier, Math.round(s.selectedTier)));
    if (typeof s.tierStage === 'number') base.tierStage = Math.max(1, Math.min(10, Math.round(s.tierStage)));
    else if (base.unlockedTier === 1 && base.best.arcadeStage > 0) base.tierStage = Math.min(10, base.best.arcadeStage + 1);
    if (typeof s.selectedStage === 'number') base.selectedStage = Math.max(1, Math.min(10, Math.round(s.selectedStage)));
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
      tier: entry.tier || 1,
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

export function recordDesertScore(store, entry){
  if (!store.leaderboard) store.leaderboard = [];
  const pts = Math.max(0, Math.round(entry.points || 0));
  if (pts > 0){
    store.leaderboard.push({
      mode: 'desert',
      callsign: store.callsign || 'PILOT',
      plane: entry.plane || 'KESTREL PX-01',
      zones: entry.townsDone || 0,
      bunkers: entry.bunkersDone || 0,
      score: pts,
      win: !!entry.completed
    });
    store.leaderboard.sort((a, b) => (b.score || 0) - (a.score || 0));
    store.leaderboard = store.leaderboard.slice(0, 6);
  }
  if (pts > (store.best.score || 0)) store.best.score = pts;
  if (!store.desert) store.desert = clone(DEFAULTS.desert);
  if (pts > (store.desert.bestPoints || 0)) store.desert.bestPoints = pts;
  save(store);
}

export function resetDesertCampaign(store){
  if (!store.desert) store.desert = clone(DEFAULTS.desert);
  store.desert.clearedTowns = [];
  store.desert.clearedBunkers = [];
  store.desert.destroyedKeys = [];
  store.desert.lastBase = 'home';
  save(store);
}

export function wipe(){
  try { localStorage.removeItem(KEY); } catch (_) {}
}

export function pad6(n){
  return String(Math.max(0, Math.round(n))).padStart(6,'0');
}
