/* Title-screen diorama: living dusk airbase.
   Features Bayer-dithered sunset ocean with shimmering reflection & lapping surf,
   detailed animated home base (spinning radar, chasing runway strobes, warm hangar
   floodlights, windsock, blinking beacons), three parked airframes with nav lights &
   shadows, a two-ship Kestrel tower-buzz formation with contrails & ground shadows,
   distant high-altitude sunset patrol, drifting dusk clouds, golden dust motes,
   and smooth mouse parallax. */

import * as THREE from '../vendor/three.module.js';
import { createHomeBase } from './homebase.js?v=20261207n';
import { createJetMesh } from './jetmesh.js?v=20261207n';
import { hornetMesh, stealthMesh } from './enemies.js?v=20261207n';
import { sampleTerrain, BASE } from './worldgen.js?v=20261207n';
import { paintedHorizon } from './backdrop.js?v=20261207n';
import { guardContext } from './gpu.js?v=20261207n';

const W = 640, H = 360;

function makePixelTex(w, h, draw, repeatX, repeatY){
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeatX || repeatY){
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX || 1, repeatY || 1);
  }
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

/* Painted pixel sky + mountain ridge aligned with the 3D horizon */
function skyTexture(horizonY){
  const src = paintedHorizon();
  const c = document.createElement('canvas');
  c.width = 640; c.height = 360;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const off = Math.round(200 - horizonY);
  g.drawImage(src, 0, -off);
  g.fillStyle = '#3A2230';
  g.fillRect(0, Math.max(0, 200 - off), 640, 360);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

function groundTexture(){
  const N = 256, SPAN = 3000;
  return makePixelTex(N, N, (g) => {
    const img = g.createImageData(N, N);
    for (let y = 0; y < N; y++){
      for (let x = 0; x < N; x++){
        const rgb = sampleTerrain(BASE.x + (x / N - 0.5) * SPAN, BASE.z + (y / N - 0.5) * SPAN, x, y);
        const o = (y * N + x) * 4;
        // warm golden dusk grade
        img.data[o]     = Math.max(0, Math.min(255, rgb[0] * 1.04 + 18));
        img.data[o + 1] = Math.max(0, Math.min(255, rgb[1] * 0.86 + 10));
        img.data[o + 2] = Math.max(0, Math.min(255, rgb[2] * 0.74 + 12));
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
}

/* Bayer-dithered dusk coastal ocean with warm sunset specular flecks — zero diagonal smears */
function duskWaterTex(){
  const S = 128;
  const PAL = [
    [18, 28, 48],    // deep dusk navy
    [26, 40, 66],    // twilight trough
    [36, 56, 86],    // mid swell
    [54, 76, 108],   // cool horizon reflection
    [94, 96, 116],   // warm crest transition
    [224, 154, 102]  // sunset gold sparkle
  ];
  const B2 = [[0, 2], [3, 1]];
  return makePixelTex(S, S, (g) => {
    const img = g.createImageData(S, S);
    const TAU = Math.PI * 2;
    for (let y = 0; y < S; y++){
      for (let x = 0; x < S; x++){
        const u = x / S, v = y / S;
        const w1 = Math.sin(v * TAU * 6 + Math.sin(u * TAU * 2) * 1.1);
        const w2 = Math.sin(v * TAU * 12 - u * TAU * 3 + 0.8) * 0.42;
        const w3 = Math.cos(u * TAU * 4 + Math.sin(v * TAU * 4)) * 0.22;
        const h = (w1 + w2 + w3 + 1.65) / 3.3;
        const scaled = Math.max(0, Math.min(3.99, h * 4.1));
        const baseIdx = Math.floor(scaled);
        const dither = (B2[y & 1][x & 1] + 0.5) / 4;
        let idx = Math.max(0, Math.min(4, baseIdx + ((scaled - baseIdx) > dither ? 1 : 0)));
        if (w1 > 0.85 && w2 > 0.25 && ((x * 11 + y * 23) % 19 === 0)) idx = 5;
        const col = PAL[idx];
        const o = (y * S + x) * 4;
        img.data[o]   = col[0];
        img.data[o+1] = col[1];
        img.data[o+2] = col[2];
        img.data[o+3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // crisp horizontal wave ripples
    g.fillStyle = '#7A8CA8';
    for (let i = 0; i < 40; i++){
      const wx = (i * 31 + 7) % (S - 10);
      const wy = (i * 47 + 5) % S;
      g.fillRect(wx, wy, 4 + (i % 5), 1);
    }
  }, 18, 9);
}

/* Animated shoreline foam & surf strip */
function surfTex(){
  return makePixelTex(128, 32, (g) => {
    for (let y = 0; y < 32; y++){
      for (let x = 0; x < 128; x++){
        const wave = Math.sin((x / 128) * Math.PI * 6) * 4 + Math.sin((x / 128) * Math.PI * 14) * 2;
        const d = Math.abs(y - (10 + wave));
        const d2 = Math.abs(y - (21 + wave * 0.6));
        if (d < 2.2 || (d < 4.5 && ((x + y) & 1) === 0)){
          g.fillStyle = d < 1.8 ? 'rgba(232,216,204,0.68)' : 'rgba(182,196,214,0.36)';
          g.fillRect(x, y, 1, 1);
        } else if (d2 < 1.6 && ((x + y) & 1) === 0){
          g.fillStyle = 'rgba(200,206,220,0.32)';
          g.fillRect(x, y, 1, 1);
        }
      }
    }
  }, 12, 1);
}

/* Shimmering golden sunset reflection strip across the ocean */
function sunReflectTex(){
  return makePixelTex(64, 128, (g) => {
    for (let y = 0; y < 128; y++){
      const t = y / 127;
      const halfW = 8 + t * 22;
      for (let x = 0; x < 64; x++){
        const dx = Math.abs(x - 32);
        if (dx > halfW) continue;
        const rowOn = ((y * 7 + Math.floor(Math.sin(y * 0.4) * 3)) % 3) !== 0;
        if (!rowOn) continue;
        const fall = 1 - dx / halfW;
        if (fall > 0.25 && (((x + y) & 1) === 0 || fall > 0.65)){
          g.fillStyle = fall > 0.68 ? 'rgba(255,198,124,0.42)' : 'rgba(240,136,74,0.22)';
          g.fillRect(x, y, 1, 1);
        }
      }
    }
  });
}

function duskCloudTex(seed){
  return makePixelTex(112, 40, (g) => {
    const puffs = [[28, 22, 22, 10], [54, 17, 28, 12], [78, 23, 22, 9], [46, 25, 26, 8]];
    for (let y = 0; y < 40; y++) for (let x = 0; x < 112; x++){
      let hit = 0;
      for (const [px, py, rx, ry] of puffs){
        const d = Math.hypot((x - px) / rx, (y - py) / ry);
        if (d < 1) hit = Math.max(hit, 1 - d);
      }
      if (hit <= 0.12) continue;
      if (hit < 0.34 && ((x + y + seed) & 1) !== 0) continue;
      // warm sunlit bottom rim, dusky plum top
      const warm = y > 21;
      g.fillStyle = warm
        ? (hit > 0.5 ? 'rgba(244,158,104,0.34)' : 'rgba(218,124,84,0.20)')
        : (hit > 0.5 ? 'rgba(116,74,98,0.32)' : 'rgba(84,54,82,0.18)');
      g.fillRect(x, y, 1, 1);
    }
  });
}

function glowTex(inner, mid, outer){
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  rg.addColorStop(0.0, inner || 'rgba(255,240,196,0.95)');
  rg.addColorStop(0.32, mid || 'rgba(255,178,86,0.52)');
  rg.addColorStop(1.0, outer || 'rgba(255,120,40,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

function flameTexture(){
  return makePixelTex(16, 48, (g) => {
    for (let y = 0; y < 48; y++){
      const k = y / 47;
      const w = Math.max(1, Math.round((1 - k) * 6 + 1));
      const col = k < 0.18 ? '#FFFFFF' : k < 0.42 ? '#FFE894' : k < 0.70 ? '#FF8826' : '#C83A28';
      g.fillStyle = col;
      g.globalAlpha = Math.max(0.18, 1 - k * 0.72);
      g.fillRect(8 - w, y, w * 2, 1);
    }
  });
}

function contrailTex(){
  return makePixelTex(16, 16, (g) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++){
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d < 6.5 && (d < 4 || ((x + y) & 1) === 0)){
        g.fillStyle = d < 3.5 ? 'rgba(255,236,214,0.68)' : 'rgba(232,196,174,0.34)';
        g.fillRect(x, y, 1, 1);
      }
    }
  });
}

function shadowTex(){
  return makePixelTex(32, 32, (g) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++){
      const d = Math.hypot((x - 15.5) / 14, (y - 15.5) / 14);
      if (d < 0.9 && (d < 0.58 || ((x + y) & 1) === 0)){
        g.fillStyle = 'rgba(6,8,14,0.52)';
        g.fillRect(x, y, 1, 1);
      }
    }
  });
}

function makeTwinFlames(ftex, zOff, spread, len){
  const list = [];
  for (const side of [-1, 1]){
    const fg = new THREE.PlaneGeometry(8, len || 28);
    fg.translate(0, -(len || 28) / 2, 0);
    fg.rotateX(Math.PI / 2);
    const fm = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({
      map: ftex, transparent: true, opacity: 0.9, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true
    }));
    fm.position.set(side * (spread || 6.5), -1.2, zOff || -28);
    list.push(fm);
  }
  return list;
}

export function createMenuScene(canvas){
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'default' });
  guardContext(renderer);
  } catch (e){
    return null;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(W * 2, H * 2, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xB86A44, 1500, 4400);

  const CAM = { x: -30, y: 138, z: 1250, lx: 125, ly: 6, lz: 330 };
  const pitch = Math.atan((CAM.y - CAM.ly) / Math.hypot(CAM.x - CAM.lx, CAM.z - CAM.lz));
  const halfFov = THREE.MathUtils.degToRad(38 / 2);
  const horizonY = 180 - 180 * Math.tan(pitch) / Math.tan(halfFov);
  scene.background = skyTexture(horizonY);

  // Studio golden-hour 5-point rig: sunset back-rim, warm key, cool sky fill
  scene.add(new THREE.HemisphereLight(0xFFD2A6, 0x383248, 1.35));
  scene.add(new THREE.AmbientLight(0x9BA4BC, 1.45));
  const sun = new THREE.DirectionalLight(0xFFCFA0, 3.2);
  sun.position.set(-700, 220, 900);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xFF8848, 2.2);
  rim.position.set(220, 95, -550);
  scene.add(rim);
  const key = new THREE.DirectionalLight(0xE8F0FF, 1.75);
  key.position.set(520, 340, 920);
  scene.add(key);

  // Desert ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(16000, 16000),
    new THREE.MeshBasicMaterial({ map: groundTexture(), fog: true })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.4, 0);
  scene.add(ground);

  // Feathered dirt apron pad under the airfield
  const dirtTex = makePixelTex(256, 256, (g) => {
    const img = g.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++){
      const nx = (x / 256) * 2 - 1, ny = (y / 256) * 2 - 1;
      const d = Math.max(Math.abs(nx), Math.abs(ny));
      const fade = d < 0.44 ? 1 : Math.max(0, 1 - (d - 0.44) / 0.54);
      const b = ((x * 7 + y * 13) % 5) - 2;
      const o = (y * 256 + x) * 4;
      img.data[o]   = 144 + b * 5;
      img.data[o+1] = 138 + b * 5;
      img.data[o+2] = 130 + b * 4;
      img.data[o+3] = Math.round(255 * fade * (0.86 + ((x * 3 + y * 5) % 4) * 0.05));
    }
    g.putImageData(img, 0, 0);
  });
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(1020, 1820),
    new THREE.MeshStandardMaterial({ map: dirtTex, transparent: true, roughness: 1, metalness: 0, depthWrite: false, fog: true })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(225, 0.12, -120);
  scene.add(pad);

  // Gorgeous dusk pixel ocean + golden sunset reflection + animated lapping surf
  const waterMap = duskWaterTex();
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 3600),
    new THREE.MeshBasicMaterial({ map: waterMap, fog: true })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 2.05, 2545);
  scene.add(water);

  const surfMap = surfTex();
  const surf = new THREE.Mesh(
    new THREE.PlaneGeometry(3600, 72),
    new THREE.MeshBasicMaterial({ map: surfMap, transparent: true, opacity: 0.85, depthWrite: false, fog: true })
  );
  surf.rotation.x = -Math.PI / 2;
  surf.position.set(140, 2.45, 764);
  scene.add(surf);

  const reflMap = sunReflectTex();
  const sunRefl = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 720),
    new THREE.MeshBasicMaterial({
      map: reflMap, transparent: true, opacity: 0.65,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: true
    })
  );
  sunRefl.rotation.x = -Math.PI / 2;
  sunRefl.position.set(340, 2.35, 1080);
  scene.add(sunRefl);

  // Detailed home base (tower + spinning radar + lit hangars + tarmac + windsock)
  const base = createHomeBase(scene);

  function relight(root){
    root.traverse(function(o){
      if (!o.isMesh) return;
      const m = o.material;
      if (!m || !m.isMeshBasicMaterial) return;
      const col = m.color ? m.color.clone() : new THREE.Color(0xffffff);
      col.multiplyScalar(1.16);
      o.material = new THREE.MeshStandardMaterial({
        color: col,
        vertexColors: !!m.vertexColors,
        roughness: 0.88,
        metalness: 0.06,
        side: THREE.DoubleSide,
        fog: true
      });
    });
  }
  relight(base.group);

  // Scattered desert rocks strictly on dry land (kept clear of runway, apron, AND foreground water)
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6A5A46, roughness: 1, metalness: 0 });
  const rockGeo = new THREE.DodecahedronGeometry(7, 0);
  // deterministic pseudo-random so the title shot stays composed cleanly every boot
  let rseed = 4219;
  const rnd = () => { rseed = (rseed * 16807) % 2147483647; return (rseed - 1) / 2147483646; };

  for (let i = 0; i < 65; i++){
    const x = -1200 + rnd() * 2800;
    const z = 695 + rnd() * 44;              // strictly on the dry shoreline rim, never floating out in the water
    if (x > -140 && x < 560) continue;
    const m = new THREE.Mesh(rockGeo, rockMat);
    const s = 0.8 + rnd() * 2.1;
    m.scale.set(s, s * 0.55, s);
    m.position.set(x, s * 2.0, z);
    m.rotation.y = rnd() * Math.PI;
    scene.add(m);
  }
  for (let i = 0; i < 60; i++){
    const a = rnd() * Math.PI * 2;
    const r = 460 + rnd() * 1400;
    const x = Math.cos(a) * r + 140;
    const z = Math.sin(a) * r - 120;
    if (z > 680) continue;                   // never in water
    if (Math.abs(x) < 150 && Math.abs(z) < 900) continue;
    if (x > 40 && x < 580 && z > -760 && z < 780) continue;
    const m = new THREE.Mesh(rockGeo, rockMat);
    const s = 0.5 + rnd() * 1.5;
    m.scale.set(s, s * 0.65, s);
    m.position.set(x, s * 2.8, z);
    m.rotation.y = rnd() * Math.PI;
    scene.add(m);
  }

  /* ---- Glow sprites: beacons, apron floodlights, runway chasing strobes, hangar bay pools ---- */
  const warmGlowTex = glowTex('rgba(255,244,205,0.95)', 'rgba(255,176,78,0.52)', 'rgba(255,120,40,0)');
  const redGlowTex  = glowTex('rgba(255,220,210,0.98)', 'rgba(255,58,44,0.68)',  'rgba(255,30,20,0)');
  const grnGlowTex  = glowTex('rgba(220,255,230,0.98)', 'rgba(72,232,128,0.65)', 'rgba(40,200,90,0)');
  const whtGlowTex  = glowTex('rgba(255,255,255,0.98)', 'rgba(200,234,255,0.62)','rgba(140,200,255,0)');

  function addGlow(tex, x, y, z, size, opacity){
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: opacity == null ? 0.85 : opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: true
    }));
    s.position.set(x, y, z);
    s.scale.set(size, size, 1);
    scene.add(s);
    return s;
  }

  // Blinking red aviation obstruction beacons (Tower mast, Hangars, Fuel Farm)
  const beacons = [
    { s: addGlow(redGlowTex, 371, 125, 51, 22, 0.9), phase: 0.0, rate: 2.6 },
    { s: addGlow(redGlowTex, 370, 63, -300, 18, 0.85), phase: 1.2, rate: 2.6 },
    { s: addGlow(redGlowTex, 370, 50, -650, 16, 0.8), phase: 2.1, rate: 2.6 },
    { s: addGlow(redGlowTex, 407, 36, 586, 15, 0.8), phase: 0.7, rate: 3.1 }
  ];

  // Warm dusk apron floodlight pools on the 4 light poles (apron at x=290, z=40; poles at local x=-43, y=45.5)
  for (const lz of [-480, -140, 200, 520]){
    addGlow(warmGlowTex, 290 - 43, 45.5, 40 + lz, 42, 0.58);
  }
  // Warm light spilling out of Hangar 1 & 2 open bay doors
  addGlow(warmGlowTex, 316, 16, -300, 74, 0.42);
  addGlow(warmGlowTex, 326, 13, -650, 58, 0.36);
  // Warm interior cab glow on the Control Tower
  addGlow(warmGlowTex, 360, 92, 40, 46, 0.32);

  // Runway chasing "rabbit" strobe lights + warm edge light halos
  const runwayStrobes = [];
  for (let i = 0; i < 12; i++){
    const z = 660 - i * 116;
    const sL = addGlow(whtGlowTex, -58, 6, z, 18, 0.25);
    const sR = addGlow(whtGlowTex,  58, 6, z, 18, 0.25);
    runwayStrobes.push({ sL, sR, idx: i });
  }

  /* ---- Three parked airframes on the apron bays, ALL with shadows + aviation nav lights ---- */
  const shTex = shadowTex();
  const ftex = flameTexture();
  const navStrobes = [];

  function addContactShadow(x, z, w, d){
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(w || 92, d || 115),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.62, fog: true })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, 2.35, z);
    scene.add(sh);
    return sh;
  }

  function addNavLights(parent, wingSpan, tailZ, y){
    const port = new THREE.Sprite(new THREE.SpriteMaterial({
      map: redGlowTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    port.position.set(-wingSpan, y || 2, -4);
    port.scale.set(12, 12, 1);
    parent.add(port);

    const stbd = new THREE.Sprite(new THREE.SpriteMaterial({
      map: grnGlowTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    stbd.position.set(wingSpan, y || 2, -4);
    stbd.scale.set(12, 12, 1);
    parent.add(stbd);

    const tail = new THREE.Sprite(new THREE.SpriteMaterial({
      map: whtGlowTex, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    tail.position.set(0, (y || 2) + 8, tailZ || -22);
    tail.scale.set(14, 14, 1);
    parent.add(tail);
    navStrobes.push({ s: tail, phase: navStrobes.length * 0.9 });
  }

  // Hero parked Kestrel PX-01 on Bay 1 (z=520) with twin idle flames + nav lights + shadow
  const jet = createJetMesh();
  relight(jet.group);
  jet.group.scale.setScalar(1.20);
  jet.group.position.set(190, 17, 520);
  jet.group.rotation.y = -1.25;
  jet.bank.rotation.z = 0.02;
  jet.group.traverse(function(o){ if (o.isMesh) o.geometry.computeBoundingSphere(); });
  scene.add(jet.group);
  window.__menuJet = jet.group;
  addContactShadow(190, 520, 96, 120);
  const idleFlames = makeTwinFlames(ftex, -27, 6.8, 22);
  for (const fl of idleFlames){ fl.material.opacity = 0.42; fl.scale.set(0.85, 0.85, 0.48); jet.bank.add(fl); }
  addNavLights(jet.bank, 24, -22, 2);

  function parkAircraft(mesh, x, z, yaw, scale, span){
    const g = new THREE.Group();
    const bank = new THREE.Group();
    bank.add(mesh);
    g.add(bank);
    g.scale.setScalar(scale);
    g.rotation.y = yaw;
    mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    g.position.set(x, -bb.min.y * scale + 2.2, z);
    scene.add(g);
    relight(g);
    addContactShadow(x, z, 88, 108);
    addNavLights(bank, span || 24, -20, 4);
    return g;
  }
  parkAircraft(stealthMesh(), 190, 280, -1.25, 1.26, 32);
  window.__hornetGroup = parkAircraft(hornetMesh(), 190, 40, -1.25, 1.26, 25);

  /* ---- A. Hero Two-Ship Kestrel Formation Flyby (with contrails & moving ground shadows!) ---- */
  const cTex = contrailTex();
  const contrails = [];
  function spawnContrail(x, y, z, size){
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cTex, transparent: true, opacity: 0.62, depthWrite: false, fog: true
    }));
    s.position.set(x, y, z);
    s.scale.set(size, size, 1);
    scene.add(s);
    contrails.push({ s, life: 1.5, max: 1.5, base: size });
  }

  function makeFlyer(isKestrel, scale){
    const obj = isKestrel ? createJetMesh() : { group: new THREE.Group(), bank: new THREE.Group(), mesh: hornetMesh() };
    if (!isKestrel){ obj.bank.add(obj.mesh); obj.group.add(obj.bank); }
    relight(obj.group);
    obj.group.scale.setScalar(scale);
    obj.group.visible = false;
    scene.add(obj.group);
    const flames = makeTwinFlames(ftex, -28, 6.5, 38);
    for (const fl of flames) obj.bank.add(fl);
    addNavLights(obj.bank, 24, -22, 2);
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(82, 98),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.45, fog: true })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.visible = false;
    scene.add(sh);
    return { group: obj.group, bank: obj.bank, flames, shadow: sh };
  }

  const heroLead = makeFlyer(true, 1.55);
  const heroWing = makeFlyer(true, 1.48);

  /* ---- B. Distant High-Altitude Sunset Patrol (3-Ship Hornet V-Formation across the mountains) ---- */
  const patrolGroup = new THREE.Group();
  const patrolOffsets = [[0, 0, 0], [-90, 8, -75], [90, -6, -75]];
  for (const [ox, oy, oz] of patrolOffsets){
    const hm = hornetMesh();
    relight(hm);
    hm.scale.setScalar(1.35);
    hm.position.set(ox, oy, oz);
    patrolGroup.add(hm);
  }
  scene.add(patrolGroup);

  /* ---- C. Drifting Dusk Clouds + Golden Sunset Dust Motes ---- */
  const cloudTexes = [duskCloudTex(0), duskCloudTex(1)];
  const skyClouds = [];
  for (let i = 0; i < 6; i++){
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTexes[i % 2], transparent: true, opacity: 0.72, depthWrite: false, fog: false
    }));
    const cx = -1100 + i * 480;
    const cy = 260 + (i % 3) * 65;
    const cz = -1650 - (i % 2) * 320;
    sp.position.set(cx, cy, cz);
    sp.scale.set(540 + (i % 3) * 140, 170 + (i % 2) * 50, 1);
    scene.add(sp);
    skyClouds.push({ s: sp, spd: 14 + (i % 3) * 6 });
  }

  const dustMotes = [];
  for (let i = 0; i < 28; i++){
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: warmGlowTex, transparent: true, opacity: 0.25 + rnd() * 0.28,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: true
    }));
    const d = {
      s: sp,
      x: -140 + rnd() * 760,
      y: 12 + rnd() * 145,
      z: -120 + rnd() * 980,
      vx: 14 + rnd() * 20,
      vy: (rnd() - 0.5) * 6,
      ph: rnd() * 6.28
    };
    sp.position.set(d.x, d.y, d.z);
    const sc = 4 + rnd() * 6;
    sp.scale.set(sc, sc, 1);
    scene.add(sp);
    dustMotes.push(d);
  }

  /* ---- Camera + Sun Glow + Mouse Parallax ---- */
  const camera = new THREE.PerspectiveCamera(38, W / H, 1, 6000);
  camera.position.set(CAM.x, CAM.y, CAM.z);
  camera.lookAt(CAM.lx, CAM.ly, CAM.lz);

  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: warmGlowTex, color: 0xFFC079, transparent: true, opacity: 0.42,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false
  }));
  const sunNdc = new THREE.Vector3(470 / 640 * 2 - 1, 1 - 2 * (horizonY - 24) / 360, 0.9);
  sunNdc.unproject(camera);
  const sunDir = sunNdc.sub(camera.position).normalize();
  sunGlow.position.copy(camera.position).addScaledVector(sunDir, 5200);
  sunGlow.scale.set(760, 760, 1);
  scene.add(sunGlow);

  /* ---- Animation State ---- */
  let raf = 0, running = false, t = 0, last = 0;
  let focusX = 0.5, focusY = 0.5, curFx = 0.5, curFy = 0.5;
  let buzzT = 0.7, buzzPhase = -1, trailTick = 0;
  let patrolT = 0.18;

  // Smooth tower-buzz trajectory (k in 0..1)
  function flybyPose(k){
    // sweeps diagonally across the right side of the airfield, passes cleanly to the right of
    // the control tower in the open desert sky, then pulls into a banked climb toward the sunset
    const x = 20 + k * 980 + Math.sin(k * Math.PI) * 120;
    const z = 1120 - k * 2700;
    const dip = Math.sin(k * Math.PI) * 72;
    const climb = Math.pow(Math.max(0, k - 0.38), 1.85) * 460;
    const y = 148 - dip + climb;
    return { x, y, z };
  }

  function updateFlyer(flyer, k, xOff, yOff, zOff){
    if (k <= 0 || k >= 1){
      flyer.group.visible = false;
      flyer.shadow.visible = false;
      return;
    }
    const p0 = flybyPose(k);
    const p1 = flybyPose(Math.min(0.999, k + 0.012));
    const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
    const x = p0.x + xOff, y = p0.y + yOff, z = p0.z + zOff;

    flyer.group.visible = true;
    flyer.group.position.set(x, y, z);
    flyer.group.rotation.y = Math.atan2(dx, dz);
    const horiz = Math.hypot(dx, dz) || 1;
    flyer.bank.rotation.x = -Math.atan2(dy, horiz) * 0.85;
    // crisp wing-rock into banked sunset climb
    flyer.bank.rotation.z = -0.35 + Math.sin(k * Math.PI * 1.35) * 0.68;

    for (const fl of flyer.flames){
      fl.scale.set(1, 1, 1.35 + Math.random() * 0.55);
      fl.material.opacity = 0.78 + Math.random() * 0.22;
    }

    // racing ground shadow on the runway/apron
    if (z > -760 && z < 740){
      flyer.shadow.visible = true;
      flyer.shadow.position.set(x + 28, 3.6, z + 18);
      flyer.shadow.rotation.z = -flyer.group.rotation.y;
      flyer.shadow.material.opacity = Math.max(0.08, 0.52 - y / 520);
    } else {
      flyer.shadow.visible = false;
    }

    if (trailTick <= 0){
      spawnContrail(x - (dx / horiz) * 24, y - 2, z - (dz / horiz) * 24, 15 + (1 - k) * 6);
    }
  }

  function step(dt){
    t += dt;

    // Smooth camera breath + damped mouse parallax
    curFx += (focusX - curFx) * Math.min(1, dt * 2.8);
    curFy += (focusY - curFy) * Math.min(1, dt * 2.8);
    const px = (curFx - 0.5) * 56;
    const py = (curFy - 0.5) * -14;
    camera.position.x = CAM.x + Math.sin(t * 0.14) * 16 + px;
    camera.position.y = CAM.y + Math.sin(t * 0.09) * 2.8 + py;
    camera.lookAt(CAM.lx + Math.sin(t * 0.08) * 6 + px * 0.35, CAM.ly + py * 0.2, CAM.lz);

    // Dusk ocean tide + lapping surf + golden sunset reflection shimmer
    waterMap.offset.y = (t * 0.018) % 1;
    waterMap.offset.x = Math.sin(t * 0.12) * 0.04;
    surfMap.offset.x = (t * 0.025) % 1;
    surf.position.z = 762 + Math.sin(t * 1.15) * 5.5;
    surf.material.opacity = 0.62 + Math.sin(t * 1.15) * 0.22;
    sunRefl.material.opacity = 0.34 + Math.sin(t * 1.8) * 0.08 + Math.sin(t * 4.3) * 0.04;
    sunRefl.position.x = 340 + Math.sin(t * 0.7) * 10;

    // Breathing sunset sun glow
    sunGlow.material.opacity = 0.34 + Math.sin(t * 0.8) * 0.07 + Math.sin(t * 2.1 + 1) * 0.03;

    // Spinning control tower radar dish + fluttering windsock
    if (base.radarDish) base.radarDish.rotation.y += dt * 1.25;
    if (base.windsock && base.windsock.userData.conePivot){
      const piv = base.windsock.userData.conePivot;
      piv.rotation.y = -0.35 + Math.sin(t * 2.4) * 0.16;
      piv.rotation.z = -0.14 + Math.sin(t * 4.1) * 0.08;
    }

    // Blinking aviation obstruction beacons
    for (const b of beacons){
      const p = Math.sin(t * b.rate + b.phase);
      b.s.material.opacity = p > 0.2 ? (0.35 + (p - 0.2) * 0.8) : 0.08;
    }
    // Rhythmic white anti-collision wing/tail strobes on parked jets
    for (const ns of navStrobes){
      const cyc = (t * 0.85 + ns.phase) % 1;
      ns.s.material.opacity = (cyc < 0.07 || (cyc > 0.13 && cyc < 0.19)) ? 0.95 : 0.0;
    }
    // Chasing runway "rabbit" strobe sequence
    const rabbitPos = (t * 9.5) % 15;
    for (const rs of runwayStrobes){
      const dist = Math.abs(rs.idx - rabbitPos);
      const pulse = dist < 1.3 ? (1 - dist / 1.3) : 0;
      const op = 0.18 + pulse * 0.82;
      const sc = 13 + pulse * 14;
      rs.sL.material.opacity = op; rs.sR.material.opacity = op;
      rs.sL.scale.set(sc, sc, 1);  rs.sR.scale.set(sc, sc, 1);
    }

    // Parked Kestrel twin idle flame flicker
    for (const fl of idleFlames){
      fl.scale.z = 0.42 + Math.random() * 0.16;
      fl.material.opacity = 0.34 + Math.random() * 0.16;
    }

    // Hero two-ship Kestrel formation flyby
    trailTick -= dt;
    if (buzzPhase < 0){
      buzzT -= dt;
      if (buzzT <= 0){ buzzPhase = 0; buzzT = 7.5 + Math.random() * 3.5; }
    } else {
      buzzPhase += dt / 5.4;
      updateFlyer(heroLead, buzzPhase, 0, 0, 0);
      updateFlyer(heroWing, buzzPhase - 0.055, 72, 16, 48);
      if (buzzPhase >= 1.08){
        buzzPhase = -1;
        heroLead.group.visible = heroLead.shadow.visible = false;
        heroWing.group.visible = heroWing.shadow.visible = false;
      }
    }
    if (trailTick <= 0) trailTick = 0.045;

    // Contrails drift & dissipate
    for (let i = contrails.length - 1; i >= 0; i--){
      const c = contrails[i];
      c.life -= dt;
      const k = 1 - c.life / c.max;
      c.s.position.y += dt * 4;
      c.s.scale.setScalar(c.base * (1 + k * 1.4));
      c.s.material.opacity = Math.max(0, (1 - k) * 0.55);
      if (c.life <= 0){ scene.remove(c.s); c.s.material.dispose(); contrails.splice(i, 1); }
    }

    // Distant high-altitude 3-ship sunset patrol crossing the mountains
    patrolT = (patrolT + dt * 0.036) % 1;
    const pxPat = -1500 + patrolT * 3200;
    const pzPat = -1350 + Math.sin(patrolT * Math.PI) * 180;
    const pyPat = 315 + Math.sin(patrolT * Math.PI * 2) * 18;
    patrolGroup.position.set(pxPat, pyPat, pzPat);
    patrolGroup.rotation.y = Math.PI / 2 - 0.08;
    patrolGroup.rotation.z = -0.14;

    // Drifting dusk clouds across the sunset horizon
    for (const cl of skyClouds){
      cl.s.position.x += cl.spd * dt;
      if (cl.s.position.x > 1600) cl.s.position.x = -1400;
    }

    // Golden sunset dust motes floating across the runway
    for (const d of dustMotes){
      d.x += d.vx * dt;
      d.y += Math.sin(t * 1.4 + d.ph) * 4 * dt;
      if (d.x > 720) d.x = -180;
      d.s.position.set(d.x, d.y, d.z);
    }
  }

  function frame(ts){
    if (!running) return;
    const dt = Math.max(0.001, Math.min(0.05, (ts - last) / 1000 || 0.016));
    last = ts;
    step(dt);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  window.__menuScene = scene;
  return {
    start(){ if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop(){ running = false; cancelAnimationFrame(raf); },
    setFocus(nx, ny){
      focusX = Math.max(0, Math.min(1, nx));
      if (ny != null) focusY = Math.max(0, Math.min(1, ny));
    },
    dispose(){ this.stop(); renderer.dispose(); },
    scene, camera
  };
}
