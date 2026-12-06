/* World generation: Bayer-dithered dune field, terraced canyon rock, desert oases,
   paved highways with centerlines, structured town plazas & streets, and 32x32 pixel props.
   Everything is a pure function of world position and the fixed seed so terrain, map, radar,
   and mission objectives always agree. */

export const WORLD = 12288;
export const CHUNK = 512;
export const TEX = 256;
export const SEED = 7;

const SAND_PAL = [
  [118, 78, 42],  // deep dune trough shadow
  [158, 108, 56], // shaded dune slope
  [194, 138, 74], // mid ochre sand
  [218, 168, 96], // warm sunlit sand
  [238, 198, 128] // bright dune crest highlight
];
const ROCK_PAL = [
  [158, 106, 70], // sunlit sandstone terrace
  [124, 82, 56],  // mid red-rock mesa
  [84, 58, 44]    // deep canyon cliff shadow
];
const ROAD_ASPHALT = [52, 48, 46];
const ROAD_DASH    = [218, 174, 72];
const ROAD_EDGE    = [132, 98, 66];
const PLAZA_CONC   = [148, 136, 116];
const PLAZA_GRID   = [138, 126, 106];
const PLAZA_DIRT   = [148, 110, 74];
const WALL_RGB     = [166, 148, 122];
const OASIS_DEEP   = [32, 118, 144];
const OASIS_SHAL   = [62, 168, 184];
const OASIS_SHORE  = [148, 122, 78];
const OASIS_GRASS  = [72, 118, 58];
const OASIS_DARK   = [52, 90, 44];

const ROOF = ['#8A4A38','#786A58','#56504A','#9E6846','#5B6E4A','#965A3E'];

/* ---- the map's fixed furniture ---- */
export const TOWNS = [
  { name: 'HAMLET', x: 3120, z: 8300, r: 240, seed: 11 },
  { name: 'DEPOT',  x: 6300, z: 7400, r: 280, seed: 23 },
  { name: 'MARKET', x: 9200, z: 5100, r: 300, seed: 37 },
];
export const OASES = [
  { x: 4480, z: 8250, r: 155, seed: 101 },
  { x: 7820, z: 6220, r: 175, seed: 202 },
  { x: 5250, z: 4850, r: 165, seed: 303 },
  { x: 8650, z: 3150, r: 145, seed: 404 },
];
export const FLAK = [ { x: 7300, z: 9000 }, { x: 10400, z: 7300 } ];
export const BUNKER = { x: 10450, z: 1650 };   // north-east corner, past the last town
export const START = { x: 2400, z: 10200 };

export const ROADS = [
  [START.x, START.z, 4600, 9000],
  [4600, 9000, TOWNS[0].x, TOWNS[0].z],
  [4600, 9000, TOWNS[1].x, TOWNS[1].z],
  [TOWNS[1].x, TOWNS[1].z, TOWNS[2].x, TOWNS[2].z],
  [TOWNS[0].x, TOWNS[0].z, 2500, 6200],
  [TOWNS[2].x, TOWNS[2].z, 11000, 4400],
  [TOWNS[1].x, TOWNS[1].z, BUNKER.x, BUNKER.z],
];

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

/* buildings per town, generated once (organized around cross-streets for crisp town layout!) */
const TOWN_RECTS = TOWNS.map(function(t){
  const rnd = mulberry(t.seed);
  const out = [];
  const n = 12 + Math.floor(rnd()*5);
  for (let i=0;i<n;i++){
    const ang = rnd()*Math.PI*2;
    const rad = t.r*(0.24 + rnd()*0.68);
    const shed = rnd() < 0.22;
    const w = shed ? 16 + rnd()*10 : 32 + rnd()*32;
    const d = shed ? 14 + rnd()*10 : 28 + rnd()*28;
    let bx = t.x + Math.cos(ang)*rad - w/2;
    let bz = t.z + Math.sin(ang)*rad - d/2;
    // Gently nudge buildings clear of the central paved crossroads (|dx| < 18 or |dz| < 18)
    if (Math.abs(bx + w/2 - t.x) < 26) bx += (bx + w/2 >= t.x ? 24 : -24);
    if (Math.abs(bz + d/2 - t.z) < 26) bz += (bz + d/2 >= t.z ? 24 : -24);
    out.push({
      x: bx, z: bz, w, d,
      roof: ROOF[Math.floor(rnd()*ROOF.length)],
      roofIdx: Math.floor(rnd()*ROOF.length),
      lit: rnd() > 0.35
    });
  }
  return out;
});

/* ---- noise ---- */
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

function distSegInfo(px, pz, x1, z1, x2, z2){
  const dx = x2-x1, dz = z2-z1;
  const l2 = dx*dx + dz*dz;
  let t = ((px-x1)*dx + (pz-z1)*dz) / (l2 || 1);
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  const qx = x1 + dx*t, qz = z1 + dz*t;
  return { d: Math.hypot(px-qx, pz-qz), along: t * Math.sqrt(l2) };
}

/* ---- the sample ---- */
export function sampleTerrain(wx, wz, bx, bz){
  const bayer = BAYER[((bz || 0) & 3)][((bx || 0) & 3)];

  // 1. Command bunker concrete compound apron
  if (Math.abs(wx - BUNKER.x) < 260 && Math.abs(wz - BUNKER.z) < 240){
    const dx = Math.abs(wx - BUNKER.x), dz = Math.abs(wz - BUNKER.z);
    if (dx < 165 && dz < 145){
      const grid = (Math.floor(wx / 24) + Math.floor(wz / 24)) & 1;
      if (dx > 154 || dz > 134) return ROAD_DASH; // hazard compound border
      return grid ? PLAZA_CONC : PLAZA_GRID;
    }
    if (Math.hypot(wx - BUNKER.x, wz - BUNKER.z) < 235) return PLAZA_DIRT;
  }

  // 2. Towns: structured paved plaza, crossroads, and building pads
  for (let ti=0; ti<TOWNS.length; ti++){
    const t = TOWNS[ti];
    if (Math.abs(wx-t.x) < t.r*1.32 && Math.abs(wz-t.z) < t.r*1.32){
      const rects = TOWN_RECTS[ti];
      for (let i=0;i<rects.length;i++){
        const r = rects[i];
        if (wx >= r.x && wx <= r.x+r.w && wz >= r.z && wz <= r.z+r.d){
          if (wx >= r.x+2 && wx <= r.x+r.w-2 && wz >= r.z+2 && wz <= r.z+r.d-2) return ROOF_RGB[r.roofIdx];
          return WALL_RGB;
        }
      }
      const dx = Math.abs(wx - t.x), dz = Math.abs(wz - t.z);
      const d = Math.hypot(wx-t.x, wz-t.z);
      // Central paved crossroads + town square roundabout
      if (d < 46){
        if (d < 16) return OASIS_GRASS; // central plaza garden/fountain
        return d < 20 ? PLAZA_CONC : ROAD_ASPHALT;
      }
      if ((dx < 14 && dz < t.r * 1.05) || (dz < 14 && dx < t.r * 1.05)){
        if (dx < 1.3 || dz < 1.3){
          const dash = Math.floor((dx < 1.3 ? wz : wx) / 14) & 1;
          return dash ? ROAD_DASH : ROAD_ASPHALT;
        }
        return (dx > 11 || dz > 11) ? PLAZA_CONC : ROAD_ASPHALT;
      }
      // Paved inner town block apron + soft organic outer dirt perimeter
      const ang = Math.atan2(wz-t.z, wx-t.x);
      const wob = 1 + 0.14*Math.sin(ang*3.1 + t.seed) + 0.08*Math.sin(ang*7.7 + t.seed*2);
      if (d < t.r * 0.92 * wob){
        const tile = ((Math.floor(wx / 18) ^ Math.floor(wz / 18)) & 1);
        return tile ? PLAZA_CONC : PLAZA_GRID;
      }
      if (d < t.r * 1.18 * wob){
        return (d / (t.r * 1.18 * wob) > 0.94 && bayer > 0.5) ? SAND_PAL[2] : PLAZA_DIRT;
      }
    }
  }

  // 3. Desert Oases (turquoise water + shallow shelf + lush emerald vegetation ring)
  for (let oi=0; oi<OASES.length; oi++){
    const o = OASES[oi];
    if (Math.abs(wx - o.x) > o.r * 1.45 || Math.abs(wz - o.z) > o.r * 1.45) continue;
    const ang = Math.atan2(wz - o.z, wx - o.x);
    const wob = 1 + 0.18 * Math.sin(ang * 3 + o.seed) + 0.10 * Math.cos(ang * 5 - o.seed);
    const rn = Math.hypot(wx - o.x, wz - o.z) / (o.r * wob);
    if (rn < 0.42) return (rn > 0.34 && bayer > 0.5) ? OASIS_SHAL : OASIS_DEEP;
    if (rn < 0.62) return (rn > 0.55 && bayer > 0.5) ? OASIS_SHORE : OASIS_SHAL;
    if (rn < 0.74) return OASIS_SHORE;
    if (rn < 1.05){
      const lush = vnoise(wx * 0.04, wz * 0.04, o.seed);
      return (lush + bayer * 0.35 > 0.62) ? OASIS_GRASS : OASIS_DARK;
    }
  }

  // 4. Paved desert highways with graded gravel shoulders + dashed amber centerlines
  for (let i=0;i<ROADS.length;i++){
    const r = ROADS[i];
    if (wx < Math.min(r[0],r[2])-40 || wx > Math.max(r[0],r[2])+40) continue;
    if (wz < Math.min(r[1],r[3])-40 || wz > Math.max(r[1],r[3])+40) continue;
    const info = distSegInfo(wx, wz, r[0], r[1], r[2], r[3]);
    if (info.d < 1.3){
      return (Math.floor(info.along / 18) & 1) ? ROAD_DASH : ROAD_ASPHALT;
    }
    if (info.d < 7.2) return ROAD_ASPHALT;
    if (info.d < 10.5) return ROAD_EDGE;
  }

  // 5. Terraced canyon rock outcrops & Bayer-dithered sunlit dune waves
  const warp = fbm(wx*0.0036, wz*0.0036, SEED+3, 2);
  const band = Math.sin((wx*0.60 + wz*0.80)*0.026 + warp*2.9);
  const ripple = Math.sin((wx*0.82 - wz*0.56)*0.095 + warp*4.0) * 0.07;
  const fine = vnoise(wx*0.085, wz*0.085, SEED+9);
  const rockMask = fbm(wx*0.0072+31.7, wz*0.0072+11.3, SEED+77, 2);

  if (rockMask > 0.73){
    const rf = (rockMask - 0.73) * 14;
    const k = Math.min(2, Math.floor(rf + (bayer - 0.5) * 0.35));
    return ROCK_PAL[Math.max(0, k)];
  }

  let v = band*0.5 + 0.5 + ripple + (fine - 0.5)*0.08;
  v = Math.max(0, Math.min(0.999, v));
  const scaled = v * (SAND_PAL.length - 1);
  const baseIdx = Math.floor(scaled);
  const frac = scaled - baseIdx;
  const idx = Math.min(SAND_PAL.length - 1, baseIdx + (frac > bayer ? 1 : 0));
  return SAND_PAL[idx];
}

export function bakeChunk(cx, cz){
  const c = document.createElement('canvas');
  c.width = TEX; c.height = TEX;
  const g = c.getContext('2d');
  const img = g.createImageData(TEX, TEX);
  const d = img.data;
  const ox = cx*CHUNK, oz = cz*CHUNK;
  const step = CHUNK / TEX;
  for (let py=0; py<TEX; py++){
    const wz = oz + py*step;
    for (let px=0; px<TEX; px++){
      const wx = ox + px*step;
      const rgb = sampleTerrain(wx, wz, px, py);
      const n = h2(px + cx*TEX, py + cz*TEX, SEED+5);
      const shade = n > 0.94 ? -10 : (n < 0.06 ? 8 : 0);
      const o = (py*TEX+px)*4;
      d[o]   = Math.max(0, Math.min(255, rgb[0]+shade));
      d[o+1] = Math.max(0, Math.min(255, rgb[1]+shade));
      d[o+2] = Math.max(0, Math.min(255, rgb[2]+shade));
      d[o+3] = 255;
    }
  }
  g.putImageData(img,0,0);
  return c;
}

export function propsFor(cx, cz){
  const out = [];
  const rnd = mulberry((cx*73856093) ^ (cz*19349663) ^ 0x5f3a1);
  const x0 = cx*CHUNK, z0 = cz*CHUNK;
  const n = 7 + Math.floor(rnd()*8);
  for (let i=0;i<n;i++){
    const wx = x0 + rnd()*CHUNK;
    const wz = z0 + rnd()*CHUNK;
    // Skip placing wild desert rocks inside towns or water cores
    let inTown = false, nearOasis = false, inWater = false;
    for (const tw of TOWNS){ if (Math.hypot(wx - tw.x, wz - tw.z) < tw.r * 1.05){ inTown = true; break; } }
    for (const oa of OASES){
      const d = Math.hypot(wx - oa.x, wz - oa.z);
      if (d < oa.r * 0.68){ inWater = true; break; }
      if (d < oa.r * 1.25) nearOasis = true;
    }
    if (inTown || inWater) continue;
    const t = rnd();
    const kind = nearOasis ? 'palm' : (t < 0.44 ? 'rock' : (t < 0.78 ? 'scrub' : (t < 0.93 ? 'mesa' : 'wreck')));
    out.push({ x: wx, z: wz, kind, s: 0.75 + rnd()*0.95 });
  }
  // Ring every oasis inside this chunk with lush date palms!
  for (const oa of OASES){
    if (oa.x + oa.r*1.2 < x0 || oa.x - oa.r*1.2 > x0 + CHUNK || oa.z + oa.r*1.2 < z0 || oa.z - oa.r*1.2 > z0 + CHUNK) continue;
    const pr = mulberry(oa.seed * 31 + cx * 7 + cz * 13);
    for (let k=0; k<14; k++){
      const a = (k / 14) * Math.PI * 2 + pr() * 0.35;
      const rad = oa.r * (0.76 + pr() * 0.32);
      const px = oa.x + Math.cos(a) * rad, pz = oa.z + Math.sin(a) * rad;
      if (px >= x0 && px < x0 + CHUNK && pz >= z0 && pz < z0 + CHUNK){
        out.push({ x: px, z: pz, kind: 'palm', s: 1.05 + pr() * 0.55 });
      }
    }
  }
  // Ring town perimeters with a few shade palms!
  for (const tw of TOWNS){
    if (tw.x + tw.r*1.3 < x0 || tw.x - tw.r*1.3 > x0 + CHUNK || tw.z + tw.r*1.3 < z0 || tw.z - tw.r*1.3 > z0 + CHUNK) continue;
    const pr = mulberry(tw.seed * 17);
    for (let k=0; k<10; k++){
      const a = (k / 10) * Math.PI * 2 + 0.25;
      const rad = tw.r * (0.98 + pr() * 0.22);
      const px = tw.x + Math.cos(a) * rad, pz = tw.z + Math.sin(a) * rad;
      if (px >= x0 && px < x0 + CHUNK && pz >= z0 && pz < z0 + CHUNK){
        out.push({ x: px, z: pz, kind: 'palm', s: 0.95 + pr() * 0.45 });
      }
    }
  }
  return out;
}

/* 3D decorative sandstone mesas scattered in open rocky desert chunks (never blocking towns/base/bunker) */
export function mesasIn(cx, cz){
  const out = [];
  const x0 = cx*CHUNK, z0 = cz*CHUNK;
  const rnd = mulberry((cx*92837111) ^ (cz*689287499) ^ 0x1a7f3);
  if (rnd() > 0.42) return out;
  const mx = x0 + 90 + rnd() * (CHUNK - 180);
  const mz = z0 + 90 + rnd() * (CHUNK - 180);
  // Keep clear of home base, towns, oases, bunker, and roads
  if (Math.hypot(mx - 2400, mz - 11000) < 950) return out;
  if (Math.hypot(mx - BUNKER.x, mz - BUNKER.z) < 420) return out;
  for (const tw of TOWNS) if (Math.hypot(mx - tw.x, mz - tw.z) < tw.r + 220) return out;
  for (const oa of OASES) if (Math.hypot(mx - oa.x, mz - oa.z) < oa.r + 160) return out;
  for (const r of ROADS) if (distSegInfo(mx, mz, r[0], r[1], r[2], r[3]).d < 120) return out;
  out.push({
    x: mx, z: mz,
    w: 58 + rnd() * 64,
    h: 18 + rnd() * 24,
    d: 48 + rnd() * 56,
    seed: Math.floor(rnd() * 999)
  });
  return out;
}

/* Crisp 32x32 hand-crafted pixel desert props (rock, scrub/cactus, palm, mesa spire, convoy wreck) */
export function propTexture(kind){
  const c = document.createElement('canvas');
  const n = 32;
  c.width = n; c.height = n;
  const g = c.getContext('2d');
  const P = (x,y,col) => { g.fillStyle = col; g.fillRect(x,y,1,1); };
  const R = (x,y,w,h,col) => { g.fillStyle = col; g.fillRect(x,y,w,h); };

  if (kind === 'rock'){
    R(6,24,22,4,'rgba(44,28,16,0.42)'); // cast shadow
    for (let y=12;y<26;y++){
      const w2 = Math.round(9 - Math.abs(y-20)*0.75 + Math.sin(y*0.9)*1.2);
      for (let x=15-w2;x<16+w2;x++){
        const col = y < 16 ? '#B6865C' : (x < 15 ? '#8E6244' : '#5E4230');
        P(x, y, col);
      }
    }
    R(11,13,6,2,'#D6A87A'); // sunlit crest
  } else if (kind === 'mesa'){
    R(4,25,24,4,'rgba(44,28,16,0.45)');
    R(7,16,18,10,'#7C5036'); R(9,10,14,7,'#9C6646'); R(11,7,10,4,'#C2865A');
    R(18,10,5,16,'#543626'); R(10,7,8,2,'#DEB07E');
    R(7,19,18,1,'#543626'); R(9,13,14,1,'#6A422C');
  } else if (kind === 'palm'){
    R(11,26,12,4,'rgba(36,24,14,0.42)');
    // curved palm trunk
    R(15,13,2,14,'#7E5A38'); R(16,15,1,12,'#543A22'); R(15,17,2,1,'#A2784E'); R(15,21,2,1,'#A2784E');
    // radiating lush emerald palm fronds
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
    R(14,11,4,2,'#78BA56'); // crown highlight
  } else if (kind === 'scrub'){
    R(9,25,14,3,'rgba(44,28,16,0.35)');
    // sagebrush + mini saguaro cactus
    R(14,11,3,15,'#4A7E42'); R(16,11,1,15,'#2E562A');
    R(11,15,3,2,'#4A7E42'); R(11,12,2,4,'#4A7E42');
    R(17,17,3,2,'#3E6E38'); R(18,14,2,4,'#3E6E38');
    R(9,21,5,4,'#5E7C42'); R(18,22,5,3,'#4C6A36'); R(11,20,3,2,'#7EA058');
  } else {
    // weathered desert convoy truck / radar wreck
    R(5,23,22,4,'rgba(36,24,14,0.45)');
    R(7,16,16,7,'#5E6856'); R(8,14,9,3,'#78846E');
    R(17,16,6,5,'#464E44'); R(18,17,4,2,'#2B3E4A');
    R(9,22,4,3,'#24282E'); R(19,22,4,3,'#24282E');
    R(10,15,4,1,'#D9A448');
  }
  return c;
}

/* 3D buildings for the chunks that contain a town */
export function buildingsIn(cx, cz){
  const out = [];
  const x0 = cx*CHUNK, z0 = cz*CHUNK, x1 = x0+CHUNK, z1 = z0+CHUNK;
  for (let i=0;i<TOWNS.length;i++){
    const t = TOWNS[i];
    if (t.x + t.r*1.3 < x0 || t.x - t.r*1.3 > x1 || t.z + t.r*1.3 < z0 || t.z - t.r*1.3 > z1) continue;
    const rects = TOWN_RECTS[i];
    for (let j=0;j<rects.length;j++){
      const r = rects[j];
      if (r.x + r.w < x0 || r.x > x1 || r.z + r.d < z0 || r.z > z1) continue;
      out.push({
        x: r.x, z: r.z, w: r.w, d: r.d,
        h: r.w < 24 ? 7 : 10 + ((r.w + r.d) % 4) * 6,
        roof: r.roof
      });
    }
  }
  return out;
}
