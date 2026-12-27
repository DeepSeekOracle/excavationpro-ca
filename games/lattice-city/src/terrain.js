// terrain.js — Lattice City 3D v1.0 Expandable 96x96 Archipelago Terrain (ExcavationPro)
// Core Loop: Excavate Dirt/Ore/OilSands/Rock with terraced auto-carved Mine Ramp Roads,
// haul excavated Dirt to ANY island shoreline border you choose, and physically expand your
// island outward into buildable land to reach distant Oil Sands, Timber Forest, Rock Mountain,
// and Deep Iron/Coal prospecting islands!
import * as THREE from '../vendor/three.module.js';

export const GRID = 96;
export const TILE = 5.2; // Wide 2-lane city streets (sidewalks + 2 full lanes + high-clearance streetlights!)
export const WORLD_SIZE = GRID * TILE;
export const HALF_WORLD = WORLD_SIZE * 0.5;
export const SEA_LEVEL = 0.0;

export const MAT = {
  SAND: 0,
  GRASS: 1,
  DIRT: 2,
  ROCK: 3,
  IRON: 4,
  COAL: 5,
  LANDFILL: 6,
  ROAD: 7,
  MINE_ROAD: 8,
  DEEP_ROCK: 9,
  CLAY: 10,
  OIL_SANDS: 11,
  GRAVEL_ROAD: 12,
};

export const ZONE = {
  NONE: 0,
  DIG: 1,
  DUMP: 2,
};

const MAT_COLORS = {
  [MAT.SAND]:        new THREE.Color(0xdcc686),
  [MAT.GRASS]:       new THREE.Color(0x528842),
  [MAT.DIRT]:        new THREE.Color(0x8d6239),
  [MAT.CLAY]:        new THREE.Color(0xa67342),
  [MAT.ROCK]:        new THREE.Color(0x7c8490),
  [MAT.DEEP_ROCK]:   new THREE.Color(0x4c5462),
  [MAT.IRON]:        new THREE.Color(0xb85232),
  [MAT.COAL]:        new THREE.Color(0x282d36),
  [MAT.LANDFILL]:    new THREE.Color(0xb4a07c),
  [MAT.ROAD]:        new THREE.Color(0x323740),
  [MAT.MINE_ROAD]:   new THREE.Color(0xba9662),
  [MAT.OIL_SANDS]:   new THREE.Color(0x423124),
  [MAT.GRAVEL_ROAD]: new THREE.Color(0x9b8b72),
};

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function valueNoise2D(size, scale, seed) {
  const rng = mulberry32(seed);
  const gw = Math.ceil(size / scale) + 2;
  const grid = new Float32Array(gw * gw);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();
  const out = new Float32Array(size * size);
  const sm = (t) => t * t * (3 - 2 * t);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const gx = x / scale, gz = z / scale;
      const x0 = Math.floor(gx), z0 = Math.floor(gz);
      const fx = sm(gx - x0), fz = sm(gz - z0);
      const a = grid[z0 * gw + x0], b = grid[z0 * gw + x0 + 1];
      const c = grid[(z0 + 1) * gw + x0], d = grid[(z0 + 1) * gw + x0 + 1];
      out[z * size + x] = (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
    }
  }
  return out;
}

export class IslandTerrain {
  constructor(seed = 12345) {
    this.seed = seed;
    const n = GRID * GRID;
    this.height = new Float32Array(n);
    this.origH = new Float32Array(n);
    this.mat = new Uint8Array(n);
    this.ore = new Uint8Array(n);          // 0=dirt, 3=ROCK, 4=IRON, 5=COAL, 11=OIL_SANDS
    this.forest = new Uint8Array(n);       // 1 = rich timber forest tile
    this.zone = new Uint8Array(n);         // ZONE.NONE | DIG | DUMP
    this.targetH = new Float32Array(n);
    this.road = new Uint8Array(n);         // Paved 2-lane City Street (sidewalks + 5.4m street lights)
    this.gravelRoad = new Uint8Array(n);   // Dedicated Heavy Equipment Gravel Utility Road (keeps iron off city streets!)
    this.mineRoad = new Uint8Array(n);     // auto-carved 1-tile-wide gravel haul ramp winding down into pits!
    this.mineRoadAxis = new Uint8Array(n); // 1=EW, 2=NS, 3=corner
    this.pitId = new Uint16Array(n);
    this.pitSeq = 1;
    this.pits = new Map();
    this.bldg = new Uint16Array(n);
    this.oceanMask = new Uint8Array(n);
    this.regrowAge = new Uint8Array(n); // Tracks days since dirt landfill reclaimed -> sprouts lush grass!
    this.modified = new Uint8Array(n); // Sparse dirty-tile bitset for <10KB delta-compressed browser saves!
    this.dirty = true;
    this.overlayDirty = true;
    this.starterDryTiles = 0;
    this.stats = {
      excavatedVolume: 0,
      dumpedVolume: 0,
      landReclaimed: 0,
      ironMined: 0,
      coalMined: 0,
      dirtMined: 0,
      rockMined: 0,
      oilSandsMined: 0,
      mineRoadTiles: 0,
    };

    this.group = new THREE.Group();
    this.mesh = null;
    this.waterMesh = null;
    this.waterOuterMesh = null;
    this.overlayMesh = null;
    this.roadStripeMesh = null;
    this.sidewalkMesh = null;
    this.crosswalkMesh = null;
    this.mineTrackMesh = null;
    this.treeGroup = new THREE.Group();
    this.streetLightGroup = new THREE.Group();
    this.streetLightLampMat = null;
    this.streetLightPoolMat = null;
    this.streetLightSpots = [];
    this.pitPropGroup = new THREE.Group();
    this.shoreFoamMesh = null;
    this._grassNoise = null;
    this.group.add(this.treeGroup, this.streetLightGroup, this.pitPropGroup);

    this.generate(seed);
    this._initMeshes();
    this.rebuildMesh();
    this.rebuildOverlay();
  }

  idx(x, z) { return z * GRID + x; }
  inBounds(x, z) { return x >= 0 && z >= 0 && x < GRID && z < GRID; }

  tileToWorld(tx, tz) {
    return {
      x: (tx + 0.5) * TILE - HALF_WORLD,
      z: (tz + 0.5) * TILE - HALF_WORLD,
    };
  }

  worldToTile(wx, wz) {
    return {
      x: Math.floor((wx + HALF_WORLD) / TILE),
      z: Math.floor((wz + HALF_WORLD) / TILE),
    };
  }

  heightAtWorld(wx, wz) {
    const gx = (wx + HALF_WORLD) / TILE - 0.5;
    const gz = (wz + HALF_WORLD) / TILE - 0.5;
    const x0 = Math.max(0, Math.min(GRID - 1, Math.floor(gx)));
    const z0 = Math.max(0, Math.min(GRID - 1, Math.floor(gz)));
    const x1 = Math.min(GRID - 1, x0 + 1);
    const z1 = Math.min(GRID - 1, z0 + 1);
    const fx = Math.max(0, Math.min(1, gx - x0));
    const fz = Math.max(0, Math.min(1, gz - z0));
    const h00 = this.height[z0 * GRID + x0];
    const h10 = this.height[z0 * GRID + x1];
    const h01 = this.height[z1 * GRID + x0];
    const h11 = this.height[z1 * GRID + x1];
    return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
  }

  generate(seed) {
    this.seed = seed;
    this.zone.fill(0);
    this.road.fill(0);
    this.gravelRoad.fill(0);
    this.mineRoad.fill(0);
    this.mineRoadAxis.fill(0);
    this.pitId.fill(0);
    this.pits.clear();
    this.pitSeq = 1;
    this.bldg.fill(0);
    this.ore.fill(0);
    this.forest.fill(0);
    this.regrowAge.fill(0);
    this.modified.fill(0);
    this.stats = {
      excavatedVolume: 0, dumpedVolume: 0, landReclaimed: 0,
      ironMined: 0, coalMined: 0, dirtMined: 0, rockMined: 0,
      oilSandsMined: 0, mineRoadTiles: 0,
    };

    const n1 = valueNoise2D(GRID, 14, seed);
    const n2 = valueNoise2D(GRID, 6, seed + 777);
    const n3 = valueNoise2D(GRID, 9, seed + 1999);
    this._grassNoise = valueNoise2D(GRID, 7, seed + 4099);
    const cx = GRID * 0.5, cz = GRID * 0.5; // (48, 48)

    // Helper: smooth island mound profile
    const islandElev = (x, z, ix, iz, rx, rz, peak) => {
      const d = Math.hypot((x - ix) / rx, (z - iz) / rz);
      if (d >= 1.25) return -2.2;
      const t = Math.max(0, 1.0 - d);
      return -1.4 + Math.pow(t, 0.72) * (peak + 1.4);
    };

    this.starterDryTiles = 0;

    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const i = z * GRID + x;
        const noise = (n1[i] - 0.5) * 0.85 + (n2[i] - 0.5) * 0.35;

        // Wide shallow reclaimable ocean shelf (-0.85m..-1.35m near islands) so players can expand HUGE!
        let h = -1.25 + noise * 0.35;

        // 1. STARTER COLONY ISLAND (center 48,48 — ~15 tile radius, compact so expanding outward feels epic!)
        const dMain = Math.hypot((x - cx) / 16.5, (z - cz) / 15.5) + (n1[i] - 0.5) * 0.16;
        if (dMain < 1.0) {
          h = Math.max(h, 0.4 + Math.pow(1.0 - dMain, 0.55) * 1.45);
        }

        // Starter Iron Hill (North edge of starter island)
        const dStartIron = Math.hypot((x - (cx - 5)) / 7.5, (z - (cz - 9)) / 6.5);
        if (dStartIron < 1.0) {
          h += Math.pow(1.0 - dStartIron, 1.25) * 5.2;
          if (dStartIron < 0.72) this.ore[i] = MAT.IRON;
        }
        // Starter Coal + Oil Sands pocket (NE edge of starter island so early fuel/smelting starts cleanly)
        const dStartCoal = Math.hypot((x - (cx + 8)) / 5.5, (z - (cz - 7)) / 5.5);
        if (dStartCoal < 1.0) {
          h += Math.pow(1.0 - dStartCoal, 1.3) * 3.8;
          if (dStartCoal < 0.65) this.ore[i] = (x > cx + 9) ? MAT.OIL_SANDS : MAT.COAL;
        }

        // Flatten starter colony valley around (cx - 1, cz + 1)
        const dVal = Math.hypot((x - (cx - 1)) / 9.5, (z - (cz + 1)) / 8.5);
        if (dVal < 1.0 && h > 0.45) {
          const b = Math.pow(1.0 - dVal, 1.4);
          h = h * (1 - b) + 1.5 * b;
        }

        // 2. DISTANT PROSPECTING ISLAND #1 (NE: OIL SANDS & FUEL ISLAND, ~8 tiles across shallow channel!)
        const hOil = islandElev(x, z, cx + 26, cz - 22, 12.5, 11.5, 3.8) + noise * 0.45;
        if (hOil > h) {
          h = hOil;
          if (h > 0.85) this.ore[i] = (n3[i] > 0.28) ? MAT.OIL_SANDS : MAT.COAL;
        }

        // 3. DISTANT PROSPECTING ISLAND #2 (SW: TIMBER FOREST ISLAND, lush flat plateau full of tall pines!)
        const hTim = islandElev(x, z, cx - 25, cz + 23, 13.0, 11.5, 2.8) + noise * 0.4;
        if (hTim > h) {
          h = hTim;
          if (h > 0.75) this.forest[i] = 1;
        }

        // 4. DISTANT PROSPECTING ISLAND #3 (SE: GRANITE ROCK MOUNTAIN ISLAND — mine rock for roads & foundations!)
        const hRock = islandElev(x, z, cx + 25, cz + 24, 12.5, 12.0, 7.6) + noise * 0.5;
        if (hRock > h) {
          h = hRock;
          if (h > 1.2) this.ore[i] = MAT.ROCK;
        }

        // 5. DISTANT PROSPECTING ISLAND #4 (NW: DEEP IRON & COAL MEGAPEAK ISLAND!)
        const hPeak = islandElev(x, z, cx - 26, cz - 23, 13.0, 12.0, 8.4) + noise * 0.5;
        if (hPeak > h) {
          h = hPeak;
          if (h > 1.2) this.ore[i] = n3[i] > 0.56 ? MAT.COAL : MAT.IRON;
        }

        // Starter timber grove on SW rim of the starter island
        if (dMain < 0.92 && x < cx - 5 && z > cz + 4 && h > 0.8) {
          this.forest[i] = 1;
        }

        // Shallow turquoise shelf between starter island & outer islands so players can dump dirt ANYWHERE!
        const dArch = Math.hypot((x - cx) / 38, (z - cz) / 38);
        if (h < 0.0 && dArch < 1.0) {
          h = Math.max(-1.05, Math.min(-0.45, h));
        } else if (dArch >= 1.05) {
          h = Math.min(h, -2.1);
        }

        this.height[i] = Math.round(h * 4) / 4;
        this.origH[i] = this.height[i];
        if (this.height[i] >= 0.25) this.starterDryTiles++;

        if (this.height[i] <= 0.42) {
          this.mat[i] = MAT.SAND;
        } else if (this.ore[i] === MAT.OIL_SANDS && this.height[i] > 1.0) {
          this.mat[i] = MAT.OIL_SANDS;
        } else if (this.ore[i] === MAT.IRON && this.height[i] > 2.4 && n3[i] > 0.26) {
          this.mat[i] = MAT.IRON;
        } else if (this.ore[i] === MAT.COAL && this.height[i] > 2.0 && n3[i] > 0.30) {
          this.mat[i] = MAT.COAL;
        } else if (this.ore[i] === MAT.ROCK || this.height[i] > 4.6) {
          this.mat[i] = MAT.ROCK;
        } else {
          this.mat[i] = MAT.GRASS;
        }
      }
    }

    this._recomputeOceanMask();
    this.dirty = true;
    this.overlayDirty = true;
  }

  _recomputeOceanMask() {
    this.oceanMask.fill(0);
    const q = [];
    const push = (x, z) => {
      const i = z * GRID + x;
      if (this.oceanMask[i] || this.height[i] >= 0.15) return;
      this.oceanMask[i] = 1;
      q.push(i);
    };
    for (let x = 0; x < GRID; x++) { push(x, 0); push(x, GRID - 1); }
    for (let z = 0; z < GRID; z++) { push(0, z); push(GRID - 1, z); }
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      const cx = cur % GRID, cz = (cur / GRID) | 0;
      if (cx > 0) push(cx - 1, cz);
      if (cx + 1 < GRID) push(cx + 1, cz);
      if (cz > 0) push(cx, cz - 1);
      if (cz + 1 < GRID) push(cx, cz + 1);
    }
  }

  _initMeshes() {
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    this.group.add(this.mesh);

    const wMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.22,
      metalness: 0.14,
      transparent: true,
      opacity: 0.86,
      flatShading: true,
    });
    this.waterMesh = new THREE.Mesh(new THREE.BufferGeometry(), wMat);
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);

    const wOuterMat = new THREE.MeshStandardMaterial({
      color: 0x104d73,
      roughness: 0.26,
      metalness: 0.14,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    });
    const skirtPos = [];
    const M = HALF_WORLD;
    const O = WORLD_SIZE * 1.4;
    const addQuad = (x0, z0, x1, z1) => {
      skirtPos.push(x0, SEA_LEVEL, z0, x0, SEA_LEVEL, z1, x1, SEA_LEVEL, z0, x1, SEA_LEVEL, z0, x0, SEA_LEVEL, z1, x1, SEA_LEVEL, z1);
    };
    addQuad(-O, -O, O, -M);
    addQuad(-O, M, O, O);
    addQuad(-O, -M, -M, M);
    addQuad(M, -M, O, M);
    const skGeo = new THREE.BufferGeometry();
    skGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(skirtPos), 3));
    skGeo.computeVertexNormals();
    this.waterOuterMesh = new THREE.Mesh(skGeo, wOuterMat);
    this.waterOuterMesh.receiveShadow = true;
    this.group.add(this.waterOuterMesh);

    // Animated Shoreline Foam Ribbon hugging coastal edges
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xe6f9ff,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.shoreFoamMesh = new THREE.Mesh(new THREE.BufferGeometry(), foamMat);
    this.shoreFoamMesh.renderOrder = 2;
    this.group.add(this.shoreFoamMesh);

    const ovGeo = new THREE.BufferGeometry();
    const ovMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.overlayMesh = new THREE.Mesh(ovGeo, ovMat);
    this.overlayMesh.renderOrder = 2;
    this.group.add(this.overlayMesh);

    const rsGeo = new THREE.BufferGeometry();
    const rsMat = new THREE.MeshBasicMaterial({
      color: 0xf0be48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.roadStripeMesh = new THREE.Mesh(rsGeo, rsMat);
    this.roadStripeMesh.renderOrder = 3;
    this.group.add(this.roadStripeMesh);

    // Concrete Sidewalk curbs along outer edges of City Paved Streets (for walking citizens!)
    const swGeo = new THREE.BufferGeometry();
    const swMat = new THREE.MeshStandardMaterial({
      color: 0xbac2cc,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    this.sidewalkMesh = new THREE.Mesh(swGeo, swMat);
    this.sidewalkMesh.receiveShadow = true;
    this.sidewalkMesh.renderOrder = 2;
    this.group.add(this.sidewalkMesh);

    const cwGeo = new THREE.BufferGeometry();
    const cwMat = new THREE.MeshBasicMaterial({
      color: 0xeaf0f7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    });
    this.crosswalkMesh = new THREE.Mesh(cwGeo, cwMat);
    this.crosswalkMesh.renderOrder = 3;
    this.group.add(this.crosswalkMesh);

    // Shared materials for 5.4m High-Clearance Street Lights (soft radial feathered golden halos!)
    this.streetLightLampMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
    const glowTex = this._makeRadialGlowTexture(255, 198, 102);
    this.streetLightPoolMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: glowTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const mtGeo = new THREE.BufferGeometry();
    const mtMat = new THREE.MeshBasicMaterial({
      color: 0x5c4226,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.mineTrackMesh = new THREE.Mesh(mtGeo, mtMat);
    this.mineTrackMesh.renderOrder = 3;
    this.group.add(this.mineTrackMesh);

    // Distinct compacted stone/timber shoulder curbs along non-connected edges of Utility Haul Roads
    const geGeo = new THREE.BufferGeometry();
    const geMat = new THREE.MeshStandardMaterial({
      color: 0x6b5a42,
      roughness: 0.95,
      side: THREE.DoubleSide,
    });
    this.gravelEdgeMesh = new THREE.Mesh(geGeo, geMat);
    this.gravelEdgeMesh.receiveShadow = true;
    this.gravelEdgeMesh.renderOrder = 2;
    this.group.add(this.gravelEdgeMesh);
  }

  rebuildMesh() {
    if (!this.mesh) return;
    this._recomputeOceanMask();

    const tileCount = GRID * GRID;
    const positions = new Float32Array(tileCount * 6 * 3);
    const colors = new Float32Array(tileCount * 6 * 3);
    const stripePos = [];
    const sidewalkPos = [];
    const crosswalkPos = [];
    const mineTrackPos = [];
    const gravelEdgePos = [];
    const waterPos = [];
    const waterCol = [];
    const foamPos = [];
    const cWaterShallow = new THREE.Color(0x38a8c8);
    const cWaterMid = new THREE.Color(0x1b78a4);
    const cWaterDeep = new THREE.Color(0x104d73);
    const tmpWCol = new THREE.Color();

    const cornerH = (vx, vz) => {
      let sum = 0, cnt = 0;
      for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        const tx = vx + dx, tz = vz + dz;
        if (tx >= 0 && tz >= 0 && tx < GRID && tz < GRID) {
          sum += this.height[tz * GRID + tx];
          cnt++;
        }
      }
      return cnt ? sum / cnt : -2.0;
    };

    const vw = GRID + 1;
    const vH = new Float32Array(vw * vw);
    for (let vz = 0; vz < vw; vz++) {
      for (let vx = 0; vx < vw; vx++) {
        vH[vz * vw + vx] = cornerH(vx, vz);
      }
    }

    let pi = 0, ci = 0;
    const tmpCol = new THREE.Color();

    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const i = z * GRID + x;
        const x0 = x * TILE - HALF_WORLD;
        const x1 = x0 + TILE;
        const z0 = z * TILE - HALF_WORLD;
        const z1 = z0 + TILE;

        const y00 = vH[z * vw + x];
        const y10 = vH[z * vw + (x + 1)];
        const y01 = vH[(z + 1) * vw + x];
        const y11 = vH[(z + 1) * vw + (x + 1)];

        const isRoad = this.road[i] === 1;
        const isGravel = !isRoad && this.gravelRoad[i] === 1;
        const isMineRoad = !isRoad && !isGravel && this.mineRoad[i] === 1;
        const m = isRoad ? MAT.ROAD : (isGravel ? MAT.GRAVEL_ROAD : (isMineRoad ? MAT.MINE_ROAD : this.mat[i]));
        tmpCol.copy(MAT_COLORS[m] || MAT_COLORS[MAT.GRASS]);
        const h = this.height[i];
        const carvedDepth = Math.max(0, this.origH[i] - h);

        if (!isRoad && !isGravel) {
          if (this.oceanMask[i] && h < -0.15) {
            tmpCol.lerp(new THREE.Color(0x1b4c6b), Math.min(0.72, -h * 0.32));
          } else if (isMineRoad) {
            const layerStep = Math.floor(carvedDepth) * -0.025;
            tmpCol.offsetHSL(0, 0, Math.max(-0.14, layerStep));
          } else if (m === MAT.GRASS) {
            const gn = this._grassNoise ? this._grassNoise[i] : 0.5;
            const lShift = (gn - 0.5) * 0.075;
            const hShift = this.forest[i] ? 0.015 : (gn - 0.5) * 0.025;
            const forestTint = this.forest[i] ? -0.055 : 0;
            tmpCol.offsetHSL(hShift, this.forest[i] ? 0.06 : 0.02, lShift + forestTint + Math.min(0.05, Math.max(-0.04, (h - 1.5) * 0.015)));
          } else if (m === MAT.OIL_SANDS) {
            const sheen = (((x * 19 + z * 41) & 7) / 7 - 0.5) * 0.05;
            tmpCol.offsetHSL(0.02, 0.06, sheen);
          } else if (carvedDepth >= 0.35) {
            const layerBand = Math.floor(carvedDepth * 1.15) % 2 === 0 ? 0.03 : -0.05;
            const depthDark = Math.min(0.18, carvedDepth * 0.038);
            tmpCol.offsetHSL(0, 0, layerBand - depthDark);
          } else if (m === MAT.ROCK || m === MAT.IRON || m === MAT.COAL) {
            const slope = Math.max(Math.abs(y10 - y00), Math.abs(y01 - y00));
            if (slope > 0.6) tmpCol.offsetHSL(0, 0, -0.06);
          }
        }

        const verts = [
          x0, y00, z0,  x0, y01, z1,  x1, y10, z0,
          x1, y10, z0,  x0, y01, z1,  x1, y11, z1,
        ];
        for (let k = 0; k < 18; k++) positions[pi++] = verts[k];
        for (let k = 0; k < 6; k++) {
          colors[ci++] = tmpCol.r;
          colors[ci++] = tmpCol.g;
          colors[ci++] = tmpCol.b;
        }

        const touchesOcean = this.oceanMask[i]
          || (x > 0 && this.oceanMask[i - 1])
          || (x + 1 < GRID && this.oceanMask[i + 1])
          || (z > 0 && this.oceanMask[i - GRID])
          || (z + 1 < GRID && this.oceanMask[i + GRID]);
        if (touchesOcean) {
          waterPos.push(
            x0, SEA_LEVEL, z0,  x0, SEA_LEVEL, z1,  x1, SEA_LEVEL, z0,
            x1, SEA_LEVEL, z0,  x0, SEA_LEVEL, z1,  x1, SEA_LEVEL, z1,
          );
          const nearDry = !this.oceanMask[i]
            || (x > 0 && !this.oceanMask[i - 1])
            || (x + 1 < GRID && !this.oceanMask[i + 1])
            || (z > 0 && !this.oceanMask[i - GRID])
            || (z + 1 < GRID && !this.oceanMask[i + GRID]);
          if (nearDry || h > -0.75) {
            tmpWCol.copy(cWaterShallow).lerp(cWaterMid, Math.max(0, Math.min(1, (-h - 0.25) / 0.85)));
          } else if (h > -1.4) {
            tmpWCol.copy(cWaterMid).lerp(cWaterDeep, Math.max(0, Math.min(1, (-h - 0.75) / 0.65)));
          } else {
            tmpWCol.copy(cWaterDeep);
          }
          for (let k = 0; k < 6; k++) waterCol.push(tmpWCol.r, tmpWCol.g, tmpWCol.b);
        }

        // Animated shoreline foam ribbon on dry land edges meeting the ocean
        if (!this.oceanMask[i] && h >= 0.2) {
          const fw = 0.68;
          const fy = 0;
          if (x > 0 && this.oceanMask[i - 1]) {
            foamPos.push(x0 - fw, fy, z0, x0 - fw, fy, z1, x0 + 0.14, fy, z0, x0 + 0.14, fy, z0, x0 - fw, fy, z1, x0 + 0.14, fy, z1);
          }
          if (x + 1 < GRID && this.oceanMask[i + 1]) {
            foamPos.push(x1 - 0.14, fy, z0, x1 - 0.14, fy, z1, x1 + fw, fy, z0, x1 + fw, fy, z0, x1 - 0.14, fy, z1, x1 + fw, fy, z1);
          }
          if (z > 0 && this.oceanMask[i - GRID]) {
            foamPos.push(x0, fy, z0 - fw, x0, fy, z0 + 0.14, x1, fy, z0 - fw, x1, fy, z0 - fw, x0, fy, z0 + 0.14, x1, fy, z0 + 0.14);
          }
          if (z + 1 < GRID && this.oceanMask[i + GRID]) {
            foamPos.push(x0, fy, z1 - 0.14, x0, fy, z1 + fw, x1, fy, z1 - 0.14, x1, fy, z1 - 0.14, x0, fy, z1 + fw, x1, fy, z1 + fw);
          }
        }

        const ym = (y00 + y10 + y01 + y11) * 0.25 + 0.08;
        const cx = (x0 + x1) * 0.5;
        const cz = (z0 + z1) * 0.5;

        const hAt = (wx, wz) => {
          const fx = Math.max(0, Math.min(1, (wx - x0) / TILE));
          const fz = Math.max(0, Math.min(1, (wz - z0) / TILE));
          return (y00 * (1 - fx) + y10 * fx) * (1 - fz) + (y01 * (1 - fx) + y11 * fx) * fz;
        };
        const pushFlat = (arr, ax0, az0, ax1, az1, lift) => {
          const ha = hAt(ax0, az0) + lift, hb = hAt(ax0, az1) + lift;
          const hc = hAt(ax1, az0) + lift, hd = hAt(ax1, az1) + lift;
          arr.push(ax0, ha, az0, ax0, hb, az1, ax1, hc, az0, ax1, hc, az0, ax0, hb, az1, ax1, hd, az1);
        };

        if (isRoad) {
          // Strict network separation: City Streets connect ONLY to City Streets!
          const hasE = x + 1 < GRID && this.road[i + 1] === 1;
          const hasW = x - 1 >= 0 && this.road[i - 1] === 1;
          const hasS = z + 1 < GRID && this.road[i + GRID] === 1;
          const hasN = z - 1 >= 0 && this.road[i - GRID] === 1;
          const isJunction = (hasE || hasW) && (hasN || hasS);
          // Crisp dashed amber centerline ONLY on straight segments (keeps intersections clean for zebra crosswalks!)
          const w = 0.13;
          if (!isJunction) {
            if (hasE || hasW || (!hasN && !hasS)) {
              pushFlat(stripePos, cx - 1.15, cz - w, cx + 1.15, cz + w, 0.08);
            } else if (hasN || hasS) {
              pushFlat(stripePos, cx - w, cz - 1.15, cx + w, cz + 1.15, 0.08);
            }
          } else {
            // Painted White Zebra Crosswalks right along every connected street arm entering an intersection!
            const bars = [-1.28, -0.64, 0, 0.64, 1.28];
            const bw = 0.14;
            const c0 = 1.94, c1 = 2.48;
            if (hasN && x >= 0 && this.road[i - GRID]) {
              for (const bx of bars) pushFlat(crosswalkPos, cx + bx - bw, cz - c1, cx + bx + bw, cz - c0, 0.09);
            }
            if (hasS && this.road[i + GRID]) {
              for (const bx of bars) pushFlat(crosswalkPos, cx + bx - bw, cz + c0, cx + bx + bw, cz + c1, 0.09);
            }
            if (hasW && this.road[i - 1]) {
              for (const bz of bars) pushFlat(crosswalkPos, cx - c1, cz + bz - bw, cx - c0, cz + bz + bw, 0.09);
            }
            if (hasE && this.road[i + 1]) {
              for (const bz of bars) pushFlat(crosswalkPos, cx + c0, cz + bz - bw, cx + c1, cz + bz + bw, 0.09);
            }
          }
          // Concrete Pedestrian Sidewalks (0.74m wide) along non-connected edges of City Streets!
          const sw = 0.74;
          if (!hasN) pushFlat(sidewalkPos, x0, z0, x1, z0 + sw, 0.09);
          if (!hasS) pushFlat(sidewalkPos, x0, z1 - sw, x1, z1, 0.09);
          if (!hasW) pushFlat(sidewalkPos, x0, z0, x0 + sw, z1, 0.09);
          if (!hasE) pushFlat(sidewalkPos, x1 - sw, z0, x1, z1, 0.09);
        }

        if (isMineRoad || isGravel) {
          const axis = isGravel ? 0 : this.mineRoadAxis[i];
          // Strict network separation: Utility/Mine Roads connect ONLY to Utility/Mine Roads (NEVER City Streets)!
          const isAnyGravel = (idx) => this.mineRoad[idx] === 1 || this.gravelRoad[idx] === 1;
          const hasE = x + 1 < GRID && isAnyGravel(i + 1);
          const hasW = x - 1 >= 0 && isAnyGravel(i - 1);
          const hasS = z + 1 < GRID && isAnyGravel(i + GRID);
          const hasN = z - 1 >= 0 && isAnyGravel(i - GRID);
          const rw = 0.18;
          const off = 0.92;
          const drawEW = axis === 1 || axis === 3 || (axis === 0 && (hasE || hasW || (!hasN && !hasS)));
          const drawNS = axis === 2 || axis === 3 || (axis === 0 && (hasN || hasS));
          if (drawEW) {
            pushFlat(mineTrackPos, x0 + 0.12, cz - off - rw, x1 - 0.12, cz - off + rw, 0.08);
            pushFlat(mineTrackPos, x0 + 0.12, cz + off - rw, x1 - 0.12, cz + off + rw, 0.08);
          }
          if (drawNS) {
            pushFlat(mineTrackPos, cx - off - rw, z0 + 0.12, cx - off + rw, z1 - 0.12, 0.08);
            pushFlat(mineTrackPos, cx + off - rw, z0 + 0.12, cx + off + rw, z1 - 0.12, 0.08);
          }
          // Distinct compacted stone/timber shoulder curbs along non-connected edges of Utility Haul Roads
          if (isGravel) {
            const ew = 0.48;
            if (!hasN) pushFlat(gravelEdgePos, x0, z0, x1, z0 + ew, 0.10);
            if (!hasS) pushFlat(gravelEdgePos, x0, z1 - ew, x1, z1, 0.10);
            if (!hasW) pushFlat(gravelEdgePos, x0, z0, x0 + ew, z1, 0.10);
            if (!hasE) pushFlat(gravelEdgePos, x1 - ew, z0, x1, z1, 0.10);
          }
        }
      }
    }

    const geo = this.mesh.geometry;
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    const wGeo = this.waterMesh.geometry;
    wGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(waterPos), 3));
    wGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(waterCol), 3));
    wGeo.computeVertexNormals();
    wGeo.computeBoundingSphere();

    if (this.shoreFoamMesh) {
      const fGeo = this.shoreFoamMesh.geometry;
      fGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(foamPos), 3));
      fGeo.computeBoundingSphere();
    }

    const rsGeo = this.roadStripeMesh.geometry;
    rsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(stripePos), 3));
    rsGeo.computeBoundingSphere();

    const swGeo = this.sidewalkMesh.geometry;
    swGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sidewalkPos), 3));
    swGeo.computeVertexNormals();
    swGeo.computeBoundingSphere();

    const cwGeo = this.crosswalkMesh.geometry;
    cwGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(crosswalkPos), 3));
    cwGeo.computeBoundingSphere();

    const mtGeo = this.mineTrackMesh.geometry;
    mtGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mineTrackPos), 3));
    mtGeo.computeBoundingSphere();

    if (this.gravelEdgeMesh) {
      const geGeo = this.gravelEdgeMesh.geometry;
      geGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(gravelEdgePos), 3));
      geGeo.computeVertexNormals();
      geGeo.computeBoundingSphere();
    }

    this.dirty = false;
    this.overlayDirty = true;
    this._rebuildTrees();
    this._rebuildStreetLights();
    this._rebuildPitProps();
  }

  _makeRadialGlowTexture(r = 255, g = 198, b = 102) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
    grad.addColorStop(0.0, `rgba(${r},${g},${b},0.92)`);
    grad.addColorStop(0.45, `rgba(${r},${g},${b},0.38)`);
    grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // High-Clearance 5.4m Street Lights placed ONLY on outer sidewalk curbs of City Streets
  // (Clears tallest trucks/fire engines by +3.0m — ZERO clipping!)
  _rebuildStreetLights() {
    while (this.streetLightGroup.children.length) {
      const c = this.streetLightGroup.children.pop();
      if (c.geometry) c.geometry.dispose();
      if (c.material && c.material !== this.streetLightLampMat && c.material !== this.streetLightPoolMat) c.material.dispose();
    }
    const lamps = [];
    for (let z = 1; z < GRID - 1; z++) {
      for (let x = 1; x < GRID - 1; x++) {
        const i = z * GRID + x;
        if (!this.road[i]) continue;
        // Place neatly every 2nd street tile along straight avenues (avoid intersections)
        const hasE = !!this.road[i + 1], hasW = !!this.road[i - 1];
        const hasS = !!this.road[i + GRID], hasN = !!this.road[i - GRID];
        const ewOnly = (hasE || hasW) && !hasN && !hasS;
        const nsOnly = (hasN || hasS) && !hasE && !hasW;
        if (!ewOnly && !nsOnly) continue;
        if (ewOnly && (x % 2 !== 0)) continue;
        if (nsOnly && (z % 2 !== 0)) continue;

        const w = this.tileToWorld(x, z);
        const h = this.height[i];
        const curbOff = TILE * 0.5 - 0.14; // Mounted on the outer rim of the sidewalk so walkers pass cleanly inside!
        if (ewOnly) {
          lamps.push({ x: w.x, y: h, z: w.z - curbOff, armX: 0, armZ: 0.95, poolX: w.x, poolZ: w.z - 0.5 });
        } else {
          lamps.push({ x: w.x - curbOff, y: h, z: w.z, armX: 0.95, armZ: 0, poolX: w.x - 0.5, poolZ: w.z });
        }
      }
    }
    this.streetLightSpots = lamps;
    if (!lamps.length) return;

    const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 5.4, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.6, metalness: 0.5 });
    const armGeo = new THREE.BoxGeometry(0.14, 0.14, 1.15);
    const bulbGeo = new THREE.BoxGeometry(0.42, 0.18, 0.58);
    const poolGeo = new THREE.CircleGeometry(4.6, 16);
    poolGeo.rotateX(-Math.PI / 2);

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, lamps.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, this.streetLightLampMat, lamps.length);
    const pools = new THREE.InstancedMesh(poolGeo, this.streetLightPoolMat, lamps.length);
    poles.castShadow = true;
    pools.renderOrder = 4;

    const dummy = new THREE.Object3D();
    lamps.forEach((l, idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      // 5.4m tall pole on outer sidewalk curb
      dummy.position.set(l.x, l.y + 2.7, l.z);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);

      // Overhanging cobra arm at Y = +5.35m (clears even tallest trucks by ~3.0m!)
      const yaw = l.armX !== 0 ? Math.PI * 0.5 : 0;
      dummy.rotation.set(0, yaw, 0);
      dummy.position.set(l.x + l.armX * 0.52, l.y + 5.35, l.z + l.armZ * 0.52);
      dummy.updateMatrix();
      arms.setMatrixAt(idx, dummy.matrix);

      // Warm glowing luminaire head at Y = +5.22m
      dummy.position.set(l.x + l.armX * 0.98, l.y + 5.22, l.z + l.armZ * 0.98);
      dummy.updateMatrix();
      bulbs.setMatrixAt(idx, dummy.matrix);

      // Soft warm ground light pool on asphalt street
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(l.poolX, l.y + 0.11, l.poolZ);
      dummy.updateMatrix();
      pools.setMatrixAt(idx, dummy.matrix);
    });
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    pools.instanceMatrix.needsUpdate = true;
    this.streetLightGroup.add(poles, arms, bulbs, pools);
  }

  setStreetLightGlow(intensity01) {
    const g = Math.max(0, Math.min(1, intensity01));
    if (this.streetLightLampMat) {
      // Soft off-white glass in daylight -> vibrant golden-amber glow at dusk/night/rain!
      this.streetLightLampMat.color.setRGB(
        0.78 + g * 0.22,
        0.82 + g * 0.05,
        0.88 - g * 0.42,
      );
    }
    if (this.streetLightPoolMat) {
      this.streetLightPoolMat.opacity = g * 0.48;
    }
  }

  _rebuildTrees() {
    while (this.treeGroup.children.length) {
      const c = this.treeGroup.children.pop();
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
    }
    const spots = [];
    const boulders = [];
    for (let z = 3; z < GRID - 3; z++) {
      for (let x = 3; x < GRID - 3; x++) {
        const i = z * GRID + x;
        if (this.road[i] || this.gravelRoad[i] || this.mineRoad[i] || this.bldg[i] || this.zone[i]) continue;
        const h = ((x * 374761393 + z * 668265263) ^ ((x * 17) << 13)) >>> 0;
        if (this.mat[i] === MAT.GRASS && this.height[i] >= 0.7 && this.height[i] <= 4.6) {
          const density = this.forest[i] ? 52 : 11;
          if ((h % 100) < density) {
            const w = this.tileToWorld(x, z);
            spots.push({
              x: w.x, y: this.height[i], z: w.z,
              sc: (this.forest[i] ? 0.92 : 0.76) + ((h >>> 8) % 45) / 100,
            });
          }
        } else if (!this.oceanMask[i] && this.height[i] >= 0.25 && boulders.length < 180) {
          const isRocky = this.height[i] > 2.6 || this.mat[i] === MAT.ROCK;
          const isShoreSand = this.mat[i] === MAT.SAND && (
            (x > 0 && !this.oceanMask[i - 1]) || (x + 1 < GRID && !this.oceanMask[i + 1])
          );
          if ((isRocky && (h % 100) < 16) || (isShoreSand && (h % 100) < 8)) {
            const w = this.tileToWorld(x, z);
            boulders.push({
              x: w.x + (((h >>> 4) % 10) - 5) * 0.24,
              y: this.height[i],
              z: w.z + (((h >>> 9) % 10) - 5) * 0.24,
              sc: 0.48 + ((h >>> 12) % 55) / 100,
              ry: ((h >>> 3) % 360) * 0.01745,
            });
          }
        }
      }
    }

    const dummy = new THREE.Object3D();
    if (spots.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 1.35, 5);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.9, flatShading: true });
      const lowerGeo = new THREE.ConeGeometry(1.22, 2.0, 6);
      const lowerMat = new THREE.MeshStandardMaterial({ color: 0x225828, roughness: 0.88, flatShading: true });
      const upperGeo = new THREE.ConeGeometry(0.86, 1.85, 6);
      const upperMat = new THREE.MeshStandardMaterial({ color: 0x347c38, roughness: 0.82, flatShading: true });

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
      const lowers = new THREE.InstancedMesh(lowerGeo, lowerMat, spots.length);
      const uppers = new THREE.InstancedMesh(upperGeo, upperMat, spots.length);
      trunks.castShadow = true;
      lowers.castShadow = true; lowers.receiveShadow = true;
      uppers.castShadow = true; uppers.receiveShadow = true;

      spots.forEach((s, idx) => {
        dummy.rotation.set(0, (idx * 0.7) % 6.28, 0);
        dummy.scale.set(s.sc, s.sc, s.sc);
        dummy.position.set(s.x, s.y + 0.65 * s.sc, s.z);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(s.x, s.y + 1.95 * s.sc, s.z);
        dummy.updateMatrix();
        lowers.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(s.x, s.y + 3.15 * s.sc, s.z);
        dummy.updateMatrix();
        uppers.setMatrixAt(idx, dummy.matrix);
      });
      trunks.instanceMatrix.needsUpdate = true;
      lowers.instanceMatrix.needsUpdate = true;
      uppers.instanceMatrix.needsUpdate = true;
      this.treeGroup.add(trunks, lowers, uppers);
    }

    if (boulders.length) {
      const bGeo = new THREE.DodecahedronGeometry(0.65, 0);
      const bMat = new THREE.MeshStandardMaterial({ color: 0x6b7482, roughness: 0.92, flatShading: true });
      const bMesh = new THREE.InstancedMesh(bGeo, bMat, boulders.length);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      boulders.forEach((b, idx) => {
        dummy.rotation.set(0.2, b.ry, 0.15);
        dummy.scale.set(b.sc * 1.15, b.sc * 0.78, b.sc);
        dummy.position.set(b.x, b.y + 0.25 * b.sc, b.z);
        dummy.updateMatrix();
        bMesh.setMatrixAt(idx, dummy.matrix);
      });
      bMesh.instanceMatrix.needsUpdate = true;
      this.treeGroup.add(bMesh);
    }
  }

  _rebuildPitProps() {
    while (this.pitPropGroup.children.length) {
      const c = this.pitPropGroup.children.pop();
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
    }
    const cones = [];
    for (let z = 1; z < GRID - 1 && cones.length < 64; z++) {
      for (let x = 1; x < GRID - 1 && cones.length < 64; x++) {
        const i = z * GRID + x;
        if (this.zone[i] !== ZONE.DIG) continue;
        // Place orange safety cones on outer rim corners of active dig pits
        const isEdgeN = this.zone[i - GRID] !== ZONE.DIG;
        const isEdgeS = this.zone[i + GRID] !== ZONE.DIG;
        const isEdgeW = this.zone[i - 1] !== ZONE.DIG;
        const isEdgeE = this.zone[i + 1] !== ZONE.DIG;
        const isCorner = (isEdgeN || isEdgeS) && (isEdgeW || isEdgeE);
        if (!isCorner) continue;
        const w = this.tileToWorld(x, z);
        const ox = isEdgeW ? -2.05 : (isEdgeE ? 2.05 : 0);
        const oz = isEdgeN ? -2.05 : (isEdgeS ? 2.05 : 0);
        cones.push({ x: w.x + ox, y: this.heightAtWorld(w.x + ox, w.z + oz), z: w.z + oz });
      }
    }
    if (!cones.length) return;
    const coneGeo = new THREE.ConeGeometry(0.24, 0.68, 6);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xff6b1a, roughness: 0.55, flatShading: true });
    const baseGeo = new THREE.BoxGeometry(0.52, 0.1, 0.52);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 });
    const cMesh = new THREE.InstancedMesh(coneGeo, coneMat, cones.length);
    const bMesh = new THREE.InstancedMesh(baseGeo, baseMat, cones.length);
    const dummy = new THREE.Object3D();
    cones.forEach((p, idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(p.x, p.y + 0.05, p.z);
      dummy.updateMatrix();
      bMesh.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(p.x, p.y + 0.39, p.z);
      dummy.updateMatrix();
      cMesh.setMatrixAt(idx, dummy.matrix);
    });
    bMesh.instanceMatrix.needsUpdate = true;
    cMesh.instanceMatrix.needsUpdate = true;
    this.pitPropGroup.add(bMesh, cMesh);
  }

  rebuildOverlay(mode = 'zones', crimeField = null, trafficField = null, pollutionField = null) {
    if (!this.overlayMesh) return;
    const pos = [];
    const col = [];
    const digLayerCols = [
      new THREE.Color(0xfbbf24),
      new THREE.Color(0xf59e0b),
      new THREE.Color(0xea580c),
      new THREE.Color(0xdc2626),
    ];
    const cDump = new THREE.Color(0x38bdf8);
    const cCrime = new THREE.Color(0xef4444);
    const cSmogLow = new THREE.Color(0xa855f7);
    const cSmogHigh = new THREE.Color(0x78350f);
    const tmpSmog = new THREE.Color();
    const cIron = new THREE.Color(0xe05834);
    const cCoal = new THREE.Color(0x94a3b8);
    const cOil = new THREE.Color(0xd97706);
    const cRock = new THREE.Color(0xcbd5e1);
    const cForest = new THREE.Color(0x4ade80);
    const cFlowLow = new THREE.Color(0x22d3ee);
    const cFlowMed = new THREE.Color(0xf59e0b);
    const cFlowHigh = new THREE.Color(0xef4444);
    const tmpFlow = new THREE.Color();

    const pushTile = (wx, wz, y, r, color) => {
      const x0 = wx - r, x1 = wx + r, z0 = wz - r, z1 = wz + r;
      pos.push(x0, y, z0, x0, y, z1, x1, y, z0, x1, y, z0, x0, y, z1, x1, y, z1);
      for (let k = 0; k < 6; k++) col.push(color.r, color.g, color.b);
    };

    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const i = z * GRID + x;
        const w = this.tileToWorld(x, z);
        if (mode === 'traffic' && (this.road[i] || this.gravelRoad[i])) {
          const fl = trafficField ? (trafficField[i] || 0) : 0;
          if (fl < 32) {
            tmpFlow.copy(cFlowLow).lerp(cFlowMed, fl / 32);
          } else {
            tmpFlow.copy(cFlowMed).lerp(cFlowHigh, Math.min(1, (fl - 32) / 48));
          }
          pushTile(w.x, w.z, this.height[i] + 0.16, TILE * 0.42, tmpFlow);
        } else if (mode === 'crime' && crimeField && crimeField[i] > 10) {
          pushTile(w.x, w.z, Math.max(SEA_LEVEL + 0.08, this.height[i] + 0.16), TILE * 0.45, cCrime);
        } else if (mode === 'pollution' && pollutionField && pollutionField[i] > 8) {
          tmpSmog.copy(cSmogLow).lerp(cSmogHigh, Math.min(1, (pollutionField[i] - 8) / 45));
          pushTile(w.x, w.z, Math.max(SEA_LEVEL + 0.08, this.height[i] + 0.18), TILE * 0.46, tmpSmog);
        } else if (mode === 'resources') {
          let rc = null;
          if (this.ore[i] === MAT.IRON) rc = cIron;
          else if (this.ore[i] === MAT.COAL) rc = cCoal;
          else if (this.ore[i] === MAT.OIL_SANDS) rc = cOil;
          else if (this.ore[i] === MAT.ROCK) rc = cRock;
          else if (this.forest[i]) rc = cForest;
          if (rc) pushTile(w.x, w.z, Math.max(SEA_LEVEL + 0.08, this.height[i] + 0.18), TILE * 0.44, rc);
        } else if (this.zone[i] === ZONE.DIG) {
          const rem = Math.max(1, Math.min(4, Math.ceil((this.height[i] - this.targetH[i]) / 1.0)));
          pushTile(w.x, w.z, this.height[i] + 0.16, TILE * 0.44, digLayerCols[rem - 1]);
          if (rem >= 2) {
            pushTile(w.x, w.z, this.height[i] + 0.24, TILE * (0.44 - rem * 0.05), digLayerCols[Math.min(3, rem)]);
          }
        } else if (this.zone[i] === ZONE.DUMP) {
          pushTile(w.x, w.z, Math.max(SEA_LEVEL + 0.08, this.height[i] + 0.16), TILE * 0.45, cDump);
        }
      }
    }
    const geo = this.overlayMesh.geometry;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
    geo.computeBoundingSphere();
    this.overlayDirty = false;
    this._rebuildPitProps();
  }

  setDigZone(x, z, depthLayers = 2, pitId = 0) {
    if (!this.inBounds(x, z)) return false;
    const i = this.idx(x, z);
    if (this.bldg[i] || this.oceanMask[i] || this.road[i] || this.gravelRoad[i]) return false;
    let adjOcean = false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (this.inBounds(nx, nz) && this.oceanMask[this.idx(nx, nz)]) adjOcean = true;
    }
    const minFloor = adjOcean ? 0.5 : -3.5;
    const tgt = Math.max(minFloor, Math.round((this.height[i] - Math.max(1, Math.min(4, depthLayers))) * 4) / 4);
    if (tgt >= this.height[i] - 0.15) return false;
    this.zone[i] = ZONE.DIG;
    this.targetH[i] = tgt;
    if (pitId) this.pitId[i] = pitId;
    this.modified[i] = 1;
    this.overlayDirty = true;
    return true;
  }

  setDigRect(ax, az, bx, bz, depthLayers = 3) {
    const x0 = Math.max(1, Math.min(ax, bx));
    const x1 = Math.min(GRID - 2, Math.max(ax, bx));
    const z0 = Math.max(1, Math.min(az, bz));
    const z1 = Math.min(GRID - 2, Math.max(az, bz));

    const pid = this.pitSeq++;
    let count = 0;
    let sumH = 0;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (this.setDigZone(x, z, depthLayers, pid)) {
          count++;
          sumH += this.height[this.idx(x, z)];
        }
      }
    }
    if (!count) return { ok: false, count: 0 };

    let entryX = x0, entryZ = z1, bestScore = 1e9;
    const cx = (GRID >> 1) - 1, cz = (GRID >> 1) + 1;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (x !== x0 && x !== x1 && z !== z0 && z !== z1) continue;
        if (this.zone[this.idx(x, z)] !== ZONE.DIG) continue;
        let dRoad = Math.hypot(x - cx, z - cz);
        for (let r = 1; r <= 4; r++) {
          for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
            const nx = x + dx, nz = z + dz;
            // Prefer Utility Haul Roads & Mine Ramps (NEVER City Streets!) when placing pit ramps
            if (this.inBounds(nx, nz) && (this.gravelRoad[this.idx(nx, nz)] || this.mineRoad[this.idx(nx, nz)])) {
              dRoad = Math.min(dRoad, r * 0.5);
            }
          }
        }
        if (dRoad < bestScore) { bestScore = dRoad; entryX = x; entryZ = z; }
      }
    }

    const rampPath = [];
    const rampSet = new Set();
    const pushRamp = (rx, rz) => {
      const k = `${rx},${rz}`;
      if (!rampSet.has(k) && this.inBounds(rx, rz) && this.zone[this.idx(rx, rz)] === ZONE.DIG) {
        rampSet.add(k);
        rampPath.push({ x: rx, z: rz });
      }
    };
    const wSpan = x1 - x0 + 1;
    const hSpan = z1 - z0 + 1;
    pushRamp(entryX, entryZ);
    if (entryZ === z0 || entryZ === z1) {
      const xDir = (entryX - x0) <= (x1 - entryX) ? 1 : -1;
      const farX = xDir > 0 ? x1 : x0;
      const zDir = entryZ === z0 ? 1 : -1;
      const farZ = zDir > 0 ? z1 : z0;
      for (let x = entryX; x !== farX + xDir; x += xDir) pushRamp(x, entryZ);
      for (let z = entryZ + zDir; z !== farZ + zDir; z += zDir) pushRamp(farX, z);
      if (wSpan >= 3 && hSpan >= 3) {
        const midZ = Math.round((z0 + z1) * 0.5);
        for (let x = farX - xDir; x !== Math.round((x0 + x1) * 0.5) - xDir; x -= xDir) pushRamp(x, farZ);
        pushRamp(Math.round((x0 + x1) * 0.5), midZ);
      }
    } else {
      const zDir = (entryZ - z0) <= (z1 - entryZ) ? 1 : -1;
      const farZ = zDir > 0 ? z1 : z0;
      const xDir = entryX === x0 ? 1 : -1;
      const farX = xDir > 0 ? x1 : x0;
      for (let z = entryZ; z !== farZ + zDir; z += zDir) pushRamp(entryX, z);
      for (let x = entryX + xDir; x !== farX + xDir; x += xDir) pushRamp(x, farZ);
      if (wSpan >= 3 && hSpan >= 3) {
        const midX = Math.round((x0 + x1) * 0.5);
        for (let z = farZ - zDir; z !== Math.round((z0 + z1) * 0.5) - zDir; z -= zDir) pushRamp(farX, z);
        pushRamp(midX, Math.round((z0 + z1) * 0.5));
      }
    }

    const rampAxis = new Map();
    for (let k = 0; k < rampPath.length; k++) {
      const p = rampPath[k];
      const prev = rampPath[k - 1];
      const next = rampPath[k + 1];
      const ew = (prev && prev.z === p.z) || (next && next.z === p.z);
      const ns = (prev && prev.x === p.x) || (next && next.x === p.x);
      rampAxis.set(`${p.x},${p.z}`, ew && ns ? 3 : (ns ? 2 : 1));
    }

    this.markMineRoad(entryX, entryZ, rampAxis.get(`${entryX},${entryZ}`) || 1);
    const outDirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    let bestOut = null, bestOutD = 1e9;
    for (const [dx, dz] of outDirs) {
      const nx = entryX + dx, nz = entryZ + dz;
      if (!this.inBounds(nx, nz)) continue;
      if (nx >= x0 && nx <= x1 && nz >= z0 && nz <= z1) continue;
      const ni = this.idx(nx, nz);
      if (this.bldg[ni] || this.oceanMask[ni] || this.road[ni]) continue;
      const d = Math.hypot(nx - cx, nz - cz);
      if (d < bestOutD) { bestOutD = d; bestOut = { x: nx, z: nz, axis: dx !== 0 ? 1 : 2 }; }
    }
    if (bestOut && !this.road[this.idx(bestOut.x, bestOut.z)] && !this.gravelRoad[this.idx(bestOut.x, bestOut.z)]) {
      this.markMineRoad(bestOut.x, bestOut.z, bestOut.axis);
    }

    const pit = {
      id: pid, x0, z0, x1, z1,
      entryX, entryZ, depthLayers,
      baseH: sumH / count,
      rampOrder: rampPath, rampSet, rampAxis,
    };
    this.pits.set(pid, pit);
    this.dirty = true;
    return { ok: true, count, pitId: pid, w: x1 - x0 + 1, h: z1 - z0 + 1, depthLayers };
  }

  setDumpRect(ax, az, bx, bz) {
    const x0 = Math.max(1, Math.min(ax, bx));
    const x1 = Math.min(GRID - 2, Math.max(ax, bx));
    const z0 = Math.max(1, Math.min(az, bz));
    const z1 = Math.min(GRID - 2, Math.max(az, bz));
    let count = 0;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (this.setDumpZone(x, z)) count++;
      }
    }
    return { ok: count > 0, count, w: x1 - x0 + 1, h: z1 - z0 + 1 };
  }

  clearRect(ax, az, bx, bz) {
    const x0 = Math.max(0, Math.min(ax, bx));
    const x1 = Math.min(GRID - 1, Math.max(ax, bx));
    const z0 = Math.max(0, Math.min(az, bz));
    const z1 = Math.min(GRID - 1, Math.max(az, bz));
    let count = 0;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (this.clearZone(x, z)) count++;
      }
    }
    return { ok: count > 0, count };
  }

  markMineRoad(x, z, axis = 0) {
    if (!this.inBounds(x, z)) return false;
    const i = this.idx(x, z);
    if (this.bldg[i] || this.road[i] || this.oceanMask[i]) return false;
    if (!this.mineRoad[i]) {
      this.mineRoad[i] = 1;
      this.stats.mineRoadTiles++;
    }
    if (axis) this.mineRoadAxis[i] = axis;
    let sum = this.height[i], cnt = 1;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (this.inBounds(nx, nz)) {
        const ni = this.idx(nx, nz);
        if (this.road[ni] || this.mineRoad[ni]) { sum += this.height[ni]; cnt++; }
      }
    }
    if (cnt > 1) {
      const target = this.height[i] * 0.78 + (sum / cnt) * 0.22;
      this.height[i] = Math.round(target * 8) / 8;
    }
    this.modified[i] = 1;
    this.dirty = true;
    return true;
  }

  // Allow player to assign Ocean Expansion Dump Zones ANYWHERE in the ocean or low pits (to backfill or build land bridges!)
  setDumpZone(x, z) {
    if (!this.inBounds(x, z)) return false;
    const i = this.idx(x, z);
    if (this.bldg[i] || this.height[i] >= 1.25) return false;
    this.zone[i] = ZONE.DUMP;
    this.targetH[i] = 1.35;
    this.modified[i] = 1;
    this.overlayDirty = true;
    return true;
  }

  clearZone(x, z) {
    if (!this.inBounds(x, z)) return false;
    const i = this.idx(x, z);
    if (this.zone[i] === ZONE.NONE) return false;
    this.zone[i] = ZONE.NONE;
    this.overlayDirty = true;
    return true;
  }

  // Pick shoreline-adjacent Dump Tile first so island borders & land bridges grow continuously outward from dry land!
  pickShorelineDumpTile(dumpTiles, refX, refZ) {
    if (!dumpTiles.length) return null;
    const border = [];
    for (const p of dumpTiles) {
      let touchesDry = false;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = p.x + dx, nz = p.z + dz;
        if (this.inBounds(nx, nz) && !this.oceanMask[this.idx(nx, nz)] && this.height[this.idx(nx, nz)] >= 0.25) {
          touchesDry = true;
          break;
        }
      }
      if (touchesDry) border.push(p);
    }
    const list = border.length ? border : dumpTiles;
    let best = list[0], bestD = 1e9;
    for (const p of list) {
      const w = this.tileToWorld(p.x, p.z);
      const d = Math.hypot(w.x - refX, w.z - refZ);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  excavateTile(x, z, amount = 0.34) {
    if (!this.inBounds(x, z)) return null;
    const i = this.idx(x, z);
    if (this.oceanMask[i]) {
      this.zone[i] = ZONE.NONE;
      this.overlayDirty = true;
      return null;
    }
    const prevH = this.height[i];
    const tgt = this.targetH[i];
    if (prevH <= tgt + 0.04) {
      this.zone[i] = ZONE.NONE;
      this.overlayDirty = true;
      return null;
    }
    const cut = Math.min(amount, Math.max(0.12, prevH - tgt));
    this.height[i] = Math.max(-3.6, prevH - cut);
    this.stats.excavatedVolume += cut;

    const carvedDepth = Math.max(0, this.origH[i] - this.height[i]);
    let yieldType = 'dirt';
    if (this.ore[i] === MAT.OIL_SANDS) {
      yieldType = 'oilSands';
      this.mat[i] = MAT.OIL_SANDS;
      this.stats.oilSandsMined += Math.round(cut * 16);
    } else if (this.ore[i] === MAT.IRON) {
      yieldType = 'iron';
      this.mat[i] = MAT.IRON;
      this.stats.ironMined += Math.round(cut * 16);
    } else if (this.ore[i] === MAT.COAL) {
      yieldType = 'coal';
      this.mat[i] = MAT.COAL;
      this.stats.coalMined += Math.round(cut * 16);
    } else if (this.ore[i] === MAT.ROCK || carvedDepth >= 2.3) {
      yieldType = 'rock';
      this.mat[i] = carvedDepth >= 2.3 ? MAT.DEEP_ROCK : MAT.ROCK;
      this.stats.rockMined += Math.round(cut * 15);
    } else if (carvedDepth >= 1.35 || prevH > 3.8) {
      yieldType = 'rock';
      this.mat[i] = MAT.ROCK;
      this.stats.rockMined += Math.round(cut * 14);
      this.stats.dirtMined += Math.round(cut * 8);
    } else if (carvedDepth >= 0.45) {
      yieldType = 'dirt';
      this.mat[i] = MAT.CLAY;
      this.stats.dirtMined += Math.round(cut * 18);
    } else {
      yieldType = 'dirt';
      this.mat[i] = MAT.DIRT;
      this.stats.dirtMined += Math.round(cut * 18);
    }

    // Clear forest if excavated
    this.forest[i] = 0;

    // Single-lane auto-carved Mine Ramp Road along planned pit spiral!
    const pid = this.pitId[i];
    if (carvedDepth >= 0.30 && pid) {
      const pit = this.pits.get(pid);
      const key = `${x},${z}`;
      if (pit && pit.rampSet && pit.rampSet.has(key)) {
        this.markMineRoad(x, z, pit.rampAxis.get(key) || 1);
      }
    }

    if (this.height[i] <= tgt + 0.08) {
      this.zone[i] = ZONE.NONE;
    }
    this.modified[i] = 1;
    this.dirty = true;
    return { type: yieldType, units: Math.max(4, Math.round(cut * 16)), cut, depth: carvedDepth };
  }

  dumpTile(x, z, amount = 0.72) {
    if (!this.inBounds(x, z)) return null;
    const i = this.idx(x, z);
    const wasOcean = this.height[i] < 0.25;
    const tgt = this.targetH[i] || 1.35;
    const rise = Math.min(amount, Math.max(0.25, tgt - this.height[i]));
    this.height[i] = Math.min(tgt, this.height[i] + rise);
    this.stats.dumpedVolume += rise;

    if (this.height[i] >= 0.25) {
      this.mat[i] = MAT.LANDFILL;
      this.regrowAge[i] = 1; // Starts natural grass regrowth clock on expanded land!
      if (wasOcean) this.stats.landReclaimed++;
    }
    if (this.height[i] >= tgt - 0.08) {
      this.zone[i] = ZONE.NONE;
    }
    this.modified[i] = 1;
    this.dirty = true;
    return { raised: rise, reclaimed: wasOcean && this.height[i] >= 0.25, newH: this.height[i] };
  }

  layRoad(x, z) {
    if (!this.inBounds(x, z)) return false;
    const i = this.idx(x, z);
    if (this.bldg[i] || this.oceanMask[i] || this.height[i] < 0.2) return false;
    this.road[i] = 1;
    this.gravelRoad[i] = 0;
    this.mineRoad[i] = 0;
    this.forest[i] = 0;
    // Average elevation strictly within City Streets so adjacent Utility Roads never deform curbs
    let sum = this.height[i], cnt = 1;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (this.inBounds(nx, nz) && this.road[this.idx(nx, nz)]) {
        sum += this.height[this.idx(nx, nz)];
        cnt++;
      }
    }
    if (cnt > 1) this.height[i] = this.height[i] * 0.65 + (sum / cnt) * 0.35;
    this.modified[i] = 1;
    this.dirty = true;
    return true;
  }

  // Dedicated Heavy Equipment Utility Haul Road (keeps yellow trucks/excavators strictly off downtown city streets!)
  layGravelRoad(x, z) {
    if (!this.inBounds(x, z)) return false;
    const i = this.idx(x, z);
    if (this.bldg[i] || this.oceanMask[i] || this.height[i] < 0.2) return false;
    this.gravelRoad[i] = 1;
    this.road[i] = 0;
    this.mineRoad[i] = 0;
    this.forest[i] = 0;
    // Average elevation strictly within Utility/Mine Roads so adjacent City Street curbs stay solid
    let sum = this.height[i], cnt = 1;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (this.inBounds(nx, nz) && (this.gravelRoad[this.idx(nx, nz)] || this.mineRoad[this.idx(nx, nz)])) {
        sum += this.height[this.idx(nx, nz)];
        cnt++;
      }
    }
    if (cnt > 1) this.height[i] = this.height[i] * 0.65 + (sum / cnt) * 0.35;
    this.modified[i] = 1;
    this.dirty = true;
    return true;
  }

  canBuildFootprint(x, z, size, allowCoast = false) {
    let minH = 99, maxH = -99, touchesWater = false;
    for (let dz = 0; dz < size; dz++) {
      for (let dx = 0; dx < size; dx++) {
        const tx = x + dx, tz = z + dz;
        if (!this.inBounds(tx, tz)) return false;
        const i = this.idx(tx, tz);
        if (this.bldg[i] || this.road[i] || this.gravelRoad[i] || this.mineRoad[i]) return false;
        const h = this.height[i];
        if (!allowCoast && (this.oceanMask[i] || h < 0.25)) return false;
        if (allowCoast && h < -1.4) return false;
        minH = Math.min(minH, h);
        maxH = Math.max(maxH, h);
      }
    }
    if (allowCoast) {
      for (let dz = -1; dz <= size; dz++) {
        for (let dx = -1; dx <= size; dx++) {
          const tx = x + dx, tz = z + dz;
          if (this.inBounds(tx, tz) && this.oceanMask[this.idx(tx, tz)]) touchesWater = true;
        }
      }
      if (!touchesWater) return false;
    }
    return (maxH - minH) <= 2.6;
  }

  occupyFootprint(x, z, size, bldgId) {
    let sum = 0, cnt = 0;
    for (let dz = 0; dz < size; dz++) {
      for (let dx = 0; dx < size; dx++) {
        const i = this.idx(x + dx, z + dz);
        sum += Math.max(0.55, this.height[i]);
        cnt++;
      }
    }
    const padH = Math.max(0.6, Math.round((sum / cnt) * 4) / 4);
    for (let dz = 0; dz < size; dz++) {
      for (let dx = 0; dx < size; dx++) {
        const i = this.idx(x + dx, z + dz);
        this.height[i] = padH;
        this.bldg[i] = bldgId;
        this.zone[i] = ZONE.NONE;
        this.mineRoad[i] = 0;
        this.gravelRoad[i] = 0;
        this.forest[i] = 0;
        this.mat[i] = MAT.LANDFILL;
        this.modified[i] = 1;
      }
    }
    this.dirty = true;
    return padH;
  }

  // Export ONLY modified tiles as a super-compact sparse delta array (~97% smaller than full 96x96 dump!)
  exportDelta() {
    const out = [];
    for (let i = 0; i < this.modified.length; i++) {
      if (!this.modified[i]) continue;
      // Pack flags: bit 0=road, bit 1=mineRoad, bits 2-3=zone, bits 4-5=mineRoadAxis, bit 6=gravelRoad
      const flags = (this.road[i] ? 1 : 0)
        | (this.mineRoad[i] ? 2 : 0)
        | ((this.zone[i] & 3) << 2)
        | ((this.mineRoadAxis[i] & 3) << 4)
        | (this.gravelRoad[i] ? 64 : 0);
      out.push([i, Math.round(this.height[i] * 4), this.mat[i], flags, Math.round(this.targetH[i] * 4)]);
    }
    return out;
  }

  applyDelta(deltas) {
    if (!Array.isArray(deltas)) return;
    for (const d of deltas) {
      const [i, h4, m, flags, th4] = d;
      if (i < 0 || i >= this.height.length) continue;
      this.height[i] = h4 / 4;
      this.mat[i] = m;
      this.road[i] = (flags & 1) ? 1 : 0;
      this.mineRoad[i] = (flags & 2) ? 1 : 0;
      this.zone[i] = (flags >> 2) & 3;
      this.mineRoadAxis[i] = (flags >> 4) & 3;
      this.gravelRoad[i] = (flags & 64) ? 1 : 0;
      this.targetH[i] = (th4 || 0) / 4;
      this.forest[i] = 0;
      this.modified[i] = 1;
    }
    this.dirty = true;
    this.overlayDirty = true;
  }

  clearFootprint(x, z, size) {
    for (let dz = 0; dz < size; dz++) {
      for (let dx = 0; dx < size; dx++) {
        if (this.inBounds(x + dx, z + dz)) {
          this.bldg[this.idx(x + dx, z + dz)] = 0;
        }
      }
    }
    this.dirty = true;
  }

  // Natural Grass Regrowth on Expanded Dirt/Landfill Areas!
  // Called once per game day (or after expansion): untouched reclaimed dirt adjacent to grass
  // gradually greens over 3–5 days so your expanded island turns into lush buildable land!
  stepGrassRegrowth() {
    let greened = 0;
    const toGreen = [];
    for (let z = 1; z < GRID - 1; z++) {
      for (let x = 1; x < GRID - 1; x++) {
        const i = z * GRID + x;
        if (this.mat[i] !== MAT.LANDFILL) continue;
        if (this.bldg[i] || this.road[i] || this.gravelRoad[i] || this.mineRoad[i] || this.zone[i] !== ZONE.NONE) continue;
        if (this.height[i] < 0.25 || this.oceanMask[i]) continue;

        let adjGrass = 0;
        if (this.mat[i - 1] === MAT.GRASS) adjGrass++;
        if (this.mat[i + 1] === MAT.GRASS) adjGrass++;
        if (this.mat[i - GRID] === MAT.GRASS) adjGrass++;
        if (this.mat[i + GRID] === MAT.GRASS) adjGrass++;

        const step = adjGrass > 0 ? 2 : 1;
        this.regrowAge[i] = Math.min(20, (this.regrowAge[i] || 1) + step);
        if (this.regrowAge[i] >= 5) {
          toGreen.push(i);
        }
      }
    }
    for (const i of toGreen) {
      this.mat[i] = MAT.GRASS;
      this.regrowAge[i] = 0;
      this.modified[i] = 1;
      greened++;
    }
    if (greened > 0) this.dirty = true;
    return greened;
  }

  animateWater(tSec) {
    const wy = SEA_LEVEL + Math.sin(tSec * 1.15) * 0.045;
    if (this.waterMesh) this.waterMesh.position.y = wy;
    if (this.waterOuterMesh) this.waterOuterMesh.position.y = wy;
    if (this.shoreFoamMesh) {
      this.shoreFoamMesh.position.y = SEA_LEVEL + 0.055 + Math.sin(tSec * 1.6) * 0.025;
      this.shoreFoamMesh.material.opacity = 0.34 + 0.24 * (0.5 + 0.5 * Math.sin(tSec * 1.9));
    }
  }
}
