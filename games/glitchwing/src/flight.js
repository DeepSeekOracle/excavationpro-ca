/* Flight: Open-World Desert Sortie (64 KM x 64 KM, 4,096 KM²).
   Three.js renders the 5-biome desert theater at 640x360 with streamed 512u chunks,
   18 destructible towns/cities/refineries/bases, 3 regional command bunkers, 3 friendly
   airfields, volatile chain-explosive fuel depots, dynamic regional enemy air patrols,
   live unlock point economy, ATC 10 KM spinning radar, [C] 64 KM minimap, and [M] Full
   Theater Tactical Map overlay. */

import * as THREE from '../vendor/three.module.js';
import {
  WORLD, CHUNK, TEX, SEED, bakeChunk, sampleMacroTerrain, propsFor, propTexture,
  buildingsIn, mesasIn, ROADS, TOWNS, OASES, AIRFIELDS, BASE, START, BUNKERS, BUNKER,
  biomeAt, townBuildingKeys, townTotalBuildings, totalWorldBuildings
} from './worldgen.js?v=20261220a';
import { getPlane, animateRotorcraft, setStealthVisual } from './planes.js?v=20261220a';
import { createCombat } from './combat.js?v=20261220a';
import { createHomeBase } from './homebase.js?v=20261220a';
import { createAirForce } from './enemies.js?v=20261220a';
import {
  house, apartment, warehouse, shop, skyscraper, officeTower, fuelDepot, powerPlant, radarTower,
  flakGun, bunker as bunkerMesh, mesa as mesaMesh, monument as monumentMesh, convoyTruck, samLauncher
} from './structures.js?v=20261220a';
import { sfx } from './sfx.js?v=20261220a';
import { drawPixelText, textWidth } from './wordmark.js?v=20261220a';
import { comms, drawCommsHUD } from './comms.js?v=20261220a';
import { preloadPvpModels, loadedModelCount, instantiateAsset, buildMountainMassif, SKYSCRAPER_KEYS } from './pvp_assets.js?v=20261220a';
import { createSkyDome, createCloudDeck, drawPixelCockpitArch, drawPixelCockpitHUD } from './storm_env.js?v=20261220a';
import { guardContext } from './gpu.js?v=20261220a';
import { fx } from './fx.js?v=20261220a';
import { createMachAfterburner, updateMachAfterburner } from './pixel_shader.js?v=20261220a';

/* Flight exposes deep scene handles for QA; a shipped build keeps them out of reach. */
const GW_DEBUG = new URLSearchParams(location.search).has('debug');

const VW = 640, VH = 360;
const HAZE = 0xC98A5A;
const BIOME_HAZE = {
  'GOLDEN DUNES':      new THREE.Color(0xC98A5A),
  'RED ROCK CANYONS':  new THREE.Color(0xB86A4C),
  'ALKALI SALT FLATS': new THREE.Color(0xD4C8AE),
  'BASALT OIL FIELDS': new THREE.Color(0x8C7866),
  'CITADEL HIGHLANDS': new THREE.Color(0xA66C52),
};
const BIOME_SKY = {
  'GOLDEN DUNES': 'desert',
  'RED ROCK CANYONS': 'canyon',
  'ALKALI SALT FLATS': 'saltflat',
  'BASALT OIL FIELDS': 'basalt',
  'CITADEL HIGHLANDS': 'highland',
};
const curFogColor = new THREE.Color(HAZE);

const BANDS = [
  { name: 'SLOW',  speed: 195, turn: 96, burn: 0.10, zoom: 1.06 },
  { name: 'CRUISE',speed: 350, turn: 58, burn: 0.14, zoom: 1.00 },
  { name: 'BURN',  speed: 590, turn: 32, burn: 0.30, zoom: 0.92 },
];
const ALT = [60, 118, 185];
const LAND_HEADING = 0; // land running south (+z)
const ALT_NAMES = ['LOW','MID','HIGH'];
const CAM_MODES = ['TACTICAL', '3RD PERSON', '1ST PERSON'];
function loadSavedCamMode(){
  try { const v = parseInt(localStorage.getItem('gw_cam_mode') || '0', 10); return (v >= 0 && v < 3) ? v : 0; } catch(e){ return 0; }
}
function saveCamMode(m){
  try { localStorage.setItem('gw_cam_mode', String(m)); } catch(e){}
}

// Shared lightweight geometries & materials for shadows and crisp pixel scorched rubble (zero GPU leak)
const SHARED_SHADOW_GEO = new THREE.PlaneGeometry(1, 1);
const SHARED_SHADOW_MAT = new THREE.MeshBasicMaterial({ color: 0x2A1C12, transparent: true, opacity: 0.34, depthWrite: false, fog: true });
SHARED_SHADOW_MAT.userData.sharedMat = true;
const SHARED_RUBBLE_GEO = new THREE.PlaneGeometry(1, 1);
let SHARED_RUBBLE_MAT = null;
function getRubbleMat(){
  if (SHARED_RUBBLE_MAT) return SHARED_RUBBLE_MAT;
  const c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const g = c.getContext('2d');
  // Scorched soot foundation & shattered concrete slabs
  g.fillStyle = '#241D18'; g.fillRect(1, 1, 30, 30);
  g.fillStyle = '#181310'; g.fillRect(5, 5, 22, 22);
  g.fillStyle = '#100C0A'; g.fillRect(10, 10, 12, 12);
  // Scattered concrete rubble blocks & ash specks
  const blocks = [[3,4,5,3],[22,3,6,4],[4,22,7,4],[20,23,6,4],[12,5,4,3],[6,13,3,5],[23,13,4,4],[13,22,5,3]];
  for (let i = 0; i < blocks.length; i++){
    const [x,y,w,h] = blocks[i];
    g.fillStyle = i % 2 ? '#5A5248' : '#463E36'; g.fillRect(x, y, w, h);
    g.fillStyle = '#7A7064'; g.fillRect(x, y, w, 1);
  }
  // Glowing hot embers inside the crater
  const embers = [[12,14,'#FF7A28'],[18,16,'#FFB347'],[15,12,'#E04E24'],[14,19,'#FF9C38'],[19,11,'#D94420']];
  for (const [x,y,col] of embers){ g.fillStyle = col; g.fillRect(x, y, 2, 2); }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false; tex.colorSpace = THREE.NoColorSpace;
  SHARED_RUBBLE_MAT = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.96, depthWrite: false, fog: true });
  SHARED_RUBBLE_MAT.userData.sharedMat = true;
  return SHARED_RUBBLE_MAT;
}

let activeBase = AIRFIELDS[0];
function runwayOf(af){ return { z1: af.z - 700, z2: af.z + 700 }; }
function nearestAirfield(x, z){
  let best = AIRFIELDS[0], bestD = 1e18;
  for (const af of AIRFIELDS){
    const d = Math.hypot(x - af.x, z - af.z);
    if (d < bestD){ bestD = d; best = af; }
  }
  return { af: best, d: bestD };
}

const S = {
  x: START.x, z: START.z, y: ALT[1],
  heading: Math.PI + 0.35, bank: 0, pitch: 0,
  band: 1, speed: 350, altBand: 1,
  fuel: 100, armour: 100, t: 0, dist: 0,
  bombs: 10, missiles: 6, clusters: 2, flares: 6, deaths: 0, bonus: 0, townsDone: 0, bunkersDone: 0,
  pts: 0, convoysKilled: 0, bossKills: 0, samsKilled: 0, contractsDone: 0, campaign: 1,
  gunCd: 0, bombCd: 0, missileCd: 0, clusterCd: 0, flareCd: 0,
  lock: null, shake: 0, destroyed: 0, airKills: 0, frozen: false, shots: 0, bombsDropped: 0,
  burn: 1, hitFlash: 0, zoom: 1, zoomTarget: 1, zoomHud: 0,
  camMode: loadSavedCamMode(), camHud: 0,
  stealthT: 0, stealthCd: 0, rollT: 0, stallT: 0, rollCd: 0, rollDir: 1, rollCharges: 1, rollChargesMax: 1, spin: 0, mslSide: 1, gunVisT: 0, gunYaw: 0,
  scopeMode: 'radar', theaterMap: false, waypoint: null,
  mode: 'fly', seq: null, nearBase: false, nearBaseName: 'HOME BASE', refuel: 0,
};

let renderer, scene, camera, jet, hud, hctx, minimap, shadow, combat, airforce, skirtMesh;
let skyDome = null, cloudDeck = null, skyThemeNow = 'desert';
let camFovCur = 42;
let baseRigs = [];
let convoys = [];
let convoyVehicles = [];
let samSites = [];
let flareObjs = [];
let activeContract = null;
let nextContractAt = 45;
let onProgressSave = null;
let savedDesertState = null;
let rubbleSmokeT = 0;
let jMissiles = [];
let flames = [];
let smokeT = 0;
let dmgNums = [];
let loadout = {
  planeId: 'kestrel', plane: getPlane('kestrel'),
  isChopper: false, noBombs: false, wideCone: false, sideGuns: false, noBoost: false, stallRoll: false, heavy: false, boostMult: 1.0, rollCdMax: 6.0, rollChargesMax: 1,
  maxArmour: 100, maxBombs: 10, maxMissiles: 6, maxClusters: 2, maxFlares: 6, clusterLv: 0,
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
      if (fl.material) fl.material.dispose();
    }
    flames = [];
  }
  jet = spec.build();
  mountedPlaneId = spec.id;
  scene.add(jet.group);

  const nozzles = spec.nozzles || [[-6.5, -1.5, -28], [6.5, -1.5, -28]];
  for (const [nx, ny, nz] of nozzles){
    const m = createMachAfterburner({ width: 8.2, length: 25, opacity: 0.95 });
    m.position.set(nx, ny, nz);
    m.renderOrder = 3;
    jet.bank.add(m);
    flames.push(m);
  }
}

let onRunEnd = null;
let chunks = new Map(), queue = [], targets = [];
let townTotals = TOWNS.map((_, i) => townTotalBuildings(i));
let townKeys = TOWNS.map((_, i) => new Set(townBuildingKeys(i)));
let townDestroyed = TOWNS.map(() => 0);
let townCleared = TOWNS.map(() => false);
const destroyedKeys = new Set();
let flaks = [];
let bunkers = [];
let extracted = false;
let blastDepth = 0;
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

function awardPts(base, x, y, z, labelCol){
  const streakMult = 1 + Math.min(1.5, S.bonus / 100);
  const campMult = 1 + Math.min(2.0, ((S.campaign || 1) - 1) * 0.25);
  const gained = Math.max(1, Math.round(base * streakMult * campMult));
  S.pts += gained;
  if (x != null && y != null && z != null){
    addDmg(x, y + 12, z, '+' + gained, labelCol || '#FFE08A');
  }
  return gained;
}

function init(){
  const gl = document.getElementById('gl');
  renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, alpha: false, powerPreference: 'high-performance' });
  guardContext(renderer);
  renderer.setPixelRatio(1);
  /* HUD stays 640×360 (VW/VH). The picture buffer is twice that, same 16:9. */
  renderer.setSize(1280, 720, false);
  THREE.ColorManagement.enabled = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(HAZE);
  scene.fog = new THREE.Fog(HAZE, 920, 2550);

  // Studio 3-point aviation lighting for real CC0 skyscrapers, craggy mesas, hangars & refineries
  scene.add(new THREE.HemisphereLight(0xFFF3E2, 0x3A2E2A, 1.38));
  const sun = new THREE.DirectionalLight(0xFFF4DC, 2.2);
  sun.position.set(680, 960, 520);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x7CC8FF, 0.95);
  rim.position.set(-640, 420, -580);
  scene.add(rim);
  preloadPvpModels();

  camera = new THREE.PerspectiveCamera(36, VW/VH, 6, 12000);

  skirtMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD * 2, WORLD * 2),
    new THREE.MeshBasicMaterial({ color: HAZE, fog: true })
  );
  skirtMesh.rotation.x = -Math.PI/2;
  skirtMesh.position.set(WORLD / 2, -6, WORLD / 2);
  scene.add(skirtMesh);

  // Retro Pixel-Art Desert Sky Dome + Drifting High-Altitude Cumulus Cloud Deck!
  skyDome = createSkyDome('desert', 6600);
  scene.add(skyDome.mesh);
  cloudDeck = createCloudDeck(3600, 340, 520, 24, 7742);
  scene.add(cloudDeck.group);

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

  // Friendly airfields (Home Base + 2 Forward Operating Bases across the 64 KM theater)
  baseRigs = [];
  for (const af of AIRFIELDS){
    const rig = createHomeBase(scene);
    rig.group.position.set(af.x, 0, af.z);
    baseRigs.push({ af, rig });
  }
  if (GW_DEBUG) window.__baseGroup = baseRigs[0].rig.group;

  combat = createCombat(scene);

  // Build patrol squadrons + regional Heavy Gunship & Citadel Overlord bosses across the 64 KM world
  const squads = [];
  for (const tw of TOWNS){
    squads.push({
      name: tw.name, x: tw.x, z: tw.z,
      r: tw.tier === 'city' ? 1800 : 1200,
      wanted: tw.tier === 'city' ? 2 : 1,
      boss: tw.tier === 'city' ? 'gunship' : null
    });
  }
  for (const bk of BUNKERS){
    squads.push({
      name: bk.name, x: bk.x, z: bk.z, r: 1400, wanted: 2,
      boss: bk.id === 'citadel' ? 'overlord' : 'gunship'
    });
  }
  airforce = createAirForce(scene, { worldSize: WORLD, squads, onWave: (w) => {
    S.msg = 'HOSTILE WAVE ' + w.index + ' — ' + w.n + ' BANDITS INBOUND';
    S.msgT = 2.6;
    sfx.lock();
  } });
  airforce.setWaves(true);
  if (GW_DEBUG) window.__airforce = airforce;
  spawnFlaks();
  spawnSams();
  spawnConvoys();

  // Three Regional Command Bunkers + Central Plaza Monuments for Major Cities
  for (const tw of TOWNS){
    if (tw.tier !== 'city') continue;
    const mon = monumentMesh(tw.seed);
    mon.position.set(tw.x, 0, tw.z);
    scene.add(mon);
  }
  bunkers = [];
  for (const bk of BUNKERS){
    const bmesh = bunkerMesh();
    bmesh.position.set(bk.x, 0, bk.z);
    bmesh.rotation.y = 0.35;
    scene.add(bmesh);
    bunkers.push({
      id: bk.id, name: bk.name, region: bk.region, pts: bk.pts || 750,
      mesh: bmesh, alive: true, isBunker: true, hp: 950, maxHp: 950,
      x: bk.x, z: bk.z, h: 48, center: new THREE.Vector3(bk.x, 26, bk.z),
      box: { x0: bk.x-78, x1: bk.x+78, y0: 0, y1: 48, z0: bk.z-70, z1: bk.z+70 }
    });
  }
  if (GW_DEBUG) window.__bunkers = bunkers;
  if (GW_DEBUG) window.__flaks = flaks;
  if (GW_DEBUG) window.__pickups = pickups;
  if (GW_DEBUG) window.__targets = targets;

  hud = document.getElementById('hud');
  hctx = hud.getContext('2d');
  hud.width = VW * 2; hud.height = VH * 2;
  hctx.setTransform(2, 0, 0, 2, 0, 0);
  hctx.imageSmoothingEnabled = false;
  hud.addEventListener('pointerdown', onHudClick);

  minimap = buildMinimap();

  for (let dz=-2; dz<=2; dz++) for (let dx=-2; dx<=2; dx++) ensureChunk(null, dx, dz);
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

export function toggleTheaterMap(){
  S.theaterMap = !S.theaterMap;
  if (hud) hud.style.pointerEvents = S.theaterMap ? 'auto' : 'none';
  sfx.lock();
  return S.theaterMap;
}

export function setWaypoint(x, z, name, kind, meta){
  if (x == null || z == null){ S.waypoint = null; return null; }
  S.waypoint = Object.assign({ x, z, name: name || 'GPS MARK', kind: kind || 'custom' }, meta || {});
  sfx.lock();
  return S.waypoint;
}

function onHudClick(e){
  if (!S.theaterMap || !hud) return;
  const rect = hud.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const hx = ((e.clientX - rect.left) / rect.width) * VW;
  const hy = ((e.clientY - rect.top) / rect.height) * VH;

  const pw = 496, ph = 304;
  const ox = Math.round((VW - pw) / 2), oy = Math.round((VH - ph) / 2);
  const ms = 274, mx = ox + 10, my = oy + 23;

  // Click [M] CLOSE header button
  if (hx >= ox + pw - 64 && hx <= ox + pw && hy >= oy && hy <= oy + 20){
    toggleTheaterMap();
    return;
  }
  // Click [CLR WP] in sidebar
  const sx = mx + ms + 12;
  if (S.waypoint && hx >= sx && hx <= ox + pw - 8 && hy >= my + 120 && hy <= my + 158){
    S.waypoint = null;
    sfx.lock();
    return;
  }
  // Click anywhere inside the 274x274 64KM map square to pin/toggle a GPS Waypoint!
  if (hx >= mx && hx <= mx + ms && hy >= my && hy <= my + ms){
    const wx = ((hx - mx) / ms) * WORLD;
    const wz = ((hy - my) / ms) * WORLD;
    let best = null, bestPx = 15;
    for (let i = 0; i < TOWNS.length; i++){
      const t = TOWNS[i];
      const d = Math.hypot((t.x / WORLD) * ms - (hx - mx), (t.z / WORLD) * ms - (hy - my));
      if (d < bestPx){ bestPx = d; best = { x: t.x, z: t.z, name: t.name, kind: t.tier, townIdx: i }; }
    }
    for (const bk of bunkers){
      const d = Math.hypot((bk.x / WORLD) * ms - (hx - mx), (bk.z / WORLD) * ms - (hy - my));
      if (d < bestPx){ bestPx = d; best = { x: bk.x, z: bk.z, name: bk.name, kind: 'bunker', bunkerId: bk.id }; }
    }
    for (const af of AIRFIELDS){
      const d = Math.hypot((af.x / WORLD) * ms - (hx - mx), (af.z / WORLD) * ms - (hy - my));
      if (d < bestPx){ bestPx = d; best = { x: af.x, z: af.z, name: af.name, kind: 'base' }; }
    }
    if (best && S.waypoint && S.waypoint.name === best.name){
      S.waypoint = null;
      sfx.lock();
    } else if (best){
      setWaypoint(best.x, best.z, best.name, best.kind, best);
      S.msg = 'WAYPOINT SET: ' + best.name; S.msgT = 2.0;
    } else {
      setWaypoint(Math.round(wx), Math.round(wz), 'GPS ' + Math.round(wx/1000) + ',' + Math.round(wz/1000), 'custom');
      S.msg = 'WAYPOINT PINNED ON MAP'; S.msgT = 1.8;
    }
  }
}

function triggerFlightStealth(){
  if (S.mode !== 'fly' || S.stealthT > 0 || S.stealthCd > 0) return false;
  const sp = (loadout.plane && loadout.plane.special) || { id: 'overdrive', name: 'OVERDRIVE CORE', dur: 5.5, cd: 16 };
  const dur = (loadout.isChopper
    ? (((loadout.plane && loadout.plane.stealthDur) || sp.dur || 8.0) + (loadout.clusterLv >= 2 ? 2.0 : 0) + (loadout.clusterLv >= 3 ? 2.0 : 0))
    : (sp.dur || 5.5));
  S.stealthT = dur;
  // Immediate vehicle-specific signature effects across all 10 vehicles!
  if (sp.id === 'overdrive'){
    S.armour = Math.min(loadout.maxArmour, S.armour + 20);
    S.burn = 1.0;
    S.rollCd = 0;
    S.rollCharges = S.rollChargesMax || 1;
  } else if (sp.id === 'aegis'){
    S.armour = Math.min(loadout.maxArmour, S.armour + 25);
  } else if (sp.id === 'blink' || sp.id === 'surge'){
    S.burn = 1.0;
    if (S.band < 2) S.band = 2;
  } else if (sp.id === 'flak' || sp.id === 'emp'){
    // Vaporize nearby enemy missiles & shock nearby hostile aircraft
    for (let i = jMissiles.length - 1; i >= 0; i--){
      const m = jMissiles[i];
      if (Math.hypot(m.pos.x - S.x, m.pos.z - S.z) < 750){
        combat.blast(m.pos.x, m.pos.y, m.pos.z, 45);
        scene.remove(m.sprite); m.sprite.material.dispose(); jMissiles.splice(i, 1);
      }
    }
    if (airforce && airforce.jets){
      for (const j of airforce.jets){
        if (j.alive && Math.hypot(j.x - S.x, j.z - S.z) < 680) airforce.damageJet(j, 48);
      }
    }
    combat.blast(S.x, S.y, S.z, 120);
    sfx.flak();
  } else if (sp.id === 'swarm' || sp.id === 'salvo'){
    S.missiles = Math.min(loadout.maxMissiles, S.missiles + 2);
    fireMissile();
    fireMissile();
  }
  S.msg = sp.name + ' ACTIVE // ' + Math.round(dur) + 'S';
  S.msgT = 2.2;
  sfx.lock();
  return true;
}

export function cycleCamMode(){
  S.camMode = (S.camMode + 1) % CAM_MODES.length;
  saveCamMode(S.camMode);
  S.camHud = 2.0;
  S.msg = 'CAMERA: ' + CAM_MODES[S.camMode] + ' [V]';
  S.msgT = 1.5;
  sfx.lock();
  return S.camMode;
}

export function setCamMode(idx){
  S.camMode = Math.max(0, Math.min(CAM_MODES.length - 1, idx | 0));
  saveCamMode(S.camMode);
  S.camHud = 1.6;
  return S.camMode;
}

let FLARE_TEX = null;
function flareTex(){
  if (FLARE_TEX) return FLARE_TEX;
  const c = document.createElement('canvas'); c.width = 16; c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,190,70,0.45)'; g.fillRect(1, 1, 14, 14);
  g.fillStyle = '#FFD666'; g.fillRect(3, 3, 10, 10);
  g.fillStyle = '#FFFFFF'; g.fillRect(5, 5, 6, 6);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  FLARE_TEX = t;
  return t;
}

export function triggerFlares(){
  if (S.mode !== 'fly' || S.flares <= 0 || S.flareCd > 0) return false;
  S.flares--;
  S.flareCd = 1.6;
  fwdOf(S.heading);
  const rx = Math.cos(S.heading), rz = -Math.sin(S.heading);
  const spawnPositions = [];
  for (let i = 0; i < 4; i++){
    const side = (i % 2 === 0 ? -1 : 1) * (18 + i * 7);
    const pos = new THREE.Vector3(S.x - fwd.x * 26 + rx * side, S.y - 4, S.z - fwd.z * 26 + rz * side);
    const vel = new THREE.Vector3(
      -fwd.x * 78 + rx * side * 4.2,
      -6 - Math.random() * 6,
      -fwd.z * 78 + rz * side * 4.2
    );
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex(), transparent: true, depthWrite: false, fog: true }));
    sp.scale.set(22, 22, 1);
    sp.position.copy(pos);
    scene.add(sp);
    flareObjs.push({ sprite: sp, pos, vel, life: 2.6 });
    spawnPositions.push(pos);
  }
  let decoyed = 0;
  for (const m of jMissiles){
    if (m.decoy) continue;
    const d = Math.hypot(m.pos.x - S.x, m.pos.z - S.z);
    if (d < 920){
      m.decoy = spawnPositions[decoyed % spawnPositions.length];
      m.life = Math.min(m.life, 1.4);
      decoyed++;
    }
  }
  sfx.flak();
  S.msg = decoyed > 0
    ? ('FLARES OUT! ' + decoyed + ' MISSILE' + (decoyed > 1 ? 'S' : '') + ' DECOYED (' + S.flares + ' LEFT)')
    : ('COUNTERMEASURE FLARES DEPLOYED (' + S.flares + ' LEFT)');
  S.msgT = 1.8;
  return true;
}

/* Distance LOD: far chunks keep their ground tile but drop their decor sprites/mesas.
   This is what lets the terrain stream much further without exploding draw calls. */
let chunkLodT = 0;
function updateChunkLod(dt){
  chunkLodT -= dt;
  if (chunkLodT > 0) return;
  chunkLodT = 0.2;
  const CULL = 3300, CULL2 = CULL * CULL;
  for (const rec of chunks.values()){
    if (!rec.decor || !rec.decor.length) continue;
    const dx = (rec.cx + 0.5) * CHUNK - S.x;
    const dz = (rec.cz + 0.5) * CHUNK - S.z;
    const hide = (dx * dx + dz * dz) > CULL2;
    if (rec.decorHidden === hide) continue;
    rec.decorHidden = hide;
    for (let i = 0; i < rec.decor.length; i++) rec.decor[i].visible = !hide;
  }
}

function updateFlares(dt){
  for (let i = flareObjs.length - 1; i >= 0; i--){
    const f = flareObjs[i];
    f.life -= dt;
    /* horizontal air drag only — vertical keeps accelerating so flares actually drop */
    f.vel.x *= Math.max(0, 1 - dt * 1.7);
    f.vel.z *= Math.max(0, 1 - dt * 1.7);
    f.vel.y = Math.max(-85, f.vel.y - 60 * dt);
    f.pos.addScaledVector(f.vel, dt);
    if (f.pos.y < 2.5) f.pos.y = 2.5;
    f.sprite.position.copy(f.pos);
    const sc = 12 + Math.max(0, f.life) * 6;
    f.sprite.scale.set(sc, sc, 1);
    if (Math.random() < 0.45) combat.puff(f.pos.x, f.pos.y, f.pos.z, 9, 0.45);
    if (f.life <= 0){
      scene.remove(f.sprite);
      f.sprite.material.dispose();
      flareObjs.splice(i, 1);
    }
  }
}

let lastTapDir = 0, lastTapAt = 0;

function triggerFlightRoll(dirOverride){
  if (S.mode !== 'fly' || S.rollT > 0 || S.stallT > 0 || S.rollCharges <= 0) return false;
  if (loadout.stallRoll){
    /* Boss airframes: no barrel roll — [Q] is a STALL DIVE that halves speed so a pursuer overshoots. */
    S.stallT = (loadout.plane && loadout.plane.rollDur) || 1.7;
    S.rollCharges = Math.max(0, (S.rollCharges || 1) - 1);
    if (S.rollCd <= 0) S.rollCd = loadout.rollCdMax || 6.0;
    sfx.roll();
    return true;
  }
  const dir = dirOverride || ((keys.KeyD || keys.ArrowRight) ? 1 : ((keys.KeyA || keys.ArrowLeft) ? -1 : (S.bank >= 0 ? 1 : -1)));
  S.rollDir = dir >= 0 ? 1 : -1;
  S.rollT = (loadout.plane && loadout.plane.rollDur) || 0.60;
  S.rollCharges = Math.max(0, (S.rollCharges || 1) - 1);
  if (S.rollCd <= 0) S.rollCd = loadout.rollCdMax || 6.0;
  sfx.roll();
  comms.say('roll');
  return true;
}

function onKey(e){
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyW' && S.band < 2 && !loadout.noBoost) S.band++;
  if (e.code === 'KeyS' && S.band > 0) S.band--;
  if (e.code === 'Digit1') S.altBand = 0;
  if (e.code === 'Digit2') S.altBand = 1;
  if (e.code === 'Digit3') S.altBand = 2;
  if (e.code === 'KeyF') cycleLock();
  if (e.code === 'KeyC') toggleScopeMode();
  if (e.code === 'KeyM') toggleTheaterMap();
  if (e.code === 'KeyV') cycleCamMode();
  if (e.code === 'KeyR') triggerFlightStealth();
  if (e.code === 'KeyG') triggerFlares();
  if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyB'){
    triggerFlightRoll();
  }
  if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyD' || e.code === 'ArrowRight'){
    const dir = (e.code === 'KeyD' || e.code === 'ArrowRight') ? 1 : -1;
    const now = performance.now();
    if (lastTapDir === dir && (now - lastTapAt) < 240){
      triggerFlightRoll(dir);
      lastTapDir = 0; lastTapAt = 0;
    } else {
      lastTapDir = dir; lastTapAt = now;
    }
  }
  if (e.code === 'KeyQ'){
    if (loadout.noBombs || S.bombs <= 0) triggerFlightRoll();
    else if (S.bombCd <= 0 && S.bombs > 0){ dropBomb(); S.bombs--; S.bombCd = 0.26; }
  }
  if (e.code === 'KeyX'){
    if (!loadout.noBombs && S.clusterCd <= 0 && S.clusters > 0 && S.mode === 'fly'){
      dropClusterBomb();
    } else if (loadout.noBombs){
      triggerFlightRoll();
    }
  }
  if (e.code === 'KeyE' && S.missileCd <= 0 && S.missiles > 0 && (S.lock || loadout.isChopper)){
    fireMissile(); S.missiles--; S.missileCd = loadout.isChopper ? 0.42 : 0.6;
  }
  if (e.code === 'KeyZ' && S.nearBase) startLanding();
  if (e.code === 'Escape'){
    if (S.theaterMap){ toggleTheaterMap(); }
    else togglePause();
  }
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
  S.zoomTarget = Math.max(0.8, Math.min(1.5, S.zoomTarget + step));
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
    lock: b(4), rb: b(5),
    burn: b(0), gun: b(2), bomb: b(1), missile: b(3), pause: b(9),
    l3: b(10),
    cam: b(11),
    flares: b(14),
    scope: b(15),
    tmap: b(8),
  };
}

function padEdge(pad){
  const e = (k, v) => { const was = prevPad[k]; prevPad[k] = v; return v && !was; };
  if (e('thrUp', pad.throttleUp) && S.band < 2 && !loadout.noBoost) S.band++;
  if (e('thrDn', pad.throttleDown) && S.band > 0) S.band--;
  if (e('altUp', pad.altUp) && S.altBand < 2) S.altBand++;
  if (e('altDn', pad.altDown) && S.altBand > 0) S.altBand--;
  if (e('pause', pad.pause)) togglePause();
  if (e('lock', pad.lock)) cycleLock();
  // RB: Land when approaching a friendly airfield, otherwise activate [R] Signature Special on ALL 10 vehicles!
  if (e('rb', pad.rb)){
    if (S.nearBase) startLanding();
    else triggerFlightStealth();
  }
  // L3: Cluster Carpet Bomb (on bombers with cluster stock) or Barrel Roll [Q] (all 10 vehicles!)
  if (e('l3', pad.l3)){
    if (!loadout.noBombs && S.clusters > 0 && S.clusterCd <= 0) dropClusterBomb();
    else triggerFlightRoll(pad.turn >= 0 ? 1 : -1);
  }
  // D-Pad Left: Countermeasure Flares [G] (all 10 vehicles!)
  if (e('flares', pad.flares)) triggerFlares();
  // R3: Cycle Camera Mode [V] (Tactical / 3rd Person / 1st Person)
  if (e('cam', pad.cam)) cycleCamMode();
  if (e('scope', pad.scope)) toggleScopeMode();
  if (e('tmap', pad.tmap)) toggleTheaterMap();
  if (e('roll', pad.bomb) && (loadout.noBombs || S.bombs <= 0)) triggerFlightRoll(Math.abs(pad.turn) > 0.18 ? (pad.turn > 0 ? 1 : -1) : 0);
}

/* ---------------- chunks ---------------- */
const PROP_MAT = {};
function propMat(kind){
  if (!PROP_MAT[kind]){
    const m = new THREE.SpriteMaterial({ map: spriteTex(propTexture(kind)), transparent: true, fog: true, depthWrite: false });
    m.userData.sharedSpriteMat = true;
    PROP_MAT[kind] = m;
  }
  return PROP_MAT[kind];
}
function spriteTex(canvas){
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  return t;
}

function chunkKey(cx, cz){ return cx + ',' + cz; }

function buildStructureMesh(b, seed){
  const hasGlb = loadedModelCount() > 0;
  const rotY = ((seed % 4) * Math.PI) / 2;
  if (hasGlb){
    if (b.kind === 'skyscraper'){
      const k = SKYSCRAPER_KEYS[seed % SKYSCRAPER_KEYS.length];
      const m = instantiateAsset(k, { w: Math.max(44, b.w * 1.02), h: Math.max(85, b.h * 1.12), d: Math.max(44, b.d * 1.02), rotY });
      if (m) return m;
    } else if (b.kind === 'office'){
      const k = (seed % 2 === 0) ? 'sky_a' : 'sky_e';
      const m = instantiateAsset(k, { w: Math.max(38, b.w * 0.98), h: Math.max(58, b.h * 1.05), d: Math.max(38, b.d * 0.98), rotY });
      if (m) return m;
    } else if (b.kind === 'powerPlant'){
      const m = instantiateAsset('ind_refinery', { w: Math.max(66, b.w * 1.05), h: Math.max(56, (b.h || 50) * 1.15), d: Math.max(66, b.d * 1.05), rotY });
      if (m) return m;
    } else if (b.kind === 'warehouse'){
      const m = instantiateAsset(seed % 2 === 0 ? 'ind_factory' : 'hangar_a', { w: Math.max(48, b.w), h: Math.max(36, b.h || 34), d: Math.max(44, b.d), rotY });
      if (m) return m;
    } else if (b.kind === 'fuelDepot'){
      const m = instantiateAsset('ind_tank', { w: Math.max(40, b.w), h: Math.max(34, b.h || 34), d: Math.max(40, b.d), rotY });
      if (m) return m;
    } else if (b.kind === 'radarTower'){
      const m = instantiateAsset('hangar_dome', { w: Math.max(40, b.w), h: Math.max(36, b.h || 36), d: Math.max(40, b.d), rotY });
      if (m) return m;
    }
  }
  switch (b.kind){
    case 'skyscraper': return skyscraper(b.w, b.d, b.h, seed);
    case 'office':     return officeTower(b.w, b.d, b.h, seed);
    case 'fuelDepot':  return fuelDepot(b.w, b.d, seed);
    case 'powerPlant': return powerPlant(b.w, b.d, seed);
    case 'radarTower': return radarTower(b.w, b.d, seed);
    case 'apartment':  return apartment(b.w, b.d, seed);
    case 'warehouse':  return warehouse(b.w, b.d, seed);
    case 'shop':       return shop(b.w, b.d, seed);
    default:           return house(b.w, b.d, seed);
  }
}

function maxHpFor(b){
  switch (b.kind){
    case 'skyscraper': return 280;
    case 'powerPlant': return 230;
    case 'office':     return 200;
    case 'radarTower': return 180;
    case 'apartment':  return 155;
    case 'warehouse':  return 145;
    case 'fuelDepot':  return 120; // volatile: easier to detonate for chain explosions!
    default:           return 110;
  }
}

function makeRubbleSlab(x, z, w, d){
  const rub = new THREE.Mesh(SHARED_RUBBLE_GEO, getRubbleMat());
  rub.rotation.x = -Math.PI/2;
  rub.scale.set(w * 1.04, d * 1.04, 1);
  rub.position.set(x, 0.45, z);
  rub.userData.sharedGeo = true;
  return rub;
}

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
  mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  scene.add(mesh);
  const rec = { mesh, cx, cz, baked: false, mat, props: [], decor: [], targets: [] };

  const props = propsFor(cx, cz);
  for (const p of props){
    const sp = new THREE.Sprite(propMat(p.kind));
    const baseS = p.kind === 'palm' ? 24 : (p.kind === 'derrick' ? 28 : (p.kind === 'mesa' ? 22 : (p.kind === 'wreck' ? 19 : 14)));
    const s = baseS * p.s;
    sp.scale.set(s, s, 1);
    sp.position.set(p.x, s*0.38, p.z);
    sp.matrixAutoUpdate = false; sp.updateMatrix();
    scene.add(sp);
    rec.props.push(sp);
    rec.decor.push(sp);
  }

  // Real sculpted 3D desert craggy mountain massifs (biome-tinted CC0 GLBs!)
  const mesas = mesasIn(cx, cz);
  const hasGlb = loadedModelCount() > 0;
  for (const ms of mesas){
    const theme = (ms.biome === 1 || ms.biome === 4) ? 'basalt' : (ms.biome === 3 ? 'canyon' : 'saltflat');
    const mm = hasGlb
      ? buildMountainMassif(Math.max(ms.w, ms.d), ms.h, theme, ms.seed)
      : mesaMesh(ms.w, ms.h, ms.d, ms.seed, ms.biome);
    mm.position.set(ms.x, 0, ms.z);
    mm.matrixAutoUpdate = false; mm.updateMatrix();
    scene.add(mm);
    rec.props.push(mm);
    rec.decor.push(mm);
  }

  // Settlement buildings (towns, cities, refineries, military bases)
  const builds = buildingsIn(cx, cz);
  for (const b of builds){
    const key = b.key || (Math.round(b.x) + ',' + Math.round(b.z));
    const seed = Math.abs(Math.round(b.x*7 + b.z*13)) % 97;
    const m = buildStructureMesh(b, seed);
    m.position.set(b.x + b.w/2, 0, b.z + b.d/2);
    m.matrixAutoUpdate = false; m.updateMatrix();
    scene.add(m);
    rec.props.push(m);

    const sh = new THREE.Mesh(SHARED_SHADOW_GEO, SHARED_SHADOW_MAT);
    sh.rotation.x = -Math.PI/2;
    sh.scale.set(b.w * 1.06, b.d * 1.06, 1);
    sh.position.set(b.x + b.w/2 + 10, 0.5, b.z + b.d/2 + 12);
    sh.userData.sharedGeo = true;
    sh.matrixAutoUpdate = false; sh.updateMatrix();
    scene.add(sh);
    rec.props.push(sh);

    const townIdx = b.townIdx != null ? b.townIdx : -1;
    const wasDown = destroyedKeys.has(key);
    const maxHp = maxHpFor(b);
    const t = {
      mesh: m, shadow: sh, alive: !wasDown, town: townIdx, key,
      kind: b.kind || 'house', pts: b.pts || 25, volatile: !!b.volatile,
      maxHp, hp: wasDown ? 0 : maxHp,
      box: { x0: b.x, x1: b.x + b.w, y0: 0, y1: b.h, z0: b.z, z1: b.z + b.d },
      center: new THREE.Vector3(b.x + b.w/2, b.h*0.55, b.z + b.d/2),
      w: b.w, d: b.d, h: b.h, cx, cz, chunkRec: rec
    };
    if (wasDown){
      m.visible = false;
      sh.visible = false;
      const rub = makeRubbleSlab(t.center.x, t.center.z, t.w, t.d);
      scene.add(rub);
      rec.props.push(rub);
      t.rubble = rub;
    }
    targets.push(t);
    rec.targets.push(t);
  }
  chunks.set(k, rec);
  queue.push(rec);
}

function bakeAll(force){
  if (!queue.length) return;
  const cx0 = S.x / CHUNK | 0, cz0 = S.z / CHUNK | 0;
  // Always bake chunks directly beneath and ahead of the aircraft first!
  queue.sort((a, b) => {
    const da = (a.cx - cx0) * (a.cx - cx0) + (a.cz - cz0) * (a.cz - cz0);
    const db = (b.cx - cx0) * (b.cx - cx0) + (b.cz - cz0) * (b.cz - cz0);
    return da - db;
  });
  let budget = force ? 25 : 3;
  const t0 = performance.now();
  while (queue.length && budget > 0){
    const rec = queue.shift();
    if (!chunks.has(chunkKey(rec.cx, rec.cz))) continue;
    if (rec.baked) continue;
    const cv = bakeChunk(rec.cx, rec.cz);
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = THREE.NoColorSpace;
    rec.mat.map = tex;
    rec.mat.color.set(0xffffff);
    rec.mat.needsUpdate = true;
    rec.baked = true;
    budget--;
    if (!force && performance.now() - t0 > 9) break;
  }
}

let streamCx = 1e9, streamCz = 1e9;
function stream(){
  const cx0 = S.x/CHUNK|0, cz0 = S.z/CHUNK|0;
  const R = 10;
  /* Only rescan the chunk grid when the aircraft crosses into a new chunk.
     Running the (2R+1)^2 ensure pass every frame was the main CPU cost at long draw distance. */
  if (cx0 !== streamCx || cz0 !== streamCz){
    streamCx = cx0; streamCz = cz0;
    for (let dz=-R; dz<=R; dz++) for (let dx=-R; dx<=R; dx++) ensureChunk(null, dx, dz);
  }
  let removed = false;
  for (const [k, rec] of chunks){
    if (Math.abs(rec.cx - cx0) > R+1 || Math.abs(rec.cz - cz0) > R+1){
      scene.remove(rec.mesh);
      rec.mesh.geometry.dispose();
      if (rec.mat.map) rec.mat.map.dispose();
      rec.mat.dispose();
      for (const sp of rec.props){
        scene.remove(sp);
        if (sp.geometry && !sp.userData.sharedGeo && !sp.isSprite) sp.geometry.dispose();
        if (sp.material && !sp.material.userData?.sharedMat && !sp.material.userData?.sharedSpriteMat) sp.material.dispose();
      }
      for (const t of rec.targets){ t.alive = false; }
      const dead = new Set(rec.targets);
      targets = targets.filter(t => !dead.has(t));
      chunks.delete(k);
      removed = true;
    }
  }
  if (removed && queue.length){
    queue = queue.filter(r => !r.baked && chunks.has(chunkKey(r.cx, r.cz)));
  }
  bakeAll(false);
}

/* ---------------- flak emplacements ---------------- */
function spawnFlaks(){
  for (const fl of flaks){
    scene.remove(fl.mesh);
    if (fl.mesh.geometry) fl.mesh.geometry.dispose();
  }
  flaks = [];
  for (let ti = 0; ti < TOWNS.length; ti++){
    const t = TOWNS[ti];
    const count = t.tier === 'city' ? 4 : (t.tier === 'military' ? 3 : 2);
    for (let k = 0; k < count; k++){
      const a = ti * 1.7 + (k / count) * Math.PI * 2 + 0.5;
      const x = t.x + Math.cos(a) * (t.r * 1.24);
      const z = t.z + Math.sin(a) * (t.r * 1.24);
      const mesh = flakGun();
      mesh.position.set(x, 0, z);
      mesh.rotation.y = Math.atan2(t.x - x, t.z - z);
      scene.add(mesh);
      flaks.push({
        x, z, mesh, hp: 65, maxHp: 65, alive: true, respawnAt: 0, cd: 1 + Math.random()*2,
        isFlak: true, town: ti, h: 18, center: new THREE.Vector3(x, 9, z),
        box: { x0: x-24, x1: x+24, y0: 0, y1: 18, z0: z-24, z1: z+24 }
      });
    }
  }
  // Ring every Command Bunker with 4 heavy AA guns
  for (let bi = 0; bi < BUNKERS.length; bi++){
    const bk = BUNKERS[bi];
    for (let k = 0; k < 4; k++){
      const a = 0.6 + k * (Math.PI/2) + 0.15;
      const x = bk.x + Math.cos(a) * 430;
      const z = bk.z + Math.sin(a) * 430;
      const mesh = flakGun();
      mesh.position.set(x, 0, z);
      mesh.rotation.y = Math.atan2(bk.x - x, bk.z - z);
      scene.add(mesh);
      flaks.push({
        x, z, mesh, hp: 75, maxHp: 75, alive: true, respawnAt: 0, cd: 1 + Math.random()*2,
        isFlak: true, town: -1, h: 18, center: new THREE.Vector3(x, 9, z),
        box: { x0: x-24, x1: x+24, y0: 0, y1: 18, z0: z-24, z1: z+24 }
      });
    }
  }
}

function killFlak(fl){
  if (!fl.alive) return;
  fl.alive = false;
  fl.mesh.visible = false;
  fl.respawnAt = S.t + 120; // longer respawn in open world so clearing AA matters!
  combat.blast(fl.x, 8, fl.z, 95);
  S.destroyed += 1;
  const g = awardPts(40, fl.x, 18, fl.z, '#FFB347');
  if (Math.random() < 0.35) spawnPickup(fl.x, fl.z, 'repair');
  else if (Math.random() < 0.45) spawnPickup(fl.x, fl.z, 'missile');
  S.shake = Math.max(S.shake, 0.3);
  S.msg = 'FLAK DESTROYED  +' + g + ' PTS'; S.msgT = 1.6;
}

function reviveFlak(fl){
  fl.alive = true; fl.hp = fl.maxHp; fl.mesh.visible = true;
}

function updateFlaks(dt){
  const campFireMult = 1 / (1 + Math.min(0.6, ((S.campaign || 1) - 1) * 0.15));
  for (const fl of flaks){
    if (!fl.alive){
      if (S.t > fl.respawnAt) reviveFlak(fl);
      continue;
    }
    fl.cd -= dt;
    const d = Math.hypot(S.x - fl.x, S.z - fl.z);
    if (d > 750) continue; // fast spatial skip across 50+ AA guns
    if (S.mode === 'fly' && d < 540 && S.y < 165 && fl.cd <= 0){
      fl.cd = 2.6 * campFireMult;
      sfx.flak();
      const bx = S.x + (Math.random()-0.5)*130;
      const bz = S.z + (Math.random()-0.5)*130;
      combat.blast(bx, S.y, bz, 70);
      if (Math.hypot(S.x - bx, S.z - bz) < 50) playerHit(7);
      S.shake = Math.max(S.shake, 0.28);
    }
  }
}

/* ---------------- ground-to-air SAM missile batteries ---------------- */
function spawnSams(){
  for (const sm of samSites){
    scene.remove(sm.mesh);
  }
  samSites = [];
  const anchors = [];
  for (let ti = 0; ti < TOWNS.length; ti++){
    const t = TOWNS[ti];
    if (t.tier === 'military' || t.name === 'CITADEL CAPITAL'){
      anchors.push({ x: t.x, z: t.z, r: t.r * 1.18, town: ti, name: t.name, count: 2 });
    }
  }
  for (const bk of BUNKERS){
    anchors.push({ x: bk.x, z: bk.z, r: 520, town: -1, name: bk.name, count: 2 });
  }
  for (let ai = 0; ai < anchors.length; ai++){
    const a0 = anchors[ai];
    for (let k = 0; k < a0.count; k++){
      const ang = ai * 1.3 + k * Math.PI + 0.45;
      const x = a0.x + Math.cos(ang) * a0.r;
      const z = a0.z + Math.sin(ang) * a0.r;
      const mesh = samLauncher();
      mesh.position.set(x, 0, z);
      scene.add(mesh);
      samSites.push({
        id: 'sam_' + ai + '_' + k,
        name: a0.name + ' SAM',
        x, z, mesh, hp: 110, maxHp: 110, alive: true, respawnAt: 0,
        cd: 4 + Math.random() * 4, isSam: true, town: a0.town, h: 20,
        center: new THREE.Vector3(x, 12, z),
        box: { x0: x - 24, x1: x + 24, y0: 0, y1: 22, z0: z - 24, z1: z + 24 }
      });
    }
  }
  if (GW_DEBUG) window.__sams = samSites;
}

function killSam(sm){
  if (!sm || !sm.alive) return;
  sm.alive = false;
  sm.mesh.visible = false;
  sm.respawnAt = S.t + 160;
  combat.blast(sm.x, 12, sm.z, 130);
  S.destroyed += 1;
  S.samsKilled += 1;
  const g = awardPts(95, sm.x, 22, sm.z, '#FF8A65');
  spawnPickup(sm.x, sm.z, Math.random() < 0.5 ? 'missile' : 'repair');
  S.shake = Math.max(S.shake, 0.45);
  S.msg = 'SAM BATTERY DESTROYED  +' + g + ' PTS'; S.msgT = 2.0;
  checkContractComplete('sam', sm.id);
}

function reviveSam(sm){
  sm.alive = true; sm.hp = sm.maxHp; sm.mesh.visible = true;
}

function spawnSamMissile(sm){
  const dir = new THREE.Vector3(S.x - sm.x, S.y - 16, S.z - sm.z).normalize();
  sfx.alarm();
  const pos = new THREE.Vector3(sm.x, 18, sm.z);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: missileTex(), transparent: true, depthWrite: false, fog: true }));
  sp.scale.set(22, 22, 1);
  sp.position.copy(pos);
  scene.add(sp);
  jMissiles.push({ sprite: sp, pos, vel: dir.multiplyScalar(490), life: 9.5, isSam: true, decoy: null });
}

function updateSams(dt){
  const campMult = 1 / (1 + Math.min(0.45, ((S.campaign || 1) - 1) * 0.12));
  for (const sm of samSites){
    if (!sm.alive){
      if (S.t > sm.respawnAt) reviveSam(sm);
      continue;
    }
    sm.cd -= dt;
    const d = Math.hypot(S.x - sm.x, S.z - sm.z);
    if (d > 1750) continue;
    // Track player with angled launcher pod
    if (sm.mesh.userData && sm.mesh.userData.pod){
      sm.mesh.userData.pod.rotation.y = Math.atan2(S.x - sm.x, S.z - sm.z);
    }
    if (S.mode === 'fly' && d < 1550 && d > 160 && sm.cd <= 0 && S.stealthT <= 0){
      sm.cd = (9.5 + Math.random() * 2.5) * campMult;
      spawnSamMissile(sm);
      comms.say('incoming');
    }
  }
}

/* ---------------- live timed AWACS open-world contracts ---------------- */
function pickContract(){
  const options = [];
  // 1. VIP Convoy interception
  const liveConvoys = convoys.filter(c => c.vehicles.some(v => v.alive));
  if (liveConvoys.length){
    const c = liveConvoys[Math.floor(Math.random() * liveConvoys.length)];
    const lead = c.vehicles.find(v => v.alive);
    options.push({
      kind: 'convoy', refId: c.id, title: 'VIP CONVOY AMBUSH',
      bonus: 500, x: lead.x, z: lead.z, conv: c
    });
  }
  // 2. Heavy Gunship air boss bounty
  if (airforce){
    const liveBoss = airforce.jets.filter(j => j.alive && j.isBoss);
    if (liveBoss.length){
      const b = liveBoss[Math.floor(Math.random() * liveBoss.length)];
      options.push({
        kind: 'boss', refId: b.label || 'HEAVY GUNSHIP', title: 'GUNSHIP BOUNTY',
        bonus: 650, x: b.x, z: b.z, jet: b
      });
    }
  }
  // 3. SAM suppression contract
  const liveSams = samSites.filter(sm => sm.alive);
  if (liveSams.length){
    const sm = liveSams[Math.floor(Math.random() * liveSams.length)];
    options.push({
      kind: 'sam', refId: sm.id, title: 'SAM BATTERY',
      bonus: 450, x: sm.x, z: sm.z, sam: sm
    });
  }
  if (!options.length) return null;
  const pick = options[Math.floor(Math.random() * options.length)];
  pick.expiresAt = S.t + 135;
  pick.totalTime = 135;
  return pick;
}

export function spawnContractNow(){
  const c = pickContract();
  if (!c) return null;
  activeContract = c;
  nextContractAt = S.t + 160;
  S.msg = 'AWACS CONTRACT: ' + c.title + ' (+' + c.bonus + ' PTS)';
  S.msgT = 3.2;
  sfx.lock();
  comms.say('incoming');
  return c;
}

function checkContractComplete(kind, refId){
  if (!activeContract) return;
  if (activeContract.kind !== kind) return;
  if (kind === 'convoy' && activeContract.refId !== refId) return;
  if (kind === 'sam' && activeContract.refId !== refId) return;
  const payout = awardPts(activeContract.bonus);
  S.contractsDone += 1;
  S.msg = 'CONTRACT COMPLETE: ' + activeContract.title + '  +' + payout + ' PTS!';
  S.msgT = 3.8;
  comms.say('win');
  activeContract = null;
  nextContractAt = S.t + 115;
}

function updateContracts(dt){
  if (S.mode !== 'fly') return;
  if (!activeContract){
    if (S.t >= nextContractAt) spawnContractNow();
    return;
  }
  // Refresh moving target coords
  if (activeContract.kind === 'convoy' && activeContract.conv){
    const lead = activeContract.conv.vehicles.find(v => v.alive);
    if (lead){ activeContract.x = lead.x; activeContract.z = lead.z; }
    else { checkContractComplete('convoy', activeContract.refId); return; }
  } else if (activeContract.kind === 'boss' && activeContract.jet){
    if (activeContract.jet.alive){ activeContract.x = activeContract.jet.x; activeContract.z = activeContract.jet.z; }
    else { checkContractComplete('boss', activeContract.refId); return; }
  } else if (activeContract.kind === 'sam' && activeContract.sam){
    if (!activeContract.sam.alive){ checkContractComplete('sam', activeContract.refId); return; }
  }
  if (S.t >= activeContract.expiresAt){
    S.msg = 'AWACS CONTRACT EXPIRED'; S.msgT = 2.0;
    activeContract = null;
    nextContractAt = S.t + 95;
  }
}

/* ---------------- moving armored highway convoys ---------------- */
const CONVOY_ROADS = [0, 1, 3, 5, 7, 12, 15, 21, 28, 32]; // 10 major highways across all 5 biomes

function spawnConvoys(){
  for (const v of convoyVehicles){
    scene.remove(v.mesh);
    if (v.mesh.geometry) v.mesh.geometry.dispose();
  }
  convoys = [];
  convoyVehicles = [];
  for (let ci = 0; ci < CONVOY_ROADS.length; ci++){
    const r = ROADS[CONVOY_ROADS[ci]];
    if (!r) continue;
    const dx = r[2] - r[0], dz = r[3] - r[1];
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const conv = {
      id: ci, x1: r[0], z1: r[1], x2: r[2], z2: r[3], ux, uz, len,
      pos: len * (0.25 + (ci % 4) * 0.16),
      dir: (ci % 2 === 0) ? 1 : -1,
      speed: 46 + (ci % 3) * 6,
      respawnAt: 0,
      vehicles: []
    };
    const kinds = len > 10500 ? ['guntruck', 'tanker', 'cargo', 'tanker'] : ['guntruck', 'tanker', 'cargo'];
    for (let vi = 0; vi < kinds.length; vi++){
      const kind = kinds[vi];
      const mesh = convoyTruck(kind);
      scene.add(mesh);
      const hp = kind === 'guntruck' ? 85 : (kind === 'tanker' ? 60 : 70);
      const v = {
        convoy: conv, kind, offset: -vi * 64, mesh,
        alive: true, isConvoy: true, volatile: kind === 'tanker',
        hp, maxHp: hp, pts: kind === 'guntruck' ? 55 : (kind === 'tanker' ? 50 : 45),
        cd: 1.5 + Math.random() * 2,
        x: r[0], z: r[1], h: 16,
        center: new THREE.Vector3(r[0], 8, r[1]),
        box: { x0: r[0]-16, x1: r[0]+16, y0: 0, y1: 16, z0: r[1]-16, z1: r[1]+16 }
      };
      conv.vehicles.push(v);
      convoyVehicles.push(v);
    }
    convoys.push(conv);
  }
  if (GW_DEBUG) window.__convoys = convoyVehicles;
}

function reviveConvoy(conv){
  conv.pos = conv.len * 0.2;
  conv.dir = 1;
  for (const v of conv.vehicles){
    v.alive = true; v.hp = v.maxHp; v.mesh.visible = true;
  }
}

function killConvoyVehicle(v){
  if (!v || !v.alive) return;
  v.alive = false;
  v.mesh.visible = false;
  S.destroyed += 1;
  combat.blast(v.x, 10, v.z, v.volatile ? 175 : 115);
  const g = awardPts(v.pts || 45, v.x, 20, v.z, v.volatile ? '#FF8A3D' : '#FFE08A');
  if (v.volatile && blastDepth < 3){
    blastDepth++;
    addDmg(v.x, 34, v.z, 'TANKER BLAST!', '#FF7A28');
    onBlast(v.x, 10, v.z, 185, 180);
    blastDepth--;
    spawnPickup(v.x, v.z, 'fuel');
  } else if (v.kind === 'guntruck'){
    spawnPickup(v.x, v.z, 'repair');
  } else {
    spawnPickup(v.x, v.z, Math.random() < 0.55 ? 'bomb' : 'missile');
  }
  S.shake = Math.max(S.shake, v.volatile ? 0.65 : 0.35);
  // Check if entire convoy is wiped!
  const conv = v.convoy;
  if (conv && conv.vehicles.every(u => !u.alive)){
    conv.respawnAt = S.t + 180;
    S.convoysKilled += 1;
    const bonusG = awardPts(200);
    S.msg = 'SUPPLY CONVOY WIPED!  +' + bonusG + ' PTS';
    S.msgT = 2.8;
    checkContractComplete('convoy', conv.id);
  } else {
    S.msg = 'CONVOY ' + v.kind.toUpperCase() + ' DESTROYED  +' + g + ' PTS';
    S.msgT = 1.6;
  }
}

function updateConvoys(dt){
  for (const conv of convoys){
    const anyAlive = conv.vehicles.some(v => v.alive);
    if (!anyAlive){
      if (conv.respawnAt > 0 && S.t > conv.respawnAt) reviveConvoy(conv);
      continue;
    }
    conv.pos += conv.dir * conv.speed * dt;
    if (conv.pos > conv.len - 220){ conv.pos = conv.len - 220; conv.dir = -1; }
    else if (conv.pos < 220){ conv.pos = 220; conv.dir = 1; }
    const heading = Math.atan2(conv.ux * conv.dir, conv.uz * conv.dir);

    for (const v of conv.vehicles){
      if (!v.alive) continue;
      const distAlong = Math.max(40, Math.min(conv.len - 40, conv.pos + v.offset * conv.dir));
      const vx = conv.x1 + conv.ux * distAlong;
      const vz = conv.z1 + conv.uz * distAlong;
      v.x = vx; v.z = vz;
      v.center.set(vx, 8, vz);
      v.box.x0 = vx - 16; v.box.x1 = vx + 16;
      v.box.z0 = vz - 16; v.box.z1 = vz + 16;

      const dP = Math.hypot(S.x - vx, S.z - vz);
      v.mesh.visible = dP < 2800;
      if (v.mesh.visible){
        v.mesh.position.set(vx, 0, vz);
        v.mesh.rotation.y = heading;
      }
      if (v.kind === 'guntruck' && S.mode === 'fly' && dP < 520 && S.y < 160){
        v.cd -= dt;
        if (v.cd <= 0){
          v.cd = 3.1;
          sfx.flak();
          const bx = S.x + (Math.random()-0.5)*140;
          const bz = S.z + (Math.random()-0.5)*140;
          combat.blast(bx, S.y, bz, 58);
          if (Math.hypot(S.x - bx, S.z - bz) < 46) playerHit(5);
        }
      }
    }
  }
}

/* ---------------- persistent open-world campaign progress ---------------- */
function exportDesertProgress(){
  const clearedTowns = [];
  for (let i = 0; i < townCleared.length; i++) if (townCleared[i]) clearedTowns.push(i);
  const clearedBunkers = [];
  for (const bk of bunkers) if (!bk.alive) clearedBunkers.push(bk.id);
  return {
    campaign: S.campaign || 1,
    clearedTowns,
    clearedBunkers,
    destroyedKeys: Array.from(destroyedKeys).slice(0, 1500),
    lastBase: activeBase ? activeBase.id : 'home'
  };
}

function emitProgress(){
  savedDesertState = exportDesertProgress();
  if (onProgressSave) onProgressSave(savedDesertState);
}

function applySavedProgress(d){
  if (!d) return;
  S.campaign = Math.max(1, d.campaign || 1);
  destroyedKeys.clear();
  townCleared = TOWNS.map(() => false);
  townDestroyed = TOWNS.map(() => 0);

  if (Array.isArray(d.destroyedKeys)){
    for (const k of d.destroyedKeys) destroyedKeys.add(k);
  }
  if (Array.isArray(d.clearedTowns)){
    for (const ti of d.clearedTowns){
      if (ti >= 0 && ti < TOWNS.length){
        townCleared[ti] = true;
        for (const k of townKeys[ti]) destroyedKeys.add(k);
      }
    }
  }
  S.townsDone = 0;
  for (let ti = 0; ti < TOWNS.length; ti++){
    let cnt = 0;
    for (const k of townKeys[ti]) if (destroyedKeys.has(k)) cnt++;
    townDestroyed[ti] = cnt;
    if (townCleared[ti] || cnt >= townTotals[ti]){
      townCleared[ti] = true;
      S.townsDone++;
    }
  }
  const doneB = new Set(Array.isArray(d.clearedBunkers) ? d.clearedBunkers : []);
  S.bunkersDone = 0;
  for (const bk of bunkers){
    if (doneB.has(bk.id)){
      bk.alive = false; bk.hp = 0; bk.mesh.visible = false;
      S.bunkersDone++;
    } else {
      bk.alive = true; bk.hp = bk.maxHp; bk.mesh.visible = true;
    }
  }
  // Sync any already-loaded chunk targets
  for (const t of targets){
    const down = destroyedKeys.has(t.key);
    t.alive = !down;
    t.hp = down ? 0 : t.maxHp;
    t.mesh.visible = !down;
    t.shadow.visible = !down;
    if (down && !t.rubble){
      const rub = makeRubbleSlab(t.center.x, t.center.z, t.w, t.d);
      scene.add(rub);
      if (t.chunkRec) t.chunkRec.props.push(rub);
      t.rubble = rub;
    } else if (!down && t.rubble){
      scene.remove(t.rubble);
      t.rubble = null;
    }
  }
  if (d.lastBase){
    const found = AIRFIELDS.find(af => af.id === d.lastBase);
    if (found) activeBase = found;
  }
}

function checkTheaterComplete(){
  if (S.townsDone >= TOWNS.length && S.bunkersDone >= BUNKERS.length){
    const campBonus = awardPts(3500);
    S.campaign = (S.campaign || 1) + 1;
    S.msg = 'THEATER LIBERATED! +' + campBonus + ' PTS · CAMPAIGN #' + S.campaign + ' READY!';
    S.msgT = 5.0;
    comms.say('win', { force: true, prio: 3 });
    resetTowns();
    for (const bk of bunkers){ bk.alive = true; bk.hp = bk.maxHp; bk.mesh.visible = true; }
    S.townsDone = 0; S.bunkersDone = 0;
    if (airforce) airforce.setDifficulty(loadout.level + ((S.campaign || 1) - 1) * 2);
    emitProgress();
  }
}

/* ---------------- settlements & theater progress ---------------- */
function onTownCleared(i){
  const tw = TOWNS[i];
  S.townsDone += 1;
  const streakAdd = tw.tier === 'city' ? 25 : (tw.tier === 'industrial' || tw.tier === 'military' ? 15 : 10);
  S.bonus += streakAdd;
  const payout = awardPts(tw.ptsClear || 300);
  const tag = tw.tier === 'city' ? 'CITY LIBERATED!' : 'SECTOR CLEARED!';
  S.msg = tw.name + ' ' + tag + '  +' + payout + ' PTS';
  S.msgT = 3.8;
  if (S.waypoint && S.waypoint.townIdx === i) S.waypoint = null;
  comms.say('win');
  if (airforce) airforce.setBonus(S.bonus);
  emitProgress();
  checkTheaterComplete();
}

function resetTowns(){
  destroyedKeys.clear();
  townCleared = TOWNS.map(() => false);
  townDestroyed = TOWNS.map(() => 0);
  for (const t of targets){
    if (t.town == null || t.town < 0) continue;
    t.alive = true;
    t.hp = t.maxHp;
    t.mesh.visible = true;
    t.shadow.visible = true;
    if (t.rubble){ scene.remove(t.rubble); t.rubble = null; }
  }
  for (const fl of flaks) reviveFlak(fl);
  for (const sm of samSites) reviveSam(sm);
}

function applyLandingRules(){
  // Open-world campaign: landing at any friendly airfield saves & preserves your conquered theater!
  emitProgress();
  if (airforce) airforce.setBonus(S.bonus);
}

/* ---------------- damage ---------------- */
function killTarget(t){
  if (!t) return;
  if (t.isAir){ killJet(t); return; }
  if (t.isFlak){ killFlak(t); return; }
  if (t.isSam){ killSam(t); return; }
  if (t.isBunker){ killBunker(t); return; }
  if (t.isConvoy){ killConvoyVehicle(t); return; }
  destroyBuilding(t);
}

function killBunker(bk){
  if (!bk || !bk.alive) return;
  bk.alive = false;
  bk.mesh.visible = false;
  combat.blast(bk.x, 30, bk.z, 260);
  combat.blast(bk.x + 36, 20, bk.z + 24, 190);
  combat.blast(bk.x - 32, 22, bk.z - 28, 170);
  S.destroyed += 1;
  S.bunkersDone += 1;
  S.bonus += 25;
  const g = awardPts(bk.pts || 750, bk.x, 45, bk.z, '#FF9288');
  spawnPickup(bk.x + 30, bk.z, 'repair');
  spawnPickup(bk.x - 30, bk.z, 'fuel');
  if (S.waypoint && S.waypoint.bunkerId === bk.id) S.waypoint = null;
  S.shake = 1;
  if (S.bunkersDone >= BUNKERS.length){
    const masterPts = awardPts(2000);
    S.msg = 'ALL 3 BUNKERS DOWN! THEATER MASTERY +' + masterPts + ' PTS — EXTRACT AT EDGE!';
  } else {
    S.msg = bk.name + ' DESTROYED +' + g + ' PTS — EXTRACT AT EDGE OR HUNT MORE!';
  }
  S.msgT = 4.6;
  if (airforce) airforce.setBonus(S.bonus);
  emitProgress();
  checkTheaterComplete();
}

function killJet(j){
  if (!j.alive) return;
  airforce.killNow(j);
  if (j.isBoss){
    combat.blast(j.x, j.y, j.z, 240);
    combat.blast(j.x + 30, j.y + 8, j.z - 24, 170);
    spawnPickup(j.x, j.z, 'repair');
    spawnPickup(j.x + 28, j.z + 18, 'missile');
    S.airKills += 1;
    S.bossKills += 1;
    const g = awardPts(j.pts || 320, j.x, j.y + 18, j.z, '#FF9288');
    S.msg = (j.label || 'HEAVY GUNSHIP') + ' DOWN!  +' + g + ' PTS';
    S.msgT = 3.4;
    S.shake = 0.9;
    comms.say('kill');
    checkContractComplete('boss', j.label || 'HEAVY GUNSHIP');
    return;
  }
  combat.blast(j.x, j.y, j.z, 120);
  spawnPickup(j.x, j.z, 'missile');
  S.airKills += 1;
  awardPts(j.pts || (j.kind === 'stealth' ? 85 : 55), j.x, j.y, j.z, '#63E0FF');
  S.shake = Math.max(S.shake, 0.35);
}

function destroyBuilding(t){
  if (!t.alive) return;
  t.alive = false;
  if (airforce) airforce.alert(t.center.x, t.center.z, 4500);
  if (t.key && !destroyedKeys.has(t.key)){
    destroyedKeys.add(t.key);
    if (t.town != null && t.town >= 0){
      townDestroyed[t.town] = (townDestroyed[t.town] || 0) + 1;
      if (!townCleared[t.town] && townDestroyed[t.town] >= townTotals[t.town]){
        townCleared[t.town] = true;
        onTownCleared(t.town);
      }
    }
  }
  t.mesh.visible = false;
  t.shadow.visible = false;
  const rub = makeRubbleSlab(t.center.x, t.center.z, t.w, t.d);
  scene.add(rub);
  if (t.chunkRec) t.chunkRec.props.push(rub);
  t.rubble = rub;
  t.smokeUntil = S.t + 7.5;

  const isBig = t.kind === 'skyscraper' || t.kind === 'powerPlant' || t.volatile;
  combat.blast(t.center.x, Math.min(36, t.h * 0.45), t.center.z, isBig ? 185 : 135);
  awardPts(t.pts || 25, t.center.x, Math.min(40, t.h * 0.6), t.center.z, t.volatile ? '#FF8A3D' : '#FFE08A');

  // Volatile fuel depot chain explosion + dark oil-fire smoke column!
  if (t.volatile && blastDepth < 3){
    blastDepth++;
    addDmg(t.center.x, 42, t.center.z, 'CHAIN BLAST!', '#FF7A28');
    combat.blast(t.center.x + 22, 18, t.center.z - 18, 220);
    combat.puff(t.center.x, 26, t.center.z, 54, 3.2);
    onBlast(t.center.x, 14, t.center.z, 230, 210);
    blastDepth--;
    spawnPickup(t.center.x, t.center.z, 'fuel');
  } else {
    const r = Math.random();
    if (r < 0.32) spawnPickup(t.center.x + (Math.random()-0.5)*30, t.center.z + (Math.random()-0.5)*30, 'bomb');
    else if (r < 0.48) spawnPickup(t.center.x, t.center.z, 'fuel');
    else if (r < 0.60) spawnPickup(t.center.x, t.center.z, 'missile');
    else if (r < 0.72) spawnPickup(t.center.x, t.center.z, 'repair');
  }
  S.destroyed++;
  S.shake = Math.max(S.shake, isBig ? 0.78 : 0.55);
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
  for (const bk of bunkers){
    if (bk.alive && Math.hypot(bk.x - x, bk.z - z) < radius * 1.2){
      bk.hp -= dmg;
      addDmg(bk.x, 34, bk.z, String(Math.round(dmg)), '#FFD27A');
      if (bk.hp <= 0) killBunker(bk);
    }
  }
  for (const fl of flaks){
    if (!fl.alive) continue;
    if (Math.hypot(fl.x - x, fl.z - z) < radius * 1.15){
      fl.hp -= dmg;
      addDmg(fl.x, 14, fl.z, String(Math.round(dmg)), '#FFB347');
      if (fl.hp <= 0) killFlak(fl);
    }
  }
  for (const sm of samSites){
    if (!sm.alive) continue;
    if (Math.hypot(sm.x - x, sm.z - z) < radius * 1.15){
      sm.hp -= dmg;
      addDmg(sm.x, 18, sm.z, String(Math.round(dmg)), '#FF8A65');
      if (sm.hp <= 0) killSam(sm);
    }
  }
  for (const v of convoyVehicles){
    if (!v.alive) continue;
    if (Math.hypot(v.x - x, v.z - z) < radius * 1.15){
      v.hp -= dmg;
      addDmg(v.x, 14, v.z, String(Math.round(dmg)), '#FFB347');
      if (v.hp <= 0) killConvoyVehicle(v);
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

/* Cached: at long draw distance `targets` holds hundreds of buildings, and rebuilding this
   array every frame (bullets + lock + HUD) was a large slice of the CPU budget. */
let liveTargetsCache = null, liveTargetsStamp = 0;
function getAllLiveTargets(){
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  if (liveTargetsCache && now - liveTargetsStamp < 120) return liveTargetsCache;
  liveTargetsStamp = now;
  const out = [];
  for (const t of targets) if (t.alive) out.push(t);
  for (const j of airforce.jets) if (j.alive) out.push(j);
  for (const f of flaks) if (f.alive && Math.hypot(f.x - S.x, f.z - S.z) < 2200) out.push(f);
  for (const sm of samSites) if (sm.alive && Math.hypot(sm.x - S.x, sm.z - S.z) < 2400) out.push(sm);
  for (const v of convoyVehicles) if (v.alive && Math.hypot(v.x - S.x, v.z - S.z) < 2400) out.push(v);
  for (const bk of bunkers) if (bk.alive) out.push(bk);
  liveTargetsCache = out;
  return out;
}

function updateBullets(dt){
  const live = getAllLiveTargets();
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
  let airTarget = (S.lock && (S.lock.isAir || S.lock.isFlak || S.lock.isSam || S.lock.isConvoy || (loadout.wideCone && S.lock.alive)) && S.lock.alive) ? S.lock : null;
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
  if (GW_DEBUG) window.__shot = { hit: null,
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

export function dropClusterBomb(){
  if (loadout.noBombs || S.clusters <= 0 || S.clusterCd > 0) return false;
  S.clusters--;
  S.clusterCd = 1.4;
  fwdOf(S.heading);
  const rx = Math.cos(S.heading), rz = -Math.sin(S.heading);
  const spread = [
    [0, 0], [-65, 35], [65, 35], [-110, -40], [110, -40]
  ];
  if ((loadout.clusterLv || 0) >= 2){ spread.push([-45, 95], [45, 95]); }
  if ((loadout.clusterLv || 0) >= 3){ spread.push([-145, 10], [145, 10]); }
  S.bombsDropped += spread.length;
  for (const [lat, lon] of spread){
    const p = new THREE.Vector3(S.x + rx * (lat * 0.2), S.y - 6, S.z + rz * (lat * 0.2));
    const v = new THREE.Vector3(fwd.x * (S.speed + lon * 1.4) + rx * lat * 1.3, -15, fwd.z * (S.speed + lon * 1.4) + rz * lat * 1.3);
    combat.bomb(p, v);
  }
  S.msg = 'CLUSTER CARPET (' + spread.length + 'X) RELEASED! (' + S.clusters + ' LEFT)'; S.msgT = 1.8;
  S.shake = Math.max(S.shake, 0.35);
  return true;
}

function fireMissile(){
  if (!S.lock || !S.lock.alive){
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
    for (const sgn of [-1, 1]){
      const wp = new THREE.Vector3(p.x + rx*(16*sgn), p.y - 1, p.z + rz*(16*sgn));
      combat.missile(wp, dir, S.lock, { radius: mRadius, dmg: Math.round(mDmg * 0.72), boomSize: mBoom });
    }
  } else if (loadout.isChopper){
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

/* ---------------- 64 KM Theater Tactical Map Base Texture ---------------- */
function buildMinimap(){
  const SZ = 256;
  const c = document.createElement('canvas');
  c.width = SZ; c.height = SZ;
  const g = c.getContext('2d');
  const img = g.createImageData(SZ, SZ);
  for (let y = 0; y < SZ; y++){
    const wz = (y / SZ) * WORLD;
    for (let x = 0; x < SZ; x++){
      const wx = (x / SZ) * WORLD;
      const rgb = sampleMacroTerrain(wx, wz, x, y);
      const o = (y * SZ + x) * 4;
      img.data[o] = rgb[0]; img.data[o+1] = rgb[1]; img.data[o+2] = rgb[2]; img.data[o+3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // Subtle sector grid lines every 16 KM
  g.strokeStyle = 'rgba(20,16,12,0.22)'; g.lineWidth = 1;
  for (let i = 1; i < 4; i++){
    const p = (i / 4) * SZ;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, SZ); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(SZ, p); g.stroke();
  }

  // Highway network
  g.strokeStyle = 'rgba(38,34,30,0.88)'; g.lineWidth = 1.6;
  for (const r of ROADS){
    g.beginPath();
    g.moveTo((r[0]/WORLD)*SZ, (r[1]/WORLD)*SZ);
    g.lineTo((r[2]/WORLD)*SZ, (r[3]/WORLD)*SZ);
    g.stroke();
  }
  // Oases
  for (const o of OASES){
    g.fillStyle = 'rgba(60,188,206,0.9)';
    g.beginPath(); g.arc((o.x/WORLD)*SZ, (o.z/WORLD)*SZ, 2.4, 0, Math.PI*2); g.fill();
  }
  return c;
}

/* ---------------- update ---------------- */
let pickups = [];
let lockIdx = 0;

function stepFly(dt){
  let turn = 0;
  if (keys.KeyA || keys.ArrowLeft) turn -= 1;
  if (keys.KeyD || keys.ArrowRight) turn += 1;
  turn += (padState.turn || 0) + (touchState.turn || 0);
  turn = Math.max(-1, Math.min(1, turn));

  const wantBurn = !!(keys.ShiftLeft || keys.ShiftRight || padState.burn || touchState.burn) && !loadout.noBoost;
  if (wantBurn && !S.burnLock){ if (S.band < 2) S.band = 2; }
  else if (S.band === 2) S.band = 1;
  if (loadout.noBoost && S.band > 1) S.band = 1;
  const drain = 0.20 / (loadout.burnCap || 1);
  S.burn = Math.max(0, Math.min(1, S.burn + (S.band === 2 ? -drain : 0.19) * dt));
  if (S.burn <= 0.001){ S.burn = 0; S.burnLock = true; }
  if (S.burnLock && S.burn > 0.35) S.burnLock = false;

  if (S.stealthT > 0){
    S.stealthT -= dt;
    if (S.stealthT <= 0){
      const sp = (loadout.plane && loadout.plane.special) || { name: 'SPECIAL', cd: 18 };
      S.stealthT = 0;
      S.stealthCd = loadout.isChopper ? ((loadout.plane && loadout.plane.stealthCd) || sp.cd || 45.0) : (sp.cd || 18.0);
      S.msg = sp.name + ' OFFLINE · ' + Math.round(S.stealthCd) + 'S RECHARGE'; S.msgT = 2.0;
    }
  } else if (S.stealthCd > 0){
    S.stealthCd = Math.max(0, S.stealthCd - dt);
  }
  if (S.rollCharges < (S.rollChargesMax || 1)){
    S.rollCd = Math.max(0, S.rollCd - dt);
    if (S.rollCd <= 0){
      S.rollCharges += 1;
      S.rollCd = S.rollCharges < (S.rollChargesMax || 1) ? (loadout.rollCdMax || 6.0) : 0;
    }
  } else {
    S.rollCd = 0;
  }
  if (S.stallT > 0) S.stallT = Math.max(0, S.stallT - dt);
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
  if (S.stallT > 0) target *= 0.5;
  const accel = S.frozen ? 2000 : (S.band === 2 ? 1650 : (loadout.isChopper ? 520 : 340));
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
  S.y += Math.sign(altTarget - S.y) * Math.min(Math.abs(altTarget - S.y), 60*dt);

  const fuelBurn = (loadout.isChopper && S.speed < 20) ? 0.08 : BANDS[S.band].burn;
  S.fuel = Math.max(0, S.fuel - fuelBurn * dt);
  if (S.fuel === 0 && !loadout.isChopper){ S.speed = Math.max(165, S.speed - 120*dt); }
  else if (S.fuel === 0 && loadout.isChopper){ S.speed = Math.min(S.speed, 170); }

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

  const M = 240;
  if (S.x < M) S.x = M;
  if (S.x > WORLD-M) S.x = WORLD-M;
  if (S.z < M) S.z = M;
  if (S.z > WORLD-M) S.z = WORLD-M;

  S.gunCd -= dt; S.bombCd -= dt; S.missileCd -= dt;
  S.clusterCd = Math.max(0, S.clusterCd - dt);
  S.flareCd = Math.max(0, S.flareCd - dt);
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

/* ---------------- multi-airfield landing & takeoff ---------------- */
function smooth(t){ return t*t*(3-2*t); }
function angLerp(a, b, t){
  let d = (b - a) % (Math.PI*2);
  if (d > Math.PI) d -= Math.PI*2;
  if (d < -Math.PI) d += Math.PI*2;
  return a + d*t;
}

function startLanding(){
  if (S.mode !== 'fly') return;
  const near = nearestAirfield(S.x, S.z);
  if (near.d > 2200){
    S.msg = 'TOO FAR FROM FRIENDLY AIRFIELD'; S.msgT = 2.2;
    return;
  }
  activeBase = near.af;
  S.mode = 'land';
  S.theaterMap = false;
  S.lock = null;
  S.seq = { phase: 'align', t: 0, from: { x: S.x, z: S.z, y: S.y, h: S.heading } };
  const tag = document.getElementById('landPrompt');
  if (tag) tag.classList.remove('is-on');
}

function stepLand(dt){
  const q = S.seq;
  const rw = runwayOf(activeBase);
  q.t += dt;
  const dur = q.phase === 'align' ? 3.0 : q.phase === 'descend' ? 3.4 : 2.8;
  const k = smooth(Math.min(1, q.t / dur));
  let to;
  if (q.phase === 'align') to = { x: activeBase.x, z: rw.z1 - 760, y: 80, h: LAND_HEADING };
  else if (q.phase === 'descend') to = { x: activeBase.x, z: rw.z1, y: 6, h: LAND_HEADING };
  else to = { x: activeBase.x, z: rw.z2 - 120, y: 6, h: LAND_HEADING };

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
  const rw = runwayOf(activeBase);
  q.t += dt;
  if (q.phase === 'turn'){
    const k = smooth(Math.min(1, q.t/1.8));
    S.heading = angLerp(q.h0, Math.PI, k);
    S.speed = 0;
    if (k >= 1){ q.phase = 'roll'; q.t = 0; q.z0 = S.z; }
  } else if (q.phase === 'roll'){
    const k = Math.min(1, q.t/3.2);
    S.speed = 440*smooth(k);
    S.z = q.z0 + (rw.z1 + 40 - q.z0)*smooth(k);
    S.y = 6;
    if (k >= 1){ q.phase = 'climb'; q.t = 0; S.y = 6; }
  } else {
    const k = Math.min(1, q.t/2.4);
    S.y = 6 + (ALT[1] - 6)*smooth(k);
    S.z -= 280*dt;
    S.speed = 340;
    if (k >= 1){
      S.mode = 'fly'; S.seq = null; S.band = 1; S.speed = BANDS[1].speed; S.altBand = 1; S.y = ALT[1];
    }
  }
}

/* ---------------- rearm panel ---------------- */
let rearmTick = 0;
function placeAtBase(){
  activeBase = (savedDesertState && savedDesertState.lastBase && AIRFIELDS.find(af => af.id === savedDesertState.lastBase)) || AIRFIELDS[0];
  const rw = runwayOf(activeBase);
  S.x = activeBase.x; S.z = rw.z2 - 300; S.y = 0;
  S.heading = Math.PI; S.speed = 0; S.band = 0; S.seq = null;
  S.mode = 'landed';
  S.tookOff = false;
  S.lock = null; S.burn = 1;
  if (savedDesertState) applySavedProgress(savedDesertState);
  else resetTowns();
  if (airforce) airforce.setBonus(S.bonus);
  camPos.set(S.x, 240, S.z - 240); camLook.set(S.x, 0, S.z + 200);
  camPosCur.copy(camPos); camLookCur.copy(camLook);
  showRearm();
}

function showRearm(){
  const el = document.getElementById('rearm');
  if (el){
    const tag = el.querySelector('.re-tag');
    if (tag) tag.textContent = (activeBase ? activeBase.name : 'HOME BASE') + ' · CAMPAIGN #' + (S.campaign || 1) + ' · ' + S.pts + ' PTS READY';
    const sn = document.getElementById('reSpecName');
    const sv = document.getElementById('reSpecVal');
    if (sn) sn.textContent = loadout.heavy ? '2X FLARES / STALL [Q]' : (loadout.noBombs ? 'STEALTH CLOAK [R]' : 'CLUSTER / FLARES');
    if (sv) sv.textContent = loadout.heavy ? (S.flares + ' FLARES') : (loadout.noBombs ? (Math.round(8 + (loadout.clusterLv >= 2 ? 2 : 0) + (loadout.clusterLv >= 3 ? 2 : 0)) + 'S') : (S.clusters + ' / ' + S.flares));
    document.querySelectorAll('[data-redeploy]').forEach(btn => {
      const id = btn.dataset.redeploy;
      const cur = activeBase && activeBase.id === id;
      btn.classList.toggle('is-cur', cur);
      btn.disabled = cur;
    });
    const fEl = document.getElementById('reFuel');
    const aEl = document.getElementById('reArmour');
    const pEl = document.getElementById('rePct');
    const bEl = document.getElementById('btnTakeoff');
    const finEl = document.getElementById('btnFinish');
    const bc = document.getElementById('reBomb');
    const mc = document.getElementById('reMsl');
    const armPct = (S.armour / loadout.maxArmour) * 100;
    const pct = Math.round(Math.min(S.fuel, armPct));
    if (fEl) fEl.style.width = Math.min(100, S.fuel) + '%';
    if (aEl) aEl.style.width = Math.min(100, armPct) + '%';
    if (pEl) pEl.textContent = pct + '%';
    if (bEl) bEl.disabled = false;
    if (finEl) finEl.disabled = !S.tookOff;
    if (bc) bc.textContent = S.bombs;
    if (mc) mc.textContent = S.missiles;
    el.classList.add('is-on');
  }
  S.refuel = 0;
}

export function redeployBase(baseId){
  if (S.mode !== 'landed') return false;
  const target = AIRFIELDS.find(af => af.id === baseId);
  if (!target || target === activeBase) return false;
  activeBase = target;
  const rw = runwayOf(activeBase);
  S.x = activeBase.x; S.z = rw.z2 - 300; S.y = 0;
  S.heading = Math.PI; S.speed = 0; S.band = 0; S.seq = null;
  camPos.set(S.x, 240, S.z - 240); camLook.set(S.x, 0, S.z + 200);
  camPosCur.copy(camPos); camLookCur.copy(camLook);
  if (inited){ stream(); bakeAll(true); }
  S.msg = 'REDEPLOYED TO ' + activeBase.name; S.msgT = 2.4;
  sfx.lock();
  emitProgress();
  showRearm();
  return true;
}
function hideRearm(){
  const el = document.getElementById('rearm');
  if (el) el.classList.remove('is-on');
}

function stepLanded(dt){
  const RATE = 100/5; // 5 seconds to full tank & hull at any friendly airfield
  S.fuel = Math.min(100, S.fuel + RATE*dt);
  S.armour = Math.min(loadout.maxArmour, S.armour + (loadout.maxArmour/5)*dt);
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
    if (bEl) bEl.disabled = false;
    const finEl = document.getElementById('btnFinish');
    if (finEl) finEl.disabled = !S.tookOff;
    if (pct >= 99 && !S.rearmed){
      S.rearmed = true;
      S.bombs = loadout.maxBombs; S.missiles = loadout.maxMissiles; S.clusters = loadout.maxClusters; S.flares = loadout.maxFlares;
      const bc = document.getElementById('reBomb');
      const mc = document.getElementById('reMsl');
      const sv = document.getElementById('reSpecVal');
      if (bc) bc.textContent = S.bombs;
      if (mc) mc.textContent = S.missiles;
      if (sv) sv.textContent = loadout.heavy ? (S.flares + ' FLARES') : (loadout.noBombs ? (Math.round(8 + (loadout.clusterLv >= 2 ? 2 : 0) + (loadout.clusterLv >= 3 ? 2 : 0)) + 'S') : (S.clusters + ' / ' + S.flares));
    }
  }
}

/* ---------------- pickups (bomb, missile, fuel, repair) ---------------- */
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
    g.strokeStyle = 'rgba(255,179,71,0.85)';
  } else if (kind === 'missile'){
    g.fillStyle = '#C9D0D8'; g.fillRect(4,8,9,4);
    g.fillStyle = '#E0574C'; g.fillRect(11,7,4,6);
    g.fillStyle = '#FFB347'; g.fillRect(2,9,2,2);
    g.fillStyle = '#8A939D'; g.fillRect(5,12,4,2);
    g.strokeStyle = 'rgba(99,224,255,0.9)';
  } else if (kind === 'repair'){
    g.fillStyle = '#143822'; g.fillRect(4,4,12,12);
    g.fillStyle = '#6CE08A'; g.fillRect(8,5,4,10); g.fillRect(5,8,10,4);
    g.strokeStyle = 'rgba(108,224,138,0.95)';
  } else {
    // fuel jerrycan
    g.fillStyle = '#8A3022'; g.fillRect(5,5,10,11);
    g.fillStyle = '#E8A838'; g.fillRect(6,8,8,4);
    g.fillStyle = '#2A1C12'; g.fillRect(7,13,6,2);
    g.strokeStyle = 'rgba(255,179,71,0.95)';
  }
  g.lineWidth = 1;
  g.strokeRect(1.5,1.5,17,17);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  PICK_TEX[kind] = t;
  return t;
}

function spawnPickup(x, z, kind){
  if (pickups.length > 48){
    const old = pickups.shift();
    scene.remove(old.sprite); old.sprite.material.dispose();
  }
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
    if (S.mode === 'fly' && d3 < 280){
      const k = Math.min(1, dt*9.5);
      p.x += dx*k; p.y += dy*k; p.z += dz*k;
      pulled = true;
    }
    if (!pulled) p.y = 22 + Math.sin(p.t*2.2)*6;
    p.sprite.position.set(p.x, p.y, p.z);
    if (S.mode === 'fly' && d3 < 64){
      if (p.kind === 'bomb'){
        if (loadout.noBombs) S.missiles = Math.min(loadout.maxMissiles, S.missiles + 2);
        else S.bombs = Math.min(Math.max(14, loadout.maxBombs), S.bombs + 2);
        addDmg(S.x, S.y + 12, S.z, '+ORD', '#FFB347');
      } else if (p.kind === 'missile'){
        S.missiles = Math.min(Math.max(12, loadout.maxMissiles), S.missiles + (loadout.isChopper ? 2 : 1));
        addDmg(S.x, S.y + 12, S.z, '+MSL', '#63E0FF');
      } else if (p.kind === 'repair'){
        S.armour = Math.min(loadout.maxArmour, S.armour + 22);
        addDmg(S.x, S.y + 12, S.z, '+22 HP', '#6CE08A');
      } else {
        S.fuel = Math.min(100, S.fuel + 25);
        addDmg(S.x, S.y + 12, S.z, '+25 FUEL', '#FFE08A');
      }
      scene.remove(p.sprite); p.sprite.material.dispose();
      pickups.splice(i, 1);
      S.pickupFlash = 1.2;
    }
  }
}

/* ---------------- damage numbers ---------------- */
function addDmg(x, y, z, txt, col){
  if (loadout.hitNumbersEnabled === false) return;
  dmgNums.push({ x: x + (Math.random()-0.5)*26, y: y + (Math.random()-0.5)*14,
                 z: z + (Math.random()-0.5)*26, txt, col, t: Math.random()*0.12 });
  if (dmgNums.length > 44) dmgNums.shift();
}

function updateDmg(dt){
  for (let i=dmgNums.length-1;i>=0;i--){
    dmgNums[i].t += dt*1.65;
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
  if (S.rollT > 0) return;
  const finalDmg = S.stealthT > 0 ? dmg * 0.5 : dmg;
  S.armour = Math.max(0, S.armour - finalDmg);
  S.hitFlash = 1;
  S.shake = Math.max(S.shake, 0.45);
  if (S.armour <= 0) recoverAtBase('AIRFRAME LOST');
  else if (S.armour < loadout.maxArmour * 0.35){
    sfx.lowHull();
    comms.say('low_hp');
  }
}

function recoverAtBase(reason){
  S.deaths += 1;
  S.theaterMap = false;
  if (S.deaths >= 3){
    S.bonus = 0;
    if (airforce) airforce.setBonus(0);
    combat.blast(S.x, S.y, S.z, 220);
    S.shake = 1;
    S.mode = 'dead'; S.deadT = 1.9; S.failed = true;
    S.msg = 'ALL AIRFRAMES LOST — BLACK-BOX SALVAGE 50%'; S.msgT = 4;
    hideRearm();
    comms.say('fail', { force: true, prio: 3 });
    return;
  }
  S.bonus = Math.max(0, Math.floor(S.bonus * 0.5));
  if (airforce) airforce.setBonus(S.bonus);
  combat.blast(S.x, S.y, S.z, 190);
  S.shake = 1;
  S.lock = null; S.lockList = 0;
  activeBase = nearestAirfield(S.x, S.z).af;
  S.msg = reason + ' — RECOVERING AT ' + activeBase.name; S.msgT = 3.4;
  S.mode = 'dead';
  S.deadT = 1.6;
  hideRearm();
  comms.say('death', { force: true, prio: 3 });
}

function respawnLanded(){
  const rw = runwayOf(activeBase);
  S.x = activeBase.x; S.z = rw.z2 - 300; S.y = 0;
  S.heading = Math.PI; S.speed = 0; S.band = 0; S.seq = null;
  S.mode = 'landed';
  S.armour = Math.max(30, Math.round(loadout.maxArmour*0.50));
  S.fuel = Math.max(50, S.fuel);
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

function spawnEnemyMissile(j, yawOff){
  const dir = new THREE.Vector3(S.x - j.x, S.y - j.y, S.z - j.z).normalize();
  if (yawOff){
    const c = Math.cos(yawOff), s = Math.sin(yawOff);
    const nx = dir.x * c - dir.z * s, nz = dir.x * s + dir.z * c;
    dir.x = nx; dir.z = nz; dir.normalize();
  }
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
    const tx = m.decoy ? m.decoy.x : S.x;
    const ty = m.decoy ? m.decoy.y : S.y;
    const tz = m.decoy ? m.decoy.z : S.z;
    const spd = m.isSam ? 490 : 520;
    const dx = tx - m.pos.x, dy = ty - m.pos.y, dz = tz - m.pos.z;
    const ad = Math.hypot(dx, dy, dz);
    if (ad > 1){
      const inv = spd / ad;
      const want = new THREE.Vector3(dx * inv, dy * inv, dz * inv);
      m.vel.lerp(want, Math.min(1, dt * (m.decoy ? 4.2 : 1.7)));
      const spn = m.vel.length();
      if (spn > 1) m.vel.multiplyScalar(spd / spn);
    }
    m.pos.addScaledVector(m.vel, dt);
    let hitGround = false;
    if (m.pos.y <= 3){ m.pos.y = 4.5; hitGround = true; }
    m.sprite.position.copy(m.pos);
    const dPlayer = Math.hypot(S.x - m.pos.x, S.y - m.pos.y, S.z - m.pos.z);
    const dDecoy = m.decoy ? Math.hypot(tx - m.pos.x, ty - m.pos.y, tz - m.pos.z) : 1e9;
    const stuck = m.vel.lengthSq() < 6400;
    if (!hitGround && !stuck && dPlayer >= 36 && m.life > 0 && Math.random() < 0.65){
      combat.puff(m.pos.x, m.pos.y, m.pos.z, m.isSam ? 14 : 12, 0.6);
    }
    if ((!m.decoy && dPlayer < 36) || (m.decoy && dDecoy < 32) || m.life <= 0 || hitGround || stuck){
      if (!m.decoy && dPlayer < 36) playerHit(m.isSam ? 18 : 16);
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
  const all = getAllLiveTargets();
  for (const t of all){
    if (!t.alive) continue;
    const dx = t.center.x - S.x, dz = t.center.z - S.z;
    const d = Math.hypot(dx, dz);
    if (t.isFlak || t.isSam){
      if (d > 1550 || d < 40) continue;
      const dot = (dx/d)*fwd.x + (dz/d)*fwd.z;
      if (dot < 0.35 && d > 650) continue;
    } else if (t.isAir){
      if (d > 1650 || d < 40) continue;
      const dot = (dx/d)*fwd.x + (dz/d)*fwd.z;
      if (dot < 0.55) continue;
    } else if (t.isConvoy){
      if (d > 1550 || d < 40) continue;
      const dot = (dx/d)*fwd.x + (dz/d)*fwd.z;
      if (dot < 0.58) continue;
    } else {
      if (d > (loadout.isChopper ? 1750 : 1550) || d < 60) continue;
      const dot = (dx/d)*fwd.x + (dz/d)*fwd.z;
      if (dot < (loadout.isChopper ? 0.45 : 0.88)) continue;
    }
    out.push({ t, d });
  }
  const rank = o => o.t.isSam ? 0 : (o.t.isFlak ? 0.3 : (o.t.isConvoy ? 0.85 : (o.t.isAir ? 1 : (o.t.isBunker ? 1.5 : 2))));
  out.sort((a,b) => (rank(a) - rank(b)) || (a.d - b.d));
  return out.map(o => o.t);
}

function updateLock(){
  if (S.lock && !S.lock.alive) S.lock = null;
  const list = lockCandidates();
  const first = list[0] || null;
  const prev = S.lock;
  if (S.lock && list.indexOf(S.lock) < 0) S.lock = null;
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

  // Animate friendly airfield radar dishes & windsocks
  for (const br of baseRigs){
    if (br.rig.radarDish) br.rig.radarDish.rotation.y += dt * 1.4;
    if (br.rig.windsock && br.rig.windsock.userData.conePivot){
      br.rig.windsock.userData.conePivot.rotation.y = Math.sin(S.t * 2.2) * 0.16;
    }
  }

  const nearAf = nearestAirfield(S.x, S.z);
  S.nearBase = nearAf.d < 2100 && S.mode === 'fly';
  S.nearBaseName = nearAf.af.name;
  const tag = document.getElementById('landPrompt');
  if (tag){
    tag.classList.toggle('is-on', !!S.nearBase);
    if (S.nearBase) tag.innerHTML = '<b>Z</b> LAND AT ' + nearAf.af.name;
  }

  // player model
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

  const flameNow = performance.now() * 0.001;
  for (let i=0;i<flames.length;i++){
    const fl = flames[i];
    fl.visible = !(engineOut && i === 0);
    if (!fl.visible) continue;
    const base = S.band === 2 ? 1.85 : (S.band === 1 ? 1.05 : 0.65);
    const boost = S.band === 2 ? 1.15 : (S.band === 1 ? 0.68 : 0.35);
    const op = engineOut ? 0.45 : (S.band === 2 ? 0.98 : (S.band === 1 ? 0.88 : 0.72));
    updateMachAfterburner(fl, flameNow + i * 0.37, base * (0.94 + Math.sin(flameNow * 24 + i) * 0.07), boost, op);
  }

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
    if (engineOut) S.heading += 0.10 * dt;
  }

  sfx.engineSet(S.band === 2 ? 1 : (S.band === 1 ? 0.45 : 0.15), S.speed);

  shadow.position.set(S.x, 0.6, S.z);
  const shk = 0.55 + (S.y/220)*0.9;
  shadow.scale.set(shk, shk, 1);
  shadow.material.opacity = Math.max(0.14, 0.6 - S.y/400);

  // camera (3 modes: 0=Forward-Tilted Tactical, 1=3rd Person Chase, 2=1st Person Cockpit!)
  S.zoom += (S.zoomTarget - S.zoom) * Math.min(1, dt*7);
  if (S.zoomHud > 0) S.zoomHud = Math.max(0, S.zoomHud - dt);
  if (S.camHud > 0) S.camHud = Math.max(0, S.camHud - dt);
  const grounds = (S.mode === 'land' || S.mode === 'landed' || S.mode === 'takeoff');
  const cm = grounds ? 0 : (S.camMode | 0);
  const zoom = grounds ? 0.9 : BANDS[S.band].zoom;
  const z = S.zoom;
  const rx = -Math.cos(S.heading), rz = Math.sin(S.heading); // right vector when looking along +fwd
  let targetFov = 42, rollAmt = 0;

  if (cm === 2 && S.mode === 'fly'){
    // 1ST PERSON COCKPIT: right in front of canopy looking far downrange
    camPos.set(S.x + fwd.x * 16, S.y + 9, S.z + fwd.z * 16);
    camLook.set(S.x + fwd.x * 920, S.y + 4, S.z + fwd.z * 920);
    camPosCur.copy(camPos);
    camLookCur.lerp(camLook, 1 - Math.exp(-18 * dt));
    targetFov = S.band === 2 ? 75 : 68;
    rollAmt = S.bank * 0.36 + S.spin;
  } else if (cm === 1){
    // 3RD PERSON CHASE: low behind tail & afterburners looking forward
    const back = 136 * z;
    const up = 38 * z;
    camPos.set(S.x - fwd.x * back, S.y + up, S.z - fwd.z * back);
    camLook.set(S.x + fwd.x * 660, S.y + 8, S.z + fwd.z * 660);
    camPosCur.lerp(camPos, 1 - Math.exp(-9.5 * dt));
    camLookCur.lerp(camLook, 1 - Math.exp(-11 * dt));
    targetFov = S.band === 2 ? 68 : 60;
    rollAmt = S.bank * 0.16 + Math.sin(S.spin) * 0.14;
  } else {
    // 0: TACTICAL (Forward-tilted! Lower than before + angled forward to see much farther ahead!)
    const back = (grounds ? 310 : 530) * zoom * z;
    const up = (grounds ? 240 : 455) * zoom * z;
    const ahead = (grounds ? 320 : 620) * z;
    camPos.set(S.x - fwd.x * back, S.y + up, S.z - fwd.z * back);
    camLook.set(S.x + fwd.x * ahead, grounds ? 10 : S.y * 0.42, S.z + fwd.z * ahead);
    camPosCur.lerp(camPos, 1 - Math.exp(-5.0 * dt));
    camLookCur.lerp(camLook, 1 - Math.exp(-7.5 * dt));
    targetFov = S.band === 2 ? 46 : 42;
    rollAmt = 0;
  }
  if (jet && jet.group) jet.group.visible = !(cm === 2 && S.mode === 'fly');
  if (Math.abs(camFovCur - targetFov) > 0.05){
    camFovCur += (targetFov - camFovCur) * Math.min(1, dt * 8);
    camera.fov = camFovCur;
    camera.updateProjectionMatrix();
  }
  if (scene.fog){
    /* Campaign see-distance: wide clear air, haze only near the far terrain edge. */
    const wantNear = 3600;
    const wantFar  = 5400;
    scene.fog.near += (wantNear - scene.fog.near) * Math.min(1, dt * 5);
    scene.fog.far  += (wantFar  - scene.fog.far)  * Math.min(1, dt * 5);
  }
  if (Math.abs(rollAmt) > 0.001){
    const sr = Math.sin(rollAmt), cr = Math.cos(rollAmt);
    camera.up.set(rx * sr, cr, rz * sr);
  } else {
    camera.up.set(0, 1, 0);
  }
  camera.position.copy(camPosCur);
  if (S.shake > 0){
    S.shake = Math.max(0, S.shake - dt*2.4);
    if (loadout.shakeEnabled !== false){
      const a = S.shake * (cm === 2 ? 2.2 : 5);
      camera.position.x += (Math.random()-0.5)*a;
      camera.position.y += (Math.random()-0.5)*a;
      camera.position.z += (Math.random()-0.5)*a;
    }
  }
  camera.lookAt(camLookCur);
  if (skyDome) skyDome.update(dt, S.x, S.z);
  if (cloudDeck) cloudDeck.update(dt, S.x, S.z);

  if (S.pickupFlash > 0) S.pickupFlash = Math.max(0, S.pickupFlash - dt*2);
  if (S.hitFlash > 0) S.hitFlash = Math.max(0, S.hitFlash - dt*1.6);
  updateDmg(dt);
  if (S.msgT > 0) S.msgT = Math.max(0, S.msgT - dt);

  const liveTargets = getAllLiveTargets();
  updateFlaks(dt);
  updateSams(dt);
  updateConvoys(dt);
  updateChunkLod(dt);
  updateFlares(dt);
  updateContracts(dt);
  combat.update(dt, { targets: liveTargets, onBlast });

  // Dynamic per-biome atmosphere: fog tint plus a sky and cloud deck that actually change region
  const biomeName = biomeAt(S.x, S.z);
  const targetFog = BIOME_HAZE[biomeName] || BIOME_HAZE['GOLDEN DUNES'];
  curFogColor.lerp(targetFog, Math.min(1, dt * 1.4));
  scene.background.copy(curFogColor);
  scene.fog.color.copy(curFogColor);
  if (skirtMesh && skirtMesh.material) skirtMesh.material.color.copy(curFogColor);
  const nextSky = BIOME_SKY[biomeName] || 'desert';
  if (nextSky !== skyThemeNow){
    skyThemeNow = nextSky;
    if (skyDome && skyDome.setTheme) skyDome.setTheme(nextSky);
    if (cloudDeck && cloudDeck.setTheme) cloudDeck.setTheme(nextSky);
  }

  // Subtle smoldering dark smoke plumes rising from bombed-out city rubble nearby
  rubbleSmokeT -= dt;
  if (rubbleSmokeT <= 0){
    rubbleSmokeT = 0.28;
    const deadNear = [];
    for (const t of targets){
      if (!t.alive && t.rubble && S.t < (t.smokeUntil || 0) && Math.hypot(t.center.x - S.x, t.center.z - S.z) < 1600) deadNear.push(t);
    }
    if (deadNear.length){
      const pick = deadNear[Math.floor(Math.random() * deadNear.length)];
      combat.puff(pick.center.x + (Math.random()-0.5)*14, 10, pick.center.z + (Math.random()-0.5)*14, 24 + Math.random()*14, 2.2);
    }
  }

  // Waypoint arrival check
  if (S.waypoint && Math.hypot(S.waypoint.x - S.x, S.waypoint.z - S.z) < 700){
    S.msg = 'ARRIVED: ' + S.waypoint.name; S.msgT = 2.0;
    sfx.lock();
    S.waypoint = null;
  }

  airforce.update(dt, {
    player: { x: S.x, y: S.y, z: S.z, mode: S.mode },
    bases: AIRFIELDS.map(af => ({ x: af.x, z: af.z, r: 1900 })),
    onPlayerHit: playerHit,
    spawnMissile: spawnEnemyMissile,
    onBossSpecialTele: () => { sfx.bossSpecial(); },
    onBossSpecialFire: (j) => {
      if (j.kind === 'overlord'){
        spawnEnemyMissile(j, -0.34);
        spawnEnemyMissile(j, 0);
        spawnEnemyMissile(j, 0.34);
        sfx.beam();
      } else if (j.sigTarget){
        const tg = j.sigTarget;
        for (let k = 0; k < 8; k++){
          const a = (k / 8) * Math.PI * 2;
          const bx = tg.x + Math.cos(a) * tg.r * 0.72;
          const bz = tg.z + Math.sin(a) * tg.r * 0.72;
          combat.blast(bx, tg.y + (k % 2 ? 12 : -8), bz, 95);
        }
        sfx.flak();
        if (Math.hypot(S.x - tg.x, S.z - tg.z) < tg.r && S.rollT <= 0){
          playerHit(18, j);
        }
      }
    },
    tracer: (j) => {
      if (j.isBoss){
        // Heavy gun turrets: fire a fore + side spread, never rearward.
        const dx = S.x - j.x, dz = S.z - j.z;
        for (const a of [-0.24, 0, 0.24]){
          const ca = Math.cos(a), sa = Math.sin(a);
          combat.tracer(j.x, j.y, j.z, j.x + dx * ca - dz * sa, S.y, j.z + dx * sa + dz * ca, 'red');
        }
      } else {
        combat.tracer(j.x, j.y, j.z, S.x, S.y, S.z, 'red');
      }
    }
  });
  updateEnemyMissiles(dt);
}

/* ---------------- objectives ---------------- */
function nearEdge(){
  const m = 850;
  return S.x < m || S.z < m || S.x > WORLD - m || S.z > WORLD - m;
}

function checkObjectives(){
  if (extracted) return;
  if (S.mode !== 'fly') return;
  if (S.bunkersDone > 0 && nearEdge()){
    extracted = true;
    S.msg = 'EXTRACTED — OPEN-WORLD SORTIE COMPLETE!'; S.msgT = 5;
    S.missionComplete = true;
    comms.say('win', { force: true, prio: 3 });
    finishRun(true);
  }
}

/* ---------------- navigation helpers ---------------- */
function compassDir(dx, dz){
  // -z is N, +x is E, +z is S, -x is W
  const deg = ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
  const dirs = ['N','NE','E','SE','S','SW','W','NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function nearestObjective(){
  let best = null, bestD = 1e18;
  for (let i = 0; i < TOWNS.length; i++){
    if (townCleared[i]) continue;
    const t = TOWNS[i];
    const d = Math.hypot(t.x - S.x, t.z - S.z);
    if (d < bestD){ bestD = d; best = { kind: t.tier, name: t.name, x: t.x, z: t.z, d, idx: i }; }
  }
  for (const bk of bunkers){
    if (!bk.alive) continue;
    const d = Math.hypot(bk.x - S.x, bk.z - S.z);
    if (d < bestD){ bestD = d; best = { kind: 'bunker', name: bk.name, x: bk.x, z: bk.z, d, idx: -1 }; }
  }
  return best;
}

function activeZoneHere(){
  for (let i = 0; i < TOWNS.length; i++){
    const t = TOWNS[i];
    const d = Math.hypot(t.x - S.x, t.z - S.z);
    if (d < t.r + 750) return { idx: i, t, d };
  }
  return null;
}

/* ---------------- HUD ---------------- */
function hudPanel(g, x, y, w, h, border, accent){
  g.fillStyle = 'rgba(7,12,18,0.82)';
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

/* ---------------- Full-Screen [M] 64 KM Theater Tactical Map Overlay ---------------- */
function drawTheaterMapOverlay(g, SH){
  const pw = 496, ph = 304;
  const ox = Math.round((VW - pw) / 2), oy = Math.round((VH - ph) / 2);
  g.fillStyle = 'rgba(4,7,11,0.68)';
  g.fillRect(0, 0, VW, VH);

  hudPanel(g, ox, oy, pw, ph, '#2E4962', '#63E0FF');
  drawPixelText(g, 'THEATER TACTICAL MAP // 64 KM X 64 KM (4,096 KM2)', ox + 10, oy + 7, 1, '#63E0FF', SH);
  drawPixelText(g, '[M] CLOSE', ox + pw - 56, oy + 7, 1, '#FFB347', SH);
  g.fillStyle = '#243444'; g.fillRect(ox + 6, oy + 17, pw - 12, 1);

  const ms = 274, mx = ox + 10, my = oy + 23;
  g.drawImage(minimap, mx, my, ms, ms);
  g.strokeStyle = '#365672'; g.lineWidth = 1;
  g.strokeRect(mx - 0.5, my - 0.5, ms + 1, ms + 1);

  // Plot all 18 settlements with crisp non-overlapping labels clamped cleanly inside map bounds
  const SHORT_MAP = {
    'SUNSCORCH CITY': 'SUNSCORCH',
    'DERRICK FIELD': 'DERRICK',
    'PORT MIRAGE': 'MIRAGE',
    'SCORPION PASS': 'SCORPION',
    'SULFUR WORKS': 'SULFUR',
    'OASIS METRO': 'OASIS',
    'RADAR RIDGE': 'RADAR',
    'MESA VERDE': 'MESA',
    'REDROCK CITY': 'REDROCK',
    'IRON CANYON': 'IRON CNYN',
    'DUSTLINE FORT': 'DUSTLINE',
    'BLACKGOLD REFINERY': 'BLACKGOLD',
    'KHARTOUM BASE': 'KHARTOUM',
    'CITADEL CAPITAL': 'CITADEL',
  };
  const drawMapTag = (txt, cx, cy, col) => {
    const tw = textWidth(txt, 1);
    const lx = Math.max(mx + 3, Math.min(mx + ms - tw - 3, Math.round(cx - tw / 2)));
    const ly = Math.max(my + 3, Math.min(my + ms - 8, Math.round(cy)));
    drawPixelText(g, txt, lx, ly, 1, col, SH);
  };
  for (let i = 0; i < TOWNS.length; i++){
    const t = TOWNS[i];
    const px = mx + (t.x / WORLD) * ms;
    const py = my + (t.z / WORLD) * ms;
    const clr = townCleared[i];
    const isCity = t.tier === 'city';
    const col = clr ? '#5A8E66' : (isCity ? '#FFD666' : (t.tier === 'town' ? '#FFB347' : '#63E0FF'));

    if (isCity){
      g.fillStyle = clr ? 'rgba(90,142,102,0.4)' : 'rgba(255,214,102,0.35)';
      g.fillRect(px - 5, py - 5, 10, 10);
      g.strokeStyle = col; g.lineWidth = 1.2;
      g.strokeRect(px - 5, py - 5, 10, 10);
    } else {
      g.fillStyle = col;
      g.fillRect(px - 2.5, py - 2.5, 5, 5);
    }
    const label = SHORT_MAP[t.name] || t.name;
    const above = (t.name === 'IRON CANYON' || t.name === 'SALTWORK' || t.name === 'SCORPION PASS' || t.name === 'SULFUR WORKS');
    const dy = above ? -(isCity ? 13 : 10) : (isCity ? 7 : 5);
    drawMapTag(label, px, py + dy, clr ? '#7FD08B' : '#F4F8FC');
  }

  // Plot 3 Friendly Airfields (green cross)
  const AF_TAG = { 'HOME BASE': 'HOME', 'OASIS FOB': 'FOB-C', 'NORTHRIDGE FOB': 'FOB-N' };
  for (const af of AIRFIELDS){
    const px = mx + (af.x / WORLD) * ms;
    const py = my + (af.z / WORLD) * ms;
    g.fillStyle = '#6CE08A';
    g.fillRect(px - 4, py - 1, 8, 2);
    g.fillRect(px - 1, py - 4, 2, 8);
    drawMapTag(AF_TAG[af.name] || af.name, px, py + 6, '#6CE08A');
  }

  // Plot 3 Command Bunkers (red fortified square)
  const BK_TAG = { 'ALPHA BUNKER': 'ALPHA', 'BRAVO BUNKER': 'BRAVO', 'CITADEL HQ': 'HQ' };
  for (const bk of bunkers){
    const px = mx + (bk.x / WORLD) * ms;
    const py = my + (bk.z / WORLD) * ms;
    g.fillStyle = bk.alive ? '#FF483E' : '#4E5860';
    g.fillRect(px - 3.5, py - 3.5, 7, 7);
    g.strokeStyle = bk.alive ? '#FFFFFF' : '#7FD08B';
    g.strokeRect(px - 4.5, py - 4.5, 9, 9);
    drawMapTag(BK_TAG[bk.name] || bk.name, px, py - 12, bk.alive ? '#FF8078' : '#7FD08B');
  }

  // Live highway convoys (amber moving diamonds) + SAM sites + active AWACS contract
  for (const sm of samSites){
    if (!sm.alive) continue;
    const sxm = mx + (sm.x / WORLD) * ms, sym = my + (sm.z / WORLD) * ms;
    g.fillStyle = '#FF5A4E';
    g.fillRect(sxm - 1.5, sym - 1.5, 3, 3);
  }
  for (const conv of convoys){
    const lead = conv.vehicles.find(v => v.alive);
    if (!lead) continue;
    const cx = mx + (lead.x / WORLD) * ms, cy = my + (lead.z / WORLD) * ms;
    g.fillStyle = '#FF9C38';
    g.fillRect(cx - 2, cy - 2, 4, 4);
  }
  if (activeContract){
    const cx = mx + (activeContract.x / WORLD) * ms, cy = my + (activeContract.z / WORLD) * ms;
    const pr = 6 + Math.sin(S.t * 7) * 2;
    g.strokeStyle = '#FFD666'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(cx, cy, pr, 0, Math.PI * 2); g.stroke();
  }

  // Live enemy jets & Heavy Gunship bosses
  for (const j of airforce.jets){
    if (!j.alive) continue;
    const jx = mx + (j.x / WORLD) * ms, jy = my + (j.z / WORLD) * ms;
    if (j.isBoss){
      g.fillStyle = '#FF3850';
      g.fillRect(jx - 3, jy - 3, 6, 6);
      g.strokeStyle = '#FFD666'; g.lineWidth = 1; g.strokeRect(jx - 3.5, jy - 3.5, 7, 7);
    } else {
      g.fillStyle = j.kind === 'stealth' ? '#E090FF' : '#FF483E';
      g.fillRect(jx - 1.5, jy - 1.5, 3, 3);
    }
  }

  // Active GPS Waypoint pulsing cyan diamond + dashed vector line from player
  const pxm = mx + (S.x / WORLD) * ms, pym = my + (S.z / WORLD) * ms;
  if (S.waypoint){
    const wxm = mx + (S.waypoint.x / WORLD) * ms, wym = my + (S.waypoint.z / WORLD) * ms;
    g.strokeStyle = 'rgba(99,224,255,0.65)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(pxm, pym); g.lineTo(wxm, wym); g.stroke();
    const pr = 5 + Math.sin(S.t * 6) * 1.5;
    g.strokeStyle = '#63E0FF'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(wxm, wym - pr); g.lineTo(wxm + pr, wym); g.lineTo(wxm, wym + pr); g.lineTo(wxm - pr, wym);
    g.closePath(); g.stroke();
  }

  // Player chevron + heading line
  g.strokeStyle = 'rgba(142,240,255,0.55)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(pxm, pym); g.lineTo(pxm + Math.sin(S.heading)*18, pym + Math.cos(S.heading)*18); g.stroke();
  g.save();
  g.translate(pxm, pym);
  g.rotate(Math.atan2(Math.sin(S.heading), -Math.cos(S.heading)));
  g.fillStyle = '#8EF0FF';
  g.beginPath(); g.moveTo(0,-5.5); g.lineTo(4,4.5); g.lineTo(0,2); g.lineTo(-4,4.5); g.closePath(); g.fill();
  g.restore();

  // Right Intel Sidebar
  const sx = mx + ms + 12, sy = my;
  const sw = pw - ms - 32;
  drawPixelText(g, 'CAMPAIGN #' + (S.campaign || 1) + ' // REGION', sx, sy + 2, 1, '#7A8C9E', SH);
  drawPixelText(g, biomeAt(S.x, S.z), sx, sy + 12, 1, '#FFB347', SH);

  g.fillStyle = '#243444'; g.fillRect(sx, sy + 24, sw, 1);
  const citiesDone = TOWNS.filter((t, i) => t.tier === 'city' && townCleared[i]).length;
  const citiesTot  = TOWNS.filter(t => t.tier === 'city').length;
  drawPixelText(g, 'CITIES CLEARED  ' + citiesDone + '/' + citiesTot, sx, sy + 30, 1, '#FFD666', SH);
  drawPixelText(g, 'ZONES CLEARED   ' + S.townsDone + '/' + TOWNS.length, sx, sy + 42, 1, '#CFE0F0', SH);
  drawPixelText(g, 'CMD BUNKERS     ' + S.bunkersDone + '/' + BUNKERS.length, sx, sy + 54, 1, S.bunkersDone ? '#7FD08B' : '#FF7870', SH);
  drawPixelText(g, 'STRUCTURES      ' + S.destroyed + '/' + totalWorldBuildings(), sx, sy + 66, 1, '#7FD08B', SH);
  drawPixelText(g, 'AIR / BOSSES    ' + S.airKills + ' (' + S.bossKills + ')', sx, sy + 78, 1, '#63E0FF', SH);
  drawPixelText(g, 'STREAK BONUS    +' + S.bonus + '%', sx, sy + 90, 1, '#FFB347', SH);
  drawPixelText(g, 'EARNED POINTS   +' + S.pts, sx, sy + 104, 1, '#FFE08A', SH);

  g.fillStyle = '#243444'; g.fillRect(sx, sy + 118, sw, 1);
  if (S.waypoint){
    const dWp = Math.hypot(S.waypoint.x - S.x, S.waypoint.z - S.z);
    drawPixelText(g, 'WAYPOINT [CLICK CLR]', sx, sy + 124, 1, '#63E0FF', SH);
    drawPixelText(g, S.waypoint.name.slice(0, 18), sx, sy + 135, 1, '#FFFFFF', SH);
    drawPixelText(g, (dWp / 1000).toFixed(1) + ' KM ' + compassDir(S.waypoint.x - S.x, S.waypoint.z - S.z), sx, sy + 146, 1, '#63E0FF', SH);
  } else {
    const nextObj = nearestObjective();
    if (nextObj){
      const km = (nextObj.d / 1000).toFixed(1);
      const dir = compassDir(nextObj.x - S.x, nextObj.z - S.z);
      drawPixelText(g, 'CLICK MAP TO SET WP', sx, sy + 124, 1, '#63E0FF', SH);
      drawPixelText(g, nextObj.name, sx, sy + 135, 1, '#FFB347', SH);
      drawPixelText(g, km + ' KM ' + dir, sx, sy + 146, 1, '#E8F1F8', SH);
    }
  }
  const nearAf = nearestAirfield(S.x, S.z);
  drawPixelText(g, 'NEAREST AIRFIELD', sx, sy + 164, 1, '#7A8C9E', SH);
  drawPixelText(g, nearAf.af.name + ' ' + (nearAf.d / 1000).toFixed(1) + 'KM ' + compassDir(nearAf.af.x - S.x, nearAf.af.z - S.z), sx, sy + 175, 1, '#6CE08A', SH);

  g.fillStyle = '#243444'; g.fillRect(sx, sy + 190, sw, 1);
  drawPixelText(g, 'LEGEND', sx, sy + 196, 1, '#7A8C9E', SH);
  g.fillStyle = '#FFD666'; g.fillRect(sx, sy + 207, 6, 6); drawPixelText(g, 'MAJOR CITY (+900-1200)', sx + 10, sy + 207, 1, '#FFD666', SH);
  g.fillStyle = '#FFB347'; g.fillRect(sx, sy + 217, 6, 6); drawPixelText(g, 'TOWN / CONVOY (+200+)', sx + 10, sy + 217, 1, '#FFB347', SH);
  g.fillStyle = '#63E0FF'; g.fillRect(sx, sy + 227, 6, 6); drawPixelText(g, 'REFINERY / WAYPOINT', sx + 10, sy + 227, 1, '#63E0FF', SH);
  g.fillStyle = '#FF483E'; g.fillRect(sx, sy + 237, 6, 6); drawPixelText(g, 'BUNKER / AIR BOSS', sx + 10, sy + 237, 1, '#FF8078', SH);
  g.fillStyle = '#6CE08A'; g.fillRect(sx, sy + 247, 6, 6); drawPixelText(g, 'FRIENDLY AIRFIELD [Z]', sx + 10, sy + 247, 1, '#6CE08A', SH);
  drawPixelText(g, 'PROGRESS SAVES ON LANDING', sx, sy + 263, 1, '#9FB3C8', SH);
}

function drawHUD(){
  const g = hctx;
  g.imageSmoothingEnabled = false;
  g.clearRect(0,0,VW,VH);
  const SH = '#05080E';
  const inCockpit = (S.camMode === 2 && S.mode === 'fly' && !S.theaterMap);
  if (inCockpit) drawPixelCockpitArch(g, VW);

  const curZone = activeZoneHere();
  const nextObj = nearestObjective();
  const regionName = biomeAt(S.x, S.z);

  // Top-left open-world tactical mission & points box
  const panelH = curZone ? 98 : 88;
  hudPanel(g, 6, 6, 168, panelH, '#243444', '#FFB347');
  drawPixelText(g, regionName, 12, 11, 1, '#FFB347', SH);
  g.fillStyle = '#243444'; g.fillRect(11, 20, 156, 1);

  if (curZone){
    const zIdx = curZone.idx;
    const doneN = townDestroyed[zIdx] || 0;
    const totN = townTotals[zIdx] || 1;
    const clr = townCleared[zIdx];
    const zLabel = curZone.t.name.slice(0, 15) + ' ' + doneN + '/' + totN;
    drawPixelText(g, zLabel, 12, 24, 1, clr ? '#7FD08B' : '#FFD666', SH);
    bar(g, 12, 34, 154, 6, doneN / totN, clr ? '#6CE08A' : '#FFB347');
    drawPixelText(g, 'ZONES ' + S.townsDone + '/' + TOWNS.length + '   BUNK ' + S.bunkersDone + '/' + BUNKERS.length, 12, 44, 1, '#CFE0F0', SH);
    drawPixelText(g, 'STRUCTS ' + S.destroyed + '   AIR ' + S.airKills, 12, 54, 1, '#7FD08B', SH);
    drawPixelText(g, 'POINTS  +' + S.pts, 12, 66, 1, '#FFE08A', SH);
    drawPixelText(g, 'STREAK +' + S.bonus + '%   [M] MAP', 12, 77, 1, S.bonus > 0 ? '#FFB347' : '#8FA3B8', SH);
    drawPixelText(g, S.bunkersDone > 0 ? 'EDGE EXTRACT READY' : 'LAND AT ANY FOB [Z]', 12, 88, 1, S.bunkersDone > 0 ? '#6CE08A' : '#7A8C9E', SH);
  } else {
    if (S.waypoint){
      const km = (Math.hypot(S.waypoint.x - S.x, S.waypoint.z - S.z) / 1000).toFixed(1);
      const dir = compassDir(S.waypoint.x - S.x, S.waypoint.z - S.z);
      drawPixelText(g, 'WP ' + S.waypoint.name.slice(0, 11) + ' ' + km + 'K ' + dir, 12, 24, 1, '#63E0FF', SH);
    } else if (nextObj){
      const km = (nextObj.d / 1000).toFixed(1);
      const dir = compassDir(nextObj.x - S.x, nextObj.z - S.z);
      drawPixelText(g, 'TGT ' + nextObj.name.slice(0, 11) + ' ' + km + 'K ' + dir, 12, 24, 1, nextObj.kind === 'city' ? '#FFD666' : '#CFE0F0', SH);
    } else {
      drawPixelText(g, 'THEATER CLEARED!', 12, 24, 1, '#6CE08A', SH);
    }
    drawPixelText(g, 'ZONES ' + S.townsDone + '/' + TOWNS.length + '   BUNK ' + S.bunkersDone + '/' + BUNKERS.length, 12, 35, 1, '#CFE0F0', SH);
    drawPixelText(g, 'STRUCTS ' + S.destroyed + '   AIR ' + S.airKills, 12, 46, 1, '#7FD08B', SH);
    drawPixelText(g, 'POINTS  +' + S.pts, 12, 58, 1, '#FFE08A', SH);
    drawPixelText(g, 'STREAK +' + S.bonus + '%   [M] MAP', 12, 69, 1, S.bonus > 0 ? '#FFB347' : '#8FA3B8', SH);
    drawPixelText(g, S.bunkersDone > 0 ? 'EDGE EXTRACT READY' : 'LAND AT ANY FOB [Z]', 12, 80, 1, S.bunkersDone > 0 ? '#6CE08A' : '#7A8C9E', SH);
  }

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
    const txt = 'ZOOM ' + S.zoom.toFixed(2) + 'X';
    drawPixelText(g, txt, VW - 12 - textWidth(txt,1), 108, 1, '#FFB347', SH);
  }
  // Camera Mode indicator badge directly beneath top-right flight telemetry
  const camTag = 'CAM ' + (S.camMode === 2 ? '1ST' : (S.camMode === 1 ? '3RD' : 'TAC')) + ' [V]';
  hudPanel(g, VW - 104, 93, 98, 13, S.camHud > 0 ? '#63E0FF' : '#243444', '#63E0FF');
  drawPixelText(g, camTag, VW - 98, 96, 1, S.camMode > 0 ? '#63E0FF' : '#9FB3C8', SH);

  // Center crosshair reticle (1st-person uses boresight pipper drawn above)
  if (!(S.camMode === 2 && S.mode === 'fly' && !S.theaterMap)){
    g.fillStyle = 'rgba(255,179,71,0.92)';
    g.fillRect(VW/2-8, VH/2, 5, 1);
    g.fillRect(VW/2+3, VH/2, 5, 1);
    g.fillRect(VW/2, VH/2-8, 1, 5);
    g.fillRect(VW/2, VH/2+3, 1, 5);
  }

  // bomb impact marker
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
    const lp = project(S.lock.center.x, (S.lock.h || 20) * 0.6, S.lock.center.z);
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

  // Bottom instruments + Radar (replaced by full Pixel-Art 1st-Person Cockpit Dashboard when in 1ST PERSON!)
  if (inCockpit){
    const sh = Math.sin(S.heading), ch = Math.cos(S.heading);
    const blips = [];
    for (const af of AIRFIELDS){
      const dx = af.x - S.x, dz = af.z - S.z;
      if (Math.hypot(dx, dz) < 10000) blips.push({ nx: (-dx * ch + dz * sh) / 10000, ny: -(dx * sh + dz * ch) / 10000, col: '#6CE08A' });
    }
    for (const bk of bunkers){
      if (!bk.alive) continue;
      const dx = bk.x - S.x, dz = bk.z - S.z;
      if (Math.hypot(dx, dz) < 10000) blips.push({ nx: (-dx * ch + dz * sh) / 10000, ny: -(dx * sh + dz * ch) / 10000, col: '#FF483E' });
    }
    for (const j of airforce.jets){
      if (!j.alive) continue;
      const dx = j.x - S.x, dz = j.z - S.z;
      if (Math.hypot(dx, dz) < 10000) blips.push({ nx: (-dx * ch + dz * sh) / 10000, ny: -(dx * sh + dz * ch) / 10000, col: j.isBoss ? '#FFD666' : '#FF5244' });
    }
    drawPixelCockpitHUD(g, VW, VH, {
      bank: S.bank, rollSpin: S.spin, pitch: S.pitch || 0, spd: S.speed, alt: S.y, heading: S.heading,
      hpFrac: S.armour / Math.max(1, loadout.maxArmour), burn: S.burn, fuel: S.fuel / 100,
      missiles: S.missiles, flares: S.flares,
      rollReady: S.rollCharges > 0, rollCd: S.rollCd, rollCharges: S.rollCharges, rollChargesMax: S.rollChargesMax, rollKey: loadout.noBombs ? 'Q' : 'CTRL',
      specT: S.stealthT, specCd: S.stealthCd, specReady: S.stealthCd <= 0,
      t: S.t, blips
    });
  } else {
  // Bottom-left instruments panel
  const bxL = 12, byL = VH - 56;
  hudPanel(g, 6, VH - 62, 232, 56, '#243444', '#FFB347');
  drawPixelText(g, 'ARMOUR', bxL, byL, 1, '#9FB3C8', SH);
  bar(g, bxL+44, byL, 136, 7, S.armour/loadout.maxArmour, S.armour > 55 ? '#6CE08A' : (S.armour > 25 ? '#FFB347' : '#FF483E'));
  drawPixelText(g, String(Math.max(0, Math.round(S.armour))).padStart(3,' '), bxL+186, byL, 1, '#CFE0F0', SH);

  drawPixelText(g, 'FUEL', bxL, byL+12, 1, '#9FB3C8', SH);
  bar(g, bxL+44, byL+12, 136, 7, S.fuel/100, S.fuel > 25 ? '#FFB347' : '#FF483E');
  drawPixelText(g, String(Math.max(0, Math.round(S.fuel))).padStart(3,' '), bxL+186, byL+12, 1, '#FFE08A', SH);

  drawPixelText(g, 'BURN', bxL, byL+24, 1, '#9FB3C8', SH);
  bar(g, bxL+44, byL+24, 136, 6, S.burn, S.burn > 0.25 ? '#63E0FF' : '#FF483E');

  g.fillStyle = '#243444'; g.fillRect(bxL, byL+34, 218, 1);
  const gunTag = loadout.isChopper
    ? ('GAT L' + (loadout.gunLv || 0))
    : ((loadout.gunLv >= 2 || loadout.builtInSpread) ? ('GUN L' + Math.max(2, loadout.gunLv)) : (loadout.gunLv ? 'GUN L1' : 'GUN INF'));
  drawPixelText(g, gunTag, bxL, byL+39, 1, (loadout.gunLv >= 2 || loadout.builtInSpread) ? '#FFD666' : '#CFE0F0', SH);
  if (loadout.noBombs){
    const rdy = S.rollCharges > 0;
    const rLbl = loadout.stallRoll
      ? (rdy ? 'STALL[Q]' : ('STL ' + Math.ceil(S.rollCd) + 'S'))
      : (rdy ? (S.rollChargesMax > 1 ? ('R' + S.rollCharges + ' [Q]') : 'ROLL [Q]') : ('ROLL ' + Math.ceil(S.rollCd) + 'S'));
    drawPixelText(g, rLbl, bxL+66, byL+39, 1, rdy ? '#63E0FF' : '#8FA3B8', SH);
  } else {
    drawPixelText(g, 'BMB ' + S.bombs + '[Q]', bxL+48, byL+39, 1, S.bombs ? '#FFB347' : '#FF5244', SH);
    drawPixelText(g, 'CLU ' + S.clusters + '[X]', bxL+108, byL+39, 1, S.clusters ? '#FFD666' : '#6A7B8C', SH);
  }
  drawPixelText(g, 'MSL ' + S.missiles + '[E]', bxL + (loadout.noBombs ? 148 : 164), byL+39, 1, S.missiles ? '#63E0FF' : '#FF5244', SH);

  // Signature [R] Special + Flares + Roll bar for ALL 10 vehicles!
  const spSpec = (loadout.plane && loadout.plane.special) || { name: 'OVERDRIVE', col: '#63E0FF' };
  const stAct = S.stealthT > 0, stRdy = !stAct && S.stealthCd <= 0;
  const spShort = spSpec.name.split(' ')[0];
  const rJetTxt = loadout.noBombs ? '' : (S.rollCharges > 0 ? (S.rollChargesMax > 1 ? (' R' + S.rollCharges + '[CTRL]') : ' ROL[CTRL]') : (' ROL ' + Math.ceil(S.rollCd) + 'S'));
  const stTxt = stAct
    ? (spShort + ' ' + S.stealthT.toFixed(1) + 'S FLR' + S.flares + '[G]' + rJetTxt)
    : (stRdy ? (spShort + '[R] FLR' + S.flares + '[G]' + rJetTxt) : (spShort + ' ' + Math.ceil(S.stealthCd) + 'S FLR' + S.flares + '[G]' + rJetTxt));
  const stCol = stAct ? '#FFFFFF' : (stRdy ? (spSpec.col || '#63E0FF') : '#8FA3B8');
  const stBorder = stAct ? (spSpec.col || '#FFD666') : (stRdy ? (spSpec.col || '#63E0FF') : '#243444');
  hudPanel(g, 6, VH - 80, 232, 15, stBorder, stCol);
  drawPixelText(g, stTxt, 12, VH - 76, 1, stCol, SH);

  // Bottom-right Cockpit ATC Spinning Sweep Radar (10KM) OR Full 64KM Tactical Map (toggle with [C]!)
  const ms = 98, mx = VW - ms - 8, my = VH - ms - 8;
  const isRadar = S.scopeMode !== 'map';
  hudPanel(g, mx - 4, my - 13, ms + 8, ms + 17, isRadar ? '#1D4230' : '#243444', isRadar ? '#3CF28C' : '#63E0FF');
  drawPixelText(g, isRadar ? 'RADAR [C]' : 'MAP [C]', mx, my - 10, 1, isRadar ? '#4CFF9A' : '#63E0FF', SH);
  const rngTxt = isRadar ? '10KM' : '64KM';
  drawPixelText(g, rngTxt, mx + ms - textWidth(rngTxt, 1), my - 10, 1, isRadar ? '#2EB86A' : '#9FB3C8', SH);

  if (isRadar){
    const cx = mx + ms / 2, cy = my + ms / 2, rad = ms / 2 - 3;
    const RADAR_R = 10000;
    const sweepAng = ((S.t * 2.45) % (Math.PI * 2)) - Math.PI / 2;

    g.save();
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#04120A'; g.fillRect(mx, my, ms, ms);

    g.fillStyle = 'rgba(60,242,140,0.06)';
    g.beginPath(); g.moveTo(cx, cy);
    g.arc(cx, cy, rad, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52);
    g.closePath(); g.fill();

    g.strokeStyle = 'rgba(54,196,112,0.28)'; g.lineWidth = 1;
    for (const f of [0.33, 0.66, 0.99]){
      g.beginPath(); g.arc(cx, cy, rad * f, 0, Math.PI * 2); g.stroke();
    }
    g.strokeStyle = 'rgba(54,196,112,0.22)';
    g.beginPath();
    g.moveTo(cx - rad, cy); g.lineTo(cx + rad, cy);
    g.moveTo(cx, cy - rad); g.lineTo(cx, cy + rad);
    g.stroke();

    const trailArc = 1.05;
    for (let s = 0; s < 10; s++){
      const a0 = sweepAng - (s / 10) * trailArc;
      const a1 = sweepAng - ((s + 1) / 10) * trailArc;
      g.fillStyle = 'rgba(68,255,148,' + (0.22 * Math.pow(1 - s / 10, 1.8)).toFixed(3) + ')';
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, rad, a1, a0); g.closePath(); g.fill();
    }
    g.strokeStyle = '#74FFB0'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(sweepAng) * rad, cy + Math.sin(sweepAng) * rad);
    g.stroke();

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

      const blipAng = Math.atan2(py - cy, px - cx);
      let diff = (sweepAng - blipAng) % (Math.PI * 2);
      if (diff < 0) diff += Math.PI * 2;
      const ping = Math.exp(-diff * 1.15);
      g.globalAlpha = Math.min(1, (norm > 1 ? 0.52 : 0.44) + ping * 0.62);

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
      } else if (kind === 'city'){
        g.strokeStyle = col; g.lineWidth = 1.4;
        g.strokeRect(px - 3.5, py - 3.5, 7, 7);
        g.fillStyle = col; g.fillRect(px - 1.2, py - 1.2, 2.4, 2.4);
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

    // Plot nearest friendly airfield (edge-pinned) + any other airfields in range
    const nearAf = nearestAirfield(S.x, S.z).af;
    for (const af of AIRFIELDS) plotContact(af.x, af.z, 'base', '#6CE08A', af === nearAf);
    // Plot settlements in range + edge-pin the nearest uncleared objective
    for (let ti = 0; ti < TOWNS.length; ti++){
      if (townCleared[ti]) continue;
      const t = TOWNS[ti];
      const pin = nextObj && nextObj.idx === ti;
      plotContact(t.x, t.z, t.tier === 'city' ? 'city' : 'town', t.tier === 'city' ? '#FFD666' : (t.tier === 'town' ? '#FFB347' : '#63E0FF'), pin);
    }
    // Plot bunkers in range + edge-pin nearest live bunker
    let nearBk = null, nearBkD = 1e18;
    for (const bk of bunkers){
      if (!bk.alive) continue;
      const d = Math.hypot(bk.x - S.x, bk.z - S.z);
      if (d < nearBkD){ nearBkD = d; nearBk = bk; }
    }
    for (const bk of bunkers){
      if (bk.alive) plotContact(bk.x, bk.z, 'bunker', '#FF483E', bk === nearBk);
    }
    for (const fl of flaks){ if (fl.alive) plotContact(fl.x, fl.z, 'flak', '#FFB347', false); }
    for (const sm of samSites){ if (sm.alive) plotContact(sm.x, sm.z, 'flak', '#FF483E', false); }
    for (const conv of convoys){
      const lead = conv.vehicles.find(v => v.alive);
      if (lead) plotContact(lead.x, lead.z, 'flak', '#FF9C38', false);
    }
    if (activeContract) plotContact(activeContract.x, activeContract.z, 'city', '#FFD666', true);
    for (const j of airforce.jets){
      if (j.alive) plotContact(j.x, j.z, j.isBoss ? 'bunker' : 'air', j.isBoss ? '#FF3850' : (j.kind === 'stealth' ? '#E090FF' : '#FF483E'), !!j.isBoss);
    }
    if (S.waypoint) plotContact(S.waypoint.x, S.waypoint.z, 'town', '#63E0FF', true);

    g.fillStyle = loadout.isChopper ? '#E4B8FF' : '#8EF0FF';
    g.beginPath();
    g.moveTo(cx, cy - 4.5); g.lineTo(cx + 3.2, cy + 3); g.lineTo(cx, cy + 1.2); g.lineTo(cx - 3.2, cy + 3);
    g.closePath(); g.fill();
    g.restore();

    g.strokeStyle = '#2E6E4A'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.stroke();
    const northAng = Math.atan2(Math.cos(S.heading), -Math.sin(S.heading));
    const nx = cx + Math.cos(northAng) * (rad - 1);
    const ny = cy + Math.sin(northAng) * (rad - 1);
    g.fillStyle = '#071A10'; g.fillRect(nx - 4, ny - 4, 8, 8);
    drawPixelText(g, 'N', Math.round(nx - 2), Math.round(ny - 3), 1, '#FFB347', SH);
  } else {
    // Full 64KM Tactical Map corner view (toggled with [C])
    g.globalAlpha = 0.96;
    g.drawImage(minimap, mx, my, ms, ms);
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(36,52,68,0.95)';
    g.strokeRect(mx-0.5, my-0.5, ms+1, ms+1);

    for (let i = 0; i < TOWNS.length; i++){
      const t = TOWNS[i];
      const tx = mx + (t.x/WORLD)*ms, ty = my + (t.z/WORLD)*ms;
      const clr = townCleared[i];
      if (t.tier === 'city'){
        g.fillStyle = clr ? '#5A8E66' : '#FFD666';
        g.fillRect(tx - 2.5, ty - 2.5, 5, 5);
      } else {
        g.fillStyle = clr ? '#5A8E66' : (t.tier === 'town' ? '#FFB347' : '#63E0FF');
        g.fillRect(tx - 1.5, ty - 1.5, 3, 3);
      }
    }
    for (const af of AIRFIELDS){
      g.fillStyle = '#6CE08A';
      g.fillRect(mx + (af.x/WORLD)*ms - 2, my + (af.z/WORLD)*ms - 2, 4, 4);
    }
    for (const bk of bunkers){
      if (!bk.alive) continue;
      g.fillStyle = '#FF483E';
      g.fillRect(mx + (bk.x/WORLD)*ms - 2, my + (bk.z/WORLD)*ms - 2, 4, 4);
    }
    for (const j of airforce.jets){
      if (!j.alive) continue;
      g.fillStyle = j.isBoss ? '#FFD666' : (j.kind === 'stealth' ? '#E0A0FF' : '#FF483E');
      const sz = j.isBoss ? 3 : 2;
      g.fillRect(mx + (j.x/WORLD)*ms - sz/2, my + (j.z/WORLD)*ms - sz/2, sz, sz);
    }
    if (S.waypoint){
      const wxm = mx + (S.waypoint.x/WORLD)*ms, wym = my + (S.waypoint.z/WORLD)*ms;
      g.strokeStyle = '#63E0FF'; g.lineWidth = 1.2;
      g.strokeRect(wxm - 3, wym - 3, 6, 6);
    }
    const pxm = mx + (S.x/WORLD)*ms, pym = my + (S.z/WORLD)*ms;
    g.fillStyle = '#8EF0FF';
    g.save();
    g.translate(pxm, pym);
    g.rotate(Math.atan2(Math.sin(S.heading), -Math.cos(S.heading)));
    g.beginPath(); g.moveTo(0,-4.5); g.lineTo(3.2,4); g.lineTo(0,2); g.lineTo(-3.2,4); g.closePath(); g.fill();
    g.restore();
  }
  } // end non-cockpit bottom instruments

  // Active GPS Waypoint on-screen bearing chevron (edges of HUD when off-screen!)
  if (S.waypoint && S.mode === 'fly' && !S.theaterMap){
    const dWp = Math.hypot(S.waypoint.x - S.x, S.waypoint.z - S.z);
    const dx = S.waypoint.x - S.x, dz = S.waypoint.z - S.z;
    const sh = Math.sin(S.heading), ch = Math.cos(S.heading);
    const fwdD = dx * sh + dz * ch;
    const rightD = -dx * ch + dz * sh;
    const ang = Math.atan2(rightD, fwdD); // 0 = straight ahead (top of screen)
    const cx = VW / 2 + Math.sin(ang) * 145;
    const cy = VH / 2 - Math.cos(ang) * 105;
    const ex = Math.max(22, Math.min(VW - 22, cx));
    const ey = Math.max(54, Math.min(VH - 74, cy));
    g.save();
    g.translate(ex, ey);
    g.rotate(ang);
    g.fillStyle = '#63E0FF';
    g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 4); g.lineTo(0, 1.5); g.lineTo(-5, 4); g.closePath(); g.fill();
    g.restore();
    const wpTxt = S.waypoint.name.slice(0, 10) + ' ' + (dWp / 1000).toFixed(1) + 'K';
    const wpw = textWidth(wpTxt, 1);
    const lx = Math.max(8, Math.min(VW - wpw - 8, Math.round(ex - wpw / 2)));
    drawPixelText(g, wpTxt, lx, Math.round(ey + 9), 1, '#63E0FF', SH);
  }

  // Regional Heavy Gunship / Citadel Overlord Boss HP Bar
  let nearBoss = null, nearBossD = 2400;
  for (const j of airforce.jets){
    if (!j.alive || !j.isBoss) continue;
    const d = Math.hypot(j.x - S.x, j.z - S.z);
    if (d < nearBossD){ nearBossD = d; nearBoss = j; }
  }
  const bossShown = !!(nearBoss && S.mode === 'fly' && !S.theaterMap);
  if (bossShown){
    const bw = 200, bx = Math.round((VW - bw) / 2), by = comms.active() ? 48 : 10;
    hudPanel(g, bx - 6, by, bw + 12, 22, '#FF483E', '#FFD666');
    const bLbl = (nearBoss.label || 'HEAVY GUNSHIP') + '  ' + Math.max(0, Math.round(nearBoss.hp)) + '/' + nearBoss.maxHp;
    drawPixelText(g, bLbl, bx, by + 3, 1, '#FFD666', SH);
    bar(g, bx, by + 13, bw, 6, nearBoss.hp / nearBoss.maxHp, '#FF483E');
    if (nearBoss.sigState === 'tele' || nearBoss.sigState === 'fire'){
      const isTele = nearBoss.sigState === 'tele';
      const blink = Math.floor(S.t * 14) % 2 === 0;
      const sCol = nearBoss.kind === 'overlord' ? '#C864FF' : '#FFD448';
      const sTxt = isTele ? ('! ' + nearBoss.sigName + ' // ' + nearBoss.sigHint + ' !') : (nearBoss.sigName + ' ACTIVE');
      const sw = textWidth(sTxt, 1) + 16, sx2 = Math.round((VW - sw) / 2), sy2 = by + 25;
      hudPanel(g, sx2, sy2, sw, 14, (isTele && blink) ? '#FFFFFF' : sCol, sCol);
      drawPixelText(g, sTxt, sx2 + 8, sy2 + 3, 1, (isTele && blink) ? '#FFFFFF' : sCol, SH);
      if (isTele && nearBoss.kind === 'gunship' && nearBoss.sigTarget){
        const pt = project(nearBoss.sigTarget.x, nearBoss.sigTarget.y, nearBoss.sigTarget.z);
        if (pt[2] < 1){
          g.save();
          g.strokeStyle = blink ? '#FFFFFF' : '#FFD448';
          g.lineWidth = 2; g.setLineDash([5, 4]);
          g.beginPath(); g.arc(pt[0], pt[1], 36, 0, Math.PI * 2); g.stroke();
          g.setLineDash([]);
          drawPixelText(g, 'FLAK ZONE', Math.round(pt[0] - 24), Math.round(pt[1] - 46), 1, '#FFD448', SH);
          g.restore();
        }
      }
    }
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
  // Active live AWACS contract pill below top-left tactical panel
  if (activeContract && S.mode === 'fly' && !S.theaterMap){
    const rem = Math.max(0, Math.ceil(activeContract.expiresAt - S.t));
    const dC = (Math.hypot(activeContract.x - S.x, activeContract.z - S.z) / 1000).toFixed(1);
    const dirC = compassDir(activeContract.x - S.x, activeContract.z - S.z);
    const cy0 = (curZone ? 108 : 98);
    hudPanel(g, 6, cy0, 168, 22, '#FFD666', '#FFD666');
    drawPixelText(g, 'CONTRACT ' + rem + 'S +' + activeContract.bonus, 12, cy0 + 3, 1, '#FFD666', SH);
    drawPixelText(g, activeContract.title.slice(0, 14) + ' ' + dC + 'K ' + dirC, 12, cy0 + 12, 1, '#FFFFFF', SH);
  }

  // Incoming SAM / enemy missile lock warning (press [G] for flares!)
  const inboundMsl = jMissiles.some(m => !m.decoy && Math.hypot(m.pos.x - S.x, m.pos.z - S.z) < 1100);
  if (inboundMsl && S.mode === 'fly' && !S.theaterMap){
    const warn = '! MISSILE LOCK [G] FLARE !';
    const lw = textWidth(warn, 1);
    const by = (comms.active() ? 48 : 10) + (bossShown ? 25 : 0);
    hudPanel(g, Math.round(VW/2 - lw/2 - 8), by, lw + 16, 15, '#FF3850', '#FFD666');
    drawPixelText(g, warn, Math.round(VW/2 - lw/2), by + 4, 1, '#FFD666', SH);
  } else if (nearest < 1100 && S.mode === 'fly' && !S.theaterMap){
    comms.say(stealthNear ? 'heavy' : 'incoming');
    const label = stealthNear ? '! STEALTH BANDIT !' : '! BANDIT NEAR !';
    const lw = textWidth(label, 1);
    const by = (comms.active() ? 48 : 10) + (bossShown ? 25 : 0);
    hudPanel(g, Math.round(VW/2 - lw/2 - 8), by, lw + 16, 15, '#FF483E', '#FFB347');
    drawPixelText(g, label, Math.round(VW/2 - lw/2), by + 4, 1, '#FF6254', SH);
  }

  drawDmg(g);
  drawCommsHUD(g, Math.round(VW/2 - 128), 6, S.t);

  if (S.msgT > 0){
    const txt = S.msg || '';
    const tw = textWidth(txt, 2);
    const sc = tw > VW - 40 ? 1 : 2;
    const w2 = textWidth(txt, sc);
    hudPanel(g, Math.round(VW/2 - w2/2 - 12), 124, w2 + 24, sc === 2 ? 26 : 19, '#FFB347', '#FFB347');
    drawPixelText(g, txt, Math.round(VW/2 - w2/2), 130, sc, '#FFE08A', SH);
  }

  if (S.theaterMap){
    drawTheaterMapOverlay(g, SH);
  }

  if (S.hitFlash > 0){
    g.fillStyle = 'rgba(200,40,30,' + (S.hitFlash*0.18*fx.flash).toFixed(2) + ')';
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
  if (running) return;
  mountPlane(loadout.planeId);
  S.armour = loadout.maxArmour;
  S.bombs = loadout.maxBombs;
  S.missiles = loadout.maxMissiles;
  S.clusters = loadout.maxClusters;
  S.flares = loadout.maxFlares;
  S.rollChargesMax = loadout.rollChargesMax || 1;
  S.rollCharges = S.rollChargesMax;
  S.rollCd = 0; S.rollT = 0; S.spin = 0;
  S.samsKilled = 0; S.contractsDone = 0;
  activeContract = null; nextContractAt = 45;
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
  if (hud) hud.style.pointerEvents = 'none';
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
  for (const p of pickups){ scene.remove(p.sprite); p.sprite.material.dispose(); }
  pickups = [];
  activeBase = (savedDesertState && savedDesertState.lastBase && AIRFIELDS.find(af => af.id === savedDesertState.lastBase)) || AIRFIELDS[0];
  S.x = START.x; S.z = START.z; S.y = ALT[1];
  S.heading = Math.PI + 0.35; S.bank = 0; S.pitch = 0;
  S.band = 1; S.speed = BANDS[1].speed; S.altBand = 1;
  S.fuel = 100; S.armour = loadout.maxArmour; S.t = 0; S.dist = 0; S.deaths = 0;
  S.bombs = loadout.maxBombs; S.missiles = loadout.maxMissiles; S.clusters = loadout.maxClusters;
  S.destroyed = 0; S.airKills = 0; S.convoysKilled = 0; S.bossKills = 0;
  S.pts = 0; S.theaterMap = false; S.waypoint = null;
  S.missionComplete = false; extracted = false; S.failed = false;
  S.bonus = 0;
  if (!savedDesertState){
    for (const bk of bunkers){ bk.alive = true; bk.hp = bk.maxHp; bk.mesh.visible = true; }
    S.bunkersDone = 0; S.townsDone = 0; destroyedKeys.clear();
    townCleared = TOWNS.map(() => false);
    townDestroyed = TOWNS.map(() => 0);
  }
  S.lock = null; S.shake = 0; S.burn = 1;
  S.stealthT = 0; S.stealthCd = 0; S.rollT = 0; S.rollCd = 0;
  S.rollChargesMax = loadout.rollChargesMax || 1; S.rollCharges = S.rollChargesMax;
  S.spin = 0; S.gunYaw = 0; S.gunVisT = 0;
  if (jet) setStealthVisual(jet.group, false, 0);
  paused = false;
  camPos.set(S.x - Math.sin(S.heading)*250, S.y + 400, S.z - Math.cos(S.heading)*250);
  camLook.set(S.x, 0, S.z);
  camPosCur.copy(camPos); camLookCur.copy(camLook);
}

export function flightState(){
  return { x: S.x, z: S.z, y: S.y, heading: S.heading, speed: S.speed,
           world: WORLD, biome: biomeAt(S.x, S.z),
           planeId: loadout.planeId, plane: loadout.plane ? loadout.plane.name : 'KESTREL PX-01',
           isChopper: !!loadout.isChopper, noBombs: !!loadout.noBombs,
           scopeMode: S.scopeMode, theaterMap: !!S.theaterMap, waypoint: S.waypoint,
           campaign: S.campaign || 1, clusters: S.clusters,
           convoysAlive: convoyVehicles.filter(v => v.alive).length,
           bossesAlive: airforce ? airforce.jets.filter(j => j.alive && j.isBoss).length : 0,
           bossKills: S.bossKills, convoysKilled: S.convoysKilled,
           stealthT: +S.stealthT.toFixed(2), stealthCd: +S.stealthCd.toFixed(1),
           rollT: +S.rollT.toFixed(3), rollCd: +S.rollCd.toFixed(1), rollDir: S.rollDir,
           spin: +S.spin.toFixed(3), rollCharges: S.rollCharges, rollChargesMax: S.rollChargesMax,
           bankZ: +(jet && jet.bank ? jet.bank.rotation.z : 0).toFixed(3),
           maxArmour: loadout.maxArmour, gunLv: loadout.gunLv, missileLv: loadout.missileLv,
           bank: S.bank, fuel: S.fuel, armour: S.armour, t: S.t,
           band: S.band, altBand: S.altBand, paused, running, zoom: S.zoom,
           camMode: S.camMode, camModeName: CAM_MODES[S.camMode] || 'TACTICAL',
           mode: S.mode, nearBase: S.nearBase, nearBaseName: S.nearBaseName,
           pickups: pickups.length, lockCount: S.lockList || 0,
           burn: S.burn, lockKind: S.lock ? (S.lock.isFlak ? 'flak' : (S.lock.isAir ? 'air' : (S.lock.isBunker ? 'bunker' : 'ground'))) : null,
           enemies: airforce ? airforce.jets.filter(j => j.alive).length : 0,
           stealth: airforce ? airforce.jets.filter(j => j.alive && j.kind === 'stealth').length : 0,
           bombs: S.bombs, missiles: S.missiles, flares: S.flares, destroyed: S.destroyed, airKills: S.airKills, shots: S.shots,
           pts: S.pts, bonus: S.bonus, townsDone: S.townsDone, townsTotal: TOWNS.length,
           bunkersDone: S.bunkersDone, bunkersTotal: BUNKERS.length,
           flaks: flaks.filter(f => f.alive).length,
           bunkerAlive: bunkers.some(b => b.alive),
           worldBuildingsTotal: totalWorldBuildings(),
           airfields: AIRFIELDS.length,
           msg: S.msg || null, missionComplete: !!S.missionComplete,
           locked: !!S.lock, pad: padState.connected,
           alive: targets.filter(t => t.alive).length, total: targets.length,
           chunks: chunks.size, queued: queue.length,
           flareY: flareObjs.map(f => +f.pos.y.toFixed(1)),
           calls: renderer ? renderer.info.render.calls : 0,
           tris: renderer ? renderer.info.render.triangles : 0 };
}

export function clearTown(i){
  if (!targets) return null;
  const town = TOWNS[i];
  if (!town) return null;
  // Clear all loaded targets in that town AND mark every building key in the town as destroyed
  for (const t of targets){
    if (t.town === i && t.alive) destroyBuilding(t);
  }
  for (const k of townKeys[i]){
    if (!destroyedKeys.has(k)){
      destroyedKeys.add(k);
      townDestroyed[i] = (townDestroyed[i] || 0) + 1;
      S.destroyed++;
      S.pts += 25;
    }
  }
  if (!townCleared[i] && townDestroyed[i] >= townTotals[i]){
    townCleared[i] = true;
    onTownCleared(i);
  }
  return { bonus: S.bonus, townsDone: S.townsDone, pts: S.pts, cleared: townCleared[i] };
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
export function setProgressHandler(fn){ onProgressSave = fn; }
export function saveProgressNow(){ if (inited) emitProgress(); }
export function resetCampaignState(){
  savedDesertState = { campaign: 1, clearedTowns: [], clearedBunkers: [], destroyedKeys: [], lastBase: 'home' };
  if (inited) applySavedProgress(savedDesertState);
}
export function listConvoys(){
  return convoyVehicles.filter(v => v.alive).map(v => ({
    kind: v.kind, x: Math.round(v.x), z: Math.round(v.z), hp: Math.round(v.hp), volatile: v.volatile
  }));
}
export function listSams(){
  return samSites.filter(s => s.alive).map(s => ({
    id: s.id, name: s.name, x: Math.round(s.x), z: Math.round(s.z), hp: Math.round(s.hp)
  }));
}
export function getContract(){
  return activeContract ? { kind: activeContract.kind, title: activeContract.title, bonus: activeContract.bonus, x: Math.round(activeContract.x), z: Math.round(activeContract.z) } : null;
}
export function listBosses(){
  if (!airforce) return [];
  return airforce.jets.filter(j => j.alive && j.isBoss).map(j => ({
    kind: j.kind, label: j.label, x: Math.round(j.x), z: Math.round(j.z), hp: Math.round(j.hp), maxHp: j.maxHp
  }));
}

export function setLoadout(store){
  const up = (store && store.upgrades) || {};
  const spec = getPlane(store && store.selectedPlane);
  if (store && store.desert) savedDesertState = store.desert;
  loadout.planeId = spec.id;
  loadout.plane = spec;
  loadout.isChopper = !!spec.isChopper;
  loadout.noBombs = !!spec.noBombs;
  loadout.wideCone = !!spec.wideCone || !!spec.sideGuns;
  loadout.sideGuns = !!spec.sideGuns;
  loadout.noBoost = !!spec.noBoost;
  loadout.stallRoll = !!spec.stallRoll;
  loadout.heavy = !!spec.heavy;
  loadout.boostMult = spec.boostMult || 1.0;
  loadout.gunLv = Math.min(3, up.gun || 0);
  loadout.fireRateLv = Math.min(5, up.firerate || 0);
  loadout.missileLv = Math.min(3, up.missiles || 0);
  loadout.clusterLv = Math.min(3, up.clusters || 0);
  loadout.maxArmour = spec.maxHp + 15 * (up.armour || 0);
  loadout.maxBombs = spec.noBombs ? 0 : (10 + (spec.id === 'warthog' ? 4 : (spec.id === 'valkyrie' ? 2 : 0)) + 2 * (up.bombs || 0));
  loadout.maxClusters = spec.noBombs ? 0 : (2 + ((up.bombs || 0) >= 2 ? 1 : 0) + loadout.clusterLv);
  loadout.maxFlares = Math.round((6 + 2 * loadout.clusterLv) * (spec.flareMult || 1));
  loadout.maxMissiles = spec.heavy
    ? (12 + 2 * loadout.missileLv)
    : (spec.isChopper
      ? (24 + 2 * loadout.missileLv + 2 * (up.bombs || 0))
      : (6 + Math.max(0, spec.startMissiles - 3) * 2 + 2 * loadout.missileLv));
  loadout.rollCdMax = +(spec.rollCd * (1 - Math.min(3, up.burn || 0) * 0.12)).toFixed(2);
  loadout.rollChargesMax = spec.rollCharges || 1;
  S.rollChargesMax = loadout.rollChargesMax;
  if (S.rollCharges > S.rollChargesMax) S.rollCharges = S.rollChargesMax;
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
  const townsClearedCount = S.townsDone, bunkersClearedCount = S.bunkersDone;
  const time = Math.round(S.t);
  const mult = 1 + Math.min(10, loadout.level - 1) * 0.06;
  const extractBonus = completed ? 400 : 0;
  const rawEarned = Math.round(S.pts * mult) + extractBonus;
  // Safe landing or extraction banks 100%; losing all 3 airframes still banks 50% black-box salvage!
  const pts = failed ? Math.round(rawEarned * 0.5) : rawEarned;
  const summary = {
    kills, structs, deaths, time, points: pts, earned: rawEarned, level: loadout.level,
    townsDone: townsClearedCount, townsTotal: TOWNS.length,
    bunkersDone: bunkersClearedCount, bunkersTotal: BUNKERS.length,
    bossKills: S.bossKills, convoysKilled: S.convoysKilled, samsKilled: S.samsKilled,
    contractsDone: S.contractsDone, campaign: S.campaign || 1,
    plane: loadout.plane ? loadout.plane.name : 'KESTREL PX-01',
    completed: !!completed, failed: !!failed, bonusPts: extractBonus
  };
  emitProgress();
  hideRearm();
  stopFlight();
  if (onRunEnd) onRunEnd(summary);
  return summary;
}

export function land(){ startLanding(); }

export function setZoom(v){
  S.zoomTarget = Math.max(0.8, Math.min(1.5, v));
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
  if (act === 'map'){ toggleTheaterMap(); return; }
  if (paused) return;
  if (act === 'bomb'){
    if (loadout.noBombs || S.bombs <= 0) triggerFlightRoll();
    else if (S.bombCd <= 0 && S.bombs > 0){ dropBomb(); S.bombs--; S.bombCd = 0.26; }
  }
  else if (act === 'roll'){ triggerFlightRoll(touchState.turn > 0.1 ? 1 : (touchState.turn < -0.1 ? -1 : 0)); }
  else if (act === 'cluster'){ dropClusterBomb(); }
  else if (act === 'flare'){ triggerFlares(); }
  else if (act === 'missile' && S.missileCd <= 0 && S.missiles > 0 && (S.lock || loadout.isChopper)){ fireMissile(); S.missiles--; S.missileCd = loadout.isChopper ? 0.42 : 0.6; }
  else if (act === 'stealth') triggerFlightStealth();
  else if (act === 'cam') cycleCamMode();
  else if (act === 'lock') cycleLock();
  else if (act === 'land' && S.nearBase) startLanding();
  else if (act === 'thr') S.band = (S.band + 1) % 3;
}

export function listTowns(){
  return TOWNS.map((t, i) => ({
    x: t.x, z: t.z, r: t.r, name: t.name, tier: t.tier, region: t.region,
    total: townTotals[i], destroyed: townDestroyed[i], cleared: townCleared[i]
  }));
}

export function listBuildings(){
  return targets.filter(t => t.alive && t.town >= 0).map(t => ({
    x: Math.round(t.center.x), z: Math.round(t.center.z), town: t.town, kind: t.kind, hp: Math.round(t.hp)
  }));
}

export function killPlayer(){ playerHit(999); }
export function hurtPlayer(n){ playerHit(n); }
export function freeze(v){ S.frozen = !!v; }

export function teleport(x, z, heading){
  S.x = x; S.z = z;
  if (heading != null) S.heading = heading;
  if (S.mode !== 'fly'){ S.mode = 'fly'; S.seq = null; S.y = ALT[1]; S.speed = BANDS[1].speed; S.band = 1; hideRearm(); }
  camPos.set(x - Math.sin(S.heading)*250, S.y + 400, z - Math.cos(S.heading)*250);
  camLook.set(x, 0, z + 200);
  camPosCur.copy(camPos); camLookCur.copy(camLook);
  if (inited){ stream(); bakeAll(true); }
}

export function wingCheck(){
  if (!jet) return null;
  jet.group.updateMatrixWorld(true);
  const a = new THREE.Vector3(24, 0, 0).applyMatrix4(jet.mesh.matrixWorld).project(camera);
  const b = new THREE.Vector3(-24, 0, 0).applyMatrix4(jet.mesh.matrixWorld).project(camera);
  return { leftY: +((-a.y*0.5+0.5)*360).toFixed(1), rightY: +((-b.y*0.5+0.5)*360).toFixed(1) };
}
