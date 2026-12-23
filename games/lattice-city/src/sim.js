// sim.js — Lattice City 3D v1.0 Archipelago Expansion Engine (ExcavationPro)
// Core Loop: Excavate Dirt (with terraced layers & auto-carved Mine Ramp Roads) ->
// Haul Dirt to ANY Island Border you choose to EXPAND YOUR ISLAND MUCH LARGER ->
// Bridge to distant Oil Sands (Fuel), Timber Forest (Housing), Rock Mountain (Roads), and Iron/Coal Islands ->
// Feed & House citizens via Colony Farms & Settlements -> Citizens crew your heavy equipment & city economy!

import { GRID, TILE, MAT, ZONE } from './terrain.js?v=1.0e';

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
    this.simSpeed = 1;          // 0=pause, 1 (relaxed 2min/day), 2 (1min/day), 4 (30s/day)
    this.dayLengthSec = 120.0;  // 1 full 24h Day/Night cycle = 120 real seconds at 1x!
    this.dayTimer = (8.5 / 24) * this.dayLengthSec; // Always begin at cheerful 08:30 AM morning!
    this.taxRate = 7;

    this.cash = 15000;
    this.res = {
      dirt: 40,
      rock: 38,
      oilSands: 34,
      iron: 32,
      coal: 30,
      timber: 48,
      food: 95,
      parts: 72,
      diesel: 140,
      powerCap: 55,
      powerUse: 0,
    };

    this.buildings = [];
    this.bldgSeq = 1;
    this.vehicles = [];
    this.vehSeq = 1;
    this.walkers = []; // Living 3D sidewalk pedestrians walking through the city!
    this.citizens = [];
    this.citSeq = 1;
    this.crimeField = new Float32Array(GRID * GRID);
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

    // 4A. Spawn ExcavationPro Heavy Iron Fleet (routed on Gravel Utility Roads & Mine Ramps!)
    this.spawnVehicle('excavator', cx - 8, cz - 1);
    this.spawnVehicle('excavator', cx - 6, cz - 8);
    this.spawnVehicle('excavator', cx + 6, cz - 6);
    this.spawnVehicle('dumptruck', cx - 7, cz - 4);
    this.spawnVehicle('dumptruck', cx - 2, cz - 4);
    this.spawnVehicle('dumptruck', cx + 3, cz - 4);
    this.spawnVehicle('dumptruck', cx + 8, cz - 4);
    this.spawnVehicle('bulldozer', cx + 5, cz - 4);

    // 4B. Spawn City Commuter Traffic on Downtown Paved Streets (Police/Fire/Ambulance auto-spawned above!)
    this.spawnVehicle('city_car', cx - 4, cz + 1);
    this.spawnVehicle('city_car', cx + 3, cz + 7);
    this.spawnVehicle('city_car', cx, cz + 4);

    // 5. Seed initial 46 citizens + spawn living 3D sidewalk walkers!
    this._syncCitizens(46);
    this._syncWalkers();
    this.runDayTick(false); // Populate initial stats cleanly without advancing Day 1 -> Day 2!
    this.logEvent('Archipelago Colony online — Downtown traffic & emergency services active; heavy iron on Gravel Utility Roads!');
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
    const costs = {
      excavator: { cash: 650, parts: 10 },
      dumptruck: { cash: 480, parts: 8 },
      bulldozer: { cash: 550, parts: 9 },
    }[kind];
    if (!costs) return { ok: false, reason: 'Unknown vehicle' };
    if (this.cash < costs.cash) return { ok: false, reason: `Need $${costs.cash}` };
    if (this.res.parts < costs.parts) return { ok: false, reason: `Need ${costs.parts} Parts` };
    const depot = this.buildings.find((b) => b.type === 'depot') || this.buildings[0];
    const sx = depot ? depot.tx + 2 : (GRID >> 1);
    const sz = depot ? depot.tz + 2 : (GRID >> 1);
    this.cash -= costs.cash;
    this.res.parts -= costs.parts;
    const v = this.spawnVehicle(kind, sx, sz);
    this.logEvent(`Commissioned ExcavationPro ${kind.toUpperCase()} #${v.id} (+3 operator jobs)`);
    return { ok: true, vehicle: v };
  }

  spawnVehicle(kind, tx, tz, homeBldgId = 0) {
    const w = this.terrain.tileToWorld(tx, tz);
    const isCity = kind === 'police_car' || kind === 'fire_truck' || kind === 'ambulance' || kind === 'city_car';
    const spdMap = {
      police_car: 9.8,
      ambulance: 9.6,
      fire_truck: 9.0,
      city_car: 8.6,
      dumptruck: 8.4,
      bulldozer: 5.8,
      excavator: 5.0,
    };
    const v = {
      id: this.vehSeq++,
      kind,
      isCity,
      homeBldgId,
      x: w.x,
      z: w.z,
      rx: w.x, // right-hand lane rendered X
      rz: w.z, // right-hand lane rendered Z
      yaw: 0,
      houseYaw: 0,
      boomPitch: 0,
      bedTilt: 0,
      state: 'idle',
      targetTx: tx,
      targetTz: tz,
      path: [],
      cargoType: null,
      cargoQty: 0,
      workTimer: 0,
      waitTimer: 0,
      speed: spdMap[kind] || 9.0,
    };
    this.vehicles.push(v);
    return v;
  }

  getTimeHours() {
    return (this.dayTimer / this.dayLengthSec) * 24.0;
  }

  // ---- Real-Time 3D Vehicle Kinematics & Island Expansion Loop ------------
  stepRealtime(dt, onFx) {
    const spd = this.simSpeed;
    if (spd <= 0) return;
    const sdt = dt * spd;

    // Synced 24-hour Day/Night clock: 1 full 24h cycle = 120s at 1x -> Day increments cleanly at midnight 00:00!
    this.dayTimer += sdt;
    while (this.dayTimer >= this.dayLengthSec) {
      this.dayTimer -= this.dayLengthSec;
      this.runDayTick(true);
    }

    // Equipment speed scales with BOTH Diesel supply AND Citizen Operator Crew Staffing!
    // More workers -> more equipment moving dirt -> faster island expansion!
    const fuelFactor = this.res.diesel > 1 ? 1.0 : 0.16;
    const crewFactor = 0.35 + 0.65 * this.fleetStaffRatio;
    const effDt = sdt * fuelFactor * crewFactor;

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

    for (const v of this.vehicles) {
      if (v.isCity) {
        this._stepCityVehicle(v, sdt, cityRoads);
      } else if (v.kind === 'excavator') {
        this._stepExcavator(v, effDt, digTiles, onFx);
      } else if (v.kind === 'dumptruck') {
        this._stepDumpTruck(v, effDt, digTiles, dumpTiles, smelters, refineries, onFx);
      } else if (v.kind === 'bulldozer') {
        this._stepBulldozer(v, effDt, digTiles, dumpTiles, onFx);
      }
      // Update clean right-hand lane position so oncoming vehicles pass door-to-door with ZERO clipping!
      const laneOff = v.isCity ? 0.96 : (v.kind === 'dumptruck' ? 0.88 : 0.0);
      const curT = this.terrain.worldToTile(v.x, v.z);
      const onRoad = this.terrain.inBounds(curT.x, curT.z) && (
        this.terrain.road[this.terrain.idx(curT.x, curT.z)] || this.terrain.gravelRoad[this.terrain.idx(curT.x, curT.z)]
      );
      const effOff = onRoad ? laneOff : 0;
      const rightX = Math.cos(v.yaw) * effOff;
      const rightZ = -Math.sin(v.yaw) * effOff;
      v.rx = v.x + rightX;
      v.rz = v.z + rightZ;
    }

    // Step living 3D sidewalk pedestrians!
    this._stepWalkers(sdt, cityRoads);
  }

  // Forward Same-Lane Yielding: prevents vehicles from driving over or clipping through each other!
  _shouldYield(v) {
    const fwdX = Math.sin(v.yaw), fwdZ = Math.cos(v.yaw);
    for (const o of this.vehicles) {
      if (o === v) continue;
      // Ignore off-road parked excavators when comparing against city cars
      if (v.isCity !== o.isCity && Math.hypot(o.rx - v.rx, o.rz - v.rz) > 3.2) continue;
      const dx = o.rx - v.rx, dz = o.rz - v.rz;
      const d2 = dx * dx + dz * dz;
      if (d2 > 22.0 || d2 < 0.01) continue;
      const d = Math.sqrt(d2);
      const ahead = (dx * fwdX + dz * fwdZ) / d;
      if (ahead < 0.68) continue;
      const lateral = Math.abs(dx * fwdZ - dz * fwdX);
      if (lateral < 1.55 && d < 4.4) return true;
    }
    return false;
  }

  _moveToward(v, wx, wz, speed, dt) {
    const dx = wx - v.x, dz = wz - v.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.42) return true;
    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - v.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    v.yaw += diff * Math.min(1, dt * 7.5);
    // Smooth traffic yielding so vehicles queue politely instead of driving through each other!
    if (this._shouldYield(v)) {
      v.waitTimer = (v.waitTimer || 0) + dt;
      if (v.waitTimer < 1.8) return false; // brief timeout prevents permanent gridlock
    } else {
      v.waitTimer = 0;
    }
    const step = Math.min(dist, speed * dt);
    v.x += (dx / dist) * step;
    v.z += (dz / dist) * step;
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
    v.path = this._findHaulPath(cur.x, cur.z, gx, gz, v.isCity ? 'city' : 'heavy');
  }

  _followPath(v, speed, dt) {
    const t = this.terrain;
    if (!v.path || !v.path.length) {
      const w = t.tileToWorld(v.targetTx, v.targetTz);
      return this._moveToward(v, w.x, w.z, speed, dt);
    }
    const wp = v.path[0];
    const w = t.tileToWorld(wp.x, wp.z);
    const cur = t.worldToTile(v.x, v.z);
    const ci = t.inBounds(cur.x, cur.z) ? t.idx(cur.x, cur.z) : 0;
    const roadMult = t.road[ci] ? 1.25 : (t.gravelRoad[ci] ? 1.22 : (t.mineRoad[ci] ? 1.10 : 0.85));
    if (this._moveToward(v, w.x, w.z, speed * roadMult, dt)) {
      v.path.shift();
      return v.path.length === 0;
    }
    return false;
  }

  // City Emergency & Commuter Vehicle Patrol AI (Police Cruiser, Fire Truck, Ambulance, City Car)
  _stepCityVehicle(v, dt, cityRoads) {
    if (!cityRoads.length) return;
    if (v.state === 'idle' || !v.path || !v.path.length) {
      const pick = cityRoads[(v.id * 7 + this.day * 3 + Math.floor(Math.random() * cityRoads.length)) % cityRoads.length];
      this._setVehicleGoal(v, pick.x, pick.z);
      v.state = 'patrol';
      return;
    }
    if (this._followPath(v, v.speed, dt)) {
      v.state = 'idle';
    }
  }

  // Living 3D Citizens strolling cleanly on City Sidewalks — O(1) neighbor stepping, zero GC!
  _syncWalkers() {
    const t = this.terrain;
    const roads = [];
    for (let z = 1; z < GRID - 1; z++) {
      for (let x = 1; x < GRID - 1; x++) {
        if (t.road[z * GRID + x]) roads.push({ x, z });
      }
    }
    if (!roads.length) return;
    const want = Math.min(44, Math.max(14, Math.round(this.citizens.length * 0.72)));
    while (this.walkers.length < want) {
      const idx = this.walkers.length;
      const start = roads[idx % roads.length];
      const w = t.tileToWorld(start.x, start.z);
      this.walkers.push({
        id: idx + 1,
        x: w.x, z: w.z,
        rx: w.x, rz: w.z,
        tx: start.x, tz: start.z,
        prevTx: start.x, prevTz: start.z,
        yaw: (idx % 4) * (Math.PI * 0.5),
        side: (idx % 2 === 0) ? 1 : -1,
        speed: 1.85 + (idx % 5) * 0.22,
        phase: idx * 1.1,
        colorIdx: idx % 6,
        isWorker: idx % 4 === 0,
      });
    }
    if (this.walkers.length > want) this.walkers.length = want;
  }

  _stepWalkers(dt, cityRoads) {
    if (!cityRoads.length) return;
    const t = this.terrain;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const p of this.walkers) {
      const w = t.tileToWorld(p.tx, p.tz);
      const dx = w.x - p.x, dz = w.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        // Pick next connected city street tile in O(1) (avoid immediate U-turn unless at a corner dead-end)
        const cands = [];
        for (const [ox, oz] of dirs) {
          const nx = p.tx + ox, nz = p.tz + oz;
          if (t.inBounds(nx, nz) && t.road[t.idx(nx, nz)]) cands.push({ x: nx, z: nz });
        }
        if (cands.length) {
          const fwd = cands.filter((c) => c.x !== p.prevTx || c.z !== p.prevTz);
          const pool = fwd.length ? fwd : cands;
          const pick = pool[(p.id + Math.floor(Math.random() * pool.length)) % pool.length];
          p.prevTx = p.tx; p.prevTz = p.tz;
          p.tx = pick.x; p.tz = pick.z;
        }
      } else {
        p.yaw = Math.atan2(dx, dz);
        const step = Math.min(dist, p.speed * dt);
        p.x += (dx / dist) * step;
        p.z += (dz / dist) * step;
        p.phase += dt * 7.5;
      }
      // Keep pedestrians cleanly on the outer concrete sidewalk curb (±2.15m from road center — NEVER in traffic!)
      const swOff = 2.15 * p.side;
      p.rx = p.x + Math.cos(p.yaw) * swOff;
      p.rz = p.z - Math.sin(p.yaw) * swOff;
    }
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
    if (v.state === 'idle' || (v.state === 'to_dig' && t.zone[t.idx(v.targetTx, v.targetTz)] !== ZONE.DIG)) {
      const pick = this._pickPitBenchTile(v, digTiles);
      if (!pick) {
        v.boomPitch *= 0.9;
        return;
      }
      this._setVehicleGoal(v, pick.x, pick.z);
      v.state = 'to_dig';
    }
    const w = t.tileToWorld(v.targetTx, v.targetTz);
    if (v.state === 'to_dig') {
      v.boomPitch += (0.0 - v.boomPitch) * Math.min(1, dt * 5);
      v.houseYaw *= 0.92;
      if (this._followPath(v, v.speed, dt)) {
        v.state = 'digging';
        v.workTimer = 0;
      }
    } else if (v.state === 'digging') {
      v.workTimer += dt;
      const phase = (v.workTimer % 1.45) / 1.45;
      v.boomPitch = Math.sin(phase * Math.PI * 2) * 0.46;
      v.houseYaw = Math.sin(phase * Math.PI * 2 - 0.75) * 0.88;
      if (v.workTimer >= 1.85) {
        v.workTimer = 0;
        const res = t.excavateTile(v.targetTx, v.targetTz, 0.34);
        if (res) {
          this.res[res.type] = (this.res[res.type] || 0) + res.units;
          this.res.diesel = Math.max(0, this.res.diesel - 0.14);
          this.daily.dieselUsed += 0.14;
          const lblMap = { dirt: 'DIRT', rock: 'ROCK', iron: 'IRON', coal: 'COAL', oilSands: 'OIL' };
          if (onFx) onFx(w.x, t.heightAtWorld(w.x, w.z) + 0.55, w.z, res.type, `+${res.units} ${lblMap[res.type] || 'DIRT'}`);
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
    if (v.state === 'idle') {
      if (v.cargoQty <= 0) {
        const activeExcs = this.vehicles.filter((u) => u.kind === 'excavator' && (u.state === 'digging' || u.state === 'to_dig'));
        let pick = null;
        if (activeExcs.length) {
          const ex = activeExcs[v.id % activeExcs.length];
          pick = { x: ex.targetTx, z: ex.targetTz };
        } else {
          pick = this._nearestTile(v, digTiles);
        }
        if (pick) {
          this._setVehicleGoal(v, pick.x, pick.z);
          v.state = 'to_dig';
        }
      } else {
        // Haul Oil Sands -> Oil Refinery; Iron/Coal -> Ore Smelter; Dirt/Rock -> Shoreline Border Island Expansion!
        if (v.cargoType === 'oilSands' && refineries.length) {
          const rf = refineries[v.id % refineries.length];
          this._setVehicleGoal(v, rf.tx + 1, rf.tz + 2);
          v.state = 'to_smelter';
        } else if ((v.cargoType === 'iron' || v.cargoType === 'coal') && smelters.length) {
          const sm = smelters[v.id % smelters.length];
          this._setVehicleGoal(v, sm.tx + 1, sm.tz + 2);
          v.state = 'to_smelter';
        } else if (dumpTiles.length) {
          // ALWAYS fill shoreline-adjacent tiles first so the island physically grows outward tile-by-tile!
          const dp = t.pickShorelineDumpTile(dumpTiles, v.x, v.z);
          this._setVehicleGoal(v, dp.x, dp.z);
          v.state = 'to_dump';
        } else {
          const dep = this.buildings.find((b) => b.type === 'depot');
          if (dep) {
            this._setVehicleGoal(v, dep.tx + 1, dep.tz + 2);
            v.state = 'to_smelter';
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
      if (v.workTimer >= 1.55) {
        const res = t.dumpTile(v.targetTx, v.targetTz, 0.85);
        if (res && onFx) {
          onFx(w.x, Math.max(0.25, res.newH), w.z, res.reclaimed ? 'splash' : 'dirt', res.reclaimed ? '+1 LAND!' : `+${v.cargoQty || 14} FILL`);
        }
        if (res && res.reclaimed) this.logEvent(`Expanded island shoreline at (${v.targetTx}, ${v.targetTz})!`);
        v.cargoQty = 0; v.cargoType = null;
        v.bedTilt = 0;
        v.state = 'idle';
      }
    } else if (v.state === 'to_smelter') {
      v.bedTilt *= 0.85;
      if (this._followPath(v, v.speed, dt)) {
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
    if (v.state === 'idle') {
      const target = dumpTiles.length ? t.pickShorelineDumpTile(dumpTiles, v.x, v.z)
        : (digTiles.length ? digTiles[(v.id + this.day) % digTiles.length] : null);
      if (target) {
        this._setVehicleGoal(v, target.x, target.z);
        v.state = 'to_dump';
      }
      return;
    }
    const w = t.tileToWorld(v.targetTx, v.targetTz);
    if (this._followPath(v, v.speed, dt)) {
      const i = t.idx(v.targetTx, v.targetTz);
      if (t.zone[i] === ZONE.DUMP) {
        t.dumpTile(v.targetTx, v.targetTz, 0.45);
      } else if (t.zone[i] === ZONE.DIG) {
        t.excavateTile(v.targetTx, v.targetTz, 0.25);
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
      if (greened > 0) this.logEvent(`Natural grass sprouted on ${greened} expanded land tile(s)!`);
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

    // Every HEAVY Excavator, Dump Truck & Bulldozer creates 3 operator jobs for your citizens!
    const heavyCount = this.vehicles.filter((v) => !v.isCity).length;
    const fleetCrewCap = heavyCount * 3;
    const fleetSlot = { b: { id: -1, workers: [] }, cap: fleetCrewCap, isFleet: true };
    if (fleetCrewCap > 0) {
      jobsCap += fleetCrewCap;
      workplaces.push(fleetSlot);
    }
    this.daily.fleetUpkeep = heavyCount * 6;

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
        const surplusParts = Math.max(0, this.res.parts - 30);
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

    // 6. Mood, Immigration & Collapse Departures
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
