/* Six studio-grade fine-voxel player fighter airframes for GLITCHWING.
   KESTREL PX-01 uses the signature voxel airframe (jetmesh.js); the other five are
   sculpted at matching 1-unit fine voxel resolution (~56x22x70 grid) with smooth
   superellipse lofted fuselages, tapered airfoils, recessed intakes, multi-voxel
   framed bubble canopies with glass glints, underwing ordnance, canted stabilizers,
   glowing multi-ring exhaust nozzles, panel-seam breakup, and baked 26-neighbor
   ambient occlusion + 5-step directional shading ramps. */

import * as THREE from '../vendor/three.module.js';
import { createJetMesh } from './jetmesh.js?v=20261220a';
import { VoxelAirframe, getCachedVoxelGeo } from './voxel.js?v=20261220a';
import { mountUpgradedAirframe, onAircraftModelsReady } from './aircraft_assets.js?v=20261220a';
import { applyArcadeCelMaterial, attachHullOutline, createMachAfterburner, updateMachAfterburner } from './pixel_shader.js?v=20261220a';

function wrapCached(id, builderFn){
  const fallback = new THREE.Mesh(
    getCachedVoxelGeo('plane_' + id, builderFn),
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })
  );
  const group = new THREE.Group();
  const bank = new THREE.Group();
  const mounted = mountUpgradedAirframe(id, bank, fallback, { fog: true, outlinePx: 1.05 });
  group.add(bank);
  return { group, bank, mesh: mounted.mesh };
}

/* Boss airframes: JACKAL-38 (enemy_gunship.glb) & CITADEL OVERLORD (enemy_overlord.glb). */
function bossBuild(glbId){
  const col = glbId === 'enemy_overlord' ? 0x383E4C : 0x5A646E;
  const fallback = new THREE.Mesh(
    new THREE.BoxGeometry(46, 11, 34),
    new THREE.MeshBasicMaterial({ color: col, fog: true })
  );
  const group = new THREE.Group();
  const bank = new THREE.Group();
  const mounted = mountUpgradedAirframe(glbId, bank, fallback, { fog: true, outlinePx: 1.05 });
  group.add(bank);
  return { group, bank, mesh: mounted.mesh };
}

/* =========================================================================
   2 — FALCON-X: Sleek needle-nosed cranked-delta interceptor (silver/cyan)
   ========================================================================= */
function buildFalconGeo(){
  // 0:hull white, 1:silver grey, 2:panel slate, 3:dark steel, 4:charcoal,
  // 5:canopy cobalt, 6:canopy glint, 7:electric cyan accent, 8:plasma orange, 9:amber core, 10:cyan plasma
  const v = new VoxelAirframe([
    [232,240,248], [178,194,210], [126,144,164], [76,88,104], [38,44,54],
    [36,128,224],  [148,232,255], [46,196,246],  [255,148,48], [248,208,96], [110,236,255]
  ], 0.94);

  const PROF = [
    [ 34, 0.4, 0.35, 0.0], [ 29, 1.1, 0.9, 0.0], [ 23, 2.1, 1.5, 0.1],
    [ 16, 3.2, 2.2, 0.2],  [  8, 4.2, 2.7, 0.3], [  0, 4.7, 2.9, 0.2],
    [-10, 4.6, 2.8, 0.1],  [-20, 4.3, 2.5, 0.0], [-29, 3.6, 2.1,-0.1]
  ];
  v.loftFuselage(PROF, { top: 0, mid: 1, belly: 3, exp: 2.5 });
  v.radome(PROF, 27, 34, 4, 7);
  v.canopy(PROF, 8, 22, 2.7, 2.3, 5, 6, 3, 0);

  // Sleek LERX strakes + dorsal avionics spine
  for (let z = 4; z <= 21; z++){
    const lt = (z - 4) / 17;
    const lw = Math.round(2.4 + (1 - lt) * 3.8);
    const ly = Math.round(v.sampleProf(PROF, z)[3] - 0.5);
    for (let x = 0; x <= lw; x++){
      v.sym(x, ly, z, 0);
      v.sym(x, ly - 1, z, 2);
    }
  }
  for (let z = -22; z <= 7; z++){
    const p = v.sampleProf(PROF, z);
    const sy = Math.round(p[3] + p[2] * 0.85);
    v.put(0, sy, z, z > -4 && z < 5 ? 7 : 1);
    v.put(0, sy + 1, z, z > -8 && z < 4 ? 7 : 2);
    v.sym(1, sy, z, 0);
  }

  // Cranked-arrow delta wings with cyan flash stripes + wingtip AAM rails
  for (let wx = 4; wx <= 27; wx++){
    const t = (wx - 4) / 23;
    const le = 12 - t * 23 - Math.pow(t, 2) * 3;
    const te = -19 - t * 3 + Math.pow(t, 2) * 4;
    const wy = -1 - Math.round(wx * 0.04);
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = (wz >= le - 1.3) ? 2 : 0;
      if (wx >= 20 && wx <= 23 && wz <= le - 1) c = 7; // electric cyan racing flash
      if (wx === 14 && wz % 4 === 0) c = 2;
      v.sym(wx, wy, wz, c);
      v.sym(wx, wy - 1, wz, 3);
      if (t < 0.35) v.sym(wx, wy - 2, wz, 3);
    }
  }
  // Wingtip slim interceptor missile rails
  for (let z = -23; z <= -11; z++){
    v.sym(28, -2, z, z > -13 ? 7 : 3);
    v.sym(28, -1, z, 1);
  }
  // Underwing compact Sidewinders
  v.missile(14, -4, -12, -3, 0, 7, 3);

  // Ventral chin air intake + twin cheek intakes
  for (let z = 3; z <= 13; z++){
    for (let x = -2; x <= 2; x++){
      v.put(x, -3, z, z === 13 ? 4 : 3);
      v.put(x, -4, z, (Math.abs(x) === 2 || z < 12) ? 2 : 4);
    }
  }

  // Tall twin canted supersonic stabilizers with cyan fin tips
  for (let ty = 1; ty <= 13; ty++){
    const tx = 5 + Math.round(ty * 0.38);
    const tle = -11 - ty * 0.65;
    const tte = -24 - ty * 0.08;
    for (let tz = Math.round(tte); tz <= Math.round(tle); tz++){
      const c = ty >= 11 ? 7 : (ty >= 9 ? 0 : (tz <= tte + 1 ? 3 : 1));
      v.sym(tx, ty, tz, c);
      v.sym(tx + 1, ty, tz, ty >= 11 ? 7 : 2);
    }
  }

  // Twin close-set high-thrust vectoring exhaust nacelles
  v.nacelle(-4, -1, -30, -14, 2.9, 2, 3, 9, 10);
  v.nacelle( 4, -1, -30, -14, 2.9, 2, 3, 9, 10);

  v.panelPass([0, 1], 1, 2);
  return v.toGeometry();
}

/* =========================================================================
   3 — WARTHOG A-70: Armored close-air-support twin-tail brawler (olive/amber)
   ========================================================================= */
function buildWarthogGeo(){
  // 0:olive light, 1:olive drab, 2:dark sage, 3:armour slate, 4:gunmetal black,
  // 5:canopy blue, 6:canopy glint, 7:amber hazard, 8:exhaust orange, 9:amber core, 10:red nose
  const v = new VoxelAirframe([
    [156,170,130], [114,128,94], [84,96,70], [64,72,62], [32,36,34],
    [48,136,196],  [170,236,255],[242,178,66],[255,142,42],[248,208,96],[206,54,48]
  ], 0.94);

  const PROF = [
    [ 30, 0.8, 0.8, 0.0], [ 26, 2.4, 2.0, 0.1], [ 20, 4.2, 3.0, 0.2],
    [ 12, 5.2, 3.6, 0.3], [  0, 5.4, 3.8, 0.2], [-10, 4.8, 3.5, 0.2],
    [-20, 4.0, 3.0, 0.2], [-27, 3.0, 2.4, 0.3]
  ];
  v.loftFuselage(PROF, { top: 0, mid: 1, belly: 3, exp: 3.2 }); // boxy titanium bathtub
  v.radome(PROF, 26, 30, 3, 7);

  // Iconic protruding 30mm 7-barrel rotary cannon under the nose
  for (let z = 25; z <= 36; z++){
    for (let x = -1; x <= 1; x++) for (let y = -2; y <= 0; y++){
      if (Math.abs(x) + Math.abs(y + 1) <= 1 || z < 32) v.put(x, y, z, 4);
    }
  }
  v.put(0, -1, 36, 7); // brass muzzle clamp

  // Armored forward bubble canopy
  v.canopy(PROF, 9, 22, 3.2, 2.6, 5, 6, 4, 0.2);

  // Broad straight heavy-lift wings with amber squadron bands & upturned wingtips
  for (let wx = 5; wx <= 31; wx++){
    const t = (wx - 5) / 26;
    const le = 8 - t * 2.5;
    const te = -8 + t * 2.0;
    const wy = wx >= 28 ? (-1 + (wx - 27)) : -1; // upturned wingtips
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = (wz >= le - 1) ? 2 : 0;
      if (wx >= 22 && wx <= 25) c = 7; // amber tactical band
      if (wx >= 28) c = 2;
      v.sym(wx, wy, wz, c);
      v.sym(wx, wy - 1, wz, 2);
      v.sym(wx, wy - 2, wz, 3);
    }
  }
  // Main landing gear wheel pods projecting forward from mid-wing
  for (let z = 2; z <= 11; z++){
    for (let dx = -1; dx <= 1; dx++){
      v.sym(13 + dx, -3, z, 3);
      v.sym(13 + dx, -4, z, 4);
    }
  }
  // 4 heavy underwing weapon pylons (rocket pods + Mavericks)
  v.missile(19, -5, -5, 4, 0, 10, 4);
  v.missile(24, -5, -4, 3, 7, 4, 3);

  // Iconic twin high-mounted rear turbofan engine nacelles
  for (const sgn of [-1, 1]){
    v.nacelle(sgn * 9, 5, -24, -6, 3.7, 1, 3, 9, 8);
    // Intake fan ring & amber lip at front of nacelle
    for (let ax = -3; ax <= 3; ax++) for (let ay = -3; ay <= 3; ay++){
      const d2 = ax * ax + ay * ay;
      if (d2 <= 12){
        v.put(sgn * 9 + ax, 5 + ay, -5, d2 > 6 ? 7 : 4);
        if (d2 <= 4) v.put(sgn * 9 + ax, 5 + ay, -6, 3); // turbine hub
      }
    }
    // Pylon strut joining nacelle to rear fuselage
    for (let x = 4; x <= 7; x++) for (let z = -19; z <= -11; z++){
      v.put(sgn * x, 3, z, 2);
      v.put(sgn * x, 4, z, 3);
    }
  }

  // Wide straight H-tail stabilizer + twin vertical fins
  for (let x = 2; x <= 14; x++){
    for (let z = -27; z <= -19; z++){
      v.sym(x, 1, z, z === -19 ? 2 : 0);
      v.sym(x, 0, z, 3);
    }
  }
  for (let ty = -2; ty <= 11; ty++){
    const tle = -19 - Math.max(0, ty) * 0.25;
    const tte = -27;
    for (let tz = tte; tz <= Math.round(tle); tz++){
      const c = ty >= 9 ? 7 : (tz <= tte + 1 ? 3 : 1);
      v.sym(14, ty, tz, c);
      v.sym(15, ty, tz, ty >= 9 ? 7 : 2);
    }
  }

  v.panelPass([0, 1], 1, 2);
  return v.toGeometry();
}

/* =========================================================================
   4 — SPECTRE F-99: Faceted obsidian stealth air-superiority striker
   ========================================================================= */
function buildSpectreGeo(){
  // 0:stealth graphite, 1:stealth slate, 2:obsidian mid, 3:deep charcoal, 4:void black,
  // 5:gold-tint stealth glass, 6:amber glass glint, 7:crimson stealth flash, 8:orange exhaust, 9:amber core
  const v = new VoxelAirframe([
    [122,134,152], [88,98,114], [62,70,84], [42,48,58], [22,26,34],
    [224,170,62], [255,240,164], [228,62,54], [255,132,42], [252,204,84]
  ], 0.94);

  const PROF = [
    [ 34, 0.5, 0.35, 0.0], [ 28, 2.2, 1.1, 0.1], [ 20, 4.4, 1.9, 0.2],
    [ 10, 6.2, 2.4, 0.3],  [  0, 7.0, 2.6, 0.2], [-10, 6.8, 2.4, 0.1],
    [-20, 6.2, 2.0, 0.0],  [-26, 5.4, 1.5, 0.0]
  ];
  // Sharp stealth chines (low exponent = diamond faceted cross-section!)
  v.loftFuselage(PROF, { top: 0, mid: 1, belly: 3, exp: 1.55 });
  v.radome(PROF, 28, 34, 3, 7);

  // Gold-tinted stealth RAM bubble canopy
  v.canopy(PROF, 9, 23, 3.0, 2.1, 5, 6, 3, -0.2);

  // Blended sawtooth diamond stealth wings + crimson leading chevron
  for (let wx = 5; wx <= 28; wx++){
    const t = (wx - 5) / 23;
    const le = 15 - t * 22;
    // Sawtooth stealth trailing edge
    const te = -19 + (t < 0.55 ? t * 10 : (1 - t) * 12) - 4;
    const wy = 0 - Math.round(wx * 0.03);
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = (wz >= le - 1.4) ? 0 : 1;
      if (wx >= 18 && wx <= 21 && wz >= le - 5 && wz <= le - 1) c = 7; // crimson stealth flash
      if (Math.abs(wx - 12) <= 0 && wz % 5 === 0) c = 3;
      v.sym(wx, wy, wz, c);
      v.sym(wx, wy - 1, wz, 3);
      if (t < 0.42 && wz > te + 2 && wz < le - 2) v.sym(wx, wy + 1, wz, 2); // blended thick root
    }
  }

  // Faceted S-duct stealth cheek intakes
  for (let z = 6; z <= 16; z++){
    for (let x = 5; x <= 8; x++){
      v.sym(x, 0, z, z === 16 ? 4 : 1);
      v.sym(x, -1, z, (x === 8 || z === 16) ? 4 : 3);
    }
  }

  // Sharp canted twin V-tails with crimson tips
  for (let ty = 1; ty <= 10; ty++){
    const tx = 6 + Math.round(ty * 0.72); // wide stealth V-cant!
    const tle = -10 - ty * 0.75;
    const tte = -23 - ty * 0.12;
    for (let tz = Math.round(tte); tz <= Math.round(tle); tz++){
      const c = ty >= 9 ? 7 : (ty >= 7 ? 0 : 2);
      v.sym(tx, ty, tz, c);
      v.sym(tx + 1, ty, tz, ty >= 9 ? 7 : 3);
    }
  }

  // Recessed flat twin rectangular stealth exhaust troughs (IR-masked)
  for (const sgn of [-1, 1]){
    for (let z = -27; z <= -18; z++){
      for (let ax = -3; ax <= 3; ax++) for (let ay = -1; ay <= 1; ay++){
        v.put(sgn * 5 + ax, ay, z, ay === 1 ? 2 : 3);
      }
    }
    for (let ax = -2; ax <= 2; ax++){
      v.put(sgn * 5 + ax, 0, -27, Math.abs(ax) <= 1 ? 8 : 9);
      v.put(sgn * 5 + ax, 1, -27, 4);
      v.put(sgn * 5 + ax, -1, -27, 4);
    }
  }

  v.panelPass([0, 1], 2, 3);
  return v.toGeometry();
}

/* =========================================================================
   5 — VIPER-V: Experimental forward-swept agility ace (ivory/crimson/gold)
   ========================================================================= */
function buildViperGeo(){
  // 0:ivory white, 1:warm grey, 2:crimson red, 3:dark crimson/slate, 4:charcoal,
  // 5:canopy cyan, 6:canopy glint, 7:gold trim, 8:orange exhaust, 9:amber core
  const v = new VoxelAirframe([
    [240,242,246], [182,190,200], [202,52,46], [88,40,46], [36,40,48],
    [40,144,228],  [162,238,255], [248,184,64],[255,144,44],[248,210,96]
  ], 0.94);

  const PROF = [
    [ 34, 0.4, 0.35, 0.0], [ 29, 1.1, 0.9, 0.0], [ 23, 2.2, 1.5, 0.1],
    [ 15, 3.5, 2.3, 0.2],  [  6, 4.4, 2.8, 0.3], [ -4, 4.8, 2.9, 0.2],
    [-14, 4.6, 2.7, 0.1],  [-23, 4.1, 2.3, 0.0], [-29, 3.4, 2.0,-0.1]
  ];
  v.loftFuselage(PROF, { top: 0, mid: 1, belly: 4, exp: 2.5 });
  v.radome(PROF, 28, 34, 2, 7);
  v.canopy(PROF, 8, 22, 2.8, 2.3, 5, 6, 4, 0);

  // Crimson fuselage spine & racing stripe
  for (let z = -22; z <= 7; z++){
    const p = v.sampleProf(PROF, z);
    const sy = Math.round(p[3] + p[2] * 0.88);
    v.put(0, sy, z, 2);
    v.put(0, sy + 1, z, z > -4 ? 7 : 2);
    v.sym(1, sy, z, 2);
  }

  // Dramatic FORWARD-SWEPT main wings (root far aft, tips swept sharply forward!)
  for (let wx = 4; wx <= 28; wx++){
    const t = (wx - 4) / 24;
    const le = -4 + t * 18;           // sweeps FORWARD!
    const te = -18 + t * 20;
    const wy = -1 + Math.round(t * 1.2);
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = (wz >= le - 1.4) ? 0 : 2;
      if (wx >= 23 && wx <= 26) c = 0;
      if (wx >= 12 && wx <= 15 && wz <= le - 2) c = 0; // white chord stripe
      v.sym(wx, wy, wz, c);
      v.sym(wx, wy - 1, wz, 3);
      if (t < 0.35) v.sym(wx, wy - 2, wz, 4);
    }
  }
  // Gold ECM wingtip pods mounted at the forward-swept tips
  for (let z = 1; z <= 16; z++){
    v.sym(29, 0, z, z > 13 ? 7 : 4);
    v.sym(29, 1, z, z > 11 ? 7 : 0);
    v.sym(28, 1, z, 7);
  }

  // Prominent forward lifting canards (ivory with crimson tips)
  for (let cx = 2; cx <= 13; cx++){
    const ct = cx / 13;
    const cle = 20 - ct * 6;
    const cte = 14 - ct * 4;
    for (let cz = Math.round(cte); cz <= Math.round(cle); cz++){
      v.sym(cx, 0, cz, cx >= 11 ? 2 : 0);
      v.sym(cx, -1, cz, 1);
    }
  }
  // Underwing missiles
  v.missile(14, -3, -7, 3, 0, 7, 4);

  // Tall single swept vertical stabilizer with gold crest
  for (let ty = 2; ty <= 15; ty++){
    const tle = -8 - ty * 0.72;
    const tte = -22 - ty * 0.18;
    for (let tz = Math.round(tte); tz <= Math.round(tle); tz++){
      const c = ty >= 13 ? 7 : (ty >= 10 ? 0 : (tz <= tte + 1 ? 4 : 2));
      v.put(0, ty, tz, c);
      if (ty < 12) v.sym(1, ty, tz, ty >= 10 ? 1 : 2);
    }
  }

  // Twin vectored exhaust nacelles
  v.nacelle(-4, -1, -29, -15, 2.8, 1, 4, 9, 8);
  v.nacelle( 4, -1, -29, -15, 2.8, 1, 4, 9, 8);

  v.panelPass([0, 1], 1, 4);
  return v.toGeometry();
}

/* =========================================================================
   6 — VALKYRIE X-09: Heavy twin-engine apex flagship (pearl/navy/gold/crimson)
   ========================================================================= */
function buildValkyrieGeo(){
  // 0:pearl white, 1:ice silver, 2:deep navy, 3:navy shadow, 4:charcoal titanium,
  // 5:canopy ice cyan, 6:canopy glint, 7:championship gold, 8:orange plasma, 9:amber core, 10:crimson apex
  const v = new VoxelAirframe([
    [238,244,252], [184,198,216], [42,74,116], [26,44,72], [28,34,46],
    [48,158,238],  [184,244,255], [248,196,72],[255,142,40],[255,216,104],[220,56,48]
  ], 0.96);

  const PROF = [
    [ 35, 0.4, 0.35, 0.0], [ 30, 1.3, 1.0, 0.0], [ 24, 2.6, 1.8, 0.1],
    [ 16, 4.2, 2.7, 0.2],  [  6, 5.4, 3.2, 0.3], [ -4, 5.8, 3.3, 0.2],
    [-14, 5.6, 3.1, 0.1],  [-23, 5.0, 2.7, 0.0], [-30, 4.2, 2.2,-0.1]
  ];
  v.loftFuselage(PROF, { top: 0, mid: 1, belly: 3, exp: 2.7 });
  v.radome(PROF, 29, 35, 2, 7);

  // Long tandem two-seat apex canopy with bright glint
  v.canopy(PROF, 6, 23, 3.1, 2.5, 5, 6, 3, 0.1);

  // Sculpted dorsal navy/gold flagship spine
  for (let z = -22; z <= 6; z++){
    const p = v.sampleProf(PROF, z);
    const sy = Math.round(p[3] + p[2] * 0.85);
    v.put(0, sy, z, 2);
    v.put(0, sy + 1, z, z > -10 && z < 4 ? 7 : 2);
    v.sym(1, sy, z, 0);
  }

  // Forward gold-trimmed LERX canards
  for (let cx = 2; cx <= 13; cx++){
    const ct = cx / 13;
    const cle = 22 - ct * 6.5;
    const cte = 15 - ct * 3.5;
    for (let cz = Math.round(cte); cz <= Math.round(cle); cz++){
      v.sym(cx, 0, cz, cz >= cle - 1 ? 7 : 0);
      v.sym(cx, -1, cz, 2);
    }
  }

  // Massive gull-swept variable-wing flagship delta (navy + pearl + gold + crimson tips)
  for (let wx = 5; wx <= 31; wx++){
    const t = (wx - 5) / 26;
    const le = 11 - t * 18 - Math.pow(t, 2.4) * 5;
    const te = -16 - t * 4 + Math.pow(t, 2) * 3;
    const wy = -1 - Math.round(Math.sin(t * Math.PI * 0.7) * 1.4);
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = 2; // navy primary wing
      if (wx <= 13 && wz > te + 3) c = 0;              // pearl white inner strake
      if (wx >= 23 && wx <= 25 && wz <= le - 1) c = 7; // championship gold stripe
      if (wx >= 27 && wz <= le - 1) c = 10;            // crimson apex wingtips
      if (wz >= le - 1.2) c = wx >= 23 ? 7 : 1;        // leading edge trim
      v.sym(wx, wy, wz, c);
      v.sym(wx, wy - 1, wz, 3);
      if (t < 0.40) v.sym(wx, wy - 2, wz, 3);
    }
  }
  // Wing fences + 4 heavy underwing missiles (twin heavy Sidewinder pods)
  for (const wf of [14, 21]){
    for (let z = -10; z <= -2; z++) v.sym(wf, 0, z, 7);
  }
  v.missile(14, -4, -10, 1, 0, 10, 3);
  v.missile(20, -4, -12, -3, 0, 7, 3);

  // Wide dorsal air intakes flanking the fuselage
  for (let z = -2; z <= 10; z++){
    for (let x = 6; x <= 9; x++){
      v.sym(x, -1, z, z === 10 ? 4 : 2);
      v.sym(x, -2, z, (x === 9 || z === 10) ? 4 : 3);
    }
  }

  // Twin canted wide flagship vertical fins with gold/crimson squadron crown
  for (let ty = 1; ty <= 14; ty++){
    const tx = 8 + Math.round(ty * 0.34);
    const tle = -10 - ty * 0.62;
    const tte = -24 - ty * 0.12;
    for (let tz = Math.round(tte); tz <= Math.round(tle); tz++){
      const c = ty >= 12 ? 10 : (ty >= 10 ? 7 : (tz <= tte + 1 ? 3 : 2));
      v.sym(tx, ty, tz, c);
      v.sym(tx + 1, ty, tz, ty >= 12 ? 10 : (ty >= 10 ? 7 : 3));
    }
  }

  // Twin heavy spaced afterburner nacelles with glowing plasma nozzles
  v.nacelle(-7, -1, -30, -13, 3.5, 2, 4, 9, 8);
  v.nacelle( 7, -1, -30, -13, 3.5, 2, 4, 9, 8);

  v.panelPass([0, 1], 1, 2);
  return v.toGeometry();
}

/* =========================================================================
   8 — HARPY VT-88: Twin-Tiltrotor Heavy Assault Gunship (sand/gunmetal/amber)
   ========================================================================= */
function buildHarpyHullGeo(){
  // 0:sand hull, 1:khaki mid, 2:gunmetal slate, 3:dark armor, 4:charcoal,
  // 5:canopy amber-blue, 6:canopy glint, 7:hazard orange, 8:exhaust orange, 9:amber core
  const v = new VoxelAirframe([
    [206,192,162], [164,150,124], [86,96,108], [52,60,70], [28,32,38],
    [42,126,184],  [168,236,255], [244,142,58],[255,134,42],[252,212,96]
  ], 0.94, { ox: 36, oy: 20, oz: 40 });

  const PROF = [
    [ 26, 1.4, 1.4, -0.5], [ 21, 3.8, 2.8,  0.0], [ 14, 5.4, 3.8,  0.2],
    [  4, 6.0, 4.2,  0.3], [ -8, 5.6, 4.0,  0.2], [-18, 4.4, 3.2,  0.4],
    [-26, 2.8, 2.4,  0.8]
  ];
  v.loftFuselage(PROF, { top: 0, mid: 1, belly: 3, exp: 3.1 });
  v.canopy(PROF, 10, 22, 3.8, 2.5, 5, 6, 3, 0.2);

  // Heavy high-mounted straight tiltrotor wings with outboard rotor nacelles
  for (let wx = 5; wx <= 24; wx++){
    for (let wz = -6; wz <= 6; wz++){
      const c = (wx >= 18 && wx <= 20) ? 7 : (wz >= 5 ? 2 : 0);
      v.sym(wx, 3, wz, c);
      v.sym(wx, 2, wz, 2);
      v.sym(wx, 1, wz, 3);
    }
  }
  // Twin massive wingtip tiltrotor pods (at x = +-24, y = 4, z = 0)
  for (const sgn of [-1, 1]){
    v.nacelle(sgn * 24, 3, -9, 9, 3.6, 2, 3, 9, 7);
  }
  // Twin armored rear H-tail stabilizers & vertical fins
  for (let x = 2; x <= 14; x++) for (let z = -27; z <= -20; z++){
    v.sym(x, 2, z, z === -20 ? 2 : 0);
    v.sym(x, 1, z, 3);
  }
  for (let ty = 1; ty <= 11; ty++) for (let tz = -27; tz <= -20; tz++){
    v.sym(14, ty, tz, ty >= 9 ? 7 : 2);
    v.sym(15, ty, tz, ty >= 9 ? 7 : 3);
  }
  // Belly twin heavy flak turret pods
  for (let z = 14; z <= 27; z++){
    v.sym(2, -4, z, z === 27 ? 7 : 4);
    v.sym(3, -4, z, 3);
  }
  v.panelPass([0, 1], 1, 2);
  return v.toGeometry();
}

function buildHarpyRotorGeo(){
  const v = new VoxelAirframe([[34,38,48], [150,162,176], [244,142,58]], 0.94, { ox: 18, oy: 4, oz: 18 });
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) v.put(x, 0, z, 1);
  for (let r = 2; r <= 15; r++){
    const c = r >= 13 ? 2 : 0;
    v.put( r, 0,  0, c); v.put(-r, 0,  0, c);
    v.put( 0, 0,  r, c); v.put( 0, 0, -r, c);
  }
  return v.toGeometry();
}

function buildHarpy(){
  const fallbackHull = new THREE.Mesh(
    getCachedVoxelGeo('plane_harpy_hull', buildHarpyHullGeo),
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })
  );
  const rGeo = getCachedVoxelGeo('plane_harpy_rotor', buildHarpyRotorGeo);
  const makeTiltRotor = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 8.2, 0);
    g.add(new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })));
    const disc = new THREE.Mesh(
      new THREE.RingGeometry(4.0, 14.2, 22),
      new THREE.MeshBasicMaterial({ color: 0xF4A261, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.userData.isRotorBlur = true;
    g.add(disc);
    return g;
  };
  const leftRotor = makeTiltRotor(-22.5);
  const rightRotor = makeTiltRotor(22.5);
  const bank = new THREE.Group();
  const mounted = mountUpgradedAirframe('harpy', bank, fallbackHull, { fog: true, outlinePx: 1.05 });
  bank.add(leftRotor, rightRotor);
  const group = new THREE.Group();
  group.add(bank);
  applyArcadeCelMaterial(group, { fog: true });
  attachHullOutline(group, { px: 1.05 });
  group.userData.isChopper = true;
  group.userData.leftRotor = leftRotor;
  group.userData.rightRotor = rightRotor;
  return { group, bank, mesh: mounted.mesh, leftRotor, rightRotor };
}

/* =========================================================================
   9 — NIGHTSTAR SR-X: Hypersonic Dark-Star Recon Dart (obsidian/emerald-cyan)
   ========================================================================= */
function buildNightstarGeo(){
  // 0:midnight obsidian, 1:stealth charcoal, 2:deep slate, 3:matte black, 4:void,
  // 5:ice plasma glass, 6:glint, 7:emerald EMP stripe, 8:cyan plasma, 9:white-cyan core
  const v = new VoxelAirframe([
    [54,62,76],   [38,44,56],   [74,84,102], [24,28,36], [14,18,24],
    [34,196,214], [186,252,255],[60,242,140],[72,224,255],[212,252,255]
  ], 0.94, { ox: 36, oy: 18, oz: 44 });

  const PROF = [
    [ 38, 0.4, 0.3, 0.0], [ 31, 1.4, 0.8, 0.0], [ 22, 2.8, 1.3, 0.1],
    [ 12, 4.2, 1.8, 0.2], [  0, 5.4, 2.1, 0.1], [-12, 5.8, 2.0, 0.0],
    [-24, 5.0, 1.6, 0.0], [-32, 3.8, 1.2, 0.0]
  ];
  v.loftFuselage(PROF, { top: 0, mid: 1, belly: 3, exp: 1.45 });
  v.radome(PROF, 31, 38, 2, 7);
  v.canopy(PROF, 12, 25, 2.2, 1.5, 5, 6, 3, -0.3);

  // Razor-thin hypersonic blended delta wings with emerald EMP leading flashes
  for (let wx = 4; wx <= 28; wx++){
    const t = (wx - 4) / 24;
    const le = 16 - t * 34;
    const te = -28 + t * 5;
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = (wz >= le - 1.3) ? 7 : (wx > 18 ? 2 : 0);
      if (wx >= 14 && wx <= 15 && wz <= le - 2) c = 8;
      v.sym(wx, -1, wz, c);
      v.sym(wx, -2, wz, 3);
    }
  }
  // Wide-set mid-wing scramjet nacelles with cyan-emerald glowing nozzles
  v.nacelle(-12, -1, -31, -8, 3.0, 1, 3, 9, 8);
  v.nacelle( 12, -1, -31, -8, 3.0, 1, 3, 9, 8);

  // Twin inward-canted stealth fins mounted atop the scramjet nacelles
  for (let ty = 1; ty <= 11; ty++){
    const tx = 12 - Math.round(ty * 0.28);
    for (let tz = -29; tz <= -16 - Math.round(ty * 0.5); tz++){
      v.sym(tx, ty, tz, ty >= 9 ? 7 : 0);
    }
  }
  v.panelPass([0, 2], 1, 3);
  return v.toGeometry();
}

/* =========================================================================
   10 — WASP-4: Agile Light Scout Attack Chopper (crimson/pearl/amber)
   ========================================================================= */
function buildWaspHullGeo(){
  // 0:crimson red, 1:deep crimson, 2:pearl white, 3:slate steel, 4:charcoal,
  // 5:cobalt canopy, 6:glint, 7:gold accent, 8:orange exhaust, 9:amber core
  const v = new VoxelAirframe([
    [224,58,76],  [168,38,54], [234,240,246], [88,100,116], [30,36,44],
    [40,148,224], [176,240,255],[255,204,72], [255,138,42], [255,214,102]
  ], 0.94, { ox: 30, oy: 18, oz: 38 });

  const PROF = [
    [ 22, 0.8, 0.9, -1.0], [ 17, 2.6, 2.0, -0.4], [ 10, 3.8, 2.8, 0.1],
    [  0, 4.0, 3.2,  0.4], [ -8, 3.2, 2.6,  0.5], [-16, 1.8, 1.6, 0.9],
    [-26, 1.2, 1.3,  1.2]
  ];
  v.loftFuselage(PROF, { top: 0, mid: 2, belly: 4, exp: 2.3 });
  v.canopy(PROF, 5, 19, 2.8, 2.3, 5, 6, 4, 0.2);

  // Stubby swept scout wings with twin 4-tube seeker-swarm pods
  for (let wx = 4; wx <= 15; wx++) for (let wz = -4; wz <= 3; wz++){
    v.sym(wx, 0, wz, wx >= 13 ? 7 : 2);
    v.sym(wx, -1, wz, 1);
  }
  v.missile(11, -3, -4, 5, 2, 7, 4);
  v.missile(14, -3, -3, 4, 0, 7, 4);

  // Swept tail fin + skids + rotor mast
  for (let ty = 1; ty <= 9; ty++) for (let tz = -27; tz <= -21 - Math.round(ty * 0.35); tz++){
    v.put(0, ty, tz, ty >= 7 ? 7 : 0);
  }
  for (let y = 3; y <= 8; y++) for (let x = -1; x <= 1; x++) v.put(x, y, 0, 3);
  for (let z = -8; z <= 12; z++) v.sym(5, -5, z, 3);
  v.nacelle(-4, 2, -13, -4, 2.0, 3, 4, 9, 8);
  v.nacelle( 4, 2, -13, -4, 2.0, 3, 4, 9, 8);

  v.panelPass([0, 2], 1, 3);
  return v.toGeometry();
}

function buildWasp(){
  const fallbackHull = new THREE.Mesh(
    getCachedVoxelGeo('plane_wasp_hull', buildWaspHullGeo),
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })
  );
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 8.6, 0);
  mainRotor.add(new THREE.Mesh(
    getCachedVoxelGeo('plane_predator_mrotor', buildPredatorMainRotorGeo),
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })
  ));
  mainRotor.scale.setScalar(0.78);
  const blur = new THREE.Mesh(
    new THREE.RingGeometry(4.5, 20.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xFF5277, transparent: true, opacity: 0.20, side: THREE.DoubleSide, depthWrite: false })
  );
  blur.rotation.x = -Math.PI / 2; blur.position.y = 0.8;
  blur.userData.isRotorBlur = true;
  mainRotor.add(blur);

  const bank = new THREE.Group();
  const mounted = mountUpgradedAirframe('wasp', bank, fallbackHull, { fog: true, outlinePx: 1.05 });
  bank.add(mainRotor);
  const group = new THREE.Group();
  group.add(bank);
  applyArcadeCelMaterial(group, { fog: true });
  attachHullOutline(group, { px: 1.05 });
  group.userData.isChopper = true;
  group.userData.mainRotor = mainRotor;
  return { group, bank, mesh: mounted.mesh, mainRotor };
}

export const PLANES = [
  {
    id: 'kestrel',
    name: 'KESTREL PX-01',
    role: 'MULTI-ROLE STRIKER',
    cost: 0,
    speed: 78, armour: 68, handling: 76, firepower: 72,
    moveSpd: 152, maxHp: 100, rollCd: 9.0, rollCharges: 1, rollDur: 0.55,
    gunRate: 0.085, gunDmg: 1.0, startMissiles: 3, builtInSpread: false,
    quirk: 'BALANCED FRAME · RELIABLE ALL-ROUNDER',
    special: {
      id: 'overdrive', name: 'OVERDRIVE CORE', dur: 6.5, cd: 16, col: '#FFB347', hex: 0xFFB347,
      short: '+75 SHD · +38% ROF · +25% SPD',
      desc: 'Starter duelist clutch: +45 Shield, +40% Vulcan ROF, +25% Speed, resets Roll & +1 Flare'
    },
    accent: '#FFB347',
    nozzles: [[-6.5, -1.5, -28], [6.5, -1.5, -28]],
    build: () => createJetMesh()
  },
  {
    id: 'falcon',
    name: 'FALCON-X',
    role: 'DELTA INTERCEPTOR',
    cost: 0,
    speed: 94, armour: 56, handling: 90, firepower: 76,
    moveSpd: 182, maxHp: 85, rollCd: 6.2, rollCharges: 2, rollDur: 0.55,
    gunRate: 0.072, gunDmg: 1.0, startMissiles: 3, builtInSpread: false,
    quirk: '2X ROLL CHARGES · FAST RECHARGE · RAPID VULCAN',
    special: {
      id: 'blink', name: 'MACH BLINK', dur: 2.6, cd: 13, col: '#63E0FF', hex: 0x63E0FF,
      short: '1.55X SURGE · BREAK LOCKS · 1S PHASE',
      desc: 'Supersonic phase surge: 1.55x speed, breaks all locks, 1.0s phase i-frames & full burn'
    },
    accent: '#63E0FF',
    nozzles: [[-3.8, -1.0, -29.5], [3.8, -1.0, -29.5]],
    build: () => wrapCached('falcon', buildFalconGeo)
  },
  {
    id: 'warthog',
    name: 'WARTHOG A-70',
    role: 'HEAVY BRAWLER',
    cost: 0,
    speed: 66, armour: 96, handling: 64, firepower: 92,
    moveSpd: 132, maxHp: 135, rollCd: 10.5, rollCharges: 1, rollDur: 0.52,
    gunRate: 0.095, gunDmg: 1.35, startMissiles: 4, builtInSpread: false,
    quirk: '+35 MAX HULL · HEAVY 30MM ROUNDS (+35% DMG)',
    special: {
      id: 'aegis', name: 'AEGIS FORTRESS', dur: 6.0, cd: 17, col: '#98D87A', hex: 0x98D87A,
      short: '+115 SHD · -40% DMG · +22% 30MM',
      desc: 'Armored juggernaut: +75 Shield, 50% damage reduction & +45% 30mm rotary cannon punch'
    },
    accent: '#98D87A',
    nozzles: [[-8.5, 4.7, -24], [8.5, 4.7, -24]],
    build: () => wrapCached('warthog', buildWarthogGeo)
  },
  {
    id: 'spectre',
    name: 'SPECTRE F-99',
    role: 'STEALTH STRIKER',
    cost: 2800,
    speed: 88, armour: 74, handling: 85, firepower: 84,
    moveSpd: 170, maxHp: 105, rollCd: 7.4, rollCharges: 1, rollDur: 0.74,
    gunRate: 0.082, gunDmg: 1.1, startMissiles: 5, builtInSpread: false,
    quirk: '+2 START MISSILES · EXTENDED STEALTH ROLL I-FRAMES',
    special: {
      id: 'ecm', name: 'ECM GHOST JAM', dur: 5.5, cd: 16, col: '#FF6B5C', hex: 0xFF6B5C,
      short: 'OFF-RADAR · BREAK LOCKS · +20% AMBUSH',
      desc: 'Breaks missile locks, jams enemy radar & lock-on, +20% ambush gun damage'
    },
    accent: '#FF6B5C',
    nozzles: [[-4.7, 0.0, -26.5], [4.7, 0.0, -26.5]],
    build: () => wrapCached('spectre', buildSpectreGeo)
  },
  {
    id: 'viper',
    name: 'VIPER-V',
    role: 'FORWARD-SWEEP ACE',
    cost: 5200,
    speed: 92, armour: 72, handling: 96, firepower: 86,
    moveSpd: 178, maxHp: 100, rollCd: 5.8, rollCharges: 2, rollDur: 0.58,
    gunRate: 0.080, gunDmg: 1.05, startMissiles: 4, builtInSpread: true,
    quirk: '2X FAST ROLL · BUILT-IN 45° WING-POD SPREAD',
    special: {
      id: 'cobra', name: 'COBRA SNAP-TURN', dur: 4.5, cd: 14, col: '#FF9E44', hex: 0xFF9E44,
      short: '1.85X TURN RATE · TRI-SPREAD BARRAGE',
      desc: 'Thrust-vectoring ace turn (1.85x turn rate) + 3-way wide wing-pod cannon fan'
    },
    accent: '#FF9E44',
    nozzles: [[-3.8, -1.0, -28.5], [3.8, -1.0, -28.5]],
    build: () => wrapCached('viper', buildViperGeo)
  },
  {
    id: 'valkyrie',
    name: 'VALKYRIE X-09',
    role: 'APEX FLAGSHIP',
    cost: 9000,
    speed: 90, armour: 92, handling: 88, firepower: 96,
    moveSpd: 174, maxHp: 130, rollCd: 6.8, rollCharges: 2, rollDur: 0.64,
    gunRate: 0.074, gunDmg: 1.25, startMissiles: 5, builtInSpread: true,
    quirk: '2X ROLL · HEAVY ARMOUR · FULL SPLIT-FIRE + HIGH-YIELD',
    special: {
      id: 'salvo', name: 'SALVO LOCK', dur: 3.5, cd: 20, col: '#FFD666', hex: 0xFFD666,
      short: 'TWIN MISSILE SALVO · +2 RACK RELOAD',
      desc: 'Instant twin Sidewinder burst + reloads 2 missiles (longest 20s esports cooldown)'
    },
    accent: '#FFD666',
    nozzles: [[-6.7, -1.0, -30.5], [6.7, -1.0, -30.5]],
    build: () => wrapCached('valkyrie', buildValkyrieGeo)
  },
  {
    id: 'predator',
    name: 'PREDATOR',
    role: 'STEALTH ATTACK CHOPPER',
    cost: 0,
    unlockRequiresAllJets: true,
    isChopper: true,
    noBombs: true,
    wideCone: true,
    boostMult: 1.24,
    stealthDur: 8.0,
    stealthCd: 60.0,
    speed: 96, armour: 88, handling: 98, firepower: 96,
    moveSpd: 182, maxHp: 125, rollCd: 6.0, rollCharges: 2, rollDur: 0.60,
    gunRate: 0.074, gunDmg: 1.15, startMissiles: 24, builtInSpread: true,
    quirk: 'HOVER · 24 WING MISSILES (NO BOMBS) · WIDE GATLING · STEALTH CHOPPER',
    special: {
      id: 'stealth', name: 'OPTICAL STEALTH', dur: 7.0, cd: 18, col: '#C46BFF', hex: 0xC46BFF,
      short: 'INVISIBLE CLOAK · -45% DMG · +20% ATK',
      desc: 'Translucent holographic cloak, off-radar, 45% damage reduction & +20% ambush strike'
    },
    accent: '#C46BFF',
    nozzles: [[-7.4, 0.4, -15.5], [7.4, 0.4, -15.5]],
    build: () => buildPredator()
  },
  {
    id: 'harpy',
    name: 'HARPY VT-88',
    role: 'TILTROTOR GUNSHIP',
    cost: 3800,
    isChopper: true,
    speed: 74, armour: 94, handling: 82, firepower: 90,
    moveSpd: 146, maxHp: 132, rollCd: 8.2, rollCharges: 1, rollDur: 0.56,
    gunRate: 0.088, gunDmg: 1.25, startMissiles: 6, builtInSpread: false,
    quirk: 'TWIN TILTROTORS · HEAVY ARMOR · ANTI-MISSILE FLAK BRAWLER',
    special: {
      id: 'flak', name: 'FLAK PULSE', dur: 4.5, cd: 15, col: '#F4A261', hex: 0xF4A261,
      short: '360° MISSILE CLEAR · +55 SHD · SHRAPNEL',
      desc: 'Shreds all nearby enemy missiles/shots, blasts close rivals with flak & grants +35 Shield'
    },
    accent: '#F4A261',
    nozzles: [[-22.5, 2.2, -9.5], [22.5, 2.2, -9.5]],
    build: () => buildHarpy()
  },
  {
    id: 'nightstar',
    name: 'NIGHTSTAR SR-X',
    role: 'HYPERSONIC DART',
    cost: 6800,
    speed: 98, armour: 66, handling: 92, firepower: 84,
    moveSpd: 188, maxHp: 94, rollCd: 5.6, rollCharges: 2, rollDur: 0.62,
    gunRate: 0.072, gunDmg: 1.05, startMissiles: 4, builtInSpread: false,
    quirk: 'FASTEST AIRFRAME · 2X ROLL · HYPERSONIC SCRAMJET DART',
    special: {
      id: 'emp', name: 'EMP DISRUPTOR', dur: 5.0, cd: 16, col: '#3CF28C', hex: 0x3CF28C,
      short: '540U EMP BLAST · BREAK LOCKS · +30% SPD',
      desc: 'Emits a wide EMP wave that breaks locks, shocks nearby rivals & surges scramjets'
    },
    accent: '#3CF28C',
    nozzles: [[-11.2, -1.0, -30.0], [11.2, -1.0, -30.0]],
    build: () => wrapCached('nightstar', buildNightstarGeo)
  },
  {
    id: 'wasp',
    name: 'WASP-4',
    role: 'SCOUT CHOPPER',
    cost: 4600,
    isChopper: true,
    noBombs: true,
    speed: 86, armour: 70, handling: 98, firepower: 82,
    moveSpd: 168, maxHp: 98, rollCd: 5.5, rollCharges: 2, rollDur: 0.56,
    gunRate: 0.076, gunDmg: 1.0, startMissiles: 12, builtInSpread: false,
    quirk: 'ULTRA-AGILE CHOPPER · 12 SEEKER ROCKETS · RAPID TURN',
    special: {
      id: 'swarm', name: 'SEEKER SWARM', dur: 3.5, cd: 15, col: '#FF5277', hex: 0xFF5277,
      short: '4X MICRO-SEEKER VOLLEY · +2 ROCKETS',
      desc: 'Launches 4 curving micro-seeker darts at nearby targets + reloads 2 missiles'
    },
    accent: '#FF5277',
    nozzles: [[-3.8, 1.8, -13.0], [3.8, 1.8, -13.0]],
    build: () => buildWasp()
  },
  {
    id: 'gunship',
    name: 'JACKAL-38',
    role: 'HEAVY GUNSHIP · SIEGE AIRFRAME',
    cost: 5200,
    heavy: true, noBoost: true, noBombs: true, stallRoll: true, sideGuns: true, flareMult: 2,
    speed: 34, armour: 94, handling: 52, firepower: 80,
    moveSpd: 108, maxHp: 260, rollCd: 9.0, rollCharges: 1, rollDur: 1.7,
    gunRate: 0.13, gunDmg: 1.15, startMissiles: 12,
    quirk: 'NO BOOST · FORE+SIDE TURRETS · 2X FLARES · [Q] STALL DIVE',
    special: {
      id: 'flak', name: 'FLAK BARRAGE', dur: 5.0, cd: 16, col: '#F4A261', hex: 0xF4A261,
      short: '360° MISSILE CLEAR · +55 SHD · SHRAPNEL',
      desc: 'Detonates a defensive flak ring shredding nearby missiles & rockets + grants shield.'
    },
    accent: '#C83B28',
    nozzles: [[-17.0, 0.0, -31.8], [17.0, 0.0, -31.8]],
    build: () => bossBuild('enemy_gunship')
  },
  {
    id: 'overlord',
    name: 'CITADEL OVERLORD',
    role: 'FLAGSHIP AIRFORTRESS',
    cost: 9800,
    heavy: true, noBoost: true, noBombs: true, stallRoll: true, sideGuns: true, flareMult: 2,
    speed: 24, armour: 100, handling: 44, firepower: 90,
    moveSpd: 98, maxHp: 460, rollCd: 11.0, rollCharges: 1, rollDur: 2.0,
    gunRate: 0.15, gunDmg: 1.35, startMissiles: 12,
    quirk: 'FLAGSHIP HULL · QUAD ENGINES · FORE+SIDE TURRETS · [Q] STALL DIVE',
    special: {
      id: 'salvo', name: 'CITADEL SALVO', dur: 4.0, cd: 18, col: '#E0574C', hex: 0xE0574C,
      short: 'TWIN SEEKER SALVO · +2 RACK RELOAD',
      desc: 'Unleashes an instant flagship seeker volley + reloads 2 Sidewinders.'
    },
    accent: '#E0574C',
    nozzles: [[-8.2, -0.4, -31.8], [8.2, -0.4, -31.8], [-20.5, 0.0, -26.5], [20.5, 0.0, -26.5]],
    build: () => bossBuild('enemy_overlord')
  }
];

export const REQUIRED_JET_IDS = ['kestrel', 'falcon', 'warthog', 'spectre', 'viper', 'valkyrie'];

export function isPredatorUnlocked(store){
  const jets = (store && store.unlocks && Array.isArray(store.unlocks.jets)) ? store.unlocks.jets : [];
  return REQUIRED_JET_IDS.every(id => jets.includes(id));
}

export function getPlane(id){
  return PLANES.find(p => p.id === id) || PLANES[0];
}

/* =========================================================================
   7 — PREDATOR: Supersonic Stealth Attack Chopper (gloss obsidian / pearl white)
   Animated 4-blade main rotor, animated tail rotor, twin turbojet booster pods,
   stub attack wings with twin 12-tube missile pods (24 total), under-belly
   wide-cone rotating Gatling turret.
   ========================================================================= */
function buildPredatorHullGeo(){
  // 0:obsidian black, 1:dark gunmetal, 2:deep matte charcoal, 3:pearl white belly,
  // 4:silver belly trim, 5:canopy cobalt-teal, 6:canopy glint, 7:crimson stripe/sensor,
  // 8:turbo orange, 9:amber core, 10:cyan plasma, 11:titanium steel
  const v = new VoxelAirframe([
    [40,46,58],    [64,72,88],    [24,28,36],    [232,238,246],
    [176,188,204], [36,134,208],  [164,236,255], [232,56,52],
    [255,148,48],  [252,216,104], [92,232,255],  [124,136,154]
  ], 0.94, { ox: 36, oy: 20, oz: 46 });

  // Sleek shark-like supersonic fuselage (obsidian top, pearl-white lower belly!)
  // Tail boom terminates cleanly at z=-28 where the ducted Fenestron shroud begins.
  const PROF = [
    [ 32, 0.5, 0.4, -1.8], [ 27, 1.8, 1.3, -1.4], [ 21, 3.2, 2.3, -0.8],
    [ 14, 4.4, 3.4,  0.0], [  6, 5.2, 4.2,  0.5], [ -2, 5.4, 4.5,  0.6],
    [-10, 4.8, 4.0,  0.5], [-16, 3.4, 2.9,  0.6], [-22, 2.1, 2.0,  0.9],
    [-28, 1.6, 1.9,  1.4]
  ];
  v.loftFuselage(PROF, { top: 0, mid: 1, belly: 3, exp: 2.6 });

  // Crisp pearl-white high-contrast stealth belly band wrapping lower half of fuselage
  for (let z = -28; z <= 30; z++){
    const p = v.sampleProf(PROF, z);
    const rw = p[1], rh = p[2], cy = p[3];
    if (rw < 0.4) continue;
    const minY = Math.floor(cy - rh - 0.5);
    const splitY = Math.round(cy - rh * 0.10);
    for (let y = minY; y <= splitY; y++){
      for (let x = -Math.ceil(rw); x <= Math.ceil(rw); x++){
        const ny = (y - cy) / Math.max(0.5, rh);
        const nx = Math.abs(x) / Math.max(0.5, rw);
        if (Math.pow(nx, 2.6) + Math.pow(Math.abs(ny), 2.6) <= 1.02){
          v.put(x, y, z, y === splitY ? 4 : 3);
        }
      }
    }
  }

  // Pointed needle sensor nose + crimson FLIR optical eye
  v.radome(PROF, 26, 32, 2, 7);
  v.put(0, -3, 25, 2); v.put(0, -3, 26, 7); v.sym(1, -3, 25, 2);

  // Tandem sloped twin-seat armored bubble canopy (sweeps forward into sleek nose)
  v.canopy(PROF, 4, 23, 3.3, 2.8, 5, 6, 2, 0.25);

  // Dorsal streamlined engine cowling & main rotor mast turret housing
  for (let z = -12; z <= 6; z++){
    const w = z > 2 ? 2 : (z < -8 ? 2 : 3);
    for (let x = -w; x <= w; x++){
      v.put(x, 5, z, Math.abs(x) === w ? 1 : 0);
      if (z >= -8 && z <= 3 && Math.abs(x) <= 2) v.put(x, 6, z, 0);
    }
  }
  // Cylindrical rotor mast collar
  for (let y = 6; y <= 10; y++){
    v.sym(0, y, 0, 11); v.sym(1, y, 0, 2); v.sym(0, y, 1, 2); v.sym(0, y, -1, 2);
  }

  // Twin oversized streamlined supersonic side turbojet booster nacelles (obsidian top / pearl belly!)
  for (const side of [-1, 1]){
    const cx = side * 7.4;
    for (let z = -15; z <= 7; z++){
      const t = (z + 15) / 22;
      const r = z > 4 ? 2.2 - (z - 4) * 0.35 : (z < -12 ? 2.6 - (-12 - z) * 0.2 : 3.0);
      for (let dy = -3; dy <= 3; dy++){
        for (let dx = -3; dx <= 3; dx++){
          const d = Math.hypot(dx, dy);
          if (d > r) continue;
          const vx = Math.round(cx + dx), vy = Math.round(0.4 + dy);
          let col = vy >= 0 ? (d > r - 0.9 ? 1 : 0) : (vy === -1 ? 4 : 3);
          if (z === 7 && d < r - 0.7) col = 2; // dark turbine air intake
          if (z === -15){
            col = d < 1.2 ? 9 : (d < 2.0 ? 10 : 2); // cyan-amber supersonic afterburner nozzle!
          } else if (z === -14 && d < 1.7){
            col = 8;
          }
          v.put(vx, vy, z, col);
        }
      }
    }
    // Turbojet intake dorsal scoop rim
    v.put(Math.round(cx), 3, 5, 7);
    v.put(Math.round(cx), 3, 4, 1);
  }

  // Angular stub attack wings sweeping out from turbojet pods
  for (let wx = 9; wx <= 21; wx++){
    const t = (wx - 9) / 12;
    const le = 3 - t * 6;
    const te = -8 - t * 3;
    const wy = -1 - Math.round(t * 1.4);
    for (let wz = Math.round(te); wz <= Math.round(le); wz++){
      let c = wz >= le - 1 ? 1 : 0;
      if (wx >= 19 && wx <= 21) c = 7; // crimson wingtip tactical flash
      v.sym(wx, wy, wz, c);
      v.sym(wx, wy - 1, wz, 3); // pearl-white underside
    }
  }

  // Twin heavy 12-tube wing-mounted missile pods (12 missiles per side = 24 total!)
  for (const px of [15, 19]){
    for (let z = -9; z <= 3; z++){
      for (let dy = -4; dy <= -2; dy++){
        for (let dx = -1; dx <= 1; dx++){
          let c = (z === 3) ? ((dx === 0 || dy === -3) ? 7 : 11) : (z === -9 ? 2 : (dy === -4 ? 4 : 1));
          v.sym(px + dx, dy, z, c);
        }
      }
    }
  }

  // Retracted sleek ventral skid/gear strakes
  for (let z = -4; z <= 10; z++){
    v.sym(4, -5, z, 2);
  }

  // Forward-mounted stealth horizontal tailplane stabilizers (well clear of the ducted tail rotor!)
  for (let sx = 2; sx <= 10; sx++){
    const sle = -18 - sx * 0.32;
    const ste = -24 - sx * 0.14;
    for (let sz = Math.round(ste); sz <= Math.round(sle); sz++){
      v.sym(sx, 2, sz, sx >= 9 ? 7 : (sz >= sle - 1 ? 1 : 0));
      v.sym(sx, 1, sz, 3);
    }
  }
  // Vertical endplate winglets on stabilizer tips (clean shrouded-tail gunship profile)
  for (let wy = 0; wy <= 4; wy++){
    for (let wz = -25; wz <= -21; wz++){
      v.sym(10, wy, wz, wy === 4 ? 7 : (wy <= 1 ? 3 : 0));
    }
  }

  // Ducted Fenestron Shrouded Tail Fin (hollow circular duct centered at y=3.2, z=-33.0)
  const ductY = 3.2, ductZ = -33.0, rIn = 4.6, rOut = 6.7;
  // 1) Armored circular Fenestron shroud housing (3 voxels thick, completely hollow inside rIn!)
  for (let ty = -4; ty <= 11; ty++){
    for (let tz = -41; tz <= -25; tz++){
      const d = Math.hypot(ty - ductY, tz - ductZ);
      if (d < rIn || d > rOut) continue;
      const isInnerRim = d < rIn + 0.9;
      const col = isInnerRim ? 2 : (ty <= 0 ? (ty === 0 ? 4 : 3) : (tz > ductZ + 3 ? 1 : 0));
      v.put(0, ty, tz, col);
      v.sym(1, ty, tz, isInnerRim ? 11 : col);
    }
  }
  // 2) Swept upper vertical stealth tail fin rising cleanly above the shroud
  for (let ty = 8; ty <= 16; ty++){
    const k = ty - 8;
    const tle = -28 - k * 0.55;
    const tte = -38 - k * 0.35;
    for (let tz = Math.round(tte); tz <= Math.round(tle); tz++){
      if (Math.hypot(ty - ductY, tz - ductZ) < rIn) continue;
      const c = ty >= 15 ? 7 : (tz >= tle - 1 ? 1 : 0);
      v.put(0, ty, tz, c);
      if (ty <= 11) v.sym(1, ty, tz, tz >= tle - 1 ? 1 : 2);
    }
  }
  // 3) Lower ventral tail bumper skeg (pearl-white + crimson tip, completely below duct)
  for (let ty = -6; ty <= -3; ty++){
    const vle = -30 - (-3 - ty) * 0.4;
    const vte = -37 - (-3 - ty) * 0.25;
    for (let tz = Math.round(vte); tz <= Math.round(vle); tz++){
      v.put(0, ty, tz, ty === -6 ? 7 : 3);
    }
  }

  v.panelPass([0, 1], 1, 2);
  return v.toGeometry();
}

function buildPredatorMainRotorGeo(){
  // 0:carbon black, 1:gunmetal hub, 2:titanium mast, 3:amber blade tip, 4:crimson warning stripe
  const v = new VoxelAirframe([
    [28,32,40], [66,74,88], [136,148,164], [255,196,68], [230,58,52]
  ], 0.94, { ox: 34, oy: 6, oz: 34 });
  // Sculpted rotor hub dome
  for (let y = 0; y <= 2; y++){
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++){
      if (Math.hypot(x, z) <= (y === 2 ? 1.5 : 2.3)) v.put(x, y, z, y === 2 ? 2 : 1);
    }
  }
  // 4 swept aerodynamic black-carbon rotor blades (diameter ~54u, clean clearance from tail fin!)
  for (let r = 2; r <= 27; r++){
    const c = r >= 25 ? 3 : (r >= 23 ? 4 : (r < 6 ? 1 : 0));
    // +X, -X, +Z, -Z blades with leading-edge thickness
    v.put( r, 1,  0, c); v.put( r, 1,  1, 0);
    v.put(-r, 1,  0, c); v.put(-r, 1, -1, 0);
    v.put( 0, 1,  r, c); v.put(-1, 1,  r, 0);
    v.put( 0, 1, -r, c); v.put( 1, 1, -r, 0);
  }
  return v.toGeometry();
}

function buildPredatorTailRotorGeo(){
  // Shrouded 8-blade Fenestron ducted fan rotor (radius 4.1 -> spins cleanly inside 4.6 duct!)
  // 0:carbon blade, 1:titanium hub, 2:amber blade tip, 3:crimson hub ring, 4:silver fairing
  const v = new VoxelAirframe([
    [34,40,50], [148,162,178], [255,196,68], [230,58,52], [202,214,228]
  ], 0.94, { ox: 4, oy: 7, oz: 7 });
  // Central streamlined Fenestron rotor hub fairing (visible from both port and starboard!)
  for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++){
    if (Math.abs(dy) + Math.abs(dz) <= 1){
      v.put( 0, dy, dz, 1);
      v.put(-1, dy, dz, dy === 0 && dz === 0 ? 4 : 3);
      v.put( 1, dy, dz, dy === 0 && dz === 0 ? 4 : 3);
    }
  }
  // 8 radial fan blades (cardinal + diagonal) inside the duct
  for (let r = 2; r <= 4; r++){
    const c = r === 4 ? 2 : 0;
    v.put(0,  r,  0, c); v.put(0, -r,  0, c);
    v.put(0,  0,  r, c); v.put(0,  0, -r, c);
  }
  for (let d = 2; d <= 3; d++){
    const c = d === 3 ? 2 : 0;
    v.put(0,  d,  d, c); v.put(0, -d,  d, c);
    v.put(0,  d, -d, c); v.put(0, -d, -d, c);
  }
  return v.toGeometry();
}

function buildPredatorChinGunGeo(){
  // Single center belly rotating Gatling turret (titanium barrels + dark housing + amber muzzle ring)
  const v = new VoxelAirframe([
    [34,38,48], [136,150,168], [86,98,114], [255,179,71]
  ], 0.94, { ox: 6, oy: 6, oz: 12 });
  // Turret gimbal housing
  for (let z = -3; z <= 2; z++) for (let x = -2; x <= 2; x++) for (let y = -1; y <= 1; y++){
    v.put(x, y, z, y === 1 ? 2 : 0);
  }
  // Multi-barrel rotary Gatling cluster extending forward
  for (let z = 3; z <= 10; z++){
    const c = z === 10 ? 3 : (z === 7 ? 2 : 1);
    v.put( 0,  0, z, c);
    v.put(-1, -1, z, z === 10 ? 2 : 1);
    v.put( 1, -1, z, z === 10 ? 2 : 1);
    v.put( 0,  1, z, z === 10 ? 2 : 1);
  }
  return v.toGeometry();
}

function buildPredator(){
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
  const fallbackHull = new THREE.Mesh(getCachedVoxelGeo('plane_predator_hull', buildPredatorHullGeo), mat);

  // Animated main rotor group + translucent blur disc (clear of swept tail fin!)
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 10.6, 0);
  const mrMesh = new THREE.Mesh(
    getCachedVoxelGeo('plane_predator_mrotor', buildPredatorMainRotorGeo),
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })
  );
  mainRotor.add(mrMesh);
  const blurDisc = new THREE.Mesh(
    new THREE.RingGeometry(6.0, 26.0, 28),
    new THREE.MeshBasicMaterial({ color: 0x16222E, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
  );
  blurDisc.rotation.x = -Math.PI / 2;
  blurDisc.position.y = 1.1;
  blurDisc.userData.isRotorBlur = true;
  mainRotor.add(blurDisc);
  const tipRing = new THREE.Mesh(
    new THREE.RingGeometry(24.6, 26.0, 28),
    new THREE.MeshBasicMaterial({ color: 0xFFB347, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  tipRing.rotation.x = -Math.PI / 2;
  tipRing.position.y = 1.15;
  tipRing.userData.isRotorBlur = true;
  mainRotor.add(tipRing);

  // Animated ducted Fenestron shrouded tail rotor (centered inside the hollow tail duct!)
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0, 3.2 * 0.94, -33.0 * 0.94);
  const trMesh = new THREE.Mesh(
    getCachedVoxelGeo('plane_predator_trotor', buildPredatorTailRotorGeo),
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })
  );
  tailRotor.add(trMesh);
  const tBlur = new THREE.Mesh(
    new THREE.RingGeometry(1.4, 4.1, 20),
    new THREE.MeshBasicMaterial({ color: 0x63E0FF, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
  );
  tBlur.rotation.y = Math.PI / 2;
  tBlur.userData.isRotorBlur = true;
  tailRotor.add(tBlur);

  // Animated under-belly center rotating Gatling gun
  const chinGun = new THREE.Group();
  chinGun.position.set(0, -4.6, 17.5);
  const cgMesh = new THREE.Mesh(
    getCachedVoxelGeo('plane_predator_chingun', buildPredatorChinGunGeo),
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })
  );
  chinGun.add(cgMesh);

  const bank = new THREE.Group();
  const mounted = mountUpgradedAirframe('predator', bank, fallbackHull, { fog: true, outlinePx: 1.05 });
  bank.add(mainRotor);
  bank.add(tailRotor);
  bank.add(chinGun);

  const group = new THREE.Group();
  group.add(bank);
  applyArcadeCelMaterial(group, { fog: true });
  attachHullOutline(group, { px: 1.05 });
  group.userData.isChopper = true;
  group.userData.mainRotor = mainRotor;
  group.userData.tailRotor = tailRotor;
  group.userData.chinGun = chinGun;
  return { group, bank, mesh: mounted.mesh, mainRotor, tailRotor, chinGun };
}

/* Shared animation helper for PREDATOR / WASP-4 / HARPY twin-tiltrotor craft in any scene */
export function animateRotorcraft(root, dt, opts){
  if (!root || !root.userData || !root.userData.isChopper) return;
  const o = opts || {};
  const rpm = o.rpm != null ? o.rpm : 1.0;
  if (root.userData.mainRotor) root.userData.mainRotor.rotation.y += dt * 26 * rpm;
  if (root.userData.tailRotor) root.userData.tailRotor.rotation.x += dt * 44 * rpm;
  if (root.userData.leftRotor) root.userData.leftRotor.rotation.y += dt * 28 * rpm;
  if (root.userData.rightRotor) root.userData.rightRotor.rotation.y -= dt * 28 * rpm;
  if (root.userData.chinGun){
    const targetYaw = o.gunYaw != null ? o.gunYaw : 0;
    root.userData.chinGun.rotation.y += (targetYaw - root.userData.chinGun.rotation.y) * Math.min(1, dt * 14);
    if (o.firing && root.userData.chinGun.children[0]){
      root.userData.chinGun.children[0].rotation.z += dt * 36;
    }
  }
}

/* Shared translucent holographic cloak visual for PREDATOR [R] Stealth ability */
export function setStealthVisual(root, active, t){
  if (!root || typeof root.traverse !== 'function') return;
  const pulse = active ? (0.30 + 0.08 * Math.sin((t || 0) * 10)) : 1.0;
  root.traverse(o => {
    if (!o.isMesh || !o.material || o.userData.isRotorBlur || o.userData.isAfterburner) return;
    if (o.userData.isOutline){
      o.visible = !active;
      return;
    }
    if (o.material.blending === THREE.AdditiveBlending) return; // keep engine flames bright!
    const m = o.material;
    if (active){
      if (!m.transparent){ m.transparent = true; m.needsUpdate = true; }
      m.opacity = pulse;
      if (m.emissive){
        m.emissive.setHex(0x6C42D8);
        m.emissiveIntensity = 0.28 + 0.14 * Math.sin((t || 0) * 8);
      }
    } else if (m.opacity < 0.99 || (m.emissive && m.emissiveIntensity > 0.01 && m.emissive.getHex() === 0x6C42D8)){
      m.opacity = 1.0;
      m.transparent = false;
      m.needsUpdate = true;
      if (m.emissive){
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  });
}

/* Studio-grade 3D Hangar turntable displaying any of the 10 pixel-art aircraft */
export function createHangarTurntable(canvas){
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  } catch (_) { return null; }
  const W = 360, H = 225;                 // minimum fallback render size
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080E16);

  const camera = new THREE.PerspectiveCamera(32, W / H, 1, 500);
  camera.position.set(0, 30, 82);
  camera.lookAt(0, 1, 0);

  /* HD: size the hangar turntable to the real on-screen box (up to 2x DPR)
     instead of a fixed 360x225 buffer, so the showcase jet stays razor sharp. */
  function fitTurntable(){
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(W, Math.round(r.width * dpr));
    const h = Math.max(H, Math.round(r.height * dpr));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  fitTurntable();
  if (window.ResizeObserver){
    const turntableRo = new ResizeObserver(fitTurntable);
    turntableRo.observe(canvas);
  } else {
    window.addEventListener('resize', fitTurntable);
  }

  // Studio 3-point aviation lighting tuned for 3-step Arcade Cel contrast
  scene.add(new THREE.HemisphereLight(0xDCEEFF, 0x1E2A3A, 1.45));
  const key = new THREE.DirectionalLight(0xFFF6E4, 2.35);
  key.position.set(55, 88, 65);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x63E0FF, 1.45);
  rim.position.set(-65, 35, -55);
  scene.add(rim);
  const warmFill = new THREE.DirectionalLight(0xFFB347, 0.55);
  warmFill.position.set(-30, -18, 50);
  scene.add(warmFill);

  // Detailed radar hangar deck turntable pedestal
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(35, 38, 2.4, 32),
    new THREE.MeshStandardMaterial({ color: 0x101924, roughness: 0.82, metalness: 0.28 })
  );
  deck.position.y = -11.5;
  scene.add(deck);

  const ringMat = new THREE.MeshBasicMaterial({ color: 0xFFB347, side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(33.2, 34.8, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -10.2;
  scene.add(ring);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(21.5, 22.2, 32),
    new THREE.MeshBasicMaterial({ color: 0x2A3D52, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = -10.2;
  scene.add(innerRing);

  const holder = new THREE.Group();
  scene.add(holder);

  let currentId = null;
  let yaw = 0.68, drag = false, lastX = 0, raf = 0, running = false, t = 0;

  let activeBuilt = null;
  let activeFlames = [];
  function setPlane(id){
    if (id === currentId) return;
    currentId = id;
    activeFlames = [];
    while (holder.children.length){
      const old = holder.children[0];
      old.traverse(o => {
        if (o.isMesh && o.material && !o.userData.isRotorBlur && typeof o.material.dispose === 'function'){
          o.material.dispose();
        }
      });
      holder.remove(old);
    }
    const spec = getPlane(id);
    const built = spec.build();
    applyArcadeCelMaterial(built.group, { fog: false });
    attachHullOutline(built.group, { px: 1.05 });
    // Live idling supersonic Mach shock-diamond afterburners in the Hangar showcase!
    const nozzles = spec.nozzles || [[-6.5, -1.5, -28], [6.5, -1.5, -28]];
    for (const [nx, ny, nz] of nozzles){
      const pl = createMachAfterburner({ width: 6.4, length: 20.0, opacity: 0.92 });
      pl.position.set(nx, ny, nz);
      built.bank.add(pl);
      activeFlames.push(pl);
    }
    built.group.scale.setScalar(spec.heavy ? 0.80 : (spec.isChopper ? 0.88 : 0.94));
    holder.add(built.group);
    activeBuilt = built.group;
    ringMat.color.set(spec.accent || '#FFB347');
  }

  canvas.addEventListener('pointerdown', e => { drag = true; lastX = e.clientX; });
  window.addEventListener('pointerup', () => { drag = false; });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    yaw += (e.clientX - lastX) * 0.015;
    lastX = e.clientX;
  });

  function loop(){
    if (!running) return;
    t += 0.016;
    if (!drag) yaw += 0.011;
    holder.rotation.y = yaw;
    holder.position.y = Math.sin(t * 2.0) * 1.2;
    holder.rotation.z = Math.sin(t * 1.35) * 0.055;
    for (let i = 0; i < activeFlames.length; i++){
      updateMachAfterburner(activeFlames[i], t + i * 0.37, 0.92 + Math.sin(t * 11 + i) * 0.08, 0.65, 0.92);
    }
    if (activeBuilt && activeBuilt.userData && activeBuilt.userData.isChopper){
      animateRotorcraft(activeBuilt, 0.016, { rpm: 0.72, gunYaw: Math.sin(t * 1.6) * 0.42, firing: false });
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  }

  setPlane('kestrel');
  return {
    setPlane,
    start(){ if (running) return; running = true; fitTurntable(); loop(); },
    stop(){ running = false; cancelAnimationFrame(raf); }
  };
}

/* Studio-lit transparent 3D hero snapshot of any aircraft/chopper for Shareable Trophy Cards! */
const SNAP_CACHE = new Map();
onAircraftModelsReady(() => SNAP_CACHE.clear());

export function renderPlaneSnapshot(planeId){
  const spec = getPlane(planeId);
  if (SNAP_CACHE.has(spec.id)) return SNAP_CACHE.get(spec.id);
  const W = 520, H = 380;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: true, preserveDrawingBuffer: true });
  } catch (_) { return null; }
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 1, 500);
  camera.position.set(0, 31, 90);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0xE2F2FF, 0x1E2A3A, 1.50));
  const key = new THREE.DirectionalLight(0xFFF6E4, 2.55);
  key.position.set(55, 92, 70);
  scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(spec.accent || '#63E0FF'), 1.75);
  rim.position.set(-70, 38, -50);
  scene.add(rim);
  const warm = new THREE.DirectionalLight(0xFFB347, 0.70);
  warm.position.set(-24, -20, 52);
  scene.add(warm);

  const built = spec.build();
  applyArcadeCelMaterial(built.group, { fog: false });
  attachHullOutline(built.group, { px: 1.35 });
  const nozzles = spec.nozzles || [[-6.5, -1.5, -28], [6.5, -1.5, -28]];
  for (const [nx, ny, nz] of nozzles){
    const pl = createMachAfterburner({ width: 6.8, length: 22.0, opacity: 0.96 });
    pl.position.set(nx, ny, nz);
    updateMachAfterburner(pl, 1.25, 1.0, 0.85, 0.96);
    built.bank.add(pl);
  }
  built.group.scale.setScalar(spec.heavy ? 0.86 : (spec.isChopper ? 0.94 : 1.02));
  built.group.rotation.y = 0.62;
  built.group.rotation.z = -0.10;
  built.group.rotation.x = 0.05;
  scene.add(built.group);

  renderer.render(scene, camera);
  const snap = document.createElement('canvas');
  snap.width = W; snap.height = H;
  snap.getContext('2d').drawImage(cv, 0, 0);
  renderer.dispose();
  if (typeof renderer.forceContextLoss === 'function'){ try { renderer.forceContextLoss(); } catch (_) {} }
  SNAP_CACHE.set(spec.id, snap);
  return snap;
}
