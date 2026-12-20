/* GLITCHWING TACTICS — Full Teamfight Tactics-style Military Auto-Battler Engine
   Features:
   - 7x8 hex board + 9-slot staging bench + 5-card TFT shop + shared unit bag pool
   - 20 sculpted 3D units (10 Glitchwing planes + 10 Boss Flagships) with unique abilities
   - 10 military trait synergies, 1★/2★/3★ auto star-up merges, TFT level/XP/interest/streaks
   - Stage 2-1 & 4-1 Tactical Doctrine Augments
   - Drag-and-drop + click-to-move + hotkeys (D reroll, F buy XP, E sell, Space fight)
   - Smart Synergy-Building AI Commander (Cadet / Veteran / Ace) AND 1v1 P2P WebRTC Sync! */

import * as THREE from '../vendor/three.module.js';
import { getPlane, animateRotorcraft, setStealthVisual } from './planes.js?v=20261220a';
import { BOMBERS } from './bombers.js?v=20261220a';
import { applyArcadeCelMaterial, attachHullOutline, createMachAfterburner, updateMachAfterburner } from './pixel_shader.js?v=20261220a';
import { drawPixelText, textWidth } from './wordmark.js?v=20261220a';
import { sfx } from './sfx.js?v=20261220a';
import { comms, drawCommsHUD } from './comms.js?v=20261220a';
import { announcer } from './announcer.js?v=20261220a';
import { esc } from './escape.js?v=20261220a';
import {
  BOARD_COLS, BOARD_ROWS, PLAYER_ROW_MIN, BENCH_SLOTS, SHOP_SLOTS,
  BAG_SIZES, SHOP_ODDS, XP_TO_NEXT, TIER_COLORS, TRAITS, AUGMENTS,
  TACTICS_UNITS, UNIT_MAP, getTacticsUnit, scaledStats, evaluateTraits,
  stageBaseDamage, unitSellValue
} from './tactics_roster.js?v=20261220a';
import {
  buildTacticsArena, hexToWorld, benchToWorld, hexDist, hexNeighbors, getTacticsMap, TACTICS_MAPS, gridDims
} from './tactics_arena.js?v=20261220a';
import { bakeAllUnitPortraits, getUnitPortrait } from './tactics_portraits.js?v=20261220a';

/* Deterministic Mulberry32 PRNG so 1v1 P2P combat runs identically on both peers */
function makeRng(seed){
  let a = (seed >>> 0) || 1337;
  return function(){
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createTacticsEngine(p2p, opts){
  const onExit = opts && opts.onExit;
  const onMatchEnd = opts && opts.onMatchEnd;

  let renderer = null, scene = null, camera = null, hud = null, hctx = null;
  let arena = null, inited = false, running = false, paused = false, raf = 0, lastTs = 0;
function losBlocked(a, b){
  try {
    const m = getTacticsMap(mapId);
    const blocks = (m && m.blocks) || [];
    if (!blocks.length || !a || !b) return false;
    const total = hexDist(a.col, a.row, b.col, b.row);
    for (const [bc, br] of blocks){
      if ((bc === a.col && br === a.row) || (bc === b.col && br === b.row)) continue;
      if (hexDist(a.col, a.row, bc, br) + hexDist(bc, br, b.col, b.row) === total) return true;
    }
  } catch(_) {}
  return false;
}
function blockedAt(c, r){
  try {
    const m = getTacticsMap(mapId);
    const all = ((m && m.blocks) || []).concat((m && m.notches) || []);
    return all.some(b => b[0] === c && b[1] === r);
  } catch(_) { return false; }
}
function rowsNow(){ try { const g = gridDims(); return (g && g.rows) || BOARD_ROWS; } catch(_) { return BOARD_ROWS; } }
function colsNow(){ try { const g = gridDims(); return (g && g.cols) || BOARD_COLS; } catch(_) { return BOARD_COLS; } }
  let unsubs = [];

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -14);
  const tmpV = new THREE.Vector3();

  // Camera rig: wheel zoom, right-drag pan, gamepad look.
  const CAM = { baseY: 620, baseZ: 200, lookY: -14, lookZ: 34, minZoom: 0.60, maxZoom: 1.75 };
  let camZoom = 1, camPanX = 0, camPanZ = 0, camPanFrom = null;
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const hitV = new THREE.Vector3();

  // 3D entity containers
  let unitGroup = null, vfxGroup = null;
  const projectiles = []; // { mesh, x, y, z, tx, ty, tz, target, spd, col, onHit, life }
  const beams = [];       // { mesh, life, maxLife }
  const rings = [];       // { mesh, life, maxLife, maxScale }
  const popups = [];      // { x, y, z, text, col, life, maxLife, big }

  // Game state
  let uidSeq = 1;
  let mode = 'ai';          // 'ai' | 'pvp'
  let aiDiff = 'veteran';   // 'cadet' | 'veteran' | 'ace'
  let mapId = 'carrier';
  let isHost = true;
  let myCallsign = 'PILOT';
  let oppCallsign = 'AI COMMANDER';

  let stage = 1, roundInStage = 1, totalRound = 1;
  let phase = 'planning';   // 'planning' | 'combat' | 'resolve' | 'over'
  let phaseT = 22;
  let combatElapsed = 0;
  let overtime = false;
  let roundHistory = [];    // ['W' | 'L' | 'D']

  // Player state
  let hp = 100, maxHp = 100;
  let gold = 10, level = 3, xp = 0, bonusCap = 0;
  let streak = 0;           // >0 win streak, <0 loss streak
  let shopLocked = false;
  let shop = [];            // length 5: { unitId, bought } | null
  let bag = Object.create(null); // unitId -> remaining copies
  let playerAugments = [];  // [augId]
  let pendingAugments = null; // [augObj, augObj, augObj] | null
  let totalWins = 0, totalLosses = 0, totalKills = 0, bestStar = 1;
let battleStance = 'balanced';   // 'aggressive' | 'balanced' | 'evasive'
  let totalDmgDealt = 0;
  let lowHullCalled = false;
  let autoMode = false;
  let autoTimer = 0;
  let roundLog = [];          // [{ round, outcome, dmg, oppHp }]
let combatLog = [];         // live fight log: hits, crits, misses, mitigation, abilities
  let lastDmgToEnemy = 0;

  // Opponent state
  let oppHp = 100, oppGold = 10, oppLevel = 3, oppStreak = 0;
  let oppBoardSpec = [];    // [{ unitId, star, col, row }] (in player's 4..7 coords before mirroring!)
  let aiRoster = [];        // persistent AI owned units for realistic AI upgrades!
  let aiPrefTrait = 'vanguard';
  let pvpMyReady = false, pvpOppReady = false, pvpOppPayload = null, pvpSeed = 1337;

  // Roster instances (persistent player units during planning; cloned into combatUnits during combat!)
  let ownedUnits = [];      // [{ uid, unitId, star, loc:'board'|'bench', col, row, slot, rig }]
  let combatUnits = [];     // active combat entities
  let skyforgeTimers = { player: 0, enemy: 0 };
  let combatRng = makeRng(1337);

  // Pointer & drag state
  let hoverHex = null;      // { col, row }
  let hoverBench = -1;
  let selectedUid = null;
  let dragUid = null;
  let dragStartX = 0, dragStartY = 0, isDragging = false;
  let overSellZone = false;
  let statusBanner = '', statusBannerT = 0, statusBannerCol = '#63E0FF';

  const $ = (id) => document.getElementById(id);

  function showBanner(text, col, dur){
    statusBanner = text;
    statusBannerCol = col || '#63E0FF';
    statusBannerT = dur || 2.1;
  }

  function unitCap(){
    return Math.min(10, level + bonusCap);
  }

  function boardUnitsOfOwner(){
    return ownedUnits.filter(u => u.loc === 'board');
  }

  function benchUnitsOfOwner(){
    return ownedUnits.filter(u => u.loc === 'bench');
  }

  function firstFreeBenchSlot(){
    const used = new Set(benchUnitsOfOwner().map(u => u.slot));
    for (let i = 0; i < BENCH_SLOTS; i++) if (!used.has(i)) return i;
    return -1;
  }

  function firstFreePlayerHex(){
    const used = new Set(boardUnitsOfOwner().map(u => u.col + ',' + u.row));
    for (let r = PLAYER_ROW_MIN; r < rowsNow(); r++){
      for (let c = 0; c < colsNow(); c++){
        if (!used.has(c + ',' + r)) return { col: c, row: r };
      }
    }
    return null;
  }

  function initBag(){
    bag = Object.create(null);
    for (const u of TACTICS_UNITS){
      bag[u.id] = BAG_SIZES[u.cost] || 18;
    }
  }

  function rollShop(free){
    if (!free){
      if (gold < 2) return false;
      gold -= 2;
      sfx.click && sfx.click();
    }
    shopLocked = false;
    // Return unbought shop slots back to pool
    for (const s of shop){
      if (s && !s.bought && bag[s.unitId] != null) bag[s.unitId]++;
    }
    const odds = SHOP_ODDS[Math.max(1, Math.min(9, level))] || SHOP_ODDS[5];
    const next = [];
    for (let i = 0; i < SHOP_SLOTS; i++){
      // Pick cost tier by level odds
      let r = Math.random() * 100, tier = 1;
      for (let t = 0; t < 5; t++){
        r -= odds[t];
        if (r <= 0){ tier = t + 1; break; }
      }
      // Pick available unit in that tier (fallback to any available)
      let cands = TACTICS_UNITS.filter(u => u.cost === tier && (bag[u.id] || 0) > 0);
      if (!cands.length) cands = TACTICS_UNITS.filter(u => (bag[u.id] || 0) > 0);
      if (!cands.length){ next.push(null); continue; }
      const totalBag = cands.reduce((a, u) => a + (bag[u.id] || 0), 0);
      let pick = Math.random() * totalBag, chosen = cands[0];
      for (const u of cands){
        pick -= (bag[u.id] || 0);
        if (pick <= 0){ chosen = u; break; }
      }
      bag[chosen.id] = Math.max(0, (bag[chosen.id] || 1) - 1);
      next.push({ unitId: chosen.id, bought: false });
    }
    shop = next;
    renderAllUI();
    return true;
  }

  function buyXp(){
    if (level >= 9 || gold < 4) return false;
    gold -= 4;
    addXp(4);
    sfx.lock();
    renderAllUI();
    return true;
  }

  function addXp(amount){
    if (level >= 9) return;
    xp += amount;
    while (level < 9 && xp >= (XP_TO_NEXT[level] || 999)){
      xp -= (XP_TO_NEXT[level] || 999);
      level++;
      showBanner('LEVEL UP! COMMANDER LVL ' + level + ' (CAP ' + unitCap() + ')', '#FFD048', 2.2);
      sfx.pickup();
    }
    if (level >= 9) xp = 0;
  }

  /* Build a crisp normalized 3D aircraft/boss model for a Tactics unit */
  function buildUnitRig(unitId, star, team){
    const def = getTacticsUnit(unitId);
    const holder = new THREE.Group();
    const bodyPivot = new THREE.Group();
    const flames = [];
    let model = null;

    if (def.source === 'boss'){
      const bSpec = BOMBERS[def.modelId];
      model = bSpec ? bSpec.mesh() : new THREE.Group();
    } else {
      const pSpec = getPlane(def.modelId);
      const built = pSpec ? pSpec.build() : null;
      model = built ? built.group : new THREE.Group();
      if (built && built.bank && pSpec && pSpec.nozzles){
        for (const [nx, ny, nz] of pSpec.nozzles){
          const fl = createMachAfterburner({ width: 5.5, length: 16, opacity: 0.90 });
          fl.position.set(nx, ny, nz);
          built.bank.add(fl);
          flames.push(fl);
        }
      }
    }

    applyArcadeCelMaterial(model, { fog: false });
    attachHullOutline(model, { px: 1.0 });

    // Normalize bounding box cleanly to hex width (~31u for 1★, bigger for 2★ & 3★!)
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const sz = new THREE.Vector3(), ctr = new THREE.Vector3();
    box.getSize(sz); box.getCenter(ctr);
    const maxDim = Math.max(1, sz.x, sz.z);
    const baseSpan = def.source === 'boss' ? 37 : 31;
    const starScale = star === 3 ? 1.32 : (star === 2 ? 1.15 : 1.0);
    const s = (baseSpan * starScale) / maxDim;
    model.position.set(-ctr.x, -box.min.y, -ctr.z);
    bodyPivot.add(model);
    bodyPivot.scale.setScalar(s);
    bodyPivot.position.y = def.source === 'boss' ? 11.5 : 10.5;
    holder.add(bodyPivot);

    // Crisp hex-base team ring + Star Aura ring
    const ringCol = team === 'enemy'
      ? 0xFF4E48
      : (star === 3 ? 0xFFD048 : (star === 2 ? 0x63E0FF : 0x4EC8FF));
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(14.5 * starScale, 17.2 * starScale, 6),
      new THREE.MeshBasicMaterial({ color: ringCol, side: THREE.DoubleSide, transparent: true, opacity: star >= 2 ? 0.92 : 0.72 })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.rotation.z = Math.PI / 6;
    baseRing.position.y = 0.85;
    holder.add(baseRing);

    // Soft ground shadow disc
    const sh = new THREE.Mesh(
      new THREE.CircleGeometry(13.5 * starScale, 12),
      new THREE.MeshBasicMaterial({ color: 0x05080D, transparent: true, opacity: 0.48, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.55;
    holder.add(sh);

    // Facing offset: planes face +Z, bosses face -Z in their local geometry!
    const faceOffset = def.source === 'boss' ? Math.PI : 0;
    bodyPivot.rotation.y = (team === 'player' ? Math.PI : 0) + faceOffset;

    return { group: holder, bodyPivot, model, flames, baseRing, faceOffset, isChopper: !!(model.userData && model.userData.isChopper) };
  }

  function disposeRig(rig){
    if (!rig || !rig.group) return;
    if (rig.group.parent) rig.group.parent.remove(rig.group);
  }

  function spawnRingVfx(x, y, z, colHex, maxScale, dur){
    const m = new THREE.Mesh(
      new THREE.RingGeometry(4, 7.2, 20),
      new THREE.MeshBasicMaterial({ color: colHex || 0xFFD048, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    vfxGroup.add(m);
    rings.push({ mesh: m, life: dur || 0.45, maxLife: dur || 0.45, maxScale: maxScale || 5.2 });
  }

  function spawnBeamVfx(x1, y1, z1, x2, y2, z2, colHex, width, dur){
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
    const len = Math.max(4, Math.hypot(dx, dy, dz));
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(width || 2.2, width || 2.2, len, 6),
      new THREE.MeshBasicMaterial({ color: colHex || 0x63E0FF, transparent: true, opacity: 0.95 })
    );
    m.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    vfxGroup.add(m);
    beams.push({ mesh: m, life: dur || 0.24, maxLife: dur || 0.24 });
  }

  function spawnPopup(x, y, z, text, col, big){
    popups.push({ x, y, z, text, col: col || '#FFE08A', life: big ? 1.05 : 0.72, maxLife: big ? 1.05 : 0.72, big: !!big });
  }

  function syncOwnedUnitPositions(){
    if (!unitGroup) return;
    for (const u of ownedUnits){
      if (!u.rig){
        u.rig = buildUnitRig(u.unitId, u.star, 'player');
        unitGroup.add(u.rig.group);
      }
      u.rig.group.visible = (phase === 'planning') || (u.loc === 'bench');
      if (u.loc === 'board'){
        const p = hexToWorld(u.col, u.row);
        u.rig.group.position.set(p.x, 0, p.z);
        u.rig.bodyPivot.rotation.y = Math.PI + u.rig.faceOffset;
      } else {
        const p = benchToWorld(u.slot);
        u.rig.group.position.set(p.x, 1.8, p.z);
        u.rig.bodyPivot.rotation.y = Math.PI + u.rig.faceOffset;
      }
    }
  }

  /* 3-of-a-Kind Automatic Star-Up Merge Engine (1★ -> 2★ -> 3★!) */
  function checkStarUps(){
    let mergedAny = false;
    let keepChecking = true;
    while (keepChecking){
      keepChecking = false;
      for (const star of [1, 2]){
        const byId = new Map();
        for (const u of ownedUnits){
          if (u.star !== star) continue;
          // During combat, only merge bench units (or any units during planning!)
          if (phase !== 'planning' && u.loc === 'board') continue;
          if (!byId.has(u.unitId)) byId.set(u.unitId, []);
          byId.get(u.unitId).push(u);
        }
        for (const [unitId, list] of byId.entries()){
          if (list.length < 3) continue;
          // Prefer keeping a board unit as the survivor!
          list.sort((a, b) => (a.loc === 'board' ? 0 : 1) - (b.loc === 'board' ? 0 : 1));
          const keep = list[0];
          const kill1 = list[1], kill2 = list[2];
          disposeRig(kill1.rig);
          disposeRig(kill2.rig);
          disposeRig(keep.rig);
          ownedUnits = ownedUnits.filter(x => x.uid !== kill1.uid && x.uid !== kill2.uid);
          keep.star = star + 1;
          if (keep.star > bestStar) bestStar = keep.star;
          keep.rig = buildUnitRig(keep.unitId, keep.star, 'player');
          unitGroup.add(keep.rig.group);
          syncOwnedUnitPositions();
          const p = keep.loc === 'board' ? hexToWorld(keep.col, keep.row) : benchToWorld(keep.slot);
          spawnRingVfx(p.x, 4, p.z, keep.star === 3 ? 0xFFD048 : 0x63E0FF, 6.2, 0.72);
          spawnPopup(p.x, 30, p.z, (keep.star === 3 ? '★★★ ' : '★★ ') + getTacticsUnit(unitId).short + '!', keep.star === 3 ? '#FFD048' : '#63E0FF', true);
          sfx.pickup();
          mergedAny = true;
          keepChecking = true;
          break;
        }
        if (keepChecking) break;
      }
    }
    return mergedAny;
  }

  /* Check if buying unitId right now would trigger a 2★ or 3★ merge (for shop card glow & full-bench buy!) */
  function willMergeOnBuy(unitId){
    const c1 = ownedUnits.filter(u => u.unitId === unitId && u.star === 1 && (phase === 'planning' || u.loc === 'bench')).length;
    if (c1 >= 2){
      const c2 = ownedUnits.filter(u => u.unitId === unitId && u.star === 2 && (phase === 'planning' || u.loc === 'bench')).length;
      return c2 >= 2 ? 3 : 2;
    }
    return 0;
  }

  function buyShopSlot(idx){
    const entry = shop[idx];
    if (!entry || entry.bought) return false;
    const def = getTacticsUnit(entry.unitId);
    if (gold < def.cost){
      showBanner('NEED ' + def.cost + 'G TO BUY ' + def.short, '#FF7870', 1.2);
      return false;
    }
    const mergeStar = willMergeOnBuy(entry.unitId);
    const freeBench = firstFreeBenchSlot();
    const canAutoBoard = (phase === 'planning' && boardUnitsOfOwner().length < unitCap() && freeBench === -1);
    if (freeBench === -1 && !mergeStar && !canAutoBoard){
      showBanner('BENCH FULL! DEPLOY OR SELL A UNIT FIRST', '#FFB347', 1.5);
      return false;
    }
    gold -= def.cost;
    entry.bought = true;

    let loc = 'bench', slot = freeBench, col = 0, row = 6;
    if (freeBench === -1 && canAutoBoard){
      const h = firstFreePlayerHex();
      if (h){ loc = 'board'; col = h.col; row = h.row; slot = -1; }
    }
    const inst = { uid: uidSeq++, unitId: def.id, star: 1, loc, col, row, slot, rig: null };
    ownedUnits.push(inst);
    syncOwnedUnitPositions();
    if (!checkStarUps()){
      sfx.lock();
      // Auto-deploy onto board if player has open board slots and it's Round 1 with empty board!
      if (phase === 'planning' && boardUnitsOfOwner().length < unitCap() && loc === 'bench' && totalRound === 1 && boardUnitsOfOwner().length === 0){
        const h = { col: 3, row: 6 };
        if (!ownedUnits.some(x => x.loc === 'board' && x.col === h.col && x.row === h.row)){
          inst.loc = 'board'; inst.col = h.col; inst.row = h.row; inst.slot = -1;
          syncOwnedUnitPositions();
        }
      }
    }
    renderAllUI();
    return true;
  }

  function sellUnit(uid){
    const idx = ownedUnits.findIndex(u => u.uid === uid);
    if (idx < 0) return false;
    const u = ownedUnits[idx];
    if (phase !== 'planning' && u.loc === 'board'){
      showBanner('CANNOT SELL DEPLOYED UNITS DURING COMBAT', '#FFB347', 1.4);
      return false;
    }
    const def = getTacticsUnit(u.unitId);
    const refund = unitSellValue(def.cost, u.star);
    const copies = u.star === 3 ? 9 : (u.star === 2 ? 3 : 1);
    bag[u.unitId] = Math.min(BAG_SIZES[def.cost] || 18, (bag[u.unitId] || 0) + copies);
    gold += refund;
    const p = u.loc === 'board' ? hexToWorld(u.col, u.row) : benchToWorld(u.slot);
    spawnPopup(p.x, 24, p.z, '+' + refund + 'G', '#FFD048', true);
    disposeRig(u.rig);
    ownedUnits.splice(idx, 1);
    if (selectedUid === uid) selectedUid = null;
    sfx.pickup();
    renderAllUI();
    return true;
  }

  function moveUnitToHex(uid, col, row){
    if (phase !== 'planning' || row < PLAYER_ROW_MIN || row >= rowsNow() || col < 0 || col >= colsNow()) return false;
    const u = ownedUnits.find(x => x.uid === uid);
    if (!u) return false;
    const occupant = ownedUnits.find(x => x.uid !== uid && x.loc === 'board' && x.col === col && x.row === row);
    if (!occupant && u.loc === 'bench' && boardUnitsOfOwner().length >= unitCap()){
      showBanner('UNIT CAP FULL (' + unitCap() + '/' + unitCap() + ') — LEVEL UP [F]!', '#FFB347', 1.6);
      return false;
    }
    if (occupant){
      const oldLoc = u.loc, oldCol = u.col, oldRow = u.row, oldSlot = u.slot;
      occupant.loc = oldLoc; occupant.col = oldCol; occupant.row = oldRow; occupant.slot = oldSlot;
    }
    u.loc = 'board'; u.col = col; u.row = row; u.slot = -1;
    syncOwnedUnitPositions();
    sfx.lock();
    renderAllUI();
    return true;
  }

  function moveUnitToBench(uid, slot){
    if (slot < 0 || slot >= BENCH_SLOTS) return false;
    const u = ownedUnits.find(x => x.uid === uid);
    if (!u) return false;
    if (phase !== 'planning' && u.loc === 'board') return false;
    const occupant = ownedUnits.find(x => x.uid !== uid && x.loc === 'bench' && x.slot === slot);
    if (occupant){
      if (phase !== 'planning' && u.loc === 'board') return false;
      const oldLoc = u.loc, oldCol = u.col, oldRow = u.row, oldSlot = u.slot;
      occupant.loc = oldLoc; occupant.col = oldCol; occupant.row = oldRow; occupant.slot = oldSlot;
    }
    u.loc = 'bench'; u.slot = slot;
    syncOwnedUnitPositions();
    sfx.lock();
    renderAllUI();
    return true;
  }

  /* ---- Smart AI Commander (buys real synergies, levels up, upgrades 2★/3★, positions tanks front / carries back!) ---- */
  function buildAiBoardForRound(){
    const diffMul = aiDiff === 'ace' ? 1.15 : (aiDiff === 'cadet' ? 0.80 : 1.0);
    oppLevel = Math.min(9, Math.max(2, Math.floor(2 + totalRound * 0.65 * diffMul)));
    const targetCap = Math.min(9, oppLevel);
    oppGold = Math.min(55, 8 + totalRound * 4);

    // Pick or keep preferred synergy branch
    if (totalRound === 1){
      const origins = ['vanguard', 'ironclad', 'rotorwing', 'blackops', 'skyforge'];
      aiPrefTrait = origins[Math.floor(Math.random() * origins.length)];
      aiRoster = [];
    }

    const maxCost = oppLevel <= 3 ? 2 : (oppLevel <= 5 ? 3 : (oppLevel <= 7 ? 4 : 5));
    const pool = TACTICS_UNITS.filter(u => u.cost <= maxCost);
    const prefPool = pool.filter(u => u.traits.includes(aiPrefTrait));

    // Grow AI squad up to targetCap and promote units to 2★ / 3★ as stages advance
    while (aiRoster.length < targetCap){
      const src = (prefPool.length && Math.random() < 0.62) ? prefPool : pool;
      const pick = src[Math.floor(Math.random() * src.length)];
      aiRoster.push({ unitId: pick.id, star: 1 });
    }
    // Upgrade chance per round based on stage & difficulty
    const upChance = Math.min(0.85, (totalRound - 1) * 0.14 * diffMul);
    if (totalRound >= 2 && Math.random() < upChance && aiRoster.length){
      const cand = aiRoster.find(u => u.star === 1) || (totalRound >= 6 ? aiRoster.find(u => u.star === 2) : null);
      if (cand) cand.star = Math.min(3, cand.star + 1);
    }
    // Occasionally upgrade a low-cost slot into a higher-tier flagship in late stages
    if (totalRound >= 5 && Math.random() < 0.45 * diffMul){
      const lowIdx = aiRoster.findIndex(u => getTacticsUnit(u.unitId).cost <= 2);
      const hiPool = TACTICS_UNITS.filter(u => u.cost >= 4 && u.cost <= maxCost);
      if (lowIdx >= 0 && hiPool.length){
        const hi = hiPool[Math.floor(Math.random() * hiPool.length)];
        aiRoster[lowIdx] = { unitId: hi.id, star: totalRound >= 8 ? 2 : 1 };
      }
    }

    // Position frontliners (range <= 2 or bastion) on rows 4..5, backliners on rows 6..7 (then mirrored to 0..3!)
    const front = [], back = [];
    for (const u of aiRoster){
      const def = getTacticsUnit(u.unitId);
      if (def.range <= 2 || def.traits.includes('bastion')) front.push(u);
      else back.push(u);
    }
    const spec = [];
    const placeLine = (arr, rowOrder) => {
      const cols = [3, 2, 4, 1, 5, 0, 6];
      let idx = 0;
      for (const u of arr){
        const r = rowOrder[Math.floor(idx / cols.length) % rowOrder.length];
        const c = cols[idx % cols.length];
        spec.push({ unitId: u.unitId, star: u.star, col: c, row: r });
        idx++;
      }
    };
    placeLine(front, [4, 5, 6]);
    placeLine(back, [7, 6, 5]);
    oppBoardSpec = spec;
  }

  /* ---- Combat Engine ---- */
  function clearCombatEntities(){
    for (const cu of combatUnits) disposeRig(cu.rig);
    combatUnits = [];
    for (const p of projectiles) if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh);
    projectiles.length = 0;
    for (const b of beams) if (b.mesh && b.mesh.parent) b.mesh.parent.remove(b.mesh);
    beams.length = 0;
  }

  function autoFillEmptySlots(){
    while (boardUnitsOfOwner().length < unitCap()){
      const b = benchUnitsOfOwner()[0];
      const h = firstFreePlayerHex();
      if (!b || !h) break;
      b.loc = 'board'; b.col = h.col; b.row = h.row; b.slot = -1;
    }
    syncOwnedUnitPositions();
  }

  function serializeMyBoard(){
    return boardUnitsOfOwner().map(u => ({ unitId: u.unitId, star: u.star, col: u.col, row: u.row }));
  }

  function requestStartCombat(){
    if (phase !== 'planning') return;
    if (pendingAugments){
      pickAugment(pendingAugments[0].id);
    }
    autoFillEmptySlots();
    if (mode === 'pvp'){
      pvpMyReady = true;
      const mySpec = serializeMyBoard();
      if (isHost) pvpSeed = (totalRound * 9973 + Math.floor(Math.random() * 65535)) >>> 0;
      p2p.sendEvent('tac_board', {
        round: totalRound,
        units: mySpec,
        hp, level, gold,
        seed: isHost ? pvpSeed : 0,
        callsign: myCallsign
      });
      if (pvpOppPayload && pvpOppPayload.round === totalRound){
        beginCombat(mySpec, pvpOppPayload.units || [], isHost ? pvpSeed : (pvpOppPayload.seed || pvpSeed));
      } else {
        showBanner('READY! WAITING FOR OPPONENT...', '#63E0FF', 3.0);
        renderAllUI();
      }
    } else {
      buildAiBoardForRound();
      beginCombat(serializeMyBoard(), oppBoardSpec, (totalRound * 7919 + 42) >>> 0);
    }
  }

  function spawnCombatUnit(spec, team, traitsEval, augs){
    const def = getTacticsUnit(spec.unitId);
    const st = scaledStats(def, spec.star);
    // Mirror opponent coords onto rows 0..3
    const col = team === 'enemy' ? (colsNow() - 1 - spec.col) : spec.col;
    const row = team === 'enemy' ? (rowsNow() - 1 - spec.row) : spec.row;
    const pos = hexToWorld(col, row);

    let maxHp = st.maxHp;
    let atk = st.atk;
    let as = st.as;
    let arm = st.arm;
    let spellMul = st.spellMul;
    let shield = 0;
    let mana = st.startMana;
    let critChance = 0.15;
    let critMult = 1.50;
    let omnivamp = 0;
    let reflect = 0;
    let stealthT = 0;
    let killMana = 0;
    let bonusSeekers = 0;
    let bomberSplash = false;
    let strikVolley = 0;
    let leapBackline = false;

    const trTier = (id) => (traitsEval.byId[id] ? traitsEval.byId[id].tier : 0);
    const hasTr = (id) => def.traits.includes(id);

    // Apply Origin Synergies
    const vanT = trTier('vanguard');
    if (vanT > 0 && hasTr('vanguard')){ as *= (vanT === 2 ? 1.48 : 1.22); atk *= (vanT === 2 ? 1.35 : 1.15); }
    const irnT = trTier('ironclad');
    if (irnT > 0 && hasTr('ironclad')){ arm += (irnT === 2 ? 60 : 25); shield += (irnT === 2 ? 460 : 200); }
    const rotT = trTier('rotorwing');
    if (rotT > 0 && hasTr('rotorwing')){ omnivamp += (rotT === 2 ? 0.42 : 0.22); mana += (rotT === 2 ? 45 : 20); }
    const blkT = trTier('blackops');
    if (blkT > 0 && hasTr('blackops')){ stealthT = 2.2; critMult += (blkT === 2 ? 0.65 : 0.30); killMana += (blkT === 2 ? 40 : 20); }

    // Apply Class Synergies
    const strT = trTier('striker');
    if (strT > 0 && hasTr('striker')) strikVolley = strT === 2 ? 1.35 : 0.65;
    const basT = trTier('bastion');
    if (basT > 0 && hasTr('bastion')){ maxHp += (basT === 2 ? 620 : 260); reflect = basT === 2 ? 0.36 : 0.18; }
    const intT = trTier('interceptor');
    if (intT > 0 && hasTr('interceptor')){ leapBackline = true; critChance += (intT === 2 ? 0.60 : 0.28); }
    const skrT = trTier('skirmisher');
    if (skrT > 0 && hasTr('skirmisher')) bonusSeekers = skrT;
    const bmbT = trTier('bomber');
    if (bmbT > 0 && hasTr('bomber')){ spellMul *= (bmbT === 2 ? 1.72 : 1.30); bomberSplash = true; }

    // Apply Player Tactical Doctrine Augments
    if (augs && augs.length){
      if (augs.includes('overclock')){ as *= 1.22; mana += 15; }
      if (augs.includes('reactive_shd')) shield += 280;
      if (augs.includes('heavy_ord')){ spellMul *= 1.28; atk *= 1.15; }
    }

    const rig = buildUnitRig(def.id, spec.star, team);
    rig.group.position.set(pos.x, 0, pos.z);
    unitGroup.add(rig.group);

    return {
      cid: uidSeq++,
      unitId: def.id, def, star: spec.star, team,
      col, row, x: pos.x, z: pos.z, targetX: pos.x, targetZ: pos.z,
      hp: Math.round(maxHp), maxHp: Math.round(maxHp),
      shield: Math.round(shield), maxShield: Math.round(shield),
      mana: Math.min(st.maxMana, mana), maxMana: st.maxMana,
      atk: Math.round(atk), as: +as.toFixed(2), arm: Math.round(arm),
      range: st.range, spellMul, critChance, critMult, omnivamp, reflect, abilityCd: 0, dmgRed: 0, dmgRedT: 0,
    // hit model: shooters are accurate, missile boats less so, skirmishers evade
    acc: (function(){
      let a = 0.86 + Math.max(-0.08, Math.min(0.10, (st.atk - 50) * 0.0015));
      if (hasTr('striker')) a += 0.05;
      if (hasTr('interceptor')) a += 0.04;
      if (hasTr('blackops')) a += 0.03;
      if (hasTr('skyfire')) a += 0.02;
      if (st.range >= 4) a += 0.03;
      return Math.max(0.55, Math.min(0.98, a));
    })(),
    eva: (function(){
      let e = 0.03 + (spec.star - 1) * 0.012;
      if (hasTr('skirmisher')) e += 0.05;
      if (hasTr('rotorwing')) e += 0.04;
      if (hasTr('interceptor')) e += 0.05;
      if (hasTr('blackops')) e += 0.06;
      return Math.max(0, Math.min(0.42, e));
    })(),
    pen: hasTr('skyfire') ? 0.12 : (st.range >= 4 ? 0.08 : 0),
      stealthT, killMana, bonusSeekers, bomberSplash, strikVolley, leapBackline,
      healOnKill: !!(augs && augs.includes('ace_repair')),
      alive: true, atkCd: 0.35 + combatRng() * 0.25, moveCd: 0, stunT: 0,
      atkCount: 0, hitFlash: 0, castFlash: 0, rollT: 0,
      rig
    };
  }

  function beginCombat(mySpec, oppSpec, seed){
    clearCombatEntities();
    combatRng = makeRng(seed);
    phase = 'combat';
    phaseT = 35;
    try {
      const heavy = oppSpec.some(s => getTacticsUnit(s.unitId).cost >= 4);
      const bossUnit = oppSpec.some(s => getTacticsUnit(s.unitId).cost >= 5);
      comms.say(bossUnit ? 'boss' : (heavy ? 'heavy' : 'incoming'), { prio: bossUnit ? 2 : 1 });
    } catch (_) {}
    combatElapsed = 0;
    overtime = false;
    pvpMyReady = false; pvpOppReady = false; pvpOppPayload = null;
    dragUid = null; isDragging = false;

    // Hide planning rigs on board (keep bench visible!)
    syncOwnedUnitPositions();

    const myTr = evaluateTraits(mySpec);
    const oppTr = evaluateTraits(oppSpec);
    skyforgeTimers = {
      player: (myTr.byId.skyforge && myTr.byId.skyforge.tier > 0) ? 2.5 : -1,
      enemy: (oppTr.byId.skyforge && oppTr.byId.skyforge.tier > 0) ? 2.5 : -1
    };

    for (const s of mySpec) combatUnits.push(spawnCombatUnit(s, 'player', myTr, playerAugments));
    for (const s of oppSpec) combatUnits.push(spawnCombatUnit(s, 'enemy', oppTr, []));

    // Interceptor backline leap at combat start!
    for (const u of combatUnits){
      if (!u.leapBackline) continue;
      const targetRow = u.team === 'player' ? 0 : rowsNow() - 1;
      const occ = new Set(combatUnits.filter(x => x.alive && x !== u).map(x => x.col + ',' + x.row));
      let dest = null;
      for (const r of (u.team === 'player' ? [0, 1] : [7, 6])){
        for (const dc of [0, -1, 1, -2, 2, -3, 3]){
          const c = u.col + dc;
          if (c >= 0 && c < colsNow() && !occ.has(c + ',' + r)){ dest = { col: c, row: r }; break; }
        }
        if (dest) break;
      }
      if (dest){
        u.col = dest.col; u.row = dest.row;
        const p = hexToWorld(dest.col, dest.row);
        u.targetX = p.x; u.targetZ = p.z;
        spawnBeamVfx(u.x, 14, u.z, p.x, 14, p.z, 0x52F2D6, 1.8, 0.35);
      }
    }

    showBanner('STAGE ' + stage + '-' + roundInStage + ' · COMBAT ENGAGED!', '#FFB347', 1.8);
    sfx.launch && sfx.launch();
    renderAllUI();
  }

  function stanceMods(){
    if (battleStance === 'aggressive') return { atk: 1.12, acc: -0.04, eva: -0.02 };
    if (battleStance === 'evasive') return { atk: 0.92, acc: 0.02, eva: 0.08 };
    return { atk: 1.0, acc: 0, eva: 0 };
  }

  function positionalBonus(u, t, allies){
    let mult = 1;
    const tags = [];
    if (!u || !t) return { mult, tags };
    // BEHIND: attacker inside the target's rear arc (target faces its own target)
    const facing = (t.rig && t.rig.bodyPivot) ? t.rig.bodyPivot.rotation.y : 0;
    const angTo = Math.atan2(u.x - t.x, u.z - t.z);
    let dAng = Math.abs(((angTo - facing + Math.PI) % (Math.PI * 2)) - Math.PI);
    if (dAng > Math.PI) dAng = Math.PI * 2 - dAng;
    if (dAng > Math.PI * 0.62){
      mult *= 1.15; tags.push('BEHIND');
    }
    // FLANK: an ally is adjacent to the target on the other side
    for (const a of (allies || [])){
      if (!a || a === u || !a.alive) continue;
      if (hexDist(a.col, a.row, t.col, t.row) <= 1){ mult *= 1.08; tags.push('FLANK'); break; }
    }
    // SURROUNDED: 2+ melee allies adjacent
    let adj = 0;
    for (const a of (allies || [])){ if (a && a.alive && a !== u && hexDist(a.col, a.row, t.col, t.row) <= 1) adj++; }
    if (adj >= 2){ mult *= 1.04; tags.push('SURROUNDED'); }
    return { mult, tags };
  }

  function logCombat(text, col){
    combatLog.push({ round: totalRound, text: String(text), col: col || '#9FB3C8', t: Date.now() });
    if (combatLog.length > 40) combatLog.shift();
  }

  function applyDamage(attacker, target, rawDmg, kind, isAbility, accMod, tags){
    if (!target || !target.alive) return 0;
    if (attacker && attacker !== target && losBlocked(attacker, target)){
      spawnPopup(target.x, 30, target.z, 'BLOCKED', '#8FA6BA', true);
      return 0;
    }
    // hit chance: attacker accuracy vs target evasion (abilities are more forgiving)
    if (attacker && attacker !== target && kind !== 'true'){
      const acc = (attacker.acc != null ? attacker.acc : 0.88) + (isAbility ? 0.07 : 0) + (accMod || 0);
      const eva = target.eva != null ? target.eva : 0.04;
      const hitChance = Math.max(0.35, Math.min(0.99, acc - eva));
      if (combatRng() > hitChance){
        if (attacker) attacker.missStreak = (attacker.missStreak || 0) + 1;
        spawnPopup(target.x + (combatRng() - 0.5) * 12, 26, target.z, 'MISS', '#9FB3C8', false);
        spawnRingVfx(target.x, 8, target.z, 0x9FB3C8, 2.6, 0.22);
        logCombat('MISS · ' + (((attacker.def && attacker.def.name) || attacker.unitId || 'UNIT') + (attacker.team === 'player' ? ' [P]' : ' [E]')) + ' ✕ ' + (((target.def && target.def.name) || target.unitId || 'TARGET') + (target.team === 'player' ? ' [P]' : ' [E]')) + ' (' + Math.round(hitChance * 100) + '% hit)', '#7A8CA0');
        return 0;
      }
    }
    const effArm = Math.max(0, (target.arm || 0) * (1 - (attacker && attacker.pen ? attacker.pen : 0)));
    const armorRed = 100 / (100 + effArm);
    const mitigated = kind === 'true' ? 0 : Math.round((1 - armorRed) * 100);
    let dmg = rawDmg * (kind === 'true' ? 1 : armorRed);
    if (target.dmgRedT > 0 && target.dmgRed > 0) dmg *= (1 - target.dmgRed);
    let isCrit = false;
    if (attacker && combatRng() < attacker.critChance){
      isCrit = true;
      dmg *= attacker.critMult;
    }
    dmg = Math.max(8, Math.round(dmg));
    let rem = dmg;
    if (target.shield > 0){
      const absorb = Math.min(target.shield, rem);
      target.shield -= absorb;
      rem -= absorb;
    }
    if (rem > 0){
      target.hp = Math.max(0, target.hp - rem);
      target.mana = Math.min(target.maxMana, target.mana + Math.min(22, Math.round(rem * 0.06)));
    }
    target.hitFlash = 0.14;
    if (attacker){ if (attacker.team === 'player') totalDmgDealt += dmg; attacker.missStreak = 0; }

    // Omnivamp heal
    if (attacker && attacker.alive && attacker.omnivamp > 0){
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(dmg * attacker.omnivamp));
    }
    // Bastion reflect on basic attacks
    if (!isAbility && attacker && attacker.alive && target.reflect > 0){
      const refDmg = Math.max(5, Math.round(dmg * target.reflect));
      attacker.hp = Math.max(1, attacker.hp - refDmg);
    }

    if (mitigated >= 35 && target.alive) spawnPopup(target.x, 34, target.z, 'DEFLECT', '#B8ECF8', false);
    spawnPopup(target.x + (combatRng() - 0.5) * 14, 24, target.z, (isCrit ? '!' : '') + dmg, isCrit ? '#FFD048' : (isAbility ? '#63E0FF' : '#FFFFFF'), isCrit || isAbility);
    logCombat((tags && tags.length ? tags.join('/') + ' ' : '') + (attacker ? (((attacker.def && attacker.def.name) || attacker.unitId || 'UNIT') + (attacker.team === 'player' ? ' [P]' : ' [E]')) : 'FIELD') + (isAbility ? ' ABILITY' : ' HIT') +
      ' → ' + (((target.def && target.def.name) || target.unitId || 'TARGET') + (target.team === 'player' ? ' [P]' : ' [E]')) + '  ' + dmg +
      (isCrit ? ' CRIT' : '') + (mitigated ? ' (-' + mitigated + '% ARM)' : '') +
      (target.shield > 0 ? ' [SHD ' + Math.round(target.shield) + ']' : ''),
      isCrit ? '#FFD048' : (isAbility ? '#63E0FF' : '#E8EEF4'));
    if (target.hp <= 0) logCombat('KILL · ' + (((target.def && target.def.name) || target.unitId || 'TARGET') + (target.team === 'player' ? ' [P]' : ' [E]')) + ' destroyed by ' + (attacker ? (((attacker.def && attacker.def.name) || attacker.unitId || 'UNIT') + (attacker.team === 'player' ? ' [P]' : ' [E]')) : 'FIELD'), '#FF6B38');

    if (target.hp <= 0){
      target.alive = false;
      spawnRingVfx(target.x, 6, target.z, 0xFF6B38, 7.2, 0.7);
      spawnRingVfx(target.x, 14, target.z, 0xFFD048, 4.0, 0.5);
      disposeRig(target.rig);
      sfx.boom && sfx.boom(160);
      if (attacker && attacker.alive){
        if (attacker.team === 'player') totalKills++;
        if (attacker.killMana > 0) attacker.mana = Math.min(attacker.maxMana, attacker.mana + attacker.killMana);
        if (attacker.healOnKill) attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(attacker.maxHp * 0.18));
      }
    }
    return dmg;
  }

  function fireProjectile(attacker, target, dmg, colHex, isAbility, splashRadius, accMod, tags){
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(isAbility ? 3.8 : 2.4, 6, 5),
      new THREE.MeshBasicMaterial({ color: colHex || 0xFFE08A })
    );
    m.position.set(attacker.x, 14, attacker.z);
    vfxGroup.add(m);
    projectiles.push({
      mesh: m, x: attacker.x, y: 14, z: attacker.z,
      tx: target.x, ty: 14, tz: target.z,
      attacker, target, dmg, spd: isAbility ? 340 : 440,
      isAbility: !!isAbility, splashRadius: splashRadius || 0,
      colHex: colHex || 0xFFE08A, life: 1.6
    , accMod: accMod || 0, tags: tags || []});
  }

  /* Execute each of the 20 unique Glitchwing signature abilities! */
  function castAbility(u, target, foes, allies){
    u.mana = 0;
    u.castFlash = 0.45;
    const ab = u.def.ability;
    const sp = u.spellMul;
    const colHex = parseInt((ab.col || '#63E0FF').replace('#', ''), 16) || 0x63E0FF;
    spawnPopup(u.x, 34, u.z, ab.name, ab.col || '#63E0FF', true);
    spawnRingVfx(u.x, 5, u.z, colHex, 3.6, 0.40);
    sfx.missile && sfx.missile();

    const hitAoE = (cx, cz, hexRad, dmg, stunSec) => {
      spawnRingVfx(cx, 6, cz, colHex, 3.5 + hexRad * 2.4, 0.55);
      for (const f of foes){
        if (!f.alive) continue;
        if (Math.hypot(f.x - cx, f.z - cz) <= (hexRad * 46 + 18)){
          applyDamage(u, f, dmg, 'ability', true);
          if (stunSec && f.alive) f.stunT = Math.max(f.stunT, stunSec);
        }
      }
    };

    switch (ab.id){
      case 'overdrive':
        u.shield += Math.round(160 * sp);
        for (let i = 0; i < 4; i++) fireProjectile(u, target, Math.round(u.atk * 0.55 * sp), colHex, true);
        break;
      case 'swarm': {
        const low = foes.slice().sort((a, b) => a.hp - b.hp);
        for (let i = 0; i < 3; i++){
          const t = low[i % low.length];
          if (t) fireProjectile(u, t, Math.round(92 * sp), colHex, true);
        }
        break;
      }
      case 'carpet':
        hitAoE(target.x, target.z, 1.35, Math.round(195 * sp), 0);
        break;
      case 'aegis':
        u.shield += Math.round(280 * sp);
        hitAoE(u.x, u.z, 1.3, Math.round(145 * sp), 0);
        break;
      case 'blink':
        u.rollT = 0.50;
        spawnBeamVfx(u.x, 14, u.z, target.x, 14, target.z, colHex, 2.4, 0.30);
        applyDamage(u, target, Math.round(240 * sp), 'ability', true);
        break;
      case 'flak':
        hitAoE(u.x, u.z, 1.5, Math.round(210 * sp), 1.3);
        break;
      case 'flakwall':
        u.shield += Math.round(260 * sp);
        hitAoE(target.x, target.z, 1.6, Math.round(195 * sp), 0.6);
        break;
      case 'scissor': {
        const picks = foes.slice(0, 2);
        for (const f of picks){
          spawnBeamVfx(u.x, 16, u.z, f.x, 14, f.z, colHex, 3.0, 0.36);
          applyDamage(u, f, Math.round(225 * sp), 'ability', true);
        }
        break;
      }
      case 'cobra':
        u.rollT = 0.55;
        for (const f of foes.slice(0, 3)) fireProjectile(u, f, Math.round(175 * sp), colHex, true);
        break;
      case 'stealth': {
        // PREDATOR: cloak, port BEHIND the target (rear arc), 50% damage reduction for 3s.
        u.stealthT = Math.max(u.stealthT, 1.4);
        u.abilityCd = 60;
        const nbrsP = hexNeighbors(target.col, target.row);
        const occP = new Set(combatUnits.filter(x => x.alive).map(x => x.col + ',' + x.row));
        let bestP = null, bestAng = -1;
        const tFacing = (target.rig && target.rig.bodyPivot) ? target.rig.bodyPivot.rotation.y : 0;
        for (const [nc, nr] of nbrsP){
          if (occP.has(nc + ',' + nr)) continue;
          const wp = hexToWorld(nc, nr);
          const ang = Math.atan2(wp.x - target.x, wp.z - target.z);
          let dA = Math.abs(((ang - tFacing + Math.PI) % (Math.PI * 2)) - Math.PI);
          if (dA > Math.PI) dA = Math.PI * 2 - dA;
          if (dA > bestAng){ bestAng = dA; bestP = [nc, nr, wp]; }
        }
        if (!bestP){
          // no free behind hex: fall back to any free neighbour, else abort cleanly
          for (const [nc, nr] of nbrsP){
            if (occP.has(nc + ',' + nr)) continue;
            const wp2 = hexToWorld(nc, nr);
            bestP = [nc, nr, wp2]; break;
          }
        }
        if (!bestP){
          u.abilityCd = 4; u.mana = Math.max(0, u.maxMana - 10);
          logCombat('STEALTH · no free hex — PREDATOR holds', '#C46BFF');
          break;
        }
        u.col = bestP[0]; u.row = bestP[1];
        u.x = bestP[2].x; u.z = bestP[2].z; u.targetX = u.x; u.targetZ = u.z;
        spawnRingVfx(u.x, 10, u.z, 0xC46BFF, 3.2, 0.45);
        u.dmgRed = 0.5; u.dmgRedT = 3;
        logCombat('STEALTH · PREDATOR ports BEHIND ' + ((target.def && target.def.name) || 'TARGET') + ' (50% DR 3s)', '#C46BFF');
        break;
      }
      case 'ecm':
        u.stealthT = Math.max(u.stealthT, 1.6);
        fireProjectile(u, target, Math.round(325 * sp), colHex, true, u.bomberSplash ? 1.0 : 0);
        break;
      case 'shockring':
        hitAoE(u.x, u.z, 2.2, Math.round(275 * sp), 0);
        break;
      case 'strafe':
        for (const f of foes.slice(0, 3)){
          spawnBeamVfx(u.x, 15, u.z, f.x, 14, f.z, colHex, 2.6, 0.32);
          applyDamage(u, f, Math.round(245 * sp), 'ability', true);
        }
        break;
      case 'emp':
        hitAoE(target.x, target.z, 1.8, Math.round(330 * sp), 1.8);
        break;
      case 'stealth':
        u.stealthT = Math.max(u.stealthT, 1.5);
        u.hp = Math.min(u.maxHp, u.hp + Math.round(210 * sp));
        for (let i = 0; i < 4; i++){
          const f = foes[i % foes.length];
          if (f) fireProjectile(u, f, Math.round(135 * sp), colHex, true);
        }
        break;
      case 'seekers':
        for (let i = 0; i < 4; i++){
          const f = foes[i % foes.length];
          if (f) fireProjectile(u, f, Math.round(195 * sp), colHex, true);
        }
        break;
      case 'lasergrid':
        for (const al of allies){ if (al.alive) al.shield += Math.round(230 * sp); }
        for (const f of foes.slice(0, 3)){
          spawnBeamVfx(u.x, 18, u.z, f.x, 14, f.z, colHex, 3.2, 0.42);
          applyDamage(u, f, Math.round(275 * sp), 'ability', true);
        }
        break;
      case 'solar':
        u.hp = Math.min(u.maxHp, u.hp + Math.round(260 * sp));
        for (const f of foes.slice(0, 4)){
          spawnBeamVfx(u.x, 16, u.z, f.x, 14, f.z, colHex, 3.6, 0.42);
          applyDamage(u, f, Math.round(420 * sp), 'ability', true);
        }
        break;
      case 'railgun':
        spawnBeamVfx(u.x, 16, u.z, target.x, 14, target.z, colHex, 4.4, 0.48);
        applyDamage(u, target, Math.round(540 * sp), 'true', true);
        if (target.alive && target.hp < target.maxHp * 0.22) applyDamage(u, target, 9999, 'true', true);
        break;
      case 'mines':
        for (let i = 0; i < Math.min(4, foes.length); i++){
          hitAoE(foes[i].x, foes[i].z, 1.35, Math.round(280 * sp), 0.7);
        }
        break;
      case 'omega':
      default:
        for (const f of foes.slice(0, 4)){
          spawnBeamVfx(u.x, 20, u.z, f.x, 14, f.z, colHex, 4.2, 0.50);
          applyDamage(u, f, Math.round(460 * sp), 'ability', true);
        }
        break;
    }

    // Skirmisher synergy bonus homing Sidewinders on cast!
    if (u.bonusSeekers > 0 && foes.length){
      const dmg = u.bonusSeekers >= 2 ? 145 : 110;
      for (let i = 0; i < u.bonusSeekers; i++){
        const f = foes[i % foes.length];
        if (f && f.alive) fireProjectile(u, f, dmg, 0xFF6B94, true);
      }
    }
    // Bomber synergy splash on single-target casts
    if (u.bomberSplash && target && target.alive){
      for (const f of foes){
        if (f !== target && f.alive && Math.hypot(f.x - target.x, f.z - target.z) <= 56){
          applyDamage(u, f, Math.round(95 * sp), 'ability', true);
        }
      }
    }
  }

  function stepCombat(dt){
    combatElapsed += dt;
    if (!overtime && combatElapsed >= 22){
      overtime = true;
      showBanner('OVERTIME! +100% ATTACK SPEED', '#FF5244', 2.0);
    }

    const playerAlive = combatUnits.filter(u => u.alive && u.team === 'player');
    const enemyAlive  = combatUnits.filter(u => u.alive && u.team === 'enemy');

    if (playerAlive.length === 0 || enemyAlive.length === 0 || phaseT <= 0){
      resolveCombat(playerAlive.length, enemyAlive.length);
      return;
    }

    // Skyforge Origin: Orbital Artillery strike every 4.5s!
    for (const side of ['player', 'enemy']){
      if (skyforgeTimers[side] < 0) continue;
      skyforgeTimers[side] -= dt;
      if (skyforgeTimers[side] <= 0){
        skyforgeTimers[side] = 4.5;
        const foes = side === 'player' ? enemyAlive : playerAlive;
        if (foes.length){
          const hi = foes.slice().sort((a, b) => b.hp - a.hp)[0];
          const tr = evaluateTraits(side === 'player' ? serializeMyBoard() : oppBoardSpec);
          const tier = (tr.byId.skyforge && tr.byId.skyforge.tier) || 1;
          const dmg = tier >= 2 ? 420 : 180;
          spawnBeamVfx(hi.x, 180, hi.z, hi.x, 6, hi.z, 0xFF7852, 5.2, 0.42);
          spawnRingVfx(hi.x, 6, hi.z, 0xFF7852, 5.4, 0.55);
          for (const f of foes){
            if (Math.hypot(f.x - hi.x, f.z - hi.z) <= 56) applyDamage(null, f, dmg, 'ability', true);
          }
          sfx.boom && sfx.boom(120);
        }
      }
    }

    const occSet = new Set(combatUnits.filter(x => x.alive).map(x => x.col + ',' + x.row));
    const speedMul = overtime ? 2.0 : 1.0;

    for (const u of combatUnits){
      if (!u.alive) continue;
      if (u.stealthT > 0) u.stealthT = Math.max(0, u.stealthT - dt);
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
      if (u.castFlash > 0) u.castFlash = Math.max(0, u.castFlash - dt);
      if (u.rollT > 0) u.rollT = Math.max(0, u.rollT - dt);
      if (u.lungeT > 0) u.lungeT = Math.max(0, u.lungeT - dt);
      if (u.abilityCd > 0) u.abilityCd = Math.max(0, u.abilityCd - dt);
      if (u.dmgRedT > 0) u.dmgRedT = Math.max(0, u.dmgRedT - dt);

      // Smoothly interpolate 3D position toward hex center
      u.x += (u.targetX - u.x) * Math.min(1, dt * 8.5);
      u.z += (u.targetZ - u.z) * Math.min(1, dt * 8.5);
      if (u.rig){
        const bob = Math.sin(combatElapsed * 3.4 + u.cid) * 1.4;
        u.rig.group.position.set(u.x, bob, u.z);
        u.rig.bodyPivot.rotation.z = u.rollT > 0 ? ((1 - u.rollT / 0.55) * Math.PI * 2) : 0;
        const lg = 1 + (u.lungeT > 0 ? u.lungeT * 0.22 : 0);
        u.rig.model.scale.setScalar((u.rig.baseScale || 1) * lg);
        if (u.rig.isChopper) setStealthVisual(u.rig.model, u.stealthT > 0, combatElapsed);
      }

      if (u.stunT > 0){ u.stunT = Math.max(0, u.stunT - dt); continue; }

      const foes = (u.team === 'player' ? enemyAlive : playerAlive).filter(f => f.alive);
      if (!foes.length) continue;
      // Prefer non-stealthed foes unless all are stealthed
      const visFoes = foes.filter(f => f.stealthT <= 0);
      const targetPool = visFoes.length ? visFoes : foes;

      let best = targetPool[0], bestD = hexDist(u.col, u.row, best.col, best.row);
      for (let i = 1; i < targetPool.length; i++){
        const d = hexDist(u.col, u.row, targetPool[i].col, targetPool[i].row);
        if (d < bestD){ bestD = d; best = targetPool[i]; }
      }

      // Smoothly face target
      if (u.rig && best){
        const wantY = Math.atan2(best.x - u.x, best.z - u.z) + u.rig.faceOffset;
        let diff = (wantY - u.rig.bodyPivot.rotation.y) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        u.rig.bodyPivot.rotation.y += diff * Math.min(1, dt * 10);
      }

      // Retreat never cancels an attack: if the target is in range, shoot first.
      if (bestD <= u.range){
        u.atkCd -= dt * speedMul;
        if (u.atkCd <= 0){
          u.atkCd = 1 / Math.max(0.35, u.as);
          const abId = (u.def && u.def.ability && u.def.ability.id) || '';
          const stealthReady = (abId !== 'stealth') || (bestD >= 1 && bestD <= 2 && u.abilityCd <= 0);
          if (u.mana >= u.maxMana && stealthReady){
            const allies = u.team === 'player' ? playerAlive : enemyAlive;
            castAbility(u, best, foes, allies);
          } else {
            u.atkCount++;
            u.mana = Math.min(u.maxMana, u.mana + 12);
            const colHex = u.team === 'player' ? 0x63E0FF : 0xFF7852;
            const pb = positionalBonus(u, best, (u.team === 'player' ? playerAlive : enemyAlive));
            const sm = stanceMods();
            const distNow = hexDist(u.col, u.row, best.col, best.row);
            const falloff = -Math.max(0, distNow - u.range) * 0.04;
            fireProjectile(u, best, Math.round(u.atk * pb.mult * (u.team === 'player' ? sm.atk : 1)), colHex, false, 0, sm.acc + falloff, pb.tags);
            u.lungeT = 0.18;
            spawnRingVfx(u.x, 10, u.z, colHex, 2.2, 0.18);
            if (sfx.laser) sfx.laser(); else if (sfx.shot) sfx.shot();
            if (u.strikVolley > 0 && u.atkCount % 3 === 0){
              fireProjectile(u, best, Math.round(u.atk * u.strikVolley), 0xFFE08A, false);
            }
          }
          // EVASIVE RETREAT: after firing, step one hex toward our own deployment side
          // (player = lower rows, AI = upper rows) without breaking line of fire.
          if (u.retreatCd > 0) u.retreatCd = Math.max(0, u.retreatCd - dt);
          const wantRetreat = (battleStance === 'evasive' && u.hp < u.maxHp * 0.45 && u.retreatCd <= 0);
          if (wantRetreat){
            const nbrsR = hexNeighbors(u.col, u.row);
            let back = null, backD = bestD;
            for (const [nc, nr] of nbrsR){
              if (occSet.has(nc + ',' + nr)) continue;
            if (blockedAt(nc, nr)) continue;
              const towardOwn = (u.team === 'player') ? (nr < u.row) : (nr > u.row);
              if (!towardOwn) continue;
              const d = hexDist(nc, nr, best.col, best.row);
              if (d >= backD){ backD = d; back = [nc, nr]; }
            }
            if (back){
              occSet.delete(u.col + ',' + u.row);
              u.col = back[0]; u.row = back[1];
              occSet.add(u.col + ',' + u.row);
              const pb = hexToWorld(u.col, u.row);
              u.targetX = pb.x; u.targetZ = pb.z;
              u.retreatCd = 1.2;
            }
          }
        }
      } else {
        u.moveCd -= dt;
        if (u.moveCd <= 0){
          // Step one hex closer to target!
          const nbrs = hexNeighbors(u.col, u.row);
          let step = null, stepD = bestD;
          for (const [nc, nr] of nbrs){
            if (occSet.has(nc + ',' + nr)) continue;
            if (blockedAt(nc, nr)) continue;
            const d = hexDist(nc, nr, best.col, best.row);
            if (d < stepD){ stepD = d; step = [nc, nr]; }
          }
          if (step){
            occSet.delete(u.col + ',' + u.row);
            u.col = step[0]; u.row = step[1];
            occSet.add(u.col + ',' + u.row);
            const p = hexToWorld(u.col, u.row);
            u.targetX = p.x; u.targetZ = p.z;
            u.moveCd = 0.42;
            if (u.missStreak >= 3){
              u.missStreak = 0;
              logCombat('REPOSITION · ' + (((u.def && u.def.name) || u.unitId) + (u.team === 'player' ? ' [P]' : ' [E]')) + ' seeks a better angle', '#63E0FF');
            }
          } else {
            u.moveCd = 0.25;
          }
        }
      }
    }
  }

  function resolveCombat(pAlive, eAlive){
    phase = 'resolve';
    phaseT = 2.6;
    const baseDmg = stageBaseDamage(stage);
    let outcome = 'D';

    lastDmgToEnemy = 0;
    if (pAlive > eAlive){
      outcome = 'W';
      totalWins++;
      const dmg = baseDmg + pAlive;
      oppHp = Math.max(0, oppHp - dmg);
      lastDmgToEnemy = dmg;
      streak = streak >= 0 ? streak + 1 : 1;
      gold += 1; // +1G win bonus!
      oppStreak = oppStreak <= 0 ? oppStreak - 1 : -1;
      showBanner('VICTORY! -' + dmg + ' ENEMY COMMAND HP (+1G)', '#6CE08A', 2.4);
      sfx.pickup();
    } else if (eAlive > pAlive){
      outcome = 'L';
      totalLosses++;
      const dmg = baseDmg + eAlive;
      hp = Math.max(0, hp - dmg);
      streak = streak <= 0 ? streak - 1 : -1;
      oppStreak = oppStreak >= 0 ? oppStreak + 1 : 1;
      showBanner('DEFEAT! -' + dmg + ' COMMAND HP', '#FF5244', 2.4);
      sfx.thud && sfx.thud();
    } else {
      hp = Math.max(0, hp - baseDmg);
      oppHp = Math.max(0, oppHp - baseDmg);
      showBanner('DRAW! BOTH COMMANDS -' + baseDmg + ' HP', '#FFB347', 2.2);
    }

    try {
      if (hp <= 30 && !lowHullCalled){ lowHullCalled = true; comms.say('low_hp', { prio: 3, force: true }); }
      else if (outcome === 'W') comms.say('kill', { prio: 1 });
      if (Math.abs(streak) === 3) comms.say('kill', { prio: 2 });
    } catch (_) {}

    roundLog.push({ round: totalRound, outcome, dmg: lastDmgToEnemy, oppHp, hp });
    if (roundLog.length > 12) roundLog.shift();

    roundHistory.push(outcome);
    if (roundHistory.length > 7) roundHistory.shift();

    if (mode === 'pvp' && isHost){
      p2p.sendEvent('tac_result', { round: totalRound, hostHp: hp, clientHp: oppHp, outcome });
    }
    renderAllUI();
  }

  function advanceToNextPlanning(){
    clearCombatEntities();
    if (hp <= 0 || oppHp <= 0){
      finishTacticsMatch(oppHp <= 0 && hp > 0);
      return;
    }

    totalRound++;
    roundInStage++;
    if (roundInStage > 5){ roundInStage = 1; stage++; }

    // Authentic TFT Economy payout: Base (+5G) + Interest (1G/10G max +5G) + Streak (+1/+2/+3G) + Augment!
    const baseInc = 5;
    const interest = Math.min(5, Math.floor(gold / 10));
    const absSt = Math.abs(streak);
    const streakInc = absSt >= 5 ? 3 : (absSt >= 4 ? 2 : (absSt >= 2 ? 1 : 0));
    const augInc = playerAugments.includes('war_chest') ? 2 : 0;
    gold += baseInc + interest + streakInc + augInc;

    addXp(2); // +2 free XP per round!

    phase = 'planning';
    phaseT = mode === 'pvp' ? 25 : 22;
    pvpMyReady = false; pvpOppReady = false; pvpOppPayload = null;
    syncOwnedUnitPositions();
    checkStarUps();

    if (!shopLocked) rollShop(true);
    else shopLocked = false;

    // Offer 3-choice Tactical Doctrine Augment at Stage 2-1 and Stage 4-1!
    if ((stage === 2 && roundInStage === 1) || (stage === 4 && roundInStage === 1)){
      offerAugments();
    }

    if (arena) arena.setInterest(gold, oppGold);
    renderAllUI();
  }

  function offerAugments(){
    const avail = AUGMENTS.filter(a => !playerAugments.includes(a.id));
    const shuffled = avail.slice().sort(() => Math.random() - 0.5);
    pendingAugments = shuffled.slice(0, 3);
    renderAugmentModal();
  }

  function pickAugment(augId){
    if (!pendingAugments) return;
    const aug = AUGMENTS.find(a => a.id === augId) || pendingAugments[0];
    pendingAugments = null;
    playerAugments.push(aug.id);
    if (aug.id === 'war_chest') gold += 14;
    if (aug.id === 'squad_cap') bonusCap += 1;
    if (aug.id === 'ace_repair') hp = Math.min(maxHp, hp + 15);
    const modal = $('tacAugModal');
    if (modal) modal.classList.remove('is-on');
    showBanner('DOCTRINE ACTIVE: ' + aug.name, aug.col, 2.2);
    sfx.pickup();
    renderAllUI();
  }

  function finishTacticsMatch(won){
    phase = 'over';
    const pointsEarned = (won ? 420 : 140) + totalWins * 45 + totalKills * 8 + (bestStar >= 3 ? 150 : 0);
    const topUnit = boardUnitsOfOwner().slice().sort((a, b) => (b.star - a.star) || (getTacticsUnit(b.unitId).cost - getTacticsUnit(a.unitId).cost))[0];
    const res = {
      won: !!won,
      mode,
      mapName: getTacticsMap(mapId).name,
      stage: stage + '-' + roundInStage,
      rounds: totalRound,
      wins: totalWins,
      losses: totalLosses,
      kills: totalKills,
      bestStar,
      damage: totalDmgDealt,
      hpLeft: hp,
      pointsEarned,
      planeId: (topUnit && getTacticsUnit(topUnit.unitId).source === 'plane') ? topUnit.unitId : 'kestrel',
      mvpName: topUnit ? getTacticsUnit(topUnit.unitId).name : 'SQUADRON COMMAND'
    };
    try {
      comms.clear();
      if (won){ comms.say('win', { prio: 3, force: true }); announcer.say('win', { priority: 3 }); }
      else comms.say('fail', { prio: 3, force: true });
    } catch (_) {}

    if (mode === 'pvp' && p2p){
      try {
        p2p.sendEvent('tac_final', {
          callsign: myCallsign, wins: totalWins, losses: totalLosses, kills: totalKills, pts: res.pointsEarned,
          bestStar, hp, oppHp, mvp: res.mvpName, rounds: totalRound, stage: res.stage
        });
      } catch (_) {}
    }
    stop();
    if (onMatchEnd) onMatchEnd(res);
  }

  /* ---- 3D VFX & Animation Step ---- */
  function updateVfx(dt, t){
    // Spin aircraft rotors/props & pulse afterburners on all visible rigs
    const allRigs = phase === 'planning'
      ? ownedUnits.map(u => u.rig)
      : combatUnits.filter(u => u.alive).map(u => u.rig).concat(benchUnitsOfOwner().map(u => u.rig));
    for (const rig of allRigs){
      if (!rig) continue;
      if (rig.isChopper) animateRotorcraft(rig.model, dt, { rpm: phase === 'combat' ? 1.35 : 0.9 });
      if (rig.model && rig.model.userData && rig.model.userData.props){
        for (const pr of rig.model.userData.props) pr.rotation.z += dt * 18;
      }
      if (rig.flames && rig.flames.length){
        const sc = phase === 'combat' ? 1.25 : 0.72;
        for (let i = 0; i < rig.flames.length; i++){
          updateMachAfterburner(rig.flames[i], t + i * 0.4, sc, phase === 'combat' ? 0.9 : 0.5, 0.90);
        }
      }
    }

    for (let i = projectiles.length - 1; i >= 0; i--){
      const p = projectiles[i];
      p.life -= dt;
      if (p.target && p.target.alive){ p.tx = p.target.x; p.tz = p.target.z; }
      const dx = p.tx - p.x, dz = p.tz - p.z;
      const dist = Math.hypot(dx, dz);
      const step = p.spd * dt;
      if (dist <= step + 8 || p.life <= 0){
        if (p.target && p.target.alive){
          applyDamage(p.attacker, p.target, p.dmg, p.isAbility ? 'ability' : 'attack', p.isAbility, p.accMod, p.tags);
          if (p.splashRadius > 0){
            spawnRingVfx(p.tx, 6, p.tz, p.colHex, 3.6, 0.35);
          }
        }
        vfxGroup.remove(p.mesh);
        projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * step;
        p.z += (dz / dist) * step;
        p.mesh.position.set(p.x, p.y, p.z);
      }
    }

    for (let i = beams.length - 1; i >= 0; i--){
      const b = beams[i];
      b.life -= dt;
      if (b.life <= 0){ vfxGroup.remove(b.mesh); beams.splice(i, 1); }
      else b.mesh.material.opacity = Math.max(0, b.life / b.maxLife);
    }

    for (let i = rings.length - 1; i >= 0; i--){
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0){ vfxGroup.remove(r.mesh); rings.splice(i, 1); }
      else {
        const k = 1 - r.life / r.maxLife;
        r.mesh.scale.setScalar(1 + k * r.maxScale);
        r.mesh.material.opacity = (1 - k) * 0.9;
      }
    }

    for (let i = popups.length - 1; i >= 0; i--){
      const po = popups[i];
      po.life -= dt;
      po.y += dt * (po.big ? 22 : 16);
      if (po.life <= 0) popups.splice(i, 1);
    }
  }

  /* ---- 2D Overhead Canvas HUD (HP bars, Mana bars, Stars, Popups, Banner) ---- */
  function projectToHud(x, y, z){
    tmpV.set(x, y, z).project(camera);
    return [
      (tmpV.x * 0.5 + 0.5) * hud.width,
      (-tmpV.y * 0.5 + 0.5) * hud.height,
      tmpV.z
    ];
  }

  function drawOverlayHUD(nowSec){
    if (!hctx || !hud) return;
    const W = hud.width, H = hud.height;
    hctx.clearRect(0, 0, W, H);
    hctx.imageSmoothingEnabled = false;

    const list = phase === 'planning'
      ? ownedUnits.map(u => {
          const def = getTacticsUnit(u.unitId);
          const st = scaledStats(def, u.star);
          const p = u.loc === 'board' ? hexToWorld(u.col, u.row) : benchToWorld(u.slot);
          return { x: p.x, z: p.z, hp: st.maxHp, maxHp: st.maxHp, shield: 0, mana: st.startMana, maxMana: st.maxMana, star: u.star, team: 'player', label: def.short, selected: u.uid === selectedUid };
        })
      : combatUnits.filter(u => u.alive).map(u => ({
          x: u.x, z: u.z, hp: u.hp, maxHp: u.maxHp, shield: u.shield, mana: u.mana, maxMana: u.maxMana, star: u.star, team: u.team, label: u.def.short, selected: false
        }));

    for (const u of list){
      const [sx, sy, sz] = projectToHud(u.x, 30, u.z);
      if (sz > 1 || sx < -40 || sx > W + 40 || sy < -30 || sy > H + 30) continue;
      const bw = 44, bh = 6;
      const bx = Math.round(sx - bw * 0.5), by = Math.round(sy - 10);

      // Star pips (1★ steel, 2★ cyan, 3★ gold!)
      const starStr = u.star === 3 ? '★★★' : (u.star === 2 ? '★★' : '★');
      const starCol = u.star === 3 ? '#FFD048' : (u.star === 2 ? '#63E0FF' : '#C8D8E8');
      const sw = textWidth(starStr, 1);
      drawPixelText(hctx, starStr, Math.round(sx - sw * 0.5), by - 9, 1, starCol, '#05080D');

      // Frame
      hctx.fillStyle = u.selected ? '#FFFFFF' : '#080D14';
      hctx.fillRect(bx - 1, by - 1, bw + 2, bh + 5);
      hctx.fillStyle = '#18222D';
      hctx.fillRect(bx, by, bw, bh);

      // HP fill + shield overlay
      const hpFrac = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
      hctx.fillStyle = u.team === 'player' ? '#4CE088' : '#FF5248';
      hctx.fillRect(bx, by, Math.round(bw * hpFrac), bh);
      if (u.shield > 0){
        const shFrac = Math.min(1, u.shield / Math.max(1, u.maxHp));
        hctx.fillStyle = '#E8F6FF';
        hctx.fillRect(bx, by, Math.round(bw * shFrac), 2);
      }

      // Mana bar
      const mFrac = Math.max(0, Math.min(1, u.mana / Math.max(1, u.maxMana)));
      hctx.fillStyle = '#0B1824';
      hctx.fillRect(bx, by + bh, bw, 3);
      hctx.fillStyle = '#48D4FF';
      hctx.fillRect(bx, by + bh, Math.round(bw * mFrac), 3);
    }

    // Floating damage / cast popups
    for (const po of popups){
      const [sx, sy] = projectToHud(po.x, po.y, po.z);
      const scale = po.big ? 2 : 1;
      const tw = textWidth(po.text, scale);
      hctx.save();
      hctx.globalAlpha = Math.max(0, Math.min(1, po.life / (po.maxLife * 0.55)));
      drawPixelText(hctx, po.text, Math.round(sx - tw * 0.5), Math.round(sy), scale, po.col, '#05080D');
      hctx.restore();
    }

    // Center Tactical Status Banner (clean mid-board arcade ribbon — never collides with comms or enemy bench)
    if (statusBannerT > 0 && statusBanner){
      const tw = textWidth(statusBanner, 2);
      const pw = tw + 36, px = Math.round(W * 0.5 - pw * 0.5), py = Math.round(H * 0.43);
      hctx.fillStyle = 'rgba(6,11,18,0.92)';
      hctx.fillRect(px, py, pw, 30);
      hctx.fillStyle = statusBannerCol;
      hctx.fillRect(px, py, 4, 30);
      hctx.fillRect(px + pw - 4, py, 4, 30);
      hctx.strokeStyle = statusBannerCol;
      hctx.lineWidth = 2;
      hctx.strokeRect(px + 1, py + 1, pw - 2, 28);
      drawPixelText(hctx, statusBanner, Math.round(W * 0.5 - tw * 0.5), py + 9, 2, statusBannerCol, '#05080D');
    }

    // Radio crew: the same animated pilot portrait + typewriter callout the arcade HUD uses.
    try {
      const cs = Math.min(W / 640, H / 360);
      hctx.save();
      hctx.scale(cs, cs);
      drawCommsHUD(hctx, 8, 8, nowSec || 0);
      hctx.restore();
    } catch (_) {}
  }

  /* ---- DOM UI Sync (Top Stage Bar, Left Trait Sidebar, Right Standings, Bottom 5-Card TFT Shop!) ---- */
  function renderAllUI(){
    // Top bar
    const stEl = $('tacStageTxt');
    if (stEl) stEl.textContent = 'STAGE ' + stage + '-' + roundInStage;
    const phEl = $('tacPhaseTxt');
    if (phEl){
      phEl.textContent = phase === 'planning' ? 'PLANNING' : (phase === 'combat' ? (overtime ? 'OVERTIME!' : 'COMBAT') : 'RESOLVE');
      phEl.className = 'tac-phase ' + (phase === 'combat' ? 'is-fight' : 'is-plan');
    }
    const tmEl = $('tacTimerTxt');
    if (tmEl) tmEl.textContent = String(Math.max(0, Math.ceil(phaseT)));
    const capEl = $('tacCapTxt');
    const deployed = boardUnitsOfOwner().length;
    const cap = unitCap();
    if (capEl){
      capEl.textContent = deployed + ' / ' + cap;
      capEl.classList.toggle('is-full', deployed >= cap);
    }
    const histEl = $('tacRoundDots');
    if (histEl){
      histEl.innerHTML = roundHistory.map(r => '<i class="tac-dot ' + (r === 'W' ? 'w' : (r === 'L' ? 'l' : 'd')) + '">' + r + '</i>').join('');
    }
    const fightBtn = $('btnTacFight');
    if (fightBtn){
      fightBtn.disabled = phase !== 'planning' || (mode === 'pvp' && pvpMyReady);
      fightBtn.textContent = mode === 'pvp'
        ? (pvpMyReady ? 'WAITING...' : 'READY [SPACE]')
        : 'FIGHT NOW [SPACE]';
    }

    // Left Trait Synergy Sidebar (authentic TFT vertical badges!)
    const trBox = $('tacTraits');
    if (trBox){
      const ev = evaluateTraits(boardUnitsOfOwner());
      if (!ev.list.length){
        trBox.innerHTML = '<div class="tac-tr-empty">DEPLOY AIRCRAFT TO ACTIVATE TRAITS</div>';
      } else {
        trBox.innerHTML = ev.list.map(item => {
          const tr = item.trait;
          const cls = item.tier >= 2 ? 'gold' : (item.tier === 1 ? 'silver' : 'dim');
          const brkTxt = tr.breaks.map((b, i) => '<span class="' + (item.count >= b ? 'on' : '') + '">' + b + '</span>').join('/');
          return '<div class="tac-tr-row ' + cls + '" title="' + esc(tr.desc + ' (' + tr.tiers.join(' | ') + ')') + '">' +
            '<span class="tac-tr-ico" style="color:' + esc(tr.col) + '">' + esc(tr.icon) + '</span>' +
            '<span class="tac-tr-cnt">' + item.count + '</span>' +
            '<div class="tac-tr-info"><b>' + esc(tr.name) + '</b><small>' + brkTxt + '</small></div></div>';
        }).join('');
      }
    }

    // Right Commander HP Standings
    const stBox = $('tacStandings');
    if (stBox){
      const rows = [
        { name: myCallsign + ' (YOU)', hp, lvl: level, isMe: true },
        { name: oppCallsign, hp: oppHp, lvl: oppLevel, isMe: false }
      ].sort((a, b) => b.hp - a.hp);
      stBox.innerHTML = rows.map(r => {
        const pct = Math.max(0, Math.min(100, r.hp));
        return '<div class="tac-hp-card ' + (r.isMe ? 'me' : 'opp') + '">' +
          '<div class="thc-top"><span>' + esc(r.name) + '</span><b>' + r.hp + '</b></div>' +
          '<div class="thc-bar"><div style="width:' + pct + '%"></div></div>' +
          '<div class="thc-sub">LVL ' + r.lvl + '</div></div>';
      }).join('');
    }

    // Active Augments chips
    const augBox = $('tacAugChips');
    if (augBox){
      augBox.innerHTML = playerAugments.map(id => {
        const a = AUGMENTS.find(x => x.id === id);
        return a ? ('<span class="tac-aug-chip" style="border-color:' + esc(a.col) + ';color:' + esc(a.col) + '" title="' + esc(a.desc) + '">✦ ' + esc(a.name) + '</span>') : '';
      }).join('');
    }

    // Bottom TFT Shop Dock controls
    const lvlEl = $('tacLvlTxt');
    if (lvlEl) lvlEl.textContent = 'LVL ' + level;
    const xpEl = $('tacXpTxt');
    if (xpEl) xpEl.textContent = level >= 9 ? 'MAX' : (xp + ' / ' + (XP_TO_NEXT[level] || 0));
    const xpFill = $('tacXpFill');
    if (xpFill) xpFill.style.width = level >= 9 ? '100%' : Math.min(100, Math.round((xp / Math.max(1, XP_TO_NEXT[level] || 1)) * 100)) + '%';

    const oddsEl = $('tacOdds');
    if (oddsEl){
      const odds = SHOP_ODDS[Math.max(1, Math.min(9, level))] || SHOP_ODDS[5];
      const cols = ['#9FB3C8', '#46D483', '#46C8FF', '#C86EFF', '#FFD048'];
      oddsEl.innerHTML = odds.map((p, i) => '<span style="color:' + cols[i] + '">● ' + p + '%</span>').join('');
    }

    const goldEl = $('tacGoldTxt');
    if (goldEl) goldEl.textContent = String(gold);
    const intEl = $('tacIntTxt');
    if (intEl) intEl.textContent = '+' + Math.min(5, Math.floor(gold / 10)) + ' INT';
    const strEl = $('tacStreakTxt');
    if (strEl){
      strEl.textContent = streak > 0 ? ('🔥 ' + streak + 'W') : (streak < 0 ? ('❄ ' + Math.abs(streak) + 'L') : '0');
      strEl.className = 'tac-streak ' + (streak > 0 ? 'w' : (streak < 0 ? 'l' : ''));
    }

    if ($('btnTacXp')) $('btnTacXp').disabled = level >= 9 || gold < 4;
    if ($('btnTacRoll')) $('btnTacRoll').disabled = gold < 2;
    const lockBtn = $('btnTacLock');
    if (lockBtn){
      lockBtn.classList.toggle('on', shopLocked);
      lockBtn.textContent = shopLocked ? '🔒 LOCKED' : '🔓 LOCK';
    }

    function showUnitPreview(u){
      const prev = $('tacPreview');
      if (!prev || !u) return;
      const st = scaledStats(u, 1);
      const t1 = TRAITS[u.traits[0]], t2 = TRAITS[u.traits[1]];
      const portrait = getUnitPortrait(u.id);
      const tc = TIER_COLORS[u.cost] || TIER_COLORS[1];
      const ab = u.ability || {};
      prev.innerHTML =
        '<div class="tp-head">' +
          (portrait ? '<img src="' + portrait + '" alt="' + esc(u.name) + '" />' : '') +
          '<div><h3 style="color:' + esc(tc.border) + '">' + esc(u.name) + '</h3>' +
          '<div class="tp-sub">TIER ' + u.cost + ' · ' + (u.role || 'AIRFRAME') + '</div>' +
          '<div class="tp-cost">⬡ ' + u.cost + ' GOLD</div></div>' +
        '</div>' +
        '<div class="tp-stats">' +
          '<div class="tp-stat"><span>HP</span><b>' + Math.round(st.hp != null ? st.hp : (st.maxHp || 0)) + '</b></div>' +
          '<div class="tp-stat"><span>ATTACK</span><b>' + Math.round(st.atk) + '</b></div>' +
          '<div class="tp-stat"><span>ATTACK SPEED</span><b>' + (+st.as).toFixed(2) + '</b></div>' +
          '<div class="tp-stat"><span>ARMOR</span><b>' + Math.round(st.arm) + '</b></div>' +
          '<div class="tp-stat"><span>RANGE</span><b>' + st.range + '</b></div>' +
          '<div class="tp-stat"><span>MANA</span><b>' + st.maxMana + '</b></div>' +
        '</div>' +
        '<div class="tp-block"><h4>SPECIAL — ' + esc(ab.name || 'NONE') + '</h4><p>' + esc(ab.desc || 'No active ability.') + '</p></div>' +
        '<div class="tp-traits">' +
          (t1 ? '<i style="color:' + esc(t1.col) + '">' + esc(t1.name) + '</i>' : '') +
          (t2 ? '<i style="color:' + esc(t2.col) + '">' + esc(t2.name) + '</i>' : '') +
        '</div>' +
        '<div class="tp-block"><h4>TRAITS</h4><p>' +
          (t1 ? '<b style="color:' + esc(t1.col) + '">' + esc(t1.name) + '</b> — ' + esc(t1.desc) + '<br>' : '') +
          (t2 ? '<b style="color:' + esc(t2.col) + '">' + esc(t2.name) + '</b> — ' + esc(t2.desc) : '') +
        '</p></div>' +
        '<div class="tp-block"><h4>STAR SCALING</h4><p>★1 shown. ★2 / ★3 raise HP and ATTACK and pick up trait tiers. Merging 3 copies = ★3.</p></div>';
      prev.classList.add('on');
    }
    function btnPreview(u){ /* reserved */ }

    // Render 5 TFT Shop Unit Cards!
    const cardsEl = $('tacShopCards');
    if (cardsEl){
      cardsEl.innerHTML = shop.map((entry, idx) => {
        if (!entry || entry.bought){
          return '<div class="tac-card empty" data-shop-idx="' + idx + '"><span>DEPLOYED</span></div>';
        }
        const u = getTacticsUnit(entry.unitId);
        const tc = TIER_COLORS[u.cost] || TIER_COLORS[1];
        const mergeStar = willMergeOnBuy(u.id);
        const portrait = getUnitPortrait(u.id);
        const canAfford = gold >= u.cost;
        const t1 = TRAITS[u.traits[0]], t2 = TRAITS[u.traits[1]];
        btnPreview(u);
        return '<button type="button" class="tac-card' + (canAfford ? '' : ' poor') + (mergeStar ? ' merge' : '') + '" data-shop-idx="' + idx + '" style="border-color:' + tc.border + ';background:linear-gradient(180deg,' + tc.bg + ',#090F17)">' +
          (mergeStar ? ('<span class="tc-up">' + (mergeStar === 3 ? '★★★ UPGRADE!' : '★★ UPGRADE!') + '</span>') : '') +
          '<div class="tc-art">' + (portrait ? ('<img src="' + portrait + '" alt="' + esc(u.name) + '" />') : '') + '</div>' +
          '<div class="tc-traits">' +
            (t1 ? ('<span><i style="color:' + esc(t1.col) + '">' + esc(t1.icon) + '</i> ' + esc(t1.name) + '</span>') : '') +
            (t2 ? ('<span><i style="color:' + esc(t2.col) + '">' + esc(t2.icon) + '</i> ' + esc(t2.name) + '</span>') : '') +
          '</div>' +
          '<div class="tc-foot" style="background:' + tc.bg + ';border-top:1px solid ' + tc.border + '">' +
            '<b class="tc-name">' + esc(u.short) + '</b>' +
            '<span class="tc-cost">⬡ ' + u.cost + '</span>' +
          '</div></button>';
      }).join('');

      cardsEl.querySelectorAll('button.tac-card').forEach(btn => {
        btn.addEventListener('click', () => buyShopSlot(Number(btn.dataset.shopIdx)));
        const u = getTacticsUnit(shop[Number(btn.dataset.shopIdx)].unitId);
        const show = () => showUnitPreview(u);
        btn.addEventListener('pointerenter', show);
        btn.addEventListener('focus', show);
      });
      const prev = $('tacPreview');
      if (prev) prev.classList.remove('on');
    }
    document.addEventListener('pointerdown', (e) => {
      const prev = $('tacPreview');
      if (prev && prev.classList.contains('on') && !e.target.closest('.tac-card') && !e.target.closest('.tac-preview')){
        prev.classList.remove('on');
      }
    });

    // Selected Unit Inspector Strip
    renderInspector();

    // Sync 3D gold interest silos
    if (arena) arena.setInterest(gold, oppGold);
  }

  /* ---- Autopilot: plays the planning phase like a competent human ----
     Buys with a bias toward star-ups and joined synergies, keeps interest, places by range,
     levels when it can afford it, and picks the doctrine. Never touches combat itself. */
  function boardPower(){
    let p = 0;
    for (const u of boardUnitsOfOwner()){
      const st = scaledStats(getTacticsUnit(u.unitId), u.star);
      p += st.maxHp * 0.30 + st.atk * (st.as || 1) * 3.4 + (st.arm || 0) * 2.2;
    }
    return Math.round(p);
  }

  function autoBestAugment(){
    if (!pendingAugments || !pendingAugments.length) return null;
    const rank = { reactive_shd: 100, overclock: 94, heavy_ord: 90, squad_cap: 86, war_chest: 78, ace_repair: 70 };
    let best = pendingAugments[0], bestScore = -1;
    for (const a of pendingAugments){
      let s = rank[a.id] != null ? rank[a.id] : 60;
      if (hp < 50 && a.id === 'ace_repair') s += 45;
      if (gold < 25 && a.id === 'war_chest') s += 30;
      if (s > bestScore){ bestScore = s; best = a; }
    }
    return best;
  }

  function autoBestFreeHex(def){
    const used = new Set(boardUnitsOfOwner().map(u => u.col + ',' + u.row));
    const wantRow = def.range >= 3 ? 7 : 5;
    let best = null, bestD = 1e9;
    for (let r = PLAYER_ROW_MIN; r < rowsNow(); r++){
      for (let c = 0; c < colsNow(); c++){
        if (used.has(c + ',' + r)) continue;
        const d = Math.abs(r - wantRow) + Math.abs(c - 3) * 0.55;
        if (d < bestD){ bestD = d; best = { col: c, row: r }; }
      }
    }
    return best;
  }

  function autoPlaceStep(){
    if (phase !== 'planning') return false;
    if (boardUnitsOfOwner().length >= unitCap()) return false;
    const bench = ownedUnits.filter(u => u.loc === 'bench');
    if (!bench.length) return false;
    // deploy the strongest bench unit first
    bench.sort((a, b) => {
      const da = getTacticsUnit(a.unitId), db = getTacticsUnit(b.unitId);
      return (db.cost * b.star + db.atk * db.as) - (da.cost * a.star + da.atk * da.as);
    });
    const u = bench[0];
    const hex = autoBestFreeHex(getTacticsUnit(u.unitId));
    if (!hex) return false;
    return moveUnitToHex(u.uid, hex.col, hex.row);
  }

  function autoPickShop(){
    const opts = shop.map((e, i) => ({ e, i })).filter(x => x.e && !x.e.bought);
    if (!opts.length) return false;
    const owned = evaluateTraits(boardUnitsOfOwner()).list.map(z => z.id);
    const scored = opts.map(x => {
      const u = getTacticsUnit(x.e.unitId);
      let s = u.cost * 12 + Math.random() * 8;
      if (willMergeOnBuy(u.id)) s += 1000;
      for (const t of u.traits) if (owned.includes(t)) s += 16;
      if (u.source === 'boss') s += 3;
      return { i: x.i, s };
    }).sort((a, b) => b.s - a.s);
    const top = scored[0];
    const cost = getTacticsUnit(shop[top.i].unitId).cost;
    const isMerge = top.s >= 1000;
    const benchCount = benchUnitsOfOwner().length;
    if (!isMerge && firstFreeBenchSlot() === -1){
      // bench full: if the shop option is clearly better than our weakest bench unit, swap it
      const benchNow = benchUnitsOfOwner();
      if (benchNow.length){
        const worst = benchNow.slice().sort((a, b) => getTacticsUnit(a.unitId).cost - getTacticsUnit(b.unitId).cost)[0];
        const worstCost = worst ? getTacticsUnit(worst.unitId).cost : 99;
        if (worst && cost > worstCost){ sellUnit(worst.uid); } else { return false; }
      } else { return false; }
    }
    if (!isMerge && benchCount >= 4) return false;                  // enough material, bank for levels
    if (!isMerge && gold - cost < 10) return false;                 // protect interest
    return buyShopSlot(top.i);
  }

  function autoEconomy(){
    const reserve = 10;
    if (level < 9 && gold >= reserve + 4) return buyXp();   // level is the strongest early tempo play
    if (gold >= reserve + 14 && boardUnitsOfOwner().length < unitCap()) return rollShop(false);
    return false;
  }

  function autoPlanStep(){
    if (phase !== 'planning') return;
    if (pendingAugments && pendingAugments.length){
      const a = autoBestAugment();
      if (a) pickAugment(a.id);
      return;
    }
    if (autoPlaceStep()) return;
    if (autoPickShop()) return;
    autoEconomy();
  }

  function renderInspector(){
    const box = $('tacInspect');
    if (!box) return;
    const u = ownedUnits.find(x => x.uid === selectedUid);
    if (!u){ box.classList.remove('is-on'); return; }
    const def = getTacticsUnit(u.unitId);
    const st = scaledStats(def, u.star);
    const sellVal = unitSellValue(def.cost, u.star);
    box.classList.add('is-on');
    box.innerHTML =
      '<div class="ti-hd"><b>' + esc(def.name) + ' ' + (u.star === 3 ? '★★★' : (u.star === 2 ? '★★' : '★')) + '</b>' +
      '<button type="button" id="btnTacSellSel" class="ti-sell">SELL +' + sellVal + 'G [E]</button></div>' +
      '<div class="ti-stats"><span>HP ' + st.maxHp + '</span><span>ATK ' + st.atk + '</span><span>AS ' + st.as + '</span><span>ARM ' + st.arm + '</span><span>RNG ' + st.range + '</span></div>' +
      '<div class="ti-ab"><b style="color:' + esc(def.ability.col) + '">' + esc(def.ability.name) + ':</b> ' + esc(def.ability.desc) + '</div>';
    const sb = $('btnTacSellSel');
    if (sb) sb.addEventListener('click', () => sellUnit(u.uid));
  }

  function renderAugmentModal(){
    const modal = $('tacAugModal');
    const grid = $('tacAugGrid');
    if (!modal || !grid || !pendingAugments) return;
    grid.innerHTML = pendingAugments.map(a =>
      '<button type="button" class="tac-aug-card" data-aug="' + esc(a.id) + '" style="border-color:' + esc(a.col) + '">' +
        '<div class="ta-ico" style="color:' + esc(a.col) + '">✦</div>' +
        '<b style="color:' + esc(a.col) + '">' + esc(a.name) + '</b>' +
        '<p>' + esc(a.desc) + '</p></button>'
    ).join('');
    grid.querySelectorAll('.tac-aug-card').forEach(btn => {
      btn.addEventListener('click', () => pickAugment(btn.dataset.aug));
    });
    modal.classList.add('is-on');
  }

  /* ---- Pointer Picking & Drag-and-Drop on the 3D Hex Board ---- */
  function raycastBoard(clientX, clientY){
    if (!renderer || !camera || !arena) return { hex: null, bench: -1, world: null };
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(arena.pickMeshes, false);
    const worldPt = raycaster.ray.intersectPlane(dragPlane, hitV) ? hitV.clone() : null;
    if (hits.length){
      const ud = hits[0].object.userData;
      if (ud && ud.pickKind === 'hex') return { hex: { col: ud.col, row: ud.row }, bench: -1, world: worldPt };
      if (ud && ud.pickKind === 'bench') return { hex: null, bench: ud.slot, world: worldPt };
    }
    return { hex: null, bench: -1, world: worldPt };
  }

  function unitAtPick(pick){
    if (pick.hex){
      return ownedUnits.find(u => u.loc === 'board' && u.col === pick.hex.col && u.row === pick.hex.row) || null;
    }
    if (pick.bench >= 0){
      return ownedUnits.find(u => u.loc === 'bench' && u.slot === pick.bench) || null;
    }
    return null;
  }

  function onPointerDown(e){
    if (!running || paused) return;
    if (e.button === 2){
      camPanFrom = { x: e.clientX, y: e.clientY, panX: camPanX, panZ: camPanZ };
      return;
    }
    if (e.button !== 0) return;
    const pick = raycastBoard(e.clientX, e.clientY);
    const u = unitAtPick(pick);
    if (u){
      if (phase !== 'planning' && u.loc === 'board'){
        selectedUid = u.uid;
        renderInspector();
        return;
      }
      dragUid = u.uid;
      selectedUid = u.uid;
      dragStartX = e.clientX; dragStartY = e.clientY;
      isDragging = false;
      renderInspector();
    } else if (selectedUid != null){
      // Click-to-move destination!
      if (pick.hex && pick.hex.row >= PLAYER_ROW_MIN){
        moveUnitToHex(selectedUid, pick.hex.col, pick.hex.row);
        selectedUid = null;
        renderInspector();
      } else if (pick.bench >= 0){
        moveUnitToBench(selectedUid, pick.bench);
        selectedUid = null;
        renderInspector();
      } else {
        selectedUid = null;
        renderInspector();
      }
    }
  }

  function onPointerMove(e){
    if (!running || paused) return;
    if (camPanFrom){
      const dx = (e.clientX - camPanFrom.x) * (camZoom * 0.55);
      const dy = (e.clientY - camPanFrom.y) * (camZoom * 0.55);
      camPanX = clampN(camPanFrom.panX - dx, -170, 170);
      camPanZ = clampN(camPanFrom.panZ - dy, -190, 190);
      applyCamera();
      return;
    }
    const pick = raycastBoard(e.clientX, e.clientY);
    hoverHex = pick.hex;
    hoverBench = pick.bench;

    if (dragUid != null){
      if (!isDragging && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 6){
        isDragging = true;
      }
      if (isDragging){
        const u = ownedUnits.find(x => x.uid === dragUid);
        if (u && u.rig && pick.world){
          u.rig.group.position.set(pick.world.x, 14, pick.world.z);
        }
        const dock = $('tacShopDock');
        const dr = dock ? dock.getBoundingClientRect() : null;
        overSellZone = !!(dr && e.clientY >= dr.top - 8);
        const sz = $('tacSellOverlay');
        if (sz && u){
          sz.classList.toggle('is-on', overSellZone);
          const sv = unitSellValue(getTacticsUnit(u.unitId).cost, u.star);
          sz.textContent = 'DROP TO SELL ' + getTacticsUnit(u.unitId).short + ' (+' + sv + 'G)';
        }
      }
    }
  }

  function onPointerUp(e){
    if (camPanFrom){ camPanFrom = null; return; }
    if (!running || dragUid == null) return;
    const uid = dragUid;
    dragUid = null;
    const sz = $('tacSellOverlay');
    if (sz) sz.classList.remove('is-on');

    if (isDragging){
      isDragging = false;
      if (overSellZone){
        overSellZone = false;
        sellUnit(uid);
        return;
      }
      const pick = raycastBoard(e.clientX, e.clientY);
      if (pick.hex && pick.hex.row >= PLAYER_ROW_MIN){
        moveUnitToHex(uid, pick.hex.col, pick.hex.row);
      } else if (pick.bench >= 0){
        moveUnitToBench(uid, pick.bench);
      } else {
        syncOwnedUnitPositions();
      }
    }
    overSellZone = false;
  }

  function onKeyDown(e){
    if (!running) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.repeat) return;
    if (e.code === 'KeyD'){ e.preventDefault(); rollShop(false); }
    else if (e.code === 'KeyF'){ e.preventDefault(); buyXp(); }
    else if (e.code === 'KeyE'){
      e.preventDefault();
      if (selectedUid != null) sellUnit(selectedUid);
      else if (hoverHex || hoverBench >= 0){
        const u = unitAtPick({ hex: hoverHex, bench: hoverBench });
        if (u) sellUnit(u.uid);
      }
    }
    else if (e.code === 'Space'){ e.preventDefault(); requestStartCombat(); }
    else if (e.code === 'Escape'){
      e.preventDefault();
      if (mode === 'pvp') p2p.endMatchLobby();
      stop();
      if (onExit) onExit();
    }
  }

  /* ---- Three.js Init & Resize ---- */
  function applyCamera(){
    if (!camera) return;
    const zy = CAM.baseY * camZoom;
    const zz = CAM.baseZ * camZoom;
    camera.position.set(camPanX, zy, zz + camPanZ * 0.45);
    camera.lookAt(camPanX, CAM.lookY, CAM.lookZ + camPanZ);
    camera.updateProjectionMatrix();
  }

  function zoomBy(delta){
    camZoom = clampN(camZoom + delta, CAM.minZoom, CAM.maxZoom);
    applyCamera();
  }

  function sizeRenderer(){
    if (!renderer || !camera || !hud) return;
    const stageEl = $('tacStage');
    const w = Math.max(320, (stageEl ? stageEl.clientWidth : window.innerWidth) | 0);
    const h = Math.max(240, (stageEl ? stageEl.clientHeight : window.innerHeight) | 0);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    hud.width = Math.max(640, Math.min(1600, Math.round(w)));
    hud.height = Math.max(360, Math.min(900, Math.round(h)));
    camera.aspect = w / h;
    // Frame entire 7x8 hex board + 9-slot bench + flanking gold silos cleanly above bottom shop dock!
    applyCamera();
  }

  function initThree(){
    if (inited) return;
    inited = true;
    const gl = $('tacGl');
    hud = $('tacHud');
    hctx = hud.getContext('2d');
    renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(40, 16 / 9, 10, 2600);

    // Crisp 3-point aviation cel lighting (matches Hangar & Storm Archipelago!)
    scene.add(new THREE.HemisphereLight(0xE0F0FF, 0x1A2534, 1.48));
    const key = new THREE.DirectionalLight(0xFFF6E4, 2.25);
    key.position.set(180, 340, 220);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x63E0FF, 1.15);
    rim.position.set(-220, 140, -180);
    scene.add(rim);

    unitGroup = new THREE.Group();
    vfxGroup = new THREE.Group();
    scene.add(unitGroup, vfxGroup);

    gl.addEventListener('pointerdown', onPointerDown);
    gl.addEventListener('contextmenu', (e) => e.preventDefault());
    gl.addEventListener('wheel', (e) => {
      if (!running) return;
      e.preventDefault();
      zoomBy(e.deltaY > 0 ? 0.07 : -0.07);
    }, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', sizeRenderer);

    // Bind bottom shop dock buttons once
    if ($('btnTacXp')) $('btnTacXp').addEventListener('click', buyXp);
    if ($('btnTacRoll')) $('btnTacRoll').addEventListener('click', () => rollShop(false));
    if ($('btnTacLock')) $('btnTacLock').addEventListener('click', () => { shopLocked = !shopLocked; renderAllUI(); });
    if ($('btnTacFight')) $('btnTacFight').addEventListener('click', requestStartCombat);
    if ($('btnTacExit')) $('btnTacExit').addEventListener('click', () => {
      if (mode === 'pvp') p2p.endMatchLobby();
      stop();
      if (onExit) onExit();
    });
  }

  function bindNetwork(){
    unsubs.forEach(u => u());
    unsubs = [];
    if (mode !== 'pvp' || !p2p) return;

    unsubs.push(p2p.on('event', (ev) => {
      if (!running || !ev) return;
      if (ev.kind === 'tac_board'){
        pvpOppPayload = ev;
        oppHp = ev.hp != null ? ev.hp : oppHp;
        oppLevel = ev.level || oppLevel;
        oppGold = ev.gold != null ? ev.gold : oppGold;
        if (ev.callsign) oppCallsign = ev.callsign;
        oppBoardSpec = Array.isArray(ev.units) ? ev.units : [];
        pvpOppReady = true;
        if (phase === 'planning' && pvpMyReady){
          beginCombat(serializeMyBoard(), oppBoardSpec, isHost ? pvpSeed : (ev.seed || pvpSeed));
        } else {
          showBanner(oppCallsign + ' IS READY!', '#63E0FF', 1.8);
          renderAllUI();
        }
      } else if (ev.kind === 'tac_result' && !isHost){
        oppHp = ev.hostHp != null ? ev.hostHp : oppHp;
        hp = ev.clientHp != null ? ev.clientHp : hp;
        renderAllUI();
      } else if (ev.kind === 'hostLeft'){
        showBanner('OPPONENT DISCONNECTED', '#FF5244', 2.0);
        setTimeout(() => { if (running){ stop(); if (onExit) onExit(); } }, 1400);
      }
    }));
  }

  /* ---- Main Loop ---- */
  function frame(ts){
    if (!running) return;
    const dt = Math.max(0.001, Math.min(0.05, (ts - lastTs) / 1000 || 0.016));
    lastTs = ts;
    const nowSec = ts * 0.001;

    if (!paused){
      // gamepad: left stick pans, right stick / triggers zoom
      try {
        const pads = navigator.getGamepads ? navigator.getGamepads() : null;
        const gp = pads && pads[0];
        if (gp){
          const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v);
          const lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0);
          const rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
          let moved = false;
          if (lx || ly){
            camPanX = clampN(camPanX + lx * 300 * dt, -170, 170);
            camPanZ = clampN(camPanZ + ly * 300 * dt, -190, 190);
            moved = true;
          }
          const rt = gp.buttons[7] ? gp.buttons[7].value : 0;
          const lt = gp.buttons[6] ? gp.buttons[6].value : 0;
          if (rx || ry || rt || lt){
            camZoom = clampN(camZoom + (ry + rx - (rt - lt)) * 0.85 * dt, CAM.minZoom, CAM.maxZoom);
            moved = true;
          }
          if (moved) applyCamera();
        }
      } catch (_) {}

      if (statusBannerT > 0) statusBannerT = Math.max(0, statusBannerT - dt);
      phaseT = Math.max(0, phaseT - dt);

      if (phase === 'planning'){
        const tmEl = $('tacTimerTxt');
        if (tmEl) tmEl.textContent = String(Math.max(0, Math.ceil(phaseT)));
        if (autoMode){
          autoTimer -= dt;
          if (autoTimer <= 0){ autoPlanStep(); autoTimer = 0.5; }
          if (phaseT <= 18.0) requestStartCombat();
        }
        if (phaseT <= 0) requestStartCombat();
      } else if (phase === 'combat'){
        const tmEl = $('tacTimerTxt');
        if (tmEl) tmEl.textContent = String(Math.max(0, Math.ceil(phaseT)));
        stepCombat(dt);
      } else if (phase === 'resolve'){
        if (phaseT <= 0) advanceToNextPlanning();
      }

      if (arena){
        const occ = new Set(boardUnitsOfOwner().map(u => u.col + ',' + u.row));
        arena.highlightTiles({ hoverHex, hoverBench, dragging: isDragging || selectedUid != null, combat: phase !== 'planning', occupiedHexes: occ });
        arena.update(dt, nowSec);
      }
      updateVfx(dt, nowSec);
    }

    if (arena && arena.arenaEnv) arena.arenaEnv.setCombat(phase === 'combat');
  renderer.render(scene, camera);
    drawOverlayHUD(nowSec);
    raf = requestAnimationFrame(frame);
  }


  function applyHexGridVisible(){
    const on = (typeof localStorage !== 'undefined') && localStorage.getItem('gwHexGrid') === '1';
    if (!arena) return on;
    for (const h of (arena.hexTiles || [])){
      if (h.mesh) h.mesh.visible = true;
      if (h.rimMesh) h.rimMesh.visible = true;
      if (!on){ if (h.fillMat) h.fillMat.opacity = 0; if (h.rimMat) h.rimMat.opacity = 0; }
    }
    for (const b of (arena.benchPads || [])){ if (b.rimMesh) b.rimMesh.visible = on; }
    return on;
  }

  function start(cfg){
    battleStance = ((cfg && cfg.stance) || 'balanced');
    initThree();
    const c = cfg || {};
    mode = c.mode === 'pvp' ? 'pvp' : 'ai';
    aiDiff = c.aiDiff || 'veteran';
    mapId = (c.map && c.map !== 'random') ? c.map : TACTICS_MAPS[Math.floor(Math.random() * TACTICS_MAPS.length)].id;
    const pSt = p2p ? p2p.getState() : null;
    isHost = mode === 'pvp' ? (!pSt || pSt.role !== 'client') : true;
    myCallsign = (c.callsign || 'PILOT').toUpperCase();
    const oppPeer = (mode === 'pvp' && pSt && Array.isArray(pSt.roster)) ? pSt.roster.find(r => r.id !== pSt.myId) : null;
    oppCallsign = mode === 'pvp'
      ? (oppPeer ? oppPeer.callsign : 'RIVAL COMMANDER')
      : ('AI ' + aiDiff.toUpperCase());

    // Clear previous state cleanly
    clearCombatEntities();
    for (const u of ownedUnits) disposeRig(u.rig);
    ownedUnits = [];
    for (const r of rings) if (r.mesh && r.mesh.parent) r.mesh.parent.remove(r.mesh);
    rings.length = 0;
    popups.length = 0;

    if (arena){ arena.dispose(); arena = null; }
    arena = buildTacticsArena(scene, mapId);
  if (arena && arena.arenaEnv) arena.arenaEnv.setCamera(camera);
  applyHexGridVisible();

    stage = 1; roundInStage = 1; totalRound = 1;
    phase = 'planning'; phaseT = mode === 'pvp' ? 25 : 22;
    hp = 100; maxHp = 100; oppHp = 100;
    gold = 10; level = 3; xp = 0; bonusCap = 0;
    streak = 0; oppStreak = 0; oppLevel = 3; oppGold = 10;
    shopLocked = false; shop = []; roundHistory = [];
    playerAugments = []; pendingAugments = null;
    totalWins = 0; totalLosses = 0; totalKills = 0; bestStar = 1; totalDmgDealt = 0; lowHullCalled = false;
    selectedUid = null; dragUid = null; isDragging = false;
    autoTimer = 0; roundLog = []; combatLog = []; lastDmgToEnemy = 0;
    pvpMyReady = false; pvpOppReady = false; pvpOppPayload = null;
    if ($('tacAugModal')) $('tacAugModal').classList.remove('is-on');

    initBag();

    // Give player a starter 1-cost Kestrel PX-01 deployed on the board so Turn 1 feels alive immediately!
    const starter = { uid: uidSeq++, unitId: 'kestrel', star: 1, loc: 'board', col: 3, row: 6, slot: -1, rig: null };
    ownedUnits.push(starter);
    if (bag.kestrel > 0) bag.kestrel--;
    syncOwnedUnitPositions();
    rollShop(true);
    arena.setInterest(gold, oppGold);

    // Bake crisp 3D portraits of all 20 aircraft & bosses, then re-render cards cleanly!
    // Radio crew: clear stale chatter, honour the audio settings, then open the match.
    try {
      comms.clear();
      if (c && c.audio) announcer.setVolume((c.audio.master != null ? c.audio.master : 0.75) * (c.audio.comms != null ? c.audio.comms : 0.85));
      if (c && c.audio) announcer.setMuted(c.audio.commsMode === 'mute' || c.audio.commsMode === 'off' ||
      (c.audio.master != null && c.audio.announcer != null && c.audio.master * c.audio.announcer <= 0.01));
      announcer.preload();
      announcer.reset();
      comms.say('launch', { prio: 3, force: true });
      announcer.say('start', { priority: 3 });
    } catch (_) {}

    bakeAllUnitPortraits(() => { if (running) renderAllUI(); });

    bindNetwork();
    sizeRenderer();
    showBanner('GLITCHWING TACTICS · ' + getTacticsMap(mapId).name, '#63E0FF', 2.4);

    window.addEventListener('keydown', onKeyDown);
    running = true; paused = false;
    lastTs = performance.now();
    renderAllUI();
    raf = requestAnimationFrame(frame);
  }

  function stop(){
    running = false;
    if (raf){ cancelAnimationFrame(raf); raf = 0; }
    window.removeEventListener('keydown', onKeyDown);
    unsubs.forEach(u => u()); unsubs = [];
    if ($('tacAugModal')) $('tacAugModal').classList.remove('is-on');
  }

  return {
    start,
    stop,
    isRunning: () => running,
    buyShopSlot,
    rollShop,
    buyXp,
    sellUnit,
    moveUnitToHex,
    moveUnitToBench,
    startCombat: requestStartCombat,
    pickAugment,
    getState: () => ({
      running, mode, aiDiff, mapId, stage, roundInStage, totalRound, phase,
      phaseT: +phaseT.toFixed(1), hp, oppHp, gold, level, xp, xpNext: level >= 9 ? 0 : (XP_TO_NEXT[level] || 0), cap: unitCap(),
      streak, shopLocked,
      boardCount: boardUnitsOfOwner().length,
      benchCount: benchUnitsOfOwner().length,
      combatAlivePlayer: combatUnits.filter(u => u.alive && u.team === 'player').length,
      combatAliveEnemy: combatUnits.filter(u => u.alive && u.team === 'enemy').length,
      traits: evaluateTraits(boardUnitsOfOwner()).list.map(x => ({ id: x.id, count: x.count, tier: x.tier })),
      shop: shop.map(s => s ? { unitId: s.unitId, bought: s.bought } : null),
      owned: ownedUnits.map(u => ({ uid: u.uid, unitId: u.unitId, star: u.star, loc: u.loc, col: u.col, row: u.row, slot: u.slot })),
      augments: playerAugments.slice(),
      pendingAugments: pendingAugments ? pendingAugments.map(a => a.id) : null,
      totalWins, totalLosses, totalKills, bestStar,
      auto: autoMode,
      camera: { zoom: +camZoom.toFixed(2), panX: Math.round(camPanX), panZ: Math.round(camPanZ) },
      power: boardPower(),
      stageDmg: stageBaseDamage(stage),
      lastDmg: lastDmgToEnemy,
      income: (function(){
        const base = 5;
        const interest = Math.min(5, Math.floor(gold / 10));
        const absSt = Math.abs(streak);
        const streakInc = absSt >= 5 ? 3 : (absSt >= 4 ? 2 : (absSt >= 2 ? 1 : 0));
        const augInc = playerAugments.includes('war_chest') ? 2 : 0;
        return { base, interest, streak: streakInc, aug: augInc, total: base + interest + streakInc + augInc };
      })(),
      roundLog: roundLog.slice(-8),
      gridInfo: (function(){
        try {
          const m = getTacticsMap(mapId);
          const g = gridDims();
          return { map: mapId, cols: g.cols, rows: g.rows,
                   blocks: (m.blocks || []).length, notches: (m.notches || []).length };
        } catch(_) { return null; }
      })(),
      squadCap: unitCap(),
      squadPlaced: boardUnitsOfOwner().length,
      combatLog: combatLog.slice(-12),
      augDetail: playerAugments.map(function(id){
        const a = AUGMENTS.find(x => x.id === id);
        return a ? { id: a.id, name: a.name, col: a.col, desc: a.desc } : { id: id, name: id, col: '#9FB3C8', desc: '' };
      }),
      traitInfo: (function(){
        const ev = evaluateTraits(boardUnitsOfOwner());
        return ev.list.map(x => ({ id: x.id, name: x.trait.name, col: x.trait.col, icon: x.trait.icon,
          count: x.count, tier: x.tier, desc: x.trait.desc, tiers: x.trait.tiers.slice() }));
      })(),
      combatInfo: (function(){
        let ready = 0, total = 0, mana = 0;
        for (const u of combatUnits){
          if (!u.alive) continue;
          total++;
          mana += Math.min(1, u.mana / Math.max(1, u.maxMana));
          if (u.mana >= u.maxMana) ready++;
        }
        return { units: total, ready, manaPct: total ? Math.round((mana / total) * 100) : 0 };
      })(),
      lastAnnouncer: (function(){ try { return announcer.lastCall(); } catch (_) { return null; } })(),
      radio: (function(){ try { const a = comms.active(); return a ? { spk: a.spk, text: a.text } : null; } catch (_) { return null; } })()
    }),
    setHexGridVisible(v){
      const on = !!v;
      if (arena){
        for (const h of (arena.hexTiles || [])){
          if (h.mesh) h.mesh.visible = true;
          if (h.rimMesh) h.rimMesh.visible = true;
          if (!on){ if (h.fillMat) h.fillMat.opacity = 0; if (h.rimMat) h.rimMat.opacity = 0; }
        }
        for (const b of (arena.benchPads || [])){ if (b.rimMesh) b.rimMesh.visible = on; }
      }
      return on;
    },
    debugGiveGold(n){ gold += (n || 50); renderAllUI(); return gold; },
    debugForceShop(ids){
      shop = (ids || []).slice(0, 5).map(id => ({ unitId: id, bought: false }));
      while (shop.length < 5) shop.push(null);
      renderAllUI();
      return shop;
    },
    setAuto(on){
      autoMode = !!on;
      autoTimer = 0;
      if (autoMode) autoPlanStep();
      renderAllUI();
      return autoMode;
    },
    isAuto(){ return autoMode; },
    debugSetOppHp(v){ oppHp = v; renderAllUI(); },
    debugSetHp(v){ hp = Math.max(0, Math.min(maxHp, v)); renderAllUI(); },
    /* QA: screen coords of a board hex or bench slot, using the live camera projection. */
    debugScreenOf(kind, a, b){
      if (!renderer || !camera) return null;
      const p = kind === 'bench' ? benchToWorld(a) : hexToWorld(a, b);
      const v = new THREE.Vector3(p.x, 14, p.z).project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
    }
  };
}
