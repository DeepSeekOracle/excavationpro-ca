/* 10 studio fine-voxel enemy fighter, attacker & ELITE archetypes for Arcade Strike.
   Every enemy uses the shared VoxelAirframe sculptor (26-neighbor AO, 5-step color ramps,
   lofted fuselages, framed canopies, glowing exhaust nozzles, cached BufferGeometry).
   ELITE units (JACKAL-38, CONDOR-10, CYCLONE-31) carry vivid emerald/gold wing bands
   and drop +35 HULL Health Repair Packs when destroyed. */

import * as THREE from '../vendor/three.module.js';
import { VoxelAirframe, getCachedVoxelGeo } from './voxel.js?v=20261208a';
import { applyArcadeCelMaterial, attachHullOutline } from './pixel_shader.js?v=20261208a';

function wrapEnemy(key, builderFn){
  const mesh = new THREE.Mesh(
    getCachedVoxelGeo('enemy_' + key, builderFn),
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })
  );
  applyArcadeCelMaterial(mesh, { fog: true });
  attachHullOutline(mesh, { px: 1.0 });
  return mesh;
}

/* 1 — DART-15: Swept-delta needle scout (silver-slate + crimson nose ring) */
function dartGeo(){
  const v = new VoxelAirframe([
    [168,182,196], [126,140,154], [88,100,114], [54,62,72], [28,32,40],
    [48,144,210], [166,236,255], [216,58,46], [255,140,42], [250,208,92]
  ], 1.0, { ox: 28, oy: 14, oz: 32 });
  const P = [[26,0.5,0.4,0],[20,1.6,1.2,0],[10,3.2,2.1,0.2],[-4,3.8,2.3,0.1],[-18,3.2,2.0,0]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3 });
  v.radome(P, 20, 26, 7, 7);
  v.canopy(P, 5, 16, 2.2, 1.9, 5, 6, 3, 0);
  for (let wx = 3; wx <= 22; wx++){
    const t = (wx - 3) / 19;
    const le = 9 - t * 21, te = -16 - t * 2;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      v.sym(wx, -1, wz, wx >= 18 ? 7 : (wz >= le - 1 ? 2 : 0));
      v.sym(wx, -2, wz, 3);
    }
  }
  for (let ty = 1; ty <= 10; ty++){
    const tle = -8 - ty * 0.6, tte = -18;
    for (let tz = tte; tz <= Math.round(tle); tz++) v.put(0, ty, tz, ty >= 8 ? 7 : 2);
  }
  v.nacelle(0, 0, -19, -11, 2.5, 2, 3, 9, 8);
  v.panelPass([0, 1], 1, 2, 7);
  return v.toGeometry();
}

/* 2 — HORNET-7: Twin-fin tactical striker (tan/ochre desert camo + crimson flashes) */
function hornetGeo(){
  const v = new VoxelAirframe([
    [194,166,118], [156,128,84], [116,94,60], [68,56,42], [30,28,26],
    [46,136,204], [164,232,255], [218,56,46], [255,138,40], [248,206,88]
  ], 1.0, { ox: 28, oy: 14, oz: 32 });
  const P = [[27,0.5,0.4,0],[21,1.8,1.3,0],[11,3.6,2.2,0.2],[-4,4.2,2.4,0.1],[-19,3.6,2.0,0]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3 });
  v.radome(P, 22, 27, 4, 7);
  v.canopy(P, 6, 17, 2.4, 2.0, 5, 6, 3, 0);
  for (let wx = 4; wx <= 24; wx++){
    const t = (wx - 4) / 20;
    const le = 8 - t * 14, te = -10 - t * 4;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      v.sym(wx, -1, wz, (wx >= 19 && wx <= 22) ? 7 : (wz >= le - 1 ? 2 : 0));
      v.sym(wx, -2, wz, 3);
    }
  }
  for (let ty = 1; ty <= 10; ty++){
    const tx = 4 + Math.round(ty * 0.35), tle = -10 - ty * 0.55, tte = -19;
    for (let tz = tte; tz <= Math.round(tle); tz++) v.sym(tx, ty, tz, ty >= 8 ? 7 : 1);
  }
  v.nacelle(-3, 0, -20, -11, 2.2, 2, 4, 9, 8);
  v.nacelle( 3, 0, -20, -11, 2.2, 2, 4, 9, 8);
  v.panelPass([0, 1], 1, 2, 7);
  return v.toGeometry();
}

/* 3 — LANCE-23: High-speed variable-sweep interceptor (sandstone + crimson arrows) */
function lanceGeo(){
  const v = new VoxelAirframe([
    [206,174,116], [164,132,82], [120,94,58], [66,54,38], [32,28,24],
    [48,144,212], [176,238,255], [220,56,44], [255,144,44], [250,210,92]
  ], 1.0, { ox: 28, oy: 14, oz: 34 });
  const P = [[30,0.4,0.4,0],[24,1.5,1.2,0],[12,3.4,2.2,0.2],[-6,4.0,2.4,0.1],[-20,3.2,2.0,0]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3 });
  v.radome(P, 24, 30, 3, 7);
  v.canopy(P, 8, 20, 2.3, 1.9, 5, 6, 3, 0);
  // Swept-back spear wings
  for (let wx = 4; wx <= 22; wx++){
    const t = (wx - 4) / 18;
    const le = 14 - t * 26, te = -2 - t * 18;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      v.sym(wx, -1, wz, (wx >= 13 && wx <= 16) ? 7 : (wz >= le - 1 ? 2 : 0));
      v.sym(wx, -2, wz, 3);
    }
  }
  for (let ty = 1; ty <= 11; ty++){
    const tle = -9 - ty * 0.6, tte = -20;
    for (let tz = tte; tz <= Math.round(tle); tz++) v.put(0, ty, tz, ty >= 9 ? 7 : 2);
  }
  v.nacelle(0, 0, -21, -12, 2.6, 2, 4, 9, 8);
  v.panelPass([0, 1], 1, 2, 8);
  return v.toGeometry();
}

/* 4 — WRAITH-117: Chined obsidian stealth interceptor (charcoal + crimson chevrons + amber visor) */
function wraithGeo(){
  const v = new VoxelAirframe([
    [102,110,126], [72,78,92], [50,54,66], [34,38,46], [18,20,26],
    [228,162,48], [255,232,144], [228,58,52], [255,126,38], [248,196,76]
  ], 1.0, { ox: 30, oy: 14, oz: 32 });
  const P = [[27,0.5,0.4,0],[20,2.4,1.2,0],[10,4.8,2.0,0.2],[-4,5.4,2.1,0.1],[-18,4.6,1.6,0]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3, exp: 1.5 });
  v.radome(P, 22, 27, 3, 7);
  v.canopy(P, 6, 17, 2.6, 1.8, 5, 6, 3, -0.2);
  for (let wx = 4; wx <= 25; wx++){
    const t = (wx - 4) / 21;
    const le = 14 - t * 24, te = -16 + (t < 0.5 ? t * 8 : (1 - t) * 8);
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      v.sym(wx, 0, wz, (wx >= 16 && wx <= 19 && wz >= le - 4) ? 7 : (wz >= le - 1 ? 0 : 1));
      v.sym(wx, -1, wz, 3);
    }
  }
  for (let ty = 1; ty <= 9; ty++){
    const tx = 5 + Math.round(ty * 0.7), tle = -8 - ty * 0.6, tte = -18;
    for (let tz = tte; tz <= Math.round(tle); tz++) v.sym(tx, ty, tz, ty >= 7 ? 7 : 2);
  }
  v.nacelle(-4, 0, -19, -12, 2.0, 2, 4, 9, 8);
  v.nacelle( 4, 0, -19, -12, 2.0, 2, 4, 9, 8);
  v.panelPass([0, 1], 2, 3, 7);
  return v.toGeometry();
}

/* 5 — JACKAL-38 (ELITE): Heavy twin-boom armored gunship (steel/crimson + EMERALD elite stripes) */
function jackalGeo(){
  // 7:emerald elite, 10:gold elite, 11:crimson danger
  const v = new VoxelAirframe([
    [132,146,158], [96,108,120], [66,76,86], [42,48,56], [24,28,34],
    [48,158,224], [176,242,255], [76,226,134], [255,142,42], [250,212,92], [246,184,64], [218,58,48]
  ], 1.0, { ox: 34, oy: 15, oz: 34 });
  const P = [[26,1.2,1.0,0],[20,3.6,2.2,0.1],[8,5.4,3.0,0.2],[-6,5.2,2.8,0.1],[-18,4.0,2.2,0]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3, exp: 3.0 });
  v.canopy(P, 8, 20, 3.0, 2.3, 5, 6, 4, 0.1);
  // Broad heavy armored wing + twin outer booms
  for (let wx = 5; wx <= 29; wx++){
    const t = (wx - 5) / 24;
    const le = 9 - t * 5, te = -9 + t * 2;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = wz >= le - 1 ? 2 : 0;
      if (wx >= 20 && wx <= 24) c = 7;  // bright emerald ELITE marker
      if (wx >= 17 && wx <= 19) c = 10; // gold border
      v.sym(wx, -1, wz, c);
      v.sym(wx, -2, wz, 3);
    }
  }
  // Twin armored tail booms + bridge tailplane
  for (const sgn of [-1, 1]){
    v.cylZ(sgn * 12, 0, -24, 14, 2.6, 2.4, 1, 2, 3);
    v.nacelle(sgn * 12, 0, -25, -14, 2.8, 2, 4, 9, 8);
    for (let ty = 2; ty <= 11; ty++) for (let tz = -24; tz <= -16; tz++){
      v.put(sgn * 12, ty, tz, ty >= 9 ? 7 : 1);
    }
  }
  v.fillBox(-12, 12, 1, 2, -24, -18, 0);
  v.fillBox(-12, 12, 2, 2, -23, -21, 11);
  v.panelPass([0, 1], 1, 2, 8);
  return v.toGeometry();
}

/* 6 — SABRE-29: Agile twin-fin naval flanker (steel-blue camo + orange flashes) */
function sabreGeo(){
  const v = new VoxelAirframe([
    [122,158,188], [86,120,148], [60,86,110], [38,54,72], [24,30,40],
    [60,168,236], [190,244,255], [238,128,44], [255,148,44], [252,212,96]
  ], 1.0, { ox: 30, oy: 14, oz: 32 });
  const P = [[28,0.5,0.4,0],[21,1.8,1.3,0],[10,4.2,2.2,0.2],[-4,4.8,2.4,0.1],[-19,4.2,2.1,0]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3 });
  v.radome(P, 23, 28, 4, 7);
  v.canopy(P, 7, 18, 2.6, 2.1, 5, 6, 3, 0);
  for (let wx = 4; wx <= 26; wx++){
    const t = (wx - 4) / 22;
    const le = 11 - t * 17, te = -12 - t * 4;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      v.sym(wx, -1, wz, (wx >= 20 && wx <= 23) ? 7 : (wz >= le - 1 ? 2 : 0));
      v.sym(wx, -2, wz, 3);
    }
  }
  for (let ty = 1; ty <= 11; ty++){
    const tx = 6 + Math.round(ty * 0.25), tle = -10 - ty * 0.55, tte = -19;
    for (let tz = tte; tz <= Math.round(tle); tz++) v.sym(tx, ty, tz, ty >= 9 ? 7 : 1);
  }
  v.nacelle(-4, 0, -20, -11, 2.5, 2, 4, 9, 8);
  v.nacelle( 4, 0, -20, -11, 2.5, 2, 4, 9, 8);
  v.panelPass([0, 1], 1, 2, 7);
  return v.toGeometry();
}

/* 7 — CONDOR-10 (ELITE): Heavy armored straight-wing flak striker (olive + EMERALD/GOLD elite trim) */
function condorGeo(){
  const v = new VoxelAirframe([
    [136,154,124], [100,116,90], [72,84,64], [46,54,44], [24,28,26],
    [48,148,212], [176,240,255], [76,232,138], [255,144,44], [250,210,92], [248,186,62]
  ], 1.0, { ox: 36, oy: 15, oz: 34 });
  const P = [[27,0.9,0.8,0],[22,2.8,2.1,0.1],[10,4.8,3.2,0.2],[-6,4.8,3.2,0.2],[-22,3.4,2.4,0.2]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3, exp: 3.1 });
  v.fillBox(-1, 1, -2, 0, 26, 33, 4); // heavy nose flak cannon
  v.canopy(P, 8, 20, 2.9, 2.3, 5, 6, 4, 0.2);
  for (let wx = 5; wx <= 32; wx++){
    const t = (wx - 5) / 27;
    const le = 7 - t * 2, te = -9 + t * 2;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = wz >= le - 1 ? 2 : 0;
      if (wx >= 22 && wx <= 27) c = 7;  // bright emerald ELITE band
      if (wx >= 19 && wx <= 21) c = 10; // gold flank trim
      v.sym(wx, -1, wz, c);
      v.sym(wx, -2, wz, 3);
    }
  }
  v.nacelle(-8, 4, -20, -6, 3.2, 2, 4, 9, 8);
  v.nacelle( 8, 4, -20, -6, 3.2, 2, 4, 9, 8);
  v.fillBox(-13, 13, 1, 2, -24, -18, 0);
  for (let ty = -1; ty <= 10; ty++) for (let tz = -24; tz <= -18; tz++){
    v.sym(13, ty, tz, ty >= 8 ? 7 : 1);
  }
  v.panelPass([0, 1], 1, 2, 8);
  return v.toGeometry();
}

/* 8 — HARRIER-8: Compact VTOL jump-jet hover striker (charcoal-olive + amber VTOL pods) */
function harrierGeo(){
  const v = new VoxelAirframe([
    [122,134,114], [90,100,84], [64,72,60], [42,48,42], [24,28,26],
    [52,152,216], [176,240,255], [244,182,58], [255,142,42], [250,210,92], [218,58,48]
  ], 1.0, { ox: 28, oy: 14, oz: 30 });
  const P = [[24,0.8,0.8,0],[18,2.8,2.1,0.1],[6,4.8,3.0,0.2],[-6,4.6,2.8,0.1],[-18,3.2,2.0,0]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3 });
  v.canopy(P, 7, 17, 2.5, 2.1, 5, 6, 4, 0.1);
  // Twin side VTOL intake drums with amber hazard trim
  v.symBox(4, 7, -1, 2, 0, 9, 3);
  v.symBox(5, 7, 2, 2, 1, 8, 7);
  for (let wx = 5; wx <= 24; wx++){
    const t = (wx - 5) / 19;
    const le = 7 - t * 14, te = -6 - t * 8;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      v.sym(wx, 0 - Math.round(t * 2), wz, wx >= 20 ? 10 : (wz >= le - 1 ? 2 : 0));
      v.sym(wx, -1 - Math.round(t * 2), wz, 3);
    }
  }
  for (let ty = 1; ty <= 11; ty++){
    const tle = -8 - ty * 0.5, tte = -18;
    for (let tz = tte; tz <= Math.round(tle); tz++) v.put(0, ty, tz, ty >= 9 ? 10 : 1);
  }
  v.nacelle(0, 0, -19, -11, 2.6, 2, 4, 9, 8);
  v.panelPass([0, 1], 1, 2, 7);
  return v.toGeometry();
}

/* 9 — SCYTHE-9: Pure-delta supersonic mine-layer (ivory/crimson chevron) */
function scytheGeo(){
  const v = new VoxelAirframe([
    [224,230,238], [176,184,196], [126,136,150], [64,72,84], [28,32,40],
    [44,72,102], [140,210,248], [218,54,44], [255,144,44], [250,210,92]
  ], 1.0, { ox: 30, oy: 14, oz: 32 });
  const P = [[28,0.4,0.4,0],[22,1.6,1.2,0],[10,3.2,2.1,0.2],[-6,3.8,2.2,0.1],[-18,3.2,1.9,0]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3 });
  v.radome(P, 23, 28, 7, 7);
  v.canopy(P, 6, 17, 2.2, 1.9, 5, 6, 3, 0);
  // Pure razor delta wing with bold crimson inner chevron
  for (let wx = 3; wx <= 26; wx++){
    const t = (wx - 3) / 23;
    const le = 15 - t * 31, te = -16 - t * 2;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      const isChev = wx <= 15 && wz <= le - 2 && wz >= te + 2;
      v.sym(wx, -1, wz, isChev ? 7 : (wz >= le - 1 ? 2 : 0));
      v.sym(wx, -2, wz, 3);
    }
  }
  for (let ty = 1; ty <= 11; ty++){
    const tle = -8 - ty * 0.65, tte = -18;
    for (let tz = tte; tz <= Math.round(tle); tz++) v.put(0, ty, tz, ty >= 8 ? 7 : 0);
  }
  v.nacelle(0, 0, -19, -11, 2.5, 2, 4, 9, 8);
  v.panelPass([0, 1], 1, 2, 7);
  return v.toGeometry();
}

/* 10 — CYCLONE-31 (ELITE): Heavy twin-fin interceptor ace (crimson-black + EMERALD/GOLD elite trim) */
function cycloneGeo(){
  const v = new VoxelAirframe([
    [96,104,120], [66,72,86], [46,50,62], [32,36,44], [18,20,26],
    [248,186,62], [255,240,164], [76,236,142], [255,126,38], [252,208,88], [224,58,48]
  ], 1.0, { ox: 34, oy: 15, oz: 34 });
  const P = [[30,0.6,0.5,0],[24,2.2,1.6,0.1],[12,4.8,2.8,0.2],[-6,5.4,3.0,0.1],[-22,4.8,2.5,0]];
  v.loftFuselage(P, { top: 0, mid: 1, belly: 3, exp: 2.8 });
  v.radome(P, 24, 30, 10, 10);
  v.canopy(P, 8, 21, 2.9, 2.3, 5, 6, 4, 0.1);
  for (let wx = 5; wx <= 30; wx++){
    const t = (wx - 5) / 25;
    const le = 14 - t * 20, te = -16 - t * 2;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = wz >= le - 1 ? 0 : 1;
      if (wx >= 21 && wx <= 25) c = 7;  // bright emerald ELITE band
      if (wx >= 17 && wx <= 20) c = 10; // crimson combat stripe
      v.sym(wx, -1, wz, c);
      v.sym(wx, -2, wz, 3);
    }
  }
  for (let ty = 1; ty <= 13; ty++){
    const tx = 8 + Math.round(ty * 0.25), tle = -10 - ty * 0.6, tte = -22;
    for (let tz = tte; tz <= Math.round(tle); tz++){
      v.sym(tx, ty, tz, ty >= 11 ? 5 : (ty >= 9 ? 7 : 1));
    }
  }
  v.nacelle(-5, 0, -23, -12, 3.0, 2, 4, 9, 8);
  v.nacelle( 5, 0, -23, -12, 3.0, 2, 4, 9, 8);
  v.panelPass([0, 1], 2, 3, 8);
  return v.toGeometry();
}

export const ENEMY_TYPES = {
  dart:    { name: 'DART-15',    mesh: () => wrapEnemy('dart', dartGeo),       scale: 0.56, hp: 2,  score: 30,  weapon: 'aimed',     fire: 1.7,  elite: false, shadow: 24 },
  hornet:  { name: 'HORNET-7',   mesh: () => wrapEnemy('hornet', hornetGeo),   scale: 0.58, hp: 2,  score: 35,  weapon: 'double',    fire: 1.65, elite: false, shadow: 26 },
  lance:   { name: 'LANCE-23',   mesh: () => wrapEnemy('lance', lanceGeo),     scale: 0.60, hp: 3,  score: 45,  weapon: 'twin',      fire: 1.5,  elite: false, shadow: 28 },
  stealth: { name: 'WRAITH-117', mesh: () => wrapEnemy('wraith', wraithGeo),   scale: 0.66, hp: 3,  score: 65,  weapon: 'homer',     fire: 2.3,  elite: false, shadow: 32 },
  gunship: { name: 'JACKAL-38',  mesh: () => wrapEnemy('jackal', jackalGeo),   scale: 0.78, hp: 28, score: 200, weapon: 'spread3',   fire: 1.1,  elite: true,  shadow: 44 },
  sabre:   { name: 'SABRE-29',   mesh: () => wrapEnemy('sabre', sabreGeo),     scale: 0.62, hp: 3,  score: 55,  weapon: 'flank2',    fire: 1.55, elite: false, shadow: 28 },
  condor:  { name: 'CONDOR-10',  mesh: () => wrapEnemy('condor', condorGeo),   scale: 0.76, hp: 32, score: 240, weapon: 'flakSplit', fire: 1.45, elite: true,  shadow: 44 },
  harrier: { name: 'HARRIER-8',  mesh: () => wrapEnemy('harrier', harrierGeo), scale: 0.64, hp: 5,  score: 85,  weapon: 'spread5',   fire: 1.65, elite: false, shadow: 30 },
  scythe:  { name: 'SCYTHE-9',   mesh: () => wrapEnemy('scythe', scytheGeo),   scale: 0.62, hp: 3,  score: 70,  weapon: 'mine',      fire: 1.8,  elite: false, shadow: 28 },
  cyclone: { name: 'CYCLONE-31', mesh: () => wrapEnemy('cyclone', cycloneGeo), scale: 0.78, hp: 36, score: 280, weapon: 'dualHomer', fire: 1.7,  elite: true,  shadow: 46 }
};
