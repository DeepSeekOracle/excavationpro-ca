/* The home base: detailed vertex-coloured military airfield shared by the title diorama
   and Mission mode. Exposes animated parts (radarDish, beacons, strobeLights, windsock)
   while keeping the exact runway/apron footprint and low draw-call budget. */

import * as THREE from '../vendor/three.module.js';

const C = {
  concrete: '#8F877A', concreteDark: '#6A6358', concreteLite: '#A8A092',
  steel: '#9AA5B0', steelDark: '#4D5560', steelMid: '#707A86',
  glass: '#2B628F', glassLit: '#8CE0FF', winWarm: '#FFD17A', winGlow: '#FFE8B0',
  roof: '#6E5F4E', roofDark: '#473D34',
  olive: '#5D6C4A', oliveDark: '#3B462E', oliveHi: '#74845E',
  rust: '#8E583A', amber: '#FFB347', red: '#C83B28',
  asphalt: '#28272E', asphaltLite: '#36353E',
  paint: '#E8B858', paintWhite: '#DED8C8',
  tank: '#BEB094', tankDark: '#7C6E58',
};

class Build {
  constructor(){ this.pos = []; this.nor = []; this.col = []; }
  add(geo, color, x, y, z, rotY){
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().makeRotationY(rotY || 0);
    m.setPosition(x, y, z);
    g.applyMatrix4(m);
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const c = new THREE.Color(color);
    for (let i=0;i<p.length;i+=3){
      this.pos.push(p[i], p[i+1], p[i+2]);
      this.nor.push(n[i], n[i+1], n[i+2]);
      const ny = n[i+1];
      const k = ny > 0.5 ? 1.16 : (ny < -0.5 ? 0.42 : 0.76);
      this.col.push(Math.min(1, c.r*k), Math.min(1, c.g*k), Math.min(1, c.b*k));
    }
    geo.dispose();
  }
  box(w,h,d, x,y,z, color, rotY){ this.add(new THREE.BoxGeometry(w,h,d), color, x,y,z, rotY); }
  cyl(rt,rb,h,seg, x,y,z, color){ this.add(new THREE.CylinderGeometry(rt,rb,h,seg), color, x,y,z, 0); }
  mesh(){
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeBoundingSphere();
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }));
  }
}

/* 1 — control tower with observation catwalk, lit dusk glass, comms masts & separate spinning radar */
function tower(){
  const b = new Build();
  // base plinth + entry stairwell
  b.box(50, 6, 50, 0, 3, 0, C.concreteDark);
  b.box(36, 26, 36, 0, 19, 0, C.concrete);
  b.box(38, 3, 38, 0, 33, 0, C.concreteDark);
  // lower office warm dusk windows
  for (let i=-1;i<=1;i++) b.box(6, 5, 1.2, i*10, 20, 18.2, C.winWarm);
  for (let i=-1;i<=1;i++) b.box(1.2, 5, 6, -18.2, 20, i*10, C.winWarm);
  b.box(8, 11, 2, 0, 8.5, 18.4, C.steelDark);
  b.box(12, 2, 5, 0, 14.5, 19.5, C.steelMid);
  // shaft with structural corner ribs + safety red/white aviation bands
  b.box(20, 46, 20, 0, 57, 0, C.steel);
  b.box(21, 5, 21, 0, 66, 0, C.red);
  b.box(21, 5, 21, 0, 56, 0, C.paintWhite);
  b.box(21, 5, 21, 0, 46, 0, C.red);
  b.box(22, 3, 22, 0, 81, 0, C.steelDark);
  // observation deck catwalk + handrail posts
  b.box(44, 2.4, 44, 0, 83.2, 0, C.steelMid);
  for (const s of [-21, 21]){
    b.box(44, 1, 1, 0, 87.5, s, C.steel);
    b.box(1, 1, 44, s, 87.5, 0, C.steel);
    for (let k=-20;k<=20;k+=10){
      b.box(1, 4, 1, k, 85.5, s, C.steelDark);
      b.box(1, 4, 1, s, 85.5, k, C.steelDark);
    }
  }
  // angled glass control cab + glowing amber/cyan interior consoles
  b.box(34, 15, 34, 0, 91, 0, C.glass);
  b.box(35, 3.6, 35, 0, 93, 0, C.glassLit);
  b.box(34.6, 2.2, 2, 0, 89, 16.6, C.winWarm);
  b.box(2, 2.2, 34.6, -16.6, 89, 0, C.winWarm);
  // corner mullions
  for (const sx of [-16.8, 16.8]) for (const sz of [-16.8, 16.8]){
    b.box(2.2, 16, 2.2, sx, 91, sz, C.steelDark);
  }
  b.box(38, 2.4, 38, 0, 99.5, 0, C.steelDark);
  b.box(30, 3.2, 30, 0, 102, 0, C.roof);
  // tall comms mast + crossbars
  b.box(2, 22, 2, 11, 113, 11, C.steelDark);
  b.box(8, 1.2, 1.2, 11, 120, 11, C.steel);
  b.box(1.2, 1.2, 8, 11, 120, 11, C.steel);
  b.box(5, 1.2, 1.2, 11, 115, 11, C.steel);
  // radar pedestal at center
  b.cyl(4.5, 5.5, 6, 8, -2, 106, -2, C.steelDark);
  return b.mesh();
}

/* separate rotating radar dish mesh for the control tower roof */
function towerRadarDish(){
  const b = new Build();
  b.box(2.5, 5, 2.5, 0, 2.5, 0, C.steelDark);
  b.box(20, 4.5, 2.2, 0, 6.2, 0, C.paintWhite);
  b.box(21, 1.4, 2.8, 0, 8.6, 0, C.red);
  b.box(21, 1.4, 2.8, 0, 3.8, 0, C.red);
  b.box(3, 2, 5, 0, 6.2, 3, C.amber);
  const m = b.mesh();
  m.userData.keepUnlit = false;
  return m;
}

/* 2 — hangar with ribbed quonset roof, squadron stripes & glowing warm interior bay */
function hangar(){
  const b = new Build();
  b.box(156, 4, 116, 0, 2, 0, C.concreteDark);
  b.box(142, 26, 98, 0, 16, 0, C.olive);
  // side wall windows + amber safety trim
  b.box(143, 2.2, 99, 0, 6, 0, C.oliveDark);
  for (let z=-32; z<=32; z+=16){
    b.box(1.5, 5, 8, -71.2, 18, z, C.winWarm);
    b.box(1.5, 5, 8,  71.2, 18, z, C.winWarm);
  }
  const steps = [[134,10],[120,8],[102,7],[78,6],[48,5]];
  let y = 29;
  for (const [w, h] of steps){
    b.box(w, h, 94, 0, y + h/2, 0, C.oliveDark);
    y += h;
  }
  // structural corrugated ribs across the arched roof
  for (let z=-38; z<=38; z+=19){
    b.box(138, 1.8, 2.2, 0, 32, z, C.oliveHi);
    b.box(112, 1.8, 2.2, 0, 45, z, C.oliveHi);
    b.box(68, 1.8, 2.2, 0, 56, z, C.oliveHi);
  }
  // open hangar door with warm golden interior workshop light!
  b.box(60, 23, 3, 0, 13.5, 49.5, '#1D1814');
  b.box(52, 17, 1.5, 0, 11.5, 50.6, '#7A4F22');       // warm recessed bounce
  b.box(44, 5, 1.2, 0, 20.5, 51.0, C.winWarm);        // overhead interior flood strip
  b.box(66, 3.5, 5, 0, 26, 50, C.steel);
  b.box(66, 1.5, 5.4, 0, 28, 50, C.amber);            // clearance stripe
  b.box(4, 25, 5, -31, 13, 50, C.steel);
  b.box(4, 25, 5,  31, 13, 50, C.steel);
  // side annex + vents + exhaust stack
  b.box(38, 19, 36, 85, 9.5, 22, C.concrete);
  b.box(40, 2.5, 38, 85, 20, 22, C.roofDark);
  b.box(12, 5, 1.5, 85, 13, 40.4, C.winWarm);
  for (const x of [-40, 0, 40]) b.box(9, 5, 9, x, 58, 10, C.steelDark);
  return b.mesh();
}

/* 3 — barracks with warm dusk-lit windows & awning */
function barracks(){
  const b = new Build();
  b.box(106, 4, 48, 0, 2, 0, C.concreteDark);
  b.box(98, 20, 40, 0, 14, 0, C.roof);
  b.box(100, 5, 32, 0, 25, 0, C.roofDark);
  b.box(82, 4, 22, 0, 30, 0, C.roofDark);
  b.box(54, 3, 12, 0, 34, 0, C.roofDark);
  // alternating warm lit dusk windows + dark glass
  for (let i=-3;i<=3;i++){
    const col = (i === -2 || i === 0 || i === 2) ? C.winWarm : C.glass;
    b.box(8, 6, 1.2, i*13, 14, 20.4, col);
    b.box(9, 1.2, 2.5, i*13, 17.5, 20.8, C.roofDark); // window brow
  }
  b.box(10, 12, 2, 30, 8, 20.6, C.steelDark);
  b.box(14, 2, 5, 30, 15, 22, C.steelMid);
  b.box(7, 13, 7, -34, 27, 0, C.steelDark);
  b.box(8, 4, 8, 18, 28, 4, C.steelMid);              // rooftop HVAC
  return b.mesh();
}

/* 4 — fuel farm with red/white hazard stripes, catwalk & piping */
function fuelFarm(){
  const b = new Build();
  b.box(124, 3.5, 74, 0, 1.75, 0, C.concreteDark);
  const spots = [[-34, -12], [0, -12], [34, -12]];
  for (const [x, z] of spots){
    b.cyl(20, 20, 31, 14, x, 17.5, z, C.tank);
    b.cyl(20.6, 20.6, 3.2, 14, x, 26, z, C.red);       // hazard band
    b.cyl(21, 21, 2.2, 14, x, 33, z, C.tankDark);
    b.cyl(21, 21, 2.2, 14, x, 3.5, z, C.tankDark);
    b.box(3, 3, 3, x, 35, z, C.steelDark);
  }
  // overhead catwalk + manifold pipes
  b.box(78, 2, 7, 0, 34, -12, C.steelMid);
  b.box(76, 3.2, 3.2, 0, 6.5, 6, C.steelDark);
  b.box(76, 2.4, 2.4, 0, 10.5, 6, C.amber);
  b.box(28, 17, 22, 42, 9.5, 16, C.concrete);
  b.box(30, 2.2, 24, 42, 19, 16, C.roofDark);
  b.box(8, 5, 1.2, 42, 12, 27.4, C.winWarm);
  b.box(4, 12, 4, 42, 24, 16, C.steelDark);
  for (let i=-5;i<=5;i++) b.box(5, 1.2, 1.6, i*10, 3.8, 36, C.amber);
  return b.mesh();
}

/* 5 — maintenance shed with lit bay windows & antenna */
function shed(){
  const b = new Build();
  b.box(98, 3.5, 58, 0, 1.75, 0, C.concreteDark);
  b.box(92, 17, 52, 0, 11.5, 0, C.steel);
  b.box(96, 2.5, 56, 0, 21, 0, C.steelDark);
  b.box(16, 6, 12, -26, 25, 0, C.steelDark);
  b.box(10, 4, 10, 8, 24, 6, C.steelDark);
  b.box(3, 14, 3, 34, 29, -14, C.rust);
  b.box(26, 12, 2, -22, 7.5, 26.5, C.oliveDark);
  b.box(20, 12, 2,  16, 7.5, 26.5, C.oliveDark);
  for (let i=-1;i<=1;i++) b.box(11, 5, 1.2, i*26, 15, 26.2, i === 0 ? C.winWarm : C.glassLit);
  return b.mesh();
}

/* 6 — runway with shoulders, touchdown marks, edge fixtures & light poles */
function runway(len, wid){
  const b = new Build();
  b.box(wid, 3, len, 0, 1.5, 0, C.asphalt);
  b.box(wid + 92, 1, len + 160, 0, 0.3, 0, '#6B5236');
  b.box(wid + 36, 1.2, len + 60, 0, 0.65, 0, C.concreteDark);
  // subtle worn rubber tire streaks near touchdown zones
  b.box(32, 0.4, 240, 0, 3.15, -len/2 + 220, '#1D1B21');
  b.box(32, 0.4, 240, 0, 3.15,  len/2 - 220, '#1D1B21');
  // crisp yellow edge lines
  b.box(2.5, 0.5, len - 24, -wid/2 + 12, 3.25, 0, C.paint);
  b.box(2.5, 0.5, len - 24,  wid/2 - 12, 3.25, 0, C.paint);
  // centreline dashes
  for (let z = -len/2 + 30; z < len/2 - 20; z += 60){
    b.box(7, 0.6, 30, 0, 3.4, z, C.paintWhite);
  }
  // threshold piano keys + aiming bars at both ends
  for (const end of [-1, 1]){
    for (let i=-3;i<=3;i++){
      b.box(9, 0.6, 34, i*15, 3.4, end*(len/2 - 40), C.paintWhite);
    }
    b.box(wid - 10, 0.6, 4, 0, 3.4, end*(len/2 - 12), C.paint);
    // touchdown zone aiming blocks
    b.box(14, 0.6, 42, -26, 3.4, end*(len/2 - 150), C.paintWhite);
    b.box(14, 0.6, 42,  26, 3.4, end*(len/2 - 150), C.paintWhite);
  }
  // edge light housings
  for (let z = -len/2; z <= len/2; z += 55){
    b.box(3.5, 3, 3.5, -wid/2 + 5, 4.5, z, C.amber);
    b.box(3.5, 3, 3.5,  wid/2 - 5, 4.5, z, C.amber);
  }
  // approach light stanchions
  for (let i=0;i<6;i++){
    b.box(4, 3, 4, -wid/2 + 14, 4.5, -len/2 - 30 - i*36, C.paintWhite);
    b.box(4, 3, 4,  wid/2 - 14, 4.5, -len/2 - 30 - i*36, C.paintWhite);
  }
  return b.mesh();
}

/* 7 — detailed apron with yellow taxiways, parking bays, light poles & coastal seawall */
function detailedApron(){
  const b = new Build();
  b.box(476, 1, 1560, 0, 0.3, 0, '#7B746A');          // graded base border
  b.box(440, 2, 1500, 0, 1.0, 0, '#8E969E');          // richer weathered dusk tarmac
  b.box(500, 0.5, 1580, 0, 0.5, 0, '#7E858C');        // apron rim
  // darker concrete expansion-joint slabs across the apron
  for (let z = -700; z <= 700; z += 140){
    b.box(436, 0.3, 2, 0, 2.12, z, '#6F7780');
  }
  for (let x = -180; x <= 180; x += 90){
    b.box(2, 0.3, 1480, x, 2.12, 0, '#6F7780');
  }
  // yellow main taxiway spine + 3 cross connectors to runway
  b.box(4, 0.4, 1340, -160, 2.22, 0, C.paint);
  for (const z of [-460, 60, 560]){
    b.box(120, 0.4, 4, -220, 2.22, z, C.paint);
    b.box(80, 0.4, 24, -220, 2.18, z, '#525962');     // taxiway connector asphalt
  }
  // 3 marked jet parking bays (aligned with x=190 in world => local x=-100; z=520,280,40 => local z=480,240,0)
  for (const bz of [480, 240, 0]){
    b.box(96, 0.35, 118, -100, 2.15, bz, '#7C848D');  // bay slab
    b.box(96, 0.45, 3, -100, 2.24, bz - 58, C.paint);
    b.box(96, 0.45, 3, -100, 2.24, bz + 58, C.paint);
    b.box(3, 0.45, 118, -52, 2.24, bz, C.paint);
    // red/yellow blast edge strip behind each bay
    b.box(3, 0.5, 76, -56, 2.26, bz, C.red);
  }
  // perimeter floodlight poles along the eastern edge of the apron
  for (const lz of [-480, -140, 200, 520]){
    b.box(3, 46, 3, -38, 24, lz, C.steelDark);
    b.box(10, 2.5, 4, -42, 47, lz, C.steel);
    b.box(8, 2.5, 2.5, -43, 45.5, lz, C.winGlow);
  }
  // ground support fuel bowser / power cart parked near the Kestrel bay
  b.box(14, 9, 26, -30, 6.5, 440, C.amber);           // yellow GPU / tow tug
  b.box(14, 5, 12, -30, 12.5, 434, C.steelDark);
  b.box(16, 4, 6, -30, 3.5, 448, '#20242A');          // wheels
  b.box(16, 4, 6, -30, 3.5, 432, '#20242A');
  // concrete coastal seawall parapet along south edge (local z = 710 => world z = 750)
  b.box(460, 7, 14, 0, 4.5, 706, C.concreteDark);
  for (let bx = -210; bx <= 210; bx += 42){
    b.box(8, 2.5, 16, bx, 8.5, 706, C.amber);         // yellow seawall safety bollards
  }
  return b.mesh();
}

/* 8 — windsock pole + animated cone near the runway (MeshBasicMaterial so unlit Mission mode renders it cleanly, while menuscene relight() upgrades it to PBR) */
function windsockRig(){
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.4, 34, 6),
    new THREE.MeshBasicMaterial({ color: 0x7A848E, fog: true })
  );
  pole.position.y = 17;
  g.add(pole);
  const conePivot = new THREE.Group();
  conePivot.position.set(0, 32, 0);
  const segCols = [0xE04E36, 0xEAE4D6, 0xE04E36, 0xEAE4D6];
  for (let i = 0; i < 4; i++){
    const r0 = 3.2 - i * 0.55, r1 = 2.65 - i * 0.55;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(r1, r0, 4.4, 8),
      new THREE.MeshBasicMaterial({ color: segCols[i], fog: true })
    );
    seg.rotation.z = -Math.PI / 2;
    seg.position.x = 3 + i * 4.2;
    conePivot.add(seg);
  }
  g.add(conePivot);
  g.userData.conePivot = conePivot;
  return g;
}

export function createHomeBase(scene){
  const group = new THREE.Group();
  const g = new THREE.Group();

  const rw = runway(1400, 130);
  rw.position.set(0, 0, 0);
  g.add(rw);

  const ap = detailedApron();
  ap.position.set(290, 0, 40);
  g.add(ap);

  const t = tower();
  t.position.set(360, 0, 40);
  g.add(t);

  // spinning 3D radar dish mounted on the control tower roof
  const radarDish = towerRadarDish();
  radarDish.position.set(358, 108.5, 38);
  g.add(radarDish);

  const hg = hangar(); hg.position.set(370, 0, -300); hg.rotation.y = -Math.PI/2; g.add(hg);
  const hg2 = hangar(); hg2.position.set(370, 0, -650); hg2.rotation.y = -Math.PI/2; hg2.scale.setScalar(0.78); g.add(hg2);
  const sh = shed(); sh.position.set(355, 0, 120); sh.rotation.y = -Math.PI/2; g.add(sh);
  const bk = barracks(); bk.position.set(350, 0, 330); bk.rotation.y = -Math.PI/2; g.add(bk);
  const ff = fuelFarm(); ff.position.set(365, 0, 570); ff.rotation.y = -Math.PI/2; g.add(ff);

  const sock = windsockRig();
  sock.position.set(95, 0, 360);
  g.add(sock);

  group.add(g);
  scene.add(group);
  return { group, g, radarDish, windsock: sock };
}
