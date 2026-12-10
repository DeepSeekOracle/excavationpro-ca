/* GLITCHWING TACTICS — 3D Military Hex Arenas (Carrier CVN-79, Iron Sand FOB, Frostline Citadel)
   Crisp beveled TFT-style 7x8 hex combat board, 9-slot bottom staging apron bench,
   5-per-side glowing Gold Interest Supply Silos, spinning AWACS Command Pads, and
   clean military set-dressing with zero visual clutter over the playing hexes. */

import * as THREE from '../vendor/three.module.js';
import { ArenaEnvironment, THEME_FOR_MAP } from './arena_environment.js?v=20261212a';
import { BOARD_COLS, BOARD_ROWS, BENCH_SLOTS } from './tactics_roster.js?v=20261208c';

export const HEX_R = 25.5;
export const HEX_W = Math.sqrt(3) * HEX_R; // ~44.17
export const HEX_DZ = 1.5 * HEX_R;         // 38.25
export const BENCH_Z = 180;
let GRID_COLS = BOARD_COLS, GRID_ROWS = BOARD_ROWS;
export function gridDims(){ return { cols: GRID_COLS, rows: GRID_ROWS }; }
export const BENCH_STEP = 36.5;

export const TACTICS_MAPS = [
  {
    id: 'carrier',
    name: 'CARRIER CVN-79',
    sub: 'PACIFIC SUPERCARRIER FLIGHT DECK',
    sky: 0x0B2440,
    fog: 0x0E2E52,
    deckTop: 0x26313E,
    deckEdge: 0x161E28,
    rimCol: 0xFFB347,
    allyHex: 0x1E3548,
    enemyHex: 0x35222C,
    allyEdge: 0x4EC8FF,
    enemyEdge: 0xFF5A52,
    accent: '#63E0FF'
  },
  {
    id: 'desert_fob',
    name: 'IRON SAND FOB',
    sub: 'DESERT FORWARD OPERATING TARMAC',
    sky: 0x3B281A,
    fog: 0x4B3422,
    deckTop: 0x3B3832,
    deckEdge: 0x26231F,
    rimCol: 0xFFB347,
    allyHex: 0x3A433C,
    enemyHex: 0x4B342E,
    allyEdge: 0x7FD08B,
    enemyEdge: 0xFF7852,
    accent: '#FFB347'
  },
  {
    id: 'storm',
    name: 'STORMLINE ARCHIPELAGO',
    sub: 'ROCK-BOUND ISLAND NAVAL OUTPOST',
    sky: 0x0D1726,
    fog: 0x122236,
    deckTop: 0x24323F,
    deckEdge: 0x141E28,
    rimCol: 0x52F2D6,
    allyHex: 0x1E3B52,
    enemyHex: 0x2D2644,
    allyEdge: 0x52F2D6,
    enemyEdge: 0xC86EFF,
    accent: '#52F2D6'
  },
  {
    id: 'arctic_large',
    name: 'FROSTLINE EXPANSE',
    cols: 14, rows: 9,
    numbered: false,
    sub: 'LARGE ARCTIC FLIGHT DECK · OBSTACLE LANES',
    notches: [[0,0],[0,2],[0,4],[13,1],[13,3],[13,5],[13,7]],
    blocks: [[2,3],[3,2],[3,3],[3,4],[4,2],[4,3],[4,4],[5,2],[5,4],[8,3],[9,2],[9,3],[9,4],[10,2],[10,3],[10,4]],
    obstaclePx: [],
    platePx: [1344, 756],
    padPct: [0.248, 0.799, 0.173, 0.890],
    sky: 0x0D1B2C,
    fog: 0x12263C,
    deckTop: 0x233446,
    deckEdge: 0x14202E,
    rimCol: 0xB8E4FF,
    allyHex: 0x243E56,
    enemyHex: 0x3A2A3A,
    allyEdge: 0xD6F4FF,
    enemyEdge: 0xFF7A8A,
    accent: '#D6F4FF'
  },
  {
    id: 'arctic_base',
    name: 'FROSTLINE CITADEL',
    sub: 'POLAR RADAR COMMAND PLATFORM',
    sky: 0x0D1B2C,
    fog: 0x12263C,
    deckTop: 0x233446,
    deckEdge: 0x14202E,
    rimCol: 0xB8E4FF,
    allyHex: 0x1A334C,
    enemyHex: 0x3A2834,
    allyEdge: 0xE8F6FF,
    enemyEdge: 0xFF6A78,
    accent: '#E8F6FF'
  }
];

export function getTacticsMap(id){
  return TACTICS_MAPS.find(m => m.id === id) || TACTICS_MAPS[0];
}

/* Convert (col, row) -> world (x, z) centered cleanly on (0, 0) */
export function hexToWorld(col, row){
  const totalW = (GRID_COLS - 1) * HEX_W + HEX_W * 0.5;
  const totalZ = (GRID_ROWS - 1) * HEX_DZ;
  const x = col * HEX_W + ((row & 1) ? HEX_W * 0.5 : 0) - totalW * 0.5;
  const z = row * HEX_DZ - totalZ * 0.5 - 6;
  return { x, z };
}

/* Convert bench slot (0..8) -> world (x, z) */
export function benchToWorld(slot){
  return { x: (slot - (BENCH_SLOTS - 1) * 0.5) * BENCH_STEP, z: BENCH_Z };
}

/* Odd-r offset hex coordinates -> cube distance (exact hex distance for range & pathfinding!) */
export function hexDist(c1, r1, c2, r2){
  const x1 = c1 - ((r1 - (r1 & 1)) >> 1);
  const z1 = r1;
  const y1 = -x1 - z1;
  const x2 = c2 - ((r2 - (r2 & 1)) >> 1);
  const z2 = r2;
  const y2 = -x2 - z2;
  return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2), Math.abs(z1 - z2));
}

/* 6 valid odd-r hex neighbors */
export function hexNeighbors(col, row){
  const odd = row & 1;
  const dirs = odd
    ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]]
    : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]];
  const out = [];
  for (const [dc, dr] of dirs){
    const nc = col + dc, nr = row + dr;
    if (nc >= 0 && nc < GRID_COLS && nr >= 0 && nr < GRID_ROWS) out.push([nc, nr]);
  }
  return out;
}

/* Crisp procedural deck / ocean / desert / snow pixel textures */
function makePixelCanvasTex(w, h, drawFn, repeatX, repeatY){
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  drawFn(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (repeatX || repeatY){
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX || 1, repeatY || 1);
  }
  return t;
}

function makeCarrierDeckTex(){
  return makePixelCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#25303C'; g.fillRect(0, 0, w, h);
    // Subtle anti-skid tarmac pixel grain & deck plating seams
    for (let y = 0; y < h; y += 2){
      for (let x = 0; x < w; x += 2){
        const v = ((x * 17 + y * 31) ^ (x * 7)) & 15;
        if (v === 0){ g.fillStyle = '#2D3A48'; g.fillRect(x, y, 2, 2); }
        else if (v === 15){ g.fillStyle = '#1D2630'; g.fillRect(x, y, 2, 2); }
      }
    }
    g.fillStyle = 'rgba(12,18,26,0.45)';
    for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 1, h);
    // Crisp runway centerline & yellow carrier foul lines
    g.fillStyle = 'rgba(255,190,72,0.52)';
    g.fillRect(6, 0, 3, h);
    g.fillRect(w - 9, 0, 3, h);
    g.fillStyle = 'rgba(232,242,252,0.34)';
    for (let y = 8; y < h; y += 24) g.fillRect(w / 2 - 2, y, 4, 12);
    // Center tactical emblem ring
    g.strokeStyle = 'rgba(99,224,255,0.22)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(w / 2, h / 2, 46, 0, Math.PI * 2); g.stroke();
  });
}

function makeDesertTarmacTex(){
  return makePixelCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3D3932'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2){
      for (let x = 0; x < w; x += 2){
        const v = ((x * 23 + y * 13) ^ (y * 5)) & 15;
        if (v < 2){ g.fillStyle = '#4A443A'; g.fillRect(x, y, 2, 2); }
        else if (v > 13){ g.fillStyle = '#322E28'; g.fillRect(x, y, 2, 2); }
      }
    }
    g.fillStyle = 'rgba(22,18,14,0.42)';
    for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 1, h);
    g.fillStyle = 'rgba(255,179,71,0.48)';
    g.fillRect(6, 0, 3, h); g.fillRect(w - 9, 0, 3, h);
    g.fillStyle = 'rgba(255,179,71,0.32)';
    g.fillRect(0, h / 2 - 1, w, 2);
  });
}

function makeArcticDeckTex(){
  return makePixelCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#203244'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2){
      for (let x = 0; x < w; x += 2){
        const v = ((x * 19 + y * 29) ^ (x * 11)) & 15;
        if (v < 2){ g.fillStyle = '#2B4258'; g.fillRect(x, y, 2, 2); }
        else if (v === 15){ g.fillStyle = '#172534'; g.fillRect(x, y, 2, 2); }
      }
    }
    g.fillStyle = 'rgba(82,242,214,0.22)';
    for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 1, h);
    g.fillStyle = 'rgba(82,242,214,0.45)';
    g.fillRect(6, 0, 3, h); g.fillRect(w - 9, 0, 3, h);
  });
}

function makeBackdropGroundTex(mapId){
  if (mapId === 'carrier'){
    return makePixelCanvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#114A82'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4){
        for (let x = 0; x < w; x += 4){
          const v = ((x * 7 + y * 13) >> 2) & 7;
          if (v === 0){ g.fillStyle = '#185FA2'; g.fillRect(x, y, 8, 2); }
          else if (v === 3){ g.fillStyle = '#0D3B6B'; g.fillRect(x, y, 6, 3); }
          else if (v === 7 && ((x + y) & 8) === 0){ g.fillStyle = '#5CC4F8'; g.fillRect(x, y, 4, 1); }
        }
      }
    }, 10, 10);
  }
  if (mapId === 'desert_fob'){
    return makePixelCanvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#B8874E'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4){
        for (let x = 0; x < w; x += 4){
          const v = ((x * 11 + y * 17) >> 2) & 7;
          if (v < 2){ g.fillStyle = '#C8985C'; g.fillRect(x, y, 8, 4); }
          else if (v > 5){ g.fillStyle = '#9D6E3B'; g.fillRect(x, y, 6, 4); }
        }
      }
    }, 8, 8);
  }
  return makePixelCanvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#8FB4CE'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4){
      for (let x = 0; x < w; x += 4){
        const v = ((x * 9 + y * 21) >> 2) & 7;
        if (v < 2){ g.fillStyle = '#B6D4E8'; g.fillRect(x, y, 8, 4); }
        else if (v > 5){ g.fillStyle = '#6C94B2'; g.fillRect(x, y, 6, 4); }
      }
    }
  }, 8, 8);
}

/* Build a crisp pointy-top hex outline ring geometry */
function makeHexOutlineGeo(radius, thickness){
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++){
    const a = (Math.PI / 180) * (60 * i - 30);
    const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const hole = new THREE.Path();
  const ir = Math.max(1, radius - thickness);
  for (let i = 0; i < 6; i++){
    const a = (Math.PI / 180) * (60 * i - 30);
    const x = Math.cos(a) * ir, y = Math.sin(a) * ir;
    if (i === 0) hole.moveTo(x, y); else hole.lineTo(x, y);
  }
  hole.closePath();
  shape.holes.push(hole);
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function makeHexFillGeo(radius){
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++){
    const a = (Math.PI / 180) * (60 * i - 30);
    const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}


/* ---- Naval set dressing: low-poly warships that read like the pixel-aircraft art ----
   Built from primitives so they carry the same flat-shaded, hard-edged look as the board. */
function makeWarship(kind){
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x2A3947, roughness: 0.78, metalness: 0.28 });
  const mid = new THREE.MeshStandardMaterial({ color: 0x41586C, roughness: 0.72, metalness: 0.3 });
  const light = new THREE.MeshStandardMaterial({ color: 0x8AA3B8, roughness: 0.62, metalness: 0.2 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x242F3B, roughness: 0.85, metalness: 0.18 });

  const isDestroyer = kind === 'destroyer';
  const L = isDestroyer ? 168 : 118;
  const W = isDestroyer ? 34 : 26;
  const H = 15;

  // hull: box body + tapered bow + stern
  const hull = new THREE.Mesh(new THREE.BoxGeometry(W, H, L * 0.72), dark);
  hull.position.z = L * 0.02;
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.6, W * 0.5, L * 0.3, 4), dark);
  bow.rotation.x = Math.PI * 0.5;
  bow.rotation.z = Math.PI * 0.25;
  bow.scale.set(1, 1, 0.62);
  bow.position.set(0, 0, -L * 0.49);
  const stern = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, H * 0.86, L * 0.12), dark);
  stern.position.set(0, 0, L * 0.43);
  g.add(hull, bow, stern);

  // main deck plate
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 2.4, L * 0.74), deckMat);
  deck.position.set(0, H * 0.5, L * 0.02);
  g.add(deck);

  // superstructure
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 16, L * 0.22), mid);
  bridge.position.set(0, H * 0.5 + 8, L * 0.06);
  const bridgeTop = new THREE.Mesh(new THREE.BoxGeometry(W * 0.44, 8, L * 0.12), light);
  bridgeTop.position.set(0, H * 0.5 + 20, L * 0.06);
  g.add(bridge, bridgeTop);

  // radar dome + mast
  const dome = new THREE.Mesh(new THREE.SphereGeometry(W * 0.16, 8, 6), light);
  dome.position.set(0, H * 0.5 + 27, L * 0.06);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 34, 5), dark);
  mast.position.set(0, H * 0.5 + 34, L * 0.16);
  const yard = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 1.6, 2.2), light);
  yard.position.set(0, H * 0.5 + 44, L * 0.16);
  g.add(dome, mast, yard);

  // forward gun turret
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.22, W * 0.26, 8, 6), mid);
  turret.position.set(0, H * 0.5 + 5, -L * 0.26);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 26, 5), dark);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.set(0, H * 0.5 + 7, -L * 0.36);
  g.add(turret, barrel);

  // aft stack + CIWS
  const stack = new THREE.Mesh(new THREE.BoxGeometry(W * 0.3, 12, L * 0.1), mid);
  stack.position.set(0, H * 0.5 + 12, L * 0.24);
  const ciws = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.1, W * 0.1, 5, 6), light);
  ciws.position.set(0, H * 0.5 + 8, L * 0.34);
  g.add(stack, ciws);

  // bow wake: two soft additive strips
  const wakeMat = new THREE.MeshBasicMaterial({ color: 0x9FE8FF, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.5, L * 1.6), wakeMat);
  wake.rotation.x = -Math.PI * 0.5;
  wake.position.set(0, -H * 0.5 + 1.5, L * 0.35);
  g.add(wake);

  g.userData.wake = wakeMat;
  return g;
}

/* Animated swell ring around the carrier deck: real geometry, cheap (72x7 verts). */
function makeSwellRing(radiusInner, radiusOuter, colorHex){
  const geo = new THREE.RingGeometry(radiusInner, radiusOuter, 84, 8);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(colorHex);
  for (let i = 0; i < pos.count; i++){
    const c = base.clone().multiplyScalar(0.72 + Math.random() * 0.4);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.NormalBlending });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -22.5;
  return { mesh, geo, mat, basePos: pos.array.slice(0) };
}

/* Build a complete military Tactics Arena scene group + interactive hex/bench/silo handles */
export function buildTacticsArena(scene, mapId){
  const cfg = getTacticsMap(mapId);
  const root = new THREE.Group();
  const anims = []; // { fn(dt, t) }

  scene.background = new THREE.Color(cfg.sky);
  scene.fog = new THREE.Fog(cfg.fog, 560, 1450);

  // 1) Environment: modular pixel-art arena surroundings (ArenaEnvironment)
  const arenaEnv = new ArenaEnvironment(scene);
  arenaEnv.build(THEME_FOR_MAP[cfg.id] || 'NAVAL_CARRIER');
  anims.push((dt, t) => arenaEnv.update(dt, t, arenaEnv._camera, arenaEnv.combat ? 'combat' : 'planning'));

  // soft contact shadow so the board reads as a table over the plate
  const shadowCv = document.createElement('canvas');
  shadowCv.width = shadowCv.height = 128;
  const sg = shadowCv.getContext('2d');
  const sgrad = sg.createRadialGradient(64, 64, 6, 64, 64, 64);
  sgrad.addColorStop(0, 'rgba(0,0,0,0.62)');
  sgrad.addColorStop(0.55, 'rgba(0,0,0,0.30)');
  sgrad.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = sgrad;
  sg.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCv);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(680, 760),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = -11.6;
  root.add(shadow);

  // 2) Main Elevated Military Command Platform (Crisp beveled TFT slab!)
  const deckW = 412, deckD = 428;
  const deckTex = cfg.id === 'carrier' ? makeCarrierDeckTex() : (cfg.id === 'desert_fob' ? makeDesertTarmacTex() : makeArcticDeckTex());
  const slabMat = (extra) => new THREE.MeshBasicMaterial(Object.assign({
    transparent: true, opacity: 0.10, depthWrite: false
  }, extra || {}));
  const baseSlab = new THREE.Mesh(
    new THREE.BoxGeometry(deckW, 20, deckD),
    [
      slabMat({ color: cfg.deckEdge }), slabMat({ color: cfg.deckEdge }),
      slabMat({ map: deckTex }), slabMat({ color: cfg.deckEdge }),
      slabMat({ color: cfg.deckEdge }), slabMat({ color: cfg.deckEdge })
    ]
  );
  baseSlab.name = 'decor';
  baseSlab.position.set(0, -10, 14);
  root.add(baseSlab);

  // Lower armored hull skirt (gives unmistakable aircraft-carrier / fortress silhouette!)
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(deckW + 22, 16, deckD + 20),
    new THREE.MeshStandardMaterial({ color: 0x101822, roughness: 0.88, metalness: 0.35 })
  );
  skirt.position.set(0, -21, 14);
  skirt.visible = false;   // the painted hull replaces it
  root.add(skirt);

  // Crisp glowing perimeter tactical rail bars (top/bottom/left/right)
  const railMat = new THREE.MeshStandardMaterial({ color: 0x3C4B5C, roughness: 0.55, metalness: 0.45 });
  const glowMat = new THREE.MeshBasicMaterial({ color: cfg.rimCol });
  for (const [rx, rz, rw, rd] of [
    [0, -198, deckW + 6, 8],
    [0,  226, deckW + 6, 8],
    [-204, 14, 8, deckD + 4],
    [ 204, 14, 8, deckD + 4]
  ]){
    const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 5, rd), railMat);
    rail.name = 'decor';
    rail.position.set(rx, 2.2, rz);
    root.add(rail);
  }
  // Recessed inner combat frame rim
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2E3B4A, roughness: 0.65, metalness: 0.35 });
  for (const [rx, rz, rw, rd] of [
    [0, -162, 356, 6],
    [0,  156, 356, 6],
    [-178, -3, 6, 324],
    [ 178, -3, 6, 324]
  ]){
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, 2.6, rd), frameMat);
    r.name = 'decor';
    r.position.set(rx, 1.2, rz);
    root.add(r);
  }
  // Midline dividing Allied vs Hostile airspace
  const midLine = new THREE.Mesh(
    new THREE.PlaneGeometry(342, 2.2),
    new THREE.MeshBasicMaterial({ color: cfg.rimCol, transparent: true, opacity: 0.55 })
  );
  midLine.rotation.x = -Math.PI / 2;
  midLine.position.set(0, 0.35, -6);
  root.add(midLine);

  // 4 Corner Tactical Beacon Pylons (just like TFT's 4 corner braziers, military spotlight towers!)
  const pylonTops = [];
  for (const [cx, cz] of [[-194, -186], [194, -186], [-194, 214], [194, 214]]){
    const base = new THREE.Mesh(new THREE.BoxGeometry(18, 12, 18), railMat);
    base.name = 'decor';
    base.visible = false;
    base.position.set(cx, 6, cz);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.2, 16, 8), frameMat);
    mast.name = 'decor';
    mast.visible = false;
    mast.position.set(cx, 18, cz);
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(5.2, 0), glowMat.clone());
    lamp.name = 'decor';
    lamp.visible = false;
    lamp.position.set(cx, 28, cz);
    root.add(base, mast, lamp);
    pylonTops.push(lamp);
    lamp.visible = false;
  }
  anims.push((dt, t) => {
    /* legacy corner beacons removed — no animation, nothing to flash */
  });

  // 3) Interactive 7x8 Hexagonal Board Tiles!
  const hexFillGeo = makeHexFillGeo(HEX_R - 2.0);
  const hexRimGeo  = makeHexOutlineGeo(HEX_R - 0.8, 1.85);
  const hexTiles = []; // [{ col, row, x, z, isPlayer, fillMat, rimMat, mesh }]

  // derive obstacle cells from the painted structures (pixel boxes → world → cell)
  if (cfg.obstaclePx && cfg.obstaclePx.length){
    cfg.blocks = [];
    const [PW, PH] = cfg.platePx || [1344, 756];
    const [px0, px1, py0, py1] = cfg.padPct || [0.248, 0.799, 0.173, 0.890];
    const gCols = cfg.cols || BOARD_COLS, gRows = cfg.rows || BOARD_ROWS;
    GRID_COLS = gCols; GRID_ROWS = gRows;
    for (let r = 0; r < gRows; r++){
      for (let c = 0; c < gCols; c++){
        const wp = hexToWorld(c, r);
        const fx = (wp.x + 160) / 320, fz = (wp.z + 206) / 412;
        const px = (px0 + fx * (px1 - px0)) * PW;
        const py = (py0 + fz * (py1 - py0)) * PH;
        for (const [bx0, by0, bx1, by1] of cfg.obstaclePx){
          if (px >= bx0 && px <= bx1 && py >= by0 && py <= by1){ cfg.blocks.push([c, r]); break; }
        }
      }
    }
    GRID_COLS = BOARD_COLS; GRID_ROWS = BOARD_ROWS;
  }
  GRID_COLS = cfg.cols || BOARD_COLS;
  GRID_ROWS = cfg.rows || BOARD_ROWS;
  for (let row = 0; row < GRID_ROWS; row++){
    for (let col = 0; col < GRID_COLS; col++){
      const { x, z } = hexToWorld(col, row);
      if ((cfg.blocks || []).some(b => b[0] === col && b[1] === row)) continue;
      if ((cfg.notches || []).some(b => b[0] === col && b[1] === row)) continue;
      const isPlayer = row >= Math.floor(GRID_ROWS / 2);
      const baseFillCol = isPlayer ? cfg.allyHex : cfg.enemyHex;
      const baseRimCol  = isPlayer ? cfg.allyEdge : cfg.enemyEdge;

      const fillMat = new THREE.MeshBasicMaterial({
        color: baseFillCol, transparent: true, opacity: isPlayer ? 0.66 : 0.48, depthWrite: false
      });
      const fillMesh = new THREE.Mesh(hexFillGeo, fillMat);
      fillMesh.position.set(x, 0.25, z);
      fillMesh.userData = { pickKind: 'hex', col, row };

      const rimMat = new THREE.MeshBasicMaterial({
        color: baseRimCol, transparent: true, opacity: isPlayer ? 0.92 : 0.74, depthWrite: false
      });
      const rimMesh = new THREE.Mesh(hexRimGeo, rimMat);
      rimMesh.position.set(x, 0.35, z);

      root.add(fillMesh, rimMesh);

      if (cfg.numbered){
        const cv = document.createElement('canvas');
        cv.width = cv.height = 64;
        const g2 = cv.getContext('2d');
        g2.clearRect(0, 0, 64, 64);
        g2.font = 'bold 34px monospace';
        g2.fillStyle = 'rgba(0,0,0,0.55)';
        g2.textAlign = 'center'; g2.textBaseline = 'middle';
        const num = String(row * GRID_COLS + col + 1);
        g2.fillText(num, 33, 34);
        g2.fillStyle = '#FFFFFF';
        g2.fillText(num, 32, 33);
        const tex = new THREE.CanvasTexture(cv);
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        const lbl = new THREE.Mesh(
          new THREE.PlaneGeometry(17, 17),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
        );
        lbl.rotation.x = -Math.PI / 2;
        lbl.position.set(x, 0.45, z);
        root.add(lbl);
      }
      hexTiles.push({ col, row, x, z, isPlayer, baseFillCol, baseRimCol, fillMat, rimMat, mesh: fillMesh, rimMesh });
    }
  }

  // 4) 9-Slot Lower Hangar Staging Bench Pads!
  const benchPads = [];
  const padGeo = new THREE.BoxGeometry(31, 2.2, 29);
  const padRimGeo = new THREE.RingGeometry(12.5, 14.2, 4);
  padRimGeo.rotateX(-Math.PI / 2);
  padRimGeo.rotateY(Math.PI / 4);

  for (let i = 0; i < BENCH_SLOTS; i++){
    const { x, z } = benchToWorld(i);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1A2532, roughness: 0.72, metalness: 0.30 });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, 1.1, z);
    pad.userData = { pickKind: 'bench', slot: i };

    const rimMat = new THREE.MeshBasicMaterial({ color: 0x4E6882, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const rim = new THREE.Mesh(padRimGeo, rimMat);
    rim.position.set(x, 2.35, z);

    // Subtle yellow apron bar on front lip
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(20, 0.5, 2.0),
      new THREE.MeshBasicMaterial({ color: 0xFFB347 })
    );
    stripe.position.set(x, 2.25, z + 12.2);

    root.add(pad, rim, stripe);
    benchPads.push({ slot: i, x, z, padMat, rimMat, mesh: pad, rimMesh: rim });

    // OPPONENT resting row mirrored on the far side of the board
    const ez = -(BENCH_Z + 12);   // far side is compressed by perspective, so it sits deeper
    const ePadMat = new THREE.MeshStandardMaterial({ color: 0x2A1C24, roughness: 0.72, metalness: 0.30 });
    const ePad = new THREE.Mesh(padGeo, ePadMat);
    ePad.position.set(x, 1.1, ez);
    const eRimMat = new THREE.MeshBasicMaterial({ color: 0x8A3A3A, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const eRim = new THREE.Mesh(padRimGeo, eRimMat);
    eRim.position.set(x, 2.35, ez);
    const eStripe = new THREE.Mesh(
      new THREE.BoxGeometry(20, 0.5, 2.0),
      new THREE.MeshBasicMaterial({ color: 0xFF5A52 })
    );
    eStripe.position.set(x, 2.25, ez - 12.2);
    root.add(ePad, eRim, eStripe);
  }

  // 5) 5-per-side Gold Interest Supply Silos (TFT signature economy indicator right on the board!)
  const playerSilos = [];
  const enemySilos = [];
  const siloBaseGeo = new THREE.CylinderGeometry(7.2, 8.6, 5, 6);
  const siloCoreGeo = new THREE.OctahedronGeometry(4.6, 0);
  const siloShellMat = new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.65, metalness: 0.45 });

  for (let i = 0; i < 5; i++){
    const pz = 110 - i * 32;
    const ez = -122 + i * 32;

    // Player silo (left flank)
    const pBase = new THREE.Mesh(siloBaseGeo, siloShellMat);
    pBase.name = 'decor';
    pBase.visible = false;
    pBase.position.set(-192, 2.5, pz);
    const pCoreMat = new THREE.MeshBasicMaterial({ color: 0x2A3644 });
    const pCore = new THREE.Mesh(siloCoreGeo, pCoreMat);
    pCore.name = 'decor';
    pCore.visible = false;
    pCore.position.set(-192, 8.5, pz);
    root.add(pBase, pCore);
    playerSilos.push({ core: pCore, mat: pCoreMat, lit: false });

    // Enemy silo (right flank)
    const eBase = new THREE.Mesh(siloBaseGeo, siloShellMat);
    eBase.name = 'decor';
    eBase.visible = false;
    eBase.position.set(192, 2.5, ez);
    const eCoreMat = new THREE.MeshBasicMaterial({ color: 0x2A3644 });
    const eCore = new THREE.Mesh(siloCoreGeo, eCoreMat);
    eCore.name = 'decor';
    eCore.visible = false;
    eCore.position.set(192, 8.5, ez);
    root.add(eBase, eCore);
    enemySilos.push({ core: eCore, mat: eCoreMat, lit: false });
  }
  anims.push((dt, t) => {
    for (let i = 0; i < 5; i++){
      const ps = playerSilos[i], es = enemySilos[i];
      if (ps.lit){ ps.core.rotation.y += dt * 2.2; ps.core.position.y = 9.5 + Math.sin(t * 3 + i) * 1.4; }
      if (es.lit){ es.core.rotation.y += dt * 2.2; es.core.position.y = 9.5 + Math.sin(t * 3 + i) * 1.4; }
    }
  });

  // 6) Spinning AWACS Commander Pads (Player bottom-left, Enemy top-right)
  function buildCommandPad(px, pz, colHex){
    const g = new THREE.Group();
    g.name = 'decor';
    g.position.set(px, 0, pz);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 19, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0x1D2835, roughness: 0.65, metalness: 0.4 })
    );
    pad.position.y = 2;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(13.5, 16.0, 24),
      new THREE.MeshBasicMaterial({ color: colHex, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 4.2;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 6.5, 11, 8), frameMat);
    tower.position.y = 9.5;
    const dish = new THREE.Group();
    dish.position.y = 17;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(16, 2.4, 4.2), new THREE.MeshStandardMaterial({ color: 0xC8D8E8, roughness: 0.4, metalness: 0.4 }));
    const tip = new THREE.Mesh(new THREE.BoxGeometry(4, 3.2, 4.6), new THREE.MeshBasicMaterial({ color: colHex }));
    dish.add(bar, tip);
    g.add(pad, ring, tower, dish);
    root.add(g);
    anims.push((dt) => { dish.rotation.y += dt * 1.65; });
    return g;
  }
  buildCommandPad(-186, 164, 0x63E0FF);
  buildCommandPad( 186, -166, 0xFF5A52);

  // 7) Painted plate provides the environment; decorative brackets outside the
  //    hex+bench footprint would overlap the plate's yellow frame, so hide them.
  root.traverse((o) => { if (o.name === 'decor') o.visible = false; });
  root.position.z = 14;   // centred: equal top/bottom gap inside the plate border   // slide the whole board+podiums toward the near edge: half the bottom gap
  scene.add(root);

  function setInterest(playerGold, enemyGold){
    const pLit = Math.min(5, Math.floor(Math.max(0, playerGold || 0) / 10));
    const eLit = Math.min(5, Math.floor(Math.max(0, enemyGold || 0) / 10));
    for (let i = 0; i < 5; i++){
      playerSilos[i].lit = i < pLit;
      playerSilos[i].mat.color.setHex(i < pLit ? 0xFFD048 : 0x2A3644);
      enemySilos[i].lit = i < eLit;
      enemySilos[i].mat.color.setHex(i < eLit ? 0xFF7A45 : 0x2A3644);
    }
  }

  function highlightTiles(opts){
    const o = opts || {};
    const hovHex = o.hoverHex || null;       // { col, row }
    const hovBench = o.hoverBench != null ? o.hoverBench : -1;
    const dragging = !!o.dragging;
    const combat = !!o.combat;
    const occSet = o.occupiedHexes || null;  // Set("col,row")

    for (const h of hexTiles){
      const isHov = hovHex && hovHex.col === h.col && hovHex.row === h.row;
      if (combat){
        h.fillMat.color.setHex(h.baseFillCol);
        h.fillMat.opacity = h.isPlayer ? 0.24 : 0.22;
        h.rimMat.color.setHex(h.baseRimCol);
        h.rimMat.opacity = 0.24;
      } else if (isHov && h.isPlayer){
        h.fillMat.color.setHex(0x63E0FF);
        h.fillMat.opacity = 0.72;
        h.rimMat.color.setHex(0xFFFFFF);
        h.rimMat.opacity = 1.0;
      } else if (dragging && h.isPlayer){
        const taken = occSet && occSet.has(h.col + ',' + h.row);
        h.fillMat.color.setHex(taken ? 0xFFB347 : 0x2E6280);
        h.fillMat.opacity = taken ? 0.56 : 0.62;
        h.rimMat.color.setHex(taken ? 0xFFD666 : 0x63E0FF);
        h.rimMat.opacity = 0.92;
      } else {
        h.fillMat.color.setHex(h.baseFillCol);
        h.fillMat.opacity = h.isPlayer ? 0.48 : 0.30;
        h.rimMat.color.setHex(h.baseRimCol);
        h.rimMat.opacity = h.isPlayer ? 0.62 : 0.30;
      }
    }

    for (const b of benchPads){
      const isHov = hovBench === b.slot;
      b.rimMat.color.setHex(isHov ? 0x63E0FF : (dragging ? 0xFFB347 : 0x4E6882));
      b.rimMat.opacity = isHov ? 1.0 : (dragging ? 0.92 : 0.78);
    }
  }

  function update(dt, t){
    for (let i = 0; i < anims.length; i++) anims[i](dt, t);
  }

  function dispose(){
    arenaEnv.dispose();
    scene.remove(root);
    root.traverse(o => {
      if (o.isMesh){
        if (o.geometry) o.geometry.dispose();
        if (o.material){
          if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
          else o.material.dispose();
        }
      }
    });
  }

  return {
    root, cfg, hexTiles, benchPads, arenaEnv,
    pickMeshes: hexTiles.map(h => h.mesh).concat(benchPads.map(b => b.mesh)),
    setInterest,
    highlightTiles,
    update,
    dispose
  };
}
