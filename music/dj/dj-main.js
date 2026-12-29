/* Excavationpro Studio v2.4.2 — Live DJ Stage Controller */
import { DJAudioEngine, DEMO_TRACKS } from './audio-engine.js?v=2.4.2';
import { DJStage3D } from './stage-3d.js?v=2.4.2';
import { DJHudArc } from './hud-arc.js?v=2.4.2';

const $ = (id) => document.getElementById(id);

const els = {
  stageCanvas: $('djStageCanvas'),
  hudCanvas: $('djHudCanvas'),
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
      syncMetaUi();
    } else if (type === 'recording') {
      syncRecordingUi(payload);
    }
  }
});

let stage = null;
let hud = null;
let rafId = 0;
let drawerOpen = false;
let toastTimer = 0;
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
const CAM_ORDER = ['stage', 'pov', 'wide'];
const CAM_LABELS = { stage: 'Stage', pov: 'POV', wide: 'Wide' };
let cameraMode = 'stage';
let railCollapsed = false;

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
  cameraMode = next;
  if (stage) stage.setCameraMode(next, false);
  if (els.camBtn) {
    const lbl = els.camBtn.querySelector('span');
    if (lbl) lbl.textContent = `Cam: ${CAM_LABELS[next]}`;
  }
  if (els.camSelect && els.camSelect.value !== next) els.camSelect.value = next;
  if (!silent) showToast(`Camera: ${CAM_LABELS[next]}`, 1400);
}

function showToast(msg, ms = 2400) {
  if (!els.toast) return;
  els.toast.textContent = msg;
  els.toast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { els.toast.hidden = true; }, ms);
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
    const srcLabel = m.source === 'studio' ? 'Studio Unmuted Session' : (m.source === 'file' ? 'Local Audio File' : 'Built-in Demo');
    els.drawerSourceMeta.textContent = `${srcLabel} · ${Math.round(m.bpm)} BPM · ${m.subtitle}`;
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
  if (stage) stage.render(t);
  if (hud) hud.render(t);

  // Update minimal top-left DOM HUD gently.
  if (els.vibeBadge) els.vibeBadge.textContent = String(t.vibe).toUpperCase();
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

async function boot() {
  stage = new DJStage3D(els.stageCanvas, { reducedFlash: false, density: 'high' });
  hud = new DJHudArc(els.hudCanvas);
  setRailCollapsed(window.innerWidth <= 720);
  setCameraMode('stage', true);

  window.addEventListener('resize', () => {
    if (stage) stage.resize();
    if (hud) hud.resize();
  });

  // Always check for an active Studio unmuted-track handoff BEFORE starting the heavy 3D loop
  // so multi-minute songs load instantaneously from IndexedDB without frame contention!
  let loaded = null;
  try { loaded = await engine.loadFromStudioHandoff(false); } catch (e) { loaded = null; }
  if (!loaded) {
    try { await engine.loadDemo('knock', false); } catch (e) { console.error(e); }
  }
  syncMetaUi();

  // Start animation loop now that the song is ready behind the start card!
  rafId = requestAnimationFrame(tick);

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

  bindEvents();
}

let pendingRefreshResolve = null;

function bindEvents() {
  // Start overlay.
  els.enterBtn.addEventListener('click', async () => {
    setReducedFlash(els.startReducedFlash.checked);
    await engine.init();
    entered = true;
    els.startOverlay.hidden = true;
    engine.play();
    showToast('Hold Glass Pad or Space to build · Release in Gold · Hit on 4!', 3600);
  });
  els.startReducedFlash.addEventListener('change', (e) => setReducedFlash(e.target.checked));

  // Drawer, Camera & Left Action Rail toggles.
  els.controlsTabBtn.addEventListener('click', () => setDrawerOpen(!drawerOpen));
  els.drawerClose.addEventListener('click', () => setDrawerOpen(false));
  els.playPill.addEventListener('click', async () => { await engine.init(); entered = true; els.startOverlay.hidden = true; engine.togglePlay(); });
  els.fullscreenBtn.addEventListener('click', toggleFullscreen);
  if (els.camBtn) {
    els.camBtn.addEventListener('click', () => {
      const idx = (CAM_ORDER.indexOf(cameraMode) + 1) % CAM_ORDER.length;
      setCameraMode(CAM_ORDER[idx]);
    });
  }
  if (els.camSelect) {
    els.camSelect.addEventListener('change', (e) => setCameraMode(e.target.value));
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
  els.playBtn.addEventListener('click', async () => { await engine.init(); engine.togglePlay(); });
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
  els.reducedFlashToggle.addEventListener('change', (e) => setReducedFlash(e.target.checked));

  // Recording.
  els.recBtn.addEventListener('click', async () => {
    await engine.init();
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
      const idx = (CAM_ORDER.indexOf(cameraMode) + 1) % CAM_ORDER.length;
      setCameraMode(CAM_ORDER[idx]);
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
      energyAvg: lastTelemetry.energyAvg,
      crowdEnergy: lastTelemetry.crowdEnergy,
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
  enter: async () => { if (!entered) { await engine.init(); entered = true; els.startOverlay.hidden = true; engine.play(); } },
  loadDemo: (id) => engine.loadDemo(id, true),
  setGlassPad: (down, x, y) => engine.setGlassPad(down, x, y),
  forceTension: (v) => { engine.tension = v; engine.dropState = 'build'; engine.fx.glassDown = true; },
  triggerDropHit: () => engine.triggerDropHit(),
  setSingIt: (on) => engine.setSingIt(on),
  triggerPad: (id) => { engine.triggerPad(id); stage?.triggerHandPad(id); },
  setFx: (fx, on) => {
    if (fx === 'echo') engine.setEcho(on);
    else if (fx === 'roll') engine.setRoll(on);
    else if (fx === 'sweep') engine.setSweep(on);
    if (on) stage?.triggerHandPad(fx);
  },
  toggleDrawer: (open) => setDrawerOpen(open === undefined ? !drawerOpen : !!open),
  setCameraMode: (m) => { setCameraMode(m, true); if (stage) stage.setCameraMode(m, true); },
  setLookOffset: (yaw, pitch) => { if (stage) { stage.setLookOffset(yaw, pitch); stage.lookYaw = yaw; stage.lookPitch = pitch; } },
  resetLook: () => { if (stage) { stage.resetLook(); stage.lookYaw = 0; stage.lookPitch = 0; } },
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
