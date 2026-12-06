/* World generation: dune field, roads, towns. Everything is a pure function of world position and
   the fixed seed, so the terrain texture, the minimap and (later) the mission goals all agree. */

export const WORLD = 12288;
export const CHUNK = 512;
export const TEX = 256;
export const SEED = 7;

const SAND_LIT = '#E8C179';
const SAND_MID = '#D9A65E';
const SAND_LOW = '#C08A47';
const SAND_SHADE = '#9C6B36';
const SAND_DEEP = '#6E4A28';
const ROCK = ['#8B7B66','#6A5C4B','#4A4036'];
const ROAD = '#43382C';
const ROAD_EDGE = '#7A5A3B';
const ROAD_MID = '#6E5A44';
const ROOF = ['#6A5C4B','#8B7B66','#4A4036','#7A6A55','#5E6B4A','#8A5A3C'];
const WALL = '#9C8A70';
const DIRT = '#8A6446';

/* ---- the map's fixed furniture ---- */
export const TOWNS = [
  { name: 'HAMLET', x: 3120, z: 8300, r: 240, seed: 11 },
  { name: 'DEPOT',  x: 6300, z: 7400, r: 280, seed: 23 },
  { name: 'MARKET', x: 9200, z: 5100, r: 300, seed: 37 },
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

/* buildings per town, generated once */
const TOWN_RECTS = TOWNS.map(function(t){
  const rnd = mulberry(t.seed);
  const out = [];
  const n = 12 + Math.floor(rnd()*5);
  for (let i=0;i<n;i++){
    const ang = rnd()*Math.PI*2;
    const rad = t.r*(0.18 + rnd()*0.72);
    const shed = rnd() < 0.22;
    const w = shed ? 14 + rnd()*10 : 30 + rnd()*34;
    const d = shed ? 12 + rnd()*10 : 26 + rnd()*30;
    out.push({
      x: t.x + Math.cos(ang)*rad - w/2,
      z: t.z + Math.sin(ang)*rad - d/2,
      w, d,
      roof: ROOF[Math.floor(rnd()*ROOF.length)],
      lit: rnd() > 0.35
    });
  }
  return out;
});

function hex2rgb(h){
  return [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];
}
const BAYER = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]].map(r=>r.map(v=>v/16));
const C = {};
['SAND_LIT','SAND_MID','SAND_LOW','SAND_SHADE','SAND_DEEP','ROAD','ROAD_MID','ROAD_EDGE','WALL','DIRT'].forEach(function(k){ C[k] = hex2rgb(eval(k)); });
ROCK.forEach(function(h,i){ C['rock'+i] = hex2rgb(h); });
ROOF.forEach(function(h,i){ C['roof'+i] = hex2rgb(h); });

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

/* distance from point to segment, squared-ish */
function distSeg(px, pz, x1, z1, x2, z2){
  const dx = x2-x1, dz = z2-z1;
  const l2 = dx*dx + dz*dz;
  let t = ((px-x1)*dx + (pz-z1)*dz) / (l2 || 1);
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  const qx = x1 + dx*t, qz = z1 + dz*t;
  return Math.hypot(px-qx, pz-qz);
}

/* ---- the sample ---- */
export function sampleTerrain(wx, wz){
  // towns first: buildings and their apron
  for (let ti=0; ti<TOWNS.length; ti++){
    const t = TOWNS[ti];
    if (Math.abs(wx-t.x) < t.r*1.3 && Math.abs(wz-t.z) < t.r*1.3){
      const rects = TOWN_RECTS[ti];
      for (let i=0;i<rects.length;i++){
        const r = rects[i];
        if (wx >= r.x && wx <= r.x+r.w && wz >= r.z && wz <= r.z+r.d){
          if (wx >= r.x+2 && wx <= r.x+r.w-2 && wz >= r.z+2 && wz <= r.z+r.d-2) return C['roof'+(ROOF.indexOf(r.roof))];
          return C.WALL;
        }
      }
      // dirt apron
      const ang = Math.atan2(wz-t.z, wx-t.x);
      const wob = 1 + 0.16*Math.sin(ang*3.1 + t.seed) + 0.09*Math.sin(ang*7.7 + t.seed*2);
      const d = Math.hypot(wx-t.x, wz-t.z);
      if (d < t.r*1.15*wob) return C.DIRT;
    }
  }

  // roads
  for (let i=0;i<ROADS.length;i++){
    const r = ROADS[i];
    if (wx < Math.min(r[0],r[2])-40 || wx > Math.max(r[0],r[2])+40) continue;
    if (wz < Math.min(r[1],r[3])-40 || wz > Math.max(r[1],r[3])+40) continue;
    const d = distSeg(wx, wz, r[0], r[1], r[2], r[3]);
    if (d < 6.5) return C.ROAD_EDGE;
    if (d < 4.2) return (d < 1.0) ? C.ROAD_MID : C.ROAD;
  }

  // dune field: long bands, warped by noise
  const warp = fbm(wx*0.004, wz*0.004, SEED+3, 2);
  const band = Math.sin((wx*0.62 + wz*0.78)*0.030 + warp*2.6);
  const fine = vnoise(wx*0.09, wz*0.09, SEED+9);
  const rockMask = fbm(wx*0.008+31.7, wz*0.008+11.3, SEED+77, 2);

  if (rockMask > 0.78){
    const k = Math.min(2, Math.floor((rockMask-0.78)*12));
    return C['rock'+k];
  }
  let v = band*0.5 + 0.5;
  v += (fine-0.5)*0.05;
  v = Math.max(0, Math.min(1, v));
  if (v > 0.88) return C.SAND_LIT;
  if (v > 0.66) return C.SAND_MID;
  if (v > 0.42) return C.SAND_LOW;
  if (v > 0.20) return C.SAND_SHADE;
  return C.SAND_DEEP;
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
      const rgb = sampleTerrain(wx, wz);
      const n = h2(px + cx*TEX, py + cz*TEX, SEED+5);
      const shade = n > 0.94 ? -12 : (n < 0.06 ? 9 : 0);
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
  const n = 4 + Math.floor(rnd()*7);
  for (let i=0;i<n;i++){
    const wx = cx*CHUNK + rnd()*CHUNK;
    const wz = cz*CHUNK + rnd()*CHUNK;
    const t = rnd();
    out.push({ x: wx, z: wz, kind: t < 0.6 ? 'rock' : 'scrub', s: 0.6 + rnd()*1.0 });
  }
  return out;
}

export function propTexture(kind){
  const c = document.createElement('canvas');
  const n = 16;
  c.width = n; c.height = n;
  const g = c.getContext('2d');
  const P = (x,y,col) => { g.fillStyle = col; g.fillRect(x,y,1,1); };
  if (kind === 'rock'){
    for (let y=6;y<14;y++){
      const w2 = Math.round(4 - Math.abs(y-10)*0.6);
      for (let x=8-w2;x<8+w2;x++) P(x,y, y<9 ? '#8B7B66' : (x<8 ? '#6A5C4B' : '#4A4036'));
    }
  } else if (kind === 'scrub'){
    P(8,10,'#3E6B3A'); P(7,9,'#3E6B3A'); P(9,9,'#2A4A2A'); P(8,8,'#2A4A2A');
    P(6,11,'#3E6B3A'); P(5,10,'#2A4A2A'); P(10,11,'#3E6B3A'); P(11,10,'#2A4A2A');
    P(8,7,'#6E9B4E'); P(7,7,'#3E6B3A'); P(9,8,'#3E6B3A');
  } else {
    for (let x=3;x<13;x++) P(x,8,'#4E565F');
    for (let x=4;x<12;x++) P(x,9,'#2A2E33');
    P(4,7,'#8A939D'); P(5,7,'#8A939D'); P(10,7,'#2A2E33');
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