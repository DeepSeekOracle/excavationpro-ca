/* Town structures and the flak emplacement. Each model is one merged, vertex-coloured mesh.
   Footprints are passed in so a building matches the collision box the mission logic uses. */

import * as THREE from '../vendor/three.module.js';

const C = {
  wall: '#C8B89A', wallDark: '#A89878', wallLit: '#DCCDAF',
  roof: '#8A4A38', roofDark: '#6A3428', roofTile: '#A85A42',
  concrete: '#8E8577', glass: '#2E4A5A', glassLit: '#6FA8C8',
  door: '#4A3A2A', trim: '#E8DCC4', ac: '#9AA3AD',
  shed: '#7A8A6A', shedDark: '#4E5A44',
  sand: '#C8A878', sandDark: '#8A7452', steel: '#5A626C', gun: '#3A4048', red: '#C03A1E'
};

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
      this.nor.push(n[i],n[i+1],n[i+2]);
      const ny = n[i+1];
      const k = ny > 0.5 ? 1.16 : (ny < -0.5 ? 0.44 : 0.74);
      this.col.push(Math.min(1,c.r*k), Math.min(1,c.g*k), Math.min(1,c.b*k));
    }
    geo.dispose();
  }
  box(w,h,d,x,y,z,color,rotY){ this.add(new THREE.BoxGeometry(w,h,d), color, x,y,z, rotY); }
  /* gable roof: two slabs leaning off a ridge, built from thin boxes */
  gable(w, d, h, x, y, z, color){
    const half = d/2;
    const steps = 4;
    for (let i=0;i<steps;i++){
      const t = (i+0.5)/steps;
      const ww = w * (1 - t*0.55);
      const yy = y + h * t;
      const dd = half * (1 - t) + 1;
      this.box(ww, 0.9, dd*2, x, yy, z, i % 2 ? color : C.roofDark);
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

/* --- house: small, gabled, chimney, porch --- */
export function house(w, d, seed){
  const b = new Build();
  const h = 10 + (seed % 3) * 2;
  b.box(w, 1, d, 0, 0.5, 0, C.concrete);
  b.box(w*0.92, h, d*0.88, 0, h/2 + 1, 0, C.wall);
  // windows
  const rows = 1, cols = Math.max(2, Math.round(w/16));
  for (let r=0;r<rows;r++){
    for (let c=0;c<cols;c++){
      const wx = -w*0.36 + (c+0.5)*(w*0.72/cols);
      b.box(5, 4, 1, wx, h*0.55, d*0.45, C.glassLit);
      b.box(5, 4, 1, wx, h*0.55, -d*0.45, C.glassLit);
    }
  }
  b.box(6, 8, 1, 0, 5, d*0.45, C.door);
  b.box(10, 1, 4, 0, 3, d*0.5, C.trim);            // porch
  // roof
  b.gable(w*0.95, d*0.95, h*0.55, 0, h + 1, 0, C.roof);
  b.box(2, 6, 2, w*0.28, h + h*0.35, -d*0.2, C.wallDark); // chimney
  return b.mesh();
}

/* --- apartment: 3 storeys, flat roof, balconies --- */
export function apartment(w, d, seed){
  const b = new Build();
  const floors = 3 + (seed % 2);
  const fh = 8;
  const h = floors * fh;
  b.box(w, 1, d, 0, 0.5, 0, C.concrete);
  b.box(w, h, d, 0, h/2 + 1, 0, C.wallDark);
  // window grid
  const cols = Math.max(3, Math.round(w/14));
  for (let f=0;f<floors;f++){
    for (let c=0;c<cols;c++){
      const wx = -w*0.38 + (c+0.5)*(w*0.76/cols);
      const wy = 4 + f*fh;
      b.box(6, 4, 1, wx, wy, d/2 + 0.5, (c+f) % 3 ? C.glass : C.glassLit);
      b.box(6, 4, 1, wx, wy, -d/2 - 0.5, (c+f) % 3 ? C.glass : C.glassLit);
    }
    // balcony slab + rail
    if (f > 0 && f % 2 === 0){
      b.box(w*0.9, 1, 5, 0, 2 + f*fh, d/2 + 2.5, C.trim);
      b.box(w*0.9, 2, 1, 0, 3.4 + f*fh, d/2 + 4.6, C.wallDark);
    }
  }
  // roof parapet + plant
  b.box(w, 2, 1, 0, h + 2, d/2 - 0.5, C.concrete);
  b.box(w, 2, 1, 0, h + 2, -d/2 + 0.5, C.concrete);
  b.box(1, 2, d, w/2 - 0.5, h + 2, 0, C.concrete);
  b.box(1, 2, d, -w/2 + 0.5, h + 2, 0, C.concrete);
  b.box(10, 4, 8, w*0.2, h + 4, -d*0.15, C.ac);
  b.box(6, 3, 6, -w*0.2, h + 3.5, d*0.1, C.ac);
  b.box(3, 9, 3, -w*0.32, h + 6, d*0.25, C.shedDark);   // stair head
  return b.mesh();
}

/* --- warehouse: flat roof, roller door, vents --- */
export function warehouse(w, d, seed){
  const b = new Build();
  const h = 13 + (seed % 3) * 2;
  b.box(w, 1, d, 0, 0.5, 0, C.concrete);
  b.box(w, h, d, 0, h/2 + 1, 0, C.shed);
  b.box(w*0.9, 2, d*0.9, 0, h + 1.5, 0, C.shedDark);
  b.box(w*0.45, h*0.6, 2, 0, h*0.3 + 1, d/2 + 0.5, C.door);
  for (let i=-1;i<=1;i++) b.box(4, 3, 4, i*w*0.28, h + 4, 0, C.ac);
  // loading dock
  b.box(w*0.5, 3, 6, 0, 1.5, d/2 + 4, C.concrete);
  return b.mesh();
}

/* --- shop: corner store with awning and sign --- */
export function shop(w, d, seed){
  const b = new Build();
  const h = 11 + (seed % 2) * 2;
  b.box(w, 1, d, 0, 0.5, 0, C.concrete);
  b.box(w, h, d, 0, h/2 + 1, 0, C.wallLit);
  b.box(w*0.8, 5, 1, 0, h*0.55, d/2 + 0.5, C.glassLit);   // shopfront
  b.box(w*0.9, 1, 5, 0, h*0.8, d/2 + 3, C.roofTile);      // awning
  b.box(w*0.6, 3, 1, 0, h - 2, d/2 + 0.6, C.red);         // sign band
  b.box(w*0.9, 2, d*0.9, 0, h + 1.5, 0, C.roofDark);
  b.box(6, 3, 6, w*0.25, h + 3.5, 0, C.ac);
  return b.mesh();
}

/* --- command bunker: the mission target --- */
export function bunker(){
  const b = new Build();
  b.box(150, 6, 130, 0, 3, 0, '#6E6659');            // apron
  b.box(120, 26, 100, 0, 16, 0, '#8E8577');          // main block
  b.box(132, 6, 112, 0, 31, 0, '#7A7266');           // roof slab
  b.box(60, 10, 60, 0, 39, 0, '#6E6659');            // upper deck
  for (let i=-2;i<=2;i++){                            // firing slits
    b.box(14, 4, 2, i*22, 18, 51, '#2A2A2E');
    b.box(2, 4, 14, 61, 18, i*18, '#2A2A2E');
  }
  b.box(26, 6, 4, 0, 12, 51, '#3A3A40');              // blast door
  b.box(4, 26, 4, -46, 44, -30, '#9AA3AD');           // antenna mast
  b.box(18, 2, 2, -46, 56, -30, '#C03A1E');
  b.box(30, 8, 30, 40, 36, -34, '#5E6B4A');           // generator shed
  return b.mesh();
}

/* --- flak emplacement: sandbag ring, twin barrels, shield --- */
export function flakGun(){
  const b = new Build();
  // sandbag ring
  for (let i=0;i<10;i++){
    const a = (i/10)*Math.PI*2;
    b.box(9, 4, 6, Math.cos(a)*16, 2, Math.sin(a)*16, i%2 ? C.sand : C.sandDark, -a);
  }
  b.box(20, 2, 20, 0, 3, 0, C.sandDark);
  // mount + shield
  b.box(10, 4, 10, 0, 6, 0, C.steel);
  b.box(16, 9, 3, 0, 10, 8, C.steel);
  b.box(3, 6, 6, -9, 9, 2, C.steel);
  // twin barrels angled up and forward
  b.box(2, 2, 22, -3, 13, 2, C.gun);
  b.box(2, 2, 22, 3, 13, 2, C.gun);
  b.box(3, 3, 4, -3, 13, 14, C.red);
  b.box(3, 3, 4, 3, 13, 14, C.red);
  // ammo boxes
  b.box(6, 4, 6, 12, 5, -6, C.shedDark);
  b.box(6, 4, 6, -12, 5, -6, C.shedDark);
  return b.mesh();
}
