import { createBackdrop } from './backdrop.js?v=20261208b';
import { createMenuScene } from './menuscene.js?v=20261210a';
import { drawWordmark, glitchWordmark } from './wordmark.js?v=20261208b';
import * as save from './save.js?v=20261208b';
import { UPGRADES, TIER_MAX, tierLabel, recordArcadeScore, recordDesertScore, resetDesertCampaign } from './save.js?v=20261208b';
import { getPlane } from './planes.js?v=20261210b';
import { sfx } from './sfx.js?v=20261208b';
import { createArcade } from './arcade.js?v=20261210f';
import * as audio from './audio.js?v=20261208b';
import { music } from './music.js?v=20261208b';
import { showLoadout, hideLoadout, bindLoadout, setLoadoutTab } from './loadout.js?v=20261210b';
import { initOptions, applySettings, voiceState } from './options.js?v=20261215a';
import {
  startFlight, stopFlight, flightState, setPaused, setTouchInput, triggerTouch, teleport,
  wingCheck, freeze, setZoom, land, airState, spawnJet, setLoadout, setRunEndHandler,
  setProgressHandler, saveProgressNow, resetCampaignState, clearTown, killPlayer, hurtPlayer,
  listBuildings, listTowns, listConvoys, listBosses, listSams, getContract, spawnContractNow,
  toggleTheaterMap, setWaypoint, dropClusterBomb, triggerFlares, redeployBase
} from './flight.js?v=20261212a';
import { createP2PClient, randomRoomCode, cleanRoomCode } from './net_p2p.js?v=20261208b';
import { createPvpArena } from './pvp.js?v=20261212a';
import { getPvpMap } from './pvp_maps.js?v=20261210a';
import { buildTrophyCard, shareTrophyCard, copyTrophyImage, downloadTrophyCard } from './trophy_card.js?v=20261210b';
import { esc, safeTeam } from './escape.js?v=20261208b';
import { createLeague } from './tactics_league.js?v=20261212a';
import { fx } from './fx.js?v=20261208b';
import { preloadAircraftModels, loadedAircraftCount } from './aircraft_assets.js?v=20261208b';

// Begin non-blocking preload of all 7 sculpted pixel-art aircraft GLBs immediately at boot!
preloadAircraftModels();

const $ = (id) => document.getElementById(id);

let store = save.load();
let screen = 'menu';
let menu3d = null;
let arcade = null;
let optApi = null;
let p2p = null;
let pvpArena = null;
let tacticsEngine = null;
let tacticsOpen = false;
let lastTrophyCard = null;
let pvpChatRoom = '';
let pvpChatHistory = [];
let appendPvpChatFn = null;

function setSummaryTrophy(cardData){
  try {
    lastTrophyCard = buildTrophyCard(Object.assign({ callsign: store.callsign || 'PILOT' }, cardData || {}));
    const img = $('sumCardImg');
    if (img) img.src = lastTrophyCard.dataUrl;
    const msg = $('sumCardMsg');
    if (msg) msg.textContent = '';
  } catch (err) {
    console.error('[trophy]', err);
    lastTrophyCard = null;
  }
}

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
  const planeName = (res && res.plane) || getPlane(store.selectedPlane).name;
  const bragLine = tierUnlockedNow
    ? ('UNLOCKED STAGE LEVEL ' + String(tierUnlockedNow).padStart(2, '0') + ' · ' + score.toLocaleString() + ' SCORE')
    : (won
      ? ('CLEARED ALL 10 FLAGSHIPS · LVL ' + String(tier).padStart(2, '0') + ' ' + tierLabel(tier))
      : ('REACHED STAGE ' + (res.level || 1) + '/10 · X' + Math.max(1, res.maxCombo || 1) + ' MAX COMBO'));
  const arcMedals = [];
  if (won) arcMedals.push('FLEET BREAKER');
  if (tierUnlockedNow) arcMedals.push('TIER LVL ' + tierUnlockedNow);
  if ((res.bosses || 0) > 0) arcMedals.push(res.bosses + ' BOSS DOWN');
  if ((res.maxCombo || 0) >= 15) arcMedals.push('X' + res.maxCombo + ' COMBO');
  setSummaryTrophy({
    planeId: store.selectedPlane || 'kestrel',
    modeBadge: (res && res.coop ? '2P CO-OP SEA ASSAULT · LVL ' : 'ARCADE STRIKE · LVL ') + String(tier).padStart(2, '0'),
    headline: tierUnlockedNow ? ('LEVEL ' + String(tierUnlockedNow).padStart(2, '0') + ' UNLOCKED!') : (won ? (res && res.coop ? 'CO-OP FLEET VICTORY' : 'SEA ASSAULT VICTORY') : (res && res.coop ? '2P CO-OP SORTIE LOG' : 'ARCADE SORTIE RECORD')),
    won: !!won || !!tierUnlockedNow,
    bragLine: (res && res.coop && res.wingmanName) ? ('SQUADRON WITH ' + res.wingmanName + ' · ' + bragLine) : bragLine,
    points: pts,
    medals: (res && res.coop ? ['2P CO-OP'] : []).concat(arcMedals).slice(0, 4),
    stats: [
      { label: 'FINAL SCORE', value: score.toLocaleString(), col: '#FFD666' },
      { label: 'STAGE / WAVE', value: 'STG ' + (res.level || 1) + '/10 · W' + (res.bestWave || 0), col: '#63E0FF' },
      { label: 'HOSTILES / COMBO', value: (res.kills || 0) + ' KILLS · X' + Math.max(1, res.maxCombo || 1), col: '#7FD08B' },
      { label: 'POINTS BANKED', value: '+' + pts, col: '#FFB347' }
    ]
  });
  updateShareRow('sumShare', {
    url: canonicalGameUrl(),
    text: 'Just scored ' + score.toLocaleString() + ' in GLITCHWING Sea Assault (LVL ' + tier + ' · Stage ' + (res.level || 1) + '/10 · ' + planeName + ')! Play free in browser:'
  });
  openModal('summary');
}

function launchArcade(coopPayload){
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
    const isCoop = !!(coopPayload && coopPayload.coop && p2p);
    const st = isCoop ? p2p.getState() : null;
    const wing = isCoop && st ? (st.roster || []).find(r => r.id !== st.myId) : null;
    arcade.start({
      planeId: store.selectedPlane || 'kestrel',
      upgrades: store.upgrades || {},
      startLevel: isCoop ? Math.max(0, Math.min(9, coopPayload.startLevel || 0)) : Math.max(0, (store.selectedStage || 1) - 1),
      tier: isCoop ? Math.max(1, Math.min(TIER_MAX, coopPayload.tier || 1)) : Math.max(1, Math.min(TIER_MAX, store.selectedTier || 1)),
      coop: isCoop ? {
        p2p,
        isHost: st.role === 'host',
        myId: st.myId,
        myCallsign: store.callsign || 'PILOT',
        wingman: wing || null
      } : null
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

  // Auto-open PVP or 2P Co-Op lobby & join if launched with ?pvp=CODE or ?coop=CODE invite link
  const params = new URLSearchParams(location.search);
  const urlCode = cleanRoomCode(params.get('pvp') || '');
  const coopCode = cleanRoomCode(params.get('coop') || '');
  const tacticsCode = cleanRoomCode(params.get('tactics') || '');
  if (urlCode){
    setTimeout(() => {
      toLoadout();
      setLoadoutTab('pvp');
      const inp = $('inpPvpCode');
      if (inp) inp.value = urlCode;
      if (p2p) p2p.joinRoom(urlCode, { callsign: store.callsign || 'PILOT', plane: store.selectedPlane || 'kestrel' }).catch(() => {});
    }, 350);
  } else if (tacticsCode){
    setTimeout(function(){
      openTactics();
      const inp = $('inpTacCode');
      if (inp) inp.value = tacticsCode;
      if (p2p) p2p.joinRoom(tacticsCode, { callsign: store.callsign || 'PILOT', plane: store.selectedPlane || 'kestrel' }).catch(function(){});
    }, 400);
  } else if (coopCode){
    setTimeout(() => {
      toLoadout();
      setLoadoutTab('arcade');
      const inp = $('inpCoopCode');
      if (inp) inp.value = coopCode;
      if (p2p) p2p.joinRoom(coopCode, { callsign: store.callsign || 'PILOT', plane: store.selectedPlane || 'kestrel' }).catch(() => {});
    }, 350);
  }

  window.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && screen === 'tactics' && !(tacticsEngine && tacticsEngine.isRunning())){
      e.stopImmediatePropagation();
      closeTactics();
      return;
    }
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

  // QA surface — only with ?debug=1. A shipped build must not expose state control.
  const DEBUG = new URLSearchParams(location.search).has('debug');
  if (DEBUG) window.__gw = {
    screen: function(){ return screen; },
    aircraftModels: function(){ return loadedAircraftCount(); },
    fx: function(){ return { flash: fx.flash }; },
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
    tactics: function(){ return tacticsEngine ? tacticsEngine.getState() : null; },
    tacticsEngine: function(){ return tacticsEngine; },
    tacticsOpen: function(){ openTactics(); },
    tacticsPractice: function(){ startTacticsMatch({ mode: 'ai' }); },
    audioState: function(){ return voiceState(); },
    league: function(){ return league ? { champion: league.champion(), rounds: league.rounds.map(r => ({ round: r.round, matches: r.matches.length })), pending: league.pending() } : null; },
    leagueOpen: function(){ leagueOpen(); },
    leaguePost: function(name, ach){ return leaguePostWin(name, ach); },
    leagueSimUntilEnd: function(){
      if (!league) return null;
      let guard = 0;
      while (league.champion() === null && guard++ < 40){ const m = league.currentMatch(); if (!m) break; league.simulateMatch(m.id); }
      leagueRender(); leagueShowChampion();
      return league.champion();
    },
    pvpChat: () => ({ room: pvpChatRoom, count: pvpChatHistory.length, messages: pvpChatHistory.slice(), push: (m) => appendPvpChatFn && appendPvpChatFn(m) }),
    arcade: () => arcade,
    trophy: () => lastTrophyCard,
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
  const dMedals = [];
  if (s.completed) dMedals.push('THEATER EXTRACTED');
  if ((s.bunkersDone || 0) > 0) dMedals.push(s.bunkersDone + '/3 BUNKERS');
  if ((s.bossKills || 0) > 0) dMedals.push(s.bossKills + ' BOSS SLAIN');
  if ((s.convoysKilled || 0) > 0) dMedals.push(s.convoysKilled + ' CONVOYS');
  setSummaryTrophy({
    planeId: store.selectedPlane || 'kestrel',
    modeBadge: 'DESERT SORTIE · CAMP #' + (s.campaign || 1),
    headline: s.failed ? 'BLACK-BOX SALVAGE' : (s.completed ? 'THEATER EXTRACTED' : 'DESERT SORTIE LOG'),
    won: !!s.completed,
    bragLine: (s.townsDone || 0) + '/18 ZONES LIBERATED · ' + (s.bunkersDone || 0) + '/3 BUNKERS CRUSHED',
    points: s.points,
    medals: dMedals,
    stats: [
      { label: 'ZONES CLEARED', value: (s.townsDone || 0) + ' / ' + (s.townsTotal || 18), col: '#7FD08B' },
      { label: 'BUNKERS / BOSSES', value: (s.bunkersDone || 0) + '/3 · ' + (s.bossKills || 0) + ' BOSS', col: '#FFB347' },
      { label: 'STRUCTS / AIR', value: (s.structs || 0) + ' / ' + (s.kills || 0), col: '#63E0FF' },
      { label: 'POINTS BANKED', value: '+' + s.points, col: '#FFD666' }
    ]
  });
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

let tacLobbyBound = false;
let tacRivalFinal = null;
let tacLastCfg = null;
let tacLastResult = null;
let tacVsTimer = 0;
let tacEndless = false;
let tacLiveTimer = 0;
let tacSession = { matches: 0, wins: 0, losses: 0 };

const TAC_MAP_NAMES = { carrier: 'CARRIER CVN-79', desert_fob: 'IRON SAND FOB', arctic_base: 'FROSTLINE CITADEL' };
const TAC_MAP_ORDER = ['carrier', 'desert_fob', 'storm', 'arctic_base', 'arctic_large'];
function pickTacticsMap(){ return TAC_MAP_ORDER[Math.floor(Math.random() * TAC_MAP_ORDER.length)]; }

function tacticsProfile(){
  return { callsign: store.callsign || 'PILOT', plane: store.selectedPlane || 'kestrel' };
}

function openTactics(){
  if (tacticsOpen) return;
  audio.launch();
  if (menu3d) menu3d.stop();
  hideLoadout();
  $('menu').classList.remove('is-on');
  $('loadout').classList.remove('is-on');
  $('tactics').classList.add('is-on');
  $('scrim').style.opacity = '0.92';
  $('nowPlaying').classList.add('hide');
  screen = 'tactics';
  tacticsOpen = true;
  music.setScene('menu');
  const over = $('tacOver');
  if (over) over.classList.remove('is-on');
  bindTacticsLobby();
  startTacticsMonitor();
  showTacticsLobby(true);
  renderTacticsLobby();
}

function closeTactics(){
  tacticsOpen = false;
  stopTacticsMonitor();
  tacEndless = false;
  const eb = $('btnTacAutoEndless'); if (eb) eb.classList.remove('on');
  if (tacVsTimer){ clearTimeout(tacVsTimer); tacVsTimer = 0; }
  const vs = $('tacVs'); if (vs) vs.classList.remove('is-on');
  showTacticsLobby(false);
  if (tacticsEngine) tacticsEngine.stop();
  if (p2p && p2p.getState().roomCode) p2p.leave();
  const sec = $('tactics');
  if (sec) sec.classList.remove('is-on');
  const over = $('tacOver');
  if (over) over.classList.remove('is-on');
  if (screen !== 'tactics') return;
  screen = 'menu';
  if (menu3d) menu3d.start();
  $('menu').classList.add('is-on');
  $('scrim').style.opacity = '';
  music.setScene('menu');
  paintProfile();
}

function showTacticsLobby(on){
  const el = $('tacLobby');
  if (el) el.classList.toggle('is-on', on !== false);
}

function renderTacticsLobby(){
  if (!tacticsOpen) return;
  const st = p2p ? p2p.getState() : null;
  const room = st && st.roomCode ? st : null;
  const codeEl = $('tacRoomCode');
  if (codeEl) codeEl.textContent = room ? room.roomCode : '—';
  const copy = $('btnTacCopy');
  if (copy) copy.disabled = !room;
  const launch = $('btnTacLaunch');
  const leave = $('btnTacLeave');
  const host = !!(room && st.role === 'host');
  if (launch){
    const ready = host && (st.roster || []).length >= 2;
    launch.disabled = !ready;
    launch.textContent = !room
      ? 'LAUNCH MATCH'
      : (!host ? 'WAITING FOR HOST...' : ((st.roster || []).length < 2 ? 'WAITING FOR RIVAL...' : 'LAUNCH MATCH ▸'));
  }
  if (leave) leave.disabled = !room;
  const rosterEl = $('tacRoster');
  if (rosterEl){
    const list = room ? (st.roster || []) : [];
    rosterEl.innerHTML = list.map(function(p){
      const me = room ? p.id === st.myId : true;
      const tags = (me ? 'YOU' : 'RIVAL') + (p.isHost ? ' · HOST' : '');
      return '<div class="tac-roster-row ' + (me ? 'me' : 'rival') + '">' +
        '<b>' + esc(String(p.callsign || 'PILOT').toUpperCase()) + '</b><i>' + esc(tags) + '</i></div>';
    }).join('');
  }
  const status = $('tacRoomStatus');
  if (status){
    let txt = 'SELECT A MODE — PRACTICE, HOST A ROOM, OR JOIN WITH A CODE';
    let cls = '';
    if (room){
      txt = st.message || ('ROOM ' + st.roomCode + ' · ' + String(st.status || '').toUpperCase());
      cls = st.status === 'error' ? 'err' : ((st.roster || []).length > 1 ? 'ok' : '');
    } else if (st && st.status === 'error'){
      txt = st.message;
      cls = 'err';
    }
    status.textContent = String(txt).toUpperCase();
    status.className = 'tac-roomstatus ' + cls;
  }
}

function bindTacticsLobby(){
  const stanceBtns = document.querySelectorAll('#tacStances .stance-btn');
  if (stanceBtns.length){
    const applyStance = function(val){
      window.__tacStance = val;
      stanceBtns.forEach(function(x){ x.classList.toggle('is-on', x.dataset.stance === val); });
    };
    applyStance(window.__tacStance || 'balanced');
    stanceBtns.forEach(function(b){
      b.addEventListener('click', function(){ audio.click(); applyStance(b.dataset.stance || 'balanced'); });
    });
  }
  const hexToggle = $('optHexGrid');
  if (hexToggle){
    hexToggle.checked = localStorage.getItem('gwHexGrid') === '1';
    hexToggle.addEventListener('change', function(){
      localStorage.setItem('gwHexGrid', hexToggle.checked ? '1' : '0');
      if (tacticsEngine) tacticsEngine.setHexGridVisible(hexToggle.checked);
    });
  }
  if (tacLobbyBound) return;
  tacLobbyBound = true;
  const on = function(id, fn){ const el = $(id); if (el) el.addEventListener('click', fn); };
  on('btnTacPractice', function(){ audio.click(); startTacticsMatch({ mode: 'ai' }); });
  on('btnTacLeague', function(){ audio.click(); leagueOpen(); });
  on('lgClose', function(){ audio.click(); leagueClose(); });
  on('lgPlay', function(){ audio.click(); leaguePlay(); });
  on('lgSim', function(){ audio.click(); if (league){ pendingLeagueMatch = null; leagueAdvance(); } });
  on('btnTacPublic', function(){
    audio.click();
    if (!p2p) return;
    p2p.updateSettings({ tactics: true });
    p2p.joinPublic(tacticsProfile()).catch(function(){});
  });
  on('btnTacHost', function(){
    audio.click();
    const code = randomRoomCode();
    const inp = $('inpTacCode');
    if (inp) inp.value = code;
    if (!p2p) return;
    p2p.updateSettings({ tactics: true });
    p2p.hostRoom(code, tacticsProfile()).catch(function(){});
  });
  on('btnTacJoin', function(){
    audio.click();
    const inp = $('inpTacCode');
    const code = cleanRoomCode(inp ? inp.value : '');
    if (!code || !p2p) return;
    p2p.joinRoom(code, tacticsProfile()).catch(function(){});
  });
  on('btnTacLaunch', function(){
    audio.click();
    if (!p2p) return;
    p2p.updateSettings({ tactics: true });
    p2p.launchMatch();
  });
  on('btnTacLeave', function(){
    audio.back();
    if (p2p) p2p.leave();
    renderTacticsLobby();
  });
  on('btnTacLobbyBack', function(){ audio.back(); closeTactics(); });
  on('btnTacAuto', function(){ audio.click(); toggleTacticsAuto(); });
  on('btnTacAutoEndless', function(){ audio.click(); toggleTacticsEndless(); });
  on('btnTacCopy', function(){
    const st = p2p ? p2p.getState() : null;
    if (!st || !st.roomCode) return;
    const url = canonicalGameUrl() + '?tactics=' + st.roomCode;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).catch(function(){});
    const b = $('btnTacCopy');
    if (b){ b.textContent = 'COPIED!'; setTimeout(function(){ b.textContent = 'COPY LINK'; }, 1600); }
    audio.click();
  });
}


/* ---------------------------------------------------------------- LEAGUE MODE */
let league = null, leagueEl = null, leaguePlayBtn = null, leagueNote = null, leagueBracket = null;
let pendingLeagueMatch = null, leagueHumanPlayed = false;
function leagueHumanName(){ return String((store && store.callsign) || 'PILOT').toUpperCase().slice(0, 20); }
function leagueOpen(){
  const roster = (p2p && p2p.getState() && p2p.getState().roomCode) ? (p2p.getState().roster || []) : [];
  const humans = roster.length ? roster.map(r => ({ name: String(r.callsign || 'PILOT').toUpperCase().slice(0, 20), human: true })) : [{ name: leagueHumanName(), human: true }];
  try { showTacticsLobby(false); } catch (_) {}
  // inside a room every peer must build the identical bracket, so seed from the room code
  const roomCode = (p2p && p2p.getState && p2p.getState().roomCode) || '';
  let seed = Date.now();
  if (roomCode){ seed = 0; for (let i = 0; i < roomCode.length; i++){ seed = (seed * 31 + roomCode.charCodeAt(i)) >>> 0; } seed = seed || 1; }
  league = createLeague({ size: 8, seed, players: humans });
  leagueHumanPlayed = false;
  pendingLeagueMatch = null;
  leagueEl = $('tacLeague'); leagueBracket = $('lgBracket'); leaguePlayBtn = $('lgPlay'); leagueNote = $('lgNote');
  $('lgSub').textContent = '8-FIGHTER BRACKET · ' + humans.length + ' PLAYER' + (humans.length > 1 ? 'S' : '') + ' + AI';
  leagueEl.classList.add('is-on'); leagueRender(); leagueAdvance();
}
function leagueClose(){ if (leagueEl) leagueEl.classList.remove('is-on'); }
function leagueRender(){
  if (!league || !leagueBracket) return;
  const me = leagueHumanName();
  const names = { 1: 'QUARTERFINALS', 2: 'SEMIFINALS', 3: 'FINAL' };
  leagueBracket.innerHTML = league.rounds.map(function(r){
    const cur = league.currentMatch();
    const ms = r.matches.map(function(m){
      const now = cur && cur.id === m.id ? ' now' : '';
      function line(p){
        if (!p) return '<div class="lg-p">—</div>';
        const isMe = p.human || p.name === me;
        const won = m.winner === p.name;
        const lost = m.winner && m.winner !== p.name;
        return '<div class="lg-p' + (won ? ' win' : '') + (lost ? ' lose' : '') + (isMe ? ' human' : '') + '"><span>' + esc(p.name) + '</span><span>' + (won ? '✓' : '') + '</span></div>';
      }
      return '<div class="lg-m' + now + '">' + line(m.a) + line(m.b) + '</div>';
    }).join('');
    return '<div class="lg-round"><h4>' + (names[r.round] || ('ROUND ' + r.round)) + '</h4>' + ms + '</div>';
  }).join('');
}
function leagueAdvance(){
  if (!league) return;
  const m = league.currentMatch();
  if (!m){ leagueShowChampion(); return; }
  const me = leagueHumanName();
  const involvesMe = (m.a && (m.a.human || m.a.name === me)) || (m.b && (m.b.human || m.b.name === me));
  if (involvesMe){
    pendingLeagueMatch = m.id;
    const other = (m.a && (m.a.human || m.a.name === me)) ? m.b : m.a;
    const h2h = !!(other && other.human);
    const st = (p2p && p2p.getState) ? p2p.getState() : null;
    const inRoom = !!(st && st.roomCode);
    if (h2h && inRoom){
      if (st.role === 'host'){
        if (leaguePlayBtn){ leaguePlayBtn.style.display = ''; leaguePlayBtn.textContent = 'HOST PVP DUEL'; }
        if (leagueNote) leagueNote.textContent = 'PLAYER VS PLAYER DUEL: ' + m.a.name + ' vs ' + m.b.name + ' — launch when the room is ready';
      } else {
        if (leaguePlayBtn) leaguePlayBtn.style.display = 'none';
        if (leagueNote) leagueNote.textContent = 'WAITING FOR HOST TO LAUNCH THE PVP DUEL: ' + m.a.name + ' vs ' + m.b.name;
      }
      leagueRender(); return;
    }
    if (leaguePlayBtn){ leaguePlayBtn.style.display = ''; leaguePlayBtn.textContent = 'PLAY YOUR MATCH'; }
    if (leagueNote) leagueNote.textContent = 'YOUR MATCH: ' + m.a.name + ' vs ' + m.b.name;
    leagueRender(); return;
  }
  if (leaguePlayBtn) leaguePlayBtn.style.display = 'none';
  if (leagueNote) leagueNote.textContent = 'AI MATCHES RESOLVING…';
  league.simulateMatch(m.id); leagueRender(); setTimeout(leagueAdvance, 420);
}
function leaguePlay(){
  if (!league || !pendingLeagueMatch) return;
  const m = league.rounds.flatMap(r => r.matches).find(x => x.id === pendingLeagueMatch);
  if (!m) return;
  const me = leagueHumanName();
  const opp = (m.a && (m.a.human || m.a.name === me)) ? m.b : m.a;
  const st = (p2p && p2p.getState) ? p2p.getState() : null;
  leagueHumanPlayed = true;
  if (opp && opp.human && st && st.roomCode){
    // true player-vs-player duel for this bracket tie; every peer already knows the tie id
    if (st.role !== 'host') return;
    try { p2p.updateSettings({ tactics: true, pvp: true, mode: 'pvp', map: 'carrier' }); } catch (_) {}
    if (leagueEl) leagueEl.classList.remove('is-on');
    try { p2p.launchMatch(); } catch (_) {}
    return;
  }
  leagueEl.classList.remove('is-on');
  startTacticsMatch({ mode: 'ai', aiDiff: 'veteran', map: pickTacticsMap(), leagueOpp: opp ? opp.name : 'AI' });
}
function leagueResolveHuman(won){
  if (!league || !pendingLeagueMatch) return;
  const m = league.rounds.flatMap(r => r.matches).find(x => x.id === pendingLeagueMatch);
  if (!m) return;
  const me = leagueHumanName();
  const opp = (m.a && (m.a.human || m.a.name === me)) ? m.b : m.a;
  league.resolveMatch(m.id, won ? me : (opp ? opp.name : me));
  pendingLeagueMatch = null;
  if (leagueEl) leagueEl.classList.add('is-on');
  leagueRender(); leagueAdvance();
}

/* ------------------------------------------------------- LEAGUE HALL / API
   Set LEAGUE_API to the deployed worker URL to enable the public hall.
   Until then results are kept locally so the hub card still fills. */
const LEAGUE_API = 'https://lygo-league.lygo-studio-delta9.workers.dev';   // e.g. 'https://lygo-league.<account>.workers.dev'
function leagueLocalSave(entry){
  try {
    const k = 'gwLeagueTop';
    const list = JSON.parse(localStorage.getItem(k) || '[]');
    list.unshift(entry);
    localStorage.setItem(k, JSON.stringify(list.slice(0, 10)));
  } catch (_) {}
}
async function leaguePostWin(name, achievement){
  const entry = { name: String(name || 'PILOT').slice(0, 24), achievement: String(achievement || '').slice(0, 80), ts: Date.now() };
  leagueLocalSave(entry);
  if (!LEAGUE_API) return { ok: true, local: true };
  try {
    const r = await fetch(LEAGUE_API + '/league/win', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry)
    });
    return await r.json();
  } catch (_) { return { ok: false, local: true }; }
}

function leagueShowChampion(){
  const me = leagueHumanName();
  const champ = league.champion();
  const st = league.cardStats(champ);
  const wonIt = champ === me;
  if (leaguePlayBtn) leaguePlayBtn.style.display = 'none';
  if (leagueNote) leagueNote.textContent = wonIt ? 'YOU ARE THE LEAGUE CHAMPION' : (champ + ' WINS THE LEAGUE');
  try {
    // public Hall only records real championships won by a human who played the bracket
    if (wonIt && leagueHumanPlayed){
      const mine = league.cardStats(me);
      leaguePostWin(me, 'LEAGUE CHAMPION · ' + mine.wins + '-' + mine.losses);
    }
  } catch (_) {}
  const img = leagueChampionCard(champ, st, wonIt);
  const box = $('lgChamp');
  if (box){
    box.innerHTML = '<img alt="League champion card" src="' + img + '" /><div class="lg-share">' +
      '<a class="tac-mini" target="_blank" rel="noopener" href="https://x.com/intent/post?text=' + encodeURIComponent((wonIt ? 'I WON the Glitchwing League! ' : ('League champion: ' + champ + ' — ')) + 'Climb the bracket: ') + '&url=' + encodeURIComponent('https://excavationpro.ca/games/glitchwing/') + '">SHARE X</a>' +
      '<a class="tac-mini" target="_blank" rel="noopener" href="https://bsky.app/intent/compose?text=' + encodeURIComponent((wonIt ? 'League CHAMPION in Glitchwing Tactics. ' : ('League champion ' + champ + '. ')) + 'https://excavationpro.ca/games/glitchwing/') + '">SHARE BLUESKY</a></div>';
  }
}
function leagueChampionCard(champ, st, wonIt){
  const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 630;
  const g = cv.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 630); grd.addColorStop(0, '#0D1A28'); grd.addColorStop(1, '#050A10');
  g.fillStyle = grd; g.fillRect(0, 0, 1200, 630);
  g.strokeStyle = '#FFD048'; g.lineWidth = 6; g.strokeRect(18, 18, 1164, 594);
  g.fillStyle = '#FFD048'; g.font = 'bold 30px monospace'; g.fillText('GLITCHWING TACTICS', 60, 92);
  g.fillStyle = '#8FA6BA'; g.font = '20px monospace'; g.fillText('LEAGUE CHAMPION', 60, 130);
  g.fillStyle = '#E8EEF4'; g.font = 'bold 88px monospace'; g.fillText(String(champ).slice(0, 16), 60, 250);
  g.fillStyle = wonIt ? '#8CF0A8' : '#63E0FF'; g.font = 'bold 34px monospace'; g.fillText(wonIt ? 'YOU WON THE LEAGUE' : 'CHAMPION', 60, 312);
  g.fillStyle = '#B9CBDC'; g.font = '26px monospace'; g.fillText('WINS ' + st.wins + '   LOSSES ' + st.losses + '   ·   8-FIGHTER BRACKET', 60, 380);
  g.fillStyle = '#6E88A0'; g.font = '20px monospace'; g.fillText('excavationpro.ca/games/glitchwing/', 60, 560);
  return cv.toDataURL('image/png');
}

function startTacticsMatch(cfg){
  // one intro cue only: stop the menu intro music so the announcer isn't layered on top of it
  try { if (window.music && window.music.stop) window.music.stop(); } catch (_) {}
  try { if (typeof music !== 'undefined' && music && music.stop) music.stop(); } catch (_) {}
  const c = Object.assign({ mode: 'ai', aiDiff: 'veteran', map: pickTacticsMap(), stance: (typeof window !== 'undefined' && window.__tacStance) || 'balanced' }, cfg || {});
  if (!c.map || c.map === 'random') c.map = pickTacticsMap();
  tacLastCfg = c;
  tacRivalFinal = null;
  showTacticsLobby(false);
  const over = $('tacOver');
  if (over) over.classList.remove('is-on');
  const boot = function(){
    if (!tacticsEngine) return;
    tacticsEngine.start(Object.assign({ callsign: (store.callsign || 'PILOT'), audio: (store && store.settings) || null }, c));
    if (c.auto) tacticsEngine.setAuto(true);
  };
  const runVs = function(){ showTacticsVs(c, boot); };
  if (tacticsEngine){ runVs(); return; }
  import('./tactics.js?v=20261210b').then(function(mod){
    tacticsEngine = mod.createTacticsEngine(p2p, {
      onExit: function(){ closeTactics(); },
      onMatchEnd: function(res){ onTacticsEnd(res); }
    });
    runVs();
  }).catch(function(err){
    console.error('[tactics] boot failed', err);
    closeTactics();
  });
}

function showTacticsVs(cfg, then){
  const st = p2p ? p2p.getState() : null;
  let rival = 'AI ' + String(cfg.aiDiff || 'veteran').toUpperCase();
  if (cfg.mode === 'pvp' && st){
    const peer = (st.roster || []).find(function(r){ return r.id !== st.myId; });
    rival = peer ? peer.callsign : 'RIVAL COMMANDER';
  }
  const versus = $('tacVs');
  const youEl = $('tacVsYou');
  const rivalEl = $('tacVsRival');
  const subEl = $('tacVsSub');
  const num = $('tacVsCount');
  if (youEl) youEl.textContent = String(store.callsign || 'PILOT').toUpperCase();
  const youTag = $('tacVsYouTag');
  const rivalTag = $('tacVsRivalTag');
  if (youTag) youTag.textContent = 'HULL 100 · YOU';
  if (rivalTag) rivalTag.textContent = 'HULL 100 · ' + (cfg.mode === 'pvp' ? 'RIVAL' : 'AI');
  if (rivalEl) rivalEl.textContent = String(rival).toUpperCase();
  if (subEl) subEl.textContent = 'STAGE 1-1 · ' + (TAC_MAP_NAMES[cfg.map] || 'CARRIER CVN-79');
  if (!versus || !num){ then(); return; }
  versus.classList.add('is-on');
  if (tacVsTimer){ clearTimeout(tacVsTimer); tacVsTimer = 0; }
  let n = 3;
  const tick = function(){
    if (!tacticsOpen){ versus.classList.remove('is-on'); then(); return; }
    if (n > 0){
      num.textContent = String(n);
      num.classList.remove('go');
      audio.click();
      n--;
      tacVsTimer = setTimeout(tick, 650);
    } else {
      num.textContent = 'MATCH START';
      num.classList.add('go');
      audio.launch();
      tacVsTimer = setTimeout(function(){ versus.classList.remove('is-on'); then(); }, 700);
    }
  };
  tick();
}

function onTacticsEnd(res){
  if (league && pendingLeagueMatch){ leagueResolveHuman(!!res.won); }
  tacLastResult = res;
  tacSession.matches++;
  if (res.won) tacSession.wins++; else tacSession.losses++;
  if (tacEndless && res.mode === 'ai'){
    setTimeout(function(){ if (tacticsOpen && tacEndless) startTacticsMatch({ mode: 'ai' }); }, 1900);
  }
  const over = $('tacOver');
  const title = $('tacOverTitle');
  if (title){
    title.textContent = res.won ? 'VICTORY' : 'DEFEAT';
    title.classList.toggle('bad', !res.won);
  }
  const sub = $('tacOverSub');
  if (sub){
    sub.textContent = 'MATCH COMPLETE · STAGE ' + (res.stage || '1-1') + ' · ' + (res.mapName || 'CARRIER CVN-79') +
      (res.mode === 'pvp' ? ' · 1v1 COMMANDER DUEL' : ' · AI ' + String((tacLastCfg && tacLastCfg.aiDiff) || 'veteran').toUpperCase());
  }
  updateTacticsScoreboard(res);
  const rem = $('btnTacRematch');
  if (rem){
    rem.style.display = res.mode === 'pvp' ? '' : 'none';
    rem.textContent = 'REMATCH';
    rem.disabled = false;
  }
  const again = $('btnTacAgain');
  if (again) again.style.display = res.mode === 'pvp' ? 'none' : '';
  if (over) over.classList.add('is-on');
  if (res.pointsEarned){
    store.points = (store.points || 0) + res.pointsEarned;
    save.save(store);
  }
  paintProfile();
  if (res.won){ if (audio.win) audio.win(); } else if (audio.lose) audio.lose();
}

function updateTacticsScoreboard(res){
  const rowsEl = $('tacOverStats');
  if (!rowsEl) return;
  const r = res || tacLastResult || {};
  const opp = tacRivalFinal || {};
  const stars = function(n){ return n ? '★'.repeat(Math.max(1, Math.min(3, n))) : '—'; };
  const pct = function(v){ return v == null ? '—' : Math.max(0, Math.round(v)) + '%'; };
  const clean = function(v){ return v == null ? '—' : esc(String(v)); };
  const rows = [
    ['HULL LEFT', pct(r.hpLeft), pct(opp.hp)],
    ['ROUNDS WON', String(r.wins || 0), opp.wins != null ? String(opp.wins) : '—'],
    ['KILLS', String(r.kills || 0), opp.kills != null ? String(opp.kills) : '—'],
    ['BEST STAR', stars(r.bestStar), stars(opp.bestStar)],
    ['MVP AIRFRAME', clean(r.mvpName), clean(opp.mvp)],
    ['POINTS', '+' + (r.pointsEarned || 0), opp.pts != null ? '+' + opp.pts : '—']
  ];
  rowsEl.innerHTML = rows.map(function(row){
    return '<div class="tac-score-row"><span>' + esc(row[0]) + '</span>' +
      '<b>' + clean(row[1]) + '</b><b>' + clean(row[2]) + '</b></div>';
  }).join('');
}

function toggleTacticsAuto(){
  if (!tacticsEngine || !tacticsEngine.isRunning()){
    tacEndless = false;
    startTacticsMatch({ mode: 'ai', auto: true });
    return;
  }
  const on = !tacticsEngine.isAuto();
  tacticsEngine.setAuto(on);
  renderTacticsLive();
}

function toggleTacticsEndless(){
  tacEndless = !tacEndless;
  const b = $('btnTacAutoEndless');
  if (b) b.classList.toggle('on', tacEndless);
  if (!tacEndless){
    if (tacticsEngine && tacticsEngine.isRunning()) tacticsEngine.setAuto(false);
    renderTacticsLive();
    return;
  }
  if (!tacticsEngine || !tacticsEngine.isRunning()) startTacticsMatch({ mode: 'ai' });
  else tacticsEngine.setAuto(true);
}

function startTacticsMonitor(){
  if (tacLiveTimer) return;
  tacLiveTimer = setInterval(renderTacticsLive, 240);
}

function stopTacticsMonitor(){
  if (tacLiveTimer){ clearInterval(tacLiveTimer); tacLiveTimer = 0; }
}

function renderTacticsLive(){
  if (!tacticsOpen || !tacticsEngine) return;
  let s = null;
  try { s = tacticsEngine.getState(); } catch (_) { return; }
  if (!s) return;

  const live = $('tacLive');
  if (live){
    const rows = [
      ['ROUND', s.stage + '-' + s.roundInStage + ' · R' + s.totalRound, ''],
      ['PHASE', String(s.phase).toUpperCase() + ' ' + Math.max(0, Math.ceil(s.phaseT)) + 's', s.phase === 'combat' ? 'warn' : ''],
      ['GOLD', s.gold + '  +' + s.income.total, 'warn'],
      ['LEVEL', 'LVL ' + s.level + ' · ' + s.xp + '/' + (s.xpNext || 0), ''],
      ['BOARD', s.boardCount + '/' + s.cap + ' · PWR ' + s.power, ''],
      ['KILLS', String(s.totalKills), ''],
      ['W–L', s.totalWins + '–' + s.totalLosses, ''],
      ['WAVE DMG', String(s.stageDmg), 'bad'],
      ['AUTO', s.auto ? 'ON' : 'OFF', s.auto ? 'good' : '']
    ];
    if (s.phase === 'combat' && s.combatInfo){
      rows.push(['ALIVE', s.combatAlivePlayer + ' / ' + s.combatAliveEnemy, s.combatAlivePlayer >= s.combatAliveEnemy ? 'good' : 'bad']);
      rows.push(['ABILITIES', s.combatInfo.ready + '/' + s.combatInfo.units + ' READY', s.combatInfo.ready > 0 ? 'good' : '']);
      rows.push(['MANA', s.combatInfo.manaPct + '%', '']);
    }
    live.innerHTML = rows.map(function(r){
      return '<div class="tac-live-row"><span>' + esc(r[0]) + '</span><b class="' + r[2] + '">' + esc(String(r[1])) + '</b></div>';
    }).join('');
  }

  const buffs = $('tacBuffs');
  if (buffs){
    const parts = [];
    for (const d of (s.augDetail || [])){
      parts.push('<div class="tac-buff doctrine" title="' + esc(d.desc) + '"><b>✦ ' + esc(d.name) + '</b><small>' + esc(d.desc) + '</small></div>');
    }
    for (const t of (s.traitInfo || [])){
      const first = (t.tiers && t.tiers[0]) || 2;
      if (t.count < first) continue;
      const cls = t.tier >= 2 ? 'tier2' : (t.tier === 1 ? 'tier1' : 'dim');
      parts.push('<div class="tac-buff ' + cls + '" title="' + esc(t.desc) + '"><b><span style="color:' + esc(t.col) + '">' +
        esc(t.icon) + '</span> ' + esc(t.name) + ' · ' + t.count + '</b><small>' + esc(t.desc) + '</small></div>');
    }
    buffs.innerHTML = parts.length ? parts.join('')
      : '<div class="tac-buff dim"><b>NO ACTIVE BUFFS</b><small>DOCTRINES AND TRAIT BREAKPOINTS APPEAR HERE</small></div>';
  }

  const log = $('tacLog');
  if (log){
    const live = (s.combatLog || []).slice().reverse();
    const rounds = (s.roundLog || []).slice().reverse();
    const parts = [];
    for (const e of live){
      parts.push('<div class="tac-log-row tac-log-live"><span class="r">R' + e.round + '</span>' +
        '<span class="d" style="color:' + esc(e.col || '#9FB3C8') + '">' + esc(e.text) + '</span></div>');
    }
    for (const r of rounds){
      parts.push('<div class="tac-log-row"><span class="r">R' + r.round + '</span>' +
        '<i class="' + String(r.outcome).toLowerCase() + '">' + esc(r.outcome) + '</i>' +
        '<span class="d">' + (r.dmg ? '−' + r.dmg : '—') + '</span>' +
        '<span class="h">H' + r.hp + '</span></div>');
    }
    log.innerHTML = parts.length ? parts.slice(0, 16).join('')
      : '<div class="tac-log-row"><span class="r">—</span><i class="d">·</i><span class="d">NO FIGHTS YET</span><span class="h"></span></div>';
  }

  const capEl = $('tacSquadCap');
  if (capEl){
    const cap = s.squadCap || 8, placed = s.squadPlaced || 0;
    $('tacSquadCapTxt').textContent = placed + ' / ' + cap;
    capEl.classList.toggle('full', placed >= cap);
  }

  const autoBtn = $('btnTacAuto');
  if (autoBtn){ autoBtn.classList.toggle('on', !!s.auto); autoBtn.textContent = s.auto ? 'AUTO ON' : 'AUTO'; }
}

function tacticsRematch(){
  const st = p2p ? p2p.getState() : null;
  if (!st || !st.roomCode) return;
  audio.click();
  if (st.role === 'host'){
    p2p.sendEvent('tac_rematch', {});
    startTacticsMatch({ mode: 'pvp', map: 'carrier' });
  } else {
    p2p.sendEvent('tac_rematch_req', {});
    const rem = $('btnTacRematch');
    if (rem){ rem.textContent = 'WAITING FOR HOST...'; rem.disabled = true; }
  }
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
      const bragParts = [];
      if (res.topVictim && (res.topVictimKills || 0) >= 2) bragParts.push('DOMINATED ' + res.topVictim + ' ' + res.topVictimKills + 'X');
      else if (res.topVictim) bragParts.push('SPLASHED ' + res.topVictim);
      if ((res.bestStreak || 0) >= 3) bragParts.push(res.bestStreak + '-KILL STREAK');
      if ((res.nemesisSlain || 0) > 0) bragParts.push('NEMESIS AVENGED');
      if (!bragParts.length) bragParts.push((res.won ? 'VICTORY ON ' : 'FOUGHT ON ') + (res.mapName || 'REDLINE CANYON'));
      const pvpBrag = bragParts.join(' · ');
      const kd = res.kills + ' / ' + res.deaths;
      const modeLabel = res.mode === 'tdm' ? 'SQUADRON TDM' : (res.mode === 'kotc' ? 'KING OF CANYON' : 'FFA DOGFIGHT');
      const rows = [
        ['ARENA', res.mapName || 'REDLINE CANYON'],
        ['MODE', modeLabel],
        ['RESULT', res.won ? 'VICTORY (+250 BONUS)' : 'MATCH COMPLETE'],
        ['AIRFRAME', res.plane || 'KESTREL PX-01'],
        ['KILLS / DEATHS', kd + ((res.bestStreak || 0) >= 2 ? (' · BEST ' + res.bestStreak + 'X') : '')],
        ['RIVAL DOMINATED', res.topVictim ? (res.topVictim + ' (' + res.topVictimKills + 'X)') : '—'],
        ['TOP PILOT', (res.standings && res.standings[0]) ? (esc(res.standings[0].callsign) + ' (' + esc(res.standings[0].kills) + 'K)') : '—']
      ];
      const title = document.querySelector('#summary h3');
      if (title) title.textContent = res.won ? 'PVP ARENA VICTORY!' : 'PVP MATCH COMPLETE';
      $('sumRows').innerHTML = rows.map(r => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
      $('sumPts').textContent = '+' + (res.pointsEarned || 0);
      const note = $('sumNote');
      if (note) note.textContent = 'Share your 3D Combat Trophy Card below — PVP kills bank straight into Hangar unlock points.';
      setSummaryTrophy({
        planeId: res.planeId || store.selectedPlane || 'kestrel',
        modeBadge: 'PVP ESPORTS · ' + modeLabel,
        headline: res.won ? 'PVP ARENA CHAMPION' : 'PVP COMBAT RECORD',
        won: !!res.won,
        bragLine: pvpBrag,
        points: res.pointsEarned || 0,
        medals: res.medals || [],
        stats: [
          { label: 'KILLS / DEATHS', value: kd, col: '#7FD08B' },
          { label: 'ESPORTS ARENA', value: res.mapName || 'REDLINE CANYON', col: '#63E0FF' },
          { label: 'BEST STREAK', value: Math.max(res.bestStreak || 0, res.kills ? 1 : 0) + 'X STREAK', col: '#FFB347' },
          { label: 'POINTS BANKED', value: '+' + (res.pointsEarned || 0), col: '#FFD666' }
        ]
      });
      updateShareRow('sumShare', {
        url: canonicalGameUrl(),
        text: (res.won ? 'Just won a ' : 'Just flew a ') + 'GLITCHWING PVP Dogfight on ' + (res.mapName || 'REDLINE CANYON') + ' (' + res.kills + 'K/' + res.deaths + 'D · ' + pvpBrag + ' · ' + (res.plane || 'KESTREL PX-01') + ')! Challenge me free in browser:'
      });
      openModal('summary');
    }
  });

  const fmtChatTime = (ts) => {
    const d = new Date(ts || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };

  const renderPvpChat = () => {
    const log = $('pvpChatLog');
    if (!log) return;
    if (!pvpChatHistory.length){
      const st = p2p.getState();
      const live = st.status === 'hosting' || st.status === 'connected';
      log.innerHTML = '<div class="pvp-chat-empty">' + (live
        ? 'Room chat live. Say hi, pick planes in the Hangar, or coordinate your next sortie!'
        : 'Host or join a PVP room to organize loadouts, swap jets between sorties, and coordinate launch.') + '</div>';
      return;
    }
    log.innerHTML = pvpChatHistory.map(m => {
      const tm = esc(fmtChatTime(m.ts));
      if (m.sys){
        return '<div class="pvp-chat-msg sys"><span class="pc-t">' + tm + '</span><span class="pc-txt">▸ ' + esc(m.text) + '</span></div>';
      }
      const team = safeTeam(m.team);
      const planeShort = m.plane ? getPlane(m.plane).name.split(' ')[0] : '';
      const planeBadge = planeShort ? ('<span class="pc-pl">[' + esc(planeShort) + ']</span>') : '';
      return '<div class="pvp-chat-msg"><span class="pc-t">' + tm + '</span><span class="pc-cs ' + team + '">' +
        esc(m.callsign || 'PILOT') + '</span>' + planeBadge + '<span class="pc-txt">' + esc(m.text) + '</span></div>';
    }).join('');
    log.scrollTop = log.scrollHeight;
  };

  const appendPvpChat = (msg) => {
    if (!msg || typeof msg !== 'object') return;
    const text = String(msg.text || '').trim().slice(0, 140);
    if (!text) return;
    const entry = {
      from: String(msg.from || ''),
      callsign: String(msg.callsign || 'PILOT').slice(0, 16),
      team: msg.sys ? 'sys' : safeTeam(msg.team),
      plane: String(msg.plane || ''),
      text,
      ts: Number(msg.ts) || Date.now(),
      sys: !!msg.sys
    };
    const dup = pvpChatHistory.some(x => x.ts === entry.ts && x.from === entry.from && x.text === entry.text);
    if (dup) return;
    pvpChatHistory.push(entry);
    if (pvpChatHistory.length > 60) pvpChatHistory.shift();
    renderPvpChat();
  };
  appendPvpChatFn = appendPvpChat;

  const renderPvpUI = () => {
    const st = p2p.getState();
    if (!st.roomCode && st.role === 'none'){
      if (pvpChatRoom || pvpChatHistory.length){
        pvpChatRoom = '';
        pvpChatHistory = [];
      }
    } else if (st.roomCode && st.roomCode !== pvpChatRoom){
      pvpChatRoom = st.roomCode;
      pvpChatHistory = [];
    }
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
          const team = safeTeam(p.team);
          return '<div class="pvp-prow"><span class="pr-cs">' + esc(p.callsign) + (isMe ? ' (YOU)' : '') +
            '</span><span class="pr-pl">' + esc(getPlane(p.plane).name.split(' ')[0]) +
            '</span><span class="pr-tm ' + team + '">' + team.toUpperCase() +
            '</span><span class="pr-ping">' + esc(ping) + '</span></div>';
        }).join('');
      }
    }

    // Sync PVP Room Chat bar (persists across match launch & returning to Hangar to re-arm / swap jets!)
    const chatLive = st.status === 'hosting' || st.status === 'connected';
    const chatMeta = $('pvpChatMeta');
    const chatInp = $('inpPvpChat');
    const chatBtn = $('btnPvpChatSend');
    if (chatMeta){
      chatMeta.textContent = chatLive
        ? ('ROOM ' + st.roomCode + ' · ' + Math.max(1, st.roster.length) + 'P LIVE')
        : (busy ? ('CONNECTING ' + (st.roomCode || '') + '...') : 'OFFLINE · HOST OR JOIN TO CHAT');
    }
    if (chatInp){
      chatInp.disabled = !chatLive;
      chatInp.placeholder = chatLive ? 'Chat with squadron (Enter to send)...' : 'Host or join a room to chat...';
    }
    if (chatBtn) chatBtn.disabled = !chatLive;
    renderPvpChat();

    // Sync 2P Co-Op Sea Assault squadron bar
    const cSt = $('coopStatusTxt');
    const cBadge = $('coopCodeBadge');
    const isCoopRoom = !!(st.roomCode && st.settings && st.settings.coop);
    if (cBadge) cBadge.textContent = isCoopRoom ? st.roomCode : '—';
    if (cSt){
      if (isCoopRoom){
        const names = (st.roster || []).map(p => p.callsign).join(' + ');
        cSt.textContent = '2P CO-OP LIVE (' + (st.roster || []).length + 'P): ' + (names || st.message);
      } else {
        cSt.textContent = '2P CO-OP SEA ASSAULT · SOLO OR SQUADRON (ZERO SERVER)';
      }
    }
    if ($('btnCoopHost')) $('btnCoopHost').disabled = busy;
    if ($('btnCoopJoin')) $('btnCoopJoin').disabled = busy;
    if ($('btnCoopCopy')) $('btnCoopCopy').disabled = !isCoopRoom;
    if ($('btnCoopLeave')) $('btnCoopLeave').disabled = !active && !busy;
    if ($('btnCoopLaunch')){
      $('btnCoopLaunch').disabled = !(isHost && isCoopRoom);
      $('btnCoopLaunch').textContent = (isHost && isCoopRoom)
        ? ('LAUNCH 2P CO-OP (' + st.roster.length + 'P) ▸')
        : (st.role === 'client' && isCoopRoom ? 'WAITING FOR HOST...' : 'LAUNCH 2P CO-OP ▸');
    }
  };

  p2p.on('status', renderPvpUI);
  p2p.on('status', renderTacticsLobby);
  p2p.on('roster', renderTacticsLobby);
  p2p.on('settings', renderTacticsLobby);
  p2p.on('event', function(ev){
    if (!ev) return;
    if (ev.kind === 'tac_final'){
      tacRivalFinal = ev;
      updateTacticsScoreboard(tacLastResult);
    } else if (ev.kind === 'tac_rematch'){
      if (tacticsOpen) startTacticsMatch({ mode: 'pvp', map: 'carrier' });
    } else if (ev.kind === 'tac_rematch_req' && p2p && p2p.getState().role === 'host'){
      p2p.sendEvent('tac_rematch', {});
      if (tacticsOpen) startTacticsMatch({ mode: 'pvp', map: 'carrier' });
    }
  });
  p2p.on('roster', renderPvpUI);
  p2p.on('settings', renderPvpUI);
  p2p.on('chat', appendPvpChat);
  p2p.on('start', (payload) => {
    if (payload && payload.settings && payload.settings.tactics){
      startTacticsMatch({ mode: 'pvp', map: 'carrier' });
      return;
    }
    if (payload && payload.settings && payload.settings.coop){
      launchArcade(payload.settings);
    } else {
      launchPvpMatch(payload.settings);
    }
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
  if (bLaunch) bLaunch.addEventListener('click', () => { audio.click(); p2p.updateSettings({ coop: false }); p2p.launchMatch(); });

  // 2P Co-Op Sea Assault squadron buttons
  const bcHost = $('btnCoopHost');
  if (bcHost) bcHost.addEventListener('click', () => {
    audio.click();
    const code = randomRoomCode();
    if ($('inpCoopCode')) $('inpCoopCode').value = code;
    p2p.updateSettings({ coop: true, startLevel: Math.max(0, (store.selectedStage || 1) - 1), tier: store.selectedTier || 1 });
    p2p.hostRoom(code, prof()).catch(() => {});
  });
  const bcJoin = $('btnCoopJoin');
  if (bcJoin) bcJoin.addEventListener('click', () => {
    audio.click();
    const code = cleanRoomCode($('inpCoopCode') ? $('inpCoopCode').value : '');
    if (!code) return;
    p2p.joinRoom(code, prof()).catch(() => {});
  });
  const bcCopy = $('btnCoopCopy');
  if (bcCopy) bcCopy.addEventListener('click', () => {
    const code = p2p.getState().roomCode;
    if (!code) return;
    const url = location.origin + location.pathname + '?coop=' + code;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).catch(() => {});
    bcCopy.textContent = 'COPIED!';
    setTimeout(() => { bcCopy.textContent = 'COPY LINK'; }, 1600);
    audio.click();
  });
  const bcLeave = $('btnCoopLeave');
  if (bcLeave) bcLeave.addEventListener('click', () => { audio.back(); p2p.leave(); });
  const bcLaunch = $('btnCoopLaunch');
  if (bcLaunch) bcLaunch.addEventListener('click', () => {
    audio.click();
    p2p.updateSettings({ coop: true, startLevel: Math.max(0, (store.selectedStage || 1) - 1), tier: store.selectedTier || 1 });
    p2p.launchMatch();
  });
  const bSolo = $('btnPvpSoloBots');
  if (bSolo) bSolo.addEventListener('click', () => {
    audio.click();
    const cur = p2p.getState().settings;
    const bots = Math.max(1, cur.bots != null ? cur.bots : 5);
    launchPvpMatch({ mode: cur.mode || 'tdm', map: cur.map || 'archipelago', bots, killLimit: Math.max(10, Math.min(25, bots + 8)), timeLimit: 300 });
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
  const chatForm = $('pvpChatForm');
  const chatInpEl = $('inpPvpChat');
  if (chatForm && chatInpEl){
    chatForm.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const val = chatInpEl.value.trim();
      if (!val) return;
      if (p2p.sendChat(val)){
        chatInpEl.value = '';
        audio.click();
      }
      chatInpEl.focus();
    });
    chatInpEl.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') chatInpEl.blur();
    });
  }
  const codeInpEl = $('inpPvpCode');
  if (codeInpEl){
    codeInpEl.addEventListener('keydown', (ev) => { ev.stopPropagation(); });
  }
  renderPvpUI();
}

function launchPvpMatch(cfg, camOverride){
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
    camMode: camOverride,
    callsign: store.callsign || 'PILOT',
    plane: store.selectedPlane || 'kestrel',
    upgrades: store.upgrades || {},
    audio: store.settings
  });
}

/* ---------------------------------------------------------------- menu */
function bindMenu(){
  const b = function(id, fn){ const n = $(id); if (n) n.addEventListener('click', fn); };

  let stormBots = 5;
  document.querySelectorAll('#stormSizes [data-storm-bots]').forEach(function(pill){
    pill.addEventListener('click', function(){
      audio.click();
      stormBots = Math.max(1, Number(pill.dataset.stormBots) || 5);
      document.querySelectorAll('#stormSizes [data-storm-bots]').forEach(function(p){ p.classList.toggle('on', p === pill); });
      const tag = $('stormSizeTag');
      if (tag) tag.textContent = (pill.dataset.stormLbl || '3v3') + ' · 3RD/1ST ▸';
      if (p2p) p2p.updateSettings({ bots: stormBots });
    });
  });

  b('btnStart', toLoadout);
  b('btnStormDogfight', function(){
    audio.click();
    const kLim = Math.max(10, Math.min(25, stormBots + 8));
    launchPvpMatch({ mode: 'tdm', map: 'archipelago', bots: stormBots, killLimit: kLim, timeLimit: 300 }, 1);
  });
  b('btnMenuPvp', function(){ toLoadout(); setLoadoutTab('pvp'); });
  b('btnTactics', function(){ audio.click(); openTactics(); });
  b('btnTacAgain', function(){
    startTacticsMatch(Object.assign({}, tacLastCfg || {}, { mode: 'ai', map: pickTacticsMap() }));
  });
  b('btnTacRematch', function(){ tacticsRematch(); });
  b('btnTacHome', function(){ closeTactics(); });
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
  if (location.protocol === 'file:' || location.hostname === 'excavationpro.ca' || location.hostname === 'www.excavationpro.ca'){
    return 'https://excavationpro.ca/games/glitchwing/';
  }
  return location.origin + location.pathname;
}

function updateShareRow(rowId, opts){
  const row = $(rowId);
  if (!row) return;
  const url = (opts && opts.url) || canonicalGameUrl();
  const text = (opts && opts.text) || 'Play GLITCHWING Jet Fighter — 10 unique jets & rotorcraft, 8v8 Storm Archipelago 3rd/1st-person dogfights & 10 boss battles free in your browser!';
  const mediaUrl = 'https://excavationpro.ca/games/glitchwing/og.jpg';
  const enc = encodeURIComponent;
  row.dataset.shareUrl = url;
  row.dataset.shareText = text;
  const setHref = (k, href) => { const a = row.querySelector('[data-share="' + k + '"]'); if (a) a.href = href; };
  setHref('x',    'https://x.com/intent/post?text=' + enc(text) + '&url=' + enc(url) + '&hashtags=Glitchwing,ExcavationPro,BrowserGames');
  setHref('bsky', 'https://bsky.app/intent/compose?text=' + enc(text + ' ' + url + ' #Glitchwing #IndieGames'));
  setHref('fb',   'https://www.facebook.com/sharer/sharer.php?u=' + enc(url) + '&quote=' + enc(text));
  setHref('pin',  'https://pinterest.com/pin/create/button/?url=' + enc(url) + '&media=' + enc(mediaUrl) + '&description=' + enc(text));
  setHref('rd',   'https://www.reddit.com/submit?url=' + enc(url) + '&title=' + enc(text));
  setHref('th',   'https://www.threads.net/intent/post?text=' + enc(text + ' ' + url));
  setHref('wa',   'https://api.whatsapp.com/send?text=' + enc(text + ' ' + url));
  setHref('tg',   'https://t.me/share/url?url=' + enc(url) + '&text=' + enc(text));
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
    // Inside the Trophy Card share row, clicking ANY social platform also auto-copies the PNG to clipboard
    // so the player can hit Ctrl+V straight into X, Bluesky, Facebook, Reddit, or Threads!
    if (id === 'sumShare'){
      row.querySelectorAll('a[data-share]').forEach(a => {
        a.addEventListener('click', () => {
          audio.click();
          if (lastTrophyCard){
            copyTrophyImage(lastTrophyCard).then(ok => {
              const m = $('sumCardMsg');
              if (m) m.textContent = ok
                ? ('★ TROPHY PNG COPIED — PRESS CTRL+V IN ' + a.textContent.trim() + ' TO ATTACH YOUR CARD!')
                : ('★ OPENING ' + a.textContent.trim() + ' — CLICK SAVE PNG TO ATTACH YOUR CARD!');
            });
          }
        });
      });
    }
  }

  const bShare = $('btnShareCard');
  if (bShare) bShare.addEventListener('click', async () => {
    if (!lastTrophyCard) return;
    audio.click();
    const row = $('sumShare');
    const res = await shareTrophyCard(lastTrophyCard, {
      url: (row && row.dataset.shareUrl) || canonicalGameUrl(),
      text: (row && row.dataset.shareText) || lastTrophyCard.shareText
    });
    const m = $('sumCardMsg');
    if (m){
      if (res.method === 'native') m.textContent = '★ TROPHY CARD SHARED!';
      else if (res.method === 'clipboard') m.textContent = '★ TROPHY PNG COPIED! PICK X, BLUESKY, FB, PINTEREST OR REDDIT BELOW & CTRL+V!';
      else if (res.method === 'download') m.textContent = '★ TROPHY PNG SAVED (' + lastTrophyCard.filename + ') — PICK A PLATFORM BELOW!';
    }
  });
  const bCopyImg = $('btnCopyCard');
  if (bCopyImg) bCopyImg.addEventListener('click', async () => {
    if (!lastTrophyCard) return;
    audio.click();
    const ok = await copyTrophyImage(lastTrophyCard);
    const m = $('sumCardMsg');
    if (m) m.textContent = ok ? '★ IMAGE COPIED TO CLIPBOARD — PASTE DIRECTLY INTO SOCIALS!' : 'CLIPBOARD IMAGE BLOCKED — CLICK SAVE PNG INSTEAD!';
    if (!ok) downloadTrophyCard(lastTrophyCard);
  });
  const bSaveImg = $('btnSaveCard');
  if (bSaveImg) bSaveImg.addEventListener('click', () => {
    if (!lastTrophyCard) return;
    audio.click();
    downloadTrophyCard(lastTrophyCard);
    const m = $('sumCardMsg');
    if (m) m.textContent = '★ SAVED ' + lastTrophyCard.filename;
  });
}

boot();