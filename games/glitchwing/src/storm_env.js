/* STORM HORIZON ENVIRONMENT & RETRO PIXEL COCKPIT ENGINE (v2.4.0)
   Provides:
   1. Procedural retro pixel-art Sky Dome with layered cumulus clouds (4 biome themes)
   2. Animated sparkling cobalt-cerulean Ocean Water with shimmering wave glints
   3. Terraced Tropical Cliff Islands (turquoise reef shelf, foaming surf, sheer rock walls, lush green canopies)
   4. High-altitude 3D pixel cloud puffs for 3rd/1st-person dogfighting depth
   5. Full retro pixel-art 1st-Person Fighter Cockpit Dashboard (curved canopy arch, live rotating
      attitude indicator ball, CRT radar MFD, airframe hull MFD, analog dials, holographic green HUD) */

import * as THREE from '../vendor/three.module.js';
import { drawPixelText, textWidth } from './wordmark.js?v=20261208b';

function mulberry32(seed){
  let a = seed >>> 0;
  return function(){
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKY_THEMES = {
  tropical: {
    stops: [[0.00, '#1B58B8'], [0.24, '#3480DC'], [0.44, '#6DBAF5'], [0.51, '#C4E8FF'], [0.56, '#74BAE8'], [1.00, '#1B54A2']],
    cloudHi: '#F5FAFF', cloudMid: '#CFE3F6', cloudLo: '#8CB0D4', sun: '#FFF7D6', seed: 91827
  },
  desert: {
    stops: [[0.00, '#2A6EC4'], [0.22, '#539BE0'], [0.42, '#99CCF0'], [0.50, '#F0D9B5'], [0.56, '#D9A773'], [1.00, '#B5804E']],
    cloudHi: '#FFF9EC', cloudMid: '#E6D9C6', cloudLo: '#B8A89A', sun: '#FFF2C2', seed: 71903
  },
  canyon: {
    stops: [[0.00, '#284C96'], [0.22, '#4E7EC4'], [0.41, '#B8A8C2'], [0.50, '#F0B684'], [0.56, '#C87E52'], [1.00, '#8E4E34']],
    cloudHi: '#FFF0D8', cloudMid: '#E8B898', cloudLo: '#A67872', sun: '#FFE2A8', seed: 44123
  },
  saltflat: {
    stops: [[0.00, '#1E5CC0'], [0.24, '#448EE4'], [0.43, '#94CCF6'], [0.51, '#E6F2FA'], [0.57, '#D8D2C0'], [1.00, '#B4AD9A']],
    cloudHi: '#FFFFFF', cloudMid: '#D8E6F4', cloudLo: '#9AB2CC', sun: '#FFFDF0', seed: 55219
  },
  /* Foundry dusk — Iron Anvil and the Basalt Oil Fields. Smoke, not a holiday sky. */
  basalt: {
    stops: [[0.00, '#1A2438'], [0.20, '#3A4868'], [0.40, '#8A6848'], [0.50, '#E0A060'], [0.57, '#6A5044'], [1.00, '#2A2428']],
    cloudHi: '#E8D8C4', cloudMid: '#B89878', cloudLo: '#6A584C', sun: '#FFD090', seed: 22041
  },
  /* High mesas — cooler zenith, rust horizon. Citadel Highlands. */
  highland: {
    stops: [[0.00, '#16306A'], [0.22, '#3E6CB0'], [0.42, '#C4A088'], [0.50, '#F0C090'], [0.57, '#A86848'], [1.00, '#6A4030']],
    cloudHi: '#FFF2E0', cloudMid: '#E0B898', cloudLo: '#987060', sun: '#FFE8C0', seed: 33077
  }
};

const CLOUD_DECK_TINT = {
  tropical: { hi: 0xF4FAFF, lo: 0xB8D0E8 },
  desert:   { hi: 0xF4E6D0, lo: 0xC4A888 },
  canyon:   { hi: 0xF0D0B0, lo: 0xC08060 },
  saltflat: { hi: 0xF4F7FB, lo: 0xC5D0DC },
  basalt:   { hi: 0xD8C8B4, lo: 0x8A7464 },
  highland: { hi: 0xF6E2C8, lo: 0xB88868 }
};

function paintSkyCanvas(g, W, H, themeName){
  const th = SKY_THEMES[themeName] || SKY_THEMES.desert;
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, 0, H);
  for (const [stop, col] of th.stops) grad.addColorStop(stop, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  const rng = mulberry32(th.seed || 71903);
  g.fillStyle = 'rgba(255,255,255,0.14)';
  for (let i = 0; i < 640; i++){
    const x = Math.floor(rng() * W);
    const y = Math.floor(H * 0.43 + rng() * H * 0.08);
    g.fillRect(x, y, 4 + Math.floor(rng() * 10), 2);
  }

  const sx = Math.floor(W * (themeName === 'basalt' ? 0.72 : 0.24));
  const sy = Math.floor(H * (themeName === 'highland' ? 0.22 : 0.28));
  g.fillStyle = 'rgba(255,248,210,0.16)';
  g.beginPath(); g.arc(sx, sy, 48, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,248,210,0.34)';
  g.beginPath(); g.arc(sx, sy, 24, 0, Math.PI * 2); g.fill();
  g.fillStyle = th.sun;
  g.beginPath(); g.arc(sx, sy, 12, 0, Math.PI * 2); g.fill();

  function drawCloudBank(cx, cy, w, h){
    const puffs = 6 + Math.floor(rng() * 4);
    for (let k = 0; k < puffs; k++){
      const t = puffs > 1 ? (k / (puffs - 1) - 0.5) : 0;
      const px = cx + t * w * 0.78;
      const arch = 1 - Math.abs(t) * 1.35;
      const pr = Math.max(8, Math.round(h * (0.36 + Math.max(0, arch) * 0.52)));
      const py = cy - Math.round(Math.max(0, arch) * h * 0.26);
      g.fillStyle = th.cloudLo;
      g.beginPath(); g.arc(px, py + Math.round(pr * 0.28), Math.round(pr * 0.96), 0, Math.PI * 2); g.fill();
      g.fillStyle = th.cloudMid;
      g.beginPath(); g.arc(px, py + 2, pr, 0, Math.PI * 2); g.fill();
      g.fillStyle = th.cloudHi;
      g.beginPath(); g.arc(px - 2, py - 2, Math.max(6, pr - 4), 0, Math.PI * 2); g.fill();
    }
  }

  for (let i = 0; i < 20; i++){
    const cx = (i / 20) * W + (rng() - 0.5) * 32;
    const cy = H * (0.44 + rng() * 0.04);
    drawCloudBank(cx, cy, 46 + rng() * 52, 12 + rng() * 10);
  }
  for (let i = 0; i < 16; i++){
    const cx = (i / 16) * W + (rng() - 0.5) * 44;
    const cy = H * (0.29 + rng() * 0.12);
    const cw = 68 + rng() * 88;
    const ch = 22 + rng() * 24;
    drawCloudBank(cx, cy, cw, ch);
    if (cx + cw > W) drawCloudBank(cx - W, cy, cw, ch);
    if (cx - cw < 0) drawCloudBank(cx + W, cy, cw, ch);
  }
}

/* ---------------- 1. RETRO PIXEL-ART SKY DOME + CUMULUS CLOUDS ---------------- */
export function createSkyDome(themeName, radius){
  let theme = SKY_THEMES[themeName] ? themeName : 'desert';
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  paintSkyCanvas(g, W, H, theme);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.SphereGeometry(radius || 7200, 24, 14);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -100;
  return {
    mesh,
    tex,
    theme(){ return theme; },
    setTheme(name){
      const next = SKY_THEMES[name] ? name : 'desert';
      if (next === theme) return;
      theme = next;
      paintSkyCanvas(g, W, H, theme);
      tex.needsUpdate = true;
    },
    update(dt, cx, cz){
      mesh.position.set(cx || 0, 0, cz || 0);
      mesh.rotation.y += dt * 0.0028;
    },
    dispose(){
      geo.dispose(); mat.dispose(); tex.dispose();
    }
  };
}

/* ---------------- 2. SPARKLING RETRO OCEAN WATER (storm.game style!) ---------------- */
export function createSparklingOcean(size){
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  /* Periodic crests. Bayer dither feathers each step so a tile edge is not a line. */
  const PAL = [
    [12, 42, 96], [18, 58, 122], [26, 78, 150],
    [36, 100, 172], [52, 124, 188], [78, 150, 204]
  ];
  const B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const TAU = Math.PI * 2;
  const img = g.createImageData(S, S);
  const px = img.data;
  for (let y = 0; y < S; y++){
    for (let x = 0; x < S; x++){
      const u = x / S, v = y / S;
      const crest = Math.sin(v * TAU * 4 + Math.sin(u * TAU * 2) * 0.9);
      const chop = Math.sin(u * TAU * 3 - v * TAU) * 0.2;
      const h = crest + chop;
      const scaled = Math.max(0, Math.min(4.999, (h + 1.15) * 2.15));
      const base = Math.floor(scaled);
      const frac = scaled - base;
      const dith = (B4[y & 3][x & 3] + 0.5) / 16;
      const idx = Math.max(0, Math.min(5, base + (frac > dith ? 1 : 0)));
      let r = PAL[idx][0], gc = PAL[idx][1], b = PAL[idx][2];
      if (h > 0.9 && ((x * 5 + y * 3) & 31) === 0){ r = 236; gc = 246; b = 255; }
      const o = (y * S + x) * 4;
      px[o] = r; px[o + 1] = gc; px[o + 2] = b; px[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const rep = Math.max(12, Math.round((size || 18000) / 480));
  tex.repeat.set(rep, rep);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.PlaneGeometry(size || 18000, size || 18000);
  const mat = new THREE.MeshBasicMaterial({ map: tex, fog: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;

  return {
    mesh,
    tex,
    update(dt){
      tex.offset.x = (tex.offset.x + dt * 0.022) % 1;
      tex.offset.y = (tex.offset.y + dt * 0.014) % 1;
    },
    dispose(){
      geo.dispose(); mat.dispose(); tex.dispose();
    }
  };
}

/* ---------------- 3. TERRACED TROPICAL CLIFF ISLANDS (sheer rock + jungle canopy + turquoise shoals) ---------------- */
function makePolygonPrismGeo(pts, yBot, yTop, topCol, wallCols, rng){
  // Build faceted rock cliff side walls + top cap with per-face retro lighting
  const pos = [], col = [];
  const n = pts.length;
  const cTop = new THREE.Color(topCol);

  // Top cap fan
  let cx = 0, cz = 0;
  for (const p of pts){ cx += p[0]; cz += p[1]; }
  cx /= n; cz /= n;
  for (let i = 0; i < n; i++){
    const a = pts[i], b = pts[(i + 1) % n];
    pos.push(cx, yTop, cz, b[0], yTop, b[1], a[0], yTop, a[1]);
    const shade = 0.94 + (rng() - 0.5) * 0.10;
    for (let k = 0; k < 3; k++) col.push(cTop.r * shade, cTop.g * shade, cTop.b * shade);
  }
  // Vertical terraced cliff walls with rock strata + directional sun shading
  for (let i = 0; i < n; i++){
    const a = pts[i], b = pts[(i + 1) % n];
    const ex = b[0] - a[0], ez = b[1] - a[1];
    const el = Math.hypot(ex, ez) || 1;
    const nx = ez / el, nz = -ex / el;
    const sunDot = Math.max(0, nx * 0.65 + nz * 0.55);
    const baseShade = 0.62 + sunDot * 0.42;
    const wCol = new THREE.Color(wallCols[i % wallCols.length]);
    const r = Math.min(1, wCol.r * baseShade);
    const g2 = Math.min(1, wCol.g * baseShade);
    const bl = Math.min(1, wCol.b * baseShade);
    // Two triangles per cliff face (slight batter: bottom wider than top)
    const ax0 = a[0] * 1.07, az0 = a[1] * 1.07;
    const bx0 = b[0] * 1.07, bz0 = b[1] * 1.07;
    pos.push(
      ax0, yBot, az0,  bx0, yBot, bz0,  b[0], yTop, b[1],
      ax0, yBot, az0,  b[0], yTop, b[1], a[0], yTop, a[1]
    );
    for (let k = 0; k < 6; k++){
      const vShade = (k === 2 || k === 4 || k === 5) ? 1.06 : 0.84;
      col.push(Math.min(1, r * vShade), Math.min(1, g2 * vShade), Math.min(1, bl * vShade));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildTropicalIsland(radius, height, seed){
  const rng = mulberry32(seed || 1337);
  const g = new THREE.Group();
  const r = Math.max(85, radius || 240);
  const h = Math.max(48, height || 115);

  // Irregular organic island silhouette (14 vertices)
  const verts = 14;
  const pts = [];
  const stretchX = 0.85 + rng() * 0.38;
  const stretchZ = 0.85 + rng() * 0.38;
  const rotOff = rng() * Math.PI * 2;
  for (let i = 0; i < verts; i++){
    const a = (i / verts) * Math.PI * 2 + rotOff;
    const wobble = 0.78 + 0.28 * Math.sin(a * 3 + seed) + 0.14 * Math.cos(a * 5 - seed * 0.5) + (rng() - 0.5) * 0.10;
    pts.push([Math.cos(a) * r * wobble * stretchX, Math.sin(a) * r * wobble * stretchZ]);
  }

  // 1. Turquoise shallow-water coral shelf
  const reefPts = pts.map(p => [p[0] * 1.36, p[1] * 1.36]);
  const reefShape = new THREE.Shape(reefPts.map(p => new THREE.Vector2(p[0], -p[1])));
  const reefMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(reefShape),
    new THREE.MeshBasicMaterial({ color: 0x38C6D8, transparent: true, opacity: 0.52, fog: true, depthWrite: false })
  );
  reefMesh.rotation.x = -Math.PI / 2;
  reefMesh.position.y = 0.9;
  g.add(reefMesh);

  // 2. Foaming white surf ring
  const foamPts = pts.map(p => [p[0] * 1.16, p[1] * 1.16]);
  const foamShape = new THREE.Shape(foamPts.map(p => new THREE.Vector2(p[0], -p[1])));
  const foamMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(foamShape),
    new THREE.MeshBasicMaterial({ color: 0xE6F8FF, transparent: true, opacity: 0.78, fog: true, depthWrite: false })
  );
  foamMesh.rotation.x = -Math.PI / 2;
  foamMesh.position.y = 1.6;
  g.add(foamMesh);

  // 3. Golden sandy beach skirt
  const sandPts = pts.map(p => [p[0] * 1.09, p[1] * 1.09]);
  const sandShape = new THREE.Shape(sandPts.map(p => new THREE.Vector2(p[0], -p[1])));
  const sandMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(sandShape),
    new THREE.MeshBasicMaterial({ color: 0xE2CC8C, fog: true })
  );
  sandMesh.rotation.x = -Math.PI / 2;
  sandMesh.position.y = 2.4;
  g.add(sandMesh);

  // 4. Lower sheer limestone cliff tier (68% height)
  const cliffMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
  const tier1H = h * 0.72;
  const cliff1 = new THREE.Mesh(
    makePolygonPrismGeo(pts, 2, tier1H, 0x4CA63E, [0xB4A986, 0x9C9274, 0xC2B694, 0x8A8066], rng),
    cliffMat
  );
  g.add(cliff1);

  // 5. Upper stepped mesa crown (creates natural terraced silhouette!)
  const upperPts = pts.map(p => [p[0] * 0.66 + (rng() - 0.5) * r * 0.08, p[1] * 0.66 + (rng() - 0.5) * r * 0.08]);
  const cliff2 = new THREE.Mesh(
    makePolygonPrismGeo(upperPts, tier1H - 2, h, 0x3D9434, [0x9E9476, 0x887E62, 0xADA282], rng),
    cliffMat
  );
  g.add(cliff2);

  // 6. Lush layered pixel-green jungle canopy clusters & moss streaks on cliff edges!
  const treeCols = [0x2C7E28, 0x3BA234, 0x4CC03E, 0x246622, 0x62CC48];
  const treeCount = Math.min(24, Math.max(10, Math.round(r / 15)));
  const treeMats = treeCols.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, metalness: 0.02, flatShading: true }));
  const crownGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < treeCount; i++){
    const onUpper = i < Math.floor(treeCount * 0.55);
    const ang = (i / treeCount) * Math.PI * 2 + rng() * 0.5;
    const dist = (onUpper ? (0.12 + rng() * 0.44) : (0.52 + rng() * 0.32)) * r;
    const tx = Math.cos(ang) * dist * stretchX * 0.88;
    const tz = Math.sin(ang) * dist * stretchZ * 0.88;
    const ty = onUpper ? h : tier1H;
    const sc = (14 + rng() * 18) * (r / 220);
    const m = new THREE.Mesh(crownGeo, treeMats[i % treeMats.length]);
    m.position.set(tx, ty + sc * 0.42, tz);
    m.scale.set(sc * 1.15, sc * 0.72, sc * 1.15);
    m.rotation.y = rng() * Math.PI;
    g.add(m);
  }

  // Cascading dark-green jungle vines draped down 4 cliff faces
  const vineMat = new THREE.MeshBasicMaterial({ color: 0x1F5E22, fog: true });
  for (let i = 0; i < 4; i++){
    const vp = pts[(i * 3 + Math.floor(rng() * 3)) % pts.length];
    const vh = tier1H * (0.45 + rng() * 0.42);
    const vine = new THREE.Mesh(new THREE.BoxGeometry(10 + rng() * 8, vh, 10 + rng() * 8), vineMat);
    vine.position.set(vp[0] * 1.03, tier1H - vh * 0.48, vp[1] * 1.03);
    g.add(vine);
  }

  return g;
}

/* ---------------- 4. 3D PIXEL CUMULUS CLOUD LAYER ---------------- */
export function createCloudDeck(spread, yMin, yMax, count, seed){
  const rng = mulberry32(seed || 88442);
  const group = new THREE.Group();
  const puffs = [];
  const topMat = new THREE.MeshBasicMaterial({ color: 0xF4E6D0, transparent: true, opacity: 0.88, fog: true });
  const botMat = new THREE.MeshBasicMaterial({ color: 0xC4A888, transparent: true, opacity: 0.74, fog: true });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  const n = count || 28;
  for (let i = 0; i < n; i++){
    const cg = new THREE.Group();
    const w = 130 + rng() * 210;
    const d = 90 + rng() * 150;
    const h = 24 + rng() * 28;
    const base = new THREE.Mesh(boxGeo, botMat);
    base.scale.set(w, h * 0.45, d);
    cg.add(base);
    const mid = new THREE.Mesh(boxGeo, topMat);
    mid.scale.set(w * 0.78, h * 0.65, d * 0.78);
    mid.position.set((rng() - 0.5) * w * 0.14, h * 0.45, (rng() - 0.5) * d * 0.14);
    cg.add(mid);
    const cap = new THREE.Mesh(boxGeo, topMat);
    cap.scale.set(w * 0.44, h * 0.55, d * 0.48);
    cap.position.set((rng() - 0.5) * w * 0.2, h * 0.86, (rng() - 0.5) * d * 0.2);
    cg.add(cap);

    const x = (rng() - 0.5) * spread * 2;
    const z = (rng() - 0.5) * spread * 2;
    const y = yMin + rng() * (yMax - yMin);
    cg.position.set(x, y, z);
    group.add(cg);
    puffs.push({ mesh: cg, spd: 12 + rng() * 14 });
  }
  return {
    group,
    setTheme(name){
      const tint = CLOUD_DECK_TINT[name] || CLOUD_DECK_TINT.desert;
      topMat.color.setHex(tint.hi);
      botMat.color.setHex(tint.lo);
    },
    update(dt, centerX, centerZ){
      const cx = centerX || 0, cz = centerZ || 0;
      for (const p of puffs){
        p.mesh.position.x += p.spd * dt;
        if (p.mesh.position.x - cx > spread) p.mesh.position.x -= spread * 2;
        if (p.mesh.position.x - cx < -spread) p.mesh.position.x += spread * 2;
        if (p.mesh.position.z - cz > spread) p.mesh.position.z -= spread * 2;
        if (p.mesh.position.z - cz < -spread) p.mesh.position.z += spread * 2;
      }
    }
  };
}

/* ---------------- 5. RETRO PIXEL-ART 1ST-PERSON COCKPIT DASHBOARD (storm.game style!) ---------------- */
export function drawPixelCockpitArch(g, VW){
  g.save();
  g.imageSmoothingEnabled = false;
  // Curved fighter canopy arch drawn cleanly BEHIND top corner HUD panels
  g.strokeStyle = '#1E242E';
  g.lineWidth = 11;
  g.beginPath();
  g.moveTo(-24, 68);
  g.quadraticCurveTo(VW * 0.5, -24, VW + 24, 68);
  g.stroke();
  g.strokeStyle = '#5C6B7A';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-24, 63);
  g.quadraticCurveTo(VW * 0.5, -29, VW + 24, 63);
  g.stroke();
  g.strokeStyle = '#E86E24';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(12, 54);
  g.quadraticCurveTo(VW * 0.5, -18, VW - 12, 54);
  g.stroke();
  g.fillStyle = '#252C36';
  g.fillRect(VW / 2 - 20, 0, 40, 12);
  g.fillStyle = '#4B5968';
  g.fillRect(VW / 2 - 16, 2, 32, 3);
  g.fillStyle = '#63E0FF';
  g.fillRect(VW / 2 - 4, 7, 8, 2);
  g.restore();
}

export function drawPixelCockpitHUD(g, VW, VH, st){
  const SH = '#05080E';
  const bank = st.bank || 0;
  const pitch = st.pitch || 0;
  const spd = Math.round(st.spd || 0);
  const alt = Math.round(st.alt || 0);
  const hdg = ((Math.round((st.heading || 0) * 180 / Math.PI) % 360) + 360) % 360;
  const hpFrac = Math.max(0, Math.min(1, st.hpFrac != null ? st.hpFrac : 1));
  const burnFrac = Math.max(0, Math.min(1, st.burn != null ? st.burn : 1));
  const fuelFrac = Math.max(0, Math.min(1, st.fuel != null ? st.fuel : burnFrac));
  const t = st.t || 0;

  g.save();
  g.imageSmoothingEnabled = false;

  // --- B. HOLOGRAPHIC GREEN HUD GLASS (CENTER) ---
  const cx = VW / 2, cy = VH * 0.44;
  g.save();
  g.translate(cx, cy);
  g.rotate(-bank * 0.36);
  const pOff = Math.max(-24, Math.min(24, pitch * 42));
  g.strokeStyle = 'rgba(104,255,164,0.78)';
  g.lineWidth = 1.5;
  // Center horizon wings
  g.beginPath();
  g.moveTo(-64, pOff); g.lineTo(-18, pOff); g.lineTo(-18, pOff + 5);
  g.moveTo(18, pOff);  g.lineTo(64, pOff);  g.moveTo(18, pOff); g.lineTo(18, pOff + 5);
  g.stroke();
  // Pitch ladder ticks
  g.strokeStyle = 'rgba(104,255,164,0.44)';
  g.lineWidth = 1;
  for (const dy of [-24, -12, 12, 24]){
    const y = pOff + dy;
    g.beginPath();
    g.moveTo(-34, y); g.lineTo(-20, y);
    g.moveTo(20, y);  g.lineTo(34, y);
    g.stroke();
  }
  g.restore();

  // Left Airspeed vertical tape & Right Altitude vertical tape
  g.strokeStyle = 'rgba(104,255,164,0.62)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(cx - 88, cy - 42); g.lineTo(cx - 88, cy + 42);
  g.moveTo(cx + 88, cy - 42); g.lineTo(cx + 88, cy + 42);
  g.stroke();
  for (let i = -3; i <= 3; i++){
    const ty = Math.round(cy + i * 12);
    g.fillStyle = 'rgba(104,255,164,0.65)';
    g.fillRect(cx - 88, ty, i === 0 ? 7 : 4, 1);
    g.fillRect(cx + 88 - (i === 0 ? 7 : 4), ty, i === 0 ? 7 : 4, 1);
  }
  drawPixelText(g, String(spd).padStart(3, '0'), cx - 114, Math.round(cy - 3), 1, '#78FFA8', SH);
  drawPixelText(g, String(alt).padStart(3, '0') + 'M', cx + 92, Math.round(cy - 3), 1, '#78FFA8', SH);
  const hdgStr = String(hdg).padStart(3, '0');
  drawPixelText(g, hdgStr, Math.round(cx - textWidth(hdgStr, 1) / 2), Math.round(cy + 46), 1, '#78FFA8', SH);

  // Precision Boresight Gun Pipper
  g.strokeStyle = 'rgba(120,255,168,0.95)';
  g.lineWidth = 1.5;
  g.beginPath(); g.arc(cx, cy, 9, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#78FFA8';
  g.fillRect(cx - 1, cy - 1, 2, 2);

  // --- C. SCULPTED PIXEL-ART FIGHTER DASHBOARD CONSOLE (BOTTOM 84px) ---
  const dY = VH - 84;
  // Glare-shield hood silhouette (sloped fighter dash)
  g.fillStyle = '#2B323D';
  g.beginPath();
  g.moveTo(0, VH); g.lineTo(0, dY + 12); g.lineTo(92, dY); g.lineTo(222, dY);
  g.lineTo(246, dY - 12); g.lineTo(VW - 246, dY - 12);
  g.lineTo(VW - 222, dY); g.lineTo(VW - 92, dY); g.lineTo(VW, dY + 12); g.lineTo(VW, VH);
  g.closePath(); g.fill();
  // Orange-steel accent lip along glare-shield top
  g.fillStyle = '#525F70';
  g.fillRect(92, dY, 130, 3);
  g.fillRect(VW - 222, dY, 130, 3);
  g.fillStyle = '#D96624';
  g.fillRect(246, dY - 12, VW - 492, 3);
  // Dark recessed instrument bay backing
  g.fillStyle = '#141920';
  g.fillRect(10, dY + 10, VW - 20, 74);
  // Status LED strip above Attitude Ball
  const ledCols = [hpFrac < 0.35 ? '#FF3838' : '#3CE67E', st.missiles > 0 ? '#FFB347' : '#3A424E', st.specReady ? '#63E0FF' : '#3A424E', burnFrac > 0.25 ? '#FFB347' : '#FF3838'];
  for (let i = 0; i < 4; i++){
    g.fillStyle = ledCols[i];
    g.fillRect(cx - 26 + i * 14, dY - 5, 10, 4);
  }

  // 1) LEFT CRT RADAR MFD (Live radar sweep & blips!)
  const rx = 20, ry = dY + 14, rw = 104, rh = 64;
  g.fillStyle = '#384352'; g.fillRect(rx - 3, ry - 3, rw + 6, rh + 6);
  g.fillStyle = '#071B11'; g.fillRect(rx, ry, rw, rh);
  const rcx = rx + rw / 2, rcy = ry + rh / 2, rrad = 28;
  g.save();
  g.beginPath(); g.rect(rx, ry, rw, rh); g.clip();
  g.strokeStyle = 'rgba(64,218,124,0.28)'; g.lineWidth = 1;
  g.beginPath(); g.arc(rcx, rcy, rrad, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(rcx, rcy, rrad * 0.5, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(rcx - rrad, rcy); g.lineTo(rcx + rrad, rcy); g.moveTo(rcx, rcy - rrad); g.lineTo(rcx, rcy + rrad); g.stroke();
  const swA = ((t * 2.6) % (Math.PI * 2)) - Math.PI / 2;
  g.strokeStyle = 'rgba(110,255,168,0.85)';
  g.beginPath(); g.moveTo(rcx, rcy); g.lineTo(rcx + Math.cos(swA) * rrad, rcy + Math.sin(swA) * rrad); g.stroke();
  if (st.blips && st.blips.length){
    for (const b of st.blips){
      const bx = rcx + Math.max(-1, Math.min(1, b.nx)) * rrad;
      const by = rcy + Math.max(-1, Math.min(1, b.ny)) * rrad;
      g.fillStyle = b.col || '#FF5244';
      g.fillRect(Math.round(bx - 1.5), Math.round(by - 1.5), 3, 3);
    }
  }
  g.fillStyle = '#FFFFFF'; g.fillRect(rcx - 1, rcy - 1, 2, 2);
  g.restore();
  drawPixelText(g, 'RDR', rx + 3, ry + 3, 1, '#4CFF9A', SH);

  // 2) TWIN ANALOG DIAL GAUGES (Left of ball: BURN & FUEL · Right of ball: HULL & SPD)
  function drawDial(dx, dy, frac, col, lbl){
    g.fillStyle = '#384352'; g.beginPath(); g.arc(dx, dy, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0D131A'; g.beginPath(); g.arc(dx, dy, 11, 0, Math.PI * 2); g.fill();
    const ang = -Math.PI * 0.8 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.6;
    g.strokeStyle = col; g.lineWidth = 2;
    g.beginPath(); g.moveTo(dx, dy); g.lineTo(dx + Math.cos(ang) * 9, dy + Math.sin(ang) * 9); g.stroke();
    g.fillStyle = '#DDE8F2'; g.fillRect(dx - 1, dy - 1, 2, 2);
    drawPixelText(g, lbl, dx - Math.round(textWidth(lbl, 1) / 2), dy + 5, 1, '#9FB3C8', SH);
  }
  drawDial(162, dY + 28, burnFrac, '#63E0FF', 'BRN');
  drawDial(162, dY + 62, fuelFrac, '#FFB347', 'FUL');
  drawDial(VW - 162, dY + 28, hpFrac, hpFrac > 0.45 ? '#6CE08A' : '#FF483E', 'HUL');
  drawDial(VW - 162, dY + 62, Math.min(1, spd / 650), '#FFE08A', 'SPD');

  // 3) CENTER LIVE ARTIFICIAL HORIZON / ATTITUDE INDICATOR BALL (iconic storm.game centerpiece!)
  const ballR = 28, ballY = dY + 34;
  g.fillStyle = '#4B5968'; g.beginPath(); g.arc(cx, ballY, ballR + 4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1A2028'; g.beginPath(); g.arc(cx, ballY, ballR + 2, 0, Math.PI * 2); g.fill();
  g.save();
  g.beginPath(); g.arc(cx, ballY, ballR, 0, Math.PI * 2); g.clip();
  g.translate(cx, ballY);
  g.rotate(-(bank * 0.72 + (st.rollSpin || 0)));
  const bPitch = Math.max(-16, Math.min(16, pitch * 26));
  // Bright cerulean sky top half
  g.fillStyle = '#3684DC'; g.fillRect(-40, -40 + bPitch, 80, 40);
  // Warm earth-brown bottom half
  g.fillStyle = '#9C6234'; g.fillRect(-40, bPitch, 80, 40);
  // Crisp white horizon + pitch ticks
  g.fillStyle = '#FFFFFF'; g.fillRect(-36, bPitch - 1, 72, 2);
  for (const py of [-14, -7, 7, 14]){
    g.fillRect(-10, bPitch + py, 20, 1);
  }
  g.restore();
  // Fixed amber miniature aircraft reference mark in center of globe
  g.fillStyle = '#FFB347';
  g.fillRect(cx - 12, ballY - 1, 8, 2);
  g.fillRect(cx + 4,  ballY - 1, 8, 2);
  g.fillRect(cx - 1,  ballY - 1, 2, 4);

  // 4) BOTTOM-CENTER DUAL WEAPON READY TILES (storm.game style [MSL READY] / [SPEC READY]!)
  const tileY = VH - 20, tileW = 62, tileH = 16;
  const mRdy = (st.missiles || 0) > 0;
  g.fillStyle = mRdy ? '#6B421A' : '#1E242C';
  g.fillRect(cx - tileW - 4, tileY, tileW, tileH);
  g.strokeStyle = mRdy ? '#FFB347' : '#3E4C5C'; g.lineWidth = 1.5;
  g.strokeRect(cx - tileW - 4, tileY, tileW, tileH);
  drawPixelText(g, mRdy ? ('MSL ' + st.missiles + '[E]') : 'MSL OUT', cx - tileW + 2, tileY + 5, 1, mRdy ? '#FFF3C4' : '#7A8C9E', SH);

  const spAct = (st.specT || 0) > 0;
  const spRdy = !spAct && !!st.specReady;
  g.fillStyle = spAct ? '#1C5468' : (spRdy ? '#6B421A' : '#1E242C');
  g.fillRect(cx + 4, tileY, tileW, tileH);
  g.strokeStyle = spAct ? '#63E0FF' : (spRdy ? '#FFB347' : '#3E4C5C');
  g.strokeRect(cx + 4, tileY, tileW, tileH);
  const spLbl = spAct ? ('ON ' + st.specT.toFixed(0) + 'S') : (spRdy ? 'SPEC [R]' : ('CD ' + Math.ceil(st.specCd || 0) + 'S'));
  drawPixelText(g, spLbl, cx + 10, tileY + 5, 1, spAct ? '#63E0FF' : (spRdy ? '#FFF3C4' : '#7A8C9E'), SH);

  // 5) RIGHT AIRFRAME STATUS & TELEMETRY MFD
  const sx = VW - 124, sy = dY + 14, sw = 104, sh = 64;
  g.fillStyle = '#384352'; g.fillRect(sx - 3, sy - 3, sw + 6, sh + 6);
  g.fillStyle = '#071B11'; g.fillRect(sx, sy, sw, sh);
  const hullCol = hpFrac > 0.55 ? '#3CF28C' : (hpFrac > 0.28 ? '#FFB347' : '#FF4238');
  // Top-down pixel jet/chopper silhouette in MFD (shifted right to keep telemetry labels crisp)
  const jx = sx + 78, jy = sy + 32;
  g.fillStyle = hullCol;
  g.fillRect(jx - 3, jy - 18, 6, 36);         // fuselage
  g.fillRect(jx - 16, jy - 2, 32, 8);         // swept main wings
  g.fillRect(jx - 9, jy + 12, 18, 5);         // tailplane
  g.fillStyle = '#E86E24';
  g.fillRect(jx - 16, jy + 1, 4, 5);          // wingtips
  g.fillRect(jx + 12, jy + 1, 4, 5);
  g.fillStyle = '#63E0FF';
  g.fillRect(jx - 2, jy - 12, 4, 6);          // canopy
  drawPixelText(g, 'HP ' + Math.round(hpFrac * 100) + '%', sx + 4, sy + 5, 1, hullCol, SH);
  drawPixelText(g, 'FLR ' + (st.flares != null ? st.flares : 0), sx + 4, sy + 17, 1, '#FFE08A', SH);
  drawPixelText(g, 'ALT ' + alt, sx + 4, sy + 29, 1, '#63E0FF', SH);
  const rKey = st.rollKey || 'Q';
  const rRdy = st.rollReady != null ? !!st.rollReady : ((st.rollCd || 0) <= 0);
  const rMax = st.rollChargesMax || 1;
  const rChg = st.rollCharges != null ? st.rollCharges : (rRdy ? rMax : 0);
  const rLbl = rRdy
    ? (rMax > 1 ? ('R' + rChg + '[' + rKey + ']') : ('ROL[' + rKey + ']'))
    : ('ROL ' + Math.ceil(st.rollCd || 0) + 'S');
  drawPixelText(g, rLbl, sx + 4, sy + 41, 1, rRdy ? '#63E0FF' : '#7A8C9E', SH);
  drawPixelText(g, 'CAM [V]', sx + 4, sy + 53, 1, '#4CFF9A', SH);

  g.restore();
}
