/* Six studio-grade fine-voxel player fighter airframes for GLITCHWING.
   KESTREL PX-01 uses the signature voxel airframe (jetmesh.js); the other five are
   sculpted at matching 1-unit fine voxel resolution (~56x22x70 grid) with smooth
   superellipse lofted fuselages, tapered airfoils, recessed intakes, multi-voxel
   framed bubble canopies with glass glints, underwing ordnance, canted stabilizers,
   glowing multi-ring exhaust nozzles, panel-seam breakup, and baked 26-neighbor
   ambient occlusion + 5-step directional shading ramps. */

import * as THREE from '../vendor/three.module.js';
import { createJetMesh } from './jetmesh.js?v=20261206w';
import { VoxelAirframe, getCachedVoxelGeo } from './voxel.js?v=20261206w';

function wrapCached(id, builderFn){
  const mesh = new THREE.Mesh(
    getCachedVoxelGeo('plane_' + id, builderFn),
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })
  );
  const group = new THREE.Group();
  const bank = new THREE.Group();
  bank.add(mesh);
  group.add(bank);
  return { group, bank, mesh };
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
    accent: '#FFD666',
    nozzles: [[-6.7, -1.0, -30.5], [6.7, -1.0, -30.5]],
    build: () => wrapCached('valkyrie', buildValkyrieGeo)
  }
];

export function getPlane(id){
  return PLANES.find(p => p.id === id) || PLANES[0];
}

/* Studio-grade 3D Hangar turntable displaying any of the 6 fine-voxel aircraft */
export function createHangarTurntable(canvas){
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  } catch (_) { return null; }
  const W = 360, H = 225;
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080E16);

  const camera = new THREE.PerspectiveCamera(32, W / H, 1, 500);
  camera.position.set(0, 30, 82);
  camera.lookAt(0, 1, 0);

  // Studio 3-point aviation lighting + warm bounce
  scene.add(new THREE.HemisphereLight(0xDCEEFF, 0x1E2A3A, 1.55));
  const key = new THREE.DirectionalLight(0xFFF4DC, 2.55);
  key.position.set(55, 88, 65);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x63E0FF, 1.7);
  rim.position.set(-65, 35, -55);
  scene.add(rim);
  const warmFill = new THREE.DirectionalLight(0xFFB347, 0.75);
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

  function relight(root){
    root.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      // Preserve baked voxel AO/shading while adding subtle specular sheen on the turntable
      o.material = new THREE.MeshStandardMaterial({
        color: m && m.color ? m.color.clone() : new THREE.Color(0xffffff),
        vertexColors: !!(m && m.vertexColors),
        roughness: 0.68, metalness: 0.14, side: THREE.DoubleSide
      });
    });
  }

  function setPlane(id){
    if (id === currentId) return;
    currentId = id;
    while (holder.children.length) holder.remove(holder.children[0]);
    const spec = getPlane(id);
    const built = spec.build();
    relight(built.group);
    built.group.scale.setScalar(0.94);
    holder.add(built.group);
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
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  }

  setPlane('kestrel');
  return {
    setPlane,
    start(){ if (running) return; running = true; loop(); },
    stop(){ running = false; cancelAnimationFrame(raf); }
  };
}
