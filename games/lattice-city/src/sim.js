// sim.js — Lattice City 3D v1.0 Archipelago Expansion Engine (ExcavationPro)
// Core Loop: Excavate Dirt (with terraced layers & auto-carved Mine Ramp Roads) ->
// Haul Dirt to ANY Island Border you choose to EXPAND YOUR ISLAND MUCH LARGER ->
// Bridge to distant Oil Sands (Fuel), Timber Forest (Housing), Rock Mountain (Roads), and Iron/Coal Islands ->
// Feed & House citizens via Colony Farms & Settlements -> Citizens crew your heavy equipment & city economy!

import { GRID, TILE, MAT, ZONE } from './terrain.js?v=1.0j';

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
    this.lastArcadeEventDay = 0;
    this._eventCursor = 0;
    this.events = [];

    this.fleetStaffRatio = 1.0;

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
      avgWallet: 55, povertyCount: 0, avgMood: 78, avgCrime: 6,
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

    // 1B. Dedicated Industrial Gravel Utility Bypass (keeps heavy yellow Excavators & Dump Trucks OFF city streets!)
    for (let x = cx - 9; x <= cx + 10; x++) t.layGravelRoad(x, cz - 4);
    for (let z = cz - 7; z <= cz + 1; z++) {
      t.layGravelRoad(cx - 7, z);
      t.layGravelRoad(cx + 9, z);
    }

    // 2A. Downtown Civic & Residential Core (around the illuminated city street loop!)
    this.placeBuilding('settlement', cx - 5, cz + 2, true);
    this.placeBuilding('settlement', cx - 2, cz + 2, true);
    this.placeBuilding('market_rec', cx + 1, cz + 2, true);
    this.placeBuilding('police_hq', cx + 4, cz + 2, true);
    this.placeBuilding('fire_depot', cx + 1, cz + 5, true);
    this.placeBuilding('hospital', cx + 4, cz + 5, true);
    this.placeBuilding('farm', cx - 2, cz + 5, true);
    this.placeBuilding('timber_mill', cx - 5, cz + 5, true);

    // 2B. Heavy Industry Belt (connected cleanly to the Gravel Utility Bypass!)
    this.placeBuilding('diesel_gen', cx - 6, cz - 3, true);
    this.placeBuilding('smelter', cx - 3, cz - 3, true);
    this.placeBuilding('depot', cx + 1, cz - 3, true);
    this.placeBuilding('mine_tower', cx - 4, cz - 6, true);

    // Place Harbor Export Dock on the SE coast + connect with Gravel Utility Road!
    let dockRef = null;
    for (let r = 0; r < 24 && !dockRef; r++) {
      for (let dz = -r; dz <= r && !dockRef; dz++) {
        for (let dx = -r; dx <= r && !dockRef; dx++) {
          const bx = cx + 8 + dx, bz = cz + 4 + dz;
          if (t.canBuildFootprint(bx, bz, 2, true)) {
            const res = this.placeBuilding('export_dock', bx, bz, true);
            dockRef = res.building;
          }
        }
      }
    }
    if (dockRef) {
      for (let x = Math.min(cx + 9, dockRef.tx); x <= Math.max(cx + 9, dockRef.tx); x++) t.layGravelRoad(x, cz + 1);
      for (let z = Math.min(cz + 1, dockRef.tz - 1); z <= Math.max(cz + 1, dockRef.tz - 1); z++) t.layGravelRoad(dockRef.tx, z);
    }

    // 3. Starter Rectangular Open-Pit Mines + Shoreline Island Expansion Zone!
    t.setDigRect(cx - 11, cz - 3, cx - 8, cz, 3);      // Valley Dirt & Clay Pit (right on Gravel Bypass!)
    t.setDigRect(cx - 8, cz - 10, cx - 5, cz - 8, 3);  // Iron Ridge Pit
    t.setDigRect(cx + 6, cz - 8, cx + 8, cz - 6, 2);   // Coal & Oil Sands Pit

    let dumpMarked = 0;
    const baseX = dockRef ? dockRef.tx + 2 : cx + 12;
    const baseZ = dockRef ? dockRef.tz : cz + 1;
    for (let r = 0; r <= 12 && dumpMarked < 18; r++) {
      for (let dz = -r; dz <= r && dumpMarked < 18; dz++) {
        for (let dx = 0; dx <= r && dumpMarked < 18; dx++) {
          const x = baseX + dx, z = baseZ + dz;
          if (t.inBounds(x, z) && t.oceanMask[t.idx(x, z)] && t.zone[t.idx(x, z)] === ZONE.NONE) {
            if (t.setDumpZone(x, z)) dumpMarked++;
          }
        }
      }
    }

    // 4A. Starter ExcavationPro Heavy Fleet: Start with 1 of each unit (1 Excavator, 1 Dump Truck, 1 Bulldozer)!
    //     Grow your colony economy, smelt Steel Parts, and buy additional heavy units in the Fleet Tab to scale up!
    this.spawnVehicle('excavator', cx - 8, cz - 1);
    this.spawnVehicle('dumptruck', cx - 5, cz - 4);
    this.spawnVehicle('bulldozer', cx + 5, cz - 4);

    // 4B. Spawn City Commuter Traffic on Downtown Paved Streets (Police/Fire/Ambulance auto-spawned above!)
    this.spawnVehicle('city_car', cx - 4, cz + 1);
    this.spawnVehicle('city_car', cx + 3, cz + 7);
    this.spawnVehicle('city_car', cx, cz + 4);

    // 5. Seed initial 46 citizens, map every Home/Job/Rec slot FIRST, then spawn living citizen-linked walkers & commuters!
    this._syncCitizens(46);
    this.runDayTick(false); // Populate initial stats & Home/Job/Rec mappings cleanly without advancing Day 1 -> Day 2!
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
      id, type: typeId, tx, tz, size: def.size, y: padH,
      workers: [], residents: [], visitors: [],
      balance: 600, daysNeg: 0, status: 'operating',
    };
    this.buildings.push(b);
    // Auto-dispatch Police Cruiser, Fire Truck, or Ambulance when placing Police HQ / Fire Depot / Hospital!
    if (def.spawns) {
      const roadTile = this._nearestRoadTile(tx, tz, 5);
      const sx = roadTile ? roadTile.x : Math.max(1, tx);
      const sz = roadTile ? roadTile.z : Math.max(1, tz - 1);
      this.spawnVehicle(def.spawns, sx, sz, b.id);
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
    const depot = this.buildings.find((b) => b.type === 'depot') || this.buildings[0];
    const sx = depot ? depot.tx + 2 : (GRID >> 1);
    const sz = depot ? depot.tz + 2 : (GRID >> 1);
    this.cash -= cat.cash;
    this.res.parts -= cat.parts;
    const v = this.spawnVehicle(kind, sx, sz);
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
    const kNum = cat ? (this.kindSeq[kind] = (this.kindSeq[kind] || 1) + 1) - 1 : this.vehSeq;
    const v = {
      id: this.vehSeq++,
      kind,
      callsign: cat ? `${cat.prefix}-${String(kNum).padStart(2, '0')}` : `UNIT-${this.vehSeq - 1}`,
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
  _syncCommuterVehicles() {
    const t = this.terrain;
    const settlements = this.buildings.filter((b) => b.type === 'settlement');
    const roads = [];
    for (let z = 1; z < GRID - 1; z++) {
      for (let x = 1; x < GRID - 1; x++) {
        if (t.road[z * GRID + x]) roads.push({ x, z });
      }
    }
    if (!roads.length) return;
    const want = Math.min(18, Math.max(2, Math.floor(this.citizens.length / 11)));
    const cars = this.vehicles.filter((v) => v.kind === 'city_car');
    if (cars.length < want) {
      for (let k = cars.length; k < want; k++) {
        const home = settlements.length ? settlements[k % settlements.length] : null;
        const rTile = home ? this._roadNearBuilding(home, 8) : null;
        const pick = rTile || roads[(k * 5) % roads.length];
        this.spawnVehicle('city_car', pick.x, pick.z, home ? home.id : 0);
      }
    } else if (cars.length > want) {
      let drop = cars.length - want;
      for (let i = this.vehicles.length - 1; i >= 0 && drop > 0; i--) {
        if (this.vehicles[i].kind === 'city_car') {
          this.vehicles.splice(i, 1);
          drop--;
        }
      }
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

    // Equipment speed scales with Diesel supply, Citizen Crew Staffing, AND any Master Mechanics arcade buff!
    const fuelFactor = this.res.diesel > 1 ? 1.0 : 0.16;
    const crewFactor = 0.35 + 0.65 * this.fleetStaffRatio;
    const effDt = sdt * fuelFactor * crewFactor * this.getFleetSpeedBuffMult();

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

    // Determine how many commuter cars are actively driving vs parked indoors at settlements for this hour!
    const totalCars = this.vehicles.filter((v) => v.kind === 'city_car');
    const maxDrivingCars = Math.max(1, Math.round(totalCars.length * pulse.carFrac));
    let carIdx = 0;

    let yieldingCnt = 0;
    let activeCars = 0;
    const t = this.terrain;

    for (const v of this.vehicles) {
      if (v.kind === 'city_car') {
        const wantDrive = carIdx < maxDrivingCars;
        carIdx++;
        // Park cleanly once current trip finishes during quiet night / off-shift hours!
        if (!wantDrive && (v.state === 'idle' || v.dwellTimer > 0)) {
          v.parked = true;
          v.curSpeed = 0;
          continue;
        }
        v.parked = false;
      } else {
        v.parked = false;
      }

      if (v.resting) {
        v.curSpeed = Math.max(0, (v.curSpeed || 0) - sdt * 8);
        v.boomPitch *= 0.9;
        v.bedTilt *= 0.9;
        v.rx = v.x; v.rz = v.z;
        continue;
      }

      if (v.isCity) {
        activeCars++;
        this._stepCityVehicle(v, sdt, cityRoads);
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
      if (t.inBounds(ct.x, ct.z)) {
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

  // Forward Same-Lane + Zebra Crosswalk Yielding: vehicles brake smoothly for cars ahead & crossing pedestrians!
  _yieldFactor(v) {
    const fwdX = Math.sin(v.yaw), fwdZ = Math.cos(v.yaw);
    let minFactor = 1.0;
    for (const o of this.vehicles) {
      if (o === v || o.parked) continue;
      const dx = o.x - v.x, dz = o.z - v.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 42.0 || d2 < 0.001) continue;
      if (v.isCity !== o.isCity && d2 > 14.0) continue;
      const d = Math.sqrt(d2);
      const ahead = (dx * fwdX + dz * fwdZ) / d;
      if (ahead < 0.62) continue;
      const lateral = Math.abs(dx * fwdZ - dz * fwdX);
      if (lateral > 1.48) continue;
      // Ignore oncoming vehicles travelling cleanly in the opposite lane
      const dirDot = fwdX * Math.sin(o.yaw) + fwdZ * Math.cos(o.yaw);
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

    // Gentle speed modulation around corners, approach to stops, and polite yielding in queues
    const yFactor = this._yieldFactor(v);
    if (yFactor < 0.25) {
      v.waitTimer = (v.waitTimer || 0) + dt;
    } else {
      v.waitTimer = Math.max(0, (v.waitTimer || 0) - dt * 2);
    }
    // Brief deadlock relief only if stuck > 2.6s behind a permanently stopped vehicle
    const effYield = v.waitTimer > 2.6 ? Math.max(0.45, yFactor) : yFactor;
    const angleSlow = Math.max(0.55, 1.0 - Math.abs(diff) * 0.35);
    const cornerSlow = isCorner ? 0.74 : 1.0;
    const stopSlow = (isFinal && dist < 2.2) ? Math.max(0.35, dist / 2.2) : 1.0;
    const desired = targetSpeed * cornerSlow * angleSlow * stopSlow * effYield;

    // Smooth acceleration & braking (no instant jump-start or freeze!)
    const cur = v.curSpeed || 0;
    const rate = desired > cur ? 4.2 : 8.5;
    v.curSpeed = cur + Math.max(-rate * dt, Math.min(rate * dt, desired - cur));

    const step = Math.min(dist, Math.max(0, v.curSpeed) * dt);
    if (step > 0.0001) {
      v.x += (dx / dist) * step;
      v.z += (dz / dist) * step;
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
    if (!b) return null;
    const t = this.terrain;
    const cx = b.tx + (b.size > 1 ? 1 : 0);
    const cz = b.tz + (b.size > 1 ? 1 : 0);
    let best = null, bestD = 1e9;
    for (let dz = -maxR; dz <= maxR; dz++) {
      for (let dx = -maxR; dx <= maxR; dx++) {
        const x = cx + dx, z = cz + dz;
        if (!t.inBounds(x, z) || !t.road[t.idx(x, z)]) continue;
        const d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = { x, z }; }
      }
    }
    return best;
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
        if (ni !== goalI && (t.bldg[ni] || t.oceanMask[ni])) continue;

        let stepCost;
        if (mode === 'city') {
          // City & emergency vehicles stay strictly on illuminated Paved City Streets!
          stepCost = t.road[ni] ? 0.8 : (t.gravelRoad[ni] ? 6.5 : 22.0);
        } else {
          // Heavy Yellow Mining Equipment strongly prefers Gravel Utility Roads & Mine Ramps, staying OFF city streets!
          stepCost = t.gravelRoad[ni] ? 0.85 : (t.mineRoad[ni] ? 1.0 : (t.road[ni] ? 4.8 : 3.2));
        }
        const dh = Math.abs(t.height[ni] - curH);
        if (dh > 0.9) stepCost += dh * 9.0;
        const nd = curD + stepCost;
        if (nd < dist[ni]) {
          dist[ni] = nd;
          prev[ni] = cur;
          push(ni, nd);
        }
      }
    }

    if (prev[goalI] === -1) return [{ x: gx, z: gz }];
    const out = [];
    let c = goalI;
    let guard = 0;
    while (c !== -1 && c !== startI && guard < 240) {
      out.push({ x: c % GRID, z: (c / GRID) | 0 });
      c = prev[c];
      guard++;
    }
    out.reverse();
    return out.length ? out : [{ x: gx, z: gz }];
  }

  _setVehicleGoal(v, gx, gz) {
    v.targetTx = gx;
    v.targetTz = gz;
    const cur = this.terrain.worldToTile(v.x, v.z);
    const mode = v.isCity ? 'city' : 'heavy';
    let tilePath = null;
    if (v.isCity && this.terrain.inBounds(cur.x, cur.z) && this.terrain.road[this.terrain.idx(cur.x, cur.z)]
      && this.terrain.inBounds(gx, gz) && this.terrain.road[this.terrain.idx(gx, gz)]) {
      tilePath = this._findDirectionalRoadPath(cur.x, cur.z, v.yaw, gx, gz);
    }
    if (!tilePath || !tilePath.length) {
      tilePath = [{ x: cur.x, z: cur.z }, ...this._findHaulPath(cur.x, cur.z, gx, gz, mode)];
    }
    v.path = tilePath;
    const laneOff = v.isCity ? 0.96 : (v.kind === 'dumptruck' ? 0.88 : 0.0);
    v.smoothPath = this._buildSmoothWaypoints(tilePath, mode, laneOff);
    // Skip redundant point right under the vehicle's wheels
    while (v.smoothPath.length > 1 && Math.hypot(v.smoothPath[0].x - v.x, v.smoothPath[0].z - v.z) < 1.0) {
      v.smoothPath.shift();
    }
  }

  _followPath(v, speed, dt) {
    const t = this.terrain;
    if (!v.smoothPath || !v.smoothPath.length) {
      const w = t.tileToWorld(v.targetTx, v.targetTz);
      return this._moveToward(v, w.x, w.z, speed, dt, false, true);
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

  // City Emergency & Population-Linked Commuter Traffic AI
  _stepCityVehicle(v, dt, cityRoads) {
    if (!cityRoads.length) return;
    if (v.dwellTimer > 0) {
      v.dwellTimer -= dt;
      v.curSpeed = Math.max(0, (v.curSpeed || 0) - dt * 8.0);
      return;
    }
    if (v.state === 'idle' || !v.smoothPath || !v.smoothPath.length) {
      const hrs = this.getTimeHours();
      let destBldg = null;
      let goalTile = null;

      if (v.kind === 'police_car') {
        // Patrol high-crime roads or loop downtown avenues & Police HQ
        let hottest = null, maxC = -1;
        for (let k = 0; k < 8; k++) {
          const r = cityRoads[(v.id * 11 + this.day * 5 + Math.floor(Math.random() * cityRoads.length)) % cityRoads.length];
          const c = this.crimeField[r.z * GRID + r.x] || 0;
          if (c > maxC) { maxC = c; hottest = r; }
        }
        goalTile = hottest || cityRoads[0];
        v.destName = maxC > 12 ? 'Crime Patrol' : 'Downtown Patrol';
      } else if (v.kind === 'fire_truck') {
        const ind = this.buildings.filter((b) => b.type === 'smelter' || b.type === 'diesel_gen' || b.type === 'fire_depot' || b.type === 'timber_mill');
        destBldg = ind.length ? ind[(v.id + Math.floor(Math.random() * ind.length)) % ind.length] : null;
        v.destName = destBldg ? BUILDINGS[destBldg.type].name : 'Industrial Patrol';
      } else if (v.kind === 'ambulance') {
        const med = this.buildings.filter((b) => b.type === 'hospital' || b.type === 'settlement' || b.type === 'market_rec');
        destBldg = med.length ? med[(v.id + Math.floor(Math.random() * med.length)) % med.length] : null;
        v.destName = destBldg ? BUILDINGS[destBldg.type].name : 'Medical Response';
      } else {
        // Real Commuter Car: alternates Home (Settlement) -> Workplace -> Market/Rec -> Home based on time of day!
        const homes = this.buildings.filter((b) => b.type === 'settlement');
        const works = this.buildings.filter((b) => BUILDINGS[b.type]?.jobs > 0);
        const recs = this.buildings.filter((b) => b.type === 'market_rec');
        const phase = v.tripKind === 'to_work' ? 'to_rec'
          : (v.tripKind === 'to_rec' ? 'to_home' : (hrs >= 6 && hrs < 15 ? 'to_work' : (hrs < 21 ? 'to_rec' : 'to_home')));
        v.tripKind = phase;
        const pool = phase === 'to_work' ? (works.length ? works : homes)
          : (phase === 'to_rec' ? (recs.length ? recs : homes) : (homes.length ? homes : cityRoads));
        if (pool.length && pool[0].tx !== undefined && pool[0].size !== undefined) {
          destBldg = pool[(v.id + Math.floor(Math.random() * pool.length)) % pool.length];
          v.destName = BUILDINGS[destBldg.type].name;
        }
      }

      if (destBldg) goalTile = this._roadNearBuilding(destBldg, 9);
      const curT = this.terrain.worldToTile(v.x, v.z);
      if (!goalTile || (Math.abs(goalTile.x - curT.x) + Math.abs(goalTile.z - curT.z)) < 4) {
        // Ensure destination is far enough away so vehicles cruise smoothly around blocks instead of stopping 1 tile away!
        const far = cityRoads.filter((r) => (Math.abs(r.x - curT.x) + Math.abs(r.z - curT.z)) >= 4);
        const pool = far.length ? far : cityRoads;
        goalTile = pool[(v.id * 7 + Math.floor(Math.random() * pool.length)) % pool.length];
      }

      this._setVehicleGoal(v, goalTile.x, goalTile.z);
      v.state = 'patrol';
      return;
    }
    if (this._followPath(v, v.speed, dt)) {
      v.state = 'idle';
      // Pause peacefully at destination (longer at night for calm nocturnal streets)
      const hrs = this.getTimeHours();
      const nightRest = (hrs >= 22 || hrs < 5.5) ? 4.2 : 1.4;
      v.dwellTimer = nightRest + (v.id % 3) * 0.7;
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
    const want = Math.min(72, Math.max(14, Math.round(this.citizens.length * 0.65)));
    const existingByCid = new Map();
    for (const p of this.walkers) existingByCid.set(p.citizenId, p);

    const next = [];
    for (let idx = 0; idx < want; idx++) {
      const c = this.citizens.length ? this.citizens[idx % this.citizens.length] : null;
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

    // Count currently outside walkers so we smoothly step citizens indoors/outdoors at doors (never popping mid-crosswalk!)
    let curOutside = 0;
    for (const p of this.walkers) if (!p.indoors) curOutside++;

    let outCount = 0;
    for (let idx = 0; idx < this.walkers.length; idx++) {
      const p = this.walkers[idx];
      const c = citMap.get(p.citizenId);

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
      p.onCrosswalk = !!wp.cross;
      const dx = wp.x - p.x, dz = wp.z - p.z;
      const dist = Math.hypot(dx, dz);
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

        const tgtSpd = p.onCrosswalk ? p.speed * 1.25 : p.speed;
        p.curSpeed = Math.min(tgtSpd, p.curSpeed + dt * 4.0);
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
      this._setVehicleGoal(v, pick.x, pick.z);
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
        const res = t.excavateTile(v.targetTx, v.targetTz, 0.34);
        if (res) {
          v.loadsMoved = (v.loadsMoved || 0) + res.units;
          this.res[res.type] = (this.res[res.type] || 0) + res.units;
          this.res.diesel = Math.max(0, this.res.diesel - 0.14);
          this.daily.dieselUsed += 0.14;
          const lblMap = { dirt: 'DIRT', rock: 'ROCK', iron: 'IRON', coal: 'COAL', oilSands: 'OIL' };
          v.taskText = `Digging ${lblMap[res.type] || 'DIRT'} (-${res.depth.toFixed(1)}m)`;
          if (onFx) onFx(w.x, t.heightAtWorld(w.x, w.z) + 0.55, w.z, res.type, `+${res.units} ${lblMap[res.type] || 'DIRT'}`);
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
          this._setVehicleGoal(v, pick.x, pick.z);
          v.state = 'to_dig';
          v.taskText = `En Route to Load @(${pick.x}, ${pick.z})`;
        } else {
          v.taskText = 'Waiting for Active Mine Pit';
        }
      } else {
        if (v.cargoType === 'oilSands' && refineries.length) {
          const rf = refineries[v.id % refineries.length];
          this._setVehicleGoal(v, rf.tx + 1, rf.tz + 2);
          v.state = 'to_smelter';
          v.taskText = `Hauling ${v.cargoQty} OIL → Refinery`;
        } else if ((v.cargoType === 'iron' || v.cargoType === 'coal') && smelters.length) {
          const sm = smelters[v.id % smelters.length];
          this._setVehicleGoal(v, sm.tx + 1, sm.tz + 2);
          v.state = 'to_smelter';
          v.taskText = `Hauling ${v.cargoQty} ${v.cargoType.toUpperCase()} → Smelter`;
        } else if ((allowedDump.length ? allowedDump : dumpTiles).length) {
          const dPool = allowedDump.length ? allowedDump : dumpTiles;
          const dp = t.pickShorelineDumpTile(dPool, v.x, v.z);
          this._setVehicleGoal(v, dp.x, dp.z);
          v.state = 'to_dump';
          v.taskText = `Hauling ${v.cargoQty} DIRT → Shore (${dp.x}, ${dp.z})`;
        } else {
          const dep = this.buildings.find((b) => b.type === 'depot');
          if (dep) {
            this._setVehicleGoal(v, dep.tx + 1, dep.tz + 2);
            v.state = 'to_smelter';
            v.taskText = `Delivering ${v.cargoQty} → Depot`;
          } else {
            v.cargoQty = 0; v.cargoType = null;
          }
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
        v.cargoQty = 14;
        this.res.diesel = Math.max(0, this.res.diesel - 0.10);
        this.daily.dieselUsed += 0.10;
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
      v.workTimer += dt;
      v.bedTilt = Math.min(0.75, v.workTimer * 0.9);
      if (v.workTimer >= 1.95) {
        const res = t.dumpTile(v.targetTx, v.targetTz, 0.85);
        if (res && onFx) {
          onFx(w.x, Math.max(0.25, res.newH), w.z, res.reclaimed ? 'splash' : 'dirt', res.reclaimed ? '+1 LAND!' : `+${v.cargoQty || 14} FILL`);
        }
        if (res && res.reclaimed) {
          this.logEvent(`Expanded island shoreline at (${v.targetTx}, ${v.targetTz})!`);
          const rec = t.stats.landReclaimed;
          if (this.landMilestoneIdx < LAND_MILESTONES.length && rec >= LAND_MILESTONES[this.landMilestoneIdx]) {
            const mVal = LAND_MILESTONES[this.landMilestoneIdx++];
            this._emitMayor('milestone', `Earthworks milestone! ExcavationPro crews have expanded the island by ${mVal} new coastal tiles.`, `land_${mVal}`);
          }
        }
        v.loadsMoved = (v.loadsMoved || 0) + (v.cargoQty || 14);
        v.cargoQty = 0; v.cargoType = null;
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
      const target = allowedDump.length ? t.pickShorelineDumpTile(allowedDump, v.x, v.z)
        : (allowedDig.length ? allowedDig[(v.id + this.day) % allowedDig.length] : null);
      if (target) {
        this._setVehicleGoal(v, target.x, target.z);
        v.state = 'to_dump';
        v.taskText = `Grading Sector (${target.x}, ${target.z})`;
      } else {
        v.taskText = v.assignedArea ? 'Assigned Sector Graded' : 'Waiting for Earthworks';
      }
      return;
    }
    const w = t.tileToWorld(v.targetTx, v.targetTz);
    if (this._followPath(v, v.speed, dt)) {
      const i = t.idx(v.targetTx, v.targetTz);
      if (t.zone[i] === ZONE.DUMP) {
        t.dumpTile(v.targetTx, v.targetTz, 0.45);
        v.loadsMoved = (v.loadsMoved || 0) + 6;
      } else if (t.zone[i] === ZONE.DIG) {
        t.excavateTile(v.targetTx, v.targetTz, 0.25);
        v.loadsMoved = (v.loadsMoved || 0) + 4;
      }
      if (onFx) onFx(w.x, Math.max(0.3, t.heightAtWorld(w.x, w.z) + 0.3), w.z, 'dirt');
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
    this.daily.fleetUpkeep = fleetSum.dailyCost;

    for (const b of this.buildings) {
      const def = BUILDINGS[b.type];
      b.residents = [];
      b.workers = [];
      b.visitors = [];
      this.daily.upkeep += def.upkeep || 0;
      if (def.powerGen) powerGen += def.powerGen;
      if (def.powerDraw) powerUse += def.powerDraw;
      if (def.housing) { housingCap += def.housing; homes.push({ b, cap: def.housing }); }
      if (def.jobs) { jobsCap += def.jobs; workplaces.push({ b, cap: def.jobs, def }); }
      if (def.recCap) { recCap += def.recCap; recVenues.push({ b, cap: def.recCap }); }
      if (def.crimeRadius) policeList.push({ b, rad: def.crimeRadius });
    }
    this.daily.upkeep += this.daily.fleetUpkeep;
    this.res.powerCap = powerGen;
    this.res.powerUse = powerUse;
    const powerFactor = powerUse > 0 ? Math.min(1, powerGen / powerUse) : 1;

    // 2. Map EVERY Citizen explicitly to: Home + Job (Fleet or Facility) + Recreation!
    for (const c of this.citizens) {
      const h = homes.find((x) => x.b.residents.length < x.cap);
      if (h) { c.homeId = h.b.id; h.b.residents.push(c.id); c.daysHomeless = 0; }
      else { c.homeId = null; c.daysHomeless++; }

      let w = null, bestRatio = 2.0;
      for (const cand of workplaces) {
        if (cand.b.workers.length < cand.cap) {
          const ratio = cand.b.workers.length / cand.cap;
          if (ratio < bestRatio) { bestRatio = ratio; w = cand; }
        }
      }
      if (w) { c.jobId = w.b.id; w.b.workers.push(c.id); c.daysUnemployed = 0; }
      else { c.jobId = null; c.daysUnemployed++; }

      const rv = recVenues.find((x) => x.b.visitors.length < x.cap);
      if (rv) { c.recId = rv.b.id; rv.b.visitors.push(c.id); }
      else { c.recId = null; }
    }

    const fleetCrew = fleetSlot.b.workers.length;
    this.fleetStaffRatio = fleetCrewCap > 0 ? Math.min(1, fleetCrew / fleetCrewCap) : 1;

    // 3. Industrial & Resource Supply Chain (Oil Sands -> Diesel, Forests -> Timber, Farms -> Food, Iron+Coal -> Parts, Export Dock)
    for (const b of this.buildings) {
      const def = BUILDINGS[b.type];
      const staffRatio = def.jobs ? Math.min(1, b.workers.length / Math.max(1, def.jobs)) : 1;
      const eff = staffRatio * powerFactor;

      if (b.type === 'diesel_gen' && eff > 0.1) {
        // Refine mined Oil Sands into abundant Diesel Fuel (plus small base refinery trickle)
        const oilUsed = Math.min(this.res.oilSands, Math.max(2, Math.round(6 * eff)));
        this.res.oilSands -= oilUsed;
        const fuel = Math.round((oilUsed * 5.2 + 12) * eff);
        this.res.diesel = Math.min(800, this.res.diesel + fuel);
        this.daily.dieselMade += fuel;
      }
      if (b.type === 'timber_mill' && eff > 0.1) {
        // Bonus output if near forest tiles (encourages bridging to Timber Forest Island!)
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
      }
      if (b.type === 'farm' && eff > 0.1) {
        const grown = Math.round((def.foodGen || 46) * eff);
        this.res.food = Math.min(900, this.res.food + grown);
        this.daily.foodMade += grown;
      }
      if (b.type === 'smelter' && eff > 0.1) {
        const batches = Math.min(Math.floor(this.res.iron / 3), Math.floor(this.res.coal / 2), Math.max(1, Math.round(4 * eff)));
        if (batches > 0) {
          this.res.iron -= batches * 3;
          this.res.coal -= batches * 2;
          const made = batches * 4;
          this.res.parts += made;
          this.daily.partsMade += made;
          b.balance += made * 16;
        }
      }
      if (b.type === 'export_dock' && eff > 0.1) {
        const surplusParts = Math.max(0, this.res.parts - 14);
        const shipParts = Math.min(surplusParts, Math.round(8 * eff));
        const rev = shipParts * 42 * Math.max(0.4, 1.15 - taxFrac * 2.2) + Math.round(85 * eff);
        this.res.parts -= shipParts;
        this.daily.exportRev += rev;
        this.cash += rev;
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
    for (const c of this.citizens) {
      if (c.jobId !== null) {
        const wage = 16;
        c.money += wage;
        this.daily.wages += wage;
      }
      if (c.homeId && c.money > 0) {
        const rent = Math.min(c.money, 6);
        c.money -= rent;
        this.daily.tax += rent * (taxFrac * 3.0);
      }
      if (c.money > 22 && markets.length) {
        const spend = Math.min(18, (c.money - 20) * 0.42);
        c.money -= spend;
        this.daily.retail += spend;
        const mkt = markets[c.id % markets.length];
        mkt.balance += spend;
        this.daily.tax += spend * (taxFrac * 2.4);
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

    // 5. Crime Field (Unemployment + Homelessness + No Rec + Poverty + Food Shortage - Police)
    const pop = Math.max(1, this.citizens.length);
    const housed = this.citizens.filter((c) => c.homeId !== null).length;
    const homeless = this.citizens.length - housed;
    const employed = this.citizens.filter((c) => c.jobId !== null).length;
    const unemployed = this.citizens.length - employed;
    const recMapped = this.citizens.filter((c) => c.recId !== null).length;
    const povertyCount = this.citizens.filter((c) => c.money < 15).length;

    const baseCrime = 4
      + (unemployed / pop) * 48
      + (homeless / pop) * 42
      + ((this.citizens.length - recMapped) / pop) * 18
      + (povertyCount / pop) * 24
      + (1 - foodSecurity) * 26
      + (this.taxRate > 12 ? (this.taxRate - 12) * 2.5 : 0);

    let crimeSum = 0, crimeCnt = 0;
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const i = z * GRID + x;
        let pol = 0;
        for (const p of policeList) {
          const d = Math.hypot(x - p.b.tx, z - p.b.tz);
          if (d <= p.rad) pol += 32 * (1 - d / (p.rad + 4));
        }
        const cv = Math.max(0, Math.min(100, Math.round(baseCrime - pol)));
        this.crimeField[i] = cv;
        if (this.terrain.bldg[i]) { crimeSum += cv; crimeCnt++; }
      }
    }
    const avgCrime = crimeCnt ? crimeSum / crimeCnt : Math.max(0, Math.min(100, baseCrime));

    // Hospital & Fire Depot health/safety mood boost!
    const hasHospital = this.buildings.some((b) => b.type === 'hospital');
    const hasFire = this.buildings.some((b) => b.type === 'fire_depot');
    const civicMood = (hasHospital ? 6 : 0) + (hasFire ? 4 : 0);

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
    this._syncCommuterVehicles();
    this._syncWalkers();

    // 7. Settle City Treasury
    const net = this.daily.tax + this.daily.exportRev - this.daily.upkeep;
    this.daily.netCash = net;
    this.cash += this.daily.tax - this.daily.upkeep;

    this.summary = {
      pop: this.citizens.length,
      housed, homeless, housingCap,
      employed, unemployed, jobsCap,
      employmentRate: this.citizens.length ? +(employed / this.citizens.length).toFixed(3) : 1,
      fleetCrew, fleetCrewCap,
      recMapped, recUnderserved: Math.max(0, this.citizens.length - recMapped), recCap,
      recRate: this.citizens.length ? +(recMapped / this.citizens.length).toFixed(3) : 1,
      foodSecurity: +foodSecurity.toFixed(2),
      avgWallet: +avgWallet.toFixed(1),
      povertyCount,
      avgMood: +avgMood.toFixed(1),
      avgCrime: +avgCrime.toFixed(1),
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
    };
  }
}
