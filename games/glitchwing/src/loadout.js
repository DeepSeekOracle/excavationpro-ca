/* Interactive Arcade Fighter Hangar & Command Hub:
   6 selectable/unlockable player jets with live 3D turntable, real-time upgraded
   attribute bars, tabbed Sea Assault (10 Bosses) / Desert Sortie / Top Scores intel,
   and interactive weapon loadout slots. */

import { PLANES, REQUIRED_JET_IDS, isPredatorUnlocked, getPlane, createHangarTurntable } from './planes.js?v=20261220a';
import { UPGRADES, TIER_MAX, tierLabel, pad6 } from './save.js?v=20261220a';
import * as audio from './audio.js?v=20261220a';
import { WORLD, ROADS, TOWNS, OASES, AIRFIELDS, BUNKERS, sampleMacroTerrain } from './worldgen.js?v=20261220a';

let turntable = null, inited = false;
let currentStore = null;
let previewId = 'kestrel';
let activeTab = 'arcade';
let onStoreChange = null;
let onOpenUpgrades = null;
let onResetDesert = null;

const STAGE_ROSTER = [
  ['01', 'MANTIS-25',   'PACIFIC ATOLL'],
  ['02', 'BASTION-17',  'CORAL STRAIT'],
  ['03', 'GOLIATH-24',  'STORM FRONT'],
  ['04', 'TITAN-29',    'DUSK FLEET'],
  ['05', 'VALKYR-52',   'IRON ARCHIPELAGO'],
  ['06', 'HYDRA-95',    'MIDNIGHT RAID'],
  ['07', 'AEGIS-77',    'CRIMSON HORIZON'],
  ['08', 'OBSIDIAN-2',  'POLAR TRENCH'],
  ['09', 'LEVIATHAN-X', 'TEMPEST CORE'],
  ['10', 'SOVEREIGN-00','FINAL CITADEL']
];

function icon(canvas, kind){
  if (!canvas) return;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 32, 32);
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  if (kind === 'gun'){
    R(4,14,16,4,'#8A939D'); R(4,13,16,1,'#C9D0D8'); R(4,18,16,1,'#4E565F');
    R(18,12,3,8,'#4E565F'); R(20,13,8,1,'#C9D0D8'); R(20,15,8,1,'#8A939D');
    R(20,17,8,1,'#8A939D'); R(20,19,8,1,'#4E565F'); R(27,13,2,6,'#FFB347');
  } else if (kind === 'bomb'){
    R(12,8,8,3,'#5E6B4A'); R(11,10,10,12,'#6E7B52'); R(12,11,4,10,'#8A9A66');
    R(10,21,12,3,'#4E5A3C'); R(11,24,3,4,'#4E5A3C'); R(18,24,3,4,'#4E5A3C');
    R(15,6,2,2,'#C9D0D8'); R(11,14,10,1,'#FFB347');
  } else {
    R(6,15,18,3,'#C9D0D8'); R(6,14,18,1,'#E8F1F8'); R(6,18,18,1,'#8A939D');
    R(24,14,4,5,'#E0574C'); R(24,15,3,3,'#FFB347');
    R(8,18,3,4,'#8A939D'); R(13,18,3,4,'#8A939D'); R(18,18,3,4,'#8A939D');
    R(4,16,2,1,'#63E0FF');
  }
}

function drawMap(){
  const c = document.getElementById('minimap');
  if (!c) return;
  const LW = 320, LH = 180;
  if (c.width !== LW * 2 || c.height !== LH * 2){
    c.width = LW * 2; c.height = LH * 2;
  }
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#080D13'; g.fillRect(0, 0, LW * 2, LH * 2);
  // Render real 64 KM x 64 KM 5-biome terrain into the left square + crisp 2x intel column on the right
  const pad = 6, ms = LH - pad * 2;
  const ox = 8, oy = pad;
  const off = document.createElement('canvas');
  off.width = ms; off.height = ms;
  const og = off.getContext('2d');
  const img = og.createImageData(ms, ms);
  for (let y = 0; y < ms; y++){
    const wz = (y / ms) * WORLD;
    for (let x = 0; x < ms; x++){
      const wx = (x / ms) * WORLD;
      const rgb = sampleMacroTerrain(wx, wz, x, y);
      const o = (y * ms + x) * 4;
      img.data[o]   = Math.round(rgb[0] * 0.65);
      img.data[o+1] = Math.round(rgb[1] * 0.65);
      img.data[o+2] = Math.round(rgb[2] * 0.65);
      img.data[o+3] = 255;
    }
  }
  og.putImageData(img, 0, 0);
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(off, ox, oy, ms, ms);
  g.strokeStyle = '#2A3F54'; g.lineWidth = 1;
  g.strokeRect(ox - 0.5, oy - 0.5, ms + 1, ms + 1);

  // Highways
  g.strokeStyle = 'rgba(220,175,105,0.68)'; g.lineWidth = 1;
  for (const r of ROADS){
    g.beginPath();
    g.moveTo(ox + (r[0]/WORLD)*ms, oy + (r[1]/WORLD)*ms);
    g.lineTo(ox + (r[2]/WORLD)*ms, oy + (r[3]/WORLD)*ms);
    g.stroke();
  }
  // Oases
  g.fillStyle = 'rgba(64,198,216,0.85)';
  for (const o of OASES){
    g.beginPath(); g.arc(ox + (o.x/WORLD)*ms, oy + (o.z/WORLD)*ms, 1.8, 0, Math.PI*2); g.fill();
  }
  // Settlements: Major Cities (gold square), Towns (amber), Industrial/Military (cyan), Cleared (emerald)
  const clrTowns = new Set((currentStore && currentStore.desert && currentStore.desert.clearedTowns) || []);
  const clrBunks = new Set((currentStore && currentStore.desert && currentStore.desert.clearedBunkers) || []);
  for (let ti = 0; ti < TOWNS.length; ti++){
    const t = TOWNS[ti];
    const tx = ox + (t.x/WORLD)*ms, ty = oy + (t.z/WORLD)*ms;
    const isClr = clrTowns.has(ti);
    if (t.tier === 'city'){
      g.fillStyle = isClr ? 'rgba(108,224,138,0.45)' : 'rgba(255,214,102,0.38)'; g.fillRect(tx-4, ty-4, 8, 8);
      g.strokeStyle = isClr ? '#6CE08A' : '#FFD666'; g.strokeRect(tx-4, ty-4, 8, 8);
    } else {
      g.fillStyle = isClr ? '#6CE08A' : (t.tier === 'town' ? '#FFB347' : '#63E0FF');
      g.fillRect(tx-2, ty-2, 4, 4);
    }
  }
  // 3 Command Bunkers (red squares; green when cleared)
  for (const bk of BUNKERS){
    const bx = ox + (bk.x/WORLD)*ms, by = oy + (bk.z/WORLD)*ms;
    const isClr = clrBunks.has(bk.id);
    g.fillStyle = isClr ? '#4A8858' : '#FF483E'; g.fillRect(bx-3, by-3, 6, 6);
    g.strokeStyle = isClr ? '#6CE08A' : '#FFFFFF'; g.strokeRect(bx-3.5, by-3.5, 7, 7);
  }
  // 3 Friendly Airfields (green crosses)
  for (const af of AIRFIELDS){
    const ax = ox + (af.x/WORLD)*ms, ay = oy + (af.z/WORLD)*ms;
    g.fillStyle = '#6CE08A';
    g.fillRect(ax-3.5, ay-1, 7, 2); g.fillRect(ax-1, ay-3.5, 2, 7);
  }

  // Right-side concise theater stats on the map canvas (bold & legible at any scale)
  const camp = (currentStore && currentStore.desert && currentStore.desert.campaign) || 1;
  const sx = ox + ms + 10;
  g.font = '800 10px ui-monospace, Consolas, monospace';
  g.fillStyle = '#FFB347'; g.fillText('CAMPAIGN #' + camp, sx, 22);
  g.font = '700 9.5px ui-monospace, Consolas, monospace';
  g.fillStyle = '#6CE08A'; g.fillText('ZONES  ' + clrTowns.size + '/' + TOWNS.length, sx, 40);
  g.fillStyle = '#FF6254'; g.fillText('BUNK   ' + clrBunks.size + '/' + BUNKERS.length, sx, 56);
  g.fillStyle = '#FFD666'; g.fillText('5 MAJOR CITIES', sx, 76);
  g.fillStyle = '#FFB347'; g.fillText('10 HWY CONVOYS', sx, 92);
  g.fillStyle = '#63E0FF'; g.fillText('AIR BOSSES +320', sx, 108);
  g.fillStyle = '#6CE08A'; g.fillText('3 AIRFIELDS [Z]', sx, 124);
  g.fillStyle = '#8FA3B8'; g.fillText('[M] WP · [G] FLARE', sx, 146);
  g.fillText('[X] CLUSTER BOMB', sx, 162);
}

export function initLoadout(){
  if (inited) return;
  inited = true;
  turntable = createHangarTurntable(document.getElementById('turn'));
  icon(document.getElementById('icoGun'), 'gun');
  icon(document.getElementById('icoBomb'), 'bomb');
  icon(document.getElementById('icoMsl'), 'msl');

  document.querySelectorAll('#loTabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab || 'arcade';
      audio.click();
      renderTabs();
    });
  });

  const unlockBtn = document.getElementById('btnUnlockPlane');
  if (unlockBtn){
    unlockBtn.addEventListener('click', () => {
      if (!currentStore) return;
      const spec = getPlane(previewId);
      const owned = spec.unlockRequiresAllJets
        ? isPredatorUnlocked(currentStore)
        : (currentStore.unlocks?.jets || ['kestrel']).includes(spec.id);
      if (owned){
        if (spec.id === 'predator' && !currentStore.unlocks.jets.includes('predator')) currentStore.unlocks.jets.push('predator');
        currentStore.selectedPlane = spec.id;
        audio.click();
        if (onStoreChange) onStoreChange(currentStore);
        renderHangar();
        return;
      }
      if (spec.unlockRequiresAllJets){ audio.deny(); return; }
      if ((currentStore.points || 0) < spec.cost){ audio.deny(); return; }
      currentStore.points -= spec.cost;
      if (!currentStore.unlocks) currentStore.unlocks = { jets: ['kestrel'] };
      if (!currentStore.unlocks.jets.includes(spec.id)) currentStore.unlocks.jets.push(spec.id);
      if (isPredatorUnlocked(currentStore) && !currentStore.unlocks.jets.includes('predator')){
        currentStore.unlocks.jets.push('predator');
      }
      currentStore.selectedPlane = spec.id;
      audio.launch();
      if (onStoreChange) onStoreChange(currentStore);
      renderHangar();
    });
  }

  ['slotGun', 'slotBomb', 'slotMsl'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', () => { if (onOpenUpgrades) onOpenUpgrades(); });
  });

  const stepTier = (delta) => {
    if (!currentStore) return;
    const maxT = Math.max(1, Math.min(TIER_MAX, currentStore.unlockedTier || 1));
    const curT = Math.max(1, Math.min(maxT, currentStore.selectedTier || 1));
    const nextT = Math.max(1, Math.min(maxT, curT + delta));
    if (nextT === curT){ audio.deny(); return; }
    currentStore.selectedTier = nextT;
    const tierMaxStg = nextT < maxT ? 10 : Math.max(1, Math.min(10, currentStore.tierStage || 1));
    if ((currentStore.selectedStage || 1) > tierMaxStg) currentStore.selectedStage = 1;
    audio.click();
    if (onStoreChange) onStoreChange(currentStore);
    renderHangar();
  };
  const bPrev = document.getElementById('btnTierPrev');
  const bNext = document.getElementById('btnTierNext');
  if (bPrev) bPrev.addEventListener('click', () => stepTier(-1));
  if (bNext) bNext.addEventListener('click', () => stepTier(1));
}

function renderTabs(){
  document.querySelectorAll('#loTabs button').forEach(b => {
    b.classList.toggle('on', b.dataset.tab === activeTab);
  });
  document.querySelectorAll('.lo-pane').forEach(p => {
    p.classList.toggle('is-on', p.dataset.pane === activeTab);
  });
  if (activeTab === 'desert') drawMap();
}

function renderHangar(){
  if (!currentStore) return;
  const ownedList = currentStore.unlocks?.jets || ['kestrel'];
  const predUnlocked = isPredatorUnlocked(currentStore);
  if (predUnlocked && !ownedList.includes('predator')) ownedList.push('predator');
  const ownedJetCount = REQUIRED_JET_IDS.filter(id => ownedList.includes(id)).length;
  const up = currentStore.upgrades || {};
  const spec = getPlane(previewId);
  const owned = spec.unlockRequiresAllJets ? predUnlocked : ownedList.includes(spec.id);
  const equipped = currentStore.selectedPlane === spec.id;

  if (turntable) turntable.setPlane(spec.id);

  // Airframe selector strip (6 jets + unlockable PREDATOR attack chopper)
  const grid = document.getElementById('planeGrid');
  if (grid){
    grid.innerHTML = '';
    PLANES.forEach((p, idx) => {
      const isOwned = p.unlockRequiresAllJets ? predUnlocked : ownedList.includes(p.id);
      const isEq = currentStore.selectedPlane === p.id;
      const isSel = previewId === p.id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pchip' + (isSel ? ' sel' : '') + (isEq ? ' eq' : '') + (!isOwned ? ' lock' : '') + (p.isChopper ? ' apex' : '') + (p.heavy ? ' boss' : '');
      const tag = isEq ? 'ACTIVE' : (isOwned ? 'READY' : (p.unlockRequiresAllJets ? (ownedJetCount + '/6 JETS') : (p.cost + ' PTS')));
      b.innerHTML = '<b>' + String(idx + 1).padStart(2, '0') + ' ' + p.name.split(' ')[0] + '</b><span>' + tag + '</span>';
      b.addEventListener('click', () => {
        previewId = p.id;
        if (isOwned){
          currentStore.selectedPlane = p.id;
          if (onStoreChange) onStoreChange(currentStore);
        }
        audio.click();
        renderHangar();
      });
      grid.appendChild(b);
    });
  }

  // Name, role, quirk, signature [R] special & unlock/equip button
  const nameEl = document.getElementById('loJetName');
  const roleEl = document.getElementById('loJetRole');
  const quirkEl = document.getElementById('loJetQuirk');
  const specEl = document.getElementById('loJetSpec');
  if (nameEl) nameEl.textContent = spec.name;
  if (roleEl){ roleEl.textContent = spec.role; roleEl.style.color = spec.accent; }
  if (quirkEl) quirkEl.textContent = spec.quirk;
  if (specEl && spec.special){
    specEl.innerHTML = '<b style="color:' + spec.special.col + '">[R] ' + spec.special.name + '</b> · ' + spec.special.short + ' (' + spec.special.dur + 'S / ' + spec.special.cd + 'S CD)';
    specEl.style.borderLeftColor = spec.special.col;
  }

  const ubtn = document.getElementById('btnUnlockPlane');
  const lockBadge = document.getElementById('turnLockBadge');
  if (lockBadge){
    lockBadge.style.display = owned ? 'none' : 'block';
    if (!owned){
      lockBadge.textContent = spec.unlockRequiresAllJets
        ? ('LOCKED · UNLOCK ALL 6 JETS (' + ownedJetCount + '/6 OWNED)')
        : ('LOCKED · PREVIEW ONLY (' + spec.cost + ' PTS)');
    }
  }
  if (ubtn){
    if (equipped){
      ubtn.textContent = 'EQUIPPED · READY FOR SORTIE';
      ubtn.className = 'pbtn is-eq';
      ubtn.disabled = true;
    } else if (owned){
      ubtn.textContent = spec.isChopper ? ('DEPLOY ' + spec.name.split(' ')[0]) : 'SELECT AIRFRAME';
      ubtn.className = 'pbtn is-ready';
      ubtn.disabled = false;
    } else if (spec.unlockRequiresAllJets){
      ubtn.textContent = 'UNLOCK ALL 6 JETS (' + ownedJetCount + '/6)';
      ubtn.className = 'pbtn is-lock';
      ubtn.disabled = true;
    } else {
      const canBuy = (currentStore.points || 0) >= spec.cost;
      ubtn.textContent = 'UNLOCK ' + spec.name + ' · ' + spec.cost + ' PTS';
      ubtn.className = 'pbtn is-lock';
      ubtn.disabled = !canBuy;
    }
  }

  // Stage Level Tier (1..20) & Stage Roster unlock state
  const unlockedTier = Math.max(1, Math.min(TIER_MAX, currentStore.unlockedTier || 1));
  const selTier = Math.max(1, Math.min(unlockedTier, currentStore.selectedTier || 1));
  currentStore.unlockedTier = unlockedTier;
  currentStore.selectedTier = selTier;
  const isCompletedTier = selTier < unlockedTier;
  const frontierStg = Math.max(1, Math.min(10, currentStore.tierStage || Math.min(10, (currentStore.best?.arcadeStage || 0) + 1)));
  const maxUnlocked = isCompletedTier ? 10 : frontierStg;
  const clearedStg = isCompletedTier ? 10 : Math.max(0, frontierStg - 1);
  if (!currentStore.selectedStage || currentStore.selectedStage < 1 || currentStore.selectedStage > maxUnlocked){
    currentStore.selectedStage = 1;
  }
  const startStg = currentStore.selectedStage;

  // Render Stage Level visual module
  const tierMod = document.getElementById('tierMod');
  const tierNum = document.getElementById('tierNum');
  const tierRank = document.getElementById('tierRank');
  const tierSub = document.getElementById('tierSub');
  const tierUnl = document.getElementById('tierUnlocked');
  const btnPrev = document.getElementById('btnTierPrev');
  const btnNext = document.getElementById('btnTierNext');
  if (tierMod) tierMod.classList.toggle('is-insane', selTier >= TIER_MAX);
  if (tierNum) tierNum.textContent = 'LVL ' + String(selTier).padStart(2, '0') + ' / ' + TIER_MAX;
  if (tierRank) tierRank.textContent = tierLabel(selTier);
  if (tierSub){
    const bossWord = selTier === 1 ? '1 BOSS / STAGE' : (selTier + ' BOSSES / STAGE (50% HP CHAIN)');
    const goal = selTier >= TIER_MAX
      ? 'MAX INSANE TIER · SURVIVE THE 20-BOSS GAUNTLET'
      : (isCompletedTier
          ? 'CLEARED TIER · FREE PLAY ANY STAGE'
          : ('CLEAR ALL 10 TO UNLOCK LVL ' + String(unlockedTier + 1).padStart(2, '0')));
    tierSub.textContent = bossWord + ' · ' + goal;
  }
  if (tierUnl) tierUnl.textContent = 'MAX ' + String(unlockedTier).padStart(2, '0');
  if (btnPrev) btnPrev.disabled = selTier <= 1;
  if (btnNext) btnNext.disabled = selTier >= unlockedTier;

  const activeSpec = getPlane(currentStore.selectedPlane);
  const bLaunchSub = document.querySelector('#btnLaunch small');
  const bArcSub = document.querySelector('#btnArcade small');
  if (bLaunchSub) bLaunchSub.textContent = 'DESERT · ' + activeSpec.name;
  if (bArcSub){
    const tTag = selTier >= TIER_MAX ? 'LVL 20 INSANE' : ('LVL ' + String(selTier).padStart(2, '0'));
    bArcSub.textContent = tTag + ' · STG ' + String(startStg).padStart(2, '0') + ' · ' + activeSpec.name;
  }

  // Live stat bars (base + bounded upgrades!)
  const gunLv = up.gun || 0;
  const frLv  = Math.min(5, up.firerate || 0);
  const rpmPct = 50 + frLv * 10;
  const mslLv = up.missiles || 0;
  const armLv = up.armour || 0;
  const burnLv = up.burn || 0;
  const bombLv = up.bombs || 0;

  const hullTotal = spec.maxHp + armLv * 15;
  const rollCd = +(spec.rollCd * (1 - burnLv * 0.12)).toFixed(1);
  const fireScore = Math.min(100, Math.round(spec.firepower * (0.62 + frLv * 0.076) + gunLv * 6));
  const armScore = Math.min(100, Math.round((hullTotal / 180) * 100));

  const setBar = (id, pct, txt) => {
    const f = document.getElementById('bar' + id);
    const v = document.getElementById('val' + id);
    if (f) f.style.width = Math.max(8, Math.min(100, pct)) + '%';
    if (v) v.textContent = txt;
  };
  setBar('Spd',  spec.speed, String(spec.speed));
  setBar('Arm',  armScore, hullTotal + ' HP');
  setBar('Fire', fireScore, 'L' + gunLv + ' · ' + rpmPct + '%');
  setBar('Roll', Math.max(18, Math.min(100, Math.round((1 - rollCd / 12) * 100 + spec.rollCharges * 14))),
         spec.rollCharges + 'X · ' + rollCd + 'S');

  // Bottom weapon loadout slots (live upgraded specs!)
  const gunTier = UPGRADES.gun.tiers[gunLv] || 'TWIN NOSE';
  const mslTier = UPGRADES.missiles.tiers[mslLv] || '26U IMPACT';
  const mslStart = spec.heavy ? (spec.startMissiles + mslLv) : (spec.isChopper ? (24 + mslLv * 2 + bombLv * 2) : (spec.startMissiles + mslLv));
  const mslCap = spec.heavy ? (12 + mslLv) : (spec.isChopper ? mslStart : (6 + mslLv));
  const bombsTotal = spec.noBombs ? 0 : (8 + bombLv * 2);

  const gName = document.getElementById('slotGunName');
  const gSub  = document.getElementById('slotGunSub');
  const gCnt  = document.getElementById('slotGunCnt');
  if (gName) gName.textContent = (spec.heavy ? 'TURRETS LV ' : (spec.isChopper ? 'GATLING LV ' : 'VULCAN LV ')) + gunLv + '/3 · ' + rpmPct + '%';
  if (gSub)  gSub.textContent = spec.heavy ? 'FORE + SIDE TURRET ARC' : (spec.isChopper ? 'WIDE-CONE BELLY ROTARY' : ((spec.builtInSpread && gunLv < 2) ? '45° BUILT-IN SPREAD' : gunTier));
  if (gCnt)  gCnt.textContent = rpmPct + '%';

  const bName = document.getElementById('slotBombName');
  const bCnt  = document.getElementById('slotBombCnt');
  const bSub  = document.querySelector('#slotBomb .s-sub');
  if (bName) bName.textContent = spec.heavy ? 'NO BOMBS (GUNSHIP)' : (spec.noBombs ? 'NO BOMBS (CHOPPER)' : ('MK-82 ×' + bombsTotal));
  if (bSub)  bSub.textContent  = spec.heavy ? '12 SIDEWINDERS · 2X FLARES' : (spec.noBombs ? 'UPGRADE ADDS +2 WING MSL' : 'BELLY · DESERT');
  if (bCnt)  bCnt.textContent  = spec.noBombs ? '—' : String(bombsTotal);

  const mName = document.getElementById('slotMslName');
  const mSub  = document.getElementById('slotMslSub');
  const mCnt  = document.getElementById('slotMslCnt');
  if (mName) mName.textContent = (spec.isChopper ? 'WING PODS LV ' : 'SIDEWINDER LV ') + mslLv + '/3';
  if (mSub)  mSub.textContent = spec.isChopper ? ('12+12 PODS · ' + mslTier) : (mslTier + ' · CAP ' + mslCap);
  if (mCnt)  mCnt.textContent = String(mslStart);

  // Stage roster (10 bosses — click any unlocked stage to launch directly there!)
  const stgBox = document.getElementById('stageRoster');
  if (stgBox){
    stgBox.innerHTML = '';
    STAGE_ROSTER.forEach(([num, boss, zone], idx) => {
      const n = idx + 1;
      const unlocked = n <= maxUnlocked;
      const picked = n === startStg;
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'st-row' +
        (n <= clearedStg ? ' cleared' : (n === clearedStg + 1 ? ' next' : '')) +
        (unlocked ? ' unlocked' : ' locked') +
        (picked ? ' picked' : '');
      row.disabled = !unlocked;
      row.title = unlocked ? ('Start Sea Assault at Stage ' + n + ' (' + boss + ')') : ('Reach Stage ' + (n - 1) + ' to unlock');
      row.innerHTML = '<b>' + num + '</b><span>' + boss + '</span><em>' + (picked ? 'START ▸' : zone) + '</em>';
      if (unlocked){
        row.addEventListener('click', () => {
          currentStore.selectedStage = n;
          audio.click();
          if (onStoreChange) onStoreChange(currentStore);
          renderHangar();
        });
      }
      stgBox.appendChild(row);
    });
  }

  // Hall of Fame Top Leaderboard (Arcade Strike + Open-World Desert Sortie runs!)
  const lbBox = document.getElementById('hallOfFame');
  if (lbBox){
    const rows = currentStore.leaderboard || [];
    if (!rows.length){
      lbBox.innerHTML = '<div class="hof-empty">NO RECORDED SORTIES YET. LAUNCH DESERT SORTIE OR ARCADE STRIKE TO SET A RECORD.</div>';
    } else {
      lbBox.innerHTML = rows.map((r, i) => {
        const tag = r.mode === 'desert'
          ? ('DSRT ' + (r.zones || 0) + 'Z')
          : ('L' + String(r.tier || 1).padStart(2, '0') + ' S' + String(r.stage || 1).padStart(2, '0'));
        return '<div class="hof-row"><b>#' + (i + 1) + '</b><span class="hof-call">' + r.callsign +
          '</span><span class="hof-pl">' + (r.plane || 'KESTREL').split(' ')[0] + '</span><span class="hof-stg">' +
          tag + '</span><em>' + pad6(r.score) + '</em></div>';
      }).join('');
    }
  }

  // Live persistent Desert Campaign badge on Desert Sortie tab
  const dStat = document.getElementById('desertCampStat');
  if (dStat){
    const d = currentStore.desert || {};
    const zc = (d.clearedTowns && d.clearedTowns.length) || 0;
    const bc = (d.clearedBunkers && d.clearedBunkers.length) || 0;
    dStat.textContent = 'CAMPAIGN #' + (d.campaign || 1) + ' · ZONES ' + zc + '/' + TOWNS.length + ' · BUNKERS ' + bc + '/' + BUNKERS.length;
  }
  if (activeTab === 'desert') drawMap();

  const csBest = document.getElementById('hofBestScore');
  const csStg  = document.getElementById('hofBestStage');
  const csKil  = document.getElementById('hofKills');
  const csWin  = document.getElementById('hofWins');
  if (csBest) csBest.textContent = pad6(currentStore.best?.score || 0);
  if (csStg)  csStg.textContent  = (currentStore.best?.arcadeStage || 0) + '/10';
  if (csKil)  csKil.textContent  = String(currentStore.stats?.kills || 0);
  if (csWin)  csWin.textContent  = String(currentStore.stats?.wins || 0);

  const lp = document.getElementById('loadoutPoints');
  if (lp) lp.textContent = currentStore.points || 0;
  const el = document.getElementById('loPilot');
  if (el) el.textContent = currentStore.callsign || 'PILOT';
}

export function showLoadout(save){
  currentStore = save;
  previewId = (save && save.selectedPlane) || 'kestrel';
  initLoadout();
  renderHangar();
  renderTabs();
  if (turntable) turntable.start();
}

export function setLoadoutTab(tab){
  activeTab = tab || 'arcade';
  renderTabs();
}

export function hideLoadout(){
  if (turntable) turntable.stop();
}

export function bindLoadout(handlers){
  onStoreChange = handlers.onSave || null;
  onOpenUpgrades = handlers.onUpgrades || null;
  onResetDesert = handlers.onResetDesert || null;
  document.getElementById('btnBack').addEventListener('click', function(){ audio.back(); handlers.back(); });
  const rdb = document.getElementById('btnResetDesert');
  if (rdb) rdb.addEventListener('click', function(){ if (onResetDesert) onResetDesert(); });
  const launch = document.getElementById('btnLaunch');
  launch.addEventListener('click', function(){
    audio.click();
    handlers.launch();
  });
  launch.addEventListener('mouseenter', audio.hover);
}
