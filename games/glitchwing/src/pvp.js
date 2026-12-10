/* GLITCHWING PVP WARFARE ARENA (v2.5.0) — Esports Balancing, Smart Wingman ACM & Expanded Arenas.
   4 Competitive Esports Battle Maps (STORM ARCHIPELAGO 14.4 KM · IRON ANVIL 6.4 KM ·
   REDLINE CANYON 9.6 KM · SALTFLAT TITAN 13.6 KM), Backwards-Tuned High-EHP Hangar Upgrades,
   Regenerating Shields, Smart Fighter-Tactics & Wingman Squadron AI (Escort/Peel/Flank/Evade/Recover),
   Flexible 1v1..8v8 Match Sizing, Zero-GC pooled bullet & wingtip contrail renderers & 1st/3rd Person Cams. */

import * as THREE from '../vendor/three.module.js';
import { getPlane, animateRotorcraft, setStealthVisual } from './planes.js?v=20261216a';
import { createCombat } from './combat.js?v=20261210d';
import { mesa as mesaMesh, radarTower, warehouse, fuelDepot, powerPlant } from './structures.js?v=20261208b';
import { sfx } from './sfx.js?v=20261208b';
import { announcer } from './announcer.js?v=20261208b';
import { getPvpMap } from './pvp_maps.js?v=20261210a';
import { preloadPvpModels, loadedModelCount, instantiateAsset, buildMountainMassif, buildSkyscraperObstacle, buildCenterCitadel } from './pvp_assets.js?v=20261208b';
import { drawPixelText, textWidth } from './wordmark.js?v=20261208b';
import { createSkyDome, createSparklingOcean, buildTropicalIsland, createCloudDeck, drawPixelCockpitArch, drawPixelCockpitHUD } from './storm_env.js?v=20261210c';
import { guardContext } from './gpu.js?v=20261208b';
import { fx } from './fx.js?v=20261208b';
import { createMachAfterburner, updateMachAfterburner } from './pixel_shader.js?v=20261208b';

// Begin non-blocking background preload of all 19 CC0 3D GLBs right away!
preloadPvpModels();

const VW = 640, VH = 360;
/* Picture is 1280×720. The HUD canvas stays 640×360 so the pixel font does not shrink. */
const FRAME_W = 1280, FRAME_H = 720;
const ALT = [64, 122, 188];
const ALT_NAMES = ['LOW', 'MID', 'HIGH'];
const BANDS = [
  { speed: 225, turn: 112, zoom: 1.05 },
  { speed: 380, turn: 76,  zoom: 1.00 },
  { speed: 565, turn: 46,  zoom: 0.93 },
];
const BOT_CALLSIGNS = [
  'BOT-APEX', 'BOT-VIPER', 'BOT-GHOST', 'BOT-HAWK', 'BOT-STRIKER',
  'BOT-COBRA', 'BOT-REAPER', 'BOT-PHOENIX', 'BOT-WRAITH', 'BOT-TALON',
  'BOT-FALCON', 'BOT-STORM', 'BOT-JAVELIN', 'BOT-RAZOR', 'BOT-NOVA'
];
const BOT_PLANES = ['kestrel', 'falcon', 'spectre', 'viper', 'valkyrie', 'warthog', 'predator', 'harpy', 'nightstar', 'wasp', 'gunship', 'overlord'];

let curMap = getPvpMap('canyon');
let ARENA_R = curMap.arenaR;
let SPAWNS = curMap.spawns;
let MESAS = curMap.mesas;
let BOOST_GATES = curMap.boostGates;
let PICKUP_SPOTS = curMap.pickups;

function angLerp(a, b, t){
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function sectorAt(x, z){
  return curMap.sectorAt ? curMap.sectorAt(x, z) : 'ARENA';
}

/* Exact 3D collision radius at altitude y for Skyscrapers, Citadels, and Craggy Mountain Massifs! */
function mountainRadiusAt(m, y){
  const mw = m[2], mh = m[3], kind = m[4] || 'mountain';
  if (y >= mh + 2) return 0;
  if (kind === 'skyscraper' || kind === 'citadel'){
    return y < mh * 0.90 ? mw * 0.46 : mw * 0.34;
  }
  if (y < mh * 0.40) return mw * 0.52;
  if (y < mh * 0.72) return mw * 0.38;
  return mw * 0.24;
}

/* Missile-only hull. The visible cliff is wider than the jet cylinder, so a seeker
   could fly into the rock, bleed its speed to zero, and sit there puffing. */
function missileIslandHull(x, y, z){
  for (let i = 0; i < MESAS.length; i++){
    const m = MESAS[i];
    const kind = m[4] || '';
    if (kind !== 'island' && kind !== 'island_citadel') continue;
    const mh = m[3];
    if (y > mh + 8) continue;
    const scale = kind === 'island_citadel' ? 0.62 : 0.54;
    const foot = m[2] * scale * (y < mh * 0.72 ? 1.30 : 0.70);
    const dx = x - m[0], dz = z - m[1];
    const dm = Math.hypot(dx, dz);
    if (dm < foot){
      const nx = dm > 0.5 ? dx / dm : 1;
      const nz = dm > 0.5 ? dz / dm : 0;
      return { x: m[0] + nx * foot, y: Math.max(6, y), z: m[1] + nz * foot };
    }
  }
  return null;
}

/* Swept 3D segment vs solid mountain test — prevents fast bullets/missiles from ever tunneling through cliffs! */
function segmentHitsMountain(ax, ay, az, bx, by, bz, pad){
  const extra = pad || 0;
  const steps = 6;
  for (let i = 0; i < MESAS.length; i++){
    const m = MESAS[i];
    const mx = m[0], mz = m[1], mw = m[2], mh = m[3];
    if (ay > mh + extra && by > mh + extra) continue;
    const maxR = mw * 0.56 + extra;
    const minX = Math.min(ax, bx) - maxR, maxX = Math.max(ax, bx) + maxR;
    const minZ = Math.min(az, bz) - maxR, maxZ = Math.max(az, bz) + maxR;
    if (mx < minX || mx > maxX || mz < minZ || mz > maxZ) continue;
    for (let s = 1; s <= steps; s++){
      const t = s / steps;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      const pz = az + (bz - az) * t;
      const r = mountainRadiusAt(m, py);
      if (r > 0 && Math.hypot(px - mx, pz - mz) < r + extra){
        return { m, x: px, y: py, z: pz };
      }
    }
  }
  return null;
}

/* True 3D line-of-sight mountain cover check (radar lock & AI firing respect mountain height!) */
function losBlockedByMesa(ax, ay, az, bx, by, bz){
  if (bz === undefined){
    return !!segmentHitsMountain(ax, ALT[1], ay, az, ALT[1], bx, 4);
  }
  return !!segmentHitsMountain(ax, ay, az, bx, by, bz, 4);
}

/* Crisp 1024x1024 Bayer-dithered theme-aware esports arena floor texture */
const FLOOR_TEX_CACHE = new Map();
function makeArenaFloorTex(mapDef){
  if (FLOOR_TEX_CACHE.has(mapDef.id)) return FLOOR_TEX_CACHE.get(mapDef.id);
  const SZ = 1024;
  const c = document.createElement('canvas'); c.width = SZ; c.height = SZ;
  const g = c.getContext('2d');
  const img = g.createImageData(SZ, SZ);
  const BAYER = [
    [0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]
  ];
  const hash = (ix, iy) => {
    let n = (ix * 374761393 + iy * 668265263) ^ 0x5bf03635;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const vnoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c0 = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return (a + (b - a) * ux) + ((c0 + (d - c0) * ux) - (a + (b - a) * ux)) * uy;
  };
  const theme = mapDef.theme || 'canyon';
  const PAL_MAIN = theme === 'basalt'
    ? [[54,50,52], [72,66,66], [92,82,78], [116,100,90], [138,118,104]]
    : (theme === 'saltflat'
      ? [[164,156,138], [186,180,160], [208,202,184], [226,220,204], [240,236,222]]
      : [[92,48,34], [124,66,44], [158,88,56], [186,114,70], [210,144,92], [228,174,118]]);
  const PAL_VALLEY = theme === 'basalt'
    ? [[88,78,66], [114,98,80], [140,120,94], [166,142,108]]
    : (theme === 'saltflat'
      ? [[128,96,68], [156,118,82], [184,142,98], [208,166,118]]
      : [[138,108,72], [166,132,88], [192,158,108], [214,184,132], [230,206,158]]);
  const PAL_BASIN = theme === 'basalt'
    ? [[64,72,82], [78,88,100], [96,108,120], [114,126,138]]
    : (theme === 'saltflat'
      ? [[118,176,186], [152,196,204], [188,214,218], [216,226,222]]
      : [[156,144,122], [182,172,148], [206,198,176], [226,218,198]]);

  const R = mapDef.arenaR;
  const HALF = R * 1.15;
  const kotcR = mapDef.kotcR || 760;
  for (let py = 0; py < SZ; py++){
    const wz = ((py / SZ) * 2 - 1) * HALF;
    for (let px = 0; px < SZ; px++){
      const wx = ((px / SZ) * 2 - 1) * HALF;
      const r = Math.hypot(wx, wz);
      const n1 = vnoise(wx * 0.0012, wz * 0.0012);
      const n2 = vnoise(wx * 0.0038 + 17, wz * 0.0038 - 11);
      const fbm = n1 * 0.65 + n2 * 0.35;
      const bayer = (BAYER[py & 3][px & 3] / 16 - 0.5) * 0.14;

      const diag1 = Math.abs(wx - wz) / 1.414;
      const diag2 = Math.abs(wx + wz) / 1.414;
      const wadiDist = Math.min(diag1, diag2) + (n1 - 0.5) * 260;
      const orbitalRing = theme === 'saltflat' && Math.abs(r - 3450) < 230;
      const flankLane = theme === 'basalt' && Math.abs(Math.abs(wx) - 1160) < 170 && Math.abs(wz) < 1500;

      let rgb;
      if (r > R - 90){
        const k = Math.min(1, (r - (R - 90)) / 320);
        const rim = theme === 'basalt' ? [42, 40, 48]
          : (theme === 'saltflat' ? [132, 128, 116] : [96, 52, 38]);
        rgb = [Math.round(rim[0] * (1 - k * 0.42)), Math.round(rim[1] * (1 - k * 0.42)), Math.round(rim[2] * (1 - k * 0.42))];
      } else if (r < kotcR){
        const t = Math.max(0, Math.min(0.999, fbm + bayer));
        rgb = PAL_BASIN[Math.floor(t * PAL_BASIN.length)];
      } else if (flankLane || orbitalRing || (wadiDist < 260 && r > kotcR * 0.9 && r < R * 0.88)){
        const t = Math.max(0, Math.min(0.999, 0.25 + fbm * 0.7 + bayer));
        rgb = PAL_VALLEY[Math.floor(t * PAL_VALLEY.length)];
      } else {
        const ridge = Math.sin(r * 0.0042 + n1 * 4.0) * 0.22 + fbm * 0.78 + bayer;
        const t = Math.max(0, Math.min(0.999, ridge));
        rgb = PAL_MAIN[Math.floor(t * PAL_MAIN.length)];
      }
      const grain = (hash(px, py) > 0.92 ? -8 : (hash(px, py) < 0.08 ? 6 : 0));
      const o = (py * SZ + px) * 4;
      img.data[o]   = Math.max(0, Math.min(255, rgb[0] + grain));
      img.data[o+1] = Math.max(0, Math.min(255, rgb[1] + grain));
      img.data[o+2] = Math.max(0, Math.min(255, rgb[2] + grain));
      img.data[o+3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  const toPx = (w) => ((w / HALF) * 0.5 + 0.5) * SZ;
  const maxRoad = R * 0.80;
  g.strokeStyle = 'rgba(38,34,32,0.86)';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(toPx(0), toPx(-maxRoad)); g.lineTo(toPx(0), toPx(maxRoad));
  g.moveTo(toPx(-maxRoad), toPx(0)); g.lineTo(toPx(maxRoad), toPx(0));
  g.stroke();
  g.strokeStyle = theme === 'basalt' ? 'rgba(99,224,255,0.65)' : 'rgba(235,190,96,0.75)';
  g.lineWidth = 1.5;
  g.setLineDash([8, 8]);
  g.beginPath();
  g.moveTo(toPx(0), toPx(-maxRoad * 0.85)); g.lineTo(toPx(0), toPx(maxRoad * 0.85));
  g.moveTo(toPx(-maxRoad * 0.85), toPx(0)); g.lineTo(toPx(maxRoad * 0.85), toPx(0));
  g.stroke();
  g.setLineDash([]);

  for (const ab of (mapDef.airbases || [])){
    const rx = toPx(-210), rz = toPx(ab.z - 320), rw = toPx(210) - rx, rh = toPx(ab.z + 320) - rz;
    g.fillStyle = '#343A42'; g.fillRect(rx, rz, rw, rh);
    g.strokeStyle = ab.accent; g.lineWidth = 2; g.strokeRect(rx + 2, rz + 2, rw - 4, rh - 4);
    g.fillStyle = '#1F242A'; g.fillRect(toPx(-48), rz + 4, toPx(48) - toPx(-48), rh - 8);
    g.fillStyle = '#FFD666';
    for (let k = 0; k < 8; k++) g.fillRect(toPx(-4), rz + 10 + k * ((rh - 20) / 8), 3, 6);
  }
  for (const op of (mapDef.outposts || [])){
    const x0 = toPx(op.x - 250), y0 = toPx(op.z - 250), s = toPx(op.x + 250) - x0;
    g.fillStyle = '#3A3E44'; g.fillRect(x0, y0, s, s);
    g.strokeStyle = op.col; g.lineWidth = 2; g.strokeRect(x0 + 2, y0 + 2, s - 4, s - 4);
  }

  // Subtle tactical plaza markings at arena center (the real 3D Citadel Tower stands here!)
  g.strokeStyle = theme === 'basalt' ? 'rgba(255,179,71,0.34)' : 'rgba(99,224,255,0.30)';
  g.lineWidth = 2;
  g.setLineDash([12, 10]);
  g.beginPath(); g.arc(toPx(0), toPx(0), toPx(kotcR) - toPx(0), 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);

  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  FLOOR_TEX_CACHE.set(mapDef.id, t);
  return t;
}

function makeSpriteTex(col1, col2, size){
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = col1; g.fillRect(2, 2, size - 4, size - 4);
  g.fillStyle = col2; g.fillRect(4, 4, size - 8, size - 8);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

export function createPvpArena(p2p, opts){
  const onExit = opts && opts.onExit;
  const onMatchEnd = opts && opts.onMatchEnd;

  let renderer, scene, camera, hud, hctx, combat, beaconRing, mapGroup = null, builtMapId = '';
  let skyDome = null, oceanWater = null, cloudDeck = null;
  let inited = false, running = false, paused = false, raf = 0, last = 0;
  let keys = Object.create(null);
  let unsubs = [];

  let settings = { mode: 'ffa', map: 'canyon', bots: 2, killLimit: 10, timeLimit: 300 };
let waveMode = false, waveIdx = 0, waveT = 0;
  let isHost = true;
  let myId = 'local';
  let myCallsign = 'PILOT';
  let myPlaneId = 'kestrel';
  let myTeam = 'blue';
  let matchOver = false;
  let matchTime = 300;
  let sendAcc = 0;
  let kotcAcc = 0;
  let kotcHolder = '';
  let firstBloodDone = false;
  let finalMinCalled = false;
  let curLeaderId = '';

  const me = {
    x: 0, y: ALT[1], z: -2750, h: 0, bank: 0, pitch: 0,
    band: 1, altBand: 1, spd: 380, hp: 440, maxHp: 440, shield: 120, maxShield: 120,
    upgrades: { gun: 0, firerate: 0, missiles: 0, armour: 0, burn: 0 },
    gunDmgBase: 9, gunCdBase: 0.125, missileDmg: 78, rollCdBase: 6.0,
    alive: true, respawnT: 0, spawnProtT: 0, outCombatT: 0, terrainCd: 0, terrainWarn: false, burn: 1, slipstreamT: 0,
    missiles: 6, maxMissiles: 6, flares: 6, maxFlares: 6,
    gunCd: 0, mslCd: 0, flareCd: 0, rollT: 0, stallT: 0, rollCd: 0, rollDir: 1, rollSpin: 0, rollDur: 0.55, rollCharges: 1, rollChargesMax: 1,
    stealthT: 0, stealthCd: 0, specT: 0, specCd: 0, phaseT: 0, specialUses: 0, overchargeT: 0,
    kills: 0, deaths: 0, pts: 0, streak: 0, bestStreak: 0,
    multiCount: 0, multiTimer: 0, lastKillerId: '',
    lockId: null, shake: 0, hitFlash: 0, hitMarkT: 0, hitMarkCol: '#FFE08A', hitMarkBig: false,
    msg: '', msgT: 0,
    medal: null, // { title, sub, col, life }
    rig: null, flames: [], shadow: null,
    lw: null, rw: null, smokeAcc: 0
  };
  let showTacMap = false;
  const CAM_MODES = ['TACTICAL', '3RD PERSON', '1ST PERSON'];
  let camMode = (() => { try { const v = parseInt(localStorage.getItem('gw_cam_mode') || '0', 10); return (v >= 0 && v < 3) ? v : 0; } catch(e){ return 0; } })();
  let camHudT = 0;
  let camFovCur = 40;
  let lastTapDir = 0, lastTapAt = 0;
  const touch = { turn: 0, gun: false, burn: false };

  function triggerPvpRoll(dirOverride){
    if (!me.alive || me.rollT > 0 || me.stallT > 0 || me.rollCharges <= 0) return false;
    if (me.spec && me.spec.stallRoll){
      /* Boss airframes: no barrel roll — [Q] is a STALL DIVE that halves speed so a pursuer overshoots. */
      me.stallT = (me.spec.rollDur) || 1.7;
      me.rollCharges = Math.max(0, (me.rollCharges || 1) - 1);
      if (me.rollCd <= 0) me.rollCd = me.rollCdBase || 6.0;
      sfx.roll();
      return true;
    }
    const dir = dirOverride || ((keys.KeyD || keys.ArrowRight) ? 1 : ((keys.KeyA || keys.ArrowLeft) ? -1 : (me.bank >= 0 ? 1 : -1)));
    me.rollDir = dir >= 0 ? 1 : -1;
    me.rollT = me.rollDur || (me.spec && me.spec.rollDur) || 0.55;
    me.rollCharges = Math.max(0, (me.rollCharges || 1) - 1);
    if (me.rollCd <= 0) me.rollCd = me.rollCdBase || 6.0;
    sfx.roll();
    return true;
  }

  function cycleCamMode(){
    camMode = (camMode + 1) % CAM_MODES.length;
    try { localStorage.setItem('gw_cam_mode', String(camMode)); } catch(e){}
    camHudT = 2.0;
    me.msg = 'CAMERA: ' + CAM_MODES[camMode] + ' [V]';
    me.msgT = 1.5;
    sfx.lock();
    return camMode;
  }

  // Nemesis & Bragging-Rights combat log trackers (power Shareable Trophy Cards!)
  const killedByCount = Object.create(null);
  const victimCounts = Object.create(null);
  let medalsEarned = [];
  let nemesisSlain = 0;
  let nemesisId = '';

  const peers = new Map();
  let bullets = [];
  let missiles = [];
  let flares = [];
  let pickups = [];
  let gateObjs = [];
  let clouds = [];
  let killFeed = [];
  let dmgNums = [];

  // Zero-GC pooled renderers (1 draw call for all bullets, 1 draw call for all wingtip contrails, 8 reusable shield rings!)
  const MAX_BULLETS = 220;
  let bulletPosArr = null, bulletColArr = null, bulletGeo = null, bulletMesh = null;
  const MAX_TRAILS = 440;
  let trailPosArr = null, trailColArr = null, trailGeo = null, trailMesh = null;
  const trails = [];
  const shieldRings = [];

  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const camPosCur = new THREE.Vector3(), camLookCur = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  let MSL_TEX = null, FLR_TEX = null, FLAME_TEX = null, SHADOW_TEX = null, CLOUD_TEX = null;

  function shadowTex(){
    if (SHADOW_TEX) return SHADOW_TEX;
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 28);
    gr.addColorStop(0, 'rgba(4,6,10,0.88)');
    gr.addColorStop(0.55, 'rgba(4,6,10,0.46)');
    gr.addColorStop(1, 'rgba(4,6,10,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    SHADOW_TEX = new THREE.CanvasTexture(c);
    SHADOW_TEX.magFilter = THREE.LinearFilter; SHADOW_TEX.minFilter = THREE.LinearFilter;
    return SHADOW_TEX;
  }

  function cloudTex(){
    if (CLOUD_TEX) return CLOUD_TEX;
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    for (const [cx, cy, r] of [[24, 30, 16], [36, 28, 18], [44, 36, 14], [28, 38, 14]]){
      const gr = g.createRadialGradient(cx, cy, 2, cx, cy, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.82)');
      gr.addColorStop(0.65, 'rgba(255,255,255,0.34)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }
    CLOUD_TEX = new THREE.CanvasTexture(c);
    CLOUD_TEX.magFilter = THREE.LinearFilter; CLOUD_TEX.minFilter = THREE.LinearFilter;
    return CLOUD_TEX;
  }

  function syncJetShadow(sh, x, y, z, h, alive, stealth){
    if (!sh) return;
    sh.visible = !!alive && !stealth;
    if (!sh.visible) return;
    sh.position.set(x + y * 0.44, 2.6, z + y * 0.36);
    sh.rotation.y = h;
    const altK = Math.max(0, Math.min(1, (y - 50) / 160));
    const sc = 0.86 + altK * 0.46;
    sh.scale.set(sc, sc, 1);
    sh.material.opacity = 0.48 - altK * 0.24;
  }

  function spawnShieldRing(x, y, z, colHex){
    let slot = null;
    for (let i = 0; i < shieldRings.length; i++){
      if (shieldRings[i].life <= 0){ slot = shieldRings[i]; break; }
    }
    if (!slot) slot = shieldRings[0];
    if (!slot) return;
    slot.life = 0.34;
    slot.maxLife = 0.34;
    slot.mesh.visible = true;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(1.0);
    slot.mesh.material.color.setHex(colHex || 0x63E0FF);
    slot.mesh.material.opacity = 0.85;
  }

  function pushTrailSeg(ax, ay, az, bx, by, bz, r, g, b, maxLife){
    if (trails.length >= MAX_TRAILS) trails.shift();
    trails.push({ ax, ay, az, bx, by, bz, r, g, b, life: maxLife, maxLife });
  }

  function emitWingTrails(ent, active, colR, colG, colB){
    if (!ent.alive || ent.stealth || !ent.rig){ ent.lw = null; ent.rw = null; return; }
    const rx = Math.cos(ent.h), rz = -Math.sin(ent.h);
    const fx = Math.sin(ent.h), fz = Math.cos(ent.h);
    const span = (ent.spec && ent.spec.isChopper) ? 14 : 20;
    const rollLift = Math.sin(ent.bank || 0) * span * 0.55;
    const lx = ent.x - rx * span - fx * 10, ly = ent.y - rollLift, lz = ent.z - rz * span - fz * 10;
    const rxx = ent.x + rx * span - fx * 10, ryy = ent.y + rollLift, rzz = ent.z + rz * span - fz * 10;
    if (active && ent.lw && ent.rw){
      const dL = Math.hypot(lx - ent.lw[0], lz - ent.lw[2]);
      if (dL > 4 && dL < 220){
        pushTrailSeg(ent.lw[0], ent.lw[1], ent.lw[2], lx, ly, lz, colR, colG, colB, 0.42);
        pushTrailSeg(ent.rw[0], ent.rw[1], ent.rw[2], rxx, ryy, rzz, colR, colG, colB, 0.42);
      }
    }
    ent.lw = [lx, ly, lz];
    ent.rw = [rxx, ryy, rzz];
  }

  function flashHitMarker(col, big){
    me.hitMarkT = big ? 0.28 : 0.16;
    me.hitMarkCol = col || '#FFE08A';
    me.hitMarkBig = !!big;
  }

  function flameTex(){
    if (FLAME_TEX) return FLAME_TEX;
    const c = document.createElement('canvas'); c.width = 12; c.height = 42;
    const g = c.getContext('2d');
    for (let y = 0; y < 42; y++){
      const k = y / 41;
      const w = Math.max(1, Math.round((1 - k) * 5 + 1));
      g.fillStyle = k < 0.2 ? '#FFF8DC' : (k < 0.5 ? '#FFB347' : '#E04838');
      g.globalAlpha = Math.max(0.15, 1 - k * 0.75);
      g.fillRect(6 - w, y, w * 2, 1);
    }
    FLAME_TEX = new THREE.CanvasTexture(c);
    FLAME_TEX.magFilter = THREE.NearestFilter; FLAME_TEX.minFilter = THREE.NearestFilter;
    return FLAME_TEX;
  }

  function addDmg(x, y, z, txt, col){
    dmgNums.push({ x, y, z, txt, col: col || '#FFE08A', life: 0.75, vy: 28 });
  }

  function addFeed(text, col){
    killFeed.unshift({ text, col: col || '#FFE08A', life: 6.5 });
    if (killFeed.length > 5) killFeed.pop();
  }

  function showMedal(title, sub, col){
    me.medal = { title, sub: sub || '', col: col || '#FFD666', life: 2.5 };
  }

  function initThree(){
    if (inited) return;
    inited = true;
    const gl = document.getElementById('pvpGl');
    renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, alpha: false, powerPreference: 'high-performance' });
  guardContext(renderer);
    renderer.setPixelRatio(1);
    renderer.setSize(FRAME_W, FRAME_H, false);
    THREE.ColorManagement.enabled = false;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(curMap.fogColor);
    scene.fog = new THREE.Fog(curMap.fogColor, curMap.fogNear, curMap.fogFar);
    camera = new THREE.PerspectiveCamera(38, FRAME_W / FRAME_H, 6, 12800);

    // Studio 3-point aviation lighting for real PBR CC0 skyscrapers, mountains, hangars & refineries!
    scene.add(new THREE.HemisphereLight(0xFFF3E2, 0x3A2E2A, 1.38));
    const sun = new THREE.DirectionalLight(0xFFF4DC, 2.25);
    sun.position.set(680, 960, 520);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x7CC8FF, 1.05);
    rim.position.set(-640, 420, -580);
    scene.add(rim);

    preloadPvpModels().then(() => {
      if (inited && builtMapId && mapGroup && !mapGroup.userData.hasRealModels){
        const curId = builtMapId;
        builtMapId = '';
        buildArenaMap(curId);
      }
    });

    combat = createCombat(scene);
    MSL_TEX = makeSpriteTex('#E0574C', '#FFD666', 12);
    FLR_TEX = makeSpriteTex('#FFB347', '#FFFFFF', 14);

    // Zero-GC pooled bullet LineSegments (1 draw call for up to 220 tracer rounds!)
    bulletPosArr = new Float32Array(MAX_BULLETS * 6);
    bulletColArr = new Float32Array(MAX_BULLETS * 6);
    bulletGeo = new THREE.BufferGeometry();
    const bpAttr = new THREE.BufferAttribute(bulletPosArr, 3);
    const bcAttr = new THREE.BufferAttribute(bulletColArr, 3);
    bpAttr.setUsage(THREE.DynamicDrawUsage);
    bcAttr.setUsage(THREE.DynamicDrawUsage);
    bulletGeo.setAttribute('position', bpAttr);
    bulletGeo.setAttribute('color', bcAttr);
    bulletGeo.setDrawRange(0, 0);
    bulletMesh = new THREE.LineSegments(bulletGeo, new THREE.LineBasicMaterial({ vertexColors: true, fog: true }));
    bulletMesh.frustumCulled = false;
    scene.add(bulletMesh);

    // Zero-GC pooled wingtip contrail LineSegments (1 draw call for up to 440 ribbon segments!)
    trailPosArr = new Float32Array(MAX_TRAILS * 6);
    trailColArr = new Float32Array(MAX_TRAILS * 6);
    trailGeo = new THREE.BufferGeometry();
    const tpAttr = new THREE.BufferAttribute(trailPosArr, 3);
    const tcAttr = new THREE.BufferAttribute(trailColArr, 3);
    tpAttr.setUsage(THREE.DynamicDrawUsage);
    tcAttr.setUsage(THREE.DynamicDrawUsage);
    trailGeo.setAttribute('position', tpAttr);
    trailGeo.setAttribute('color', tcAttr);
    trailGeo.setDrawRange(0, 0);
    trailMesh = new THREE.LineSegments(trailGeo, new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, fog: true
    }));
    trailMesh.frustumCulled = false;
    scene.add(trailMesh);

    // Pooled Energy Shield / Slipstream shockwave rings (8 reusable meshes, zero runtime alloc)
    const ringGeo = new THREE.RingGeometry(24, 34, 24);
    for (let i = 0; i < 8; i++){
      const rm = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: 0x63E0FF, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: true
      }));
      rm.rotation.x = -Math.PI / 2;
      rm.visible = false;
      scene.add(rm);
      shieldRings.push({ mesh: rm, life: 0, maxLife: 0.34 });
    }

    hud = document.getElementById('pvpHud');
    hctx = hud.getContext('2d');
    hud.width = VW * 2; hud.height = VH * 2;
    hctx.setTransform(2, 0, 0, 2, 0, 0);
    hctx.imageSmoothingEnabled = false;
  }

  function buildArenaMap(mapId){
    curMap = getPvpMap(mapId);
    ARENA_R = curMap.arenaR;
    SPAWNS = curMap.spawns;
    MESAS = curMap.mesas;
    BOOST_GATES = curMap.boostGates;
    PICKUP_SPOTS = curMap.pickups;

    scene.background.setHex(curMap.fogColor);
    scene.fog.color.setHex(curMap.fogColor);
    scene.fog.near = curMap.fogNear;
    scene.fog.far = curMap.fogFar;

    if (builtMapId === curMap.id && mapGroup && mapGroup.userData.hasRealModels === (loadedModelCount() > 0)) return;
    if (mapGroup){
      scene.remove(mapGroup);
      mapGroup.traverse(o => {
        if (o.userData && o.userData.sharedGlb) return;
        if (o.isMesh && o.geometry) o.geometry.dispose();
        if (o.isMesh && o.material && !o.material.userData?.sharedStructMat){
          if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
          else o.material.dispose();
        }
      });
    }
    if (skyDome){ scene.remove(skyDome.mesh); skyDome.dispose(); skyDome = null; }
    if (oceanWater){ oceanWater.dispose(); oceanWater = null; }
    cloudDeck = null;

    mapGroup = new THREE.Group();
    const hasGlb = loadedModelCount() > 0;
    mapGroup.userData.hasRealModels = hasGlb;
    builtMapId = curMap.id;
    beaconRing = null;

    // Vibrant Retro Pixel-Art Sky Dome with Layered Cumulus Horizon Clouds!
    skyDome = createSkyDome(curMap.skyTheme || 'canyon', 10800);
    scene.add(skyDome.mesh);

    // Sparkling Cobalt Ocean (Storm Archipelago) OR High-Res Themed Esports Arena Floor
    if (curMap.isOcean){
      oceanWater = createSparklingOcean(ARENA_R * 4.4);
      mapGroup.add(oceanWater.mesh);
    } else {
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(ARENA_R * 2.3, ARENA_R * 2.3),
        new THREE.MeshBasicMaterial({ map: makeArenaFloorTex(curMap), fog: true })
      );
      floor.rotation.x = -Math.PI / 2;
      mapGroup.add(floor);
    }

    // Solid 3D Tropical Cliff Islands, Centerpiece Citadel Towers, Skyscrapers & Mountain Massifs!
    const kR = curMap.kotcR || 760;
    for (let i = 0; i < MESAS.length; i++){
      const [mx, mz, mw, mh, kind, modelKey] = MESAS[i];
      if (kind === 'island'){
        const isl = buildTropicalIsland(mw * 0.54, mh, 200 + i * 53);
        isl.position.set(mx, 0, mz);
        mapGroup.add(isl);
      } else if (kind === 'island_citadel'){
        const baseH = Math.round(mh * 0.56);
        const isl = buildTropicalIsland(mw * 0.62, baseH, 999);
        isl.position.set(mx, 0, mz);
        mapGroup.add(isl);
        if (hasGlb){
          const cit = buildCenterCitadel('saltflat', mw * 0.48, mh, kR);
          cit.group.position.set(mx, baseH * 0.55, mz);
          mapGroup.add(cit.group);
          beaconRing = cit.capRing;
        }
      } else if (hasGlb && kind === 'citadel'){
        const cit = buildCenterCitadel(curMap.theme, mw, mh, kR);
        cit.group.position.set(mx, 0, mz);
        mapGroup.add(cit.group);
        beaconRing = cit.capRing;
      } else if (hasGlb && kind === 'skyscraper'){
        const sky = buildSkyscraperObstacle(modelKey, mw, mh, curMap.theme === 'basalt' ? 0xFFB347 : 0x63E0FF, (i * Math.PI) / 2);
        sky.position.set(mx, 0, mz);
        mapGroup.add(sky);
      } else if (hasGlb){
        const mtn = buildMountainMassif(mw, mh, curMap.theme, 100 + i * 37);
        mtn.position.set(mx, 0, mz);
        mapGroup.add(mtn);
      } else {
        const m = mesaMesh(mw, mh, mw, 100 + i * 37, curMap.biomeNum);
        m.position.set(mx, 0, mz);
        mapGroup.add(m);
      }
    }

    // 3D Volumetric Pixel Cumulus Cloud Deck overhead (incredible depth in 3rd & 1st person!)
    cloudDeck = createCloudDeck(ARENA_R * 1.15, 315, 490, curMap.isOcean ? 34 : 24, 5512 + curMap.id.length * 91);
    if (cloudDeck.setTheme) cloudDeck.setTheme(curMap.skyTheme || 'canyon');
    mapGroup.add(cloudDeck.group);

    // Airbase Hangars, Control Domes & Industrial Refinery Landmarks (real CC0 GLBs!)
    for (const lm of (curMap.landmarks || [])){
      let mesh = null;
      if (hasGlb && (lm.kind === 'hangar_a' || lm.kind === 'hangar_dome' || lm.kind === 'ind_refinery' || lm.kind === 'ind_factory' || lm.kind === 'ind_chimney' || lm.kind === 'ind_tank')){
        mesh = instantiateAsset(lm.kind, { w: lm.w || 110, h: lm.h || 70, d: lm.d || lm.w || 110, rotY: lm.rotY || 0 });
      } else if (lm.kind === 'radar' || lm.kind === 'hangar_dome') mesh = radarTower(lm.w || 46, lm.d || 46, lm.seed || 21);
      else if (lm.kind === 'wh' || lm.kind === 'hangar_a') mesh = warehouse(lm.w || 90, lm.d || 64, lm.h || 34, lm.seed || 41);
      else if (lm.kind === 'fuel' || lm.kind === 'ind_tank') mesh = fuelDepot(lm.w || 64, lm.d || 64, lm.seed || 71);
      else mesh = powerPlant(lm.w || 100, lm.d || 90, lm.seed || 305);
      if (mesh){ mesh.position.set(lm.x, 0, lm.z); mapGroup.add(mesh); }
    }

    // Glowing Slipstream Boost Gates framed by real CC0 Sci-Fi Portal Arches!
    gateObjs = BOOST_GATES.map((gt) => {
      const grp = new THREE.Group();
      grp.position.set(gt.x, ALT[1], gt.z);
      grp.rotation.y = gt.ang;
      if (hasGlb){
        const arch = instantiateAsset('gate_arch', { w: 225, h: 175, d: 75 });
        if (arch){
          arch.position.y = -ALT[1];
          grp.add(arch);
        }
      }
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x63E0FF, side: THREE.DoubleSide, transparent: true, opacity: 0.85, fog: true });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(82, 7, 6, 18), ringMat);
      grp.add(ring);
      const innerMat = new THREE.MeshBasicMaterial({ color: 0xFFD666, side: THREE.DoubleSide, transparent: true, opacity: 0.45, fog: true });
      const inner = new THREE.Mesh(new THREE.TorusGeometry(62, 3.5, 6, 16), innerMat);
      grp.add(inner);
      mapGroup.add(grp);
      return { ...gt, grp, ring, inner, ringMat, cd: 0 };
    });

    // High-Visibility Tactical Pickups
    pickups = PICKUP_SPOTS.map((p) => {
      const grp = new THREE.Group();
      grp.position.set(p.x, 0, p.z);
      const pad = new THREE.Mesh(
        new THREE.RingGeometry(36, 48, 16),
        new THREE.MeshBasicMaterial({ color: p.col, side: THREE.DoubleSide, transparent: true, opacity: 0.72, fog: true })
      );
      pad.rotation.x = -Math.PI / 2; pad.position.y = 4;
      grp.add(pad);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(12, 22, 165, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: p.col, side: THREE.DoubleSide, transparent: true, opacity: 0.22, depthWrite: false, fog: true })
      );
      beam.position.y = 85;
      grp.add(beam);
      const icon = new THREE.Mesh(
        new THREE.OctahedronGeometry(28, 0),
        new THREE.MeshBasicMaterial({ color: p.col, fog: true })
      );
      icon.position.y = ALT[1];
      grp.add(icon);
      mapGroup.add(grp);
      return { ...p, y: ALT[1], grp, pad, beam, icon, alive: true, respawnAt: 0 };
    });

    // High-altitude parallax cloud wisps (speed & altitude depth cue per biome!)
    clouds = [];
    const cloudCol = curMap.theme === 'basalt' ? 0xB8A69A : (curMap.theme === 'saltflat' ? 0xFFFDF6 : 0xF5D9BC);
    const cGeo = new THREE.PlaneGeometry(520, 340);
    const cMat = new THREE.MeshBasicMaterial({
      map: cloudTex(), color: cloudCol, transparent: true, opacity: curMap.theme === 'saltflat' ? 0.20 : 0.24,
      depthWrite: false, fog: true
    });
    const cCount = curMap.id === 'titan' ? 34 : (curMap.id === 'anvil' ? 18 : 24);
    for (let i = 0; i < cCount; i++){
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = (0.15 + ((i * 0.61803) % 0.95)) * ARENA_R;
      const cm = new THREE.Mesh(cGeo, cMat);
      cm.rotation.x = -Math.PI / 2;
      cm.rotation.z = (i * 1.17) % (Math.PI * 2);
      const cy = 268 + (i % 5) * 18;
      cm.position.set(Math.cos(ang) * rad, cy, Math.sin(ang) * rad);
      const sc = 0.75 + (i % 4) * 0.35;
      cm.scale.set(sc, sc, 1);
      cm.renderOrder = 4;
      mapGroup.add(cm);
      clouds.push({ mesh: cm, vx: 14 + (i % 3) * 6, vz: 6 + (i % 2) * 5 });
    }

    scene.add(mapGroup);
  }

  function buildPlayerRig(planeId, attachFlames){
    const spec = getPlane(planeId);
    const rig = spec.build();
    scene.add(rig.group);
    const fls = [];
    if (attachFlames !== false){
      const nozzles = spec.nozzles || [[-6.5, -1.5, -28], [6.5, -1.5, -28]];
      for (const [nx, ny, nz] of nozzles){
        const f = createMachAfterburner({ width: 8.2, length: 24, opacity: 0.95 });
        f.position.set(nx, ny, nz);
        f.renderOrder = 3;
        rig.bank.add(f);
        fls.push(f);
      }
    }
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(66, 76),
      new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, opacity: 0.36, depthWrite: false, fog: true })
    );
    sh.rotation.order = 'YXZ';
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 2.6;
    sh.renderOrder = 1;
    scene.add(sh);
    return { rig, spec, flames: fls, shadow: sh };
  }

  /* Esports Backwards-Balanced PVP Stats: tuned from Maxed Endgame backwards so maxed-vs-maxed
     takes ~11-16s tactical dogfighting and Lv0 starter planes are NEVER one-shot by maxed gear! */
  function computePvpLoadout(spec, upgrades){
    const up = upgrades || {};
    const gunLv  = Math.max(0, Math.min(3, (up.gun | 0)));
    const frLv   = Math.max(0, Math.min(5, (up.firerate | 0)));
    const mslLv  = Math.max(0, Math.min(3, (up.missiles | 0)));
    const armLv  = Math.max(0, Math.min(3, (up.armour | 0)));
    const burnLv = Math.max(0, Math.min(3, (up.burn | 0)));
    const baseHp = spec ? (spec.maxHp || 100) : 100;
    const baseGun = spec ? (spec.gunDmg || 1.0) : 1.0;
    return {
      upgrades: { gun: gunLv, firerate: frLv, missiles: mslLv, armour: armLv, burn: burnLv },
      maxHp: Math.round(440 + (baseHp - 100) * 1.4) + armLv * 45,
      maxShield: 120 + armLv * 15,
      gunDmgBase: +(9 * baseGun * (1 + gunLv * 0.06)).toFixed(2),
      gunCdBase: +(0.125 / (1 + frLv * 0.04)).toFixed(4),
      missileDmg: Math.round(78 * (1 + mslLv * 0.08)),
      maxMissiles: (spec && spec.heavy) ? (12 + mslLv) : (6 + mslLv),
      rollCdBase: +(((spec && spec.rollCd) || 6.0) * (1 - burnLv * 0.10)).toFixed(2)
    };
  }

  function mountMyPlane(planeId, upgrades){
    if (me.rig){ scene.remove(me.rig.group); me.rig = null; me.flames = []; }
    if (me.shadow){ scene.remove(me.shadow); me.shadow.geometry.dispose(); me.shadow.material.dispose(); me.shadow = null; }
    const built = buildPlayerRig(planeId, true);
    me.rig = built.rig;
    me.flames = built.flames;
    me.shadow = built.shadow;
    me.spec = built.spec;
    me.lw = null; me.rw = null;
    const st = computePvpLoadout(built.spec, upgrades || me.upgrades);
    me.upgrades = st.upgrades;
    me.maxHp = st.maxHp;
    me.maxShield = st.maxShield;
    me.gunDmgBase = st.gunDmgBase;
    me.gunCdBase = st.gunCdBase;
    me.missileDmg = st.missileDmg;
    me.maxMissiles = st.maxMissiles;
    me.rollCdBase = st.rollCdBase;
    me.rollDur = (built.spec && built.spec.rollDur) || 0.55;
    me.rollChargesMax = (built.spec && built.spec.rollCharges) || 1;
    me.rollCharges = me.rollChargesMax;
    me.rollCd = 0;
    me.maxFlares = Math.round(6 * ((built.spec && built.spec.flareMult) || 1));
    me.flares = me.maxFlares;
    me.hp = me.maxHp;
    me.shield = me.maxShield;
  }

  function ensurePeer(info){
    let p = peers.get(info.id);
    if (!p){
      const built = buildPlayerRig(info.plane || 'kestrel', true);
      const botMax = Math.round(430 + ((built.spec.maxHp || 100) - 100) * 1.25);
      const botShd = 115;
      p = {
        id: info.id,
        callsign: info.callsign || 'PILOT',
        planeId: info.plane || 'kestrel',
        team: info.team || 'red',
        isBot: !!info.isBot,
        wingSlot: info.wingSlot || 0,
        tactic: 'engage',
        x: info.x || 0, y: info.y || ALT[1], z: info.z || 2200,
        tx: info.x || 0, ty: info.y || ALT[1], tz: info.z || 2200,
        vx: 0, vy: 0, vz: 0, lastRx: performance.now(),
        h: info.h || Math.PI, th: info.h || Math.PI,
        bank: 0, tb: 0, spd: 375,
        hp: botMax, maxHp: botMax, shield: botShd, maxShield: botShd,
        outCombatT: 0, flares: Math.round(4 * ((built.spec && built.spec.flareMult) || 1)), maxFlares: Math.round(4 * ((built.spec && built.spec.flareMult) || 1)), flareCd: 0, stallT: 0,
        evadeT: 0, evadeSign: (Math.random() < 0.5 ? -1 : 1), jinkPhase: Math.random() * Math.PI * 2,
        alive: true, respawnT: 0,
        stealth: false, kills: 0, deaths: 0, pts: 0, streak: 0,
        rig: built.rig, spec: built.spec, flames: built.flames, shadow: built.shadow,
        lw: null, rw: null, smokeAcc: 0,
        gunCd: 0.45, mslCd: 6 + Math.random() * 5
      };
      peers.set(info.id, p);
    } else {
      if (info.callsign) p.callsign = info.callsign;
      if (info.team) p.team = info.team;
      if (info.plane && info.plane !== p.planeId){
        scene.remove(p.rig.group);
        if (p.shadow){ scene.remove(p.shadow); p.shadow.geometry.dispose(); p.shadow.material.dispose(); }
        const built = buildPlayerRig(info.plane, true);
        p.rig = built.rig; p.spec = built.spec; p.flames = built.flames; p.shadow = built.shadow; p.planeId = info.plane;
      }
    }
    return p;
  }

  function removePeer(id){
    const p = peers.get(id);
    if (!p) return;
    if (p.rig) scene.remove(p.rig.group);
    if (p.shadow){ scene.remove(p.shadow); p.shadow.geometry.dispose(); p.shadow.material.dispose(); }
    peers.delete(id);
  }

  function clearAllPeers(){
    for (const id of [...peers.keys()]) removePeer(id);
  }

  function pickSafeSpawn(team){
    if (settings.mode === 'tdm'){
      const base = team === 'blue' ? SPAWNS[0] : SPAWNS[1];
      return { x: base.x + (Math.random() - 0.5) * 460, z: base.z + (Math.random() - 0.5) * 200, h: base.h };
    }
    let best = SPAWNS[0], bestMin = -1;
    for (const sp of SPAWNS){
      let minD = 1e9;
      for (const p of peers.values()){
        if (!p.alive) continue;
        minD = Math.min(minD, Math.hypot(p.x - sp.x, p.z - sp.z));
      }
      if (minD > bestMin){ bestMin = minD; best = sp; }
    }
    return { x: best.x, z: best.z, h: best.h };
  }

  function respawnMe(){
    const sp = pickSafeSpawn(myTeam);
    me.x = sp.x; me.z = sp.z; me.y = ALT[1]; me.h = sp.h;
    me.band = 1; me.altBand = 1; me.spd = BANDS[1].speed;
    me.hp = me.maxHp; me.shield = me.maxShield; me.alive = true; me.respawnT = 0;
    me.spawnProtT = 2.5; me.outCombatT = 0; me.slipstreamT = 0;
    me.burn = 1; me.missiles = me.maxMissiles; me.flares = me.maxFlares;
    me.rollT = 0; me.rollSpin = 0; me.rollCharges = me.rollChargesMax || 1; me.rollCd = 0;
    me.stealthT = 0; me.specT = 0; me.phaseT = 0; me.overchargeT = 0;
    me.streak = 0; me.multiCount = 0; me.multiTimer = 0;
    if (me.rig) me.rig.group.visible = true;
    camPos.set(me.x - Math.sin(me.h) * 380, me.y + 520, me.z - Math.cos(me.h) * 380);
    camLook.set(me.x + Math.sin(me.h) * 300, 0, me.z + Math.cos(me.h) * 300);
    camPosCur.copy(camPos); camLookCur.copy(camLook);
  }

  function isFriendly(p){
    return settings.mode === 'tdm' && p.team === myTeam;
  }

  function spawnBullet(ownerId, ownerTeam, pos, vel, dmg, colHex){
    if (bullets.length >= MAX_BULLETS) bullets.shift();
    const c = colHex || 0xFFE9A8;
    const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
    bullets.push({
      ownerId, ownerTeam,
      px: pos.x, py: pos.y, pz: pos.z,
      vx: vel.x, vy: vel.y, vz: vel.z,
      r, g, b, dmg, life: 0.72
    });
  }

  function spawnMissileObj(ownerId, ownerTeam, pos, dir, targetId){
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: MSL_TEX, transparent: true, depthWrite: false, fog: true }));
    sp.scale.set(22, 22, 1);
    sp.position.copy(pos);
    scene.add(sp);
    missiles.push({ ownerId, ownerTeam, pos: pos.clone(), vel: dir.clone().normalize().multiplyScalar(650), targetId, decoy: null, life: 5.5, sprite: sp });
  }

  function spawnFlareBurst(x, y, z, h){
    const fx = Math.sin(h), fz = Math.cos(h);
    const rx = Math.cos(h), rz = -Math.sin(h);
    const pts = [];
    for (let i = 0; i < 4; i++){
      const s = (i % 2 === 0 ? -1 : 1) * (18 + i * 7);
      const pos = new THREE.Vector3(x - fx * 26 + rx * s, y - 4, z - fz * 26 + rz * s);
      const vel = new THREE.Vector3(-fx * 76 + rx * s * 4.0, -6, -fz * 76 + rz * s * 4.0);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: FLR_TEX, transparent: true, depthWrite: false, fog: true }));
      sp.scale.set(22, 22, 1); sp.position.copy(pos);
      scene.add(sp);
      flares.push({ pos, vel, life: 2.4, sprite: sp });
      pts.push(pos);
    }
    return pts;
  }

  function fireMyGun(){
    const fx = Math.sin(me.h), fz = Math.cos(me.h);
    const origin = new THREE.Vector3(me.x + fx * 42, me.y - 2, me.z + fz * 42);
    let dir = new THREE.Vector3(fx, 0, fz);
    const lockP = me.lockId ? peers.get(me.lockId) : null;
    if (lockP && lockP.alive && !isFriendly(lockP)){
      const dx = lockP.x - me.x, dz = lockP.z - me.z;
      const d = Math.hypot(dx, dz);
      if (d < 1380 && (dx / d) * fx + (dz / d) * fz > 0.84 && !losBlockedByMesa(me.x, me.y, me.z, lockP.x, lockP.y, lockP.z)){
        const tLead = Math.min(0.45, d / 2350);
        const ax = lockP.x + (lockP.vx || 0) * tLead;
        const ay = lockP.y + (lockP.vy || 0) * tLead;
        const az = lockP.z + (lockP.vz || 0) * tLead;
        dir.set(ax - origin.x, ay - origin.y, az - origin.z).normalize();
      }
    }
    const spId = (me.spec && me.spec.special) ? me.spec.special.id : '';
    const specBonus = me.specT > 0
      ? (spId === 'aegis' ? 1.22 : (spId === 'ecm' || spId === 'stealth' ? 1.15 : (spId === 'overdrive' ? 1.10 : 1.0)))
      : 1.0;
    const mult = (me.overchargeT > 0 ? 1.22 : 1.0) * specBonus;
    const dmg = Math.round((me.gunDmgBase || 9) * mult);
    const bCol = me.overchargeT > 0 ? 0xE070FF : (me.specT > 0 && me.spec && me.spec.special ? me.spec.special.hex : 0xFFE9A8);
    // VIPER-V [R] Cobra Snap-Turn fires a 3-way Tri-Spread Wing Pod Barrage!
    // Boss airframes: fore + side turrets, never rearward.
    const angles = (me.specT > 0 && spId === 'cobra') ? [-0.14, 0, 0.14]
      : ((me.spec && me.spec.sideGuns) ? [-0.24, 0, 0.24] : [0]);
    for (const ang of angles){
      let dVec = dir.clone();
      if (ang !== 0){
        const ca = Math.cos(ang), sa = Math.sin(ang);
        dVec.set(dVec.x * ca - dVec.z * sa, dVec.y, dVec.x * sa + dVec.z * ca).normalize();
      }
      const vel = dVec.multiplyScalar(2350);
      spawnBullet(myId, myTeam, origin, vel, ang === 0 ? dmg : Math.round(dmg * 0.68), bCol);
      p2p.sendEvent('fire', { x: Math.round(origin.x), y: Math.round(origin.y), z: Math.round(origin.z), vx: Math.round(vel.x), vy: Math.round(vel.y), vz: Math.round(vel.z) });
    }
    sfx.gun();
  }

  /* Unified Esports-Balanced Signature [R] Special Ability for ALL 7 Vehicles! */
  function activateMySpecial(){
    if (!me.alive || !me.spec || !me.spec.special) return false;
    if (me.specT > 0 || me.specCd > 0) return false;
    const sp = me.spec.special;
    me.specT = sp.dur;
    me.specialUses++;
    spawnShieldRing(me.x, me.y, me.z, sp.hex || 0x63E0FF);
    sfx.pickup();

    const breakLocks = () => {
      let broken = 0;
      for (const m of missiles){
        if (m.targetId === myId && !m.decoy){
          m.decoy = new THREE.Vector3(me.x + (Math.random() - 0.5) * 260, 20, me.z + (Math.random() - 0.5) * 260);
          m.life = Math.min(m.life, 0.7);
          broken++;
        }
      }
      return broken;
    };

    if (sp.id === 'overdrive'){
      me.shield = Math.min(me.maxShield, me.shield + 75);
      me.rollCd = 0;
      me.rollCharges = me.rollChargesMax || 1;
      me.flares = Math.min(me.maxFlares, me.flares + 1);
      me.burn = 1.0;
    } else if (sp.id === 'blink'){
      me.phaseT = 1.0;
      me.burn = 1.0;
      breakLocks();
    } else if (sp.id === 'aegis'){
      me.shield = Math.min(me.maxShield, me.shield + 115);
    } else if (sp.id === 'ecm'){
      me.stealthT = sp.dur;
      breakLocks();
    } else if (sp.id === 'cobra'){
      me.burn = Math.min(1.0, me.burn + 0.45);
    } else if (sp.id === 'salvo'){
      me.missiles = Math.min(me.maxMissiles, me.missiles + 2);
      const tgt = me.lockId ? peers.get(me.lockId) : null;
      if (tgt && tgt.alive && !isFriendly(tgt)){
        const fx = Math.sin(me.h), fz = Math.cos(me.h), rx = Math.cos(me.h), rz = -Math.sin(me.h);
        for (const sgn of [-1, 1]){
          const pos = new THREE.Vector3(me.x + fx * 26 + rx * sgn * 16, me.y - 3, me.z + fz * 26 + rz * sgn * 16);
          const d = new THREE.Vector3(tgt.x - pos.x, tgt.y - pos.y, tgt.z - pos.z).normalize();
          spawnMissileObj(myId, myTeam, pos, d, tgt.id);
          p2p.sendEvent('missile', { x: Math.round(pos.x), y: Math.round(pos.y), z: Math.round(pos.z), dx: +d.x.toFixed(3), dy: +d.y.toFixed(3), dz: +d.z.toFixed(3), targetId: tgt.id });
        }
        sfx.rocket();
      }
    } else if (sp.id === 'stealth'){
      me.stealthT = sp.dur;
      breakLocks();
    } else if (sp.id === 'flak'){
      // HARPY VT-88: 360° Anti-Missile Flak Pulse + Close-Range Shrapnel + +55 Shield!
      me.shield = Math.min(me.maxShield, me.shield + 55);
      for (let i = missiles.length - 1; i >= 0; i--){
        const m = missiles[i];
        if (m.ownerId !== myId && Math.hypot(m.pos.x - me.x, m.pos.z - me.z) < 480){
          combat.blast(m.pos.x, m.pos.y, m.pos.z, 75);
          scene.remove(m.sprite); m.sprite.material.dispose();
          missiles.splice(i, 1);
        }
      }
      for (const p of peers.values()){
        if (!p.alive || isFriendly(p)) continue;
        if (Math.hypot(p.x - me.x, p.z - me.z) < 400){
          combat.blast(p.x, p.y, p.z, 90);
          flashHitMarker('#F4A261', true);
          if (p.isBot && isHost) damageBot(p, 72, myId, myCallsign, 'FLAK');
          else {
            addDmg(p.x, p.y + 18, p.z, '72', '#F4A261');
            p2p.sendEvent('hit', { targetId: p.id, dmg: 72, weapon: 'FLAK', attackerName: myCallsign });
          }
        }
      }
      sfx.flak();
    } else if (sp.id === 'emp'){
      // NIGHTSTAR SR-X: Wide 540u EMP Shockwave + Breaks Locks + Scramjet Surge!
      me.burn = 1.0;
      breakLocks();
      for (const p of peers.values()){
        if (!p.alive || isFriendly(p)) continue;
        if (Math.hypot(p.x - me.x, p.z - me.z) < 540){
          spawnShieldRing(p.x, p.y, p.z, 0x3CF28C);
          flashHitMarker('#3CF28C', false);
          if (p.isBot && isHost) damageBot(p, 48, myId, myCallsign, 'EMP');
          else {
            addDmg(p.x, p.y + 18, p.z, '48 EMP', '#3CF28C');
            p2p.sendEvent('hit', { targetId: p.id, dmg: 48, weapon: 'EMP', attackerName: myCallsign });
          }
        }
      }
    } else if (sp.id === 'swarm'){
      // WASP-4: 4x Curving Micro-Seeker Swarm Volley + +2 Rockets!
      me.missiles = Math.min(me.maxMissiles, me.missiles + 2);
      const targets = [...peers.values()].filter(p => p.alive && !isFriendly(p) && !p.stealth)
        .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
      const fx = Math.sin(me.h), fz = Math.cos(me.h);
      const fan = [-0.52, -0.18, 0.18, 0.52];
      for (let i = 0; i < 4; i++){
        const tgt = targets[i % Math.max(1, targets.length)] || null;
        const ang = fan[i], ca = Math.cos(ang), sa = Math.sin(ang);
        const dx = fx * ca - fz * sa, dz = fx * sa + fz * ca;
        const pos = new THREE.Vector3(me.x + dx * 28, me.y - 2, me.z + dz * 28);
        const dir = new THREE.Vector3(dx, 0, dz).normalize();
        const tid = tgt ? tgt.id : null;
        spawnMissileObj(myId, myTeam, pos, dir, tid);
        p2p.sendEvent('missile', { x: Math.round(pos.x), y: Math.round(pos.y), z: Math.round(pos.z), dx: +dir.x.toFixed(3), dy: 0, dz: +dir.z.toFixed(3), targetId: tid });
      }
      sfx.rocket();
    }

    me.msg = sp.name + ' ACTIVE! (' + sp.short + ')';
    me.msgT = 2.0;
    return true;
  }

  function fireMyMissile(){
    if (!me.alive || me.missiles <= 0 || me.mslCd > 0) return false;
    const target = me.lockId ? peers.get(me.lockId) : null;
    if (!target || !target.alive || isFriendly(target)) return false;
    me.missiles--; me.mslCd = 0.85;
    const fx = Math.sin(me.h), fz = Math.cos(me.h);
    const pos = new THREE.Vector3(me.x + fx * 26, me.y - 3, me.z + fz * 26);
    const dir = new THREE.Vector3(target.x - pos.x, target.y - pos.y, target.z - pos.z).normalize();
    spawnMissileObj(myId, myTeam, pos, dir, target.id);
    sfx.rocket();
    p2p.sendEvent('missile', { x: Math.round(pos.x), y: Math.round(pos.y), z: Math.round(pos.z), dx: +dir.x.toFixed(3), dy: +dir.y.toFixed(3), dz: +dir.z.toFixed(3), targetId: target.id });
    return true;
  }

  function popMyFlares(){
    if (!me.alive || me.flares <= 0 || me.flareCd > 0) return false;
    me.flares--; me.flareCd = 1.8;
    const pts = spawnFlareBurst(me.x, me.y, me.z, me.h);
    let dec = 0;
    for (const m of missiles){
      if (m.targetId === myId && !m.decoy && Math.hypot(m.pos.x - me.x, m.pos.z - me.z) < 1050){
        m.decoy = pts[dec % pts.length];
        m.life = Math.min(m.life, 1.2);
        dec++;
      }
    }
    sfx.flak();
    me.msg = dec > 0 ? ('FLARES! ' + dec + ' MISSILE DECOYED') : ('FLARES DEPLOYED (' + me.flares + ' LEFT)');
    me.msgT = 1.6;
    p2p.sendEvent('flare', { x: Math.round(me.x), y: Math.round(me.y), z: Math.round(me.z), h: +me.h.toFixed(3) });
    return true;
  }

  /* Arcade Kill / Streak / Medal / Nemesis evaluator when LOCAL player scores a kill */
  function celebrateMyKill(victimId, victimName, victimPrevStreak){
    me.kills++;
    me.pts += 15;
    me.streak++;
    if (me.streak > me.bestStreak) me.bestStreak = me.streak;
    if (me.multiTimer > 0) me.multiCount++;
    else me.multiCount = 1;
    me.multiTimer = 7.5;
    const vKey = victimName || 'RIVAL';
    victimCounts[vKey] = (victimCounts[vKey] || 0) + 1;

    let medalTitle = '';
    let medalSub = 'SPLASH ' + (victimName || 'RIVAL');
    let medalCol = '#7FD08B';
    let annCat = '';
    let annPrio = 1;

    // Reset Nemesis debt when we splash them!
    const wasNemesis = (victimId && victimId === nemesisId);
    const wasRevenge = (victimId && victimId === me.lastKillerId);
    if (victimId) killedByCount[victimId] = 0;
    if (wasNemesis){
      nemesisId = '';
      nemesisSlain++;
      me.pts += 25;
      medalTitle = 'NEMESIS AVENGED!';
      medalSub = victimName + ' PAYBACK +25 PTS';
      medalCol = '#FF6254';
      annCat = 'revenge'; annPrio = 2;
    } else if (!firstBloodDone){
      firstBloodDone = true;
      me.pts += 10;
      medalTitle = 'FIRST BLOOD!';
      medalSub = 'OPENING SPLASH ON ' + victimName;
      medalCol = '#FFD666';
      annCat = 'first'; annPrio = 2;
    } else if (me.multiCount >= 3){
      medalTitle = me.multiCount === 3 ? 'TRIPLE KILL!' : 'MEGA KILL!';
      medalSub = me.multiCount + ' DOWN IN RAPID FIRE';
      medalCol = '#FFD666';
      annCat = 'triple'; annPrio = 2;
    } else if (me.multiCount === 2){
      medalTitle = 'DOUBLE KILL!';
      medalSub = 'RAPID DOUBLE SPLASH';
      medalCol = '#63E0FF';
      annCat = 'double'; annPrio = 1;
    } else if ((victimPrevStreak || 0) >= 3){
      medalTitle = 'SHUTDOWN!';
      medalSub = 'ENDED ' + victimName + ' ' + victimPrevStreak + '-STREAK';
      medalCol = '#FFB347';
      annCat = 'shutdown'; annPrio = 2;
    } else if (me.streak === 3){
      medalTitle = 'KILLING SPREE!';
      medalSub = '3 CONSECUTIVE KILLS';
      medalCol = '#FFB347';
      annCat = 'spree'; annPrio = 1;
    } else if (me.streak === 5){
      medalTitle = 'ACE PILOT!';
      medalSub = '5 CONSECUTIVE KILLS';
      medalCol = '#FFD666';
      annCat = 'ace'; annPrio = 2;
    } else if (me.streak >= 7 && me.streak % 2 === 1){
      medalTitle = 'UNSTOPPABLE!';
      medalSub = me.streak + ' CONSECUTIVE KILLS';
      medalCol = '#E4B8FF';
      annCat = 'ace'; annPrio = 2;
    } else if (wasRevenge){
      me.lastKillerId = '';
      medalTitle = 'REVENGE!';
      medalSub = 'SCORE SETTLED VS ' + victimName;
      medalCol = '#63E0FF';
      annCat = 'revenge'; annPrio = 1;
    } else if (me.hp < me.maxHp * 0.25){
      medalTitle = 'CLOSE CALL!';
      medalSub = 'SURVIVED AT ' + Math.round(me.hp) + ' HULL';
      medalCol = '#FFB347';
    } else {
      me.msg = 'SPLASH ' + (victimName || 'RIVAL') + '! (' + me.kills + ' KILLS)';
      me.msgT = 1.9;
    }

    if (medalTitle){
      showMedal(medalTitle, medalSub, medalCol);
      const cleanM = medalTitle.replace(/!+$/, '');
      if (!medalsEarned.includes(cleanM)) medalsEarned.push(cleanM);
    }
    if (annCat) announcer.say(annCat, { priority: annPrio });
    updateLeaderChange();
  }

  function updateLeaderChange(){
    const st = getStandings();
    const top = st[0];
    if (!top) return;
    const scoreVal = settings.mode === 'kotc' ? top.pts : top.kills;
    const minLead = settings.mode === 'kotc' ? 30 : 2;
    if (scoreVal >= minLead && top.id !== curLeaderId){
      const prev = curLeaderId;
      curLeaderId = top.id;
      if (prev){
        addFeed('★ ' + top.callsign + ' TAKES THE LEAD!', '#FFD666');
        announcer.say('lead', { priority: 1 });
      }
    }
  }

  function applyLocalDamage(dmg, attackerId, attackerName, weapon, isTerrain){
    if (!me.alive || (!isTerrain && (me.rollT > 0 || me.spawnProtT > 0 || me.phaseT > 0))) return;
    me.outCombatT = 0;
    const spId = (me.spec && me.spec.special) ? me.spec.special.id : '';
    const dr = isTerrain ? 1.0 : ((me.specT > 0 && spId === 'aegis') ? 0.60 : (me.stealthT > 0 ? 0.58 : 1.0));
    let eff = Math.round(dmg * dr);
    if (me.shield > 0 && !isTerrain){
      const absorbed = Math.min(me.shield, eff);
      me.shield -= absorbed;
      eff -= absorbed;
      if (absorbed > 0){
        addDmg(me.x, me.y + 22, me.z, '-' + absorbed + ' SHD', '#63E0FF');
        spawnShieldRing(me.x, me.y, me.z, 0x63E0FF);
      }
    }
    if (eff > 0){
      me.hp -= eff;
      addDmg(me.x, me.y + 14, me.z, '-' + eff, isTerrain ? '#FFB347' : '#FF6254');
    }
    me.hitFlash = isTerrain ? 0.92 : 0.72;
    me.shake = Math.max(me.shake, isTerrain ? 0.75 : 0.35);
    if (isTerrain) sfx.boom(); else sfx.hit();
    if (me.hp <= 0){
      me.hp = 0;
      me.alive = false;
      me.deaths++;
      me.streak = 0;
      me.respawnT = 3.2;
      if (me.rig) me.rig.group.visible = false;
      combat.blast(me.x, me.y, me.z, isTerrain ? 225 : 190);
      sfx.boom();
      const kName = isTerrain ? 'MOUNTAIN' : (attackerName || (peers.get(attackerId)?.callsign) || 'RIVAL');
      if (!isTerrain){
        me.lastKillerId = attackerId || '';
        if (attackerId){
          killedByCount[attackerId] = (killedByCount[attackerId] || 0) + 1;
          if (killedByCount[attackerId] >= 2 && nemesisId !== attackerId){
            nemesisId = attackerId;
            showMedal('NEMESIS: ' + kName, 'DOWNED YOU ' + killedByCount[attackerId] + 'X — HUNT THEM DOWN!', '#FF483E');
            announcer.say('nemesis', { priority: 2 });
          }
        }
      }
      me.msg = isTerrain ? 'CRASHED INTO MOUNTAIN! · RESPAWNING...' : ('SHOT DOWN BY ' + kName + ' · RESPAWNING...');
      me.msgT = 3.0;
      if (!isTerrain){
        const killerPeer = peers.get(attackerId);
        if (killerPeer){ killerPeer.kills++; killerPeer.pts += 15; killerPeer.streak = (killerPeer.streak || 0) + 1; }
        if (!firstBloodDone) firstBloodDone = true;
      }
      addFeed((isTerrain ? 'TERRAIN [MOUNTAIN] ' : (kName + ' [' + (weapon || 'GUN') + '] ')) + myCallsign, isTerrain ? '#FFB347' : '#FF7870');
      p2p.sendEvent('kill', { victimId: myId, victimName: myCallsign, killerId: isTerrain ? 'terrain' : attackerId, killerName: kName, weapon: isTerrain ? 'MOUNTAIN' : (weapon || 'GUN') });
      updateLeaderChange();
      checkMatchWin();
    }
  }

  function damageBot(bot, dmg, attackerId, attackerName, weapon){
    if (!bot || !bot.alive) return;
    bot.outCombatT = 0;
    let eff = Math.round(dmg);
    if (weapon !== 'MOUNTAIN' && (bot.shield || 0) > 0){
      const absorbed = Math.min(bot.shield, eff);
      bot.shield -= absorbed;
      eff -= absorbed;
      if (absorbed > 0){
        addDmg(bot.x, bot.y + 22, bot.z, String(absorbed) + ' SHD', '#63E0FF');
        spawnShieldRing(bot.x, bot.y, bot.z, 0x63E0FF);
      }
    }
    if (eff > 0){
      bot.hp -= eff;
      addDmg(bot.x, bot.y + 16, bot.z, String(eff), '#FFE08A');
    }
    if (bot.hp <= 0){
      const prevStreak = bot.streak || 0;
      bot.hp = 0; bot.shield = 0; bot.alive = false; bot.deaths++; bot.streak = 0; bot.respawnT = 4.0;
      if (bot.rig) bot.rig.group.visible = false;
      combat.blast(bot.x, bot.y, bot.z, 185);
      sfx.boom();
      if (attackerId === myId){
        celebrateMyKill(bot.id, bot.callsign, prevStreak);
      } else {
        const kp = peers.get(attackerId);
        if (kp){ kp.kills++; kp.pts += 15; kp.streak = (kp.streak || 0) + 1; }
        if (!firstBloodDone) firstBloodDone = true;
        updateLeaderChange();
      }
      const kName = attackerName || (attackerId === myId ? myCallsign : (peers.get(attackerId)?.callsign || 'PILOT'));
      addFeed(kName + ' [' + (weapon || 'GUN') + '] ' + bot.callsign, attackerId === myId ? '#7FD08B' : '#FFE08A');
      if (isHost) p2p.sendEvent('kill', { victimId: bot.id, victimName: bot.callsign, victimStreak: prevStreak, killerId: attackerId, killerName: kName, weapon: weapon || 'GUN' });
      checkMatchWin();
    }
  }

  function getTeamScore(team){
    let total = (myTeam === team) ? (settings.mode === 'kotc' ? me.pts : me.kills) : 0;
    for (const p of peers.values()){
      if (p.team === team) total += (settings.mode === 'kotc' ? p.pts : p.kills);
    }
    return total;
  }

  function getStandings(){
    const list = [{ id: myId, callsign: myCallsign, team: myTeam, plane: myPlaneId, kills: me.kills, deaths: me.deaths, pts: me.pts, streak: me.streak, isMe: true, isBot: false }];
    for (const p of peers.values()){
      list.push({ id: p.id, callsign: p.callsign, team: p.team, plane: p.planeId, kills: p.kills, deaths: p.deaths, pts: p.pts, streak: p.streak || 0, isMe: false, isBot: p.isBot });
    }
    list.sort((a, b) => (settings.mode === 'kotc' ? (b.pts - a.pts) : (b.kills - a.kills)) || (a.deaths - b.deaths));
    return list;
  }

  function finishMatch(reason){
    if (matchOver) return;
    matchOver = true;
    const standings = getStandings();
    const top = standings[0];
    let won = false;
    if (settings.mode === 'tdm'){
      won = getTeamScore(myTeam) >= getTeamScore(myTeam === 'blue' ? 'red' : 'blue');
    } else {
      won = top && top.id === myId;
    }
    announcer.say('win', { priority: 3 });
    const ptsEarned = me.kills * 80 + (won ? 250 : 0) + 100;
    if (isHost) p2p.sendEvent('matchEnd', { reason });
    p2p.endMatchLobby();
    stop();
    if (onMatchEnd){
      let topVictim = null, topVictimKills = 0;
      for (const k in victimCounts){
        if (victimCounts[k] > topVictimKills){ topVictimKills = victimCounts[k]; topVictim = k; }
      }
      onMatchEnd({
        mode: settings.mode,
        map: curMap.id,
        mapName: curMap.name,
        won,
        reason,
        kills: me.kills,
        deaths: me.deaths,
        pts: me.pts,
        bestStreak: me.bestStreak,
        pointsEarned: ptsEarned,
        standings,
        planeId: myPlaneId,
        plane: me.spec ? me.spec.name : 'KESTREL PX-01',
        specialName: (me.spec && me.spec.special) ? me.spec.special.name : 'OVERDRIVE CORE',
        topVictim,
        topVictimKills,
        nemesisSlain,
        specialUses: me.specialUses,
        medals: medalsEarned.slice(0, 4)
      });
    }
  }

  function checkMatchWin(){
    if (matchOver) return;
    if (settings.mode === 'tdm'){
      const lim = Math.max(12, (settings.killLimit || 10) + 5);
      if (getTeamScore('blue') >= lim || getTeamScore('red') >= lim) finishMatch('KILL LIMIT');
    } else if (settings.mode === 'kotc'){
      if (me.pts >= 200 || [...peers.values()].some(p => p.pts >= 200)) finishMatch('CANYON CAPTURED');
    } else {
      const lim = settings.killLimit || 10;
      if (me.kills >= lim || [...peers.values()].some(p => p.kills >= lim)) finishMatch('KILL LIMIT');
    }
  }

  /* Smart Wingman & Air Combat Maneuvering (ACM) AI:
     - EVADE: Detects inbound missiles, pops real countermeasure flares & breaks 90° beam/notch!
     - RECOVER: Below 38% hull breaks off dogfight to harvest Repair/Shield pickups & regen shield.
     - PEEL (Wingman): Detects enemies threatening player's six & intercepts immediately.
     - FLANK (Wingman): Brackets player's locked target from ±42° pincer vectors.
     - ESCORT (Wingman): Holds crisp left/right echelon formation off player's wings between fights.
     - ENGAGE / BNZ: Predictive lead intercept, boom-and-zoom altitude energy, & 520u cliff avoidance. */
  function updateBots(dt){
    if (!isHost) return;
    const nowT = performance.now() * 0.001;
    const meFx = Math.sin(me.h), meFz = Math.cos(me.h);
    const meRx = Math.cos(me.h), meRz = -Math.sin(me.h);

    // Pre-scan threats on player's six so friendly wingmen can coordinate PEEL defense!
    let playerTailThreat = null, bestTailScore = 0;
    if (settings.mode === 'tdm' && me.alive){
      for (const o of peers.values()){
        if (!o.alive || o.stealth || o.team === myTeam) continue;
        const dx = me.x - o.x, dz = me.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d > 1450 || d < 1) continue;
        const oFx = Math.sin(o.h), oFz = Math.cos(o.h);
        const aimAtMe = (dx / d) * oFx + (dz / d) * oFz;
        const behindMe = -(dx / d) * meFx - (dz / d) * meFz; // >0 means behind player's 6
        const threatScore = (aimAtMe > 0.55 ? 2.0 : 0.6) + (behindMe > 0.15 ? 1.5 : 0) + (1 - d / 1450);
        if (aimAtMe > 0.45 && threatScore > bestTailScore){
          bestTailScore = threatScore;
          playerTailThreat = o;
        }
      }
    }
    const playerLockedPeer = (settings.mode === 'tdm' && me.alive && me.lockId) ? peers.get(me.lockId) : null;

    for (const b of peers.values()){
      if (!b.isBot) continue;
      if (!b.alive){
        b.respawnT -= dt;
        if (b.respawnT <= 0){
          const sp = pickSafeSpawn(b.team);
          b.x = sp.x; b.z = sp.z; b.y = ALT[1]; b.h = sp.h;
          b.hp = b.maxHp; b.shield = b.maxShield || 115; b.outCombatT = 0;
          b.flares = b.maxFlares || 4; b.flareCd = 0; b.evadeT = 0;
          b.alive = true; b.streak = 0; b.tactic = 'engage';
          if (b.rig) b.rig.group.visible = true;
        }
        continue;
      }

      // Out-of-combat shield regen (+14/s after 6s safe) & flare cooldown
      b.outCombatT = (b.outCombatT || 0) + dt;
      b.flareCd = Math.max(0, (b.flareCd || 0) - dt);
      b.evadeT = Math.max(0, (b.evadeT || 0) - dt);
      if (b.outCombatT >= 6.0 && (b.shield || 0) < (b.maxShield || 115)){
        b.shield = Math.min(b.maxShield || 115, (b.shield || 0) + 14 * dt);
      }

      const isWingman = (settings.mode === 'tdm' && b.team === myTeam);
      let tactic = 'engage';
      let wantSpd = 385;
      let wantAlt = ALT[1];
      let goalX = null, goalZ = null;
      let tgt = null, bestD = 1e9;

      // 1. Scan nearest valid hostile
      if (me.alive && !isWingman && !me.stealthT){
        const d = Math.hypot(me.x - b.x, me.z - b.z);
        if (d < bestD){ bestD = d; tgt = { id: myId, x: me.x, y: me.y, z: me.z, vx: meFx * me.spd, vz: meFz * me.spd, team: myTeam }; }
      }
      for (const o of peers.values()){
        if (o === b || !o.alive || o.stealth) continue;
        if (settings.mode === 'tdm' && o.team === b.team) continue;
        const d = Math.hypot(o.x - b.x, o.z - b.z);
        if (d < bestD){ bestD = d; tgt = o; }
      }

      // 2. EVADE: Inbound missile defense (real flares + 90° defensive notch turn!)
      let inboundMsl = null, mBestD = 920;
      for (const m of missiles){
        if (m.targetId !== b.id || m.decoy) continue;
        const md = Math.hypot(m.pos.x - b.x, m.pos.z - b.z);
        if (md < mBestD){ mBestD = md; inboundMsl = m; }
      }
      if (inboundMsl){
        tactic = 'evade';
        wantSpd = 495;
        if ((b.flares || 0) > 0 && b.flareCd <= 0 && mBestD < 680){
          b.flares--; b.flareCd = 3.2; b.evadeT = 1.6;
          const pts = spawnFlareBurst(b.x, b.y, b.z, b.h);
          for (const m of missiles){
            if (m.targetId === b.id && !m.decoy && Math.hypot(m.pos.x - b.x, m.pos.z - b.z) < 880){
              m.decoy = pts[0];
              m.life = Math.min(m.life, 1.1);
            }
          }
          p2p.sendEvent('flare', { x: Math.round(b.x), y: Math.round(b.y), z: Math.round(b.z), h: +b.h.toFixed(3) });
        }
        // Perpendicular break turn away from missile vector
        const mAng = Math.atan2(inboundMsl.pos.x - b.x, inboundMsl.pos.z - b.z);
        const breakAng = mAng + (b.evadeSign || 1) * (Math.PI * 0.55);
        goalX = b.x + Math.sin(breakAng) * 650;
        goalZ = b.z + Math.cos(breakAng) * 650;
        wantAlt = b.y > ALT[1] ? ALT[0] : ALT[2];
      } else if (b.evadeT > 0){
        tactic = 'evade';
        wantSpd = 475;
        const brk = b.h + (b.evadeSign || 1) * 0.7;
        goalX = b.x + Math.sin(brk) * 500;
        goalZ = b.z + Math.cos(brk) * 500;
      }

      // 3. RECOVER: Tactical disengage to Repair/Shield pickup when low HP & shield down
      if (goalX === null && b.hp < b.maxHp * 0.38 && (b.shield || 0) < 20){
        let bestPk = null, bestPkD = 1e9;
        for (const pk of pickups){
          if (!pk.alive || (pk.kind !== 'repair' && pk.kind !== 'shield')) continue;
          const pd = Math.hypot(pk.x - b.x, pk.z - b.z);
          if (pd < bestPkD){ bestPkD = pd; bestPk = pk; }
        }
        if (bestPk){
          tactic = 'recover';
          wantSpd = 470;
          goalX = bestPk.x; goalZ = bestPk.z;
          wantAlt = ALT[1];
        }
      }

      // 4. WINGMAN COORDINATION (PEEL / FLANK / ESCORT) for friendly TDM bots!
      if (goalX === null && isWingman && me.alive){
        if (playerTailThreat && Math.hypot(playerTailThreat.x - b.x, playerTailThreat.z - b.z) < 2600){
          tactic = 'peel';
          tgt = playerTailThreat;
          bestD = Math.hypot(tgt.x - b.x, tgt.z - b.z);
          wantSpd = 470;
          const tLead = Math.min(0.55, bestD / 2100);
          goalX = tgt.x + (tgt.vx || 0) * tLead;
          goalZ = tgt.z + (tgt.vz || 0) * tLead;
          wantAlt = tgt.y;
        } else if (playerLockedPeer && playerLockedPeer.alive && !playerLockedPeer.stealth && Math.hypot(playerLockedPeer.x - b.x, playerLockedPeer.z - b.z) < 3200){
          // Bracket / Pincer flank player's locked target from ±42° off-axis!
          tactic = 'flank';
          tgt = playerLockedPeer;
          bestD = Math.hypot(tgt.x - b.x, tgt.z - b.z);
          wantSpd = 435;
          const side = ((b.wingSlot || 0) % 2 === 0 ? 1 : -1);
          const toT = Math.atan2(tgt.x - b.x, tgt.z - b.z);
          const offsetAng = bestD > 750 ? (toT + side * 0.58) : toT;
          const leadT = Math.min(0.45, bestD / 2100);
          goalX = bestD > 750 ? (b.x + Math.sin(offsetAng) * 700) : (tgt.x + (tgt.vx || 0) * leadT);
          goalZ = bestD > 750 ? (b.z + Math.cos(offsetAng) * 700) : (tgt.z + (tgt.vz || 0) * leadT);
          wantAlt = bestD > 1100 ? ALT[2] : tgt.y;
        } else {
          const distToMe = Math.hypot(me.x - b.x, me.z - b.z);
          const nearEnemyToMe = tgt ? Math.hypot(tgt.x - me.x, tgt.z - me.z) : 1e9;
          if (!tgt || (nearEnemyToMe > 1850 && distToMe < 3600) || distToMe > 2400){
            // Crisp Echelon Wingman Formation off left/right wings!
            tactic = 'escort';
            const slot = b.wingSlot || 0;
            const side = (slot % 2 === 0 ? -1 : 1);
            const rank = Math.floor(slot / 2) + 1;
            const lat = side * (112 * rank);
            const aft = -(38 * rank);
            goalX = me.x + meRx * lat + meFx * aft + meFx * 120;
            goalZ = me.z + meRz * lat + meFz * aft + meFz * 120;
            const fDist = Math.hypot(goalX - b.x, goalZ - b.z);
            wantSpd = fDist > 420 ? 505 : Math.max(260, Math.min(480, me.spd + (fDist - 120) * 0.4));
            wantAlt = me.y + (rank - 1) * 14;
          }
        }
      }

      // 5. Standard ACM ENGAGE / BOOM-AND-ZOOM (predictive lead + energy altitude + merge jink!)
      if (goalX === null){
        if (settings.mode === 'kotc' && (!tgt || bestD > 1650)){
          tactic = 'kotc';
          goalX = 0; goalZ = 0;
          wantSpd = 420; wantAlt = ALT[1];
        } else if (tgt){
          tactic = bestD > 1450 ? 'bnz' : 'engage';
          const tLead = Math.min(0.55, bestD / 2100);
          let ax = tgt.x + (tgt.vx || 0) * tLead;
          let az = tgt.z + (tgt.vz || 0) * tLead;
          // Anti-jousting weave when closing head-on inside 480u
          if (bestD < 480){
            const jink = Math.sin(nowT * 2.1 + (b.jinkPhase || 0)) * 220;
            const perpX = Math.cos(b.h), perpZ = -Math.sin(b.h);
            ax += perpX * jink; az += perpZ * jink;
          }
          goalX = ax; goalZ = az;
          wantSpd = bestD > 1300 ? 455 : (bestD < 420 ? 335 : 395);
          wantAlt = bestD > 1450 ? ALT[2] : (tgt.y != null ? tgt.y : ALT[1]);
        } else {
          goalX = 0; goalZ = 0;
        }
      }
      b.tactic = tactic;

      // Proactive 520u 3D Terrain & Skyscraper Lookahead Avoidance (tangential steer + climb!)
      const bFx = Math.sin(b.h), bFz = Math.cos(b.h);
      const lookX = b.x + bFx * 340, lookZ = b.z + bFz * 340;
      for (const m of MESAS){
        const rM = mountainRadiusAt(m, b.y);
        if (rM <= 0) continue;
        const dmNow = Math.hypot(b.x - m[0], b.z - m[1]);
        const dmLook = Math.hypot(lookX - m[0], lookZ - m[1]);
        if (dmNow < rM + 260 || dmLook < rM + 190){
          const awayX = b.x - m[0], awayZ = b.z - m[1];
          const al = Math.hypot(awayX, awayZ) || 1;
          const nx = awayX / al, nz = awayZ / al;
          // Tangential deflection keeps bots curving gracefully around cliffs/islands
          const tangSign = ((b.wingSlot || 0) % 2 === 0 ? 1 : -1);
          goalX = b.x + (nx * 0.72 - nz * tangSign * 0.68) * 520;
          goalZ = b.z + (nz * 0.72 + nx * tangSign * 0.68) * 520;
          if (m[3] < 210) wantAlt = Math.max(wantAlt, ALT[2]);
          break;
        }
      }

      const wantH = Math.atan2(goalX - b.x, goalZ - b.z);
      let diff = (wantH - b.h) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = (tactic === 'evade' || tactic === 'peel') ? 1.85 : 1.58;
      const stepH = Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
      b.h += stepH;
      b.bank = THREE.MathUtils.lerp(b.bank, -Math.sign(stepH) * Math.min(0.75, Math.abs(diff) * 1.4), dt * 5.5);
      b.spd = THREE.MathUtils.lerp(b.spd || 375, wantSpd, dt * 3.5);
      b.vx = Math.sin(b.h) * b.spd;
      b.vz = Math.cos(b.h) * b.spd;
      b.vy = (wantAlt - b.y) * 1.4;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.y = THREE.MathUtils.lerp(b.y, wantAlt, dt * 2.0);

      // Bots can harvest live Repair/Shield pickups when flying through them!
      for (let pi = 0; pi < pickups.length; pi++){
        const pk = pickups[pi];
        if (!pk.alive) continue;
        if (Math.hypot(pk.x - b.x, pk.z - b.z) < 88){
          pk.alive = false; pk.icon.visible = false; pk.beam.visible = false; pk.pad.material.opacity = 0.2;
          pk.respawnAt = curMap.pickupRespawn || 28;
          spawnShieldRing(pk.x, b.y, pk.z, pk.col);
          p2p.sendEvent('pickup', { idx: pi });
          if (pk.kind === 'repair'){ b.hp = Math.min(b.maxHp, b.hp + 150); b.shield = Math.min(b.maxShield || 115, (b.shield || 0) + 50); }
          else if (pk.kind === 'shield'){ b.shield = Math.min(b.maxShield || 115, (b.shield || 0) + 110); }
          else if (pk.kind === 'flare'){ b.flares = Math.min(b.maxFlares || 4, (b.flares || 0) + 2); }
          break;
        }
      }

      // Check solid mountain crash for AI bots!
      for (const m of MESAS){
        const rM = mountainRadiusAt(m, b.y);
        if (rM <= 0) continue;
        const dx = b.x - m[0], dz = b.z - m[1], dm = Math.hypot(dx, dz);
        if (dm < rM + 18 && dm > 0.1){
          b.x = m[0] + (dx / dm) * (rM + 26);
          b.z = m[1] + (dz / dm) * (rM + 26);
          combat.blast(b.x, b.y, b.z, 95);
          damageBot(b, 95, 'terrain', 'MOUNTAIN', 'MOUNTAIN');
          break;
        }
      }
      if (!b.alive) continue;
      const r = Math.hypot(b.x, b.z);
      if (r > ARENA_R - 260){ b.h = angLerp(b.h, Math.atan2(-b.x, -b.z), dt * 3.8); }
      b.tx = b.x; b.ty = b.y; b.tz = b.z; b.th = b.h; b.tb = b.bank;

      // Bot weapons with predictive lead & true 3D mountain LOS cover!
      b.gunCd -= dt; b.mslCd -= dt;
      if (tgt && tactic !== 'evade' && tactic !== 'recover' && tactic !== 'escort'){
        const clearLOS = !losBlockedByMesa(b.x, b.y, b.z, tgt.x, tgt.y, tgt.z);
        const aimAng = Math.atan2(tgt.x - b.x, tgt.z - b.z);
        let aimDiff = (aimAng - b.h) % (Math.PI * 2);
        if (aimDiff > Math.PI) aimDiff -= Math.PI * 2;
        if (aimDiff < -Math.PI) aimDiff += Math.PI * 2;
        if (clearLOS && bestD < 940 && Math.abs(aimDiff) < 0.30 && b.gunCd <= 0){
          b.gunCd = 0.34;
          const tLead = Math.min(0.45, bestD / 2150);
          const lx = tgt.x + (tgt.vx || 0) * tLead;
          const lz = tgt.z + (tgt.vz || 0) * tLead;
          const dir = new THREE.Vector3(lx - b.x, (tgt.y || ALT[1]) - b.y, lz - b.z).normalize();
          const origin = new THREE.Vector3(b.x + dir.x * 38, b.y, b.z + dir.z * 38);
          const bCol = isWingman ? 0x63E0FF : 0xFF7870;
          const bAngles = (b.spec && b.spec.sideGuns) ? [-0.24, 0, 0.24] : [0];
          for (const bang of bAngles){
            let bVec = dir.clone();
            if (bang !== 0){ const ca = Math.cos(bang), sa = Math.sin(bang); bVec.set(bVec.x * ca - bVec.z * sa, bVec.y, bVec.x * sa + bVec.z * ca).normalize(); }
            const vel = bVec.multiplyScalar(2150);
            spawnBullet(b.id, b.team, origin, vel, 10, bCol);
            p2p.sendEvent('fire', { from: b.id, x: Math.round(origin.x), y: Math.round(origin.y), z: Math.round(origin.z), vx: Math.round(vel.x), vy: Math.round(vel.y), vz: Math.round(vel.z) });
          }
        }
        if (clearLOS && bestD < 1550 && bestD > 360 && Math.abs(aimDiff) < 0.42 && b.mslCd <= 0){
          b.mslCd = 11 + Math.random() * 5;
          const dir = new THREE.Vector3(tgt.x - b.x, (tgt.y || ALT[1]) - b.y, tgt.z - b.z).normalize();
          const pos = new THREE.Vector3(b.x + dir.x * 26, b.y, b.z + dir.z * 26);
          spawnMissileObj(b.id, b.team, pos, dir, tgt.id);
          p2p.sendEvent('missile', { from: b.id, x: Math.round(pos.x), y: Math.round(pos.y), z: Math.round(pos.z), dx: +dir.x.toFixed(3), dy: +dir.y.toFixed(3), dz: +dir.z.toFixed(3), targetId: tgt.id });
        }
      }
    }
  }

  function updateProjectiles(dt){
    for (let i = bullets.length - 1; i >= 0; i--){
      const b = bullets[i];
      b.life -= dt;
      const px0 = b.px, py0 = b.py, pz0 = b.pz;
      b.px += b.vx * dt; b.py += b.vy * dt; b.pz += b.vz * dt;
      let hit = false;
      // Swept-segment solid mountain check: bullets NEVER pass through canyon mountains!
      const mHit = segmentHitsMountain(px0, py0, pz0, b.px, b.py, b.pz, 4);
      if (mHit){
        hit = true;
        combat.puff(mHit.x, mHit.y, mHit.z, 14, 0.55);
      }
      const isBotBullet = typeof b.ownerId === 'string' && b.ownerId.startsWith('bot_');
      if (!hit && isBotBullet && me.alive && !(settings.mode === 'tdm' && b.ownerTeam === myTeam)){
        if (Math.hypot(b.px - me.x, b.py - me.y, b.pz - me.z) < 36){
          applyLocalDamage(b.dmg, b.ownerId, peers.get(b.ownerId)?.callsign, 'GUN');
          hit = true;
        }
      }
      if (!hit && b.ownerId === myId){
        for (const p of peers.values()){
          if (!p.alive || isFriendly(p)) continue;
          if (Math.hypot(b.px - p.x, b.py - p.y, b.pz - p.z) < 42){
            sfx.hit();
            combat.puff(b.px, b.py, b.pz, 10, 0.35);
            const killedNow = p.isBot && isHost && (p.hp - b.dmg <= 0);
            flashHitMarker(killedNow ? '#FF483E' : ((p.shield || 0) > 0 ? '#63E0FF' : '#FFE08A'), killedNow);
            if ((p.shield || 0) > 0) spawnShieldRing(p.x, p.y, p.z, 0x63E0FF);
            if (p.isBot && isHost){
              damageBot(p, b.dmg, myId, myCallsign, 'GUN');
            } else {
              addDmg(p.x, p.y + 16, p.z, String(b.dmg), '#FFE08A');
              p2p.sendEvent('hit', { targetId: p.id, dmg: b.dmg, weapon: 'GUN', attackerName: myCallsign });
            }
            hit = true;
            break;
          }
        }
      }
      if (!hit && isHost && isBotBullet){
        for (const p of peers.values()){
          if (!p.isBot || !p.alive || p.id === b.ownerId) continue;
          if (settings.mode === 'tdm' && p.team === b.ownerTeam) continue;
          if (Math.hypot(b.px - p.x, b.py - p.y, b.pz - p.z) < 40){
            damageBot(p, b.dmg, b.ownerId, peers.get(b.ownerId)?.callsign, 'GUN');
            hit = true;
            break;
          }
        }
      }
      if (hit || b.life <= 0){
        bullets.splice(i, 1);
      }
    }
    // Single-draw-call pooled bullet LineSegments buffer upload (zero GC!)
    if (bulletGeo && bulletPosArr){
      const n = Math.min(bullets.length, MAX_BULLETS);
      for (let i = 0; i < n; i++){
        const b = bullets[i], o = i * 6;
        bulletPosArr[o]     = b.px;
        bulletPosArr[o + 1] = b.py;
        bulletPosArr[o + 2] = b.pz;
        bulletPosArr[o + 3] = b.px - b.vx * 0.032;
        bulletPosArr[o + 4] = b.py - b.vy * 0.032;
        bulletPosArr[o + 5] = b.pz - b.vz * 0.032;
        bulletColArr[o] = b.r; bulletColArr[o + 1] = b.g; bulletColArr[o + 2] = b.b;
        bulletColArr[o + 3] = b.r * 0.35; bulletColArr[o + 4] = b.g * 0.35; bulletColArr[o + 5] = b.b * 0.35;
      }
      bulletGeo.setDrawRange(0, n * 2);
      bulletGeo.attributes.position.needsUpdate = true;
      bulletGeo.attributes.color.needsUpdate = true;
    }

    // Homing missiles (can be broken by weaving behind canyon mesas OR Boost Gates OR Flares!)
    for (let i = missiles.length - 1; i >= 0; i--){
      const m = missiles[i];
      m.life -= dt;
      let tx = null, ty = null, tz = null;
      if (m.decoy){ tx = m.decoy.x; ty = m.decoy.y; tz = m.decoy.z; }
      else if (m.targetId === myId && me.alive){ tx = me.x; ty = me.y; tz = me.z; }
      else {
        const tp = peers.get(m.targetId);
        if (tp && tp.alive){ tx = tp.x; ty = tp.y; tz = tp.z; }
      }
      if (tx != null){
        const dx = tx - m.pos.x, dy = ty - m.pos.y, dz = tz - m.pos.z;
        const dist = Math.hypot(dx, dy, dz);
        // Keep cruise speed. A plain lerp toward a new heading shortens the
        // vector, and a zero offset normalizes to (0,0,0), so the round parks
        // and its smoke trail refreshes in one spot until life runs out.
        if (dist > 1){
          const inv = 650 / dist;
          const want = new THREE.Vector3(dx * inv, dy * inv, dz * inv);
          m.vel.lerp(want, Math.min(1, dt * (m.decoy ? 4.5 : 2.35)));
          const sp = m.vel.length();
          if (sp > 1) m.vel.multiplyScalar(650 / sp);
        }
      }
      const mx0 = m.pos.x, my0 = m.pos.y, mz0 = m.pos.z;
      m.pos.addScaledVector(m.vel, dt);
      m.sprite.position.copy(m.pos);

      let boom = m.life <= 0;
      if (!boom && m.pos.y <= 3.2){
        boom = true;
        m.pos.y = 5;
        m.sprite.position.y = 5;
      }
      // Swept-segment solid mountain interception!
      if (!boom){
        const mHit = segmentHitsMountain(mx0, my0, mz0, m.pos.x, m.pos.y, m.pos.z, 8);
        if (mHit){
          boom = true;
          m.pos.set(mHit.x, Math.max(5, mHit.y), mHit.z);
          if (m.targetId === myId && !m.decoy){
            me.msg = 'MISSILE EXPLODED ON MOUNTAIN WALL!'; me.msgT = 1.7;
          }
        }
      }
      if (!boom){
        const hull = missileIslandHull(m.pos.x, m.pos.y, m.pos.z);
        if (hull){
          boom = true;
          m.pos.set(hull.x, hull.y, hull.z);
        }
      }
      const isBotMsl = typeof m.ownerId === 'string' && m.ownerId.startsWith('bot_');
      if (!boom && m.decoy && Math.hypot(m.pos.x - tx, m.pos.y - ty, m.pos.z - tz) < 36) boom = true;
      if (!boom && !m.decoy && m.targetId === myId && me.alive && Math.hypot(m.pos.x - me.x, m.pos.y - me.y, m.pos.z - me.z) < 42){
        if (isBotMsl) applyLocalDamage(68, m.ownerId, peers.get(m.ownerId)?.callsign, 'MSL');
        boom = true;
      }
      if (!boom && !m.decoy && m.ownerId === myId && m.targetId !== myId){
        const tp = peers.get(m.targetId);
        if (tp && tp.alive && Math.hypot(m.pos.x - tp.x, m.pos.y - tp.y, m.pos.z - tp.z) < 46){
          sfx.hit();
          const mDmg = me.missileDmg || 78;
          const killedNow = tp.isBot && isHost && ((tp.hp + (tp.shield || 0)) - mDmg <= 0);
          flashHitMarker(killedNow ? '#FF483E' : '#FFD666', true);
          if (tp.isBot && isHost) damageBot(tp, mDmg, myId, myCallsign, 'MSL');
          else {
            addDmg(tp.x, tp.y + 18, tp.z, String(mDmg), '#FFD666');
            p2p.sendEvent('hit', { targetId: tp.id, dmg: mDmg, weapon: 'MSL', attackerName: myCallsign });
          }
          boom = true;
        }
      }
      // Bot-vs-Bot missile hits (so smart wingmen actually score missile splashes!)
      if (!boom && !m.decoy && isHost && isBotMsl && m.targetId !== myId){
        const tp = peers.get(m.targetId);
        if (tp && tp.isBot && tp.alive && Math.hypot(m.pos.x - tp.x, m.pos.y - tp.y, m.pos.z - tp.z) < 46){
          damageBot(tp, 68, m.ownerId, peers.get(m.ownerId)?.callsign, 'MSL');
          boom = true;
        }
      }
      // Arrived on the aim point without an owner damage branch (a remote replica,
      // or a seeker that reached a flare/jet between the tighter fuses).
      if (!boom && tx != null && Math.hypot(m.pos.x - tx, m.pos.y - ty, m.pos.z - tz) < 42) boom = true;
      if (!boom && m.vel.lengthSq() < 6400) boom = true;
      if (!boom && Math.random() < 0.65) combat.puff(m.pos.x, m.pos.y, m.pos.z, 12, 0.5);
      if (boom){
        combat.blast(m.pos.x, Math.max(5, m.pos.y), m.pos.z, 88);
        scene.remove(m.sprite); m.sprite.material.dispose();
        missiles.splice(i, 1);
      }
    }

    // Flares
    for (let i = flares.length - 1; i >= 0; i--){
      const f = flares[i];
      f.life -= dt;
      /* horizontal drag only; gravity pulls the flare down like a real countermeasure */
      f.vel.x *= Math.max(0, 1 - dt * 1.7);
      f.vel.z *= Math.max(0, 1 - dt * 1.7);
      f.vel.y = Math.max(-85, f.vel.y - 60 * dt);
      f.pos.addScaledVector(f.vel, dt);
      if (f.pos.y < 2.5) f.pos.y = 2.5;
      f.sprite.position.copy(f.pos);
      if (Math.random() < 0.4) combat.puff(f.pos.x, f.pos.y, f.pos.z, 8, 0.4);
      if (f.life <= 0){
        scene.remove(f.sprite); f.sprite.material.dispose();
        flares.splice(i, 1);
      }
    }
  }

  function updateLock(){
    const fx = Math.sin(me.h), fz = Math.cos(me.h);
    let best = null, bestD = 1e9;
    for (const p of peers.values()){
      if (!p.alive || isFriendly(p) || p.stealth) continue;
      const dx = p.x - me.x, dz = p.z - me.z;
      const d = Math.hypot(dx, dz);
      if (d > 1850 || d < 50) continue;
      const dot = (dx / d) * fx + (dz / d) * fz;
      if (dot < 0.55) continue;
      if (losBlockedByMesa(me.x, me.y, me.z, p.x, p.y, p.z)) continue; // solid mountain breaks radar lock!
      if (d < bestD){ bestD = d; best = p; }
    }
    const prev = me.lockId;
    me.lockId = best ? best.id : null;
    if (me.lockId && me.lockId !== prev) sfx.lock();
  }

  /* Human vs AI wave survival: escalating enemy waves (boss airframes join at waves 3 & 6). */
  function updateWaves(dt){
    if (!waveMode || !isHost) return;
    const enemyTeam = myTeam === 'blue' ? 'red' : 'blue';
    const aliveEnemies = [...peers.values()].filter(p => p.isBot && p.alive && p.team === enemyTeam).length;
    if (waveT > 0) waveT -= dt;
    if (waveT <= 0 && aliveEnemies === 0){
      waveIdx++;
      const n = Math.min(9, 1 + waveIdx);
      const pool = ['kestrel', 'falcon', 'viper', 'spectre', 'valkyrie', 'warthog', 'harpy', 'nightstar'];
      const ang0 = Math.random() * Math.PI * 2;
      for (let i = 0; i < n; i++){
        let plane = pool[(waveIdx + i) % pool.length];
        if (waveIdx >= 3 && i === 0) plane = 'gunship';
        if (waveIdx >= 6 && i === 1) plane = 'overlord';
        const a = ang0 + (i / Math.max(1, n)) * Math.PI * 2;
        const sx = me.x + Math.cos(a) * (ARENA_R * 0.72);
        const sz = me.z + Math.sin(a) * (ARENA_R * 0.72);
        ensurePeer({ id: 'wave_' + waveIdx + '_' + i, callsign: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length], plane, team: enemyTeam, isBot: true, wingSlot: i, x: sx, y: ALT[1], z: sz, h: Math.atan2(me.x - sx, me.z - sz) });
      }
      me.msg = 'WAVE ' + waveIdx + ' — ' + n + ' BANDITS INBOUND'; me.msgT = 2.6;
      sfx.lock();
      waveT = 26;
    }
  }

  function update(dt){
    if (matchOver) return;
    updateWaves(dt);
    matchTime = Math.max(0, matchTime - dt);
    if (!finalMinCalled && matchTime <= 60 && matchTime > 10){
      finalMinCalled = true;
      showMedal('FINAL MINUTE!', '60 SECONDS REMAINING — PUSH IT!', '#FFB347');
      announcer.say('final', { priority: 2 });
    }
    if (matchTime <= 0){ finishMatch('TIME UP'); return; }

    if (beaconRing) beaconRing.rotation.z += dt * 0.45;
    if (me.multiTimer > 0){ me.multiTimer = Math.max(0, me.multiTimer - dt); if (me.multiTimer === 0) me.multiCount = 0; }
    if (me.medal){ me.medal.life -= dt; if (me.medal.life <= 0) me.medal = null; }

    // Local pilot movement
    const pad = pollPvpPad();
    if (me.alive){
      me.spawnProtT = Math.max(0, me.spawnProtT - dt);
      me.slipstreamT = Math.max(0, me.slipstreamT - dt);
      me.outCombatT += dt;
      // Tactical Out-of-Combat Recovery: Energy Shield recharges after 5.5s (+16/s); Hull field-patches up to 50% after 8.0s (+10/s)!
      if (me.outCombatT >= 5.5 && me.shield < me.maxShield){
        me.shield = Math.min(me.maxShield, me.shield + 16 * dt);
      }
      if (me.outCombatT >= 8.0 && me.hp < me.maxHp * 0.50){
        me.hp = Math.min(me.maxHp * 0.50, me.hp + 10 * dt);
      }

      let turn = (pad ? pad.turn : 0) + (touch.turn || 0);
      if (keys.KeyA || keys.ArrowLeft) turn -= 1;
      if (keys.KeyD || keys.ArrowRight) turn += 1;
      turn = Math.max(-1, Math.min(1, turn));
      const bnd = BANDS[me.band];
      const wantBurn = !!(keys.ShiftLeft || keys.ShiftRight || touch.burn || (pad && pad.burn)) && me.burn > 0.05 && !(me.spec && me.spec.noBoost);
      const spdMult = me.spec ? (me.spec.moveSpd / 152) : 1.0;
      const turnMult = me.spec ? (me.spec.handling / 76) : 1.0;
      const spId = (me.spec && me.spec.special) ? me.spec.special.id : '';
      const specSpdMult = me.specT > 0 ? (spId === 'blink' ? 1.55 : (spId === 'emp' ? 1.30 : (spId === 'overdrive' ? 1.25 : 1.0))) : 1.0;
      const specTurnMult = (me.specT > 0 && spId === 'cobra') ? 1.85 : 1.0;
      const slipMult = me.slipstreamT > 0 ? 1.38 : 1.0;
      const targetSpd = (wantBurn ? 625 : bnd.speed) * Math.min(1.16, Math.max(0.90, spdMult)) * slipMult * specSpdMult * (me.stallT > 0 ? 0.5 : 1.0);
      me.spd = THREE.MathUtils.lerp(me.spd, targetSpd, dt * 4.5);
      if (wantBurn && me.slipstreamT <= 0 && !(me.specT > 0 && spId === 'blink')) me.burn = Math.max(0, me.burn - dt * 0.30);
      else me.burn = Math.min(1, me.burn + dt * 0.24);

      const turnRate = (bnd.turn * Math.PI / 180) * Math.min(1.16, Math.max(0.90, turnMult)) * specTurnMult;
      me.h -= turn * turnRate * dt;
      me.bank = THREE.MathUtils.lerp(me.bank, turn * 0.72, dt * 6);
      // Smooth 3D Climb / Dive Pitch in 3rd & 1st Person (ArrowUp/Down or Stick Y), plus 1/2/3 bands!
      let climbIn = 0;
      if (keys.ArrowUp) climbIn += 1;
      if (keys.ArrowDown) climbIn -= 1;
      if (camMode > 0 && pad && Math.abs(pad.climb || 0) > 0.18) climbIn -= pad.climb;
      const prevY = me.y;
      if (Math.abs(climbIn) > 0.05){
        me.freeAlt = true;
        me.targetAltY = Math.max(38, Math.min(310, (me.targetAltY != null ? me.targetAltY : me.y) + climbIn * 145 * dt));
        me.y = THREE.MathUtils.lerp(me.y, me.targetAltY, dt * 6);
        me.altBand = me.y < 92 ? 0 : (me.y < 160 ? 1 : 2);
      } else if (!me.freeAlt){
        me.y = THREE.MathUtils.lerp(me.y, ALT[me.altBand], dt * 4);
        me.targetAltY = me.y;
      } else {
        me.y = THREE.MathUtils.lerp(me.y, me.targetAltY, dt * 5);
      }
      const vyNorm = Math.max(-0.45, Math.min(0.45, (me.y - prevY) / Math.max(0.01, dt) * 0.0028));
      me.pitch = THREE.MathUtils.lerp(me.pitch || 0, vyNorm, dt * 8);

      const fx = Math.sin(me.h), fz = Math.cos(me.h);
      me.x += fx * me.spd * dt;
      me.z += fz * me.spd * dt;
      if (me.stallT > 0) me.stallT = Math.max(0, me.stallT - dt);
      if (me.rollT > 0){
        me.rollT = Math.max(0, me.rollT - dt);
        const rx = Math.cos(me.h), rz = -Math.sin(me.h);
        me.x += rx * (-me.rollDir * 250) * dt;
        me.z += rz * (-me.rollDir * 250) * dt;
      }

      // Solid 3D Mountain Collision: direct head-on hits EXPLODE, glancing scrapes damage & deflect!
      me.terrainCd = Math.max(0, me.terrainCd - dt);
      me.terrainWarn = false;
      for (let mi = 0; mi < MESAS.length; mi++){
        const m = MESAS[mi];
        const rM = mountainRadiusAt(m, me.y);
        if (rM <= 0) continue; // flying cleanly above the mountain peak!
        const dx = me.x - m[0], dz = me.z - m[1];
        const dm = Math.hypot(dx, dz);
        const minR = rM + 20;
        // Forward pull-up warning when heading directly toward cliff face within 430u
        if (dm < minR + 410 && dm > minR){
          const toMx = (m[0] - me.x) / dm, toMz = (m[1] - me.z) / dm;
          if (fx * toMx + fz * toMz > 0.78) me.terrainWarn = true;
        }
        if (dm < minR && dm > 0.1){
          const nx = dx / dm, nz = dz / dm;
          const intoWall = -(fx * nx + fz * nz);
          me.x = m[0] + nx * (minR + 8);
          me.z = m[1] + nz * (minR + 8);
          if (intoWall >= 0.56){
            combat.blast(me.x, me.y, me.z, 220);
            applyLocalDamage(999, 'terrain', 'MOUNTAIN', 'MOUNTAIN', true);
            break;
          } else if (me.terrainCd <= 0){
            me.terrainCd = 0.55;
            combat.blast(me.x, me.y, me.z, 85);
            const scrapeDmg = Math.round(58 + intoWall * 44);
            me.msg = 'MOUNTAIN SCRAPE! -' + scrapeDmg + ' HULL'; me.msgT = 1.4;
            applyLocalDamage(scrapeDmg, 'terrain', 'MOUNTAIN', 'MOUNTAIN', true);
          }
        }
      }

      // Arena perimeter canyon rim turnback
      const distC = Math.hypot(me.x, me.z);
      if (distC > ARENA_R){
        const k = ARENA_R / distC;
        me.x *= k; me.z *= k;
        me.h = angLerp(me.h, Math.atan2(-me.x, -me.z), dt * 3.5);
        me.msg = 'CANYON PERIMETER — RETURNING TO ARENA!'; me.msgT = 0.8;
      }

      // Cooldowns & fire
      me.gunCd = Math.max(0, me.gunCd - dt);
      me.mslCd = Math.max(0, me.mslCd - dt);
      me.flareCd = Math.max(0, me.flareCd - dt);
      if (me.rollCharges < (me.rollChargesMax || 1)){
        me.rollCd = Math.max(0, me.rollCd - dt);
        if (me.rollCd <= 0){
          me.rollCharges += 1;
          me.rollCd = me.rollCharges < (me.rollChargesMax || 1) ? (me.rollCdBase || 6.0) : 0;
        }
      } else {
        me.rollCd = 0;
      }
      me.phaseT = Math.max(0, me.phaseT - dt);
      if (me.specT > 0){
        me.specT = Math.max(0, me.specT - dt);
        if (me.specT === 0){
          me.specCd = (me.spec && me.spec.special) ? me.spec.special.cd : 16;
          me.stealthT = 0;
        }
      } else {
        me.specCd = Math.max(0, me.specCd - dt);
        if (me.stealthT > 0) me.stealthT = Math.max(0, me.stealthT - dt);
      }
      me.overchargeT = Math.max(0, me.overchargeT - dt);

      const baseRate = me.gunCdBase || 0.125;
      const gunRate = (me.specT > 0 && spId === 'overdrive') ? +(baseRate * 0.72).toFixed(4) : baseRate;
      if ((keys.Space || touch.gun || (pad && pad.gun)) && me.gunCd <= 0){ fireMyGun(); me.gunCd = gunRate; }

      // Update local 3D jet visual + ground shadow + wingtip contrails + damage smoke
      const rollDur = me.rollDur || (me.spec && me.spec.rollDur) || 0.55;
      me.rollSpin = me.rollT > 0 ? (1 - me.rollT / rollDur) * Math.PI * 2 * me.rollDir : 0;
      if (me.rig){
        me.rig.group.position.set(me.x, me.y, me.z);
        me.rig.group.rotation.y = me.h;
        me.rig.bank.rotation.z = me.bank + me.rollSpin;
        me.rig.bank.rotation.x = -(me.pitch || 0) * 0.65;
        if (me.spec && me.spec.isChopper){
          animateRotorcraft(me.rig.group, dt, { rpm: wantBurn ? 1.45 : 1.05, firing: !!(keys.Space || touch.gun || (pad && pad.gun)) });
          setStealthVisual(me.rig.group, me.stealthT > 0, performance.now() * 0.001);
        }
        const fScale = (wantBurn || me.slipstreamT > 0) ? 1.85 : (0.72 + me.band * 0.28);
        const fBoost = (wantBurn || me.slipstreamT > 0) ? 1.2 : (0.45 + me.band * 0.25);
        const fNow = performance.now() * 0.001;
        for (let fi = 0; fi < me.flames.length; fi++){
          updateMachAfterburner(me.flames[fi], fNow + fi * 0.37, fScale, fBoost, 0.96);
        }
      }
      syncJetShadow(me.shadow, me.x, me.y, me.z, me.h, me.alive, me.stealthT > 0);
      const trailActive = Math.abs(me.bank) > 0.22 || wantBurn || me.slipstreamT > 0 || me.spd > 430;
      if (me.overchargeT > 0) emitWingTrails(me, trailActive, 0.90, 0.45, 1.0);
      else if (me.slipstreamT > 0 || wantBurn) emitWingTrails(me, trailActive, 0.38, 0.90, 1.0);
      else emitWingTrails(me, trailActive, 0.85, 0.94, 1.0);
      if (me.hp < me.maxHp * 0.44){
        me.smokeAcc += dt;
        if (me.smokeAcc >= 0.11){ me.smokeAcc = 0; combat.puff(me.x, me.y - 2, me.z, 15, 0.55); }
      }

      // Slipstream Boost Gates (escape corridors: speed burst + breaks active missile locks + P2P synced!)
      for (let gi = 0; gi < gateObjs.length; gi++){
        const gt = gateObjs[gi];
        gt.inner.rotation.z += dt * (gt.cd > 0 ? 0.5 : 3.2);
        if (gt.cd > 0){
          gt.cd = Math.max(0, gt.cd - dt);
          gt.ringMat.color.setHex(gt.cd > 0 ? 0x4E5C6B : 0x63E0FF);
          continue;
        }
        if (Math.hypot(gt.x - me.x, gt.z - me.z) < 115){
          gt.cd = 10.0;
          gt.ringMat.color.setHex(0x4E5C6B);
          me.burn = 1.0;
          me.slipstreamT = 2.8;
          spawnShieldRing(gt.x, me.y, gt.z, 0x63E0FF);
          let broken = 0;
          for (const m of missiles){
            if (m.targetId === myId && !m.decoy){ m.decoy = new THREE.Vector3(gt.x, 20, gt.z); m.life = Math.min(m.life, 0.7); broken++; }
          }
          sfx.pickup();
          p2p.sendEvent('gate', { idx: gi });
          me.msg = broken > 0 ? 'SLIPSTREAM ESCAPE! MISSILE LOCK BROKEN!' : 'SLIPSTREAM BOOST SURGE!';
          me.msgT = 2.0;
        }
      }

      // Tactical Pickups (P2P synced across all players for competitive esports orb control!)
      for (let pi = 0; pi < pickups.length; pi++){
        const pk = pickups[pi];
        if (!pk.alive){
          pk.respawnAt -= dt;
          if (pk.respawnAt <= 0){ pk.alive = true; pk.icon.visible = true; pk.beam.visible = true; pk.pad.material.opacity = 0.72; }
          continue;
        }
        pk.icon.rotation.y += dt * 2.4;
        pk.icon.position.y = pk.y + Math.sin(performance.now() * 0.004 + pk.x) * 9;
        if (Math.hypot(pk.x - me.x, pk.z - me.z) < 88){
          pk.alive = false; pk.icon.visible = false; pk.beam.visible = false; pk.pad.material.opacity = 0.2; pk.respawnAt = curMap.pickupRespawn || 20;
          sfx.pickup();
          spawnShieldRing(pk.x, me.y, pk.z, pk.col);
          p2p.sendEvent('pickup', { idx: pi });
          if (pk.kind === 'repair'){ me.hp = Math.min(me.maxHp, me.hp + 160); me.shield = Math.min(me.maxShield, me.shield + 60); me.msg = '+160 HULL & +60 SHIELD'; }
          else if (pk.kind === 'shield'){ me.shield = Math.min(me.maxShield, me.shield + 120); me.msg = '+120 ENERGY SHIELD'; }
          else if (pk.kind === 'missile'){ me.missiles = Math.min(me.maxMissiles, me.missiles + 3); me.msg = '+3 SIDEWINDERS'; }
          else if (pk.kind === 'flare'){ me.flares = Math.min(me.maxFlares, me.flares + 3); me.msg = '+3 COUNTERMEASURE FLARES'; }
          else { me.overchargeT = 10; me.msg = 'OVERCHARGE ACTIVE (+22% DMG · 10S)'; }
          me.msgT = 1.9;
        }
      }

      // King of the Canyon capture tick
      if (settings.mode === 'kotc'){
        kotcAcc += dt;
        if (kotcAcc >= 0.5){
          kotcAcc = 0;
          const kCapR = curMap.kotcR || 760;
          const insideMe = Math.hypot(me.x, me.z) < kCapR;
          let hostilesIn = 0;
          for (const p of peers.values()){
            if (p.alive && !isFriendly(p) && Math.hypot(p.x, p.z) < kCapR) hostilesIn++;
          }
          if (insideMe && hostilesIn === 0){
            me.pts += 2;
            kotcHolder = myCallsign;
            updateLeaderChange();
            checkMatchWin();
          }
        }
      }
    } else {
      syncJetShadow(me.shadow, me.x, me.y, me.z, me.h, false, false);
      me.lw = null; me.rw = null;
      me.respawnT -= dt;
      if (me.respawnT <= 0) respawnMe();
    }

    // Bots & velocity dead-reckoning remote peer interpolation
    updateBots(dt);
    const nowMs = performance.now();
    const peerBlend = 1 - Math.exp(-14 * dt);
    for (const p of peers.values()){
      if (!p.isBot){
        const age = Math.min(0.14, Math.max(0, (nowMs - (p.lastRx || nowMs)) / 1000));
        const ex = p.tx + (p.vx || 0) * age;
        const ez = p.tz + (p.vz || 0) * age;
        p.x = THREE.MathUtils.lerp(p.x, ex, peerBlend);
        p.y = THREE.MathUtils.lerp(p.y, p.ty, peerBlend);
        p.z = THREE.MathUtils.lerp(p.z, ez, peerBlend);
        p.h = angLerp(p.h, p.th, peerBlend);
        p.bank = THREE.MathUtils.lerp(p.bank, p.tb, 1 - Math.exp(-11 * dt));
      }
      if (p.rig){
        p.rig.group.visible = !!p.alive;
        p.rig.group.position.set(p.x, p.y, p.z);
        p.rig.group.rotation.y = p.h;
        p.rig.bank.rotation.z = p.bank;
        if (p.flames && p.flames.length){
          const pf = (p.spd || 360) > 480 ? 1.55 : 0.95;
          const pb = (p.spd || 360) > 480 ? 1.10 : 0.65;
          for (let fi = 0; fi < p.flames.length; fi++){
            updateMachAfterburner(p.flames[fi], nowMs * 0.001 + fi * 0.37, pf, pb, 0.92);
          }
        }
        if (p.spec && p.spec.isChopper){
          animateRotorcraft(p.rig.group, dt, { rpm: 1.1 });
          setStealthVisual(p.rig.group, !!p.stealth, nowMs * 0.001);
        }
      }
      syncJetShadow(p.shadow, p.x, p.y, p.z, p.h, p.alive, p.stealth);
      emitWingTrails(p, Math.abs(p.bank || 0) > 0.25 || (p.spd || 360) > 440, 0.85, 0.90, 0.95);
      if (p.alive && p.hp < (p.maxHp || 220) * 0.44){
        p.smokeAcc = (p.smokeAcc || 0) + dt;
        if (p.smokeAcc >= 0.13){ p.smokeAcc = 0; combat.puff(p.x, p.y - 2, p.z, 14, 0.5); }
      }
    }

    // Update pooled wingtip contrails (1 draw call!)
    if (trailGeo && trailPosArr){
      for (let i = trails.length - 1; i >= 0; i--){
        trails[i].life -= dt;
        if (trails[i].life <= 0) trails.splice(i, 1);
      }
      const tn = Math.min(trails.length, MAX_TRAILS);
      for (let i = 0; i < tn; i++){
        const tr = trails[i], o = i * 6;
        const a = Math.max(0, tr.life / tr.maxLife);
        trailPosArr[o] = tr.ax; trailPosArr[o + 1] = tr.ay; trailPosArr[o + 2] = tr.az;
        trailPosArr[o + 3] = tr.bx; trailPosArr[o + 4] = tr.by; trailPosArr[o + 5] = tr.bz;
        trailColArr[o] = tr.r * a * 0.45; trailColArr[o + 1] = tr.g * a * 0.45; trailColArr[o + 2] = tr.b * a * 0.45;
        trailColArr[o + 3] = tr.r * a; trailColArr[o + 4] = tr.g * a; trailColArr[o + 5] = tr.b * a;
      }
      trailGeo.setDrawRange(0, tn * 2);
      trailGeo.attributes.position.needsUpdate = true;
      trailGeo.attributes.color.needsUpdate = true;
    }

    // Update pooled shield / shockwave rings + parallax cloud drift
    for (let i = 0; i < shieldRings.length; i++){
      const sr = shieldRings[i];
      if (sr.life <= 0) continue;
      sr.life = Math.max(0, sr.life - dt);
      if (sr.life <= 0){ sr.mesh.visible = false; continue; }
      const prog = 1 - sr.life / sr.maxLife;
      sr.mesh.scale.setScalar(1.0 + prog * 2.4);
      sr.mesh.material.opacity = (1 - prog) * 0.85;
    }
    const cloudLim = ARENA_R * 1.2;
    for (let i = 0; i < clouds.length; i++){
      const cl = clouds[i];
      cl.mesh.position.x += cl.vx * dt;
      cl.mesh.position.z += cl.vz * dt;
      if (cl.mesh.position.x > cloudLim) cl.mesh.position.x = -cloudLim;
      if (cl.mesh.position.z > cloudLim) cl.mesh.position.z = -cloudLim;
    }
    if (skyDome) skyDome.update(dt, me.x, me.z);
    if (oceanWater) oceanWater.update(dt);
    if (cloudDeck) cloudDeck.update(dt, me.x, me.z);

    updateProjectiles(dt);
    updateLock();
    combat.update(dt, { targets: [], onBlast: () => {} });

    // Dynamic 3-Mode Camera System (0=Forward-Tilted Tactical, 1=3rd Person Chase, 2=1st Person Cockpit!)
    const fx = Math.sin(me.h), fz = Math.cos(me.h);
    const rx = -Math.cos(me.h), rz = Math.sin(me.h); // right vector when looking along +fwd
    const zm = BANDS[me.band].zoom * (me.slipstreamT > 0 ? 0.90 : 1.0);
    if (camHudT > 0) camHudT = Math.max(0, camHudT - dt);
    const cm = me.alive ? (camMode | 0) : 0;
    let targetFov = 40, rollAmt = 0;

    if (cm === 2){
      // 1ST PERSON COCKPIT: forward of canopy looking downrange with dynamic bank + 3D climb/dive pitch!
      camPos.set(me.x + fx * 16, me.y + 9, me.z + fz * 16);
      camLook.set(me.x + fx * 900, me.y + 4 + (me.pitch || 0) * 280, me.z + fz * 900);
      camPosCur.copy(camPos);
      camLookCur.lerp(camLook, 1 - Math.exp(-18 * dt));
      targetFov = me.slipstreamT > 0 ? 78 : (me.spd > 520 ? 74 : 68);
      rollAmt = me.bank * 0.36 + (me.rollSpin || 0);
    } else if (cm === 1){
      // 3RD PERSON CHASE: low behind tail & afterburners looking downrange with pitch follow
      camPos.set(me.x - fx * 136 * zm, me.y + 38 * zm - (me.pitch || 0) * 30, me.z - fz * 136 * zm);
      camLook.set(me.x + fx * 640, me.y + 8 + (me.pitch || 0) * 220, me.z + fz * 640);
      camPosCur.lerp(camPos, 1 - Math.exp(-10 * dt));
      camLookCur.lerp(camLook, 1 - Math.exp(-12 * dt));
      targetFov = me.slipstreamT > 0 ? 70 : (me.spd > 520 ? 66 : 60);
      rollAmt = me.bank * 0.16 + Math.sin(me.rollSpin || 0) * 0.14;
    } else {
      // 0: TACTICAL (Forward-tilted! Lower than before + angled forward to see much farther ahead!)
      let lookBiasX = rx * me.bank * 55, lookBiasZ = rz * me.bank * 55;
      const lkP = me.lockId ? peers.get(me.lockId) : null;
      if (lkP && lkP.alive){
        const ldx = lkP.x - me.x, ldz = lkP.z - me.z;
        if (Math.hypot(ldx, ldz) < 950){ lookBiasX += ldx * 0.09; lookBiasZ += ldz * 0.09; }
      }
      camPos.set(me.x - fx * 520 * zm, me.y + 410 * zm, me.z - fz * 520 * zm);
      camLook.set(me.x + fx * 590 + lookBiasX, me.y * 0.45, me.z + fz * 590 + lookBiasZ);
      camPosCur.lerp(camPos, 1 - Math.exp(-5.5 * dt));
      camLookCur.lerp(camLook, 1 - Math.exp(-8 * dt));
      targetFov = me.slipstreamT > 0 ? 48 : (me.spd > 520 ? 44 : 40);
      rollAmt = 0;
    }

    if (me.rig) me.rig.group.visible = me.alive && cm !== 2;
    if (Math.abs(camFovCur - targetFov) > 0.04){
      camFovCur = THREE.MathUtils.lerp(camFovCur, targetFov, 1 - Math.exp(-7 * dt));
      camera.fov = camFovCur;
      camera.updateProjectionMatrix();
    }
    if (scene.fog){
      const fMul = cm === 0 ? 1.18 : 1.55;
      const wantNear = curMap.fogNear * fMul;
      const wantFar  = curMap.fogFar  * fMul;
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
    if (me.shake > 0){
      me.shake = Math.max(0, me.shake - dt * 2.5);
      const sk = cm === 2 ? 2.2 : 5;
      camera.position.x += (Math.random() - 0.5) * me.shake * sk;
      camera.position.z += (Math.random() - 0.5) * me.shake * sk;
    }
    camera.lookAt(camLookCur);

    if (me.hitFlash > 0) me.hitFlash = Math.max(0, me.hitFlash - dt * 2.2);
    if (me.hitMarkT > 0) me.hitMarkT = Math.max(0, me.hitMarkT - dt);
    if (me.msgT > 0) me.msgT = Math.max(0, me.msgT - dt);
    for (let i = killFeed.length - 1; i >= 0; i--){
      killFeed[i].life -= dt;
      if (killFeed[i].life <= 0) killFeed.splice(i, 1);
    }
    for (let i = dmgNums.length - 1; i >= 0; i--){
      dmgNums[i].life -= dt; dmgNums[i].y += dmgNums[i].vy * dt;
      if (dmgNums[i].life <= 0) dmgNums.splice(i, 1);
    }

    // 20 Hz P2P state broadcast (includes velocity for zero-stutter dead-reckoning!)
    sendAcc += dt;
    if (sendAcc >= 0.05){
      sendAcc = 0;
      p2p.sendState({
        x: Math.round(me.x), y: Math.round(me.y), z: Math.round(me.z),
        vx: Math.round(Math.sin(me.h) * me.spd), vz: Math.round(Math.cos(me.h) * me.spd), spd: Math.round(me.spd),
        h: +me.h.toFixed(3), b: +(me.bank + (me.rollSpin || 0)).toFixed(2),
        hp: Math.round(me.hp), maxHp: me.maxHp, shd: Math.round(me.shield), maxShd: me.maxShield, alive: me.alive,
        stealth: me.stealthT > 0, team: myTeam, plane: myPlaneId,
        cs: myCallsign, k: me.kills, d: me.deaths, pts: me.pts, stk: me.streak
      });
      if (isHost){
        for (const bot of peers.values()){
          if (!bot.isBot) continue;
          p2p.sendState({
            botId: bot.id, x: Math.round(bot.x), y: Math.round(bot.y), z: Math.round(bot.z),
            vx: Math.round(bot.vx || 0), vz: Math.round(bot.vz || 0), spd: Math.round(bot.spd || 375),
            h: +bot.h.toFixed(3), b: +bot.bank.toFixed(2),
            hp: Math.round(bot.hp), maxHp: bot.maxHp, shd: Math.round(bot.shield || 0), alive: bot.alive,
            team: bot.team, plane: bot.planeId, cs: bot.callsign,
            k: bot.kills, d: bot.deaths, pts: bot.pts, stk: bot.streak || 0, isBot: true
          });
        }
      }
    }
  }

  function project(x, y, z){
    tmpV.set(x, y, z).project(camera);
    return [(tmpV.x * 0.5 + 0.5) * VW, (-tmpV.y * 0.5 + 0.5) * VH, tmpV.z];
  }

  function panel(g, x, y, w, h, brd, acc){
    g.fillStyle = 'rgba(6,11,18,0.82)'; g.fillRect(x, y, w, h);
    g.strokeStyle = brd || '#243444'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.fillStyle = acc || '#63E0FF'; g.fillRect(x, y, 4, 1); g.fillRect(x, y, 1, 4);
  }

  function bar(g, x, y, w, h, frac, col){
    g.fillStyle = 'rgba(14,20,28,0.9)'; g.fillRect(x, y, w, h);
    g.fillStyle = col; g.fillRect(x + 1, y + 1, Math.round((w - 2) * Math.max(0, Math.min(1, frac))), h - 2);
  }

  function drawHUD(){
    const g = hctx;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, VW, VH);
    const SH = '#05080E';

    // 1ST-PERSON RETRO PIXEL COCKPIT DASHBOARD (canopy arch drawn beneath top corner HUD panels!)
    const inCockpit = (camMode === 2 && me.alive && !showTacMap);
    if (inCockpit) drawPixelCockpitArch(g, VW);

    // Nearby Pickup & Escape Gate 3D callout labels
    for (const pk of pickups){
      if (!pk.alive) continue;
      const d = Math.hypot(pk.x - me.x, pk.z - me.z);
      if (d > 1400) continue;
      const pr = project(pk.x, pk.y + 38, pk.z);
      if (pr[2] < 1 && pr[0] > 18 && pr[0] < VW - 18 && pr[1] > 16 && pr[1] < VH - 68 && !(pr[0] < 208 && pr[1] < 92)){
        const tw = textWidth(pk.label, 1);
        drawPixelText(g, pk.label, Math.round(pr[0] - tw / 2), Math.round(pr[1]), 1, pk.hex, SH);
      }
    }
    for (const gt of gateObjs){
      if (gt.cd > 0) continue;
      const d = Math.hypot(gt.x - me.x, gt.z - me.z);
      if (d > 1500) continue;
      const pr = project(gt.x, ALT[1] + 95, gt.z);
      if (pr[2] < 1 && pr[0] > 20 && pr[0] < VW - 20 && pr[1] > 16 && pr[1] < VH - 68 && !(pr[0] < 208 && pr[1] < 92)){
        const lbl = 'BOOST ESCAPE';
        const tw = textWidth(lbl, 1);
        drawPixelText(g, lbl, Math.round(pr[0] - tw / 2), Math.round(pr[1]), 1, '#63E0FF', SH);
      }
    }

    // Rival 3D callsigns + NEMESIS / LEADER badges + HP bars + lock box + off-screen arrows
    for (const p of peers.values()){
      if (!p.alive || p.stealth) continue;
      const pr = project(p.x, p.y + 24, p.z);
      const friendly = isFriendly(p);
      const isNem = !friendly && p.id === nemesisId;
      const isLead = p.id === curLeaderId;
      const col = friendly ? '#63E0FF' : (isNem ? '#FF3850' : (isLead ? '#FFD666' : (p.isBot ? '#FFB347' : '#FF5244')));
      if (pr[2] < 1 && pr[0] > 10 && pr[0] < VW - 10 && pr[1] > 10 && pr[1] < VH - 10){
        if (isNem){
          const nt = '! NEMESIS !';
          drawPixelText(g, nt, Math.round(pr[0] - textWidth(nt, 1) / 2), Math.round(pr[1] - 28), 1, '#FF3850', SH);
        } else if (isLead){
          const lt = '* LEADER *';
          drawPixelText(g, lt, Math.round(pr[0] - textWidth(lt, 1) / 2), Math.round(pr[1] - 28), 1, '#FFD666', SH);
        }
        const distM = Math.round(Math.hypot(p.x - me.x, p.z - me.z));
        const showFullTag = distM < 2450 || me.lockId === p.id || isNem || isLead || friendly;
        if (showFullTag){
          if (friendly && p.isBot && p.tactic && distM < 2600){
            const rt = 'WING · ' + String(p.tactic).toUpperCase();
            drawPixelText(g, rt, Math.round(pr[0] - textWidth(rt, 1) / 2), Math.round(pr[1] - 27), 1, '#9AEBFF', SH);
          }
          const tag = camMode > 0 ? (p.callsign + ' ' + distM + 'M') : p.callsign;
          const tw = textWidth(tag, 1);
          drawPixelText(g, tag, Math.round(pr[0] - tw / 2), Math.round(pr[1] - 18), 1, col, SH);
          bar(g, Math.round(pr[0] - 18), Math.round(pr[1] - 9), 36, 4, p.hp / (p.maxHp || 430), col);
          if ((p.shield || 0) > 0){
            g.fillStyle = '#63E0FF';
            g.fillRect(Math.round(pr[0] - 17), Math.round(pr[1] - 8), Math.round(34 * Math.min(1, p.shield / (p.maxShield || 115))), 2);
          }
        } else {
          // Sleek minimal contact diamond for distant 8v8 bogeys so the horizon never clutters!
          g.strokeStyle = col; g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(pr[0], pr[1] - 4); g.lineTo(pr[0] + 4, pr[1]);
          g.lineTo(pr[0], pr[1] + 4); g.lineTo(pr[0] - 4, pr[1]);
          g.closePath(); g.stroke();
        }
        if (me.lockId === p.id){
          g.strokeStyle = '#5CFF9C'; g.lineWidth = 1.5;
          g.strokeRect(pr[0] - 15, pr[1] - 4, 30, 30);
          drawPixelText(g, 'LOCK ' + distM + 'M [E]', Math.round(pr[0] - 32), Math.round(pr[1] + 29), 1, '#5CFF9C', SH);
          // Predictive Vulcan Gun Lead-Pip Reticle!
          const distP = Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z);
          if (distP < 1450 && (Math.abs(p.vx || 0) > 15 || Math.abs(p.vz || 0) > 15)){
            const tLead = Math.min(0.60, distP / 2350);
            const lp = project(p.x + (p.vx || 0) * tLead, p.y + (p.vy || 0) * tLead, p.z + (p.vz || 0) * tLead);
            if (lp[2] < 1 && lp[0] > 10 && lp[0] < VW - 10 && lp[1] > 10 && lp[1] < VH - 10){
              g.save();
              g.strokeStyle = 'rgba(99,224,255,0.72)'; g.lineWidth = 1;
              g.setLineDash([2, 3]);
              g.beginPath(); g.moveTo(pr[0], pr[1] + 11); g.lineTo(lp[0], lp[1]); g.stroke();
              g.setLineDash([]);
              g.strokeStyle = '#63E0FF'; g.lineWidth = 1.2;
              g.beginPath(); g.arc(lp[0], lp[1], 6, 0, Math.PI * 2); g.stroke();
              g.fillStyle = '#FFE08A'; g.fillRect(Math.round(lp[0]) - 1, Math.round(lp[1]) - 1, 2, 2);
              g.restore();
            }
          }
        }
      } else {
        const dx = p.x - me.x, dz = p.z - me.z;
        const sh = Math.sin(me.h), ch = Math.cos(me.h);
        const fwdD = dx * sh + dz * ch, rightD = -dx * ch + dz * sh;
        const ang = Math.atan2(rightD, fwdD);
        const ex = Math.max(18, Math.min(VW - 18, VW / 2 + Math.sin(ang) * 280));
        const ey = Math.max(46, Math.min(VH - 68, VH / 2 - Math.cos(ang) * 140));
        g.save(); g.translate(ex, ey); g.rotate(ang);
        g.fillStyle = col;
        g.beginPath(); g.moveTo(0, isNem ? -8 : -6); g.lineTo(isNem ? 5 : 4, 4); g.lineTo(0, 1.5); g.lineTo(isNem ? -5 : -4, 4); g.closePath(); g.fill();
        g.restore();
      }
    }

    // Floating damage numbers
    for (const d of dmgNums){
      const pr = project(d.x, d.y, d.z);
      if (pr[2] < 1) drawPixelText(g, d.txt, Math.round(pr[0] - 6), Math.round(pr[1]), 1, d.col, SH);
    }

    // Supersonic edge speed-lines during Slipstream Surge or full Afterburner!
    if (me.alive && (me.slipstreamT > 0 || me.spd > 520)){
      const tNow = performance.now() * 0.012;
      const intensity = me.slipstreamT > 0 ? 0.42 : 0.22;
      g.strokeStyle = me.slipstreamT > 0 ? ('rgba(99,224,255,' + intensity + ')') : ('rgba(255,214,102,' + intensity + ')');
      g.lineWidth = 1;
      for (let i = 0; i < 14; i++){
        const ang = (i / 14) * Math.PI * 2 + Math.sin(tNow + i) * 0.04;
        const r0 = 230 + ((tNow * 14 + i * 37) % 60);
        const r1 = r0 + (me.slipstreamT > 0 ? 58 : 34);
        g.beginPath();
        g.moveTo(VW / 2 + Math.cos(ang) * r0, VH / 2 + Math.sin(ang) * r0 * 0.56);
        g.lineTo(VW / 2 + Math.cos(ang) * r1, VH / 2 + Math.sin(ang) * r1 * 0.56);
        g.stroke();
      }
    }

    // Center reticle + snappy Hit-Marker (X) flash
    g.fillStyle = 'rgba(255,179,71,0.9)';
    g.fillRect(VW / 2 - 7, VH / 2, 5, 1); g.fillRect(VW / 2 + 3, VH / 2, 5, 1);
    g.fillRect(VW / 2, VH / 2 - 7, 1, 5); g.fillRect(VW / 2, VH / 2 + 3, 1, 5);
    if (me.hitMarkT > 0){
      const hm = me.hitMarkBig ? 10 : 7;
      g.strokeStyle = me.hitMarkCol || '#FFE08A';
      g.lineWidth = me.hitMarkBig ? 2 : 1.5;
      g.beginPath();
      g.moveTo(VW / 2 - hm, VH / 2 - hm); g.lineTo(VW / 2 - 3, VH / 2 - 3);
      g.moveTo(VW / 2 + hm, VH / 2 - hm); g.lineTo(VW / 2 + 3, VH / 2 - 3);
      g.moveTo(VW / 2 - hm, VH / 2 + hm); g.lineTo(VW / 2 - 3, VH / 2 + 3);
      g.moveTo(VW / 2 + hm, VH / 2 + hm); g.lineTo(VW / 2 + 3, VH / 2 + 3);
      g.stroke();
    }

    // Top-left Match Status + Esports Arena + Tactical Sector panel
    const mm = Math.floor(matchTime / 60), ss = String(Math.floor(matchTime % 60)).padStart(2, '0');
    const modeTitle = settings.mode === 'tdm' ? 'SQUADRON TDM' : (settings.mode === 'kotc' ? 'KING OF CANYON' : (settings.mode === 'waves' ? 'WAVE SURVIVAL' : 'PVP DOGFIGHT'));
    const timeTag = waveMode ? ('WAVE ' + waveIdx) : (mm + ':' + ss);
    const sizeTag = curMap.id === 'anvil' ? '6.4KM' : (curMap.id === 'titan' ? '13.6KM' : (curMap.id === 'archipelago' ? '14.4KM' : '9.6KM'));
    const st = p2p.getState();
    panel(g, 6, 6, 192, 78, '#243444', '#63E0FF');
    drawPixelText(g, modeTitle + '  ' + timeTag, 12, 11, 1, (waveMode ? '#FFB347' : (matchTime <= 60 ? '#FF7870' : '#63E0FF')), SH);
    g.fillStyle = '#243444'; g.fillRect(11, 20, 180, 1);
    drawPixelText(g, curMap.name + ' [' + sizeTag + ']', 12, 24, 1, '#7FD08B', SH);
    drawPixelText(g, sectorAt(me.x, me.z), 12, 35, 1, '#FFB347', SH);
    if (settings.mode === 'tdm'){
      drawPixelText(g, 'BLUE ' + getTeamScore('blue') + '  VS  RED ' + getTeamScore('red'), 12, 46, 1, '#FFE08A', SH);
    } else if (settings.mode === 'kotc'){
      drawPixelText(g, 'PTS ' + me.pts + '/200  HOLD: ' + (kotcHolder || 'OPEN').slice(0, 8), 12, 46, 1, '#FFD666', SH);
    } else {
      const top = getStandings()[0];
      drawPixelText(g, 'LEAD ' + (top ? top.callsign.slice(0, 9) + ' ' + top.kills : '0') + '/' + (settings.killLimit || 10), 12, 46, 1, '#FFD666', SH);
    }
    drawPixelText(g, 'K ' + me.kills + '  D ' + me.deaths + '  STK ' + me.streak + '  ' + (waveMode ? ('WAVE ' + waveIdx) : (st.roomCode || 'SOLO')), 12, 57, 1, '#CFE0F0', SH);
    drawPixelText(g, '[TAB] SCORES [M] MAP [ESC]', 12, 68, 1, '#7A8C9E', SH);

    // Top-right Pilot telemetry + Camera Mode pill + Kill Feed
    panel(g, VW - 114, 6, 108, 60, '#243444', '#FFB347');
    drawPixelText(g, myCallsign.slice(0, 12), VW - 108, 11, 1, myTeam === 'red' ? '#FF7870' : '#63E0FF', SH);
    drawPixelText(g, 'SPD ' + Math.round(me.spd) + '  ' + ALT_NAMES[me.altBand], VW - 108, 24, 1, me.slipstreamT > 0 ? '#63E0FF' : '#CFE0F0', SH);
    drawPixelText(g, 'PILOTS ' + (peers.size + 1) + ' LIVE', VW - 108, 37, 1, '#7FD08B', SH);
    const camLbl = 'CAM ' + (camMode === 2 ? '1ST' : (camMode === 1 ? '3RD' : 'TAC')) + ' [V]';
    drawPixelText(g, camLbl, VW - 108, 50, 1, camMode > 0 ? '#63E0FF' : '#9FB3C8', SH);

    for (let i = 0; i < killFeed.length; i++){
      const kf = killFeed[i];
      const tw = textWidth(kf.text, 1);
      panel(g, VW - tw - 16, 72 + i * 16, tw + 10, 14, '#243444', kf.col);
      drawPixelText(g, kf.text, VW - tw - 11, 76 + i * 16, 1, kf.col, SH);
    }

    // Top-center Arcade Medal / Streak Flash
    const inbound = missiles.some(m => m.targetId === myId && !m.decoy);
    if (inbound && me.alive){
      const warn = '! MISSILE LOCK [G] FLARE / MESA !';
      const lw = textWidth(warn, 1);
      panel(g, Math.round(VW / 2 - lw / 2 - 8), 10, lw + 16, 16, '#FF3850', '#FFD666');
      drawPixelText(g, warn, Math.round(VW / 2 - lw / 2), 14, 1, '#FFD666', SH);
    } else if (me.terrainWarn && me.alive){
      const warn = '! OBSTACLE AHEAD — CLIMB [3] / BANK !';
      const lw = textWidth(warn, 1);
      panel(g, Math.round(VW / 2 - lw / 2 - 8), 10, lw + 16, 16, '#FFB347', '#FF483E');
      drawPixelText(g, warn, Math.round(VW / 2 - lw / 2), 14, 1, '#FFE08A', SH);
    }
    if (me.medal){
      const my0 = inbound ? 32 : 12;
      const tw1 = textWidth(me.medal.title, 2);
      const tw2 = textWidth(me.medal.sub, 1);
      const bw = Math.max(tw1, tw2) + 26;
      const bx = Math.round(VW / 2 - bw / 2);
      panel(g, bx, my0, bw, 36, me.medal.col, me.medal.col);
      drawPixelText(g, me.medal.title, Math.round(VW / 2 - tw1 / 2), my0 + 5, 2, me.medal.col, SH);
      if (me.medal.sub) drawPixelText(g, me.medal.sub, Math.round(VW / 2 - tw2 / 2), my0 + 23, 1, '#FFFFFF', SH);
    }

    // Bottom-left Cockpit Panel + Bottom-right Radar (replaced by sculpted Pixel Cockpit Dashboard in 1st Person!)
    if (inCockpit){
      const sh = Math.sin(me.h), ch = Math.cos(me.h);
      const rRange = Math.max(2200, ARENA_R * 0.94);
      const blips = [];
      for (const m of MESAS){
        const dx = m[0] - me.x, dz = m[1] - me.z;
        const fwdD = dx * sh + dz * ch, rightD = -dx * ch + dz * sh;
        blips.push({ nx: rightD / rRange, ny: -fwdD / rRange, col: m[4] === 'island' ? '#2FA848' : '#63E0FF' });
      }
      for (const p of peers.values()){
        if (!p.alive || p.stealth) continue;
        const dx = p.x - me.x, dz = p.z - me.z;
        const fwdD = dx * sh + dz * ch, rightD = -dx * ch + dz * sh;
        blips.push({ nx: rightD / rRange, ny: -fwdD / rRange, col: isFriendly(p) ? '#63E0FF' : '#FF483E' });
      }
      drawPixelCockpitHUD(g, VW, VH, {
        bank: me.bank, rollSpin: me.rollSpin || 0, pitch: me.pitch || 0, spd: me.spd, alt: me.y, heading: me.h,
        hpFrac: me.hp / Math.max(1, me.maxHp), burn: me.burn, fuel: Math.min(1, (me.shield / Math.max(1, me.maxShield)) || me.burn),
        missiles: me.missiles, flares: me.flares,
        rollReady: me.rollCharges > 0, rollCd: me.rollCd, rollCharges: me.rollCharges, rollChargesMax: me.rollChargesMax, rollKey: 'Q',
        specT: me.specT, specCd: me.specCd, specReady: me.specCd <= 0,
        t: performance.now() * 0.001, blips
      });
    } else {
    let badgeY = VH - 74;
    const spDef = me.spec && me.spec.special;
    if (spDef){
      const spAct = me.specT > 0, spRdy = !spAct && me.specCd <= 0;
      const spTxt = spAct
        ? (spDef.name + ' ' + me.specT.toFixed(1) + 'S')
        : (spRdy ? ('[R] ' + spDef.name + ' READY') : (spDef.name + ' CD ' + Math.ceil(me.specCd) + 'S'));
      const spCol = spAct ? '#FFFFFF' : (spRdy ? (spDef.col || '#63E0FF') : '#8FA3B8');
      panel(g, 6, badgeY, 232, 14, spAct ? (spDef.col || '#FFD666') : (spRdy ? (spDef.col || '#63E0FF') : '#243444'), spCol);
      drawPixelText(g, spTxt, 12, badgeY + 4, 1, spCol, SH);
      badgeY -= 16;
    }
    if (me.spawnProtT > 0 || me.slipstreamT > 0 || me.overchargeT > 0){
      const bTxt = me.spawnProtT > 0 ? ('SPAWN SHIELD ' + me.spawnProtT.toFixed(1) + 'S')
        : (me.slipstreamT > 0 ? ('SLIPSTREAM SURGE ' + me.slipstreamT.toFixed(1) + 'S')
        : ('OVERCHARGE +22% DMG ' + me.overchargeT.toFixed(1) + 'S'));
      const bCol = me.overchargeT > 0 ? '#E4B8FF' : '#63E0FF';
      panel(g, 6, badgeY, 232, 14, bCol, bCol);
      drawPixelText(g, bTxt, 12, badgeY + 4, 1, bCol, SH);
    }
    panel(g, 6, VH - 58, 232, 52, '#243444', '#FFB347');
    const hpCol = me.hp > me.maxHp * 0.5 ? '#6CE08A' : (me.hp > me.maxHp * 0.25 ? '#FFB347' : '#FF483E');
    drawPixelText(g, me.shield > 0 ? 'SHD+' : 'HULL', 12, VH - 52, 1, me.shield > 0 ? '#63E0FF' : '#9FB3C8', SH);
    bar(g, 48, VH - 52, 140, 7, me.hp / me.maxHp, hpCol);
    if (me.shield > 0){
      // Cyan shield overlay bar on top half of hull gauge
      g.fillStyle = '#63E0FF';
      g.fillRect(49, VH - 51, Math.round(138 * Math.min(1, me.shield / me.maxShield)), 3);
    }
    drawPixelText(g, String(Math.round(me.hp + me.shield)).padStart(3, ' '), 194, VH - 52, 1, me.shield > 0 ? '#63E0FF' : '#CFE0F0', SH);
    drawPixelText(g, 'BURN', 12, VH - 40, 1, '#9FB3C8', SH);
    bar(g, 48, VH - 40, 140, 6, me.burn, me.slipstreamT > 0 ? '#FFD666' : '#63E0FF');
    g.fillStyle = '#243444'; g.fillRect(12, VH - 28, 218, 1);
    const rReady = me.rollCharges > 0;
    const rTxt = rReady
      ? (me.rollChargesMax > 1 ? ('R' + me.rollCharges + '[Q]') : 'ROLL[Q]')
      : ('R ' + Math.ceil(me.rollCd) + 'S');
    drawPixelText(g, 'GUN INF', 12, VH - 21, 1, '#CFE0F0', SH);
    drawPixelText(g, rTxt, 62, VH - 21, 1, rReady ? '#63E0FF' : '#7A8C9E', SH);
    drawPixelText(g, 'FLR ' + me.flares + '[G]', 114, VH - 21, 1, me.flares ? '#FFD666' : '#6A7B8C', SH);
    drawPixelText(g, 'MSL ' + me.missiles + '[E]', 172, VH - 21, 1, me.missiles ? '#63E0FF' : '#FF5244', SH);

    // Bottom-right 360° Tactical PVP Radar (plots mesas, boost gates, pickups, Nemesis, Leader & rivals!)
    const ms = 94, mx = VW - ms - 8, my = VH - ms - 8;
    const cx = mx + ms / 2, cy = my + ms / 2, rad = ms / 2 - 3;
    panel(g, mx - 4, my - 12, ms + 8, ms + 16, '#1D4230', '#3CF28C');
    drawPixelText(g, 'PVP RADAR', mx, my - 9, 1, '#4CFF9A', SH);
    g.save();
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#04120A'; g.fillRect(mx, my, ms, ms);
    g.strokeStyle = 'rgba(54,196,112,0.28)'; g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, rad * 0.5, 0, Math.PI * 2); g.stroke();
    const sh = Math.sin(me.h), ch = Math.cos(me.h);
    const radarRange = Math.max(2200, ARENA_R * 0.94);
    const plot = (wx, wz, col, sz, ring) => {
      const dx = wx - me.x, dz = wz - me.z;
      const fwdD = dx * sh + dz * ch, rightD = -dx * ch + dz * sh;
      const dist = Math.hypot(rightD, fwdD);
      const norm = Math.min(0.92, dist / radarRange);
      const ux = dist > 0.1 ? rightD / dist : 0, uy = dist > 0.1 ? -fwdD / dist : 0;
      const px = cx + ux * norm * rad, py = cy + uy * norm * rad;
      if (ring){ g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.arc(px, py, sz + 2.5, 0, Math.PI * 2); g.stroke(); }
      g.fillStyle = col;
      g.fillRect(px - sz / 2, py - sz / 2, sz, sz);
    };
    // Plot solid Skyscrapers/Citadels (squares) & Mountains (circles) on radar so players read urban vs peak cover!
    for (let mi = 0; mi < MESAS.length; mi++){
      const m = MESAS[mi];
      const dx = m[0] - me.x, dz = m[1] - me.z;
      const fwdD = dx * sh + dz * ch, rightD = -dx * ch + dz * sh;
      const dist = Math.hypot(rightD, fwdD);
      if (dist > radarRange * 0.95) continue;
      const px = cx + (rightD / radarRange) * rad, py = cy - (fwdD / radarRange) * rad;
      const pr = Math.max(2.2, (m[2] * 0.48 / radarRange) * rad);
      const isBldg = (m[4] === 'skyscraper' || m[4] === 'citadel');
      if (isBldg){
        g.fillStyle = me.y < m[3] ? 'rgba(130,210,245,0.68)' : 'rgba(95,130,155,0.34)';
        g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      } else {
        g.fillStyle = me.y < m[3] ? 'rgba(196,118,74,0.56)' : 'rgba(120,90,68,0.26)';
        g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
      }
    }
    plot(0, 0, '#63E0FF', 4); // Central Citadel Beacon
    for (const gt of gateObjs) if (gt.cd <= 0) plot(gt.x, gt.z, '#3CF28C', 2.5);
    for (const pk of pickups) if (pk.alive) plot(pk.x, pk.z, pk.hex, 2.2);
    for (const p of peers.values()){
      if (!p.alive || p.stealth) continue;
      const isNem = !isFriendly(p) && p.id === nemesisId;
      const isLead = p.id === curLeaderId;
      plot(p.x, p.z, isFriendly(p) ? '#63E0FF' : (isNem ? '#FF3850' : (isLead ? '#FFD666' : '#FF5244')), isNem ? 5 : 4, isNem || isLead);
    }
    g.fillStyle = '#FFFFFF';
    g.beginPath(); g.moveTo(cx, cy - 4); g.lineTo(cx + 3, cy + 3); g.lineTo(cx - 3, cy + 3); g.closePath(); g.fill();
    g.restore();
    } // end non-cockpit bottom HUD panels

    // Transient banner
    if (me.msgT > 0){
      const tw = textWidth(me.msg, 1);
      panel(g, Math.round(VW / 2 - tw / 2 - 10), 104, tw + 20, 18, '#FFB347', '#FFD666');
      drawPixelText(g, me.msg, Math.round(VW / 2 - tw / 2), 109, 1, '#FFE08A', SH);
    }

    // Hold-TAB Scoreboard Overlay
    if (keys.Tab){
      const rows = getStandings();
      const bh = 38 + rows.length * 16;
      const bx = Math.round(VW / 2 - 165), by = Math.round(VH / 2 - bh / 2);
      panel(g, bx, by, 330, bh, '#63E0FF', '#FFD666');
      drawPixelText(g, 'PILOT           TEAM    K   D  STK  PTS', bx + 12, by + 10, 1, '#63E0FF', SH);
      g.fillStyle = '#243444'; g.fillRect(bx + 10, by + 22, 310, 1);
      rows.forEach((r, idx) => {
        const ry = by + 28 + idx * 16;
        const col = r.isMe ? '#FFD666' : (r.id === nemesisId ? '#FF5244' : (r.team === 'red' ? '#FF8078' : '#CFE0F0'));
        const tag = (r.id === nemesisId ? '!' : (r.id === curLeaderId ? '*' : ' ')) + r.callsign;
        const line = tag.padEnd(15, ' ').slice(0, 15) + ' ' + r.team.toUpperCase().padEnd(6, ' ') + ' ' + String(r.kills).padStart(2, ' ') + '  ' + String(r.deaths).padStart(2, ' ') + '  ' + String(r.streak || 0).padStart(2, ' ') + '  ' + String(r.pts).padStart(4, ' ');
        drawPixelText(g, line, bx + 12, ry, 1, col, SH);
      });
    }

    // [M] Tactical Esports Arena Map Overlay (mountains, boost gates, live pickup timers, all pilots!)
    if (showTacMap){
      const ms = 224, bx = Math.round(VW / 2 - ms / 2), by = Math.round(VH / 2 - ms / 2 - 4);
      const tcx = bx + ms / 2, tcy = by + ms / 2 + 8, tr = ms / 2 - 14;
      panel(g, bx, by, ms, ms + 22, '#63E0FF', '#FFB347');
      const mHdr = curMap.name + '  ' + curMap.sizeLabel;
      drawPixelText(g, mHdr, bx + 10, by + 6, 1, '#63E0FF', SH);
      g.fillStyle = '#243444'; g.fillRect(bx + 8, by + 16, ms - 16, 1);
      // Arena perimeter & KOTC ring
      g.strokeStyle = 'rgba(99,224,255,0.45)'; g.lineWidth = 1;
      g.beginPath(); g.arc(tcx, tcy, tr, 0, Math.PI * 2); g.stroke();
      const kRad = ((curMap.kotcR || 760) / ARENA_R) * tr;
      g.strokeStyle = 'rgba(255,179,71,0.55)';
      g.beginPath(); g.arc(tcx, tcy, kRad, 0, Math.PI * 2); g.stroke();
      const mapX = (wx) => tcx + (wx / ARENA_R) * tr;
      const mapZ = (wz) => tcy - (wz / ARENA_R) * tr;
      // Solid Skyscrapers/Citadels (cyan-silver squares) & Mountain Massifs (terracotta circles)
      for (const m of MESAS){
        const mx = mapX(m[0]), mz = mapZ(m[1]);
        const mr = Math.max(3, (m[2] * 0.50 / ARENA_R) * tr);
        if (m[4] === 'skyscraper' || m[4] === 'citadel'){
          g.fillStyle = m[4] === 'citadel' ? '#63E0FF' : (me.y < m[3] ? 'rgba(162,216,248,0.85)' : 'rgba(96,136,162,0.45)');
          g.fillRect(mx - mr, mz - mr, mr * 2, mr * 2);
        } else if (m[4] === 'island' || m[4] === 'island_citadel'){
          g.fillStyle = m[4] === 'island_citadel' ? '#63E0FF' : (me.y < m[3] ? 'rgba(66,192,84,0.86)' : 'rgba(42,126,64,0.52)');
          g.beginPath(); g.arc(mx, mz, mr, 0, Math.PI * 2); g.fill();
        } else {
          g.fillStyle = me.y < m[3] ? 'rgba(218,126,76,0.78)' : 'rgba(120,96,78,0.38)';
          g.beginPath(); g.arc(mx, mz, mr, 0, Math.PI * 2); g.fill();
        }
      }
      // Slipstream Boost Gates
      for (const gt of gateObjs){
        const gx = mapX(gt.x), gz = mapZ(gt.z);
        g.strokeStyle = gt.cd > 0 ? '#556474' : '#3CF28C'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(gx, gz, 4, 0, Math.PI * 2); g.stroke();
      }
      // Tactical Pickups + Respawn Timers
      for (const pk of pickups){
        const px = mapX(pk.x), pz = mapZ(pk.z);
        if (pk.alive){
          g.fillStyle = pk.hex;
          g.fillRect(px - 2.5, pz - 2.5, 5, 5);
        } else {
          g.strokeStyle = 'rgba(180,196,212,0.5)'; g.lineWidth = 1;
          g.beginPath(); g.arc(px, pz, 3.5, 0, Math.PI * 2); g.stroke();
          drawPixelText(g, String(Math.ceil(pk.respawnAt)), Math.round(px - 3), Math.round(pz - 3), 1, '#9FB3C8', SH);
        }
      }
      // Live Pilots
      for (const p of peers.values()){
        if (!p.alive || p.stealth) continue;
        const px = mapX(p.x), pz = mapZ(p.z);
        const pCol = isFriendly(p) ? '#63E0FF' : (p.id === nemesisId ? '#FF3850' : (p.id === curLeaderId ? '#FFD666' : '#FF5244'));
        g.fillStyle = pCol;
        g.fillRect(px - 2.5, pz - 2.5, 5, 5);
        if (p.id === nemesisId || p.id === curLeaderId){
          g.strokeStyle = pCol; g.lineWidth = 1;
          g.beginPath(); g.arc(px, pz, 5.5, 0, Math.PI * 2); g.stroke();
        }
      }
      // Local Pilot Directional Arrow
      const ux = mapX(me.x), uz = mapZ(me.z);
      g.save(); g.translate(ux, uz); g.rotate(me.h);
      g.fillStyle = '#FFFFFF';
      g.beginPath(); g.moveTo(0, -5); g.lineTo(3.5, 4); g.lineTo(0, 1.5); g.lineTo(-3.5, 4); g.closePath(); g.fill();
      g.restore();
      const legTxt = curMap.isOcean ? 'GREEN=ISLAND CYAN=CITADEL [M] CLOSE' : 'CYAN=TOWER ORANGE=PEAK [M] CLOSE';
      drawPixelText(g, legTxt, bx + 10, by + ms + 10, 1, '#9FB3C8', SH);
    }

    if (me.hitFlash > 0){
      g.fillStyle = 'rgba(210,45,35,' + (me.hitFlash * 0.22 * fx.flash).toFixed(2) + ')';
      g.fillRect(0, 0, VW, VH);
    }
  }

  function cycleLock(){
    const fx = Math.sin(me.h), fz = Math.cos(me.h);
    const list = [];
    for (const p of peers.values()){
      if (!p.alive || isFriendly(p) || p.stealth) continue;
      const dx = p.x - me.x, dz = p.z - me.z;
      const d = Math.hypot(dx, dz);
      if (d > 1900 || d < 40) continue;
      if ((dx / d) * fx + (dz / d) * fz < 0.4) continue;
      if (losBlockedByMesa(me.x, me.y, me.z, p.x, p.y, p.z)) continue;
      list.push({ p, d });
    }
    list.sort((a, b) => a.d - b.d);
    if (!list.length){ me.lockId = null; return; }
    const idx = list.findIndex(x => x.p.id === me.lockId);
    me.lockId = list[(idx + 1) % list.length].p.id;
    sfx.lock();
  }

  let prevPad = {};
  function pollPvpPad(){
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    let p = null;
    for (let i = 0; i < pads.length; i++){ if (pads[i] && pads[i].connected){ p = pads[i]; break; } }
    if (!p) return null;
    const ax = Math.abs(p.axes[0]) > 0.18 ? p.axes[0] : 0;
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const edge = (k, v) => { const w = prevPad[k]; prevPad[k] = v; return v && !w; };
    if (edge('tUp', b(7)) && me.band < 2) me.band++;
    if (edge('tDn', b(6)) && me.band > 0) me.band--;
    if (edge('aUp', b(12)) && me.altBand < 2) me.altBand++;
    if (edge('aDn', b(13)) && me.altBand > 0) me.altBand--;
    if (edge('msl', b(3))) fireMyMissile();
    if (edge('lock', b(4))) cycleLock();
    if (edge('flr', b(14))) popMyFlares();
    if (edge('spec', b(5) || b(10))) activateMySpecial();
    if (edge('cam', b(11) || b(15))) cycleCamMode();
    if (edge('map', b(8))){ showTacMap = !showTacMap; sfx.lock(); }
    if (edge('pause', b(9))){
      if (showTacMap){ showTacMap = false; }
      else { p2p.endMatchLobby(); stop(); if (onExit) onExit(); }
    }
    if (edge('roll', b(1))) triggerPvpRoll(Math.abs(ax) > 0.18 ? (ax > 0 ? 1 : -1) : 0);
    const ay = Math.abs(p.axes[1] || 0) > 0.18 ? p.axes[1] : 0;
    return { turn: ax, climb: ay, burn: b(0), gun: b(2) };
  }

  function onBlur(){ keys = Object.create(null); }

  function onKeyDown(e){
    if (!running) return;
    if (e.code === 'Tab') e.preventDefault();
    keys[e.code] = true;
    if (e.repeat) return;
    if (e.code === 'KeyW' && me.band < 2) me.band++;
    if (e.code === 'KeyS' && me.band > 0) me.band--;
    if (e.code === 'Digit1'){ me.altBand = 0; me.freeAlt = false; }
    if (e.code === 'Digit2'){ me.altBand = 1; me.freeAlt = false; }
    if (e.code === 'Digit3'){ me.altBand = 2; me.freeAlt = false; }
    if (e.code === 'KeyF') cycleLock();
    if (e.code === 'KeyE') fireMyMissile();
    if (e.code === 'KeyG') popMyFlares();
    if (e.code === 'KeyM'){ showTacMap = !showTacMap; sfx.lock(); }
    if (e.code === 'KeyV') cycleCamMode();
    if (e.code === 'KeyQ' || e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyB'){
      triggerPvpRoll();
    }
    if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyD' || e.code === 'ArrowRight'){
      const dir = (e.code === 'KeyD' || e.code === 'ArrowRight') ? 1 : -1;
      const now = performance.now();
      if (lastTapDir === dir && (now - lastTapAt) < 240){
        triggerPvpRoll(dir);
        lastTapDir = 0; lastTapAt = 0;
      } else {
        lastTapDir = dir; lastTapAt = now;
      }
    }
    if (e.code === 'KeyR') activateMySpecial();
    if (e.code === 'Escape'){
      if (showTacMap){ showTacMap = false; return; }
      p2p.endMatchLobby();
      stop();
      if (onExit) onExit();
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  }
  function onKeyUp(e){ keys[e.code] = false; }

  function frame(ts){
    if (!running) return;
    const dt = Math.max(0.001, Math.min(0.05, (ts - last) / 1000 || 0.016));
    last = ts;
    try {
      if (!paused) update(dt);
      renderer.render(scene, camera);
      drawHUD();
    } catch (err) {
      console.error('[pvp frame error]', err);
      if (hctx){
        hctx.fillStyle = 'rgba(20,8,10,0.9)'; hctx.fillRect(20, 20, VW - 40, 44);
        drawPixelText(hctx, 'PVP ERROR: ' + String(err && err.message || err).slice(0, 60), 28, 36, 1, '#FF8078', '#000');
      }
      running = false;
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function bindNetwork(){
    unsubs.forEach(u => u());
    unsubs = [];

    unsubs.push(p2p.on('roster', (list) => {
      if (!running) return;
      const keep = new Set();
      for (const r of list){
        if (r.id === myId) continue;
        keep.add(r.id);
        ensurePeer(r);
      }
      for (const [id, p] of peers.entries()){
        if (!p.isBot && !keep.has(id)) removePeer(id);
      }
    }));

    unsubs.push(p2p.on('state', (msg) => {
      if (!running) return;
      const pid = msg.botId || msg.id;
      if (!pid || pid === myId) return;
      if (msg.isBot && isHost) return;
      const p = ensurePeer({ id: pid, callsign: msg.cs, plane: msg.plane, team: msg.team, isBot: !!msg.isBot, x: msg.x, y: msg.y, z: msg.z, h: msg.h });
      p.tx = msg.x; p.ty = msg.y; p.tz = msg.z; p.th = msg.h; p.tb = msg.b || 0;
      if (typeof msg.vx === 'number') p.vx = msg.vx;
      if (typeof msg.vz === 'number') p.vz = msg.vz;
      if (typeof msg.spd === 'number') p.spd = msg.spd;
      p.lastRx = performance.now();
      p.hp = msg.hp; p.maxHp = msg.maxHp || 430; p.shield = msg.shd || 0; p.maxShield = msg.maxShd || p.maxShield || 115; p.alive = !!msg.alive;
      p.stealth = !!msg.stealth;
      if (typeof msg.k === 'number') p.kills = msg.k;
      if (typeof msg.d === 'number') p.deaths = msg.d;
      if (typeof msg.pts === 'number') p.pts = msg.pts;
      if (typeof msg.stk === 'number') p.streak = msg.stk;
    }));

    unsubs.push(p2p.on('event', (ev) => {
      if (!running || !ev) return;
      if (ev.kind === 'fire'){
        const fromId = ev.from;
        if (fromId === myId) return;
        const p = peers.get(fromId);
        const col = (p && isFriendly(p)) ? 0x63E0FF : 0xFF8078;
        spawnBullet(fromId, p ? p.team : 'red', new THREE.Vector3(ev.x, ev.y, ev.z), new THREE.Vector3(ev.vx, ev.vy, ev.vz), 8, col);
      } else if (ev.kind === 'missile'){
        const fromId = ev.from;
        if (fromId === myId) return;
        const p = peers.get(fromId);
        spawnMissileObj(fromId, p ? p.team : 'red', new THREE.Vector3(ev.x, ev.y, ev.z), new THREE.Vector3(ev.dx, ev.dy, ev.dz), ev.targetId);
        if (ev.targetId === myId) sfx.alarm();
      } else if (ev.kind === 'flare'){
        spawnFlareBurst(ev.x, ev.y, ev.z, ev.h || 0);
      } else if (ev.kind === 'pickup' && typeof ev.idx === 'number'){
        const pk = pickups[ev.idx];
        if (pk && pk.alive){
          pk.alive = false; pk.icon.visible = false; pk.beam.visible = false; pk.pad.material.opacity = 0.2;
          pk.respawnAt = curMap.pickupRespawn || 20;
          spawnShieldRing(pk.x, pk.y, pk.z, pk.col);
        }
      } else if (ev.kind === 'gate' && typeof ev.idx === 'number'){
        const gt = gateObjs[ev.idx];
        if (gt){ gt.cd = 10.0; gt.ringMat.color.setHex(0x4E5C6B); }
      } else if (ev.kind === 'hit' && ev.targetId === myId){
        applyLocalDamage(ev.dmg || 12, ev.from, ev.attackerName, ev.weapon);
      } else if (ev.kind === 'hit' && isHost && typeof ev.targetId === 'string' && ev.targetId.startsWith('bot_')){
        const bot = peers.get(ev.targetId);
        if (bot && bot.isBot) damageBot(bot, ev.dmg || 12, ev.from, ev.attackerName, ev.weapon);
      } else if (ev.kind === 'kill'){
        if (ev.killerId === myId){
          celebrateMyKill(ev.victimId, ev.victimName, ev.victimStreak || 0);
          sfx.boom();
        } else {
          const kp = peers.get(ev.killerId);
          if (kp && !kp.isBot){ kp.kills++; kp.pts += 15; kp.streak = (kp.streak || 0) + 1; }
          if (!firstBloodDone) firstBloodDone = true;
          updateLeaderChange();
        }
        const vp = peers.get(ev.victimId);
        if (vp){ vp.streak = 0; combat.blast(vp.x, vp.y, vp.z, 185); }
        addFeed((ev.killerName || 'PILOT') + ' [' + (ev.weapon || 'GUN') + '] ' + (ev.victimName || 'RIVAL'), ev.killerId === myId ? '#7FD08B' : '#FFE08A');
        checkMatchWin();
      } else if (ev.kind === 'leave'){
        removePeer(ev.from);
      } else if (ev.kind === 'hostLeft'){
        me.msg = 'HOST DISCONNECTED'; me.msgT = 2.5;
        setTimeout(() => { if (running){ stop(); if (onExit) onExit(); } }, 1500);
      } else if (ev.kind === 'matchEnd'){
        finishMatch(ev.reason || 'COMPLETE');
      }
    }));
  }

  function start(cfg){
    initThree();
    const st = p2p.getState();
    settings = Object.assign({ mode: 'ffa', map: 'canyon', bots: 2, killLimit: 10, timeLimit: 300 }, (cfg && cfg.settings) || st.settings || {});
    waveMode = settings.mode === 'waves';
    if (waveMode){ waveIdx = 0; waveT = 4; }
    buildArenaMap(settings.map || 'canyon');
    isHost = (st.role !== 'client');
    myId = st.myId || 'solo-host';
    myCallsign = (cfg && cfg.callsign) || (st.profile && st.profile.callsign) || 'PILOT';
    myPlaneId = (cfg && cfg.plane) || (st.profile && st.profile.plane) || 'kestrel';
    myTeam = (st.profile && st.profile.team) || 'blue';
    matchOver = false;
    matchTime = waveMode ? 999999 : (settings.timeLimit || 300);
    firstBloodDone = false; finalMinCalled = false; curLeaderId = '';
    me.kills = 0; me.deaths = 0; me.pts = 0; me.streak = 0; me.bestStreak = 0;
    me.multiCount = 0; me.multiTimer = 0; me.lastKillerId = ''; me.medal = null;
    me.specT = 0; me.specCd = 0; me.phaseT = 0; me.specialUses = 0;
    me.msg = ''; me.msgT = 0; me.terrainWarn = false; me.hitFlash = 0; me.hitMarkT = 0; me.shake = 0;
    me.pitch = 0; me.freeAlt = false; me.targetAltY = ALT[1];
    showTacMap = false;
    if (cfg && typeof cfg.camMode === 'number'){
      camMode = Math.max(0, Math.min(CAM_MODES.length - 1, cfg.camMode | 0));
    }
    camFovCur = camMode === 2 ? 68 : (camMode === 1 ? 60 : 40);
    camera.fov = camFovCur; camera.updateProjectionMatrix();
    touch.turn = 0; touch.gun = false; touch.burn = false;
    for (const k in killedByCount) delete killedByCount[k];
    for (const k in victimCounts) delete victimCounts[k];
    medalsEarned = []; nemesisSlain = 0;
    nemesisId = '';
    killFeed = []; dmgNums = [];
    bullets = [];
    if (bulletGeo) bulletGeo.setDrawRange(0, 0);
    trails.length = 0;
    if (trailGeo) trailGeo.setDrawRange(0, 0);
    for (const sr of shieldRings){ sr.life = 0; sr.mesh.visible = false; }
    for (const m of missiles){ scene.remove(m.sprite); m.sprite.material.dispose(); }
    missiles = [];
    for (const f of flares){ scene.remove(f.sprite); f.sprite.material.dispose(); }
    flares = [];
    for (const gt of gateObjs){ gt.cd = 0; gt.ringMat.color.setHex(0x63E0FF); }
    for (const pk of pickups){ pk.alive = true; pk.respawnAt = 0; pk.icon.visible = true; pk.beam.visible = true; pk.pad.material.opacity = 0.72; }
    clearAllPeers();

    mountMyPlane(myPlaneId, cfg && cfg.upgrades);
    respawnMe();
    for (const r of (st.roster || [])){
      if (r.id !== myId) ensurePeer(r);
    }
    if (isHost && !waveMode && (settings.bots || 0) > 0){
      const nBots = Math.min(15, Math.max(0, settings.bots | 0));
      const enemyTeam = myTeam === 'blue' ? 'red' : 'blue';
      let wingIdx = 0;
      const fx = Math.sin(me.h), fz = Math.cos(me.h);
      const rx = Math.cos(me.h), rz = -Math.sin(me.h);
      for (let i = 0; i < nBots; i++){
        // Strictly balanced teams: 1=1v1, 3=2v2, 5=3v3, 7=4v4, 11=6v6, 15=8v8!
        const team = (i % 2 === 0) ? enemyTeam : myTeam;
        const isWing = (settings.mode === 'tdm' && team === myTeam);
        let sx, sz, sh;
        if (isWing){
          const side = (wingIdx % 2 === 0 ? -1 : 1);
          const rank = Math.floor(wingIdx / 2) + 1;
          sx = me.x + rx * side * (112 * rank) + fx * (45 - 38 * rank);
          sz = me.z + rz * side * (112 * rank) + fz * (45 - 38 * rank);
          sh = me.h;
        } else {
          const sp = settings.mode === 'tdm' ? (enemyTeam === 'blue' ? SPAWNS[0] : SPAWNS[1]) : SPAWNS[(i + 1) % SPAWNS.length];
          sx = sp.x + ((i % 5) - 2) * 165;
          sz = sp.z + (Math.floor(i / 5) - 1) * 140;
          sh = sp.h;
        }
        ensurePeer({
          id: 'bot_' + i,
          callsign: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length],
          plane: BOT_PLANES[i % BOT_PLANES.length],
          team, isBot: true, wingSlot: isWing ? wingIdx++ : i,
          x: sx, y: ALT[1], z: sz, h: sh
        });
      }
    }
    bindNetwork();

    announcer.reset();
    announcer.preload();
    if (cfg && cfg.audio){
      announcer.setVolume((cfg.audio.master ?? 0.75) * (cfg.audio.comms ?? 0.85));
      announcer.setMuted(cfg.audio.commsMode === 'mute' || cfg.audio.commsMode === 'off' ||
      (cfg.audio.master != null && cfg.audio.announcer != null && cfg.audio.master * cfg.audio.announcer <= 0.01));
    }
    announcer.say('start', { priority: 3 });

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    running = true;
    paused = false;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop(){
    running = false;
    if (raf){ cancelAnimationFrame(raf); raf = 0; }
    if (scene){
      for (const m of missiles){ scene.remove(m.sprite); m.sprite.material.dispose(); }
      for (const f of flares){ scene.remove(f.sprite); f.sprite.material.dispose(); }
    }
    missiles = [];
    flares = [];
    if (combat) combat.reset();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    unsubs.forEach(u => u()); unsubs = [];
    keys = Object.create(null);
  }

  return {
    start,
    stop,
    isRunning: () => running,
    setTouchInput(patch){
      if (patch) Object.assign(touch, patch);
    },
    triggerTouch(act){
      if (!running) return;
      if (act === 'missile') fireMyMissile();
      else if (act === 'flare') popMyFlares();
      else if (act === 'special') activateMySpecial();
      else if (act === 'lock') cycleLock();
      else if (act === 'map'){ showTacMap = !showTacMap; sfx.lock(); }
      else if (act === 'cam'){ cycleCamMode(); }
      else if (act === 'alt'){ me.altBand = (me.altBand + 1) % 3; sfx.lock(); }
      else if (act === 'roll'){ triggerPvpRoll(touch.turn > 0.1 ? 1 : (touch.turn < -0.1 ? -1 : 0)); }
      else if (act === 'exit'){ p2p.endMatchLobby(); stop(); if (onExit) onExit(); }
    },
    getState: () => ({
      running, mode: settings.mode, map: curMap.id, mapName: curMap.name, arenaR: ARENA_R,
      mesaCount: MESAS.length, gateCount: BOOST_GATES.length, pickupCount: PICKUP_SPOTS.length,
      showTacMap, camMode, camModeName: CAM_MODES[camMode] || 'TACTICAL',
      activeBullets: bullets.length, activeTrails: trails.length,
      hasShadows: !!me.shadow && [...peers.values()].every(p => !!p.shadow),
      hasAllFlames: me.flames.length > 0 && [...peers.values()].every(p => p.flames && p.flames.length > 0),
      pickupsAlive: pickups.map(pk => pk.alive),
      myId, myCallsign, myTeam,
      sector: sectorAt(me.x, me.z),
      loadedModels: loadedModelCount(),
      specialName: (me.spec && me.spec.special) ? me.spec.special.name : '',
      specT: +me.specT.toFixed(2), specCd: +me.specCd.toFixed(2), specialUses: me.specialUses,
      x: Math.round(me.x), z: Math.round(me.z), hp: Math.round(me.hp), maxHp: me.maxHp, shield: Math.round(me.shield), maxShield: me.maxShield,
      rollDir: me.rollDir, rollT: +me.rollT.toFixed(3), rollSpin: +(me.rollSpin || 0).toFixed(3), rollCharges: me.rollCharges, rollChargesMax: me.rollChargesMax,
      bankZ: +(me.rig ? me.rig.bank.rotation.z : 0).toFixed(3),
      ehp: me.maxHp + me.maxShield, gunDmgBase: me.gunDmgBase, gunCdBase: me.gunCdBase, missileDmg: me.missileDmg, maxMissiles: me.maxMissiles, rollCdBase: me.rollCdBase,
      upgrades: { ...me.upgrades }, outCombatT: +me.outCombatT.toFixed(2),
      kills: me.kills, deaths: me.deaths, pts: me.pts, streak: me.streak,
      nemesisId, medal: me.medal ? me.medal.title : null,
      lastAnnouncer: announcer.lastCall(),
      peers: [...peers.values()].map(p => ({ id: p.id, callsign: p.callsign, isBot: p.isBot, team: p.team, tactic: p.tactic || '', flares: p.flares || 0, x: Math.round(p.x), z: Math.round(p.z), hp: Math.round(p.hp), maxHp: p.maxHp, shield: Math.round(p.shield || 0), alive: p.alive, kills: p.kills })),
      killFeed: killFeed.slice()
    }),
    debugSetLoadout(planeId, upgrades){
      if (planeId) myPlaneId = planeId;
      mountMyPlane(myPlaneId, upgrades || {});
      return { maxHp: me.maxHp, maxShield: me.maxShield, ehp: me.maxHp + me.maxShield, gunDmgBase: me.gunDmgBase, gunCdBase: me.gunCdBase, missileDmg: me.missileDmg, maxMissiles: me.maxMissiles, rollCdBase: me.rollCdBase };
    },
    debugFastForwardOutCombat(sec){
      me.outCombatT = (me.outCombatT || 0) + (sec || 6);
    },
    debugTriggerPickup(idx){
      const pk = pickups[idx];
      if (!pk || !pk.alive) return false;
      me.x = pk.x; me.z = pk.z;
      return true;
    },
    debugToggleTacMap(on){
      showTacMap = (on != null) ? !!on : !showTacMap;
    },
    debugInfo(){ return { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,

      programs: renderer.info.programs ? renderer.info.programs.length : -1,

      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },

    debugSetCamMode(m){
      camMode = Math.max(0, Math.min(CAM_MODES.length - 1, m | 0));
      try { localStorage.setItem('gw_cam_mode', String(camMode)); } catch(e){}
      return CAM_MODES[camMode];
    },
    debugTriggerBoost(){
      me.slipstreamT = 2.8; me.spd = 680;
    },
    debugActivateSpecial(){
      return activateMySpecial();
    },
    debugEndMatch(){
      finishMatch('QA COMPLETE');
    },
    debugFireAtPeer(targetId){
      const p = peers.get(targetId) || [...peers.values()][0];
      if (!p) return false;
      if (p.isBot && isHost){ damageBot(p, 320, myId, myCallsign, 'MSL'); return true; }
      p2p.sendEvent('hit', { targetId: p.id, dmg: 320, weapon: 'MSL', attackerName: myCallsign });
      return true;
    },
    debugHurtMe(dmg, attackerId){
      me.spawnProtT = 0;
      applyLocalDamage(dmg, attackerId || 'bot_0', 'BOT-APEX', 'MSL');
    },
    debugTeleport(x, z, h, y){
      me.x = x; me.z = z; if (h != null) me.h = h; if (y != null) me.y = y;
      camPos.set(me.x - Math.sin(me.h) * 395, me.y + 625, me.z - Math.cos(me.h) * 395);
      camLook.set(me.x + Math.sin(me.h) * 335, 0, me.z + Math.cos(me.h) * 335);
      camPosCur.copy(camPos); camLookCur.copy(camLook);
    },
    debugTestCover(ax, ay, az, bx, by, bz){
      return !!segmentHitsMountain(ax, ay, az, bx, by, bz, 4);
    },
    debugSpawnMissile(spec){
      const s = spec || {};
      const pos = new THREE.Vector3(s.x != null ? s.x : me.x, s.y != null ? s.y : me.y, s.z != null ? s.z : me.z);
      const dir = new THREE.Vector3(s.dx != null ? s.dx : 1, s.dy || 0, s.dz || 0);
      if (dir.lengthSq() < 1e-8) dir.set(1, 0, 0);
      spawnMissileObj(s.ownerId || myId, s.team || myTeam, pos, dir, s.targetId || null);
      const m = missiles[missiles.length - 1];
      if (s.life != null) m.life = s.life;
      if (s.vx != null) m.vel.set(s.vx, s.vy || 0, s.vz || 0);
      return missiles.length;
    },
    debugBlast(x, y, z, size){
      combat.blast(x, y == null ? 2 : y, z, size || 120);
      return true;
    },
    debugFx(){
      let sprites = 0, bright = 0, groundSprites = 0, rings = 0;
      scene.traverse(o => {
        if (o.isSprite){
          sprites++;
          const op = o.material && o.material.opacity != null ? o.material.opacity : 1;
          if (op > 0.25) bright++;
          if (o.position.y < 20) groundSprites++;
        } else if (o.isMesh && o.material && o.material.transparent && o.geometry && o.geometry.type === 'PlaneGeometry'){
          if (Math.abs(o.rotation.x + Math.PI / 2) < 0.2 && o.scale.x > 8) rings++;
        }
      });
      return {
        running, matchOver, paused,
        missiles: missiles.map(m => ({
          x: +m.pos.x.toFixed(1), y: +m.pos.y.toFixed(1), z: +m.pos.z.toFixed(1),
          spd: +m.vel.length().toFixed(1), life: +m.life.toFixed(2),
          owner: m.ownerId, target: m.targetId
        })),
        bullets: bullets.length, flares: flares.length,
        sprites, bright, groundSprites, rings
      };
    }
  };
}
