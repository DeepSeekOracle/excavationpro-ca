// sim.js — Lattice City 3D v1.0 Archipelago Expansion Engine (ExcavationPro)
// Core Loop: Excavate Dirt (with terraced layers & auto-carved Mine Ramp Roads) ->
// Haul Dirt to ANY Island Border you choose to EXPAND YOUR ISLAND MUCH LARGER ->
// Bridge to distant Oil Sands (Fuel), Timber Forest (Housing), Rock Mountain (Roads), and Iron/Coal Islands ->
// Feed & House citizens via Colony Farms & Settlements -> Citizens crew your heavy equipment & city economy!

import { GRID, TILE, MAT, ZONE } from './terrain.js?v=1.3a';

// ---- Real Emergency Services (units PARK inside their station until a real incident exists) ----
export const SERVICE_UNITS = { police_car: 'police', fire_truck: 'fire', ambulance: 'medical' };
const SERVICE_PREFIX = { police_car: 'PD', fire_truck: 'ENG', ambulance: 'MED', city_car: 'CAR' };
const SERVICE_ICON = { police_car: '🚓', fire_truck: '🚒', ambulance: '🚑', city_car: '🚗' };
const INCIDENT_TYPES = {
  fire:    { icon: '🔥', unit: 'fire_truck', onScene: 16, timeout: 70,  labels: ['Structure Fire', 'Electrical Fire', 'Furnace Flare-Up', 'Kitchen Fire', 'Brush Fire'] },
  medical: { icon: '🚑', unit: 'ambulance',  onScene: 9,  timeout: 90,  labels: ['Workplace Injury', 'Heat Exhaustion', 'Broken Leg', 'Allergic Reaction', 'Chest Pains'] },
  police:  { icon: '🚨', unit: 'police_car', onScene: 8,  timeout: 100, labels: ['Petty Theft', 'Noise Complaint', 'Vandalism', 'Traffic Dispute', 'Suspicious Activity'] },
};
const BLDG_ICON = {
  settlement: '🏘', farm: '🌾', market_rec: '🏪', city_park: '🌳', police_hq: '🚓', fire_depot: '🚒', hospital: '🏥',
  mine_tower: '📡', diesel_gen: '⛽', smelter: '🔥', timber_mill: '🪵', depot: '🏗', export_dock: '⚓',
};
const BADGE_CLS = {
  OPERATING: 'st-WORKING', WORKING: 'st-WORKING', WALKING: 'st-STANDBY', CROSSING: 'st-STANDBY', DRIVING: 'st-STANDBY',
  HOME: 'st-RESTING', INSIDE: 'st-RESTING', PARKED: 'st-RESTING', RETURNING: 'st-STANDBY',
  STRUGGLING: 'st-ASSIGNED', 'ON SCENE': 'st-ASSIGNED', TRANSPORT: 'st-ASSIGNED', UNEMPLOYED: 'st-ASSIGNED',
  'NO ROAD': 'st-ALERT', BROWNOUT: 'st-ASSIGNED',
  RESPONDING: 'st-ALERT', 'ON FIRE': 'st-ALERT', INCIDENT: 'st-ALERT', HOMELESS: 'st-ALERT',
};
const ARCHETYPES = ['Worker', 'Hauler', 'Clerk', 'Artisan', 'Guardian', 'Scholar'];

export const FLEET_UPGRADES = {
  hydraulics: { id: 'hydraulics', name: 'Hydraulic Buckets', icon: '🦾', cash: 950, parts: 12, desc: '+35% dig depth & ore yield per scoop' },
  big_beds:   { id: 'big_beds',   name: 'Heavy Dump Beds',   icon: '🚚', cash: 850, parts: 10, desc: '+50% dump cargo (21t) & +35% shore fill' },
  eco_diesel: { id: 'eco_diesel', name: 'Eco-Turbo Diesels', icon: '⛽', cash: 750, parts: 8,  desc: '+25% fleet speed & -35% diesel burn' },
};

const UPGRADE_DEFS = {
  settlement:  { cash: 550, parts: 8,  timber: 10, rock: 6, benefit: { 2: '36 Homes', 3: '52 Homes' } },
  smelter:     { cash: 800, parts: 10, timber: 6,  rock: 8, benefit: { 2: '1.45× Steel', 3: '1.95× Steel' } },
  diesel_gen:  { cash: 750, parts: 10, timber: 4,  rock: 8, benefit: { 2: '130MW · 1.35× Fuel', 3: '185MW · 1.75× Fuel' } },
  farm:        { cash: 480, parts: 4,  timber: 8,  rock: 4, benefit: { 2: '96 Food/d', 3: '135 Food/d' } },
  market_rec:  { cash: 620, parts: 6,  timber: 8,  rock: 6, benefit: { 2: '72 Rec · 1.25× Sales', 3: '100 Rec · 1.5× Sales' } },
  depot:       { cash: 850, parts: 12, timber: 6,  rock: 6, benefit: { 2: '+15% Fleet · -15% Cost', 3: '+30% Fleet · -25% Cost' } },
  export_dock: { cash: 950, parts: 14, timber: 8,  rock: 8, benefit: { 2: '+25% Barge Cap', 3: '+55% Cap · +15% Price' } },
};

const OUTER_ISLANDS = [
  { id: 'oil_ne',    name: 'Oil Sands Isle (NE)',    x: 74, z: 26, icon: '🛢️', grant: 1500 },
  { id: 'timber_sw', name: 'Timber Forest Isle (SW)', x: 23, z: 71, icon: '🌲', grant: 1500 },
  { id: 'rock_se',   name: 'Granite Peak Isle (SE)',  x: 73, z: 72, icon: '🪨', grant: 1500 },
  { id: 'iron_nw',   name: 'Deep Iron Peak (NW)',     x: 22, z: 25, icon: '⛏️', grant: 1500 },
];

const CONTRACT_TEMPLATES = [
  {
    id: 'shoreline', icon: '🌊', title: 'Shoreline Reclamation',
    desc: 'Expand the island into the sea', metric: (s) => s.terrain.stats.landReclaimed,
    baseTarget: 6, stepTarget: 8, rewardCash: 850, rewardParts: 8,
  },
  {
    id: 'earthworks', icon: '⛏️', title: 'Open-Pit Earthworks',
    desc: 'Excavate dirt & ore from active pits', metric: (s) => Math.round(s.terrain.stats.excavatedVolume),
    baseTarget: 12, stepTarget: 14, rewardCash: 750, rewardParts: 6,
  },
  {
    id: 'parts_stock', icon: '⚙️', title: 'Steel Supply Run',
    desc: 'Smelt and hold Steel Construction Parts', metric: (s) => s.res.parts,
    baseTarget: 40, stepTarget: 22, rewardCash: 900, rewardParts: 4,
  },
  {
    id: 'workforce', icon: '🏘️', title: 'Growing Workforce',
    desc: 'House and attract new colony citizens', metric: (s) => s.summary.pop,
    baseTarget: 64, stepTarget: 20, rewardCash: 1100, rewardParts: 10,
  },
  {
    id: 'safe_streets', icon: '🛡️', title: 'Safe Streets Charter',
    desc: 'Keep crime ≤ 10% and mood ≥ 85%', metric: (s) => (s.summary.avgCrime <= 10 && s.summary.avgMood >= 85 ? 1 : 0),
    isGoal: true, baseTarget: 1, stepTarget: 0, rewardCash: 650, rewardParts: 6,
  },
  {
    id: 'barge_export', icon: '🚢', title: 'Harbor Export Surge',
    desc: 'Ship cargo via the Harbor Barge', metric: (s) => s.barge.tripsCompleted,
    baseTarget: 1, stepTarget: 1, rewardCash: 1050, rewardParts: 8,
  },
  {
    id: 'island_exp', icon: '🧭', title: 'Outer Island Expedition',
    desc: 'Bridge or land on an outer island', metric: (s) => s.discoveredIslands.length,
    baseTarget: 1, stepTarget: 1, rewardCash: 1400, rewardParts: 12,
  },
];

export const VEHICLE_CATALOG = {
  excavator: { id: 'excavator', name: 'Excavator', icon: '🦾', prefix: 'EXC', cash: 650, parts: 10, opCost: 12, restCost: 3 },
  dumptruck: { id: 'dumptruck', name: 'Dump Truck', icon: '🚚', prefix: 'TRK', cash: 480, parts: 8,  opCost: 10, restCost: 2 },
  bulldozer: { id: 'bulldozer', name: 'Bulldozer',  icon: '🚜', prefix: 'DOZ', cash: 550, parts: 9,  opCost: 11, restCost: 3 },
};

const DIG_DISCOVERIES = [
  {
    id: 'fossil_bed', icon: '🦖', floatTag: '🦖 FOSSIL FIND! +15% MOOD',
    title: 'Pleistocene Fossil Bed Unearthed!',
    voice: 'Exciting discovery! Excavation crews unearthed a rare fossil bed. Citizens gain a happiness boost for a full week, plus a 650 dollar museum grant!',
    apply: (sim) => {
      sim.cash += 650;
      sim.addBuff({ id: 'fossil_bed', icon: '🦖', label: 'Fossil Discovery (+15% Mood)', moodBonus: 15, speedMult: 1, daysLeft: 7 });
    },
  },
  {
    id: 'gold_vein', icon: '🪙', floatTag: '🪙 GOLD VEIN! +$1,650',
    title: 'Alluvial Gold Pocket Struck!',
    voice: 'Gold strike! An excavator uncovered a rich alluvial gold pocket worth 1,650 dollars for the city treasury!',
    apply: (sim) => { sim.cash += 1650; },
  },
  {
    id: 'crystal_geode', icon: '💎', floatTag: '💎 CRYSTAL GEODE! +$900',
    title: 'Giant Amethyst Geode Cavern!',
    voice: 'Sparkling find in the pit! A giant crystal geode cavern brings 900 dollars in collector sales and 5 days of city pride!',
    apply: (sim) => {
      sim.cash += 900;
      sim.addBuff({ id: 'crystal_geode', icon: '💎', label: 'Crystal Showcase (+8% Mood)', moodBonus: 8, speedMult: 1, daysLeft: 5 });
    },
  },
  {
    id: 'salvage_vault', icon: '⚙️', floatTag: '⚙️ SALVAGE! +20 PARTS',
    title: 'Buried Heavy-Iron Salvage Cache!',
    voice: 'Crews unearthed a sealed engineering cache containing 20 steel parts and 35 diesel fuel!',
    apply: (sim) => { sim.res.parts += 20; sim.res.diesel = Math.min(800, sim.res.diesel + 35); },
  },
  {
    id: 'oil_seep', icon: '🛢️', floatTag: '🛢️ SWEET CRUDE! +45 FUEL',
    title: 'Pressurized Sweet-Crude Pocket!',
    voice: 'Resource bonus! Drilling tapped a sweet crude pocket yielding 45 oil sands and 40 diesel fuel.',
    apply: (sim) => { sim.res.oilSands += 45; sim.res.diesel = Math.min(800, sim.res.diesel + 40); },
  },
];

const DAILY_ARCADE_EVENTS = [
  {
    id: 'charter_ship', icon: '🚢',
    title: 'Passing Merchant Charter Docked (+$1,100 Trade Bonus)!',
    voice: 'Harbor bulletin! A passing merchant freighter chartered surplus minerals for a 1,100 dollar treasury bonus.',
    apply: (sim) => { sim.cash += 1100; },
  },
  {
    id: 'harvest_fest', icon: '🎉',
    title: 'Archipelago Harbor Festival (+12% Happiness for 6 Days)!',
    voice: 'City celebration! Citizens launched a harbor festival downtown, boosting island happiness for 6 days.',
    apply: (sim) => {
      sim.addBuff({ id: 'harvest_fest', icon: '🎉', label: 'Harbor Festival (+12% Mood)', moodBonus: 12, speedMult: 1, daysLeft: 6 });
    },
  },
  {
    id: 'master_mechs', icon: '🔧',
    title: 'Visiting Master Mechanics (+25% Fleet Speed for 5 Days)!',
    voice: 'Fleet upgrade! Visiting master mechanics tuned our heavy equipment for 25 percent faster work over the next 5 days.',
    apply: (sim) => {
      sim.addBuff({ id: 'master_mechs', icon: '🔧', label: 'Tuned Hydraulics (+25% Fleet)', moodBonus: 0, speedMult: 1.25, daysLeft: 5 });
    },
  },
  {
    id: 'salmon_run', icon: '🐟',
    title: 'Record Coastal Salmon Run (+60 Food & +$450)!',
    voice: 'Coastal bounty! A record salmon run added 60 food to our granaries and 450 dollars in harbor sales.',
    apply: (sim) => { sim.res.food = Math.min(900, sim.res.food + 60); sim.cash += 450; },
  },
  {
    id: 'driftwood_boom', icon: '🪵',
    title: 'Prime Timber Flotilla Salvaged (+42 Timber & +12 Parts)!',
    voice: 'Salvage crew report! Coastal currents brought prime timber and shipping crates ashore for 42 lumber and 12 steel parts.',
    apply: (sim) => { sim.res.timber = Math.min(900, sim.res.timber + 42); sim.res.parts += 12; },
  },
];

const POP_MILESTONES = [
  { pop: 60,  title: 'Archipelago Village',    grant: 800 },
  { pop: 100, title: 'Coastal Township',       grant: 1500 },
  { pop: 180, title: 'Harbor Port District',   grant: 2800 },
  { pop: 300, title: 'Industrial Hub',         grant: 5000 },
  { pop: 450, title: 'Archipelago Metropolis', grant: 9000 },
];
const LAND_MILESTONES = [5, 15, 30, 60, 100];

export const BUILDINGS = {
  mine_tower: {
    id: 'mine_tower', name: 'Mine Control Tower', size: 1, costCash: 450, costParts: 6, costTimber: 4, costRock: 4,
    jobs: 6, powerDraw: 4, upkeep: 10, category: 'mining',
    hint: 'Coordinates Excavators & Dump Trucks in Dig & Expansion zones',
  },
  smelter: {
    id: 'smelter', name: 'Ore Smelter', size: 2, costCash: 1100, costParts: 12, costTimber: 6, costRock: 8,
    jobs: 12, powerDraw: 10, upkeep: 18, category: 'industry',
    hint: 'Smelts Iron Ore + Coal into Steel Construction Parts',
  },
  diesel_gen: {
    id: 'diesel_gen', name: 'Oil Refinery & Power', size: 2, costCash: 950, costParts: 10, costTimber: 4, costRock: 8,
    jobs: 10, powerGen: 85, dieselGen: 32, upkeep: 16, category: 'power',
    hint: 'Refines mined Oil Sands into Diesel Fuel & generates 85MW Power',
  },
  depot: {
    id: 'depot', name: 'Vehicle Depot', size: 2, costCash: 1200, costParts: 14, costTimber: 8, costRock: 6,
    jobs: 8, powerDraw: 6, upkeep: 16, category: 'mining',
    hint: 'Commissions & maintains Excavators, Dump Trucks & Bulldozers',
  },
  timber_mill: {
    id: 'timber_mill', name: 'Timber & Lumber Mill', size: 2, costCash: 650, costParts: 6, costTimber: 0, costRock: 4,
    jobs: 8, powerDraw: 4, upkeep: 10, timberGen: 20, category: 'industry',
    hint: 'Harvests Forests into Timber/Lumber for Housing & expansion',
  },
  farm: {
    id: 'farm', name: 'Colony Farm', size: 2, costCash: 600, costParts: 4, costTimber: 10, costRock: 2,
    jobs: 8, powerDraw: 3, upkeep: 8, foodGen: 62, category: 'city',
    hint: 'Grows Food on valley or reclaimed land to feed your growing city',
  },
  settlement: {
    id: 'settlement', name: 'Worker Settlement', size: 2, costCash: 700, costParts: 6, costTimber: 14, costRock: 6,
    housing: 24, powerDraw: 6, upkeep: 8, category: 'city',
    hint: 'Houses 24 citizens (needs Timber + Food to grow your workforce)',
  },
  market_rec: {
    id: 'market_rec', name: 'Market & Rec Plaza', size: 2, costCash: 850, costParts: 8, costTimber: 10, costRock: 6,
    jobs: 10, recCap: 46, powerDraw: 5, upkeep: 10, category: 'city',
    hint: 'Recreation + Retail Shops where citizens spend wages',
  },
  city_park: {
    id: 'city_park', name: 'City Park & Plaza', size: 1, costCash: 350, costParts: 2, costTimber: 6, costRock: 2,
    recCap: 22, moodAura: 8, moodRadius: 12, crimeReduce: 8, crimeRadius: 10, powerDraw: 0, upkeep: 4, category: 'city',
    hint: 'Boosts nearby citizen Mood & Recreation while lowering local crime',
  },
  police_hq: {
    id: 'police_hq', name: 'Security & Police HQ', size: 1, costCash: 900, costParts: 8, costTimber: 6, costRock: 6,
    jobs: 8, powerDraw: 4, upkeep: 20, crimeRadius: 18, spawns: 'police_car', category: 'city',
    hint: 'Dispatches Police Cruisers on city streets & suppresses island crime',
  },
  fire_depot: {
    id: 'fire_depot', name: 'Fire Station & Depot', size: 2, costCash: 1050, costParts: 10, costTimber: 8, costRock: 8,
    jobs: 8, powerDraw: 5, upkeep: 20, fireRadius: 20, spawns: 'fire_truck', category: 'city',
    hint: 'Dispatches Fire Trucks on city streets & protects industrial districts',
  },
  hospital: {
    id: 'hospital', name: 'City Hospital & Clinic', size: 2, costCash: 1200, costParts: 10, costTimber: 10, costRock: 8,
    jobs: 10, powerDraw: 6, upkeep: 24, healthBonus: 10, spawns: 'ambulance', category: 'city',
    hint: 'Dispatches Ambulances on city streets & boosts citizen health & mood',
  },
  export_dock: {
    id: 'export_dock', name: 'Harbor Export Dock', size: 2, costCash: 1500, costParts: 16, costTimber: 12, costRock: 10,
    jobs: 10, powerDraw: 6, upkeep: 18, coast: true, category: 'industry',
    hint: 'Must touch coast — exports surplus Steel Parts for Cash & Score',
  },
};

const FIRST_NAMES = [
  'Aldric', 'Mara', 'Tobin', 'Elara', 'Finn', 'Lyra', 'Gareth', 'Nora', 'Kellen', 'Sofia',
  'Bram', 'Tessa', 'Corin', 'Mira', 'Darian', 'Vera', 'Liam', 'Zara', 'Owen', 'Keira',
  'Ronan', 'Anya', 'Silas', 'Ivy', 'Tomas', 'Lena', 'Vance', 'Mina', 'Kai', 'Paige',
];
const LAST_NAMES = [
  'Ironwood', 'Stoneheart', 'Copperfield', 'Ashford', 'Brightwater', 'Goldleaf',
  'Hearthstone', 'Ironforge', 'Northwatch', 'Oakhaven', 'Riverstone', 'Steelwright',
];

export class LatticeCitySim {
  constructor(terrain) {
    this.terrain = terrain;
    this.reset(true);
  }

  reset(plantStarter = true) {
    this.day = 1;
    this.simSpeed = 1;          // 0=pause, 1 (super-chill 5min/day normal speed), 2 (2.5min/day), 4 (75s/day)
    this.dayLengthSec = 300.0;  // 1 full 24h Day/Night cycle = 5 relaxed real minutes at 1x!
    this.dayTimer = (8.5 / 24) * this.dayLengthSec; // Always begin at cheerful 08:30 AM morning!
    this.taxRate = 7;

    this.cash = 3400;
    this.res = {
      dirt: 24,
      rock: 32,
      oilSands: 30,
      iron: 28,
      coal: 26,
      timber: 42,
      food: 95,
      parts: 24,
      diesel: 130,
      powerCap: 55,
      powerUse: 0,
    };

    this.buildings = [];
    this.bldgSeq = 1;
    this.vehicles = [];
    this.vehSeq = 1;
    this.kindSeq = { excavator: 1, dumptruck: 1, bulldozer: 1 };
    this.walkers = []; // Living 3D sidewalk pedestrians walking through the city!
    this.citizens = [];
    this.citSeq = 1;
    this.crimeField = new Float32Array(GRID * GRID);
    this.pollutionField = new Float32Array(GRID * GRID);
    this.fireRiskField = new Float32Array(GRID * GRID);
    this.healthField = new Float32Array(GRID * GRID);
    this.healthField.fill(92);
    this.trafficField = new Float32Array(GRID * GRID);
    this.trafficStats = {
      activeCars: 0, activeWalkers: 0, outdoorWalkers: 0, indoorCitizens: 0,
      yielding: 0, peakCongestion: 0, schedulePhase: 'Morning Rush',
    };
    this._trafficOverlayTimer = 0;
    this.popMilestoneIdx = 0;
    this.landMilestoneIdx = 0;
    this._grassAnnounced = false;
    this.activeBuffs = [];
    this.incidents = [];
    this.incidentHistory = [];
    this.incSeq = 1;
    this._incidentTimer = 0;
    this.pendingFx = [];
    this.incidentStats = { fire: 0, medical: 0, police: 0, handled: 0, unhandled: 0 };
    this.lastArcadeEventDay = 0;
    this._eventCursor = 0;
    this.events = [];

    this.fleetStaffRatio = 1.0;
    this.fleetTech = { hydraulics: false, big_beds: false, eco_diesel: false };
    this.discoveredIslands = [];
    this.contracts = [];
    this.activeContractId = null;
    this.contractSeq = 1;
    this.contractsCompleted = 0;
    this.contractStreak = 0;
    this._contractTick = 0;
    this._contractTplCursor = 0;

    this.barge = {
      state: 'away', // 'away' | 'approaching' | 'docked' | 'departing'
      x: 190, z: 120, yaw: Math.PI,
      timer: 14, progress: 0, cycleSec: 95,
      dockId: null, berthX: 0, berthZ: 0, seaX: 0, seaZ: 0,
      cargoLoaded: 0, lastPayout: 0, marketMult: 1.08, marketLabel: 'Strong',
      tripsCompleted: 0,
    };

    this.daily = {
      wages: 0, retail: 0, exportRev: 0, tax: 0, upkeep: 0, fleetUpkeep: 0, netCash: 0,
      partsMade: 0, dieselUsed: 0, dieselMade: 0, foodMade: 0, foodUsed: 0, timberMade: 0,
      bankruptcies: 0, struggling: 0,
    };

    this.summary = {
      pop: 0, housed: 0, homeless: 0, housingCap: 0,
      employed: 0, unemployed: 0, jobsCap: 0, employmentRate: 1,
      fleetCrew: 0, fleetCrewCap: 0,
      recMapped: 0, recUnderserved: 0, recCap: 0, recRate: 1,
      foodSecurity: 1,
      avgWallet: 55, povertyCount: 0, avgMood: 78, avgCrime: 0,
      avgPollution: 4, avgFireRisk: 4, avgHealth: 92,
      carOwners: 0, walkersOnly: 0, activeDrivers: 0,
    };

    if (plantStarter) this.plantStarterColony();
  }

  logEvent(msg, level = 'info') {
    this.events.unshift({ day: this.day, msg, level });
    if (this.events.length > 24) this.events.length = 24;
  }

  _emitMayor(kind, text, key = null) {
    if (typeof this.onMayorEvent === 'function') {
      this.onMayorEvent(kind, text, key);
    }
  }

  addBuff(buff) {
    const idx = this.activeBuffs.findIndex((b) => b.id === buff.id);
    if (idx >= 0) this.activeBuffs[idx] = { ...buff };
    else this.activeBuffs.push({ ...buff });
  }

  getBuffMoodBonus() {
    let sum = 0;
    for (const b of this.activeBuffs) sum += (b.moodBonus || 0);
    return sum;
  }

  getFleetSpeedBuffMult() {
    let m = 1.0;
    for (const b of this.activeBuffs) if (b.speedMult && b.speedMult > m) m = b.speedMult;
    return m;
  }

  triggerRandomArcadeEvent(source = 'dig', wx = 0, wz = 0, onFx = null) {
    const pool = source === 'dig' ? DIG_DISCOVERIES : DAILY_ARCADE_EVENTS;
    const ev = pool[(this._eventCursor++) % pool.length];
    this.lastArcadeEventDay = this.day;
    ev.apply(this);
    this.logEvent(`${ev.icon} ${ev.title}`);
    this._emitMayor('milestone', ev.voice, `arc_${ev.id}`);
    if (onFx && ev.floatTag) {
      const y = this.terrain.heightAtWorld(wx, wz) + 1.2;
      onFx(wx, y, wz, 'splash', ev.floatTag);
    }
    return ev;
  }

  // Real 24-hour Day/Night & Job-Shift Activity Curve:
  // Controls what % of citizens are outside walking vs indoors at Home/Work/Market & rush-hour road congestion!
  getCityPulse(hrs = this.getTimeHours()) {
    const h = ((hrs % 24) + 24) % 24;
    if (h < 5.5) {
      return { phase: 'Quiet Night', walkFrac: 0.08, carFrac: 0.25, rushMult: 0.30 };
    }
    if (h < 9.5) {
      return { phase: 'Morning Rush', walkFrac: 0.34, carFrac: 0.95, rushMult: 1.35 };
    }
    if (h < 12.0) {
      return { phase: 'Work Shift', walkFrac: 0.16, carFrac: 0.52, rushMult: 0.68 };
    }
    if (h < 14.2) {
      return { phase: 'Midday Market', walkFrac: 0.28, carFrac: 0.76, rushMult: 1.02 };
    }
    if (h < 16.5) {
      return { phase: 'Afternoon Shift', walkFrac: 0.18, carFrac: 0.58, rushMult: 0.75 };
    }
    if (h < 20.5) {
      return { phase: 'Evening Rush', walkFrac: 0.38, carFrac: 1.00, rushMult: 1.45 };
    }
    return { phase: 'Evening Wind-Down', walkFrac: 0.14, carFrac: 0.38, rushMult: 0.45 };
  }

  plantStarterColony() {
    const t = this.terrain;
    const cx = (GRID >> 1) - 1; // 47
    const cz = (GRID >> 1) + 1; // 49

    // 1A. Illuminated Downtown City Avenue Loop (Paved Streets with Sidewalks & 5.4m High-Clearance Street Lights!)
    //     Dedicated to Walking Citizens, Commuter Cars, Police Cruisers, Fire Trucks & Ambulances!
    for (let x = cx - 6; x <= cx + 6; x++) {
      t.layRoad(x, cz + 1);
      t.layRoad(x, cz + 7);
    }
    for (let z = cz + 1; z <= cz + 7; z++) {
      t.layRoad(cx - 6, z);
      t.layRoad(cx, z);
      t.layRoad(cx + 6, z);
    }

    // 1B. Dedicated Heavy Equipment Utility Haul Road (1-tile greenbelt separating it from Downtown City Streets!)
    for (let x = cx - 8; x <= cx + 9; x++) t.layGravelRoad(x, cz - 4);
    for (let z = cz - 7; z <= cz; z++) t.layGravelRoad(cx - 8, z);
    for (let z = cz - 7; z <= cz + 2; z++) t.layGravelRoad(cx + 9, z);

    // 2A. Downtown Civic & Residential Core (around the illuminated city street loop!)
    this.placeBuilding('settlement', cx - 5, cz + 2, true);
    this.placeBuilding('settlement', cx - 2, cz + 2, true);
    this.placeBuilding('market_rec', cx + 1, cz + 2, true);
    this.placeBuilding('police_hq', cx + 4, cz + 2, true);
    this.placeBuilding('fire_depot', cx + 1, cz + 5, true);
    this.placeBuilding('hospital', cx + 4, cz + 5, true);
    this.placeBuilding('farm', cx - 2, cz + 5, true);
    this.placeBuilding('timber_mill', cx - 5, cz + 5, true);

    // 2B. Heavy Industry Belt (connected cleanly to the Utility Haul Road network!)
    this.placeBuilding('diesel_gen', cx - 6, cz - 3, true);
    this.placeBuilding('smelter', cx - 3, cz - 3, true);
    this.placeBuilding('depot', cx + 1, cz - 3, true);
    this.placeBuilding('mine_tower', cx - 4, cz - 5, true);

    // Place Harbor Export Dock on the SE coast + connect strictly with Utility Haul Road (never crossing City Streets!)
    let dockRef = null;
    for (let r = 0; r < 24 && !dockRef; r++) {
      for (let dz = -r; dz <= r && !dockRef; dz++) {
        for (let dx = -r; dx <= r && !dockRef; dx++) {
          const bx = cx + 8 + dx, bz = cz + 4 + dz;
          if (bx <= cx + 7) continue; // Keep clear east of Downtown City Street (x=cx+6)
          if (t.canBuildFootprint(bx, bz, 2, true)) {
            const res = this.placeBuilding('export_dock', bx, bz, true);
            dockRef = res.building;
          }
        }
      }
    }
    // Helper: route a Utility Haul Road strictly over dry non-street, non-building land using BFS!
    const layUtilityPath = (ax, az, bx, bz) => {
      if (!t.inBounds(ax, az) || !t.inBounds(bx, bz)) return false;
      const start = t.idx(ax, az), goal = t.idx(bx, bz);
      if (start === goal) return true;
      const n = GRID * GRID;
      const prev = new Int32Array(n).fill(-1);
      const vis = new Uint8Array(n);
      const q = [start];
      vis[start] = 1;
      let head = 0, found = false;
      while (head < q.length && head < 3000) {
        const cur = q[head++];
        if (cur === goal) { found = true; break; }
        const cx0 = cur % GRID, cz0 = (cur / GRID) | 0;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx0 + dx, nz = cz0 + dz;
          if (!t.inBounds(nx, nz)) continue;
          const ni = t.idx(nx, nz);
          if (vis[ni] || t.bldg[ni] || t.road[ni] || t.oceanMask[ni] || t.height[ni] < 0.25) continue;
          vis[ni] = 1; prev[ni] = cur; q.push(ni);
        }
      }
      if (!found) return false;
      let c = goal;
      while (c !== -1) {
        const tx0 = c % GRID, tz0 = (c / GRID) | 0;
        if (!t.road[c] && !t.bldg[c] && !t.oceanMask[c]) t.layGravelRoad(tx0, tz0);
        if (c === start) break;
        c = prev[c];
      }
      return true;
    };
    if (dockRef) {
      // Connect Export Dock strictly via dry-land Utility Road BFS (never crossing City Streets or Ocean!)
      let dockDry = null;
      for (let dz = -1; dz <= dockRef.size && !dockDry; dz++) {
        for (let dx = -1; dx <= dockRef.size && !dockDry; dx++) {
          if (dx >= 0 && dx < dockRef.size && dz >= 0 && dz < dockRef.size) continue;
          const nx = dockRef.tx + dx, nz = dockRef.tz + dz;
          if (t.inBounds(nx, nz) && !t.bldg[t.idx(nx, nz)] && !t.road[t.idx(nx, nz)] && !t.oceanMask[t.idx(nx, nz)] && t.height[t.idx(nx, nz)] >= 0.25) {
            if (layUtilityPath(cx + 9, cz + 2, nx, nz)) dockDry = { x: nx, z: nz };
          }
        }
      }
    }

    // 3. Starter Rectangular Open-Pit Mines (bordering the Utility Haul Road directly!)
    t.setDigRect(cx - 12, cz - 3, cx - 9, cz, 3);      // Valley Dirt & Clay Pit (east edge borders x=cx-8!)
    t.setDigRect(cx - 8, cz - 10, cx - 5, cz - 8, 3);  // Iron Ridge Pit (south edge borders z=cz-7!)
    t.setDigRect(cx + 6, cz - 8, cx + 8, cz - 6, 2);   // Coal & Oil Sands Pit (east edge borders x=cx+9!)

    // Starter Shoreline Island Expansion Zone — strictly pick shallow ocean directly adjacent to reachable dry land!
    const shoreCandidates = [];
    const anchorX = dockRef ? dockRef.tx : cx + 11;
    const anchorZ = dockRef ? dockRef.tz : cz + 1;
    for (let z = cz - 4; z <= cz + 10; z++) {
      for (let x = Math.max(cx + 9, anchorX - 2); x <= Math.min(GRID - 3, anchorX + 10); x++) {
        if (!t.inBounds(x, z)) continue;
        const i = t.idx(x, z);
        if (!t.oceanMask[i] || t.zone[i] !== ZONE.NONE) continue;
        const dryAdj = this._dryShoreTileAdjacentTo(x, z);
        if (dryAdj) shoreCandidates.push({ x, z, dryAdj, d: Math.hypot(x - anchorX, z - anchorZ) });
      }
    }
    shoreCandidates.sort((a, b) => a.d - b.d);
    let dumpMarked = 0;
    const firstShore = shoreCandidates[0] || { x: anchorX + 2, z: anchorZ, dryAdj: null };
    for (let r = 0; r <= 6 && dumpMarked < 18; r++) {
      for (let dz = -r; dz <= r && dumpMarked < 18; dz++) {
        for (let dx = -r; dx <= r && dumpMarked < 18; dx++) {
          const x = firstShore.x + dx, z = firstShore.z + dz;
          if (x <= cx + 7) continue;
          if (t.inBounds(x, z) && t.oceanMask[t.idx(x, z)] && t.zone[t.idx(x, z)] === ZONE.NONE) {
            if (t.setDumpZone(x, z)) dumpMarked++;
          }
        }
      }
    }
    // Lay a guaranteed dry Utility Road BFS path straight to the shoreline tiles bordering our Dump Zone!
    const shoreDryLinks = [];
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        if (t.zone[t.idx(x, z)] !== ZONE.DUMP) continue;
        const dAdj = this._dryShoreTileAdjacentTo(x, z);
        if (dAdj) shoreDryLinks.push(dAdj);
      }
    }
    const connectedShore = new Set();
    for (const sd of shoreDryLinks) {
      const k = `${sd.x},${sd.z}`;
      if (connectedShore.has(k)) continue;
      if (layUtilityPath(cx + 9, cz + 2, sd.x, sd.z)) {
        connectedShore.add(k);
        if (connectedShore.size >= 4) break;
      }
    }

    // 4A. Starter ExcavationPro Heavy Fleet: spawned strictly ON the Utility Haul Road (never grass or city streets!)
    this.spawnVehicle('excavator', cx - 8, cz - 2);
    this.spawnVehicle('dumptruck', cx - 3, cz - 4);
    this.spawnVehicle('bulldozer', cx + 9, cz - 4);

    // 4B. Starter City Commuter Cars will be cleanly spaced & linked to real Settlements + Citizens by _syncCommuterVehicles()!
    this._syncCitizens(46);
    this.runDayTick(false); // Populate initial stats & Home/Job/Rec mappings cleanly without advancing Day 1 -> Day 2!
    this._seedContracts();
    this._syncCommuterVehicles();
    this._syncWalkers();
    this.logEvent('Archipelago Colony online — Citizens commuting between Homes, Jobs & Markets on smooth streets!');
  }

  placeBuilding(typeId, tx, tz, free = false) {
    const def = BUILDINGS[typeId];
    if (!def) return { ok: false, reason: 'Unknown building' };
    if (!free) {
      if (this.cash < def.costCash) return { ok: false, reason: `Need $${def.costCash}` };
      if (this.res.parts < (def.costParts || 0)) return { ok: false, reason: `Need ${def.costParts} Steel Parts` };
      if (this.res.timber < (def.costTimber || 0)) return { ok: false, reason: `Need ${def.costTimber} Timber` };
      if (this.res.rock < (def.costRock || 0)) return { ok: false, reason: `Need ${def.costRock} Rock` };
    }
    if (!this.terrain.canBuildFootprint(tx, tz, def.size, !!def.coast)) {
      return { ok: false, reason: def.coast ? 'Must sit on coastal land touching ocean' : 'Need clear dry land' };
    }
    const id = this.bldgSeq++;
    const padH = this.terrain.occupyFootprint(tx, tz, def.size, id);
    const b = {
      id, type: typeId, tx, tz, size: def.size, y: padH, level: 1,
      workers: [], residents: [], visitors: [],
      balance: 600, daysNeg: 0, status: 'operating',
      metrics: {
        foodOut: 0, timberOut: 0, dieselOut: 0, partsOut: 0,
        ironUsed: 0, coalUsed: 0, oilUsed: 0,
        exportRev: 0, partsShipped: 0, retailRev: 0, taxGen: 0, wageBill: 0,
        powerDraw: def.powerDraw || 0, powerGen: def.powerGen || 0,
        eff: 1, connected: true, accessType: 'City Street', bottleneck: 'Optimal',
      },
    };
    this.buildings.push(b);
    // Auto-park Police Cruiser, Fire Truck, or Ambulance visibly on the station driveway apron!
    if (def.spawns) {
      const pose = this._stationParkPose(b);
      const sv = this.spawnVehicle(def.spawns, pose.tx, pose.tz, b.id);
      sv.x = pose.x; sv.z = pose.z; sv.rx = pose.x; sv.rz = pose.z;
      sv.yaw = pose.yaw; sv.parked = true; sv.svcState = 'parked'; sv.siren = false; sv.curSpeed = 0;
    }
    if (!free) {
      this.cash -= def.costCash;
      this.res.parts -= (def.costParts || 0);
      this.res.timber -= (def.costTimber || 0);
      this.res.rock -= (def.costRock || 0);
      this.logEvent(`Built ${def.name} at (${tx}, ${tz})${def.spawns ? ' — dispatched response vehicle!' : ''}`);
      if (def.spawns) {
        this._emitMayor('news', `${def.name} is now operational. Response unit dispatched to city streets.`, `build_${typeId}`);
      } else if (typeId === 'settlement' || typeId === 'export_dock' || typeId === 'diesel_gen' || typeId === 'farm') {
        this._emitMayor('news', `New ${def.name} completed and connected to the colony economy.`, `build_${typeId}`);
      }
    }
    return { ok: true, building: b };
  }

  // Compute a curb-apron parking bay right outside a Police/Fire/Hospital station (clear of the 1.08m driving lane & GLB!)
  // Prefers the camera-facing front apron sides (+Z south, +X east) directly bordering the building footprint.
  _stationParkPose(homeBldg) {
    const t = this.terrain;
    let rt = null;
    if (homeBldg) {
      const sz = homeBldg.size || 1;
      const cxT = homeBldg.tx + sz * 0.5;
      const czT = homeBldg.tz + sz * 0.5;
      const candidates = [];
      // 1. South (+Z) front apron directly bordering building
      for (let x = homeBldg.tx; x < homeBldg.tx + sz; x++) {
        const z = homeBldg.tz + sz;
        if (t.inBounds(x, z) && t.road[t.idx(x, z)] === 1 && !t.bldg[t.idx(x, z)]) {
          candidates.push({ x, z, prio: 0, off: Math.abs((x + 0.5) - cxT) });
        }
      }
      // 2. East (+X) front curb directly bordering building
      for (let z = homeBldg.tz; z < homeBldg.tz + sz; z++) {
        const x = homeBldg.tx + sz;
        if (t.inBounds(x, z) && t.road[t.idx(x, z)] === 1 && !t.bldg[t.idx(x, z)]) {
          candidates.push({ x, z, prio: 1, off: Math.abs((z + 0.5) - czT) });
        }
      }
      // 3. West (-X) / North (-Z) fallback if player built facing another road
      for (let z = homeBldg.tz; z < homeBldg.tz + sz; z++) {
        const x = homeBldg.tx - 1;
        if (t.inBounds(x, z) && t.road[t.idx(x, z)] === 1 && !t.bldg[t.idx(x, z)]) {
          candidates.push({ x, z, prio: 2, off: Math.abs((z + 0.5) - czT) });
        }
      }
      for (let x = homeBldg.tx; x < homeBldg.tx + sz; x++) {
        const z = homeBldg.tz - 1;
        if (t.inBounds(x, z) && t.road[t.idx(x, z)] === 1 && !t.bldg[t.idx(x, z)]) {
          candidates.push({ x, z, prio: 3, off: Math.abs((x + 0.5) - cxT) });
        }
      }
      candidates.sort((a, b) => (a.prio - b.prio) || (a.off - b.off));
      rt = candidates[0] || this._cityRoadNearBuilding(homeBldg, 2) || this._nearestRoadTile(homeBldg.tx, homeBldg.tz, 6);
    }
    if (!rt) {
      const tx = homeBldg ? homeBldg.tx : (GRID >> 1);
      const tz = homeBldg ? homeBldg.tz : (GRID >> 1);
      const w = t.tileToWorld(tx, tz);
      return { x: w.x, z: w.z, yaw: 0, tx, tz };
    }
    const rw = t.tileToWorld(rt.x, rt.z);
    const bcx = (homeBldg.tx + homeBldg.size * 0.5) * TILE - (GRID * TILE) * 0.5;
    const bcz = (homeBldg.tz + homeBldg.size * 0.5) * TILE - (GRID * TILE) * 0.5;
    const dx = bcx - rw.x, dz = bcz - rw.z;
    const apronOff = 1.92; // Sits visibly on the station curb apron — clear of active 1.08m street lanes AND building wall!
    if (Math.abs(dz) >= Math.abs(dx)) {
      const s = dz >= 0 ? 1 : -1;
      return { x: rw.x, z: rw.z + s * apronOff, yaw: Math.PI * 0.5, tx: rt.x, tz: rt.z };
    }
    const s = dx >= 0 ? 1 : -1;
    return { x: rw.x + s * apronOff, z: rw.z, yaw: 0, tx: rt.x, tz: rt.z };
  }

  _nearestRoadTile(tx, tz, maxR = 6) {
    const t = this.terrain;
    for (let r = 0; r <= maxR; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = tx + dx, z = tz + dz;
          if (t.inBounds(x, z) && t.road[t.idx(x, z)]) return { x, z };
        }
      }
    }
    return null;
  }

  // Orthogonal perimeter helper for City Streets (t.road ONLY)
  _cityRoadNearBuilding(b, maxR = 2) {
    if (!b) return null;
    const t = this.terrain;
    let best = null, bestD = 1e9;
    const x0 = b.tx - maxR, x1 = b.tx + b.size - 1 + maxR;
    const z0 = b.tz - maxR, z1 = b.tz + b.size - 1 + maxR;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (!t.inBounds(x, z)) continue;
        const i = t.idx(x, z);
        if (t.road[i] !== 1 || t.bldg[i] || t.oceanMask[i]) continue;
        const dx = x < b.tx ? b.tx - x : (x >= b.tx + b.size ? x - (b.tx + b.size - 1) : 0);
        const dz = z < b.tz ? b.tz - z : (z >= b.tz + b.size ? z - (b.tz + b.size - 1) : 0);
        const manhattan = dx + dz;
        if (manhattan <= maxR && manhattan < bestD) { bestD = manhattan; best = { x, z }; }
      }
    }
    return best;
  }

  // Orthogonal perimeter helper for Heavy Equipment Utility / Mine Roads (NEVER City Streets!)
  _utilityTileNearBuilding(b, maxR = 2) {
    if (!b) return null;
    const t = this.terrain;
    let best = null, bestD = 1e9;
    const x0 = b.tx - maxR, x1 = b.tx + b.size - 1 + maxR;
    const z0 = b.tz - maxR, z1 = b.tz + b.size - 1 + maxR;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (!t.inBounds(x, z)) continue;
        const i = t.idx(x, z);
        if (t.road[i] || t.bldg[i] || t.oceanMask[i]) continue;
        if (t.gravelRoad[i] !== 1 && t.mineRoad[i] !== 1) continue;
        const dx = x < b.tx ? b.tx - x : (x >= b.tx + b.size ? x - (b.tx + b.size - 1) : 0);
        const dz = z < b.tz ? b.tz - z : (z >= b.tz + b.size ? z - (b.tz + b.size - 1) : 0);
        const manhattan = dx + dz;
        if (manhattan <= maxR && manhattan < bestD) { bestD = manhattan; best = { x, z }; }
      }
    }
    return best;
  }

  // Check whether a building is properly connected to its required road network
  _isBuildingRoadConnected(b) {
    if (!b) return { connected: false, accessType: 'None' };
    const heavyTypes = new Set(['smelter', 'diesel_gen', 'depot', 'mine_tower', 'export_dock']);
    if (heavyTypes.has(b.type)) {
      const util = this._utilityTileNearBuilding(b, 2);
      return { connected: !!util, accessType: 'Utility Road' };
    }
    if (b.type === 'timber_mill') {
      const util = this._utilityTileNearBuilding(b, 2);
      if (util) return { connected: true, accessType: 'Utility Road' };
      const city = this._cityRoadNearBuilding(b, 2);
      return { connected: !!city, accessType: city ? 'City Street' : 'Utility Road' };
    }
    const city = this._cityRoadNearBuilding(b, 2);
    return { connected: !!city, accessType: 'City Street' };
  }

  // Find a solid dry tile adjacent to an ocean Dump tile so trucks NEVER drive into water!
  _dryShoreTileAdjacentTo(tx, tz) {
    const t = this.terrain;
    let best = null, bestScore = -1e9;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = tx + dx, nz = tz + dz;
      if (!t.inBounds(nx, nz)) continue;
      const ni = t.idx(nx, nz);
      if (t.oceanMask[ni] || t.bldg[ni] || t.road[ni] || t.height[ni] < 0.25) continue;
      let sc = 0;
      if (t.gravelRoad[ni]) sc += 40;
      else if (t.mineRoad[ni]) sc += 30;
      else if (t.mat[ni] === MAT.LANDFILL) sc += 20;
      else sc += 5;
      if (sc > bestScore) { bestScore = sc; best = { x: nx, z: nz }; }
    }
    return best;
  }

  // Strict tile passability for heavy yellow mining equipment: NEVER City Streets, Buildings, or Ocean!
  _isHeavyPassable(x, z) {
    const t = this.terrain;
    if (!t.inBounds(x, z)) return { ok: false, cost: 1e9, apron: false };
    const i = t.idx(x, z);
    if (t.road[i] === 1 || t.bldg[i] > 0 || t.oceanMask[i] === 1) return { ok: false, cost: 1e9, apron: false };
    if (t.gravelRoad[i] === 1) return { ok: true, cost: 0.70, apron: false };
    if (t.mineRoad[i] === 1) return { ok: true, cost: 0.90, apron: false };
    if (t.zone[i] === ZONE.DIG) return { ok: true, cost: 1.30, apron: false };
    if (t.zone[i] === ZONE.DUMP && t.height[i] >= 0.25) return { ok: true, cost: 1.30, apron: false };
    if (t.mat[i] === MAT.LANDFILL && t.height[i] >= 0.25) return { ok: true, cost: 1.20, apron: false };
    // 1-tile staging apron immediately adjacent to utility/mine roads, pits, dump zones, or heavy buildings
    if (t.height[i] >= 0.25) {
      const heavyBldgs = new Set(this.buildings.filter((b) =>
        b.type === 'smelter' || b.type === 'diesel_gen' || b.type === 'depot' || b.type === 'mine_tower' || b.type === 'export_dock' || b.type === 'timber_mill'
      ).map((b) => b.id));
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (!t.inBounds(nx, nz)) continue;
        const ni = t.idx(nx, nz);
        if (t.gravelRoad[ni] || t.mineRoad[ni] || t.zone[ni] === ZONE.DIG || t.zone[ni] === ZONE.DUMP || (t.bldg[ni] && heavyBldgs.has(t.bldg[ni]))) {
          return { ok: true, cost: 2.40, apron: true };
        }
      }
    }
    return { ok: false, cost: 1e9, apron: false };
  }

  _nearestUtilityTile(tx, tz, maxR = 14) {
    const t = this.terrain;
    for (let r = 0; r <= maxR; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = tx + dx, z = tz + dz;
          if (!t.inBounds(x, z)) continue;
          const i = t.idx(x, z);
          if (!t.road[i] && !t.bldg[i] && !t.oceanMask[i] && (t.gravelRoad[i] || t.mineRoad[i])) return { x, z };
        }
      }
    }
    return null;
  }

  demolishAt(tx, tz) {
    if (!this.terrain.inBounds(tx, tz)) return false;
    const i = this.terrain.idx(tx, tz);
    const bid = this.terrain.bldg[i];
    if (bid) {
      const idx = this.buildings.findIndex((b) => b.id === bid);
      if (idx >= 0) {
        const b = this.buildings[idx];
        this.terrain.clearFootprint(b.tx, b.tz, b.size);
        this.buildings.splice(idx, 1);
        // Remove emergency vehicle linked to demolished station
        this.vehicles = this.vehicles.filter((v) => v.homeBldgId !== b.id);
        this.logEvent(`Demolished ${BUILDINGS[b.type].name}`);
        return true;
      }
    }
    if (this.terrain.road[i] || this.terrain.gravelRoad[i]) {
      this.terrain.road[i] = 0;
      this.terrain.gravelRoad[i] = 0;
      this.terrain.dirty = true;
      return true;
    }
    if (this.terrain.zone[i]) {
      this.terrain.clearZone(tx, tz);
      return true;
    }
    return false;
  }

  buyVehicle(kind) {
    const cat = VEHICLE_CATALOG[kind];
    if (!cat) return { ok: false, reason: 'Unknown vehicle' };
    if (this.cash < cat.cash) return { ok: false, reason: `Need $${cat.cash} (have $${Math.round(this.cash)})` };
    if (this.res.parts < cat.parts) return { ok: false, reason: `Need ${cat.parts} Steel Parts (have ${this.res.parts})` };
    const depot = this.buildings.find((b) => b.type === 'depot');
    const spawnTile = (depot && this._utilityTileNearBuilding(depot, 3))
      || this._nearestUtilityTile(depot ? depot.tx : (GRID >> 1), depot ? depot.tz : (GRID >> 1), 16)
      || this._nearestUtilityTile(GRID >> 1, GRID >> 1, 24);
    if (!spawnTile) return { ok: false, reason: 'Lay a Utility Road near the Rig Depot first' };
    this.cash -= cat.cash;
    this.res.parts -= cat.parts;
    const v = this.spawnVehicle(kind, spawnTile.x, spawnTile.z);
    this.logEvent(`Commissioned ExcavationPro ${cat.name} ${v.callsign} (+3 operator jobs)`);
    this._emitMayor('news', `ExcavationPro ${cat.name} ${v.callsign} commissioned at the Rig Depot.`, `buy_${kind}`);
    return { ok: true, vehicle: v };
  }

  sellVehicle(vehId) {
    const idx = this.vehicles.findIndex((v) => v.id === vehId && !v.isCity);
    if (idx < 0) return { ok: false, reason: 'Unit not found' };
    const v = this.vehicles[idx];
    const cat = VEHICLE_CATALOG[v.kind] || { name: v.kind, cash: 500, parts: 8 };
    const refundCash = Math.round(cat.cash * 0.60);
    const refundParts = Math.floor(cat.parts * 0.50);
    this.cash += refundCash;
    this.res.parts += refundParts;
    this.vehicles.splice(idx, 1);
    this.logEvent(`Sold ${v.callsign} (${cat.name}) for +$${refundCash} & +${refundParts} Parts`);
    return { ok: true, refundCash, refundParts, vehicle: v };
  }

  toggleVehicleRest(vehId) {
    const v = this.vehicles.find((u) => u.id === vehId && !u.isCity);
    if (!v) return null;
    v.resting = !v.resting;
    if (v.resting) {
      v.curSpeed = 0;
      v.boomPitch = 0;
      v.bedTilt = 0;
      v.taskText = 'Resting (Standby · Low Upkeep)';
    } else {
      v.state = 'idle';
      v.taskText = 'Resuming Shift';
    }
    return v;
  }

  assignVehicleArea(vehId, tx, tz) {
    const v = this.vehicles.find((u) => u.id === vehId && !u.isCity);
    if (!v || !this.terrain.inBounds(tx, tz)) return null;
    const t = this.terrain;
    let foundDig = 0, foundDump = 0, pitId = 0;
    for (let dz = -5; dz <= 5; dz++) {
      for (let dx = -5; dx <= 5; dx++) {
        const nx = tx + dx, nz = tz + dz;
        if (!t.inBounds(nx, nz)) continue;
        const i = t.idx(nx, nz);
        if (t.zone[i] === ZONE.DIG) { foundDig++; if (!pitId && t.pitId[i]) pitId = t.pitId[i]; }
        else if (t.zone[i] === ZONE.DUMP) foundDump++;
      }
    }
    const zoneKind = foundDig >= foundDump && foundDig > 0 ? 'dig' : (foundDump > 0 ? 'dump' : 'sector');
    const label = zoneKind === 'dig'
      ? (pitId ? `Mine Pit #${pitId} @(${tx},${tz})` : `Dig Zone @(${tx},${tz})`)
      : (zoneKind === 'dump' ? `Shore Expand @(${tx},${tz})` : `Sector @(${tx},${tz})`);
    v.assignedArea = { tx, tz, radius: 9, pitId, zoneKind, label };
    v.resting = false;
    v.state = 'idle';
    v.smoothPath = [];
    v.taskText = `Assigned → ${label}`;
    this.logEvent(`Assigned ${v.callsign} to ${label}`);
    return v;
  }

  clearVehicleAssignment(vehId) {
    const v = this.vehicles.find((u) => u.id === vehId && !u.isCity);
    if (!v) return null;
    v.assignedArea = null;
    v.state = 'idle';
    v.taskText = 'Auto · All Island Zones';
    return v;
  }

  getUnitMeta(v) {
    const cat = VEHICLE_CATALOG[v.kind] || { name: v.kind, icon: '🚜', cash: 500, parts: 8, opCost: 11, restCost: 3 };
    const opCost = v.resting ? cat.restCost : cat.opCost;
    const refundCash = Math.round(cat.cash * 0.60);
    let status = 'WORKING';
    if (v.resting) status = 'RESTING';
    else if (v.state === 'idle' && !v.cargoQty) status = v.assignedArea ? 'ASSIGNED' : 'STANDBY';
    else if (v.assignedArea) status = (v.state === 'digging' || v.state === 'dumping') ? 'WORKING' : 'ASSIGNED';
    return {
      id: v.id,
      callsign: v.callsign || `${cat.prefix || 'RIG'}-${v.id}`,
      name: cat.name,
      icon: cat.icon,
      status,
      resting: !!v.resting,
      assignedLabel: v.assignedArea ? v.assignedArea.label : 'Auto (All Zones)',
      hasAssign: !!v.assignedArea,
      taskText: v.taskText || 'Active Shift',
      loadsMoved: v.loadsMoved || 0,
      cargoText: v.cargoQty > 0 ? `${v.cargoQty} ${(v.cargoType || 'dirt').toUpperCase()}` : 'Empty',
      opCost,
      refundCash,
    };
  }

  getFleetSummary() {
    const heavy = this.vehicles.filter((v) => !v.isCity);
    let exc = 0, trk = 0, doz = 0, working = 0, assigned = 0, resting = 0, dailyCost = 0;
    for (const v of heavy) {
      if (v.kind === 'excavator') exc++;
      else if (v.kind === 'dumptruck') trk++;
      else if (v.kind === 'bulldozer') doz++;
      const m = this.getUnitMeta(v);
      dailyCost += m.opCost;
      if (m.status === 'RESTING') resting++;
      else {
        working++;
        if (m.hasAssign) assigned++;
      }
    }
    return { total: heavy.length, exc, trk, doz, working, assigned, resting, dailyCost, units: heavy };
  }

  _filterTilesForVehicle(v, tiles) {
    if (!v.assignedArea || !tiles.length) return tiles;
    const a = v.assignedArea;
    const r = a.radius || 9;
    const sub = tiles.filter((p) => {
      if (a.pitId && this.terrain.pitId[this.terrain.idx(p.x, p.z)] === a.pitId) return true;
      return Math.abs(p.x - a.tx) <= r && Math.abs(p.z - a.tz) <= r;
    });
    return sub;
  }

  spawnVehicle(kind, tx, tz, homeBldgId = 0) {
    const w = this.terrain.tileToWorld(tx, tz);
    const isCity = kind === 'police_car' || kind === 'fire_truck' || kind === 'ambulance' || kind === 'city_car';
    // Super-chill normal cruise speeds (1x feels calm & diorama-smooth; 2x / 4x speeds everything up!)
    const spdMap = {
      police_car: 6.4,
      ambulance: 6.6,
      fire_truck: 6.0,
      city_car: 5.8,
      dumptruck: 5.4,
      bulldozer: 3.9,
      excavator: 3.4,
    };
    const cat = VEHICLE_CATALOG[kind];
    const prefix = cat ? cat.prefix : (SERVICE_PREFIX[kind] || 'UNIT');
    const kNum = (this.kindSeq[kind] = (this.kindSeq[kind] || 1) + 1) - 1;
    const isSvc = !!SERVICE_UNITS[kind];
    const v = {
      id: this.vehSeq++,
      kind,
      callsign: `${prefix}-${String(kNum).padStart(2, '0')}`,
      parked: isSvc,
      svcState: isSvc ? 'parked' : null,
      siren: false,
      incidentId: null,
      callsHandled: 0,
      isCity,
      homeBldgId,
      x: w.x,
      z: w.z,
      rx: w.x,
      rz: w.z,
      yaw: 0,
      curSpeed: 0,
      curLaneOff: 0,
      houseYaw: 0,
      boomPitch: 0,
      bedTilt: 0,
      state: 'idle',
      resting: false,
      assignedArea: null,
      loadsMoved: 0,
      taskText: isCity ? 'City Commute' : 'Ready on Shift',
      tripKind: isCity ? 'commute' : 'haul',
      destName: '',
      targetTx: tx,
      targetTz: tz,
      path: [],
      smoothPath: [],
      cargoType: null,
      cargoQty: 0,
      workTimer: 0,
      waitTimer: 0,
      dwellTimer: 0,
      speed: spdMap[kind] || 5.8,
    };
    this.vehicles.push(v);
    return v;
  }

  getTimeHours() {
    return (this.dayTimer / this.dayLengthSec) * 24.0;
  }

  // Scale city commuter cars dynamically with actual housed/employed population!
  // 1:1 Real Citizen-Owned Cars: every city_car belongs to a specific housed citizen with a genuine long commute (or high wealth)!
  // In small towns most citizens walk instead of driving arbitrary fake cars.
  _syncCommuterVehicles() {
    const t = this.terrain;
    const roads = [];
    for (let z = 1; z < GRID - 1; z++) {
      for (let x = 1; x < GRID - 1; x++) {
        if (t.road[z * GRID + x]) roads.push({ x, z });
      }
    }
    if (!roads.length) return;

    const owners = this.citizens
      .filter((c) => c.ownsCar && c.homeId)
      .sort((a, b) => (b.commuteDist || 0) - (a.commuteDist || 0))
      .slice(0, 18);
    const ownerIds = new Set(owners.map((c) => c.id));

    // Remove cars whose owner moved away, lost their home, or switched to walking
    this.vehicles = this.vehicles.filter((v) => v.kind !== 'city_car' || ownerIds.has(v.driverCitizenId));

    const existingOwner = new Set(this.vehicles.filter((v) => v.kind === 'city_car').map((v) => v.driverCitizenId));
    const usedKeys = new Set();
    for (const v of this.vehicles) {
      const vt = t.worldToTile(v.x, v.z);
      usedKeys.add(`${vt.x},${vt.z}`);
    }

    for (let k = 0; k < owners.length; k++) {
      const c = owners[k];
      if (existingOwner.has(c.id)) {
        const car = this.vehicles.find((v) => v.kind === 'city_car' && v.driverCitizenId === c.id);
        if (car) car.homeBldgId = c.homeId;
        continue;
      }
      const home = this.buildings.find((b) => b.id === c.homeId);
      const rTile = home ? this._cityRoadNearBuilding(home, 4) : null;
      let pick = rTile && !usedKeys.has(`${rTile.x},${rTile.z}`) ? rTile : null;
      if (!pick) {
        for (let attempt = 0; attempt < roads.length; attempt++) {
          const cand = roads[(k * 7 + attempt) % roads.length];
          const ck = `${cand.x},${cand.z}`;
          if (usedKeys.has(ck)) continue;
          let clear = true;
          for (const v of this.vehicles) {
            if (v.parked) continue;
            const w = t.tileToWorld(cand.x, cand.z);
            if (Math.hypot(v.x - w.x, v.z - w.z) < TILE * 1.4) { clear = false; break; }
          }
          if (clear) { pick = cand; break; }
        }
      }
      if (!pick) pick = rTile || roads[k % roads.length];
      usedKeys.add(`${pick.x},${pick.z}`);
      const car = this.spawnVehicle('city_car', pick.x, pick.z, home ? home.id : 0);
      car.driverCitizenId = c.id;
      car.parked = true;
      car.parkedAtBldgId = c.homeId;
      car.tripKind = 'to_home';
      c.carCallsign = car.callsign;
    }
    // Clear carCallsign for non-owners
    for (const c of this.citizens) {
      if (!ownerIds.has(c.id)) c.carCallsign = null;
    }
  }

  // ---- Real-Time 3D Smooth Vehicle Kinematics, Citizen Flow & Expansion ----
  stepRealtime(dt, onFx) {
    const spd = this.simSpeed;
    if (spd <= 0) return;
    const sdt = dt * spd;

    // Synced 24-hour Day/Night clock: 1 full 24h cycle = 300s (5 chill minutes) at 1x -> Day increments cleanly at midnight 00:00!
    this.dayTimer += sdt;
    while (this.dayTimer >= this.dayLengthSec) {
      this.dayTimer -= this.dayLengthSec;
      this.runDayTick(true);
    }

    const pulse = this.getCityPulse();
    const pop = Math.max(1, this.citizens.length);
    // Congestion grows organically as town population expands & peaks during Morning / Evening Rush!
    const congestionScale = Math.max(0.32, Math.min(2.8, pop / 95)) * pulse.rushMult;

    // Equipment speed scales with Diesel supply, Citizen Crew Staffing, Depot tier, Eco-Turbo upgrade, AND Master Mechanics buff!
    const fuelFactor = this.res.diesel > 1 ? 1.0 : 0.16;
    const crewFactor = 0.35 + 0.65 * this.fleetStaffRatio;
    const depotBon = this.getFleetDepotBonuses();
    const techSpd = this.fleetTech && this.fleetTech.eco_diesel ? 1.25 : 1.0;
    const effDt = sdt * fuelFactor * crewFactor * this.getFleetSpeedBuffMult() * depotBon.speedMult * techSpd;

    this._stepBarge(sdt, onFx);
    this._contractTick += sdt;
    if (this._contractTick >= 1.2) {
      this._contractTick = 0;
      this._checkOuterIslands();
      this._updateContracts();
    }

    // Real SimCity cause-driven emergency incidents (0% chance in a calm, covered small town!)
    this._incidentTimer += sdt;
    if (this._incidentTimer >= 15) {
      this._incidentTimer = 0;
      this._rollIncidents();
    }
    this._dispatchIncidents(sdt);

    const digTiles = [];
    const dumpTiles = [];
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const zn = this.terrain.zone[z * GRID + x];
        if (zn === ZONE.DIG) digTiles.push({ x, z });
        else if (zn === ZONE.DUMP) dumpTiles.push({ x, z });
      }
    }
    const smelters = this.buildings.filter((b) => b.type === 'smelter');
    const refineries = this.buildings.filter((b) => b.type === 'diesel_gen');
    const cityRoads = [];
    for (let z = 1; z < GRID - 1; z++) {
      for (let x = 1; x < GRID - 1; x++) {
        if (this.terrain.road[z * GRID + x]) cityRoads.push({ x, z });
      }
    }

    // Smoothly decay live traffic/congestion heatmap so flow reflects current day/night & shift rhythm
    const decay = Math.exp(-sdt * 0.25);
    const tf = this.trafficField;
    let peakCong = 0;
    for (let i = 0; i < tf.length; i++) {
      if (tf[i] > 0.1) {
        tf[i] *= decay;
        if (tf[i] > peakCong) peakCong = tf[i];
      } else {
        tf[i] = 0;
      }
    }

    const hrsNow = this.getTimeHours();
    let yieldingCnt = 0;
    let activeCars = 0;
    const t = this.terrain;

    for (const v of this.vehicles) {
      if (!SERVICE_UNITS[v.kind] && !v.isCity) {
        v.parked = false;
      }

      if (v.resting) {
        v.curSpeed = Math.max(0, (v.curSpeed || 0) - sdt * 8);
        v.boomPitch *= 0.9;
        v.bedTilt *= 0.9;
        v.rx = v.x; v.rz = v.z;
        continue;
      }

      if (SERVICE_UNITS[v.kind]) {
        this._stepServiceVehicle(v, sdt);
        if (!v.parked) activeCars++;
      } else if (v.isCity) {
        this._stepCityVehicle(v, sdt, cityRoads, hrsNow);
        if (!v.parked) activeCars++;
      } else if (v.kind === 'excavator') {
        this._stepExcavator(v, effDt, digTiles, onFx);
      } else if (v.kind === 'dumptruck') {
        this._stepDumpTruck(v, effDt, digTiles, dumpTiles, smelters, refineries, onFx);
      } else if (v.kind === 'bulldozer') {
        this._stepBulldozer(v, effDt, digTiles, dumpTiles, onFx);
      }
      v.rx = v.x;
      v.rz = v.z;

      const ct = t.worldToTile(v.x, v.z);
      if (!v.parked && t.inBounds(ct.x, ct.z)) {
        const ci = t.idx(ct.x, ct.z);
        if (t.road[ci] || t.gravelRoad[ci]) {
          const isYield = v.waitTimer > 0.12;
          if (isYield) yieldingCnt++;
          const add = (isYield ? 26.0 : (v.curSpeed > 0.5 ? 9.5 : 2.5)) * congestionScale * sdt;
          tf[ci] = Math.min(100, tf[ci] + add);
          if (tf[ci] > peakCong) peakCong = tf[ci];
        }
      }
    }

    if (this.pendingFx.length) {
      if (onFx) for (const f of this.pendingFx) onFx(f.x, f.y, f.z, 'smoke', f.label);
      this.pendingFx.length = 0;
    }

    // Step living 3D sidewalk pedestrians (indoors vs outdoors aligned to Day/Night & Job Shifts!)
    const outdoorWalkers = this._stepWalkers(sdt, cityRoads, pulse, congestionScale);

    this.trafficStats = {
      activeCars,
      activeWalkers: outdoorWalkers,
      outdoorWalkers,
      indoorCitizens: Math.max(0, this.citizens.length - outdoorWalkers),
      yielding: yieldingCnt,
      peakCongestion: Math.round(peakCong),
      schedulePhase: pulse.phase,
    };
  }

  // Solid Forward Same-Lane, Intersection Cross-Traffic, Physical Proximity & Zebra Crosswalk Yielding!
  _yieldFactor(v) {
    const fwdX = Math.sin(v.yaw), fwdZ = Math.cos(v.yaw);
    const minSep = v.isCity ? 2.2 : 2.75;
    let minFactor = 1.0;
    for (const o of this.vehicles) {
      if (o === v || o.parked) continue;
      const dx = o.x - v.x, dz = o.z - v.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 49.0 || d2 < 0.0001) continue;
      const d = Math.sqrt(d2);
      const ahead = (dx * fwdX + dz * fwdZ) / d;

      // 1. Hard physical proximity stop against ANY non-parked vehicle ahead (prevents clipping/overlapping!)
      if (d < minSep && ahead > 0.15) return 0.0;

      // 2. Intersection cross-traffic yield: perpendicular moving vehicle closer to crossing point
      const oFx = Math.sin(o.yaw), oFz = Math.cos(o.yaw);
      const dirDot = fwdX * oFx + fwdZ * oFz;
      if (Math.abs(dirDot) < 0.45 && d < 5.5 && ahead > 0.35) {
        const myProj = Math.abs(dx * fwdX + dz * fwdZ);
        const oProj = Math.abs((-dx) * oFx + (-dz) * oFz);
        if (oProj < myProj + 0.4 && (o.curSpeed || 0) > 0.25) {
          const cf = Math.max(0, (d - minSep) / (5.5 - minSep));
          if (cf < minFactor) minFactor = cf;
          continue;
        }
      }

      if (v.isCity !== o.isCity && d2 > 14.0) continue;
      if (ahead < 0.62) continue;
      const lateral = Math.abs(dx * fwdZ - dz * fwdX);
      if (lateral > 1.48) continue;
      // Ignore oncoming vehicles travelling cleanly in the opposite lane
      if (dirDot < -0.55 && lateral > 0.72) continue;
      if (d < 3.6) return 0.0;
      if (d < 6.4) {
        const f = Math.max(0, (d - 3.6) / 2.8);
        if (f < minFactor) minFactor = f;
      }
    }
    // Politely slow/stop before painted zebra crosswalks when a citizen is crossing ahead!
    if (v.isCity) {
      for (const p of this.walkers) {
        if (p.indoors || !p.onCrosswalk) continue;
        const dx = p.rx - v.x, dz = p.rz - v.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 28.0 || d2 < 0.01) continue;
        const d = Math.sqrt(d2);
        const ahead = (dx * fwdX + dz * fwdZ) / d;
        if (ahead < 0.58) continue;
        const lateral = Math.abs(dx * fwdZ - dz * fwdX);
        if (lateral > 1.85) continue;
        if (d < 2.8) return 0.0;
        if (d < 5.2) {
          const f = Math.max(0, (d - 2.8) / 2.4);
          if (f < minFactor) minFactor = f;
        }
      }
    }
    return minFactor;
  }

  // Convert tile path into smooth right-hand lane waypoints with quadratic-Bezier rounded corners!
  _buildSmoothWaypoints(tilePath, mode = 'heavy', laneOff = 0.92) {
    const t = this.terrain;
    if (!tilePath || !tilePath.length) return [];
    const pts = tilePath.map((p) => {
      const w = t.tileToWorld(p.x, p.z);
      const i = t.idx(p.x, p.z);
      const onRoad = t.road[i] === 1 || t.gravelRoad[i] === 1;
      return { x: w.x, z: w.z, tx: p.x, tz: p.z, onRoad };
    });
    if (pts.length === 1) return [{ x: pts[0].x, z: pts[0].z, tx: pts[0].tx, tz: pts[0].tz, corner: false }];

    const out = [];
    const filletR = 1.95; // Corner turn radius inside 5.2m tile -> wide left turns, tight right turns!

    const unitDir = (a, b) => {
      const dx = b.x - a.x, dz = b.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      return { x: dx / l, z: dz / l };
    };
    // True Three.js right-hand normal R = F x U = (-fz, fx) -> North American right-hand traffic!
    const rightOf = (d) => ({ x: -d.z, z: d.x });

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const off = p.onRoad ? laneOff : 0;

      if (i === 0) {
        const dNext = unitDir(p, pts[1]);
        const r = rightOf(dNext);
        out.push({ x: p.x + r.x * off, z: p.z + r.z * off, tx: p.tx, tz: p.tz, corner: false });
        continue;
      }
      if (i === pts.length - 1) {
        const dPrev = unitDir(pts[i - 1], p);
        const r = rightOf(dPrev);
        out.push({ x: p.x + r.x * off, z: p.z + r.z * off, tx: p.tx, tz: p.tz, corner: false });
        continue;
      }

      const d1 = unitDir(pts[i - 1], p);
      const d2 = unitDir(p, pts[i + 1]);
      const dot = d1.x * d2.x + d1.z * d2.z;
      const r1 = rightOf(d1);
      const r2 = rightOf(d2);

      if (dot > 0.95) {
        // Straight continuation: single clean right-hand lane point
        out.push({ x: p.x + r1.x * off, z: p.z + r1.z * off, tx: p.tx, tz: p.tz, corner: false });
      } else if (dot < -0.8) {
        // Rare U-turn at dead-end: smooth wide semicircular turn around tile center
        const ax = p.x - d1.x * 1.1 + r1.x * off;
        const az = p.z - d1.z * 1.1 + r1.z * off;
        const bx = p.x + d2.x * 1.1 + r2.x * off;
        const bz = p.z + d2.z * 1.1 + r2.z * off;
        const cx = p.x + d1.x * 1.15;
        const cz = p.z + d1.z * 1.15;
        for (const u of [0.25, 0.5, 0.75, 1.0]) {
          const mu = 1 - u;
          out.push({
            x: mu * mu * ax + 2 * mu * u * cx + u * u * bx,
            z: mu * mu * az + 2 * mu * u * cz + u * u * bz,
            tx: p.tx, tz: p.tz, corner: true,
          });
        }
      } else {
        // 90-degree corner: exact intersection C of incoming & outgoing right-hand lane lines!
        // Tight right turns, wide sweeping left turns via 3-sample quadratic Bezier arc!
        const ax = p.x - d1.x * filletR + r1.x * off;
        const az = p.z - d1.z * filletR + r1.z * off;
        const bx = p.x + d2.x * filletR + r2.x * off;
        const bz = p.z + d2.z * filletR + r2.z * off;
        const cx = p.x + (r1.x + r2.x) * off;
        const cz = p.z + (r1.z + r2.z) * off;
        for (const u of [0.0, 0.33, 0.67, 1.0]) {
          const mu = 1 - u;
          out.push({
            x: mu * mu * ax + 2 * mu * u * cx + u * u * bx,
            z: mu * mu * az + 2 * mu * u * cz + u * u * bz,
            tx: p.tx, tz: p.tz, corner: true,
          });
        }
      }
    }
    return out;
  }

  _moveToward(v, wx, wz, targetSpeed, dt, isCorner = false, isFinal = false) {
    const dx = wx - v.x, dz = wz - v.z;
    const dist = Math.hypot(dx, dz);
    const arrivalR = isFinal ? 0.48 : 0.78;
    if (dist < arrivalR) return true;

    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - v.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    // Smooth steering rate-limited turn so vehicles carve arcs cleanly instead of snapping!
    const steerRate = isCorner ? 5.6 : 4.8;
    const maxStepYaw = steerRate * dt;
    v.yaw += Math.max(-maxStepYaw, Math.min(maxStepYaw, diff * Math.min(1, dt * 6.5)));

    // Gentle speed modulation around corners, approach to stops, and solid yielding (ZERO ghosting!)
    const yFactor = this._yieldFactor(v);
    if (yFactor < 0.15) {
      v.waitTimer = (v.waitTimer || 0) + dt;
    } else {
      v.waitTimer = Math.max(0, (v.waitTimer || 0) - dt * 2);
    }
    // True deadlock resolution: replan cleanly instead of ever ghosting through another vehicle!
    if (v.waitTimer > 4.0) {
      v.waitTimer = 0;
      v.curSpeed = 0;
      v.smoothPath = [];
      if (!SERVICE_UNITS[v.kind]) v.state = 'idle';
      return false;
    }
    const angleSlow = Math.max(0.55, 1.0 - Math.abs(diff) * 0.35);
    const cornerSlow = isCorner ? 0.74 : 1.0;
    const stopSlow = (isFinal && dist < 2.2) ? Math.max(0.35, dist / 2.2) : 1.0;
    const desired = targetSpeed * cornerSlow * angleSlow * stopSlow * yFactor;

    // Smooth acceleration & braking (no instant jump-start or freeze!)
    const cur = v.curSpeed || 0;
    const rate = desired > cur ? 4.2 : 8.5;
    v.curSpeed = cur + Math.max(-rate * dt, Math.min(rate * dt, desired - cur));

    const step = Math.min(dist, Math.max(0, v.curSpeed) * dt);
    if (step > 0.0001) {
      const nx = v.x + (dx / dist) * step;
      const nz = v.z + (dz / dist) * step;
      const t = this.terrain;
      const nt = t.worldToTile(nx, nz);
      let blocked = !t.inBounds(nt.x, nt.z);
      if (!blocked) {
        const ni = t.idx(nt.x, nt.z);
        if (t.bldg[ni] > 0 || t.oceanMask[ni] === 1) blocked = true;
        else if (!v.isCity && t.road[ni] === 1) blocked = true;
        else if (v.kind === 'city_car' && t.road[ni] !== 1) blocked = true;
      }
      // Solid vehicle-to-vehicle bumper stop: never advance into another vehicle's physical body while braking!
      if (!blocked) {
        const minBody = v.isCity ? 1.9 : 2.15;
        for (const o of this.vehicles) {
          if (o === v || o.parked) continue;
          const curD = Math.hypot(o.x - v.x, o.z - v.z);
          const nxtD = Math.hypot(o.x - nx, o.z - nz);
          if (nxtD < minBody && nxtD < curD) {
            blocked = true;
            v.curSpeed = 0;
            v.waitTimer = (v.waitTimer || 0) + dt;
            if (v.waitTimer > 4.0) {
              v.waitTimer = 0;
              v.smoothPath = [];
              if (!SERVICE_UNITS[v.kind]) v.state = 'idle';
            }
            return false;
          }
        }
      }
      if (blocked) {
        // Solid world boundary! Hold position & trigger clean replan instead of clipping
        v.curSpeed = 0;
        v.smoothPath = [];
        if (!SERVICE_UNITS[v.kind]) v.state = 'idle';
        return false;
      }
      v.x = nx;
      v.z = nz;
    }
    return false;
  }

  _nearestTile(v, list) {
    if (!list.length) return null;
    let best = null, bestD = 1e9;
    for (const p of list) {
      const w = this.terrain.tileToWorld(p.x, p.z);
      const d = Math.hypot(w.x - v.x, w.z - v.z);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  _roadNearBuilding(b, maxR = 8) {
    return this._cityRoadNearBuilding(b, maxR);
  }

  // Directional Road BFS over (tile, heading): FORBIDS mid-block U-turns on straight streets!
  // Vehicles only reverse at true dead-ends (degree 1); otherwise they continue to the next intersection & loop smoothly!
  _findDirectionalRoadPath(sx, sz, curYaw, gx, gz) {
    const t = this.terrain;
    if (!t.inBounds(sx, sz) || !t.inBounds(gx, gz)) return [];
    const startI = sz * GRID + sx;
    const goalI = gz * GRID + gx;
    if (!t.road[startI] || !t.road[goalI]) return [];

    // 0:E (+1,0), 1:W (-1,0), 2:S (0,+1), 3:N (0,-1)
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const opp = [1, 0, 3, 2];
    const fx = Math.sin(curYaw || 0), fz = Math.cos(curYaw || 0);
    let startDir = 0, bestDot = -2;
    for (let d = 0; d < 4; d++) {
      const dot = fx * dirs[d][0] + fz * dirs[d][1];
      if (dot > bestDot) { bestDot = dot; startDir = d; }
    }

    const totalStates = GRID * GRID * 4;
    if (!this._dbfsPrev || this._dbfsPrev.length !== totalStates) {
      this._dbfsPrev = new Int32Array(totalStates);
      this._dbfsVis = new Uint8Array(totalStates);
      this._dbfsQueue = new Int32Array(totalStates);
    }
    const prev = this._dbfsPrev;
    const vis = this._dbfsVis;
    const q = this._dbfsQueue;
    vis.fill(0);

    const startState = startI * 4 + startDir;
    let head = 0, tail = 0;
    q[tail++] = startState;
    vis[startState] = 1;
    prev[startState] = -1;

    let goalState = -1;
    while (head < tail && tail < 4800) {
      const st = q[head++];
      const curTile = st >> 2;
      const curDir = st & 3;
      if (curTile === goalI && st !== startState) {
        goalState = st;
        break;
      }
      const cx = curTile % GRID, cz = (curTile / GRID) | 0;
      let deg = 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + dirs[d][0], nz = cz + dirs[d][1];
        if (nx >= 0 && nz >= 0 && nx < GRID && nz < GRID && t.road[nz * GRID + nx]) deg++;
      }
      const forbidReverse = deg > 1;
      for (let d = 0; d < 4; d++) {
        if (forbidReverse && d === opp[curDir]) continue; // ZERO mid-block U-turns!
        const nx = cx + dirs[d][0], nz = cz + dirs[d][1];
        if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
        const ni = nz * GRID + nx;
        if (!t.road[ni]) continue;
        const nst = ni * 4 + d;
        if (vis[nst]) continue;
        vis[nst] = 1;
        prev[nst] = st;
        q[tail++] = nst;
      }
    }

    if (goalState === -1) return this._findRoadBFS(sx, sz, gx, gz);
    const out = [];
    let c = goalState;
    let guard = 0;
    while (c !== -1 && guard < 220) {
      const ti = c >> 2;
      out.push({ x: ti % GRID, z: (ti / GRID) | 0 });
      if (c === startState) break;
      c = prev[c];
      guard++;
    }
    out.reverse();
    return out;
  }

  // Ultra-fast Road-Only BFS fallback (<0.03ms, zero GC!)
  _findRoadBFS(sx, sz, gx, gz) {
    const t = this.terrain;
    if (!t.inBounds(sx, sz) || !t.inBounds(gx, gz)) return [];
    const startI = sz * GRID + sx;
    const goalI = gz * GRID + gx;
    if (startI === goalI) return [{ x: gx, z: gz }];

    const n = GRID * GRID;
    if (!this._bfsPrev || this._bfsPrev.length !== n) {
      this._bfsPrev = new Int32Array(n);
      this._bfsVis = new Uint8Array(n);
      this._bfsQueue = new Int32Array(n);
    }
    const prev = this._bfsPrev;
    const vis = this._bfsVis;
    const q = this._bfsQueue;
    vis.fill(0);

    let head = 0, tail = 0;
    q[tail++] = startI;
    vis[startI] = 1;
    prev[startI] = -1;

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let found = false;
    while (head < tail && tail < 1400) {
      const cur = q[head++];
      if (cur === goalI) { found = true; break; }
      const cx = cur % GRID, cz = (cur / GRID) | 0;
      for (const [dx, dz] of dirs) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
        const ni = nz * GRID + nx;
        if (vis[ni] || !t.road[ni]) continue;
        vis[ni] = 1;
        prev[ni] = cur;
        q[tail++] = ni;
      }
    }
    if (!found) return [];
    const out = [];
    let c = goalI;
    let guard = 0;
    while (c !== -1 && guard < 180) {
      out.push({ x: c % GRID, z: (c / GRID) | 0 });
      if (c === startI) break;
      c = prev[c];
      guard++;
    }
    out.reverse();
    return out;
  }

  _findHaulPath(sx, sz, gx, gz, mode = 'heavy') {
    const t = this.terrain;
    sx = Math.max(0, Math.min(GRID - 1, sx));
    sz = Math.max(0, Math.min(GRID - 1, sz));
    gx = Math.max(0, Math.min(GRID - 1, gx));
    gz = Math.max(0, Math.min(GRID - 1, gz));
    const startI = sz * GRID + sx;
    const goalI = gz * GRID + gx;
    if (startI === goalI) return [{ x: gx, z: gz }];

    const n = GRID * GRID;
    if (!this._pfDist || this._pfDist.length !== n) {
      this._pfDist = new Float32Array(n);
      this._pfPrev = new Int32Array(n);
      this._pfVis = new Uint8Array(n);
    }
    const dist = this._pfDist;
    const prev = this._pfPrev;
    const vis = this._pfVis;
    dist.fill(1e9);
    prev.fill(-1);
    vis.fill(0);

    const heapI = [startI];
    const heapD = [0];
    dist[startI] = 0;

    const push = (idx, d) => {
      let k = heapI.length;
      heapI.push(idx); heapD.push(d);
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heapD[p] <= d) break;
        heapI[k] = heapI[p]; heapD[k] = heapD[p];
        k = p;
      }
      heapI[k] = idx; heapD[k] = d;
    };
    const pop = () => {
      const top = heapI[0];
      const lastI = heapI.pop(), lastD = heapD.pop();
      if (heapI.length) {
        let k = 0;
        const len = heapI.length;
        while (true) {
          let l = k * 2 + 1, r = l + 1, sm = k;
          if (l < len && heapD[l] < heapD[sm]) sm = l;
          if (r < len && heapD[r] < heapD[sm]) sm = r;
          if (sm === k) break;
          heapI[k] = heapI[sm]; heapD[k] = heapD[sm];
          k = sm;
        }
        heapI[k] = lastI; heapD[k] = lastD;
      }
      return top;
    };

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let iters = 0;
    while (heapI.length && iters < 3200) {
      iters++;
      const cur = pop();
      if (vis[cur]) continue;
      vis[cur] = 1;
      if (cur === goalI) break;

      const cx = cur % GRID, cz = (cur / GRID) | 0;
      const curH = t.height[cur];
      const curD = dist[cur];

      for (const [dx, dz] of dirs) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
        const ni = nz * GRID + nx;
        if (vis[ni]) continue;

        let stepCost;
        if (mode === 'city') {
          // Strict City Street pathing — NEVER crosses buildings, ocean, grass, or utility roads!
          if (t.bldg[ni] > 0 || t.oceanMask[ni] === 1 || t.road[ni] !== 1) continue;
          stepCost = 0.8;
        } else if (mode === 'emergency_mixed') {
          // Emergency-only fallback when answering an industrial plant fire: road + gravelRoad only (NO grass/bldg/ocean!)
          if (t.bldg[ni] > 0 || t.oceanMask[ni] === 1 || (t.road[ni] !== 1 && t.gravelRoad[ni] !== 1 && t.mineRoad[ni] !== 1)) continue;
          stepCost = t.road[ni] ? 0.8 : 1.1;
        } else {
          // Strict Heavy Equipment Utility Network — NEVER City Streets, buildings, ocean, or open grass!
          const pass = this._isHeavyPassable(nx, nz);
          if (!pass.ok) continue;
          stepCost = pass.cost;
          // Prevent chaining staging aprons across open grass
          const curPass = this._isHeavyPassable(cx, cz);
          if (curPass.apron && pass.apron && cur !== startI) continue;
        }
        const dh = Math.abs(t.height[ni] - curH);
        if (dh > 1.25 && mode === 'city') continue;
        if (dh > 0.9) stepCost += dh * 9.0;
        const nd = curD + stepCost;
        if (nd < dist[ni]) {
          dist[ni] = nd;
          prev[ni] = cur;
          push(ni, nd);
        }
      }
    }

    // NEVER return a straight-line beeline if goal is unreachable!
    if (prev[goalI] === -1) return [];
    const out = [];
    let c = goalI;
    let guard = 0;
    while (c !== -1 && c !== startI && guard < 240) {
      out.push({ x: c % GRID, z: (c / GRID) | 0 });
      c = prev[c];
      guard++;
    }
    out.reverse();
    return out;
  }

  _setVehicleGoal(v, gx, gz, allowEmergencyMixed = false) {
    v.targetTx = gx;
    v.targetTz = gz;
    const cur = this.terrain.worldToTile(v.x, v.z);
    const t = this.terrain;
    let tilePath = null;
    if (v.isCity) {
      if (t.inBounds(cur.x, cur.z) && t.road[t.idx(cur.x, cur.z)]
        && t.inBounds(gx, gz) && t.road[t.idx(gx, gz)]) {
        tilePath = this._findDirectionalRoadPath(cur.x, cur.z, v.yaw, gx, gz);
      }
      if ((!tilePath || !tilePath.length) && allowEmergencyMixed && SERVICE_UNITS[v.kind]) {
        const hp = this._findHaulPath(cur.x, cur.z, gx, gz, 'emergency_mixed');
        if (hp.length) tilePath = [{ x: cur.x, z: cur.z }, ...hp];
      }
      // NO off-road fallback for city vehicles!
      if (!tilePath || !tilePath.length) {
        v.path = [];
        v.smoothPath = [];
        return false;
      }
    } else {
      const hp = this._findHaulPath(cur.x, cur.z, gx, gz, 'heavy');
      if (!hp.length) {
        v.path = [];
        v.smoothPath = [];
        return false;
      }
      tilePath = [{ x: cur.x, z: cur.z }, ...hp];
    }
    v.path = tilePath;
    const isNarrow = !v.isCity && t.inBounds(cur.x, cur.z) && t.mineRoad[t.idx(cur.x, cur.z)] === 1 && t.gravelRoad[t.idx(cur.x, cur.z)] !== 1;
    // 1.08m lane offset on 5.2m City Streets (2.16m opposing separation); 1.12m on Utility Roads (2.24m opposing separation for ALL heavy units!)
    const laneOff = v.isCity ? 1.08 : (!isNarrow ? 1.12 : 0.0);
    v.smoothPath = this._buildSmoothWaypoints(tilePath, v.isCity ? 'city' : 'heavy', laneOff);
    // Keep narrow 1-lane mine ramps & pit tiles centered
    if (!v.isCity) {
      for (const wp of v.smoothPath) {
        if (t.inBounds(wp.tx, wp.tz)) {
          const wi = t.idx(wp.tx, wp.tz);
          if (t.gravelRoad[wi] !== 1) {
            const wc = t.tileToWorld(wp.tx, wp.tz);
            wp.x = wc.x;
            wp.z = wc.z;
          }
        }
      }
    }
    // Skip redundant point right under the vehicle's wheels
    while (v.smoothPath.length > 1 && Math.hypot(v.smoothPath[0].x - v.x, v.smoothPath[0].z - v.z) < 1.0) {
      v.smoothPath.shift();
    }
    return v.smoothPath.length > 0;
  }

  _followPath(v, speed, dt) {
    const t = this.terrain;
    if (!v.smoothPath || !v.smoothPath.length) {
      return false;
    }
    const wp = v.smoothPath[0];
    const cur = t.worldToTile(v.x, v.z);
    const ci = t.inBounds(cur.x, cur.z) ? t.idx(cur.x, cur.z) : 0;
    const roadMult = t.road[ci] ? 1.18 : (t.gravelRoad[ci] ? 1.15 : (t.mineRoad[ci] ? 1.06 : 0.86));
    const isFinal = v.smoothPath.length === 1;
    if (this._moveToward(v, wp.x, wp.z, speed * roadMult, dt, !!wp.corner, isFinal)) {
      v.smoothPath.shift();
      return v.smoothPath.length === 0;
    }
    return false;
  }

  // Spread cars deterministically across road tiles bordering a building so commuters don't pile up on 1 tile!
  _cityRoadSlotForBuilding(b, seed = 0, maxR = 2) {
    if (!b) return null;
    const t = this.terrain;
    const ring1 = [];
    const outer = [];
    const x0 = b.tx - maxR, x1 = b.tx + b.size - 1 + maxR;
    const z0 = b.tz - maxR, z1 = b.tz + b.size - 1 + maxR;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (!t.inBounds(x, z)) continue;
        const i = t.idx(x, z);
        if (t.road[i] !== 1 || t.bldg[i] || t.oceanMask[i]) continue;
        const dx = x < b.tx ? b.tx - x : (x >= b.tx + b.size ? x - (b.tx + b.size - 1) : 0);
        const dz = z < b.tz ? b.tz - z : (z >= b.tz + b.size ? z - (b.tz + b.size - 1) : 0);
        if (dx + dz === 1) ring1.push({ x, z });
        else outer.push({ x, z });
      }
    }
    const pool = ring1.length ? ring1 : outer;
    if (!pool.length) return this._cityRoadNearBuilding(b, 4);
    return pool[Math.abs(seed) % pool.length];
  }

  // Strict Real Citizen-Owned Car Commute Engine (ZERO random roaming, ZERO fake patrol branches!)
  // Every city_car drives strictly between its owner's real Home, Workplace & Market on schedule, then parks!
  _stepCityVehicle(v, dt, cityRoads, hrs = this.getTimeHours()) {
    if (SERVICE_UNITS[v.kind] || !cityRoads.length) return;
    const owner = v.driverCitizenId ? this.citizens.find((c) => c.id === v.driverCitizenId) : null;
    if (!owner || !owner.homeId) {
      v.parked = true; v.curSpeed = 0; v.smoothPath = [];
      return;
    }

    const byId = (id) => (id && id > 0 ? this.buildings.find((b) => b.id === id) : null);
    const homeB = byId(owner.homeId);
    const jobB = owner.jobId === -1
      ? (this.buildings.find((b) => b.type === 'depot' || b.type === 'mine_tower') || homeB)
      : (byId(owner.jobId) || homeB);
    const recB = byId(owner.recId) || homeB;

    // Schedule target strictly from owner's real Home / Work / Market buildings
    let wantBldg = homeB;
    let wantKind = 'to_home';
    if (hrs >= 6.0 && hrs < 12.0) { wantBldg = jobB; wantKind = 'to_work'; }
    else if (hrs >= 12.0 && hrs < 14.0 && recB && recB.id !== jobB?.id) { wantBldg = recB; wantKind = 'to_rec'; }
    else if (hrs >= 14.0 && hrs < 16.5) { wantBldg = jobB; wantKind = 'to_work'; }
    else if (hrs >= 16.5 && hrs < 19.5 && recB && recB.id !== homeB?.id && owner.id % 2 === 0) { wantBldg = recB; wantKind = 'to_rec'; }
    else { wantBldg = homeB; wantKind = 'to_home'; }

    if (!wantBldg) { v.parked = true; v.curSpeed = 0; return; }

    // Already parked at the correct schedule building? Stay parked! (No random driving at night or during shift!)
    if (v.parked && v.parkedAtBldgId === wantBldg.id) {
      v.curSpeed = 0;
      return;
    }

    const goalTile = this._cityRoadSlotForBuilding(wantBldg, v.id + (wantKind === 'to_rec' ? 3 : 0), 2);
    const curT = this.terrain.worldToTile(v.x, v.z);
    const distToGoal = goalTile ? Math.abs(curT.x - goalTile.x) + Math.abs(curT.z - goalTile.z) : 99;
    const isNight = hrs >= 22.0 || hrs < 5.5;

    // Curb-full fallback: if already right next to destination (<=2 tiles, or <=3 at night) and waiting on traffic, park cleanly!
    if (!v.parked && (v.waitTimer || 0) > (isNight ? 1.0 : 1.5) && distToGoal <= (isNight ? 3 : 2)) {
      v.parked = true;
      v.parkedAtBldgId = wantBldg.id;
      v.tripKind = wantKind;
      v.destBldgId = wantBldg.id;
      v.destName = BUILDINGS[wantBldg.type].name;
      v.curSpeed = 0;
      v.waitTimer = 0;
      v.smoothPath = [];
      v.state = 'idle';
      return;
    }

    // Need a new trip to the scheduled destination?
    if (v.parked || v.state === 'idle' || !v.smoothPath || !v.smoothPath.length) {
      if (!goalTile || distToGoal === 0 || (isNight && distToGoal <= 2)) {
        v.parked = true;
        v.parkedAtBldgId = wantBldg.id;
        v.tripKind = wantKind;
        v.destBldgId = wantBldg.id;
        v.destName = BUILDINGS[wantBldg.type].name;
        v.curSpeed = 0;
        v.waitTimer = 0;
        v.smoothPath = [];
        return;
      }
      // Check if owner's current tile is connected on City Streets; otherwise park at home
      if (!this._setVehicleGoal(v, goalTile.x, goalTile.z)) {
        v.parked = true;
        v.parkedAtBldgId = wantBldg.id;
        v.curSpeed = 0;
        v.waitTimer = 0;
        return;
      }
      v.parked = false;
      v.waitTimer = 0;
      v.tripKind = wantKind;
      v.destBldgId = wantBldg.id;
      v.destName = BUILDINGS[wantBldg.type].name;
      v.originName = homeB && wantKind === 'to_work' ? BUILDINGS[homeB.type].name : (v.originName || BUILDINGS[homeB.type].name);
      v.state = 'driving';
    }

    if (this._followPath(v, v.speed, dt)) {
      v.state = 'idle';
      v.parked = true;
      v.parkedAtBldgId = v.destBldgId || wantBldg.id;
      v.curSpeed = 0;
      v.waitTimer = 0;
    }
  }

  // ---- 4-Corner Sidewalk & Painted Zebra Crosswalk Pedestrian Graph --------
  // Corner indices on every road tile: 0=NW(-,-), 1=NE(+,-), 2=SW(-,+), 3=SE(+,+)
  // Pedestrians walk STRICTLY on concrete sidewalks (2.20m from road center, clear of both cars AND 2.46m street poles)
  // and ONLY cross asphalt right on painted white zebra crosswalks at intersections (ZERO mid-block jaywalking!).
  _cornerWorld(tx, tz, corner) {
    const w = this.terrain.tileToWorld(tx, tz);
    const sx = (corner & 1) ? 1 : -1;
    const sz = (corner & 2) ? 1 : -1;
    const cOff = 2.18;
    return { x: w.x + sx * cOff, z: w.z + sz * cOff };
  }

  _buildingSideCorner(b, rt, seedIdx = 0) {
    if (!b || !rt) return seedIdx & 3;
    const bx = b.tx + b.size * 0.5;
    const bz = b.tz + b.size * 0.5;
    const dx = bx - (rt.x + 0.5);
    const dz = bz - (rt.z + 0.5);
    const t = this.terrain;
    const i = t.idx(rt.x, rt.z);
    const hasE = rt.x + 1 < GRID && t.road[i + 1];
    const hasW = rt.x - 1 >= 0 && t.road[i - 1];
    const hasS = rt.z + 1 < GRID && t.road[i + GRID];
    const hasN = rt.z - 1 >= 0 && t.road[i - GRID];
    // Pick the concrete sidewalk corner facing the building (never stepping onto asphalt!)
    if (Math.abs(dz) >= Math.abs(dx)) {
      const wantSouth = dz >= 0;
      const preferS = wantSouth ? !hasS : hasN;
      const eastBit = seedIdx & 1;
      return (preferS ? 2 : 0) | eastBit;
    } else {
      const wantEast = dx >= 0;
      const preferE = wantEast ? !hasE : hasW;
      const southBit = (seedIdx & 1) ? 2 : 0;
      return southBit | (preferE ? 1 : 0);
    }
  }

  _findSidewalkPath(stx, stz, sCorner, gtx, gtz, gCorner) {
    const t = this.terrain;
    if (!t.inBounds(stx, stz) || !t.inBounds(gtx, gtz)) return [];
    const sTile = stz * GRID + stx;
    const gTile = gtz * GRID + gtx;
    if (!t.road[sTile] || !t.road[gTile]) return [];

    const startState = sTile * 4 + (sCorner & 3);
    const goalState = gTile * 4 + (gCorner & 3);
    if (startState === goalState) return [];

    const total = GRID * GRID * 4;
    if (!this._swDist || this._swDist.length !== total) {
      this._swDist = new Float32Array(total);
      this._swPrev = new Int32Array(total);
      this._swCross = new Uint8Array(total);
      this._swVis = new Uint8Array(total);
    }
    const dist = this._swDist;
    const prev = this._swPrev;
    const crossArr = this._swCross;
    const vis = this._swVis;

    // Fast sparse visited reset (only clear nodes we actually touch!)
    const touched = [];
    const heapS = [startState];
    const heapD = [0];
    dist[startState] = 0;
    prev[startState] = -1;
    crossArr[startState] = 0;
    vis[startState] = 1;
    touched.push(startState);

    const push = (st, d) => {
      let k = heapS.length;
      heapS.push(st); heapD.push(d);
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heapD[p] <= d) break;
        heapS[k] = heapS[p]; heapD[k] = heapD[p];
        k = p;
      }
      heapS[k] = st; heapD[k] = d;
    };
    const pop = () => {
      const top = heapS[0];
      const ls = heapS.pop(), ld = heapD.pop();
      if (heapS.length) {
        let k = 0;
        const len = heapS.length;
        while (true) {
          let l = k * 2 + 1, r = l + 1, sm = k;
          if (l < len && heapD[l] < heapD[sm]) sm = l;
          if (r < len && heapD[r] < heapD[sm]) sm = r;
          if (sm === k) break;
          heapS[k] = heapS[sm]; heapD[k] = heapD[sm];
          k = sm;
        }
        heapS[k] = ls; heapD[k] = ld;
      }
      return top;
    };

    const relax = (nst, nd, isCross, cur) => {
      if (!vis[nst]) {
        vis[nst] = 1;
        dist[nst] = 1e9;
        touched.push(nst);
      }
      if (nd < dist[nst]) {
        dist[nst] = nd;
        prev[nst] = cur;
        crossArr[nst] = isCross ? 1 : 0;
        push(nst, nd);
      }
    };

    let found = false;
    let iters = 0;
    while (heapS.length && iters < 2400) {
      iters++;
      const cur = pop();
      if (vis[cur] === 2) continue;
      vis[cur] = 2;
      if (cur === goalState) { found = true; break; }

      const ti = cur >> 2;
      const c = cur & 3;
      const tx = ti % GRID, tz = (ti / GRID) | 0;
      const cd = dist[cur];

      const hasE = tx + 1 < GRID && t.road[ti + 1] === 1;
      const hasW = tx - 1 >= 0 && t.road[ti - 1] === 1;
      const hasS = tz + 1 < GRID && t.road[ti + GRID] === 1;
      const hasN = tz - 1 >= 0 && t.road[ti - GRID] === 1;
      const isJunction = (hasE || hasW) && (hasN || hasS);

      // 1. Intra-tile edges: pure sidewalk on non-road edges; ZEBRA CROSSWALK ONLY on junction road arms!
      // Horizontal edge: 0(NW) <-> 1(NE) on North side; 2(SW) <-> 3(SE) on South side
      const hOther = c ^ 1;
      const onSouth = (c & 2) !== 0;
      const hRoad = onSouth ? hasS : hasN;
      if (!hRoad) {
        relax(ti * 4 + hOther, cd + 1.0, false, cur);
      } else if (isJunction) {
        relax(ti * 4 + hOther, cd + 2.4, true, cur); // Painted white zebra crosswalk!
      }

      // Vertical edge: 0(NW) <-> 2(SW) on West side; 1(NE) <-> 3(SE) on East side
      const vOther = c ^ 2;
      const onEast = (c & 1) !== 0;
      const vRoad = onEast ? hasE : hasW;
      if (!vRoad) {
        relax(ti * 4 + vOther, cd + 1.0, false, cur);
      } else if (isJunction) {
        relax(ti * 4 + vOther, cd + 2.4, true, cur); // Painted white zebra crosswalk!
      }

      // 2. Inter-tile continuous sidewalk bridges (stepping cleanly across tile seam on the same concrete sidewalk!)
      if (onEast && hasE) relax((ti + 1) * 4 + (c ^ 1), cd + 0.25, false, cur);
      if (!onEast && hasW) relax((ti - 1) * 4 + (c ^ 1), cd + 0.25, false, cur);
      if (onSouth && hasS) relax((ti + GRID) * 4 + (c ^ 2), cd + 0.25, false, cur);
      if (!onSouth && hasN) relax((ti - GRID) * 4 + (c ^ 2), cd + 0.25, false, cur);
    }

    const out = [];
    if (found) {
      let c = goalState;
      let guard = 0;
      while (c !== -1 && c !== startState && guard < 260) {
        const ti = c >> 2;
        const corner = c & 3;
        const tx = ti % GRID, tz = (ti / GRID) | 0;
        const pt = this._cornerWorld(tx, tz, corner);
        out.push({ x: pt.x, z: pt.z, tx, tz, corner, cross: crossArr[c] === 1 });
        c = prev[c];
        guard++;
      }
      out.reverse();
    }

    for (let k = 0; k < touched.length; k++) vis[touched[k]] = 0;
    return out;
  }

  // ==========================================================================
  // TRUE SIMCITY CAUSE-DRIVEN EMERGENCY ENGINE — Fire / Medical / Police
  // Zero arbitrary spam! Incidents ONLY occur when real spatial risk crosses threshold:
  //   Fire >= 28% (no station / industrial heat / brownout / unrest)
  //   Health < 68% (pollution smog / food shortage / homelessness / no hospital)
  //   Crime >= 18% (unemployment / homelessness / poverty / no police)
  // ==========================================================================
  _rollIncidents() {
    if (!this.citizens.length || !this.buildings.length) return;
    const active = (k) => this.incidents.filter((i) => i.kind === k && i.status !== 'resolved').length;
    const hrs = this.getTimeHours();
    const night = hrs >= 21 || hrs < 6;

    // 1. Fire (ONLY if at least one building has real fireRisk >= 28!)
    if (active('fire') < 1) {
      const hot = this.buildings.filter((b) => b.type !== 'fire_depot' && (b.risks?.fire || 0) >= 28);
      if (hot.length) {
        const maxR = Math.max(...hot.map((b) => b.risks.fire));
        const prob = Math.min(0.18, (maxR - 25) / 1400);
        if (Math.random() < prob) {
          hot.sort((a, b) => b.risks.fire - a.risks.fire);
          this.spawnIncident('fire', hot[Math.floor(Math.random() * Math.min(3, hot.length))].id);
        }
      }
    }

    // 2. Medical (ONLY if at least one building has real health < 68!)
    if (active('medical') < 1) {
      const sick = this.buildings.filter((b) => b.type !== 'hospital' && (b.risks?.health ?? 92) < 68);
      if (sick.length) {
        const minH = Math.min(...sick.map((b) => b.risks.health));
        const prob = Math.min(0.18, (70 - minH) / 1300);
        if (Math.random() < prob) {
          sick.sort((a, b) => a.risks.health - b.risks.health);
          this.spawnIncident('medical', sick[Math.floor(Math.random() * Math.min(3, sick.length))].id);
        }
      }
    }

    // 3. Police (ONLY if at least one building has real crime >= 18!)
    if (active('police') < 1) {
      const bad = this.buildings.filter((b) => (b.risks?.crime || 0) >= 18);
      if (bad.length) {
        const maxC = Math.max(...bad.map((b) => b.risks.crime));
        const prob = Math.min(0.22, ((maxC - 15) / 1100) * (night ? 1.4 : 1));
        if (Math.random() < prob) {
          bad.sort((a, b) => b.risks.crime - a.risks.crime);
          this.spawnIncident('police', bad[Math.floor(Math.random() * Math.min(3, bad.length))].id);
        }
      }
    }
  }

  _deriveIncidentCause(kind, b) {
    const r = b?.risks || {};
    if (kind === 'fire') {
      if (this.res.powerUse > this.res.powerCap + 2) return 'Grid Brownout Overload';
      if (!r.fireCovered) return 'No Fire Station Coverage';
      if (b.type === 'smelter' || b.type === 'diesel_gen' || b.type === 'timber_mill') return 'Unprotected Industrial Heat';
      if ((this.summary.homeless || 0) > 0 || (this.summary.avgMood || 100) < 55) return 'City Unrest & Neglect';
      if ((r.fire || 0) >= 28) return 'High Fire Risk District';
      return 'Manual Dispatch Drill';
    }
    if (kind === 'medical') {
      if ((r.pollution || 0) >= 20) return 'Industrial Smog Exposure';
      if ((this.summary.foodSecurity ?? 1) < 0.85) return 'Food Shortage Malnutrition';
      if (!r.healthCovered) return 'Uncovered Medical District';
      if ((this.summary.homeless || 0) > 0) return 'Overcrowding & Homelessness';
      if ((r.health ?? 92) < 68) return 'Poor Local Health Conditions';
      return 'Manual Dispatch Drill';
    }
    if ((this.summary.unemployed || 0) > 0 && (this.summary.povertyCount || 0) > 0) return 'High Unemployment & Poverty';
    if ((this.summary.homeless || 0) > 0) return 'Homelessness Unrest';
    if (!r.policeCovered) return 'Uncovered Security Sector';
    if ((r.crime || 0) >= 18) return 'Elevated District Crime';
    return 'Manual Dispatch Drill';
  }

  spawnIncident(kind, bldgId = null, forceCause = null) {
    const def = INCIDENT_TYPES[kind];
    if (!def) return null;
    let pool;
    if (kind === 'fire') pool = this.buildings.filter((b) => b.type !== 'fire_depot');
    else if (kind === 'medical') pool = this.buildings.filter((b) => b.type === 'settlement' || (BUILDINGS[b.type].jobs > 0 && b.type !== 'hospital'));
    else pool = this.buildings.filter((b) => ['settlement', 'market_rec', 'export_dock', 'depot', 'smelter', 'farm'].includes(b.type));
    const b = bldgId ? this.buildings.find((x) => x.id === bldgId) : pool[Math.floor(Math.random() * pool.length)];
    if (!b) return null;
    if (this.incidents.some((i) => i.bldgId === b.id && i.status !== 'resolved')) return null;
    let citizen = null;
    if (kind === 'medical') {
      const ids = (b.residents && b.residents.length ? b.residents : (b.workers || [])).filter((id) => id > 0);
      const cid = ids.length ? ids[Math.floor(Math.random() * ids.length)] : null;
      citizen = this.citizens.find((c) => c.id === cid) || null;
    }
    const cause = forceCause || this._deriveIncidentCause(kind, b);
    const inc = {
      id: this.incSeq++, kind, icon: def.icon, cause,
      label: def.labels[Math.floor(Math.random() * def.labels.length)],
      bldgId: b.id, bldgName: BUILDINGS[b.type].name, tx: b.tx, tz: b.tz,
      status: 'waiting', unitId: null, timer: 0, waitTime: 0, day: this.day,
      citizenId: citizen ? citizen.id : null, citizenName: citizen ? citizen.name : null,
    };
    this.incidents.push(inc);
    b.incidentId = inc.id;
    if (citizen) citizen.incident = `${inc.label} (${cause}) — waiting for an ambulance`;
    this.incidentStats[kind]++;
    const hasUnit = this.vehicles.some((v) => v.kind === def.unit);
    this.logEvent(`${def.icon} ${inc.label} at ${inc.bldgName} #${b.id} — Cause: ${cause}`, 'warn');
    const wx = (b.tx + b.size * 0.5) * TILE - (GRID * TILE) / 2;
    const wz = (b.tz + b.size * 0.5) * TILE - (GRID * TILE) / 2;
    this.pendingFx.push({ x: wx, y: (b.y || 0) + 4.5, z: wz, label: `${def.icon} ${inc.label.toUpperCase()}!` });
    if (kind === 'fire') {
      this._emitMayor('mayor', `Fire alert! ${inc.label} at ${inc.bldgName} due to ${cause}. ${hasUnit ? 'Fire crews are rolling out now.' : 'Build a Fire Depot to protect the city.'}`, 'inc_fire');
    } else {
      this._emitMayor('news', `${inc.label} at ${inc.bldgName} due to ${cause}. ${hasUnit ? (kind === 'medical' ? 'An ambulance is responding.' : 'A police cruiser is responding.') : 'No station available.'}`, `inc_${kind}`);
    }
    return inc;
  }

  _dispatchIncidents(sdt) {
    if (!this.incidents.length) return;
    for (const inc of this.incidents) {
      if (inc.status === 'resolved') continue;
      const b = this.buildings.find((x) => x.id === inc.bldgId);
      if (!b) { this._resolveIncident(inc, true, true); continue; }
      if (inc.status !== 'waiting') {
        if (this.vehicles.some((v) => v.id === inc.unitId)) continue;
        inc.status = 'waiting';
        inc.unitId = null;
      }
      inc.waitTime += sdt;
      const def = INCIDENT_TYPES[inc.kind];
      const bw = { x: (b.tx + 0.5) * TILE, z: (b.tz + 0.5) * TILE };
      let unit = null, bestD = 1e9;
      for (const v of this.vehicles) {
        if (v.kind !== def.unit || v.svcState !== 'parked') continue;
        const d = Math.hypot(v.x + (GRID * TILE) / 2 - bw.x, v.z + (GRID * TILE) / 2 - bw.z);
        if (d < bestD) { bestD = d; unit = v; }
      }
      if (unit) {
        unit.parked = false;
        unit.svcState = 'responding';
        unit.siren = true;
        unit.incidentId = inc.id;
        unit.state = 'patrol';
        unit.dwellTimer = 0;
        const goal = this._cityRoadNearBuilding(b, 4) || this._nearestRoadTile(b.tx, b.tz, 14);
        if (goal) this._setVehicleGoal(unit, goal.x, goal.z, true);
        unit.taskText = `Responding → ${inc.label} @ ${inc.bldgName}`;
        inc.status = 'responding';
        inc.unitId = unit.id;
        if (inc.citizenId) {
          const c = this.citizens.find((x) => x.id === inc.citizenId);
          if (c) c.incident = `${inc.label} — the ambulance is on its way`;
        }
      } else if (inc.waitTime > def.timeout) {
        this._resolveIncident(inc, false);
      }
    }
    this.incidents = this.incidents.filter((i) => i.status !== 'resolved');
  }

  _resolveIncident(inc, handled, silent = false) {
    inc.status = 'resolved';
    const b = this.buildings.find((x) => x.id === inc.bldgId);
    if (b && b.incidentId === inc.id) b.incidentId = null;
    const c = inc.citizenId ? this.citizens.find((x) => x.id === inc.citizenId) : null;
    if (c) {
      c.incident = null;
      if (handled) { c.mood = Math.min(100, c.mood + 8); c.lastCare = `Treated: ${inc.label} (Day ${this.day})`; }
      else c.mood = Math.max(0, c.mood - 18);
    }
    const u = inc.unitId ? this.vehicles.find((v) => v.id === inc.unitId) : null;
    if (u && handled) u.callsHandled = (u.callsHandled || 0) + 1;
    if (handled) this.incidentStats.handled++; else this.incidentStats.unhandled++;
    this.incidentHistory.unshift({ day: this.day, kind: inc.kind, icon: inc.icon, label: inc.label, bldgName: inc.bldgName, handled, unit: u ? u.callsign : null });
    if (this.incidentHistory.length > 16) this.incidentHistory.length = 16;
    if (silent) return;
    if (handled) {
      this.logEvent(`✅ ${inc.label} at ${inc.bldgName} resolved${u ? ` by ${u.callsign}` : ''}`);
      if (inc.kind === 'fire') this._emitMayor('news', `The fire at the ${inc.bldgName} is out. Crews are returning to the station.`, 'inc_fire_out');
    } else if (inc.kind === 'fire') {
      this.cash -= 300;
      this.addBuff({ id: 'fire_damage', icon: '🔥', label: 'Fire Damage (-6% Mood)', moodBonus: -6, speedMult: 1, daysLeft: 2 });
      this.logEvent(`🔥 ${inc.label} at ${inc.bldgName} burned unattended (-$300). Build a Fire Depot!`, 'warn');
      this._emitMayor('mayor', `The fire at the ${inc.bldgName} burned unattended and caused 300 dollars of damage. Build a Fire Depot nearby.`, 'inc_fire_lost');
    } else if (inc.kind === 'medical') {
      this.logEvent(`⚠️ ${c ? c.name : 'A patient'} went untreated — build a Hospital`, 'warn');
    } else {
      this.addBuff({ id: 'unsolved_crime', icon: '🚨', label: 'Unsolved Crime (-4% Mood)', moodBonus: -4, speedMult: 1, daysLeft: 2 });
      this.logEvent(`🚨 ${inc.label} at ${inc.bldgName} went unanswered — build a Police HQ`, 'warn');
    }
  }

  _parkUnitAtStation(v) {
    const home = this.buildings.find((b) => b.id === v.homeBldgId);
    const pose = home ? this._stationParkPose(home) : null;
    if (pose) {
      v.x = pose.x; v.z = pose.z; v.rx = pose.x; v.rz = pose.z;
      v.yaw = pose.yaw;
    }
    v.svcState = 'parked';
    v.parked = true;
    v.siren = false;
    v.incidentId = null;
    v.curSpeed = 0;
    v.smoothPath = [];
  }

  _sendUnitHome(v) {
    const home = this.buildings.find((b) => b.id === v.homeBldgId);
    const g = home ? this._roadNearBuilding(home, 8) : null;
    v.siren = false;
    v.incidentId = null;
    if (g) {
      this._setVehicleGoal(v, g.x, g.z, true);
      v.svcState = 'returning';
      v.taskText = `Returning to ${home ? BUILDINGS[home.type].name : 'Station'}`;
    } else {
      this._parkUnitAtStation(v);
    }
  }

  _stepServiceVehicle(v, dt) {
    const home = this.buildings.find((b) => b.id === v.homeBldgId);
    const homeName = home ? BUILDINGS[home.type].name : 'Station';
    if (!v.svcState) v.svcState = 'parked';
    if (v.svcState === 'parked') {
      v.parked = true;
      v.siren = false;
      v.curSpeed = 0;
      v.taskText = `Parked at ${homeName} · Standby`;
      return;
    }
    v.parked = false;
    const inc = v.incidentId ? this.incidents.find((i) => i.id === v.incidentId) : null;
    if (v.svcState === 'responding') {
      if (!inc || inc.status === 'resolved') { this._sendUnitHome(v); return; }
      v.siren = true;
      if (!v.smoothPath || !v.smoothPath.length) {
        const b = this.buildings.find((x) => x.id === inc.bldgId);
        const goal = b ? (this._cityRoadNearBuilding(b, 4) || this._nearestRoadTile(b.tx, b.tz, 14)) : null;
        if (!goal || !this._setVehicleGoal(v, goal.x, goal.z, true)) {
          // Cannot route further — handle from nearest reachable point
          v.svcState = 'onscene'; inc.status = 'onscene'; inc.timer = 0;
          v.taskText = `On Scene · ${inc.label} @ ${inc.bldgName}`;
          return;
        }
      }
      if (this._followPath(v, v.speed * 1.15, dt)) {
        v.svcState = 'onscene';
        inc.status = 'onscene';
        inc.timer = 0;
        v.taskText = `On Scene · ${inc.label} @ ${inc.bldgName}`;
      }
    } else if (v.svcState === 'onscene') {
      v.curSpeed = 0;
      if (!inc) { this._sendUnitHome(v); return; }
      inc.timer += dt;
      if (inc.timer >= INCIDENT_TYPES[inc.kind].onScene) {
        if (inc.kind === 'medical') {
          const g = home ? this._cityRoadNearBuilding(home, 8) : null;
          inc.status = 'transport';
          v.svcState = 'transport';
          v.taskText = `Transporting ${inc.citizenName || 'patient'} → ${homeName}`;
          if (g) this._setVehicleGoal(v, g.x, g.z, true);
          const c = inc.citizenId ? this.citizens.find((x) => x.id === inc.citizenId) : null;
          if (c) c.incident = `${inc.label} — riding to the hospital`;
        } else {
          this._resolveIncident(inc, true);
          this._sendUnitHome(v);
        }
      }
    } else if (v.svcState === 'transport') {
      v.siren = true;
      if (!v.smoothPath || !v.smoothPath.length) {
        const g = home ? this._cityRoadNearBuilding(home, 8) : null;
        if (!g || !this._setVehicleGoal(v, g.x, g.z, true)) {
          if (inc) this._resolveIncident(inc, true);
          this._parkUnitAtStation(v);
          return;
        }
      }
      if (this._followPath(v, v.speed, dt)) {
        if (inc) this._resolveIncident(inc, true);
        this._parkUnitAtStation(v);
      }
    } else if (v.svcState === 'returning') {
      v.siren = false;
      if (!v.smoothPath || !v.smoothPath.length) {
        const g = home ? this._cityRoadNearBuilding(home, 8) : null;
        if (!g || !this._setVehicleGoal(v, g.x, g.z, true)) {
          this._parkUnitAtStation(v);
          return;
        }
      }
      if (this._followPath(v, v.speed, dt)) {
        this._parkUnitAtStation(v);
      }
    }
  }

  // ---- 1:1 City Balance: every citizen is a person with exactly one home slot (or is homeless) ----
  getCityBalance() {
    const pop = this.citizens.length;
    let housingCap = 0, jobsCap = 0, residentsSum = 0, workersSum = 0;
    for (const b of this.buildings) {
      const def = BUILDINGS[b.type];
      if (def.housing) { housingCap += this.getBuildingCap(b, 'housing'); residentsSum += (b.residents || []).length; }
      if (def.jobs) { jobsCap += this.getBuildingCap(b, 'jobs'); workersSum += (b.workers || []).length; }
    }
    const fleetJobs = this.vehicles.filter((v) => !v.isCity && !v.resting).length * 3;
    const housed = this.citizens.filter((c) => c.homeId).length;
    const employed = this.citizens.filter((c) => c.jobId !== null).length;
    const fleetCrew = this.citizens.filter((c) => c.jobId === -1).length;
    const outside = this.walkers.filter((p) => !p.indoors).length;
    return {
      pop, housingCap, housed, homeless: pop - housed, residentsSum, openHomes: Math.max(0, housingCap - housed),
      jobsCap: jobsCap + fleetJobs, employed, unemployed: pop - employed, openJobs: Math.max(0, jobsCap + fleetJobs - employed),
      outside, indoors: pop - outside,
      balanced: residentsSum === housed && workersSum + fleetCrew === employed && housed <= housingCap,
    };
  }

  getCitizenThought(c) {
    if (c.incident) return `😣 "${c.incident}."`;
    if (!c.homeId) return '🏚 "I have nowhere to live… the island needs another Settlement."';
    if (c.jobId === null) return '💼 "Still looking for work. Any shifts at the smelter or the harbor?"';
    if (this.res.food < this.citizens.length * 0.5) return '🍞 "Food is getting scarce at the market…"';
    if (this.activeBuffs.some((b) => b.id === 'fossil_bed')) return '🦖 "Did you see the fossils the crews dug up? Unbelievable!"';
    if (this.activeBuffs.some((b) => b.id === 'harvest_fest')) return '🎉 "Harbor Festival week! Best time of the year."';
    if (this.activeBuffs.some((b) => b.id === 'fire_damage')) return '🔥 "That fire last night shook everyone up."';
    if (this.res.powerUse > this.res.powerCap + 2) return '💡 "The lights keep flickering — we need more power."';
    if (!c.recId) return '🏪 "Wish there was somewhere to relax after my shift."';
    if (c.money < 15) return '💸 "Money is tight this week."';
    if ((this.summary.avgCrime || 0) > 25) return '🚨 "The streets feel unsafe lately."';
    if (c.jobId === -1) return '🦾 "Running heavy iron today — dirt never moves itself!"';
    if (c.mood >= 80) return '😊 "Love living here. Steady work, good neighbours, ocean views."';
    return '🙂 "Another steady day on the island."';
  }

  getCitizenMeta(cid) {
    const c = this.citizens.find((x) => x.id === cid);
    if (!c) return null;
    const byId = (id) => (id && id > 0 ? this.buildings.find((b) => b.id === id) : null);
    const home = byId(c.homeId);
    const job = byId(c.jobId);
    const rec = byId(c.recId);
    const p = this.walkers.find((w) => w.citizenId === cid);
    const car = c.ownsCar ? this.vehicles.find((v) => v.kind === 'city_car' && v.driverCitizenId === cid) : null;
    const homeHealth = home?.risks?.health ?? (this.summary.avgHealth ?? 92);
    const homePoll = home?.risks?.pollution ?? (this.summary.avgPollution ?? 4);
    let badge, where, locBldgId = null;
    if (car && !car.parked) {
      badge = 'DRIVING';
      where = `Driving ${car.callsign} → ${car.destName || 'Work'}`;
    } else if (p && !p.indoors) {
      badge = p.onCrosswalk ? 'CROSSING' : 'WALKING';
      where = `Walking → ${p.destName || 'Downtown'}`;
    } else {
      locBldgId = (car && car.parkedAtBldgId) || (p && p.destBldgId) || (home ? home.id : null);
      const lb = byId(locBldgId);
      badge = lb && lb.type === 'settlement' ? 'HOME' : 'INSIDE';
      where = lb ? `Inside ${BUILDINGS[lb.type].name} #${lb.id}` : 'Sheltering downtown';
    }
    if (!home) badge = 'HOMELESS';
    else if (c.jobId === null && badge !== 'WALKING' && badge !== 'DRIVING') badge = 'UNEMPLOYED';
    const moodCls = c.mood >= 60 ? 'ok' : (c.mood >= 35 ? 'amber' : 'bad');
    const healthCls = homeHealth >= 78 ? 'ok' : (homeHealth >= 60 ? 'amber' : 'bad');
    const rows = [
      ['AGE · ROLE', `${c.age || 30} · ${c.archetype || 'Worker'}`],
      ['HOME', home ? `${BUILDINGS[home.type].name} #${home.id} (${(home.residents || []).length}/${this.getBuildingCap(home, 'housing')})` : '⚠ No home', home ? 'ok' : 'bad'],
      ['JOB', c.jobId === -1 ? 'Heavy Fleet Operator · $16/d' : (job ? `${BUILDINGS[job.type].name} #${job.id} · $16/d` : '⚠ Unemployed'), c.jobId === null ? 'bad' : 'ok'],
      ['COMMUTE', c.ownsCar ? `🚗 Owns ${c.carCallsign || 'Car'} (${c.commuteDist || 0}t)` : `🚶 Walks (${c.commuteDist || 0}t)`],
      ['RECREATION', rec ? `${BUILDINGS[rec.type].name} #${rec.id}` : 'None available', rec ? '' : 'amber'],
      ['WALLET · MOOD', `$${Math.round(c.money)} · ${Math.round(c.mood)}%`, moodCls],
      ['HEALTH · SMOG', c.lastCare ? `${homeHealth}% (${c.lastCare})` : `${homeHealth}% · ${homePoll}% smog`, healthCls],
      ['RIGHT NOW', where],
    ];
    const actions = [];
    if (car && !car.parked) actions.push({ act: 'svc', arg: car.id, label: '🚗 My Car' });
    if (home) actions.push({ act: 'bldg', arg: home.id, label: '🏠 Home' });
    if (job) actions.push({ act: 'bldg', arg: job.id, label: '💼 Work' });
    actions.push({ act: 'focus', arg: c.id, label: '🎯 Follow' });
    return { title: `👤 ${c.name}`, badge, badgeCls: BADGE_CLS[badge] || 'st-STANDBY', rows, thought: this.getCitizenThought(c), list: [], actions: actions.slice(0, 3), locBldgId };
  }

  getBuildingMeta(bid) {
    const b = this.buildings.find((x) => x.id === bid);
    if (!b) return null;
    const def = BUILDINGS[b.type];
    const m = b.metrics || {};
    const conn = this._isBuildingRoadConnected(b);
    const connected = m.connected !== undefined ? m.connected : conn.connected;
    const accessType = m.accessType || conn.accessType;
    const eff = m.eff !== undefined ? m.eff : (b.eff ?? 1);
    const citMap = new Map(this.citizens.map((c) => [c.id, c]));
    const bal = this.getCityBalance();
    const inc = this.incidents.find((i) => i.bldgId === b.id && i.status !== 'resolved');
    const crimeHere = Math.round(this.crimeField[b.tz * GRID + b.tx] || 0);
    const rows = [];
    const list = [];
    const actions = [];
    let thought = '';
    let badge = b.status === 'struggling' ? 'STRUGGLING' : 'OPERATING';
    if (!connected) badge = 'NO ROAD';
    else if (m.bottleneck === 'Grid Brownout') badge = 'BROWNOUT';
    if (inc) badge = inc.kind === 'fire' ? 'ON FIRE' : 'INCIDENT';
    const hrs = this.getTimeHours();
    const dayShift = hrs >= 6 && hrs < 18;

    rows.push(['ACCESS', connected ? `${accessType === 'Utility Road' ? 'Utility Haul Road' : 'Paved City Street'} ✓` : `⚠ Needs ${accessType}`, connected ? 'ok' : 'bad']);

    if (def.housing) {
      const cap = this.getBuildingCap(b, 'housing');
      const res = (b.residents || []).length;
      let outHere = 0;
      for (const p of this.walkers) {
        if (p.indoors) continue;
        const c = citMap.get(p.citizenId);
        if (c && c.homeId === b.id) outHere++;
      }
      rows.push(['RESIDENTS', `${res} / ${cap} homes`, res >= cap ? 'amber' : 'ok']);
      rows.push(['INSIDE NOW', `${Math.max(0, res - outHere)} home · ${outHere} out walking`]);
      for (const id of (b.residents || []).slice(0, 10)) {
        const c = citMap.get(id);
        if (c) list.push({ label: `🏠 ${c.name} · $${Math.round(c.money)} · ${c.jobId === -1 ? 'Operator' : (c.jobId ? 'Employed' : 'Seeking')}`, act: 'cit', arg: c.id });
      }
      if ((b.residents || []).length > 10) list.push({ label: `… +${b.residents.length - 10} more residents` });
      if (res >= cap && bal.homeless > 0) thought = `🏚 Full. ${bal.homeless} citizen(s) have no home — upgrade or build another Settlement.`;
      else if (res >= cap) thought = '🏠 Every home is occupied. Upgrade this Settlement or build another.';
      else thought = `🏠 ${cap - res} homes open — settlers arrive while mood & food stay high.`;
    }
    if (def.jobs) {
      const jCap = this.getBuildingCap(b, 'jobs');
      const w = (b.workers || []).length;
      const staff = Math.min(1, w / jCap);
      let outW = 0;
      for (const p of this.walkers) {
        if (p.indoors) continue;
        const c = citMap.get(p.citizenId);
        if (c && c.jobId === b.id) outW++;
      }
      const onSite = dayShift ? Math.max(0, w - outW) : Math.round(w * 0.25);
      rows.push(['WORKERS', `${w} / ${jCap} jobs (${Math.round(staff * 100)}%)`, staff >= 1 ? 'ok' : 'amber']);
      rows.push(['ON SITE NOW', `${onSite} ${dayShift ? 'on day shift' : 'on night crew'}`]);
      if (!def.housing && !def.spawns && b.type !== 'depot') {
        for (const id of (b.workers || []).slice(0, 8)) {
          const c = citMap.get(id);
          if (c) list.push({ label: `👷 ${c.name} (${c.archetype || 'Worker'}) · $${Math.round(c.money)}`, act: 'cit', arg: c.id });
        }
        if ((b.workers || []).length > 8) list.push({ label: `… +${b.workers.length - 8} more workers` });
      }
      if (!thought) thought = w < jCap ? `👷 Short ${jCap - w} worker(s). Grow population (homes + food) to fully staff it.` : '⚙️ Fully staffed and running at capacity.';
    }
    if (def.recCap) rows.push(['VISITORS', `${(b.visitors || []).length} / ${this.getBuildingCap(b, 'recCap')} rec slots`]);

    const lv = b.level || 1;
    const upg = this.getBuildingUpgradeCost(b);
    if (UPGRADE_DEFS[b.type]) {
      rows.push(['TIER', `Level ${lv} / 3${lv >= 3 ? ' (MAX)' : ''}`, lv >= 2 ? 'amber' : '']);
    }

    // True per-building output & financial telemetry from b.metrics (NEVER city-wide totals!)
    if (b.type === 'farm') rows.push(['OUTPUT', `+${Math.round(m.foodOut || 0)} Food / day (${Math.round(eff * 100)}% eff)`]);
    else if (b.type === 'city_park') rows.push(['AURA', `+${def.moodAura} Mood · -${def.crimeReduce} Crime radius`]);
    else if (b.type === 'timber_mill') rows.push(['OUTPUT', `+${Math.round(m.timberOut || 0)} Timber / day (${Math.round(eff * 100)}% eff)`]);
    else if (b.type === 'diesel_gen') rows.push(['OUTPUT', `+${this.getBuildingCap(b, 'powerGen')}MW · +${Math.round(m.dieselOut || 0)} Diesel (${m.oilUsed || 0} Oil used)`]);
    else if (b.type === 'smelter') rows.push(['OUTPUT', `+${Math.round(m.partsOut || 0)} Parts / d (${m.ironUsed || 0} Fe · ${m.coalUsed || 0} Coal)`]);
    else if (b.type === 'export_dock') rows.push(['EXPORTS', `${m.partsShipped || 0} Parts shipped · +$${Math.round(m.exportRev || 0)}/d`]);
    else if (b.type === 'market_rec') rows.push(['RETAIL', `+$${Math.round(m.retailRev || 0)}/d sales · +$${Math.round(m.taxGen || 0)} tax`]);
    else if (b.type === 'mine_tower') rows.push(['ROLE', 'Coordinates pit crews on Utility Roads']);
    else if (b.type === 'depot') {
      const fs = this.getFleetSummary();
      rows.push(['FLEET BAY', `${fs.working} active · ${fs.resting} resting ($${fs.dailyCost}/d)`]);
      for (const u of fs.units.slice(0, 6)) {
        const um = this.getUnitMeta(u);
        list.push({ label: `${um.icon} ${um.callsign} · ${um.status} · ${um.loadsMoved}t`, act: 'veh', arg: u.id });
      }
    }

    if (def.powerDraw) rows.push(['POWER', `-${def.powerDraw}MW draw`]);
    else if (def.powerGen) rows.push(['POWER', `+${this.getBuildingCap(b, 'powerGen')}MW supply`]);
    const br = b.risks || { fire: 0, crime: crimeHere, health: 92, pollution: 0, fireCovered: true, policeCovered: true, healthCovered: true };
    const covStr = `${br.fireCovered ? '🚒✓' : '🚒✕'} ${br.policeCovered ? '🚓✓' : '🚓✕'} ${br.healthCovered ? '🏥✓' : '🏥✕'}`;
    rows.push(['SAFETY · ENV', `Fire ${br.fire}% · Smog ${br.pollution}% · Health ${br.health}%`, (br.fire >= 28 || br.health < 68 || br.crime >= 18) ? 'bad' : 'ok']);
    rows.push(['COVERAGE · $', `${covStr} · $${def.upkeep || 0}/d`, (!br.fireCovered || !br.policeCovered || !br.healthCovered) ? 'amber' : '']);
    if (inc && inc.cause) rows.push(['INCIDENT CAUSE', inc.cause, 'bad']);
    if (m.bottleneck && m.bottleneck !== 'Optimal') {
      rows.push(['BOTTLENECK', m.bottleneck, 'bad']);
      if (!inc) thought = `⚠ ${m.bottleneck}. Check road/power/supply links to restore full output.`;
    } else if (!connected && !inc) {
      rows.push(['BOTTLENECK', `No ${accessType}`, 'bad']);
    }

    if (def.spawns) {
      const units = this.vehicles.filter((v) => v.homeBldgId === b.id);
      const parked = units.filter((v) => v.parked).length;
      const kind = SERVICE_UNITS[def.spawns];
      const activeCalls = this.incidents.filter((i) => i.kind === kind && i.status !== 'resolved');
      rows.push(['UNITS', `${parked} parked inside · ${units.length - parked} on call`, units.length - parked ? 'bad' : 'ok']);
      rows.push(['ACTIVE CALLS', activeCalls.length ? activeCalls.map((i) => `${i.label} @ ${i.bldgName}`).join(', ') : 'None']);
      for (const u of units) actions.push({ act: 'svc', arg: u.id, label: `${SERVICE_ICON[u.kind]} ${u.callsign}` });
      for (const h of this.incidentHistory.filter((x) => x.kind === kind).slice(0, 4)) {
        list.push({ label: `${h.handled ? '✅' : '⚠️'} D${h.day} ${h.label} @ ${h.bldgName}${h.unit ? ` (${h.unit})` : ''}` });
      }
      if (!list.length) list.push({ label: 'No calls logged yet — a quiet, safe district.' });
      thought = units.length - parked
        ? `🚨 ${units.filter((v) => !v.parked).map((v) => v.callsign).join(', ')} out on call.`
        : `✅ All units parked inside — no active ${kind} calls right now.`;
    }
    if (inc) thought = `${inc.icon} ${inc.label} here — ${inc.status === 'waiting' ? 'waiting for responders!' : (inc.status === 'onscene' ? 'responders on scene.' : 'responders en route.')}`;
    if (upg) {
      actions.unshift({ act: 'upgrade', arg: b.id, label: `⬆ Lv${upg.level} ($${upg.cash})` });
    }
    actions.unshift({ act: 'focus', arg: b.id, label: '🎯 Focus' });
    return { title: `${BLDG_ICON[b.type] || '🏢'} ${def.name} #${b.id}${lv > 1 ? ` · Lv${lv}` : ''}`, badge, badgeCls: BADGE_CLS[badge] || 'st-WORKING', rows, thought, list, actions: actions.slice(0, 3) };
  }

  getServiceMeta(v) {
    const home = this.buildings.find((b) => b.id === v.homeBldgId);
    const homeName = home ? `${BUILDINGS[home.type].name} #${home.id}` : 'Downtown';
    if (v.kind === 'city_car') {
      const driver = v.driverCitizenId ? this.citizens.find((c) => c.id === v.driverCitizenId) : null;
      const job = driver && driver.jobId && driver.jobId > 0 ? this.buildings.find((b) => b.id === driver.jobId) : null;
      const tripTxt = { to_work: 'Commuting to work', to_rec: 'Heading to market', to_home: 'Driving home' }[v.tripKind] || 'Commuting';
      const badge = v.parked ? 'PARKED' : 'DRIVING';
      const parkedB = v.parkedAtBldgId ? this.buildings.find((b) => b.id === v.parkedAtBldgId) : home;
      const routeStr = v.parked
        ? `Parked at ${parkedB ? `${BUILDINGS[parkedB.type].name} #${parkedB.id}` : homeName}`
        : `${v.originName || (home ? BUILDINGS[home.type].name : 'Home')} → ${v.destName || 'Destination'}`;
      const rows = [
        ['OWNER', driver ? `${driver.name} (${driver.archetype || 'Citizen'})` : 'Local Commuter', driver ? 'ok' : ''],
        ['COMMUTE', driver ? `${driver.commuteDist || 0} tiles · Personal Car` : 'Local'],
        ['ROUTE', routeStr],
        ['SPEED', `${(v.curSpeed || 0).toFixed(1)} m/s`],
      ];
      const actions = [];
      if (driver) actions.push({ act: 'cit', arg: driver.id, label: '👤 Driver' });
      if (home) actions.push({ act: 'bldg', arg: home.id, label: '🏠 Home' });
      if (job) actions.push({ act: 'bldg', arg: job.id, label: '💼 Work' });
      return {
        title: `🚗 ${driver ? `${driver.name}'s Car` : v.callsign} (${v.callsign})`, badge, badgeCls: BADGE_CLS[badge],
        rows,
        thought: v.parked ? '🅿️ "Parked cleanly while off the road."' : `🚗 "${tripTxt} (${driver ? driver.commuteDist : 0} tiles — too far to walk!)."`,
        list: [], actions: actions.slice(0, 3),
      };
    }
    const inc = v.incidentId ? this.incidents.find((i) => i.id === v.incidentId) : null;
    const st = v.svcState || 'parked';
    const badge = { parked: 'PARKED', responding: 'RESPONDING', onscene: 'ON SCENE', transport: 'TRANSPORT', returning: 'RETURNING' }[st] || 'PARKED';
    const kind = SERVICE_UNITS[v.kind];
    const kindName = { fire: 'Fire Engine', medical: 'Ambulance', police: 'Police Cruiser' }[kind];
    const riskTxt = kind === 'fire'
      ? `Fire ${this.summary.avgFireRisk ?? 0}% (${(this.summary.avgFireRisk ?? 0) < 28 ? 'Calm' : 'Elevated!'})`
      : (kind === 'medical'
        ? `Health ${this.summary.avgHealth ?? 92}% (${(this.summary.avgHealth ?? 92) >= 68 ? 'Healthy' : 'At Risk!'})`
        : `Crime ${this.summary.avgCrime ?? 0}% (${(this.summary.avgCrime ?? 0) < 18 ? 'Safe' : 'Alert!'})`);
    const rows = [
      ['STATION', homeName],
      ['STATUS', v.taskText || 'Standby'],
      ['DISTRICT RISK', riskTxt, ((kind === 'fire' && (this.summary.avgFireRisk ?? 0) >= 28) || (kind === 'medical' && (this.summary.avgHealth ?? 92) < 68) || (kind === 'police' && (this.summary.avgCrime ?? 0) >= 18)) ? 'bad' : 'ok'],
      ['ACTIVE CALL', inc ? `${inc.icon} ${inc.label} @ ${inc.bldgName}` : 'None — standing by', inc ? 'bad' : 'ok'],
    ];
    if (inc && inc.cause) rows.push(['CAUSE', inc.cause, 'amber']);
    if (kind === 'medical' && inc && inc.citizenName) rows.push(['PATIENT', inc.citizenName]);
    rows.push(['CALLS HANDLED', String(v.callsHandled || 0)]);
    const pname = inc && inc.citizenName ? inc.citizenName : 'the patient';
    const site = inc ? inc.bldgName : 'the scene';
    const thoughts = {
      parked: `💤 "Quiet shift. Parked on the apron at ${homeName} — only rolls out for real emergencies."`,
      responding: `🚨 "Lights and sirens — en route to ${inc ? `${inc.label} (${inc.cause || 'emergency'}) at ${inc.bldgName}` : 'the call'}!"`,
      onscene: kind === 'fire' ? `🧯 "Hoses on! Knocking down the fire at the ${site}."` : (kind === 'medical' ? `🩺 "Stabilising ${pname} on scene."` : `👮 "Taking statements at the ${site}."`),
      transport: `🏥 "Getting ${pname} to the hospital — hang in there."`,
      returning: '↩️ "All clear. Heading back to park at the station."',
    };
    const actions = [];
    if (home) actions.push({ act: 'bldg', arg: home.id, label: '🏢 Station' });
    if (inc) actions.push({ act: 'bldg', arg: inc.bldgId, label: '📍 Call Site' });
    return { title: `${SERVICE_ICON[v.kind]} ${v.callsign} · ${kindName}`, badge, badgeCls: BADGE_CLS[badge] || 'st-RESTING', rows, thought: thoughts[st] || thoughts.parked, list: [], actions };
  }

  // Living 3D Citizens tied 1:1 to the deep citizen engine (Home <-> Work <-> Rec)
  _classifyCitizenRole(c) {
    if (!c) return { role: 'shopper', colorIdx: 0, isWorker: false };
    if (c.homeId === null || c.jobId === null) {
      return { role: 'seeking', colorIdx: 5, isWorker: false };
    }
    if (c.jobId === -1) {
      return { role: 'operator', colorIdx: 2, isWorker: true };
    }
    const jobB = this.buildings.find((b) => b.id === c.jobId);
    if (jobB) {
      if (jobB.type === 'smelter' || jobB.type === 'diesel_gen' || jobB.type === 'mine_tower' || jobB.type === 'depot' || jobB.type === 'export_dock') {
        return { role: 'industry', colorIdx: 2, isWorker: true };
      }
      if (jobB.type === 'farm' || jobB.type === 'timber_mill') {
        return { role: 'farm', colorIdx: 4, isWorker: false };
      }
      if (jobB.type === 'market_rec' || jobB.type === 'hospital' || jobB.type === 'police_hq' || jobB.type === 'fire_depot') {
        return { role: 'civic', colorIdx: 1, isWorker: false };
      }
    }
    return { role: 'shopper', colorIdx: 0, isWorker: false };
  }

  _syncWalkers() {
    const t = this.terrain;
    const roads = [];
    for (let z = 1; z < GRID - 1; z++) {
      for (let x = 1; x < GRID - 1; x++) {
        if (t.road[z * GRID + x]) roads.push({ x, z });
      }
    }
    if (!roads.length) return;
    // Tracked citizen pool scales smoothly up to 72 as town grows; only a realistic time-of-day % walks outside at once!
    // 1:1 — every tracked walker IS a distinct real citizen (no duplicates); indoors citizens stay inside their building
    const want = Math.min(72, this.citizens.length);
    const existingByCid = new Map();
    for (const p of this.walkers) existingByCid.set(p.citizenId, p);

    const next = [];
    for (let idx = 0; idx < want; idx++) {
      const c = this.citizens[idx] || null;
      const cid = c ? c.id : (idx + 1);
      const cls = this._classifyCitizenRole(c);
      const prev = existingByCid.get(cid);
      if (prev && prev.corner !== undefined) {
        prev.role = cls.role;
        prev.colorIdx = cls.colorIdx;
        prev.isWorker = cls.isWorker;
        next.push(prev);
        continue;
      }
      const homeB = c && c.homeId ? this.buildings.find((b) => b.id === c.homeId) : null;
      const jobB = c && c.jobId && c.jobId > 0 ? this.buildings.find((b) => b.id === c.jobId) : null;
      const recB = c && c.recId ? this.buildings.find((b) => b.id === c.recId) : null;
      const anchorB = (idx % 3 === 0 ? jobB : (idx % 3 === 1 ? recB : homeB)) || homeB || jobB || recB;
      const start = (anchorB && this._roadNearBuilding(anchorB, 8)) || roads[idx % roads.length];
      const corner = anchorB ? this._buildingSideCorner(anchorB, start, idx) : (idx & 3);
      const pt = this._cornerWorld(start.x, start.z, corner);
      next.push({
        id: idx + 1,
        citizenId: cid,
        x: pt.x, z: pt.z,
        rx: pt.x, rz: pt.z,
        tx: start.x, tz: start.z,
        corner,
        walkPath: [],
        onCrosswalk: false,
        indoors: idx % 3 !== 0, // Realistic split: majority indoors at Home/Work, modest % outside walking!
        yaw: (idx % 4) * (Math.PI * 0.5),
        speed: 1.15 + (idx % 5) * 0.10,
        curSpeed: 1.15,
        phase: idx * 1.1,
        dwellTimer: (idx % 4 === 0) ? (0.8 + (idx % 4) * 0.5) : 0,
        tripState: idx % 3 === 0 ? 'to_rec' : (idx % 3 === 1 ? 'to_home' : 'to_work'),
        destName: 'Downtown',
        destBldgId: anchorB ? anchorB.id : null,
        role: cls.role,
        colorIdx: cls.colorIdx,
        skinIdx: idx % 5,
        isWorker: cls.isWorker,
      });
    }
    this.walkers = next;
  }

  _pickWalkerDestination(p, c, cityRoads) {
    const hrs = this.getTimeHours();
    const byId = (id) => (id && id > 0 ? this.buildings.find((b) => b.id === id) : null);
    const homeB = c ? byId(c.homeId) : null;
    const jobB = c ? (c.jobId === -1 ? this.buildings.find((b) => b.type === 'depot' || b.type === 'mine_tower') : byId(c.jobId)) : null;
    const recB = c ? byId(c.recId) : null;

    let nextState = 'wandering';
    let targetB = null;
    if (p.role === 'seeking') {
      nextState = 'wandering';
      targetB = recB || this.buildings.find((b) => b.type === 'market_rec') || null;
    } else if (hrs >= 6.0 && hrs < 12.5) {
      nextState = p.tripState === 'to_work' && recB ? 'to_rec' : (jobB ? 'to_work' : 'to_rec');
    } else if (hrs >= 12.5 && hrs < 20.5) {
      nextState = p.tripState === 'to_rec' ? (homeB ? 'to_home' : 'to_work') : (recB ? 'to_rec' : 'to_work');
    } else {
      nextState = homeB ? 'to_home' : 'wandering';
    }

    if (nextState === 'to_work') targetB = jobB || recB || homeB;
    else if (nextState === 'to_rec') targetB = recB || homeB || jobB;
    else if (nextState === 'to_home') targetB = homeB || recB;

    p.tripState = nextState;
    let goalTile = targetB ? this._roadNearBuilding(targetB, 9) : null;
    if (!goalTile || (goalTile.x === p.tx && goalTile.z === p.tz)) {
      const other = cityRoads.filter((r) => Math.abs(r.x - p.tx) + Math.abs(r.z - p.tz) >= 3);
      const pool = other.length ? other : cityRoads;
      goalTile = pool[(p.id * 13 + Math.floor(Math.random() * pool.length)) % pool.length];
      targetB = null;
    }

    const goalCorner = targetB ? this._buildingSideCorner(targetB, goalTile, p.id) : ((p.id + Math.floor(Math.random() * 4)) & 3);
    const label = targetB ? BUILDINGS[targetB.type].name : 'City Sidewalk';
    p.destName = label;
    p.destBldgId = targetB ? targetB.id : null;
    if (c) {
      if (p.role === 'seeking') c.activity = c.homeId ? 'Seeking Work' : 'Seeking Shelter';
      else if (c.jobId === -1 && nextState === 'to_work') c.activity = 'Fleet Shift';
      else if (nextState === 'to_work') c.activity = `To ${label}`;
      else if (nextState === 'to_rec') c.activity = `At ${label}`;
      else c.activity = `Home (${label})`;
    }
    return { x: goalTile.x, z: goalTile.z, corner: goalCorner };
  }

  _stepWalkers(dt, cityRoads, pulse = null, congestionScale = 1.0) {
    if (!cityRoads.length) return 0;
    const t = this.terrain;
    const tf = this.trafficField;
    const hrs = this.getTimeHours();
    const curPulse = pulse || this.getCityPulse(hrs);
    // Realistic fraction of population walking outside right now (grows as town population grows, quiet at night & mid-shift!)
    const wantOutside = Math.max(3, Math.min(this.walkers.length, Math.round(this.citizens.length * curPulse.walkFrac)));

    const citMap = new Map();
    for (const c of this.citizens) citMap.set(c.id, c);
    // Single-body guarantee: citizens actively driving their personal car CANNOT simultaneously walk on sidewalks!
    const drivingByCit = new Map();
    for (const v of this.vehicles) {
      if (v.kind === 'city_car' && !v.parked && v.driverCitizenId) drivingByCit.set(v.driverCitizenId, v);
    }

    // Count currently outside walkers so we smoothly step citizens indoors/outdoors at doors (never popping mid-crosswalk!)
    let curOutside = 0;
    for (const p of this.walkers) {
      if (drivingByCit.has(p.citizenId)) { p.indoors = true; p.onCrosswalk = false; continue; }
      if (!p.indoors) curOutside++;
    }

    let outCount = 0;
    for (let idx = 0; idx < this.walkers.length; idx++) {
      const p = this.walkers[idx];
      const c = citMap.get(p.citizenId);
      const activeCar = drivingByCit.get(p.citizenId);
      if (activeCar) {
        p.indoors = true;
        p.onCrosswalk = false;
        if (c) c.activity = `Driving ${activeCar.callsign} → ${activeCar.destName || 'Work'}`;
        continue;
      }

      // Citizens currently indoors (sleeping at Settlement, working inside Smelter/Farm/Hospital, or shopping inside Market)
      if (p.indoors) {
        p.onCrosswalk = false;
        p.dwellTimer -= dt;
        if (c) {
          if (hrs < 5.8 || hrs >= 21.5) c.activity = 'Indoors · Asleep at Home';
          else if (c.jobId === -1) c.activity = 'Operating Heavy Fleet';
          else if (c.jobId) {
            const jb = this.buildings.find((b) => b.id === c.jobId);
            c.activity = jb ? `Working Inside ${BUILDINGS[jb.type].name}` : 'On Shift';
          } else {
            c.activity = 'Indoors at Settlement';
          }
        }
        // Step outside onto the sidewalk when shift changes / rush hour begins!
        if (p.dwellTimer <= 0 && curOutside < wantOutside) {
          p.indoors = false;
          p.walkPath = [];
          curOutside++;
        } else {
          continue;
        }
      }

      outCount++;
      if (p.dwellTimer > 0) {
        p.dwellTimer -= dt;
        p.onCrosswalk = false;
        p.curSpeed = Math.max(0, p.curSpeed - dt * 4.0);
        // Step cleanly indoors once arrived at destination curb if outdoor target count is already met!
        if (p.dwellTimer <= 0 && curOutside > wantOutside) {
          p.indoors = true;
          p.dwellTimer = (hrs >= 21.5 || hrs < 5.5 ? 12.0 : 5.5) + (p.id % 5) * 1.4;
          curOutside--;
        }
        continue;
      }

      if (!p.walkPath || !p.walkPath.length) {
        if (!t.inBounds(p.tx, p.tz) || !t.road[t.idx(p.tx, p.tz)]) {
          const snap = cityRoads[p.id % cityRoads.length];
          p.tx = snap.x; p.tz = snap.z; p.corner = p.id & 3;
          const pt = this._cornerWorld(p.tx, p.tz, p.corner);
          p.x = pt.x; p.z = pt.z; p.rx = pt.x; p.rz = pt.z;
        }
        const goal = this._pickWalkerDestination(p, c, cityRoads);
        const route = this._findSidewalkPath(p.tx, p.tz, p.corner, goal.x, goal.z, goal.corner);
        if (route.length) {
          p.walkPath = route;
        } else {
          p.dwellTimer = 1.8;
          continue;
        }
      }

      const wp = p.walkPath[0];
      // Hold walkers politely at the curb edge if a moving city vehicle is right next to the crosswalk entry!
      if (wp.cross && !p.onCrosswalk) {
        let carClose = false;
        for (const v of this.vehicles) {
          if (!v.isCity || v.parked || (v.curSpeed || 0) < 0.8) continue;
          if (Math.hypot(v.x - wp.x, v.z - wp.z) < 2.4) { carClose = true; break; }
        }
        if (carClose) {
          p.curSpeed = 0;
          p.rx = p.x; p.rz = p.z;
          continue;
        }
      }
      p.onCrosswalk = !!wp.cross;
      const dx = wp.x - p.x, dz = wp.z - p.z;
      const dist = Math.hypot(dx, dz);
      // Gentle forward personal-space yielding so walkers on the same sidewalk do not stack identically
      let walkerYield = 1.0;
      if (dist > 0.05) {
        const fx = dx / dist, fz = dz / dist;
        for (let oi = 0; oi < this.walkers.length; oi++) {
          if (oi === idx) continue;
          const o = this.walkers[oi];
          if (o.indoors) continue;
          const odx = o.x - p.x, odz = o.z - p.z;
          const od2 = odx * odx + odz * odz;
          if (od2 > 0.64 || od2 < 0.0001) continue;
          const od = Math.sqrt(od2);
          if ((odx * fx + odz * fz) / od > 0.65) {
            walkerYield = Math.min(walkerYield, od < 0.42 ? 0.15 : 0.5);
          }
        }
      }
      if (dist < 0.22) {
        p.x = wp.x; p.z = wp.z;
        p.tx = wp.tx; p.tz = wp.tz;
        p.corner = wp.corner;
        p.walkPath.shift();
        if (!p.walkPath.length) {
          p.onCrosswalk = false;
          // Arrived at building door! Step indoors if above outdoor quota or night/work shift, else brief curb pause
          if (curOutside > wantOutside || hrs >= 21.5 || hrs < 5.5 || (idx % 2 === 0)) {
            p.indoors = true;
            p.dwellTimer = (hrs >= 21.5 || hrs < 5.5 ? 14.0 : 6.0) + (p.id % 5) * 1.3;
            curOutside--;
          } else {
            p.dwellTimer = 1.8 + (p.id % 4) * 0.6;
          }
        }
      } else {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.yaw += diff * Math.min(1, dt * 8.0);

        const tgtSpd = (p.onCrosswalk ? p.speed * 1.25 : p.speed) * walkerYield;
        p.curSpeed = walkerYield < 0.5 ? Math.min(tgtSpd, p.curSpeed) : Math.min(tgtSpd, p.curSpeed + dt * 4.0);
        const step = Math.min(dist, p.curSpeed * dt);
        p.x += (dx / dist) * step;
        p.z += (dz / dist) * step;
        p.phase += dt * (4.8 * (p.curSpeed / 1.25));

        if (t.inBounds(wp.tx, wp.tz)) {
          const ci = t.idx(wp.tx, wp.tz);
          tf[ci] = Math.min(100, tf[ci] + 1.8 * congestionScale * dt);
        }
      }

      p.rx = p.x;
      p.rz = p.z;
    }
    return outCount;
  }

  _pickPitBenchTile(v, digTiles) {
    if (!digTiles.length) return null;
    const t = this.terrain;
    const claimed = new Set();
    for (const other of this.vehicles) {
      if (other !== v && other.kind === 'excavator' && (other.state === 'to_dig' || other.state === 'digging')) {
        claimed.add(`${other.targetTx},${other.targetTz}`);
      }
    }
    const pool = digTiles.filter((p) => !claimed.has(`${p.x},${p.z}`));
    const list = pool.length ? pool : digTiles;

    const pitMaxH = new Map();
    for (const p of list) {
      const i = t.idx(p.x, p.z);
      const pid = t.pitId[i] || 0;
      const h = t.height[i];
      if (!pitMaxH.has(pid) || h > pitMaxH.get(pid)) pitMaxH.set(pid, h);
    }

    let best = null, bestScore = 1e9;
    for (const p of list) {
      const i = t.idx(p.x, p.z);
      const pid = t.pitId[i] || 0;
      const h = t.height[i];
      const maxH = pitMaxH.get(pid) ?? h;
      const w = t.tileToWorld(p.x, p.z);
      const dist = Math.hypot(w.x - v.x, w.z - v.z);

      let adjRamp = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = p.x + dx, nz = p.z + dz;
        if (t.inBounds(nx, nz)) {
          const ni = t.idx(nx, nz);
          if (t.road[ni] || t.mineRoad[ni]) adjRamp = 1;
        }
      }
      const layerPenalty = Math.max(0, (maxH - h) - 0.55) * 42;
      const accessBonus = adjRamp ? -14 : 0;
      const score = dist + layerPenalty + accessBonus;
      if (score < bestScore) { bestScore = score; best = p; }
    }
    return best;
  }

  _stepExcavator(v, dt, digTiles, onFx) {
    const t = this.terrain;
    const allowedDig = this._filterTilesForVehicle(v, digTiles);
    if (v.state === 'idle' || (v.state === 'to_dig' && t.zone[t.idx(v.targetTx, v.targetTz)] !== ZONE.DIG)) {
      const pick = this._pickPitBenchTile(v, allowedDig);
      if (!pick) {
        v.boomPitch *= 0.9;
        v.taskText = v.assignedArea ? 'Assigned Pit Complete' : 'Waiting for Mine Pit';
        return;
      }
      if (!this._setVehicleGoal(v, pick.x, pick.z)) {
        // Try alternate reachable dig tile before reporting no utility road
        const alt = allowedDig.find((p) => (p.x !== pick.x || p.z !== pick.z) && this._setVehicleGoal(v, p.x, p.z));
        if (!alt) {
          v.curSpeed = 0;
          v.boomPitch *= 0.9;
          v.taskText = 'No Utility Road to Pit — lay Utility Road';
          return;
        }
        v.state = 'to_dig';
        v.taskText = `Moving to Bench (${alt.x}, ${alt.z})`;
        return;
      }
      v.state = 'to_dig';
      v.taskText = `Moving to Bench (${pick.x}, ${pick.z})`;
    }
    const w = t.tileToWorld(v.targetTx, v.targetTz);
    if (v.state === 'to_dig') {
      v.boomPitch += (0.0 - v.boomPitch) * Math.min(1, dt * 5);
      v.houseYaw *= 0.92;
      if (this._followPath(v, v.speed, dt)) {
        v.state = 'digging';
        v.workTimer = 0;
        v.taskText = `Excavating @(${v.targetTx}, ${v.targetTz})`;
      }
    } else if (v.state === 'digging') {
      v.workTimer += dt;
      const phase = (v.workTimer % 1.45) / 1.45;
      v.boomPitch = Math.sin(phase * Math.PI * 2) * 0.46;
      v.houseYaw = Math.sin(phase * Math.PI * 2 - 0.75) * 0.88;
      if (v.workTimer >= 2.25) {
        v.workTimer = 0;
        const res = t.excavateTile(v.targetTx, v.targetTz, this.fleetTech?.hydraulics ? 0.46 : 0.34);
        if (res) {
          const yieldUnits = this.fleetTech?.hydraulics ? Math.round(res.units * 1.35) : res.units;
          v.loadsMoved = (v.loadsMoved || 0) + yieldUnits;
          this.res[res.type] = (this.res[res.type] || 0) + yieldUnits;
          const dBurn = this.fleetTech?.eco_diesel ? 0.09 : 0.14;
          this.res.diesel = Math.max(0, this.res.diesel - dBurn);
          this.daily.dieselUsed += dBurn;
          const lblMap = { dirt: 'DIRT', rock: 'ROCK', iron: 'IRON', coal: 'COAL', oilSands: 'OIL' };
          v.taskText = `Digging ${lblMap[res.type] || 'DIRT'} (-${res.depth.toFixed(1)}m)`;
          if (onFx) onFx(w.x, t.heightAtWorld(w.x, w.z) + 0.55, w.z, res.type, `+${yieldUnits} ${lblMap[res.type] || 'DIRT'}`);
          // Rare Arcade Discovery Check on deep scoops (Fossils, Gold Veins, Crystal Geodes, Salvage)!
          if (res.depth >= 0.9 && (this.day - this.lastArcadeEventDay) >= 3 && Math.random() < 0.018) {
            this.triggerRandomArcadeEvent('dig', w.x, w.z, onFx);
          }
        }
        const i = t.idx(v.targetTx, v.targetTz);
        if (t.zone[i] !== ZONE.DIG || (res && Math.floor(res.depth) > Math.floor(res.depth - res.cut))) {
          v.state = 'idle';
        }
      }
    }
  }

  _stepDumpTruck(v, dt, digTiles, dumpTiles, smelters, refineries, onFx) {
    const t = this.terrain;
    const allowedDig = v.assignedArea && v.assignedArea.zoneKind === 'dig' ? this._filterTilesForVehicle(v, digTiles) : digTiles;
    const allowedDump = v.assignedArea && v.assignedArea.zoneKind === 'dump' ? this._filterTilesForVehicle(v, dumpTiles) : dumpTiles;
    if (v.state === 'idle') {
      if (v.cargoQty <= 0) {
        const activeExcs = this.vehicles.filter((u) => u.kind === 'excavator' && !u.resting && (u.state === 'digging' || u.state === 'to_dig')
          && (!v.assignedArea || v.assignedArea.zoneKind !== 'dig' || (Math.abs(u.targetTx - v.assignedArea.tx) <= 9 && Math.abs(u.targetTz - v.assignedArea.tz) <= 9)));
        let pick = null;
        if (activeExcs.length) {
          const ex = activeExcs[v.id % activeExcs.length];
          pick = { x: ex.targetTx, z: ex.targetTz };
        } else {
          pick = this._nearestTile(v, allowedDig.length ? allowedDig : digTiles);
        }
        if (pick) {
          if (this._setVehicleGoal(v, pick.x, pick.z)) {
            v.state = 'to_dig';
            v.taskText = `En Route to Load @(${pick.x}, ${pick.z})`;
          } else {
            const alt = (allowedDig.length ? allowedDig : digTiles).find((p) => this._setVehicleGoal(v, p.x, p.z));
            if (alt) {
              v.state = 'to_dig';
              v.taskText = `En Route to Load @(${alt.x}, ${alt.z})`;
            } else {
              v.curSpeed = 0;
              v.taskText = 'No Utility Road to Pit — lay Utility Road';
            }
          }
        } else {
          v.taskText = 'Waiting for Active Mine Pit';
        }
      } else {
        const deliverTo = (bList, lbl) => {
          const b = bList[v.id % bList.length];
          const bay = this._utilityTileNearBuilding(b, 3);
          if (bay && this._setVehicleGoal(v, bay.x, bay.z)) {
            v.state = 'to_smelter';
            v.taskText = `Hauling ${v.cargoQty} ${lbl} → ${BUILDINGS[b.type].name}`;
            return true;
          }
          return false;
        };
        if (v.cargoType === 'oilSands' && refineries.length && deliverTo(refineries, 'OIL')) {
          return;
        }
        if ((v.cargoType === 'iron' || v.cargoType === 'coal') && smelters.length && deliverTo(smelters, v.cargoType.toUpperCase())) {
          return;
        }
        const dPool = allowedDump.length ? allowedDump : dumpTiles;
        if (dPool.length) {
          const hit = this._pickReachableDumpTarget(v, dPool);
          if (hit && this._setVehicleGoal(v, hit.stand.x, hit.stand.z)) {
            v.dumpTargetTx = hit.dp.x;
            v.dumpTargetTz = hit.dp.z;
            v.state = 'to_dump';
            v.taskText = `Hauling ${v.cargoQty} ${(v.cargoType || 'dirt').toUpperCase()} → Shore (${hit.dp.x}, ${hit.dp.z})`;
            return;
          }
          v.curSpeed = 0;
          v.taskText = 'No Utility Road to Shore — lay Utility Road';
        } else {
          const dep = this.buildings.find((b) => b.type === 'depot');
          if (dep && deliverTo([dep], 'CARGO')) return;
          v.curSpeed = 0;
          v.taskText = 'No Utility Road to Bay — lay Utility Road';
        }
      }
      return;
    }

    const w = t.tileToWorld(v.targetTx, v.targetTz);
    if (v.state === 'to_dig') {
      v.bedTilt *= 0.85;
      if (this._followPath(v, v.speed, dt)) {
        const ti = t.idx(v.targetTx, v.targetTz);
        const tileOre = t.ore[ti];
        // Dirt pits ALWAYS load Dirt to expand the island; ore pits load Ore/OilSands or overburden Dirt!
        if (tileOre === MAT.OIL_SANDS) v.cargoType = 'oilSands';
        else if (tileOre === MAT.IRON && (!dumpTiles.length || v.id % 2 === 0)) v.cargoType = 'iron';
        else if (tileOre === MAT.COAL) v.cargoType = 'coal';
        else v.cargoType = 'dirt';
        v.cargoQty = this.fleetTech?.big_beds ? 21 : 14;
        const dBurn = this.fleetTech?.eco_diesel ? 0.065 : 0.10;
        this.res.diesel = Math.max(0, this.res.diesel - dBurn);
        this.daily.dieselUsed += dBurn;
        const loadLbl = { dirt: 'DIRT', iron: 'IRON', coal: 'COAL', oilSands: 'OIL' }[v.cargoType] || 'DIRT';
        if (onFx) onFx(w.x, t.heightAtWorld(w.x, w.z) + 0.7, w.z, v.cargoType, `LOAD +${v.cargoQty} ${loadLbl}`);
        v.state = 'idle';
      }
    } else if (v.state === 'to_dump') {
      if (this._followPath(v, v.speed, dt)) {
        v.state = 'dumping';
        v.workTimer = 0;
      }
    } else if (v.state === 'dumping') {
      const dtx = v.dumpTargetTx !== undefined ? v.dumpTargetTx : v.targetTx;
      const dtz = v.dumpTargetTz !== undefined ? v.dumpTargetTz : v.targetTz;
      const dw = t.tileToWorld(dtx, dtz);
      // Orient dump truck rear/side toward the water edge while staying solidly on dry shore!
      const dx = dw.x - v.x, dz = dw.z - v.z;
      if (Math.hypot(dx, dz) > 0.4) {
        const faceYaw = Math.atan2(-dx, -dz);
        let diff = faceYaw - v.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.yaw += Math.max(-dt * 4, Math.min(dt * 4, diff));
      }
      v.workTimer += dt;
      v.bedTilt = Math.min(0.75, v.workTimer * 0.9);
      if (v.workTimer >= 1.95) {
        const res = t.dumpTile(dtx, dtz, this.fleetTech?.big_beds ? 1.15 : 0.85);
        if (res && onFx) {
          onFx(dw.x, Math.max(0.25, res.newH), dw.z, res.reclaimed ? 'splash' : 'dirt', res.reclaimed ? '+1 LAND!' : `+${v.cargoQty || 14} FILL`);
        }
        if (res && res.reclaimed) {
          this.logEvent(`Expanded island shoreline at (${dtx}, ${dtz})!`);
          const rec = t.stats.landReclaimed;
          if (this.landMilestoneIdx < LAND_MILESTONES.length && rec >= LAND_MILESTONES[this.landMilestoneIdx]) {
            const mVal = LAND_MILESTONES[this.landMilestoneIdx++];
            this._emitMayor('milestone', `Earthworks milestone! ExcavationPro crews have expanded the island by ${mVal} new coastal tiles.`, `land_${mVal}`);
          }
        }
        v.loadsMoved = (v.loadsMoved || 0) + (v.cargoQty || 14);
        v.cargoQty = 0; v.cargoType = null;
        v.dumpTargetTx = undefined; v.dumpTargetTz = undefined;
        v.bedTilt = 0;
        v.state = 'idle';
      }
    } else if (v.state === 'to_smelter') {
      v.bedTilt *= 0.85;
      if (this._followPath(v, v.speed, dt)) {
        v.loadsMoved = (v.loadsMoved || 0) + (v.cargoQty || 14);
        this.res[v.cargoType || 'dirt'] = (this.res[v.cargoType || 'dirt'] || 0) + v.cargoQty;
        const dlvLbl = { iron: 'IRON', coal: 'COAL', oilSands: 'OIL', dirt: 'DIRT' }[v.cargoType] || 'ORE';
        if (onFx) onFx(w.x, t.heightAtWorld(w.x, w.z) + 0.8, w.z, v.cargoType || 'dirt', `+${v.cargoQty} ${dlvLbl}`);
        v.cargoQty = 0; v.cargoType = null;
        v.state = 'idle';
      }
    }
  }

  _stepBulldozer(v, dt, digTiles, dumpTiles, onFx) {
    const t = this.terrain;
    const allowedDump = this._filterTilesForVehicle(v, dumpTiles);
    const allowedDig = this._filterTilesForVehicle(v, digTiles);
    if (v.state === 'idle') {
      if (allowedDump.length) {
        const hit = this._pickReachableDumpTarget(v, allowedDump);
        if (hit && this._setVehicleGoal(v, hit.stand.x, hit.stand.z)) {
          v.dumpTargetTx = hit.dp.x;
          v.dumpTargetTz = hit.dp.z;
          v.state = 'to_dump';
          v.taskText = `Grading Shore (${hit.dp.x}, ${hit.dp.z})`;
          return;
        }
      }
      if (allowedDig.length) {
        const alt = allowedDig.find((p) => this._setVehicleGoal(v, p.x, p.z));
        if (alt) {
          v.dumpTargetTx = alt.x;
          v.dumpTargetTz = alt.z;
          v.state = 'to_dump';
          v.taskText = `Grading Pit (${alt.x}, ${alt.z})`;
          return;
        }
      }
      v.curSpeed = 0;
      v.taskText = allowedDump.length || allowedDig.length
        ? 'No Utility Road to Sector — lay Utility Road'
        : (v.assignedArea ? 'Assigned Sector Graded' : 'Waiting for Earthworks');
      return;
    }
    const dtx = v.dumpTargetTx !== undefined ? v.dumpTargetTx : v.targetTx;
    const dtz = v.dumpTargetTz !== undefined ? v.dumpTargetTz : v.targetTz;
    const w = t.tileToWorld(dtx, dtz);
    if (this._followPath(v, v.speed, dt)) {
      const i = t.idx(dtx, dtz);
      if (t.zone[i] === ZONE.DUMP) {
        t.dumpTile(dtx, dtz, 0.45);
        v.loadsMoved = (v.loadsMoved || 0) + 6;
      } else if (t.zone[i] === ZONE.DIG) {
        t.excavateTile(dtx, dtz, 0.25);
        v.loadsMoved = (v.loadsMoved || 0) + 4;
      }
      if (onFx) onFx(w.x, Math.max(0.3, t.heightAtWorld(w.x, w.z) + 0.3), w.z, 'dirt');
      v.dumpTargetTx = undefined; v.dumpTargetTz = undefined;
      v.state = 'idle';
    }
  }

  // ---- Daily Unified Archipelago Economy, Crew, Food, Timber & City Sim ----
  _syncCitizens(seedCount = 0) {
    if (seedCount > 0 && this.citizens.length === 0) {
      for (let k = 0; k < seedCount; k++) this._spawnCitizen();
    }
  }

  _spawnCitizen() {
    const id = this.citSeq++;
    const name = `${FIRST_NAMES[id % FIRST_NAMES.length]} ${LAST_NAMES[(id * 3) % LAST_NAMES.length]}`;
    const c = {
      id, name,
      age: 19 + ((id * 7) % 44),
      archetype: ARCHETYPES[id % ARCHETYPES.length],
      incident: null,
      homeId: null, jobId: null, recId: null,
      money: 45 + (id % 25),
      mood: 76,
      daysHomeless: 0,
      daysUnemployed: 0,
    };
    this.citizens.push(c);
    return c;
  }

  runDayTick(advanceDay = true) {
    if (advanceDay) {
      this.day++;
      const greened = typeof this.terrain.stepGrassRegrowth === 'function' ? this.terrain.stepGrassRegrowth() : 0;
      if (greened > 0) {
        this.logEvent(`Natural grass sprouted on ${greened} expanded land tile(s)!`);
        if (!this._grassAnnounced) {
          this._grassAnnounced = true;
          this._emitMayor('news', `Coastal grass is naturally sprouting across your newly reclaimed island earthworks.`, 'grass_first');
        }
      }
    }
    const taxFrac = Math.max(0.01, Math.min(0.25, this.taxRate / 100));

    this.daily.wages = 0;
    this.daily.retail = 0;
    this.daily.exportRev = 0;
    this.daily.tax = 0;
    this.daily.upkeep = 0;
    this.daily.fleetUpkeep = this.vehicles.length * 6;
    this.daily.partsMade = 0;
    this.daily.dieselMade = 0;
    this.daily.foodMade = 0;
    this.daily.foodUsed = 0;
    this.daily.timberMade = 0;

    // 1. Building Capacities + Equipment Operator Fleet Crew Slots!
    let housingCap = 0, jobsCap = 0, recCap = 0, powerGen = 0, powerUse = 0;
    const homes = [];
    const workplaces = [];
    const recVenues = [];
    const policeList = [];

    // Every ACTIVE Heavy Excavator, Dump Truck & Bulldozer creates 3 operator jobs & realistic operating upkeep!
    const fleetSum = this.getFleetSummary();
    const activeHeavyCount = this.vehicles.filter((v) => !v.isCity && !v.resting).length;
    const fleetCrewCap = activeHeavyCount * 3;
    const fleetSlot = { b: { id: -1, workers: [] }, cap: fleetCrewCap, isFleet: true };
    if (fleetCrewCap > 0) {
      jobsCap += fleetCrewCap;
      workplaces.push(fleetSlot);
    }
    const depotBon = this.getFleetDepotBonuses();
    this.daily.fleetUpkeep = Math.round(fleetSum.dailyCost * depotBon.upkeepMult);

    for (const b of this.buildings) {
      const def = BUILDINGS[b.type];
      b.residents = [];
      b.workers = [];
      b.visitors = [];
      const conn = this._isBuildingRoadConnected(b);
      const bPowGen = this.getBuildingCap(b, 'powerGen');
      b.metrics = {
        foodOut: 0, timberOut: 0, dieselOut: 0, partsOut: 0,
        ironUsed: 0, coalUsed: 0, oilUsed: 0,
        exportRev: 0, partsShipped: 0, retailRev: 0, taxGen: 0, wageBill: 0,
        powerDraw: def.powerDraw || 0, powerGen: bPowGen,
        eff: 0, connected: conn.connected, accessType: conn.accessType,
        bottleneck: conn.connected ? 'Optimal' : `No ${conn.accessType}`,
      };
      this.daily.upkeep += def.upkeep || 0;
      if (bPowGen) powerGen += bPowGen;
      if (def.powerDraw) powerUse += def.powerDraw;
      if (def.housing) { const hCap = this.getBuildingCap(b, 'housing'); housingCap += hCap; homes.push({ b, cap: hCap }); }
      if (def.jobs) { const jCap = this.getBuildingCap(b, 'jobs'); jobsCap += jCap; workplaces.push({ b, cap: jCap, def }); }
      if (def.recCap) { const rCap = this.getBuildingCap(b, 'recCap'); recCap += rCap; recVenues.push({ b, cap: rCap }); }
      if (def.crimeRadius) policeList.push({ b, rad: def.crimeRadius, power: def.crimeReduce ? def.crimeReduce * 1.8 : 32 });
    }
    this.daily.upkeep += this.daily.fleetUpkeep;
    this.res.powerCap = powerGen;
    this.res.powerUse = powerUse;
    const powerFactor = powerUse > 0 ? Math.min(1, powerGen / powerUse) : 1;

    // 2. Persistent Citizen Mapping (preserve existing Home/Job/Rec across midnight ticks, fill only open slots!)
    const homeById = new Map(homes.map((x) => [x.b.id, x]));
    const workById = new Map(workplaces.map((x) => [x.b.id, x]));
    const recById = new Map(recVenues.map((x) => [x.b.id, x]));

    // Pass A: keep valid persistent assignments
    for (const c of this.citizens) {
      if (c.homeId && homeById.has(c.homeId)) {
        const hx = homeById.get(c.homeId);
        if (hx.b.residents.length < hx.cap) { hx.b.residents.push(c.id); c.daysHomeless = 0; }
        else c.homeId = null;
      } else {
        c.homeId = null;
      }
      if (c.jobId !== null && workById.has(c.jobId)) {
        const wx = workById.get(c.jobId);
        if (wx.b.workers.length < wx.cap) { wx.b.workers.push(c.id); c.daysUnemployed = 0; }
        else c.jobId = null;
      } else {
        c.jobId = null;
      }
      if (c.recId && recById.has(c.recId)) {
        const rx = recById.get(c.recId);
        if (rx.b.visitors.length < rx.cap) rx.b.visitors.push(c.id);
        else c.recId = null;
      } else {
        c.recId = null;
      }
    }
    // Pass B: assign unassigned citizens to open homes / round-robin workplaces / rec venues
    for (const c of this.citizens) {
      if (!c.homeId) {
        const h = homes.find((x) => x.b.residents.length < x.cap);
        if (h) { c.homeId = h.b.id; h.b.residents.push(c.id); c.daysHomeless = 0; }
        else { c.daysHomeless++; }
      }
      if (c.jobId === null) {
        let w = null, bestRatio = 2.0;
        for (const cand of workplaces) {
          if (cand.b.workers.length < cand.cap) {
            const ratio = cand.b.workers.length / cand.cap;
            if (ratio < bestRatio) { bestRatio = ratio; w = cand; }
          }
        }
        if (w) { c.jobId = w.b.id; w.b.workers.push(c.id); c.daysUnemployed = 0; }
        else { c.daysUnemployed++; }
      }
      if (!c.recId) {
        const rv = recVenues.find((x) => x.b.visitors.length < x.cap);
        if (rv) { c.recId = rv.b.id; rv.b.visitors.push(c.id); }
      }
    }

    const fleetCrew = fleetSlot.b.workers.length;
    this.fleetStaffRatio = fleetCrewCap > 0 ? Math.min(1, fleetCrew / fleetCrewCap) : 1;

    // 3. Industrial & Resource Supply Chain (per-building telemetry saved in b.metrics!)
    for (const b of this.buildings) {
      const def = BUILDINGS[b.type];
      const lv = b.level || 1;
      const jCap = this.getBuildingCap(b, 'jobs');
      const staffRatio = jCap ? Math.min(1, b.workers.length / Math.max(1, jCap)) : 1;
      const eff = staffRatio * powerFactor;
      b.eff = eff;
      b.metrics.eff = eff;
      if (!b.metrics.connected) b.metrics.bottleneck = `No ${b.metrics.accessType}`;
      else if (powerFactor < 0.95 && def.powerDraw) b.metrics.bottleneck = 'Grid Brownout';
      else if (jCap && b.workers.length < jCap) b.metrics.bottleneck = 'Short Workers';
      else b.metrics.bottleneck = 'Optimal';

      if (b.type === 'diesel_gen' && eff > 0.1) {
        const dMult = lv === 3 ? 1.75 : (lv === 2 ? 1.35 : 1.0);
        const oilUsed = Math.min(this.res.oilSands, Math.max(2, Math.round(6 * eff)));
        this.res.oilSands -= oilUsed;
        const fuel = Math.round((oilUsed * 5.2 + 12) * eff * dMult);
        this.res.diesel = Math.min(800, this.res.diesel + fuel);
        this.daily.dieselMade += fuel;
        b.metrics.oilUsed = oilUsed;
        b.metrics.dieselOut = fuel;
        if (oilUsed < 2 && b.metrics.bottleneck === 'Optimal') b.metrics.bottleneck = 'Low Oil Sands';
      }
      if (b.type === 'timber_mill' && eff > 0.1) {
        let forestNearby = 0;
        for (let dz = -6; dz <= 6; dz++) {
          for (let dx = -6; dx <= 6; dx++) {
            const nx = b.tx + dx, nz = b.tz + dz;
            if (this.terrain.inBounds(nx, nz) && this.terrain.forest[this.terrain.idx(nx, nz)]) forestNearby++;
          }
        }
        const bonus = 1 + Math.min(0.85, forestNearby * 0.04);
        const wood = Math.round((def.timberGen || 18) * eff * bonus);
        this.res.timber = Math.min(900, this.res.timber + wood);
        this.daily.timberMade += wood;
        b.metrics.timberOut = wood;
      }
      if (b.type === 'farm' && eff > 0.1) {
        const fCap = this.getBuildingCap(b, 'foodGen');
        const grown = Math.round(fCap * eff);
        this.res.food = Math.min(900, this.res.food + grown);
        this.daily.foodMade += grown;
        b.metrics.foodOut = grown;
      }
      if (b.type === 'smelter' && eff > 0.1) {
        const sMult = lv === 3 ? 1.95 : (lv === 2 ? 1.45 : 1.0);
        const batches = Math.min(Math.floor(this.res.iron / 3), Math.floor(this.res.coal / 2), Math.max(1, Math.round(4 * eff * sMult)));
        if (batches > 0) {
          this.res.iron -= batches * 3;
          this.res.coal -= batches * 2;
          const made = Math.round(batches * 4);
          this.res.parts += made;
          this.daily.partsMade += made;
          b.balance += made * 16;
          b.metrics.ironUsed = batches * 3;
          b.metrics.coalUsed = batches * 2;
          b.metrics.partsOut = made;
        } else if (b.metrics.bottleneck === 'Optimal') {
          b.metrics.bottleneck = 'Low Iron/Coal';
        }
      }
      if (b.type === 'export_dock' && eff > 0.1) {
        const surplusParts = Math.max(0, this.res.parts - 14);
        const shipParts = Math.min(surplusParts, Math.round(8 * eff));
        const priceBonus = lv >= 3 ? 1.15 : 1.0;
        const rev = shipParts * 42 * priceBonus * Math.max(0.4, 1.15 - taxFrac * 2.2) + Math.round(85 * eff);
        this.res.parts -= shipParts;
        this.daily.exportRev += rev;
        this.cash += rev;
        b.metrics.partsShipped = shipParts;
        b.metrics.exportRev = rev;
        if (shipParts === 0 && b.metrics.bottleneck === 'Optimal') b.metrics.bottleneck = 'No Surplus Parts';
      }
    }

    // Food Consumption by Citizens (0.65 Food/citizen/day)
    const foodNeeded = Math.max(1, Math.round(this.citizens.length * 0.65));
    const foodEaten = Math.min(this.res.food, foodNeeded);
    this.res.food -= foodEaten;
    this.daily.foodUsed = foodEaten;
    const foodSecurity = foodEaten / foodNeeded;

    // 4. Citizen Money System (Wages -> Rent + Retail Spending -> Tax)
    const markets = this.buildings.filter((b) => b.type === 'market_rec');
    const bById = new Map(this.buildings.map((b) => [b.id, b]));
    for (const c of this.citizens) {
      if (c.jobId !== null) {
        const wage = 16;
        c.money += wage;
        this.daily.wages += wage;
        const jb = c.jobId > 0 ? bById.get(c.jobId) : null;
        if (jb && jb.metrics) jb.metrics.wageBill += wage;
      }
      if (c.homeId && c.money > 0) {
        const rent = Math.min(c.money, 6);
        c.money -= rent;
        const rTax = rent * (taxFrac * 3.0);
        this.daily.tax += rTax;
        const hb = bById.get(c.homeId);
        if (hb && hb.metrics) hb.metrics.taxGen += rTax;
      }
      if (c.money > 22 && markets.length) {
        const spend = Math.min(18, (c.money - 20) * 0.42);
        c.money -= spend;
        this.daily.retail += spend;
        const mkt = markets[c.id % markets.length];
        mkt.balance += spend;
        const sTax = spend * (taxFrac * 2.4);
        this.daily.tax += sTax;
        if (mkt.metrics) {
          mkt.metrics.retailRev += spend;
          mkt.metrics.taxGen += sTax;
        }
      }
    }

    let struggling = 0;
    for (const b of this.buildings) {
      if (b.type === 'market_rec' || b.type === 'smelter') {
        const wageBill = b.workers.length * 6;
        const taxBill = taxFrac * 180;
        b.balance += (b.type === 'market_rec' ? 40 : 60) - wageBill * 0.4 - taxBill;
        if (b.balance < 0) { b.daysNeg++; b.status = 'struggling'; struggling++; }
        else { b.daysNeg = 0; b.status = 'operating'; }
      }
    }
    this.daily.struggling = struggling;

    // 5. Real SimCity Spatial Fields: Pollution, Crime, Fire Risk & Public Health!
    const pop = Math.max(1, this.citizens.length);
    const housed = this.citizens.filter((c) => c.homeId !== null).length;
    const homeless = this.citizens.length - housed;
    const employed = this.citizens.filter((c) => c.jobId !== null).length;
    const unemployed = this.citizens.length - employed;
    const recMapped = this.citizens.filter((c) => c.recId !== null).length;
    const povertyCount = this.citizens.filter((c) => c.money < 15).length;
    const brownout = powerUse > powerGen + 2;

    const pollSources = this.buildings.filter((b) =>
      ['smelter', 'diesel_gen', 'mine_tower', 'depot', 'timber_mill'].includes(b.type));
    const fireStations = this.buildings.filter((b) => b.type === 'fire_depot');
    const hospitals = this.buildings.filter((b) => b.type === 'hospital');
    const parks = this.buildings.filter((b) => b.type === 'city_park');
    const fireHeat = this.buildings.filter((b) =>
      ['smelter', 'diesel_gen', 'timber_mill'].includes(b.type));

    // Scale station effectiveness by real staffing × power AND road access!
    const stationPower = (b) => {
      if (!b || !b.metrics?.connected) return 0.1;
      const staff = BUILDINGS[b.type].jobs ? Math.min(1, b.workers.length / Math.max(1, BUILDINGS[b.type].jobs)) : 1;
      return Math.max(0.15, staff * powerFactor);
    };

    // No arbitrary floor in a safe, employed, housed, fed small town!
    const baseCrime = 0
      + (unemployed / pop) * 52
      + (homeless / pop) * 44
      + ((this.citizens.length - recMapped) / pop) * 14
      + (povertyCount / pop) * 26
      + (1 - foodSecurity) * 28
      + (this.taxRate > 12 ? (this.taxRate - 12) * 2.8 : 0);

    const pollWeights = { smelter: [36, 8], diesel_gen: [26, 7], mine_tower: [12, 5], depot: [8, 4], timber_mill: [6, 4] };
    const heatWeights = { smelter: [30, 6], diesel_gen: [24, 6], timber_mill: [18, 5] };
    const cityFireBase = (brownout ? 28 : 0) + (homeless > 0 ? Math.min(20, homeless * 3) : 0);
    const cityHealthPen = (1 - foodSecurity) * 45 + (homeless / pop) * 35 + (povertyCount / pop) * 18;

    let crimeSum = 0, pollSum = 0, fireSum = 0, healthSum = 0, bldgCellCnt = 0;
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const i = z * GRID + x;
        // Pollution (industry + heavy traffic only - parks - forest; light residential traffic stays clean!)
        const tr = this.trafficField ? this.trafficField[i] : 0;
        let poll = tr > 14 ? (tr - 14) * 0.08 : 0;
        for (const ps of pollSources) {
          const pw = pollWeights[ps.type];
          const d = Math.hypot(x - ps.tx, z - ps.tz);
          if (d <= pw[1]) poll += pw[0] * (1 - d / (pw[1] + 2));
        }
        for (const pk of parks) {
          const d = Math.hypot(x - pk.tx, z - pk.tz);
          if (d <= 10) poll -= 28 * (1 - d / 12);
        }
        if (this.terrain.forest[i]) poll -= 5;
        poll = Math.max(0, Math.min(100, Math.round(poll)));
        this.pollutionField[i] = poll;

        // Crime (base - staffed Police HQ & Parks)
        let pol = 0;
        for (const p of policeList) {
          const d = Math.hypot(x - p.b.tx, z - p.b.tz);
          const sEff = p.b.type === 'city_park' ? 1 : stationPower(p.b);
          if (d <= p.rad) pol += (p.power || 32) * sEff * (1 - d / (p.rad + 4));
        }
        const cv = Math.max(0, Math.min(100, Math.round(baseCrime - pol)));
        this.crimeField[i] = cv;

        // Fire Risk (industrial heat + brownout + unrest - staffed Fire Depot)
        let fr = cityFireBase;
        for (const hs of fireHeat) {
          const hw = heatWeights[hs.type];
          const d = Math.hypot(x - hs.tx, z - hs.tz);
          if (d <= hw[1]) fr += hw[0] * (1 - d / (hw[1] + 2));
        }
        let fc = 0;
        for (const fs of fireStations) {
          const d = Math.hypot(x - fs.tx, z - fs.tz);
          if (d <= 20) fc += 54 * stationPower(fs) * (1 - d / 26);
        }
        fr = Math.max(0, Math.min(100, Math.round(fr - fc)));
        this.fireRiskField[i] = fr;

        // Public Health (base 94 - smog - food/housing/crime + staffed Hospital & Parks)
        let hl = 94 - poll * 0.48 - cityHealthPen - cv * 0.28;
        for (const hp of hospitals) {
          const d = Math.hypot(x - hp.tx, z - hp.tz);
          if (d <= 22) hl += 28 * stationPower(hp) * (1 - d / 26);
        }
        for (const pk of parks) {
          const d = Math.hypot(x - pk.tx, z - pk.tz);
          if (d <= 10) hl += 12 * (1 - d / 12);
        }
        hl = Math.max(0, Math.min(100, Math.round(hl)));
        this.healthField[i] = hl;

        if (this.terrain.bldg[i]) {
          crimeSum += cv; pollSum += poll; fireSum += fr; healthSum += hl;
          bldgCellCnt++;
        }
      }
    }
    const avgCrime = bldgCellCnt ? crimeSum / bldgCellCnt : Math.max(0, Math.min(100, baseCrime));
    const avgPollution = bldgCellCnt ? pollSum / bldgCellCnt : 0;
    const avgFireRisk = bldgCellCnt ? fireSum / bldgCellCnt : Math.max(0, Math.min(100, cityFireBase));
    const avgHealth = bldgCellCnt ? healthSum / bldgCellCnt : 92;

    // Populate real per-building risks & coverage flags for Data Cards + cause-driven emergency rolls!
    for (const b of this.buildings) {
      const i = b.tz * GRID + b.tx;
      const fireCovered = fireStations.some((fs) => Math.hypot(b.tx - fs.tx, b.tz - fs.tz) <= 20 && stationPower(fs) > 0.25);
      const policeCovered = policeList.some((p) => p.b.type === 'police_hq' && Math.hypot(b.tx - p.b.tx, b.tz - p.b.tz) <= p.rad && stationPower(p.b) > 0.25);
      const healthCovered = hospitals.some((hp) => Math.hypot(b.tx - hp.tx, b.tz - hp.tz) <= 22 && stationPower(hp) > 0.25);
      const denseAdd = (b.level || 1) >= 2 ? 6 * ((b.level || 1) - 1) : 0;
      const fireHere = Math.max(0, Math.min(100, Math.round((this.fireRiskField[i] || 0) + denseAdd)));
      b.risks = {
        fire: fireHere,
        crime: Math.round(this.crimeField[i] || 0),
        health: Math.round(this.healthField[i] ?? 92),
        pollution: Math.round(this.pollutionField[i] || 0),
        fireCovered, policeCovered, healthCovered,
      };
    }

    // Hospital, Fire Depot & City Parks health/safety/green-space mood boost!
    const hasHospital = this.buildings.some((b) => b.type === 'hospital');
    const hasFire = this.buildings.some((b) => b.type === 'fire_depot');
    const parkCount = this.buildings.filter((b) => b.type === 'city_park').length;
    const civicMood = (hasHospital ? 6 : 0) + (hasFire ? 4 : 0) + Math.min(12, parkCount * 4);

    // 6. Mood (including Rare Discovery Buffs like Fossils & Festivals!), Immigration & Collapse Departures
    if (advanceDay && this.activeBuffs.length) {
      for (let i = this.activeBuffs.length - 1; i >= 0; i--) {
        this.activeBuffs[i].daysLeft--;
        if (this.activeBuffs[i].daysLeft <= 0) this.activeBuffs.splice(i, 1);
      }
    }
    const buffMood = this.getBuffMoodBonus();
    let moodSum = 0, walletSum = 0;
    const taxMood = this.taxRate <= 6 ? (7 - this.taxRate) * 3 : (this.taxRate > 10 ? -(this.taxRate - 10) * 4.2 : 0);
    const foodMood = foodSecurity >= 0.9 ? 8 : -(1 - foodSecurity) * 28;
    for (const c of this.citizens) {
      const target = Math.max(0, Math.min(100,
        50
        + (c.homeId ? 14 : -24)
        + (c.jobId !== null ? 14 : -20)
        + (c.recId ? 10 : -10)
        + (c.money >= 25 ? 8 : (c.money < 12 ? -14 : 0))
        + (powerFactor < 0.8 ? -14 : 4)
        + foodMood
        + civicMood
        + buffMood
        - avgCrime * 0.42
        + taxMood
      ));
      c.mood = c.mood + (target - c.mood) * 0.3;
      moodSum += c.mood;
      walletSum += c.money;
    }

    const avgMood = this.citizens.length ? moodSum / this.citizens.length : 60;
    const avgWallet = this.citizens.length ? walletSum / this.citizens.length : 0;

    const openHomes = housingCap - this.citizens.length;
    if (openHomes > 0 && avgMood >= 48 && foodSecurity >= 0.75 && this.taxRate <= 13 && this.citizens.length < 500) {
      const arrive = Math.min(openHomes, Math.max(1, Math.round((avgMood - 42) / 15)));
      for (let k = 0; k < arrive; k++) this._spawnCitizen();
    }
    const beforeLen = this.citizens.length;
    this.citizens = this.citizens.filter((c) => !(c.daysHomeless >= 4 || (c.mood < 24 && c.money < 10)));
    if (this.citizens.length < beforeLen) {
      this.logEvent(`${beforeLen - this.citizens.length} citizen(s) left the archipelago (unrest/collapse)`, 'warn');
    }
    // 6B. Keep every citizen 1:1 balanced: prune departed IDs, then place newcomers in open homes / jobs / rec immediately
    const aliveIds = new Set(this.citizens.map((c) => c.id));
    for (const b of this.buildings) {
      b.residents = (b.residents || []).filter((id) => aliveIds.has(id));
      b.workers = (b.workers || []).filter((id) => aliveIds.has(id));
      b.visitors = (b.visitors || []).filter((id) => aliveIds.has(id));
    }
    fleetSlot.b.workers = fleetSlot.b.workers.filter((id) => aliveIds.has(id));
    for (const c of this.citizens) {
      if (!c.homeId) {
        const h = homes.find((x) => x.b.residents.length < x.cap);
        if (h) { c.homeId = h.b.id; h.b.residents.push(c.id); c.daysHomeless = 0; }
      }
      if (c.jobId === null) {
        const w = workplaces.find((x) => x.b.workers.length < x.cap);
        if (w) { c.jobId = w.b.id; w.b.workers.push(c.id); c.daysUnemployed = 0; }
      }
      if (!c.recId) {
        const rv = recVenues.find((x) => x.b.visitors.length < x.cap);
        if (rv) { c.recId = rv.b.id; rv.b.visitors.push(c.id); }
      }
    }
    const finalHoused = this.citizens.filter((c) => c.homeId).length;
    const finalEmployed = this.citizens.filter((c) => c.jobId !== null).length;
    const finalRec = this.citizens.filter((c) => c.recId).length;
    const finalFleetCrew = fleetSlot.b.workers.length;
    this.fleetStaffRatio = fleetCrewCap > 0 ? Math.min(1, finalFleetCrew / fleetCrewCap) : 1;

    // Real Walk-vs-Drive commute model per citizen!
    const depotRef = this.buildings.find((b) => b.type === 'depot' || b.type === 'mine_tower');
    let carOwners = 0, walkersOnly = 0;
    for (const c of this.citizens) {
      const hb = c.homeId ? bById.get(c.homeId) : null;
      const jb = c.jobId === -1 ? depotRef : (c.jobId > 0 ? bById.get(c.jobId) : null);
      const rb = c.recId ? bById.get(c.recId) : null;
      const targetB = jb || rb;
      const dist = (hb && targetB) ? (Math.abs(hb.tx - targetB.tx) + Math.abs(hb.tz - targetB.tz)) : 0;
      c.commuteDist = dist;
      const roadOk = hb && hb.metrics?.connected;
      c.ownsCar = !!(roadOk && c.money >= 38 && (dist >= 13 || (c.money >= 85 && c.id % 6 === 0)));
      c.commuteMode = c.ownsCar ? 'drive' : 'walk';
      if (c.ownsCar) carOwners++; else walkersOnly++;
    }

    this._checkOuterIslands();
    this._updateContracts();

    this._syncCommuterVehicles();
    this._syncWalkers();

    // 7. Settle City Treasury
    const net = this.daily.tax + this.daily.exportRev - this.daily.upkeep;
    this.daily.netCash = net;
    this.cash += this.daily.tax - this.daily.upkeep;

    const activeDrivers = this.vehicles.filter((v) => v.kind === 'city_car' && !v.parked).length;
    this.summary = {
      pop: this.citizens.length,
      housed: finalHoused, homeless: this.citizens.length - finalHoused, housingCap,
      employed: finalEmployed, unemployed: this.citizens.length - finalEmployed, jobsCap,
      employmentRate: this.citizens.length ? +(finalEmployed / this.citizens.length).toFixed(3) : 1,
      fleetCrew: finalFleetCrew, fleetCrewCap,
      recMapped: finalRec, recUnderserved: Math.max(0, this.citizens.length - finalRec), recCap,
      recRate: this.citizens.length ? +(finalRec / this.citizens.length).toFixed(3) : 1,
      foodSecurity: +foodSecurity.toFixed(2),
      avgWallet: +avgWallet.toFixed(1),
      povertyCount,
      avgMood: +avgMood.toFixed(1),
      avgCrime: +avgCrime.toFixed(1),
      avgPollution: +avgPollution.toFixed(1),
      avgFireRisk: +avgFireRisk.toFixed(1),
      avgHealth: +avgHealth.toFixed(1),
      carOwners,
      walkersOnly,
      activeDrivers,
    };

    // 8. Rare Daily Arcade Events + Original Lattice City Population Milestones + Mayoral Voice Advisories!
    if (advanceDay) {
      if (this.day >= 3 && (this.day - this.lastArcadeEventDay) >= 4 && Math.random() < 0.18) {
        this.triggerRandomArcadeEvent('daily');
      }

      while (this.popMilestoneIdx < POP_MILESTONES.length && this.citizens.length >= POP_MILESTONES[this.popMilestoneIdx].pop) {
        const ms = POP_MILESTONES[this.popMilestoneIdx++];
        this.cash += ms.grant;
        const msg = `Milestone reached: ${ms.title} (${ms.pop} citizens)! Awarded $${ms.grant} civic grant.`;
        this.logEvent(msg);
        this._emitMayor('milestone', `Milestone reached! Lattice City is now a ${ms.title} with ${ms.pop} citizens. A ${ms.grant} dollar grant has been added to the treasury.`, `pop_${ms.pop}`);
      }

      if (powerUse > powerGen + 2) {
        this._emitMayor('mayor', 'Mayor advisory: Grid power demand exceeds capacity. Build an Oil Refinery to prevent brownouts.', 'adv_power');
      } else if (this.res.diesel < 16) {
        this._emitMayor('mayor', 'Fuel advisory: Diesel reserves are running low. Heavy excavators are slowing down.', 'adv_fuel');
      } else if (foodSecurity < 0.75) {
        this._emitMayor('mayor', 'Food supply warning: Build another Colony Farm to keep our growing population fed.', 'adv_food');
      } else if (avgCrime >= 28 || homeless >= 6) {
        this._emitMayor('mayor', 'Public safety bulletin: Crime or homelessness is rising downtown. Add Settlements or a Police HQ.', 'adv_crime');
      } else if ((this.trafficStats?.peakCongestion || 0) >= 78 && this.citizens.length >= 75) {
        this._emitMayor('news', 'Traffic report: Rush hour congestion is building on downtown avenues. Consider adding a parallel street.', 'adv_traffic');
      }
    }
  }

  computeCityScore() {
    const s = this.summary;
    const ts = this.terrain.stats;
    const score = Math.max(0, Math.round(
      s.pop * 18 +
      s.employed * 12 +
      s.recMapped * 8 +
      ts.landReclaimed * 85 +
      Math.round(ts.excavatedVolume * 20) +
      this.res.parts * 6 +
      Math.max(0, this.cash) * 0.05 +
      (this.contractsCompleted || 0) * 250 +
      (this.discoveredIslands?.length || 0) * 600 +
      s.avgMood * 20 -
      s.avgCrime * 25
    ));
    return {
      score,
      pop: s.pop,
      employed: s.employed,
      housed: s.housed,
      recMapped: s.recMapped,
      landReclaimed: ts.landReclaimed,
      excavated: Math.round(ts.excavatedVolume),
      parts: this.res.parts,
      cash: Math.round(this.cash),
      mood: Math.round(s.avgMood),
      crime: Math.round(s.avgCrime),
      day: this.day,
      contracts: this.contractsCompleted || 0,
      islands: this.discoveredIslands?.length || 0,
    };
  }

  // ==========================================================================
  // PASS 2: Building Tiers, Fleet Tech, Harbor Cargo Barge, Contracts & Islands
  // ==========================================================================
  getBuildingCap(b, field) {
    if (!b) return 0;
    const def = BUILDINGS[b.type] || {};
    const lv = b.level || 1;
    if (b.type === 'settlement' && field === 'housing') return lv === 3 ? 52 : (lv === 2 ? 36 : 24);
    if (b.type === 'smelter' && field === 'jobs') return (def.jobs || 12) + (lv - 1) * 4;
    if (b.type === 'diesel_gen' && field === 'powerGen') return lv === 3 ? 185 : (lv === 2 ? 130 : 85);
    if (b.type === 'farm' && field === 'foodGen') return lv === 3 ? 135 : (lv === 2 ? 96 : 62);
    if (b.type === 'market_rec' && field === 'recCap') return lv === 3 ? 100 : (lv === 2 ? 72 : 46);
    return def[field] || 0;
  }

  getBuildingUpgradeCost(b) {
    if (!b) return null;
    const def = UPGRADE_DEFS[b.type];
    if (!def) return null;
    const curLv = b.level || 1;
    if (curLv >= 3) return null;
    const nextLv = curLv + 1;
    const mult = nextLv === 3 ? 1.75 : 1.0;
    return {
      level: nextLv,
      cash: Math.round(def.cash * mult),
      parts: Math.round(def.parts * mult),
      timber: Math.round(def.timber * mult),
      rock: Math.round(def.rock * mult),
      benefit: def.benefit[nextLv] || 'Boosted Output',
    };
  }

  upgradeBuilding(bid) {
    const b = this.buildings.find((x) => x.id === bid);
    if (!b) return { ok: false, reason: 'Building not found' };
    const cost = this.getBuildingUpgradeCost(b);
    if (!cost) return { ok: false, reason: 'Already at max level (Lv3)' };
    if (this.cash < cost.cash) return { ok: false, reason: `Need $${cost.cash}` };
    if (this.res.parts < cost.parts) return { ok: false, reason: `Need ${cost.parts} Parts` };
    if (this.res.timber < cost.timber) return { ok: false, reason: `Need ${cost.timber} Timber` };
    if (this.res.rock < cost.rock) return { ok: false, reason: `Need ${cost.rock} Rock` };

    this.cash -= cost.cash;
    this.res.parts -= cost.parts;
    this.res.timber -= cost.timber;
    this.res.rock -= cost.rock;
    b.level = cost.level;
    this.runDayTick(false);
    this.logEvent(`Upgraded ${BUILDINGS[b.type].name} #${b.id} to Lv${b.level} (${cost.benefit})!`);
    this._emitMayor('milestone', `${BUILDINGS[b.type].name} upgraded to Level ${b.level}! Now delivering ${cost.benefit}.`, `upg_${b.id}_${b.level}`);
    return { ok: true, building: b, level: b.level, benefit: cost.benefit };
  }

  getFleetDepotBonuses() {
    let maxLv = 0;
    for (const b of this.buildings) {
      if (b.type === 'depot' && (b.level || 1) > maxLv) maxLv = b.level || 1;
    }
    return {
      speedMult: maxLv >= 3 ? 1.30 : (maxLv >= 2 ? 1.15 : 1.0),
      upkeepMult: maxLv >= 3 ? 0.75 : (maxLv >= 2 ? 0.85 : 1.0),
    };
  }

  buyFleetUpgrade(id) {
    const def = FLEET_UPGRADES[id];
    if (!def) return { ok: false, reason: 'Unknown tech' };
    if (this.fleetTech[id]) return { ok: false, reason: 'Already installed' };
    if (this.cash < def.cash) return { ok: false, reason: `Need $${def.cash}` };
    if (this.res.parts < def.parts) return { ok: false, reason: `Need ${def.parts} Steel Parts` };
    this.cash -= def.cash;
    this.res.parts -= def.parts;
    this.fleetTech[id] = true;
    this.logEvent(`${def.icon} Fleet Tech Installed: ${def.name} (${def.desc})`);
    this._emitMayor('milestone', `Fleet workshop installed ${def.name}! ${def.desc}.`, `ft_${id}`);
    return { ok: true, tech: def };
  }

  // Pick nearest reachable shoreline dump tile so DOZ-01 & TRK-01 never stall on outer tiles!
  _pickReachableDumpTarget(v, dumpTiles) {
    const t = this.terrain;
    if (!dumpTiles || !dumpTiles.length) return null;
    const cur = t.worldToTile(v.x, v.z);
    const border = [];
    const inner = [];
    for (const p of dumpTiles) {
      const touchesDry = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => {
        const nx = p.x + dx, nz = p.z + dz;
        return t.inBounds(nx, nz) && !t.oceanMask[t.idx(nx, nz)] && t.height[t.idx(nx, nz)] >= 0.25;
      });
      if (touchesDry) border.push(p); else inner.push(p);
    }
    const sortByDist = (arr) => arr.slice().sort((a, b) => {
      const wa = t.tileToWorld(a.x, a.z), wb = t.tileToWorld(b.x, b.z);
      return Math.hypot(wa.x - v.x, wa.z - v.z) - Math.hypot(wb.x - v.x, wb.z - v.z);
    });
    const ordered = [...sortByDist(border), ...sortByDist(inner)];
    for (const dp of ordered) {
      const isOcean = t.oceanMask[t.idx(dp.x, dp.z)] === 1 || t.height[t.idx(dp.x, dp.z)] < 0.25;
      const stand = isOcean ? this._dryShoreTileAdjacentTo(dp.x, dp.z) : dp;
      if (!stand) continue;
      if (stand.x === cur.x && stand.z === cur.z) return { dp, stand };
      const path = this._findHaulPath(cur.x, cur.z, stand.x, stand.z, 'heavy');
      if (path.length > 0) return { dp, stand };
    }
    return null;
  }

  // ---- Harbor Cargo Barge Shipping & Spot Market ---------------------------
  _computeBargeBerth(dock) {
    const t = this.terrain;
    const cx = dock.tx + dock.size * 0.5;
    const cz = dock.tz + dock.size * 0.5;
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    let bestDir = [1, 0], bestOc = -1;
    for (const [dx, dz] of dirs) {
      let ocCnt = 0;
      for (let s = 2; s <= 12; s++) {
        const tx = Math.floor(cx + dx * s), tz = Math.floor(cz + dz * s);
        if (t.inBounds(tx, tz) && t.oceanMask[t.idx(tx, tz)]) ocCnt++;
      }
      if (ocCnt > bestOc) { bestOc = ocCnt; bestDir = [dx, dz]; }
    }
    const dockW = { x: cx * TILE - (GRID * TILE) * 0.5, z: cz * TILE - (GRID * TILE) * 0.5 };
    const berthX = dockW.x + bestDir[0] * (TILE * 2.4);
    const berthZ = dockW.z + bestDir[1] * (TILE * 2.4);
    const seaX = berthX + bestDir[0] * (TILE * 16) - bestDir[1] * (TILE * 4);
    const seaZ = berthZ + bestDir[1] * (TILE * 16) + bestDir[0] * (TILE * 4);
    return { berthX, berthZ, seaX, seaZ, yaw: Math.atan2(-bestDir[1], bestDir[0]) };
  }

  _stepBarge(sdt, onFx) {
    const bg = this.barge;
    const dock = this.buildings.find((b) => b.type === 'export_dock');
    if (!dock) { bg.state = 'away'; bg.timer = 20; return; }
    if (bg.dockId !== dock.id) {
      const geo = this._computeBargeBerth(dock);
      Object.assign(bg, geo, { dockId: dock.id });
    }
    if (bg.state === 'away') {
      bg.timer -= sdt;
      bg.x = bg.seaX; bg.z = bg.seaZ;
      if (bg.timer <= 0) {
        bg.state = 'approaching';
        bg.progress = 0;
        bg.cargoLoaded = 0;
        this.logEvent(`🚢 Cargo Barge inbound to Export Dock (${bg.marketLabel} ${Math.round(bg.marketMult * 100)}% market)`);
      }
    } else if (bg.state === 'approaching') {
      bg.progress += sdt / 16.0;
      const u = Math.min(1, bg.progress);
      const ease = 1 - Math.pow(1 - u, 2);
      bg.x = bg.seaX + (bg.berthX - bg.seaX) * ease;
      bg.z = bg.seaZ + (bg.berthZ - bg.seaZ) * ease;
      bg.yaw = Math.atan2(bg.berthX - bg.seaX, bg.berthZ - bg.seaZ);
      if (u >= 1) {
        bg.state = 'docked';
        bg.timer = 8.0;
        const lv = dock.level || 1;
        const maxCap = lv === 3 ? 28 : (lv === 2 ? 20 : 14);
        const surplus = Math.max(0, this.res.parts - 10);
        const load = Math.min(maxCap, surplus);
        const priceBonus = lv >= 3 ? 1.15 : 1.0;
        const payout = Math.round(load * 46 * bg.marketMult * priceBonus + 180);
        this.res.parts -= load;
        this.cash += payout;
        bg.cargoLoaded = load;
        bg.lastPayout = payout;
        bg.tripsCompleted++;
        this.logEvent(`🚢 Barge departed with ${load} Parts for +$${payout.toLocaleString()} (${bg.marketLabel})`);
        this._emitMayor('news', `Harbor freighter loaded ${load} steel parts for a ${payout} dollar export payout.`, 'barge_load');
        if (onFx) onFx(bg.berthX, 2.2, bg.berthZ, 'splash', `🚢 +$${payout}`);
      }
    } else if (bg.state === 'docked') {
      bg.timer -= sdt;
      bg.x = bg.berthX; bg.z = bg.berthZ;
      if (bg.timer <= 0) {
        bg.state = 'departing';
        bg.progress = 0;
      }
    } else if (bg.state === 'departing') {
      bg.progress += sdt / 16.0;
      const u = Math.min(1, bg.progress);
      const ease = u * u;
      bg.x = bg.berthX + (bg.seaX - bg.berthX) * ease;
      bg.z = bg.berthZ + (bg.seaZ - bg.berthZ) * ease;
      bg.yaw = Math.atan2(bg.seaX - bg.berthX, bg.seaZ - bg.berthZ);
      if (u >= 1) {
        bg.state = 'away';
        bg.timer = Math.max(30, bg.cycleSec - 40);
        bg.cargoLoaded = 0;
        const r = Math.random();
        bg.marketMult = +(0.85 + r * 0.45).toFixed(2);
        bg.marketLabel = bg.marketMult >= 1.18 ? 'Boom' : (bg.marketMult >= 1.0 ? 'Strong' : (bg.marketMult >= 0.92 ? 'Steady' : 'Soft'));
      }
    }
  }

  stepBargeToDock() {
    const dock = this.buildings.find((b) => b.type === 'export_dock');
    if (!dock) return null;
    const geo = this._computeBargeBerth(dock);
    Object.assign(this.barge, geo, { dockId: dock.id, state: 'approaching', progress: 0.92 });
    this._stepBarge(2.0, null);
    return this.barge;
  }

  getBargeMeta() {
    const bg = this.barge;
    const dock = this.buildings.find((b) => b.type === 'export_dock');
    const stLbl = { away: 'AT SEA', approaching: 'INBOUND', docked: 'DOCKED', departing: 'DEPARTING' }[bg.state] || 'AT SEA';
    const badgeCls = bg.state === 'docked' ? 'st-WORKING' : (bg.state === 'away' ? 'st-RESTING' : 'st-STANDBY');
    return {
      title: '🚢 EP-01 Harbor Cargo Barge',
      badge: stLbl,
      badgeCls,
      rows: [
        ['SPOT MARKET', `${bg.marketLabel} (${Math.round(bg.marketMult * 100)}%)`, bg.marketMult >= 1.0 ? 'ok' : 'amber'],
        ['CARGO ABOARD', `${bg.cargoLoaded} Steel Parts`],
        ['LAST PAYOUT', bg.lastPayout ? `+$${bg.lastPayout.toLocaleString()}` : 'Pending first call', bg.lastPayout ? 'ok' : ''],
        ['TRIPS LOGGED', `${bg.tripsCompleted} voyages`],
        ['ETA', bg.state === 'away' ? `${Math.ceil(bg.timer)}s to arrival` : (bg.state === 'docked' ? `Loading (${Math.ceil(bg.timer)}s)` : 'Underway')],
      ],
      thought: bg.state === 'docked' ? '⚓ "Cranes loading surplus steel parts right now!"' : '🌊 "Hauling ExcavationPro steel across the archipelago."',
      list: [],
      actions: dock ? [{ act: 'bldg', arg: dock.id, label: '⚓ Export Dock' }] : [],
    };
  }

  // ---- Contracts & Outer Island Expeditions --------------------------------
  _makeContract(tpl, tierBoost = 0) {
    const curVal = tpl.metric(this);
    const target = tpl.isGoal ? tpl.baseTarget : Math.max(curVal + tpl.baseTarget, curVal + tpl.baseTarget + tierBoost * tpl.stepTarget);
    const rewardCash = Math.round(tpl.rewardCash * (1 + tierBoost * 0.25));
    const rewardParts = tpl.rewardParts + tierBoost * 2;
    return {
      id: this.contractSeq++,
      templateId: tpl.id,
      icon: tpl.icon,
      title: tpl.title,
      desc: tpl.desc,
      startVal: tpl.isGoal ? 0 : curVal,
      target,
      current: curVal,
      progress01: tpl.isGoal ? (curVal ? 1 : 0) : 0,
      rewardCash,
      rewardParts,
      rewardText: `+$${rewardCash} · +${rewardParts} Parts`,
      status: 'active',
    };
  }

  _seedContracts() {
    if (this.contracts.length >= 3) return;
    const picks = [CONTRACT_TEMPLATES[0], CONTRACT_TEMPLATES[1], CONTRACT_TEMPLATES[5]];
    this.contracts = picks.map((tpl) => this._makeContract(tpl, 0));
    this._contractTplCursor = 3;
    this.activeContractId = this.contracts[0]?.id || null;
  }

  pinContract(cid) {
    if (this.contracts.some((c) => c.id === cid)) {
      this.activeContractId = cid;
      return true;
    }
    return false;
  }

  _updateContracts() {
    if (!this.contracts.length) this._seedContracts();
    for (let i = 0; i < this.contracts.length; i++) {
      const c = this.contracts[i];
      const tpl = CONTRACT_TEMPLATES.find((t) => t.id === c.templateId);
      if (!tpl) continue;
      c.current = tpl.metric(this);
      if (tpl.isGoal) {
        c.progress01 = c.current >= c.target ? 1 : 0;
      } else {
        const span = Math.max(1, c.target - c.startVal);
        c.progress01 = Math.max(0, Math.min(1, (c.current - c.startVal) / span));
      }
      if (c.current >= c.target && c.status === 'active') {
        this.cash += c.rewardCash;
        this.res.parts += c.rewardParts;
        this.contractsCompleted++;
        this.contractStreak++;
        this.logEvent(`📋 Contract Complete: ${c.title} (${c.rewardText})!`);
        this._emitMayor('milestone', `Contract complete! ${c.title} earned ${c.rewardCash} dollars and ${c.rewardParts} steel parts.`, `ct_${c.id}`);
        const activeIds = new Set(this.contracts.map((x) => x.templateId));
        let nextTpl = null;
        for (let k = 0; k < CONTRACT_TEMPLATES.length; k++) {
          const cand = CONTRACT_TEMPLATES[(this._contractTplCursor + k) % CONTRACT_TEMPLATES.length];
          if (!activeIds.has(cand.id)) { nextTpl = cand; this._contractTplCursor = (this._contractTplCursor + k + 1) % CONTRACT_TEMPLATES.length; break; }
        }
        nextTpl = nextTpl || tpl;
        const fresh = this._makeContract(nextTpl, Math.floor(this.contractsCompleted / 2));
        this.contracts[i] = fresh;
        if (this.activeContractId === c.id) this.activeContractId = fresh.id;
      }
    }
    if (!this.contracts.some((c) => c.id === this.activeContractId)) {
      this.activeContractId = this.contracts[0]?.id || null;
    }
  }

  _checkOuterIslands() {
    const t = this.terrain;
    for (const isl of OUTER_ISLANDS) {
      if (this.discoveredIslands.includes(isl.id)) continue;
      let reached = false;
      for (let dz = -8; dz <= 8 && !reached; dz++) {
        for (let dx = -8; dx <= 8 && !reached; dx++) {
          const x = isl.x + dx, z = isl.z + dz;
          if (!t.inBounds(x, z)) continue;
          const i = t.idx(x, z);
          if (t.mat[i] === MAT.LANDFILL || t.gravelRoad[i] || t.bldg[i]) reached = true;
        }
      }
      if (reached) {
        this.discoveredIslands.push(isl.id);
        this.cash += isl.grant;
        this.logEvent(`🧭 Discovered ${isl.name}! Awarded +$${isl.grant} Expedition Grant!`);
        this._emitMayor('milestone', `Expedition success! Crews reached ${isl.name} and unlocked a ${isl.grant} dollar grant.`, `isl_${isl.id}`);
      }
    }
  }
}
