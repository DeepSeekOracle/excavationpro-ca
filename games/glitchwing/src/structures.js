/* Upgraded Desert Sortie 3D structures: directional sunlight shading on every face,
   courtyard villas, desert towers with beacons & satellite dishes, military supply depots
   with fuel silos, striped bazaar shops, fortified Command Citadel with helipad & radar,
   detailed flak nests, and decorative 3D sandstone mesas. */

import * as THREE from '../vendor/three.module.js';

const C = {
  wall: '#D0BE9E', wallDark: '#AE9C7C', wallLit: '#E4D4B6', wallWarm: '#C6A67E',
  roof: '#924C38', roofDark: '#6A3426', roofTile: '#B46046',
  concrete: '#92897B', concDark: '#6E665A', glass: '#264454', glassLit: '#74C0E0',
  door: '#4A3624', trim: '#EEE2CA', ac: '#9EA8B4',
  shed: '#728264', shedDark: '#4A5640', hazard: '#E8A838',
  sand: '#D0AE7E', sandDark: '#927852', steel: '#5E6874', gun: '#343A42',
  red: '#CC3A24', white: '#E8EEF4', solar: '#284C72',
  mesaTop: '#C48458', mesaMid: '#98603E', mesaBase: '#6C442E'
};

// Warm desert sun direction (gives every vertical wall true 3D lit-vs-shadow contrast!)
const SUN_X = 0.44, SUN_Y = 0.80, SUN_Z = 0.40;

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
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }));
  }
}

/* --- desert adobe villa / house: stone plinth, courtyard wall, terracotta roof, water tank --- */
export function house(w, d, seed){
  const b = new Build();
  const h = 10 + (seed % 3) * 2;
  const wallCol = seed % 2 ? C.wall : C.wallWarm;
  b.box(w, 1.4, d, 0, 0.7, 0, C.concrete);
  b.box(w*0.90, h, d*0.86, 0, h/2 + 1.2, 0, wallCol);
  // Decorative trim cornice under eaves
  b.box(w*0.94, 1.2, d*0.90, 0, h + 1.0, 0, C.trim);
  const cols = Math.max(2, Math.round(w/15));
  for (let c=0;c<cols;c++){
    const wx = -w*0.35 + (c+0.5)*(w*0.70/cols);
    b.box(5.4, 4.4, 1.2, wx, h*0.56, d*0.44, C.door);
    b.box(4.0, 3.2, 1.4, wx, h*0.56, d*0.445, C.glassLit);
    b.box(4.6, 3.6, 1.2, wx, h*0.56, -d*0.44, C.glass);
  }
  b.box(6, 7.5, 1.2, 0, 4.8, d*0.44, C.door);
  b.box(12, 1.2, 5, 0, 2.2, d*0.49, C.trim); // shaded porch
  if (seed % 3 === 0){
    // Flat parapet rooftop with blue water tank & shade pergola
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

/* --- desert tower / apartment: multi-story, framed windows, balconies, dish & warning beacon --- */
export function apartment(w, d, seed){
  const b = new Build();
  const floors = 3 + (seed % 2);
  const fh = 8;
  const h = floors * fh;
  b.box(w*1.04, 1.6, d*1.04, 0, 0.8, 0, C.concDark);
  b.box(w, h, d, 0, h/2 + 1.4, 0, seed % 2 ? C.wallDark : C.wall);
  const cols = Math.max(3, Math.round(w/14));
  for (let f=0;f<floors;f++){
    // Horizontal floor belt trim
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
  // Roof parapet, HVAC, stair turret, satellite dish & red aviation beacon
  b.box(w, 2.4, 1.4, 0, h + 2.4, d/2 - 0.7, C.concrete);
  b.box(w, 2.4, 1.4, 0, h + 2.4, -d/2 + 0.7, C.concrete);
  b.box(1.4, 2.4, d, w/2 - 0.7, h + 2.4, 0, C.concrete);
  b.box(1.4, 2.4, d, -w/2 + 0.7, h + 2.4, 0, C.concrete);
  b.box(10, 4, 8, w*0.2, h + 3.4, -d*0.15, C.ac);
  b.box(6, 3, 6, -w*0.22, h + 2.9, d*0.12, C.ac);
  b.box(5, 8, 5, -w*0.30, h + 5.2, d*0.24, C.concDark);
  b.cyl(0.6, 0.6, 9, 6, -w*0.30, h + 11.5, d*0.24, C.steel);
  b.box(2.0, 2.0, 2.0, -w*0.30, h + 16.2, d*0.24, C.red); // rooftop warning beacon
  return b.mesh();
}

/* --- military supply warehouse: ribbed hangar roof, hazard bay, fuel silos & ammo crates --- */
export function warehouse(w, d, seed){
  const b = new Build();
  const h = 13 + (seed % 3) * 2;
  b.box(w*1.06, 1.4, d*1.06, 0, 0.7, 0, C.concDark);
  b.box(w, h, d, 0, h/2 + 1.2, 0, C.shed);
  // Ribbed industrial roof ridges
  for (let i=-2; i<=2; i++){
    b.box(w*0.96, 1.8, 2.4, 0, h + 1.8, i*(d*0.18), C.shedDark);
  }
  // Striped hazard bay frame + steel roller door
  b.box(w*0.52, h*0.66, 1.8, 0, h*0.34 + 1.2, d/2 + 0.4, C.hazard);
  b.box(w*0.44, h*0.58, 2.2, 0, h*0.31 + 1.2, d/2 + 0.5, C.gun);
  for (let i=-1;i<=1;i++) b.box(4.5, 3.2, 4.5, i*w*0.28, h + 3.6, 0, C.ac);
  // Loading dock + stacked supply crates
  b.box(w*0.56, 2.8, 7, 0, 1.5, d/2 + 4.2, C.concrete);
  b.box(5, 4, 5, w*0.18, 4.6, d/2 + 4.5, C.sand);
  // Cylindrical military fuel silo beside depot
  b.cyl(5.2, 5.2, h*0.86, 10, w*0.5 + 4.2, h*0.43 + 1.2, -d*0.18, C.white);
  b.cyl(5.5, 5.5, 1.4, 10, w*0.5 + 4.2, h*0.72, -d*0.18, C.red);
  return b.mesh();
}

/* --- bazaar corner shop: striped awning, recessed glass storefront, rooftop solar array --- */
export function shop(w, d, seed){
  const b = new Build();
  const h = 11 + (seed % 2) * 2;
  b.box(w*1.04, 1.4, d*1.04, 0, 0.7, 0, C.concrete);
  b.box(w, h, d, 0, h/2 + 1.2, 0, C.wallLit);
  b.box(w*0.82, 5.4, 1.2, 0, h*0.52, d/2 + 0.4, C.glassLit);
  // Striped terracotta/cream bazaar awning
  const stripes = 5;
  const sw = (w*0.92) / stripes;
  for (let i=0; i<stripes; i++){
    b.box(sw, 1.2, 5.6, -w*0.46 + (i+0.5)*sw, h*0.82, d/2 + 3.0, i % 2 ? C.trim : C.roofTile);
  }
  b.box(w*0.68, 2.8, 1.3, 0, h - 1.2, d/2 + 0.55, seed % 2 ? C.red : C.hazard);
  b.box(w*0.94, 2.0, d*0.94, 0, h + 1.8, 0, C.roofDark);
  // Rooftop solar panel array + AC
  b.box(w*0.44, 1.0, d*0.36, -w*0.16, h + 3.4, -d*0.08, C.solar);
  b.box(6, 3, 6, w*0.26, h + 3.6, d*0.08, C.ac);
  return b.mesh();
}

/* --- fortified command bunker citadel: glacis armor, helipad H, glowing radar dome & mast --- */
export function bunker(){
  const b = new Build();
  b.box(164, 6, 144, 0, 3, 0, C.concDark);            // perimeter apron
  // Corner blast barriers
  for (const sx of [-74, 74]) for (const sz of [-64, 64]){
    b.box(14, 11, 14, sx, 8.5, sz, C.concrete);
    b.box(10, 2, 10, sx, 14.5, sz, C.hazard);
  }
  b.box(128, 26, 106, 0, 16, 0, C.concrete);          // main armored citadel block
  b.box(138, 6, 116, 0, 31, 0, C.concDark);           // overhanging armored roof slab
  b.box(64, 10, 64, 0, 39, 0, C.concrete);            // upper command deck
  // Helipad 'H' marking on command deck roof
  b.box(4, 0.8, 28, -10, 44.5, 0, C.hazard);
  b.box(4, 0.8, 28,  10, 44.5, 0, C.hazard);
  b.box(22, 0.8, 4,   0, 44.5, 0, C.hazard);
  // Slitted gun ports
  for (let i=-2;i<=2;i++){
    b.box(14, 4, 2, i*22, 18, 54, '#1F2228');
    b.box(2, 4, 14, 65, 18, i*18, '#1F2228');
  }
  b.box(28, 8, 4, 0, 12, 54, C.gun);                  // reinforced blast door
  b.box(32, 2, 4.4, 0, 17, 54, C.hazard);
  // Tall comms mast + crimson radar beacon + radome sphere
  b.box(4, 30, 4, -48, 46, -32, C.ac);
  b.box(20, 2.2, 2.2, -48, 58, -32, C.red);
  b.box(12, 2.2, 2.2, -48, 52, -32, C.white);
  b.cyl(10, 12, 12, 10, 42, 40, -34, C.white);        // radar dome
  b.cyl(12.5, 12.5, 2, 10, 42, 35, -34, C.red);
  b.box(32, 9, 28, -40, 37, 26, C.shed);              // generator bunker
  return b.mesh();
}

/* --- flak emplacement: ringed sandbags, slatted armor shield, twin AA barrels, ammo --- */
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

/* --- decorative 3D terraced sandstone desert mesa plateau --- */
export function mesa(w, h, d, seed){
  const b = new Build();
  const rot = ((seed || 0) % 7) * 0.45;
  b.box(w, h * 0.42, d, 0, h * 0.21, 0, C.mesaBase, rot);
  b.box(w * 0.78, h * 0.36, d * 0.76, (seed % 3 - 1) * 4, h * 0.56, 2, C.mesaMid, rot + 0.14);
  b.box(w * 0.54, h * 0.28, d * 0.54, -(seed % 2) * 3, h * 0.84, -2, C.mesaTop, rot - 0.1);
  return b.mesh();
}
