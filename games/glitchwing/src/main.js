import { createBackdrop } from './backdrop.js?v=20261207f';
import { createMenuScene } from './menuscene.js?v=20261207f';
import { drawWordmark, glitchWordmark } from './wordmark.js?v=20261207f';
import * as save from './save.js?v=20261207f';
import { UPGRADES, TIER_MAX, tierLabel, recordArcadeScore, recordDesertScore, resetDesertCampaign } from './save.js?v=20261207f';
import { getPlane } from './planes.js?v=20261207f';
import { sfx } from './sfx.js?v=20261207f';
import { createArcade } from './arcade.js?v=20261207f';
import * as audio from './audio.js?v=20261207f';
import { music } from './music.js?v=20261207f';
import { showLoadout, hideLoadout, bindLoadout, setLoadoutTab } from './loadout.js?v=20261207f';
import { initOptions, applySettings } from './options.js?v=20261207f';
import {
  startFlight, stopFlight, flightState, setPaused, setTouchInput, triggerTouch, teleport,
  wingCheck, freeze, setZoom, land, airState, spawnJet, setLoadout, setRunEndHandler,
  setProgressHandler, saveProgressNow, resetCampaignState, clearTown, killPlayer, hurtPlayer,
  listBuildings, listTowns, listConvoys, listBosses, listSams, getContract, spawnContractNow,
  toggleTheaterMap, setWaypoint, dropClusterBomb, triggerFlares, redeployBase
} from './flight.js?v=20261207f';
import { createP2PClient, randomRoomCode, cleanRoomCode } from './net_p2p.js?v=20261207f';
import { createPvpArena } from './pvp.js?v=20261207f';
import { getPvpMap } from './pvp_maps.js?v=20261207f';

const $ = (id) => document.getElementById(id);

let store = save.load();
let screen = 'menu';
let menu3d = null;
let arcade = null;
let optApi = null;
let p2p = null;
let pvpArena = null;

function exitArcade(won){
  const res = arcade ? arcade.state() : { score: 0, level: 1, tier: store.selectedTier || 1, kills: 0, bosses: 0, maxCombo: 0, accuracy: 0, bestWave: 0, stagesCleared: 0, plane: getPlane(store.selectedPlane).name };
  if (arcade) arcade.stop();
  const ap = $('arcPause'); if (ap) ap.classList.remove('is-on');
  $('arcade').classList.remove('is-on');
  const tier = Math.max(1, res.tier || store.selectedTier || 1);
  const tierMult = 1 + (tier - 1) * 0.12;
  const basePts = Math.round((res.score || 0) / 60) + (res.bosses || 0) * 55 + (won ? 350 : 0);
  const pts = Math.round(basePts * tierMult);
  store.points = (store.points || 0) + pts;

  let tierUnlockedNow = 0;
  const curUnlocked = Math.max(1, Math.min(TIER_MAX, store.unlockedTier || 1));
  if (tier === curUnlocked){
    const reached = Math.max(1, Math.min(10, res.level || 1));
    if (reached > (store.tierStage || 1)) store.tierStage = reached;
    if (won && curUnlocked < TIER_MAX){
      store.unlockedTier = curUnlocked + 1;
      store.selectedTier = store.unlockedTier;
      store.tierStage = 1;
      store.selectedStage = 1;
      tierUnlockedNow = store.unlockedTier;
    }
  }

  recordArcadeScore(store, { ...res, tier, win: !!won });
  screen = 'loadout';
  music.setScene('menu');
  $('loadout').classList.add('is-on');
  showLoadout(store);
  paintProfile();
  showArcadeResult(res, pts, won, tierUnlockedNow);
}

function endArcade(res){ exitArcade(!!res.win); }

function showArcadeResult(res, pts, won, tierUnlockedNow){
  const score = (res && res.score) || 0;
  const tier = Math.max(1, (res && res.tier) || store.selectedTier || 1);
  const title = document.querySelector('#summary h3');
  if (title) title.textContent = tierUnlockedNow
    ? ('STAGE LEVEL ' + String(tierUnlockedNow).padStart(2, '0') + ' UNLOCKED!')
    : (won ? 'CAMPAIGN VICTORY!' : 'ARCADE SORTIE OVER');
  const rows = [
    ['MODE', 'ARCADE STRIKE'],
    ['STAGE LEVEL', 'LVL ' + String(tier).padStart(2, '0') + ' / ' + TIER_MAX + ' (' + tierLabel(tier) + ')'],
    ['AIRFRAME', (res && res.plane) || getPlane(store.selectedPlane).name],
    ['STAGE REACHED', 'STAGE ' + (res.level || 1) + ' / 10'],
    ['BEST WAVE', String(res.bestWave || 0) + ' / 20'],
    ['HOSTILES DOWN', String(res.kills || 0) + (res.bosses ? (' (+' + res.bosses + ' BOSS)') : '')],
    ['MAX COMBO', 'X' + Math.max(1, res.maxCombo || 1)],
    ['ACCURACY', String(res.accuracy || 0) + '%'],
    ['SCORE', String(score)],
    ['POINTS BANKED', '+' + pts]
  ];
  const box = $('sumRows');
  if (box) box.innerHTML = rows.map(r => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
  const sp = $('sumPts');
  if (sp) sp.textContent = '+' + pts;
  const note = $('sumNote');
  if (note) note.textContent = tierUnlockedNow
    ? ('All 10 flagships cleared! Auto-advanced to Stage Level ' + String(tierUnlockedNow).padStart(2, '0') +
       ' (' + tierUnlockedNow + ' bosses per stage). Switch back to any cleared level anytime in the Hangar.')
    : (won
      ? 'All ten flagships destroyed! Record logged to the Hall of Fame.'
      : 'Score logged to the Hall of Fame & points banked — upgrade weapons or unlock jets in the hangar.');
  updateShareRow('sumShare', {
    url: canonicalGameUrl(),
    text: 'Just scored ' + score + ' in GLITCHWING Sea Assault (LVL ' + tier + ' · Stage ' + (res.level || 1) + '/10 · ' + ((res && res.plane) || 'KESTREL PX-01') + ')! Play free in browser:'
  });
  openModal('summary');
}

function launchArcade(){
  try {
    audio.click();
    sfx.unlock();
    sfx.setVolume((store.settings.master ?? 0.7) * (store.settings.sfx ?? 0.8) * 0.78);
  } catch(e){ /* audio must never block the game starting */ }
  if (menu3d) menu3d.stop();
  hideLoadout();
  $('loadout').classList.remove('is-on');
  $('menu').classList.remove('is-on');
  $('nowPlaying').classList.add('hide');
  const ap = $('arcPause'); if (ap) ap.classList.remove('is-on');
  screen = 'arcade';
  music.setScene('fight');
  $('arcade').classList.add('is-on');
  try {
    if (!arcade) arcade = createArcade($('arcGame'), $('arcHud'), {
      onEnd: endArcade,
      shakeEnabled: () => store.settings.shake !== false,
      hitNumbersEnabled: () => store.settings.hitNumbers !== false,
      autoFireDefault: () => store.settings.autoFire !== false,
      onPauseChange: (paused) => {
        const p = $('arcPause');
        if (p) p.classList.toggle('is-on', !!paused);
      }
    });
    sizeStage();
    arcade.start({
      planeId: store.selectedPlane || 'kestrel',
      upgrades: store.upgrades || {},
      startLevel: Math.max(0, (store.selectedStage || 1) - 1),
      tier: Math.max(1, Math.min(TIER_MAX, store.selectedTier || 1))
    });
  } catch(err){
    $('arcade').classList.remove('is-on');
    screen = 'loadout';
    $('loadout').classList.add('is-on');
    showLoadout(store);
    const w = document.createElement('div');
    w.style.cssText = 'position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:99;' +
      'background:#20141a;border:1px solid #E0574C;color:#FFB347;padding:14px 18px;' +
      'font:700 11px/1.5 var(--ui);letter-spacing:.12em;max-width:70vw';
    w.textContent = 'ARCADE MODE FAILED TO START: ' + (err && err.message ? err.message : err);
    document.body.appendChild(w);
    setTimeout(function(){ w.remove(); }, 6000);
    console.error(err);
  }
}
let wmState = null;
let unlocked = false;

/* ---------------------------------------------------------------- boot */
function boot(){
  audio.init(store.settings);

  const bg = createBackdrop($('bg'), { onFlak: function(){} });
  bg.start();

  // cinematic home-base scene behind the title; the painted backdrop stays as a fallback
  try {
    menu3d = createMenuScene($('bg3d'));
  } catch (e){
    console.error('createMenuScene failed, using 2D backdrop:', e);
    menu3d = null;
  }
  if (menu3d){
    $('bg3d').style.display = 'block';
    $('bg').style.display = 'none';
    menu3d.start();
  }

  drawWM();
  let rt = 0;
  window.addEventListener('resize', function(){
    clearTimeout(rt);
    rt = setTimeout(drawWM, 180);
  });

  paintProfile();
  const kickAudio = () => {
    sfx.unlock();
    sfx.setVolume((store.settings.master ?? 0.7) * (store.settings.sfx ?? 0.8) * 0.78);
  };
  window.addEventListener('pointerdown', kickAudio, { once: true });
  window.addEventListener('keydown', kickAudio, { once: true });
  setRunEndHandler(showSummary);
  setProgressHandler(function(desert){
    store.desert = Object.assign(store.desert || {}, desert);
    save.save(store);
  });
  setLoadout(store);
  $('btnArcade').addEventListener('click', launchArcade);
  $('btnArcBack').addEventListener('click', function(){ exitArcade(false); });
  const btnArcResume = $('btnArcResume');
  if (btnArcResume) btnArcResume.addEventListener('click', function(){ audio.click(); if (arcade) arcade.setPaused(false); });
  const btnArcRestart = $('btnArcRestart');
  if (btnArcRestart) btnArcRestart.addEventListener('click', function(){ audio.click(); if (arcade) arcade.restartLevel(); });
  const btnArcOptions = $('btnArcOptions');
  if (btnArcOptions) btnArcOptions.addEventListener('click', function(){ openModal('options'); });
  const btnArcPauseHot = $('btnArcPauseHot');
  if (btnArcPauseHot) btnArcPauseHot.addEventListener('click', function(){ audio.click(); if (arcade) arcade.setPaused(!arcade.isPaused()); });
  document.getElementById('btnUpgrades').addEventListener('click', function(){
    audio.click(); renderUpgrades(); openModal('upgrades');
  });
  document.getElementById('btnSummOk').addEventListener('click', function(){
    closeModals();
    screen = 'loadout';
    $('loadout').classList.add('is-on');
    showLoadout(store);
    paintProfile();
  });
  optApi = initOptions(store, function(next){
    store = next;
    save.save(store);
    applySettings(store.settings);
    setLoadout(store);
    paintProfile();
    sizeStage();
  });
  music.setScene('menu');

  // Auto-handoff: playing Haven Radio automatically turns off Game OST and makes Radio the saved default
  window.addEventListener('haven-radio-play', function(){
    if ((store.settings.musicSource || 'game') !== 'radio'){
      store.settings.musicSource = 'radio';
      save.save(store);
      music.setEnabled(false);
      if (optApi){ optApi.sync(); optApi.syncMusicUI(); }
    } else {
      music.setEnabled(false);
      if (optApi) optApi.syncMusicUI();
    }
  });
  bindMenu();
  bindLoadout({
    back: toMenu,
    launch: toFlight,
    onSave: (next) => {
      store = next; save.save(store); setLoadout(store); paintProfile();
      if (p2p) p2p.updateProfile({ callsign: store.callsign || 'PILOT', plane: store.selectedPlane || 'kestrel' });
    },
    onUpgrades: () => { audio.click(); renderUpgrades(); openModal('upgrades'); },
    onResetDesert: () => {
      resetDesertCampaign(store);
      resetCampaignState();
      setLoadout(store);
      showLoadout(store);
      paintProfile();
      audio.click();
    }
  });
  document.querySelectorAll('[data-redeploy]').forEach(btn => {
    btn.addEventListener('click', () => {
      audio.click();
      redeployBase(btn.dataset.redeploy);
    });
  });
  bindPvpLobby();
  bindShareBars();
  bindModals();
  bindTouchControls();
  bindRadio();
  tickRadio();
  armAudio();
  scheduleGlitch();

  // Auto-open PVP lobby & join if launched with ?pvp=CODE invite link
  const urlCode = cleanRoomCode(new URLSearchParams(location.search).get('pvp') || '');
  if (urlCode){
    setTimeout(() => {
      toLoadout();
      setLoadoutTab('pvp');
      const inp = $('inpPvpCode');
      if (inp) inp.value = urlCode;
      if (p2p) p2p.joinRoom(urlCode, { callsign: store.callsign || 'PILOT', plane: store.selectedPlane || 'kestrel' }).catch(() => {});
    }, 350);
  }

  window.addEventListener('keydown', function(e){
    if (e.key === 'Escape'){
      if (document.querySelector('.modal.is-on')){
        e.stopImmediatePropagation();
        closeModals();
      }
      return;
    }
    if (e.key === 'Enter' && screen === 'menu' && !document.querySelector('.modal.is-on')){ e.preventDefault(); toLoadout(); }
  }, true);

  window.addEventListener('pointermove', function(e){
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    bg.setFocus(nx);
    if (menu3d && menu3d.setFocus) menu3d.setFocus(nx, ny);
  });

  // expose a tiny debug surface for QA
  window.__gw = {
    screen: function(){ return screen; },
    save: function(){ return store; },
    music: function(){ return music.state(); },
    audio: function(){ return audio.levels(); },
    go: function(s){ if (s==='loadout') toLoadout(); else if (s==='flight') toFlight(); else toMenu(); },
    flight: flightState,
    teleport: teleport,
    wings: wingCheck,
    freeze: freeze,
    zoom: setZoom,
    land: land,
    air: airState,
    spawnJet: spawnJet,
    clearTown: clearTown,
    kill: killPlayer,
    hurt: hurtPlayer,
    buildings: listBuildings,
    towns: listTowns,
    convoys: listConvoys,
    bosses: listBosses,
    sams: listSams,
    contract: getContract,
    spawnContract: spawnContractNow,
    waypoint: setWaypoint,
    cluster: dropClusterBomb,
    flare: triggerFlares,
    redeploy: redeployBase,
    theaterMap: toggleTheaterMap,
    resetDesert: function(){ resetDesertCampaign(store); resetCampaignState(); setLoadout(store); },
    leaveFlight: leaveFlight,
    p2p: () => p2p,
    pvp: () => pvpArena,
  };
}

function drawWM(){
  const c = $('wordmark');
  if (!c) return;
  const maxW = Math.min(520, c.parentElement.clientWidth || 480);
  wmState = drawWordmark(c, 'GLITCHWING', { maxWidth: maxW, color: '#EDF4FB' });
}

function scheduleGlitch(){
  const wait = 5200 + Math.random()*5200;
  setTimeout(function(){
    if (screen === 'menu' && wmState) glitchWordmark($('wordmark'), wmState);
    scheduleGlitch();
  }, wait);
}

function paintProfile(){
  $('pBest').textContent = save.pad6(store.best.score);
  $('pMissions').textContent = store.stats.missions || 0;
  const pa = $('pAirframe');
  if (pa) pa.textContent = getPlane(store.selectedPlane).name;
  $('loPilot').textContent = store.callsign || 'PILOT';
  const lp = $('loadoutPoints');
  if (lp) lp.textContent = store.points || 0;
}

/* ---- run summary + upgrades ---- */
function showSummary(s){
  store.points = (store.points || 0) + s.points;
  store.level = (store.level || 1) + 1;
  store.stats.missions = (store.stats.missions || 0) + 1;
  store.stats.kills = (store.stats.kills || 0) + s.kills;
  store.stats.deaths = (store.stats.deaths || 0) + s.deaths;
  recordDesertScore(store, s);
  save.save(store);

  const mm = Math.floor(s.time/60), ss = String(s.time % 60).padStart(2,'0');
  const rows = [
    ['AIRFRAME', s.plane || 'KESTREL PX-01'],
    ['MISSION', (s.failed ? 'SALVAGE' : (s.completed ? 'EXTRACTED' : 'BANKED AT BASE')) + ' · CAMP #' + (s.campaign || 1)],
    ['ZONES CLEARED', (s.townsDone || 0) + '/' + (s.townsTotal || 18)],
    ['CMD BUNKERS', (s.bunkersDone || 0) + '/' + (s.bunkersTotal || 3)],
    ['BOSSES / CONVOYS', (s.bossKills || 0) + ' BOSS · ' + (s.convoysKilled || 0) + ' CONVOY'],
    ['SAM / CONTRACTS', (s.samsKilled || 0) + ' SAM · ' + (s.contractsDone || 0) + ' CONTRACT'],
    ['STRUCTURES / AIR', s.structs + ' / ' + s.kills],
    ['FLIGHT TIME', mm + ':' + ss + ' (' + s.deaths + ' DEATHS)']
  ];
  const title = document.querySelector('#summary h3');
  if (title) title.textContent = s.failed ? 'ALL AIRFRAMES LOST' : (s.completed ? 'THEATER EXTRACTION COMPLETE' : 'SORTIE POINTS BANKED');
  const box = $('sumRows');
  box.innerHTML = rows.map(r => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
  $('sumPts').textContent = '+' + s.points;
  const note = $('sumNote');
  if (note){
    note.textContent = s.failed
      ? 'Three airframes lost. Emergency black-box salvage banked 50% of your earned points.'
      : (s.completed
        ? 'Command bunker neutralized and extracted (+400 bonus). Spend points in the Hangar!'
        : 'All open-world destruction points banked safely at the airfield. Upgrade weapons or unlock new jets!');
  }
  updateShareRow('sumShare', {
    url: canonicalGameUrl(),
    text: 'Just banked +' + s.points + ' PTS in GLITCHWING Jet Fighter (' + (s.plane || 'KESTREL PX-01') + ' · ' + (s.townsDone || 0) + '/18 zones cleared)! Play free in browser:'
  });
  openModal('summary');
  music.setScene('menu');
  setLoadout(store);
  paintProfile();
}

function renderUpgrades(){
  const list = $('upList');
  list.innerHTML = '';
  Object.keys(UPGRADES).forEach(function(key){
    const u = UPGRADES[key];
    const lvl = store.upgrades[key] || 0;
    const cost = lvl < u.max ? u.costs[lvl] : null;
    const row = document.createElement('div');
    row.className = 'uprow';
    const info = document.createElement('div');
    info.className = 'un';
    info.innerHTML = '<b>' + u.name + '</b><span>' + u.desc + '</span>';
    const lv = document.createElement('div');
    lv.className = 'lvl';
    lv.textContent = lvl + '/' + u.max;
    const btn = document.createElement('button');
    btn.textContent = cost == null ? 'MAX' : cost + ' PTS';
    btn.disabled = cost == null || (store.points || 0) < cost;
    btn.addEventListener('click', function(){
      if (cost == null || (store.points || 0) < cost) return;
      store.points -= cost;
      store.upgrades[key] = lvl + 1;
      save.save(store);
      setLoadout(store);
      paintProfile();
      showLoadout(store);
      renderUpgrades();
      audio.click();
    });
    row.appendChild(info); row.appendChild(lv); row.appendChild(btn);
    list.appendChild(row);
  });
  $('upPoints').textContent = store.points || 0;
}

/* ---------------------------------------------------------------- audio gate */
function armAudio(){
  const go = function(){
    if (unlocked) return;
    unlocked = true;
    audio.unlock();
    audio.setLevels(store.settings);
    const src = store.settings.musicSource || 'game';
    music.setVolume(store.settings.master ?? 0.75, store.settings.musicVol ?? 0.55);
    music.setEnabled(src === 'game');
    music.unlock();
    if (src === 'radio' && window.HavenRadio && !window.HavenRadio.playing()){
      window.HavenRadio.play();
    }
    document.removeEventListener('pointerdown', go, true);
    document.removeEventListener('keydown', go, true);
  };
  document.addEventListener('pointerdown', go, true);
  document.addEventListener('keydown', go, true);
}

/* ---------------------------------------------------------------- screens */
function toLoadout(){
  if (screen === 'loadout') return;
  audio.click();
  screen = 'loadout';
  music.setScene('menu');
  $('menu').classList.remove('is-on');
  $('loadout').classList.add('is-on');
  $('scrim').style.opacity = '0.82';
  $('nowPlaying').classList.add('hide');
  showLoadout(store);
}

function toMenu(){
  if (screen === 'menu') return;
  if (menu3d) menu3d.start();
  audio.back();
  screen = 'menu';
  music.setScene('menu');
  hideLoadout();
  $('loadout').classList.remove('is-on');
  $('menu').classList.add('is-on');
  $('scrim').style.opacity = '';
  paintProfile();
}

function toFlight(){
  audio.launch();
  if (menu3d) menu3d.stop();
  screen = 'flight';
  music.setScene('fight');
  hideLoadout();
  $('menu').classList.remove('is-on');
  $('loadout').classList.remove('is-on');
  sizeStage();
  setLoadout(store);
  startFlight();
}

function sizeStage(){
  const stage = $('stage');
  const scalePref = (store && store.settings && store.settings.scale) || 'auto';
  if (stage){
    const availH = window.innerHeight - 44;
    const fit = Math.min(window.innerWidth / 640, availH / 360);
    let s = scalePref === '2' ? 2 : (scalePref === '3' ? 3 : Math.floor(fit));
    if (s > fit) s = Math.max(1, Math.floor(fit * 2) / 2);
    if (s < 2 && scalePref === 'auto') s = Math.max(1, Math.floor(fit * 2) / 2);
    stage.style.width = (640 * s) + 'px';
    stage.style.height = (360 * s) + 'px';
  }
  const arcStage = $('arcStage');
  if (arcStage){
    if (scalePref === '2' || scalePref === '3'){
      const mult = Number(scalePref);
      const fit = Math.min(window.innerWidth / 640, window.innerHeight / 360);
      const s = Math.min(mult, fit);
      arcStage.style.width = Math.round(640 * s) + 'px';
      arcStage.style.height = Math.round(360 * s) + 'px';
    } else {
      arcStage.style.width = '';
      arcStage.style.height = '';
    }
  }
}

function leaveFlight(){
  saveProgressNow();
  stopFlight();
  audio.back();
  screen = 'loadout';
  music.setScene('menu');
  $('loadout').classList.add('is-on');
  showLoadout(store);
}

/* ---------------------------------------------------------------- PVP Multiplayer Lobby */
function bindPvpLobby(){
  p2p = createP2PClient();
  pvpArena = createPvpArena(p2p, {
    onExit: () => {
      $('pvp').classList.remove('is-on');
      screen = 'loadout';
      music.setScene('menu');
      $('loadout').classList.add('is-on');
      showLoadout(store);
      setLoadoutTab('pvp');
    },
    onMatchEnd: (res) => {
      $('pvp').classList.remove('is-on');
      store.points = (store.points || 0) + (res.pointsEarned || 0);
      store.stats.kills = (store.stats.kills || 0) + (res.kills || 0);
      store.stats.deaths = (store.stats.deaths || 0) + (res.deaths || 0);
      if (res.won) store.stats.wins = (store.stats.wins || 0) + 1;
      save.save(store);
      screen = 'loadout';
      music.setScene('menu');
      $('loadout').classList.add('is-on');
      showLoadout(store);
      setLoadoutTab('pvp');
      paintProfile();
      const rows = [
        ['ARENA', res.mapName || 'REDLINE CANYON'],
        ['MODE', res.mode === 'tdm' ? 'SQUADRON TDM' : (res.mode === 'kotc' ? 'KING OF CANYON' : 'FFA DOGFIGHT')],
        ['RESULT', res.won ? 'VICTORY (+250 BONUS)' : 'MATCH COMPLETE'],
        ['AIRFRAME', res.plane || 'KESTREL PX-01'],
        ['KILLS / DEATHS', res.kills + ' / ' + res.deaths],
        ['TOP PILOT', (res.standings && res.standings[0]) ? (res.standings[0].callsign + ' (' + res.standings[0].kills + 'K)') : '—']
      ];
      const title = document.querySelector('#summary h3');
      if (title) title.textContent = res.won ? 'PVP ARENA VICTORY!' : 'PVP MATCH COMPLETE';
      $('sumRows').innerHTML = rows.map(r => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
      $('sumPts').textContent = '+' + (res.pointsEarned || 0);
      const note = $('sumNote');
      if (note) note.textContent = 'PVP kills and match bonuses bank straight into your Hangar unlock points.';
      updateShareRow('sumShare', {
        url: canonicalGameUrl(),
        text: (res.won ? 'Just won a ' : 'Just flew a ') + 'GLITCHWING PVP Dogfight on ' + (res.mapName || 'REDLINE CANYON') + ' (' + res.kills + ' kills · ' + (res.plane || 'KESTREL PX-01') + ')! Challenge me in free browser P2P multiplayer:'
      });
      openModal('summary');
    }
  });

  const renderPvpUI = () => {
    const st = p2p.getState();
    const stBox = $('pvpStatus');
    const stTxt = $('pvpStatusTxt');
    const badge = $('pvpCodeBadge');
    if (stTxt) stTxt.textContent = st.message;
    if (badge) badge.textContent = st.roomCode || '—';
    if (stBox){
      stBox.classList.toggle('is-err', st.status === 'error');
      stBox.classList.toggle('is-live', st.status === 'hosting' || st.status === 'connected');
    }
    const isHost = st.role === 'host';
    const active = st.role === 'host' || st.role === 'client';
    const busy = st.status === 'connecting';
    if ($('btnPvpPublic')) $('btnPvpPublic').disabled = busy;
    if ($('btnPvpHost')) $('btnPvpHost').disabled = busy;
    if ($('btnPvpJoin')) $('btnPvpJoin').disabled = busy;
    if ($('btnPvpCopy')) $('btnPvpCopy').disabled = !st.roomCode;
    if ($('btnPvpLeave')) $('btnPvpLeave').disabled = !active && !busy;
    if ($('btnPvpLaunch')){
      $('btnPvpLaunch').disabled = !isHost;
      $('btnPvpLaunch').textContent = isHost
        ? ('LAUNCH PVP ARENA (' + st.roster.length + 'P) ▸')
        : (st.role === 'client' ? 'WAITING FOR HOST TO LAUNCH...' : 'HOST OR JOIN TO LAUNCH ▸');
    }
    document.querySelectorAll('[data-pvp-mode]').forEach(b => {
      b.classList.toggle('on', st.settings.mode === b.dataset.pvpMode);
      b.disabled = st.role === 'client';
    });
    document.querySelectorAll('[data-pvp-bots]').forEach(b => {
      b.classList.toggle('on', Number(b.dataset.pvpBots) === Number(st.settings.bots));
      b.disabled = st.role === 'client';
    });
    const curMap = getPvpMap(st.settings.map || 'canyon');
    document.querySelectorAll('[data-pvp-map]').forEach(b => {
      b.classList.toggle('on', curMap.id === b.dataset.pvpMap);
      b.disabled = st.role === 'client';
    });
    const mapDesc = $('pvpMapDesc');
    if (mapDesc) mapDesc.textContent = curMap.sizeLabel + ' · ' + curMap.desc;
    const rBox = $('pvpRoster');
    const roomUrl = st.roomCode ? (canonicalGameUrl() + '?pvp=' + st.roomCode) : canonicalGameUrl();
    const pvpShareTxt = st.roomCode
      ? ('Join my live GLITCHWING Jet Fighter PVP dogfight on ' + curMap.name + '! Room ' + st.roomCode + ' — free browser P2P multiplayer, no download:')
      : 'Play GLITCHWING Jet Fighter — free 3D retro jet combat & serverless 2–6P PVP esports arenas in your browser:';
    const pvpLbl = $('pvpShareLbl');
    if (pvpLbl) pvpLbl.textContent = st.roomCode ? ('INVITE ' + st.roomCode) : 'SHARE PVP';
    updateShareRow('pvpShare', { url: roomUrl, text: pvpShareTxt });
    if (rBox){
      if (!st.roster.length){
        rBox.innerHTML = '<div class="hof-empty">Host a private room to get a 4-letter invite code, or click QUICK PUBLIC ARENA to auto-match online pilots!</div>';
      } else {
        rBox.innerHTML = st.roster.map(p => {
          const isMe = p.id === st.myId;
          const ping = p.isHost ? 'HOST' : ((p.rtt || 0) ? (p.rtt + 'MS') : 'P2P');
          return '<div class="pvp-prow"><span class="pr-cs">' + p.callsign + (isMe ? ' (YOU)' : '') +
            '</span><span class="pr-pl">' + getPlane(p.plane).name.split(' ')[0] +
            '</span><span class="pr-tm ' + p.team + '">' + p.team.toUpperCase() +
            '</span><span class="pr-ping">' + ping + '</span></div>';
        }).join('');
      }
    }
  };

  p2p.on('status', renderPvpUI);
  p2p.on('roster', renderPvpUI);
  p2p.on('settings', renderPvpUI);
  p2p.on('start', (payload) => {
    launchPvpMatch(payload.settings);
  });

  const prof = () => ({ callsign: store.callsign || 'PILOT', plane: store.selectedPlane || 'kestrel' });
  const bBar = $('btnPvpBar');
  if (bBar) bBar.addEventListener('click', () => {
    audio.click();
    const st = p2p.getState();
    if (st.role === 'host') p2p.launchMatch();
    else setLoadoutTab('pvp');
  });
  const bPub = $('btnPvpPublic');
  if (bPub) bPub.addEventListener('click', () => { audio.click(); p2p.joinPublic(prof()).catch(() => {}); });
  const bHost = $('btnPvpHost');
  if (bHost) bHost.addEventListener('click', () => {
    audio.click();
    const code = randomRoomCode();
    if ($('inpPvpCode')) $('inpPvpCode').value = code;
    p2p.hostRoom(code, prof()).catch(() => {});
  });
  const bJoin = $('btnPvpJoin');
  if (bJoin) bJoin.addEventListener('click', () => {
    audio.click();
    const code = cleanRoomCode($('inpPvpCode') ? $('inpPvpCode').value : '');
    if (!code) return;
    p2p.joinRoom(code, prof()).catch(() => {});
  });
  const bCopy = $('btnPvpCopy');
  if (bCopy) bCopy.addEventListener('click', () => {
    const code = p2p.getState().roomCode;
    if (!code) return;
    const url = location.origin + location.pathname + '?pvp=' + code;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).catch(() => {});
    bCopy.textContent = 'COPIED!';
    setTimeout(() => { bCopy.textContent = 'COPY LINK'; }, 1600);
    audio.click();
  });
  const bLeave = $('btnPvpLeave');
  if (bLeave) bLeave.addEventListener('click', () => { audio.back(); p2p.leave(); });
  const bLaunch = $('btnPvpLaunch');
  if (bLaunch) bLaunch.addEventListener('click', () => { audio.click(); p2p.launchMatch(); });
  const bSolo = $('btnPvpSoloBots');
  if (bSolo) bSolo.addEventListener('click', () => {
    audio.click();
    const cur = p2p.getState().settings;
    launchPvpMatch({ mode: cur.mode || 'ffa', map: cur.map || 'canyon', bots: Math.max(2, cur.bots || 2), killLimit: 10, timeLimit: 300 });
  });

  document.querySelectorAll('[data-pvp-mode]').forEach(btn => {
    btn.addEventListener('click', () => { audio.click(); p2p.updateSettings({ mode: btn.dataset.pvpMode }); renderPvpUI(); });
  });
  document.querySelectorAll('[data-pvp-bots]').forEach(btn => {
    btn.addEventListener('click', () => { audio.click(); p2p.updateSettings({ bots: Number(btn.dataset.pvpBots) }); renderPvpUI(); });
  });
  document.querySelectorAll('[data-pvp-map]').forEach(btn => {
    btn.addEventListener('click', () => { audio.click(); p2p.updateSettings({ map: btn.dataset.pvpMap }); renderPvpUI(); });
  });
  renderPvpUI();
}

function launchPvpMatch(cfg){
  if (menu3d) menu3d.stop();
  hideLoadout();
  $('menu').classList.remove('is-on');
  $('loadout').classList.remove('is-on');
  $('flight').classList.remove('is-on');
  $('arcade').classList.remove('is-on');
  $('pvp').classList.add('is-on');
  screen = 'pvp';
  music.setScene('flight');
  pvpArena.start({
    settings: cfg,
    callsign: store.callsign || 'PILOT',
    plane: store.selectedPlane || 'kestrel',
    audio: store.settings
  });
}

/* ---------------------------------------------------------------- menu */
function bindMenu(){
  const b = function(id, fn){ const n = $(id); if (n) n.addEventListener('click', fn); };

  b('btnStart', toLoadout);
  b('btnMenuPvp', function(){ toLoadout(); setLoadoutTab('pvp'); });
  b('btnOptions', function(){ openModal('options'); });
  b('btnHow', function(){ openModal('howto'); });
  b('btnRadio', function(){
    audio.click();
    $('nowPlaying').classList.toggle('hide');
    const radio = window.HavenRadio;
    if (radio && !radio.playing()) radio.play();
  });
  b('btnSupport', function(){ window.open('https://www.paypal.com/paypalme/ExcavationPro','_blank','noopener'); });
  b('btnFull', function(){
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(function(){});
    else document.exitFullscreen();
  });
  b('btnGames', function(){ location.href = '/games/'; });

  document.querySelectorAll('.btn').forEach(function(n){
    n.addEventListener('mouseenter', audio.hover);
  });
}

/* ---------------------------------------------------------------- modals */
function openModal(id){
  audio.click();
  document.querySelectorAll('.modal.is-on').forEach(function(m){ m.classList.remove('is-on'); });
  const m = $(id); if (m) m.classList.add('is-on');
}
function closeModals(){
  const open = document.querySelector('.modal.is-on');
  if (open){ open.classList.remove('is-on'); audio.back(); }
}
function bindModals(){
  document.querySelectorAll('[data-close]').forEach(function(n){
    n.addEventListener('click', function(){ closeModals(); });
  });
  document.querySelectorAll('.modal').forEach(function(m){
    m.addEventListener('click', function(e){ if (e.target === m) closeModals(); });
  });
  $('btnResume').addEventListener('click', function(){ setPaused(false); });
  const btnPauseOptions = $('btnPauseOptions');
  if (btnPauseOptions) btnPauseOptions.addEventListener('click', function(){ openModal('options'); });
  $('btnQuit').addEventListener('click', function(){ leaveFlight(); });
  window.addEventListener('resize', sizeStage);
}

/* ---------------------------------------------------------------- touch controls */
function bindTouchControls(){
  window.addEventListener('touchstart', function(){ document.body.classList.add('is-touch'); }, { once: true, passive: true });

  // Arcade Strike virtual thumb stick
  const stick = $('arcStick'), knob = $('arcKnob');
  if (stick && knob){
    let pid = null;
    const setFrom = (cx, cy) => {
      const r = stick.getBoundingClientRect();
      const maxR = r.width * 0.42;
      let dx = cx - (r.left + r.width / 2);
      let dy = cy - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy);
      if (d > maxR){ dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      knob.style.transform = 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px)';
      if (arcade && arcade.setTouchMove) arcade.setTouchMove(dx / maxR, -dy / maxR);
    };
    const clear = () => {
      pid = null;
      knob.style.transform = '';
      if (arcade && arcade.setTouchMove) arcade.setTouchMove(0, 0);
    };
    stick.addEventListener('pointerdown', e => { pid = e.pointerId; stick.setPointerCapture(pid); setFrom(e.clientX, e.clientY); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === pid) setFrom(e.clientX, e.clientY); });
    stick.addEventListener('pointerup', e => { if (e.pointerId === pid) clear(); });
    stick.addEventListener('pointercancel', clear);
  }

  document.querySelectorAll('[data-arc-act]').forEach(btn => {
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (arcade && arcade.triggerAction) arcade.triggerAction(btn.dataset.arcAct);
    });
  });

  // Desert Sortie touch buttons
  const hold = (id, onDown, onUp) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); onDown(); });
    const up = () => { el.classList.remove('on'); onUp(); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  };
  hold('fltLeft',  () => setTouchInput({ turn: -1 }), () => setTouchInput({ turn: 0 }));
  hold('fltRight', () => setTouchInput({ turn:  1 }), () => setTouchInput({ turn: 0 }));
  hold('fltGun',   () => setTouchInput({ gun: true }), () => setTouchInput({ gun: false }));
  hold('fltBurn',  () => setTouchInput({ burn: true }), () => setTouchInput({ burn: false }));

  document.querySelectorAll('[data-flt-act]').forEach(btn => {
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      triggerTouch(btn.dataset.fltAct);
    });
  });

  // PVP Arena mobile touch controls
  hold('pvpLeft',  () => pvpArena && pvpArena.setTouchInput({ turn: -1 }), () => pvpArena && pvpArena.setTouchInput({ turn: 0 }));
  hold('pvpRight', () => pvpArena && pvpArena.setTouchInput({ turn:  1 }), () => pvpArena && pvpArena.setTouchInput({ turn: 0 }));
  hold('pvpGun',   () => pvpArena && pvpArena.setTouchInput({ gun: true }), () => pvpArena && pvpArena.setTouchInput({ gun: false }));
  hold('pvpBurn',  () => pvpArena && pvpArena.setTouchInput({ burn: true }), () => pvpArena && pvpArena.setTouchInput({ burn: false }));
  document.querySelectorAll('[data-pvp-act]').forEach(btn => {
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (pvpArena && pvpArena.triggerTouch) pvpArena.triggerTouch(btn.dataset.pvpAct);
    });
  });
}

/* ---------------------------------------------------------------- radio */
function bindRadio(){
  const np = $('nowPlaying');
  const btn = $('menuRadio');
  if (btn) btn.addEventListener('click', function(){
    const r = window.HavenRadio;
    if (!r) return;
    if (r.playing()) r.pause(); else r.play();
    r.paint();
    syncRadioLabel();
  });
  const nx = $('npNext'); if (nx) nx.addEventListener('click', function(){ const r = $('radioNext'); if (r) r.click(); });
  const mu = $('npMute'); if (mu) mu.addEventListener('click', function(){ const r = $('radioMute'); if (r) r.click(); });
  np.addEventListener('mouseenter', function(){ if (!np.classList.contains('hide')) {} });
}

function syncRadioLabel(){
  const r = window.HavenRadio;
  const on = !!(r && r.playing());
  $('radioState').textContent = on ? 'ON AIR' : 'RADIO';
  $('npBand').textContent = on ? 'ON AIR' : 'STANDBY';
}

function tickRadio(){
  setInterval(function(){
    const src = $('radioTitle');
    const dst = $('radioTitle2');
    if (src && dst) dst.textContent = src.textContent.replace(/^[▶❚]+\s*/, '');
    syncRadioLabel();
  }, 700);
}

function canonicalGameUrl(){
  if (location.hostname === 'excavationpro.ca' || location.hostname === 'www.excavationpro.ca'){
    return 'https://excavationpro.ca/games/glitchwing/';
  }
  return location.origin + location.pathname;
}

function updateShareRow(rowId, opts){
  const row = $(rowId);
  if (!row) return;
  const url = (opts && opts.url) || canonicalGameUrl();
  const text = (opts && opts.text) || 'Play GLITCHWING Jet Fighter — 3D retro jet combat, 64x64 KM Desert Sortie & serverless 2–6P PVP Dogfights in your browser!';
  const enc = encodeURIComponent;
  row.dataset.shareUrl = url;
  row.dataset.shareText = text;
  const setHref = (k, href) => { const a = row.querySelector('[data-share="' + k + '"]'); if (a) a.href = href; };
  setHref('x',  'https://x.com/intent/post?text=' + enc(text) + '&url=' + enc(url) + '&hashtags=Glitchwing,ExcavationPro,BrowserGames');
  setHref('fb', 'https://www.facebook.com/sharer/sharer.php?u=' + enc(url));
  setHref('rd', 'https://www.reddit.com/submit?url=' + enc(url) + '&title=' + enc(text));
  setHref('wa', 'https://api.whatsapp.com/send?text=' + enc(text + ' ' + url));
  setHref('tg', 'https://t.me/share/url?url=' + enc(url) + '&text=' + enc(text));
}

function bindShareBars(){
  const defaultOpts = {
    url: canonicalGameUrl(),
    text: 'Play GLITCHWING Jet Fighter — free 3D retro jet combat, 64x64 KM Desert Sortie & serverless 2–6P PVP Dogfights in your browser!'
  };
  for (const id of ['menuShare', 'pvpShare', 'sumShare']){
    const row = $(id);
    if (!row) continue;
    updateShareRow(id, defaultOpts);
    const copyBtn = row.querySelector('[data-share="copy"]');
    if (copyBtn){
      const origTxt = copyBtn.textContent;
      copyBtn.addEventListener('click', () => {
        const u = row.dataset.shareUrl || canonicalGameUrl();
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).catch(() => {});
        copyBtn.textContent = 'COPIED!';
        setTimeout(() => { copyBtn.textContent = origTxt; }, 1600);
        audio.click();
      });
    }
    const natBtn = row.querySelector('[data-share="native"]');
    if (natBtn && typeof navigator.share === 'function'){
      natBtn.hidden = false;
      natBtn.addEventListener('click', () => {
        navigator.share({
          title: 'GLITCHWING Jet Fighter',
          text: row.dataset.shareText || defaultOpts.text,
          url: row.dataset.shareUrl || defaultOpts.url
        }).catch(() => {});
      });
    }
  }
}

boot();