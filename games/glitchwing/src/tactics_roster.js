/* GLITCHWING TACTICS — 20-Unit Military Auto-Battler Roster, Traits, Economy & Shop Tables
   Uses all 10 playable Glitchwing aircraft (planes.js) + all 10 Boss Flagships (bombers.js)
   with authentic Teamfight Tactics cost tiers (1-5G), bag sizes, shop odds, XP curve,
   3-of-a-kind star-up scaling (1★ / 2★ / 3★), and 10 military trait synergies. */

export const BOARD_COLS = 7;
export const BOARD_ROWS = 8; // rows 0..3 enemy, rows 4..7 player
export const PLAYER_ROW_MIN = 4;
export const BENCH_SLOTS = 9;
export const SHOP_SLOTS = 5;

/* Authentic TFT Bag Sizes per cost tier (shared pool) */
export const BAG_SIZES = { 1: 30, 2: 25, 3: 18, 4: 10, 5: 9 };

/* Authentic TFT Shop Roll Odds (%) by Commander Level (1..9) */
export const SHOP_ODDS = {
  1: [100, 0,  0,  0,  0],
  2: [100, 0,  0,  0,  0],
  3: [75,  25, 0,  0,  0],
  4: [55,  30, 15, 0,  0],
  5: [45,  33, 20, 2,  0],
  6: [30,  40, 25, 5,  0],
  7: [16,  30, 43, 10, 1],
  8: [15,  20, 32, 30, 3],
  9: [10,  17, 25, 33, 15]
};

/* XP required to advance from level L -> L+1 (Buy XP = 4G for +4 XP, +2 free XP/round) */
export const XP_TO_NEXT = {
  1: 2, 2: 2, 3: 6, 4: 10, 5: 20, 6: 36, 7: 48, 8: 68, 9: 0
};

export const TIER_COLORS = {
  1: { border: '#7C8EA0', glow: 'rgba(140,164,188,0.32)', bg: '#151E28', label: 'COMMON',   hex: 0x8EA4BC },
  2: { border: '#46D483', glow: 'rgba(70,212,131,0.35)',  bg: '#10241C', label: 'UNCOMMON', hex: 0x46D483 },
  3: { border: '#46C8FF', glow: 'rgba(70,200,255,0.38)',  bg: '#0E2030', label: 'RARE',     hex: 0x46C8FF },
  4: { border: '#C86EFF', glow: 'rgba(200,110,255,0.40)', bg: '#221430', label: 'EPIC',     hex: 0xC86EFF },
  5: { border: '#FFD048', glow: 'rgba(255,208,72,0.45)',  bg: '#2A200E', label: 'FLAGSHIP', hex: 0xFFD048 }
};

/* Base Stage Player Damage (TFT formula: base + surviving enemy units) */
export function stageBaseDamage(stage){
  if (stage <= 1) return 2;
  if (stage === 2) return 4;
  if (stage === 3) return 6;
  if (stage === 4) return 9;
  if (stage === 5) return 12;
  return 15;
}

/* Sell refund value (TFT rules) */
export function unitSellValue(cost, star){
  if (star <= 1) return cost;
  if (star === 2) return cost === 1 ? 3 : (cost * 3 - 1);
  return cost === 1 ? 9 : (cost * 9 - 2);
}

/* 10 Military Synergies (5 Origins + 5 Classes) */
export const TRAITS = {
  // ---- 5 ORIGINS (Military Branches) ----
  vanguard: {
    id: 'vanguard', name: 'VANGUARD', kind: 'origin', icon: '★', col: '#63E0FF',
    breaks: [2, 4],
    desc: 'Vanguard airframes gain Attack Speed & Attack Damage.',
    tiers: ['+22% AS · +15% AD', '+48% AS · +35% AD']
  },
  ironclad: {
    id: 'ironclad', name: 'IRONCLAD', kind: 'origin', icon: '◆', col: '#FFB347',
    breaks: [2, 4],
    desc: 'Ironclad units gain Armor and start combat with a Hull Shield.',
    tiers: ['+25 ARM · 200 SHD', '+60 ARM · 460 SHD']
  },
  rotorwing: {
    id: 'rotorwing', name: 'ROTORWING', kind: 'origin', icon: '✦', col: '#6CE08A',
    breaks: [2, 3],
    desc: 'Rotorcraft gain Hull Repair (Omnivamp) and starting Mana.',
    tiers: ['+22% VAMP · +20 MANA', '+42% VAMP · +45 MANA']
  },
  blackops: {
    id: 'blackops', name: 'BLACKOPS', kind: 'origin', icon: '◈', col: '#C86EFF',
    breaks: [2, 3],
    desc: 'Stealth craft open combat cloaked (2.2s) with Crit Damage & kill Mana.',
    tiers: ['+30% CRIT DMG · +20M/KILL', '+65% CRIT DMG · +40M/KILL']
  },
  skyforge: {
    id: 'skyforge', name: 'SKYFORGE', kind: 'origin', icon: '▲', col: '#FF7852',
    breaks: [2, 4],
    desc: 'Calls an Orbital Artillery salvo onto the highest-HP foe every 4.5s.',
    tiers: ['180 AoE SALVO / 4.5s', '420 AoE SALVO / 4.5s']
  },

  // ---- 5 CLASSES (Tactical Roles) ----
  striker: {
    id: 'striker', name: 'STRIKER', kind: 'class', icon: '»', col: '#FFE08A',
    breaks: [2, 4],
    desc: 'Every 3rd attack fires a bonus twin Vulcan volley.',
    tiers: ['+65% BONUS VOLLEY', '+135% BONUS VOLLEY']
  },
  bastion: {
    id: 'bastion', name: 'BASTION', kind: 'class', icon: '■', col: '#7FB4FF',
    breaks: [2, 4],
    desc: 'Frontline units gain Max HP and reflect incoming cannon fire.',
    tiers: ['+260 HP · 18% REFLECT', '+620 HP · 36% REFLECT']
  },
  interceptor: {
    id: 'interceptor', name: 'INTERCEPTOR', kind: 'class', icon: '⚡', col: '#52F2D6',
    breaks: [2, 3],
    desc: 'Dives enemy backline at combat start and gains Crit Chance.',
    tiers: ['+28% CRIT CHANCE', '+60% CRIT CHANCE']
  },
  skirmisher: {
    id: 'skirmisher', name: 'SKIRMISHER', kind: 'class', icon: '➤', col: '#FF6B94',
    breaks: [2, 3],
    desc: 'Casting an ability launches bonus homing Sidewinder missiles.',
    tiers: ['+1 BONUS SEEKER (110)', '+2 BONUS SEEKERS (145)']
  },
  bomber: {
    id: 'bomber', name: 'BOMBER', kind: 'class', icon: '✹', col: '#FF9E44',
    breaks: [2, 4],
    desc: 'Special abilities deal amplified damage and splash adjacent hexes.',
    tiers: ['+30% SPELL PWR · SPLASH', '+72% SPELL PWR · BIG SPLASH']
  }
};

/* Tactical Doctrine Augments offered on Stage 2-1 & Stage 4-1 */
export const AUGMENTS = [
  { id: 'war_chest',    name: 'WAR CHEST',         col: '#FFD048', desc: 'Gain +14 Gold immediately and +2 extra gold per round.' },
  { id: 'overclock',    name: 'AFTERBURNER OVERCLOCK', col: '#63E0FF', desc: 'All allied aircraft gain +22% Attack Speed & +15 starting Mana.' },
  { id: 'reactive_shd', name: 'REACTIVE HULL PLATES',  col: '#6CE08A', desc: 'All allied units begin every round with a 280 HP Energy Shield.' },
  { id: 'heavy_ord',    name: 'HEAVY ORDNANCE',    col: '#FF7852', desc: 'All ability damage +28% and +15% Attack Damage squadron-wide.' },
  { id: 'squad_cap',    name: 'AIRWING EXPANSION', col: '#C86EFF', desc: '+1 Maximum Squadron Deployment Size immediately (+1 board cap).' },
  { id: 'ace_repair',   name: 'NANITE HANGAR CREW',col: '#52F2D6', desc: 'Restore +15 Commander HP now and units heal 18% max HP on takedown.' }
];

/* 20 Units = 10 Playable Aircraft (source:'plane') + 10 Boss Flagships (source:'boss')
   Balanced across 5 cost tiers (4 units each). range is in hexes (1=melee/close dogfight, 2-4=ranged). */
export const TACTICS_UNITS = [
  // ==================== TIER 1 (1G) ====================
  {
    id: 'kestrel', name: 'KESTREL PX-01', short: 'KESTREL', cost: 1,
    source: 'plane', modelId: 'kestrel', scale: 0.42,
    traits: ['vanguard', 'striker'],
    hp: 620, atk: 54, as: 0.80, arm: 25, range: 3, mana: 60, startMana: 15,
    ability: { id: 'overdrive', name: 'OVERDRIVE BURST', col: '#63E0FF', desc: 'Gains 160 Shield and fires a 4-shot high-velocity Vulcan burst for 165% AD.' }
  },
  {
    id: 'wasp', name: 'WASP-4', short: 'WASP-4', cost: 1,
    source: 'plane', modelId: 'wasp', scale: 0.40,
    traits: ['rotorwing', 'skirmisher'],
    hp: 560, atk: 50, as: 0.86, arm: 22, range: 3, mana: 55, startMana: 20,
    ability: { id: 'swarm', name: 'SEEKER SWARM', col: '#FF5277', desc: 'Launches 3 homing micro-rockets at the lowest-HP enemy (85 dmg each).' }
  },
  {
    id: 'b25', name: 'MANTIS-25', short: 'MANTIS-25', cost: 1,
    source: 'boss', modelId: 'b25', scale: 0.24,
    traits: ['ironclad', 'bomber'],
    hp: 760, atk: 52, as: 0.65, arm: 38, range: 2, mana: 70, startMana: 20,
    ability: { id: 'carpet', name: 'CARPET BOMB RUN', col: '#FF9638', desc: 'Drops an explosive carpet line hitting target + adjacent hexes for 190 AoE.' }
  },
  {
    id: 'warthog', name: 'WARTHOG A-70', short: 'WARTHOG', cost: 1,
    source: 'plane', modelId: 'warthog', scale: 0.44,
    traits: ['ironclad', 'bastion'],
    hp: 840, atk: 56, as: 0.68, arm: 45, range: 1, mana: 70, startMana: 25,
    ability: { id: 'aegis', name: 'AEGIS ARMOR', col: '#FFB347', desc: 'Activates 280 Hull Shield and shreds nearby enemies with 30mm rotary cleave.' }
  },

  // ==================== TIER 2 (2G) ====================
  {
    id: 'falcon', name: 'FALCON-X', short: 'FALCON-X', cost: 2,
    source: 'plane', modelId: 'falcon', scale: 0.42,
    traits: ['vanguard', 'interceptor'],
    hp: 680, atk: 68, as: 0.90, arm: 26, range: 2, mana: 55, startMana: 20,
    ability: { id: 'blink', name: 'PHASE BLINK', col: '#63E0FF', desc: 'Phase-blinks behind its target, gains untargetable frames & crits for 240 dmg.' }
  },
  {
    id: 'harpy', name: 'HARPY VT-88', short: 'HARPY', cost: 2,
    source: 'plane', modelId: 'harpy', scale: 0.44,
    traits: ['rotorwing', 'bastion'],
    hp: 900, atk: 60, as: 0.72, arm: 42, range: 2, mana: 75, startMana: 25,
    ability: { id: 'flak', name: 'FLAK PULSE', col: '#F4A261', desc: 'Detonates a 1-hex flak shockwave around itself (210 dmg + 1.3s stun).' }
  },
  {
    id: 'b17', name: 'BASTION-17', short: 'BASTION-17', cost: 2,
    source: 'boss', modelId: 'b17', scale: 0.22,
    traits: ['ironclad', 'bastion'],
    hp: 980, atk: 58, as: 0.62, arm: 50, range: 2, mana: 80, startMana: 30,
    ability: { id: 'flakwall', name: 'FLAK BARRAGE WALL', col: '#FFD448', desc: 'Fortifies +260 Shield and blasts a wide frontline flak wall (195 AoE).' }
  },
  {
    id: 'b24', name: 'GOLIATH-24', short: 'GOLIATH-24', cost: 2,
    source: 'boss', modelId: 'b24', scale: 0.22,
    traits: ['skyforge', 'bomber'],
    hp: 820, atk: 66, as: 0.68, arm: 34, range: 3, mana: 70, startMana: 20,
    ability: { id: 'scissor', name: 'TWIN SCISSOR SWEEP', col: '#FF6A38', desc: 'Fires twin crossing fire beams hitting 2 targets for 225 dmg each.' }
  },

  // ==================== TIER 3 (3G) ====================
  {
    id: 'viper', name: 'VIPER-V', short: 'VIPER-V', cost: 3,
    source: 'plane', modelId: 'viper', scale: 0.43,
    traits: ['vanguard', 'striker'],
    hp: 780, atk: 78, as: 0.96, arm: 30, range: 3, mana: 60, startMana: 20,
    ability: { id: 'cobra', name: 'COBRA SNAP-TURN', col: '#FF9E44', desc: 'Performs an evasive barrel roll & unleashes a 3-way wing-pod cannon barrage (250 dmg).' }
  },
  {
    id: 'spectre', name: 'SPECTRE B-2', short: 'SPECTRE', cost: 3,
    source: 'plane', modelId: 'spectre', scale: 0.44,
    traits: ['blackops', 'interceptor'],
    hp: 760, atk: 84, as: 0.85, arm: 28, range: 3, mana: 65, startMana: 25,
    ability: { id: 'ecm', name: 'ECM STEALTH STRIKE', col: '#B388FF', desc: 'Drops aggro in ECM stealth and fires a precision stealth warhead for 320 dmg.' }
  },
  {
    id: 'b29', name: 'TITAN-29', short: 'TITAN-29', cost: 3,
    source: 'boss', modelId: 'b29', scale: 0.21,
    traits: ['ironclad', 'bomber'],
    hp: 1080, atk: 72, as: 0.64, arm: 46, range: 3, mana: 80, startMana: 30,
    ability: { id: 'shockring', name: 'THERMAL SHOCKWAVE', col: '#FF4D6D', desc: 'Emits an expanding thermal ring hitting all foes within 2 hexes (275 AoE).' }
  },
  {
    id: 'valkyr', name: 'VALKYR-52', short: 'VALKYR-52', cost: 3,
    source: 'boss', modelId: 'valkyr', scale: 0.21,
    traits: ['skyforge', 'striker'],
    hp: 920, atk: 80, as: 0.78, arm: 36, range: 4, mana: 70, startMana: 20,
    ability: { id: 'strafe', name: 'SUPERSONIC STRAFE', col: '#FF3B30', desc: 'Pierces a full enemy line with supersonic cannon fire (260 dmg per target).' }
  },

  // ==================== TIER 4 (4G) ====================
  {
    id: 'nightstar', name: 'NIGHTSTAR SR-X', short: 'NIGHTSTAR', cost: 4,
    source: 'plane', modelId: 'nightstar', scale: 0.45,
    traits: ['blackops', 'interceptor'],
    hp: 900, atk: 96, as: 0.98, arm: 32, range: 3, mana: 70, startMana: 30,
    ability: { id: 'emp', name: 'EMP DISRUPTOR', col: '#3CF28C', desc: 'Detonates an EMP blast on the largest enemy cluster (340 AoE + 1.8s stun).' }
  },
  {
    id: 'predator', name: 'PREDATOR AH-99', short: 'PREDATOR', cost: 4,
    source: 'plane', modelId: 'predator', scale: 0.45,
    traits: ['rotorwing', 'skirmisher'],
    hp: 1020, atk: 92, as: 0.92, arm: 40, range: 3, mana: 65, startMana: 25,
    ability: { id: 'stealth', name: 'PHANTOM STRIKE', col: '#C46BFF', desc: 'Cloaks and reappears BEHIND the target (usable at 1-2 hexes only). Gains 50% damage reduction for 3s. 60s cooldown.' }
  },
  {
    id: 'hydra', name: 'HYDRA-95', short: 'HYDRA-95', cost: 4,
    source: 'boss', modelId: 'hydra', scale: 0.21,
    traits: ['skyforge', 'skirmisher'],
    hp: 1120, atk: 88, as: 0.76, arm: 42, range: 4, mana: 75, startMana: 25,
    ability: { id: 'seekers', name: 'QUAD SEEKER SALVO', col: '#C864FF', desc: 'Launches 4 heavy cruise missiles across distinct enemies (195 dmg each).' }
  },
  {
    id: 'aegis', name: 'AEGIS-77', short: 'AEGIS-77', cost: 4,
    source: 'boss', modelId: 'aegis', scale: 0.20,
    traits: ['ironclad', 'bastion'],
    hp: 1320, atk: 78, as: 0.66, arm: 58, range: 2, mana: 85, startMana: 35,
    ability: { id: 'lasergrid', name: 'ROTATING LASER GRID', col: '#38E8FF', desc: 'Shields nearby allies (+260 SHD) and sweeps twin cyan lasers (285 AoE).' }
  },

  // ==================== TIER 5 (5G FLAGSHIPS) ====================
  {
    id: 'valkyrie', name: 'VALKYRIE X-99', short: 'VALKYRIE', cost: 5,
    source: 'plane', modelId: 'valkyrie', scale: 0.48,
    traits: ['vanguard', 'striker'],
    hp: 1180, atk: 116, as: 1.05, arm: 42, range: 4, mana: 75, startMana: 30,
    ability: { id: 'solar', name: 'SOLAR FLARE', col: '#FF4E50', desc: 'Unleashes twin solar plasma beams across the board (460 AoE) & heals 250 HP.' }
  },
  {
    id: 'obsidian', name: 'OBSIDIAN-2', short: 'OBSIDIAN-2', cost: 5,
    source: 'boss', modelId: 'obsidian', scale: 0.20,
    traits: ['blackops', 'bomber'],
    hp: 1240, atk: 112, as: 0.80, arm: 46, range: 4, mana: 80, startMana: 35,
    ability: { id: 'railgun', name: 'ORBITAL RAILGUN', col: '#FF2E54', desc: 'Fires a piercing crimson orbital railgun lance (540 dmg, executes <20% HP).' }
  },
  {
    id: 'leviathan', name: 'LEVIATHAN-X', short: 'LEVIATHAN', cost: 5,
    source: 'boss', modelId: 'leviathan', scale: 0.19,
    traits: ['skyforge', 'bastion'],
    hp: 1560, atk: 98, as: 0.70, arm: 64, range: 3, mana: 85, startMana: 35,
    ability: { id: 'mines', name: 'MINEFIELD VORTEX', col: '#FF8C1A', desc: 'Deploys 4 proximity vortex mines around foes dealing 340 AoE blast damage.' }
  },
  {
    id: 'sovereign', name: 'SOVEREIGN-00', short: 'SOVEREIGN', cost: 5,
    source: 'boss', modelId: 'sovereign', scale: 0.19,
    traits: ['vanguard', 'bomber'],
    hp: 1480, atk: 108, as: 0.76, arm: 54, range: 4, mana: 85, startMana: 40,
    ability: { id: 'omega', name: 'OMEGA CITADEL BEAM', col: '#FFD659', desc: 'Sweeps twin golden Citadel orbital beams across enemy squadron (490 AoE).' }
  }
];

export const UNIT_MAP = Object.fromEntries(TACTICS_UNITS.map(u => [u.id, u]));

export function getTacticsUnit(id){
  return UNIT_MAP[id] || TACTICS_UNITS[0];
}

/* Compute star-scaled stats (1★ = 1.0x, 2★ = 1.8x HP / 1.7x ATK, 3★ = 3.2x HP / 2.8x ATK) */
export function scaledStats(unitDef, star){
  const s = Math.max(1, Math.min(3, star | 0));
  const hpMul  = s === 3 ? 3.2 : (s === 2 ? 1.8 : 1.0);
  const atkMul = s === 3 ? 2.8 : (s === 2 ? 1.7 : 1.0);
  const spMul  = s === 3 ? 2.5 : (s === 2 ? 1.6 : 1.0);
  return {
    maxHp: Math.round(unitDef.hp * hpMul),
    atk: Math.round(unitDef.atk * atkMul),
    as: +(unitDef.as * (s === 3 ? 1.15 : (s === 2 ? 1.06 : 1.0))).toFixed(2),
    arm: Math.round(unitDef.arm + (s - 1) * 10),
    spellMul: spMul,
    range: unitDef.range,
    maxMana: unitDef.mana,
    startMana: unitDef.startMana
  };
}

/* Evaluate active military traits from a list of board units (unique unit IDs count once, just like TFT!) */
export function evaluateTraits(boardUnits){
  const seenIds = new Set();
  const counts = Object.create(null);
  for (const u of (boardUnits || [])){
    if (!u || seenIds.has(u.unitId)) continue;
    seenIds.add(u.unitId);
    const def = UNIT_MAP[u.unitId];
    if (!def) continue;
    for (const tid of def.traits){
      counts[tid] = (counts[tid] || 0) + 1;
    }
  }
  const active = [];
  for (const [tid, count] of Object.entries(counts)){
    const tr = TRAITS[tid];
    if (!tr) continue;
    let tier = 0; // 0 = inactive, 1 = bronze/silver, 2 = gold
    for (let i = 0; i < tr.breaks.length; i++){
      if (count >= tr.breaks[i]) tier = i + 1;
    }
    active.push({ id: tid, trait: tr, count, tier });
  }
  active.sort((a, b) => (b.tier - a.tier) || (b.count - a.count) || a.id.localeCompare(b.id));
  return { counts, list: active, byId: Object.fromEntries(active.map(x => [x.id, x])) };
}
