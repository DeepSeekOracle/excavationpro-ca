/* GLITCHWING PVP WARFARE ARENA (v1.8) — Serverless WebRTC P2P Dogfight Mode (2–6 pilots + AI bots).
   7.2x7.2 KM tactical Red-Rock Canyon Warfare map with 4 Canyon Escape Corridors, 4 Slipstream Boost Gates
   (lock-breaking escape rings), mesa line-of-sight missile cover, twin fortified airbases, East Refinery,
   West Outpost, 10 labeled tactical pickups (Repair, Shield, Missiles, Flares, Overcharge), extended-TTK
   220-290 HP + Shield dogfights, Arcade Medals / Killstreaks / Nemesis / Leader Crown, and Ring Announcer. */

import * as THREE from '../vendor/three.module.js';
import { getPlane, animateRotorcraft, setStealthVisual } from './planes.js?v=20261207d';
import { createCombat } from './combat.js?v=20261207d';
import { mesa as mesaMesh, radarTower, warehouse, fuelDepot, powerPlant } from './structures.js?v=20261207d';
import { sfx } from './sfx.js?v=20261207d';
import { announcer } from './announcer.js?v=20261207d';
import { drawPixelText, textWidth } from './wordmark.js?v=20261207d';

const VW = 640, VH = 360;
const ARENA_R = 3600;
const ALT = [64, 122, 188];
const ALT_NAMES = ['LOW', 'MID', 'HIGH'];
const BANDS = [
  { speed: 225, turn: 112, zoom: 1.05 },
  { speed: 380, turn: 76,  zoom: 1.00 },
  { speed: 565, turn: 46,  zoom: 0.93 },
];
const BOT_CALLSIGNS = ['BOT-APEX', 'BOT-VIPER', 'BOT-GHOST', 'BOT-HAWK'];
const BOT_PLANES = ['falcon', 'spectre', 'viper', 'valkyrie'];

// 6 wide tactical spawn approaches around North/South Airbases & flanking canyon mouths
const SPAWNS = [
  { x: 0, z: -2750, h: 0 },
  { x: 0, z:  2750, h: Math.PI },
  { x: -2450, z: -1350, h:  Math.PI * 0.32 },
  { x:  2450, z:  1350, h: -Math.PI * 0.68 },
  { x:  2450, z: -1350, h: -Math.PI * 0.32 },
  { x: -2450, z:  1350, h:  Math.PI * 0.68 },
];

// 16 Solid Red-Rock Mountains forming 4 canyon escape valleys, central ring chicanes & true 3D cover
// [x, z, width, height] — heights 168..238: LOW(64) & MID(122) must weave around all 16; HIGH(188) clears shorter peaks but must dodge the 8 towering 210–238 peaks!
const MESAS = [
  // Inner canyon ring peaks (4 corners around Central Gorge -> break locks & gun cover!)
  [-1040, -1040, 230, 172], [1040, -1040, 240, 215], [-1040, 1040, 240, 215], [1040, 1040, 230, 172],
  // Towering escape valley walls (frame the 4 diagonal high-speed canyon escape chutes)
  [-2080, -760, 265, 228],  [2080, -760, 265, 228],  [-2080, 760, 265, 228],  [2080, 760, 265, 228],
  [-760, -2060, 245, 170],  [760, -2060, 245, 170],  [-760, 2060, 245, 170],  [760, 2060, 245, 170],
  // Outer flank mountain massifs
  [-2520, -2120, 280, 238], [2520, -2120, 280, 238], [-2520, 2120, 280, 238], [2520, 2120, 280, 238],
];

// 4 Slipstream Boost Gates positioned inside the 4 canyon escape routes (fly through to surge + break missile locks!)
const BOOST_GATES = [
  { id: 'nw', name: 'NW ESCAPE GATE', x: -1620, z: -1620, ang:  Math.PI * 0.25 },
  { id: 'ne', name: 'NE ESCAPE GATE', x:  1620, z: -1620, ang: -Math.PI * 0.25 },
  { id: 'sw', name: 'SW ESCAPE GATE', x: -1620, z:  1620, ang: -Math.PI * 0.25 },
  { id: 'se', name: 'SE ESCAPE GATE', x:  1620, z:  1620, ang:  Math.PI * 0.25 },
];

// 10 Strategic Pickups: repairs on escape routes, shields at flank bases, missiles/flares & center overcharge
const PICKUP_SPOTS = [
  { x: -1450, z: -2250, kind: 'repair',     label: '+80 REPAIR',   col: 0x6CE08A, hex: '#6CE08A' },
  { x:  1450, z:  2250, kind: 'repair',     label: '+80 REPAIR',   col: 0x6CE08A, hex: '#6CE08A' },
  { x: -2420, z:     0, kind: 'shield',     label: '+55 SHIELD',   col: 0x63E0FF, hex: '#63E0FF' },
  { x:  2420, z:     0, kind: 'shield',     label: '+55 SHIELD',   col: 0x63E0FF, hex: '#63E0FF' },
  { x:  -920, z:     0, kind: 'missile',    label: '+3 MISSILES',  col: 0xFFB347, hex: '#FFB347' },
  { x:   920, z:     0, kind: 'missile',    label: '+3 MISSILES',  col: 0xFFB347, hex: '#FFB347' },
  { x:     0, z: -1420, kind: 'flare',      label: '+3 FLARES',    col: 0xFFD666, hex: '#FFD666' },
  { x:     0, z:  1420, kind: 'flare',      label: '+3 FLARES',    col: 0xFFD666, hex: '#FFD666' },
  { x:  -460, z:  -460, kind: 'overcharge', label: 'OVERCHARGE',   col: 0xE070FF, hex: '#E070FF' },
  { x:   460, z:   460, kind: 'overcharge', label: 'OVERCHARGE',   col: 0xE070FF, hex: '#E070FF' },
];

function angLerp(a, b, t){
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function sectorAt(x, z){
  const r = Math.hypot(x, z);
  if (r < 840) return 'CENTRAL GORGE';
  if (z < -2250 && Math.abs(x) < 900) return 'NORTH AIRBASE';
  if (z >  2250 && Math.abs(x) < 900) return 'SOUTH AIRBASE';
  if (x >  1950 && Math.abs(z) < 950) return 'EAST REFINERY';
  if (x < -1950 && Math.abs(z) < 950) return 'WEST OUTPOST';
  if (x < 0 && z < 0) return 'NW ESCAPE VALLEY';
  if (x > 0 && z < 0) return 'NE ESCAPE VALLEY';
  if (x < 0 && z > 0) return 'SW ESCAPE VALLEY';
  return 'SE ESCAPE VALLEY';
}

/* Exact 3-tier stepped radius of a mountain at altitude y (matches structures.js mesa() geometry!) */
function mountainRadiusAt(m, y){
  const mw = m[2], mh = m[3];
  if (y >= mh + 2) return 0;
  if (y < mh * 0.42) return mw * 0.54;
  if (y < mh * 0.74) return mw * 0.42;
  return mw * 0.30;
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

/* Crisp 1024x1024 Bayer-dithered tactical canyon warfare terrain texture */
function makeArenaFloorTex(){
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
  const PAL_CANYON = [
    [92, 48, 34], [124, 66, 44], [158, 88, 56], [186, 114, 70], [210, 144, 92], [228, 174, 118]
  ];
  const PAL_VALLEY = [
    [138, 108, 72], [166, 132, 88], [192, 158, 108], [214, 184, 132], [230, 206, 158]
  ];
  const PAL_BASIN = [
    [156, 144, 122], [182, 172, 148], [206, 198, 176], [226, 218, 198]
  ];

  const HALF = ARENA_R * 1.15;
  for (let py = 0; py < SZ; py++){
    const wz = ((py / SZ) * 2 - 1) * HALF;
    for (let px = 0; px < SZ; px++){
      const wx = ((px / SZ) * 2 - 1) * HALF;
      const r = Math.hypot(wx, wz);
      const n1 = vnoise(wx * 0.0014, wz * 0.0014);
      const n2 = vnoise(wx * 0.0042 + 17, wz * 0.0042 - 11);
      const fbm = n1 * 0.65 + n2 * 0.35;
      const bayer = (BAYER[py & 3][px & 3] / 16 - 0.5) * 0.14;

      // Diagonal escape canyon corridors (NW, NE, SW, SE winding sandy riverbeds)
      const diag1 = Math.abs(wx - wz) / 1.414;
      const diag2 = Math.abs(wx + wz) / 1.414;
      const wadiDist = Math.min(diag1, diag2) + (n1 - 0.5) * 260;

      let rgb;
      if (r > ARENA_R - 80){
        // Outer dark volcanic canyon cliff rim
        const k = Math.min(1, (r - (ARENA_R - 80)) / 320);
        rgb = [Math.round(86 - k * 34), Math.round(48 - k * 20), Math.round(38 - k * 14)];
      } else if (r < 780){
        // Sun-bleached Central Citadel Basin
        const t = Math.max(0, Math.min(0.999, fbm + bayer));
        rgb = PAL_BASIN[Math.floor(t * PAL_BASIN.length)];
      } else if (wadiDist < 260 && r > 650 && r < 3100){
        // Bright sandy escape valley floor (clearly marks escape routes from the air!)
        const t = Math.max(0, Math.min(0.999, 0.25 + fbm * 0.7 + bayer));
        rgb = PAL_VALLEY[Math.floor(t * PAL_VALLEY.length)];
      } else {
        // Layered terraced red-rock canyon ridges
        const ridge = Math.sin(r * 0.0045 + n1 * 4.0) * 0.22 + fbm * 0.78 + bayer;
        const t = Math.max(0, Math.min(0.999, ridge));
        rgb = PAL_CANYON[Math.floor(t * PAL_CANYON.length)];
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
  // Tactical supply highways linking Airbases, East Refinery, West Outpost & Central Basin
  g.strokeStyle = 'rgba(42,38,34,0.86)';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(toPx(0), toPx(-2950)); g.lineTo(toPx(0), toPx(2950));
  g.moveTo(toPx(-2650), toPx(0)); g.lineTo(toPx(2650), toPx(0));
  g.stroke();
  g.strokeStyle = 'rgba(235,190,96,0.75)';
  g.lineWidth = 1.5;
  g.setLineDash([8, 8]);
  g.beginPath();
  g.moveTo(toPx(0), toPx(-2400)); g.lineTo(toPx(0), toPx(2400));
  g.moveTo(toPx(-2300), toPx(0)); g.lineTo(toPx(2300), toPx(0));
  g.stroke();
  g.setLineDash([]);

  // North (BLUE) & South (RED) Airbase runways + aprons
  for (const [bz, accent] of [[-2800, '#63E0FF'], [2800, '#FF6254']]){
    const rx = toPx(-220), rz = toPx(bz - 360), rw = toPx(220) - rx, rh = toPx(bz + 360) - rz;
    g.fillStyle = '#343A42'; g.fillRect(rx, rz, rw, rh);
    g.strokeStyle = accent; g.lineWidth = 2; g.strokeRect(rx + 2, rz + 2, rw - 4, rh - 4);
    g.fillStyle = '#1F242A'; g.fillRect(toPx(-52), rz + 4, toPx(52) - toPx(-52), rh - 8);
    g.fillStyle = '#FFD666';
    for (let k = 0; k < 8; k++) g.fillRect(toPx(-4), rz + 10 + k * ((rh - 20) / 8), 3, 6);
  }

  // East Refinery & West Outpost concrete pads
  for (const [ox, col] of [[2420, '#FFB347'], [-2420, '#63E0FF']]){
    const x0 = toPx(ox - 260), y0 = toPx(-260), s = toPx(ox + 260) - x0;
    g.fillStyle = '#3A3E44'; g.fillRect(x0, y0, s, s);
    g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(x0 + 2, y0 + 2, s - 4, s - 4);
  }

  // Central Citadel ring painted tactical tarmac
  g.strokeStyle = 'rgba(99,224,255,0.65)'; g.lineWidth = 4;
  g.beginPath(); g.arc(toPx(0), toPx(0), toPx(755) - toPx(0), 0, Math.PI * 2); g.stroke();

  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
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

  let renderer, scene, camera, hud, hctx, combat, beaconRing;
  let inited = false, running = false, paused = false, raf = 0, last = 0;
  let keys = Object.create(null);
  let unsubs = [];

  let settings = { mode: 'ffa', bots: 2, killLimit: 10, timeLimit: 300 };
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
    band: 1, altBand: 1, spd: 380, hp: 240, maxHp: 240, shield: 0, maxShield: 80,
    alive: true, respawnT: 0, spawnProtT: 0, outCombatT: 0, terrainCd: 0, terrainWarn: false, burn: 1, slipstreamT: 0,
    missiles: 6, maxMissiles: 6, flares: 6, maxFlares: 6,
    gunCd: 0, mslCd: 0, flareCd: 0, rollT: 0, rollCd: 0, rollDir: 1,
    stealthT: 0, stealthCd: 0, overchargeT: 0,
    kills: 0, deaths: 0, pts: 0, streak: 0, bestStreak: 0,
    multiCount: 0, multiTimer: 0, lastKillerId: '',
    lockId: null, shake: 0, hitFlash: 0, msg: '', msgT: 0,
    medal: null, // { title, sub, col, life }
    rig: null, flames: []
  };

  // Nemesis tracker: peerId -> consecutive unanswered deaths to that peer
  const killedByCount = Object.create(null);
  let nemesisId = '';

  const peers = new Map();
  let bullets = [];
  let missiles = [];
  let flares = [];
  let pickups = [];
  let gateObjs = [];
  let killFeed = [];
  let dmgNums = [];

  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const camPosCur = new THREE.Vector3(), camLookCur = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  let MSL_TEX = null, FLR_TEX = null, FLAME_TEX = null;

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
    renderer.setPixelRatio(1);
    renderer.setSize(VW, VH, false);
    THREE.ColorManagement.enabled = false;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    scene = new THREE.Scene();
    const haze = 0xB86A4C;
    scene.background = new THREE.Color(haze);
    scene.fog = new THREE.Fog(haze, 1300, 3800);
    camera = new THREE.PerspectiveCamera(38, VW / VH, 6, 7200);

    // High-res tactical canyon floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_R * 2.3, ARENA_R * 2.3),
      new THREE.MeshBasicMaterial({ map: makeArenaFloorTex(), fog: true })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // 16 Solid Red-Rock Mountains (biome 3 = rich terracotta red rock!)
    for (let i = 0; i < MESAS.length; i++){
      const [mx, mz, mw, mh] = MESAS[i];
      const m = mesaMesh(mw, mh, mw, 100 + i * 37, 3);
      m.position.set(mx, 0, mz);
      scene.add(m);
    }

    // Twin North & South Airbase structures (hangars, fuel depots, radar towers)
    for (const tz of [-2800, 2800]){
      const rt = radarTower(46, 46, 21 + Math.abs(tz));
      rt.position.set(170, 0, tz);
      scene.add(rt);
      const wh = warehouse(92, 64, 34, 41 + Math.abs(tz));
      wh.position.set(-155, 0, tz - 120);
      scene.add(wh);
      const fd = fuelDepot(64, 64, 73 + Math.abs(tz));
      fd.position.set(-155, 0, tz + 140);
      scene.add(fd);
    }

    // East Refinery & West Radar Outpost landmarks
    const eastPlant = powerPlant(110, 96, 305);
    eastPlant.position.set(2480, 0, -110);
    scene.add(eastPlant);
    const eastFuel = fuelDepot(78, 78, 319);
    eastFuel.position.set(2440, 0, 125);
    scene.add(eastFuel);
    const westRadar = radarTower(58, 58, 411);
    westRadar.position.set(-2460, 0, -90);
    scene.add(westRadar);
    const westWh = warehouse(100, 70, 38, 427);
    westWh.position.set(-2440, 0, 115);
    scene.add(westWh);

    // 4 Glowing Slipstream Boost Gates inside the 4 escape valleys
    gateObjs = BOOST_GATES.map((gt) => {
      const grp = new THREE.Group();
      grp.position.set(gt.x, ALT[1], gt.z);
      grp.rotation.y = gt.ang;
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x63E0FF, side: THREE.DoubleSide, transparent: true, opacity: 0.85, fog: true });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(82, 8, 6, 18), ringMat);
      grp.add(ring);
      const innerMat = new THREE.MeshBasicMaterial({ color: 0xFFD666, side: THREE.DoubleSide, transparent: true, opacity: 0.45, fog: true });
      const inner = new THREE.Mesh(new THREE.TorusGeometry(62, 4, 6, 16), innerMat);
      grp.add(inner);
      scene.add(grp);
      return { ...gt, grp, ring, inner, ringMat, cd: 0 };
    });

    // Central Citadel Beacon Ring & Spire
    beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(720, 765, 48),
      new THREE.MeshBasicMaterial({ color: 0x63E0FF, side: THREE.DoubleSide, transparent: true, opacity: 0.55, fog: true })
    );
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 5;
    scene.add(beaconRing);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(8, 22, 260, 8),
      new THREE.MeshBasicMaterial({ color: 0x63E0FF, transparent: true, opacity: 0.34, fog: true })
    );
    spire.position.y = 130;
    scene.add(spire);

    combat = createCombat(scene);
    MSL_TEX = makeSpriteTex('#E0574C', '#FFD666', 12);
    FLR_TEX = makeSpriteTex('#FFB347', '#FFFFFF', 14);

    // 10 High-Visibility Tactical Pickups (ground ring + beacon beam + rotating crystal)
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
      scene.add(grp);
      return { ...p, y: ALT[1], grp, pad, beam, icon, alive: true, respawnAt: 0 };
    });

    hud = document.getElementById('pvpHud');
    hctx = hud.getContext('2d');
    hud.width = VW; hud.height = VH;
  }

  function buildPlayerRig(planeId, attachFlames){
    const spec = getPlane(planeId);
    const rig = spec.build();
    scene.add(rig.group);
    const fls = [];
    if (attachFlames){
      const fGeo = new THREE.PlaneGeometry(9, 22);
      fGeo.translate(0, -11, 0);
      fGeo.rotateX(Math.PI / 2);
      const nozzles = spec.nozzles || [[-6.5, -1.5, -28], [6.5, -1.5, -28]];
      for (const [nx, ny, nz] of nozzles){
        const f = new THREE.Mesh(fGeo.clone(), new THREE.MeshBasicMaterial({
          map: flameTex(), transparent: true, depthWrite: false,
          blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true, opacity: 0.65
        }));
        f.position.set(nx, ny, nz);
        f.renderOrder = 3;
        rig.bank.add(f);
        fls.push(f);
      }
      fGeo.dispose();
    }
    return { rig, spec, flames: fls };
  }

  function mountMyPlane(planeId){
    if (me.rig){ scene.remove(me.rig.group); me.rig = null; me.flames = []; }
    const built = buildPlayerRig(planeId, true);
    me.rig = built.rig;
    me.flames = built.flames;
    me.spec = built.spec;
    // Extended dogfight hull: 220..290 HP so battles reward maneuvering & escapes!
    me.maxHp = Math.round(220 + (built.spec.maxHp - 100) * 1.15);
    me.hp = me.maxHp;
    me.shield = 0;
  }

  function ensurePeer(info){
    let p = peers.get(info.id);
    if (!p){
      const built = buildPlayerRig(info.plane || 'kestrel', false);
      const botMax = Math.round(215 + (built.spec.maxHp - 100) * 0.9);
      p = {
        id: info.id,
        callsign: info.callsign || 'PILOT',
        planeId: info.plane || 'kestrel',
        team: info.team || 'red',
        isBot: !!info.isBot,
        x: info.x || 0, y: info.y || ALT[1], z: info.z || 2200,
        tx: info.x || 0, ty: info.y || ALT[1], tz: info.z || 2200,
        h: info.h || Math.PI, th: info.h || Math.PI,
        bank: 0, tb: 0, spd: 360,
        hp: botMax, maxHp: botMax, shield: 0, alive: true, respawnT: 0,
        stealth: false, kills: 0, deaths: 0, pts: 0, streak: 0,
        rig: built.rig, spec: built.spec,
        gunCd: 0.4, mslCd: 5 + Math.random() * 4
      };
      peers.set(info.id, p);
    } else {
      if (info.callsign) p.callsign = info.callsign;
      if (info.team) p.team = info.team;
      if (info.plane && info.plane !== p.planeId){
        scene.remove(p.rig.group);
        const built = buildPlayerRig(info.plane, false);
        p.rig = built.rig; p.spec = built.spec; p.planeId = info.plane;
      }
    }
    return p;
  }

  function removePeer(id){
    const p = peers.get(id);
    if (!p) return;
    if (p.rig) scene.remove(p.rig.group);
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
    me.hp = me.maxHp; me.shield = 0; me.alive = true; me.respawnT = 0;
    me.spawnProtT = 2.2; me.outCombatT = 0; me.slipstreamT = 0;
    me.burn = 1; me.missiles = me.maxMissiles; me.flares = me.maxFlares;
    me.rollT = 0; me.stealthT = 0; me.overchargeT = 0;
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
    const geo = new THREE.BufferGeometry().setFromPoints([pos.clone(), pos.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: colHex || 0xFFE9A8, fog: true });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    bullets.push({ ownerId, ownerTeam, pos: pos.clone(), vel: vel.clone(), dmg, life: 0.72, line });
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
      const vel = new THREE.Vector3(-fx * 90 + rx * s * 3.5, -24, -fz * 90 + rz * s * 3.5);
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
      if (d < 1350 && (dx / d) * fx + (dz / d) * fz > 0.84 && !losBlockedByMesa(me.x, me.y, me.z, lockP.x, lockP.y, lockP.z)){
        dir.set(lockP.x - origin.x, lockP.y - origin.y, lockP.z - origin.z).normalize();
      }
    }
    const mult = (me.overchargeT > 0 ? 1.35 : 1.0) * (me.stealthT > 0 ? 1.2 : 1.0);
    const dmg = Math.round(11 * mult);
    const vel = dir.multiplyScalar(2350);
    spawnBullet(myId, myTeam, origin, vel, dmg, me.overchargeT > 0 ? 0xE070FF : 0xFFE9A8);
    sfx.gun();
    p2p.sendEvent('fire', { x: Math.round(origin.x), y: Math.round(origin.y), z: Math.round(origin.z), vx: Math.round(vel.x), vy: Math.round(vel.y), vz: Math.round(vel.z) });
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

    if (medalTitle) showMedal(medalTitle, medalSub, medalCol);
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
    if (!me.alive || (!isTerrain && (me.rollT > 0 || me.spawnProtT > 0))) return;
    me.outCombatT = 0;
    let eff = Math.round(dmg * ((!isTerrain && me.stealthT > 0) ? 0.55 : 1.0));
    if (me.shield > 0 && !isTerrain){
      const absorbed = Math.min(me.shield, eff);
      me.shield -= absorbed;
      eff -= absorbed;
      if (absorbed > 0) addDmg(me.x, me.y + 22, me.z, '-' + absorbed + ' SHD', '#63E0FF');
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
    bot.hp -= dmg;
    addDmg(bot.x, bot.y + 16, bot.z, String(Math.round(dmg)), '#FFE08A');
    if (bot.hp <= 0){
      const prevStreak = bot.streak || 0;
      bot.hp = 0; bot.alive = false; bot.deaths++; bot.streak = 0; bot.respawnT = 3.8;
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
      onMatchEnd({
        mode: settings.mode,
        won,
        reason,
        kills: me.kills,
        deaths: me.deaths,
        pts: me.pts,
        bestStreak: me.bestStreak,
        pointsEarned: ptsEarned,
        standings,
        plane: me.spec ? me.spec.name : 'KESTREL PX-01'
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

  function updateBots(dt){
    if (!isHost) return;
    for (const b of peers.values()){
      if (!b.isBot) continue;
      if (!b.alive){
        b.respawnT -= dt;
        if (b.respawnT <= 0){
          const sp = pickSafeSpawn(b.team);
          b.x = sp.x; b.z = sp.z; b.y = ALT[1]; b.h = sp.h;
          b.hp = b.maxHp; b.alive = true; b.streak = 0;
          if (b.rig) b.rig.group.visible = true;
        }
        continue;
      }
      // Damaged bots break off toward nearest live Repair pickup (genuine chase behavior!)
      let goalX = 0, goalZ = 0, tgt = null, bestD = 1e9;
      if (b.hp < b.maxHp * 0.35){
        const rep = pickups.find(pk => pk.alive && pk.kind === 'repair');
        if (rep){ goalX = rep.x; goalZ = rep.z; }
      }
      if (me.alive && !(settings.mode === 'tdm' && b.team === myTeam) && !me.stealthT){
        const d = Math.hypot(me.x - b.x, me.z - b.z);
        if (d < bestD){ bestD = d; tgt = { id: myId, x: me.x, y: me.y, z: me.z, team: myTeam }; }
      }
      for (const o of peers.values()){
        if (o === b || !o.alive || o.stealth) continue;
        if (settings.mode === 'tdm' && o.team === b.team) continue;
        const d = Math.hypot(o.x - b.x, o.z - b.z);
        if (d < bestD){ bestD = d; tgt = o; }
      }
      if (!goalX && !goalZ){
        goalX = (settings.mode === 'kotc' && (!tgt || bestD > 1300)) ? 0 : (tgt ? tgt.x : 0);
        goalZ = (settings.mode === 'kotc' && (!tgt || bestD > 1300)) ? 0 : (tgt ? tgt.z : 0);
      }
      // Steer around solid mountains — and take real crash damage if forced into a cliff!
      for (const m of MESAS){
        const rM = mountainRadiusAt(m, b.y);
        if (rM <= 0) continue;
        const dm = Math.hypot(b.x - m[0], b.z - m[1]);
        if (dm < rM + 165){
          goalX = b.x + (b.x - m[0]) * 3;
          goalZ = b.z + (b.z - m[1]) * 3;
          break;
        }
      }
      const wantH = Math.atan2(goalX - b.x, goalZ - b.z);
      let diff = (wantH - b.h) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = 1.48;
      const stepH = Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
      b.h += stepH;
      b.bank = THREE.MathUtils.lerp(b.bank, -Math.sign(stepH) * 0.65, dt * 5);
      const spd = 345;
      b.x += Math.sin(b.h) * spd * dt;
      b.z += Math.cos(b.h) * spd * dt;
      // Check solid mountain crash for AI bots!
      for (const m of MESAS){
        const rM = mountainRadiusAt(m, b.y);
        if (rM <= 0) continue;
        const dx = b.x - m[0], dz = b.z - m[1], dm = Math.hypot(dx, dz);
        if (dm < rM + 18 && dm > 0.1){
          b.x = m[0] + (dx / dm) * (rM + 22);
          b.z = m[1] + (dz / dm) * (rM + 22);
          combat.blast(b.x, b.y, b.z, 95);
          damageBot(b, 90, 'terrain', 'MOUNTAIN', 'MOUNTAIN');
          break;
        }
      }
      if (!b.alive) continue;
      const r = Math.hypot(b.x, b.z);
      if (r > ARENA_R - 220){ b.h = Math.atan2(-b.x, -b.z); }
      b.y = THREE.MathUtils.lerp(b.y, tgt ? tgt.y : ALT[1], dt * 1.5);
      b.tx = b.x; b.ty = b.y; b.tz = b.z; b.th = b.h; b.tb = b.bank;

      // Bot shooting (true 3D mountain LOS cover!)
      b.gunCd -= dt; b.mslCd -= dt;
      const clearLOS = tgt && !losBlockedByMesa(b.x, b.y, b.z, tgt.x, tgt.y, tgt.z);
      if (clearLOS && bestD < 860 && Math.abs(diff) < 0.28 && b.gunCd <= 0){
        b.gunCd = 0.45;
        const dir = new THREE.Vector3(tgt.x - b.x, tgt.y - b.y, tgt.z - b.z).normalize();
        const origin = new THREE.Vector3(b.x + dir.x * 38, b.y, b.z + dir.z * 38);
        const vel = dir.multiplyScalar(2100);
        spawnBullet(b.id, b.team, origin, vel, 7, 0xFF7870);
        p2p.sendEvent('fire', { from: b.id, x: Math.round(origin.x), y: Math.round(origin.y), z: Math.round(origin.z), vx: Math.round(vel.x), vy: Math.round(vel.y), vz: Math.round(vel.z) });
      }
      if (clearLOS && bestD < 1400 && bestD > 340 && Math.abs(diff) < 0.42 && b.mslCd <= 0){
        b.mslCd = 12 + Math.random() * 5;
        const dir = new THREE.Vector3(tgt.x - b.x, tgt.y - b.y, tgt.z - b.z).normalize();
        const pos = new THREE.Vector3(b.x + dir.x * 26, b.y, b.z + dir.z * 26);
        spawnMissileObj(b.id, b.team, pos, dir, tgt.id);
        p2p.sendEvent('missile', { from: b.id, x: Math.round(pos.x), y: Math.round(pos.y), z: Math.round(pos.z), dx: +dir.x.toFixed(3), dy: +dir.y.toFixed(3), dz: +dir.z.toFixed(3), targetId: tgt.id });
      }
    }
  }

  function updateProjectiles(dt){
    for (let i = bullets.length - 1; i >= 0; i--){
      const b = bullets[i];
      b.life -= dt;
      const px0 = b.pos.x, py0 = b.pos.y, pz0 = b.pos.z;
      b.pos.addScaledVector(b.vel, dt);
      let hit = false;
      // Swept-segment solid mountain check: bullets NEVER pass through canyon mountains!
      const mHit = segmentHitsMountain(px0, py0, pz0, b.pos.x, b.pos.y, b.pos.z, 4);
      if (mHit){
        hit = true;
        combat.puff(mHit.x, mHit.y, mHit.z, 14, 0.55);
      }
      const isBotBullet = typeof b.ownerId === 'string' && b.ownerId.startsWith('bot_');
      if (!hit && isBotBullet && me.alive && !(settings.mode === 'tdm' && b.ownerTeam === myTeam)){
        if (Math.hypot(b.pos.x - me.x, b.pos.y - me.y, b.pos.z - me.z) < 36){
          applyLocalDamage(b.dmg, b.ownerId, peers.get(b.ownerId)?.callsign, 'GUN');
          hit = true;
        }
      }
      if (!hit && b.ownerId === myId){
        for (const p of peers.values()){
          if (!p.alive || isFriendly(p)) continue;
          if (Math.hypot(b.pos.x - p.x, b.pos.y - p.y, b.pos.z - p.z) < 42){
            sfx.hit();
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
          if (Math.hypot(b.pos.x - p.x, b.pos.y - p.y, b.pos.z - p.z) < 40){
            damageBot(p, b.dmg, b.ownerId, peers.get(b.ownerId)?.callsign, 'GUN');
            hit = true;
            break;
          }
        }
      }
      const pa = b.line.geometry.attributes.position;
      pa.setXYZ(0, b.pos.x, b.pos.y, b.pos.z);
      pa.setXYZ(1, b.pos.x - b.vel.x * 0.025, b.pos.y - b.vel.y * 0.025, b.pos.z - b.vel.z * 0.025);
      pa.needsUpdate = true;
      if (hit || b.life <= 0){
        scene.remove(b.line); b.line.geometry.dispose(); b.line.material.dispose();
        bullets.splice(i, 1);
      }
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
        const want = new THREE.Vector3(tx - m.pos.x, ty - m.pos.y, tz - m.pos.z).normalize().multiplyScalar(650);
        m.vel.lerp(want, Math.min(1, dt * (m.decoy ? 4.5 : 2.35)));
      }
      const mx0 = m.pos.x, my0 = m.pos.y, mz0 = m.pos.z;
      m.pos.addScaledVector(m.vel, dt);
      m.sprite.position.copy(m.pos);
      if (Math.random() < 0.65) combat.puff(m.pos.x, m.pos.y, m.pos.z, 12, 0.5);

      let boom = m.life <= 0;
      // Swept-segment solid mountain interception!
      if (!boom){
        const mHit = segmentHitsMountain(mx0, my0, mz0, m.pos.x, m.pos.y, m.pos.z, 8);
        if (mHit){
          boom = true;
          m.pos.set(mHit.x, mHit.y, mHit.z);
          if (m.targetId === myId && !m.decoy){
            me.msg = 'MISSILE EXPLODED ON MOUNTAIN WALL!'; me.msgT = 1.7;
          }
        }
      }
      const isBotMsl = typeof m.ownerId === 'string' && m.ownerId.startsWith('bot_');
      if (!boom && m.decoy && Math.hypot(m.pos.x - tx, m.pos.y - ty, m.pos.z - tz) < 36) boom = true;
      if (!boom && !m.decoy && m.targetId === myId && me.alive && Math.hypot(m.pos.x - me.x, m.pos.y - me.y, m.pos.z - me.z) < 42){
        if (isBotMsl) applyLocalDamage(36, m.ownerId, peers.get(m.ownerId)?.callsign, 'MSL');
        boom = true;
      }
      if (!boom && !m.decoy && m.ownerId === myId && m.targetId !== myId){
        const tp = peers.get(m.targetId);
        if (tp && tp.alive && Math.hypot(m.pos.x - tp.x, m.pos.y - tp.y, m.pos.z - tp.z) < 46){
          sfx.hit();
          if (tp.isBot && isHost) damageBot(tp, 46, myId, myCallsign, 'MSL');
          else {
            addDmg(tp.x, tp.y + 18, tp.z, '46', '#FFD666');
            p2p.sendEvent('hit', { targetId: tp.id, dmg: 46, weapon: 'MSL', attackerName: myCallsign });
          }
          boom = true;
        }
      }
      if (boom){
        combat.blast(m.pos.x, m.pos.y, m.pos.z, 88);
        scene.remove(m.sprite); m.sprite.material.dispose();
        missiles.splice(i, 1);
      }
    }

    // Flares
    for (let i = flares.length - 1; i >= 0; i--){
      const f = flares[i];
      f.life -= dt;
      f.vel.multiplyScalar(Math.max(0, 1 - dt * 1.4));
      f.pos.addScaledVector(f.vel, dt);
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

  function update(dt){
    if (matchOver) return;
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
      // Out-of-combat light field patch up to 45% hull after 7.5s safe escape!
      if (me.outCombatT >= 7.5 && me.hp < me.maxHp * 0.45){
        me.hp = Math.min(me.maxHp * 0.45, me.hp + 5 * dt);
      }

      let turn = pad ? pad.turn : 0;
      if (keys.KeyA || keys.ArrowLeft) turn -= 1;
      if (keys.KeyD || keys.ArrowRight) turn += 1;
      turn = Math.max(-1, Math.min(1, turn));
      const bnd = BANDS[me.band];
      const wantBurn = !!(keys.ShiftLeft || keys.ShiftRight || (pad && pad.burn)) && me.burn > 0.05;
      const spdMult = me.spec ? (me.spec.moveSpd / 152) : 1.0;
      const turnMult = me.spec ? (me.spec.handling / 76) : 1.0;
      const slipMult = me.slipstreamT > 0 ? 1.38 : 1.0;
      const targetSpd = (wantBurn ? 625 : bnd.speed) * Math.min(1.16, Math.max(0.90, spdMult)) * slipMult;
      me.spd = THREE.MathUtils.lerp(me.spd, targetSpd, dt * 4.5);
      if (wantBurn && me.slipstreamT <= 0) me.burn = Math.max(0, me.burn - dt * 0.30);
      else me.burn = Math.min(1, me.burn + dt * 0.24);

      const turnRate = (bnd.turn * Math.PI / 180) * Math.min(1.16, Math.max(0.90, turnMult));
      me.h -= turn * turnRate * dt;
      me.bank = THREE.MathUtils.lerp(me.bank, turn * 0.72, dt * 6);
      me.y = THREE.MathUtils.lerp(me.y, ALT[me.altBand], dt * 4);

      const fx = Math.sin(me.h), fz = Math.cos(me.h);
      me.x += fx * me.spd * dt;
      me.z += fz * me.spd * dt;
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
            const scrapeDmg = Math.round(42 + intoWall * 38);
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
      me.rollCd = Math.max(0, me.rollCd - dt);
      if (me.stealthT > 0){ me.stealthT = Math.max(0, me.stealthT - dt); if (me.stealthT === 0) me.stealthCd = 16; }
      else me.stealthCd = Math.max(0, me.stealthCd - dt);
      me.overchargeT = Math.max(0, me.overchargeT - dt);

      if ((keys.Space || (pad && pad.gun)) && me.gunCd <= 0){ fireMyGun(); me.gunCd = 0.085; }

      // Update local 3D jet visual
      if (me.rig){
        me.rig.group.position.set(me.x, me.y, me.z);
        me.rig.group.rotation.y = me.h;
        me.rig.bank.rotation.z = me.bank + (me.rollT > 0 ? (me.rollT / 0.55) * Math.PI * 2 * me.rollDir : 0);
        if (me.spec && me.spec.isChopper){
          animateRotorcraft(me.rig.group, dt, { rpm: wantBurn ? 1.45 : 1.05, firing: !!(keys.Space || (pad && pad.gun)) });
          setStealthVisual(me.rig.group, me.stealthT > 0, performance.now() * 0.001);
        }
        const fScale = (wantBurn || me.slipstreamT > 0) ? 1.75 : (0.65 + me.band * 0.25);
        for (const f of me.flames) f.scale.set(1, fScale, 1);
      }

      // 4 Slipstream Boost Gates (escape corridors: speed burst + breaks active missile locks!)
      for (const gt of gateObjs){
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
          let broken = 0;
          for (const m of missiles){
            if (m.targetId === myId && !m.decoy){ m.decoy = new THREE.Vector3(gt.x, 20, gt.z); m.life = Math.min(m.life, 0.7); broken++; }
          }
          sfx.pickup();
          me.msg = broken > 0 ? 'SLIPSTREAM ESCAPE! MISSILE LOCK BROKEN!' : 'SLIPSTREAM BOOST SURGE!';
          me.msgT = 2.0;
        }
      }

      // 10 Tactical Pickups
      for (const pk of pickups){
        if (!pk.alive){
          pk.respawnAt -= dt;
          if (pk.respawnAt <= 0){ pk.alive = true; pk.icon.visible = true; pk.beam.visible = true; pk.pad.material.opacity = 0.72; }
          continue;
        }
        pk.icon.rotation.y += dt * 2.4;
        pk.icon.position.y = pk.y + Math.sin(performance.now() * 0.004 + pk.x) * 9;
        if (Math.hypot(pk.x - me.x, pk.z - me.z) < 88){
          pk.alive = false; pk.icon.visible = false; pk.beam.visible = false; pk.pad.material.opacity = 0.2; pk.respawnAt = 20;
          sfx.pickup();
          if (pk.kind === 'repair'){ me.hp = Math.min(me.maxHp, me.hp + 80); me.msg = '+80 HULL REPAIRED'; }
          else if (pk.kind === 'shield'){ me.shield = Math.min(me.maxShield, me.shield + 55); me.msg = '+55 ENERGY SHIELD'; }
          else if (pk.kind === 'missile'){ me.missiles = Math.min(me.maxMissiles, me.missiles + 3); me.msg = '+3 SIDEWINDERS'; }
          else if (pk.kind === 'flare'){ me.flares = Math.min(me.maxFlares, me.flares + 3); me.msg = '+3 COUNTERMEASURE FLARES'; }
          else { me.overchargeT = 10; me.msg = 'OVERCHARGE ACTIVE (+35% DMG · 10S)'; }
          me.msgT = 1.9;
        }
      }

      // King of the Canyon capture tick
      if (settings.mode === 'kotc'){
        kotcAcc += dt;
        if (kotcAcc >= 0.5){
          kotcAcc = 0;
          const insideMe = Math.hypot(me.x, me.z) < 765;
          let hostilesIn = 0;
          for (const p of peers.values()){
            if (p.alive && !isFriendly(p) && Math.hypot(p.x, p.z) < 765) hostilesIn++;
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
      me.respawnT -= dt;
      if (me.respawnT <= 0) respawnMe();
    }

    // Bots & remote peer interpolation
    updateBots(dt);
    for (const p of peers.values()){
      if (!p.isBot){
        p.x = THREE.MathUtils.lerp(p.x, p.tx, Math.min(1, dt * 12));
        p.y = THREE.MathUtils.lerp(p.y, p.ty, Math.min(1, dt * 12));
        p.z = THREE.MathUtils.lerp(p.z, p.tz, Math.min(1, dt * 12));
        p.h = angLerp(p.h, p.th, Math.min(1, dt * 12));
        p.bank = THREE.MathUtils.lerp(p.bank, p.tb, Math.min(1, dt * 10));
      }
      if (p.rig){
        p.rig.group.visible = !!p.alive;
        p.rig.group.position.set(p.x, p.y, p.z);
        p.rig.group.rotation.y = p.h;
        p.rig.bank.rotation.z = p.bank;
        if (p.spec && p.spec.isChopper){
          animateRotorcraft(p.rig.group, dt, { rpm: 1.1 });
          setStealthVisual(p.rig.group, !!p.stealth, performance.now() * 0.001);
        }
      }
    }

    updateProjectiles(dt);
    updateLock();
    combat.update(dt, { targets: [], onBlast: () => {} });

    // Camera follow
    const fx = Math.sin(me.h), fz = Math.cos(me.h);
    const zm = BANDS[me.band].zoom * (me.slipstreamT > 0 ? 0.91 : 1.0);
    camPos.set(me.x - fx * 395 * zm, me.y + 625 * zm, me.z - fz * 395 * zm);
    camLook.set(me.x + fx * 335, 0, me.z + fz * 335);
    camPosCur.lerp(camPos, 1 - Math.exp(-5 * dt));
    camLookCur.lerp(camLook, 1 - Math.exp(-7.5 * dt));
    camera.position.copy(camPosCur);
    if (me.shake > 0){
      me.shake = Math.max(0, me.shake - dt * 2.5);
      camera.position.x += (Math.random() - 0.5) * me.shake * 5;
      camera.position.z += (Math.random() - 0.5) * me.shake * 5;
    }
    camera.lookAt(camLookCur);

    if (me.hitFlash > 0) me.hitFlash = Math.max(0, me.hitFlash - dt * 2.2);
    if (me.msgT > 0) me.msgT = Math.max(0, me.msgT - dt);
    for (let i = killFeed.length - 1; i >= 0; i--){
      killFeed[i].life -= dt;
      if (killFeed[i].life <= 0) killFeed.splice(i, 1);
    }
    for (let i = dmgNums.length - 1; i >= 0; i--){
      dmgNums[i].life -= dt; dmgNums[i].y += dmgNums[i].vy * dt;
      if (dmgNums[i].life <= 0) dmgNums.splice(i, 1);
    }

    // 20 Hz P2P state broadcast
    sendAcc += dt;
    if (sendAcc >= 0.05){
      sendAcc = 0;
      p2p.sendState({
        x: Math.round(me.x), y: Math.round(me.y), z: Math.round(me.z),
        h: +me.h.toFixed(3), b: +me.bank.toFixed(2),
        hp: Math.round(me.hp), maxHp: me.maxHp, shd: Math.round(me.shield), alive: me.alive,
        stealth: me.stealthT > 0, team: myTeam, plane: myPlaneId,
        cs: myCallsign, k: me.kills, d: me.deaths, pts: me.pts, stk: me.streak
      });
      if (isHost){
        for (const bot of peers.values()){
          if (!bot.isBot) continue;
          p2p.sendState({
            botId: bot.id, x: Math.round(bot.x), y: Math.round(bot.y), z: Math.round(bot.z),
            h: +bot.h.toFixed(3), b: +bot.bank.toFixed(2),
            hp: Math.round(bot.hp), maxHp: bot.maxHp, alive: bot.alive,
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

    // Nearby Pickup & Escape Gate 3D callout labels
    for (const pk of pickups){
      if (!pk.alive) continue;
      const d = Math.hypot(pk.x - me.x, pk.z - me.z);
      if (d > 1400) continue;
      const pr = project(pk.x, pk.y + 38, pk.z);
      if (pr[2] < 1 && pr[0] > 18 && pr[0] < VW - 18 && pr[1] > 16 && pr[1] < VH - 68 && !(pr[0] < 196 && pr[1] < 84)){
        const tw = textWidth(pk.label, 1);
        drawPixelText(g, pk.label, Math.round(pr[0] - tw / 2), Math.round(pr[1]), 1, pk.hex, SH);
      }
    }
    for (const gt of gateObjs){
      if (gt.cd > 0) continue;
      const d = Math.hypot(gt.x - me.x, gt.z - me.z);
      if (d > 1500) continue;
      const pr = project(gt.x, ALT[1] + 95, gt.z);
      if (pr[2] < 1 && pr[0] > 20 && pr[0] < VW - 20 && pr[1] > 16 && pr[1] < VH - 68 && !(pr[0] < 196 && pr[1] < 84)){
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
        const tag = p.callsign;
        const tw = textWidth(tag, 1);
        drawPixelText(g, tag, Math.round(pr[0] - tw / 2), Math.round(pr[1] - 18), 1, col, SH);
        bar(g, Math.round(pr[0] - 18), Math.round(pr[1] - 9), 36, 4, p.hp / (p.maxHp || 220), col);
        if (me.lockId === p.id){
          g.strokeStyle = '#FFD666'; g.lineWidth = 1.5;
          g.strokeRect(pr[0] - 15, pr[1] - 4, 30, 30);
          drawPixelText(g, 'LOCK [E]', Math.round(pr[0] - 22), Math.round(pr[1] + 29), 1, '#FFD666', SH);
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

    // Center reticle
    g.fillStyle = 'rgba(255,179,71,0.9)';
    g.fillRect(VW / 2 - 7, VH / 2, 5, 1); g.fillRect(VW / 2 + 3, VH / 2, 5, 1);
    g.fillRect(VW / 2, VH / 2 - 7, 1, 5); g.fillRect(VW / 2, VH / 2 + 3, 1, 5);

    // Top-left Match Status + Tactical Sector panel
    const mm = Math.floor(matchTime / 60), ss = String(Math.floor(matchTime % 60)).padStart(2, '0');
    const modeTitle = settings.mode === 'tdm' ? 'SQUADRON TDM' : (settings.mode === 'kotc' ? 'KING OF CANYON' : 'PVP DOGFIGHT');
    const st = p2p.getState();
    panel(g, 6, 6, 178, 69, '#243444', '#63E0FF');
    drawPixelText(g, modeTitle + '  ' + mm + ':' + ss, 12, 11, 1, matchTime <= 60 ? '#FF7870' : '#63E0FF', SH);
    g.fillStyle = '#243444'; g.fillRect(11, 20, 166, 1);
    drawPixelText(g, sectorAt(me.x, me.z), 12, 24, 1, '#FFB347', SH);
    if (settings.mode === 'tdm'){
      drawPixelText(g, 'BLUE ' + getTeamScore('blue') + '  VS  RED ' + getTeamScore('red'), 12, 35, 1, '#FFE08A', SH);
    } else if (settings.mode === 'kotc'){
      drawPixelText(g, 'PTS ' + me.pts + '/200  HOLD: ' + (kotcHolder || 'OPEN').slice(0, 8), 12, 35, 1, '#FFD666', SH);
    } else {
      const top = getStandings()[0];
      drawPixelText(g, 'LEAD ' + (top ? top.callsign.slice(0, 9) + ' ' + top.kills : '0') + '/' + (settings.killLimit || 10), 12, 35, 1, '#FFD666', SH);
    }
    drawPixelText(g, 'K ' + me.kills + '  D ' + me.deaths + '  STK ' + me.streak + '  ' + (st.roomCode || 'SOLO'), 12, 47, 1, '#CFE0F0', SH);
    drawPixelText(g, '[TAB] SCORES   [ESC] EXIT', 12, 59, 1, '#7A8C9E', SH);

    // Top-right Pilot telemetry + Kill Feed
    panel(g, VW - 114, 6, 108, 50, '#243444', '#FFB347');
    drawPixelText(g, myCallsign.slice(0, 12), VW - 108, 11, 1, myTeam === 'red' ? '#FF7870' : '#63E0FF', SH);
    drawPixelText(g, 'SPD ' + Math.round(me.spd) + '  ' + ALT_NAMES[me.altBand], VW - 108, 24, 1, me.slipstreamT > 0 ? '#63E0FF' : '#CFE0F0', SH);
    drawPixelText(g, 'PILOTS ' + (peers.size + 1) + ' LIVE', VW - 108, 38, 1, '#7FD08B', SH);

    for (let i = 0; i < killFeed.length; i++){
      const kf = killFeed[i];
      const tw = textWidth(kf.text, 1);
      panel(g, VW - tw - 16, 62 + i * 16, tw + 10, 14, '#243444', kf.col);
      drawPixelText(g, kf.text, VW - tw - 11, 66 + i * 16, 1, kf.col, SH);
    }

    // Top-center Arcade Medal / Streak Flash
    const inbound = missiles.some(m => m.targetId === myId && !m.decoy);
    if (inbound && me.alive){
      const warn = '! MISSILE LOCK [G] FLARE / MESA !';
      const lw = textWidth(warn, 1);
      panel(g, Math.round(VW / 2 - lw / 2 - 8), 10, lw + 16, 16, '#FF3850', '#FFD666');
      drawPixelText(g, warn, Math.round(VW / 2 - lw / 2), 14, 1, '#FFD666', SH);
    } else if (me.terrainWarn && me.alive){
      const warn = '! MOUNTAIN AHEAD — CLIMB [3] / BANK !';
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

    // Bottom-left Cockpit Panel (Hull + Shield + Burn + Weapons + Predator Cloak / Spawn Prot)
    let badgeY = VH - 74;
    if (me.spec && me.spec.isChopper){
      const stAct = me.stealthT > 0, stRdy = !stAct && me.stealthCd <= 0;
      const stTxt = stAct
        ? ('STEALTH CLOAK ' + me.stealthT.toFixed(1) + 'S')
        : (stRdy ? 'STEALTH READY [R] (7S)' : ('STEALTH RECHARGE ' + Math.ceil(me.stealthCd) + 'S'));
      const stCol = stAct ? '#E4B8FF' : (stRdy ? '#C46BFF' : '#8FA3B8');
      panel(g, 6, badgeY, 232, 14, stCol, stCol);
      drawPixelText(g, stTxt, 12, badgeY + 4, 1, stCol, SH);
    } else if (me.spawnProtT > 0 || me.slipstreamT > 0 || me.overchargeT > 0){
      const bTxt = me.spawnProtT > 0 ? ('SPAWN SHIELD ' + me.spawnProtT.toFixed(1) + 'S')
        : (me.slipstreamT > 0 ? ('SLIPSTREAM SURGE ' + me.slipstreamT.toFixed(1) + 'S')
        : ('OVERCHARGE +35% DMG ' + me.overchargeT.toFixed(1) + 'S'));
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
    const rTxt = me.rollCd <= 0 ? 'ROLL[Q]' : ('R ' + Math.ceil(me.rollCd) + 'S');
    drawPixelText(g, 'GUN INF', 12, VH - 21, 1, '#CFE0F0', SH);
    drawPixelText(g, rTxt, 62, VH - 21, 1, me.rollCd <= 0 ? '#63E0FF' : '#7A8C9E', SH);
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
    const plot = (wx, wz, col, sz, ring) => {
      const dx = wx - me.x, dz = wz - me.z;
      const fwdD = dx * sh + dz * ch, rightD = -dx * ch + dz * sh;
      const dist = Math.hypot(rightD, fwdD);
      const norm = Math.min(0.92, dist / 3300);
      const ux = dist > 0.1 ? rightD / dist : 0, uy = dist > 0.1 ? -fwdD / dist : 0;
      const px = cx + ux * norm * rad, py = cy + uy * norm * rad;
      if (ring){ g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.arc(px, py, sz + 2.5, 0, Math.PI * 2); g.stroke(); }
      g.fillStyle = col;
      g.fillRect(px - sz / 2, py - sz / 2, sz, sz);
    };
    // Plot solid mountain footprints dimly on radar so players read canyon corridors & cover!
    for (let mi = 0; mi < MESAS.length; mi++){
      const m = MESAS[mi];
      const dx = m[0] - me.x, dz = m[1] - me.z;
      const fwdD = dx * sh + dz * ch, rightD = -dx * ch + dz * sh;
      const dist = Math.hypot(rightD, fwdD);
      if (dist > 3150) continue;
      const px = cx + (rightD / 3300) * rad, py = cy - (fwdD / 3300) * rad;
      const pr = Math.max(2.2, (m[2] * 0.5 / 3300) * rad);
      g.fillStyle = me.y < m[3] ? 'rgba(186,112,72,0.52)' : 'rgba(120,90,68,0.25)';
      g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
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

    if (me.hitFlash > 0){
      g.fillStyle = 'rgba(210,45,35,' + (me.hitFlash * 0.22).toFixed(2) + ')';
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
    if (edge('flr', b(11) || b(14))) popMyFlares();
    if (edge('roll', b(1)) && me.alive && me.rollCd <= 0){ me.rollDir = ax >= 0 ? 1 : -1; me.rollT = 0.55; me.rollCd = 6.0; sfx.roll(); }
    return { turn: ax, burn: b(0), gun: b(2) };
  }

  function onBlur(){ keys = Object.create(null); }

  function onKeyDown(e){
    if (!running) return;
    if (e.code === 'Tab') e.preventDefault();
    keys[e.code] = true;
    if (e.repeat) return;
    if (e.code === 'KeyW' && me.band < 2) me.band++;
    if (e.code === 'KeyS' && me.band > 0) me.band--;
    if (e.code === 'Digit1') me.altBand = 0;
    if (e.code === 'Digit2') me.altBand = 1;
    if (e.code === 'Digit3') me.altBand = 2;
    if (e.code === 'KeyF') cycleLock();
    if (e.code === 'KeyE') fireMyMissile();
    if (e.code === 'KeyG') popMyFlares();
    if (e.code === 'KeyQ' && me.alive && me.rollCd <= 0){
      me.rollDir = (keys.KeyD || keys.ArrowRight) ? 1 : -1;
      me.rollT = 0.55; me.rollCd = 6.0;
      sfx.roll();
    }
    if (e.code === 'KeyR' && me.alive && me.spec && me.spec.isChopper && me.stealthT <= 0 && me.stealthCd <= 0){
      me.stealthT = 7.0; sfx.lock(); me.msg = 'STEALTH CLOAK ACTIVE (7S)'; me.msgT = 1.8;
    }
    if (e.code === 'Escape'){
      if (isHost) p2p.endMatchLobby();
      stop();
      if (onExit) onExit();
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  }
  function onKeyUp(e){ keys[e.code] = false; }

  function frame(ts){
    if (!running) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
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
      p.hp = msg.hp; p.maxHp = msg.maxHp || 220; p.alive = !!msg.alive;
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
        spawnBullet(fromId, p ? p.team : 'red', new THREE.Vector3(ev.x, ev.y, ev.z), new THREE.Vector3(ev.vx, ev.vy, ev.vz), 8, 0xFF8078);
      } else if (ev.kind === 'missile'){
        const fromId = ev.from;
        if (fromId === myId) return;
        const p = peers.get(fromId);
        spawnMissileObj(fromId, p ? p.team : 'red', new THREE.Vector3(ev.x, ev.y, ev.z), new THREE.Vector3(ev.dx, ev.dy, ev.dz), ev.targetId);
        if (ev.targetId === myId) sfx.alarm();
      } else if (ev.kind === 'flare'){
        spawnFlareBurst(ev.x, ev.y, ev.z, ev.h || 0);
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
    settings = Object.assign({ mode: 'ffa', bots: 2, killLimit: 10, timeLimit: 300 }, (cfg && cfg.settings) || st.settings || {});
    isHost = (st.role !== 'client');
    myId = st.myId || 'solo-host';
    myCallsign = (cfg && cfg.callsign) || (st.profile && st.profile.callsign) || 'PILOT';
    myPlaneId = (cfg && cfg.plane) || (st.profile && st.profile.plane) || 'kestrel';
    myTeam = (st.profile && st.profile.team) || 'blue';
    matchOver = false;
    matchTime = settings.timeLimit || 300;
    firstBloodDone = false; finalMinCalled = false; curLeaderId = '';
    me.kills = 0; me.deaths = 0; me.pts = 0; me.streak = 0; me.bestStreak = 0;
    me.multiCount = 0; me.multiTimer = 0; me.lastKillerId = ''; me.medal = null;
    for (const k in killedByCount) delete killedByCount[k];
    nemesisId = '';
    killFeed = []; dmgNums = [];
    for (const b of bullets){ scene.remove(b.line); b.line.geometry.dispose(); b.line.material.dispose(); }
    bullets = [];
    for (const m of missiles){ scene.remove(m.sprite); m.sprite.material.dispose(); }
    missiles = [];
    for (const f of flares){ scene.remove(f.sprite); f.sprite.material.dispose(); }
    flares = [];
    for (const gt of gateObjs){ gt.cd = 0; gt.ringMat.color.setHex(0x63E0FF); }
    for (const pk of pickups){ pk.alive = true; pk.respawnAt = 0; pk.icon.visible = true; pk.beam.visible = true; pk.pad.material.opacity = 0.72; }
    clearAllPeers();

    mountMyPlane(myPlaneId);
    for (const r of (st.roster || [])){
      if (r.id !== myId) ensurePeer(r);
    }
    if (isHost && (settings.bots || 0) > 0){
      const nBots = Math.min(4, Math.max(0, settings.bots | 0));
      for (let i = 0; i < nBots; i++){
        const team = (i % 2 === 0) ? 'red' : 'blue';
        const sp = SPAWNS[(i + 1) % SPAWNS.length];
        ensurePeer({
          id: 'bot_' + i,
          callsign: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length],
          plane: BOT_PLANES[i % BOT_PLANES.length],
          team, isBot: true, x: sp.x, y: ALT[1], z: sp.z, h: sp.h
        });
      }
    }
    respawnMe();
    bindNetwork();

    announcer.reset();
    announcer.preload();
    if (cfg && cfg.audio){
      announcer.setVolume((cfg.audio.master ?? 0.75) * (cfg.audio.comms ?? 0.85));
      announcer.setMuted(cfg.audio.commsMode === 'mute');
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
    getState: () => ({
      running, mode: settings.mode, myId, myCallsign, myTeam,
      sector: sectorAt(me.x, me.z),
      x: Math.round(me.x), z: Math.round(me.z), hp: Math.round(me.hp), maxHp: me.maxHp, shield: Math.round(me.shield),
      kills: me.kills, deaths: me.deaths, pts: me.pts, streak: me.streak,
      nemesisId, medal: me.medal ? me.medal.title : null,
      lastAnnouncer: announcer.lastCall(),
      peers: [...peers.values()].map(p => ({ id: p.id, callsign: p.callsign, isBot: p.isBot, team: p.team, x: Math.round(p.x), z: Math.round(p.z), hp: Math.round(p.hp), maxHp: p.maxHp, alive: p.alive, kills: p.kills })),
      killFeed: killFeed.slice()
    }),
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
    }
  };
}
