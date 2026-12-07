/* Upgraded Desert Sortie 3D structures: directional sunlight shading on every face,
   shared vertex-colour material for high-density cities at 60 FPS, courtyard villas,
   desert apartments, military warehouses, striped bazaar shops, downtown skyscrapers,
   modern office towers, volatile fuel depots, twin-stack power plants, military radar
   towers, fortified Command Citadels, detailed flak nests, and biome-tinted 3D mesas. */

import * as THREE from '../vendor/three.module.js';

const C = {
  wall: '#D0BE9E', wallDark: '#AE9C7C', wallLit: '#E4D4B6', wallWarm: '#C6A67E',
  roof: '#924C38', roofDark: '#6A3426', roofTile: '#B46046',
  concrete: '#92897B', concDark: '#6E665A', concLite: '#B2AAA0',
  glass: '#224256', glassLit: '#74C8EA', glassGold: '#FFD68A', glassSky: '#4A96BE',
  door: '#4A3624', trim: '#EEE2CA', ac: '#9EA8B4',
  shed: '#728264', shedDark: '#4A5640', hazard: '#E8A838',
  sand: '#D0AE7E', sandDark: '#927852', steel: '#5E6874', steelHi: '#8A96A4', gun: '#343A42',
  red: '#CC3A24', white: '#E8EEF4', solar: '#284C72',
  towerStone: '#C2B8A8', towerSlate: '#788492', towerSand: '#D8C2A2',
  mesaTop: '#C48458', mesaMid: '#98603E', mesaBase: '#6C442E',
  redTop:  '#CE6C48', redMid:  '#A24A32', redBase:  '#6E3024',
  basTop:  '#7C7674', basMid:  '#585456', basBase:  '#3A383C',
};

// Warm desert sun direction (gives every vertical wall true 3D lit-vs-shadow contrast!)
const SUN_X = 0.44, SUN_Y = 0.80, SUN_Z = 0.40;

// Shared material across all desert structures (zero per-building material allocation)
export const SHARED_STRUCT_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
SHARED_STRUCT_MAT.userData.sharedMat = true;

class Build {
  constructor(){ this.pos=[]; this.nor=[]; this.col=[]; }
  add(geo, color, x, y, z, rotY){
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().makeRotationY(rotY || 0);
    m.setPosition(x, y, z);
    g.applyMatrix4(m);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    const c = new THREE.Color(color);
    for (let i=0;i<p.length;i+=3){
      this.pos.push(p[i],p[i+1],p[i+2]);
      const nx = n[i], ny = n[i+1], nz = n[i+2];
      this.nor.push(nx, ny, nz);
      const ndl = nx*SUN_X + ny*SUN_Y + nz*SUN_Z;
      let k;
      if (ny > 0.6) k = 1.14;
      else if (ny < -0.6) k = 0.42;
      else k = 0.62 + Math.max(0, ndl) * 0.46;
      this.col.push(Math.min(1,c.r*k), Math.min(1,c.g*k), Math.min(1,c.b*k));
    }
    geo.dispose();
  }
  box(w,h,d,x,y,z,color,rotY){ this.add(new THREE.BoxGeometry(w,h,d), color, x,y,z, rotY); }
  cyl(rTop,rBot,h,seg,x,y,z,color){ this.add(new THREE.CylinderGeometry(rTop,rBot,h,seg), color, x,y,z, 0); }
  gable(w, d, h, x, y, z, color){
    const half = d/2;
    const steps = 4;
    for (let i=0;i<steps;i++){
      const t = (i+0.5)/steps;
      const ww = w * (1 - t*0.48);
      const yy = y + h * t;
      const dd = half * (1 - t) + 1.2;
      this.box(ww, 1.1, dd*2, x, yy, z, i % 2 ? color : C.roofDark);
    }
  }
  mesh(){
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos,3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor,3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col,3));
    geo.computeBoundingSphere();
    return new THREE.Mesh(geo, SHARED_STRUCT_MAT);
  }
}

/* --- 1. desert adobe villa / house --- */
export function house(w, d, seed){
  const b = new Build();
  const h = 10 + (seed % 3) * 2;
  const wallCol = seed % 2 ? C.wall : C.wallWarm;
  b.box(w, 1.4, d, 0, 0.7, 0, C.concrete);
  b.box(w*0.90, h, d*0.86, 0, h/2 + 1.2, 0, wallCol);
  b.box(w*0.94, 1.2, d*0.90, 0, h + 1.0, 0, C.trim);
  const cols = Math.max(2, Math.round(w/15));
  for (let c=0;c<cols;c++){
    const wx = -w*0.35 + (c+0.5)*(w*0.70/cols);
    b.box(5.4, 4.4, 1.2, wx, h*0.56, d*0.44, C.door);
    b.box(4.0, 3.2, 1.4, wx, h*0.56, d*0.445, C.glassLit);
    b.box(4.6, 3.6, 1.2, wx, h*0.56, -d*0.44, C.glass);
  }
  b.box(6, 7.5, 1.2, 0, 4.8, d*0.44, C.door);
  b.box(12, 1.2, 5, 0, 2.2, d*0.49, C.trim);
  if (seed % 3 === 0){
    b.box(w*0.92, 2.2, 1.4, 0, h + 2.2, d*0.43, wallCol);
    b.box(w*0.92, 2.2, 1.4, 0, h + 2.2, -d*0.43, wallCol);
    b.box(1.4, 2.2, d*0.86, w*0.45, h + 2.2, 0, wallCol);
    b.box(1.4, 2.2, d*0.86, -w*0.45, h + 2.2, 0, wallCol);
    b.cyl(2.8, 2.8, 4.2, 8, -w*0.22, h + 3.4, -d*0.18, C.glassLit);
    b.box(w*0.36, 0.8, d*0.32, w*0.16, h + 4.4, d*0.12, C.roofTile);
  } else {
    b.gable(w*0.96, d*0.94, h*0.55, 0, h + 1.4, 0, seed % 2 ? C.roof : C.roofTile);
    b.box(2.4, 6.2, 2.4, w*0.28, h + h*0.36, -d*0.2, C.wallDark);
  }
  return b.mesh();
}

/* --- 2. multi-story desert apartment --- */
export function apartment(w, d, seed){
  const b = new Build();
  const floors = 3 + (seed % 2);
  const fh = 8;
  const h = floors * fh;
  b.box(w*1.04, 1.6, d*1.04, 0, 0.8, 0, C.concDark);
  b.box(w, h, d, 0, h/2 + 1.4, 0, seed % 2 ? C.wallDark : C.wall);
  const cols = Math.max(3, Math.round(w/14));
  for (let f=0;f<floors;f++){
    b.box(w*1.02, 0.9, d*1.02, 0, 1.8 + f*fh, 0, C.trim);
    for (let c=0;c<cols;c++){
      const wx = -w*0.38 + (c+0.5)*(w*0.76/cols);
      const wy = 4.6 + f*fh;
      const lit = (c + f + seed) % 3 === 0 ? C.glassLit : C.glass;
      b.box(6.2, 4.2, 1.2, wx, wy, d/2 + 0.3, lit);
      b.box(6.2, 4.2, 1.2, wx, wy, -d/2 - 0.3, lit);
    }
    if (f > 0 && f % 2 === 0){
      b.box(w*0.86, 1.0, 5.2, 0, 2.2 + f*fh, d/2 + 2.6, C.trim);
      b.box(w*0.86, 2.2, 0.9, 0, 3.6 + f*fh, d/2 + 4.8, C.wallDark);
    }
  }
  b.box(w, 2.4, 1.4, 0, h + 2.4, d/2 - 0.7, C.concrete);
  b.box(w, 2.4, 1.4, 0, h + 2.4, -d/2 + 0.7, C.concrete);
  b.box(1.4, 2.4, d, w/2 - 0.7, h + 2.4, 0, C.concrete);
  b.box(1.4, 2.4, d, -w/2 + 0.7, h + 2.4, 0, C.concrete);
  b.box(10, 4, 8, w*0.2, h + 3.4, -d*0.15, C.ac);
  b.box(6, 3, 6, -w*0.22, h + 2.9, d*0.12, C.ac);
  b.box(5, 8, 5, -w*0.30, h + 5.2, d*0.24, C.concDark);
  b.cyl(0.6, 0.6, 9, 6, -w*0.30, h + 11.5, d*0.24, C.steel);
  b.box(2.0, 2.0, 2.0, -w*0.30, h + 16.2, d*0.24, C.red);
  return b.mesh();
}

/* --- 3. military supply warehouse --- */
export function warehouse(w, d, seed){
  const b = new Build();
  const h = 13 + (seed % 3) * 2;
  b.box(w*1.06, 1.4, d*1.06, 0, 0.7, 0, C.concDark);
  b.box(w, h, d, 0, h/2 + 1.2, 0, C.shed);
  for (let i=-2; i<=2; i++){
    b.box(w*0.96, 1.8, 2.4, 0, h + 1.8, i*(d*0.18), C.shedDark);
  }
  b.box(w*0.52, h*0.66, 1.8, 0, h*0.34 + 1.2, d/2 + 0.4, C.hazard);
  b.box(w*0.44, h*0.58, 2.2, 0, h*0.31 + 1.2, d/2 + 0.5, C.gun);
  for (let i=-1;i<=1;i++) b.box(4.5, 3.2, 4.5, i*w*0.28, h + 3.6, 0, C.ac);
  b.box(w*0.56, 2.8, 7, 0, 1.5, d/2 + 4.2, C.concrete);
  b.box(5, 4, 5, w*0.18, 4.6, d/2 + 4.5, C.sand);
  b.cyl(5.2, 5.2, h*0.86, 10, w*0.5 + 4.2, h*0.43 + 1.2, -d*0.18, C.white);
  b.cyl(5.5, 5.5, 1.4, 10, w*0.5 + 4.2, h*0.72, -d*0.18, C.red);
  return b.mesh();
}

/* --- 4. bazaar corner shop --- */
export function shop(w, d, seed){
  const b = new Build();
  const h = 11 + (seed % 2) * 2;
  b.box(w*1.04, 1.4, d*1.04, 0, 0.7, 0, C.concrete);
  b.box(w, h, d, 0, h/2 + 1.2, 0, C.wallLit);
  b.box(w*0.82, 5.4, 1.2, 0, h*0.52, d/2 + 0.4, C.glassLit);
  const stripes = 5;
  const sw = (w*0.92) / stripes;
  for (let i=0; i<stripes; i++){
    b.box(sw, 1.2, 5.6, -w*0.46 + (i+0.5)*sw, h*0.82, d/2 + 3.0, i % 2 ? C.trim : C.roofTile);
  }
  b.box(w*0.68, 2.8, 1.3, 0, h - 1.2, d/2 + 0.55, seed % 2 ? C.red : C.hazard);
  b.box(w*0.94, 2.0, d*0.94, 0, h + 1.8, 0, C.roofDark);
  b.box(w*0.44, 1.0, d*0.36, -w*0.16, h + 3.4, -d*0.08, C.solar);
  b.box(6, 3, 6, w*0.26, h + 3.6, d*0.08, C.ac);
  return b.mesh();
}

/* --- 5. downtown skyscraper: stepped glass-curtain tower, setback crown, helipad & spires --- */
export function skyscraper(w, d, targetH, seed){
  const b = new Build();
  const h = Math.max(50, targetH || (58 + (seed % 4) * 8));
  const hBase = Math.round(h * 0.64);
  const hMid  = Math.round(h * 0.24);
  const hTop  = Math.max(8, h - hBase - hMid);
  const tone  = seed % 3 === 0 ? C.towerSlate : (seed % 3 === 1 ? C.towerStone : C.towerSand);
  const glass = seed % 2 === 0 ? C.glassSky : C.glassLit;

  // Granite lobby plinth + recessed awning entrance
  b.box(w * 1.06, 2.2, d * 1.06, 0, 1.1, 0, C.concDark);
  b.box(w * 0.96, 8, d * 0.96, 0, 5.6, 0, C.concrete);
  b.box(w * 0.64, 5.4, d * 0.99, 0, 4.8, 0, C.glassGold);

  // Main shaft with horizontal glass curtain bands
  b.box(w * 0.88, hBase, d * 0.88, 0, 9.6 + hBase * 0.5, 0, tone);
  const bands = Math.max(4, Math.floor(hBase / 7.5));
  for (let i = 0; i < bands; i++){
    const by = 13 + i * (hBase / bands);
    const col = (i + seed) % 4 === 0 ? C.glassGold : glass;
    b.box(w * 0.90, 3.6, d * 0.82, 0, by, 0, col);
    b.box(w * 0.82, 3.6, d * 0.90, 0, by, 0, col);
  }
  // Corner architectural ribs
  for (const sx of [-1, 1]) for (const sz of [-1, 1]){
    b.box(4.2, hBase + 2, 4.2, sx * w * 0.43, 9.6 + hBase * 0.5, sz * d * 0.43, C.concLite);
  }

  // First setback tier
  const yMid0 = 9.6 + hBase;
  b.box(w * 0.72, hMid, d * 0.72, 0, yMid0 + hMid * 0.5, 0, tone);
  b.box(w * 0.74, 3.2, d * 0.66, 0, yMid0 + hMid * 0.45, 0, C.glassLit);
  b.box(w * 0.66, 3.2, d * 0.74, 0, yMid0 + hMid * 0.45, 0, C.glassLit);

  // Penthouse crown + rooftop helipad / twin aviation spires
  const yTop0 = yMid0 + hMid;
  b.box(w * 0.54, hTop, d * 0.54, 0, yTop0 + hTop * 0.5, 0, C.concDark);
  b.box(w * 0.58, 1.4, d * 0.58, 0, yTop0 + hTop + 0.6, 0, C.trim);
  const roofY = yTop0 + hTop + 1.3;
  if (seed % 2 === 0){
    // Rooftop helipad ring
    b.cyl(w * 0.22, w * 0.22, 1.0, 12, 0, roofY + 0.5, 0, C.steel);
    b.box(w * 0.16, 0.6, 2.2, 0, roofY + 1.1, 0, C.hazard);
    b.box(2.2, 0.6, w * 0.22, -w * 0.08, roofY + 1.1, 0, C.hazard);
    b.box(2.2, 0.6, w * 0.22,  w * 0.08, roofY + 1.1, 0, C.hazard);
  } else {
    // Tall broadcast mast + crimson beacon
    b.box(7, 6, 7, 0, roofY + 3, 0, C.ac);
    b.cyl(0.8, 1.5, 22, 6, 0, roofY + 16, 0, C.white);
    b.box(2.6, 2.6, 2.6, 0, roofY + 27.5, 0, C.red);
  }
  return b.mesh();
}

/* --- 6. modern mid-rise office tower --- */
export function officeTower(w, d, targetH, seed){
  const b = new Build();
  const h = Math.max(30, targetH || (34 + (seed % 3) * 6));
  const tone = seed % 2 ? C.concLite : C.wall;
  b.box(w * 1.05, 1.8, d * 1.05, 0, 0.9, 0, C.concDark);
  b.box(w * 0.94, h, d * 0.90, 0, h * 0.5 + 1.6, 0, tone);
  const floors = Math.max(3, Math.floor(h / 7));
  for (let f = 0; f < floors; f++){
    const wy = 5.4 + f * (h / floors);
    const col = (f + seed) % 3 === 0 ? C.glassGold : C.glassLit;
    b.box(w * 0.96, 3.4, d * 0.78, 0, wy, 0, col);
    b.box(w * 0.78, 3.4, d * 0.92, 0, wy, 0, C.glass);
    b.box(w * 0.97, 0.9, d * 0.93, 0, wy - 2.2, 0, C.trim);
  }
  // Rooftop mechanical penthouse + solar slats + water tank
  b.box(w * 0.96, 2.2, d * 0.92, 0, h + 2.4, 0, C.concDark);
  b.box(w * 0.42, 5.5, d * 0.42, -w * 0.16, h + 5.6, -d * 0.12, C.steel);
  b.box(w * 0.34, 1.0, d * 0.34,  w * 0.22, h + 4.0,  d * 0.16, C.solar);
  b.cyl(1.0, 1.0, 11, 6, -w * 0.16, h + 13.5, -d * 0.12, C.steelHi);
  b.box(2.0, 2.0, 2.0, -w * 0.16, h + 19.2, -d * 0.12, C.red);
  return b.mesh();
}

/* --- 7. volatile fuel depot (chain-explosive oil refinery tank farm) --- */
export function fuelDepot(w, d, seed){
  const b = new Build();
  b.box(w * 1.06, 2.0, d * 1.06, 0, 1.0, 0, C.concDark);
  // Perimeter containment berm with hazard stripes
  b.box(w * 1.04, 3.2, 2.2, 0, 2.6,  d * 0.51, C.concrete);
  b.box(w * 1.04, 3.2, 2.2, 0, 2.6, -d * 0.51, C.concrete);
  b.box(w * 0.42, 1.6, 2.5, 0, 4.4,  d * 0.51, C.hazard);

  // Three large cylindrical fuel storage tanks with red warning bands
  const r = Math.min(w, d) * 0.22;
  const th = 16 + (seed % 3) * 3;
  const spots = [[-w * 0.26, -d * 0.14], [w * 0.26, -d * 0.14], [0, d * 0.20]];
  for (const [tx, tz] of spots){
    b.cyl(r, r, th, 12, tx, th * 0.5 + 2, tz, C.white);
    b.cyl(r + 0.4, r + 0.4, 2.6, 12, tx, th * 0.72 + 2, tz, C.red);
    b.cyl(r + 0.5, r + 0.5, 1.4, 12, tx, th + 2, tz, C.steel);
  }
  // Overhead steel pipeline bridge + pump house + vertical flare stack
  b.box(w * 0.56, 2.2, 2.6, 0, th * 0.82 + 2, -d * 0.14, C.steel);
  b.box(2.6, 2.2, d * 0.36, 0, th * 0.82 + 2, 0, C.hazard);
  b.box(10, 7, 10, -w * 0.32, 5.5, d * 0.26, C.shed);
  b.cyl(1.4, 2.0, th + 12, 8, w * 0.34, (th + 12) * 0.5 + 2, d * 0.28, C.gun);
  b.box(3.2, 3.2, 3.2, w * 0.34, th + 15.2, d * 0.28, C.hazard); // flare tip
  return b.mesh();
}

/* --- 8. industrial power plant (turbine hall + twin striped smokestacks) --- */
export function powerPlant(w, d, seed){
  const b = new Build();
  b.box(w * 1.06, 2.0, d * 1.06, 0, 1.0, 0, C.concDark);
  // Heavy turbine hall
  b.box(w * 0.86, 18, d * 0.54, 0, 11, d * 0.14, C.concrete);
  b.box(w * 0.90, 2.4, d * 0.58, 0, 21, d * 0.14, C.steel);
  for (let i = -2; i <= 2; i++){
    b.box(4.4, 8, 1.4, i * (w * 0.16), 13, d * 0.42, C.glassGold);
  }
  // Twin tall tapered concrete smokestacks with red/white aviation stripes
  for (const sx of [-w * 0.24, w * 0.24]){
    b.cyl(3.8, 6.0, 38, 10, sx, 21, -d * 0.22, C.concLite);
    b.cyl(4.4, 4.9, 4.5, 10, sx, 34, -d * 0.22, C.red);
    b.cyl(4.9, 5.4, 4.5, 10, sx, 26, -d * 0.22, C.white);
    b.cyl(4.1, 4.1, 2.0, 10, sx, 40.5, -d * 0.22, C.gun);
  }
  // Electrical transformer yard
  for (let i = -1; i <= 1; i++){
    b.box(5.5, 6, 5.5, i * 11, 5, -d * 0.04, C.steel);
    b.box(6.0, 1.2, 6.0, i * 11, 8.4, -d * 0.04, C.hazard);
  }
  return b.mesh();
}

/* --- 9. military early-warning radar & comms tower --- */
export function radarTower(w, d, seed){
  const b = new Build();
  b.box(w * 1.05, 2.2, d * 1.05, 0, 1.1, 0, C.concDark);
  b.box(w * 0.78, 11, d * 0.78, 0, 7.5, 0, C.concrete);
  b.box(w * 0.82, 2.0, d * 0.82, 0, 13.6, 0, C.hazard);
  // Central tower shaft with red/white bands
  b.box(10, 22, 10, 0, 25, 0, C.steel);
  b.box(11, 4, 11, 0, 29, 0, C.red);
  b.box(11, 4, 11, 0, 22, 0, C.white);
  // Upper radar deck + white radome + wide directional dish array
  b.box(18, 2.6, 18, 0, 37, 0, C.concDark);
  b.cyl(7.5, 8.5, 9, 10, 0, 42.5, 0, C.white);
  b.box(24, 5.5, 2.4, 0, 46, 0, C.white, (seed % 5) * 0.6);
  b.box(25, 1.4, 2.8, 0, 49, 0, C.red, (seed % 5) * 0.6);
  return b.mesh();
}

/* --- 10. fortified command bunker citadel --- */
export function bunker(){
  const b = new Build();
  b.box(164, 6, 144, 0, 3, 0, C.concDark);
  for (const sx of [-74, 74]) for (const sz of [-64, 64]){
    b.box(14, 11, 14, sx, 8.5, sz, C.concrete);
    b.box(10, 2, 10, sx, 14.5, sz, C.hazard);
  }
  b.box(128, 26, 106, 0, 16, 0, C.concrete);
  b.box(138, 6, 116, 0, 31, 0, C.concDark);
  b.box(64, 10, 64, 0, 39, 0, C.concrete);
  b.box(4, 0.8, 28, -10, 44.5, 0, C.hazard);
  b.box(4, 0.8, 28,  10, 44.5, 0, C.hazard);
  b.box(22, 0.8, 4,   0, 44.5, 0, C.hazard);
  for (let i=-2;i<=2;i++){
    b.box(14, 4, 2, i*22, 18, 54, '#1F2228');
    b.box(2, 4, 14, 65, 18, i*18, '#1F2228');
  }
  b.box(28, 8, 4, 0, 12, 54, C.gun);
  b.box(32, 2, 4.4, 0, 17, 54, C.hazard);
  b.box(4, 30, 4, -48, 46, -32, C.ac);
  b.box(20, 2.2, 2.2, -48, 58, -32, C.red);
  b.box(12, 2.2, 2.2, -48, 52, -32, C.white);
  b.cyl(10, 12, 12, 10, 42, 40, -34, C.white);
  b.cyl(12.5, 12.5, 2, 10, 42, 35, -34, C.red);
  b.box(32, 9, 28, -40, 37, 26, C.shed);
  return b.mesh();
}

/* --- 11. flak emplacement --- */
export function flakGun(){
  const b = new Build();
  for (let i=0;i<10;i++){
    const a = (i/10)*Math.PI*2;
    b.box(9.5, 4.5, 6.2, Math.cos(a)*16, 2.2, Math.sin(a)*16, i%2 ? C.sand : C.sandDark, -a);
  }
  b.cyl(12, 13, 2.5, 10, 0, 2.5, 0, C.concDark);
  b.box(10, 4.5, 10, 0, 6.2, 0, C.steel);
  b.box(17, 9.5, 3.2, 0, 10.5, 8, C.steel);
  b.box(3, 6.5, 6.5, -9.5, 9.5, 2, C.steel);
  b.box(3, 6.5, 6.5,  9.5, 9.5, 2, C.steel);
  b.box(2.2, 2.2, 24, -3.2, 13.5, 2, C.gun);
  b.box(2.2, 2.2, 24,  3.2, 13.5, 2, C.gun);
  b.box(3.4, 3.4, 4.2, -3.2, 13.5, 14.5, C.red);
  b.box(3.4, 3.4, 4.2,  3.2, 13.5, 14.5, C.red);
  b.box(6, 4.5, 6, 12, 5, -6, C.shedDark);
  b.box(6, 4.5, 6, -12, 5, -6, C.shedDark);
  return b.mesh();
}

/* --- 12. decorative 3D terraced desert mesa plateau (biome-tinted!) --- */
export function mesa(w, h, d, seed, biome){
  const b = new Build();
  const rot = ((seed || 0) % 7) * 0.45;
  const baseC = biome === 3 ? C.redBase : ((biome === 1 || biome === 4) ? C.basBase : C.mesaBase);
  const midC  = biome === 3 ? C.redMid  : ((biome === 1 || biome === 4) ? C.basMid  : C.mesaMid);
  const topC  = biome === 3 ? C.redTop  : ((biome === 1 || biome === 4) ? C.basTop  : C.mesaTop);
  b.box(w, h * 0.42, d, 0, h * 0.21, 0, baseC, rot);
  b.box(w * 0.78, h * 0.36, d * 0.76, (seed % 3 - 1) * 4, h * 0.56, 2, midC, rot + 0.14);
  b.box(w * 0.54, h * 0.28, d * 0.54, -(seed % 2) * 3, h * 0.84, -2, topC, rot - 0.1);
  return b.mesh();
}

/* --- 13. major city central plaza monument spire (landmark centerpiece inside central roundabout) --- */
export function monument(seed){
  const b = new Build();
  b.cyl(15, 16, 2.2, 12, 0, 1.1, 0, C.concLite);       // stone fountain basin rim
  b.cyl(12, 12, 1.6, 12, 0, 1.9, 0, C.glassLit);       // turquoise fountain water
  b.box(10, 4.5, 10, 0, 4.2, 0, C.concrete);           // stepped marble plinth
  b.box(7, 3.0, 7, 0, 7.8, 0, C.trim);
  b.box(4.6, 22, 4.6, 0, 20, 0, C.wallLit);            // tall sandstone obelisk shaft
  b.box(5.0, 2.0, 5.0, 0, 27, 0, C.hazard);            // golden decorative collar
  b.box(3.0, 6, 3.0, 0, 33.5, 0, C.trim);              // tapered spire tip
  b.box(2.2, 2.2, 2.2, 0, 37.5, 0, seed % 2 ? C.hazard : C.glassLit); // sunlit finial
  return b.mesh();
}

/* --- 14. moving armored highway convoy vehicles ('tanker', 'cargo', 'guntruck') --- */
export function convoyTruck(kind){
  const b = new Build();
  // Heavy 6-wheel desert chassis + wheels (nose faces +z)
  b.box(13, 3.2, 30, 0, 3.2, 0, C.gun);
  for (const wz of [-10, 0, 10]){
    b.box(15.2, 4.0, 5.0, 0, 2.2, wz, '#1E2228');
  }
  // Armored cab at front (+z)
  const cabCol = kind === 'tanker' ? C.white : (kind === 'guntruck' ? C.steel : C.shed);
  b.box(12.2, 6.5, 9.5, 0, 7.6, 10.2, cabCol);
  b.box(10.8, 3.0, 1.4, 0, 8.6, 14.8, C.glassLit); // windshield
  b.box(12.6, 1.2, 1.6, 0, 4.4, 15.4, C.hazard);   // front bumper bar

  if (kind === 'tanker'){
    // Volatile white/red fuel tanker drum (chain-explosive!)
    b.cyl(5.8, 5.8, 18.5, 10, 0, 9.2, -4.5, C.white);
    b.box(12.2, 11.8, 4.2, 0, 9.2, -4.5, C.red);   // hazard red band
    b.box(11.4, 1.6, 16, 0, 14.8, -4.5, C.hazard); // top catwalk stripe
  } else if (kind === 'guntruck'){
    // Armored AA escort bed with elevated twin cannons
    b.box(12.4, 4.6, 17, 0, 6.8, -4.5, C.shedDark);
    b.box(8.4, 4.2, 8.4, 0, 10.6, -4.5, C.steel);
    b.box(1.6, 1.6, 15, -2.0, 12.6, -1.0, C.gun);
    b.box(1.6, 1.6, 15,  2.0, 12.6, -1.0, C.gun);
    b.box(2.4, 2.4, 2.8, -2.0, 12.6,  6.5, C.red);
    b.box(2.4, 2.4, 2.8,  2.0, 12.6,  6.5, C.red);
  } else {
    // Munitions / ordnance supply flatbed with tarp & hazard crates
    b.box(12.6, 7.2, 18.5, 0, 8.2, -4.5, C.sandDark);
    b.box(11.6, 2.0, 17.5, 0, 12.2, -4.5, C.sand);
    b.box(12.8, 1.6, 3.2, 0, 9.0, -4.5, C.hazard);
  }
  return b.mesh();
}

/* --- 15. Ground-to-Air SAM Missile Battery (angled quad tubes + tracking radar) --- */
export function samLauncher(){
  const b = new Build();
  // Octagonal concrete revetment pad + hazard trim
  b.box(28, 3.2, 28, 0, 1.6, 0, C.pad);
  b.box(30, 1.4, 30, 0, 0.7, 0, C.sandDark);
  b.box(29, 0.9, 2.4, 0, 3.2, 13.5, C.hazard);
  b.box(29, 0.9, 2.4, 0, 3.2, -13.5, C.hazard);
  // Armored turret pedestal
  b.box(14, 7.5, 14, 0, 6.8, 0, C.shedDark);
  b.box(10, 3.6, 12, 0, 11.4, -1, C.steel);
  // Quad elevated SAM missile canisters (angled skyward)
  const pod = new THREE.Group();
  const pb = new Build();
  for (const sx of [-4.2, -1.5, 1.5, 4.2]){
    pb.box(2.3, 2.3, 18.0, sx, 0, 0, C.shed);
    pb.box(2.5, 2.5, 2.4, sx, 0, 8.6, C.red);   // red warhead cap
    pb.box(2.5, 2.5, 1.8, sx, 0, -8.5, C.gun);  // exhaust breech
  }
  pb.box(11.6, 1.6, 6.0, 0, -1.6, 0, C.gun);
  const podMesh = pb.mesh();
  podMesh.position.set(0, 15.2, 0);
  podMesh.rotation.x = -0.58;
  // Tracking radar mast beside launcher
  b.box(2.6, 11.0, 2.6, -9.5, 8.5, -7.5, C.steel);
  b.box(7.8, 4.2, 1.8, -9.5, 15.2, -7.5, C.white);
  b.box(2.2, 2.2, 2.2, -9.5, 15.2, -6.4, C.red);

  const g = new THREE.Group();
  g.add(b.mesh());
  pod.add(podMesh);
  g.add(pod);
  g.userData.pod = pod;
  return g;
}
