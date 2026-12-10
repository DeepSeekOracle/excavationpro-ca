/* World generation — Operation Sandstorm Open-World Theater (64 KM x 64 KM, 4,096 KM²):
   Five smoothly Bayer-dithered desert biomes (Golden Dunes, Red Rock Canyons, Alkali Salt Flats,
   Basalt Oil Fields, Citadel Highlands), dry wadi riverbeds, lush palm oases, paved highways
   with centerlines, sprawling gridded cities & towns, industrial refineries, military complexes,
   three friendly airfields, three regional command bunkers, and crisp 32x32 pixel props.
   Chunk-level spatial culling keeps 256x256 texture baking blazing fast at 65,536 world scale. */

export const WORLD = 65536;
export const CHUNK = 512;
export const TEX = 256;
export const SEED = 7;

/* ---- Biome Palettes (6-stop sunlit-to-shadow ramps per region) ---- */
const PAL_GOLDEN = [
  [112, 72, 38],  // deep dune trough shadow
  [148, 98, 50],  // shaded slip-face
  [184, 128, 66], // warm desert ochre
  [208, 154, 84], // mid sunlit sand
  [226, 178, 104],// bright golden slope
  [242, 206, 136] // sunlit crest highlight
];
const PAL_REDROCK = [
  [104, 54, 36],  // deep canyon shadow
  [136, 72, 46],  // dark terracotta
  [168, 90, 56],  // red-rock ochre
  [192, 112, 68], // warm vermilion sand
  [212, 138, 86], // sunlit canyon dust
  [228, 166, 110] // bright sandstone crest
];
const PAL_SALT = [
  [158, 148, 128],// shaded salt crust
  [182, 174, 152],// alkali clay
  [204, 198, 178],// sun-bleached flat
  [220, 214, 196],// bright salt pan
  [234, 228, 212],// dazzling alkali
  [244, 240, 226] // pure salt crust highlight
];
const PAL_BASALT = [
  [78, 62, 50],   // dark volcanic dust
  [104, 82, 62],  // basalt gravel
  [134, 102, 72], // dusty scorched sand
  [162, 122, 82], // dry industrial sand
  [186, 144, 96], // warm ridge dust
  [206, 166, 114] // sunlit grit
];
const PAL_HIGHLAND = [
  [98, 66, 46],   // highland shadow
  [128, 86, 56],  // rust plateau
  [158, 108, 68], // burnt sienna sand
  [184, 130, 82], // ochre mesa dust
  [206, 154, 98], // sunlit highland
  [224, 178, 120] // highland crest
];

const ROCK_GOLDEN   = [[166, 112, 74], [130, 86, 58], [88, 58, 42]];
const ROCK_REDROCK  = [[178, 92, 60],  [140, 66, 44], [92, 44, 32]];
const ROCK_BASALT   = [[96, 92, 90],   [68, 66, 68],  [44, 42, 46]];
const SALT_CRACK    = [132, 126, 114];
const WADI_BANK     = [138, 94, 58];
const WADI_SILT     = [118, 86, 58];
const WADI_TRICKLE  = [56, 142, 154];

const ROAD_ASPHALT  = [48, 46, 46];
const ROAD_WEAR     = [58, 54, 52];
const ROAD_DASH     = [224, 178, 72];
const ROAD_WHITE    = [212, 206, 194];
const ROAD_EDGE     = [130, 98, 68];
const SIDEWALK      = [164, 154, 136];
const PLAZA_CONC    = [146, 136, 118];
const PLAZA_GRID    = [134, 124, 108];
const PLAZA_IND     = [112, 110, 104];
const PLAZA_IND_ALT = [98, 96, 92];
const PLAZA_DIRT    = [146, 110, 74];
const DIRT_BY_BIOME = [
  [162, 120, 72],  // Golden Dunes sandy shoulder
  [104, 86, 68],   // Basalt Oil Fields volcanic gravel
  [184, 176, 156], // Alkali Salt Flats pale gravel
  [156, 86, 56],   // Red Rock Canyons terracotta dust
  [136, 96, 66],   // Citadel Highlands ochre earth
];
const WALL_RGB      = [168, 152, 128];
const PARK_GRASS    = [76, 126, 62];
const PARK_DARK     = [54, 96, 46];
const OASIS_DEEP    = [28, 108, 198];
const OASIS_SHAL    = [56, 194, 218];
const OASIS_FOAM    = [224, 248, 255];
const OASIS_SHORE   = [222, 198, 134];
const OASIS_GRASS   = [66, 168, 62];
const OASIS_DARK    = [40, 122, 46];
const OIL_STAIN     = [42, 36, 34];

const ROOF = ['#8A4A38','#786A58','#56504A','#9E6846','#5B6E4A','#965A3E','#4E6274','#6C584A'];

/* ---- Friendly Airfields (Home Base + 2 Forward Operating Bases) ---- */
export const AIRFIELDS = [
  { id: 'home',      name: 'HOME BASE',      x: 7600,  z: 58400, isHome: true  },
  { id: 'fob_mid',   name: 'OASIS FOB',      x: 33200, z: 33800, isHome: false },
  { id: 'fob_north', name: 'NORTHRIDGE FOB', x: 16800, z: 13200, isHome: false },
];
export const BASE  = AIRFIELDS[0];
export const START = { x: BASE.x, z: BASE.z - 800 };

/* ---- 18 Open-World Destructible Settlements (Towns, Major Cities, Refineries, Military) ---- */
export const TOWNS = [
  // SW Golden Dunes (starter theater near Home Base)
  { name: 'HAMLET',             tier: 'town',       region: 'GOLDEN DUNES',      x: 11600, z: 51200, r: 300, seed: 11,  ptsClear: 300 },
  { name: 'DEPOT',              tier: 'military',   region: 'GOLDEN DUNES',      x: 19200, z: 48800, r: 360, seed: 23,  ptsClear: 450 },
  { name: 'MARKET',             tier: 'town',       region: 'GOLDEN DUNES',      x: 13800, z: 39600, r: 380, seed: 37,  ptsClear: 350 },
  { name: 'SUNSCORCH CITY',     tier: 'city',       region: 'GOLDEN DUNES',      x: 25400, z: 43400, r: 740, seed: 53,  ptsClear: 900 },

  // SE Basalt & Oil Fields
  { name: 'DERRICK FIELD',      tier: 'industrial', region: 'BASALT OIL FIELDS', x: 37400, z: 55200, r: 390, seed: 71,  ptsClear: 500 },
  { name: 'PORT MIRAGE',        tier: 'city',       region: 'BASALT OIL FIELDS', x: 51600, z: 52400, r: 800, seed: 89,  ptsClear: 950 },
  { name: 'SCORPION PASS',      tier: 'town',       region: 'BASALT OIL FIELDS', x: 42800, z: 42400, r: 340, seed: 103, ptsClear: 350 },
  { name: 'SULFUR WORKS',       tier: 'industrial', region: 'BASALT OIL FIELDS', x: 56400, z: 38600, r: 380, seed: 119, ptsClear: 500 },

  // Central Alkali Salt Flats
  { name: 'SALTWORK',           tier: 'town',       region: 'ALKALI SALT FLATS', x: 24800, z: 29200, r: 350, seed: 137, ptsClear: 350 },
  { name: 'OASIS METRO',        tier: 'city',       region: 'ALKALI SALT FLATS', x: 44400, z: 28400, r: 840, seed: 151, ptsClear: 1000 },
  { name: 'RADAR RIDGE',        tier: 'military',   region: 'ALKALI SALT FLATS', x: 35800, z: 21200, r: 360, seed: 167, ptsClear: 480 },

  // NW Red Rock Canyons
  { name: 'MESA VERDE',         tier: 'town',       region: 'RED ROCK CANYONS',  x: 8800,  z: 28200, r: 340, seed: 181, ptsClear: 350 },
  { name: 'REDROCK CITY',       tier: 'city',       region: 'RED ROCK CANYONS',  x: 15200, z: 21400, r: 780, seed: 197, ptsClear: 950 },
  { name: 'IRON CANYON',        tier: 'industrial', region: 'RED ROCK CANYONS',  x: 7600,  z: 10600, r: 380, seed: 211, ptsClear: 500 },

  // Northern Citadel Highlands
  { name: 'DUSTLINE FORT',      tier: 'military',   region: 'CITADEL HIGHLANDS', x: 28600, z: 11400, r: 400, seed: 229, ptsClear: 520 },
  { name: 'BLACKGOLD REFINERY', tier: 'industrial', region: 'CITADEL HIGHLANDS', x: 43800, z: 15400, r: 420, seed: 241, ptsClear: 550 },
  { name: 'KHARTOUM BASE',      tier: 'military',   region: 'CITADEL HIGHLANDS', x: 56800, z: 23400, r: 400, seed: 257, ptsClear: 520 },
  { name: 'CITADEL CAPITAL',    tier: 'city',       region: 'CITADEL HIGHLANDS', x: 52800, z: 11200, r: 920, seed: 277, ptsClear: 1200 },
];

/* ---- 3 Regional Command Bunkers (destroying any unlocks extraction; all 3 = Theater Mastery!) ---- */
export const BUNKERS = [
  { id: 'alpha',   name: 'ALPHA BUNKER', x: 56400, z: 46400, region: 'BASALT OIL FIELDS', pts: 750 },
  { id: 'bravo',   name: 'BRAVO BUNKER', x: 9200,  z: 17200, region: 'RED ROCK CANYONS',  pts: 750 },
  { id: 'citadel', name: 'CITADEL HQ',   x: 59600, z: 6200,  region: 'CITADEL HIGHLANDS', pts: 1000 },
];
export const BUNKER = BUNKERS[2]; // backwards-compat primary reference

/* ---- 14 Desert Oases ---- */
export const OASES = [
  { x: 15200, z: 53600, r: 195, seed: 101 },
  { x: 21200, z: 36400, r: 220, seed: 202 },
  { x: 30400, z: 50200, r: 200, seed: 303 },
  { x: 45200, z: 56200, r: 210, seed: 404 },
  { x: 48600, z: 36200, r: 235, seed: 505 },
  { x: 38200, z: 31600, r: 245, seed: 606 },
  { x: 47200, z: 25400, r: 190, seed: 707 },
  { x: 31200, z: 26600, r: 185, seed: 808 },
  { x: 18600, z: 31200, r: 215, seed: 909 },
  { x: 6400,  z: 36800, r: 195, seed: 1010 },
  { x: 22200, z: 16200, r: 205, seed: 1111 },
  { x: 36400, z: 12800, r: 190, seed: 1212 },
  { x: 48400, z: 19200, r: 185, seed: 1313 },
  { x: 59800, z: 31200, r: 180, seed: 1414 },
];

export const FLAK = [
  { x: 15200, z: 49400 },
  { x: 29400, z: 42200 },
];

/* ---- Interconnected 64 KM Desert Highway Network ---- */
export const ROADS = [
  // SW starter corridor
  [BASE.x, BASE.z - 700, TOWNS[0].x, TOWNS[0].z],
  [TOWNS[0].x, TOWNS[0].z, TOWNS[1].x, TOWNS[1].z],
  [TOWNS[0].x, TOWNS[0].z, TOWNS[2].x, TOWNS[2].z],
  [TOWNS[1].x, TOWNS[1].z, TOWNS[3].x, TOWNS[3].z],
  [TOWNS[2].x, TOWNS[2].z, TOWNS[3].x, TOWNS[3].z],
  // SE oil & mirage corridor
  [TOWNS[1].x, TOWNS[1].z, TOWNS[4].x, TOWNS[4].z],
  [TOWNS[4].x, TOWNS[4].z, TOWNS[5].x, TOWNS[5].z],
  [TOWNS[3].x, TOWNS[3].z, TOWNS[6].x, TOWNS[6].z],
  [TOWNS[4].x, TOWNS[4].z, TOWNS[6].x, TOWNS[6].z],
  [TOWNS[5].x, TOWNS[5].z, BUNKERS[0].x, BUNKERS[0].z],
  [BUNKERS[0].x, BUNKERS[0].z, TOWNS[7].x, TOWNS[7].z],
  [TOWNS[6].x, TOWNS[6].z, TOWNS[7].x, TOWNS[7].z],
  // Central salt flats & Oasis FOB hub
  [TOWNS[3].x, TOWNS[3].z, AIRFIELDS[1].x, AIRFIELDS[1].z],
  [TOWNS[6].x, TOWNS[6].z, AIRFIELDS[1].x, AIRFIELDS[1].z],
  [TOWNS[8].x, TOWNS[8].z, AIRFIELDS[1].x, AIRFIELDS[1].z],
  [AIRFIELDS[1].x, AIRFIELDS[1].z, TOWNS[9].x, TOWNS[9].z],
  [AIRFIELDS[1].x, AIRFIELDS[1].z, TOWNS[10].x, TOWNS[10].z],
  [TOWNS[7].x, TOWNS[7].z, TOWNS[9].x, TOWNS[9].z],
  [TOWNS[9].x, TOWNS[9].z, TOWNS[10].x, TOWNS[10].z],
  // NW red rock canyons & Northridge FOB
  [TOWNS[2].x, TOWNS[2].z, TOWNS[11].x, TOWNS[11].z],
  [TOWNS[11].x, TOWNS[11].z, TOWNS[8].x, TOWNS[8].z],
  [TOWNS[11].x, TOWNS[11].z, TOWNS[12].x, TOWNS[12].z],
  [TOWNS[8].x, TOWNS[8].z, TOWNS[12].x, TOWNS[12].z],
  [TOWNS[12].x, TOWNS[12].z, BUNKERS[1].x, BUNKERS[1].z],
  [BUNKERS[1].x, BUNKERS[1].z, TOWNS[13].x, TOWNS[13].z],
  [TOWNS[12].x, TOWNS[12].z, AIRFIELDS[2].x, AIRFIELDS[2].z],
  [TOWNS[13].x, TOWNS[13].z, AIRFIELDS[2].x, AIRFIELDS[2].z],
  // Northern Citadel Highlands & Grand Metropolis
  [AIRFIELDS[2].x, AIRFIELDS[2].z, TOWNS[14].x, TOWNS[14].z],
  [TOWNS[10].x, TOWNS[10].z, TOWNS[14].x, TOWNS[14].z],
  [TOWNS[14].x, TOWNS[14].z, TOWNS[15].x, TOWNS[15].z],
  [TOWNS[10].x, TOWNS[10].z, TOWNS[15].x, TOWNS[15].z],
  [TOWNS[9].x, TOWNS[9].z, TOWNS[16].x, TOWNS[16].z],
  [TOWNS[15].x, TOWNS[15].z, TOWNS[17].x, TOWNS[17].z],
  [TOWNS[16].x, TOWNS[16].z, TOWNS[17].x, TOWNS[17].z],
  [TOWNS[17].x, TOWNS[17].z, BUNKERS[2].x, BUNKERS[2].z],
];

/* Precomputed road segment bounding boxes for fast culling */
const ROAD_META = ROADS.map(r => {
  const dx = r[2] - r[0], dz = r[3] - r[1];
  const l2 = dx*dx + dz*dz || 1;
  return {
    x1: r[0], z1: r[1], x2: r[2], z2: r[3], dx, dz, l2, len: Math.sqrt(l2),
    minX: Math.min(r[0], r[2]) - 24, maxX: Math.max(r[0], r[2]) + 24,
    minZ: Math.min(r[1], r[3]) - 24, maxZ: Math.max(r[1], r[3]) + 24
  };
});

/* deterministic little RNG */
function mulberry(a){
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function hex2rgb(h){
  return [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];
}
const ROOF_RGB = ROOF.map(hex2rgb);
const BAYER = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]].map(r => r.map(v => (v + 0.5) / 16));

/* ---- Non-overlapping architectural layout generator per settlement tier ---- */
function generateSettlementBuildings(t, townIdx){
  const rnd = mulberry(t.seed * 131 + 17);
  const out = [];

  if (t.tier === 'city'){
    // Gridded sprawling metropolis with wide boulevards, downtown skyscrapers, midtown apartments, outer industrial ring
    const cell = 116;
    const halfCells = Math.floor((t.r * 0.96) / cell);
    for (let gz = -halfCells; gz <= halfCells; gz++){
      for (let gx = -halfCells; gx <= halfCells; gx++){
        // Keep central monument plaza clear
        if (Math.abs(gx) === 0 && Math.abs(gz) === 0) continue;
        // Center of cell, offset slightly away from main boulevards
        const cx = t.x + gx * cell + (gx >= 0 ? 16 : -16);
        const cz = t.z + gz * cell + (gz >= 0 ? 16 : -16);
        const dist = Math.hypot(cx - t.x, cz - t.z);
        if (dist > t.r * 0.96) continue;
        // Leave occasional urban plazas/parks & avenues
        const normD = dist / t.r;
        if (normD > 0.72 && rnd() < 0.42) continue;
        if (normD > 0.35 && normD <= 0.72 && rnd() < 0.22) continue;

        let kind, w, d, h, pts, volatile = false;
        if (normD < 0.36){
          // Downtown skyscraper & office core
          const p = rnd();
          if (p < 0.52){
            kind = 'skyscraper';
            w = 42 + Math.round(rnd() * 18);
            d = 42 + Math.round(rnd() * 18);
            h = 54 + Math.round(rnd() * 30);
            pts = 60;
          } else if (p < 0.86){
            kind = 'office';
            w = 44 + Math.round(rnd() * 16);
            d = 38 + Math.round(rnd() * 16);
            h = 34 + Math.round(rnd() * 14);
            pts = 45;
          } else {
            kind = 'radarTower';
            w = 34; d = 34; h = 42;
            pts = 55;
          }
        } else if (normD < 0.68){
          // Midtown commercial & residential blocks
          const p = rnd();
          if (p < 0.32){
            kind = 'office';
            w = 40 + Math.round(rnd() * 14);
            d = 34 + Math.round(rnd() * 14);
            h = 30 + Math.round(rnd() * 12);
            pts = 40;
          } else if (p < 0.64){
            kind = 'apartment';
            w = 40 + Math.round(rnd() * 16);
            d = 32 + Math.round(rnd() * 14);
            h = 26 + Math.round(rnd() * 10);
            pts = 32;
          } else if (p < 0.86){
            kind = 'shop';
            w = 38 + Math.round(rnd() * 14);
            d = 30 + Math.round(rnd() * 12);
            h = 14;
            pts = 26;
          } else {
            kind = 'powerPlant';
            w = 50; d = 42; h = 38;
            pts = 55;
          }
        } else {
          // Outer industrial, fuel depot, and residential suburbs
          const p = rnd();
          if (p < 0.24){
            kind = 'fuelDepot';
            w = 46; d = 38; h = 24;
            pts = 50; volatile = true;
          } else if (p < 0.56){
            kind = 'warehouse';
            w = 44 + Math.round(rnd() * 14);
            d = 34 + Math.round(rnd() * 12);
            h = 16;
            pts = 30;
          } else if (p < 0.78){
            kind = 'house';
            w = 34 + Math.round(rnd() * 14);
            d = 28 + Math.round(rnd() * 12);
            h = 14;
            pts = 24;
          } else {
            kind = 'shop';
            w = 36 + Math.round(rnd() * 12);
            d = 28 + Math.round(rnd() * 10);
            h = 14;
            pts = 26;
          }
        }
        const bx = Math.round(cx - w/2 + (rnd() - 0.5) * 14);
        const bz = Math.round(cz - d/2 + (rnd() - 0.5) * 14);
        const roofIdx = Math.floor(rnd() * ROOF.length);
        out.push({
          x: bx, z: bz, w, d, h, kind, townIdx, pts, volatile,
          key: bx + ',' + bz,
          roof: ROOF[roofIdx], roofIdx, lit: rnd() > 0.3
        });
      }
    }
    return out;
  }

  if (t.tier === 'industrial' || t.tier === 'military'){
    // Structured compound grid with fuel silos, power plants, warehouses, radar towers
    const cell = 94;
    const halfCells = Math.floor((t.r * 0.88) / cell);
    for (let gz = -halfCells; gz <= halfCells; gz++){
      for (let gx = -halfCells; gx <= halfCells; gx++){
        if (gx === 0 && gz === 0) continue;
        const cx = t.x + gx * cell + (gx >= 0 ? 12 : -12);
        const cz = t.z + gz * cell + (gz >= 0 ? 12 : -12);
        const dist = Math.hypot(cx - t.x, cz - t.z);
        if (dist > t.r * 0.92) continue;
        if (rnd() < 0.24) continue;

        let kind, w, d, h, pts, volatile = false;
        const p = rnd();
        if (t.tier === 'industrial'){
          if (p < 0.42){ kind = 'fuelDepot'; w = 48; d = 40; h = 24; pts = 50; volatile = true; }
          else if (p < 0.68){ kind = 'powerPlant'; w = 52; d = 42; h = 38; pts = 55; }
          else if (p < 0.90){ kind = 'warehouse'; w = 46; d = 34; h = 17; pts = 32; }
          else { kind = 'radarTower'; w = 34; d = 34; h = 42; pts = 55; }
        } else {
          if (p < 0.36){ kind = 'warehouse'; w = 48; d = 36; h = 17; pts = 34; }
          else if (p < 0.58){ kind = 'fuelDepot'; w = 44; d = 36; h = 24; pts = 48; volatile = true; }
          else if (p < 0.78){ kind = 'radarTower'; w = 34; d = 34; h = 42; pts = 55; }
          else { kind = 'apartment'; w = 42; d = 32; h = 26; pts = 34; }
        }
        const bx = Math.round(cx - w/2 + (rnd() - 0.5) * 10);
        const bz = Math.round(cz - d/2 + (rnd() - 0.5) * 10);
        const roofIdx = Math.floor(rnd() * ROOF.length);
        out.push({
          x: bx, z: bz, w, d, h, kind, townIdx, pts, volatile,
          key: bx + ',' + bz,
          roof: ROOF[roofIdx], roofIdx, lit: rnd() > 0.35
        });
      }
    }
    return out;
  }

  // Standard desert town: clean grid around central paved crossroads & plaza
  const cell = 84;
  const halfCells = Math.floor((t.r * 0.92) / cell);
  for (let gz = -halfCells; gz <= halfCells; gz++){
    for (let gx = -halfCells; gx <= halfCells; gx++){
      if (gx === 0 && gz === 0) continue;
      const cx = t.x + gx * cell + (gx >= 0 ? 14 : -14);
      const cz = t.z + gz * cell + (gz >= 0 ? 14 : -14);
      const dist = Math.hypot(cx - t.x, cz - t.z);
      if (dist > t.r * 0.94) continue;
      if (rnd() < 0.22) continue;

      const p = rnd();
      let kind, w, d, h, pts, volatile = false;
      if (p < 0.42){ kind = 'house'; w = 34 + Math.round(rnd()*12); d = 28 + Math.round(rnd()*10); h = 14; pts = 24; }
      else if (p < 0.66){ kind = 'shop'; w = 36 + Math.round(rnd()*12); d = 28 + Math.round(rnd()*10); h = 14; pts = 26; }
      else if (p < 0.84){ kind = 'apartment'; w = 38 + Math.round(rnd()*12); d = 30 + Math.round(rnd()*10); h = 26; pts = 32; }
      else if (p < 0.94){ kind = 'warehouse'; w = 42 + Math.round(rnd()*10); d = 32 + Math.round(rnd()*10); h = 16; pts = 30; }
      else { kind = 'fuelDepot'; w = 42; d = 34; h = 22; pts = 45; volatile = true; }

      const bx = Math.round(cx - w/2 + (rnd() - 0.5) * 12);
      const bz = Math.round(cz - d/2 + (rnd() - 0.5) * 12);
      const roofIdx = Math.floor(rnd() * ROOF.length);
      out.push({
        x: bx, z: bz, w, d, h, kind, townIdx, pts, volatile,
        key: bx + ',' + bz,
        roof: ROOF[roofIdx], roofIdx, lit: rnd() > 0.35
      });
    }
  }
  return out;
}

const TOWN_RECTS = TOWNS.map((t, ti) => {
  const list = generateSettlementBuildings(t, ti);
  t.totalBuildings = list.length;
  return list;
});

export function townBuildingKeys(ti){
  const list = TOWN_RECTS[ti];
  return list ? list.map(r => r.key) : [];
}

export function townTotalBuildings(ti){
  const list = TOWN_RECTS[ti];
  return list ? list.length : 0;
}

export function totalWorldBuildings(){
  let n = 0;
  for (let i = 0; i < TOWN_RECTS.length; i++) n += TOWN_RECTS[i].length;
  return n;
}

/* ---- Noise ---- */
function h2(ix, iy, seed){
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, seed){
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx*fx*(3-2*fx), sy = fy*fy*(3-2*fy);
  const a = h2(ix,iy,seed), b = h2(ix+1,iy,seed), c = h2(ix,iy+1,seed), d = h2(ix+1,iy+1,seed);
  return (a*(1-sx)+b*sx)*(1-sy) + (c*(1-sx)+d*sx)*sy;
}
function fbm(x, y, seed, oct){
  let v = 0, amp = 0.5, f = 1;
  for (let i=0;i<oct;i++){ v += vnoise(x*f, y*f, seed+i*101)*amp; amp *= 0.5; f *= 2; }
  return v;
}

function distSegInfo(px, pz, r){
  let t = ((px - r.x1)*r.dx + (pz - r.z1)*r.dz) / r.l2;
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  const qx = r.x1 + r.dx*t, qz = r.z1 + r.dz*t;
  return { d: Math.hypot(px - qx, pz - qz), along: t * r.len };
}

/* ---- Biome classification (smoothly warped regional geography) ---- */
const BIOME_CENTERS = [
  { id: 0, name: 'GOLDEN DUNES',      x: 16000, z: 50000 },
  { id: 1, name: 'BASALT OIL FIELDS', x: 50000, z: 48000 },
  { id: 2, name: 'ALKALI SALT FLATS', x: 34000, z: 30000 },
  { id: 3, name: 'RED ROCK CANYONS',  x: 12000, z: 20000 },
  { id: 4, name: 'CITADEL HIGHLANDS', x: 48000, z: 12000 },
];

function biomeIdAt(wx, wz, bayer){
  // Smooth organic biome boundaries via low-frequency FBM warp + Bayer dither
  const jx = (vnoise(wx * 0.00014, wz * 0.00014, SEED + 41) - 0.5) * 9500;
  const jz = (vnoise(wx * 0.00014 + 17.3, wz * 0.00014 + 9.1, SEED + 59) - 0.5) * 9500;
  const px = wx + jx, pz = wz + jz;
  let best = 0, bestD = 1e18, sec = 0, secD = 1e18;
  for (let i = 0; i < BIOME_CENTERS.length; i++){
    const c = BIOME_CENTERS[i];
    const dx = px - c.x, dz = pz - c.z;
    const d = dx*dx + dz*dz;
    if (d < bestD){ secD = bestD; sec = best; bestD = d; best = i; }
    else if (d < secD){ secD = d; sec = i; }
  }
  if (bayer != null){
    const d1 = Math.sqrt(bestD), d2 = Math.sqrt(secD);
    const gap = (d2 - d1) / 1400; // 1400u dithered biome transition zone
    if (gap < 1 && bayer > 0.5 + gap * 0.5) return sec;
  }
  return best;
}

export function biomeAt(wx, wz){
  return BIOME_CENTERS[biomeIdAt(wx, wz, null)].name;
}

/* ---- Terrain sampler (with optional chunk-culled context for ultra-fast baking) ---- */
const FULL_CTX = {
  bunkers: BUNKERS,
  airfields: AIRFIELDS,
  towns: TOWNS.map((t, i) => ({ t, ti: i, rects: TOWN_RECTS[i] })),
  oases: OASES,
  roads: ROAD_META,
};

function sampleBaseGround(wx, wz, bayer){
  const bid = biomeIdAt(wx, wz, bayer);

  // Winding dry canyon wadi riverbeds (in Golden Dunes, Red Rock Canyons, and Highlands)
  if (bid === 0 || bid === 3 || bid === 4){
    const wadiN = fbm(wx * 0.00048 + 3.1, wz * 0.00048 + 8.7, SEED + 149, 2);
    const wadiBand = Math.abs(wadiN - 0.5);
    if (wadiBand < 0.017){
      if (wadiBand < 0.0038 && bid !== 4){
        // Occasional turquoise seasonal desert stream trickle inside deep wadis
        const wet = vnoise(wx * 0.004, wz * 0.004, SEED + 173);
        if (wet > 0.62) return WADI_TRICKLE;
      }
      if (wadiBand < 0.011) return WADI_SILT;
      return (wadiBand > 0.014 && bayer > 0.5) ? PAL_GOLDEN[1] : WADI_BANK;
    }
  }

  // Alkali Salt Flats: sun-bleached flat pan with subtle polygonal dry-lake cracks!
  if (bid === 2){
    const warp = fbm(wx * 0.0028, wz * 0.0028, SEED + 19, 2);
    const crackA = Math.abs(Math.sin((wx * 0.022 + warp * 4.2)) + Math.cos((wz * 0.022 - warp * 3.8)));
    const crackB = Math.abs(Math.sin(((wx + wz) * 0.016 - warp * 3.5)));
    if (crackA < 0.09 || crackB < 0.055) return SALT_CRACK;
    const fine = vnoise(wx * 0.06, wz * 0.06, SEED + 29);
    const band = Math.sin((wx * 0.4 + wz * 0.9) * 0.014 + warp * 2.2) * 0.35 + 0.55 + (fine - 0.5) * 0.16;
    const v = Math.max(0, Math.min(0.999, band));
    const sc = v * (PAL_SALT.length - 1);
    const bi = Math.floor(sc);
    return PAL_SALT[Math.min(PAL_SALT.length - 1, bi + ((sc - bi) > bayer ? 1 : 0))];
  }

  // Terraced canyon rock / basalt ridge outcrops
  const rockScale = bid === 3 ? 0.0056 : 0.0068;
  const rockMask = fbm(wx * rockScale + 31.7, wz * rockScale + 11.3, SEED + 77, 2);
  const rockThresh = bid === 3 ? 0.64 : (bid === 1 ? 0.67 : (bid === 4 ? 0.68 : 0.74));
  if (rockMask > rockThresh){
    const rf = (rockMask - rockThresh) * 14;
    const k = Math.min(2, Math.floor(rf + (bayer - 0.5) * 0.35));
    const rpal = bid === 3 ? ROCK_REDROCK : (bid === 1 || bid === 4 ? ROCK_BASALT : ROCK_GOLDEN);
    return rpal[Math.max(0, k)];
  }

  // Broad wind ridges (~1.2 km) with fine ripples on the face. The old 260 m sine read as stripes from the air.
  const warp = fbm(wx * 0.0032, wz * 0.0032, SEED + 3, 2);
  const band = Math.sin((wx * 0.46 + wz * 0.62) * 0.0064 + warp * 2.2);
  const ripple = Math.sin((wx * 0.9 - wz * 0.48) * 0.048 + warp * 2.6) * 0.055;
  const fine = vnoise(wx * 0.085, wz * 0.085, SEED + 9);

  let v = band * 0.5 + 0.5 + ripple + (fine - 0.5) * 0.09;
  v = Math.max(0, Math.min(0.999, v));
  const pal = bid === 3 ? PAL_REDROCK : (bid === 1 ? PAL_BASALT : (bid === 4 ? PAL_HIGHLAND : PAL_GOLDEN));
  const scaled = v * (pal.length - 1);
  const baseIdx = Math.floor(scaled);
  const frac = scaled - baseIdx;
  const idx = Math.min(pal.length - 1, baseIdx + (frac > bayer ? 1 : 0));
  return pal[idx];
}

export function sampleTerrain(wx, wz, bx, bz, ctx){
  const C = ctx || FULL_CTX;
  const bayer = BAYER[((bz || 0) & 3)][((bx || 0) & 3)];

  // 1. Friendly Airfield graded aprons (biome-blended gravel edge so runways sit naturally on salt/sand/rock)
  for (let ai = 0; ai < C.airfields.length; ai++){
    const af = C.airfields[ai];
    const dx = wx - af.x, dz = wz - af.z;
    if (dx > -360 && dx < 690 && Math.abs(dz) < 900){
      const bid = biomeIdAt(wx, wz, null);
      const dirt = DIRT_BY_BIOME[bid] || PLAZA_DIRT;
      if (dx > -245 && dx < 595 && Math.abs(dz) < 810){
        if (Math.abs(dz) > 790 || dx < -230 || dx > 580) return ROAD_EDGE;
        const grit = vnoise(wx * 0.08, wz * 0.08, SEED + 31);
        return grit > 0.62 ? PLAZA_GRID : dirt;
      }
      const edgeD = Math.max(0, -245 - dx, dx - 595, Math.abs(dz) - 810) / 100;
      const n = vnoise(wx * 0.03, wz * 0.03, SEED + 43) * 0.35;
      if (edgeD + n < 0.72 && (edgeD + n < 0.35 || bayer > edgeD)) return dirt;
    }
  }

  // 2. Command Bunker concrete compounds
  for (let bi = 0; bi < C.bunkers.length; bi++){
    const bk = C.bunkers[bi];
    const dx = Math.abs(wx - bk.x), dz = Math.abs(wz - bk.z);
    if (dx < 290 && dz < 270){
      if (dx < 180 && dz < 160){
        const grid = (Math.floor(wx / 24) + Math.floor(wz / 24)) & 1;
        if (dx > 168 || dz > 148) return ROAD_DASH;
        return grid ? PLAZA_CONC : PLAZA_GRID;
      }
      if (Math.hypot(dx, dz) < 260) return PLAZA_DIRT;
    }
  }

  // 3. Settlements: cities (gridded avenues + parks), industrial/military compounds, and towns
  for (let ti = 0; ti < C.towns.length; ti++){
    const entry = C.towns[ti];
    const t = entry.t;
    if (Math.abs(wx - t.x) < t.r * 1.28 && Math.abs(wz - t.z) < t.r * 1.28){
      // Building ground footprint pads
      const rects = entry.rects;
      for (let i = 0; i < rects.length; i++){
        const r = rects[i];
        if (wx >= r.x && wx <= r.x + r.w && wz >= r.z && wz <= r.z + r.d){
          if (wx >= r.x + 2 && wx <= r.x + r.w - 2 && wz >= r.z + 2 && wz <= r.z + r.d - 2) return ROOF_RGB[r.roofIdx];
          return WALL_RGB;
        }
      }
      const dx = Math.abs(wx - t.x), dz = Math.abs(wz - t.z);
      const d = Math.hypot(wx - t.x, wz - t.z);

      if (t.tier === 'city'){
        // Grand central monument park / roundabout
        if (d < 78){
          if (d < 44){
            const pat = ((Math.floor(wx / 10) + Math.floor(wz / 10)) & 1);
            if (d < 15) return d < 12 ? OASIS_SHAL : SIDEWALK; // central fountain pool + stone rim
            return pat ? PARK_GRASS : PARK_DARK;
          }
          if (d < 52) return SIDEWALK;
          return ROAD_ASPHALT;
        }
        // Main NS & EW 4-lane boulevards + clean intersections (no yellow centerline clutter inside box)
        const onMainNS = dx < 20 && dz < t.r * 1.05;
        const onMainEW = dz < 20 && dx < t.r * 1.05;
        if (onMainNS || onMainEW){
          if (onMainNS && onMainEW) return ROAD_ASPHALT;
          if ((onMainNS && dx > 16) || (onMainEW && dz > 16)) return SIDEWALK;
          if (dx < 1.4 || dz < 1.4){
            const dash = Math.floor((dx < 1.4 ? wz : wx) / 16) & 1;
            return dash ? ROAD_DASH : ROAD_ASPHALT;
          }
          return ((Math.floor(wx / 6) ^ Math.floor(wz / 6)) & 7) === 0 ? ROAD_WEAR : ROAD_ASPHALT;
        }
        // Secondary grid streets inside city limits (aligned to cell = 116) with crisp intersections & crosswalks!
        if (d < t.r * 0.96){
          const gx = Math.abs(((wx - t.x) % 116 + 174) % 116 - 58);
          const gz = Math.abs(((wz - t.z) % 116 + 174) % 116 - 58);
          const inX = gx > 47, inZ = gz > 47;
          if (inX || inZ){
            if (inX && inZ){
              // Clean asphalt intersection box; white crosswalk zebra stripes at its edges
              if ((gx < 49.5 && ((Math.floor(wz / 3)) & 1)) || (gz < 49.5 && ((Math.floor(wx / 3)) & 1))){
                return ROAD_WHITE;
              }
              return ROAD_ASPHALT;
            }
            if ((inX && gx < 49.5) || (inZ && gz < 49.5)) return SIDEWALK;
            if ((inX && gx > 56.2) || (inZ && gz > 56.2)){
              return (Math.floor((inX ? wz : wx) / 14) & 1) ? ROAD_DASH : ROAD_ASPHALT;
            }
            return ((Math.floor(wx / 7) ^ Math.floor(wz / 7)) & 7) === 0 ? ROAD_WEAR : ROAD_ASPHALT;
          }
          // City block concrete paving with subtle courtyard/parking trim
          const tile = ((Math.floor(wx / 20) ^ Math.floor(wz / 20)) & 1);
          return tile ? PLAZA_CONC : PLAZA_GRID;
        }
        // Organic biome-matched sandy/gravel skirt fading smoothly into surrounding desert (no hard mud ring!)
        const ang = Math.atan2(wz - t.z, wx - t.x);
        const edgeNoise = (vnoise(wx * 0.015, wz * 0.015, t.seed + 7) - 0.5) * 0.18;
        const wob = 1 + 0.09 * Math.sin(ang * 4 + t.seed) + 0.05 * Math.cos(ang * 7 - t.seed) + edgeNoise;
        const outerR = t.r * 1.12 * wob;
        if (d < outerR){
          const fade = Math.max(0, (d - t.r * 0.95) / Math.max(1, outerR - t.r * 0.95));
          if (fade < 0.35 || bayer > fade){
            const bid = biomeIdAt(wx, wz, null);
            return DIRT_BY_BIOME[bid] || PLAZA_DIRT;
          }
        }
      } else if (t.tier === 'industrial' || t.tier === 'military'){
        // Fortified concrete compound with hazard perimeter + interior service roads
        if (dx < t.r * 0.94 && dz < t.r * 0.94){
          if (dx > t.r * 0.90 || dz > t.r * 0.90){
            return ((Math.floor((wx + wz) / 14)) & 1) ? ROAD_DASH : ROAD_ASPHALT;
          }
          if (dx < 14 || dz < 14){
            if (dx < 14 && dz < 14) return ROAD_ASPHALT;
            if (dx < 1.3 || dz < 1.3) return (Math.floor((dx < 1.3 ? wz : wx) / 14) & 1) ? ROAD_DASH : ROAD_ASPHALT;
            return ROAD_ASPHALT;
          }
          if (t.tier === 'industrial' && vnoise(wx * 0.03, wz * 0.03, t.seed) > 0.78) return OIL_STAIN;
          const tile = ((Math.floor(wx / 22) ^ Math.floor(wz / 22)) & 1);
          return tile ? PLAZA_IND : PLAZA_IND_ALT;
        }
        const edgeD = Math.max(dx - t.r * 0.94, dz - t.r * 0.94) / 70;
        if (edgeD >= 0 && edgeD < 1 && bayer > edgeD){
          const bid = biomeIdAt(wx, wz, null);
          return DIRT_BY_BIOME[bid] || PLAZA_DIRT;
        }
      } else {
        // Classic desert town: central roundabout fountain, crossroads, paved plaza, biome-blended dirt border
        if (d < 48){
          if (d < 18) return d < 8 ? OASIS_SHAL : OASIS_GRASS;
          return d < 22 ? SIDEWALK : ROAD_ASPHALT;
        }
        if ((dx < 14 && dz < t.r * 1.05) || (dz < 14 && dx < t.r * 1.05)){
          if (dx < 14 && dz < 14) return ROAD_ASPHALT;
          if (dx < 1.3 || dz < 1.3){
            const dash = Math.floor((dx < 1.3 ? wz : wx) / 14) & 1;
            return dash ? ROAD_DASH : ROAD_ASPHALT;
          }
          return (dx > 11 || dz > 11) ? SIDEWALK : ROAD_ASPHALT;
        }
        const ang = Math.atan2(wz - t.z, wx - t.x);
        const wob = 1 + 0.14 * Math.sin(ang * 3.1 + t.seed) + 0.08 * Math.sin(ang * 7.7 + t.seed * 2);
        if (d < t.r * 0.92 * wob){
          const tile = ((Math.floor(wx / 18) ^ Math.floor(wz / 18)) & 1);
          return tile ? PLAZA_CONC : PLAZA_GRID;
        }
        const outerR = t.r * 1.14 * wob;
        if (d < outerR){
          const fade = Math.max(0, (d - t.r * 0.92 * wob) / Math.max(1, outerR - t.r * 0.92 * wob));
          if (fade < 0.35 || bayer > fade){
            const bid = biomeIdAt(wx, wz, null);
            return DIRT_BY_BIOME[bid] || PLAZA_DIRT;
          }
        }
      }
    }
  }

  // 4. Desert Oases (deep turquoise pool + shallow shelf + shore + emerald palm meadow)
  for (let oi = 0; oi < C.oases.length; oi++){
    const o = C.oases[oi];
    if (Math.abs(wx - o.x) > o.r * 1.45 || Math.abs(wz - o.z) > o.r * 1.45) continue;
    const ang = Math.atan2(wz - o.z, wx - o.x);
    const wob = 1 + 0.18 * Math.sin(ang * 3 + o.seed) + 0.10 * Math.cos(ang * 5 - o.seed);
    const rn = Math.hypot(wx - o.x, wz - o.z) / (o.r * wob);
    if (rn < 0.42) return (rn > 0.34 && bayer > 0.5) ? OASIS_SHAL : OASIS_DEEP;
    if (rn < 0.56) return (rn > 0.50 && bayer > 0.45) ? OASIS_FOAM : OASIS_SHAL;
    if (rn < 0.62) return (bayer > 0.35) ? OASIS_FOAM : OASIS_SHORE;
    if (rn < 0.74) return OASIS_SHORE;
    if (rn < 1.08){
      const lush = vnoise(wx * 0.04, wz * 0.04, o.seed);
      return (lush + bayer * 0.35 > 0.60) ? OASIS_GRASS : OASIS_DARK;
    }
  }

  // 5. Paved desert highways with graded gravel shoulders + dashed amber centerlines
  for (let i = 0; i < C.roads.length; i++){
    const r = C.roads[i];
    if (wx < r.minX || wx > r.maxX || wz < r.minZ || wz > r.maxZ) continue;
    const info = distSegInfo(wx, wz, r);
    if (info.d < 1.4){
      return (Math.floor(info.along / 18) & 1) ? ROAD_DASH : ROAD_ASPHALT;
    }
    if (info.d < 8.0) return ROAD_ASPHALT;
    if (info.d < 12.0) return ROAD_EDGE;
  }

  // 6. Regional biome sand / canyon / salt flat / wadi ground
  return sampleBaseGround(wx, wz, bayer);
}

/* Ultra-fast macro terrain sampler for the full 64 KM tactical map (skips individual building footprints) */
export function sampleMacroTerrain(wx, wz, bx, bz){
  const bayer = BAYER[((bz || 0) & 3)][((bx || 0) & 3)];
  return sampleBaseGround(wx, wz, bayer);
}

/* Chunk-culled 256x256 terrain texture baker — O(1) fast at any world size! */
export function bakeChunk(cx, cz){
  const c = document.createElement('canvas');
  c.width = TEX; c.height = TEX;
  const g = c.getContext('2d');
  const img = g.createImageData(TEX, TEX);
  const d = img.data;
  const ox = cx * CHUNK, oz = cz * CHUNK;
  const x1 = ox + CHUNK, z1 = oz + CHUNK;
  const step = CHUNK / TEX;

  // Build tiny chunk-local spatial context so inner loop checks 0-1 towns/roads instead of 50+!
  const localAirfields = [];
  for (const af of AIRFIELDS){
    if (af.x + 740 >= ox && af.x - 400 <= x1 && af.z + 940 >= oz && af.z - 940 <= z1) localAirfields.push(af);
  }
  const localBunkers = [];
  for (const bk of BUNKERS){
    if (bk.x + 300 >= ox && bk.x - 300 <= x1 && bk.z + 280 >= oz && bk.z - 280 <= z1) localBunkers.push(bk);
  }
  const localTowns = [];
  for (let ti = 0; ti < TOWNS.length; ti++){
    const t = TOWNS[ti];
    const pad = t.r * 1.30;
    if (t.x + pad >= ox && t.x - pad <= x1 && t.z + pad >= oz && t.z - pad <= z1){
      const rects = [];
      for (const r of TOWN_RECTS[ti]){
        if (r.x + r.w >= ox && r.x <= x1 && r.z + r.d >= oz && r.z <= z1) rects.push(r);
      }
      localTowns.push({ t, ti, rects });
    }
  }
  const localOases = [];
  for (const o of OASES){
    const pad = o.r * 1.48;
    if (o.x + pad >= ox && o.x - pad <= x1 && o.z + pad >= oz && o.z - pad <= z1) localOases.push(o);
  }
  const localRoads = [];
  for (const r of ROAD_META){
    if (r.maxX >= ox && r.minX <= x1 && r.maxZ >= oz && r.minZ <= z1) localRoads.push(r);
  }
  const ctx = { airfields: localAirfields, bunkers: localBunkers, towns: localTowns, oases: localOases, roads: localRoads };

  for (let py = 0; py < TEX; py++){
    const wz = oz + py * step;
    for (let px = 0; px < TEX; px++){
      const wx = ox + px * step;
      const rgb = sampleTerrain(wx, wz, px, py, ctx);
      const n = h2(px + cx * TEX, py + cz * TEX, SEED + 5);
      const shade = n > 0.94 ? -9 : (n < 0.06 ? 7 : 0);
      const o = (py * TEX + px) * 4;
      d[o]   = Math.max(0, Math.min(255, rgb[0] + shade));
      d[o+1] = Math.max(0, Math.min(255, rgb[1] + shade));
      d[o+2] = Math.max(0, Math.min(255, rgb[2] + shade));
      d[o+3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/* ---- Desert Props per Chunk ---- */
export function propsFor(cx, cz){
  const out = [];
  const rnd = mulberry((cx * 73856093) ^ (cz * 19349663) ^ 0x5f3a1);
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const bid = biomeIdAt(x0 + CHUNK * 0.5, z0 + CHUNK * 0.5, null);
  const baseCount = bid === 2 ? 3 : (bid === 3 ? 9 : 7); // salt flats sparser, canyons denser
  const n = baseCount + Math.floor(rnd() * 7);

  for (let i = 0; i < n; i++){
    const wx = x0 + rnd() * CHUNK;
    const wz = z0 + rnd() * CHUNK;
    let blocked = false, nearOasis = false;
    for (const af of AIRFIELDS){
      if (Math.abs(wx - af.x - 180) < 580 && Math.abs(wz - af.z) < 920){ blocked = true; break; }
    }
    if (blocked) continue;
    for (const bk of BUNKERS){
      if (Math.hypot(wx - bk.x, wz - bk.z) < 340){ blocked = true; break; }
    }
    if (blocked) continue;
    for (const tw of TOWNS){
      if (Math.hypot(wx - tw.x, wz - tw.z) < tw.r * 1.06){ blocked = true; break; }
    }
    if (blocked) continue;
    for (const oa of OASES){
      const d = Math.hypot(wx - oa.x, wz - oa.z);
      if (d < oa.r * 0.68){ blocked = true; break; }
      if (d < oa.r * 1.25) nearOasis = true;
    }
    if (blocked) continue;

    const t = rnd();
    let kind;
    if (nearOasis) kind = 'palm';
    else if (bid === 1) kind = t < 0.34 ? 'derrick' : (t < 0.66 ? 'rock' : (t < 0.86 ? 'wreck' : 'mesa'));
    else if (bid === 3) kind = t < 0.38 ? 'mesa' : (t < 0.70 ? 'rock' : (t < 0.90 ? 'scrub' : 'wreck'));
    else if (bid === 2) kind = t < 0.55 ? 'rock' : (t < 0.82 ? 'wreck' : 'scrub');
    else kind = t < 0.42 ? 'rock' : (t < 0.76 ? 'scrub' : (t < 0.92 ? 'mesa' : 'wreck'));

    out.push({ x: wx, z: wz, kind, s: 0.78 + rnd() * 0.95 });
  }

  // Ring every oasis inside this chunk with lush date palms
  for (const oa of OASES){
    if (oa.x + oa.r*1.25 < x0 || oa.x - oa.r*1.25 > x0 + CHUNK || oa.z + oa.r*1.25 < z0 || oa.z - oa.r*1.25 > z0 + CHUNK) continue;
    const pr = mulberry(oa.seed * 31 + cx * 7 + cz * 13);
    for (let k = 0; k < 16; k++){
      const a = (k / 16) * Math.PI * 2 + pr() * 0.32;
      const rad = oa.r * (0.76 + pr() * 0.34);
      const px = oa.x + Math.cos(a) * rad, pz = oa.z + Math.sin(a) * rad;
      if (px >= x0 && px < x0 + CHUNK && pz >= z0 && pz < z0 + CHUNK){
        out.push({ x: px, z: pz, kind: 'palm', s: 1.05 + pr() * 0.55 });
      }
    }
  }

  // City parks & town perimeter shade palms
  for (const tw of TOWNS){
    if (tw.x + tw.r*1.3 < x0 || tw.x - tw.r*1.3 > x0 + CHUNK || tw.z + tw.r*1.3 < z0 || tw.z - tw.r*1.3 > z0 + CHUNK) continue;
    const pr = mulberry(tw.seed * 17);
    if (tw.tier === 'city'){
      // Central park ring palms
      for (let k = 0; k < 8; k++){
        const a = (k / 8) * Math.PI * 2 + 0.3;
        const px = tw.x + Math.cos(a) * 32, pz = tw.z + Math.sin(a) * 32;
        if (px >= x0 && px < x0 + CHUNK && pz >= z0 && pz < z0 + CHUNK){
          out.push({ x: px, z: pz, kind: 'palm', s: 1.05 + pr() * 0.35 });
        }
      }
    }
    const ringN = tw.tier === 'city' ? 18 : 10;
    for (let k = 0; k < ringN; k++){
      const a = (k / ringN) * Math.PI * 2 + 0.25;
      const rad = tw.r * (1.02 + pr() * 0.16);
      const px = tw.x + Math.cos(a) * rad, pz = tw.z + Math.sin(a) * rad;
      if (px >= x0 && px < x0 + CHUNK && pz >= z0 && pz < z0 + CHUNK){
        out.push({ x: px, z: pz, kind: tw.tier === 'industrial' ? 'derrick' : 'palm', s: 0.95 + pr() * 0.45 });
      }
    }
  }
  return out;
}

/* ---- Decorative 3D Terraced Mesas per Chunk ---- */
export function mesasIn(cx, cz){
  const out = [];
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const rnd = mulberry((cx * 92837111) ^ (cz * 689287499) ^ 0x1a7f3);
  const bid = biomeIdAt(x0 + CHUNK * 0.5, z0 + CHUNK * 0.5, null);
  const chance = bid === 3 ? 0.62 : (bid === 4 ? 0.52 : (bid === 2 ? 0.14 : 0.36));
  if (rnd() > chance) return out;

  const mx = x0 + 90 + rnd() * (CHUNK - 180);
  const mz = z0 + 90 + rnd() * (CHUNK - 180);
  for (const af of AIRFIELDS) if (Math.hypot(mx - af.x, mz - af.z) < 1150) return out;
  for (const bk of BUNKERS) if (Math.hypot(mx - bk.x, mz - bk.z) < 460) return out;
  for (const tw of TOWNS) if (Math.hypot(mx - tw.x, mz - tw.z) < tw.r + 240) return out;
  for (const oa of OASES) if (Math.hypot(mx - oa.x, mz - oa.z) < oa.r + 170) return out;
  for (const r of ROAD_META){
    if (mx < r.minX - 110 || mx > r.maxX + 110 || mz < r.minZ - 110 || mz > r.maxZ + 110) continue;
    if (distSegInfo(mx, mz, r).d < 130) return out;
  }

  out.push({
    x: mx, z: mz,
    w: (bid === 3 ? 72 : 58) + rnd() * 72,
    h: (bid === 3 ? 28 : 18) + rnd() * 28,
    d: (bid === 3 ? 64 : 48) + rnd() * 62,
    seed: Math.floor(rnd() * 999),
    biome: bid
  });
  return out;
}

/* ---- Crisp 32x32 Hand-Crafted Pixel Desert Props ---- */
export function propTexture(kind){
  const c = document.createElement('canvas');
  const n = 32;
  c.width = n; c.height = n;
  const g = c.getContext('2d');
  const P = (x,y,col) => { g.fillStyle = col; g.fillRect(x,y,1,1); };
  const R = (x,y,w,h,col) => { g.fillStyle = col; g.fillRect(x,y,w,h); };

  if (kind === 'rock'){
    R(6,24,22,4,'rgba(44,28,16,0.42)');
    for (let y=12;y<26;y++){
      const w2 = Math.round(9 - Math.abs(y-20)*0.75 + Math.sin(y*0.9)*1.2);
      for (let x=15-w2;x<16+w2;x++){
        const col = y < 16 ? '#B6865C' : (x < 15 ? '#8E6244' : '#5E4230');
        P(x, y, col);
      }
    }
    R(11,13,6,2,'#D6A87A');
  } else if (kind === 'mesa'){
    R(4,25,24,4,'rgba(44,28,16,0.45)');
    R(7,16,18,10,'#7C5036'); R(9,10,14,7,'#9C6646'); R(11,7,10,4,'#C2865A');
    R(18,10,5,16,'#543626'); R(10,7,8,2,'#DEB07E');
    R(7,19,18,1,'#543626'); R(9,13,14,1,'#6A422C');
  } else if (kind === 'palm'){
    R(11,26,12,4,'rgba(36,24,14,0.42)');
    R(15,13,2,14,'#7E5A38'); R(16,15,1,12,'#543A22'); R(15,17,2,1,'#A2784E'); R(15,21,2,1,'#A2784E');
    const fronds = [
      [15,12,-8,-4],[15,12,-9,1],[15,12,-6,5],
      [16,12,8,-4],[16,12,9,1],[16,12,6,5],
      [15,11,-3,-7],[16,11,3,-7]
    ];
    for (const [x0,y0,dx,dy] of fronds){
      for (let s=0; s<=7; s++){
        const t = s/7;
        const fx = Math.round(x0 + dx*t), fy = Math.round(y0 + dy*t + t*t*2.4);
        P(fx, fy, s < 3 ? '#5EA04A' : (s < 6 ? '#3E7A36' : '#2A5626'));
        P(fx, fy+1, '#264E22');
      }
    }
    R(14,11,4,2,'#78BA56');
  } else if (kind === 'scrub'){
    R(9,25,14,3,'rgba(44,28,16,0.35)');
    R(14,11,3,15,'#4A7E42'); R(16,11,1,15,'#2E562A');
    R(11,15,3,2,'#4A7E42'); R(11,12,2,4,'#4A7E42');
    R(17,17,3,2,'#3E6E38'); R(18,14,2,4,'#3E6E38');
    R(9,21,5,4,'#5E7C42'); R(18,22,5,3,'#4C6A36'); R(11,20,3,2,'#7EA058');
  } else if (kind === 'derrick'){
    // Desert oil derrick / pumpjack tower
    R(6,25,20,4,'rgba(24,18,14,0.48)');
    R(10,23,12,3,'#3A3E44');
    R(12,15,2,9,'#58606A'); R(18,15,2,9,'#424850');
    R(13,9,2,7,'#68707A'); R(17,9,2,7,'#4A5058');
    R(14,5,4,5,'#7A828C');
    R(11,19,10,1,'#3A3E44'); R(12,14,8,1,'#3A3E44'); R(13,10,6,1,'#3A3E44');
    R(15,3,2,2,'#E0574C'); // aviation warning tip
    R(11,22,3,2,'#E8A838'); // hazard pump motor
  } else {
    R(5,23,22,4,'rgba(36,24,14,0.45)');
    R(7,16,16,7,'#5E6856'); R(8,14,9,3,'#78846E');
    R(17,16,6,5,'#464E44'); R(18,17,4,2,'#2B3E4A');
    R(9,22,4,3,'#24282E'); R(19,22,4,3,'#24282E');
    R(10,15,4,1,'#D9A448');
  }
  return c;
}

/* ---- 3D Buildings Overlapping Chunk (cx, cz) ---- */
export function buildingsIn(cx, cz){
  const out = [];
  const x0 = cx * CHUNK, z0 = cz * CHUNK, x1 = x0 + CHUNK, z1 = z0 + CHUNK;
  for (let i = 0; i < TOWNS.length; i++){
    const t = TOWNS[i];
    const pad = t.r * 1.25;
    if (t.x + pad < x0 || t.x - pad > x1 || t.z + pad < z0 || t.z - pad > z1) continue;
    const rects = TOWN_RECTS[i];
    for (let j = 0; j < rects.length; j++){
      const r = rects[j];
      // Assign each building uniquely to the chunk containing its center so no building ever spawns twice!
      const bcx = r.x + r.w * 0.5, bcz = r.z + r.d * 0.5;
      if (bcx < x0 || bcx >= x1 || bcz < z0 || bcz >= z1) continue;
      out.push({
        x: r.x, z: r.z, w: r.w, d: r.d, h: r.h,
        roof: r.roof, kind: r.kind, townIdx: i, key: r.key,
        pts: r.pts, volatile: !!r.volatile
      });
    }
  }
  return out;
}
