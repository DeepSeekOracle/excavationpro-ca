/* GLITCHWING PVP ARENA — Serverless WebRTC P2P Dogfight Mode (2–6 pilots + optional AI bots).
   Dedicated 6x6 KM Red-Rock Canyon & Twin-Airfield arena rendered in crisp 640x360 PS1 pixel-3D.
   Modes: FFA Dogfight, Squadron TDM (Blue vs Red), King of the Canyon.
   Syncs 20 Hz flight snapshots + combat events (guns, missiles, flares, hits, kills) over net_p2p.js. */

import * as THREE from '../vendor/three.module.js';
import { getPlane, animateRotorcraft, setStealthVisual } from './planes.js?v=20261207c';
import { createCombat } from './combat.js?v=20261207c';
import { mesa as mesaMesh, radarTower } from './structures.js?v=20261207c';
import { sfx } from './sfx.js?v=20261207c';
import { drawPixelText, textWidth } from './wordmark.js?v=20261207c';

const VW = 640, VH = 360;
const ARENA_R = 2850;
const ALT = [64, 120, 184];
const ALT_NAMES = ['LOW', 'MID', 'HIGH'];
const BANDS = [
  { speed: 220, turn: 108, zoom: 1.05 },
  { speed: 375, turn: 72,  zoom: 1.00 },
  { speed: 560, turn: 44,  zoom: 0.93 },
];
const BOT_CALLSIGNS = ['BOT-APEX', 'BOT-VIPER', 'BOT-GHOST', 'BOT-HAWK'];
const BOT_PLANES = ['falcon', 'spectre', 'viper', 'valkyrie'];

const SPAWNS = [
  { x: 0, z: -2100, h: 0 },
  { x: 0, z:  2100, h: Math.PI },
  { x: -1950, z: -1050, h:  Math.PI * 0.34 },
  { x:  1950, z:  1050, h: -Math.PI * 0.66 },
  { x:  1950, z: -1050, h: -Math.PI * 0.34 },
  { x: -1950, z:  1050, h:  Math.PI * 0.66 },
];

const MESAS = [
  [-920, -900, 210, 145], [920, -900, 220, 155], [-920, 900, 220, 150], [920, 900, 210, 140],
  [-1720, 0, 240, 165], [1720, 0, 240, 165], [0, -1420, 180, 115], [0, 1420, 180, 115],
  [-1550, -1650, 200, 130], [1550, -1650, 200, 130], [-1550, 1650, 200, 130], [1550, 1650, 200, 130]
];

const PICKUP_SPOTS = [
  { x: -580, z: 0, kind: 'repair' },
  { x:  580, z: 0, kind: 'missile' },
  { x: 0, z: -640, kind: 'flare' },
  { x: 0, z:  640, kind: 'overcharge' },
  { x: -1280, z: -1280, kind: 'repair' },
  { x:  1280, z:  1280, kind: 'missile' },
];

function angLerp(a, b, t){
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function makeArenaFloorTex(){
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  // Sun-baked canyon sandstone base with concentric contour rings
  g.fillStyle = '#B8764E'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2){
    for (let x = 0; x < 512; x += 2){
      const nx = (x - 256) / 256, ny = (y - 256) / 256;
      const r = Math.hypot(nx, ny);
      const wave = Math.sin(nx * 14 + Math.cos(ny * 10)) * 0.5 + Math.cos(ny * 13 - nx * 8) * 0.5;
      const dither = ((x + y) & 2) ? 0.08 : -0.08;
      const v = r * 0.45 + wave * 0.22 + dither;
      if (r < 0.24){
        g.fillStyle = r < 0.22 ? '#C98A5C' : '#63E0FF';
      } else if (v > 0.55) g.fillStyle = '#8E4E34';
      else if (v > 0.25) g.fillStyle = '#A6623F';
      else if (v > -0.1) g.fillStyle = '#BE7D52';
      else g.fillStyle = '#D49A68';
      g.fillRect(x, y, 2, 2);
    }
  }
  // Twin canyon runways (North & South)
  g.fillStyle = '#2B3038';
  g.fillRect(244, 24, 24, 90);
  g.fillRect(244, 398, 24, 90);
  g.fillStyle = '#FFD666';
  for (let i = 0; i < 6; i++){
    g.fillRect(255, 32 + i * 14, 2, 7);
    g.fillRect(255, 406 + i * 14, 2, 7);
  }
  // Cross canyon roads
  g.fillStyle = 'rgba(42,36,32,0.75)';
  g.fillRect(252, 114, 8, 284);
  g.fillRect(60, 252, 392, 8);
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

  const me = {
    x: 0, y: ALT[1], z: -2100, h: 0, bank: 0, pitch: 0,
    band: 1, altBand: 1, spd: 375, hp: 120, maxHp: 120,
    alive: true, respawnT: 0, burn: 1,
    missiles: 6, maxMissiles: 6, flares: 6, maxFlares: 6,
    gunCd: 0, mslCd: 0, flareCd: 0, rollT: 0, rollCd: 0, rollDir: 1,
    stealthT: 0, stealthCd: 0, overchargeT: 0,
    kills: 0, deaths: 0, pts: 0,
    lockId: null, shake: 0, hitFlash: 0, msg: '', msgT: 0,
    rig: null, flames: []
  };

  // Remote humans + Host-controlled AI bots
  const peers = new Map(); // id -> { id, callsign, planeId, team, isBot, x,y,z,tx,ty,tz,h,th,bank,tb,hp,maxHp,alive,respawnT,burn,stealth,kills,deaths,pts,rig,cd,mslCd,aiState }
  let bullets = [];
  let missiles = [];
  let flares = [];
  let pickups = [];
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
    scene.fog = new THREE.Fog(haze, 1100, 3200);
    camera = new THREE.PerspectiveCamera(38, VW / VH, 6, 6500);

    // Canyon Arena Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_R * 2.4, ARENA_R * 2.4),
      new THREE.MeshBasicMaterial({ map: makeArenaFloorTex(), fog: true })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Red-rock mesas for dogfight cover
    for (let i = 0; i < MESAS.length; i++){
      const [mx, mz, mr, mh] = MESAS[i];
      const m = mesaMesh(mr, mh, mr, 100 + i * 37, 'RED ROCK CANYONS');
      m.position.set(mx, 0, mz);
      scene.add(m);
    }

    // Twin airfield control radar towers
    for (const tz of [-2250, 2250]){
      const rt = radarTower(48, 48, 11 + Math.abs(tz));
      rt.position.set(160, 0, tz);
      scene.add(rt);
    }

    // Central King-of-the-Canyon glowing energy beacon ring
    beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(710, 755, 48),
      new THREE.MeshBasicMaterial({ color: 0x63E0FF, side: THREE.DoubleSide, transparent: true, opacity: 0.55, fog: true })
    );
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 4;
    scene.add(beaconRing);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(8, 22, 240, 8),
      new THREE.MeshBasicMaterial({ color: 0x63E0FF, transparent: true, opacity: 0.35, fog: true })
    );
    spire.position.y = 120;
    scene.add(spire);

    combat = createCombat(scene);
    MSL_TEX = makeSpriteTex('#E0574C', '#FFD666', 12);
    FLR_TEX = makeSpriteTex('#FFB347', '#FFFFFF', 14);

    // Floating canyon pickups
    pickups = PICKUP_SPOTS.map((p) => {
      const col = p.kind === 'repair' ? 0x6CE08A : (p.kind === 'missile' ? 0x63E0FF : (p.kind === 'flare' ? 0xFFD666 : 0xE070FF));
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(26, 0),
        new THREE.MeshBasicMaterial({ color: col, wireframe: false, fog: true })
      );
      mesh.position.set(p.x, ALT[1], p.z);
      scene.add(mesh);
      return { x: p.x, z: p.z, y: ALT[1], kind: p.kind, mesh, alive: true, respawnAt: 0 };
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
    me.maxHp = Math.round(100 + (built.spec.maxHp - 100) * 0.65); // balanced PVP hull 100..135
    me.hp = me.maxHp;
  }

  function ensurePeer(info){
    let p = peers.get(info.id);
    if (!p){
      const built = buildPlayerRig(info.plane || 'kestrel', false);
      p = {
        id: info.id,
        callsign: info.callsign || 'PILOT',
        planeId: info.plane || 'kestrel',
        team: info.team || 'red',
        isBot: !!info.isBot,
        x: info.x || 0, y: info.y || ALT[1], z: info.z || 1800,
        tx: info.x || 0, ty: info.y || ALT[1], tz: info.z || 1800,
        h: info.h || Math.PI, th: info.h || Math.PI,
        bank: 0, tb: 0, spd: 360,
        hp: 115, maxHp: 115, alive: true, respawnT: 0,
        stealth: false, kills: 0, deaths: 0, pts: 0,
        rig: built.rig, spec: built.spec,
        gunCd: 0.4, mslCd: 4 + Math.random() * 4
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
      return { x: base.x + (Math.random() - 0.5) * 420, z: base.z + (Math.random() - 0.5) * 200, h: base.h };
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
    me.hp = me.maxHp; me.alive = true; me.respawnT = 0;
    me.burn = 1; me.missiles = me.maxMissiles; me.flares = me.maxFlares;
    me.rollT = 0; me.stealthT = 0; me.overchargeT = 0;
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
    missiles.push({ ownerId, ownerTeam, pos: pos.clone(), vel: dir.clone().normalize().multiplyScalar(680), targetId, decoy: null, life: 5.5, sprite: sp });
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
    // Subtle auto-lead onto locked hostile in forward cone
    const lockP = me.lockId ? peers.get(me.lockId) : null;
    if (lockP && lockP.alive && !isFriendly(lockP)){
      const dx = lockP.x - me.x, dz = lockP.z - me.z;
      const d = Math.hypot(dx, dz);
      if (d < 1300 && (dx / d) * fx + (dz / d) * fz > 0.84){
        dir.set(lockP.x - origin.x, lockP.y - origin.y, lockP.z - origin.z).normalize();
      }
    }
    const mult = (me.overchargeT > 0 ? 1.35 : 1.0) * (me.stealthT > 0 ? 1.2 : 1.0);
    const dmg = Math.round(13 * mult);
    const vel = dir.multiplyScalar(2350);
    spawnBullet(myId, myTeam, origin, vel, dmg, me.overchargeT > 0 ? 0xE070FF : 0xFFE9A8);
    sfx.gun();
    p2p.sendEvent('fire', { x: Math.round(origin.x), y: Math.round(origin.y), z: Math.round(origin.z), vx: Math.round(vel.x), vy: Math.round(vel.y), vz: Math.round(vel.z) });
  }

  function fireMyMissile(){
    if (!me.alive || me.missiles <= 0 || me.mslCd > 0) return false;
    const target = me.lockId ? peers.get(me.lockId) : null;
    if (!target || !target.alive || isFriendly(target)) return false;
    me.missiles--; me.mslCd = 0.8;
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
      if (m.targetId === myId && !m.decoy && Math.hypot(m.pos.x - me.x, m.pos.z - me.z) < 950){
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

  function applyLocalDamage(dmg, attackerId, attackerName, weapon){
    if (!me.alive || me.rollT > 0) return;
    const eff = Math.round(dmg * (me.stealthT > 0 ? 0.55 : 1.0));
    me.hp -= eff;
    me.hitFlash = 0.85;
    me.shake = Math.max(me.shake, 0.45);
    sfx.hit();
    addDmg(me.x, me.y + 16, me.z, '-' + eff, '#FF6254');
    if (me.hp <= 0){
      me.hp = 0;
      me.alive = false;
      me.deaths++;
      me.respawnT = 3.5;
      if (me.rig) me.rig.group.visible = false;
      combat.blast(me.x, me.y, me.z, 180);
      sfx.boom();
      const kName = attackerName || (peers.get(attackerId)?.callsign) || 'RIVAL';
      me.msg = 'SHOT DOWN BY ' + kName + ' · RESPAWNING...';
      me.msgT = 3.2;
      const killerPeer = peers.get(attackerId);
      if (killerPeer){ killerPeer.kills++; killerPeer.pts += 15; }
      addFeed(kName + ' [' + (weapon || 'GUN') + '] ' + myCallsign, '#FF7870');
      p2p.sendEvent('kill', { victimId: myId, victimName: myCallsign, killerId: attackerId, killerName: kName, weapon: weapon || 'GUN' });
      checkMatchWin();
    }
  }

  function damageBot(bot, dmg, attackerId, attackerName, weapon){
    if (!bot || !bot.alive) return;
    bot.hp -= dmg;
    addDmg(bot.x, bot.y + 16, bot.z, String(Math.round(dmg)), '#FFE08A');
    if (bot.hp <= 0){
      bot.hp = 0; bot.alive = false; bot.deaths++; bot.respawnT = 4.0;
      if (bot.rig) bot.rig.group.visible = false;
      combat.blast(bot.x, bot.y, bot.z, 175);
      sfx.boom();
      if (attackerId === myId){
        me.kills++; me.pts += 15;
        me.msg = 'SPLASH ' + bot.callsign + '! (' + me.kills + ' KILLS)'; me.msgT = 2.0;
      } else {
        const kp = peers.get(attackerId);
        if (kp){ kp.kills++; kp.pts += 15; }
      }
      const kName = attackerName || (attackerId === myId ? myCallsign : (peers.get(attackerId)?.callsign || 'PILOT'));
      addFeed(kName + ' [' + (weapon || 'GUN') + '] ' + bot.callsign, '#7FD08B');
      if (isHost) p2p.sendEvent('kill', { victimId: bot.id, victimName: bot.callsign, killerId: attackerId, killerName: kName, weapon: weapon || 'GUN' });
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
    const list = [{ id: myId, callsign: myCallsign, team: myTeam, plane: myPlaneId, kills: me.kills, deaths: me.deaths, pts: me.pts, isMe: true, isBot: false }];
    for (const p of peers.values()){
      list.push({ id: p.id, callsign: p.callsign, team: p.team, plane: p.planeId, kills: p.kills, deaths: p.deaths, pts: p.pts, isMe: false, isBot: p.isBot });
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
          b.hp = b.maxHp; b.alive = true;
          if (b.rig) b.rig.group.visible = true;
        }
        continue;
      }
      // Pick nearest hostile (human or bot)
      let tgt = null, bestD = 1e9;
      if (me.alive && !(settings.mode === 'tdm' && b.team === myTeam)){
        const d = Math.hypot(me.x - b.x, me.z - b.z);
        if (d < bestD){ bestD = d; tgt = { id: myId, x: me.x, y: me.y, z: me.z, team: myTeam }; }
      }
      for (const o of peers.values()){
        if (o === b || !o.alive) continue;
        if (settings.mode === 'tdm' && o.team === b.team) continue;
        const d = Math.hypot(o.x - b.x, o.z - b.z);
        if (d < bestD){ bestD = d; tgt = o; }
      }
      const goalX = (settings.mode === 'kotc' && (!tgt || bestD > 1200)) ? 0 : (tgt ? tgt.x : 0);
      const goalZ = (settings.mode === 'kotc' && (!tgt || bestD > 1200)) ? 0 : (tgt ? tgt.z : 0);
      const wantH = Math.atan2(goalX - b.x, goalZ - b.z);
      let diff = (wantH - b.h) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = 1.45;
      const stepH = Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
      b.h += stepH;
      b.bank = THREE.MathUtils.lerp(b.bank, -Math.sign(stepH) * 0.65, dt * 5);
      const spd = 340;
      b.x += Math.sin(b.h) * spd * dt;
      b.z += Math.cos(b.h) * spd * dt;
      // Keep inside arena
      const r = Math.hypot(b.x, b.z);
      if (r > ARENA_R - 180){ b.h = Math.atan2(-b.x, -b.z); }
      b.y = THREE.MathUtils.lerp(b.y, tgt ? tgt.y : ALT[1], dt * 1.5);
      b.tx = b.x; b.ty = b.y; b.tz = b.z; b.th = b.h; b.tb = b.bank;

      // Bot shooting
      b.gunCd -= dt; b.mslCd -= dt;
      if (tgt && bestD < 820 && Math.abs(diff) < 0.28 && b.gunCd <= 0){
        b.gunCd = 0.42;
        const dir = new THREE.Vector3(tgt.x - b.x, tgt.y - b.y, tgt.z - b.z).normalize();
        const origin = new THREE.Vector3(b.x + dir.x * 38, b.y, b.z + dir.z * 38);
        const vel = dir.multiplyScalar(2100);
        spawnBullet(b.id, b.team, origin, vel, 9, 0xFF7870);
        p2p.sendEvent('fire', { from: b.id, x: Math.round(origin.x), y: Math.round(origin.y), z: Math.round(origin.z), vx: Math.round(vel.x), vy: Math.round(vel.y), vz: Math.round(vel.z) });
      }
      if (tgt && bestD < 1350 && bestD > 320 && Math.abs(diff) < 0.45 && b.mslCd <= 0){
        b.mslCd = 11 + Math.random() * 5;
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
      b.pos.addScaledVector(b.vel, dt);
      let hit = false;
      // Check local player hit ONLY from AI bot bullets (remote human shooters resolve hits authoritatively via 'hit' events to prevent double damage!)
      const isBotBullet = typeof b.ownerId === 'string' && b.ownerId.startsWith('bot_');
      if (isBotBullet && me.alive && !(settings.mode === 'tdm' && b.ownerTeam === myTeam)){
        if (Math.hypot(b.pos.x - me.x, b.pos.y - me.y, b.pos.z - me.z) < 36){
          applyLocalDamage(b.dmg, b.ownerId, peers.get(b.ownerId)?.callsign, 'GUN');
          hit = true;
        }
      }
      // Check remote peers & bots when WE fired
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
      // Host resolves bot-on-bot hits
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

    // Homing missiles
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
        const want = new THREE.Vector3(tx - m.pos.x, ty - m.pos.y, tz - m.pos.z).normalize().multiplyScalar(680);
        m.vel.lerp(want, Math.min(1, dt * (m.decoy ? 4.5 : 2.6)));
      }
      m.pos.addScaledVector(m.vel, dt);
      m.sprite.position.copy(m.pos);
      if (Math.random() < 0.65) combat.puff(m.pos.x, m.pos.y, m.pos.z, 12, 0.5);

      let boom = m.life <= 0;
      const isBotMsl = typeof m.ownerId === 'string' && m.ownerId.startsWith('bot_');
      if (!boom && m.decoy && Math.hypot(m.pos.x - tx, m.pos.y - ty, m.pos.z - tz) < 36) boom = true;
      // Local player takes direct hit from bot missiles; remote human missiles explode visually while shooter sends authoritative 'hit'
      if (!boom && !m.decoy && m.targetId === myId && me.alive && Math.hypot(m.pos.x - me.x, m.pos.y - me.y, m.pos.z - me.z) < 42){
        if (isBotMsl) applyLocalDamage(48, m.ownerId, peers.get(m.ownerId)?.callsign, 'MSL');
        boom = true;
      }
      if (!boom && !m.decoy && m.ownerId === myId && m.targetId !== myId){
        const tp = peers.get(m.targetId);
        if (tp && tp.alive && Math.hypot(m.pos.x - tp.x, m.pos.y - tp.y, m.pos.z - tp.z) < 46){
          sfx.hit();
          if (tp.isBot && isHost) damageBot(tp, 52, myId, myCallsign, 'MSL');
          else {
            addDmg(tp.x, tp.y + 18, tp.z, '52', '#FFD666');
            p2p.sendEvent('hit', { targetId: tp.id, dmg: 52, weapon: 'MSL', attackerName: myCallsign });
          }
          boom = true;
        }
      }
      if (boom){
        combat.blast(m.pos.x, m.pos.y, m.pos.z, 85);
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
      if (d > 1750 || d < 50) continue;
      const dot = (dx / d) * fx + (dz / d) * fz;
      if (dot < 0.55) continue;
      if (d < bestD){ bestD = d; best = p; }
    }
    const prev = me.lockId;
    me.lockId = best ? best.id : null;
    if (me.lockId && me.lockId !== prev) sfx.lock();
  }

  function update(dt){
    if (matchOver) return;
    matchTime = Math.max(0, matchTime - dt);
    if (matchTime <= 0){ finishMatch('TIME UP'); return; }

    if (beaconRing) beaconRing.rotation.z += dt * 0.45;

    // Local pilot movement
    const pad = pollPvpPad();
    if (me.alive){
      let turn = pad ? pad.turn : 0;
      if (keys.KeyA || keys.ArrowLeft) turn -= 1;
      if (keys.KeyD || keys.ArrowRight) turn += 1;
      turn = Math.max(-1, Math.min(1, turn));
      const bnd = BANDS[me.band];
      const wantBurn = !!(keys.ShiftLeft || keys.ShiftRight || (pad && pad.burn)) && me.burn > 0.05;
      const spdMult = me.spec ? (me.spec.moveSpd / 152) : 1.0;
      const turnMult = me.spec ? (me.spec.handling / 76) : 1.0;
      const targetSpd = (wantBurn ? 620 : bnd.speed) * Math.min(1.18, Math.max(0.88, spdMult));
      me.spd = THREE.MathUtils.lerp(me.spd, targetSpd, dt * 4);
      if (wantBurn) me.burn = Math.max(0, me.burn - dt * 0.34);
      else me.burn = Math.min(1, me.burn + dt * 0.22);

      const turnRate = (bnd.turn * Math.PI / 180) * Math.min(1.18, Math.max(0.88, turnMult));
      me.h -= turn * turnRate * dt;
      me.bank = THREE.MathUtils.lerp(me.bank, turn * 0.72, dt * 6);
      me.y = THREE.MathUtils.lerp(me.y, ALT[me.altBand], dt * 4);

      const fx = Math.sin(me.h), fz = Math.cos(me.h);
      me.x += fx * me.spd * dt;
      me.z += fz * me.spd * dt;
      if (me.rollT > 0){
        me.rollT = Math.max(0, me.rollT - dt);
        const rx = Math.cos(me.h), rz = -Math.sin(me.h);
        me.x += rx * (-me.rollDir * 240) * dt;
        me.z += rz * (-me.rollDir * 240) * dt;
      }

      // Arena boundary soft turnback
      const distC = Math.hypot(me.x, me.z);
      if (distC > ARENA_R){
        const k = ARENA_R / distC;
        me.x *= k; me.z *= k;
        me.h = angLerp(me.h, Math.atan2(-me.x, -me.z), dt * 3.5);
        me.msg = 'ARENA BOUNDARY — RETURNING TO CANYON!'; me.msgT = 0.8;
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
        const fScale = wantBurn ? 1.55 : (0.65 + me.band * 0.25);
        for (const f of me.flames) f.scale.set(1, fScale, 1);
      }

      // Pickups
      for (const pk of pickups){
        if (!pk.alive){
          pk.respawnAt -= dt;
          if (pk.respawnAt <= 0){ pk.alive = true; pk.mesh.visible = true; }
          continue;
        }
        pk.mesh.rotation.y += dt * 2.2;
        pk.mesh.position.y = pk.y + Math.sin(performance.now() * 0.004 + pk.x) * 8;
        if (Math.hypot(pk.x - me.x, pk.z - me.z) < 75){
          pk.alive = false; pk.mesh.visible = false; pk.respawnAt = 24;
          sfx.pickup();
          if (pk.kind === 'repair'){ me.hp = Math.min(me.maxHp, me.hp + 45); me.msg = '+45 HULL REPAIRED'; }
          else if (pk.kind === 'missile'){ me.missiles = Math.min(me.maxMissiles, me.missiles + 3); me.msg = '+3 SIDEWINDERS'; }
          else if (pk.kind === 'flare'){ me.flares = Math.min(me.maxFlares, me.flares + 3); me.msg = '+3 FLARES'; }
          else { me.overchargeT = 9; me.msg = 'OVERCHARGE ACTIVE (+35% DMG · 9S)'; }
          me.msgT = 1.8;
        }
      }

      // King of the Canyon capture tick
      if (settings.mode === 'kotc'){
        kotcAcc += dt;
        if (kotcAcc >= 0.5){
          kotcAcc = 0;
          const insideMe = Math.hypot(me.x, me.z) < 755;
          let hostilesIn = 0;
          for (const p of peers.values()){
            if (p.alive && !isFriendly(p) && Math.hypot(p.x, p.z) < 755) hostilesIn++;
          }
          if (insideMe && hostilesIn === 0){
            me.pts += 2;
            kotcHolder = myCallsign;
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
    const zm = BANDS[me.band].zoom;
    camPos.set(me.x - fx * 390 * zm, me.y + 620 * zm, me.z - fz * 390 * zm);
    camLook.set(me.x + fx * 330, 0, me.z + fz * 330);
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

    // 20 Hz P2P state broadcast (local pilot + host AI bots)
    sendAcc += dt;
    if (sendAcc >= 0.05){
      sendAcc = 0;
      p2p.sendState({
        x: Math.round(me.x), y: Math.round(me.y), z: Math.round(me.z),
        h: +me.h.toFixed(3), b: +me.bank.toFixed(2),
        hp: Math.round(me.hp), maxHp: me.maxHp, alive: me.alive,
        stealth: me.stealthT > 0, team: myTeam, plane: myPlaneId,
        cs: myCallsign, k: me.kills, d: me.deaths, pts: me.pts
      });
      if (isHost){
        for (const bot of peers.values()){
          if (!bot.isBot) continue;
          p2p.sendState({
            botId: bot.id, x: Math.round(bot.x), y: Math.round(bot.y), z: Math.round(bot.z),
            h: +bot.h.toFixed(3), b: +bot.bank.toFixed(2),
            hp: Math.round(bot.hp), maxHp: bot.maxHp, alive: bot.alive,
            team: bot.team, plane: bot.planeId, cs: bot.callsign,
            k: bot.kills, d: bot.deaths, pts: bot.pts, isBot: true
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

    // Rival 3D callsigns + HP bars + lock box + off-screen edge arrows
    for (const p of peers.values()){
      if (!p.alive || p.stealth) continue;
      const pr = project(p.x, p.y + 22, p.z);
      const friendly = isFriendly(p);
      const col = friendly ? '#63E0FF' : (p.isBot ? '#FFB347' : '#FF5244');
      if (pr[2] < 1 && pr[0] > 10 && pr[0] < VW - 10 && pr[1] > 10 && pr[1] < VH - 10){
        const tag = p.callsign;
        const tw = textWidth(tag, 1);
        drawPixelText(g, tag, Math.round(pr[0] - tw / 2), Math.round(pr[1] - 18), 1, col, SH);
        bar(g, Math.round(pr[0] - 16), Math.round(pr[1] - 9), 32, 4, p.hp / (p.maxHp || 115), col);
        if (me.lockId === p.id){
          g.strokeStyle = '#FFD666'; g.lineWidth = 1.5;
          g.strokeRect(pr[0] - 14, pr[1] - 4, 28, 28);
          drawPixelText(g, 'LOCK [E]', Math.round(pr[0] - 22), Math.round(pr[1] + 27), 1, '#FFD666', SH);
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
        g.beginPath(); g.moveTo(0, -6); g.lineTo(4, 4); g.lineTo(0, 1.5); g.lineTo(-4, 4); g.closePath(); g.fill();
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

    // Top-left Match Status panel
    const mm = Math.floor(matchTime / 60), ss = String(Math.floor(matchTime % 60)).padStart(2, '0');
    const modeTitle = settings.mode === 'tdm' ? 'SQUADRON TDM' : (settings.mode === 'kotc' ? 'KING OF CANYON' : 'PVP DOGFIGHT');
    const st = p2p.getState();
    panel(g, 6, 6, 174, 58, '#243444', '#63E0FF');
    drawPixelText(g, modeTitle + '  ' + mm + ':' + ss, 12, 11, 1, '#63E0FF', SH);
    g.fillStyle = '#243444'; g.fillRect(11, 20, 162, 1);
    if (settings.mode === 'tdm'){
      drawPixelText(g, 'BLUE ' + getTeamScore('blue') + '  VS  RED ' + getTeamScore('red'), 12, 24, 1, '#FFE08A', SH);
    } else if (settings.mode === 'kotc'){
      drawPixelText(g, 'PTS ' + me.pts + '/200  HOLD: ' + (kotcHolder || 'OPEN').slice(0, 8), 12, 24, 1, '#FFD666', SH);
    } else {
      const top = getStandings()[0];
      drawPixelText(g, 'LEAD ' + (top ? top.callsign.slice(0, 9) + ' ' + top.kills : '0') + '/' + (settings.killLimit || 10), 12, 24, 1, '#FFD666', SH);
    }
    drawPixelText(g, 'K ' + me.kills + '  D ' + me.deaths + '  ROOM ' + (st.roomCode || 'SOLO'), 12, 36, 1, '#CFE0F0', SH);
    drawPixelText(g, '[TAB] SCORES   [ESC] EXIT', 12, 48, 1, '#7A8C9E', SH);

    // Top-right Pilot telemetry + Kill Feed
    panel(g, VW - 110, 6, 104, 50, '#243444', '#FFB347');
    drawPixelText(g, myCallsign.slice(0, 12), VW - 104, 11, 1, myTeam === 'red' ? '#FF7870' : '#63E0FF', SH);
    drawPixelText(g, 'SPD ' + Math.round(me.spd) + '  ' + ALT_NAMES[me.altBand], VW - 104, 24, 1, '#CFE0F0', SH);
    drawPixelText(g, 'PILOTS ' + (peers.size + 1) + ' LIVE', VW - 104, 38, 1, '#7FD08B', SH);

    for (let i = 0; i < killFeed.length; i++){
      const kf = killFeed[i];
      const tw = textWidth(kf.text, 1);
      panel(g, VW - tw - 16, 62 + i * 16, tw + 10, 14, '#243444', kf.col);
      drawPixelText(g, kf.text, VW - tw - 11, 66 + i * 16, 1, kf.col, SH);
    }

    // Incoming missile warning
    const inbound = missiles.some(m => m.targetId === myId && !m.decoy);
    if (inbound && me.alive){
      const warn = '! MISSILE LOCK [G] FLARE !';
      const lw = textWidth(warn, 1);
      panel(g, Math.round(VW / 2 - lw / 2 - 8), 10, lw + 16, 16, '#FF3850', '#FFD666');
      drawPixelText(g, warn, Math.round(VW / 2 - lw / 2), 14, 1, '#FFD666', SH);
    }

    // Bottom-left Cockpit Panel
    if (me.spec && me.spec.isChopper){
      const stAct = me.stealthT > 0, stRdy = !stAct && me.stealthCd <= 0;
      const stTxt = stAct
        ? ('STEALTH CLOAK ' + me.stealthT.toFixed(1) + 'S')
        : (stRdy ? 'STEALTH READY [R] (7S)' : ('STEALTH RECHARGE ' + Math.ceil(me.stealthCd) + 'S'));
      const stCol = stAct ? '#E4B8FF' : (stRdy ? '#C46BFF' : '#8FA3B8');
      panel(g, 6, VH - 74, 232, 14, stCol, stCol);
      drawPixelText(g, stTxt, 12, VH - 70, 1, stCol, SH);
    }
    panel(g, 6, VH - 58, 232, 52, '#243444', '#FFB347');
    drawPixelText(g, 'HULL', 12, VH - 52, 1, '#9FB3C8', SH);
    bar(g, 48, VH - 52, 144, 7, me.hp / me.maxHp, me.hp > 50 ? '#6CE08A' : '#FF483E');
    drawPixelText(g, String(Math.round(me.hp)).padStart(3, ' '), 198, VH - 52, 1, '#CFE0F0', SH);
    drawPixelText(g, 'BURN', 12, VH - 40, 1, '#9FB3C8', SH);
    bar(g, 48, VH - 40, 144, 6, me.burn, '#63E0FF');
    g.fillStyle = '#243444'; g.fillRect(12, VH - 28, 218, 1);
    const rTxt = me.rollCd <= 0 ? 'ROLL[Q]' : ('R ' + Math.ceil(me.rollCd) + 'S');
    drawPixelText(g, 'GUN INF', 12, VH - 21, 1, '#CFE0F0', SH);
    drawPixelText(g, rTxt, 62, VH - 21, 1, me.rollCd <= 0 ? '#63E0FF' : '#7A8C9E', SH);
    drawPixelText(g, 'FLR ' + me.flares + '[G]', 114, VH - 21, 1, me.flares ? '#FFD666' : '#6A7B8C', SH);
    drawPixelText(g, 'MSL ' + me.missiles + '[E]', 172, VH - 21, 1, me.missiles ? '#63E0FF' : '#FF5244', SH);

    // Bottom-right 360° Arena Dogfight Radar
    const ms = 90, mx = VW - ms - 8, my = VH - ms - 8;
    const cx = mx + ms / 2, cy = my + ms / 2, rad = ms / 2 - 3;
    panel(g, mx - 4, my - 12, ms + 8, ms + 16, '#1D4230', '#3CF28C');
    drawPixelText(g, 'PVP RADAR', mx, my - 9, 1, '#4CFF9A', SH);
    g.save();
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#04120A'; g.fillRect(mx, my, ms, ms);
    g.strokeStyle = 'rgba(54,196,112,0.28)'; g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, rad * 0.5, 0, Math.PI * 2); g.stroke();
    const sh = Math.sin(me.h), ch = Math.cos(me.h);
    const plot = (wx, wz, col, sz) => {
      const dx = wx - me.x, dz = wz - me.z;
      const fwdD = dx * sh + dz * ch, rightD = -dx * ch + dz * sh;
      const dist = Math.hypot(rightD, fwdD);
      const norm = Math.min(0.92, dist / 2600);
      const ux = dist > 0.1 ? rightD / dist : 0, uy = dist > 0.1 ? -fwdD / dist : 0;
      g.fillStyle = col;
      g.fillRect(cx + ux * norm * rad - sz / 2, cy + uy * norm * rad - sz / 2, sz, sz);
    };
    plot(0, 0, '#63E0FF', 4); // Canyon center beacon
    for (const pk of pickups) if (pk.alive) plot(pk.x, pk.z, '#6CE08A', 2.5);
    for (const p of peers.values()) if (p.alive && !p.stealth) plot(p.x, p.z, isFriendly(p) ? '#63E0FF' : '#FF483E', 4);
    g.fillStyle = '#FFFFFF';
    g.beginPath(); g.moveTo(cx, cy - 4); g.lineTo(cx + 3, cy + 3); g.lineTo(cx - 3, cy + 3); g.closePath(); g.fill();
    g.restore();

    // Transient banner
    if (me.msgT > 0){
      const tw = textWidth(me.msg, 1);
      panel(g, Math.round(VW / 2 - tw / 2 - 10), 96, tw + 20, 18, '#FFB347', '#FFD666');
      drawPixelText(g, me.msg, Math.round(VW / 2 - tw / 2), 101, 1, '#FFE08A', SH);
    }

    // Hold-TAB Scoreboard Overlay
    if (keys.Tab){
      const rows = getStandings();
      const bh = 38 + rows.length * 16;
      const bx = Math.round(VW / 2 - 155), by = Math.round(VH / 2 - bh / 2);
      panel(g, bx, by, 310, bh, '#63E0FF', '#FFD666');
      drawPixelText(g, 'PILOT           TEAM    K   D   PTS', bx + 12, by + 10, 1, '#63E0FF', SH);
      g.fillStyle = '#243444'; g.fillRect(bx + 10, by + 22, 290, 1);
      rows.forEach((r, idx) => {
        const ry = by + 28 + idx * 16;
        const col = r.isMe ? '#FFD666' : (r.team === 'red' ? '#FF8078' : '#CFE0F0');
        const line = r.callsign.padEnd(15, ' ').slice(0, 15) + ' ' + r.team.toUpperCase().padEnd(6, ' ') + ' ' + String(r.kills).padStart(2, ' ') + '  ' + String(r.deaths).padStart(2, ' ') + '  ' + String(r.pts).padStart(4, ' ');
        drawPixelText(g, line, bx + 12, ry, 1, col, SH);
      });
    }

    if (me.hitFlash > 0){
      g.fillStyle = 'rgba(210,45,35,' + (me.hitFlash * 0.24).toFixed(2) + ')';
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
      if (d > 1850 || d < 40) continue;
      if ((dx / d) * fx + (dz / d) * fz < 0.4) continue;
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
      p.hp = msg.hp; p.maxHp = msg.maxHp || 115; p.alive = !!msg.alive;
      p.stealth = !!msg.stealth;
      if (typeof msg.k === 'number') p.kills = msg.k;
      if (typeof msg.d === 'number') p.deaths = msg.d;
      if (typeof msg.pts === 'number') p.pts = msg.pts;
    }));

    unsubs.push(p2p.on('event', (ev) => {
      if (!running || !ev) return;
      if (ev.kind === 'fire'){
        const fromId = ev.from;
        if (fromId === myId) return;
        const p = peers.get(fromId);
        spawnBullet(fromId, p ? p.team : 'red', new THREE.Vector3(ev.x, ev.y, ev.z), new THREE.Vector3(ev.vx, ev.vy, ev.vz), 11, 0xFF8078);
      } else if (ev.kind === 'missile'){
        const fromId = ev.from;
        if (fromId === myId) return;
        const p = peers.get(fromId);
        spawnMissileObj(fromId, p ? p.team : 'red', new THREE.Vector3(ev.x, ev.y, ev.z), new THREE.Vector3(ev.dx, ev.dy, ev.dz), ev.targetId);
        if (ev.targetId === myId) sfx.alarm();
      } else if (ev.kind === 'flare'){
        spawnFlareBurst(ev.x, ev.y, ev.z, ev.h || 0);
      } else if (ev.kind === 'hit' && ev.targetId === myId){
        applyLocalDamage(ev.dmg || 14, ev.from, ev.attackerName, ev.weapon);
      } else if (ev.kind === 'hit' && isHost && typeof ev.targetId === 'string' && ev.targetId.startsWith('bot_')){
        const bot = peers.get(ev.targetId);
        if (bot && bot.isBot) damageBot(bot, ev.dmg || 14, ev.from, ev.attackerName, ev.weapon);
      } else if (ev.kind === 'kill'){
        if (ev.killerId === myId){
          me.kills++; me.pts += 15;
          me.msg = 'SPLASH ' + (ev.victimName || 'RIVAL') + '! (' + me.kills + ' KILLS)';
          me.msgT = 2.2;
          sfx.boom();
        } else {
          const kp = peers.get(ev.killerId);
          if (kp && !kp.isBot){ kp.kills++; kp.pts += 15; }
        }
        const vp = peers.get(ev.victimId);
        if (vp) combat.blast(vp.x, vp.y, vp.z, 175);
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
    me.kills = 0; me.deaths = 0; me.pts = 0;
    killFeed = []; dmgNums = [];
    for (const b of bullets){ scene.remove(b.line); b.line.geometry.dispose(); b.line.material.dispose(); }
    bullets = [];
    for (const m of missiles){ scene.remove(m.sprite); m.sprite.material.dispose(); }
    missiles = [];
    for (const f of flares){ scene.remove(f.sprite); f.sprite.material.dispose(); }
    flares = [];
    clearAllPeers();

    mountMyPlane(myPlaneId);
    // Register existing human peers from lobby roster
    for (const r of (st.roster || [])){
      if (r.id !== myId) ensurePeer(r);
    }
    // Host spawns optional AI rival bots so 1v1 or practice matches feel lively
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
      x: Math.round(me.x), z: Math.round(me.z), hp: Math.round(me.hp),
      kills: me.kills, deaths: me.deaths, pts: me.pts,
      peers: [...peers.values()].map(p => ({ id: p.id, callsign: p.callsign, isBot: p.isBot, team: p.team, x: Math.round(p.x), z: Math.round(p.z), hp: Math.round(p.hp), alive: p.alive, kills: p.kills })),
      killFeed: killFeed.slice()
    }),
    debugFireAtPeer(targetId){
      const p = peers.get(targetId) || [...peers.values()][0];
      if (!p) return false;
      if (p.isBot && isHost){ damageBot(p, 140, myId, myCallsign, 'MSL'); return true; }
      p2p.sendEvent('hit', { targetId: p.id, dmg: 140, weapon: 'MSL', attackerName: myCallsign });
      return true;
    }
  };
}
