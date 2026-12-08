/* All 10 colossal bosses for GLITCHWING Arcade Strike (Stages 1..10), sculpted with
   the shared fine-voxel engine (VoxelAirframe: 26-neighbor AO, 5-step color ramps,
   invasion stripes, glass canopies, panel seams, cached BufferGeometry).
   Stages 4..10 flagships also mount independently destroyable Left & Right Wing Turrets
   (userData.wingTurrets) that thin the boss's bullet patterns when knocked out. */

import * as THREE from '../vendor/three.module.js';
import { VoxelAirframe, getCachedVoxelGeo } from './voxel.js?v=20261208b';
import { applyArcadeCelMaterial, attachHullOutline } from './pixel_shader.js?v=20261208b';

function newMat(color, rough, metal, emissive){
  return new THREE.MeshStandardMaterial({
    color,
    roughness: rough === undefined ? 0.65 : rough,
    metalness: metal === undefined ? 0.2 : metal,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity: emissive ? 0.45 : 0
  });
}

/* Reusable helper for animated props, turrets, telegraph orbs & destroyable wing turrets */
class BossKit {
  constructor(geoKey, voxelBuilder){
    this.g = new THREE.Group();
    this.props = [];
    this.turrets = [];
    this.turretFlashes = [];
    this.wingTurrets = [];
    this.enginePos = [];
    this.bodyMats = new Set();

    const hullMat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.64, metalness: 0.18, side: THREE.DoubleSide
    });
    const hull = new THREE.Mesh(getCachedVoxelGeo('boss_' + geoKey, voxelBuilder), hullMat);
    applyArcadeCelMaterial(hull, { fog: false, disposeOld: true });
    attachHullOutline(hull, { px: 1.15 });
    this.track(hull.material);
    this.g.add(hull);

    this.red   = newMat(0xC83A28, 0.70, 0.14);
    this.warn  = newMat(0xF0BA48, 0.62, 0.14);
    this.dark  = newMat(0x282E36, 0.85, 0.12);
    this.gun   = newMat(0x181B22, 0.90, 0.12);
    this.steel = newMat(0x6E7886, 0.58, 0.28);
    this.discMat = new THREE.MeshBasicMaterial({
      color: 0xDDE8F2, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false
    });
  }
  track(mat){
    if (mat && (mat.isMeshStandardMaterial || mat.isMeshToonMaterial)) this.bodyMats.add(mat);
  }
  /* Spinning crossed propeller + blur disc + engine smoke anchor */
  prop(x, z, size){
    const s = size || 1;
    const hub = new THREE.Group();
    hub.position.set(x, 0.5, z);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.6*s, 28*s, 1.2*s), this.dark);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(28*s, 2.6*s, 1.2*s), this.dark);
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(2.8*s, 4*s, 1.3*s), this.warn); t1.position.y = 13*s;
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(2.8*s, 4*s, 1.3*s), this.warn); t2.position.y = -13*s;
    const spin = new THREE.Mesh(new THREE.BoxGeometry(5.5*s, 5.5*s, 4.5*s), this.red);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(14*s, 12), this.discMat);
    hub.add(b1, b2, t1, t2, spin, disc);
    this.g.add(hub);
    this.props.push(hub);
    this.enginePos.push({ x, z: z + 24*s });
  }
  jetExhaust(x, z){
    this.enginePos.push({ x, z });
  }
  /* Core hull turret (indestructible; fires main boss pattern) */
  hullTurret(x, y, z, scale){
    const s = scale || 1;
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    grp.add(
      new THREE.Mesh(new THREE.BoxGeometry(9*s, 4.5*s, 9*s), this.steel),
      (() => { const m = new THREE.Mesh(new THREE.BoxGeometry(6.5*s, 3*s, 6.5*s), this.red); m.position.y = 3*s; return m; })(),
      (() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.8*s, 1.8*s, 15*s), this.gun); m.position.set(-2.2*s, 3.2*s, -7.5*s); return m; })(),
      (() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.8*s, 1.8*s, 15*s), this.gun); m.position.set( 2.2*s, 3.2*s, -7.5*s); return m; })()
    );
    const fmat = new THREE.MeshBasicMaterial({
      color: 0xFF6622, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const flash = new THREE.Mesh(new THREE.SphereGeometry(6.5*s, 8, 6), fmat);
    flash.position.set(x, y + 3.5*s, z - 14*s);
    flash.visible = false;
    this.g.add(grp, flash);
    this.turretFlashes.push(flash);
    this.turrets.push({ x, y: y + 3, z });
  }
  /* Independently DESTROYABLE Wing Turret (Stages 4..10) with crater swap */
  wingTurret(id, x, y, z, scale){
    const s = scale || 1;
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    const tMat = newMat(0xD84838, 0.52, 0.25);
    const capMat = newMat(0xF2C248, 0.45, 0.30);
    const base = new THREE.Mesh(new THREE.BoxGeometry(13*s, 5.5*s, 13*s), this.steel);
    const ring = new THREE.Mesh(new THREE.BoxGeometry(10*s, 3.8*s, 10*s), tMat); ring.position.y = 3.5*s;
    const cap  = new THREE.Mesh(new THREE.BoxGeometry(6*s, 2.5*s, 6*s), capMat); cap.position.y = 5.6*s;
    const gL   = new THREE.Mesh(new THREE.BoxGeometry(2.2*s, 2.2*s, 18*s), this.gun); gL.position.set(-2.8*s, 3.6*s, -9*s);
    const gR   = new THREE.Mesh(new THREE.BoxGeometry(2.2*s, 2.2*s, 18*s), this.gun); gR.position.set( 2.8*s, 3.6*s, -9*s);
    grp.add(base, ring, cap, gL, gR);

    // Scorched wreckage crater revealed when turret is destroyed
    const crater = new THREE.Group();
    crater.position.set(x, y, z);
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(12*s, 2.2*s, 12*s), this.dark);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(7*s, 2.6*s, 7*s), newMat(0x141010, 0.95, 0.05));
    const ember = new THREE.Mesh(new THREE.BoxGeometry(4*s, 2.8*s, 4*s), newMat(0xFF5A22, 0.4, 0.1, 0xFF4210));
    crater.add(c1, c2, ember);
    crater.visible = false;

    const fmat = new THREE.MeshBasicMaterial({
      color: 0xFF6622, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const flash = new THREE.Mesh(new THREE.SphereGeometry(7.2*s, 8, 6), fmat);
    flash.position.set(x, y + 4*s, z - 16*s);
    flash.visible = false;

    this.g.add(grp, crater, flash);
    this.turretFlashes.push(flash);
    this.wingTurrets.push({ id, localX: x, localY: y, localZ: z, group: grp, crater, flash, tMat });
  }
  build(){
    this.g.userData.props = this.props;
    this.g.userData.turrets = this.turrets;
    this.g.userData.turretFlashes = this.turretFlashes;
    this.g.userData.wingTurrets = this.wingTurrets;
    this.g.userData.enginePos = this.enginePos;
    this.g.userData.bodyMats = Array.from(this.bodyMats);
    return this.g;
  }
}

/* Shared helper to paint symmetric swept boss wings + crimson/gold invasion stripes */
function paintBossWings(v, x0, x1, leFn, teFn, yBase, thick, stripes, colHull, colEdge, colDark, colRed, colGold){
  for (let wx = x0; wx <= x1; wx++){
    const t = (wx - x0) / Math.max(1, x1 - x0);
    const le = leFn(t);
    const te = teFn(t);
    const zMin = Math.round(Math.min(le, te)), zMax = Math.round(Math.max(le, te));
    for (let wz = zMin; wz <= zMax; wz++){
      let c = colHull;
      if (wz <= zMin + 1 || wz >= zMax - 1) c = colEdge;
      for (const sx of stripes){
        if (Math.abs(wx - sx) <= 1 && wz > zMin && wz < zMax) c = colRed;
        else if (Math.abs(wx - sx) === 2 && wz > zMin + 1 && wz < zMax - 1) c = colGold;
      }
      for (let dy = 0; dy < thick; dy++){
        v.sym(wx, yBase - dy, wz, dy === 0 ? c : colDark);
      }
    }
  }
}

/* =========================================================================
   STAGE 1 — MANTIS-25 GUNSHIP (Twin-engine olive/tan strafer bomber)
   ========================================================================= */
export function b25Mesh(){
  const k = new BossKit('b25', () => {
    const v = new VoxelAirframe([
      [168,160,114], [136,128,90], [98,94,68], [62,60,48], [32,32,30],
      [110,192,226], [194,244,255], [214,56,44], [244,186,66], [42,46,52]
    ], 2.4, { ox: 34, oy: 12, oz: 28 });
    // Nose on -z, tail on +z
    v.cylZ(0, 0, -21, 18, 5.2, 4.6, 0, 1, 3);
    v.cylZ(0, 0, 14, 23, 3.6, 3.2, 1, 2, 3);
    v.cylZ(0, 0, -24, -19, 4.0, 3.6, 5, 6, 3); // glazed strafer nose
    v.fillBox(-3, 3, 4, 5, -13, -6, 6);        // cockpit greenhouse
    paintBossWings(v, 4, 28, t => -12 + t * 8, t => 7 - t * 9, 1, 2, [20], 0, 1, 3, 7, 8);
    // Twin radial engine nacelles
    v.cylZ(-14, 0, -10, 4, 3.0, 2.8, 1, 2, 3);
    v.cylZ( 14, 0, -10, 4, 3.0, 2.8, 1, 2, 3);
    // Twin tailplane + H-fins
    v.fillBox(-11, 11, 1, 2, 18, 24, 0);
    v.symBox(9, 10, 1, 6, 18, 25, 1);
    v.symBox(9, 10, 5, 6, 19, 24, 7);
    v.panelPass([0, 1], 1, 2, 6);
    return v.toGeometry();
  });
  k.prop(-34, -25, 1.18);
  k.prop( 34, -25, 1.18);
  k.hullTurret(0, 11, 4, 0.9);
  k.hullTurret(0, 4, 52, 0.8);
  return k.build();
}

/* =========================================================================
   STAGE 2 — BASTION-17 FORTRESS (4-engine heavy olive flying fortress)
   ========================================================================= */
export function b17Mesh(){
  const k = new BossKit('b17', () => {
    const v = new VoxelAirframe([
      [162,168,120], [128,134,94], [94,98,70], [58,62,48], [30,32,28],
      [112,196,226], [198,244,255], [216,56,44], [244,186,66], [42,46,52]
    ], 2.4, { ox: 46, oy: 12, oz: 34 });
    v.cylZ(0, 0, -24, 20, 4.8, 4.5, 0, 1, 3);
    v.cylZ(0, 0, 18, 28, 3.2, 3.0, 1, 2, 3);
    v.cylZ(0, 0, -27, -23, 3.4, 3.2, 5, 6, 3);
    v.fillBox(-3, 3, 4, 5, -14, -7, 6);
    paintBossWings(v, 4, 44, t => -12 + t * 9, t => 7 - t * 10, 1, 2, [26], 0, 1, 3, 7, 8);
    for (const ex of [-18, -32, 18, 32]) v.cylZ(ex, 0, -10, 3, 2.7, 2.5, 1, 2, 3);
    v.fillBox(-13, 13, 1, 2, 20, 26, 0);
    v.fillBox(-1, 1, 2, 8, 20, 30, 1);
    v.fillBox(-1, 1, 6, 8, 23, 29, 7);
    v.panelPass([0, 1], 1, 2, 6);
    return v.toGeometry();
  });
  k.prop(-43, -25, 1.05);
  k.prop(-77, -23, 0.95);
  k.prop( 77, -23, 0.95);
  k.prop( 43, -25, 1.05);
  k.hullTurret(0, 11, -6, 1.0);
  k.hullTurret(0, 4, 62, 0.85);
  return k.build();
}

/* =========================================================================
   STAGE 3 — GOLIATH-24 HEAVY (Silver twin-tail high-aspect bomber)
   ========================================================================= */
export function b24Mesh(){
  const k = new BossKit('b24', () => {
    const v = new VoxelAirframe([
      [204,210,218], [164,172,182], [120,128,140], [66,72,82], [32,36,44],
      [104,194,234], [200,244,255], [218,56,44], [246,190,66], [42,46,54]
    ], 2.4, { ox: 48, oy: 12, oz: 34 });
    v.cylZ(0, 0, -25, 22, 4.6, 4.4, 0, 1, 3);
    v.cylZ(0, 0, -28, -24, 3.2, 3.0, 5, 6, 3);
    v.fillBox(-3, 3, 4, 5, -14, -8, 6);
    paintBossWings(v, 4, 46, t => -11 + t * 7, t => 5 - t * 8, 1, 2, [24], 0, 1, 3, 7, 8);
    for (const ex of [-16, -30, 16, 30]) v.cylZ(ex, 0, -10, 2, 2.5, 2.4, 1, 2, 3);
    v.fillBox(-14, 14, 1, 2, 22, 28, 0);
    v.symBox(12, 13, 1, 7, 22, 29, 1);
    v.symBox(12, 13, 5, 7, 23, 28, 7);
    v.panelPass([0, 1], 1, 2, 6);
    return v.toGeometry();
  });
  k.prop(-38, -25, 1.0);
  k.prop(-72, -23, 0.92);
  k.prop( 72, -23, 0.92);
  k.prop( 38, -25, 1.0);
  k.hullTurret(0, 10, -10, 0.95);
  k.hullTurret(0, 4, 66, 0.85);
  return k.build();
}

/* =========================================================================
   STAGE 4 — TITAN-29 SUPERHEAVY (Polished chrome superbomber + 2 WING TURRETS!)
   ========================================================================= */
export function b29Mesh(){
  const k = new BossKit('b29', () => {
    const v = new VoxelAirframe([
      [216,224,234], [174,184,196], [128,138,150], [68,74,84], [32,36,44],
      [98,196,238], [204,246,255], [220,56,46], [248,192,68], [40,44,52]
    ], 2.4, { ox: 48, oy: 12, oz: 34 });
    v.cylZ(0, 0, -24, 24, 5.0, 4.8, 0, 1, 3);
    v.cylZ(0, 0, -27, -23, 3.8, 3.6, 5, 6, 3);
    v.fillBox(-4, 4, 4, 5, -16, -9, 6);
    paintBossWings(v, 4, 46, t => -13 + t * 9, t => 7 - t * 10, 1, 2, [16, 37], 0, 1, 3, 7, 8);
    for (const ex of [-20, -33, 20, 33]) v.cylZ(ex, 0, -11, 2, 2.7, 2.5, 1, 2, 3);
    v.fillBox(-15, 15, 1, 2, 20, 27, 0);
    v.fillBox(-1, 1, 2, 9, 20, 31, 1);
    v.fillBox(-1, 1, 7, 9, 23, 30, 7);
    v.panelPass([0, 1], 1, 2, 6);
    return v.toGeometry();
  });
  k.prop(-48, -26, 1.0);
  k.prop(-79, -25, 0.95);
  k.prop( 79, -25, 0.95);
  k.prop( 48, -26, 1.0);
  k.hullTurret(0, 11, -14, 0.95);
  k.hullTurret(0, 11, 28, 0.95);
  k.wingTurret('L', -64, 6, -8, 0.92);
  k.wingTurret('R',  64, 6, -8, 0.92);
  return k.build();
}

/* =========================================================================
   STAGE 5 — VALKYR-52 STRATOBOMBER (8-jet swept strategic bomber + 2 WING TURRETS!)
   ========================================================================= */
export function valkyrMesh(){
  const k = new BossKit('valkyr', () => {
    const v = new VoxelAirframe([
      [112,124,138], [82,92,104], [58,66,76], [38,44,52], [22,26,32],
      [92,202,240], [194,244,255], [220,58,46], [248,188,62], [255,134,42]
    ], 2.4, { ox: 52, oy: 12, oz: 34 });
    v.cylZ(0, 0, -25, 25, 4.6, 4.4, 0, 1, 3);
    v.cylZ(0, 0, -28, -24, 3.2, 3.0, 3, 4, 4);
    v.fillBox(-3, 3, 4, 5, -18, -10, 6);
    // Dramatic swept-back strategic wing
    paintBossWings(v, 4, 50, t => -10 + t * 22, t => 5 + t * 18, 1, 2, [22, 40], 0, 1, 3, 7, 8);
    // 4 twin-jet underwing pods (8 engines total) with glowing intake/exhaust
    for (const [ex, ez] of [[-18, -2], [-34, 8], [18, -2], [34, 8]]){
      v.fillBox(ex - 3, ex + 3, -3, 0, ez - 5, ez + 5, 2);
      v.fillBox(ex - 2, ex + 2, -2, -1, ez - 6, ez - 6, 7);
      v.fillBox(ex - 2, ex + 2, -2, -1, ez + 6, ez + 6, 9);
    }
    paintBossWings(v, 2, 16, t => 20 + t * 6, t => 26 + t * 5, 1, 2, [], 0, 1, 3, 7, 8);
    v.fillBox(-1, 1, 2, 10, 20, 29, 1);
    v.fillBox(-1, 1, 8, 10, 22, 29, 7);
    v.panelPass([0, 1], 1, 2, 6);
    return v.toGeometry();
  });
  for (const [ex, ez] of [[-43, 14], [-82, 36], [43, 14], [82, 36]]) k.jetExhaust(ex, ez);
  k.hullTurret(0, 11, -14, 1.0);
  k.hullTurret(0, 5, 60, 0.9);
  k.wingTurret('L', -46, 6, 2, 0.95);
  k.wingTurret('R',  46, 6, 2, 0.95);
  return k.build();
}

/* =========================================================================
   STAGE 6 — HYDRA-95 BEAR (Swept-wing contra-rotating turboprop + 2 WING TURRETS!)
   ========================================================================= */
export function hydraMesh(){
  const k = new BossKit('hydra', () => {
    const v = new VoxelAirframe([
      [196,208,220], [150,164,178], [108,120,134], [58,66,76], [28,32,40],
      [246,174,64], [255,232,148], [220,56,46], [248,192,66], [42,46,54]
    ], 2.4, { ox: 50, oy: 12, oz: 34 });
    v.cylZ(0, 0, -25, 25, 4.8, 4.5, 0, 1, 3);
    v.cylZ(0, 0, -28, -24, 3.2, 3.0, 5, 6, 3);
    v.fillBox(-3, 3, 4, 5, -16, -9, 6);
    paintBossWings(v, 4, 48, t => -10 + t * 18, t => 6 + t * 14, 1, 2, [20], 0, 1, 3, 7, 8);
    for (const [ex, ez] of [[-16, -4], [-31, 4], [16, -4], [31, 4]]){
      v.cylZ(ex, 0, ez - 7, ez + 5, 2.8, 2.6, 1, 2, 3);
    }
    paintBossWings(v, 2, 16, t => 20 + t * 5, t => 26 + t * 5, 1, 2, [], 0, 1, 3, 7, 8);
    v.fillBox(-1, 1, 2, 9, 20, 29, 7);
    v.panelPass([0, 1], 1, 2, 6);
    return v.toGeometry();
  });
  k.prop(-38, -26, 1.12);
  k.prop(-74, -8,  1.05);
  k.prop( 74, -8,  1.05);
  k.prop( 38, -26, 1.12);
  k.hullTurret(0, 11, -8, 1.0);
  k.hullTurret(0, 11, 28, 0.95);
  k.wingTurret('L', -56, 6, 4, 0.95);
  k.wingTurret('R',  56, 6, 4, 0.95);
  return k.build();
}

/* =========================================================================
   STAGE 7 — AEGIS-77 SKY CARRIER (Twin-hull aerial catamaran + 2 WING TURRETS!)
   ========================================================================= */
export function aegisMesh(){
  const k = new BossKit('aegis', () => {
    const v = new VoxelAirframe([
      [126,150,174], [90,112,134], [62,78,96], [38,48,62], [22,28,38],
      [92,214,250], [202,248,255], [220,58,46], [248,194,68], [255,142,42]
    ], 2.4, { ox: 50, oy: 12, oz: 34 });
    // Twin armored catamaran hulls
    for (const sx of [-18, 18]){
      v.cylZ(sx, 0, -21, 21, 5.0, 4.4, 0, 1, 3);
      v.cylZ(sx, 0, -24, -20, 3.8, 3.2, 5, 6, 3);
      v.fillBox(sx - 1, sx + 1, 2, 9, 18, 26, 1);
      v.fillBox(sx - 1, sx + 1, 7, 9, 20, 26, 7);
    }
    // Central armored drone flight deck bridge + outer wings
    v.fillBox(-18, 18, 0, 3, -12, 8, 2);
    v.fillBox(-14, 14, 3, 3, -9, -7, 8); // yellow flight-deck launch stripe
    v.fillBox(-14, 14, 3, 3, 3, 5, 7);
    paintBossWings(v, 18, 46, t => -10 + t * 6, t => 8 - t * 6, 1, 2, [34], 0, 1, 3, 7, 8);
    v.fillBox(-20, 20, 1, 2, 20, 26, 0); // rear bridge tailplane
    v.cylZ(-32, 0, -10, 4, 2.8, 2.6, 1, 2, 3);
    v.cylZ( 32, 0, -10, 4, 2.8, 2.6, 1, 2, 3);
    v.cylZ(  0, 0, -14, 2, 3.0, 2.6, 1, 2, 3);
    v.panelPass([0, 1], 1, 2, 6);
    return v.toGeometry();
  });
  k.prop(-76, -24, 1.05);
  k.prop( 76, -24, 1.05);
  k.prop(  0, -34, 1.10);
  k.hullTurret(0, 10, 14, 1.1);
  k.wingTurret('L', -44, 11, -12, 1.0);
  k.wingTurret('R',  44, 11, -12, 1.0);
  return k.build();
}

/* =========================================================================
   STAGE 8 — OBSIDIAN-2 DREADNOUGHT (Colossal flying-wing stealth bomber + 2 TURRETS!)
   ========================================================================= */
export function obsidianMesh(){
  const k = new BossKit('obsidian', () => {
    const v = new VoxelAirframe([
      [96,106,124], [68,76,92], [48,54,68], [32,36,46], [18,20,28],
      [234,68,54], [255,156,118], [226,56,46], [248,192,66], [255,134,38]
    ], 2.4, { ox: 54, oy: 12, oz: 30 });
    // Massive sawtooth stealth flying wing
    for (let wx = 0; wx <= 52; wx++){
      const t = wx / 52;
      const le = -23 + t * 32;
      const saw = Math.sin(t * Math.PI * 3) * 4.5;
      const te = 8 + t * 12 + saw;
      for (let wz = Math.round(le); wz <= Math.round(te); wz++){
        let c = (wz <= le + 1) ? 0 : 1;
        if (wx >= 26 && wx <= 30 && wz >= le + 2 && wz <= te - 2) c = 7;
        v.sym(wx, 1, wz, c);
        v.sym(wx, 0, wz, 2);
        if (t < 0.45 && wz > le + 3 && wz < te - 3) v.sym(wx, 2, wz, 0);
      }
    }
    // Raised central command spine + glowing crimson stealth bridge
    v.fillBox(-12, 12, 2, 4, -14, 6, 0);
    v.fillBox(-6, 6, 4, 5, -13, -8, 5);
    v.fillBox(-4, 4, 5, 5, -12, -10, 6);
    for (const ex of [-18, -9, 9, 18]) v.fillBox(ex - 2, ex + 2, 1, 2, 10, 14, 9);
    v.panelPass([0, 1], 2, 3, 6);
    return v.toGeometry();
  });
  for (const ex of [-44, -22, 22, 44]) k.jetExhaust(ex, 34);
  k.hullTurret(0, 13, -4, 1.1);
  k.wingTurret('L', -56, 6, 8, 1.0);
  k.wingTurret('R',  56, 6, 8, 1.0);
  return k.build();
}

/* =========================================================================
   STAGE 9 — LEVIATHAN-X BATTLESHIP (Crimson armored sky-battleship + 2 TURRETS!)
   ========================================================================= */
export function leviathanMesh(){
  const k = new BossKit('leviathan', () => {
    const v = new VoxelAirframe([
      [172,62,54], [126,46,42], [136,148,162], [64,68,78], [28,28,34],
      [248,186,62], [255,238,158], [234,68,54], [250,198,74], [255,140,42]
    ], 2.4, { ox: 54, oy: 12, oz: 34 });
    // Armored crimson dreadnought hull + steel citadel deck
    v.fillBox(-7, 7, -3, 4, -24, 24, 0);
    v.fillBox(-5, 5, -2, 3, -29, -23, 2); // steel armored ram bow
    v.fillBox(-4, 4, 4, 6, -15, -8, 5);   // amber armored command bridge
    v.fillBox(-3, 3, 6, 6, -14, -10, 6);
    paintBossWings(v, 7, 52, t => -15 + t * 9, t => 8 - t * 6, 2, 3, [35], 0, 2, 3, 8, 2);
    // Steel upper wing armor plates
    v.fillBox(-28, 28, 3, 3, -8, 2, 2);
    for (const ex of [-20, -36, 20, 36]) v.cylZ(ex, 0, -12, 3, 2.9, 2.7, 2, 3, 4);
    v.fillBox(-20, 20, 1, 3, 22, 30, 2);
    v.fillBox(-1, 1, 3, 10, 22, 31, 0);
    v.fillBox(-1, 1, 8, 10, 24, 31, 8);
    v.panelPass([0, 2], 1, 3, 6);
    return v.toGeometry();
  });
  k.prop(-48, -28, 1.12);
  k.prop(-86, -24, 1.02);
  k.prop( 86, -24, 1.02);
  k.prop( 48, -28, 1.12);
  k.hullTurret(0, 13, -16, 1.15);
  k.hullTurret(0, 13,  26, 1.15);
  k.wingTurret('L', -62, 8, -10, 1.05);
  k.wingTurret('R',  62, 8, -10, 1.05);
  return k.build();
}

/* =========================================================================
   STAGE 10 — SOVEREIGN-00 CITADEL (Colossal Final Twin-Boom Sky-Fortress + 2 TURRETS!)
   ========================================================================= */
export function sovereignMesh(){
  const k = new BossKit('sovereign', () => {
    const v = new VoxelAirframe([
      [230,238,248], [182,194,210], [42,60,88], [26,38,58], [20,26,36],
      [78,208,252], [204,248,255], [224,58,48], [250,198,72], [255,144,44]
    ], 2.4, { ox: 56, oy: 13, oz: 34 });
    // Central white-and-gold command citadel
    v.fillBox(-7, 7, -3, 5, -26, 24, 0);
    v.fillBox(-5, 5, 5, 7, -16, -7, 5);
    v.fillBox(-3, 3, 7, 7, -15, -9, 6);
    v.fillBox(-2, 2, 5, 6, -4, 18, 8); // gold dorsal spine
    // Twin navy armored outer booms with gold prows & crimson-crowned fins
    for (const sx of [-23, 23]){
      v.fillBox(sx - 4, sx + 4, -2, 3, -18, 24, 2);
      v.fillBox(sx - 3, sx + 3, -1, 2, -23, -17, 8); // gold ram prow
      v.fillBox(sx - 1, sx + 1, 3, 10, 18, 28, 2);
      v.fillBox(sx - 1, sx + 1, 8, 10, 20, 28, 7);
    }
    // Colossal double-delta fortress wings
    paintBossWings(v, 7, 54, t => -16 + t * 12, t => 10 - t * 6, 2, 3, [40], 0, 1, 3, 7, 8);
    v.fillBox(-32, 32, 3, 3, -9, 4, 2);
    v.fillBox(-25, 25, 1, 3, 21, 28, 0);
    for (const ex of [-14, -35, 14, 35]) v.cylZ(ex, 0, -12, 3, 2.9, 2.7, 2, 3, 4);
    v.panelPass([0, 1], 1, 2, 6);
    return v.toGeometry();
  });
  for (const ex of [-34, -84, 34, 84]) k.prop(ex, -28, 1.12);
  k.hullTurret(0, 14, 6, 1.2);
  k.hullTurret(0, 10, 44, 1.1);
  k.wingTurret('L', -55, 10, -10, 1.1);
  k.wingTurret('R',  55, 10, -10, 1.1);
  return k.build();
}

export const BOMBERS = {
  b25:       { mesh: b25Mesh,       name: 'MANTIS-25 GUNSHIP' },
  b17:       { mesh: b17Mesh,       name: 'BASTION-17 FORTRESS' },
  b24:       { mesh: b24Mesh,       name: 'GOLIATH-24 HEAVY' },
  b29:       { mesh: b29Mesh,       name: 'TITAN-29 SUPERHEAVY' },
  valkyr:    { mesh: valkyrMesh,    name: 'VALKYR-52 STRATOBOMBER' },
  hydra:     { mesh: hydraMesh,     name: 'HYDRA-95 BEAR' },
  aegis:     { mesh: aegisMesh,     name: 'AEGIS-77 SKY CARRIER' },
  obsidian:  { mesh: obsidianMesh,  name: 'OBSIDIAN-2 DREADNOUGHT' },
  leviathan: { mesh: leviathanMesh, name: 'LEVIATHAN-X BATTLESHIP' },
  sovereign: { mesh: sovereignMesh, name: 'SOVEREIGN-00 CITADEL' }
};
