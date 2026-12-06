/* Flight: the sortie. Three.js renders the desert at 640x360, a 2D HUD canvas sits on top at the
   same resolution, and the jet is the voxel Kestrel turned into a vertex-coloured mesh.
   Input: keyboard and gamepad feed one control object; weapons live in combat.js. */

import * as THREE from '../vendor/three.module.js';
import { WORLD, CHUNK, TEX, SEED, bakeChunk, sampleTerrain, propsFor, propTexture, buildingsIn, mesasIn, ROADS, TOWNS, OASES, START, BUNKER } from './worldgen.js?v=20261206za';
import { getPlane, animateRotorcraft, setStealthVisual } from './planes.js?v=20261206za';
import { createCombat } from './combat.js?v=20261206za';
import { createHomeBase } from './homebase.js?v=20261206za';
import { createAirForce } from './enemies.js?v=20261206za';
import { house, apartment, warehouse, shop, flakGun, bunker as bunkerMesh, mesa as mesaMesh } from './structures.js?v=20261206za';
import { sfx } from './sfx.js?v=20261206za';
import { drawPixelText, textWidth } from './wordmark.js?v=20261206za';
import { comms, drawCommsHUD } from './comms.js?v=20261206za';

const VW = 640, VH = 360;
const HAZE = 0xC98A5A;

const BANDS = [
  { name: 'SLOW',  speed: 190, turn: 96, burn: 0.17, zoom: 1.06 },
  { name: 'CRUISE',speed: 330, turn: 58, burn: 0.22, zoom: 1.00 },
  { name: 'BURN',  speed: 540, turn: 30, burn: 0.50, zoom: 0.92 },
];
const ALT = [55, 110, 170];
const BASE = { x: 2400, z: 11000 };
const RUNWAY = { z1: 10300, z2: 11700 };  // north .. south
const THRESHOLD = RUNWAY.z1;              // touchdown point (north end)
const LAND_HEADING = 0;                   // land running south (+z)
const ALT_NAMES = ['LOW','MID','HIGH'];

const S = {
  x: START.x, z: START.z, y: ALT[1],
  heading: Math.PI + 0.35, bank: 0, pitch: 0,
  band: 1, speed: 330, altBand: 1,
  fuel: 100, armour: 100, t: 0, dist: 0,
  bombs: 10, missiles: 6, deaths: 0, bonus: 0, townsDone: 0, gunCd: 0, bombCd: 0, missileCd: 0,
  lock: null, shake: 0, destroyed: 0, airKills: 0, frozen: false, shots: 0, bombsDropped: 0,
  burn: 1, hitFlash: 0, zoom: 1, zoomTarget: 1, zoomHud: 0,
  stealthT: 0, stealthCd: 0, rollT: 0, rollCd: 0, rollDir: 1, spin: 0, mslSide: 1, gunVisT: 0, gunYaw: 0,
  scopeMode: 'radar',
  mode: 'fly', seq: null, nearBase: false, refuel: 0,
};

let renderer, scene, camera, jet, hud, hctx, minimap, shadow, combat, airforce;
let jMissiles = [];
let flames = [];
let smokeT = 0;
let dmgNums = [];
let loadout = {
  planeId: 'kestrel', plane: getPlane('kestrel'),
  isChopper: false, noBombs: false, wideCone: false, boostMult: 1.0, rollCdMax: 6.0,
  maxArmour: 100, maxBombs: 10, maxMissiles: 6,
  gunDmg: 6, gunLv: 0, missileLv: 0, gunRate: 0.062,
  speedMult: 1, turnMult: 1, burnCap: 1, builtInSpread: false,
  shakeEnabled: true, hitNumbersEnabled: true, level: 1
};
let mountedPlaneId = null;

function mountPlane(planeId){
  if (!scene) return;
  const spec = getPlane(planeId);
  if (jet && mountedPlaneId === spec.id) return;
  if (jet){
    scene.remove(jet.group);
    for (const fl of flames){
      if (fl.geometry) fl.geometry.dispose();
      if (fl.material) fl.material.dispose();
    }
    flames = [];
  }
  jet = spec.build();
  mountedPlaneId = spec.id;
  scene.add(jet.group);

  // engine flames: flat planes trailing from each nozzle, scaled by throttle
  const ftex = flameTexture();
  const fgeo = new THREE.PlaneGeometry(9, 22);
  fgeo.translate(0, -11, 0);
  fgeo.rotateX(Math.PI/2);
  const nozzles = spec.nozzles || [[-6.5, -1.5, -28], [6.5, -1.5, -28]];
  for (const [nx, ny, nz] of nozzles){
    const m = new THREE.Mesh(fgeo.clone(), new THREE.MeshBasicMaterial({
      map: ftex, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true, opacity: 0.6
    }));
    m.position.set(nx, ny, nz);
    m.renderOrder = 3;
    jet.bank.add(m);
    flames.push(m);
  }
  fgeo.dispose();
}
let onRunEnd = null;
let chunks = new Map(), queue = [], targets = [];
let townAlive = [0,0,0], townCleared = [false,false,false];
const townKeys = [new Set(), new Set(), new Set()];
const destroyedKeys = new Set();
let flaks = [];
let bunker = null;                 // the command bunker: mission objective
let extracted = false;
let running = false, paused = false, raf = 0, last = 0, inited = false;
let keys = Object.create(null);
let padState = { connected: false, turn: 0, gun: false, bomb: false, missile: false,
                 throttleUp: false, throttleDown: false, altUp: false, altDown: false,
                 burn: false, pause: false, stealth: false, scope: false };
let touchState = { turn: 0, gun: false, burn: false };
let prevPad = {};
let prevMissile = false;
let camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const camPosCur = new THREE.Vector3(), camLookCur = new THREE.Vector3();
const tmpV = new THREE.Vector3();

let FLAME_TEX = null;
function flameTexture(){
  if (FLAME_TEX) return FLAME_TEX;
  const c = document.createElement('canvas');
  c.width = 16; c.height = 56;
  const g = c.getContext('2d');
  for (let y=0;y<56;y++){
    const k = y/55;
    const w = Math.max(1, Math.round((1-k)*7 + 1));
    const col = k < 0.14 ? '#FFF8DC' : k < 0.34 ? '#FFC24B' : k < 0.62 ? '#F07A24' : '#B3353F';
    g.fillStyle = col;
    g.globalAlpha = Math.max(0.15, 1 - k*0.7);
    g.fillRect(8-w, y, w*2, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  FLAME_TEX = t;
  return t;
}

function init(){
  const gl = document.getElementById('gl');
  renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(VW, VH, false);
  THREE.ColorManagement.enabled = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(HAZE);
  scene.fog = new THREE.Fog(HAZE, 700, 2000);

  camera = new THREE.PerspectiveCamera(36, VW/VH, 6, 6000);

  const skirt = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD*4, WORLD*4),
    new THREE.MeshBasicMaterial({ color: HAZE, fog: false })
  );
  skirt.rotation.x = -Math.PI/2;
  skirt.position.y = -6;
  scene.add(skirt);

  mountPlane(loadout.planeId);

  const sc = document.createElement('canvas'); sc.width = 32; sc.height = 16;
  const sg = sc.getContext('2d');
  for (let y=0;y<16;y++) for (let x=0;x<32;x++){
    const dx = (x-15.5)/15, dy = (y-7.5)/7;
    const d = dx*dx + dy*dy;
    if (d < 1 && ((x+y) & 1 ? d < 0.82 : d < 1)){ sg.fillStyle = 'rgba(20,12,8,0.55)'; sg.fillRect(x,y,1,1); }
  }
  const stex = new THREE.CanvasTexture(sc);
  stex.magFilter = THREE.NearestFilter; stex.minFilter = THREE.NearestFilter; stex.generateMipmaps = false;
  shadow = new THREE.Mesh(new THREE.PlaneGeometry(90, 46),
    new THREE.MeshBasicMaterial({ map: stex, transparent: true, depthWrite: false, fog: true }));
  shadow.rotation.x = -Math.PI/2;
  scene.add(shadow);

  const home = createHomeBase(scene);
  home.group.position.set(BASE.x, 0, BASE.z);
  window.__baseGroup = home.group;

  combat = createCombat(scene);

  airforce = createAirForce(scene, { squads: [
    { name: 'HAMLET', x: 3120, z: 8300, r: 1100 },
    { name: 'DEPOT',  x: 6300, z: 7400, r: 1200 },
    { name: 'MARKET', x: 9200, z: 5100, r: 1300 },
    { name: 'BUNKER', x: 10300, z: 2200, r: 900 },
    { name: 'MID',    x: 7600, z: 9200, r: 1000 }
  ] });
  window.__airforce = airforce;
  spawnFlaks();

  // command bunker out in the desert
  const bmesh = bunkerMesh();
  bmesh.position.set(BUNKER.x, 0, BUNKER.z);
  bmesh.rotation.y = 0.35;
  scene.add(bmesh);
  bunker = {
    mesh: bmesh, alive: true, isBunker: true, hp: 900, maxHp: 900,
    x: BUNKER.x, z: BUNKER.z, center: new THREE.Vector3(BUNKER.x, 26, BUNKER.z),
    box: { x0: BUNKER.x-78, x1: BUNKER.x+78, y0: 0, y1: 46, z0: BUNKER.z-70, z1: BUNKER.z+70 }
  };
  window.__flaks = flaks;
  window.__pickups = pickups;
  window.__targets = targets;

  hud = document.getElementById('hud');
  hctx = hud.getContext('2d');
  hud.width = VW; hud.height = VH;

  minimap = buildMinimap();

  for (let dz=-1; dz<=1; dz++) for (let dx=-1; dx<=1; dx++) ensureChunk(null, dx, dz);
  bakeAll(true);

  camPos.set(S.x, S.y + 520, S.z - 300);
  camLook.set(S.x, 0, S.z + 160);
  camPosCur.copy(camPos); camLookCur.copy(camLook);

  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('wheel', onWheel, { passive: false });
  const tb = document.getElementById('btnTakeoff');
  if (tb) tb.addEventListener('click', beginTakeoff);
  const fb = document.getElementById('btnFinish');
  if (fb) fb.addEventListener('click', function(){ finishRun(); });
  window.addEventListener('gamepadconnected', (e) => {
    const b = document.getElementById('padTag');
    if (b) b.textContent = 'GAMEPAD: ' + (e.gamepad.id || '').slice(0, 18);
  });
  inited = true;
}

function toggleScopeMode(){
  S.scopeMode = S.scopeMode === 'radar' ? 'map' : 'radar';
  sfx.lock();
  return S.scopeMode;
}

function triggerFlightStealth(){
  if (!loadout.isChopper || S.mode !== 'fly' || S.stealthT > 0 || S.stealthCd > 0) return false;
  S.stealthT = (loadout.plane && loadout.plane.stealthDur) || 8.0;
  S.msg = 'STEALTH CLOAK ACTIVE // 8S (-50% DMG / +25% ATK)';
  S.msgT = 2.4;
  sfx.lock();
  return true;
}

function triggerFlightRoll(){
  if (!loadout.isChopper || S.mode !== 'fly' || S.rollT > 0 || S.rollCd > 0) return false;
  S.rollDir = (keys.KeyD || keys.ArrowRight) ? 1 : ((keys.KeyA || keys.ArrowLeft) ? -1 : 1);
  S.rollT = (loadout.plane && loadout.plane.rollDur) || 0.60;
  S.rollCd = loadout.rollCdMax || 6.0;
  sfx.roll();
  comms.say('roll');
  return true;
}

function onKey(e){
  if (e.repeat) return;
  keys[e.code] = true;
  // throttle and altitude are edge-triggered so a tap always registers
  if (e.code === 'KeyW' && S.band < 2) S.band++;
  if (e.code === 'KeyS' && S.band > 0) S.band--;
  if (e.code === 'Digit1') S.altBand = 0;
  if (e.code === 'Digit2') S.altBand = 1;
  if (e.code === 'Digit3') S.altBand = 2;
  if (e.code === 'KeyF') cycleLock();
  if (e.code === 'KeyC') toggleScopeMode();
  if (e.code === 'KeyR') triggerFlightStealth();
  if (e.code === 'KeyQ'){
    if (loadout.noBombs) triggerFlightRoll();
    else if (S.bombCd <= 0 && S.bombs > 0){ dropBomb(); S.bombs--; S.bombCd = 0.26; }
  }
  if (e.code === 'KeyE' && S.missileCd <= 0 && S.missiles > 0 && (S.lock || loadout.isChopper)){
    fireMissile(); S.missiles--; S.missileCd = loadout.isChopper ? 0.42 : 0.6;
  }
  if (e.code === 'KeyZ' && S.nearBase) startLanding();
  if (e.code === 'Escape'){ togglePause(); }
  if (e.code === 'KeyP'){ togglePause(); }
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(e.code)) e.preventDefault();
}
function onKeyUp(e){ keys[e.code] = false; }
function onBlur(){
  for (const k in keys) keys[k] = false;
  touchState.turn = 0; touchState.gun = false; touchState.burn = false;
}
function onVis(){
  if (document.hidden && running && !paused && S.mode === 'fly'){
    onBlur();
    setPaused(true);
  }
}

function onWheel(e){
  if (!running || paused) return;
  e.preventDefault();
  const step = e.deltaY > 0 ? 0.09 : -0.09;
  S.zoomTarget = Math.max(0.8, Math.min(1.45, S.zoomTarget + step));
  S.zoomHud = 1.6;
}

function togglePause(){
  if (!running) return;
  paused = !paused;
  document.getElementById('pause').classList.toggle('is-on', paused);
}

/* ---------------- gamepad ---------------- */
function pollPad(){
  if (!navigator.getGamepads) return null;
  const pads = navigator.getGamepads();
  let p = null;
  for (let i=0;i<pads.length;i++){ if (pads[i] && pads[i].connected){ p = pads[i]; break; } }
  if (!p) return null;
  const ax = Math.abs(p.axes[0]) > 0.18 ? p.axes[0] : 0;
  const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
  return {
    connected: true,
    turn: ax,
    throttleUp: b(7), throttleDown: b(6),
    altUp: b(12), altDown: b(13),
    lock: b(4), landB: b(5),
    burn: b(0), gun: b(2), bomb: b(1), missile: b(3), pause: b(9),
    stealth: b(11) || b(14),
    scope: b(8) || b(15),
  };
}

function padEdge(pad){
  const e = (k, v) => { const was = prevPad[k]; prevPad[k] = v; return v && !was; };
  if (e('thrUp', pad.throttleUp) && S.band < 2) S.band++;
  if (e('thrDn', pad.throttleDown) && S.band > 0) S.band--;
  if (e('altUp', pad.altUp) && S.altBand < 2) S.altBand++;
  if (e('altDn', pad.altDown) && S.altBand > 0) S.altBand--;
  if (e('pause', pad.pause)) togglePause();
  if (e('lock', pad.lock)) cycleLock();
  if (e('land', pad.landB) && S.nearBase) startLanding();
  if (e('stealth', pad.stealth)) triggerFlightStealth();
  if (e('scope', pad.scope)) toggleScopeMode();
  if (e('roll', pad.bomb) && loadout.noBombs) triggerFlightRoll();
}

/* ---------------- chunks ---------------- */
const PROP_TEX = {};
function propTex(kind){
  if (!PROP_TEX[kind]) PROP_TEX[kind] = spriteTex(propTexture(kind));
  return PROP_TEX[kind];
}
function spriteTex(canvas){
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  return t;
}

function boxMesh(w, h, d, hex){
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const base = new THREE.Color(hex);
  const norm = geo.attributes.normal;
  for (let i=0;i<pos.count;i++){
    const ny = norm.getY(i), nx = norm.getX(i), nz = norm.getZ(i);
    let k = 0.62;
    if (ny > 0.5) k = 1.15;
    else if (ny < -0.5) k = 0.42;
    else if (nz > 0.5) k = 0.66;
    else if (nx > 0.5) k = 0.56;
    else k = 0.42;
    col[i*3] = Math.min(1, base.r*k);
    col[i*3+1] = Math.min(1, base.g*k);
    col[i*3+2] = Math.min(1, base.b*k);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
  return new THREE.Mesh(geo, mat);
}

function chunkKey(cx, cz){ return cx + ',' + cz; }

function ensureChunk(_k, dx, dz){
  const cx = (S.x/CHUNK|0) + dx, cz = (S.z/CHUNK|0) + dz;
  const k = chunkKey(cx, cz);
  if (chunks.has(k)) return;
  if (cx < 0 || cz < 0 || cx*CHUNK >= WORLD || cz*CHUNK >= WORLD) return;
  const geo = new THREE.PlaneGeometry(CHUNK, CHUNK);
  const mat = new THREE.MeshBasicMaterial({ color: 0xD9A65E, fog: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI/2;
  mesh.position.set(cx*CHUNK + CHUNK/2, 0, cz*CHUNK + CHUNK/2);
  scene.add(mesh);
  const rec = { mesh, cx, cz, baked: false, mat, props: [], targets: [] };
  const props = propsFor(cx, cz);
  for (const p of props){
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: propTex(p.kind), transparent: true, fog: true, depthWrite: false }));
    const baseS = p.kind === 'palm' ? 24 : (p.kind === 'mesa' ? 22 : (p.kind === 'wreck' ? 19 : 14));
    const s = baseS * p.s;
    sp.scale.set(s, s, 1);
    sp.position.set(p.x, s*0.38, p.z);
    scene.add(sp);
    rec.props.push(sp);
  }
  // Decorative 3D terraced sandstone mesas in open desert chunks
  const mesas = mesasIn(cx, cz);
  for (const ms of mesas){
    const mm = mesaMesh(ms.w, ms.h, ms.d, ms.seed);
    mm.position.set(ms.x, 0, ms.z);
    scene.add(mm);
    rec.props.push(mm);
  }
  // town buildings that fall inside this chunk — these are the targets
  const builds = buildingsIn(cx, cz);
  for (const b of builds){
    const key = Math.round(b.x) + ',' + Math.round(b.z);
    const seed = Math.abs(Math.round(b.x*7 + b.z*13)) % 97;
    let kindM;
    const pick = seed % 10;
    if (pick < 4) kindM = house(b.w, b.d, seed);
    else if (pick < 6) kindM = apartment(b.w, b.d, seed);
    else if (pick < 8) kindM = warehouse(b.w, b.d, seed);
    else kindM = shop(b.w, b.d, seed);
    kindM.position.set(b.x + b.w/2, 0, b.z + b.d/2);
    scene.add(kindM);
    const m = kindM;
    rec.props.push(m);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(b.w*1.06, b.d*1.06),
      new THREE.MeshBasicMaterial({ color: 0x2A1C12, transparent: true, opacity: 0.34, depthWrite: false, fog: true }));
    sh.rotation.x = -Math.PI/2;
    sh.position.set(b.x + b.w/2 + 10, 0.5, b.z + b.d/2 + 12);
    scene.add(sh);
    rec.props.push(sh);
    let townIdx = -1;
    for (let ti=0; ti<TOWNS.length; ti++){
      const tw = TOWNS[ti];
      if (Math.hypot(b.x - tw.x, b.z - tw.z) < tw.r*1.4){ townIdx = ti; break; }
    }
    const wasDown = destroyedKeys.has(key);
    const t = {
      mesh: m, shadow: sh, alive: !wasDown, town: townIdx, key,
      maxHp: b.h > 20 ? 170 : 110, hp: wasDown ? 0 : (b.h > 20 ? 170 : 110),
      box: { x0: b.x, x1: b.x + b.w, y0: 0, y1: b.h, z0: b.z, z1: b.z + b.d },
      center: new THREE.Vector3(b.x + b.w/2, b.h*0.55, b.z + b.d/2),
      w: b.w, d: b.d, h: b.h, cx, cz
    };
    if (townIdx >= 0){ townKeys[townIdx].add(key); if (!wasDown) townAlive[townIdx]++; }
    if (wasDown){ m.visible = false; sh.visible = false; }
    targets.push(t);
    rec.targets.push(t);
  }
  chunks.set(k, rec);
  queue.push(rec);
}

function bakeAll(force){
  let n = force ? queue.length : 2;
  while (queue.length && n-- > 0){
    const rec = queue.shift();
    const cv = bakeChunk(rec.cx, rec.cz);
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.NoColorSpace;
    rec.mat.map = tex;
    rec.mat.color.set(0xffffff);
    rec.mat.needsUpdate = true;
    rec.baked = true;
  }
}

function stream(){
  const cx0 = S.x/CHUNK|0, cz0 = S.z/CHUNK|0;
  const R = 4;
  for (let dz=-R; dz<=R; dz++) for (let dx=-R; dx<=R; dx++) ensureChunk(null, dx, dz);
  for (const [k, rec] of chunks){
    if (Math.abs(rec.cx - cx0) > R+1 || Math.abs(rec.cz - cz0) > R+1){
      scene.remove(rec.mesh);
      rec.mesh.geometry.dispose();
      if (rec.mat.map) rec.mat.map.dispose();
      rec.mat.dispose();
      for (const sp of rec.props){ scene.remove(sp); if (sp.material) sp.material.dispose(); }
      for (const t of rec.targets){ t.alive = false; }
      const dead = new Set(rec.targets);
      targets = targets.filter(t => !dead.has(t));
      chunks.delete(k);
    }
  }
  bakeAll(false);
}

/* ---------------- flak emplacements ---------------- */
function spawnFlaks(){
  for (const fl of flaks) scene.remove(fl.mesh);
  flaks = [];
  for (let ti=0; ti<TOWNS.length; ti++){
    const t = TOWNS[ti];
    for (let k=0;k<2;k++){
      const a = ti*1.7 + k*Math.PI*0.75 + 0.6;
      const x = t.x + Math.cos(a)*t.r*1.5;
      const z = t.z + Math.sin(a)*t.r*1.5;
      const mesh = flakGun();
      mesh.position.set(x, 0, z);
      mesh.rotation.y = Math.atan2(t.x - x, t.z - z);
      scene.add(mesh);
      flaks.push({
        x, z, mesh, hp: 60, maxHp: 60, alive: true, respawnAt: 0, cd: 1 + Math.random()*2,
        isFlak: true, town: ti, center: new THREE.Vector3(x, 9, z),
        box: { x0: x-24, x1: x+24, y0: 0, y1: 18, z0: z-24, z1: z+24 }
      });
    }
  }
  // the bunker is ringed with its own guns
  for (let k=0;k<4;k++){
    const a = 0.6 + k * (Math.PI/2) + 0.15;
    const x = BUNKER.x + Math.cos(a)*430;
    const z = BUNKER.z + Math.sin(a)*430;
    const mesh = flakGun();
    mesh.position.set(x, 0, z);
    mesh.rotation.y = Math.atan2(BUNKER.x - x, BUNKER.z - z);
    scene.add(mesh);
    flaks.push({
      x, z, mesh, hp: 70, maxHp: 70, alive: true, respawnAt: 0, cd: 1 + Math.random()*2,
      isFlak: true, town: -1, center: new THREE.Vector3(x, 9, z),
      box: { x0: x-24, x1: x+24, y0: 0, y1: 18, z0: z-24, z1: z+24 }
    });
  }
}

function killFlak(fl){
  fl.alive = false;
  fl.mesh.visible = false;
  fl.respawnAt = S.t + 60;
  combat.blast(fl.x, 8, fl.z, 90);
  S.destroyed += 1;
  S.shake = Math.max(S.shake, 0.3);
  S.msg = 'FLAK DESTROYED'; S.msgT = 1.6;
}

function reviveFlak(fl){
  fl.alive = true; fl.hp = fl.maxHp; fl.mesh.visible = true;
}

function updateFlaks(dt){
  for (const fl of flaks){
    if (!fl.alive){
      if (S.t > fl.respawnAt) reviveFlak(fl);
      continue;
    }
    fl.cd -= dt;
    const d = Math.hypot(S.x - fl.x, S.z - fl.z);
    if (S.mode === 'fly' && d < 520 && S.y < 150 && fl.cd <= 0){
      fl.cd = 2.6;
      sfx.flak();
      const bx = S.x + (Math.random()-0.5)*130;
      const bz = S.z + (Math.random()-0.5)*130;
      combat.blast(bx, S.y, bz, 70);
      if (Math.hypot(S.x - bx, S.z - bz) < 50) playerHit(7);
      S.shake = Math.max(S.shake, 0.28);
    }
  }
}

/* ---------------- towns ---------------- */
function onTownCleared(i){
  S.townsDone += 1;
  S.bonus += 10;
  S.msg = TOWNS[i].name + ' CLEARED  BONUS ' + S.bonus + '%';
  S.msgT = 3.2;
  if (airforce) airforce.setBonus(S.bonus);
}

function resetTowns(){
  destroyedKeys.clear();
  townCleared = [false, false, false];
  townAlive = [0, 0, 0];
  for (const t of targets){
    if (t.town == null || t.town < 0) continue;
    t.alive = true;
    t.hp = t.maxHp;
    t.mesh.visible = true;
    t.shadow.visible = true;
    if (t.rubble){ scene.remove(t.rubble); t.rubble = null; }
    townAlive[t.town] += 1;
  }
  for (const fl of flaks) reviveFlak(fl);
}

function applyLandingRules(){
  if (S.townsDone >= 3){
    // all three down: the bonus locks in and the sector resets for the next cycle
    S.townsDone = 0;
    resetTowns();
  } else {
    // landed early: the streak is lost, but the damage you did stays done, so a
    // multi-sortie clear is actually possible
    S.bonus = 0;
  }
  if (airforce) airforce.setBonus(S.bonus);
}

/* ---------------- damage ---------------- */
function killTarget(t){
  if (!t) return;
  if (t.isAir){ killJet(t); return; }
  if (t.isFlak){ killFlak(t); return; }
  if (t.isBunker){ killBunker(); return; }
  destroyBuilding(t);
}

function killBunker(){
  if (!bunker || !bunker.alive) return;
  bunker.alive = false;
  bunker.mesh.visible = false;
  combat.blast(bunker.x, 30, bunker.z, 260);
  combat.blast(bunker.x + 30, 20, bunker.z + 20, 180);
  S.destroyed += 1;
  S.shake = 1;
  S.msg = 'BUNKER DESTROYED - EXTRACT AT THE EDGE'; S.msgT = 4.5;
}

function killJet(j){
  if (!j.alive) return;
  airforce.killNow(j);
  combat.blast(j.x, j.y, j.z, 120);
  spawnPickup(j.x, j.z, 'missile');
  S.airKills += 1;
  S.shake = Math.max(S.shake, 0.35);
}

function destroyBuilding(t){
  t.alive = false;
  if (airforce) airforce.alert(t.center.x, t.center.z, 3600);
  if (t.key) destroyedKeys.add(t.key);
  if (t.town != null && t.town >= 0 && !townCleared[t.town]){
    townAlive[t.town] = Math.max(0, townAlive[t.town] - 1);
    // a town is clear only when every building ever seen there is down
    const keys = townKeys[t.town];
    if (keys.size > 0){
      let allDown = true;
      for (const k of keys) if (!destroyedKeys.has(k)){ allDown = false; break; }
      if (allDown){
        townCleared[t.town] = true;
        onTownCleared(t.town);
      }
    }
  }
  t.mesh.visible = false;
  t.shadow.visible = false;
  // rubble slab
  const rub = new THREE.Mesh(new THREE.PlaneGeometry(t.w, t.d),
    new THREE.MeshBasicMaterial({ color: 0x2E2620, transparent: true, opacity: 0.92, depthWrite: false, fog: true }));
  rub.rotation.x = -Math.PI/2;
  rub.position.set(t.center.x, 0.4, t.center.z);
  scene.add(rub);
  t.rubble = rub;
  combat.blast(t.center.x, t.h*0.4, t.center.z, 130);
  // every second or third structure hands back a bomb
  if (Math.random() < 0.45) spawnPickup(t.center.x + (Math.random()-0.5)*30, t.center.z + (Math.random()-0.5)*30, 'bomb');
  else if (Math.random() < 0.12) spawnPickup(t.center.x, t.center.z, 'missile');
  S.destroyed++;
  S.shake = Math.max(S.shake, 0.6);
}

function onBlast(x, y, z, radius, dmg){
  sfx.boom(radius);
  S.shake = Math.max(S.shake, Math.min(1, radius/220));
  for (const j of airforce.jets){
    if (!j.alive) continue;
    if (Math.hypot(j.x - x, j.y - y, j.z - z) < radius){
      airforce.damageJet(j, dmg*0.8);
      addDmg(j.x, j.y, j.z, String(Math.round(dmg*0.8)), '#FFD27A');
    }
  }
  if (bunker && bunker.alive && Math.hypot(bunker.x - x, bunker.z - z) < radius * 1.2){
    bunker.hp -= dmg;
    addDmg(bunker.x, 34, bunker.z, String(Math.round(dmg)), '#FFD27A');
    if (bunker.hp <= 0) killBunker();
  }
  for (const fl of flaks){
    if (!fl.alive) continue;
    if (Math.hypot(fl.x - x, fl.z - z) < radius * 1.15){
      fl.hp -= dmg;
      addDmg(fl.x, 14, fl.z, String(Math.round(dmg)), '#FFB347');
      if (fl.hp <= 0) killFlak(fl);
    }
  }
  for (const t of targets){
    if (!t.alive) continue;
    const d = Math.hypot(t.center.x - x, t.center.z - z);
    if (d > radius + Math.max(t.w, t.d)*0.5) continue;
    const falloff = Math.max(0.25, 1 - d/radius);
    t.hp -= dmg * falloff;
    if (t.hp <= 0) destroyBuilding(t);
  }
}

/* ---------------- weapons ---------------- */
const gunOrigin = new THREE.Vector3(), gunDir = new THREE.Vector3();

/* the M61 fires real rounds: visible travel, so the tracer reads as a stream of fire */
const BULLET_SPEED = 2400;
let bullets = [];
const bulletMat = new THREE.LineBasicMaterial({ color: 0xFFE9A8, transparent: true, opacity: 0.95, fog: true });
const splitBulletMat = new THREE.LineBasicMaterial({ color: 0xFFB347, transparent: true, opacity: 0.92, fog: true });
const heavyBulletMat = new THREE.LineBasicMaterial({ color: 0x8EF0FF, transparent: true, opacity: 0.96, fog: true });
const bulletProto = new THREE.BufferGeometry();
bulletProto.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));

function spawnBullet(originVec, dirVec, dmgVal, mat){
  const line = new THREE.Line(bulletProto.clone(), mat || bulletMat);
  line.frustumCulled = false;
  scene.add(line);
  bullets.push({
    pos: (originVec || gunOrigin).clone(),
    vel: (dirVec || gunDir).clone().multiplyScalar(BULLET_SPEED),
    dmg: dmgVal != null ? dmgVal : loadout.gunDmg,
    life: 0.62, line
  });
}

function updateBullets(dt){
  const live = targets.concat(airforce.jets.filter(j => j.alive)).concat(flaks.filter(f => f.alive)).concat(bunker && bunker.alive ? [bunker] : []);
  for (let i=bullets.length-1;i>=0;i--){
    const b = bullets[i];
    b.life -= dt;
    b.pos.addScaledVector(b.vel, dt);
    let hit = null;
    for (const t of live){
      if (!t.alive) continue;
      const pad = 9;
      if (b.pos.x > t.box.x0 - pad && b.pos.x < t.box.x1 + pad &&
          b.pos.z > t.box.z0 - pad && b.pos.z < t.box.z1 + pad &&
          b.pos.y > (t.box.y0 || 0) - pad && b.pos.y < t.box.y1 + pad){ hit = t; break; }
    }
    if (hit){
      const dVal = b.dmg != null ? b.dmg : loadout.gunDmg;
      hit.hp -= dVal;
      const c = hit.center || { x: b.pos.x, y: b.pos.y, z: b.pos.z };
      addDmg(c.x, c.y, c.z, String(Math.round(dVal)), hit.isAir ? '#FFD27A' : '#E8F1F8');
      sfx.hit();
      if (hit.hp <= 0) killTarget(hit);
      b.life = 0;
    }
    const p = b.line.geometry.attributes.position;
    const tx = b.pos.x - b.vel.x*0.022, ty = b.pos.y - b.vel.y*0.022, tz = b.pos.z - b.vel.z*0.022;
    p.setXYZ(0, b.pos.x, b.pos.y, b.pos.z);
    p.setXYZ(1, tx, ty, tz);
    p.needsUpdate = true;
    if (b.life <= 0){
      scene.remove(b.line);
      b.line.geometry.dispose();
      bullets.splice(i,1);
    }
  }
}

function fireGun(){
  S.shots++;
  S.gunVisT = 0.14;
  fwdOf(S.heading);
  const dmgBoost = S.stealthT > 0 ? 1.25 : 1.0;
  const baseDmg = loadout.gunDmg * dmgBoost;
  gunOrigin.set(
    S.x + fwd.x * (loadout.isChopper ? 28 : 46),
    S.y - (loadout.isChopper ? 6.5 : 1),
    S.z + fwd.z * (loadout.isChopper ? 28 : 46)
  );
  let airTarget = (S.lock && (S.lock.isAir || S.lock.isFlak || (loadout.wideCone && S.lock.alive)) && S.lock.alive) ? S.lock : null;
  if (airTarget && Math.hypot(airTarget.center.x - S.x, airTarget.center.z - S.z) > 1200) airTarget = null;
  const coneDot = loadout.wideCone ? 0.72 : 0.94;
  if (!airTarget){
    let best = null, bestD = 1e9;
    for (const j of airforce.jets){
      if (!j.alive) continue;
      const dx = j.x - S.x, dz = j.z - S.z;
      const d = Math.hypot(dx, dz);
      if (d > 950) continue;
      const dot = (dx/d)*fwd.x + (dz/d)*fwd.z;
      if (dot < coneDot) continue;
      if (d < bestD){ bestD = d; best = j; }
    }
    airTarget = best;
  }
  if (airTarget){
    const tp0 = airTarget.center || { x: airTarget.x, y: 9, z: airTarget.z };
    const ddx = tp0.x - S.x, ddz = tp0.z - S.z;
    const dl = Math.hypot(ddx, ddz) || 1;
    const dotNose = (ddx/dl)*fwd.x + (ddz/dl)*fwd.z;
    const minDot = loadout.wideCone ? 0.62 : (airTarget.isFlak ? 0.93 : 0.90);
    if (dotNose < minDot) airTarget = null;
  }
  if (airTarget){
    const t = airTarget;
    const tp = t.center || { x: t.x, y: 9, z: t.z };
    const dist = Math.hypot(tp.x - gunOrigin.x, tp.z - gunOrigin.z);
    const tof = dist / BULLET_SPEED;
    const tvx = Math.sin(t.heading || 0) * (t.speed || 0);
    const tvz = Math.cos(t.heading || 0) * (t.speed || 0);
    gunDir.set(tp.x + tvx*tof - gunOrigin.x,
               tp.y - gunOrigin.y,
               tp.z + tvz*tof - gunOrigin.z).normalize();
    // Visibly swivel PREDATOR's belly Gatling toward the target!
    if (loadout.wideCone){
      const targetH = Math.atan2(gunDir.x, gunDir.z);
      let dYaw = targetH - S.heading;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      S.gunYaw = Math.max(-0.82, Math.min(0.82, dYaw));
    }
  } else {
    const conv = loadout.isChopper ? 560 : 700;
    gunDir.set(fwd.x, -S.y/conv, fwd.z).normalize();
    if (loadout.wideCone) S.gunYaw = Math.sin(S.t * 14) * 0.34;
  }
  const rx = Math.cos(S.heading), rz = -Math.sin(S.heading);
  const gLv = loadout.gunLv || 0;
  const hasSplit = gLv >= 2 || loadout.builtInSpread;
  const coreMat = (gLv >= 3 || S.stealthT > 0) ? heavyBulletMat : bulletMat;

  if (loadout.wideCone){
    // PREDATOR: Single center rotating belly Gatling firing a WIDER cone than jets!
    const angles = gLv === 0 ? [-0.22, 0, 0.22]
      : (gLv === 1 ? [-0.32, 0, 0.32]
      : (gLv === 2 ? [-0.54, -0.26, 0, 0.26, 0.54]
      : [-0.68, -0.34, 0, 0.34, 0.68]));
    const perDmg = baseDmg * (angles.length === 3 ? 0.68 : 0.56);
    for (let ai = 0; ai < angles.length; ai++){
      const ang = angles[ai];
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const dVec = new THREE.Vector3(
        gunDir.x * ca - gunDir.z * sa,
        gunDir.y,
        gunDir.x * sa + gunDir.z * ca
      ).normalize();
      spawnBullet(gunOrigin, dVec, perDmg * (ang === 0 ? 1.15 : 0.92), ang === 0 ? coreMat : splitBulletMat);
    }
  } else if (gLv === 0 && !hasSplit){
    spawnBullet(gunOrigin, gunDir, baseDmg, coreMat);
  } else if (gLv === 1 && !hasSplit){
    const oL = new THREE.Vector3(gunOrigin.x + rx*8, gunOrigin.y, gunOrigin.z + rz*8);
    const oR = new THREE.Vector3(gunOrigin.x - rx*8, gunOrigin.y, gunOrigin.z - rz*8);
    spawnBullet(oL, gunDir, baseDmg * 0.62, coreMat);
    spawnBullet(oR, gunDir, baseDmg * 0.62, coreMat);
  } else {
    spawnBullet(gunOrigin, gunDir, baseDmg * (gLv >= 3 ? 0.85 : 0.95), coreMat);
    if (gLv >= 3){
      const oL = new THREE.Vector3(gunOrigin.x + rx*10, gunOrigin.y, gunOrigin.z + rz*10);
      const oR = new THREE.Vector3(gunOrigin.x - rx*10, gunOrigin.y, gunOrigin.z - rz*10);
      spawnBullet(oL, gunDir, baseDmg * 0.55, coreMat);
      spawnBullet(oR, gunDir, baseDmg * 0.55, coreMat);
    }
    const ang = Math.PI / 4;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    for (const sgn of [-1, 1]){
      const s = sa * sgn;
      const dSplit = new THREE.Vector3(
        gunDir.x * ca - gunDir.z * s,
        gunDir.y,
        gunDir.x * s + gunDir.z * ca
      ).normalize();
      const oWing = new THREE.Vector3(gunOrigin.x + rx*(16*sgn) - fwd.x*12, gunOrigin.y - 1, gunOrigin.z + rz*(16*sgn) - fwd.z*12);
      spawnBullet(oWing, dSplit, baseDmg * 0.58, splitBulletMat);
    }
  }
  sfx.gun();
  window.__shot = { hit: null,
    origin: [Math.round(gunOrigin.x), Math.round(gunOrigin.y), Math.round(gunOrigin.z)],
    dir: [+gunDir.x.toFixed(2), +gunDir.y.toFixed(2), +gunDir.z.toFixed(2)],
    air: airTarget ? [Math.round(airTarget.center.x), Math.round(airTarget.center.y), Math.round(airTarget.center.z)] : null };
  S.shake = Math.max(S.shake, 0.10);
}

function dropBomb(){
  if (loadout.noBombs) return;
  S.bombsDropped++;
  fwdOf(S.heading);
  const p = new THREE.Vector3(S.x, S.y - 6, S.z);
  const v = new THREE.Vector3(fwd.x*S.speed, 0, fwd.z*S.speed);
  combat.bomb(p, v);
}

function fireMissile(){
  if (!S.lock || !S.lock.alive){
    // Auto-acquire ground/flak/bunker/air target for PREDATOR (or nearest flak for jets)
    if (loadout.isChopper){
      const cands = lockCandidates();
      if (cands.length) S.lock = cands[0];
    } else {
      let best = null, bd = 1e9;
      for (const fl of flaks){
        if (!fl.alive) continue;
        const d = Math.hypot(fl.x - S.x, fl.z - S.z);
        if (d < 1000 && d < bd){ bd = d; best = fl; }
      }
      if (best) S.lock = best;
    }
  }
  fwdOf(S.heading);
  const p = new THREE.Vector3(S.x + fwd.x*20, S.y - 3, S.z + fwd.z*20);
  let dir = new THREE.Vector3(fwd.x, loadout.isChopper ? -0.14 : 0, fwd.z).normalize();
  if (S.lock && S.lock.alive){
    dir = new THREE.Vector3(
      S.lock.center.x - p.x,
      S.lock.center.y - p.y,
      S.lock.center.z - p.z
    ).normalize();
  }
  const mLv = loadout.missileLv || 0;
  const dmgBoost = S.stealthT > 0 ? 1.25 : 1.0;
  const mRadius = [95, 135, 175, 220][mLv] || 95;
  const mDmg = Math.round(([120, 150, 185, 230][mLv] || 120) * dmgBoost);
  const mBoom = [105, 135, 165, 200][mLv] || 105;
  const rx = Math.cos(S.heading), rz = -Math.sin(S.heading);
  if (mLv >= 2){
    // Twin Salvo off left & right wing pods
    for (const sgn of [-1, 1]){
      const wp = new THREE.Vector3(p.x + rx*(16*sgn), p.y - 1, p.z + rz*(16*sgn));
      combat.missile(wp, dir, S.lock, { radius: mRadius, dmg: Math.round(mDmg * 0.72), boomSize: mBoom });
    }
  } else if (loadout.isChopper){
    // Alternating Left & Right 12-tube wing missile pods
    S.mslSide = -S.mslSide;
    const wp = new THREE.Vector3(p.x + rx*(16*S.mslSide), p.y - 1, p.z + rz*(16*S.mslSide));
    combat.missile(wp, dir, S.lock, { radius: mRadius, dmg: mDmg, boomSize: mBoom });
  } else {
    combat.missile(p, dir, S.lock, { radius: mRadius, dmg: mDmg, boomSize: mBoom });
  }
  sfx.rocket();
  comms.say('missile', { index: 0 });
}

const fwd = new THREE.Vector3();
function fwdOf(h){ fwd.set(Math.sin(h), 0, Math.cos(h)); return fwd; }

/* ---------------- minimap ---------------- */
function buildMinimap(){
  const c = document.createElement('canvas');
  c.width = 112; c.height = 112;
  const g = c.getContext('2d');
  const img = g.createImageData(112, 112);
  for (let y=0;y<112;y++){
    for (let x=0;x<112;x++){
      const rgb = sampleTerrain((x/112)*WORLD, (y/112)*WORLD, x, y);
      const o = (y*112+x)*4;
      img.data[o] = rgb[0]; img.data[o+1] = rgb[1]; img.data[o+2] = rgb[2]; img.data[o+3] = 255;
    }
  }
  g.putImageData(img,0,0);
  g.strokeStyle = 'rgba(42,36,30,0.92)'; g.lineWidth = 1.4;
  for (const r of ROADS){
    g.beginPath();
    g.moveTo((r[0]/WORLD)*112, (r[1]/WORLD)*112);
    g.lineTo((r[2]/WORLD)*112, (r[3]/WORLD)*112);
    g.stroke();
  }
  for (const o of OASES){
    g.fillStyle = 'rgba(62,188,204,0.85)';
    g.beginPath(); g.arc((o.x/WORLD)*112, (o.z/WORLD)*112, 2.2, 0, Math.PI*2); g.fill();
  }
  for (const t of TOWNS){
    g.fillStyle = 'rgba(232,193,121,0.9)';
    g.fillRect((t.x/WORLD)*112-2.5, (t.z/WORLD)*112-2.5, 5, 5);
    g.strokeStyle = 'rgba(255,179,71,0.95)';
    g.strokeRect((t.x/WORLD)*112-4, (t.z/WORLD)*112-4, 8, 8);
  }
  // Bunker marker on map
  g.fillStyle = '#FF5244';
  g.fillRect((BUNKER.x/WORLD)*112-2.5, (BUNKER.z/WORLD)*112-2.5, 5, 5);
  return c;
}

/* ---------------- update ---------------- */
let pickups = [];
let lockIdx = 0;

function stepFly(dt){
  // axis note: nose on +z, +y up => +x is the LEFT wing; heading grows to the left
  let turn = 0;
  if (keys.KeyA || keys.ArrowLeft) turn -= 1;
  if (keys.KeyD || keys.ArrowRight) turn += 1;
  turn += (padState.turn || 0) + (touchState.turn || 0);
  turn = Math.max(-1, Math.min(1, turn));

  const wantBurn = !!(keys.ShiftLeft || keys.ShiftRight || padState.burn || touchState.burn);
  if (wantBurn && !S.burnLock){ if (S.band < 2) S.band = 2; }
  else if (S.band === 2) S.band = 1;
  const drain = 0.22 / (loadout.burnCap || 1);
  S.burn = Math.max(0, Math.min(1, S.burn + (S.band === 2 ? -drain : 0.17) * dt));
  if (S.burn <= 0.001){ S.burn = 0; S.burnLock = true; }
  if (S.burnLock && S.burn > 0.35) S.burnLock = false;

  // Stealth Cloak (8s active -> 60s recharge) & Chopper Dodge Roll timers
  if (S.stealthT > 0){
    S.stealthT -= dt;
    if (S.stealthT <= 0){
      S.stealthT = 0;
      S.stealthCd = (loadout.plane && loadout.plane.stealthCd) || 60.0;
      S.msg = 'STEALTH CLOAK OFFLINE · 60S RECHARGE'; S.msgT = 2.0;
    }
  } else if (S.stealthCd > 0){
    S.stealthCd = Math.max(0, S.stealthCd - dt);
  }
  if (S.rollCd > 0) S.rollCd = Math.max(0, S.rollCd - dt);
  if (S.rollT > 0){
    const dur = (loadout.plane && loadout.plane.rollDur) || 0.60;
    S.rollT = Math.max(0, S.rollT - dt);
    S.spin = S.rollDir * (1 - S.rollT / dur) * Math.PI * 2;
  } else { S.spin = 0; }
  if (S.gunVisT > 0) S.gunVisT = Math.max(0, S.gunVisT - dt);

  let target;
  if (S.frozen){
    target = 0;
  } else if (loadout.isChopper){
    // PREDATOR: S/Band 0 hovers cleanly to 0; holding W moves faster; SHIFT turbojet boost beats fastest jet!
    const holdFwd = !!(keys.KeyW || keys.ArrowUp);
    const holdBack = !!(keys.KeyS || keys.ArrowDown);
    if (S.band === 2){
      target = BANDS[2].speed * (loadout.speedMult || 1) * (loadout.boostMult || 1.24);
    } else if (holdBack){
      S.band = 0;
      target = 0;
    } else if (holdFwd){
      target = BANDS[1].speed * (loadout.speedMult || 1) * 1.12;
    } else {
      target = S.band === 0 ? 0 : BANDS[1].speed * (loadout.speedMult || 1);
    }
  } else {
    target = BANDS[S.band].speed * (loadout.speedMult || 1);
  }
  const accel = S.frozen ? 2000 : (S.band === 2 ? 1650 : (loadout.isChopper ? 520 : 320));
  S.speed += Math.sign(target - S.speed) * Math.min(Math.abs(target - S.speed), accel*dt);

  const rate = (loadout.isChopper && S.speed < 90 ? 118 : BANDS[S.band].turn) * (loadout.turnMult || 1) * Math.PI/180;
  S.heading -= turn * rate * dt;

  const bankTarget = turn * (Math.PI * (loadout.isChopper && S.speed < 80 ? 22 : 55) / 180);
  S.bank += (bankTarget - S.bank) * Math.min(1, dt*6);
  const pitchGoal = loadout.isChopper
    ? (S.band === 2 ? 0.16 : (S.speed > 120 ? 0.08 : (S.speed < 25 ? -0.02 : 0.02)))
    : (S.altBand === 2 ? 0.03 : S.altBand === 0 ? -0.03 : 0);
  S.pitch += (pitchGoal - S.pitch) * Math.min(1, dt*3.5);

  const altTarget = ALT[S.altBand];
  S.y += Math.sign(altTarget - S.y) * Math.min(Math.abs(altTarget - S.y), 55*dt);

  const fuelBurn = (loadout.isChopper && S.speed < 20) ? 0.12 : BANDS[S.band].burn;
  S.fuel = Math.max(0, S.fuel - fuelBurn * dt);
  if (S.fuel === 0 && !loadout.isChopper){ S.speed = Math.max(150, S.speed - 120*dt); }
  else if (S.fuel === 0 && loadout.isChopper){ S.speed = Math.min(S.speed, 160); }

  fwdOf(S.heading);
  const step = S.speed * dt;
  if (!S.frozen){
    S.x += fwd.x * step; S.z += fwd.z * step; S.dist += step;
    if (S.rollT > 0){
      const rx = Math.cos(S.heading), rz = -Math.sin(S.heading);
      S.x += rx * (-S.rollDir * 240) * dt;
      S.z += rz * (-S.rollDir * 240) * dt;
    }
  }

  const M = 220;
  if (S.x < M) S.x = M;
  if (S.x > WORLD-M) S.x = WORLD-M;
  if (S.z < M) S.z = M;
  if (S.z > WORLD-M) S.z = WORLD-M;

  // weapons
  S.gunCd -= dt; S.bombCd -= dt; S.missileCd -= dt;
  const gunHeld = !!keys.Space || padState.gun || touchState.gun;
  if (gunHeld && S.gunCd <= 0){ fireGun(); S.gunCd = loadout.gunRate || 0.062; }

  const bombHeld = !!keys.KeyQ || padState.bomb;
  if (bombHeld && !loadout.noBombs && S.bombCd <= 0 && S.bombs > 0){ dropBomb(); S.bombs--; S.bombCd = 0.26; }

  const missileHeld = !!keys.KeyE || padState.missile;
  if (missileHeld && !prevMissile && S.missileCd <= 0 && S.missiles > 0 && (S.lock || loadout.isChopper)){
    fireMissile(); S.missiles--; S.missileCd = loadout.isChopper ? 0.42 : 0.6;
  }
  prevMissile = missileHeld;
}

/* ---------------- landing sequence ---------------- */
function smooth(t){ return t*t*(3-2*t); }
function angLerp(a, b, t){
  let d = (b - a) % (Math.PI*2);
  if (d > Math.PI) d -= Math.PI*2;
  if (d < -Math.PI) d += Math.PI*2;
  return a + d*t;
}

function startLanding(){
  if (S.mode !== 'fly') return;
  // you can only land on the strip
  const dBase = Math.hypot(S.x - BASE.x, S.z - BASE.z);
  if (dBase > 1900){
    S.msg = 'TOO FAR FROM BASE'; S.msgT = 2.2;
    return;
  }
  S.mode = 'land';
  S.lock = null;
  S.seq = { phase: 'align', t: 0, from: { x: S.x, z: S.z, y: S.y, h: S.heading } };
  const tag = document.getElementById('landPrompt');
  if (tag) tag.classList.remove('is-on');
}

function stepLand(dt){
  const q = S.seq;
  q.t += dt;
  const dur = q.phase === 'align' ? 3.2 : q.phase === 'descend' ? 3.6 : 3.0;
  const k = smooth(Math.min(1, q.t / dur));
  let to;
  if (q.phase === 'align') to = { x: BASE.x, z: RUNWAY.z1 - 760, y: 80, h: LAND_HEADING };
  else if (q.phase === 'descend') to = { x: BASE.x, z: THRESHOLD, y: 6, h: LAND_HEADING };
  else to = { x: BASE.x, z: RUNWAY.z2 - 120, y: 6, h: LAND_HEADING };

  const fr = q.from;
  S.x = fr.x + (to.x - fr.x)*k;
  S.z = fr.z + (to.z - fr.z)*k;
  S.y = fr.y + (to.y - fr.y)*k;
  S.heading = angLerp(fr.h, to.h, k);
  S.bank *= (1 - Math.min(1, dt*4));
  S.speed = q.phase === 'rollout' ? 240*(1-k) : 250;
  S.pitch = q.phase === 'descend' ? -0.05 : 0;

  if (k >= 1){
    if (q.phase === 'align'){ q.phase = 'descend'; q.t = 0; q.from = { x: S.x, z: S.z, y: S.y, h: S.heading }; }
    else if (q.phase === 'descend'){ q.phase = 'rollout'; q.t = 0; q.from = { x: S.x, z: S.z, y: 6, h: S.heading }; }
    else {
      S.mode = 'landed'; S.speed = 0; S.seq = null; S.refuel = 0;
      applyLandingRules();
      showRearm();
    }
  }
}

function beginTakeoff(){
  hideRearm();
  S.tookOff = true;
  S.rearmed = false;
  S.mode = 'takeoff';
  S.seq = { phase: 'turn', t: 0, h0: S.heading, x: S.x, z: S.z };
}

function stepTakeoff(dt){
  const q = S.seq;
  q.t += dt;
  if (q.phase === 'turn'){
    const k = smooth(Math.min(1, q.t/2.0));
    S.heading = angLerp(q.h0, Math.PI, k);
    S.speed = 0;
    if (k >= 1){ q.phase = 'roll'; q.t = 0; q.z0 = S.z; }
  } else if (q.phase === 'roll'){
    const k = Math.min(1, q.t/3.6);
    S.speed = 420*smooth(k);
    S.z = q.z0 + (RUNWAY.z1 + 40 - q.z0)*smooth(k);
    S.y = 6;
    if (k >= 1){ q.phase = 'climb'; q.t = 0; S.y = 6; }
  } else {
    const k = Math.min(1, q.t/2.6);
    S.y = 6 + (110 - 6)*smooth(k);
    S.z -= 260*dt;
    S.speed = 300;
    if (k >= 1){
      S.mode = 'fly'; S.seq = null; S.band = 1; S.speed = 330; S.altBand = 1; S.y = ALT[1];
    }
  }
}

/* ---------------- rearm panel ---------------- */
let rearmTick = 0;
/* park the jet on the runway at the start of a sortie */
function placeAtBase(){
  S.x = BASE.x; S.z = RUNWAY.z2 - 300; S.y = 0;
  S.heading = Math.PI; S.speed = 0; S.band = 0; S.seq = null;
  S.mode = 'landed';
  S.tookOff = false;
  S.lock = null; S.burn = 1;
  resetTowns();
  if (airforce) airforce.setBonus(S.bonus);
  camPos.set(S.x, 240, S.z - 240); camLook.set(S.x, 0, S.z + 200);
  camPosCur.copy(camPos); camLookCur.copy(camLook);
  showRearm();
}

function showRearm(){
  const el = document.getElementById('rearm');
  if (el) el.classList.add('is-on');
  S.refuel = 0;
}
function hideRearm(){
  const el = document.getElementById('rearm');
  if (el) el.classList.remove('is-on');
}

function stepLanded(dt){
  const RATE = 100/7;                 // 7 seconds to a full tank / full armour
  S.fuel = Math.min(100, S.fuel + RATE*dt);
  S.armour = Math.min(loadout.maxArmour, S.armour + (loadout.maxArmour/7)*dt);
  const armPct = (S.armour / loadout.maxArmour) * 100;
  const pct = Math.round(Math.min(S.fuel, armPct));
  rearmTick += dt;
  if (rearmTick > 0.12){
    rearmTick = 0;
    const fEl = document.getElementById('reFuel');
    const aEl = document.getElementById('reArmour');
    const pEl = document.getElementById('rePct');
    const bEl = document.getElementById('btnTakeoff');
    if (fEl) fEl.style.width = Math.min(100, S.fuel) + '%';
    if (aEl) aEl.style.width = Math.min(100, armPct) + '%';
    if (pEl) pEl.textContent = pct + '%';
    if (bEl) bEl.disabled = false;               // launch whenever you like
    const finEl = document.getElementById('btnFinish');
    if (finEl) finEl.disabled = !S.tookOff;
    if (pct >= 99 && !S.rearmed){
      S.rearmed = true;
      S.bombs = loadout.maxBombs; S.missiles = loadout.maxMissiles;
      const bc = document.getElementById('reBomb');
      const mc = document.getElementById('reMsl');
      if (bc) bc.textContent = S.bombs;
      if (mc) mc.textContent = S.missiles;
    }
  }
}

/* ---------------- pickups ---------------- */
const PICK_TEX = {};
function pickupTex(kind){
  if (PICK_TEX[kind]) return PICK_TEX[kind];
  const c = document.createElement('canvas');
  c.width = 20; c.height = 20;
  const g = c.getContext('2d');
  if (kind === 'bomb'){
    g.fillStyle = '#4E5A3C'; g.fillRect(6,7,8,9);
    g.fillStyle = '#6E7B52'; g.fillRect(5,8,10,6);
    g.fillStyle = '#FFB347'; g.fillRect(6,11,8,2);
    g.fillStyle = '#2A3320'; g.fillRect(4,15,12,2);
    g.fillStyle = '#C9D0D8'; g.fillRect(9,4,2,3);
  } else if (kind === 'missile'){
    g.fillStyle = '#C9D0D8'; g.fillRect(4,8,9,4);
    g.fillStyle = '#E0574C'; g.fillRect(11,7,4,6);
    g.fillStyle = '#FFB347'; g.fillRect(2,9,2,2);
    g.fillStyle = '#8A939D'; g.fillRect(5,12,4,2);
  } else {
    g.fillStyle = '#7A5A2E'; g.fillRect(5,6,10,10);
    g.fillStyle = '#E8C179'; g.fillRect(6,7,8,3);
    g.fillStyle = '#2A1C12'; g.fillRect(7,12,6,2);
  }
  // glow ring
  g.strokeStyle = 'rgba(255,179,71,0.85)'; g.lineWidth = 1;
  g.strokeRect(1.5,1.5,17,17);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  PICK_TEX[kind] = t;
  return t;
}

function spawnPickup(x, z, kind){
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pickupTex(kind), transparent: true, depthWrite: false, fog: true }));
  s.scale.set(26, 26, 1);
  s.position.set(x, 22, z);
  scene.add(s);
  pickups.push({ sprite: s, x, z, y: 22, kind, t: Math.random()*6 });
}

function updatePickups(dt){
  for (let i=pickups.length-1;i>=0;i--){
    const p = pickups[i];
    p.t += dt;
    const dx = S.x - p.x, dy = S.y - p.y, dz = S.z - p.z;
    const d3 = Math.sqrt(dx*dx + dy*dy + dz*dz);
    let pulled = false;
    if (S.mode === 'fly' && d3 < 240){
      // magnet: the crate climbs to the airframe
      const k = Math.min(1, dt*9);
      p.x += dx*k; p.y += dy*k; p.z += dz*k;
      pulled = true;
    }
    if (!pulled) p.y = 22 + Math.sin(p.t*2.2)*6;
    p.sprite.position.set(p.x, p.y, p.z);
    if (S.mode === 'fly'){
      if (d3 < 58){
        if (p.kind === 'bomb'){
          if (loadout.noBombs) S.missiles = Math.min(loadout.maxMissiles, S.missiles + 2);
          else S.bombs = Math.min(Math.max(12, loadout.maxBombs), S.bombs + 1);
        }
        else if (p.kind === 'missile') S.missiles = Math.min(Math.max(10, loadout.maxMissiles), S.missiles + (loadout.isChopper ? 2 : 1));
        else S.fuel = Math.min(100, S.fuel + 15);
        scene.remove(p.sprite); p.sprite.material.dispose();
        pickups.splice(i, 1);
        S.pickupFlash = 1.2;
      }
    }
  }
}

/* ---------------- damage numbers ---------------- */
function addDmg(x, y, z, txt, col){
  if (loadout.hitNumbersEnabled === false) return;
  // scatter them so a burst reads as a spray of numbers, not one column
  dmgNums.push({ x: x + (Math.random()-0.5)*26, y: y + (Math.random()-0.5)*14,
                 z: z + (Math.random()-0.5)*26, txt, col, t: Math.random()*0.12 });
  if (dmgNums.length > 40) dmgNums.shift();
}

function updateDmg(dt){
  for (let i=dmgNums.length-1;i>=0;i--){
    dmgNums[i].t += dt*1.7;
    if (dmgNums[i].t >= 1) dmgNums.splice(i,1);
  }
}

function drawDmg(g){
  for (const d of dmgNums){
    const p = project(d.x, d.y, d.z);
    if (p[0] < -40 || p[0] > VW+40 || p[1] < -40 || p[1] > VH+40) continue;
    const a = 1 - d.t;
    g.globalAlpha = Math.max(0, a);
    const w = textWidth(d.txt, 2);
    drawPixelText(g, d.txt, p[0] - w/2, p[1] - 10 - d.t*16, 2, d.col);
  }
  g.globalAlpha = 1;
}

/* ---------------- player damage ---------------- */
function playerHit(dmg){
  if (S.mode !== 'fly' && S.mode !== 'land') return;
  if (S.rollT > 0) return; // Dodge roll i-frames!
  const finalDmg = S.stealthT > 0 ? dmg * 0.5 : dmg; // 50% less damage during [R] Stealth!
  S.armour = Math.max(0, S.armour - finalDmg);
  S.hitFlash = 1;
  S.shake = Math.max(S.shake, 0.45);
  if (S.armour <= 0) recoverAtBase('AIRFRAME LOST');
  else if (S.armour < loadout.maxArmour * 0.35){
    sfx.lowHull();
    comms.say('low_hp');
  }
}

function failMission(){
  S.failed = true;
}

function recoverAtBase(reason){
  S.deaths += 1;
  if (S.deaths >= 3){
    // third airframe lost: the sortie is over and nothing is banked
    S.bonus = 0; S.townsDone = 0;
    if (airforce) airforce.setBonus(0);
    combat.blast(S.x, S.y, S.z, 220);
    S.shake = 1;
    S.mode = 'dead'; S.deadT = 1.9; S.failed = true;
    S.msg = 'MISSION FAILED'; S.msgT = 4;
    hideRearm();
    comms.say('fail', { force: true, prio: 3 });
    return;
  }
  S.bonus = 0; S.townsDone = 0;
  if (airforce) airforce.setBonus(0);
  combat.blast(S.x, S.y, S.z, 190);
  S.shake = 1;
  S.lock = null; S.lockList = 0;
  S.msg = reason; S.msgT = 3.4;
  // tumble for a moment, then the ground crew has you on the runway
  S.mode = 'dead';
  S.deadT = 1.6;
  hideRearm();
  comms.say('death', { force: true, prio: 3 });
}

function respawnLanded(){
  S.x = BASE.x; S.z = RUNWAY.z2 - 300; S.y = 0;
  S.heading = Math.PI; S.speed = 0; S.band = 0; S.seq = null;
  S.mode = 'landed';
  S.armour = Math.max(25, Math.round(loadout.maxArmour*0.45));
  S.fuel = Math.max(40, S.fuel);
  S.burn = 1; S.lock = null; S.hitFlash = 0;
  camPos.set(S.x, 240, S.z - 240); camLook.set(S.x, 0, S.z + 200);
  camPosCur.copy(camPos); camLookCur.copy(camLook);
  showRearm();
}

function stepDead(dt){
  S.deadT -= dt;
  S.speed *= 0.965;
  S.x += Math.sin(S.heading) * S.speed * dt;
  S.z += Math.cos(S.heading) * S.speed * dt;
  S.y = Math.max(0, S.y - 55*dt);
  S.heading += 0.9*dt;
  S.bank = Math.min(1.2, S.bank + dt*1.6);
  S.shake = Math.max(S.shake*0.9, 0);
  if (Math.random() < 0.5) combat.blast(S.x, S.y + 4, S.z, 26);
  if (S.deadT <= 0){
    if (S.failed) finishRun(false, true);
    else respawnLanded();
  }
}

let MISSILE_TEX = null;
function missileTex(){
  if (MISSILE_TEX) return MISSILE_TEX;
  const c = document.createElement('canvas'); c.width = 14; c.height = 8;
  const g = c.getContext('2d');
  g.fillStyle = '#C9D0D8'; g.fillRect(3,3,7,2);
  g.fillStyle = '#E0574C'; g.fillRect(9,2,4,4);
  g.fillStyle = '#FFB347'; g.fillRect(13,3,1,2);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  MISSILE_TEX = t;
  return t;
}

function spawnEnemyMissile(j){
  const dir = new THREE.Vector3(S.x - j.x, S.y - j.y, S.z - j.z).normalize();
  sfx.alarm();
  const pos = new THREE.Vector3(j.x + dir.x*24, j.y, j.z + dir.z*24);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: missileTex(), transparent: true, depthWrite: false, fog: true }));
  sp.scale.set(18, 18, 1);
  sp.position.copy(pos);
  scene.add(sp);
  jMissiles.push({ sprite: sp, pos, vel: dir.multiplyScalar(520), life: 9 });
}

function updateEnemyMissiles(dt){
  for (let i=jMissiles.length-1;i>=0;i--){
    const m = jMissiles[i];
    m.life -= dt;
    const want = new THREE.Vector3(S.x - m.pos.x, S.y - m.pos.y, S.z - m.pos.z).normalize().multiplyScalar(520);
    m.vel.lerp(want, Math.min(1, dt*1.6));
    m.pos.addScaledVector(m.vel, dt);
    m.sprite.position.copy(m.pos);
    if (Math.random() < 0.6) combat.puff(m.pos.x, m.pos.y, m.pos.z, 12, 0.6);
    const d = Math.hypot(S.x - m.pos.x, S.y - m.pos.y, S.z - m.pos.z);
    if (d < 36 || m.life <= 0){
      if (d < 36) playerHit(16);
      combat.blast(m.pos.x, m.pos.y, m.pos.z, 60);
      scene.remove(m.sprite); m.sprite.material.dispose();
      jMissiles.splice(i,1);
    }
  }
}

/* ---------------- lock ---------------- */
function lockCandidates(){
  fwdOf(S.heading);
  const out = [];
  const all = targets.concat(airforce.jets.filter(j => j.alive)).concat(flaks.filter(x => x.alive)).concat(bunker && bunker.alive ? [bunker] : []);
  for (const t of all){
    if (!t.alive) continue;
    const dx = t.center.x - S.x, dz = t.center.z - S.z;
    const d = Math.hypot(dx, dz);
    if (t.isFlak){
      // turrets are small ground clutter: they win the lock unless they are well behind you
      if (d > 1400 || d < 40) continue;
      const dot = (dx/d)*fwd.x + (dz/d)*fwd.z;
      if (dot < 0.35 && d > 620) continue;
    } else if (t.isAir){
      if (d > 1600 || d < 40) continue;
      const dot = (dx/d)*fwd.x + (dz/d)*fwd.z;
      if (dot < 0.55) continue;      // wide cone: aircraft are fast and come from the sides
    } else {
      if (d > (loadout.isChopper ? 1700 : 1500) || d < 60) continue;
      const dot = (dx/d)*fwd.x + (dz/d)*fwd.z;
      if (dot < (loadout.isChopper ? 0.45 : 0.90)) continue;
    }
    out.push({ t, d });
  }
  const rank = o => o.t.isFlak ? 0 : (o.t.isAir ? 1 : 2);
  out.sort((a,b) => (rank(a) - rank(b)) || (a.d - b.d));
  return out.map(o => o.t);
}

function updateLock(){
  if (S.lock && !S.lock.alive) S.lock = null;
  const list = lockCandidates();
  const first = list[0] || null;
  const prev = S.lock;
  // drop a lock that has left range or the cone, otherwise the gun keeps aiming at a ghost
  if (S.lock && list.indexOf(S.lock) < 0) S.lock = null;
  // a live turret always takes the lock back from buildings and aircraft
  if (!S.lock) S.lock = first;
  else if (first && first.isFlak && !S.lock.isFlak) S.lock = first;
  if (S.lock && S.lock !== prev) sfx.lock();
  S.lockList = list.length;
  S.lockIdx = list.indexOf(S.lock);
}

function cycleLock(){
  const list = lockCandidates();
  if (!list.length){ S.lock = null; return; }
  const i = list.indexOf(S.lock);
  S.lock = list[(i + 1) % list.length];
}

/* ---------------- shared per-frame ---------------- */
function update(dt){
  const pad = pollPad();
  if (pad){ padState = pad; padEdge(pad); } else padState.connected = false;

  if (S.mode === 'fly') stepFly(dt);
  else if (S.mode === 'land') stepLand(dt);
  else if (S.mode === 'landed') stepLanded(dt);
  else if (S.mode === 'takeoff') stepTakeoff(dt);
  else if (S.mode === 'dead') stepDead(dt);

  updatePickups(dt);
  updateBullets(dt);
  updateLock();
  checkObjectives(dt);

  const near = Math.hypot(S.x - BASE.x, S.z - BASE.z) < 1700;
  S.nearBase = near && S.mode === 'fly';
  const tag = document.getElementById('landPrompt');
  if (tag) tag.classList.toggle('is-on', !!S.nearBase);

  // model
  jet.group.position.set(S.x, S.y, S.z);
  jet.group.scale.setScalar(loadout.isChopper ? 1.50 : 1.55);
  jet.group.rotation.y = S.heading;
  jet.bank.rotation.z = S.bank + S.spin;
  jet.bank.rotation.x = S.pitch;

  if (loadout.isChopper){
    animateRotorcraft(jet.group, dt, {
      rpm: S.mode === 'landed' ? 0.25 : (S.band === 2 ? 1.45 : 1.05),
      gunYaw: S.gunYaw,
      firing: S.gunVisT > 0
    });
    setStealthVisual(jet.group, S.stealthT > 0, S.t);
  }

  const dmgFrac = S.armour / loadout.maxArmour;
  const smoking = dmgFrac < 0.30;
  const engineOut = dmgFrac < 0.10;

  for (let i=0;i<flames.length;i++){
    const fl = flames[i];
    // left engine (flames[0]) dies first at 10% hull
    fl.visible = !(engineOut && i === 0);
    if (!fl.visible) continue;
    const base = S.band === 2 ? 2.0 : (S.band === 1 ? 1.0 : 0.6);
    const flick = 0.9 + Math.random()*0.2;
    fl.scale.set(1, 1, base*flick);
    fl.material.opacity = engineOut ? 0.4 : (S.band === 2 ? 0.92 : (S.band === 1 ? 0.55 : 0.35));
  }

  // damage smoke: a thin trail at 30%, a thick one from the dead engine at 10%
  if (smoking && (S.mode === 'fly' || S.mode === 'takeoff' || S.mode === 'dead')){
    smokeT -= dt;
    if (smokeT <= 0){
      smokeT = engineOut ? 0.045 : 0.085;
      const side = engineOut ? -6.5 : (Math.random() < 0.5 ? -6.5 : 6.5);
      const lz = -44;
      const px = S.x + Math.cos(S.heading)*side + Math.sin(S.heading)*lz;
      const pz = S.z - Math.sin(S.heading)*side + Math.cos(S.heading)*lz;
      combat.puff(px, S.y + (Math.random()-0.5)*3, pz, engineOut ? 26 : 18, engineOut ? 1.5 : 1.1);
      if (engineOut && Math.random() < 0.35) combat.puff(px, S.y, pz, 12, 0.6);
    }
    if (engineOut) S.heading += 0.10 * dt;      // asymmetric thrust: it yaws right
  }

  // engine audio follows throttle and speed
  sfx.engineSet(S.band === 2 ? 1 : (S.band === 1 ? 0.45 : 0.15), S.speed);

  shadow.position.set(S.x, 0.6, S.z);
  const shk = 0.55 + (S.y/220)*0.9;
  shadow.scale.set(shk, shk, 1);
  shadow.material.opacity = Math.max(0.14, 0.6 - S.y/400);

  // camera
  S.zoom += (S.zoomTarget - S.zoom) * Math.min(1, dt*7);
  if (S.zoomHud > 0) S.zoomHud = Math.max(0, S.zoomHud - dt);
  const grounds = (S.mode === 'land' || S.mode === 'landed' || S.mode === 'takeoff');
  const zoom = grounds ? 0.9 : BANDS[S.band].zoom;
  const z = S.zoom;
  const back = (grounds ? 300 : 400)*zoom*z;
  const up = (grounds ? 300 : 720)*zoom*z;
  const ahead = (grounds ? 260 : 340)*z;
  camPos.set(S.x - fwd.x*back, S.y + up, S.z - fwd.z*back);
  camLook.set(S.x + fwd.x*ahead, 0, S.z + fwd.z*ahead);
  const kp = 1 - Math.exp(-4.5*dt);
  const kl = 1 - Math.exp(-7*dt);
  camPosCur.lerp(camPos, kp);
  camLookCur.lerp(camLook, kl);
  camera.position.copy(camPosCur);
  if (S.shake > 0){
    S.shake = Math.max(0, S.shake - dt*2.4);
    if (loadout.shakeEnabled !== false){
      const a = S.shake * 5;
      camera.position.x += (Math.random()-0.5)*a;
      camera.position.y += (Math.random()-0.5)*a;
      camera.position.z += (Math.random()-0.5)*a;
    }
  }
  camera.lookAt(camLookCur);

  if (S.pickupFlash > 0) S.pickupFlash = Math.max(0, S.pickupFlash - dt*2);
  if (S.hitFlash > 0) S.hitFlash = Math.max(0, S.hitFlash - dt*1.6);
  updateDmg(dt);
  if (S.msgT > 0) S.msgT = Math.max(0, S.msgT - dt);

  const liveTargets = targets.concat(airforce.jets.filter(j => j.alive)).concat(flaks.filter(f => f.alive)).concat(bunker && bunker.alive ? [bunker] : []);
  updateFlaks(dt);
  combat.update(dt, { targets: liveTargets, onBlast });

  airforce.update(dt, {
    player: { x: S.x, y: S.y, z: S.z },
    base: { x: BASE.x, z: BASE.z, r: 1700 },
    onPlayerHit: playerHit,
    spawnMissile: spawnEnemyMissile,
    tracer: (j) => combat.tracer(j.x, j.y, j.z, S.x, S.y, S.z, 'red')
  });
  updateEnemyMissiles(dt);
}

/* ---------------- objectives ---------------- */
function nearEdge(){
  const m = 700;
  return S.x < m || S.z < m || S.x > WORLD - m || S.z > WORLD - m;
}

function checkObjectives(dt){
  if (extracted) return;
  if (S.mode !== 'fly') return;
  if (bunker && !bunker.alive && nearEdge()){
    extracted = true;
    S.msg = 'EXTRACTED — MISSION COMPLETE'; S.msgT = 5;
    S.missionComplete = true;
    comms.say('win', { force: true, prio: 3 });
    finishRun(true);
  }
}

/* ---------------- HUD ---------------- */
function hudPanel(g, x, y, w, h, border, accent){
  g.fillStyle = 'rgba(7,12,18,0.78)';
  g.fillRect(x, y, w, h);
  g.fillStyle = border || '#243444';
  g.fillRect(x, y, w, 1); g.fillRect(x, y+h-1, w, 1);
  g.fillRect(x, y, 1, h); g.fillRect(x+w-1, y, 1, h);
  if (accent){
    g.fillStyle = accent;
    g.fillRect(x, y, 4, 1); g.fillRect(x, y, 1, 4);
    g.fillRect(x+w-4, y, 4, 1); g.fillRect(x+w-1, y, 1, 4);
    g.fillRect(x, y+h-1, 4, 1); g.fillRect(x, y+h-4, 1, 4);
    g.fillRect(x+w-4, y+h-1, 4, 1); g.fillRect(x+w-1, y+h-4, 1, 4);
  }
}

function drawMiniJetHud(g, x, y, alive){
  const body = alive ? '#E8F1F8' : '#26303A';
  const wing = alive ? '#9FB3C8' : '#1A222A';
  const tip  = alive ? '#E0574C' : '#3A2426';
  g.fillStyle = body; g.fillRect(x+4, y, 1, 2); g.fillRect(x+3, y+2, 3, 2); g.fillRect(x+2, y+4, 5, 2); g.fillRect(x+3, y+6, 3, 2);
  g.fillStyle = wing; g.fillRect(x+1, y+5, 7, 2); g.fillRect(x+2, y+8, 5, 1);
  g.fillStyle = tip;  g.fillRect(x, y+6, 2, 1); g.fillRect(x+7, y+6, 2, 1);
  g.fillStyle = alive ? '#63D8FF' : '#24323D'; g.fillRect(x+4, y+3, 1, 2);
}

function bar(g, x, y, w, h, pct, col){
  const p = Math.max(0, Math.min(1, pct));
  g.fillStyle = '#0C131B'; g.fillRect(x, y, w, h);
  g.fillStyle = '#243444'; g.fillRect(x, y, w, 1); g.fillRect(x, y+h-1, w, 1);
  const fw = Math.max(0, Math.round((w-2)*p));
  g.fillStyle = col;
  g.fillRect(x+1, y+1, fw, h-2);
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.fillRect(x+1, y+1, fw, 1);
  g.fillStyle = 'rgba(7,12,18,0.55)';
  for (let sx = x+10; sx < x+w-1; sx += 10) g.fillRect(sx, y+1, 1, h-2);
}

function project(wx, wy, wz){
  tmpV.set(wx, wy, wz).project(camera);
  return [ (tmpV.x*0.5+0.5)*VW, (-tmpV.y*0.5+0.5)*VH ];
}

function drawHUD(){
  const g = hctx;
  g.imageSmoothingEnabled = false;
  g.clearRect(0,0,VW,VH);
  const SH = '#05080E';

  const townsLeft = 3 - S.townsDone;
  const bunkerUp = !!(bunker && bunker.alive);
  const doneTowns = townsLeft <= 0;
  const extraRows = (S.destroyed > 0 ? 1 : 0) + (S.airKills > 0 ? 1 : 0);

  // Top-left tactical mission box
  hudPanel(g, 6, 6, 152, 74 + extraRows * 10, '#243444', '#FFB347');
  drawPixelText(g, 'OPERATION SANDSTORM', 12, 11, 1, '#FFB347', SH);
  g.fillStyle = '#243444'; g.fillRect(11, 20, 140, 1);

  drawPixelText(g, (doneTowns ? 'TOWNS  ' : 'DESTROY TOWNS ') + Math.min(3, S.townsDone) + '/3',
                12, 24, 1, doneTowns ? '#7FD08B' : '#CFE0F0', SH);
  drawPixelText(g, 'FLAK GUNS ' + flaks.filter(f => f.alive).length + '/' + flaks.length, 12, 34, 1,
                flaks.filter(f => f.alive).length ? '#CFE0F0' : '#7FD08B', SH);
  drawPixelText(g, doneTowns ? (bunkerUp ? 'COMMAND BUNKER' : 'BUNKER DOWN') : 'COMMAND BUNKER',
                12, 44, 1, !doneTowns ? '#7A8C9E' : (bunkerUp ? '#FFB347' : '#7FD08B'), SH);
  drawPixelText(g, 'EXTRACT AT EDGE', 12, 54, 1,
                (!bunkerUp && doneTowns) ? '#FFB347' : '#7A8C9E', SH);
  let yCur = 66;
  if (S.destroyed > 0){ drawPixelText(g, 'STRUCTURES ' + S.destroyed, 12, yCur, 1, '#7FD08B', SH); yCur += 10; }
  if (S.airKills > 0){ drawPixelText(g, 'AIR KILLS ' + S.airKills, 12, yCur, 1, '#FFD27A', SH); yCur += 10; }
  drawPixelText(g, 'BONUS ' + S.bonus + '%', 12, yCur, 1, S.bonus > 0 ? '#FFB347' : '#8FA3B8', SH);

  // Top-right flight telemetry + mini-jet airframes box
  const hdg = ((S.heading*180/Math.PI)%360+360)%360;
  const planeLabel = (loadout.plane && loadout.plane.name) || 'KESTREL PX-01';
  const planeCol = (loadout.plane && loadout.plane.accent) || '#63E0FF';
  hudPanel(g, VW - 104, 6, 98, 84, '#243444', planeCol);
  drawPixelText(g, planeLabel, VW - 98, 10, 1, planeCol, SH);
  g.fillStyle = '#243444'; g.fillRect(VW - 98, 19, 86, 1);
  drawPixelText(g, 'HDG', VW - 98, 25, 1, '#7A8C9E', SH);
  drawPixelText(g, String(Math.round(hdg)).padStart(3,'0'), VW - 70, 23, 2, '#FFFFFF', SH);
  g.fillStyle = '#243444'; g.fillRect(VW - 98, 40, 86, 1);
  drawPixelText(g, (loadout.isChopper && S.speed < 10) ? 'SPD HOV' : ('SPD ' + String(Math.round(S.speed)).padStart(3,' ')), VW - 98, 44, 1, (loadout.isChopper && S.speed < 10) ? '#C46BFF' : '#CFE0F0', SH);
  drawPixelText(g, 'ALT ' + ALT_NAMES[S.altBand], VW - 98, 54, 1, '#CFE0F0', SH);
  if (padState.connected) drawPixelText(g, 'PAD', VW - 32, 54, 1, '#7FD08B', SH);

  const lives = Math.max(0, 3 - S.deaths);
  drawPixelText(g, 'JET', VW - 98, 68, 1, '#7A8C9E', SH);
  for (let i=0;i<3;i++){
    drawMiniJetHud(g, VW - 72 + i*14, 66, i < lives);
  }
  if (S.zoomHud > 0){
    const txt = 'CAM ' + S.zoom.toFixed(2) + 'X';
    drawPixelText(g, txt, VW - 12 - textWidth(txt,1), 94, 1, '#FFB347', SH);
  }

  // Center crosshair reticle
  g.fillStyle = 'rgba(255,179,71,0.92)';
  g.fillRect(VW/2-8, VH/2, 5, 1);
  g.fillRect(VW/2+3, VH/2, 5, 1);
  g.fillRect(VW/2, VH/2-8, 1, 5);
  g.fillRect(VW/2, VH/2+3, 1, 5);

  // bomb impact marker (hidden for PREDATOR since it carries no bombs)
  if (!loadout.noBombs){
    const fall = Math.sqrt(2*Math.max(10,S.y)/220);
    const bx = S.x + fwd.x*S.speed*fall, bz = S.z + fwd.z*S.speed*fall;
    const p = project(bx, 0, bz);
    if (p[0] > 0 && p[0] < VW && p[1] > 0 && p[1] < VH){
      g.fillStyle = 'rgba(224,87,76,0.95)';
      g.fillRect(p[0]-5, p[1]-5, 3, 3); g.fillRect(p[0]+3, p[1]+3, 3, 3);
      g.fillRect(p[0]-5, p[1]+3, 3, 3); g.fillRect(p[0]+3, p[1]-5, 3, 3);
    }
  }

  // lock box on the locked target
  if (S.lock && S.lock.alive){
    const lp = project(S.lock.center.x, S.lock.h*0.6, S.lock.center.z);
    if (lp[0] > 8 && lp[0] < VW-8 && lp[1] > 8 && lp[1] < VH-8){
      g.strokeStyle = 'rgba(255,179,71,0.98)';
      g.lineWidth = 1.5;
      const s2 = 10;
      g.beginPath();
      g.moveTo(lp[0]-s2, lp[1]-s2+4); g.lineTo(lp[0]-s2, lp[1]-s2); g.lineTo(lp[0]-s2+4, lp[1]-s2);
      g.moveTo(lp[0]+s2-4, lp[1]-s2); g.lineTo(lp[0]+s2, lp[1]-s2); g.lineTo(lp[0]+s2, lp[1]-s2+4);
      g.moveTo(lp[0]-s2, lp[1]+s2-4); g.lineTo(lp[0]-s2, lp[1]+s2); g.lineTo(lp[0]-s2+4, lp[1]+s2);
      g.moveTo(lp[0]+s2-4, lp[1]+s2); g.lineTo(lp[0]+s2, lp[1]+s2); g.lineTo(lp[0]+s2, lp[1]+s2-4);
      g.stroke();
      if (S.missiles > 0) drawPixelText(g, 'LOCK ' + (S.lockIdx+1) + '/' + (S.lockList||1) + ' [F]', lp[0]-20, lp[1]-20, 1, '#FFB347', SH);
    }
  }

  // Bottom-left instruments panel (unified with Arcade cockpit panel)
  const bxL = 12, byL = VH - 56;
  hudPanel(g, 6, VH - 62, 194, 56, '#243444', '#FFB347');
  drawPixelText(g, 'ARMOUR', bxL, byL, 1, '#9FB3C8', SH);
  bar(g, bxL+44, byL, 102, 7, S.armour/loadout.maxArmour, S.armour > 55 ? '#6CE08A' : (S.armour > 25 ? '#FFB347' : '#FF483E'));
  drawPixelText(g, String(Math.max(0, Math.round(S.armour))).padStart(3,' '), bxL+152, byL, 1, '#CFE0F0', SH);

  drawPixelText(g, 'FUEL', bxL, byL+12, 1, '#9FB3C8', SH);
  bar(g, bxL+44, byL+12, 102, 7, S.fuel/100, S.fuel > 25 ? '#FFB347' : '#FF483E');
  drawPixelText(g, String(Math.max(0, Math.round(S.fuel))).padStart(3,' '), bxL+152, byL+12, 1, '#FFE08A', SH);

  drawPixelText(g, 'BURN', bxL, byL+24, 1, '#9FB3C8', SH);
  bar(g, bxL+44, byL+24, 102, 6, S.burn, S.burn > 0.25 ? '#63E0FF' : '#FF483E');

  g.fillStyle = '#243444'; g.fillRect(bxL, byL+34, 180, 1);
  const gunTag = loadout.isChopper
    ? ('GAT L' + (loadout.gunLv || 0))
    : ((loadout.gunLv >= 2 || loadout.builtInSpread) ? ('GUN L' + Math.max(2, loadout.gunLv)) : (loadout.gunLv ? 'GUN L1' : 'GUN INF'));
  drawPixelText(g, gunTag, bxL, byL+39, 1, (loadout.gunLv >= 2 || loadout.builtInSpread) ? '#FFD666' : '#CFE0F0', SH);
  if (loadout.noBombs){
    const rdy = S.rollCd <= 0;
    drawPixelText(g, rdy ? 'ROLL [Q]' : ('ROLL ' + Math.ceil(S.rollCd) + 'S'), bxL+52, byL+39, 1, rdy ? '#63E0FF' : '#8FA3B8', SH);
  } else {
    drawPixelText(g, 'BMB ' + S.bombs + ' [Q]', bxL+54, byL+39, 1, S.bombs ? '#FFB347' : '#FF5244', SH);
  }
  drawPixelText(g, 'MSL ' + S.missiles + ' [E]', bxL+120, byL+39, 1, S.missiles ? '#63E0FF' : '#FF5244', SH);

  // PREDATOR [R] Stealth Cloak status badge above cockpit panel
  if (loadout.isChopper){
    const stAct = S.stealthT > 0, stRdy = !stAct && S.stealthCd <= 0;
    const stTxt = stAct
      ? ('CLOAK ' + S.stealthT.toFixed(1) + 'S  -50%DMG +25%ATK')
      : (stRdy ? 'STEALTH READY [R]  (8S)' : ('STEALTH RECHARGE ' + Math.ceil(S.stealthCd) + 'S'));
    const stCol = stAct ? '#E4B8FF' : (stRdy ? '#C46BFF' : '#8FA3B8');
    const stBorder = stAct ? '#E4B8FF' : (stRdy ? '#C46BFF' : '#243444');
    hudPanel(g, 6, VH - 80, 194, 15, stBorder, stCol);
    drawPixelText(g, stTxt, 12, VH - 76, 1, stCol, SH);
  }

  // Bottom-right Cockpit ATC Spinning Sweep Radar OR Full Tactical Valley Map (toggle with [C]!)
  const ms = 98, mx = VW - ms - 8, my = VH - ms - 8;
  const isRadar = S.scopeMode !== 'map';
  hudPanel(g, mx - 4, my - 13, ms + 8, ms + 17, isRadar ? '#1D4230' : '#243444', isRadar ? '#3CF28C' : '#63E0FF');
  drawPixelText(g, isRadar ? 'RADAR [C]' : 'MAP [C]', mx, my - 10, 1, isRadar ? '#4CFF9A' : '#63E0FF', SH);
  const rngTxt = isRadar ? '4.8KM' : '12KM';
  drawPixelText(g, rngTxt, mx + ms - textWidth(rngTxt, 1), my - 10, 1, isRadar ? '#2EB86A' : '#9FB3C8', SH);

  if (isRadar){
    const cx = mx + ms / 2, cy = my + ms / 2, rad = ms / 2 - 3;
    const RADAR_R = 4800;
    const sweepAng = ((S.t * 2.45) % (Math.PI * 2)) - Math.PI / 2; // clockwise from 12 o'clock

    // Circular phosphor-green ATC CRT screen
    g.save();
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#04120A'; g.fillRect(mx, my, ms, ms);

    // Subtle forward 60-degree nose lock cone (heading-up)
    g.fillStyle = 'rgba(60,242,140,0.06)';
    g.beginPath(); g.moveTo(cx, cy);
    g.arc(cx, cy, rad, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52);
    g.closePath(); g.fill();

    // Concentric range circles (33%, 66%, 100%)
    g.strokeStyle = 'rgba(54,196,112,0.28)'; g.lineWidth = 1;
    for (const f of [0.33, 0.66, 0.99]){
      g.beginPath(); g.arc(cx, cy, rad * f, 0, Math.PI * 2); g.stroke();
    }
    // Crosshairs + 45-deg tick lines
    g.strokeStyle = 'rgba(54,196,112,0.22)';
    g.beginPath();
    g.moveTo(cx - rad, cy); g.lineTo(cx + rad, cy);
    g.moveTo(cx, cy - rad); g.lineTo(cx, cy + rad);
    g.stroke();

    // Spinning phosphor sweep wedge trail (10 layered fading slices behind the clock arm!)
    const trailArc = 1.05;
    for (let s = 0; s < 10; s++){
      const a0 = sweepAng - (s / 10) * trailArc;
      const a1 = sweepAng - ((s + 1) / 10) * trailArc;
      g.fillStyle = 'rgba(68,255,148,' + (0.22 * Math.pow(1 - s / 10, 1.8)).toFixed(3) + ')';
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, rad, a1, a0); g.closePath(); g.fill();
    }
    // Crisp luminous leading sweep arm
    g.strokeStyle = '#74FFB0'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(sweepAng) * rad, cy + Math.sin(sweepAng) * rad);
    g.stroke();

    // Helper: project world (wx, wz) onto heading-up PPI radar with sweep-ping brightness!
    const sh = Math.sin(S.heading), ch = Math.cos(S.heading);
    const plotContact = (wx, wz, kind, col, isEdgePin) => {
      const dx = wx - S.x, dz = wz - S.z;
      const fwdD = dx * sh + dz * ch;
      const rightD = -dx * ch + dz * sh;
      const dist = Math.hypot(rightD, fwdD);
      const norm = dist / RADAR_R;
      if (norm > 1 && !isEdgePin) return;
      const cl = Math.min(0.94, norm);
      const ux = dist > 0.1 ? rightD / dist : 0;
      const uy = dist > 0.1 ? -fwdD / dist : 0;
      const px = cx + ux * cl * rad;
      const py = cy + uy * cl * rad;

      // Phosphor persistence: flares bright right as the sweep passes, then gently decays!
      const blipAng = Math.atan2(py - cy, px - cx);
      let diff = (sweepAng - blipAng) % (Math.PI * 2);
      if (diff < 0) diff += Math.PI * 2;
      const ping = Math.exp(-diff * 1.15);
      g.globalAlpha = Math.min(1, (norm > 1 ? 0.55 : 0.44) + ping * 0.62);

      if (kind === 'air'){
        if (ping > 0.55){
          g.strokeStyle = col; g.lineWidth = 1;
          g.beginPath(); g.arc(px, py, 3.6 + (1 - ping) * 3, 0, Math.PI * 2); g.stroke();
        }
        g.fillStyle = col;
        g.fillRect(px - 1.5, py - 1.5, 3, 3);
      } else if (kind === 'flak'){
        g.fillStyle = col;
        g.beginPath(); g.moveTo(px, py - 2.5); g.lineTo(px + 2.5, py + 2); g.lineTo(px - 2.5, py + 2); g.closePath(); g.fill();
      } else if (kind === 'town'){
        g.strokeStyle = col; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(px, py - 3.5); g.lineTo(px + 3.5, py); g.lineTo(px, py + 3.5); g.lineTo(px - 3.5, py); g.closePath(); g.stroke();
      } else if (kind === 'bunker'){
        g.fillStyle = col; g.fillRect(px - 2.5, py - 2.5, 5, 5);
        g.strokeStyle = '#FFFFFF'; g.lineWidth = 0.8; g.strokeRect(px - 3.2, py - 3.2, 6.4, 6.4);
      } else if (kind === 'base'){
        g.fillStyle = col;
        g.fillRect(px - 3, py - 1, 6, 2); g.fillRect(px - 1, py - 3, 2, 6);
      }
      g.globalAlpha = 1;
    };

    // Plot Home Base, uncleared Towns, Command Bunker, live Flak, and enemy fighters
    plotContact(BASE.x, BASE.z, 'base', '#6CE08A', true);
    for (let ti = 0; ti < TOWNS.length; ti++){
      if (!townCleared[ti]) plotContact(TOWNS[ti].x, TOWNS[ti].z, 'town', '#FFB347', true);
    }
    if (bunker && bunker.alive) plotContact(BUNKER.x, BUNKER.z, 'bunker', '#FF483E', true);
    for (const fl of flaks){ if (fl.alive) plotContact(fl.x, fl.z, 'flak', '#FFB347', false); }
    for (const j of airforce.jets){
      if (j.alive) plotContact(j.x, j.z, 'air', j.kind === 'stealth' ? '#E090FF' : '#FF483E', false);
    }

    // Center player chevron (always nose-up on heading-up cockpit radar!)
    g.fillStyle = loadout.isChopper ? '#E4B8FF' : '#8EF0FF';
    g.beginPath();
    g.moveTo(cx, cy - 4.5); g.lineTo(cx + 3.2, cy + 3); g.lineTo(cx, cy + 1.2); g.lineTo(cx - 3.2, cy + 3);
    g.closePath(); g.fill();
    g.restore();

    // Outer metallic radar bezel + rotating True-North 'N' indicator pip
    g.strokeStyle = '#2E6E4A'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.stroke();
    const northAng = Math.atan2(Math.cos(S.heading), -Math.sin(S.heading));
    const nx = cx + Math.cos(northAng) * (rad - 1);
    const ny = cy + Math.sin(northAng) * (rad - 1);
    g.fillStyle = '#071A10'; g.fillRect(nx - 4, ny - 4, 8, 8);
    drawPixelText(g, 'N', Math.round(nx - 2), Math.round(ny - 3), 1, '#FFB347', SH);
  } else {
    // Full-valley 12KM Tactical Map view (toggled with [C])
    g.globalAlpha = 0.96;
    g.drawImage(minimap, mx, my, ms, ms);
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(36,52,68,0.95)';
    g.strokeRect(mx-0.5, my-0.5, ms+1, ms+1);
    for (const t of targets){
      if (!t.alive) continue;
      g.fillStyle = 'rgba(224,87,76,0.9)';
      g.fillRect(mx + (t.center.x/WORLD)*ms - 1, my + (t.center.z/WORLD)*ms - 1, 2, 2);
    }
    g.fillStyle = '#7FD08B';
    g.fillRect(mx + (BASE.x/WORLD)*ms - 2, my + (BASE.z/WORLD)*ms - 2, 4, 4);
    for (const j of airforce.jets){
      if (!j.alive) continue;
      g.fillStyle = j.kind === 'stealth' ? '#E0A0FF' : '#FF483E';
      g.fillRect(mx + (j.x/WORLD)*ms - 1.5, my + (j.z/WORLD)*ms - 1.5, 3, 3);
    }
    const pxm = mx + (S.x/WORLD)*ms, pym = my + (S.z/WORLD)*ms;
    g.fillStyle = '#FFB347';
    g.save();
    g.translate(pxm, pym);
    g.rotate(Math.atan2(Math.sin(S.heading), -Math.cos(S.heading)));
    g.beginPath(); g.moveTo(0,-4.5); g.lineTo(3.2,4); g.lineTo(0,2); g.lineTo(-3.2,4); g.closePath(); g.fill();
    g.restore();
  }

  // bandit warning
  let nearest = 1e9, stealthNear = false, nearestJet = null;
  for (const j of airforce.jets){
    if (!j.alive) continue;
    const d = Math.hypot(j.x - S.x, j.z - S.z);
    if (d < nearest){ nearest = d; stealthNear = j.kind === 'stealth'; nearestJet = j; }
  }
  if (nearestJet && nearest < 2200 && S.mode === 'fly'){
    const p = project(nearestJet.x, nearestJet.y, nearestJet.z);
    const off = p[0] < 10 || p[0] > VW-10 || p[1] < 10 || p[1] > VH-10;
    if (off){
      const cx2 = Math.max(10, Math.min(VW-10, p[0]));
      const cy2 = Math.max(10, Math.min(VH-10, p[1]));
      g.fillStyle = nearestJet.kind === 'stealth' ? '#E0A0FF' : '#E0574C';
      g.beginPath();
      g.moveTo(cx2, cy2-5); g.lineTo(cx2+5, cy2); g.lineTo(cx2, cy2+5); g.lineTo(cx2-5, cy2);
      g.closePath(); g.fill();
    }
  }
  if (nearest < 1100 && S.mode === 'fly'){
    comms.say(stealthNear ? 'heavy' : 'incoming');
    const label = stealthNear ? '! STEALTH BANDIT !' : '! BANDIT NEAR !';
    const lw = textWidth(label, 1);
    const by = comms.active() ? 46 : 10;
    hudPanel(g, Math.round(VW/2 - lw/2 - 8), by, lw + 16, 15, '#FF483E', '#FFB347');
    drawPixelText(g, label, Math.round(VW/2 - lw/2), by + 4, 1, '#FF6254', SH);
  }

  drawDmg(g);
  // Top-center between Operation Sandstorm (x:6..158) and Telemetry (x:544..634) so the jet stays 100% clear
  drawCommsHUD(g, Math.round(VW/2 - 128), 6, S.t);

  // transient message in framed arcade banner
  if (S.msgT > 0){
    const txt = S.msg || '';
    const tw = textWidth(txt, 2);
    const sc = tw > VW - 40 ? 1 : 2;
    const w2 = textWidth(txt, sc);
    hudPanel(g, Math.round(VW/2 - w2/2 - 12), 124, w2 + 24, sc === 2 ? 26 : 19, '#FFB347', '#FFB347');
    drawPixelText(g, txt, Math.round(VW/2 - w2/2), 130, sc, '#FFE08A', SH);
  }

  // damage flash
  if (S.hitFlash > 0){
    g.fillStyle = 'rgba(200,40,30,' + (S.hitFlash*0.18).toFixed(2) + ')';
    g.fillRect(0,0,VW,VH);
  }
}

/* ---------------- loop ---------------- */
function frame(ts){
  if (!running) return;
  const dt = Math.min(0.05, (ts-last)/1000 || 0.016);
  last = ts;
  if (!paused){
    S.t += dt;
    update(dt);
    stream();
  }
  renderer.render(scene, camera);
  drawHUD();
  raf = requestAnimationFrame(frame);
}

export function startFlight(){
  if (!inited) init();
  if (running){
    // already flying: do not stack a second rAF loop
    return;
  }
  mountPlane(loadout.planeId);
  S.armour = loadout.maxArmour;
  S.bombs = loadout.maxBombs;
  S.missiles = loadout.maxMissiles;
  document.getElementById('flight').classList.add('is-on');
  document.getElementById('loading').style.display = 'none';
  running = true; paused = false;
  sfx.unlock();
  sfx.engineStart();
  placeAtBase();
  comms.say('launch', { force: true, prio: 2 });
  document.getElementById('pause').classList.remove('is-on');
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

export function stopFlight(){
  running = false;
  sfx.engineStop();
  comms.clear();
  cancelAnimationFrame(raf);
  document.getElementById('flight').classList.remove('is-on');
  document.getElementById('pause').classList.remove('is-on');
  const re = document.getElementById('rearm'); if (re) re.classList.remove('is-on');
  const lp = document.getElementById('landPrompt'); if (lp) lp.classList.remove('is-on');
  if (combat) combat.reset();
  if (airforce) airforce.reset();
  for (const m of jMissiles){ scene.remove(m.sprite); }
  jMissiles = [];
  S.x = START.x; S.z = START.z; S.y = ALT[1];
  S.heading = Math.PI + 0.35; S.bank = 0; S.pitch = 0;
  S.band = 1; S.speed = 330; S.altBand = 1;
  S.fuel = 100; S.armour = loadout.maxArmour; S.t = 0; S.dist = 0; S.deaths = 0;
  S.bombs = loadout.maxBombs; S.missiles = loadout.maxMissiles; S.destroyed = 0; S.airKills = 0;
  S.missionComplete = false; extracted = false; S.failed = false;
  if (bunker){ bunker.alive = true; bunker.hp = bunker.maxHp; bunker.mesh.visible = true; }
  S.bonus = 0; S.townsDone = 0; destroyedKeys.clear();
  townCleared = [false,false,false]; townAlive = [0,0,0];
  for (const s of townKeys) s.clear();
  S.lock = null; S.shake = 0; S.burn = 1;
  S.stealthT = 0; S.stealthCd = 0; S.rollT = 0; S.rollCd = 0; S.spin = 0; S.gunYaw = 0; S.gunVisT = 0;
  if (jet) setStealthVisual(jet.group, false, 0);
  paused = false;
  camPos.set(S.x - Math.sin(S.heading)*250, S.y + 400, S.z - Math.cos(S.heading)*250);
  camLook.set(S.x, 0, S.z);
  camPosCur.copy(camPos); camLookCur.copy(camLook);
}

export function flightState(){
  return { x: S.x, z: S.z, y: S.y, heading: S.heading, speed: S.speed,
           planeId: loadout.planeId, plane: loadout.plane ? loadout.plane.name : 'KESTREL PX-01',
           isChopper: !!loadout.isChopper, noBombs: !!loadout.noBombs,
           scopeMode: S.scopeMode,
           stealthT: +S.stealthT.toFixed(2), stealthCd: +S.stealthCd.toFixed(1),
           rollT: +S.rollT.toFixed(2), rollCd: +S.rollCd.toFixed(1),
           maxArmour: loadout.maxArmour, gunLv: loadout.gunLv, missileLv: loadout.missileLv,
           bank: S.bank, fuel: S.fuel, armour: S.armour, t: S.t,
           band: S.band, altBand: S.altBand, paused, running, zoom: S.zoom,
           mode: S.mode, nearBase: S.nearBase, pickups: pickups.length, lockCount: S.lockList || 0,
           burn: S.burn, lockKind: S.lock ? (S.lock.isFlak ? 'flak' : (S.lock.isAir ? 'air' : 'ground')) : null,
           enemies: airforce ? airforce.jets.filter(j => j.alive).length : 0,
           stealth: airforce ? airforce.jets.filter(j => j.alive && j.kind === 'stealth').length : 0,
           bombs: S.bombs, missiles: S.missiles, destroyed: S.destroyed, airKills: S.airKills, shots: S.shots,
           bonus: S.bonus, townsDone: S.townsDone, flaks: flaks.filter(f => f.alive).length,
           bunkerAlive: !!(bunker && bunker.alive), bunkerHp: bunker ? Math.round(bunker.hp) : 0,
           msg: S.msg || null, missionComplete: !!S.missionComplete,
           locked: !!S.lock, pad: padState.connected,
           alive: targets.filter(t => t.alive).length, total: targets.length,
           chunks: chunks.size, queued: queue.length,
           calls: renderer ? renderer.info.render.calls : 0,
           tris: renderer ? renderer.info.render.triangles : 0 };
}

export function clearTown(i){
  if (!targets) return null;
  const town = TOWNS[i];
  if (!town) return null;
  for (const t of targets){
    if (t.town === i && t.alive) destroyBuilding(t);
  }
  return { bonus: S.bonus, townsDone: S.townsDone, cleared: townCleared[i] };
}

export function spawnJet(kind, x, z){
  if (!airforce) return null;
  const j = airforce.spawnDebug(kind, x, z);
  return { kind: j.kind, hp: j.hp };
}

export function airState(){
  if (!airforce) return [];
  return airforce.jets.filter(j => j.alive).map(j => ({
    kind: j.kind, state: j.state, hp: Math.round(j.hp),
    d: Math.round(Math.hypot(j.x - S.x, j.z - S.z))
  }));
}

export function setRunEndHandler(fn){ onRunEnd = fn; }

export function setLoadout(store){
  const up = (store && store.upgrades) || {};
  const spec = getPlane(store && store.selectedPlane);
  loadout.planeId = spec.id;
  loadout.plane = spec;
  loadout.isChopper = !!spec.isChopper;
  loadout.noBombs = !!spec.noBombs;
  loadout.wideCone = !!spec.wideCone;
  loadout.boostMult = spec.boostMult || 1.0;
  loadout.gunLv = Math.min(3, up.gun || 0);
  loadout.fireRateLv = Math.min(5, up.firerate || 0);
  loadout.missileLv = Math.min(3, up.missiles || 0);
  loadout.maxArmour = spec.maxHp + 15 * (up.armour || 0);
  loadout.maxBombs = spec.noBombs ? 0 : (10 + (spec.id === 'warthog' ? 4 : (spec.id === 'valkyrie' ? 2 : 0)) + 2 * (up.bombs || 0));
  loadout.maxMissiles = spec.isChopper
    ? (24 + 2 * loadout.missileLv + 2 * (up.bombs || 0))
    : (6 + Math.max(0, spec.startMissiles - 3) * 2 + 2 * loadout.missileLv);
  loadout.rollCdMax = +(spec.rollCd * (1 - Math.min(3, up.burn || 0) * 0.12)).toFixed(2);
  loadout.gunDmg = 6 * spec.gunDmg * (1 + 0.25 * loadout.gunLv);
  const rpmMult = 0.50 + 0.10 * loadout.fireRateLv;
  loadout.gunRate = Math.max(0.044, 0.062 * (spec.gunRate / 0.085)) / rpmMult;
  loadout.speedMult = spec.moveSpd / 152;
  loadout.turnMult = spec.handling / 76;
  loadout.burnCap = 1 + 0.3 * (up.burn || 0);
  loadout.builtInSpread = !!spec.builtInSpread;
  loadout.shakeEnabled = !(store && store.settings && store.settings.shake === false);
  loadout.hitNumbersEnabled = !(store && store.settings && store.settings.hitNumbers === false);
  loadout.level = (store && store.level) || 1;
  if (inited) mountPlane(spec.id);
  if (airforce) airforce.setDifficulty(loadout.level);
}

export function finishRun(completed, failed){
  if (!completed && !failed && S.mode !== 'landed') return null;
  const kills = S.airKills, structs = S.destroyed, deaths = S.deaths;
  const time = Math.round(S.t);
  const mult = 1 + Math.min(10, loadout.level - 1) * 0.08;
  const bonusPts = completed ? 350 : 0;
  const earned = Math.max(0, Math.round((kills * 26 + structs * 24 - deaths * 75) * mult + Math.max(0, 120 - time * 0.25))) + bonusPts;
  // a failed mission banks nothing at all
  const pts = failed ? 0 : earned;
  const summary = { kills, structs, deaths, time, points: pts, earned, level: loadout.level,
                    plane: loadout.plane ? loadout.plane.name : 'KESTREL PX-01',
                    completed: !!completed, failed: !!failed, bonusPts };
  hideRearm();
  stopFlight();
  if (onRunEnd) onRunEnd(summary);
  return summary;
}

export function land(){ startLanding(); }

export function setZoom(v){
  S.zoomTarget = Math.max(0.8, Math.min(1.45, v));
  S.zoomHud = 1.6;
}

export function setPaused(v){
  paused = !!v;
  document.getElementById('pause').classList.toggle('is-on', paused);
}

export function setTouchInput(patch){
  if (!patch) return;
  if (patch.turn !== undefined) touchState.turn = Math.max(-1, Math.min(1, patch.turn));
  if (patch.gun !== undefined) touchState.gun = !!patch.gun;
  if (patch.burn !== undefined) touchState.burn = !!patch.burn;
}

export function triggerTouch(act){
  if (!running) return;
  if (act === 'pause'){ togglePause(); return; }
  if (paused) return;
  if (act === 'bomb'){
    if (loadout.noBombs) triggerFlightRoll();
    else if (S.bombCd <= 0 && S.bombs > 0){ dropBomb(); S.bombs--; S.bombCd = 0.26; }
  }
  else if (act === 'missile' && S.missileCd <= 0 && S.missiles > 0 && (S.lock || loadout.isChopper)){ fireMissile(); S.missiles--; S.missileCd = loadout.isChopper ? 0.42 : 0.6; }
  else if (act === 'stealth') triggerFlightStealth();
  else if (act === 'lock') cycleLock();
  else if (act === 'land' && S.nearBase) startLanding();
  else if (act === 'thr') S.band = (S.band + 1) % 3;
}

export function listTowns(){ return TOWNS.map(t => ({ x: t.x, z: t.z, r: t.r, name: t.name })); }

export function listBuildings(){
  return targets.filter(t => t.alive && t.town >= 0).map(t => ({
    x: Math.round(t.center.x), z: Math.round(t.center.z), town: t.town, hp: Math.round(t.hp)
  }));
}

export function killPlayer(){ playerHit(999); }
export function hurtPlayer(n){ playerHit(n); }

export function freeze(v){
  S.frozen = !!v;
}

export function teleport(x, z, heading){
  S.x = x; S.z = z;
  if (heading != null) S.heading = heading;
  camPos.set(x - Math.sin(S.heading)*250, S.y + 400, z - Math.cos(S.heading)*250);
  camLook.set(x, 0, z + 200);
  camPosCur.copy(camPos); camLookCur.copy(camLook);
}

/* QA: where the two wingtips land on screen. Left wing is local +x. */
export function wingCheck(){
  if (!jet) return null;
  jet.group.updateMatrixWorld(true);
  const a = new THREE.Vector3(24, 0, 0).applyMatrix4(jet.mesh.matrixWorld).project(camera);
  const b = new THREE.Vector3(-24, 0, 0).applyMatrix4(jet.mesh.matrixWorld).project(camera);
  return { leftY: +((-a.y*0.5+0.5)*360).toFixed(1), rightY: +((-b.y*0.5+0.5)*360).toFixed(1) };
}
