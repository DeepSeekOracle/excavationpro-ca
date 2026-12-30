/* Excavationpro Studio v3.7.1 — Live DJ Show Controller */
import { DJAudioEngine, DEMO_TRACKS } from './audio-engine.js?v=3.7.1';
import { DJStage3D } from './stage-3d.js?v=3.7.1';
import { DJHudArc } from './hud-arc.js?v=3.7.1';
import { AutoDJDirector } from './auto-dj.js?v=3.7.1';
import { LygoTvFeed } from './lygo-tv-feed.js?v=3.7.1';
import { VISUAL_FX_CATALOG } from '../modules/_shared/fx-visual-core.js?v=3.7.1';

const $ = (id) => document.getElementById(id);

const els = {
  stageCanvas: $('djStageCanvas'),
  hudCanvas: $('djHudCanvas'),
  moduleCanvas: $('djModuleCanvas'),
  moduleDock: $('djModuleDock'),
  dockModPills: $('djDockModPills'),
  dockPrevBtn: $('djDockPrevBtn'),
  dockNextBtn: $('djDockNextBtn'),
  dockAutoBtn: $('djDockAutoBtn'),
  dockWet: $('djDockWet'),
  dockStageBtn: $('djDockStageBtn'),
  modHint: $('djModHint'),
  drawerModPills: $('djDrawerModPills'),
  drawerModName: $('djDrawerModName'),
  modMixSlider: $('djModMixSlider'),
  modMixVal: $('djModMixVal'),
  modParams: $('djModParams'),
  startRadioBtn: $('djStartRadioBtn'),
  radioPrevBtn: $('djRadioPrevBtn'),
  radioNextBtn: $('djRadioNextBtn'),
  radioFilterSel: $('djRadioFilterSel'),
  autoDjToggle: $('djAutoDjToggle'),
  autoModToggle: $('djAutoModToggle'),
  autoCamToggle: $('djAutoCamToggle'),
  enterRadioBtn: $('djEnterRadioBtn'),
  modulePill: $('djModulePill'),
  dronePill: $('djDronePill'),
  tvPill: $('djTvPill'),
  nowBanner: $('djNowBanner'),
  nowKicker: $('djNowKicker'),
  nowTitle: $('djNowTitle'),
  nowMeta: $('djNowMeta'),
  moodBadge: $('djMoodBadge'),
  trackTitle: $('djTrackTitle'),
  bpmBadge: $('djBpmBadge'),
  vibeBadge: $('djVibeBadge'),
  crowdPct: $('djCrowdPct'),
  crowdFill: $('djCrowdFill'),
  streakText: $('djStreakText'),
  playPill: $('djPlayPill'),
  camBtn: $('djCamBtn'),
  camSelect: $('djCamSelect'),
  actionRail: $('djActionRail'),
  actionRailToggle: $('djActionRailToggle'),
  railDrop: $('djRailDrop'),
  railSing: $('djRailSing'),
  controlsTabBtn: $('djControlsTabBtn'),
  fullscreenBtn: $('djFullscreenBtn'),
  dropOverlay: $('djDropOverlay'),
  startOverlay: $('djStartOverlay'),
  startSource: $('djStartSource'),
  startReducedFlash: $('djStartReducedFlash'),
  enterBtn: $('djEnterBtn'),
  drawer: $('djDrawer'),
  drawerClose: $('djDrawerClose'),
  drawerSourceName: $('djDrawerSourceName'),
  drawerSourceMeta: $('djDrawerSourceMeta'),
  studioTrackList: $('djStudioTrackList'),
  reloadStudioBtn: $('djReloadStudioBtn'),
  loadFileBtn: $('djLoadFileBtn'),
  fileInput: $('djFileInput'),
  demoGrid: $('djDemoGrid'),
  playBtn: $('djPlayBtn'),
  restartBtn: $('djRestartBtn'),
  brakeBtn: $('djBrakeBtn'),
  spinbackBtn: $('djSpinbackBtn'),
  bpmInput: $('djBpmInput'),
  bpmHalfBtn: $('djBpmHalfBtn'),
  bpmDoubleBtn: $('djBpmDoubleBtn'),
  tapBpmBtn: $('djTapBpmBtn'),
  modeIsoBtn: $('djModeIsoBtn'),
  modeStemsBtn: $('djModeStemsBtn'),
  chInputs: [$('djCh0'), $('djCh1'), $('djCh2'), $('djCh3')],
  chLabels: [$('djChLabel0'), $('djChLabel1'), $('djChLabel2'), $('djChLabel3')],
  masterGain: $('djMasterGain'),
  masterVal: $('djMasterVal'),
  padBuildDrop: $('djPadBuildDrop'),
  padSingIt: $('djPadSingIt'),
  vibeSelect: $('djVibeSelect'),
  screenModeSelect: $('djScreenModeSelect'),
  qualitySelect: $('djQualitySelect'),
  nextTvBtn: $('djNextTvBtn'),
  nextVisBtn: $('djNextVisBtn'),
  tvStatus: $('djTvStatus'),
  reducedFlashToggle: $('djReducedFlashToggle'),
  recBtn: $('djRecBtn'),
  downloadWavBtn: $('djDownloadWavBtn'),
  sendStudioBtn: $('djSendStudioBtn'),
  recStatus: $('djRecStatus'),
  toast: $('djToast')
};

const engine = new DJAudioEngine({
  onEvent(type, payload) {
    if (type === 'track-loaded' || type === 'mixer-mode' || type === 'bpm' || type === 'transport') {
      if (type === 'track-loaded' && stage) {
        const wv = stage.nextWallVisualizer(engine.trackTitle || '');
        if (entered) showNowPlayingBanner(engine.trackTitle, engine.bpm, engine.vibe, wv ? wv.name : '');
      }
      syncMetaUi();
    } else if (type === 'recording') {
      syncRecordingUi(payload);
    } else if (type === 'visual-module') {
      syncModuleUi(payload);
    } else if (type === 'radio-track-changed') {
      const wallVis = stage ? stage.nextWallVisualizer(payload?.track?.sha256 || payload?.track?.title || '') : null;
      if (autoDj) {
        const picked = autoDj.onTrackChange({
          vibe: payload.vibe,
          currentModuleId: engine.activeModId
        });
        if (picked) {
          const scrTxt = wallVis ? ` · Screen: ${wallVis.name}` : '';
          showToast(`${payload.track.title} · FX: ${picked.name}${scrTxt}`, 3000);
        }
        // Subtle director camera cut on each new Endless Radio song!
        if (autoDj.enabled && autoDj.autoCam && cameraMode !== 'module' && performance.now() - autoDj.lastManualAt > 12000) {
          autoDj.camIdx = (autoDj.camIdx + 1) % autoDj.camCycle.length;
          setCameraMode(autoDj.camCycle[autoDj.camIdx], true);
        }
      }
      showNowPlayingBanner(payload.track?.title || engine.trackTitle, engine.bpm, payload.vibe || engine.vibe, wallVis ? wallVis.name : '');
      syncMetaUi();
    } else if (type === 'radio-error') {
      showToast(payload.message || 'Could not load radio stream.');
    }
  }
});

let autoDj = null;
let tvFeed = null;
let moduleCtx = null;
let draggingModule = false;
let lastNonModuleCam = 'stage';
let userChoseMode = null;
let bootLoadPromise = null;

let stage = null;
let hud = null;
let rafId = 0;
let drawerOpen = false;
let toastTimer = 0;
let nowBannerTimer = 0;
let lookHeld = false;
let draggingGlass = false;
let draggingLook = false;
let draggingFaderCh = -1;
let faderStartY = 0;
let faderStartVal = 1;
let lastLookX = 0;
let lastLookY = 0;
let curLookYaw = 0;
let curLookPitch = 0;
let entered = false;
let lastTelemetry = null;
let activeDragPad = null;
const CAM_ORDER = ['stage', 'band', 'drone', 'crane', 'rail', 'wide', 'pov', 'module'];
const CAM_LABELS = { stage: 'Stage', band: 'Band', drone: 'Drone', crane: 'Crane', rail: 'Rail', pov: 'POV', wide: 'Wide', module: 'Module' };
let cameraMode = 'stage';
let railCollapsed = false;

function renderModulePills() {
  const mk = (target) => {
    if (!target) return;
    target.innerHTML = VISUAL_FX_CATALOG.map((m) =>
      `<button type="button" class="dj-mod-pill" data-mod-id="${m.id}" style="--mod-accent:${m.accent}">${m.short}</button>`
    ).join('');
  };
  mk(els.dockModPills);
  mk(els.drawerModPills);
}

function syncModuleUi(modState) {
  const s = modState || engine.getVisualModuleState();
  if (!s) return;
  if (stage) stage.setActiveModuleRenderer(s.entry, s.meta);
  if (els.drawerModName) els.drawerModName.textContent = s.name || s.id;
  const pct = Math.round((s.mix || 0) * 100);
  if (els.modMixSlider) els.modMixSlider.value = String(pct);
  if (els.modMixVal) els.modMixVal.textContent = pct === 0 ? '0% (Clean)' : `${pct}%`;
  if (els.dockWet) els.dockWet.value = String(pct);
  if (els.modHint && s.meta) {
    els.modHint.textContent = `${s.name} · Drag X for ${s.meta.xLabel} / Y for ${s.meta.yLabel}`;
  }
  document.querySelectorAll('[data-mod-id]').forEach((b) => {
    b.classList.toggle('active', b.dataset.modId === s.id);
  });
  if (els.modParams && Array.isArray(s.parameters)) {
    els.modParams.innerHTML = s.parameters.map((p) => {
      const val = s.params[p.id] !== undefined ? s.params[p.id] : p.default;
      return `<div class="dj-mod-param-row">
        <span>${p.label}</span>
        <input type="range" data-mod-param="${p.id}" min="${p.min}" max="${p.max}" step="${p.step || 1}" value="${val}">
        <output>${Math.round(val)}${p.unit || ''}</output>
      </div>`;
    }).join('');
  }
}

function resizeModuleCanvas() {
  if (!els.moduleCanvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.round(window.innerWidth));
  const h = Math.max(200, Math.round(window.innerHeight));
  els.moduleCanvas.width = Math.round(w * dpr);
  els.moduleCanvas.height = Math.round(h * dpr);
  els.moduleCanvas.style.width = `${w}px`;
  els.moduleCanvas.style.height = `${h}px`;
  if (moduleCtx) moduleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function setRailCollapsed(collapsed) {
  railCollapsed = !!collapsed;
  if (els.actionRail) els.actionRail.classList.toggle('collapsed', railCollapsed);
  if (els.actionRailToggle) {
    els.actionRailToggle.setAttribute('aria-expanded', String(!railCollapsed));
    els.actionRailToggle.textContent = railCollapsed ? 'FX ›' : '‹';
  }
}

function setCameraMode(mode, silent = false) {
  const next = CAM_ORDER.includes(mode) ? mode : 'stage';
  if (next !== 'module') lastNonModuleCam = next;
  cameraMode = next;
  const isMod = next === 'module';
  if (stage && !isMod) stage.setCameraMode(next, false);
  if (els.moduleCanvas) els.moduleCanvas.hidden = !isMod;
  if (els.moduleDock) els.moduleDock.hidden = !isMod;
  if (els.hudCanvas) els.hudCanvas.style.visibility = isMod ? 'hidden' : 'visible';
  if (els.actionRail) els.actionRail.style.visibility = isMod ? 'hidden' : 'visible';
  const lookHint = document.querySelector('.dj-look-hint');
  if (lookHint) lookHint.style.visibility = isMod ? 'hidden' : 'visible';
  if (els.modulePill) els.modulePill.classList.toggle('active', isMod);
  if (els.dronePill) els.dronePill.classList.toggle('active', next === 'drone');
  if (isMod) resizeModuleCanvas();
  if (els.camBtn) {
    const lbl = els.camBtn.querySelector('span');
    if (lbl) lbl.textContent = `Cam: ${CAM_LABELS[next]}`;
  }
  if (els.camSelect && els.camSelect.value !== next) els.camSelect.value = next;
  if (!silent) showToast(`View: ${CAM_LABELS[next]}`, 1400);
}

function showToast(msg, ms = 2400) {
  if (!els.toast) return;
  els.toast.textContent = msg;
  els.toast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { els.toast.hidden = true; }, ms);
}

function showNowPlayingBanner(title, bpm, vibe, screenName = '', ms = 3800) {
  if (!els.nowBanner) return;
  if (els.nowKicker) els.nowKicker.textContent = tvFeed && tvFeed.getState().active ? 'NOW PLAYING · LYGO TV ON AIR' : 'NOW PLAYING';
  if (els.nowTitle) els.nowTitle.textContent = String(title || 'LIVE SHOW').slice(0, 32);
  if (els.nowMeta) {
    const parts = [`${Math.round(bpm || 120)} BPM`, String(vibe || 'EDM').toUpperCase()];
    if (screenName) parts.push(screenName);
    els.nowMeta.textContent = parts.join(' · ');
  }
  els.nowBanner.hidden = false;
  els.nowBanner.classList.add('show');
  window.clearTimeout(nowBannerTimer);
  nowBannerTimer = window.setTimeout(() => {
    els.nowBanner.classList.remove('show');
    els.nowBanner.hidden = true;
  }, ms);
}

function setDrawerOpen(open) {
  drawerOpen = !!open;
  els.drawer.classList.toggle('open', drawerOpen);
  els.drawer.setAttribute('aria-hidden', String(!drawerOpen));
  els.controlsTabBtn.setAttribute('aria-expanded', String(drawerOpen));
}

function setReducedFlash(val) {
  const on = !!val;
  if (els.startReducedFlash) els.startReducedFlash.checked = on;
  if (els.reducedFlashToggle) els.reducedFlashToggle.checked = on;
  if (stage) stage.setReducedFlash(on);
  if (hud) hud.setReducedFlash(on);
}

function syncMetaUi() {
  const m = engine.getMeta();
  if (els.trackTitle) els.trackTitle.textContent = m.title;
  if (els.bpmBadge) els.bpmBadge.textContent = `${Math.round(m.bpm)}`;
  if (els.bpmInput && document.activeElement !== els.bpmInput) els.bpmInput.value = String(m.bpm);
  if (els.playBtn) els.playBtn.textContent = m.playing ? 'Pause' : 'Play';
  if (els.playPill) els.playPill.textContent = m.playing ? 'Pause' : 'Play';

  if (els.drawerSourceName) els.drawerSourceName.textContent = m.title;
  if (els.drawerSourceMeta) {
    const srcLabel = m.source === 'radio'
      ? `Endless Radio (${(m.radioInfo && m.radioInfo.poolCount ? m.radioInfo.poolCount.toLocaleString() : '∞')} tracks)`
      : (m.source === 'studio' ? 'Studio Unmuted Session' : (m.source === 'file' ? 'Local Audio File' : 'Built-in Demo'));
    els.drawerSourceMeta.textContent = `${srcLabel} · ${Math.round(m.bpm)} BPM · ${m.subtitle}`;
  }
  if (els.dockAutoBtn && autoDj) {
    els.dockAutoBtn.classList.toggle('active', autoDj.enabled);
  }
  if (els.startSource) {
    els.startSource.textContent = m.source === 'studio'
      ? `Studio Loaded: ${m.title} (${m.subtitle}, ${Math.round(m.bpm)} BPM)`
      : `Ready: ${m.title} — ${m.subtitle} (${Math.round(m.bpm)} BPM)`;
  }

  if (els.studioTrackList) {
    if (m.source === 'studio' && m.studioTrackNames.length) {
      els.studioTrackList.hidden = false;
      els.studioTrackList.innerHTML = m.studioTrackNames.map((n) => `<li>${n}</li>`).join('');
    } else {
      els.studioTrackList.hidden = true;
      els.studioTrackList.innerHTML = '';
    }
  }

  if (els.modeStemsBtn) els.modeStemsBtn.disabled = !m.canUseStems;
  if (els.modeIsoBtn) els.modeIsoBtn.classList.toggle('active', m.mixerMode === 'isolator');
  if (els.modeStemsBtn) els.modeStemsBtn.classList.toggle('active', m.mixerMode === 'stems');
  m.channelLabels.forEach((lbl, i) => {
    if (els.chLabels[i]) els.chLabels[i].textContent = lbl;
  });

  if (els.demoGrid) {
    els.demoGrid.querySelectorAll('.dj-demo-btn').forEach((b) => {
      b.classList.toggle('active', m.source === 'demo' && b.dataset.demo === m.sourceId);
    });
  }
  if (els.downloadWavBtn) els.downloadWavBtn.disabled = !m.hasRecording;
  if (els.sendStudioBtn) els.sendStudioBtn.disabled = !m.hasRecording;
}

function syncRecordingUi(payload) {
  if (!els.recBtn) return;
  if (payload.recording) {
    els.recBtn.classList.add('active');
    els.recBtn.textContent = 'Stop Rec';
    if (els.recStatus) els.recStatus.textContent = 'Recording live DJ set…';
  } else {
    els.recBtn.classList.remove('active');
    els.recBtn.textContent = 'Record Set';
    if (payload.saved) {
      if (els.recStatus) els.recStatus.textContent = `Saved ${payload.duration.toFixed(1)}s live set (${(payload.size / 1048576).toFixed(2)} MB WAV).`;
      showToast('Live DJ set recorded!');
    }
    syncMetaUi();
  }
}

function tick() {
  const t = engine.getTelemetry();
  lastTelemetry = t;
  if (autoDj) {
    autoDj.tick(t);
    t.showSection = autoDj.section;
    t.lightingCue = autoDj.lightingCue;
  }
  if (cameraMode === 'module' && moduleCtx && els.moduleCanvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = els.moduleCanvas.width / dpr;
    const h = els.moduleCanvas.height / dpr;
    const entry = engine.activeModEntry;
    if (entry && typeof entry.renderVisual === 'function') {
      try {
        entry.renderVisual(moduleCtx, w, h, t, t.visualModuleParams || {});
      } catch (e) { /* keep loop alive */ }
    } else {
      moduleCtx.fillStyle = '#070a14';
      moduleCtx.fillRect(0, 0, w, h);
    }
    // Draw subtle glowing XY crosshair on full-screen module view.
    const rx = (t.glassX || 0.5) * w;
    const ry = (1 - (t.glassY || 0.5)) * h;
    moduleCtx.save();
    moduleCtx.strokeStyle = 'rgba(255,255,255,0.45)';
    moduleCtx.lineWidth = 1.6;
    moduleCtx.beginPath();
    moduleCtx.arc(rx, ry, 14 + (t.kickHit || 0) * 10, 0, Math.PI * 2);
    moduleCtx.stroke();
    moduleCtx.fillStyle = '#fff';
    moduleCtx.beginPath();
    moduleCtx.arc(rx, ry, 3.5, 0, Math.PI * 2);
    moduleCtx.fill();
    moduleCtx.restore();
  } else {
    if (stage) stage.render(t);
    if (hud) hud.render(t);
  }

  // Update minimal top-left DOM HUD gently.
  if (els.vibeBadge) els.vibeBadge.textContent = String(t.vibe).toUpperCase();
  if (els.moodBadge && t.crowdMood) {
    const sec = t.showSection;
    const pillKey = (sec === 'drop' || sec === 'buildup' || sec === 'breakdown')
      ? (sec === 'buildup' ? 'build' : sec)
      : String(t.crowdMood).toLowerCase();
    els.moodBadge.textContent = pillKey.toUpperCase();
    els.moodBadge.dataset.mood = pillKey;
  }
  const pct = Math.round(t.crowdEnergy * 100);
  if (els.crowdPct) els.crowdPct.textContent = `${pct}%`;
  if (els.crowdFill) els.crowdFill.style.width = `${pct}%`;
  if (els.streakText) els.streakText.textContent = `${t.cleanDrops} CLEAN DROP${t.cleanDrops === 1 ? '' : 'S'}`;

  // Sync FX toggle visuals inside drawer & left action sidebar.
  els.drawer?.querySelectorAll('[data-fx]').forEach((btn) => {
    const fx = btn.dataset.fx;
    btn.classList.toggle('active', !!t[fx]);
  });
  els.actionRail?.querySelectorAll('[data-rail-fx]').forEach((btn) => {
    const fx = btn.dataset.railFx;
    btn.classList.toggle('active', !!t[fx]);
  });
  if (els.railDrop) els.railDrop.classList.toggle('active', t.dropState === 'build' || t.dropState === 'wait');
  if (els.railSing) els.railSing.classList.toggle('active', !!t.singIt);

  rafId = requestAnimationFrame(tick);
}

async function handleAudioFile(file) {
  if (!file) return;
  try {
    showToast(`Loading ${file.name}…`);
    await engine.loadAudioFile(file, entered);
    showToast(`Loaded ${file.name} (${Math.round(engine.bpm)} BPM)`);
  } catch (e) {
    console.error('[DJ Stage] load failed', e);
    showToast('Could not decode that audio file.');
  }
}

function syncTvUi(tvSt) {
  const st = tvSt || (tvFeed ? tvFeed.getState() : null);
  if (!st) return;
  if (els.tvPill) els.tvPill.classList.toggle('active', Boolean(st.active));
  if (!els.tvStatus) return;
  const link = '<a href="/sources/" target="_blank" rel="noopener noreferrer">LYGO TV Portal ↗</a>';
  if (st.active && st.channelTitle) {
    const safeTitle = String(st.channelTitle).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const lay = st.layout === 'rear-tv' ? 'Split Rear' : (st.layout === 'side-tv' ? 'Split Sides' : 'All Screens');
    els.tvStatus.innerHTML = `ON AIR (${lay}, Silent): <strong>${safeTitle}</strong> · ${link}`;
  } else if (st.status === 'tuning' || st.status === 'loading-catalog') {
    els.tvStatus.innerHTML = `Tuning silent LYGO TV… (${st.poolSize} ch ready) · ${link}`;
  } else if (st.mode === 'visuals') {
    els.tvStatus.innerHTML = `Screens: Concert Visualizers Only · ${link}`;
  } else if (st.mode === 'split') {
    els.tvStatus.innerHTML = `Screens: Split Broadcast (${st.poolSize ? `${st.poolSize} ch loaded` : 'tuning'}) · ${link}`;
  } else {
    els.tvStatus.innerHTML = `Screens: Auto Mix (${st.poolSize ? `${st.poolSize} ch loaded` : 'visuals active'}) · ${link}`;
  }
}

async function boot() {
  stage = new DJStage3D(els.stageCanvas, { reducedFlash: false, density: 'high' });
  hud = new DJHudArc(els.hudCanvas);
  tvFeed = new LygoTvFeed({ mode: 'mix', onChange: (st) => syncTvUi(st) });
  stage.setTvFeed(tvFeed);
  if (els.moduleCanvas) moduleCtx = els.moduleCanvas.getContext('2d');
  renderModulePills();
  resizeModuleCanvas();
  // Collapse left FX action rail by default so the entire left Holodeck dancer pad stays unobstructed!
  setRailCollapsed(true);
  setCameraMode('stage', true);

  autoDj = new AutoDJDirector({
    enabled: true,
    autoRotateModule: true,
    autoCam: true,
    getCameraMode: () => cameraMode,
    onModulePick: (id, mix) => { engine.setVisualModule(id, null, mix).catch(() => {}); },
    onCamPick: (cam) => setCameraMode(cam),
    onAccent: (pad) => { engine.triggerVisualAccent(pad); },
    onShowCue: (cue) => {
      if (!cue) return;
      if (cue.type === 'auto-drop') {
        engine.triggerVisualAccent(cue.peak ? 'drop-visual' : 'co2');
      }
      stage?.triggerShowCue(cue);
    },
    onXY: (x, y) => engine.setVisualModuleXY(x, y)
  });

  // Bind controls & start the live 3D animation loop immediately (never block on audio/network!).
  bindEvents();
  rafId = requestAnimationFrame(tick);

  // Preload default visual FX module cleanly at 0% (Clean / Visual-Only by default so audio is untouched!).
  engine.setVisualModule('stereo-orbit', null, 0).then((st) => syncModuleUi(st)).catch(() => {});

  window.addEventListener('resize', () => {
    if (stage) stage.resize();
    if (hud) hud.resize();
    resizeModuleCanvas();
  });

  // BroadcastChannel listener for live refreshes from Studio.
  if (typeof window.BroadcastChannel === 'function') {
    const ch = new window.BroadcastChannel('excavationpro-dj-stage');
    ch.onmessage = async (ev) => {
      if (ev.data && ev.data.type === 'studio-handoff-ready') {
        if (pendingRefreshResolve) {
          const done = pendingRefreshResolve;
          pendingRefreshResolve = null;
          done(true);
        }
        const res = await engine.loadFromStudioHandoff(entered);
        if (res) showToast(`Synced ${res.title} from Studio!`);
      }
    };
  }

  // Support launching straight into Endless Radio mode via /music/dj/?mode=radio(&track=sha256)!
  const params = new URLSearchParams(window.location.search);
  const wantRadio = params.get('mode') === 'radio';
  const startTrackSha = params.get('track') || null;
  bootLoadPromise = (async () => {
    if (wantRadio) {
      try {
        await engine.startRadioMode({ filter: 'music', startSha: startTrackSha, autoPlay: false });
        if (!userChoseMode) {
          syncMetaUi();
          showToast('Endless Radio ready — click to go live!', 2800);
        }
      } catch (e) { console.warn(e); }
    } else {
      // Check for an active Studio unmuted-track handoff in the background (non-blocking!).
      const cancelled = () => userChoseMode === 'radio';
      let loaded = null;
      try { loaded = await engine.loadFromStudioHandoff(false, cancelled); } catch (e) { loaded = null; }
      if (!loaded && !cancelled()) {
        try { await engine.loadDemo('knock', false, cancelled); } catch (e) { console.error(e); }
      }
      if (!cancelled()) syncMetaUi();
    }
  })();
}

let pendingRefreshResolve = null;

function bindEvents() {
  // Start overlay (Go Live with current Studio/Demo OR Endless Radio DJ Show).
  els.enterBtn.addEventListener('click', async () => {
    userChoseMode = 'live';
    setReducedFlash(els.startReducedFlash.checked);
    entered = true;
    els.startOverlay.hidden = true;
    await engine.init(true);
    tvFeed?.start();
    if (engine.trackSource === 'radio') {
      await engine.startRadioMode({ filter: els.radioFilterSel?.value || 'music', startSha: engine.radioCurrentTrack?.sha256 || null, autoPlay: true, fromGesture: true });
    } else {
      if (!engine.mixBuffer && bootLoadPromise) {
        showToast('Finishing audio load…', 2400);
        await bootLoadPromise;
      }
      if (!engine.mixBuffer) {
        try { await engine.loadDemo('knock', false); } catch (e) { console.error(e); }
      }
      engine.play();
    }
    syncMetaUi();
    showToast('Press M for full-screen Module Visuals · C to switch Cameras!', 3600);
  });
  els.enterRadioBtn?.addEventListener('click', async () => {
    userChoseMode = 'radio';
    setReducedFlash(els.startReducedFlash.checked);
    entered = true;
    els.startOverlay.hidden = true;
    await engine.init(true);
    tvFeed?.start();
    showToast('Tuning into Endless Hugging Face Radio…', 2600);
    await engine.startRadioMode({ filter: els.radioFilterSel?.value || 'music', startSha: engine.radioCurrentTrack?.sha256 || null, autoPlay: true, fromGesture: true });
    syncMetaUi();
  });
  els.startReducedFlash.addEventListener('change', (e) => setReducedFlash(e.target.checked));

  // Drawer, Camera, Full-Screen Module & Endless Radio Controls.
  els.controlsTabBtn.addEventListener('click', () => setDrawerOpen(!drawerOpen));
  els.drawerClose.addEventListener('click', () => setDrawerOpen(false));
  els.playPill.addEventListener('click', async () => { await engine.init(true); tvFeed?.start(); entered = true; els.startOverlay.hidden = true; engine.togglePlay(); });
  els.fullscreenBtn.addEventListener('click', toggleFullscreen);
  els.modulePill?.addEventListener('click', () => {
    autoDj?.notifyManualInteraction();
    setCameraMode(cameraMode === 'module' ? lastNonModuleCam : 'module');
  });
  els.dronePill?.addEventListener('click', () => {
    autoDj?.notifyManualInteraction();
    setCameraMode(cameraMode === 'drone' ? 'stage' : 'drone');
  });
  els.tvPill?.addEventListener('click', async () => {
    tvFeed?.start();
    if (els.screenModeSelect && els.screenModeSelect.value === 'visuals') els.screenModeSelect.value = 'mix';
    const ch = await tvFeed?.nextChannel();
    if (ch) showToast(`Tuning silent TV: ${ch.title}`, 2200);
  });
  els.dockStageBtn?.addEventListener('click', () => setCameraMode(lastNonModuleCam));
  els.dockPrevBtn?.addEventListener('click', async () => { autoDj?.notifyManualInteraction(); await engine.prevRadioTrack(); });
  els.dockNextBtn?.addEventListener('click', async () => { autoDj?.notifyManualInteraction(); await engine.nextRadioTrack(3.2); });
  els.dockAutoBtn?.addEventListener('click', () => {
    if (!autoDj) return;
    autoDj.setEnabled(!autoDj.enabled);
    if (els.autoDjToggle) els.autoDjToggle.checked = autoDj.enabled;
    syncMetaUi();
    showToast(autoDj.enabled ? 'Auto DJ ON' : 'Auto DJ paused', 1400);
  });
  els.dockWet?.addEventListener('input', (e) => {
    autoDj?.notifyManualInteraction();
    engine.setVisualModuleMix(parseFloat(e.target.value) / 100);
  });
  els.modMixSlider?.addEventListener('input', (e) => {
    autoDj?.notifyManualInteraction();
    engine.setVisualModuleMix(parseFloat(e.target.value) / 100);
  });
  els.modParams?.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-mod-param]');
    if (!inp) return;
    autoDj?.notifyManualInteraction();
    const key = inp.dataset.modParam;
    const val = parseFloat(inp.value);
    engine.setVisualModuleParam(key, val);
    const out = inp.parentElement?.querySelector('output');
    if (out) out.textContent = String(Math.round(val));
  });
  const bindModPillClicks = (el) => {
    el?.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-mod-id]');
      if (!b) return;
      autoDj?.notifyManualInteraction();
      engine.setVisualModule(b.dataset.modId).then(() => showToast(`FX Module: ${engine.activeModMeta?.name || b.dataset.modId}`, 1600));
    });
  };
  bindModPillClicks(els.dockModPills);
  bindModPillClicks(els.drawerModPills);

  // Interactive XY drag directly on full-screen Module canvas!
  const applyModuleCanvasPtr = (ev) => {
    if (!els.moduleCanvas) return;
    const rect = els.moduleCanvas.getBoundingClientRect();
    const ux = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
    const uy = Math.max(0, Math.min(1, 1 - (ev.clientY - rect.top) / Math.max(1, rect.height)));
    autoDj?.notifyManualInteraction();
    engine.setVisualModuleXY(ux, uy);
  };
  els.moduleCanvas?.addEventListener('pointerdown', (ev) => {
    draggingModule = true;
    applyModuleCanvasPtr(ev);
  });
  window.addEventListener('pointermove', (ev) => {
    if (draggingModule) applyModuleCanvasPtr(ev);
  });
  window.addEventListener('pointerup', () => { draggingModule = false; });

  // Endless Radio & Auto DJ buttons inside drawer.
  els.startRadioBtn?.addEventListener('click', async () => {
    userChoseMode = 'radio';
    entered = true;
    els.startOverlay.hidden = true;
    await engine.init(true);
    tvFeed?.start();
    showToast('Starting Endless Radio DJ Show…', 2400);
    await engine.startRadioMode({ filter: els.radioFilterSel?.value || 'music', autoPlay: true, fromGesture: true });
    syncMetaUi();
  });
  els.radioPrevBtn?.addEventListener('click', async () => { autoDj?.notifyManualInteraction(); await engine.prevRadioTrack(); });
  els.radioNextBtn?.addEventListener('click', async () => { autoDj?.notifyManualInteraction(); await engine.nextRadioTrack(3.2); });
  els.radioFilterSel?.addEventListener('change', (e) => { engine.setRadioFilter(e.target.value); showToast(`Radio pool: ${e.target.value}`); });
  els.autoDjToggle?.addEventListener('change', (e) => { autoDj?.setEnabled(e.target.checked); syncMetaUi(); });
  els.autoModToggle?.addEventListener('change', (e) => { autoDj?.setAutoRotateModule(e.target.checked); });
  els.autoCamToggle?.addEventListener('change', (e) => { autoDj?.setAutoCam(e.target.checked); });
  if (els.camBtn) {
    els.camBtn.addEventListener('click', () => {
      autoDj?.notifyManualInteraction();
      const idx = (CAM_ORDER.indexOf(cameraMode) + 1) % CAM_ORDER.length;
      setCameraMode(CAM_ORDER[idx]);
    });
  }
  if (els.camSelect) {
    els.camSelect.addEventListener('change', (e) => {
      autoDj?.notifyManualInteraction();
      setCameraMode(e.target.value);
    });
  }
  if (els.actionRailToggle) {
    els.actionRailToggle.addEventListener('click', () => setRailCollapsed(!railCollapsed));
  }
  if (els.railDrop) {
    els.railDrop.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (engine.dropState === 'wait') engine.triggerDropHit();
      else engine.setGlassPad(true, 0.5, 0.5);
    });
  }
  if (els.railSing) {
    els.railSing.addEventListener('pointerdown', (e) => { e.preventDefault(); engine.setSingIt(true); });
    els.railSing.addEventListener('pointerup', () => engine.setSingIt(false));
    els.railSing.addEventListener('pointerleave', () => engine.setSingIt(false));
  }
  els.actionRail?.querySelectorAll('[data-rail-fx]').forEach((b) => {
    const fx = b.dataset.railFx;
    const set = (on) => {
      if (fx === 'echo') engine.setEcho(on);
      else if (fx === 'roll') engine.setRoll(on);
      else if (fx === 'sweep') engine.setSweep(on);
      if (on && stage) stage.triggerHandPad(fx);
    };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
    b.addEventListener('pointerup', () => set(false));
    b.addEventListener('pointerleave', () => set(false));
  });
  els.actionRail?.querySelectorAll('[data-rail-pad]').forEach((b) => {
    b.addEventListener('click', () => {
      engine.triggerPad(b.dataset.railPad);
      if (stage) stage.triggerHandPad(b.dataset.railPad);
    });
  });

  // Song & Studio Sync.
  els.reloadStudioBtn.addEventListener('click', async () => {
    showToast('Syncing unmuted tracks from Studio…', 3000);
    const gotFresh = await new Promise((resolve) => {
      pendingRefreshResolve = resolve;
      engine.requestStudioRefresh();
      window.setTimeout(() => {
        if (pendingRefreshResolve === resolve) {
          pendingRefreshResolve = null;
          resolve(false);
        }
      }, 12000);
    });
    if (!gotFresh) {
      const res = await engine.loadFromStudioHandoff(entered);
      if (res) showToast(`Synced unmuted tracks: ${res.title}`);
      else showToast('Open a session in Studio and click DJ Stage to sync.');
    }
  });
  els.loadFileBtn.addEventListener('click', () => els.fileInput.click());
  els.fileInput.addEventListener('change', () => {
    const f = els.fileInput.files?.[0];
    els.fileInput.value = '';
    if (f) handleAudioFile(f);
  });
  els.demoGrid.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button[data-demo]');
    if (!b) return;
    await engine.loadDemo(b.dataset.demo, entered);
    showToast(`Loaded ${engine.trackTitle}`);
  });

  // Transport & BPM.
  els.playBtn.addEventListener('click', async () => { await engine.init(true); engine.togglePlay(); });
  els.restartBtn.addEventListener('click', () => engine.restart());
  els.brakeBtn.addEventListener('pointerdown', () => engine.setBrake(true));
  els.brakeBtn.addEventListener('pointerup', () => engine.setBrake(false));
  els.spinbackBtn.addEventListener('click', () => { engine.triggerPad('backspin'); });
  els.bpmInput.addEventListener('change', () => engine.setBpm(parseFloat(els.bpmInput.value)));
  els.bpmHalfBtn.addEventListener('click', () => engine.multiplyBpm(0.5));
  els.bpmDoubleBtn.addEventListener('click', () => engine.multiplyBpm(2));
  els.tapBpmBtn.addEventListener('click', () => { const b = engine.tapBpm(); els.bpmInput.value = String(b); });

  // Mixer.
  els.modeIsoBtn.addEventListener('click', () => engine.setMixerMode('isolator'));
  els.modeStemsBtn.addEventListener('click', () => engine.setMixerMode('stems'));
  els.chInputs.forEach((inp, i) => {
    inp.addEventListener('input', () => engine.setChannelGain(i, parseFloat(inp.value)));
    inp.addEventListener('dblclick', () => { inp.value = '1'; engine.setChannelGain(i, 1); });
  });
  els.masterGain.addEventListener('input', () => {
    const v = parseFloat(els.masterGain.value);
    engine.setMasterGain(v);
    els.masterVal.textContent = `${Math.round(v * 100)}%`;
  });

  // Touch-friendly Performance Pads in drawer.
  els.padBuildDrop.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (engine.dropState === 'wait') engine.triggerDropHit();
    else engine.setGlassPad(true, 0.5, 0.5);
  });
  window.addEventListener('pointerup', () => {
    if (engine.fx.glassDown && !draggingGlass) engine.setGlassPad(false, engine.fx.glassX, engine.fx.glassY);
  });
  els.padSingIt.addEventListener('pointerdown', (e) => { e.preventDefault(); engine.setSingIt(true); });
  els.padSingIt.addEventListener('pointerup', () => engine.setSingIt(false));
  els.padSingIt.addEventListener('pointerleave', () => engine.setSingIt(false));

  els.drawer.querySelectorAll('[data-fx]').forEach((b) => {
    const fx = b.dataset.fx;
    const set = (on) => {
      if (fx === 'echo') engine.setEcho(on);
      else if (fx === 'roll') engine.setRoll(on);
      else if (fx === 'sweep') engine.setSweep(on);
      if (on && stage) stage.triggerHandPad(fx);
    };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
    b.addEventListener('pointerup', () => set(false));
    b.addEventListener('pointerleave', () => set(false));
  });
  els.drawer.querySelectorAll('[data-pad]').forEach((b) => {
    b.addEventListener('click', () => {
      engine.triggerPad(b.dataset.pad);
      if (stage) stage.triggerHandPad(b.dataset.pad);
    });
  });

  // Show settings.
  els.vibeSelect.addEventListener('change', (e) => engine.setVibeOverride(e.target.value));
  els.qualitySelect?.addEventListener('change', (e) => {
    const eff = stage?.setQuality(e.target.value);
    showToast(`Render quality: ${String(eff || e.target.value).toUpperCase()}`, 1800);
  });
  els.screenModeSelect?.addEventListener('change', (e) => {
    const mode = e.target.value;
    tvFeed?.start();
    tvFeed?.setMode(mode);
    showToast(mode === 'split' ? 'Screens: Split Broadcast (TV + Visuals)' : (mode === 'tv' ? 'Screens: LYGO TV Live (Silent)' : (mode === 'visuals' ? 'Screens: Visualizers Only' : 'Screens: Auto Mix (Visuals + LYGO TV)')), 2200);
  });
  els.nextTvBtn?.addEventListener('click', async () => {
    tvFeed?.start();
    if (els.screenModeSelect && els.screenModeSelect.value === 'visuals') els.screenModeSelect.value = 'mix';
    const ch = await tvFeed?.nextChannel();
    if (ch) showToast(`Tuning silent TV: ${ch.title}`, 2200);
  });
  els.nextVisBtn?.addEventListener('click', () => {
    if (tvFeed && tvFeed.mode === 'tv') {
      tvFeed.setMode('mix');
      if (els.screenModeSelect) els.screenModeSelect.value = 'mix';
    }
    const vis = stage?.nextWallVisualizer();
    if (vis) showToast(`Screen visual: ${vis.name}`, 2000);
  });
  els.reducedFlashToggle.addEventListener('change', (e) => setReducedFlash(e.target.checked));

  // Recording.
  els.recBtn.addEventListener('click', async () => {
    await engine.init(true);
    if (engine.recording) engine.stopRecording();
    else engine.startRecording();
  });
  els.downloadWavBtn.addEventListener('click', () => {
    if (!engine.lastRecorded) return;
    const url = URL.createObjectURL(engine.lastRecorded.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = engine.lastRecorded.filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(`Downloaded ${engine.lastRecorded.filename}`);
  });
  els.sendStudioBtn.addEventListener('click', async () => {
    const ok = await engine.sendRecordedSetToStudio();
    if (ok) showToast('Sent live set back to Studio track!');
    else showToast('Record a live set first.');
  });

  // 3D Stage Pointer Interaction (XY Glass Pad, 3D Pads, 3D Faders, Free-Look & Zoom).
  els.stageCanvas.addEventListener('pointerdown', async (ev) => {
    if (!entered) return;
    autoDj?.notifyManualInteraction();
    if (ev.button === 2 || lookHeld) {
      draggingLook = true;
      lastLookX = ev.clientX; lastLookY = ev.clientY;
      return;
    }
    const hit = stage.hitTest(ev.clientX, ev.clientY);
    if (!hit) {
      draggingLook = true;
      lastLookX = ev.clientX; lastLookY = ev.clientY;
      return;
    }
    if (hit.control === 'glass') {
      draggingGlass = true;
      engine.setGlassPad(true, hit.x, hit.y);
    } else if (hit.control === 'pad') {
      const id = hit.id;
      stage.triggerHandPad(id);
      if (id === 'echo') { activeDragPad = 'echo'; engine.setEcho(true); }
      else if (id === 'roll') { activeDragPad = 'roll'; engine.setRoll(true); }
      else if (id === 'sweep') { activeDragPad = 'sweep'; engine.setSweep(true); }
      else engine.triggerPad(id);
    } else if (hit.control === 'fader') {
      draggingFaderCh = hit.channel;
      faderStartY = ev.clientY;
      faderStartVal = engine.channelGains[hit.channel];
    } else if (hit.control === 'jog') {
      engine.triggerPad('backspin');
    }
  });

  window.addEventListener('pointermove', (ev) => {
    if (draggingGlass && stage) {
      const hit = stage.hitTest(ev.clientX, ev.clientY);
      const x = hit && hit.control === 'glass' ? hit.x : Math.max(0, Math.min(1, (ev.clientX / window.innerWidth - 0.55) * 3));
      const y = hit && hit.control === 'glass' ? hit.y : Math.max(0, Math.min(1, (ev.clientY / window.innerHeight - 0.55) * 3));
      engine.setGlassPad(true, x, y);
    } else if (draggingFaderCh >= 0) {
      const dy = (faderStartY - ev.clientY) / 110;
      const val = Math.max(0, Math.min(1.35, faderStartVal + dy));
      engine.setChannelGain(draggingFaderCh, val);
      if (els.chInputs[draggingFaderCh]) els.chInputs[draggingFaderCh].value = String(val);
    } else if (draggingLook) {
      curLookYaw = Math.max(-0.85, Math.min(0.85, curLookYaw - (ev.clientX - lastLookX) * 0.0045));
      curLookPitch = Math.max(-0.35, Math.min(0.42, curLookPitch - (ev.clientY - lastLookY) * 0.0038));
      lastLookX = ev.clientX; lastLookY = ev.clientY;
      stage.setLookOffset(curLookYaw, curLookPitch);
    }
  });

  window.addEventListener('pointerup', () => {
    if (draggingGlass) {
      draggingGlass = false;
      engine.setGlassPad(false, engine.fx.glassX, engine.fx.glassY);
    }
    if (activeDragPad) {
      if (activeDragPad === 'echo') engine.setEcho(false);
      else if (activeDragPad === 'roll') engine.setRoll(false);
      else if (activeDragPad === 'sweep') engine.setSweep(false);
      activeDragPad = null;
    }
    draggingFaderCh = -1;
    if (draggingLook) {
      draggingLook = false;
      if (!lookHeld) {
        curLookYaw = 0; curLookPitch = 0;
        stage.resetLook();
      }
    }
  });

  els.stageCanvas.addEventListener('wheel', (ev) => {
    if (stage) stage.adjustZoom(ev.deltaY);
  }, { passive: true });
  els.stageCanvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  // Drag & Drop Audio Files anywhere!
  window.addEventListener('dragover', (ev) => {
    ev.preventDefault();
    els.dropOverlay.hidden = false;
  });
  window.addEventListener('dragleave', (ev) => {
    if (!ev.relatedTarget) els.dropOverlay.hidden = true;
  });
  window.addEventListener('drop', (ev) => {
    ev.preventDefault();
    els.dropOverlay.hidden = true;
    const f = ev.dataTransfer?.files?.[0];
    if (f) handleAudioFile(f);
  });

  // Keyboard bindings.
  window.addEventListener('keydown', (ev) => {
    const tag = ev.target?.tagName?.toLowerCase() || '';
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if (ev.key === 'Tab') {
      ev.preventDefault();
      setDrawerOpen(!drawerOpen);
      return;
    }
    if (ev.repeat) return;
    const k = String(ev.key || '').toLowerCase();
    if (k === 'v') { lookHeld = true; return; }
    if (k === 'c') {
      autoDj?.notifyManualInteraction();
      const idx = (CAM_ORDER.indexOf(cameraMode) + 1) % CAM_ORDER.length;
      setCameraMode(CAM_ORDER[idx]);
      return;
    }
    if (k === 'm') {
      setCameraMode(cameraMode === 'module' ? lastNonModuleCam : 'module');
      return;
    }
    if (k === 't') {
      tvFeed?.start();
      if (els.screenModeSelect && els.screenModeSelect.value === 'visuals') els.screenModeSelect.value = 'mix';
      tvFeed?.nextChannel().then((ch) => { if (ch) showToast(`Tuning silent TV: ${ch.title}`, 2200); });
      return;
    }
    if (k === 'f' && !ev.ctrlKey && !ev.metaKey) {
      // Allow F for CROWD pad during play; fullscreen via button or Alt+F.
      if (ev.altKey) { toggleFullscreen(); return; }
    }
    if (k === ' ') {
      ev.preventDefault();
      if (!entered) { els.enterBtn.click(); return; }
      if (engine.dropState === 'wait') engine.triggerDropHit();
      else engine.setGlassPad(true, 0.5, 0.5);
    } else if (ev.key === 'Shift') {
      engine.setSingIt(true);
    } else if (k === '1') { engine.setEcho(true); stage?.triggerHandPad('echo'); }
    else if (k === '2') { engine.setRoll(true); stage?.triggerHandPad('roll'); }
    else if (k === '3') { engine.setSweep(true); stage?.triggerHandPad('sweep'); }
    else if (k === 'a') { engine.triggerPad('kick'); stage?.triggerHandPad('kick'); }
    else if (k === 'd') { engine.triggerPad('snare'); stage?.triggerHandPad('snare'); }
    else if (k === 'f') { engine.triggerPad('crowd'); stage?.triggerHandPad('crowd'); }
    else if (k === 'g') { engine.triggerPad('hey'); stage?.triggerHandPad('hey'); }
    else if (k === 'q') { engine.triggerPad('co2'); stage?.triggerHandPad('co2'); }
    else if (k === 'e') { engine.triggerPad('fire'); stage?.triggerHandPad('fire'); }
    else if (k === 'r') { engine.triggerPad('backspin'); }
  });

  window.addEventListener('keyup', (ev) => {
    const k = String(ev.key || '').toLowerCase();
    if (k === 'v') {
      lookHeld = false;
      curLookYaw = 0; curLookPitch = 0;
      stage?.resetLook();
    } else if (k === ' ') {
      if (engine.fx.glassDown) engine.setGlassPad(false, engine.fx.glassX, engine.fx.glassY);
    } else if (ev.key === 'Shift') {
      engine.setSingIt(false);
    } else if (k === '1') engine.setEcho(false);
    else if (k === '2') engine.setRoll(false);
    else if (k === '3') engine.setSweep(false);
  });
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch (e) { /* blocked */ }
}

// Public inspection & QA handle.
window.__EP_DJ_STAGE__ = {
  getState: () => ({
    entered,
    drawerOpen,
    cameraMode,
    railCollapsed,
    autoDjEnabled: autoDj ? autoDj.enabled : false,
    showDirector: autoDj ? autoDj.getState() : null,
    visualModule: engine.getVisualModuleState().id,
    meta: engine.getMeta(),
    telemetry: lastTelemetry ? {
      playing: lastTelemetry.playing,
      pos: lastTelemetry.pos,
      bpm: lastTelemetry.bpm,
      rms: lastTelemetry.rms,
      bass: lastTelemetry.bass,
      vibe: lastTelemetry.vibe,
      jumpDrive: lastTelemetry.jumpDrive,
      swayDrive: lastTelemetry.swayDrive,
      lighterDrive: lastTelemetry.lighterDrive,
      kickPunch: lastTelemetry.kickPunch,
      audioActive: lastTelemetry.audioActive,
      beatPresence: lastTelemetry.beatPresence,
      kickPulseId: lastTelemetry.kickPulseId,
      snarePulseId: lastTelemetry.snarePulseId,
      timeSinceKick: lastTelemetry.timeSinceKick,
      energyAvg: lastTelemetry.energyAvg,
      waveEnergy: lastTelemetry.waveEnergy,
      crowdEnergy: lastTelemetry.crowdEnergy,
      crowdHype: lastTelemetry.crowdHype,
      crowdMood: lastTelemetry.crowdMood,
      grooveDrive: lastTelemetry.grooveDrive,
      tension: lastTelemetry.tension,
      dropState: lastTelemetry.dropState,
      cleanDrops: lastTelemetry.cleanDrops,
      singIt: lastTelemetry.singIt,
      fireAmount: lastTelemetry.fireAmount,
      co2Amount: lastTelemetry.co2Amount,
      echo: lastTelemetry.echo,
      roll: lastTelemetry.roll,
      sweep: lastTelemetry.sweep
    } : null,
    diagnostics: stage ? stage.getDiagnostics() : null
  }),
  enter: async () => { if (!entered) { await engine.init(true); entered = true; els.startOverlay.hidden = true; engine.play(); } },
  loadDemo: (id) => engine.loadDemo(id, true),
  loadTestSignal: (kind) => engine.loadSyntheticTestBuffer(kind),
  setGlassPad: (down, x, y) => engine.setGlassPad(down, x, y),
  forceTension: (v) => { engine.tension = v; engine.dropState = 'build'; engine.fx.glassDown = true; },
  triggerDropHit: () => engine.triggerDropHit(),
  triggerShowCue: (cue) => {
    if (!cue) return;
    if (cue.type === 'auto-drop') engine.triggerVisualAccent(cue.peak ? 'drop-visual' : 'co2');
    stage?.triggerShowCue(cue);
  },
  setSingIt: (on) => engine.setSingIt(on),
  triggerPad: (id) => { engine.triggerPad(id); stage?.triggerHandPad(id); },
  setFx: (fx, on) => {
    if (fx === 'echo') engine.setEcho(on);
    else if (fx === 'roll') engine.setRoll(on);
    else if (fx === 'sweep') engine.setSweep(on);
    if (on) stage?.triggerHandPad(fx);
  },
  toggleDrawer: (open) => setDrawerOpen(open === undefined ? !drawerOpen : !!open),
  setCameraMode: (m) => { autoDj?.notifyManualInteraction(); setCameraMode(m, true); if (stage && m !== 'module') stage.setCameraMode(m, true); },
  setLookOffset: (yaw, pitch) => { if (stage) { stage.setLookOffset(yaw, pitch); stage.lookYaw = yaw; stage.lookPitch = pitch; } },
  resetLook: () => { if (stage) { stage.resetLook(); stage.lookYaw = 0; stage.lookPitch = 0; } },
  startRadio: (opts) => engine.startRadioMode(opts || { filter: 'music', autoPlay: true }),
  nextRadioTrack: (fade) => engine.nextRadioTrack(fade || 0.6),
  setVisualModule: (id, mix) => engine.setVisualModule(id, null, mix),
  setWallVisualizer: (v) => stage ? stage.setWallVisualizer(v) : null,
  getWallVisualizers: () => stage ? stage.getWallVisualizers() : [],
  setScreenMode: (m) => { tvFeed?.start(); tvFeed?.setMode(m); if (els.screenModeSelect) els.screenModeSelect.value = m; },
  setTvLayout: (l) => { if (tvFeed) tvFeed.setLayout(l); },
  nextTvChannel: () => { tvFeed?.start(); return tvFeed?.nextChannel(); },
  getTvState: () => tvFeed ? tvFeed.getState() : null,
  setQuality: (q) => { const eff = stage?.setQuality(q); if (els.qualitySelect) els.qualitySelect.value = q; return eff; },
  showNowBanner: (title, bpm, vibe, scr) => showNowPlayingBanner(title, bpm, vibe, scr),
  setMoonPhase: (p) => { if (stage) stage.setMoonPhase(p); },
  triggerFirework: () => { if (stage) stage.spawnFireworkBurst(); },
  setAutoDj: (on) => { if (autoDj) { autoDj.setEnabled(on); if (els.autoDjToggle) els.autoDjToggle.checked = !!on; } },
  getModuleList: () => VISUAL_FX_CATALOG.map((m) => m.id),
  setRailCollapsed: (c) => setRailCollapsed(c),
  setVibeOverride: (v) => { engine.setVibeOverride(v); if (els.vibeSelect) els.vibeSelect.value = v; },
  setReducedFlash,
  startRecording: () => engine.startRecording(),
  stopRecording: () => engine.stopRecording(),
  getDemos: () => DEMO_TRACKS
};

boot().catch((err) => {
  console.error('[DJ Stage] fatal boot error', err);
  if (els.startSource) els.startSource.textContent = 'WebGL or Web Audio failed to initialize.';
});
