/* Excavationpro Studio — Music Architect
   Local-first browser audio workstation. No dependencies beyond JSZip for project archives.
   The engine is Web Audio; the editor is deliberately a small, inspectable state machine. */
(function () {
  'use strict';

  const PROJECT_VERSION = 4;
  const SESSION_FORMAT = 'excavationpro-studio-session';
  const DB_NAME = 'epstudio';
  const DB_VERSION = 1;
  const INSPECTOR_PREF_KEY = 'epstudioInspectorCollapsed';
  const VAULT_DB_NAME = 'epstudio-clips';
  const VAULT_DB_VERSION = 1;
  const VAULT_FORMAT = 'excavationpro-studio-clip-vault';
  const VAULT_VERSION = 1;
  const CLIP_MIN = 0.05;
  const MAX_FADE = 3600;
  const EQ_BAND_DEFAULTS = [
    { name: 'Bass', freq: 80, q: 0.8 },
    { name: 'Low-mid', freq: 250, q: 1.0 },
    { name: 'High-mid', freq: 1600, q: 1.0 },
    { name: 'Treble', freq: 8000, q: 0.8 }
  ];
  const MAX_HISTORY = 60;
  const MIDI_INSTRUMENT_IDS = ['piano', 'epiano', 'guitar', 'strings', 'pad', 'bass', 'pluck', 'lead', 'drums'];
  const MIDI_DEFAULT_INSTRUMENT = 'epiano';
  const MIDI_NOTE_MIN = 0.01;
  const MIDI_MAX_NOTES_PER_CLIP = 4096;
  const MIDI_EDITOR_LOW = 24;
  const MIDI_EDITOR_HIGH = 96;
  const TRACK_COLORS = ['#e4ae61', '#61d5ce', '#8aa2e6', '#e38278', '#b6c4a8'];
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const STUDIO_MODE = (() => {
    try { return new URLSearchParams(window.location.search).get('studio') === '1'; } catch (error) { return false; }
  })();
  const LAME_SRC = '/music/vendor/lamejs.iife.js';
  const BPM_TOLERANCE_DEFAULT = 1;
  const BPM_MIN = 30;
  const BPM_MAX = 300;
  const ZOOM_MIN = 16;
  const ZOOM_MAX = 400;
  const MODULE_REGISTRY_FILE = 'modules/index.json';
  const MODULE_CATEGORY_LABELS = {
    tuner: 'Tuner',
    voice: 'Voice',
    turntable: 'Turntable',
    wave: 'Wave',
    synth: 'Synth',
    master: 'Master',
    morph: 'Morph',
    utility: 'Utility'
  };
  const AUTOMATION_TARGETS = {
    volume: { scope: 'track', label: 'Volume', min: 0, max: 1.2, fallback: 0.8, unit: 'gain', color: '#e4ae61' },
    pan: { scope: 'track', label: 'Pan', min: -1, max: 1, fallback: 0, unit: 'pan', color: '#61d5ce' },
    reverb: { scope: 'track', label: 'Reverb send', min: 0, max: 1, fallback: 0, unit: 'percent', color: '#8aa2e6' },
    delay: { scope: 'track', label: 'Delay send', min: 0, max: 1, fallback: 0, unit: 'percent', color: '#e38278' },
    masterVolume: { scope: 'master', label: 'Master volume', min: 0, max: 1.2, fallback: 0.82, unit: 'gain', color: '#e4ae61' }
  };
  const AUTOMATION_TRACK_TARGETS = ['volume', 'pan', 'reverb', 'delay'];
  const MAX_AUTOMATION_POINTS = 512;

  const $ = (id) => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const num = (v, fallback = 0) => {
    const n = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const clampNum = (v, lo, hi, fallback) => {
    const n = num(v, fallback);
    return clamp(n, lo, hi);
  };
  const deepClone = (value) => JSON.parse(JSON.stringify(value));
  let idCounter = 0;
  const newId = (prefix) => {
    idCounter += 1;
    return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  };
  const safeId = (value, prefix) => {
    const s = String(value == null ? '' : value);
    return /^[A-Za-z0-9_-]{1,96}$/.test(s) ? s : newId(prefix);
  };
  const fileBase = (name) => String(name || 'audio').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 54) || 'Audio';
  const slugify = (name) => {
    const base = String(name || 'excavationpro-session')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s.-]+/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
    return base.slice(0, 64) || 'excavationpro-session';
  };
  const formatDb = (gain) => {
    if (gain <= 0.00001) return '-∞ dB';
    const db = 20 * Math.log10(gain);
    return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
  };
  const formatPan = (pan) => {
    if (Math.abs(pan) < 0.005) return 'C';
    return pan < 0 ? `L ${Math.round(-pan * 100)}` : `R ${Math.round(pan * 100)}`;
  };
  const formatPercent = (value) => `${Math.round(value * 100)}%`;
  const formatSeconds = (v) => (v < 0.1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
  const formatTime = (seconds, decimals = 1) => {
    let sec = num(seconds, 0);
    if (sec < 0) sec = 0;
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const frac = decimals ? Math.round((sec - Math.floor(sec)) * 10) % 10 : 0;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${decimals ? `.${frac}` : ''}`;
    return `${m}:${String(s).padStart(2, '0')}${decimals ? `.${frac}` : ''}`;
  };
  const formatMs = (seconds) => `${Math.round(seconds * 1000)} ms`;
  const formatHz = (hz) => (hz < 1000 ? `${Math.round(hz)} Hz` : `${(hz / 1000).toFixed(2).replace(/\.?0+$/, '')} kHz`);
  const eqFrequencyToSlider = (hz) => clamp(Math.log(clampNum(hz, 20, 20000, 1000) / 20) / Math.log(1000), 0, 1) * 1000;
  const eqSliderToFrequency = (value) => 20 * Math.pow(1000, clampNum(value, 0, 1000, 0) / 1000);
  const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  const midiToName = (midi) => `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
  const dbToGain = (db) => Math.pow(10, db / 20);
  const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  const formatBytes = (bytes) => {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '—';
    const units = ['B', 'KB', 'MB', 'GB'];
    const idx = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
    const value = n / Math.pow(1024, idx);
    return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
  };
  const formatBpmValue = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    const rounded = Math.round(n * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };
  const formatBpmDelta = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n) || Math.abs(n) < 0.05) return '';
    const rounded = Math.round(Math.abs(n) * 10) / 10;
    if (rounded === 0) return '';
    return `${n > 0 ? '+' : '−'}${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}`;
  };

  // ------------------------------------------------------------
  // DOM references
  // ------------------------------------------------------------
  const el = {
    appLoading: $('appLoading'),
    appBody: $('appBody'),
    inspectorToggle: $('inspectorToggle'),
    projectName: $('projectName'),
    saveStatus: $('saveStatus'),
    returnStartBtn: $('returnStartBtn'),
    playBtn: $('playBtn'),
    recordBtn: $('recordBtn'),
    loopToggle: $('loopToggle'),
    metroToggle: $('metroToggle'),
    barBeat: $('barBeat'),
    timeNow: $('timeNow'),
    timeTotal: $('timeTotal'),
    tempoReadout: $('tempoReadout'),
    masterMeterMini: $('masterMeterMini'),
    exportBtn: $('exportBtn'),
    helpBtn: $('helpBtn'),
    addTrackBtn: $('addTrackBtn'),
    importAudioBtn: $('importAudioBtn'),
    audioInput: $('audioInput'),
    libraryBtn: $('libraryBtn'),
    beatLabBtn: $('beatLabBtn'),
    synthLabBtn: $('synthLabBtn'),
    splitBtn: $('splitBtn'),
    duplicateClipBtn: $('duplicateClipBtn'),
    deleteClipBtn: $('deleteClipBtn'),
    cutClipBtn: $('cutClipBtn'),
    copyClipBtn: $('copyClipBtn'),
    pasteClipBtn: $('pasteClipBtn'),
    popoutBtn: $('popoutBtn'),
    djStageBtn: $('djStageBtn'),
    modeDjStageBtn: $('modeDjStageBtn'),
    modeImportBtn: $('modeImportBtn'),
    modeFullscreenBtn: $('modeFullscreenBtn'),
    exitStudioBtn: $('exitStudioBtn'),
    studioModeBar: $('studioModeBar'),
    snapSelect: $('snapSelect'),
    bpmInput: $('bpmInput'),
    meterSelect: $('meterSelect'),
    undoBtn: $('undoBtn'),
    redoBtn: $('redoBtn'),
    zoomRange: $('zoomRange'),
    zoomLabel: $('zoomLabel'),
    zoomOutBtn: $('zoomOutBtn'),
    zoomInBtn: $('zoomInBtn'),
    newBtn: $('newBtn'),
    cleanAllTracksBtn: $('cleanAllTracksBtn'),
    midiBtn: $('midiBtn'),
    emptyMidiBtn: $('emptyMidiBtn'),
    soundsMidiBtn: $('soundsMidiBtn'),
    soundsAiBtn: $('soundsAiBtn'),
    midiDialog: $('midiDialog'),
    midiNewBars: $('midiNewBars'),
    midiInstrument: $('midiInstrument'),
    midiNewTrackBtn: $('midiNewTrackBtn'),
    midiImportBtn: $('midiImportBtn'),
    midiImportInput: $('midiImportInput'),
    midiExportBtn: $('midiExportBtn'),
    midiInputSelect: $('midiInputSelect'),
    midiInputStatus: $('midiInputStatus'),
    midiEmpty: $('midiEmpty'),
    midiEditor: $('midiEditor'),
    midiClipSelect: $('midiClipSelect'),
    midiSnap: $('midiSnap'),
    midiNewClipBtn: $('midiNewClipBtn'),
    midiQuantizeBtn: $('midiQuantizeBtn'),
    midiAuditionBtn: $('midiAuditionBtn'),
    midiNoteCount: $('midiNoteCount'),
    midiRollWrap: $('midiRollWrap'),
    midiCanvas: $('midiCanvas'),
    midiSelectedLabel: $('midiSelectedLabel'),
    midiNotePitch: $('midiNotePitch'),
    midiNoteStart: $('midiNoteStart'),
    midiNoteLength: $('midiNoteLength'),
    midiNoteVelocity: $('midiNoteVelocity'),
    midiDeleteNoteBtn: $('midiDeleteNoteBtn'),
    midiEditorHint: $('midiEditorHint'),
    midiFooterNote: $('midiFooterNote'),
    midiHelpBtn: $('midiHelpBtn'),
    trackInstrumentSelect: $('trackInstrumentSelect'),
    editMidiClipBtn: $('editMidiClipBtn'),
    midiChannelSection: $('midiChannelSection'),
    midiChannelNote: $('midiChannelNote'),
    aiBtn: $('aiBtn'),
    aiDialog: $('aiDialog'),
    aiStatusCard: $('aiStatusCard'),
    aiStatusTitle: $('aiStatusTitle'),
    aiStatusText: $('aiStatusText'),
    aiPortalLink: $('aiPortalLink'),
    aiRefreshBtn: $('aiRefreshBtn'),
    aiUnlockBtn: $('aiUnlockBtn'),
    aiCopyReceiptBtn: $('aiCopyReceiptBtn'),
    aiLockDetails: $('aiLockDetails'),
    aiWriteGrantRow: $('aiWriteGrantRow'),
    aiAllowWrites: $('aiAllowWrites'),
    aiCopyBriefBtn: $('aiCopyBriefBtn'),
    aiLoadExampleBtn: $('aiLoadExampleBtn'),
    aiConsoleInput: $('aiConsoleInput'),
    aiConsoleRunBtn: $('aiConsoleRunBtn'),
    aiConsoleStatus: $('aiConsoleStatus'),
    aiConsoleOutput: $('aiConsoleOutput'),
    aiAuditList: $('aiAuditList'),
    saveProjectBtn: $('saveProjectBtn'),
    openProjectBtn: $('openProjectBtn'),
    projectInput: $('projectInput'),
    emptyBanner: $('emptyBanner'),
    emptyAddTrackBtn: $('emptyAddTrackBtn'),
    emptyLibraryBtn: $('emptyLibraryBtn'),
    emptyImportBtn: $('emptyImportBtn'),
    emptyBeatBtn: $('emptyBeatBtn'),
    emptySynthBtn: $('emptySynthBtn'),
    arranger: $('arranger'),
    arrangerInner: $('arrangerInner'),
    ruler: $('ruler'),
    loopOverlay: $('loopOverlay'),
    rulerPlayhead: $('rulerPlayhead'),
    rulerLabels: $('rulerLabels'),
    sectionLane: $('sectionLane'),
    sectionRow: $('sectionRow'),
    overviewStrip: $('overviewStrip'),
    overviewMap: $('overviewMap'),
    overviewCanvas: $('overviewCanvas'),
    overviewWindow: $('overviewWindow'),
    tapTempoBtn: $('tapTempoBtn'),
    tracks: $('tracks'),
    playhead: $('playhead'),
    arrangerEmpty: $('arrangerEmpty'),
    sessionStats: $('sessionStats'),
    channelTab: $('channelTab'),
    masterTab: $('masterTab'),
    soundsTab: $('soundsTab'),
    clipsTab: $('clipsTab'),
    bpmTab: $('bpmTab'),
    modulesTab: $('modulesTab'),
    channelPanel: $('channelPanel'),
    masterPanel: $('masterPanel'),
    soundsPanel: $('soundsPanel'),
    clipsPanel: $('clipsPanel'),
    bpmPanel: $('bpmPanel'),
    modulesPanel: $('modulesPanel'),
    clipsCount: $('clipsCount'),
    clipsSaveSelectedBtn: $('clipsSaveSelectedBtn'),
    clipsNewFolderBtn: $('clipsNewFolderBtn'),
    clipsSearchInput: $('clipsSearchInput'),
    clipsFolderChips: $('clipsFolderChips'),
    clipsList: $('clipsList'),
    clipsManageFoldersBtn: $('clipsManageFoldersBtn'),
    clipsExportBtn: $('clipsExportBtn'),
    clipsImportBtn: $('clipsImportBtn'),
    clipsImportInput: $('clipsImportInput'),
    clipMenu: $('clipMenu'),
    clipSaveDialog: $('clipSaveDialog'),
    clipSaveTitle: $('clipSaveTitle'),
    clipSaveNote: $('clipSaveNote'),
    clipSaveName: $('clipSaveName'),
    clipSaveFolder: $('clipSaveFolder'),
    clipSaveTags: $('clipSaveTags'),
    clipSaveInfo: $('clipSaveInfo'),
    clipSaveSubmitBtn: $('clipSaveSubmitBtn'),
    vaultFoldersDialog: $('vaultFoldersDialog'),
    vaultFoldersList: $('vaultFoldersList'),
    vaultFolderAddBtn: $('vaultFolderAddBtn'),
    vaultFolderDialog: $('vaultFolderDialog'),
    vaultFolderTitle: $('vaultFolderTitle'),
    vaultFolderNote: $('vaultFolderNote'),
    vaultFolderName: $('vaultFolderName'),
    vaultFolderSubmitBtn: $('vaultFolderSubmitBtn'),
    confirmDialog: $('confirmDialog'),
    confirmTitle: $('confirmTitle'),
    confirmMessage: $('confirmMessage'),
    confirmOkBtn: $('confirmOkBtn'),
    confirmCancelBtn: $('confirmCancelBtn'),
    bpmAnchorInput: $('bpmAnchorInput'),
    bpmAnchorVal: $('bpmAnchorVal'),
    bpmRangeInput: $('bpmRangeInput'),
    bpmRangeVal: $('bpmRangeVal'),
    bpmRangeNote: $('bpmRangeNote'),
    bpmAuditList: $('bpmAuditList'),
    bpmAlignedCount: $('bpmAlignedCount'),
    bpmFitEligibleCount: $('bpmFitEligibleCount'),
    bpmFitTrackName: $('bpmFitTrackName'),
    bpmFitTrackMeta: $('bpmFitTrackMeta'),
    bpmFitTrackBtn: $('bpmFitTrackBtn'),
    bpmFitAllMeta: $('bpmFitAllMeta'),
    bpmFitAllBtn: $('bpmFitAllBtn'),
    bpmFitWarpInput: $('bpmFitWarpInput'),
    modulesCount: $('modulesCount'),
    modulesRegistryNote: $('modulesRegistryNote'),
    modulesMasterToggle: $('modulesMasterToggle'),
    modulesList: $('modulesList'),
    modulesTrackList: $('modulesTrackList'),
    soundsLibraryBtn: $('soundsLibraryBtn'),
    soundsAddTrackBtn: $('soundsAddTrackBtn'),
    soundsImportBtn: $('soundsImportBtn'),
    soundsBeatBtn: $('soundsBeatBtn'),
    soundsSynthBtn: $('soundsSynthBtn'),
    soundsClipsBtn: $('soundsClipsBtn'),
    channelColor: $('channelColor'),
    channelName: $('channelName'),
    channelMeterBar: $('channelMeterBar'),
    channelEmpty: $('channelEmpty'),
    channelControls: $('channelControls'),
    trackVolume: $('trackVolume'),
    trackVolumeVal: $('trackVolumeVal'),
    trackPan: $('trackPan'),
    trackPanVal: $('trackPanVal'),
    trackMuteBtn: $('trackMuteBtn'),
    trackSoloBtn: $('trackSoloBtn'),
    trackArmBtn: $('trackArmBtn'),
    trackDynamicsBtn: $('trackDynamicsBtn'),
    trackEqBands: $('trackEqBands'),
    trackEqFlatBtn: $('trackEqFlatBtn'),
    trackEqResetBtn: $('trackEqResetBtn'),
    eqResponseCanvas: $('eqResponseCanvas'),
    trackThreshold: $('trackThreshold'),
    trackThresholdVal: $('trackThresholdVal'),
    trackRatio: $('trackRatio'),
    trackRatioVal: $('trackRatioVal'),
    trackAttack: $('trackAttack'),
    trackAttackVal: $('trackAttackVal'),
    trackRelease: $('trackRelease'),
    trackReleaseVal: $('trackReleaseVal'),
    trackReverb: $('trackReverb'),
    trackReverbVal: $('trackReverbVal'),
    trackDelay: $('trackDelay'),
    trackDelayVal: $('trackDelayVal'),
    trackGroupSelect: $('trackGroupSelect'),
    trackNewGroupBtn: $('trackNewGroupBtn'),
    trackGroupNote: $('trackGroupNote'),
    trackAutomationTarget: $('trackAutomationTarget'),
    trackAutomationCount: $('trackAutomationCount'),
    trackAutomationEditBtn: $('trackAutomationEditBtn'),
    trackAutomationClearBtn: $('trackAutomationClearBtn'),
    masterAutomationEditBtn: $('masterAutomationEditBtn'),
    masterAutomationClearBtn: $('masterAutomationClearBtn'),
    masterAutomationCount: $('masterAutomationCount'),
    automationDialog: $('automationDialog'),
    automationTitle: $('automationTitle'),
    automationNote: $('automationNote'),
    automationScope: $('automationScope'),
    automationCount: $('automationCount'),
    automationAddPointBtn: $('automationAddPointBtn'),
    automationClearAllBtn: $('automationClearAllBtn'),
    automationCanvas: $('automationCanvas'),
    automationFooter: $('automationFooter'),
    clipSummary: $('clipSummary'),
    clipControls: $('clipControls'),
    clipGain: $('clipGain'),
    clipGainVal: $('clipGainVal'),
    clipFadeIn: $('clipFadeIn'),
    clipFadeInVal: $('clipFadeInVal'),
    clipFadeInInput: $('clipFadeInInput'),
    clipFadeOut: $('clipFadeOut'),
    clipFadeOutVal: $('clipFadeOutVal'),
    clipFadeOutInput: $('clipFadeOutInput'),
    clipSplitBtn: $('clipSplitBtn'),
    clipDuplicateBtn: $('clipDuplicateBtn'),
    clipReverseBtn: $('clipReverseBtn'),
    clipBounceBtn: $('clipBounceBtn'),
    clipDeleteBtn: $('clipDeleteBtn'),
    clipPitchSemitones: $('clipPitchSemitones'),
    clipPitchSemitonesVal: $('clipPitchSemitonesVal'),
    clipStretchRatio: $('clipStretchRatio'),
    clipStretchRatioVal: $('clipStretchRatioVal'),
    clipApplyStretchBtn: $('clipApplyStretchBtn'),
    clipSnapKey: $('clipSnapKey'),
    clipSnapScale: $('clipSnapScale'),
    clipSnapStrength: $('clipSnapStrength'),
    clipSnapStrengthVal: $('clipSnapStrengthVal'),
    clipSnapGate: $('clipSnapGate'),
    clipPitchSnapBtn: $('clipPitchSnapBtn'),
    trackBounceBtn: $('trackBounceBtn'),
    recCountInSelect: $('recCountInSelect'),
    recAutoPunchBtn: $('recAutoPunchBtn'),
    masterScopeVecBtn: $('masterScopeVecBtn'),
    masterScopeSpecBtn: $('masterScopeSpecBtn'),
    masterScopeCanvas: $('masterScopeCanvas'),
    masterPhaseBar: $('masterPhaseBar'),
    masterPhaseVal: $('masterPhaseVal'),
    refLoadBtn: $('refLoadBtn'),
    refFileInput: $('refFileInput'),
    refAbBtn: $('refAbBtn'),
    refMatchLufsCheck: $('refMatchLufsCheck'),
    refStatus: $('refStatus'),
    clipCutBtn: $('clipCutBtn'),
    clipCopyBtn: $('clipCopyBtn'),
    clipPasteBtn: $('clipPasteBtn'),
    clipSaveToVaultBtn: $('clipSaveToVaultBtn'),
    masterTracksStat: $('masterTracksStat'),
    masterClipsStat: $('masterClipsStat'),
    masterGain: $('masterGain'),
    masterGainVal: $('masterGainVal'),
    masterLimiterBtn: $('masterLimiterBtn'),
    masterMeterBar: $('masterMeterBar'),
    masterBassMonoBtn: $('masterBassMonoBtn'),
    masterLimiterCeiling: $('masterLimiterCeiling'),
    masterLimiterCeilingVal: $('masterLimiterCeilingVal'),
    masterWarmth: $('masterWarmth'),
    masterWarmthVal: $('masterWarmthVal'),
    masterStereoWidth: $('masterStereoWidth'),
    masterStereoWidthVal: $('masterStereoWidthVal'),
    masterGrVal: $('masterGrVal'),
    masterGrBar: $('masterGrBar'),
    masterLufsVal: $('masterLufsVal'),
    masterReverbPreset: $('masterReverbPreset'),
    masterReverbPreDelay: $('masterReverbPreDelay'),
    masterReverbPreDelayVal: $('masterReverbPreDelayVal'),
    masterReverbDamp: $('masterReverbDamp'),
    masterReverbDampVal: $('masterReverbDampVal'),
    masterDelayDivision: $('masterDelayDivision'),
    masterDelayPingPongBtn: $('masterDelayPingPongBtn'),
    masterReverb: $('masterReverb'),
    masterReverbVal: $('masterReverbVal'),
    masterDelayFeedback: $('masterDelayFeedback'),
    masterDelayFeedbackVal: $('masterDelayFeedbackVal'),
    trackSidechainSource: $('trackSidechainSource'),
    trackSidechainAmount: $('trackSidechainAmount'),
    trackSidechainAmountVal: $('trackSidechainAmountVal'),
    trackSidechainRelease: $('trackSidechainRelease'),
    trackSidechainReleaseVal: $('trackSidechainReleaseVal'),
    trackSidechainMeter: $('trackSidechainMeter'),
    mixerBtn: $('mixerBtn'),
    mixerDrawer: $('mixerDrawer'),
    mixerCloseBtn: $('mixerCloseBtn'),
    mixerStrips: $('mixerStrips'),
    exportLoudness: $('exportLoudness'),
    loopStartBar: $('loopStartBar'),
    loopStartBarVal: $('loopStartBarVal'),
    loopEndBar: $('loopEndBar'),
    loopEndBarVal: $('loopEndBarVal'),
    beatDialog: $('beatDialog'),
    beatPreset: $('beatPreset'),
    beatSwing: $('beatSwing'),
    beatSwingVal: $('beatSwingVal'),
    beatTarget: $('beatTarget'),
    beatGrid: $('beatGrid'),
    beatTempoNote: $('beatTempoNote'),
    beatAddBtn: $('beatAddBtn'),
    synthDialog: $('synthDialog'),
    synthPreset: $('synthPreset'),
    synthOctave: $('synthOctave'),
    synthGate: $('synthGate'),
    synthTarget: $('synthTarget'),
    synthGrid: $('synthGrid'),
    synthTempoNote: $('synthTempoNote'),
    synthAddBtn: $('synthAddBtn'),
    libraryDialog: $('libraryDialog'),
    loopGrid: $('loopGrid'),
    libraryFilters: document.querySelector('.library-filters'),
    librarySummary: $('librarySummary'),
    libraryAddTrackBtn: $('libraryAddTrackBtn'),
    libraryImportBtn: $('libraryImportBtn'),
    trackMetaDialog: $('trackMetaDialog'),
    trackMetaTitle: $('trackMetaTitle'),
    trackMetaSub: $('trackMetaSub'),
    trackMetaBpm: $('trackMetaBpm'),
    trackMetaConfidence: $('trackMetaConfidence'),
    trackMetaAnchor: $('trackMetaAnchor'),
    trackMetaRange: $('trackMetaRange'),
    trackMetaAlign: $('trackMetaAlign'),
    trackMetaAlignNote: $('trackMetaAlignNote'),
    trackMetaSourceName: $('trackMetaSourceName'),
    trackMetaSourceDetail: $('trackMetaSourceDetail'),
    trackMetaSources: $('trackMetaSources'),
    trackMetaWave: $('trackMetaWave'),
    trackMetaWaveNote: $('trackMetaWaveNote'),
    trackMetaHalfBtn: $('trackMetaHalfBtn'),
    trackMetaDoubleBtn: $('trackMetaDoubleBtn'),
    trackMetaGenerated: $('trackMetaGenerated'),
    trackMetaUseAnchorBtn: $('trackMetaUseAnchorBtn'),
    trackMetaFooter: $('trackMetaFooter'),
    metaScanRoot: $('metaScanRoot'),
    supportDialog: $('supportDialog'),

    supportFileNote: $('supportFileNote'),
    exportDialog: $('exportDialog'),
    exportFull: $('exportFull'),
    exportLoop: $('exportLoop'),
    exportFullLabel: $('exportFullLabel'),
    exportLoopLabel: $('exportLoopLabel'),
    exportFormat: $('exportFormat'),
    exportTail: $('exportTail'),
    exportFileName: $('exportFileName'),
    exportDuration: $('exportDuration'),
    exportSampleRate: $('exportSampleRate'),
    exportPeak: $('exportPeak'),
    exportProgressBar: $('exportProgressBar'),
    exportStatus: $('exportStatus'),
    exportRenderBtn: $('exportRenderBtn'),
    tempoFitDialog: $('tempoFitDialog'),
    tempoFitTitle: $('tempoFitTitle'),
    tempoFitDialogNote: $('tempoFitDialogNote'),
    tempoFitBar: $('tempoFitBar'),
    tempoFitStatus: $('tempoFitStatus'),
    newDialog: $('newDialog'),
    blankSessionBtn: $('blankSessionBtn'),
    demoSessionBtn: $('demoSessionBtn'),
    helpDialog: $('helpDialog'),
    helpDemoBtn: $('helpDemoBtn'),
    recordPill: $('recordPill'),
    recordTime: $('recordTime'),
    recordStopBtn: $('recordStopBtn'),
    dropOverlay: $('dropOverlay'),
    toastStack: $('toastStack')
  };

  // ------------------------------------------------------------
  // Project state
  // ------------------------------------------------------------
  function defaultAutomationPoints() {
    return { volume: [], pan: [], reverb: [], delay: [] };
  }

  function normalizeAutomationPoints(raw, spec) {
    const list = Array.isArray(raw) ? raw : [];
    const points = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const t = Number(item.t);
      const v = Number(item.v);
      if (!Number.isFinite(t) || !Number.isFinite(v)) continue;
      points.push({
        t: clamp(t, 0, 1e7),
        v: clamp(v, spec.min, spec.max)
      });
    }
    points.sort((a, b) => a.t - b.t);
    const unique = [];
    for (const point of points) {
      const last = unique[unique.length - 1];
      if (last && Math.abs(last.t - point.t) < 0.0001) last.v = point.v;
      else unique.push(point);
    }
    return unique.slice(0, MAX_AUTOMATION_POINTS);
  }

  function normalizeTrackAutomation(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = defaultAutomationPoints();
    for (const target of AUTOMATION_TRACK_TARGETS) {
      out[target] = normalizeAutomationPoints(src[target], AUTOMATION_TARGETS[target]);
    }
    return out;
  }

  function normalizeMasterAutomation(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return { volume: normalizeAutomationPoints(src.volume, AUTOMATION_TARGETS.masterVolume) };
  }

  function normalizeGroups(raw, usedIds) {
    const list = Array.isArray(raw) ? raw : [];
    const groups = [];
    for (const item of list.slice(0, 64)) {
      if (!item || typeof item !== 'object') continue;
      const group = {
        id: safeId(item.id, 'grp'),
        name: String(item.name || `Group ${groups.length + 1}`).trim().slice(0, 48) || `Group ${groups.length + 1}`,
        color: /^#[0-9a-f]{6}$/i.test(String(item.color || '')) ? String(item.color) : TRACK_COLORS[groups.length % TRACK_COLORS.length],
        gain: clampNum(item.gain, 0, 1.2, 1),
        pan: clampNum(item.pan, -1, 1, 0),
        mute: !!item.mute,
        solo: !!item.solo,
        sends: {
          reverb: clampNum(item.sends && item.sends.reverb, 0, 1, 0),
          delay: clampNum(item.sends && item.sends.delay, 0, 1, 0)
        }
      };
      while (usedIds.has(group.id)) group.id = newId('grp');
      usedIds.add(group.id);
      groups.push(group);
    }
    return groups;
  }

  function normalizeSections(raw, usedIds) {
    const list = Array.isArray(raw) ? raw : [];
    const sections = [];
    for (const item of list.slice(0, 128)) {
      if (!item || typeof item !== 'object') continue;
      const start = clampNum(item.start, 0, 1e7, 0);
      const end = clampNum(item.end, start + 0.05, 1e7, start + 4);
      const section = {
        id: safeId(item.id, 'sec'),
        name: String(item.name || `Section ${sections.length + 1}`).trim().slice(0, 48) || `Section ${sections.length + 1}`,
        color: /^#[0-9a-f]{6}$/i.test(String(item.color || '')) ? String(item.color) : TRACK_COLORS[sections.length % TRACK_COLORS.length],
        start,
        end: Math.max(start + 0.05, end)
      };
      while (usedIds.has(section.id)) section.id = newId('sec');
      usedIds.add(section.id);
      sections.push(section);
    }
    return sections.sort((a, b) => a.start - b.start);
  }

  function defaultMaster() {
    return {
      gain: 0.82,
      limiter: true,
      limiterCeiling: -1.0,
      warmth: 0,
      stereoWidth: 1,
      bassMono: false,
      reverbPreset: 'hall',
      reverbDecay: 2.6,
      reverbPreDelay: 0.015,
      reverbDamp: 6500,
      delayDivision: '1/8D',
      delayFeedback: 0.32,
      delayPingPong: false,
      automation: { volume: [] }
    };
  }

  function syncEqLegacy(eq) {
    if (!eq || !Array.isArray(eq.bands) || !eq.bands.length) return;
    eq.low = eq.bands[0].gain;
    eq.mid = eq.bands[2].gain;
    eq.high = eq.bands[3].gain;
  }

  function makeEq() {
    const eq = {
      bands: EQ_BAND_DEFAULTS.map((band) => ({ freq: band.freq, gain: 0, q: band.q })),
      low: 0,
      mid: 0,
      high: 0
    };
    return eq;
  }

  function normalizeEq(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const hasBands = Array.isArray(src.bands) && src.bands.length > 0;
    const bands = EQ_BAND_DEFAULTS.map((fallback, index) => {
      const item = hasBands ? (src.bands[index] || {}) : {};
      if (hasBands) {
        return {
          freq: clampNum(item.freq, 20, 20000, fallback.freq),
          gain: clampNum(item.gain, -18, 18, 0),
          q: clampNum(item.q, 0.3, 8, fallback.q)
        };
      }
      return { freq: fallback.freq, gain: 0, q: fallback.q };
    });
    if (!hasBands && (src.low !== undefined || src.mid !== undefined || src.high !== undefined)) {
      // Old 3-band projects map onto the two outer bands and the upper-mid band.
      bands[0] = { freq: 110, gain: clampNum(src.low, -18, 18, 0), q: 0.9 };
      bands[1] = { freq: 250, gain: 0, q: 0.9 };
      bands[2] = { freq: 1000, gain: clampNum(src.mid, -18, 18, 0), q: 0.9 };
      bands[3] = { freq: 7800, gain: clampNum(src.high, -18, 18, 0), q: 0.9 };
    }
    const eq = { bands, low: 0, mid: 0, high: 0 };
    syncEqLegacy(eq);
    return eq;
  }

  function resetTrackProcessing(track) {
    if (!track) return;
    track.eq = makeEq();
    track.comp = { enabled: false, threshold: 0, ratio: 1, attack: 0.02, release: 0.2 };
    track.sends = { reverb: 0, delay: 0 };
    track.automation = track.automation || defaultAutomationPoints();
    track.automation.reverb = [];
    track.automation.delay = [];
  }

  function makeTrack(name, colorIndex) {
    return {
      id: newId('trk'),
      name: name || 'Audio',
      kind: 'audio',
      instrument: '',
      color: TRACK_COLORS[Math.abs(colorIndex || 0) % TRACK_COLORS.length],
      groupId: '',
      gain: 0.8,
      pan: 0,
      mute: false,
      solo: false,
      eq: makeEq(),
      comp: { enabled: false, threshold: 0, ratio: 1, attack: 0.02, release: 0.2 },
      sidechain: { sourceTrackId: '', amount: 0, attack: 0.01, release: 0.18, threshold: -22 },
      sends: { reverb: 0, delay: 0 },
      automation: defaultAutomationPoints(),
      clips: []
    };
  }

  function makeMidiTrack(name, instrument, colorIndex) {
    const track = makeTrack(name || 'MIDI', colorIndex);
    track.kind = 'midi';
    track.instrument = MIDI_INSTRUMENT_IDS.includes(String(instrument)) ? String(instrument) : MIDI_DEFAULT_INSTRUMENT;
    return track;
  }

  function normalizeMidiInstrument(value) {
    const id = String(value || '');
    return MIDI_INSTRUMENT_IDS.includes(id) ? id : MIDI_DEFAULT_INSTRUMENT;
  }

  function normalizeMidiNotes(raw, sourceDuration) {
    const max = Math.max(0, num(sourceDuration, 1));
    const list = Array.isArray(raw) ? raw.slice(0, MIDI_MAX_NOTES_PER_CLIP) : [];
    const notes = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const start = clampNum(item.start, 0, Math.max(0, max - MIDI_NOTE_MIN), 0);
      const maxDuration = Math.max(MIDI_NOTE_MIN, max - start);
      notes.push({
        id: safeId(item.id, 'note'),
        midi: Math.round(clampNum(item.midi, 0, 127, 60)),
        start,
        duration: clampNum(item.duration, MIDI_NOTE_MIN, maxDuration, Math.min(0.25, maxDuration)),
        velocity: Math.round(clampNum(item.velocity, 1, 127, 100))
      });
    }
    notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
    return notes;
  }

  function blankProject() {
    const bpm = 96;
    const beatsPerBar = 4;
    const barSec = (60 / bpm) * beatsPerBar;
    const t = makeTrack('Audio', 0);
    return normalizeProject({
      name: 'Untitled session',
      bpm,
      bpmTolerance: BPM_TOLERANCE_DEFAULT,
      beatsPerBar,
      metronome: false,
      loop: { enabled: false, start: 0, end: 4 * barSec },
      master: defaultMaster(),
      tracks: [t]
    });
  }

  function normalizeClip(c, index) {
    const duration = clampNum(c && c.duration, CLIP_MIN, 1e7, 1);
    const fadeMax = Math.min(MAX_FADE, duration);
    const kind = c && c.kind === 'midi' ? 'midi' : 'audio';
    const offset = clampNum(c && c.offset, 0, 1e7, 0);
    const sourceDuration = kind === 'midi'
      ? Math.max(duration, offset + duration, clampNum(c && c.sourceDuration, duration, 1e7, Math.max(duration, offset + duration)))
      : duration;
    const clip = {
      id: safeId(c && c.id, 'clip'),
      kind,
      bufferId: c && c.bufferId ? String(c.bufferId) : '',
      name: c && c.name ? String(c.name).slice(0, 90) : `Clip ${index + 1}`,
      start: clampNum(c && c.start, 0, 1e7, 0),
      offset,
      duration,
      loopSpan: kind === 'midi' ? 0 : clampNum(c && c.loopSpan, 0, 1e7, 0),
      reversed: kind === 'midi' ? false : !!(c && c.reversed),
      gain: clampNum(c && c.gain, 0, 1.5, 1),
      fadeIn: clampNum(c && c.fadeIn, 0, fadeMax, 0.005),
      fadeOut: clampNum(c && c.fadeOut, 0, fadeMax, 0.02)
    };
    if (kind === 'midi') {
      clip.sourceDuration = sourceDuration;
      clip.notes = normalizeMidiNotes(c && c.notes, sourceDuration);
    }
    return clip;
  }

  function normalizeTrack(t, index) {
    const src = t && typeof t === 'object' ? t : {};
    const comp = src.comp || {};
    const sends = src.sends || {};
    const compHasFlag = Object.prototype.hasOwnProperty.call(comp, 'enabled');
    const ratio = clampNum(comp.ratio, 1, 20, compHasFlag ? 1 : 3);
    const clips = Array.isArray(src.clips) ? src.clips.map(normalizeClip) : [];
    const kind = src.kind === 'midi' || clips.some((clip) => clip.kind === 'midi') ? 'midi' : 'audio';
    return {
      id: safeId(src.id, 'trk'),
      name: String(src.name || `${kind === 'midi' ? 'MIDI' : 'Audio'} ${index + 1}`).slice(0, 60),
      kind,
      instrument: kind === 'midi' ? normalizeMidiInstrument(src.instrument) : '',
      color: /^#[0-9a-f]{6}$/i.test(String(src.color || '')) ? String(src.color) : TRACK_COLORS[index % TRACK_COLORS.length],
      groupId: src.groupId ? String(src.groupId).slice(0, 96) : '',
      gain: clampNum(src.gain, 0, 1.2, 0.8),
      pan: clampNum(src.pan, -1, 1, 0),
      mute: !!src.mute,
      solo: !!src.solo,
      eq: normalizeEq(src.eq),
      comp: {
        enabled: (compHasFlag ? !!comp.enabled : true) && ratio > 1.0001,
        threshold: clampNum(comp.threshold, -48, 0, compHasFlag ? 0 : -18),
        ratio,
        attack: clampNum(comp.attack, 0.001, 0.1, 0.02),
        release: clampNum(comp.release, 0.05, 1, 0.2)
      },
      sidechain: {
        sourceTrackId: src.sidechain && src.sidechain.sourceTrackId ? String(src.sidechain.sourceTrackId).slice(0, 96) : '',
        amount: src.sidechain ? clampNum(src.sidechain.amount, 0, 1, 0) : 0,
        attack: src.sidechain ? clampNum(src.sidechain.attack, 0.002, 0.08, 0.01) : 0.01,
        release: src.sidechain ? clampNum(src.sidechain.release, 0.04, 0.6, 0.18) : 0.18,
        threshold: src.sidechain ? clampNum(src.sidechain.threshold, -48, -4, -22) : -22
      },
      sends: {
        reverb: clampNum(sends.reverb, 0, 1, 0),
        delay: clampNum(sends.delay, 0, 1, 0)
      },
      automation: normalizeTrackAutomation(src.automation),
      clips
    };
  }

  function defaultModulesState() {
    return { enabled: true, tracks: {}, items: {} };
  }

  function normalizeModules(raw, trackIds) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const items = {};
    const srcItems = src.items && typeof src.items === 'object' && !Array.isArray(src.items) ? src.items : {};
    for (const [id, item] of Object.entries(srcItems)) {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(id) || !item || typeof item !== 'object') continue;
      items[id] = {
        enabled: !!item.enabled,
        project: item.project === true,
        track: item.track === true,
        params: item.params && typeof item.params === 'object' && !Array.isArray(item.params) ? deepClone(item.params) : {}
      };
    }
    const tracks = {};
    const srcTracks = src.tracks && typeof src.tracks === 'object' && !Array.isArray(src.tracks) ? src.tracks : {};
    for (const id of trackIds || []) tracks[id] = srcTracks[id] !== false;
    return { enabled: src.enabled !== false, tracks, items };
  }

  function normalizeProject(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const bpm = clampNum(src.bpm, 40, 240, 96);
    const bpmTolerance = clampNum(src.bpmTolerance, 0, 20, BPM_TOLERANCE_DEFAULT);
    const beatsPerBar = [3, 4, 5, 6].includes(Number(src.beatsPerBar)) ? Number(src.beatsPerBar) : 4;
    const barSec = (60 / bpm) * beatsPerBar;
    const masterSrc = src.master || {};
    const master = {
      gain: clampNum(masterSrc.gain, 0, 1.2, 0.82),
      limiter: masterSrc.limiter !== false,
      limiterCeiling: clampNum(masterSrc.limiterCeiling, -3, -0.1, -1.0),
      warmth: clampNum(masterSrc.warmth, 0, 1, 0),
      stereoWidth: clampNum(masterSrc.stereoWidth, 0, 2, 1),
      bassMono: !!masterSrc.bassMono,
      reverbPreset: ['room', 'plate', 'hall', 'spring'].includes(masterSrc.reverbPreset) ? masterSrc.reverbPreset : 'hall',
      reverbDecay: clampNum(masterSrc.reverbDecay, 0.4, 6, 2.6),
      reverbPreDelay: clampNum(masterSrc.reverbPreDelay, 0, 0.12, 0.015),
      reverbDamp: clampNum(masterSrc.reverbDamp, 1200, 16000, 6500),
      delayDivision: ['1/16', '1/8', '1/8D', '1/4', '1/2'].includes(masterSrc.delayDivision) ? masterSrc.delayDivision : '1/8D',
      delayFeedback: clampNum(masterSrc.delayFeedback, 0, 0.85, 0.32),
      delayPingPong: !!masterSrc.delayPingPong,
      automation: normalizeMasterAutomation(masterSrc.automation)
    };
    const loopSrc = src.loop || {};
    let loopStart = clampNum(loopSrc.start, 0, 1e7, 0);
    let loopEnd = clampNum(loopSrc.end, 0, 1e7, 4 * barSec);
    if (loopEnd <= loopStart + 0.05) {
      loopStart = 0;
      loopEnd = 4 * barSec;
    }
    const usedTrackIds = new Set();
    const usedClipIds = new Set();
    const usedGroupIds = new Set();
    const usedSectionIds = new Set();
    const groups = normalizeGroups(src.groups, usedGroupIds);
    const sections = normalizeSections(src.sections, usedSectionIds);
    const groupIds = new Set(groups.map((group) => group.id));
    const tracks = Array.isArray(src.tracks)
      ? src.tracks.map((track, index) => {
        const nextTrack = normalizeTrack(track, index);
        while (usedTrackIds.has(nextTrack.id)) nextTrack.id = newId('trk');
        usedTrackIds.add(nextTrack.id);
        if (!groupIds.has(nextTrack.groupId)) nextTrack.groupId = '';
        for (const clip of nextTrack.clips) {
          while (usedClipIds.has(clip.id)) clip.id = newId('clip');
          usedClipIds.add(clip.id);
        }
        return nextTrack;
      })
      : [];
    return {
      version: PROJECT_VERSION,
      name: String(src.name || 'Untitled session').trim().slice(0, 64) || 'Untitled session',
      bpm,
      bpmTolerance,
      beatsPerBar,
      metronome: !!src.metronome,
      loop: { enabled: !!loopSrc.enabled, start: loopStart, end: loopEnd },
      master,
      modules: normalizeModules(src.modules, tracks.map((track) => track.id)),
      groups,
      sections,
      tracks
    };
  }

  function serializeProject() {
    if (!project) return {};
    return {
      version: PROJECT_VERSION,
      name: project.name,
      bpm: project.bpm,
      bpmTolerance: project.bpmTolerance,
      beatsPerBar: project.beatsPerBar,
      metronome: project.metronome,
      loop: { ...project.loop },
      master: deepClone(project.master),
      modules: deepClone(project.modules || defaultModulesState()),
      groups: (project.groups || []).map((group) => deepClone(group)),
      sections: (project.sections || []).map((section) => deepClone(section)),
      tracks: project.tracks.map((t) => ({
        id: t.id,
        name: t.name,
        kind: t.kind || 'audio',
        instrument: t.instrument || '',
        color: t.color,
        groupId: t.groupId || '',
        gain: t.gain,
        pan: t.pan,
        mute: t.mute,
        solo: t.solo,
        eq: deepClone(t.eq),
        comp: { ...t.comp },
        sidechain: t.sidechain ? { ...t.sidechain } : { sourceTrackId: '', amount: 0, attack: 0.01, release: 0.18, threshold: -22 },
        sends: { ...t.sends },
        automation: deepClone(t.automation || defaultAutomationPoints()),
        clips: t.clips.map((c) => ({ ...c }))
      }))
    };
  }

  const snapshotProject = () => deepClone(serializeProject());
  const eqBandRefs = [];
  let eqResponseFrame = 0;

  let project = blankProject();
  const midiView = {
    clipId: null,
    selectedNoteId: null,
    drag: null,
    pxPerBeat: 32,
    keyWidth: 64,
    rulerHeight: 22,
    rowHeight: 10,
    low: MIDI_EDITOR_LOW,
    high: MIDI_EDITOR_HIGH,
    renderTimer: 0
  };
  const midiRenderState = new Map();
  const midiRenderTokens = new Map();
  let midiPreviewNoise = null;
  let midiPreviewBus = null;
  let midiAudition = null;
  let midiPlayheadFrame = 0;
  let aiWriteGranted = false;
  let aiLastLockId = '';
  let aiConsoleBusy = false;
  let aiPollTimer = null;
  const aiAudit = [];
  const aiRateEvents = [];
  let midiInputAccess = null;
  const midiInputHandlers = new Map();
  const ui = {
    selectedTrackId: null,
    selectedClipId: null,
    selectedClipIds: new Set(),
    armedTrackId: null,
    zoom: 60,
    snap: 'beat',
    panel: 'channel',
    automationTarget: 'volume',
    selectedGroupId: null,
    inspectorCollapsed: false,
    position: 0
  };
  const reversedBufferCache = new WeakMap();
  const reversedPeaksCache = new WeakMap();
  let clipDragTipEl = null;
  let turntableController = null;
  let chopperController = null;
  let chordsController = null;
  let mixerOpen = false;
  let masterScopeMode = 'vec';
  let masterScopeFrameAt = 0;
  const scopeL = new Float32Array(1024);
  const scopeR = new Float32Array(1024);
  const scopeSpecFft = new Uint8Array(512);
  let refBuffer = null;
  let refSource = null;
  let refGainNode = null;
  let refLufs = -14;
  let refAbActive = false;
  let autoPunchEnabled = false;
  let lastMixLufs = -14;
  const mixerPeakHold = new Map();
  const mixerClipped = new Set();
  const bufferEnvelopeCache = new WeakMap();
  let eqSpectrumFrameAt = 0;
  let eqDragState = null;
  let masterLufsSmooth = -60;
  const eqFftData = new Float32Array(1024);
  const lufsBuf = new Float32Array(2048);
  const buffers = new Map();
  const history = { undo: [], redo: [], pending: null };
  const audio = {
    ctx: null,
    graph: null,
    scheduled: new Set(),
    transport: {
      playing: false,
      startCtx: 0,
      startPos: 0,
      loop: false,
      recordMode: false,
      loopTimer: null
    }
  };
  let recording = null;
  let recordingStarting = false;
  let transportStarting = false;
  let exporting = false;
  let importBusy = false;
  let saveTimer = null;
  let saveStatusTimer = null;
  let saveInFlight = false;
  let saveAgain = false;
  let db = null;
  const savedBufferIds = new Set();
  let beatMemory = null;
  let synthMemory = null;
  let suppressLaneClickUntil = 0;
  let clipClipboard = null;
  let lameJsPromise = null;
  let loopBufferCache = new Map();
  let loopPreview = null;
  let loopPreviewToken = 0;
  let loopCardsBuilt = false;
  let activeLoopFilter = 'all';
  let bpmDetectorPromise = null;
  let metaScannerPromise = null;
  let metaScannerUI = null;
  let trackMetaView = { trackId: null, bufferId: null };
  let trackMetaRenderToken = 0;
  let bpmBackfillRunning = false;
  let supportPromptTimer = null;
  let tempoFitRunning = false;
  let tempoStretchWorkerPromise = null;
  const TEMPO_FIT_TOLERANCE = 0.5;
  let vaultDb = null;
  let vaultLoadPromise = null;
  let vaultAudioCache = new Map();
  let vaultPreview = null;
  let vaultPreviewToken = 0;
  let vaultChannel = null;
  let clipMenuContext = null;
  let clipSaveContext = null;
  let vaultFolderContext = null;
  let confirmResolver = null;
  const vault = { loaded: false, folders: [], items: [], filter: 'all', search: '' };
  const moduleRegistry = { loaded: false, order: [], byId: new Map(), errors: [] };
  let moduleRegistryPromise = null;
  let moduleReadoutLast = 0;
  let moduleGenerating = false;
  let dragCount = 0;
  let bootComplete = false;
  const studioTabId = newId('tab');
  let sessionSyncChannel = null;
  let localSessionSavedAt = 0;
  let remoteSyncPendingAt = 0;
  let remoteSyncTimer = null;
  let sessionSyncReloading = false;
  let lastRemoteNoticeAt = 0;
  let leavingFullEditor = false;
  let tapTempoTimes = [];
  let automationScheduled = false;
  let automationEditor = { scope: 'track', trackId: null, target: 'volume', drag: null };
  let overviewFrame = 0;
  let overviewPointer = null;
  let sectionDrag = null;
  let suppressSectionClickUntil = 0;

  // ------------------------------------------------------------
  // Small state helpers
  // ------------------------------------------------------------
  function getTrack(trackId) {
    return project.tracks.find((t) => t.id === trackId) || null;
  }

  function getGroup(groupId) {
    return (project.groups || []).find((group) => group.id === groupId) || null;
  }

  function groupNameUnique() {
    const names = new Set((project.groups || []).map((group) => group.name));
    let n = 1;
    while (names.has(`Group ${n}`)) n += 1;
    return `Group ${n}`;
  }

  function groupMemberTracks(groupId) {
    return project.tracks.filter((track) => track.groupId === groupId);
  }

  function findClipById(clipId) {
    if (!clipId) return null;
    for (const track of project.tracks) {
      const clip = track.clips.find((c) => c.id === clipId);
      if (clip) return { track, clip };
    }
    return null;
  }

  const getSelectedTrack = () => (ui.selectedTrackId ? getTrack(ui.selectedTrackId) : null);
  const getSelectedClip = () => {
    const found = findClipById(ui.selectedClipId);
    return found && found.track.id === ui.selectedTrackId ? found : null;
  };

  function ensureSelection() {
    if (!project.tracks.length) {
      ui.selectedTrackId = null;
      ui.selectedClipId = null;
      ui.armedTrackId = null;
      return;
    }
    if (!ui.selectedTrackId || !getTrack(ui.selectedTrackId)) ui.selectedTrackId = project.tracks[0].id;
    const found = findClipById(ui.selectedClipId);
    if (!found || found.track.id !== ui.selectedTrackId) ui.selectedClipId = null;
    if (ui.armedTrackId && !getTrack(ui.armedTrackId)) ui.armedTrackId = null;
  }

  function ensureSingleArmed() {
    if (!ui.armedTrackId) return;
    if (!getTrack(ui.armedTrackId)) ui.armedTrackId = null;
  }

  function trackNameUnique(base) {
    const names = new Set(project.tracks.map((t) => t.name));
    if (!names.has(base)) return base;
    let n = 2;
    while (names.has(`${base} ${n}`)) n += 1;
    return `${base} ${n}`;
  }

  function nextColorIndex() {
    return project.tracks.length % TRACK_COLORS.length;
  }

  function trackAnySolo() {
    return project.tracks.some((t) => t.solo) || (project.groups || []).some((group) => group.solo);
  }

  function trackEffectiveGain(track) {
    return trackAudibleFactor(track) * track.gain;
  }

  function beatSec() {
    return 60 / project.bpm;
  }

  function barSec() {
    return beatSec() * project.beatsPerBar;
  }

  function stepCount() {
    return project.beatsPerBar * 4;
  }

  function projectEnd() {
    let end = 0;
    for (const track of project.tracks) {
      for (const clip of track.clips) end = Math.max(end, clip.start + clip.duration);
    }
    return end;
  }

  function timelineDuration() {
    const minBars = 12;
    const bar = barSec();
    const sectionEnd = (project.sections || []).reduce((end, section) => Math.max(end, section.end || 0), 0);
    return Math.max(minBars * bar, projectEnd() + 4 * bar, project.loop.end + 2 * bar, sectionEnd + bar);
  }

  function collectUsedBufferIds() {
    const used = new Set();
    for (const track of project.tracks) {
      for (const clip of track.clips) if (clip.bufferId) used.add(clip.bufferId);
    }
    return used;
  }

  function snapValue(value, mode = ui.snap) {
    const t = Math.max(0, num(value, 0));
    if (mode === 'off') return t;
    const grid = mode === 'bar' ? barSec() : beatSec();
    return Math.max(0, Math.round(t / grid) * grid);
  }

  function nearestBar(value) {
    const bar = barSec();
    return Math.max(0, Math.round(num(value, 0) / bar) * bar);
  }

  function uniqueTrackForNew(name, base) {
    const existing = new Set(project.tracks.map((t) => t.name));
    const candidate = base || name;
    if (!existing.has(candidate)) return candidate;
    let n = 2;
    while (existing.has(`${candidate} ${n}`)) n += 1;
    return `${candidate} ${n}`;
  }

  function showToast(message, kind = '', ms = 4200) {
    if (!el.toastStack) return;
    const div = document.createElement('div');
    div.className = `toast ${kind}`.trim();
    div.textContent = message;
    // Keep rapid undo/redo and generator actions from stacking a wall of notices.
    while (el.toastStack.children.length >= 2) el.toastStack.firstElementChild.remove();
    el.toastStack.appendChild(div);
    window.setTimeout(() => {
      div.classList.add('out');
      window.setTimeout(() => div.remove(), 260);
    }, ms);
  }

  function setSaveStatus(text, cls = '') {
    if (!el.saveStatus) return;
    el.saveStatus.textContent = text;
    el.saveStatus.classList.toggle('saving', cls === 'saving');
    el.saveStatus.classList.toggle('error', cls === 'error');
  }

  function setLoading(text) {
    if (!el.appLoading) return;
    el.appLoading.hidden = false;
    const label = el.appLoading.querySelector('span:last-child');
    if (label) label.textContent = text;
  }

  function hideLoading() {
    if (el.appLoading) el.appLoading.hidden = true;
  }

  // ------------------------------------------------------------
  // Buffers and peaks
  // ------------------------------------------------------------
  function computePeaks(audioBuffer, buckets = 4000) {
    const len = audioBuffer.length;
    const channels = audioBuffer.numberOfChannels;
    const min = new Float32Array(buckets);
    const max = new Float32Array(buckets);
    if (!len) return { min, max };
    const chs = [];
    for (let c = 0; c < Math.min(channels, 2); c += 1) chs.push(audioBuffer.getChannelData(c));
    const bucketSize = len / buckets;
    for (let b = 0; b < buckets; b += 1) {
      const start = Math.floor(b * bucketSize);
      const end = Math.max(start + 1, Math.floor((b + 1) * bucketSize));
      const stride = Math.max(1, Math.floor((end - start) / 180));
      let lo = 0;
      let hi = 0;
      for (let i = start; i < end; i += stride) {
        const v = chs.length > 1 ? (chs[0][i] + chs[1][i]) * 0.5 : chs[0][i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      min[b] = lo;
      max[b] = hi;
    }
    return { min, max };
  }

  function finiteBpm(value) {
    if (value == null || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? clamp(n, BPM_MIN, BPM_MAX) : null;
  }

  function sanitizeFileInfo(info) {
    if (!info || typeof info !== 'object') return null;
    const name = String(info.name || '').slice(0, 240);
    if (!name) return null;
    return {
      name,
      type: String(info.type || '').slice(0, 120),
      size: Math.max(0, Number(info.size) || 0),
      lastModified: Math.max(0, Number(info.lastModified) || 0)
    };
  }

  function normalizeScanCtx(ctx) {
    if (!ctx || typeof ctx !== 'object') return null;
    try { return JSON.parse(JSON.stringify(ctx)); } catch (error) { return null; }
  }

  function bufferAnalysisPayload(rec) {
    return {
      bpm: Number.isFinite(rec.bpm) ? rec.bpm : null,
      bpmConfidence: Number.isFinite(rec.bpmConfidence) ? rec.bpmConfidence : null,
      bpmSource: rec.bpmSource || '',
      bpmStatus: rec.bpmStatus || 'unknown',
      origin: rec.origin || '',
      originDetail: rec.originDetail || '',
      fileInfo: rec.fileInfo || null,
      scanCtx: rec.scanCtx || null,
      scanError: rec.scanError || ''
    };
  }

  function createBufferRecord(audioBuffer, name, id, extra = {}) {
    const bpm = finiteBpm(extra.bpm);
    const confidenceValue = Number(extra.bpmConfidence);
    const rec = {
      id: id || newId('buf'),
      name: name || 'Audio',
      buffer: audioBuffer,
      peaks: computePeaks(audioBuffer),
      duration: audioBuffer.duration,
      bpm,
      bpmConfidence: Number.isFinite(confidenceValue) ? clamp(confidenceValue, 0, 1) : null,
      bpmSource: extra.bpmSource ? String(extra.bpmSource) : '',
      bpmStatus: extra.bpmStatus || (bpm != null ? 'ready' : 'unknown'),
      origin: extra.origin ? String(extra.origin) : (sanitizeFileInfo(extra.fileInfo) ? 'import' : ''),
      originDetail: extra.originDetail ? String(extra.originDetail) : '',
      fileInfo: sanitizeFileInfo(extra.fileInfo),
      scanCtx: normalizeScanCtx(extra.scanCtx),
      scanError: extra.scanError ? String(extra.scanError) : ''
    };
    buffers.set(rec.id, rec);
    return rec;
  }

  function getBufferRecord(id) {
    return buffers.get(id) || null;
  }

  async function getBpmDetector() {
    if (!bpmDetectorPromise) {
      bpmDetectorPromise = import('/music/vendor/bpm-detective.esm.js')
        .then((mod) => (typeof mod.default === 'function' ? mod.default : (typeof mod.detect === 'function' ? mod.detect : null)))
        .catch((error) => {
          console.warn('[Studio] BPM detector unavailable', error);
          return null;
        });
    }
    return bpmDetectorPromise;
  }

  async function getMetaScanner() {
    if (!metaScannerPromise) {
      metaScannerPromise = import('/music/vendor/mw/index.js').catch((error) => {
        console.warn('[Studio] Metadata scanner unavailable', error);
        return null;
      });
    }
    return metaScannerPromise;
  }

  // ------------------------------------------------------------
  // Add-on module registry and host
  // ------------------------------------------------------------
  function moduleDef(moduleId) {
    return moduleRegistry.byId.get(String(moduleId || '')) || null;
  }

  function moduleParamDefs(def) {
    return def && Array.isArray(def.parameters) ? def.parameters : [];
  }

  function moduleParamValue(param, value) {
    if (!param) return value;
    if (param.type === 'toggle') return value === true || value === 'true' || value === 1 || value === '1';
    if (param.type === 'select') {
      const options = Array.isArray(param.options) ? param.options : [];
      const allowed = options.map((item) => String(item.value));
      const candidate = String(value == null ? '' : value);
      if (allowed.includes(candidate)) return candidate;
      if (allowed.includes(String(param.default))) return String(param.default);
      return allowed[0] || '';
    }
    const fallback = Number.isFinite(Number(param.default)) ? Number(param.default) : 0;
    const parsed = Number(value);
    const next = Number.isFinite(parsed) ? parsed : fallback;
    const min = Number.isFinite(Number(param.min)) ? Number(param.min) : Math.min(next, next);
    const max = Number.isFinite(Number(param.max)) ? Number(param.max) : Math.max(next, next);
    return clamp(next, min, max);
  }

  function normalizeModuleParams(def, raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const next = {};
    for (const param of moduleParamDefs(def)) {
      if (!param || !param.id) continue;
      const key = String(param.id);
      next[key] = moduleParamValue(param, Object.prototype.hasOwnProperty.call(src, key) ? src[key] : param.default);
    }
    return next;
  }

  function moduleDefaultItem(def) {
    const defaults = new Set(Array.isArray(def.defaultScopes) ? def.defaultScopes : []);
    return {
      enabled: true,
      project: defaults.has('project'),
      track: defaults.has('track'),
      params: normalizeModuleParams(def, {})
    };
  }

  function moduleParamsFor(moduleId) {
    const def = moduleDef(moduleId);
    if (!def) return {};
    const item = project.modules && project.modules.items ? project.modules.items[def.id] : null;
    return normalizeModuleParams(def, item ? item.params : {});
  }

  function loadModuleRegistry() {
    if (moduleRegistryPromise) return moduleRegistryPromise;
    moduleRegistryPromise = (async () => {
      const errors = [];
      moduleRegistry.order.length = 0;
      moduleRegistry.byId.clear();
      moduleRegistry.loaded = false;
      try {
        const registryUrl = new URL(MODULE_REGISTRY_FILE, document.baseURI).href;
        const response = await fetch(registryUrl, { cache: 'no-store' });
        if (!response.ok) throw new Error(`registry returned ${response.status}`);
        const data = await response.json();
        const entries = Array.isArray(data.modules) ? data.modules : [];
        for (const entry of entries) {
          const rawId = typeof entry === 'string' ? entry : (entry && entry.id);
          const rawPath = typeof entry === 'object' && entry && entry.path ? entry.path : rawId;
          const id = String(rawId || '');
          const folder = String(rawPath || '');
          if (!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(id) || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(folder)) {
            errors.push('Skipped an add-on with an invalid id or path.');
            continue;
          }
          try {
            const base = new URL(`modules/${folder}/`, document.baseURI).href;
            const manifestResponse = await fetch(new URL('module.json', base), { cache: 'no-store' });
            if (!manifestResponse.ok) throw new Error(`module.json returned ${manifestResponse.status}`);
            const manifest = await manifestResponse.json();
            const moduleId = String(manifest.id || id);
            if (!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(moduleId)) throw new Error('invalid module id');
            const entryUrl = new URL(String(manifest.entry || 'index.js'), base);
            entryUrl.searchParams.set('v', String(manifest.version || '1'));
            const namespace = await import(entryUrl.href);
            const kind = ['effect', 'analyzer', 'generator'].includes(manifest.kind) ? manifest.kind : 'effect';
            if (kind === 'generator' && typeof namespace.generate !== 'function') throw new Error('missing generate()');
            if (kind !== 'generator' && typeof namespace.createInstance !== 'function') throw new Error('missing createInstance()');
            const scopes = Array.isArray(manifest.scopes)
              ? manifest.scopes.filter((scope) => scope === 'track' || scope === 'project')
              : ['track', 'project'];
            const defaultScopes = Array.isArray(manifest.defaultScopes)
              ? manifest.defaultScopes.filter((scope) => scopes.includes(scope))
              : scopes.slice(0, 1);
            const parameters = Array.isArray(manifest.parameters)
              ? manifest.parameters
                .filter((param) => param && /^[a-zA-Z0-9_-]{1,40}$/.test(String(param.id || '')))
                .map((param) => ({ ...param, id: String(param.id) }))
              : [];
            if (moduleRegistry.byId.has(moduleId)) throw new Error('duplicate module id');
            moduleRegistry.byId.set(moduleId, {
              id: moduleId,
              name: String(manifest.name || moduleId).slice(0, 60),
              version: String(manifest.version || '1.0.0').slice(0, 20),
              category: String(manifest.category || 'utility').slice(0, 20),
              kind,
              description: String(manifest.description || '').slice(0, 520),
              license: String(manifest.license || 'Free').slice(0, 100),
              source: String(manifest.source || '').slice(0, 320),
              actionLabel: String(manifest.actionLabel || 'Generate clip').slice(0, 80),
              scopes,
              defaultScopes,
              parameters,
              baseUrl: base,
              entry: namespace
            });
            moduleRegistry.order.push(moduleId);
          } catch (error) {
            errors.push(`${id || 'Unknown add-on'} failed to load: ${error.message || error}`);
          }
        }
      } catch (error) {
        errors.push(`Add-on registry: ${error.message || error}`);
      }
      moduleRegistry.errors = errors;
      moduleRegistry.loaded = true;
      if (errors.length) console.warn('[Studio] add-on registry', errors);
      return moduleRegistry;
    })();
    return moduleRegistryPromise;
  }

  function isTrackModulesOn(trackId) {
    if (!project.modules || !project.modules.tracks) return true;
    return project.modules.tracks[trackId] !== false;
  }

  function activeModulesFor(scope, trackId) {
    if (!project.modules || !project.modules.enabled) return [];
    if (scope === 'track' && !isTrackModulesOn(trackId)) return [];
    const active = [];
    for (const moduleId of moduleRegistry.order) {
      const def = moduleRegistry.byId.get(moduleId);
      if (!def || def.kind === 'generator') continue;
      const item = project.modules.items ? project.modules.items[moduleId] : null;
      if (!item || !item.enabled) continue;
      if (!def.scopes.includes(scope)) continue;
      if (scope === 'project' && !item.project) continue;
      if (scope === 'track' && !item.track) continue;
      active.push(def);
    }
    return active;
  }

  function createModuleChain(graph, scope, trackId) {
    const defs = activeModulesFor(scope, trackId);
    if (!defs.length) return null;
    const records = [];
    let first = null;
    let last = null;
    for (const def of defs) {
      const params = moduleParamsFor(def.id);
      let instance = null;
      try {
        instance = def.entry.createInstance(graph.ctx, {
          params,
          sampleRate: graph.ctx.sampleRate,
          bpm: project.bpm,
          beatsPerBar: project.beatsPerBar,
          scope,
          trackId: trackId || null,
          offline: !!graph.offline
        });
      } catch (error) {
        console.warn(`[Studio] add-on "${def.name}" could not start`, error);
        continue;
      }
      if (!instance || !instance.input || !instance.output) {
        console.warn(`[Studio] add-on "${def.name}" did not return audio input/output`);
        continue;
      }
      if (last) {
        try { last.connect(instance.input); } catch (error) { console.warn('[Studio] add-on chain connect', error); }
      }
      if (!first) first = instance.input;
      last = instance.output;
      records.push({ moduleId: def.id, scope, trackId: trackId || null, params, instance });
    }
    if (!records.length) return null;
    if (Array.isArray(graph.moduleInstances)) graph.moduleInstances.push(...records);
    return { input: first, output: last, records };
  }

  function moduleInstancesFor(moduleId) {
    if (!audio.graph || !Array.isArray(audio.graph.moduleInstances)) return [];
    return audio.graph.moduleInstances.filter((record) => record.moduleId === moduleId);
  }

  function applyModuleParams(moduleId) {
    if (!audio.graph || !Array.isArray(audio.graph.moduleInstances)) return;
    const params = moduleParamsFor(moduleId);
    for (const record of audio.graph.moduleInstances) {
      if (record.moduleId !== moduleId) continue;
      record.params = params;
      if (record.instance && typeof record.instance.update === 'function') {
        try { record.instance.update(params); } catch (error) { console.warn('[Studio] add-on parameter update', error); }
      }
    }
  }

  async function estimateBpmConfidence(audioBuffer, detect) {
    if (!detect) return null;
    const sr = audioBuffer.sampleRate;
    const chan = audioBuffer.getChannelData(0);
    const windowSec = 12;
    const windowLen = Math.min(chan.length, windowSec * sr);
    if (windowLen < sr * 2) return null;
    const starts = [0, Math.floor(chan.length * 0.33), Math.floor(chan.length * 0.6)]
      .filter((start) => start + windowLen <= chan.length);
    const results = [];
    for (const start of starts) {
      const slice = chan.subarray(start, start + windowLen);
      const miniBuffer = audio.ctx.createBuffer(1, slice.length, sr);
      miniBuffer.copyToChannel(Float32Array.from(slice), 0);
      try {
        const answer = await detect(miniBuffer);
        if (Number.isFinite(answer) && answer > 0) results.push(answer);
      } catch (error) { /* skip a silent or too-short window */ }
    }
    if (results.length < 2) return null;
    const base = results[0];
    const normalized = results.map((value) => {
      let r = value;
      while (r > base * 1.5) r /= 2;
      while (r < base / 1.5) r *= 2;
      return r;
    });
    const mean = normalized.reduce((sum, value) => sum + value, 0) / normalized.length;
    if (!mean) return null;
    const variance = normalized.reduce((sum, value) => sum + (value - mean) ** 2, 0) / normalized.length;
    return clamp(1 - Math.sqrt(variance) / mean, 0.15, 1);
  }

  async function analyzeImportedAudio(file, bytes, audioBuffer) {
    let bpm = null;
    let bpmConfidence = null;
    let bpmSource = '';
    let bpmStatus = 'unknown';
    const detect = await getBpmDetector();
    if (!detect) {
      bpmStatus = 'unavailable';
    } else {
      try {
        const raw = await detect(audioBuffer);
        if (Number.isFinite(raw) && raw > 0) {
          bpm = clamp(raw, BPM_MIN, BPM_MAX);
          bpmSource = 'detected';
          bpmStatus = 'ready';
          try {
            bpmConfidence = await estimateBpmConfidence(audioBuffer, detect);
          } catch (error) { bpmConfidence = null; }
        } else {
          bpmStatus = 'failed';
        }
      } catch (error) {
        bpmStatus = 'failed';
      }
    }

    let scanCtx = null;
    let scanError = '';
    const meta = await getMetaScanner();
    if (meta && typeof meta.scan === 'function') {
      try {
        const ctx = await meta.scan({
          file,
          bytes,
          buffer: audioBuffer,
          bpm,
          confidence: bpmConfidence
        });
        if (ctx) {
          ctx.scannedAt = ctx.scannedAt || Date.now();
          scanCtx = ctx;
        } else {
          scanError = 'The metadata scanner returned no report.';
        }
      } catch (error) {
        scanError = String((error && error.message) || error || 'Metadata scan failed.');
      }
    } else {
      scanError = 'The local metadata scanner did not load.';
    }

    return {
      bpm,
      bpmConfidence,
      bpmSource,
      bpmStatus,
      fileInfo: {
        name: file.name || 'Audio',
        type: file.type || '',
        size: file.size || bytes.length,
        lastModified: file.lastModified || 0
      },
      scanCtx,
      scanError
    };
  }

  async function backfillBufferBpms() {
    if (bpmBackfillRunning || recording || exporting) return;
    const used = collectUsedBufferIds();
    const candidates = [...used]
      .map((id) => getBufferRecord(id))
      .filter((rec) => rec && !Number.isFinite(rec.bpm) && !['failed', 'unavailable'].includes(rec.bpmStatus));
    if (!candidates.length) return;
    bpmBackfillRunning = true;
    try {
      const detect = await getBpmDetector();
      if (!detect) return;
      for (const rec of candidates) {
        if (!buffers.has(rec.id) || Number.isFinite(rec.bpm)) continue;
        if (recording || exporting) break;
        rec.bpmStatus = 'detecting';
        syncAllTrackRows();
        renderBpmPanel();
        try {
          const raw = await detect(rec.buffer);
          if (Number.isFinite(raw) && raw > 0) {
            rec.bpm = clamp(raw, BPM_MIN, BPM_MAX);
            rec.bpmSource = 'detected';
            rec.bpmStatus = 'ready';
            try { rec.bpmConfidence = await estimateBpmConfidence(rec.buffer, detect); } catch (error) { rec.bpmConfidence = null; }
          } else {
            rec.bpmStatus = 'failed';
          }
        } catch (error) {
          rec.bpmStatus = 'failed';
        }
        if (rec.scanCtx) {
          rec.scanCtx.bpm = rec.bpm;
          rec.scanCtx.confidence = rec.bpmConfidence;
        }
        savedBufferIds.delete(rec.id);
        markDirty();
        syncAllTrackRows();
        renderBpmPanel();
        if (el.trackMetaDialog && el.trackMetaDialog.open && trackMetaView.bufferId === rec.id) refreshTrackMeta();
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
    } finally {
      bpmBackfillRunning = false;
    }
  }

  function createClip(rec, opts = {}) {
    const duration = clampNum(opts.duration, CLIP_MIN, rec.duration, rec.duration);
    const fadeMax = Math.min(MAX_FADE, duration);
    return {
      id: newId('clip'),
      bufferId: rec.id,
      name: opts.name || rec.name,
      start: clampNum(opts.start, 0, 1e7, 0),
      offset: clampNum(opts.offset, 0, rec.duration, 0),
      duration,
      loopSpan: clampNum(opts.loopSpan, 0, 1e7, 0),
      reversed: !!opts.reversed,
      gain: clampNum(opts.gain, 0, 1.5, 1),
      fadeIn: clampNum(opts.fadeIn, 0, fadeMax, 0.005),
      fadeOut: clampNum(opts.fadeOut, 0, fadeMax, 0.02)
    };
  }

  function addBufferFromAudio(audioBuffer, name, id) {
    return createBufferRecord(audioBuffer, name, id);
  }

  // ------------------------------------------------------------
  // IndexedDB local autosave
  // ------------------------------------------------------------
  function openDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB is not available in this browser.'));
        return;
      }
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('meta')) database.createObjectStore('meta');
        if (!database.objectStoreNames.contains('buffers')) database.createObjectStore('buffers');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open local storage.'));
    });
  }

  function idbGet(database, storeName, key) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('Local read failed.'));
    });
  }

  function idbPut(database, storeName, key, value) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Local write failed.'));
      tx.onabort = () => reject(tx.error || new Error('Local write aborted.'));
    });
  }

  function idbClear(database) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(['meta', 'buffers'], 'readwrite');
      tx.objectStore('meta').clear();
      tx.objectStore('buffers').clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Local clear failed.'));
    });
  }

  function setSaving(text) {
    if (saveStatusTimer) {
      window.clearTimeout(saveStatusTimer);
      saveStatusTimer = null;
    }
    setSaveStatus(text, 'saving');
  }

  function markDirty() {
    setSaving('Saving…');
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      saveSessionNow();
    }, 650);
  }

  async function ensureDb() {
    if (db) return db;
    db = await openDb();
    return db;
  }

  async function saveSessionNow() {
    if (saveInFlight) {
      saveAgain = true;
      return;
    }
    saveInFlight = true;
    saveAgain = false;
    try {
      const database = await ensureDb();
      const savedAt = Date.now();
      const used = [...collectUsedBufferIds()];
      for (const id of used) {
        if (savedBufferIds.has(id)) continue;
        const rec = getBufferRecord(id);
        if (!rec) continue;
        const channels = [];
        for (let ch = 0; ch < rec.buffer.numberOfChannels; ch += 1) {
          channels.push(new Float32Array(rec.buffer.getChannelData(ch)));
        }
        await idbPut(database, 'buffers', id, {
          id,
          name: rec.name,
          sampleRate: rec.buffer.sampleRate,
          length: rec.buffer.length,
          channels,
          ...bufferAnalysisPayload(rec)
        });
        savedBufferIds.add(id);
      }
      await idbPut(database, 'meta', 'current', {
        project: snapshotProject(),
        bufferIds: used,
        savedAt
      });
      localSessionSavedAt = savedAt;
      setSaveStatus('Saved locally');
      broadcastSessionSave(savedAt);
    } catch (error) {
      console.error('[Studio] autosave failed', error);
      setSaveStatus('Autosave unavailable — use Save', 'error');
    } finally {
      saveInFlight = false;
      if (saveAgain) {
        saveAgain = false;
        saveSessionNow();
      }
    }
  }

  async function loadSessionFromDb() {
    const database = await ensureDb();
    const meta = await idbGet(database, 'meta', 'current');
    if (!meta || !meta.project) return null;
    const loadedBuffers = [];
    for (const id of meta.bufferIds || []) {
      const saved = await idbGet(database, 'buffers', id);
      if (!saved) throw new Error('A saved audio buffer is missing.');
      const audioBuffer = audio.ctx.createBuffer(saved.channels.length, saved.length, saved.sampleRate);
      for (let ch = 0; ch < saved.channels.length; ch += 1) {
        audioBuffer.copyToChannel(saved.channels[ch], ch);
      }
      loadedBuffers.push({
        id: saved.id,
        name: saved.name,
        buffer: audioBuffer,
        bpm: saved.bpm,
        bpmConfidence: saved.bpmConfidence,
        bpmSource: saved.bpmSource,
        bpmStatus: saved.bpmStatus,
        origin: saved.origin,
        originDetail: saved.originDetail,
        fileInfo: saved.fileInfo,
        scanCtx: saved.scanCtx,
        scanError: saved.scanError
      });
    }
    const nextProject = normalizeProject(meta.project);
    return { project: nextProject, buffers: loadedBuffers, meta };
  }

  // ------------------------------------------------------------
  // Audio graph
  // ------------------------------------------------------------
  function createLiveContext() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) throw new Error('This browser does not support the Web Audio API.');
    return new Ctor({ latencyHint: 'interactive' });
  }

  function delayBeatMultiplier(division) {
    switch (division) {
      case '1/16': return 0.25;
      case '1/8': return 0.5;
      case '1/8D': return 0.75;
      case '1/4': return 1.0;
      case '1/2': return 2.0;
      default: return 0.75;
    }
  }

  function makeWarmthCurve(amount) {
    const n = 2048;
    const curve = new Float32Array(n);
    const drive = 1 + clamp(amount, 0, 1) * 3.8;
    const norm = Math.tanh(drive);
    for (let i = 0; i < n; i += 1) {
      const x = (i * 2) / (n - 1) - 1;
      // Subtle asymmetric even-harmonic tape warmth.
      curve[i] = Math.tanh((x + 0.04 * amount * x * x) * drive) / Math.max(0.0001, norm);
    }
    return curve;
  }

  function createImpulse(ctx, seconds, preset = 'hall') {
    const rate = ctx.sampleRate;
    const durScale = preset === 'room' ? 0.45 : preset === 'spring' ? 0.75 : preset === 'plate' ? 0.9 : 1.0;
    const length = Math.max(1, Math.floor(rate * clamp(seconds * durScale, 0.2, 8)));
    const impulse = ctx.createBuffer(2, length, rate);
    const pow = preset === 'room' ? 3.8 : preset === 'plate' ? 2.1 : preset === 'spring' ? 2.4 : 2.6;
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      let seed = (preset === 'plate' ? 0xa53a9b17 : preset === 'spring' ? 0x61c88647 : 0x9e3779b9) ^ (ch * 0x85ebca6b);
      let lp = 0;
      for (let i = 0; i < length; i += 1) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        let noise = (seed / 4294967296) * 2 - 1;
        const t = i / length;
        let env = Math.pow(1 - t, pow);
        if (preset === 'room') {
          if (i < rate * 0.028 && i % 137 < 4) noise *= 1.85;
        } else if (preset === 'plate') {
          env *= Math.min(1, i / Math.max(1, rate * 0.008));
        } else if (preset === 'spring') {
          const chirp = Math.sin(t * Math.PI * (65 + ch * 4) + Math.sin(t * 22) * 3.2);
          noise = noise * 0.55 + chirp * 0.45 * Math.pow(1 - t, 1.8);
        } else if (i < rate * 0.018) {
          env *= 0.72;
        }
        lp += (noise - lp) * (preset === 'plate' ? 0.82 : preset === 'room' ? 0.58 : 0.68);
        data[i] = lp * env;
      }
    }
    return impulse;
  }

  function setParam(param, value, immediate) {
    if (!param) return;
    const v = Number.isFinite(value) ? value : 0;
    if (immediate) {
      param.value = v;
    } else {
      try {
        param.setTargetAtTime(v, audio.ctx.currentTime, 0.015);
      } catch (error) {
        param.value = v;
      }
    }
  }

  function trackAudibleFactor(track) {
    const anySolo = project.tracks.some((t) => t.solo) || (project.groups || []).some((group) => group.solo);
    if (track.mute) return 0;
    const group = track.groupId ? (project.groups || []).find((item) => item.id === track.groupId) : null;
    if (group && group.mute) return 0;
    if (anySolo) {
      const groupSolo = !!(group && group.solo);
      if (!track.solo && !groupSolo) return 0;
    }
    return 1;
  }

  function hasTrackAutomation(track) {
    if (!track || !track.automation) return false;
    return AUTOMATION_TRACK_TARGETS.some((target) => (track.automation[target] || []).length > 0);
  }

  function hasAnyAutomation() {
    if (project.tracks.some((track) => hasTrackAutomation(track))) return true;
    return !!(project.master && project.master.automation && project.master.automation.volume && project.master.automation.volume.length);
  }

  function automationValueAt(points, time, fallback = 0) {
    if (!Array.isArray(points) || !points.length) return fallback;
    if (time <= points[0].t) return points[0].v;
    for (let i = 1; i < points.length; i += 1) {
      if (time <= points[i].t) {
        const prev = points[i - 1];
        const span = points[i].t - prev.t;
        if (span <= 0.00001) return points[i].v;
        const ratio = (time - prev.t) / span;
        return prev.v + (points[i].v - prev.v) * ratio;
      }
    }
    return points[points.length - 1].v;
  }

  function automationParamEntries(graph) {
    const entries = [];
    if (!graph) return entries;
    for (const track of project.tracks) {
      const nodes = graph.tracks.get(track.id);
      if (!nodes) continue;
      const automation = track.automation || defaultAutomationPoints();
      entries.push({ param: nodes.automationGain.gain, points: automation.volume || [] });
      entries.push({ param: nodes.pan.pan, points: automation.pan || [] });
      entries.push({ param: nodes.reverbSend.gain, points: automation.reverb || [] });
      entries.push({ param: nodes.delaySend.gain, points: automation.delay || [] });
    }
    if (graph.master && graph.master.volume && !graph.stemMode) {
      const masterAutomation = project.master && project.master.automation ? project.master.automation : {};
      entries.push({ param: graph.master.volume.gain, points: masterAutomation.volume || [] });
    }
    return entries;
  }

  function scheduleAutomationCurve(param, points, startPos, startCtx, endPos) {
    if (!param || !Array.isArray(points) || !points.length || !(endPos > startPos + 0.0001)) return;
    const when0 = Math.max(startCtx, 0);
    param.setValueAtTime(automationValueAt(points, startPos), when0);
    for (const point of points) {
      if (point.t <= startPos + 0.0001) continue;
      if (point.t >= endPos - 0.0001) break;
      param.linearRampToValueAtTime(point.v, when0 + (point.t - startPos));
    }
    param.linearRampToValueAtTime(automationValueAt(points, endPos), when0 + (endPos - startPos));
  }

  function resetAutomationSchedules(graph) {
    if (!graph) return;
    for (const entry of automationParamEntries(graph)) {
      try { entry.param.cancelScheduledValues(0); } catch (error) { /* no-op */ }
    }
    automationScheduled = false;
    applyGraphParameters(graph, true, true);
  }

  function scheduleAutomationForRange(ctx, graph, startPos, startCtx, endPos) {
    if (!graph || !(endPos > startPos + 0.0001)) return;
    let scheduled = false;
    for (const entry of automationParamEntries(graph)) {
      if (!entry.points.length) continue;
      scheduleAutomationCurve(entry.param, entry.points, startPos, startCtx, endPos);
      scheduled = true;
    }
    if (scheduled && graph === audio.graph) automationScheduled = true;
  }

  function createGroupChain(graph, group) {
    const ctx = graph.ctx;
    const input = ctx.createGain();
    const pan = ctx.createStereoPanner();
    const fader = ctx.createGain();
    const dry = ctx.createGain();
    const reverbSend = ctx.createGain();
    const delaySend = ctx.createGain();
    const analyser = graph.offline ? null : ctx.createAnalyser();
    if (analyser) {
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.62;
    }
    input.connect(pan);
    pan.connect(fader);
    fader.connect(dry);
    dry.connect(graph.master.input);
    fader.connect(reverbSend);
    reverbSend.connect(graph.master.reverbInput);
    fader.connect(delaySend);
    delaySend.connect(graph.master.delayInput);
    if (analyser) fader.connect(analyser);
    const nodes = { input, pan, fader, dry, reverbSend, delaySend, analyser };
    graph.groups.set(group.id, nodes);
    return nodes;
  }

  function createTrackChain(graph, track) {
    const ctx = graph.ctx;
    const input = ctx.createGain();
    const eqFilters = EQ_BAND_DEFAULTS.map((band) => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = band.freq;
      filter.Q.value = band.q;
      filter.gain.value = 0;
      return filter;
    });
    const comp = ctx.createDynamicsCompressor();
    const compWet = ctx.createGain();
    const compDry = ctx.createGain();
    const pan = ctx.createStereoPanner();
    const fader = ctx.createGain();
    const dry = ctx.createGain();
    const reverbSend = ctx.createGain();
    const delaySend = ctx.createGain();
    const automationGain = ctx.createGain();
    automationGain.gain.value = 1;
    const sidechainGain = ctx.createGain();
    sidechainGain.gain.value = 1;
    const analyser = graph.offline ? null : ctx.createAnalyser();
    dry.gain.value = 1;
    compWet.gain.value = 0;
    compDry.gain.value = 1;
    comp.knee.value = 8;
    if (analyser) {
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
    }
    let eqTail = input;
    for (const filter of eqFilters) {
      eqTail.connect(filter);
      eqTail = filter;
    }
    eqTail.connect(comp);
    eqTail.connect(compDry);
    comp.connect(compWet);
    compWet.connect(pan);
    compDry.connect(pan);
    pan.connect(fader);
    fader.connect(automationGain);
    automationGain.connect(sidechainGain);
    const moduleChain = createModuleChain(graph, 'track', track.id);
    const tail = moduleChain ? moduleChain.output : sidechainGain;
    if (moduleChain) sidechainGain.connect(moduleChain.input);
    tail.connect(dry);
    const group = track.groupId ? graph.groups.get(track.groupId) : null;
    dry.connect(group ? group.input : graph.master.input);
    tail.connect(reverbSend);
    reverbSend.connect(graph.master.reverbInput);
    tail.connect(delaySend);
    delaySend.connect(graph.master.delayInput);
    if (analyser) tail.connect(analyser);
    const nodes = {
      input,
      eqFilters,
      comp,
      compWet,
      compDry,
      pan,
      fader,
      automationGain,
      sidechainGain,
      dry,
      reverbSend,
      delaySend,
      analyser
    };
    graph.tracks.set(track.id, nodes);
    return nodes;
  }

  function setLimiterRouting(graph, on) {
    if (graph.limiterOn === on) return;
    const ctx = graph.ctx;
    const volume = graph.master.volume;
    const limiter = graph.master.limiter;
    const dest = graph.master.mixGate || ctx.destination;
    try {
      if (on) {
        try { volume.disconnect(dest); } catch (error) { /* not connected */ }
        try { limiter.disconnect(dest); } catch (error) { /* not connected */ }
        volume.connect(limiter);
        limiter.connect(dest);
      } else {
        try { volume.disconnect(limiter); } catch (error) { /* not connected */ }
        try { limiter.disconnect(dest); } catch (error) { /* not connected */ }
        volume.connect(dest);
      }
    } catch (error) {
      console.error('[Studio] limiter routing', error);
    }
    graph.limiterOn = on;
  }

  function buildGraph(ctx, offline, options = {}) {
    const stemMode = !!options.stemMode;
    const onlyTrackId = options.onlyTrackId || null;
    const graph = {
      ctx,
      offline: !!offline,
      stemMode,
      onlyTrackId,
      tracks: new Map(),
      groups: new Map(),
      moduleInstances: [],
      limiterOn: true,
      reverbKey: null,
      warmthAmount: -1,
      master: {}
    };
    const master = graph.master;
    master.input = ctx.createGain();
    master.widthDry = ctx.createGain();
    master.widthWet = ctx.createGain();
    // Mid/Side Stereo Width + <120Hz Bass Mono matrix.
    master.msSplit = ctx.createChannelSplitter(2);
    master.msMidL = ctx.createGain(); master.msMidL.gain.value = 0.5;
    master.msMidR = ctx.createGain(); master.msMidR.gain.value = 0.5;
    master.msSideL = ctx.createGain(); master.msSideL.gain.value = 0.5;
    master.msSideR = ctx.createGain(); master.msSideR.gain.value = -0.5;
    master.msSideGain = ctx.createGain(); master.msSideGain.gain.value = 1;
    master.msSideHpf = ctx.createBiquadFilter(); master.msSideHpf.type = 'highpass'; master.msSideHpf.frequency.value = 20;
    master.msSideInv = ctx.createGain(); master.msSideInv.gain.value = -1;
    master.msMerge = ctx.createChannelMerger(2);
    master.msSum = ctx.createGain();
    master.msMidL.connect(master.msMerge, 0, 0);
    master.msMidR.connect(master.msMerge, 0, 0);
    master.msMidL.connect(master.msMerge, 0, 1);
    master.msMidR.connect(master.msMerge, 0, 1);
    master.msSplit.connect(master.msMidL, 0);
    master.msSplit.connect(master.msMidR, 1);
    master.msSplit.connect(master.msSideL, 0);
    master.msSplit.connect(master.msSideR, 1);
    master.msSideL.connect(master.msSideHpf);
    master.msSideR.connect(master.msSideHpf);
    master.msSideHpf.connect(master.msSideGain);
    master.msSideGain.connect(master.msMerge, 0, 0);
    master.msSideGain.connect(master.msSideInv);
    master.msSideInv.connect(master.msMerge, 0, 1);
    master.msMerge.connect(master.msSum);
    master.msSum.connect(master.widthWet);

    // Analog Tape/Tube Warmth (4x oversampled soft clipper, dry/wet blended).
    master.warmthIn = ctx.createGain();
    master.warmthDry = ctx.createGain();
    master.warmthWet = ctx.createGain();
    master.warmthShaper = ctx.createWaveShaper();
    master.warmthShaper.oversample = '4x';
    master.warmthShaper.curve = makeWarmthCurve(0);
    master.warmthOut = ctx.createGain();
    master.warmthIn.connect(master.warmthDry);
    master.warmthIn.connect(master.warmthShaper);
    master.warmthShaper.connect(master.warmthWet);
    master.warmthDry.connect(master.warmthOut);
    master.warmthWet.connect(master.warmthOut);

    master.volume = ctx.createGain();
    master.limiter = ctx.createDynamicsCompressor();
    master.limiter.threshold.value = -1;
    master.limiter.knee.value = 0;
    master.limiter.ratio.value = 20;
    master.limiter.attack.value = 0.002;
    master.limiter.release.value = 0.12;
    master.analyser = offline ? null : ctx.createAnalyser();
    if (master.analyser) {
      master.analyser.fftSize = 2048;
      master.analyser.smoothingTimeConstant = 0.62;
    }

    // Upgraded Reverb: Input -> Pre-Delay -> 120Hz HPF -> Convolver -> Damping LPF -> Return
    master.reverbInput = ctx.createGain();
    master.reverbPreDelay = ctx.createDelay(0.2);
    master.reverbHpf = ctx.createBiquadFilter();
    master.reverbHpf.type = 'highpass';
    master.reverbHpf.frequency.value = 120;
    master.convolver = ctx.createConvolver();
    master.reverbDamp = ctx.createBiquadFilter();
    master.reverbDamp.type = 'lowpass';
    master.reverbDamp.frequency.value = 6500;
    master.reverbReturn = ctx.createGain();
    master.reverbReturn.gain.value = 0.95;
    master.reverbInput.connect(master.reverbPreDelay);
    master.reverbPreDelay.connect(master.reverbHpf);
    master.reverbHpf.connect(master.convolver);
    master.convolver.connect(master.reverbDamp);
    master.reverbDamp.connect(master.reverbReturn);
    master.reverbReturn.connect(master.input);

    // Upgraded Dual-Line Stereo / Ping-Pong Delay
    master.delayInput = ctx.createGain();
    master.delay = ctx.createDelay(4.0);
    master.delayR = ctx.createDelay(4.0);
    master.delayTone = ctx.createBiquadFilter();
    master.delayTone.type = 'lowpass';
    master.delayTone.frequency.value = 3600;
    master.delayTone.Q.value = 0.5;
    master.delayToneR = ctx.createBiquadFilter();
    master.delayToneR.type = 'lowpass';
    master.delayToneR.frequency.value = 3400;
    master.delayToneR.Q.value = 0.5;
    master.delayFeedback = ctx.createGain();
    master.delayFeedbackR = ctx.createGain();
    master.delayDirectFb = ctx.createGain();
    master.delayCrossFb = ctx.createGain();
    master.delayMerge = ctx.createChannelMerger(2);
    master.delayReturn = ctx.createGain();
    master.delayReturn.gain.value = 0.95;
    master.delayInput.connect(master.delay);
    master.delayInput.connect(master.delayDirectFb);
    master.delayDirectFb.connect(master.delayR);
    master.delay.connect(master.delayTone);
    master.delayR.connect(master.delayToneR);
    // Mono / normal feedback vs Ping-Pong cross-feedback.
    master.delayTone.connect(master.delayFeedback);
    master.delayToneR.connect(master.delayFeedbackR);
    master.delayFeedback.connect(master.delayR);
    master.delayFeedbackR.connect(master.delay);
    master.delayTone.connect(master.delayMerge, 0, 0);
    master.delayToneR.connect(master.delayMerge, 0, 1);
    master.delayMerge.connect(master.delayReturn);
    master.delayReturn.connect(master.input);

    master.mixGate = ctx.createGain();
    master.mixGate.gain.value = refAbActive && !offline ? 0 : 1;
    if (stemMode) {
      master.input.connect(master.volume);
      master.volume.gain.value = 1;
      master.volume.connect(ctx.destination);
      graph.limiterOn = false;
    } else {
      const projectModuleChain = createModuleChain(graph, 'project', null);
      const postMod = projectModuleChain ? projectModuleChain.output : master.input;
      if (projectModuleChain) master.input.connect(projectModuleChain.input);
      postMod.connect(master.widthDry);
      postMod.connect(master.msSplit);
      master.widthDry.connect(master.warmthIn);
      master.widthWet.connect(master.warmthIn);
      master.warmthOut.connect(master.volume);
      master.volume.connect(master.limiter);
      master.limiter.connect(master.mixGate);
      master.mixGate.connect(ctx.destination);
    }
    if (master.analyser) {
      master.volume.connect(master.analyser);
      master.scopeSplit = ctx.createChannelSplitter(2);
      master.analyserL = ctx.createAnalyser();
      master.analyserR = ctx.createAnalyser();
      master.analyserL.fftSize = 1024;
      master.analyserR.fftSize = 1024;
      master.volume.connect(master.scopeSplit);
      master.scopeSplit.connect(master.analyserL, 0);
      master.scopeSplit.connect(master.analyserR, 1);
    }
    for (const group of project.groups || []) createGroupChain(graph, group);
    for (const track of project.tracks) {
      if (onlyTrackId && track.id !== onlyTrackId) continue;
      createTrackChain(graph, track);
    }
    applyGraphParameters(graph, true);
    return graph;
  }

  function applyGraphParameters(graph, immediate, forceAll = false) {
    if (!graph) return;
    const ctx = graph.ctx;
    const m = graph.master;
    const masterVolumePoints = project.master && project.master.automation ? project.master.automation.volume : [];
    if (!graph.stemMode) {
      if (forceAll || !masterVolumePoints.length) setParam(m.volume.gain, project.master.gain, immediate);
    }
    const pm = project.master || defaultMaster();
    const reverbKey = `${pm.reverbPreset || 'hall'}:${pm.reverbDecay}`;
    if (graph.reverbKey !== reverbKey) {
      m.convolver.buffer = createImpulse(ctx, pm.reverbDecay, pm.reverbPreset || 'hall');
      graph.reverbKey = reverbKey;
    }
    if (m.reverbPreDelay) setParam(m.reverbPreDelay.delayTime, clampNum(pm.reverbPreDelay, 0, 0.12, 0.015), immediate);
    if (m.reverbDamp) setParam(m.reverbDamp.frequency, clampNum(pm.reverbDamp, 1200, 16000, 6500), immediate);
    const delayTime = clamp(beatSec() * delayBeatMultiplier(pm.delayDivision || '1/8D'), 0.02, 3.8);
    setParam(m.delay.delayTime, delayTime, immediate);
    if (m.delayR) setParam(m.delayR.delayTime, pm.delayPingPong ? delayTime * 1.0 : delayTime, immediate);
    setParam(m.delayFeedback.gain, pm.delayFeedback, immediate);
    if (m.delayFeedbackR) setParam(m.delayFeedbackR.gain, pm.delayFeedback, immediate);
    if (m.delayDirectFb) setParam(m.delayDirectFb.gain, pm.delayPingPong ? 0 : 1, immediate);
    if (!graph.stemMode) {
      const width = clampNum(pm.stereoWidth, 0, 2, 1);
      const useMs = Math.abs(width - 1) > 0.01 || !!pm.bassMono;
      if (m.widthDry && m.widthWet) {
        setParam(m.widthDry.gain, useMs ? 0 : 1, immediate);
        setParam(m.widthWet.gain, useMs ? 1 : 0, immediate);
        setParam(m.msSideGain.gain, width, immediate);
        setParam(m.msSideHpf.frequency, pm.bassMono ? 120 : 20, immediate);
      }
      const warmth = clampNum(pm.warmth, 0, 1, 0);
      if (m.warmthShaper && Math.abs(graph.warmthAmount - warmth) > 0.005) {
        m.warmthShaper.curve = makeWarmthCurve(warmth);
        graph.warmthAmount = warmth;
      }
      if (m.warmthDry && m.warmthWet) {
        setParam(m.warmthDry.gain, 1 - warmth * 0.85, immediate);
        setParam(m.warmthWet.gain, warmth * 0.85, immediate);
      }
      if (m.limiter) {
        setParam(m.limiter.threshold, clampNum(pm.limiterCeiling, -3, -0.1, -1.0), immediate);
      }
      setLimiterRouting(graph, pm.limiter);
    }
    for (const track of project.tracks) {
      const nodes = graph.tracks.get(track.id);
      if (!nodes) continue;
      const bands = track.eq && Array.isArray(track.eq.bands) ? track.eq.bands : [];
      for (let index = 0; index < EQ_BAND_DEFAULTS.length; index += 1) {
        const filter = nodes.eqFilters && nodes.eqFilters[index];
        const band = bands[index] || { freq: EQ_BAND_DEFAULTS[index].freq, gain: 0, q: EQ_BAND_DEFAULTS[index].q };
        if (!filter) continue;
        setParam(filter.frequency, clampNum(band.freq, 20, 20000, EQ_BAND_DEFAULTS[index].freq), immediate);
        setParam(filter.Q, clampNum(band.q, 0.3, 8, EQ_BAND_DEFAULTS[index].q), immediate);
        setParam(filter.gain, clampNum(band.gain, -18, 18, 0), immediate);
      }
      setParam(nodes.comp.threshold, track.comp.threshold, immediate);
      setParam(nodes.comp.ratio, track.comp.ratio, immediate);
      setParam(nodes.comp.attack, track.comp.attack, immediate);
      setParam(nodes.comp.release, track.comp.release, immediate);
      const compEnabled = track.comp.enabled !== false;
      setParam(nodes.compWet.gain, compEnabled ? 1 : 0, immediate);
      setParam(nodes.compDry.gain, compEnabled ? 0 : 1, immediate);
      const automation = track.automation || defaultAutomationPoints();
      const volumeAutomated = !!(automation.volume && automation.volume.length);
      if (forceAll || !volumeAutomated) setParam(nodes.automationGain.gain, 1, immediate);
      setParam(nodes.fader.gain, volumeAutomated ? trackAudibleFactor(track) : trackEffectiveGain(track), immediate);
      if (forceAll || !(automation.pan && automation.pan.length)) setParam(nodes.pan.pan, track.pan, immediate);
      if (forceAll || !(automation.reverb && automation.reverb.length)) setParam(nodes.reverbSend.gain, track.sends.reverb, immediate);
      if (forceAll || !(automation.delay && automation.delay.length)) setParam(nodes.delaySend.gain, track.sends.delay, immediate);
    }
    for (const group of project.groups || []) {
      const nodes = graph.groups.get(group.id);
      if (!nodes) continue;
      setParam(nodes.pan.pan, group.pan, immediate);
      setParam(nodes.fader.gain, group.gain, immediate);
      setParam(nodes.reverbSend.gain, group.sends.reverb, immediate);
      setParam(nodes.delaySend.gain, group.sends.delay, immediate);
    }
  }

  function disconnectGraph(graph) {
    if (!graph) return;
    if (Array.isArray(graph.moduleInstances)) {
      for (const record of graph.moduleInstances) {
        try {
          if (record && record.instance && typeof record.instance.destroy === 'function') record.instance.destroy();
        } catch (error) { /* already gone */ }
      }
    }
    const all = [];
    if (graph.master) all.push(...Object.values(graph.master));
    for (const nodes of graph.tracks.values()) all.push(...Object.values(nodes));
    for (const nodes of graph.groups.values()) all.push(...Object.values(nodes));
    for (const node of all) {
      if (node && typeof node.disconnect === 'function') {
        try { node.disconnect(); } catch (error) { /* already gone */ }
      }
    }
  }

  function stopScheduledNodes() {
    for (const item of audio.scheduled) {
      try { if (item.node && typeof item.node.stop === 'function') item.node.stop(); } catch (error) { /* no-op */ }
      try { if (item.node) item.node.disconnect(); } catch (error) { /* no-op */ }
      try { if (item.gain) item.gain.disconnect(); } catch (error) { /* no-op */ }
    }
    audio.scheduled.clear();
  }

  function rebuildLiveGraph() {
    if (!audio.ctx) return;
    if (audio.transport.playing) {
      const pos = currentPosition();
      stopTransportAt(pos);
    }
    stopScheduledNodes();
    if (audio.graph) disconnectGraph(audio.graph);
    audio.graph = buildGraph(audio.ctx, false);
  }

  function syncLiveGraph() {
    if (audio.graph) applyGraphParameters(audio.graph, false, !audio.transport.playing);
  }

  // ------------------------------------------------------------
  // Transport and scheduling
  // ------------------------------------------------------------
  function getClipPlaybackBuffer(clip, rec) {
    if (!rec || !rec.buffer) return null;
    if (!clip || !clip.reversed || clip.kind === 'midi') return rec.buffer;
    const src = rec.buffer;
    const cached = reversedBufferCache.get(src);
    if (cached) return cached;
    const ctx = audio.ctx;
    if (!ctx) return src;
    const rev = ctx.createBuffer(src.numberOfChannels, src.length, src.sampleRate);
    for (let ch = 0; ch < src.numberOfChannels; ch += 1) {
      const from = src.getChannelData(ch);
      const to = rev.getChannelData(ch);
      const last = from.length - 1;
      for (let i = 0; i <= last; i += 1) to[i] = from[last - i];
    }
    reversedBufferCache.set(src, rev);
    return rev;
  }

  function getClipPeaks(clip, rec) {
    if (!rec || !rec.peaks) return null;
    if (!clip || !clip.reversed || clip.kind === 'midi') return rec.peaks;
    const cached = reversedPeaksCache.get(rec.peaks);
    if (cached) return cached;
    const n = rec.peaks.min.length;
    const min = new Float32Array(n);
    const max = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      min[i] = rec.peaks.min[n - 1 - i];
      max[i] = rec.peaks.max[n - 1 - i];
    }
    const rev = { min, max };
    reversedPeaksCache.set(rec.peaks, rev);
    return rev;
  }

  function getClipTileLength(clip, bufferDuration) {
    const natural = Math.max(CLIP_MIN, bufferDuration - clip.offset);
    if (clip.loopSpan && clip.loopSpan > CLIP_MIN) {
      return Math.max(CLIP_MIN, Math.min(clip.loopSpan, natural));
    }
    return natural;
  }

  function computeTrackOverlaps(track) {
    const overlaps = [];
    const byClip = new Map();
    if (!track || !Array.isArray(track.clips) || track.clips.length < 2) return { overlaps, byClip };
    const sorted = [...track.clips].sort((a, b) => a.start - b.start);
    for (let i = 0; i < sorted.length; i += 1) {
      const a = sorted[i];
      const aEnd = a.start + a.duration;
      for (let j = i + 1; j < sorted.length; j += 1) {
        const b = sorted[j];
        if (b.start >= aEnd - 0.015) break;
        const ovStart = Math.max(a.start, b.start);
        const ovEnd = Math.min(aEnd, b.start + b.duration);
        const len = ovEnd - ovStart;
        if (len < 0.015) continue;
        overlaps.push({ a, b, start: ovStart, end: ovEnd, duration: len });
        const aEntry = byClip.get(a.id) || { fadeInOv: 0, fadeOutOv: 0 };
        aEntry.fadeOutOv = Math.max(aEntry.fadeOutOv, len);
        byClip.set(a.id, aEntry);
        const bEntry = byClip.get(b.id) || { fadeInOv: 0, fadeOutOv: 0 };
        bEntry.fadeInOv = Math.max(bEntry.fadeInOv, len);
        byClip.set(b.id, bEntry);
      }
    }
    return { overlaps, byClip };
  }

  function buildEqualPowerCurve(samples, isFadeIn) {
    const curve = new Float32Array(samples);
    const last = Math.max(1, samples - 1);
    for (let i = 0; i < samples; i += 1) {
      const p = i / last;
      curve[i] = isFadeIn ? Math.sin(p * Math.PI * 0.5) : Math.cos(p * Math.PI * 0.5);
    }
    return curve;
  }

  function scheduleClipEnvelope(param, clip, relStart, relEnd, when, overlapInfo) {
    const base = clip.gain;
    const dur = Math.max(CLIP_MIN, clip.duration);
    const fadeIn = Math.min(Math.max(0, clip.fadeIn, overlapInfo ? overlapInfo.fadeInOv : 0), dur);
    const fadeOut = Math.min(Math.max(0, clip.fadeOut, overlapInfo ? overlapInfo.fadeOutOv : 0), dur);
    const equalPowerIn = !!(overlapInfo && overlapInfo.fadeInOv >= clip.fadeIn && overlapInfo.fadeInOv > 0.01);
    const equalPowerOut = !!(overlapInfo && overlapInfo.fadeOutOv >= clip.fadeOut && overlapInfo.fadeOutOv > 0.01);
    const at = (t) => {
      let factor = 1;
      if (fadeIn > 0 && t < fadeIn) {
        const p = clamp(t / fadeIn, 0, 1);
        factor = Math.min(factor, equalPowerIn ? Math.sin(p * Math.PI * 0.5) : p);
      }
      if (fadeOut > 0 && t > dur - fadeOut) {
        const p = clamp((dur - t) / fadeOut, 0, 1);
        factor = Math.min(factor, equalPowerOut ? Math.sin(p * Math.PI * 0.5) : p);
      }
      return base * factor;
    };
    const start = Math.max(0, relStart);
    const end = Math.max(start, relEnd);
    const when0 = when;
    param.setValueAtTime(at(start), when0);
    if (fadeIn > 0 && start < fadeIn && end > start) {
      const fiEnd = Math.min(fadeIn, end);
      const fiDur = fiEnd - start;
      if (fiDur > 0.002) {
        if (equalPowerIn) {
          const steps = 16;
          const curve = new Float32Array(steps);
          for (let i = 0; i < steps; i += 1) curve[i] = at(start + (fiDur * i) / (steps - 1));
          try { param.setValueCurveAtTime(curve, when0, fiDur); } catch (e) { param.linearRampToValueAtTime(at(fiEnd), when0 + fiDur); }
        } else {
          param.linearRampToValueAtTime(at(fiEnd), when0 + fiDur);
        }
      }
    }
    if (fadeOut > 0) {
      const fadeStart = dur - fadeOut;
      if (end > fadeStart) {
        const foStart = Math.max(start, fadeStart);
        const foOffset = foStart - start;
        const foDur = end - foStart;
        if (foOffset > 0.001) param.setValueAtTime(at(foStart), when0 + foOffset);
        if (foDur > 0.002) {
          if (equalPowerOut) {
            const steps = 16;
            const curve = new Float32Array(steps);
            for (let i = 0; i < steps; i += 1) curve[i] = at(foStart + (foDur * i) / (steps - 1));
            try { param.setValueCurveAtTime(curve, when0 + foOffset, foDur); } catch (e) { param.linearRampToValueAtTime(at(end), when0 + (end - start)); }
          } else {
            param.linearRampToValueAtTime(at(end), when0 + (end - start));
          }
        }
      }
    }
  }

  function trackScheduledItem(item) {
    audio.scheduled.add(item);
    if (item.node) {
      item.node.onended = () => {
        audio.scheduled.delete(item);
        try { item.node.disconnect(); } catch (error) { /* no-op */ }
        try { if (item.gain) item.gain.disconnect(); } catch (error) { /* no-op */ }
      };
    }
  }

  function scheduleRangeToGraph(ctx, graph, startPos, startCtx, endPos, onItem) {
    if (!graph || endPos <= startPos + 1e-6) return;
    for (const track of project.tracks) {
      const nodes = graph.tracks.get(track.id);
      if (!nodes) continue;
      const { byClip } = computeTrackOverlaps(track);
      for (const clip of track.clips) {
        const rec = getBufferRecord(clip.bufferId);
        if (!rec) continue;
        const bufferDuration = rec.buffer.duration;
        if (clip.offset >= bufferDuration - 0.001) continue;
        const playBuffer = getClipPlaybackBuffer(clip, rec) || rec.buffer;
        const tileLen = getClipTileLength(clip, bufferDuration);
        const isLooped = clip.kind !== 'midi' && clip.duration > tileLen + 0.005;
        const effectiveDuration = isLooped ? clip.duration : Math.min(clip.duration, bufferDuration - clip.offset);
        const clipEnd = clip.start + effectiveDuration;
        if (clipEnd <= startPos || clip.start >= endPos) continue;
        const ovInfo = byClip.get(clip.id) || null;
        if (!isLooped) {
          const overlapStart = Math.max(startPos, clip.start);
          const overlapEnd = Math.min(endPos, clipEnd);
          if (overlapEnd <= overlapStart + 0.003) continue;
          const offset = clip.offset + (overlapStart - clip.start);
          const duration = Math.min(overlapEnd - overlapStart, bufferDuration - offset);
          if (duration <= 0.003) continue;
          const source = ctx.createBufferSource();
          source.buffer = playBuffer;
          const gain = ctx.createGain();
          scheduleClipEnvelope(gain.gain, clip, overlapStart - clip.start, overlapEnd - clip.start, startCtx + (overlapStart - startPos), ovInfo);
          source.connect(gain);
          gain.connect(nodes.input);
          const when = Math.max(ctx.currentTime, startCtx + (overlapStart - startPos));
          try { source.start(when, offset, duration); } catch (error) { console.warn('[Studio] could not schedule clip', error); continue; }
          if (onItem) onItem({ node: source, gain });
        } else {
          const envStart = Math.max(startPos, clip.start);
          const envEnd = Math.min(endPos, clipEnd);
          if (envEnd <= envStart + 0.003) continue;
          const envGain = ctx.createGain();
          scheduleClipEnvelope(envGain.gain, clip, envStart - clip.start, envEnd - clip.start, startCtx + (envStart - startPos), ovInfo);
          envGain.connect(nodes.input);
          const firstTile = Math.max(0, Math.floor((envStart - clip.start) / tileLen));
          const lastTile = Math.floor((envEnd - clip.start - 0.001) / tileLen);
          for (let k = firstTile; k <= lastTile; k += 1) {
            const tileStart = clip.start + k * tileLen;
            const tileEnd = Math.min(clipEnd, tileStart + tileLen);
            const segStart = Math.max(envStart, tileStart);
            const segEnd = Math.min(envEnd, tileEnd);
            if (segEnd <= segStart + 0.003) continue;
            const bufOffset = clip.offset + (segStart - tileStart);
            const segDur = Math.min(segEnd - segStart, bufferDuration - bufOffset);
            if (segDur <= 0.003) continue;
            const source = ctx.createBufferSource();
            source.buffer = playBuffer;
            const tileGain = ctx.createGain();
            const when = Math.max(ctx.currentTime, startCtx + (segStart - startPos));
            const seam = Math.min(0.004, segDur * 0.25);
            tileGain.gain.setValueAtTime(k > 0 && segStart <= tileStart + 0.001 ? 0.0001 : 1, when);
            if (k > 0 && segStart <= tileStart + 0.001) tileGain.gain.linearRampToValueAtTime(1, when + seam);
            if (tileEnd < clipEnd - 0.001 && segEnd >= tileEnd - 0.001 && segDur > seam * 2) {
              tileGain.gain.setValueAtTime(1, when + segDur - seam);
              tileGain.gain.linearRampToValueAtTime(0.0001, when + segDur);
            }
            source.connect(tileGain);
            tileGain.connect(envGain);
            try { source.start(when, bufOffset, segDur); } catch (error) { continue; }
            if (onItem) onItem({ node: source, gain: tileGain });
          }
          if (onItem) onItem({ node: null, gain: envGain });
        }
      }
    }
  }

  function scheduleClick(ctx, graph, when, accent) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = accent ? 1550 : 960;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.2 : 0.11, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.065);
    osc.connect(gain);
    gain.connect(graph.master.input);
    osc.start(when);
    osc.stop(when + 0.09);
    const item = { node: osc, gain };
    trackScheduledItem(item);
  }

  function scheduleClicks(startPos, startCtx, endPos) {
    if (!project.metronome) return;
    const beat = beatSec();
    const firstBeat = Math.ceil((startPos - 1e-7) / beat);
    const lastBeat = Math.floor((endPos - 1e-7) / beat);
    for (let n = firstBeat; n <= lastBeat; n += 1) {
      const when = startCtx + n * beat - startPos;
      if (when < audio.ctx.currentTime + 0.003) continue;
      scheduleClick(audio.ctx, audio.graph, when, n % project.beatsPerBar === 0);
    }
  }

  function getBufferEnvelope(rec) {
    if (!rec || !rec.buffer) return null;
    const cached = bufferEnvelopeCache.get(rec.buffer);
    if (cached) return cached;
    const src = rec.buffer;
    const hopSec = 0.01;
    const hop = Math.max(1, Math.floor(src.sampleRate * hopSec));
    const bins = Math.max(1, Math.ceil(src.length / hop));
    const env = new Float32Array(bins);
    const ch0 = src.getChannelData(0);
    const ch1 = src.numberOfChannels > 1 ? src.getChannelData(1) : ch0;
    for (let b = 0; b < bins; b += 1) {
      const a = b * hop;
      const e = Math.min(src.length, a + hop);
      let sum = 0;
      for (let i = a; i < e; i += 1) {
        const s = (ch0[i] + ch1[i]) * 0.5;
        sum += s * s;
      }
      env[b] = Math.sqrt(sum / Math.max(1, e - a));
    }
    const result = { env, hopSec, duration: src.duration };
    bufferEnvelopeCache.set(src, result);
    return result;
  }

  function scheduleSidechainForRange(ctx, graph, startPos, startCtx, endPos) {
    if (!graph || !(endPos > startPos + 0.01)) return;
    const stepSec = 0.01;
    const count = Math.max(2, Math.min(24000, Math.ceil((endPos - startPos) / stepSec) + 1));
    for (const track of project.tracks) {
      const nodes = graph.tracks.get(track.id);
      if (!nodes || !nodes.sidechainGain) continue;
      const sc = track.sidechain;
      if (!sc || !sc.sourceTrackId || sc.amount <= 0.005) {
        try { nodes.sidechainGain.gain.cancelScheduledValues(Math.max(0, startCtx)); } catch (e) { /* ok */ }
        nodes.sidechainGain.gain.setValueAtTime(1, Math.max(0, startCtx));
        continue;
      }
      const srcTrack = getTrack(sc.sourceTrackId);
      if (!srcTrack || !srcTrack.clips.length) continue;
      const threshLin = dbToGain(clampNum(sc.threshold, -48, -4, -22));
      const atkCoeff = 1 - Math.exp(-stepSec / Math.max(0.002, sc.attack || 0.01));
      const relCoeff = 1 - Math.exp(-stepSec / Math.max(0.03, sc.release || 0.18));
      const curve = new Float32Array(count);
      let envVal = 0;
      for (let i = 0; i < count; i += 1) {
        const t = startPos + (i / (count - 1)) * (endPos - startPos);
        let trig = 0;
        for (const c of srcTrack.clips) {
          if (t < c.start || t > c.start + c.duration) continue;
          const rec = getBufferRecord(c.bufferId);
          const be = getBufferEnvelope(rec);
          if (!be) continue;
          const tileLen = c.kind === 'midi' ? Math.max(c.duration, 0.001) : getClipTileLength(c, be.duration);
          const rel = (t - c.start) % tileLen;
          let bufT = c.offset + rel;
          if (c.reversed && c.kind !== 'midi') bufT = Math.max(0, be.duration - bufT);
          const bin = Math.min(be.env.length - 1, Math.max(0, Math.floor(bufT / be.hopSec)));
          trig = Math.max(trig, be.env[bin] * (c.gain || 1));
        }
        const over = trig > threshLin ? clamp((trig - threshLin) / Math.max(0.001, 0.55 - threshLin), 0, 1) : 0;
        envVal += (over - envVal) * (over > envVal ? atkCoeff : relCoeff);
        curve[i] = clamp(1 - envVal * clamp(sc.amount, 0, 1) * 0.92, 0.06, 1);
      }
      const when = Math.max(0, startCtx);
      try {
        nodes.sidechainGain.gain.cancelScheduledValues(when);
        nodes.sidechainGain.gain.setValueCurveAtTime(curve, when, Math.max(0.01, endPos - startPos));
      } catch (e) {
        nodes.sidechainGain.gain.setValueAtTime(1, when);
      }
    }
  }

  function scheduleRange(startPos, startCtx, endPos) {
    if (!audio.graph) return;
    scheduleRangeToGraph(audio.ctx, audio.graph, startPos, startCtx, endPos, trackScheduledItem);
    scheduleAutomationForRange(audio.ctx, audio.graph, startPos, startCtx, endPos);
    scheduleSidechainForRange(audio.ctx, audio.graph, startPos, startCtx, endPos);
    scheduleClicks(startPos, startCtx, endPos);
  }

  function currentPosition() {
    const t = audio.transport;
    if (!t.playing) return ui.position;
    const ctx = audio.ctx;
    if (!ctx) return t.startPos;
    if (ctx.currentTime < t.startCtx) return t.startPos;
    if (t.loop && project.loop.end > project.loop.start) {
      const loopStart = project.loop.start;
      const loopEnd = project.loop.end;
      const loopDur = loopEnd - loopStart;
      const elapsed = ctx.currentTime - t.startCtx;
      return loopStart + ((((t.startPos - loopStart) + elapsed) % loopDur) + loopDur) % loopDur;
    }
    return t.startPos + (ctx.currentTime - t.startCtx);
  }

  function stopAllSources() {
    stopScheduledNodes();
  }

  function stopTransportAt(position) {
    const t = audio.transport;
    if (t.loopTimer) {
      window.clearInterval(t.loopTimer);
      t.loopTimer = null;
    }
    t.playing = false;
    t.loop = false;
    t.recordMode = false;
    stopAllSources();
    if (automationScheduled && audio.graph) resetAutomationSchedules(audio.graph);
    ui.position = clamp(num(position, 0), 0, Math.max(timelineDuration(), 0));
    updatePlayheadUI(ui.position);
    updateReadout(ui.position);
    updateTransportUI();
  }

  async function play(options = {}) {
    if (transportStarting || audio.transport.playing) return;
    stopLoopPreview();
    stopVaultPreview();
    if (!audio.ctx) return;
    if (audio.ctx.state === 'suspended') {
      try { await audio.ctx.resume(); } catch (error) { console.warn('[Studio] audio resume', error); }
    }
    if (audio.ctx.state !== 'running') {
      showToast('The browser has not enabled audio yet. Press Play again.', 'error');
      return;
    }
    const recordMode = !!options.recordMode;
    const hasContent = project.tracks.some((t) => t.clips.length > 0);
    if (!hasContent && !recordMode) {
      showToast('Add audio first — import a file or open Beat Lab / Synth Lab.');
      return;
    }
    if (!audio.graph) rebuildLiveGraph();
    syncLiveGraph();
    transportStarting = true;
    try {
      const ctx = audio.ctx;
      const end = projectEnd();
      const loopEnabled = !options.ignoreLoop && !recordMode && project.loop.enabled && project.loop.end > project.loop.start + 0.05;
      let startPos = num(options.startPos, ui.position);
      if (options.startPos == null) startPos = ui.position;
      if (loopEnabled) {
        if (startPos < project.loop.start - 0.001 || startPos >= project.loop.end - 0.001) startPos = project.loop.start;
      } else if (!recordMode) {
        if (end > 0 && startPos >= end - 0.01) startPos = 0;
        if (end <= 0) {
          showToast('Add audio first — import a file or open Beat Lab / Synth Lab.');
          transportStarting = false;
          return;
        }
      }
      startPos = Math.max(0, startPos);
      const startDelay = options.startDelay == null ? 0.06 : Math.max(0.03, num(options.startDelay, 0.06));
      const startCtx = ctx.currentTime + startDelay;
      const t = audio.transport;
      t.playing = true;
      t.startCtx = startCtx;
      t.startPos = startPos;
      t.loop = loopEnabled;
      t.recordMode = recordMode;
      t.loopTimer = null;
      ui.position = startPos;
      if (loopEnabled) {
        scheduleRange(startPos, startCtx, project.loop.end);
        const nextLoop = startCtx + (project.loop.end - startPos);
        const loopDur = project.loop.end - project.loop.start;
        const scheduleAhead = () => {
          if (!audio.transport.playing || !audio.transport.loop) return;
          const horizon = ctx.currentTime + 1.6;
          let guard = 0;
          while (t.nextLoopStart < horizon && guard < 32) {
            if (t.nextLoopStart > ctx.currentTime - 0.05) {
              scheduleRange(project.loop.start, t.nextLoopStart, project.loop.end);
            }
            t.nextLoopStart += loopDur;
            guard += 1;
          }
        };
        t.nextLoopStart = nextLoop;
        t.scheduleAhead = scheduleAhead;
        t.loopTimer = window.setInterval(scheduleAhead, 150);
        scheduleAhead();
      } else {
        scheduleRange(startPos, startCtx, Math.max(end, startPos + 0.25));
      }
      updateTransportUI();
      updatePlayButtonUI();
    } catch (error) {
      console.error('[Studio] play failed', error);
      showToast('Could not start the transport. Press Play again.', 'error');
      stopTransportAt(ui.position);
    } finally {
      transportStarting = false;
    }
  }

  function pause() {
    if (!audio.transport.playing) return;
    const pos = currentPosition();
    stopTransportAt(pos);
  }

  function togglePlay() {
    if (recording) {
      if (!recording.stopping) stopRecording();
      return;
    }
    if (audio.transport.playing) pause();
    else play();
  }

  function returnToStart() {
    const wasPlaying = audio.transport.playing;
    if (wasPlaying) stopTransportAt(0);
    ui.position = 0;
    updatePlayheadUI(0);
    updateReadout(0);
  }

  function seekTo(position, options = {}) {
    const wasPlaying = audio.transport.playing && options.resume !== false;
    if (audio.transport.playing) stopTransportAt(position);
    ui.position = clamp(num(position, 0), 0, timelineDuration());
    updatePlayheadUI(ui.position);
    updateReadout(ui.position);
    if (wasPlaying) play({ startPos: ui.position });
  }

  function resyncPlayback() {
    if (!audio.transport.playing) return;
    const pos = currentPosition();
    stopTransportAt(pos);
    play({ startPos: pos });
  }

  function tick() {
    window.requestAnimationFrame(tick);
    const t = audio.transport;
    if (!t.playing) {
      updateMeters();
      updateModuleReadouts();
      return;
    }
    const pos = currentPosition();
    if (!t.recordMode && !t.loop) {
      const end = projectEnd();
      if (end > 0 && pos >= end - 0.002) {
        stopTransportAt(end);
        return;
      }
    }
    ui.position = pos;
    updatePlayheadUI(pos);
    updateReadout(pos);
    updateRecordPill(pos);
    updateMeters();
    updateModuleReadouts();
    if (ui.panel === 'channel' && el.eqResponseCanvas) {
      const now = performance.now();
      if (now - eqSpectrumFrameAt > 34) {
        eqSpectrumFrameAt = now;
        drawEqResponse(getSelectedTrack());
      }
    }
    if (ui.panel === 'master' && el.masterScopeCanvas) {
      const now = performance.now();
      if (now - masterScopeFrameAt > 34) {
        masterScopeFrameAt = now;
        drawMasterScope();
      }
    }
  }

  // ------------------------------------------------------------
  // History helpers
  // ------------------------------------------------------------
  function updateHistoryButtons() {
    if (el.undoBtn) el.undoBtn.disabled = history.undo.length === 0 && !history.pending;
    if (el.redoBtn) el.redoBtn.disabled = history.redo.length === 0;
  }

  function beginEdit() {
    if (history.pending) return;
    history.pending = snapshotProject();
  }

  function endEdit(label) {
    if (!history.pending) return;
    const before = history.pending;
    history.pending = null;
    const current = snapshotProject();
    if (JSON.stringify(before) !== JSON.stringify(current)) {
      history.undo.push({ label: label || 'Edit', state: before });
      if (history.undo.length > MAX_HISTORY) history.undo.shift();
      history.redo.length = 0;
      markDirty();
    }
    updateHistoryButtons();
  }

  function flushPendingEdit() {
    if (history.pending) endEdit('Edit');
  }

  function applySnapshot(snapshot, label) {
    if (recording) {
      showToast('Stop recording before undoing or redoing.');
      return;
    }
    const wasPlaying = audio.transport.playing;
    const pos = currentPosition();
    if (wasPlaying) stopTransportAt(pos);
    project = normalizeProject(snapshot);
    ensureSelection();
    rebuildLiveGraph();
    renderAll();
    if (el.midiDialog && el.midiDialog.open) refreshMidiStudio();
    if (listMidiClips().length) {
      syncMidiRenders().then(() => {
        renderTracks();
        scheduleOverviewRender();
        if (el.midiDialog && el.midiDialog.open) refreshMidiStudio();
      }).catch((error) => console.error('[Studio] MIDI undo render failed', error));
    }
    if (wasPlaying) play({ startPos: pos });
  }

  function undo() {
    flushPendingEdit();
    if (!history.undo.length) return;
    const current = snapshotProject();
    const entry = history.undo.pop();
    history.redo.push({ label: entry.label, state: current });
    applySnapshot(entry.state, entry.label);
    markDirty();
    showToast(`Undid: ${entry.label}`, 'ok', 1800);
  }

  function redo() {
    flushPendingEdit();
    if (!history.redo.length) return;
    const current = snapshotProject();
    const entry = history.redo.pop();
    history.undo.push({ label: entry.label, state: current });
    applySnapshot(entry.state, entry.label);
    markDirty();
    showToast(`Redid: ${entry.label}`, 'ok', 1800);
  }

  // ------------------------------------------------------------
  // Timeline and arrangement rendering
  // ------------------------------------------------------------
  const meterData = new Float32Array(256);
  let lastReadoutKey = '';
  let lastBarText = '';
  let lastTimeText = '';
  let lastTotalText = '';
  let lastTempoText = '';

  function setProperty(element, name, value) {
    if (element) element.style.setProperty(name, value);
  }

  function updateTimelineGeometry() {
    const duration = timelineDuration();
    const width = Math.max(640, duration * ui.zoom);
    setProperty(el.arrangerInner, '--tl-width', `${width}px`);
    setProperty(el.arrangerInner, '--beat-px', `${beatSec() * ui.zoom}px`);
    setProperty(el.arrangerInner, '--bar-px', `${barSec() * ui.zoom}px`);
    return { duration, width };
  }

  let zoomRenderFrame = 0;
  let zoomAnchorTime = null;

  function setZoom(next) {
    const arr = el.arranger;
    const target = clampNum(next, ZOOM_MIN, ZOOM_MAX, ui.zoom);
    if (!zoomRenderFrame && arr) zoomAnchorTime = (arr.scrollLeft + arr.clientWidth / 2) / Math.max(ui.zoom, 1);
    ui.zoom = target;
    if (el.zoomRange) el.zoomRange.value = String(ui.zoom);
    if (el.zoomLabel) el.zoomLabel.textContent = String(Math.round(ui.zoom));
    if (zoomRenderFrame) return;
    zoomRenderFrame = window.requestAnimationFrame(() => {
      zoomRenderFrame = 0;
      renderAll();
      if (arr && zoomAnchorTime != null) {
        arr.scrollLeft = Math.max(0, zoomAnchorTime * ui.zoom - arr.clientWidth / 2);
      }
      zoomAnchorTime = null;
    });
  }

  function sectionNameUnique() {
    const names = new Set((project.sections || []).map((section) => section.name));
    let n = 1;
    while (names.has(`Section ${n}`)) n += 1;
    return `Section ${n}`;
  }

  function addSectionAt(time) {
    if (recording) {
      showToast('Stop recording before adding a section.');
      return;
    }
    const bar = barSec();
    const start = Math.max(0, Math.round(num(time, 0) / bar) * bar);
    const end = start + 4 * bar;
    structuralChange('Add section', () => {
      project.sections.push({
        id: newId('sec'),
        name: sectionNameUnique(),
        color: TRACK_COLORS[(project.sections.length + 1) % TRACK_COLORS.length],
        start,
        end
      });
    });
    showToast('Section added. Double-click its label to rename.', 'ok', 2200);
  }

  function deleteSection(sectionId) {
    const index = (project.sections || []).findIndex((section) => section.id === sectionId);
    if (index < 0) return;
    structuralChange('Delete section', () => project.sections.splice(index, 1));
  }

  function startSectionRename(section, span) {
    if (recording) {
      showToast('Stop recording before renaming a section.');
      return;
    }
    const label = span.querySelector('.section-span-label');
    if (!label) return;
    const input = document.createElement('input');
    input.className = 'section-name-input';
    input.type = 'text';
    input.maxLength = 48;
    input.value = section.name;
    input.setAttribute('aria-label', 'Section name');
    label.replaceWith(input);
    input.focus();
    input.select();
    let finished = false;
    const finish = (commit) => {
      if (finished) return;
      finished = true;
      const next = input.value.trim().slice(0, 48);
      if (commit && next && next !== section.name) {
        beginEdit();
        section.name = next;
        endEdit('Rename section');
      }
      renderSections();
      renderOverview();
    };
    input.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter') {
        event.preventDefault();
        finish(true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
    input.addEventListener('pointerdown', (event) => event.stopPropagation());
    input.addEventListener('click', (event) => event.stopPropagation());
  }

  function beginSectionDrag(event, section, span, mode) {
    if (recording) {
      showToast('Stop recording before moving sections.');
      return;
    }
    if (event.button !== 0) return;
    event.stopPropagation();
    flushPendingEdit();
    beginEdit();
    const startX = event.clientX;
    const start = section.start;
    const end = section.end;
    const bar = barSec();
    let moved = false;
    sectionDrag = { section, mode };
    span.classList.add('dragging');
    const onMove = (moveEvent) => {
      const delta = (moveEvent.clientX - startX) / ui.zoom;
      if (Math.abs(moveEvent.clientX - startX) > 2) moved = true;
      if (mode === 'move') {
        const nextStart = Math.max(0, Math.round((start + delta) / bar) * bar);
        section.start = nextStart;
        section.end = nextStart + (end - start);
      } else if (mode === 'resize-left') {
        section.start = clamp(Math.round((start + delta) / bar) * bar, 0, end - bar * 0.25);
      } else if (mode === 'resize-right') {
        section.end = Math.max(section.start + bar * 0.25, Math.round((end + delta) / bar) * bar);
      }
      span.style.left = `${section.start * ui.zoom}px`;
      span.style.width = `${Math.max(12, (section.end - section.start) * ui.zoom)}px`;
      if (mode !== 'move') span.classList.remove('dragging');
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      span.classList.remove('dragging');
      sectionDrag = null;
      endEdit('Edit section');
      if (moved) {
        suppressSectionClickUntil = performance.now() + 250;
        renderSections();
        renderOverview();
        renderAll();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function renderSections() {
    if (!el.sectionLane) return;
    const lane = el.sectionLane;
    const width = Math.max(640, timelineDuration() * ui.zoom);
    lane.style.width = `${width}px`;
    const fragment = document.createDocumentFragment();
    for (const section of project.sections || []) {
      const span = document.createElement('div');
      span.className = 'section-span';
      span.dataset.sectionId = section.id;
      span.style.left = `${section.start * ui.zoom}px`;
      span.style.width = `${Math.max(12, (section.end - section.start) * ui.zoom)}px`;
      span.style.setProperty('--sc', section.color);
      span.title = `${section.name} · ${formatTime(section.start, 1)} → ${formatTime(section.end, 1)}`;
      const handleLeft = document.createElement('span');
      handleLeft.className = 'section-handle left';
      const label = document.createElement('span');
      label.className = 'section-span-label';
      label.textContent = section.name;
      const handleRight = document.createElement('span');
      handleRight.className = 'section-handle right';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'section-delete';
      remove.title = 'Delete section';
      remove.setAttribute('aria-label', `Delete section ${section.name}`);
      remove.textContent = '×';
      span.append(handleLeft, label, handleRight, remove);

      span.addEventListener('pointerdown', (event) => {
        if (event.target.closest('.section-delete, input')) return;
        const mode = event.target.closest('.section-handle.left') ? 'resize-left'
          : event.target.closest('.section-handle.right') ? 'resize-right' : 'move';
        beginSectionDrag(event, section, span, mode);
      });
      span.addEventListener('click', (event) => {
        if (event.target.closest('.section-delete, input')) return;
        if (performance.now() < suppressSectionClickUntil) return;
        seekTo(section.start);
      });
      span.addEventListener('dblclick', (event) => {
        if (event.target.closest('.section-delete, input')) return;
        event.preventDefault();
        startSectionRename(section, span);
      });
      remove.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteSection(section.id);
      });
      fragment.appendChild(span);
    }
    lane.replaceChildren(fragment);
  }

  function updateOverviewWindow() {
    if (!el.overviewMap || !el.overviewWindow || !el.arranger) return;
    const total = Math.max(timelineDuration(), 1);
    const head = el.arrangerInner && el.arrangerInner.querySelector('.ruler-corner');
    const headWidth = head ? head.offsetWidth : 250;
    const usableWidth = Math.max(1, el.arranger.clientWidth - headWidth);
    const viewStart = clamp(el.arranger.scrollLeft / ui.zoom, 0, total);
    const viewEnd = clamp((el.arranger.scrollLeft + usableWidth) / ui.zoom, viewStart, total);
    el.overviewWindow.style.left = `${(viewStart / total) * 100}%`;
    el.overviewWindow.style.width = `${Math.max(0.8, ((viewEnd - viewStart) / total) * 100)}%`;
  }

  function renderOverview() {
    if (!el.overviewCanvas || !el.overviewMap) return;
    const map = el.overviewMap;
    const width = map.clientWidth;
    const height = map.clientHeight;
    if (width < 2 || height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = el.overviewCanvas;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const total = Math.max(timelineDuration(), 1);
    const x = (time) => (clamp(time, 0, total) / total) * width;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#070c11';
    ctx.fillRect(0, 0, width, height);
    const loop = project.loop;
    if (loop.end > loop.start + 0.01) {
      ctx.fillStyle = loop.enabled ? 'rgba(228, 174, 97, 0.09)' : 'rgba(228, 174, 97, 0.04)';
      ctx.fillRect(x(loop.start), 0, Math.max(1, x(loop.end) - x(loop.start)), height);
    }
    for (const section of project.sections || []) {
      const sx = x(section.start);
      const sw = Math.max(1, x(section.end) - sx);
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = section.color;
      ctx.fillRect(sx, 0, sw, height);
      ctx.globalAlpha = 1;
      ctx.fillStyle = section.color;
      ctx.fillRect(sx, 0, sw, 2);
    }
    const tracks = project.tracks;
    const pad = 4;
    const trackTop = 5;
    const rowH = Math.max(1.5, (height - trackTop - pad) / Math.max(tracks.length, 1));
    for (let i = 0; i < tracks.length; i += 1) {
      const track = tracks[i];
      const y = trackTop + i * rowH;
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.fillRect(0, y, width, Math.max(1, rowH - 1));
      for (const clip of track.clips) {
        const cx = x(clip.start);
        const cw = Math.max(2, x(clip.start + clip.duration) - cx);
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = track.color;
        ctx.fillRect(cx, y + 1, cw, Math.max(1, rowH - 2));
        ctx.globalAlpha = 1;
      }
    }
    ctx.fillStyle = 'rgba(255, 209, 143, 0.65)';
    const playX = x(ui.position);
    ctx.fillRect(playX, 0, 1, height);
    updateOverviewWindow();
  }

  function scheduleOverviewRender() {
    if (overviewFrame) return;
    overviewFrame = window.requestAnimationFrame(() => {
      overviewFrame = 0;
      renderOverview();
    });
  }

  function jumpToOverviewPoint(event) {
    if (!el.overviewMap || !el.arranger) return;
    const rect = el.overviewMap.getBoundingClientRect();
    if (rect.width <= 0) return;
    const total = Math.max(timelineDuration(), 1);
    const time = clamp((event.clientX - rect.left) / rect.width, 0, 1) * total;
    const head = el.arrangerInner && el.arrangerInner.querySelector('.ruler-corner');
    const headWidth = head ? head.offsetWidth : 250;
    const usableWidth = Math.max(1, el.arranger.clientWidth - headWidth);
    el.arranger.scrollLeft = Math.max(0, time * ui.zoom - usableWidth / 2);
    scheduleOverviewRender();
  }

  function handleTapTempo() {
    if (recording) {
      showToast('Stop recording before using tap tempo.');
      return;
    }
    const now = performance.now();
    if (!tapTempoTimes.length || now - tapTempoTimes[tapTempoTimes.length - 1] > 2500) tapTempoTimes = [now];
    else tapTempoTimes.push(now);
    if (tapTempoTimes.length > 7) tapTempoTimes.shift();
    if (tapTempoTimes.length < 2) return;
    let total = 0;
    for (let i = 1; i < tapTempoTimes.length; i += 1) total += tapTempoTimes[i] - tapTempoTimes[i - 1];
    const avg = total / (tapTempoTimes.length - 1);
    if (avg < 180 || avg > 1800) return;
    const bpm = 60 / (avg / 1000);
    if (applyProjectTempo(bpm)) {
      if (el.bpmInput) el.bpmInput.value = String(project.bpm);
      renderBpmPanel();
    }
  }

  function updateGroupInspectorUI() {
    if (!el.trackGroupSelect) return;
    const track = getSelectedTrack();
    const groups = project.groups || [];
    const signature = groups.map((group) => `${group.id}:${group.name}`).join('|');
    if (el.trackGroupSelect.dataset.signature !== signature) {
      const options = ['<option value="">No group</option>'];
      for (const group of groups) options.push(`<option value="${escapeHtml(group.id)}">${escapeHtml(group.name)}</option>`);
      el.trackGroupSelect.innerHTML = options.join('');
      el.trackGroupSelect.dataset.signature = signature;
    }
    el.trackGroupSelect.value = track ? (track.groupId || '') : '';
    el.trackGroupSelect.disabled = !track;
    if (el.trackNewGroupBtn) el.trackNewGroupBtn.disabled = !track;
    if (el.trackGroupNote) {
      const group = track && track.groupId ? getGroup(track.groupId) : null;
      el.trackGroupNote.textContent = group
        ? `${groupMemberTracks(group.id).length} track${groupMemberTracks(group.id).length === 1 ? '' : 's'} share the ${group.name} bus.`
        : 'Grouped tracks share one bus fader, mute and solo. Group rows appear above the track list; new groups are one level.';
    }
  }

  function automationPointsFor(scope, trackId, target) {
    if (scope === 'master') {
      return project.master && project.master.automation ? (project.master.automation[target] || []) : [];
    }
    const track = getTrack(trackId);
    return track && track.automation ? (track.automation[target] || []) : [];
  }

  function automationSpecFor(scope, target) {
    if (scope === 'master') return AUTOMATION_TARGETS[target === 'volume' ? 'masterVolume' : target];
    return AUTOMATION_TARGETS[target];
  }

  function formatAutomationValue(target, value) {
    const spec = target === 'masterVolume' ? AUTOMATION_TARGETS.masterVolume : AUTOMATION_TARGETS[target];
    if (!spec) return String(value);
    if (spec.unit === 'pan') return formatPan(value);
    if (spec.unit === 'percent') return formatPercent(value);
    return formatDb(value);
  }

  function automationStaticValue(scope, trackId, target) {
    if (scope === 'master') return project.master.gain;
    const track = getTrack(trackId);
    if (!track) return 0;
    if (target === 'volume') return track.gain;
    if (target === 'pan') return track.pan;
    if (target === 'reverb') return track.sends.reverb;
    if (target === 'delay') return track.sends.delay;
    return 0;
  }

  function automationEditorLabel() {
    const target = automationEditor.target === 'masterVolume' ? 'masterVolume' : automationEditor.target;
    const spec = automationSpecFor(automationEditor.scope, target);
    if (automationEditor.scope === 'master') return `Master · ${spec ? spec.label : 'Volume'}`;
    const track = getTrack(automationEditor.trackId);
    return `${track ? track.name : 'Track'} · ${spec ? spec.label : target}`;
  }

  function updateAutomationInspectorUI() {
    const track = getSelectedTrack();
    const target = AUTOMATION_TRACK_TARGETS.includes(ui.automationTarget) ? ui.automationTarget : 'volume';
    if (el.trackAutomationTarget) el.trackAutomationTarget.value = target;
    const points = track ? automationPointsFor('track', track.id, target) : [];
    if (el.trackAutomationCount) el.trackAutomationCount.textContent = points.length ? `${points.length} point${points.length === 1 ? '' : 's'}` : 'No points';
    if (el.trackAutomationEditBtn) el.trackAutomationEditBtn.disabled = !track;
    if (el.trackAutomationClearBtn) el.trackAutomationClearBtn.disabled = !track || points.length === 0;
    const masterPoints = automationPointsFor('master', null, 'volume');
    if (el.masterAutomationCount) el.masterAutomationCount.textContent = masterPoints.length ? `${masterPoints.length} point${masterPoints.length === 1 ? '' : 's'}` : 'No points';
    if (el.masterAutomationClearBtn) el.masterAutomationClearBtn.disabled = masterPoints.length === 0;
  }

  function automationGraphMetrics() {
    const canvas = el.automationCanvas;
    if (!canvas) return null;
    const spec = automationSpecFor(automationEditor.scope, automationEditor.target);
    const rect = canvas.getBoundingClientRect();
    if (!spec || rect.width < 2 || rect.height < 2) return null;
    return {
      spec,
      rect,
      total: Math.max(timelineDuration(), 1),
      padLeft: 56,
      padRight: 16,
      padTop: 16,
      padBottom: 26
    };
  }

  function automationCanvasPoint(event, allowFreeTime = false) {
    const metrics = automationGraphMetrics();
    if (!metrics) return null;
    const { spec, rect, total, padLeft, padRight, padTop, padBottom } = metrics;
    const usableW = Math.max(1, rect.width - padLeft - padRight);
    const usableH = Math.max(1, rect.height - padTop - padBottom);
    const ratioX = clamp((event.clientX - rect.left - padLeft) / usableW, 0, 1);
    const ratioY = clamp(1 - (event.clientY - rect.top - padTop) / usableH, 0, 1);
    const rawTime = ratioX * total;
    const time = allowFreeTime ? rawTime : snapValue(rawTime);
    return {
      t: clamp(time, 0, total),
      v: clamp(spec.min + ratioY * (spec.max - spec.min), spec.min, spec.max)
    };
  }

  function automationPointPixels(point) {
    const metrics = automationGraphMetrics();
    if (!metrics) return null;
    const { spec, rect, total, padLeft, padRight, padTop, padBottom } = metrics;
    const usableW = Math.max(1, rect.width - padLeft - padRight);
    const usableH = Math.max(1, rect.height - padTop - padBottom);
    return {
      x: padLeft + (clamp(point.t, 0, total) / total) * usableW,
      y: padTop + (1 - ((clamp(point.v, spec.min, spec.max) - spec.min) / (spec.max - spec.min))) * usableH,
      padLeft
    };
  }

  function nearestAutomationPoint(event, radius = 12) {
    const points = automationPointsFor(automationEditor.scope, automationEditor.trackId, automationEditor.target);
    let best = null;
    let bestDistance = radius;
    for (const point of points) {
      const px = automationPointPixels(point);
      if (!px) continue;
      const distance = Math.hypot(event.clientX - automationGraphMetrics().rect.left - px.x, event.clientY - automationGraphMetrics().rect.top - px.y);
      if (distance <= bestDistance) {
        best = point;
        bestDistance = distance;
      }
    }
    return best;
  }

  function drawAutomationEditor() {
    if (!el.automationCanvas || !el.automationDialog || !el.automationDialog.open) return;
    const metrics = automationGraphMetrics();
    if (!metrics) return;
    const { spec, rect, total, padLeft, padRight, padTop, padBottom } = metrics;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = el.automationCanvas;
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const points = automationPointsFor(automationEditor.scope, automationEditor.trackId, automationEditor.target);
    const usableW = Math.max(1, width - padLeft - padRight);
    const usableH = Math.max(1, height - padTop - padBottom);
    const x = (t) => padLeft + (clamp(t, 0, total) / total) * usableW;
    const y = (v) => padTop + (1 - ((clamp(v, spec.min, spec.max) - spec.min) / (spec.max - spec.min))) * usableH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#070c11';
    ctx.fillRect(0, 0, width, height);
    const bar = barSec();
    const beat = beatSec();
    ctx.lineWidth = 1;
    const firstBar = Math.ceil(0);
    const lastBar = Math.ceil(total / bar);
    for (let b = 0; b <= lastBar; b += 1) {
      const bx = x(b * bar);
      ctx.strokeStyle = b % 4 === 0 ? 'rgba(207, 226, 245, 0.14)' : 'rgba(207, 226, 245, 0.07)';
      ctx.beginPath();
      ctx.moveTo(bx, padTop);
      ctx.lineTo(bx, height - padBottom);
      ctx.stroke();
    }
    if (bar / 8 > 0.8) {
      const beats = Math.ceil(total / beat);
      for (let b = 0; b <= beats; b += 1) {
        const bx = x(b * beat);
        ctx.strokeStyle = 'rgba(207, 226, 245, 0.035)';
        ctx.beginPath();
        ctx.moveTo(bx, padTop);
        ctx.lineTo(bx, height - padBottom);
        ctx.stroke();
      }
    }
    for (let i = 0; i <= 4; i += 1) {
      const value = spec.min + ((spec.max - spec.min) * i) / 4;
      const gy = y(value);
      ctx.strokeStyle = i === 2 ? 'rgba(228, 174, 97, 0.14)' : 'rgba(207, 226, 245, 0.07)';
      ctx.beginPath();
      ctx.moveTo(padLeft, gy);
      ctx.lineTo(width - padRight, gy);
      ctx.stroke();
      ctx.fillStyle = 'rgba(153, 168, 184, 0.78)';
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(formatAutomationValue(automationEditor.target, value), padLeft - 4, gy + 3);
    }
    ctx.strokeStyle = 'rgba(228, 174, 97, 0.2)';
    ctx.beginPath();
    ctx.moveTo(padLeft, padTop);
    ctx.lineTo(padLeft, height - padBottom);
    ctx.moveTo(width - padRight, padTop);
    ctx.lineTo(width - padRight, height - padBottom);
    ctx.stroke();
    if (!points.length) {
      const staticValue = automationStaticValue(automationEditor.scope, automationEditor.trackId, automationEditor.target);
      const sy = y(staticValue);
      ctx.strokeStyle = 'rgba(153, 168, 184, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padLeft, sy);
      ctx.lineTo(width - padRight, sy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(153, 168, 184, 0.72)';
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('No points — click the lane to add one', padLeft + usableW / 2, padTop + usableH / 2 - 10);
    } else {
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x(0), y(automationValueAt(points, 0)));
      for (const point of points) ctx.lineTo(x(point.t), y(point.v));
      ctx.lineTo(x(total), y(automationValueAt(points, total)));
      ctx.stroke();
      for (const point of points) {
        const px = x(point.t);
        const py = y(point.v);
        ctx.fillStyle = '#070c11';
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    const playX = x(ui.position);
    ctx.strokeStyle = 'rgba(255, 209, 143, 0.58)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(playX, padTop);
    ctx.lineTo(playX, height - padBottom);
    ctx.stroke();
    if (el.automationScope) el.automationScope.textContent = automationEditorLabel();
    if (el.automationCount) el.automationCount.textContent = points.length ? `${points.length} point${points.length === 1 ? '' : 's'}` : 'No points';
    if (el.automationTitle) el.automationTitle.textContent = `Automation · ${spec.label}`;
    if (el.automationNote) el.automationNote.textContent = `Draw the ${spec.label.toLowerCase()} curve for ${automationEditorLabel().split(' · ')[0]}. The range is ${formatAutomationValue(automationEditor.target, spec.min)} to ${formatAutomationValue(automationEditor.target, spec.max)}.`;
    if (el.automationFooter) el.automationFooter.textContent = `Snap: ${ui.snap === 'bar' ? 'bar' : ui.snap === 'beat' ? 'beat' : 'free'} · hold Alt for free time`;
  }

  function openAutomationEditor(scope, trackId, target) {
    if (recording) {
      showToast('Stop recording before editing automation.');
      return;
    }
    if (scope === 'track' && !getTrack(trackId)) return;
    if (audio.transport.playing) pause();
    automationEditor = { scope, trackId: scope === 'master' ? null : trackId, target: scope === 'master' ? 'volume' : target, drag: null };
    if (el.automationDialog) {
      if (!el.automationDialog.open) el.automationDialog.showModal();
      window.requestAnimationFrame(drawAutomationEditor);
    }
  }

  function clearAutomationLane(scope, trackId, target) {
    if (recording) {
      showToast('Stop recording before clearing automation.');
      return;
    }
    const points = automationPointsFor(scope, trackId, target);
    if (!points.length) return;
    beginEdit();
    if (scope === 'master') project.master.automation[target] = [];
    else {
      const track = getTrack(trackId);
      if (!track) return;
      track.automation[target] = [];
    }
    endEdit('Clear automation');
    syncLiveGraph();
    renderTracks();
    updateInspector();
    if (audio.transport.playing) resyncPlayback();
    if (el.automationDialog && el.automationDialog.open) drawAutomationEditor();
  }

  function addAutomationAtPlayhead() {
    if (recording) return;
    const scope = automationEditor.scope;
    const target = automationEditor.target;
    const points = automationPointsFor(scope, automationEditor.trackId, target);
    const fallback = automationStaticValue(scope, automationEditor.trackId, target === 'masterVolume' ? 'volume' : target);
    const specs = automationSpecFor(scope, target);
    let nextValue = automationValueAt(points, ui.position, fallback);
    if (!points.length) nextValue = fallback;
    if (!specs) return;
    const point = { t: clamp(ui.position, 0, 1e7), v: clamp(nextValue, specs.min, specs.max) };
    beginEdit();
    points.push(point);
    points.sort((a, b) => a.t - b.t);
    endEdit('Add automation point');
    renderTracks();
    updateInspector();
    if (el.automationDialog && el.automationDialog.open) drawAutomationEditor();
  }

  function beginAutomationPointer(event) {
    if (!el.automationCanvas || event.button !== 0) return;
    event.preventDefault();
    const existing = nearestAutomationPoint(event, 14);
    const scope = automationEditor.scope;
    const trackId = automationEditor.trackId;
    const target = automationEditor.target;
    const points = automationPointsFor(scope, trackId, target);
    let point = existing;
    beginEdit();
    if (!point) {
      const created = automationCanvasPoint(event, event.altKey);
      if (!created) return;
      point = created;
      points.push(point);
    }
    points.sort((a, b) => a.t - b.t);
    automationEditor.drag = { point, pointerId: event.pointerId };
    try { el.automationCanvas.setPointerCapture(event.pointerId); } catch (error) { /* browser may refuse */ }
    drawAutomationEditor();
  }

  function moveAutomationPointer(event) {
    const drag = automationEditor.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const next = automationCanvasPoint(event, event.altKey);
    if (!next) return;
    drag.point.t = next.t;
    drag.point.v = next.v;
    const points = automationPointsFor(automationEditor.scope, automationEditor.trackId, automationEditor.target);
    points.sort((a, b) => a.t - b.t);
    drawAutomationEditor();
  }

  function endAutomationPointer(event) {
    const drag = automationEditor.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    automationEditor.drag = null;
    try { el.automationCanvas.releasePointerCapture(event.pointerId); } catch (error) { /* picky browsers */ }
    endEdit('Edit automation');
    updateAutomationInspectorUI();
    renderTracks();
    drawAutomationEditor();
  }

  function removeAutomationPointAt(event) {
    const point = nearestAutomationPoint(event, 14);
    if (!point) return;
    event.preventDefault();
    const points = automationPointsFor(automationEditor.scope, automationEditor.trackId, automationEditor.target);
    const index = points.indexOf(point);
    if (index < 0) return;
    beginEdit();
    points.splice(index, 1);
    endEdit('Remove automation point');
    updateAutomationInspectorUI();
    renderTracks();
    drawAutomationEditor();
  }

  function renderTrackAutomationOverlay(lane, track) {
    const spec = automationSpecFor('track', ui.automationTarget);
    if (!spec || !track || !track.automation) return;
    const points = track.automation[ui.automationTarget] || [];
    if (!points.length) return;
    const total = Math.max(timelineDuration(), 1);
    const width = Math.max(1, total * ui.zoom);
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'lane-automation');
    svg.setAttribute('viewBox', `0 0 ${width} 100`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const x = (time) => (clamp(time, 0, total) / total) * width;
    const y = (value) => 4 + (1 - ((clamp(value, spec.min, spec.max) - spec.min) / (spec.max - spec.min))) * 92;
    const poly = document.createElementNS(ns, 'polyline');
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', spec.color);
    poly.setAttribute('stroke-width', '1.4');
    poly.setAttribute('opacity', '0.72');
    poly.setAttribute('vector-effect', 'non-scaling-stroke');
    const coords = [[0, automationValueAt(points, 0)]];
    for (const point of points) coords.push([point.t, point.v]);
    coords.push([total, automationValueAt(points, total)]);
    poly.setAttribute('points', coords.map(([time, value]) => `${x(time).toFixed(1)},${y(value).toFixed(1)}`).join(' '));
    svg.appendChild(poly);
    for (const point of points) {
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', x(point.t).toFixed(1));
      dot.setAttribute('cy', y(point.v).toFixed(1));
      dot.setAttribute('r', '2.2');
      dot.setAttribute('fill', spec.color);
      dot.setAttribute('opacity', '0.9');
      svg.appendChild(dot);
    }
    lane.appendChild(svg);
  }

  function renderRuler() {
    if (!el.rulerLabels) return;
    const bar = barSec();
    const barPx = bar * ui.zoom;
    const total = Math.ceil(timelineDuration() / bar) + 1;
    const labelEvery = barPx < 44 ? 2 : 1;
    const fragment = document.createDocumentFragment();
    for (let b = 0; b < total; b += 1) {
      if (b % labelEvery !== 0) continue;
      const span = document.createElement('span');
      span.className = 'ruler-label';
      span.style.left = `${b * barPx + 6}px`;
      span.textContent = String(b + 1);
      fragment.appendChild(span);
    }
    el.rulerLabels.replaceChildren(fragment);
    const loop = project.loop;
    const showLoop = loop.end > loop.start + 0.01;
    el.loopOverlay.hidden = !showLoop;
    if (showLoop) {
      el.loopOverlay.style.left = `${Math.max(0, loop.start * ui.zoom)}px`;
      el.loopOverlay.style.width = `${Math.max(1, (loop.end - loop.start) * ui.zoom)}px`;
      el.loopOverlay.classList.toggle('off', !loop.enabled);
    }
  }

  function showClipDragTip(x, y, text) {
    if (!clipDragTipEl) {
      clipDragTipEl = document.createElement('div');
      clipDragTipEl.id = 'clipDragTip';
      clipDragTipEl.className = 'clip-drag-tip';
      document.body.appendChild(clipDragTipEl);
    }
    clipDragTipEl.hidden = false;
    clipDragTipEl.textContent = text;
    clipDragTipEl.style.left = `${Math.min(window.innerWidth - 190, Math.max(10, x + 14))}px`;
    clipDragTipEl.style.top = `${Math.max(10, y - 34)}px`;
  }

  function hideClipDragTip() {
    if (clipDragTipEl) clipDragTipEl.hidden = true;
  }

  function drawClipWave(canvas, clip, rec) {
    if (!canvas || !rec) return;
    const width = Math.max(8, clip.duration * ui.zoom);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const internalWidth = Math.max(8, Math.min(4096, Math.round(width * dpr)));
    const internalHeight = 160;
    canvas.width = internalWidth;
    canvas.height = internalHeight;
    const c = canvas.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, internalWidth, internalHeight);
    const peaks = getClipPeaks(clip, rec);
    if (!peaks) return;
    const n = peaks.min.length;
    const total = Math.max(rec.duration, 0.001);
    const tileLen = clip.kind === 'midi' ? Math.max(clip.duration, 0.001) : getClipTileLength(clip, total);
    const isLooped = clip.kind !== 'midi' && clip.duration > tileLen + 0.005;
    const center = internalHeight / 2;
    const gainScale = clamp(clip.gain, 0, 1.5);
    const scale = internalHeight * 0.37 * Math.min(gainScale, 1.25);

    c.fillStyle = clip.reversed ? 'rgba(255, 206, 198, 0.78)' : 'rgba(238, 244, 250, 0.76)';
    for (let x = 0; x < internalWidth; x += 1) {
      const rel0 = clip.duration * (x / internalWidth);
      const rel1 = clip.duration * ((x + 1) / internalWidth);
      const local0 = isLooped ? (rel0 % tileLen) : rel0;
      let local1 = isLooped ? (rel1 % tileLen) : rel1;
      if (local1 <= local0) local1 = Math.min(tileLen, local0 + Math.max(0.001, rel1 - rel0));
      const t0 = clamp((clip.offset + local0) / total, 0, 1);
      const t1 = clamp((clip.offset + local1) / total, 0, 1);
      const i0 = Math.floor(t0 * n);
      let i1 = Math.ceil(t1 * n);
      if (i1 <= i0) i1 = i0 + 1;
      let lo = 0;
      let hi = 0;
      for (let i = i0; i < i1 && i < n; i += 1) {
        if (peaks.min[i] < lo) lo = peaks.min[i];
        if (peaks.max[i] > hi) hi = peaks.max[i];
      }
      const y1 = center - hi * scale;
      const y2 = center - lo * scale;
      c.fillRect(x, y1, 1, Math.max(1, y2 - y1));
    }
    c.fillStyle = 'rgba(255, 255, 255, 0.16)';
    c.fillRect(0, center, internalWidth, 1);

    // Loop repeat seam markers & notches.
    if (isLooped) {
      c.save();
      c.strokeStyle = 'rgba(97, 213, 206, 0.72)';
      c.fillStyle = 'rgba(97, 213, 206, 0.85)';
      c.lineWidth = Math.max(1, dpr);
      c.setLineDash([6 * dpr, 5 * dpr]);
      const repeats = Math.floor(clip.duration / tileLen);
      for (let k = 1; k <= repeats; k += 1) {
        const seamSec = k * tileLen;
        if (seamSec >= clip.duration - 0.005) break;
        const sx = (seamSec / clip.duration) * internalWidth;
        c.beginPath();
        c.moveTo(sx, 0);
        c.lineTo(sx, internalHeight);
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.moveTo(sx - 6, 0);
        c.lineTo(sx + 6, 0);
        c.lineTo(sx, 12);
        c.closePath();
        c.fill();
        c.setLineDash([6 * dpr, 5 * dpr]);
      }
      c.restore();
    }

    // Visual shaded fade-in & fade-out curves.
    const fadeIn = Math.min(Math.max(0, clip.fadeIn || 0), clip.duration);
    const fadeOut = Math.min(Math.max(0, clip.fadeOut || 0), clip.duration);
    if (fadeIn > 0.015) {
      const fx = Math.min(internalWidth, (fadeIn / clip.duration) * internalWidth);
      c.save();
      c.fillStyle = 'rgba(5, 9, 13, 0.42)';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(fx, 0);
      c.lineTo(0, internalHeight);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(255, 209, 143, 0.85)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, internalHeight);
      c.lineTo(fx, 2);
      c.stroke();
      c.restore();
    }
    if (fadeOut > 0.015) {
      const fx = Math.max(0, internalWidth - (fadeOut / clip.duration) * internalWidth);
      c.save();
      c.fillStyle = 'rgba(5, 9, 13, 0.42)';
      c.beginPath();
      c.moveTo(internalWidth, 0);
      c.lineTo(fx, 0);
      c.lineTo(internalWidth, internalHeight);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(255, 209, 143, 0.85)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(fx, 2);
      c.lineTo(internalWidth, internalHeight);
      c.stroke();
      c.restore();
    }
  }

  function updateClipOverlays(node, clip) {
    if (!node || !clip) return;
    const widthPx = Math.max(12, clip.duration * ui.zoom);
    const fadeInEl = node.querySelector('.clip-fade-handle.in');
    const fadeOutEl = node.querySelector('.clip-fade-handle.out');
    const gainEl = node.querySelector('.clip-gain-line');
    if (fadeInEl) {
      const px = clamp((clip.fadeIn / Math.max(clip.duration, CLIP_MIN)) * widthPx, 6, Math.max(6, widthPx - 12));
      fadeInEl.style.left = `${px}px`;
    }
    if (fadeOutEl) {
      const minRight = clip.kind === 'midi' ? 6 : 26;
      const px = clamp((clip.fadeOut / Math.max(clip.duration, CLIP_MIN)) * widthPx, minRight, Math.max(minRight, widthPx - 12));
      fadeOutEl.style.right = `${px}px`;
    }
    if (gainEl) {
      const pct = clamp(1 - (clip.gain / 1.5), 0.08, 0.92) * 100;
      gainEl.style.top = `${pct}%`;
    }
    const rec = getBufferRecord(clip.bufferId);
    const isLooped = rec && clip.kind !== 'midi' && clip.duration > getClipTileLength(clip, rec.duration) + 0.005;
    node.classList.toggle('looped', !!isLooped);
    node.classList.toggle('reversed', !!clip.reversed);
  }

  function makeClipElement(track, clip) {
    const rec = getBufferRecord(clip.bufferId);
    const node = document.createElement('div');
    node.className = `clip${clip.kind === 'midi' ? ' midi-clip' : ''}${clip.reversed ? ' reversed' : ''}`;
    node.dataset.clipId = clip.id;
    node.dataset.trackId = track.id;
    node.style.left = `${clip.start * ui.zoom}px`;
    node.style.width = `${Math.max(12, clip.duration * ui.zoom)}px`;
    node.style.setProperty('--tc', track.color);

    const canvas = document.createElement('canvas');
    const label = document.createElement('span');
    label.className = 'clip-label';
    label.textContent = clip.name;
    const left = document.createElement('span');
    left.className = 'clip-handle left';
    left.title = 'Drag left edge to trim start (live waveform)';
    left.setAttribute('aria-hidden', 'true');
    const right = document.createElement('span');
    right.className = 'clip-handle right';
    right.title = 'Drag right edge to trim end (live waveform)';
    right.setAttribute('aria-hidden', 'true');
    const fadeIn = document.createElement('span');
    fadeIn.className = 'clip-fade-handle in';
    fadeIn.title = 'Drag to adjust fade-in';
    const fadeOut = document.createElement('span');
    fadeOut.className = 'clip-fade-handle out';
    fadeOut.title = 'Drag to adjust fade-out';
    const gainLine = document.createElement('span');
    gainLine.className = 'clip-gain-line';
    gainLine.title = 'Drag vertically to adjust clip gain';

    node.append(canvas, label, left, right, fadeIn, fadeOut, gainLine);
    if (clip.kind !== 'midi') {
      const loopRight = document.createElement('span');
      loopRight.className = 'clip-handle loop-right';
      loopRight.textContent = '↻';
      loopRight.title = 'Drag top-right corner to loop-extend clip';
      loopRight.setAttribute('aria-hidden', 'true');
      node.appendChild(loopRight);
    }
    if (rec) drawClipWave(canvas, clip, rec);
    updateClipOverlays(node, clip);

    node.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (recording) {
        showToast('Stop recording before editing clips.');
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      suppressLaneClickUntil = performance.now() + 450;
      if (event.shiftKey) {
        if (!ui.selectedClipIds) ui.selectedClipIds = new Set();
        if (ui.selectedClipIds.has(clip.id)) ui.selectedClipIds.delete(clip.id);
        else ui.selectedClipIds.add(clip.id);
        ui.selectedTrackId = track.id;
        ui.selectedClipId = ui.selectedClipIds.has(clip.id) ? clip.id : ([...ui.selectedClipIds][0] || null);
        updateSelectionUI();
        updateInspector();
        return;
      }
      if (!ui.selectedClipIds || !ui.selectedClipIds.has(clip.id)) {
        selectClip(track.id, clip.id);
      } else {
        ui.selectedTrackId = track.id;
        ui.selectedClipId = clip.id;
        updateSelectionUI();
        updateInspector();
      }
      let mode = 'move';
      if (event.target.closest('.clip-fade-handle.in')) mode = 'fade-in';
      else if (event.target.closest('.clip-fade-handle.out')) mode = 'fade-out';
      else if (event.target.closest('.clip-handle.loop-right')) mode = 'loop-right';
      else if (event.target.closest('.clip-handle.left')) mode = 'trim-left';
      else if (event.target.closest('.clip-handle.right')) mode = 'trim-right';
      else if (event.target.closest('.clip-gain-line')) mode = 'gain';
      else if (event.altKey && clip.kind !== 'midi') mode = 'slip';
      beginClipDrag(event, track, clip, node, mode);
    });
    if (clip.kind === 'midi') {
      node.addEventListener('dblclick', (event) => {
        event.preventDefault();
        event.stopPropagation();
        selectClip(track.id, clip.id);
        openMidiStudio(clip.id);
      });
    }
    return node;
  }

  function getBpmGuide() {
    const anchor = clampNum(project && project.bpm, 40, 240, 96);
    const tolerance = clampNum(project && project.bpmTolerance, 0, 20, BPM_TOLERANCE_DEFAULT);
    return { anchor, tolerance, low: anchor - tolerance, high: anchor + tolerance };
  }

  function getTrackSources(track) {
    const sources = [];
    const seen = new Set();
    if (!track || !Array.isArray(track.clips)) return sources;
    for (const clip of track.clips) {
      if (!clip.bufferId || seen.has(clip.bufferId)) continue;
      const rec = getBufferRecord(clip.bufferId);
      if (!rec) continue;
      seen.add(clip.bufferId);
      sources.push({
        bufferId: clip.bufferId,
        rec,
        clips: track.clips.filter((item) => item.bufferId === clip.bufferId)
      });
    }
    return sources;
  }

  function getTrackBpmInfo(track) {
    const sources = getTrackSources(track);
    const guide = getBpmGuide();
    if (!sources.length) {
      return {
        state: 'empty', ...guide, sources, values: [], confidence: null, estimated: false,
        bpmText: '— BPM', deltaText: '', title: 'No audio on this track yet.'
      };
    }
    const ready = sources.filter((source) => Number.isFinite(source.rec.bpm));
    if (!ready.length) {
      const detecting = sources.some((source) => source.rec.bpmStatus === 'detecting');
      const failed = sources.some((source) => ['failed', 'unavailable'].includes(source.rec.bpmStatus));
      return {
        state: detecting ? 'detecting' : 'unknown', ...guide, sources, values: [], confidence: null,
        estimated: false, bpmText: detecting ? '… BPM' : '— BPM', deltaText: '',
        title: detecting ? 'Reading the tempo locally with BPM Finder…' : (failed ? 'BPM detection did not find a clear pulse for this source.' : 'No BPM estimate yet.')
      };
    }
    const values = [...new Set(ready.map((source) => Math.round(source.rec.bpm * 100) / 100))].sort((a, b) => a - b);
    const offValues = values.filter((value) => value < guide.low - 0.0001 || value > guide.high + 0.0001);
    const state = offValues.length ? 'off' : 'aligned';
    const min = values[0];
    const max = values[values.length - 1];
    const rangeText = max - min > 0.05 ? `${formatBpmValue(min)}–${formatBpmValue(max)}` : formatBpmValue(min);
    const worst = values.reduce((best, value) => (Math.abs(value - guide.anchor) > Math.abs(best - guide.anchor) ? value : best), values[0]);
    const confidenceValues = ready.map((source) => source.rec.bpmConfidence).filter((value) => Number.isFinite(value));
    const confidence = confidenceValues.length ? Math.min(...confidenceValues) : null;
    const estimated = ready.some((source) => ['detected', 'manual'].includes(source.rec.bpmSource));
    const detecting = sources.some((source) => source.rec.bpmStatus === 'detecting');
    const titleParts = [
      `${estimated ? 'Estimated' : 'Known'} tempo ${rangeText} BPM.`,
      `Project anchor ${formatBpmValue(guide.anchor)} BPM, aligned range ${formatBpmValue(guide.low)}–${formatBpmValue(guide.high)} BPM.`,
      state === 'off' ? 'This track is outside the project range.' : 'This track is inside the project range.'
    ];
    if (confidence != null) titleParts.push(`Confidence ${Math.round(confidence * 100)}%.`);
    if (detecting) titleParts.push('Another source on this track is still scanning.');
    return {
      state, ...guide, sources, values, confidence, estimated, detecting,
      bpmText: `${rangeText} BPM`,
      deltaText: state === 'off' ? formatBpmDelta(worst - guide.anchor) : '',
      worstValue: worst,
      title: titleParts.join(' ')
    };
  }

  function getTempoFitPlan(track, targetBpm) {
    if (!track) return { ok: false, reason: 'Select a track line first.' };
    if (track.clips.some((clip) => clip.kind === 'midi')) return { ok: false, reason: 'MIDI clips are note data. Use MIDI Studio to edit their timing.' };
    const sources = getTrackSources(track);
    if (!sources.length) return { ok: false, reason: 'No audio on this track yet.' };
    const bpms = [];
    for (const source of sources) {
      if (!Number.isFinite(source.rec.bpm)) return { ok: false, reason: 'One source has no BPM estimate yet.' };
      bpms.push(source.rec.bpm);
    }
    const min = Math.min(...bpms);
    const max = Math.max(...bpms);
    if (max - min > TEMPO_FIT_TOLERANCE) return { ok: false, reason: 'Mixed source tempos on this track.' };
    const sourceBpm = bpms.reduce((sum, value) => sum + value, 0) / bpms.length;
    const ratio = sourceBpm / targetBpm;
    if (Math.abs(ratio - 1) < 0.002) return { ok: false, reason: `Already at ${formatBpmValue(targetBpm)} BPM.` };
    return {
      ok: true,
      track,
      sources,
      clips: track.clips.length,
      sourceBpm,
      targetBpm,
      ratio
    };
  }

  function getTempoFitReadyTracks(targetBpm) {
    const ready = [];
    for (const track of project.tracks) {
      const plan = getTempoFitPlan(track, targetBpm);
      if (plan.ok) ready.push(plan);
    }
    return ready;
  }

  function renderTempoFitUI() {
    if (!el.bpmFitTrackBtn) return;
    const target = getBpmGuide().anchor;
    const selected = getSelectedTrack();
    const selectedPlan = getTempoFitPlan(selected, target);
    const ready = getTempoFitReadyTracks(target);
    const busy = tempoFitRunning || !!recording || exporting;
    const targetText = formatBpmValue(target);

    if (el.bpmFitEligibleCount) {
      if (!project.tracks.length) el.bpmFitEligibleCount.textContent = 'No tracks';
      else if (ready.length) el.bpmFitEligibleCount.textContent = `${ready.length} ready`;
      else el.bpmFitEligibleCount.textContent = 'Nothing to fit';
    }
    if (el.bpmFitTrackName) el.bpmFitTrackName.textContent = selected ? selected.name : 'No track selected';
    if (el.bpmFitTrackMeta) {
      el.bpmFitTrackMeta.textContent = selectedPlan.ok
        ? `${formatBpmValue(selectedPlan.sourceBpm)} → ${targetText} BPM · ${selectedPlan.clips} clip${selectedPlan.clips === 1 ? '' : 's'} · length ×${selectedPlan.ratio.toFixed(3)}`
        : selectedPlan.reason;
    }
    if (el.bpmFitTrackBtn) {
      el.bpmFitTrackBtn.disabled = busy || !selectedPlan.ok;
      el.bpmFitTrackBtn.textContent = selectedPlan.ok ? `Fit to ${targetText} BPM` : 'Fit to anchor';
    }
    if (el.bpmFitAllMeta) {
      if (!project.tracks.length) el.bpmFitAllMeta.textContent = 'Add a track with a known BPM.';
      else if (ready.length) el.bpmFitAllMeta.textContent = `${ready.length} track${ready.length === 1 ? '' : 's'} ready for ${targetText} BPM.`;
      else el.bpmFitAllMeta.textContent = `Nothing off the ${targetText} BPM anchor.`;
    }
    if (el.bpmFitAllBtn) el.bpmFitAllBtn.disabled = busy || !ready.length;
    if (el.bpmFitWarpInput) el.bpmFitWarpInput.disabled = busy;
  }

  function tempoStretchErrorText(error) {
    const raw = error && error.message ? error.message : String(error || '');
    if (/wasm|fetch|import|module|worker/i.test(raw)) return 'The local stretch engine could not start. Reload and try again.';
    return raw || 'Tempo fit could not be completed.';
  }

  function getTempoStretchWorker() {
    if (!tempoStretchWorkerPromise) {
      tempoStretchWorkerPromise = import('/music/vendor/signalsmith/dist/worker/index.js')
        .then((module) => module.SignalsmithStretchWorkerClient.create())
        .catch((error) => {
          tempoStretchWorkerPromise = null;
          throw error;
        });
    }
    return tempoStretchWorkerPromise;
  }

  function audioBufferToChannels(buffer) {
    const channels = [];
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = new Float32Array(buffer.length);
      buffer.copyFromChannel(data, channel);
      channels.push(data);
    }
    return channels;
  }

  function tempoAudioDataToBuffer(data, context) {
    const channels = Array.isArray(data && data.channels) ? data.channels : [];
    const length = channels[0] ? channels[0].length : 0;
    if (!channels.length || !length) throw new Error('The stretch engine returned empty audio.');
    const output = context.createBuffer(channels.length, length, data.sampleRate);
    for (let channel = 0; channel < channels.length; channel += 1) {
      output.copyToChannel(channels[channel], channel);
    }
    return output;
  }

  function setTempoFitProgress(done, total, text) {
    if (el.tempoFitBar) el.tempoFitBar.style.width = `${total > 0 ? Math.round((done / total) * 100) : 0}%`;
    if (el.tempoFitStatus) el.tempoFitStatus.textContent = text;
  }

  function openTempoFitDialog(title, note) {
    if (!el.tempoFitDialog) return;
    if (el.tempoFitTitle) el.tempoFitTitle.textContent = title;
    if (el.tempoFitDialogNote) el.tempoFitDialogNote.textContent = note;
    setTempoFitProgress(0, 1, 'Preparing the stretch engine…');
    if (!el.tempoFitDialog.open) el.tempoFitDialog.showModal();
  }

  function closeTempoFitDialog() {
    if (el.tempoFitDialog && el.tempoFitDialog.open) el.tempoFitDialog.close();
  }

  async function runTempoFit(trackIds, allMode) {
    if (tempoFitRunning) return;
    if (recording) {
      showToast('Stop recording before fitting tempo.');
      return;
    }
    if (exporting || importBusy) {
      showToast('Wait for the current render or import to finish.');
      return;
    }
    const targetBpm = getBpmGuide().anchor;
    const plans = [];
    for (const trackId of trackIds) {
      const track = getTrack(trackId);
      const plan = getTempoFitPlan(track, targetBpm);
      if (plan.ok) plans.push(plan);
    }
    if (!plans.length) {
      showToast('Nothing on those tracks can be fitted to the project anchor.', '', 3000);
      return;
    }

    const jobs = new Map();
    for (const plan of plans) {
      for (const source of plan.sources) {
        const key = `${source.bufferId}|${plan.ratio.toFixed(6)}`;
        if (!jobs.has(key)) {
          jobs.set(key, {
            key,
            bufferId: source.bufferId,
            ratio: plan.ratio,
            sourceBpm: plan.sourceBpm,
            targetBpm,
            rec: source.rec,
            newId: newId('buf')
          });
        }
      }
    }

    const warpPositions = !!(el.bpmFitWarpInput && el.bpmFitWarpInput.checked);
    const fixedLabel = formatBpmValue(targetBpm);
    const allPlans = allMode || plans.length > 1;
    const title = allPlans
      ? `Fitting ${plans.length} track${plans.length === 1 ? '' : 's'} to ${fixedLabel} BPM`
      : `Fitting “${plans[0].track.name}” to ${fixedLabel} BPM`;
    const note = warpPositions
      ? 'Signalsmith Stretch keeps the pitch and scales clip positions with the track. Undo restores the original timing.'
      : 'Signalsmith Stretch keeps the pitch and scales each clip. Clip start positions stay where they are. Undo restores the original timing.';

    tempoFitRunning = true;
    renderTempoFitUI();
    openTempoFitDialog(title, note);
    try {
      await new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
      const worker = await getTempoStretchWorker();
      const results = new Map();
      let processed = 0;
      for (const job of jobs.values()) {
        setTempoFitProgress(processed, jobs.size, `Stretching “${job.rec.name}” · ${processed + 1} of ${jobs.size}`);
        const channels = audioBufferToChannels(job.rec.buffer);
        const data = await worker.process({
          sampleRate: job.rec.buffer.sampleRate,
          channels,
          timeRatio: job.ratio,
          pitchSemitones: 0,
          quality: 'high'
        });
        results.set(job.key, { ...job, audioBuffer: tempoAudioDataToBuffer(data, audio.ctx) });
        processed += 1;
        setTempoFitProgress(processed, jobs.size, processed === jobs.size ? 'Applying new timing…' : `${processed} of ${jobs.size} sources stretched`);
      }
      closeTempoFitDialog();

      const label = allPlans
        ? `Fit ${plans.length} tracks to ${fixedLabel} BPM`
        : `Fit “${plans[0].track.name}” to ${fixedLabel} BPM`;
      const ok = structuralChange(label, () => {
        const recordByKey = new Map();
        for (const result of results.values()) {
          const record = createBufferRecord(
            result.audioBuffer,
            `${result.rec.name} · ${fixedLabel} BPM`,
            result.newId,
            {
              bpm: targetBpm,
              bpmConfidence: 1,
              bpmSource: 'stretched',
              bpmStatus: 'ready',
              origin: 'stretch',
              originDetail: `${formatBpmValue(result.sourceBpm)} → ${fixedLabel} BPM`,
              fileInfo: result.rec.fileInfo
            }
          );
          recordByKey.set(result.key, record);
        }
        for (const plan of plans) {
          const replacements = new Map();
          for (const source of plan.sources) {
            const record = recordByKey.get(`${source.bufferId}|${plan.ratio.toFixed(6)}`);
            if (record) replacements.set(source.bufferId, record);
          }
          for (const clip of plan.track.clips) {
            const replacement = replacements.get(clip.bufferId);
            if (!replacement) continue;
            const offset = clamp(clip.offset * plan.ratio, 0, Math.max(0, replacement.buffer.duration - CLIP_MIN));
            clip.bufferId = replacement.id;
            clip.offset = offset;
            clip.duration = clamp(clip.duration * plan.ratio, CLIP_MIN, Math.max(CLIP_MIN, replacement.buffer.duration - offset));
            if (warpPositions) clip.start *= plan.ratio;
            const fadeMax = Math.min(MAX_FADE, clip.duration);
            clip.fadeIn = clamp(clip.fadeIn * plan.ratio, 0, fadeMax);
            clip.fadeOut = clamp(clip.fadeOut * plan.ratio, 0, fadeMax);
          }
        }
      }, { rebuild: true });
      if (!ok) throw new Error('The session could not apply the new timing.');
      const clipCount = plans.reduce((sum, plan) => sum + plan.clips, 0);
      const summary = allPlans
        ? `Fitted ${plans.length} track${plans.length === 1 ? '' : 's'} to ${fixedLabel} BPM · ${clipCount} clip${clipCount === 1 ? '' : 's'}. Undo restores the original.`
        : `Fitted “${plans[0].track.name}” to ${fixedLabel} BPM · ${clipCount} clip${clipCount === 1 ? '' : 's'}. Undo restores the original.`;
      showToast(summary, 'ok', 4200);
    } catch (error) {
      console.error('[Studio] Tempo fit failed', error);
      showToast(`Tempo fit failed: ${tempoStretchErrorText(error)}`, 'error', 6000);
    } finally {
      closeTempoFitDialog();
      tempoFitRunning = false;
      renderBpmPanel();
    }
  }

  function syncTrackBpm(track, row) {
    const badge = row.querySelector('.track-bpm');
    if (!badge) return;
    const info = getTrackBpmInfo(track);
    badge.classList.remove('is-empty', 'is-unknown', 'is-detecting', 'is-aligned', 'is-off');
    badge.classList.add(`is-${info.state}`);
    const text = badge.querySelector('[data-role="bpm-text"]');
    if (text) text.textContent = info.estimated && info.state !== 'detecting' ? `EST ${info.bpmText}` : info.bpmText;
    const delta = badge.querySelector('.track-bpm-delta');
    if (delta) delta.textContent = info.deltaText ? ` ${info.deltaText}` : '';
    badge.title = info.title;
    const meta = row.querySelector('.track-meta-btn');
    if (meta) {
      meta.setAttribute('aria-label', `Open metadata and BPM report for ${track.name}`);
      meta.title = 'Open track BPM, waveform, file metadata, and scanned tags';
    }
  }

  function syncTrackRow(track, row) {
    if (!track || !row) return;
    row.classList.toggle('selected', ui.selectedTrackId === track.id);
    const soloActive = project.tracks.some((t) => t.solo);
    row.classList.toggle('solo-muted', soloActive && !track.solo);
    row.classList.toggle('muted', track.mute);
    row.style.setProperty('--tc', track.color);
    const nameInput = row.querySelector('.track-name');
    if (nameInput && document.activeElement !== nameInput) nameInput.value = track.name;
    const mute = row.querySelector('.mute-btn');
    if (mute) {
      mute.classList.toggle('on', track.mute);
      mute.setAttribute('aria-pressed', String(track.mute));
    }
    const solo = row.querySelector('.solo-btn');
    if (solo) {
      solo.classList.toggle('on', track.solo);
      solo.setAttribute('aria-pressed', String(track.solo));
    }
    const arm = row.querySelector('.arm-btn');
    if (arm) {
      arm.classList.toggle('on', ui.armedTrackId === track.id);
      arm.setAttribute('aria-pressed', String(ui.armedTrackId === track.id));
    }
    const modToggle = row.querySelector('.mod-btn');
    if (modToggle) {
      const on = isTrackModulesOn(track.id);
      modToggle.classList.toggle('on', on);
      modToggle.setAttribute('aria-pressed', String(on));
      modToggle.title = on ? 'Track add-ons on — click to turn off' : 'Track add-ons off — click to turn on';
      modToggle.setAttribute('aria-label', `Track add-ons for ${track.name}: ${on ? 'on' : 'off'}`);
    }
    const vol = row.querySelector('input[data-action="volume"]');
    if (vol && document.activeElement !== vol) vol.value = String(track.gain);
    const db = row.querySelector('.track-db');
    if (db) db.textContent = formatDb(track.gain);
    syncTrackBpm(track, row);
  }

  function syncAllTrackRows() {
    if (!el.tracks) return;
    for (const row of el.tracks.querySelectorAll('.track-row')) {
      const track = getTrack(row.dataset.trackId);
      if (track) syncTrackRow(track, row);
    }
  }

  function updateTrackRowState(track) {
    const row = el.tracks && el.tracks.querySelector(`.track-row[data-track-id="${track.id}"]`);
    if (row) syncTrackRow(track, row);
  }

  function makeGroupRow(group) {
    const row = document.createElement('div');
    row.className = 'group-row';
    row.classList.toggle('muted', group.mute);
    row.dataset.groupId = group.id;
    row.style.setProperty('--tc', group.color);
    const members = groupMemberTracks(group.id);
    row.innerHTML = `
      <div class="group-head">
        <div class="group-top">
          <span class="group-dot" aria-hidden="true"></span>
          <input class="group-name" type="text" maxlength="48" spellcheck="false" autocomplete="off" aria-label="Mix group name">
          <button class="mini-btn group-mute" type="button" data-group-action="mute" title="Mute group" aria-label="Mute group" aria-pressed="false">M</button>
          <button class="mini-btn group-solo" type="button" data-group-action="solo" title="Solo group" aria-label="Solo group" aria-pressed="false">S</button>
          <button class="mini-btn group-delete" type="button" data-group-action="delete" title="Delete group" aria-label="Delete group"><svg class="icon" style="width:13px;height:13px" aria-hidden="true"><use href="#i-trash-2"></use></svg></button>
        </div>
        <div class="group-mid">
          <div class="track-vol"><input type="range" data-group-action="volume" min="0" max="1.2" step="0.01" aria-label="Group volume"><span class="group-db"></span></div>
        </div>
      </div>
      <div class="group-lane"><span>${members.length} track${members.length === 1 ? '' : 's'} routed to bus</span></div>
    `;
    const nameInput = row.querySelector('.group-name');
    nameInput.value = group.name;
    nameInput.addEventListener('focus', () => { if (ui.selectedGroupId !== group.id) ui.selectedGroupId = group.id; });
    nameInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        nameInput.blur();
      }
    });
    nameInput.addEventListener('change', () => {
      const next = nameInput.value.trim().slice(0, 48) || groupNameUnique();
      if (next === group.name) {
        nameInput.value = group.name;
        return;
      }
      beginEdit();
      group.name = next;
      endEdit('Rename group');
      nameInput.value = next;
      updateGroupInspectorUI();
    });
    const volume = row.querySelector('input[data-group-action="volume"]');
    const db = row.querySelector('.group-db');
    volume.value = String(group.gain);
    db.textContent = formatDb(group.gain);
    row.querySelector('[data-group-action="mute"]').classList.toggle('on', group.mute);
    row.querySelector('[data-group-action="solo"]').classList.toggle('on', group.solo);
    row.querySelector('[data-group-action="mute"]').setAttribute('aria-pressed', String(group.mute));
    row.querySelector('[data-group-action="solo"]').setAttribute('aria-pressed', String(group.solo));
    row.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-group-action]');
      if (!button) return;
      const action = button.dataset.groupAction;
      if (action === 'mute' || action === 'solo') {
        beginEdit();
        group[action] = !group[action];
        endEdit(action === 'mute' ? 'Mute group' : 'Solo group');
        syncLiveGraph();
        syncAllTrackRows();
        updateInspector();
        renderTracks();
      } else if (action === 'delete') {
        deleteGroup(group.id);
      }
    });
    volume.addEventListener('input', () => {
      beginEdit();
      group.gain = clampNum(volume.value, 0, 1.2, 0.85);
      db.textContent = formatDb(group.gain);
      syncLiveGraph();
    });
    volume.addEventListener('change', () => endEdit('Adjust group volume'));
    return row;
  }

  function renderTracks() {
    if (!el.tracks) return;
    const fragment = document.createDocumentFragment();
    for (const group of project.groups || []) fragment.appendChild(makeGroupRow(group));
    for (const track of project.tracks) {
      const row = document.createElement('div');
      row.className = `track-row${track.kind === 'midi' ? ' midi-track' : ''}`;
      row.dataset.trackId = track.id;
      row.style.setProperty('--tc', track.color);
      row.innerHTML = `
        <div class="track-head">
          <div class="track-top">
            <button class="track-dot" type="button" data-action="select" title="Select track" aria-label="Select track"></button>
            <input class="track-name" type="text" maxlength="60" spellcheck="false" autocomplete="off" aria-label="Track name">
            <button class="mini-btn arm-btn" type="button" data-action="arm" title="Arm this track for recording" aria-label="Arm track for recording"><svg class="icon" style="width:13px;height:13px" aria-hidden="true"><use href="#i-circle"></use></svg></button>
            <button class="mini-btn mod-btn" type="button" data-action="modules" title="Toggle track add-ons" aria-label="Toggle track add-ons" aria-pressed="true"><svg class="icon" style="width:13px;height:13px" aria-hidden="true"><use href="#i-puzzle"></use></svg></button>
          </div>
          <div class="track-mid">
            <button class="mini-btn mute-btn" type="button" data-action="mute" title="Mute track" aria-label="Mute track" aria-pressed="false">M</button>
            <button class="mini-btn solo-btn" type="button" data-action="solo" title="Solo track" aria-label="Solo track" aria-pressed="false">S</button>
            <div class="track-vol"><input type="range" data-action="volume" min="0" max="1.2" step="0.01" aria-label="Track volume"><span class="track-db"></span></div>
            <button class="mini-btn delete-track" type="button" data-action="delete" title="Delete track" aria-label="Delete track"><svg class="icon" style="width:13px;height:13px" aria-hidden="true"><use href="#i-trash-2"></use></svg></button>
          </div>
          <div class="track-analysis">
            <span class="track-bpm" data-role="bpm" title="Estimated track tempo"><i aria-hidden="true"></i><span data-role="bpm-text">— BPM</span><span class="track-bpm-delta" aria-hidden="true"></span></span>
            <button class="track-meta-btn" type="button" data-action="meta" title="Open track BPM, waveform, file metadata, and scanned tags" aria-label="Open track metadata"><svg class="icon" aria-hidden="true"><use href="#i-info"></use></svg><span>Meta</span></button>
          </div>
        </div>
        <div class="lane" data-track-id="${track.id}"></div>
      `;
      const head = row.querySelector('.track-head');
      const lane = row.querySelector('.lane');
      const nameInput = row.querySelector('.track-name');
      const volume = row.querySelector('input[data-action="volume"]');
      nameInput.value = track.name;

      head.addEventListener('click', (event) => {
        if (event.target.closest('input, button')) return;
        if (ui.selectedTrackId !== track.id) selectTrack(track.id);
      });
      head.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        event.stopPropagation();
        const action = button.dataset.action;
        if (action === 'select') {
          selectTrack(track.id);
        } else if (action === 'arm') {
          if (ui.armedTrackId === track.id) ui.armedTrackId = null;
          else ui.armedTrackId = track.id;
          if (ui.selectedTrackId !== track.id) selectTrack(track.id);
          syncAllTrackRows();
          updateInspector();
        } else if (action === 'mute') {
          beginEdit();
          track.mute = !track.mute;
          endEdit('Mute track');
          syncLiveGraph();
          syncAllTrackRows();
          updateInspector();
        } else if (action === 'solo') {
          beginEdit();
          track.solo = !track.solo;
          endEdit('Solo track');
          syncLiveGraph();
          syncAllTrackRows();
          updateInspector();
        } else if (action === 'delete') {
          deleteTrack(track.id);
        } else if (action === 'meta') {
          if (ui.selectedTrackId !== track.id) selectTrack(track.id);
          openTrackMeta(track.id);
        } else if (action === 'modules') {
          setTrackModulesEnabled(track.id, !isTrackModulesOn(track.id));
        }
      });
      nameInput.addEventListener('focus', () => {
        if (ui.selectedTrackId !== track.id) selectTrack(track.id);
      });
      nameInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          nameInput.blur();
        }
      });
      nameInput.addEventListener('change', () => {
        const next = nameInput.value.trim().slice(0, 60) || 'Audio';
        if (next === track.name) {
          nameInput.value = track.name;
          return;
        }
        beginEdit();
        track.name = next;
        endEdit('Rename track');
        nameInput.value = next;
        updateInspector();
      });
      volume.addEventListener('input', () => {
        beginEdit();
        track.gain = clampNum(volume.value, 0, 1.2, 0.8);
        const db = row.querySelector('.track-db');
        if (db) db.textContent = formatDb(track.gain);
        if (ui.selectedTrackId === track.id) {
          el.trackVolume.value = String(track.gain);
          el.trackVolumeVal.textContent = formatDb(track.gain);
        }
        syncLiveGraph();
      });
      volume.addEventListener('change', () => endEdit('Adjust track volume'));
      lane.addEventListener('click', (event) => {
        if (event.target.closest('.clip')) return;
        if (performance.now() < suppressLaneClickUntil) return;
        if (recording) return;
        const rect = lane.getBoundingClientRect();
        const time = clamp((event.clientX - rect.left) / ui.zoom, 0, timelineDuration());
        if (ui.selectedTrackId !== track.id) selectTrack(track.id);
        else if (ui.selectedClipId) {
          ui.selectedClipId = null;
          updateSelectionUI();
          updateInspector();
        }
        seekTo(time);
      });

      for (const clip of track.clips) {
        lane.appendChild(makeClipElement(track, clip));
      }
      const { overlaps } = computeTrackOverlaps(track);
      for (const ov of overlaps) {
        const xf = document.createElement('div');
        xf.className = 'clip-xfade';
        xf.style.left = `${ov.start * ui.zoom}px`;
        xf.style.width = `${Math.max(4, ov.duration * ui.zoom)}px`;
        xf.title = `Equal-power crossfade (${formatSeconds(ov.duration)})`;
        lane.appendChild(xf);
      }
      lane.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !event.shiftKey) return;
        if (event.target.closest('.clip')) return;
        if (recording) return;
        event.preventDefault();
        event.stopPropagation();
        suppressLaneClickUntil = performance.now() + 450;
        const container = el.arrangerInner || el.tracks;
        const cRect = container.getBoundingClientRect();
        const x0 = event.clientX - cRect.left;
        const y0 = event.clientY - cRect.top;
        const box = document.createElement('div');
        box.className = 'marquee-box';
        box.style.left = `${x0}px`;
        box.style.top = `${y0}px`;
        box.style.width = '0px';
        box.style.height = '0px';
        container.appendChild(box);
        const onMove = (me) => {
          const x1 = me.clientX - cRect.left;
          const y1 = me.clientY - cRect.top;
          box.style.left = `${Math.min(x0, x1)}px`;
          box.style.top = `${Math.min(y0, y1)}px`;
          box.style.width = `${Math.abs(x1 - x0)}px`;
          box.style.height = `${Math.abs(y1 - y0)}px`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          const bRect = box.getBoundingClientRect();
          box.remove();
          if (bRect.width < 4 && bRect.height < 4) return;
          const next = new Set();
          let firstTrack = null;
          for (const clipEl of el.tracks.querySelectorAll('.clip')) {
            const r = clipEl.getBoundingClientRect();
            const hits = r.right > bRect.left && r.left < bRect.right && r.bottom > bRect.top && r.top < bRect.bottom;
            if (hits) {
              next.add(clipEl.dataset.clipId);
              if (!firstTrack) firstTrack = clipEl.dataset.trackId;
            }
          }
          if (next.size) {
            ui.selectedClipIds = next;
            ui.selectedClipId = [...next][0];
            if (firstTrack) ui.selectedTrackId = firstTrack;
            updateSelectionUI();
            updateInspector();
            showToast(`Selected ${next.size} clips.`, 'ok', 1600);
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
      renderTrackAutomationOverlay(lane, track);
      syncTrackRow(track, row);
      fragment.appendChild(row);
    }
    el.tracks.replaceChildren(fragment);
  }

  function updateSelectionUI() {
    if (!ui.selectedClipIds) ui.selectedClipIds = new Set();
    if (ui.selectedClipId && !ui.selectedClipIds.size) ui.selectedClipIds.add(ui.selectedClipId);
    if (el.tracks) {
      for (const row of el.tracks.querySelectorAll('.track-row')) {
        row.classList.toggle('selected', row.dataset.trackId === ui.selectedTrackId);
      }
      for (const clipEl of el.tracks.querySelectorAll('.clip')) {
        clipEl.classList.toggle('selected', clipEl.dataset.clipId === ui.selectedClipId || ui.selectedClipIds.has(clipEl.dataset.clipId));
      }
    }
    updateActionStates();
  }

  function updateActionStates() {
    const hasClip = !!getSelectedClip();
    const canPaste = !!(clipClipboard && getBufferRecord(clipClipboard.bufferId));
    for (const id of ['splitBtn', 'duplicateClipBtn', 'deleteClipBtn', 'cutClipBtn', 'copyClipBtn']) {
      if (el[id]) el[id].disabled = !hasClip;
    }
    for (const id of ['pasteClipBtn', 'clipPasteBtn']) {
      if (el[id]) el[id].disabled = !canPaste;
    }
    const splitClipBtn = el.clipSplitBtn;
    if (splitClipBtn) splitClipBtn.disabled = !hasClip;
    if (el.clipDuplicateBtn) el.clipDuplicateBtn.disabled = !hasClip;
    if (el.clipReverseBtn) el.clipReverseBtn.disabled = !hasClip;
    if (el.clipBounceBtn) el.clipBounceBtn.disabled = !hasClip;
    if (el.clipApplyStretchBtn) el.clipApplyStretchBtn.disabled = !hasClip;
    if (el.clipPitchSnapBtn) el.clipPitchSnapBtn.disabled = !hasClip;
    if (el.clipDeleteBtn) el.clipDeleteBtn.disabled = !hasClip;
    if (el.clipCutBtn) el.clipCutBtn.disabled = !hasClip;
    if (el.clipCopyBtn) el.clipCopyBtn.disabled = !hasClip;
    if (el.clipSaveToVaultBtn) el.clipSaveToVaultBtn.disabled = !hasClip;
    if (el.clipsSaveSelectedBtn) el.clipsSaveSelectedBtn.disabled = !hasClip;
  }

  function updateProjectName() {
    if (el.projectName && document.activeElement !== el.projectName) el.projectName.value = project.name;
  }

  function setIfNotFocused(element, value) {
    if (element && document.activeElement !== element) element.value = value;
  }

  function renderBpmPanel() {
    if (!el.bpmPanel) return;
    const guide = getBpmGuide();
    setIfNotFocused(el.bpmAnchorInput, String(guide.anchor));
    setIfNotFocused(el.bpmRangeInput, String(guide.tolerance));
    if (el.bpmAnchorVal) el.bpmAnchorVal.textContent = `${formatBpmValue(guide.anchor)} BPM`;
    if (el.bpmRangeVal) el.bpmRangeVal.textContent = `± ${formatBpmValue(guide.tolerance)} BPM`;
    if (el.bpmRangeNote) {
      el.bpmRangeNote.textContent = `Aligned range: ${formatBpmValue(guide.low)}–${formatBpmValue(guide.high)} BPM. A track is flagged when any of its source clips falls outside this range.`;
    }
    renderTempoFitUI();
    if (!el.bpmAuditList) return;
    const rows = project.tracks.map((track) => ({ track, info: getTrackBpmInfo(track) }));
    const active = rows.filter((row) => row.info.state !== 'empty');
    const aligned = active.filter((row) => row.info.state === 'aligned').length;
    const off = active.filter((row) => row.info.state === 'off').length;
    const detecting = active.filter((row) => row.info.state === 'detecting').length;
    const unknown = active.filter((row) => row.info.state === 'unknown').length;
    if (el.bpmAlignedCount) {
      if (!active.length) el.bpmAlignedCount.textContent = 'No audio yet';
      else {
        const bits = [`${aligned} / ${active.length} in range`];
        if (off) bits.push(`${off} off`);
        if (detecting) bits.push(`${detecting} scanning`);
        if (unknown) bits.push(`${unknown} no estimate`);
        el.bpmAlignedCount.textContent = bits.join(' · ');
      }
    }
    const fragment = document.createDocumentFragment();
    for (const { track, info } of rows) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `bpm-audit-row is-${info.state}${ui.selectedTrackId === track.id ? ' selected' : ''}`;
      row.dataset.trackId = track.id;
      row.title = 'Select this track';
      row.setAttribute('aria-label', `${track.name}: ${info.title}`);
      const dot = document.createElement('i');
      dot.className = 'bpm-audit-dot';
      dot.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'bpm-audit-name';
      name.textContent = track.name;
      const value = document.createElement('span');
      value.className = 'bpm-audit-value';
      value.textContent = `${info.bpmText}${info.deltaText ? ` ${info.deltaText}` : ''}`;
      const state = document.createElement('span');
      state.className = 'bpm-audit-state';
      state.textContent = info.state === 'empty' ? 'no audio'
        : info.state === 'detecting' ? 'scanning'
          : info.state === 'unknown' ? 'no estimate'
            : info.state === 'off' ? 'off'
              : 'in range';
      row.append(dot, name, value, state);
      row.addEventListener('click', () => {
        selectTrack(track.id);
        renderBpmPanel();
      });
      fragment.appendChild(row);
    }
    el.bpmAuditList.replaceChildren(fragment);
  }

  function moduleCategoryLabel(def) {
    return MODULE_CATEGORY_LABELS[def.category] || def.category || 'Tool';
  }

  function moduleSwitchMarkup(attribute, on, label) {
    return `<button class="module-switch${on ? ' on' : ''}" type="button" role="switch" aria-checked="${on}" ${attribute} aria-label="${escapeHtml(label)}"><i></i><span>${on ? 'On' : 'Off'}</span></button>`;
  }

  function moduleFormatParam(param, value) {
    const current = moduleParamValue(param, value);
    if (param.type === 'toggle') return current ? 'On' : 'Off';
    if (param.type === 'select') {
      const options = Array.isArray(param.options) ? param.options : [];
      const found = options.find((item) => String(item.value) === String(current));
      return found ? String(found.label || found.value) : String(current);
    }
    const number = Number(current);
    const step = Number(param.step);
    let digits = 0;
    if (Number.isFinite(step) && step > 0 && step < 1) digits = Math.min(3, Math.max(1, Math.ceil(-Math.log10(step))));
    else if (Number.isFinite(number) && !Number.isInteger(number)) digits = 2;
    let text = Number.isFinite(number) ? number.toFixed(digits) : String(current);
    if (digits > 0) text = text.replace(/\.0+$/, '');
    const unit = String(param.unit || '');
    if (!unit) return text;
    return unit === '%' ? `${text}%` : `${text} ${unit}`;
  }

  function renderModuleParamRows(def) {
    const params = moduleParamsFor(def.id);
    if (!def.parameters.length) return '';
    const rows = def.parameters.map((param) => {
      const id = escapeHtml(param.id);
      const label = escapeHtml(param.label || param.id);
      const value = params[param.id];
      const valueText = escapeHtml(moduleFormatParam(param, value));
      if (param.type === 'select') {
        const options = Array.isArray(param.options) ? param.options : [];
        const html = options.map((option) => {
          const optionValue = String(option.value);
          return `<option value="${escapeHtml(optionValue)}"${String(value) === optionValue ? ' selected' : ''}>${escapeHtml(option.label || optionValue)}</option>`;
        }).join('');
        return `<label class="module-param"><span class="module-param-head"><span>${label}</span></span><select data-module-param="${id}" aria-label="${label}">${html}</select></label>`;
      }
      if (param.type === 'toggle') {
        return `<label class="module-param module-param-toggle"><input type="checkbox" data-module-param="${id}"${value ? ' checked' : ''} aria-label="${label}"><span>${label}</span></label>`;
      }
      const min = Number.isFinite(Number(param.min)) ? Number(param.min) : 0;
      const max = Number.isFinite(Number(param.max)) ? Number(param.max) : 1;
      const step = Number.isFinite(Number(param.step)) ? Number(param.step) : 0.01;
      return `<label class="module-param"><span class="module-param-head"><span>${label}</span><output data-module-param-value="${id}">${valueText}</output></span><input type="range" min="${min}" max="${max}" step="${step}" value="${escapeHtml(String(value))}" data-module-param="${id}" aria-label="${label}"></label>`;
    }).join('');
    return `<div class="module-params">${rows}</div>`;
  }

  function renderModuleScopeButtons(def, item) {
    if (!def.scopes.length || def.kind === 'generator') return '';
    const buttons = def.scopes.map((scope) => {
      const on = !!item[scope];
      const label = scope === 'project' ? 'Project bus' : 'Track lines';
      return `<button class="module-scope${on ? ' on' : ''}" type="button" data-module-scope="${scope}" aria-pressed="${on}">${label}</button>`;
    }).join('');
    return `<div class="module-scopes" role="group" aria-label="${escapeHtml(def.name)} routing"><span class="module-scopes-label">Route</span>${buttons}</div>`;
  }

  function renderModuleCard(def) {
    const item = project.modules.items ? project.modules.items[def.id] : null;
    const enabled = !!(item && item.enabled);
    const category = moduleCategoryLabel(def);
    const source = /^https?:\/\//i.test(def.source)
      ? `<a class="module-source" href="${escapeHtml(def.source)}" target="_blank" rel="noopener noreferrer">Source <svg class="icon" aria-hidden="true"><use href="#i-arrow-up-right"></use></svg></a>`
      : '';
    const toggleLabel = enabled ? `Turn off ${def.name}` : `Enable ${def.name}`;
    let body = '';
    if (enabled) {
      const scopeMarkup = renderModuleScopeButtons(def, item);
      const noRoute = def.kind !== 'generator' && def.scopes.length && !item.project && !item.track
        ? '<p class="module-warning">Choose the project bus or a track line to hear this module.</p>'
        : '';
      let action = '';
      if (def.kind === 'generator') {
        const disabled = project.modules.enabled ? '' : ' disabled';
        action = `<button class="btn compact primary module-action" type="button" data-module-generate${disabled}><svg class="icon" aria-hidden="true"><use href="#i-plus"></use></svg>${escapeHtml(def.actionLabel)}</button><p class="module-generator-note">Renders at the project tempo and adds the clip as a new track at the playhead bar.</p>`;
      }
      const readout = def.kind === 'analyzer'
        ? `<div class="module-readouts" data-module-readouts="${escapeHtml(def.id)}"></div>`
        : '';
      body = `<div class="module-body">${scopeMarkup}${noRoute}${renderModuleParamRows(def)}${readout}${action}<div class="module-custom" data-module-custom></div></div>`;
    }
    return `<article class="module-card${enabled ? ' is-enabled' : ''} ${enabled && !project.modules.enabled ? 'is-paused' : ''}" data-module-id="${escapeHtml(def.id)}" data-module-kind="${escapeHtml(def.kind)}">
      <div class="module-card-top">
        <div class="module-card-title">
          <span class="module-cat cat-${escapeHtml(def.category)}">${escapeHtml(category)}</span>
          <h3>${escapeHtml(def.name)}</h3>
        </div>
        ${moduleSwitchMarkup('data-module-toggle', enabled, toggleLabel)}
      </div>
      <p class="module-desc">${escapeHtml(def.description)}</p>
      <div class="module-meta"><span>v${escapeHtml(def.version)}</span><span>${escapeHtml(def.license)}</span>${source}</div>
      ${body}
    </article>`;
  }

  function renderModuleTrackList() {
    if (!el.modulesTrackList) return;
    const rows = project.tracks.map((track) => {
      const on = isTrackModulesOn(track.id);
      return `<div class="module-track-row" data-module-track-row="${escapeHtml(track.id)}">
        <span class="module-track-dot" style="background:${escapeHtml(track.color)}" aria-hidden="true"></span>
        <span class="module-track-name">${escapeHtml(track.name)}</span>
        ${moduleSwitchMarkup(`data-module-track="${escapeHtml(track.id)}"`, on, `Track add-ons for ${track.name}`)}
      </div>`;
    });
    el.modulesTrackList.innerHTML = rows.length
      ? rows.join('')
      : '<p class="module-empty">Add a track to use track-line add-ons.</p>';
  }

  function mountCustomModulePanels() {
    if (!el.modulesList) return;
    for (const def of moduleRegistry.byId.values()) {
      if (!def.entry || typeof def.entry.mountPanel !== 'function') continue;
      const card = el.modulesList.querySelector(`.module-card[data-module-id="${def.id.replace(/"/g, '\\"')}"]`);
      const host = card && card.querySelector('[data-module-custom]');
      if (!host) continue;
      const item = project.modules.items[def.id];
      if (!item || !item.enabled) continue;
      const api = {
        getParams: () => moduleParamsFor(def.id),
        setParam: (paramId, value) => {
          beginEdit();
          setModuleParam(def.id, paramId, value);
          endEdit('Adjust add-on');
          return moduleParamsFor(def.id);
        },
        getInstances: () => moduleInstancesFor(def.id),
        getTrackName: (trackId) => (getTrack(trackId) || {}).name || '',
        showToast: (message, kind, ms) => showToast(message, kind, ms),
        refresh: () => renderModulesPanel()
      };
      try {
        def.entry.mountPanel(host, api);
      } catch (error) {
        console.warn(`[Studio] add-on "${def.name}" panel failed`, error);
        host.innerHTML = '<p class="module-warning">This add-on panel could not start.</p>';
      }
    }
  }

  function renderModulesPanel() {
    if (!el.modulesList) return;
    const defs = moduleRegistry.order.map((id) => moduleRegistry.byId.get(id)).filter(Boolean);
    const items = project.modules.items || {};
    const enabledCount = defs.filter((def) => items[def.id] && items[def.id].enabled).length;
    if (el.modulesCount) el.modulesCount.textContent = `${enabledCount} enabled`;
    if (el.modulesMasterToggle) {
      const on = !!project.modules.enabled;
      el.modulesMasterToggle.classList.toggle('on', on);
      el.modulesMasterToggle.setAttribute('aria-checked', String(on));
      const label = el.modulesMasterToggle.querySelector('span');
      if (label) label.textContent = on ? 'On' : 'Off';
    }
    if (el.modulesRegistryNote) {
      if (!moduleRegistry.loaded) el.modulesRegistryNote.textContent = 'Loading add-ons…';
      else if (moduleRegistry.errors.length) el.modulesRegistryNote.textContent = `${defs.length} loaded · ${moduleRegistry.errors.length} warning${moduleRegistry.errors.length === 1 ? '' : 's'}`;
      else el.modulesRegistryNote.textContent = `${defs.length} available`;
    }
    if (el.modulesPanel) el.modulesPanel.classList.toggle('is-off', !project.modules.enabled);
    if (!moduleRegistry.loaded) {
      el.modulesList.innerHTML = '<p class="module-empty">Loading add-ons…</p>';
    } else if (!defs.length) {
      el.modulesList.innerHTML = '<p class="module-empty">No add-ons found. Add a module folder under <code>music/modules/</code> and list it in <code>modules/index.json</code>.</p>';
    } else {
      el.modulesList.innerHTML = defs.map(renderModuleCard).join('');
    }
    if (moduleRegistry.errors.length) {
      const error = document.createElement('p');
      error.className = 'modules-error';
      error.textContent = moduleRegistry.errors[0];
      el.modulesList.appendChild(error);
    }
    renderModuleTrackList();
    mountCustomModulePanels();
    updateModuleReadouts(true);
  }

  function updateModuleReadouts(force = false) {
    if (!el.modulesList || ui.panel !== 'modules') return;
    const now = performance.now();
    if (!force && now - moduleReadoutLast < 110) return;
    moduleReadoutLast = now;
    for (const def of moduleRegistry.byId.values()) {
      if (def.kind !== 'analyzer') continue;
      const box = el.modulesList.querySelector(`[data-module-readouts="${def.id.replace(/"/g, '\\"')}"]`);
      if (!box) continue;
      const instances = moduleInstancesFor(def.id);
      let markup = '';
      if (!project.modules.enabled) markup = '<p class="module-readout-empty">Whole-project add-ons are off.</p>';
      else if (!instances.length) markup = '<p class="module-readout-empty">Route this analyzer to a track or the project bus, then press Play.</p>';
      else if (!(audio.transport.playing || recording)) markup = '<p class="module-readout-empty">Press Play to read.</p>';
      else {
        const rows = [];
        for (const record of instances) {
          let reading = null;
          try { reading = record.instance && typeof record.instance.read === 'function' ? record.instance.read() : null; } catch (error) { reading = null; }
          if (!reading) continue;
          const scope = record.scope === 'project' ? 'Project bus' : ((getTrack(record.trackId) || {}).name || 'Track');
          rows.push(`<div class="tuner-row${reading.active ? ' is-active' : ''}"><span class="tuner-scope">${escapeHtml(scope)}</span><b>${escapeHtml(reading.label || '—')}</b><span class="tuner-detail">${escapeHtml(reading.detail || '')}</span></div>`);
        }
        markup = rows.length ? rows.join('') : '<p class="module-readout-empty">Press Play to read.</p>';
      }
      if (box.dataset.value !== markup) {
        box.innerHTML = markup;
        box.dataset.value = markup;
      }
    }
  }

  function setModuleEnabled(moduleId, enabled) {
    const def = moduleDef(moduleId);
    if (!def) return;
    structuralChange(`${enabled ? 'Enable' : 'Disable'} ${def.name}`, () => {
      if (!project.modules.items[moduleId]) {
        if (!enabled) return;
        project.modules.items[moduleId] = moduleDefaultItem(def);
      } else {
        const item = project.modules.items[moduleId];
        item.enabled = !!enabled;
        if (enabled) item.params = normalizeModuleParams(def, item.params);
      }
    }, { rebuild: def.kind !== 'generator' });
  }

  function setModuleScope(moduleId, scope, enabled) {
    const def = moduleDef(moduleId);
    if (!def || !def.scopes.includes(scope)) return;
    const item = project.modules.items[moduleId];
    if (!item) return;
    structuralChange(`Route ${def.name}`, () => {
      item[scope] = !!enabled;
    }, { rebuild: true });
  }

  function setModulesEnabled(enabled) {
    structuralChange(enabled ? 'Turn on whole-project add-ons' : 'Turn off whole-project add-ons', () => {
      project.modules.enabled = !!enabled;
    }, { rebuild: true });
  }

  function setTrackModulesEnabled(trackId, enabled) {
    if (!getTrack(trackId)) return;
    structuralChange(enabled ? 'Turn on track add-ons' : 'Turn off track add-ons', () => {
      project.modules.tracks[trackId] = !!enabled;
    }, { rebuild: true });
  }

  function setModuleParam(moduleId, paramId, value) {
    const def = moduleDef(moduleId);
    if (!def) return null;
    const item = project.modules.items[moduleId];
    if (!item) return null;
    const param = def.parameters.find((entry) => entry.id === paramId);
    if (!param) return null;
    if (!item.params) item.params = {};
    const next = moduleParamValue(param, value);
    item.params[paramId] = next;
    applyModuleParams(moduleId);
    return next;
  }

  async function generateModuleClip(moduleId, button) {
    const def = moduleDef(moduleId);
    if (!def || def.kind !== 'generator') return;
    const item = project.modules.items[moduleId];
    if (!item || !item.enabled) return;
    if (!project.modules.enabled) {
      showToast('Turn on whole-project add-ons before rendering a module clip.');
      return;
    }
    if (recording || moduleGenerating) return;
    moduleGenerating = true;
    const original = button ? button.innerHTML : '';
    if (button) {
      button.disabled = true;
      button.textContent = 'Rendering…';
    }
    try {
      const rendered = await def.entry.generate({
        sampleRate: audio.ctx.sampleRate,
        bpm: project.bpm,
        beatsPerBar: project.beatsPerBar,
        params: moduleParamsFor(def.id)
      });
      if (!rendered || !rendered.buffer || !rendered.buffer.length) throw new Error('The module returned no audio.');
      const rec = createBufferRecord(rendered.buffer, rendered.name || def.name, null, {
        bpm: project.bpm,
        bpmConfidence: 1,
        bpmSource: 'studio',
        bpmStatus: 'ready',
        origin: 'module',
        originDetail: rendered.originDetail || def.name
      });
      const start = nearestBar(ui.position);
      structuralChange(`Add ${def.name} clip`, () => {
        const track = makeTrack(trackNameUnique(def.name), nextColorIndex());
        track.gain = 0.74;
        project.tracks.push(track);
        project.modules.tracks[track.id] = true;
        const clip = createClip(rec, {
          name: rendered.clipName || `${def.name} · 1 bar`,
          start,
          fadeIn: 0.005,
          fadeOut: 0.06
        });
        track.clips.push(clip);
        ui.selectedTrackId = track.id;
        ui.selectedClipId = clip.id;
      }, { rebuild: true });
      showToast(`${def.name} clip added at bar ${Math.round(start / barSec()) + 1}.`, 'ok', 2800);
    } catch (error) {
      console.error('[Studio] add-on generator failed', error);
      showToast(`Could not add ${def.name} clip: ${error.message || 'module error'}`, 'error', 6000);
    } finally {
      moduleGenerating = false;
      if (button && button.isConnected) {
        button.disabled = false;
        button.innerHTML = original;
      }
    }
  }
  function applyProjectTempo(raw) {
    if (recording) {
      showToast('Stop recording before changing tempo.');
      return false;
    }
    const rawNumber = Number(raw);
    if (!Number.isFinite(rawNumber)) return false;
    const next = Math.round(clamp(rawNumber, 40, 240) * 10) / 10;
    if (Math.abs(next - project.bpm) < 0.0001) return false;
    structuralChange('Change tempo', () => {
      project.bpm = next;
    });
    return true;
  }

  function applyProjectBpmRange(raw) {
    const rawNumber = Number(raw);
    if (!Number.isFinite(rawNumber)) return false;
    const next = Math.round(clamp(rawNumber, 0, 20) * 10) / 10;
    if (Math.abs(next - project.bpmTolerance) < 0.0001) return false;
    beginEdit();
    project.bpmTolerance = next;
    endEdit('Change BPM range');
    syncAllTrackRows();
    renderBpmPanel();
    if (el.trackMetaDialog && el.trackMetaDialog.open) refreshTrackMeta();
    return true;
  }

  function updateStaticControls() {
    setIfNotFocused(el.bpmInput, String(project.bpm));
    setIfNotFocused(el.meterSelect, String(project.beatsPerBar));
    if (el.snapSelect) el.snapSelect.value = ui.snap;
    if (el.zoomRange) el.zoomRange.value = String(ui.zoom);
    if (el.zoomLabel) el.zoomLabel.textContent = String(ui.zoom);
  }

  function buildEqControls() {
    if (!el.trackEqBands) return;
    el.trackEqBands.innerHTML = EQ_BAND_DEFAULTS.map((band, index) => `
      <div class="eq-band" data-eq-band="${index}">
        <div class="eq-band-head">
          <span class="eq-band-name">${escapeHtml(band.name)}</span>
          <div class="eq-band-gain-edit">
            <input id="eqBand${index}GainInput" type="number" min="-18" max="18" step="0.5" value="0" inputmode="decimal" aria-label="${escapeHtml(band.name)} gain in dB" title="Boost or cut this band in dB">
            <span>dB</span>
          </div>
        </div>
        <div class="eq-gain-control">
          <label for="eqBand${index}Gain">Boost / Cut</label>
          <input id="eqBand${index}Gain" data-eq-band="${index}" data-eq-param="gain" type="range" min="-18" max="18" step="0.5" value="0" aria-label="${escapeHtml(band.name)} boost or cut">
        </div>
        <div class="eq-band-controls">
          <div class="eq-control">
            <label for="eqBand${index}FreqInput">Freq</label>
            <div class="eq-num-row">
              <input id="eqBand${index}FreqInput" type="number" min="20" max="20000" step="1" value="${Math.round(band.freq)}" inputmode="decimal" aria-label="${escapeHtml(band.name)} frequency in Hz">
              <span>Hz</span>
            </div>
            <input id="eqBand${index}Freq" data-eq-band="${index}" data-eq-param="freq" type="range" min="0" max="1000" step="1" value="${Math.round(eqFrequencyToSlider(band.freq))}" aria-label="${escapeHtml(band.name)} frequency">
          </div>
          <div class="eq-control">
            <label for="eqBand${index}QInput">Width</label>
            <div class="eq-num-row">
              <input id="eqBand${index}QInput" type="number" min="0.3" max="8" step="0.1" value="${band.q}" inputmode="decimal" aria-label="${escapeHtml(band.name)} width Q">
              <span>Q</span>
            </div>
            <input id="eqBand${index}Q" data-eq-band="${index}" data-eq-param="q" type="range" min="0.3" max="8" step="0.1" value="${band.q}" aria-label="${escapeHtml(band.name)} width Q">
          </div>
        </div>
      </div>`).join('');
    eqBandRefs.length = 0;
    for (let index = 0; index < EQ_BAND_DEFAULTS.length; index += 1) {
      eqBandRefs.push({
        freq: $(`eqBand${index}Freq`),
        freqInput: $(`eqBand${index}FreqInput`),
        gain: $(`eqBand${index}Gain`),
        gainInput: $(`eqBand${index}GainInput`),
        q: $(`eqBand${index}Q`),
        qInput: $(`eqBand${index}QInput`)
      });
    }
  }

  function scheduleEqResponse(track) {
    if (eqResponseFrame) cancelAnimationFrame(eqResponseFrame);
    eqResponseFrame = requestAnimationFrame(() => {
      eqResponseFrame = 0;
      drawEqResponse(track || getSelectedTrack());
    });
  }

  function drawEqResponse(track) {
    const canvas = el.eqResponseCanvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    const dpr = window.devicePixelRatio || 1;
    const pixelW = Math.round(width * dpr);
    const pixelH = Math.round(height * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const padL = 27, padR = 7, padT = 7, padB = 17;
    const plotW = Math.max(1, width - padL - padR);
    const plotH = Math.max(1, height - padT - padB);
    const dbMin = -18, dbMax = 18;
    const xFor = (freq) => padL + (Math.log(clampNum(freq, 20, 20000, 1000) / 20) / Math.log(1000)) * plotW;
    const yFor = (db) => padT + (1 - (clampNum(db, dbMin, dbMax, 0) - dbMin) / (dbMax - dbMin)) * plotH;
    ctx.fillStyle = 'rgba(5,9,13,0.55)';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(145,164,184,0.12)';
    ctx.lineWidth = 1;
    ctx.font = '8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = '#657486';
    for (const freq of [100, 1000, 10000]) {
      const x = Math.round(xFor(freq)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, height - padB);
      ctx.stroke();
      ctx.fillText(freq === 1000 ? '1k' : freq === 10000 ? '10k' : '100', x - 8, height - 4);
    }
    for (const db of [-12, 0, 12]) {
      const y = Math.round(yFor(db)) + 0.5;
      ctx.strokeStyle = db === 0 ? 'rgba(228,174,97,0.28)' : 'rgba(145,164,184,0.12)';
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = '#657486';
      ctx.fillText(`${db > 0 ? '+' : ''}${db}`, 2, y + 3);
    }
    const bands = track && track.eq && Array.isArray(track.eq.bands) ? track.eq.bands : [];
    const count = 160;
    const frequencies = new Float32Array(count);
    const magnitude = new Float32Array(count).fill(1);
    for (let i = 0; i < count; i += 1) {
      frequencies[i] = 20 * Math.pow(1000, i / (count - 1));
    }
    if (bands.length && audio.ctx) {
      for (const band of bands) {
        try {
          const filter = audio.ctx.createBiquadFilter();
          filter.type = 'peaking';
          filter.frequency.value = clampNum(band.freq, 20, 20000, 1000);
          filter.Q.value = clampNum(band.q, 0.3, 8, 1);
          filter.gain.value = clampNum(band.gain, -18, 18, 0);
          const mag = new Float32Array(count);
          const phase = new Float32Array(count);
          filter.getFrequencyResponse(frequencies, mag, phase);
          for (let i = 0; i < count; i += 1) magnitude[i] *= mag[i];
        } catch (error) {
          /* a suspended or unavailable context simply leaves the graph flat */
        }
      }
    }
    const points = [];
    for (let i = 0; i < count; i += 1) {
      const db = 20 * Math.log10(Math.max(0.00001, magnitude[i]));
      points.push([padL + (i / (count - 1)) * plotW, yFor(db)]);
    }
    ctx.beginPath();
    ctx.moveTo(points[0][0], yFor(dbMin));
    for (const point of points) ctx.lineTo(point[0], point[1]);
    ctx.lineTo(points[count - 1][0], yFor(dbMin));
    ctx.closePath();
    ctx.fillStyle = 'rgba(228,174,97,0.11)';
    ctx.fill();
    ctx.beginPath();
    points.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point[0], point[1]);
      else ctx.lineTo(point[0], point[1]);
    });
    ctx.strokeStyle = '#e4ae61';
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Live 2048-FFT spectrum overlay behind interactive nodes.
    const chain = track && audio.graph ? audio.graph.tracks.get(track.id) : null;
    if (chain && chain.analyser && (audio.transport.playing || recording)) {
      try {
        if (eqFftData.length !== chain.analyser.frequencyBinCount) {
          /* analyser sized differently; skip */
        } else {
          chain.analyser.getFloatFrequencyData(eqFftData);
          const nyquist = (audio.ctx ? audio.ctx.sampleRate : 48000) * 0.5;
          ctx.beginPath();
          ctx.moveTo(padL, padT + plotH);
          let started = false;
          for (let i = 1; i < eqFftData.length; i += 1) {
            const freq = (i / eqFftData.length) * nyquist;
            if (freq < 20 || freq > 20000) continue;
            const x = xFor(freq);
            const norm = clamp((eqFftData[i] + 92) / 76, 0, 1);
            const y = padT + (1 - norm) * plotH;
            if (!started) { ctx.lineTo(x, y); started = true; }
            else ctx.lineTo(x, y);
          }
          ctx.lineTo(padL + plotW, padT + plotH);
          ctx.closePath();
          ctx.fillStyle = 'rgba(97, 213, 206, 0.16)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(97, 213, 206, 0.52)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      } catch (e) { /* safe fallback */ }
    }

    // Draggable numbered parametric EQ band nodes.
    bands.forEach((band, index) => {
      const bx = xFor(band.freq);
      const by = yFor(band.gain);
      const active = eqDragState && eqDragState.index === index;
      ctx.beginPath();
      ctx.arc(bx, by, active ? 8 : 6.5, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#ffefd4' : '#0f1822';
      ctx.fill();
      ctx.strokeStyle = active ? '#61d5ce' : '#e4ae61';
      ctx.lineWidth = active ? 2 : 1.6;
      ctx.stroke();
      ctx.fillStyle = active ? '#0b1117' : '#ffefd4';
      ctx.font = '700 8px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(index + 1), bx, by + 0.5);
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  function bindEqCanvasInteractions() {
    const canvas = el.eqResponseCanvas;
    if (!canvas) return;
    const padL = 27, padR = 7, padT = 7, padB = 17, dbMin = -18, dbMax = 18;
    const getGeom = () => {
      const rect = canvas.getBoundingClientRect();
      return {
        rect,
        plotW: Math.max(1, rect.width - padL - padR),
        plotH: Math.max(1, rect.height - padT - padB)
      };
    };
    const freqAtX = (x, plotW) => clamp(20 * Math.pow(1000, clamp((x - padL) / plotW, 0, 1)), 20, 20000);
    const dbAtY = (y, plotH) => clamp(dbMax - clamp((y - padT) / plotH, 0, 1) * (dbMax - dbMin), -18, 18);
    const hitBand = (ev, track) => {
      if (!track || !track.eq || !Array.isArray(track.eq.bands)) return -1;
      const { rect, plotW, plotH } = getGeom();
      const px = ev.clientX - rect.left;
      const py = ev.clientY - rect.top;
      let best = -1;
      let bestDist = 18;
      track.eq.bands.forEach((b, i) => {
        const bx = padL + (Math.log(clampNum(b.freq, 20, 20000, 1000) / 20) / Math.log(1000)) * plotW;
        const by = padT + (1 - (clampNum(b.gain, dbMin, dbMax, 0) - dbMin) / (dbMax - dbMin)) * plotH;
        const d = Math.hypot(px - bx, py - by);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      return best;
    };
    canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      const track = getSelectedTrack();
      if (!track) return;
      const idx = hitBand(ev, track);
      if (idx < 0) return;
      ev.preventDefault();
      beginEdit();
      eqDragState = { index: idx, trackId: track.id };
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!eqDragState) return;
      const track = getTrack(eqDragState.trackId);
      if (!track || !track.eq || !track.eq.bands[eqDragState.index]) return;
      const { rect, plotW, plotH } = getGeom();
      const band = track.eq.bands[eqDragState.index];
      band.freq = Math.round(freqAtX(ev.clientX - rect.left, plotW));
      band.gain = Math.round(dbAtY(ev.clientY - rect.top, plotH) * 2) / 2;
      syncEqLegacy(track.eq);
      updateEqInspector(track);
      syncLiveGraph();
    });
    const endDrag = () => {
      if (!eqDragState) return;
      eqDragState = null;
      endEdit('Adjust EQ band');
      drawEqResponse(getSelectedTrack());
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('dblclick', (ev) => {
      const track = getSelectedTrack();
      if (!track) return;
      const idx = hitBand(ev, track);
      if (idx < 0) return;
      beginEdit();
      track.eq.bands[idx].gain = 0;
      syncEqLegacy(track.eq);
      endEdit('Reset EQ band');
      updateEqInspector(track);
      syncLiveGraph();
    });
    canvas.addEventListener('wheel', (ev) => {
      const track = getSelectedTrack();
      if (!track) return;
      const idx = hitBand(ev, track);
      if (idx < 0) return;
      ev.preventDefault();
      beginEdit();
      const band = track.eq.bands[idx];
      band.q = Math.round(clamp(band.q + (ev.deltaY < 0 ? 0.2 : -0.2), 0.3, 8) * 10) / 10;
      endEdit('Adjust EQ width');
      updateEqInspector(track);
      syncLiveGraph();
    }, { passive: false });
  }

  function updateEqInspector(track) {
    const bands = track && track.eq && Array.isArray(track.eq.bands) ? track.eq.bands : null;
    eqBandRefs.forEach((refs, index) => {
      if (!refs || !refs.freq) return;
      const fallback = EQ_BAND_DEFAULTS[index];
      const band = bands && bands[index] ? bands[index] : { freq: fallback.freq, gain: 0, q: fallback.q };
      const gainLabel = formatDb(dbToGain(band.gain));
      const widthLabel = `Q ${band.q.toFixed(1)}`;
      refs.freq.value = String(eqFrequencyToSlider(band.freq));
      refs.freqInput.value = String(Math.round(band.freq));
      refs.freq.setAttribute('aria-valuetext', formatHz(band.freq));
      refs.gain.value = String(band.gain);
      refs.gainInput.value = String(Math.round(band.gain * 10) / 10);
      refs.gain.setAttribute('aria-valuetext', gainLabel);
      refs.q.value = String(band.q);
      refs.qInput.value = String(Math.round(band.q * 10) / 10);
      refs.q.setAttribute('aria-valuetext', widthLabel);
    });
    scheduleEqResponse(track);
  }

  function syncDynamicsButton(track) {
    if (!el.trackDynamicsBtn) return;
    const on = !!(track && track.comp && track.comp.enabled !== false);
    el.trackDynamicsBtn.classList.toggle('on', on);
    el.trackDynamicsBtn.setAttribute('aria-pressed', String(on));
    el.trackDynamicsBtn.textContent = on ? 'Dynamics on' : 'Dynamics off';
  }

  function syncClipFadeUI(clip) {
    const fadeRangeMax = Math.max(0.5, Math.min(MAX_FADE, clip.duration), clip.fadeIn, clip.fadeOut);
    el.clipFadeIn.max = String(fadeRangeMax);
    el.clipFadeOut.max = String(fadeRangeMax);
    el.clipFadeInInput.max = String(Math.max(CLIP_MIN, Math.min(MAX_FADE, clip.duration)));
    el.clipFadeOutInput.max = String(Math.max(CLIP_MIN, Math.min(MAX_FADE, clip.duration)));
    el.clipFadeIn.value = String(clip.fadeIn);
    el.clipFadeInVal.textContent = formatSeconds(clip.fadeIn);
    el.clipFadeInInput.value = String(Math.round(clip.fadeIn * 1000) / 1000);
    el.clipFadeOut.value = String(clip.fadeOut);
    el.clipFadeOutVal.textContent = formatSeconds(clip.fadeOut);
    el.clipFadeOutInput.value = String(Math.round(clip.fadeOut * 1000) / 1000);
  }

  function updateInspector() {
    const track = getSelectedTrack();
    const found = getSelectedClip();
    const clip = found ? found.clip : null;
    if (!track) {
      el.channelName.textContent = 'No track selected';
      el.channelColor.style.background = 'var(--dim)';
      el.channelColor.style.boxShadow = '0 0 0 3px rgba(104,119,136,.12)';
      el.channelEmpty.hidden = false;
      el.channelControls.hidden = true;
      el.channelMeterBar.style.width = '0%';
    } else {
      el.channelName.textContent = track.name;
      el.channelColor.style.background = track.color;
      el.channelColor.style.boxShadow = `0 0 0 3px color-mix(in srgb, ${track.color} 14%, transparent)`;
      el.channelEmpty.hidden = true;
      el.channelControls.hidden = false;
      el.trackVolume.value = String(track.gain);
      el.trackVolumeVal.textContent = formatDb(track.gain);
      el.trackPan.value = String(track.pan);
      el.trackPanVal.textContent = formatPan(track.pan);
      updateEqInspector(track);
      syncDynamicsButton(track);
      el.trackThreshold.value = String(track.comp.threshold);
      el.trackThresholdVal.textContent = `${Math.round(track.comp.threshold)} dB`;
      el.trackRatio.value = String(track.comp.ratio);
      el.trackRatioVal.textContent = `${track.comp.ratio.toFixed(1)} : 1`;
      el.trackAttack.value = String(track.comp.attack);
      el.trackAttackVal.textContent = formatMs(track.comp.attack);
      el.trackRelease.value = String(track.comp.release);
      el.trackReleaseVal.textContent = formatMs(track.comp.release);
      el.trackReverb.value = String(track.sends.reverb);
      el.trackReverbVal.textContent = formatPercent(track.sends.reverb);
      el.trackDelay.value = String(track.sends.delay);
      el.trackDelayVal.textContent = formatPercent(track.sends.delay);
      if (el.trackSidechainSource) {
        const sc = track.sidechain || { sourceTrackId: '', amount: 0, release: 0.18 };
        const opts = ['<option value="">Off (no trigger)</option>'];
        for (const t of project.tracks) {
          if (t.id === track.id) continue;
          opts.push(`<option value="${escapeHtml(t.id)}"${t.id === sc.sourceTrackId ? ' selected' : ''}>${escapeHtml(t.name)}</option>`);
        }
        el.trackSidechainSource.innerHTML = opts.join('');
        el.trackSidechainSource.value = sc.sourceTrackId || '';
        if (el.trackSidechainAmount) el.trackSidechainAmount.value = String(sc.amount || 0);
        if (el.trackSidechainAmountVal) el.trackSidechainAmountVal.textContent = formatPercent(sc.amount || 0);
        if (el.trackSidechainRelease) el.trackSidechainRelease.value = String(sc.release || 0.18);
        if (el.trackSidechainReleaseVal) el.trackSidechainReleaseVal.textContent = formatMs(sc.release || 0.18);
      }
      el.trackMuteBtn.classList.toggle('on', track.mute);
      el.trackMuteBtn.setAttribute('aria-pressed', String(track.mute));
      el.trackSoloBtn.classList.toggle('on', track.solo);
      el.trackSoloBtn.setAttribute('aria-pressed', String(track.solo));
      el.trackArmBtn.classList.toggle('on', ui.armedTrackId === track.id);
      el.trackArmBtn.setAttribute('aria-pressed', String(ui.armedTrackId === track.id));
      if (clip) {
        el.clipSummary.textContent = `${clip.name} · ${formatTime(clip.start, 1)} → ${formatTime(clip.start + clip.duration, 1)} · ${clip.duration.toFixed(2)} s`;
        el.clipControls.hidden = false;
        el.clipGain.value = String(clip.gain);
        el.clipGainVal.textContent = formatDb(clip.gain);
        syncClipFadeUI(clip);
      } else {
        el.clipSummary.textContent = 'No clip selected. Click a clip in the arrangement.';
        el.clipControls.hidden = true;
      }
    }
    updateMidiChannelSection(track || null, clip || null);

    const master = project.master;
    el.masterGain.value = String(master.gain);
    el.masterGainVal.textContent = formatDb(master.gain);
    el.masterLimiterBtn.classList.toggle('on', master.limiter);
    el.masterLimiterBtn.setAttribute('aria-pressed', String(master.limiter));
    el.masterLimiterBtn.textContent = master.limiter ? 'Limiter on' : 'Limiter off';
    if (el.masterBassMonoBtn) {
      el.masterBassMonoBtn.classList.toggle('on', !!master.bassMono);
      el.masterBassMonoBtn.setAttribute('aria-pressed', String(!!master.bassMono));
    }
    if (el.masterLimiterCeiling) {
      el.masterLimiterCeiling.value = String(master.limiterCeiling != null ? master.limiterCeiling : -1);
      if (el.masterLimiterCeilingVal) el.masterLimiterCeilingVal.textContent = `${(master.limiterCeiling != null ? master.limiterCeiling : -1).toFixed(1)} dB`;
    }
    if (el.masterWarmth) {
      el.masterWarmth.value = String(master.warmth || 0);
      if (el.masterWarmthVal) el.masterWarmthVal.textContent = formatPercent(master.warmth || 0);
    }
    if (el.masterStereoWidth) {
      el.masterStereoWidth.value = String(master.stereoWidth != null ? master.stereoWidth : 1);
      if (el.masterStereoWidthVal) el.masterStereoWidthVal.textContent = formatPercent(master.stereoWidth != null ? master.stereoWidth : 1);
    }
    if (el.masterReverbPreset) el.masterReverbPreset.value = master.reverbPreset || 'hall';
    el.masterReverb.value = String(master.reverbDecay);
    el.masterReverbVal.textContent = `${master.reverbDecay.toFixed(1)} s`;
    if (el.masterReverbPreDelay) {
      el.masterReverbPreDelay.value = String(master.reverbPreDelay != null ? master.reverbPreDelay : 0.015);
      if (el.masterReverbPreDelayVal) el.masterReverbPreDelayVal.textContent = formatMs(master.reverbPreDelay != null ? master.reverbPreDelay : 0.015);
    }
    if (el.masterReverbDamp) {
      el.masterReverbDamp.value = String(master.reverbDamp != null ? master.reverbDamp : 6500);
      if (el.masterReverbDampVal) el.masterReverbDampVal.textContent = formatHz(master.reverbDamp != null ? master.reverbDamp : 6500);
    }
    if (el.masterDelayDivision) el.masterDelayDivision.value = master.delayDivision || '1/8D';
    if (el.masterDelayPingPongBtn) {
      el.masterDelayPingPongBtn.classList.toggle('on', !!master.delayPingPong);
      el.masterDelayPingPongBtn.setAttribute('aria-pressed', String(!!master.delayPingPong));
    }
    el.masterDelayFeedback.value = String(master.delayFeedback);
    el.masterDelayFeedbackVal.textContent = formatPercent(master.delayFeedback);
    const bar = barSec();
    const startBar = Math.max(1, Math.round(project.loop.start / bar) + 1);
    const endBar = Math.max(startBar, Math.round(project.loop.end / bar));
    setIfNotFocused(el.loopStartBar, String(startBar));
    setIfNotFocused(el.loopEndBar, String(endBar));
    if (el.loopStartBarVal) el.loopStartBarVal.textContent = String(startBar);
    if (el.loopEndBarVal) el.loopEndBarVal.textContent = String(endBar);
    const totalClips = project.tracks.reduce((sum, t) => sum + t.clips.length, 0);
    el.masterTracksStat.textContent = String(project.tracks.length);
    el.masterClipsStat.textContent = String(totalClips);
    updateGroupInspectorUI();
    updateAutomationInspectorUI();
  }

  function readInspectorPreference() {
    try {
      return window.localStorage.getItem(INSPECTOR_PREF_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  function applyInspectorState(collapsed, options = {}) {
    ui.inspectorCollapsed = !!collapsed;
    if (el.appBody) el.appBody.classList.toggle('inspector-collapsed', ui.inspectorCollapsed);
    if (el.inspectorToggle) {
      el.inspectorToggle.setAttribute('aria-expanded', String(!ui.inspectorCollapsed));
      el.inspectorToggle.setAttribute('aria-label', ui.inspectorCollapsed ? 'Show side panel' : 'Hide side panel');
      el.inspectorToggle.title = ui.inspectorCollapsed ? 'Show side panel' : 'Hide side panel';
    }
    if (options.persist !== false) {
      try { window.localStorage.setItem(INSPECTOR_PREF_KEY, ui.inspectorCollapsed ? '1' : '0'); } catch (error) { /* private mode */ }
    }
    if (options.render !== false && bootComplete) {
      scheduleOverviewRender();
      window.setTimeout(scheduleOverviewRender, 280);
    }
  }

  function showInspectorPanel() {
    if (ui.inspectorCollapsed) applyInspectorState(false);
  }

  function updateTabUI() {
    const activePanel = ['channel', 'master', 'sounds', 'clips', 'bpm', 'modules'].includes(ui.panel) ? ui.panel : 'channel';
    ui.panel = activePanel;
    if (activePanel !== 'clips') stopVaultPreview();
    const tabs = { channel: el.channelTab, master: el.masterTab, sounds: el.soundsTab, clips: el.clipsTab, bpm: el.bpmTab, modules: el.modulesTab };
    const panels = { channel: el.channelPanel, master: el.masterPanel, sounds: el.soundsPanel, clips: el.clipsPanel, bpm: el.bpmPanel, modules: el.modulesPanel };
    for (const key of Object.keys(tabs)) {
      const active = key === activePanel;
      if (tabs[key]) {
        tabs[key].classList.toggle('active', active);
        tabs[key].setAttribute('aria-selected', String(active));
      }
      if (panels[key]) panels[key].hidden = !active;
    }
  }

  function updatePlayButtonUI() {
    if (!el.playBtn) return;
    const playing = audio.transport.playing;
    el.playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    el.playBtn.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-${playing ? 'pause' : 'play'}"></use></svg><span class="tp-label">${playing ? 'Pause' : 'Play'}</span>`;
  }

  function updateRecordButtonUI() {
    if (!el.recordBtn) return;
    const active = !!recording;
    el.recordBtn.classList.toggle('active', active);
    el.recordBtn.setAttribute('aria-label', active ? 'Stop recording' : 'Record');
    el.recordBtn.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-${active ? 'square' : 'circle'}"></use></svg><span class="tp-label">${active ? 'Stop' : 'Record'}</span>`;
  }

  function updateTransportUI() {
    if (el.loopToggle) {
      el.loopToggle.setAttribute('aria-pressed', String(project.loop.enabled));
      el.loopToggle.classList.toggle('active', project.loop.enabled);
    }
    if (el.metroToggle) {
      el.metroToggle.setAttribute('aria-pressed', String(project.metronome));
      el.metroToggle.classList.toggle('active', project.metronome);
    }
    updatePlayButtonUI();
    updateRecordButtonUI();
  }

  function updateReadout(position) {
    if (!el.barBeat) return;
    const pos = Math.max(0, num(position, 0));
    const bar = barSec();
    const beat = beatSec();
    const barIndex = Math.floor(pos / bar) + 1;
    const beatIndex = Math.min(project.beatsPerBar, Math.floor((pos % bar) / beat) + 1);
    const barText = `${String(barIndex).padStart(3, '0')} | ${String(beatIndex).padStart(2, '0')}`;
    const nowText = formatTime(pos, 1);
    const totalText = formatTime(projectEnd(), 1);
    const tempoText = `${formatBpmValue(project.bpm)} BPM · ${project.beatsPerBar}/4`;
    if (barText !== lastBarText) {
      el.barBeat.textContent = barText;
      lastBarText = barText;
    }
    if (nowText !== lastTimeText) {
      el.timeNow.textContent = nowText;
      lastTimeText = nowText;
    }
    if (totalText !== lastTotalText) {
      el.timeTotal.textContent = totalText;
      lastTotalText = totalText;
    }
    if (tempoText !== lastTempoText) {
      el.tempoReadout.textContent = tempoText;
      lastTempoText = tempoText;
    }
  }

  function updatePlayheadUI(position) {
    const pos = Math.max(0, num(position, 0));
    const width = Math.max(timelineDuration(), 0.1);
    const x = clamp(pos, 0, width) * ui.zoom;
    if (el.playhead) el.playhead.style.left = `calc(var(--head-w) + ${x}px)`;
    if (el.rulerPlayhead) el.rulerPlayhead.style.left = `${x}px`;
  }

  function updateEmptyState() {
    if (!el.emptyBanner) return;
    const trackCount = project.tracks.length;
    const clipCount = project.tracks.reduce((sum, t) => sum + t.clips.length, 0);
    const hasClips = clipCount > 0;
    el.emptyBanner.hidden = hasClips;
    if (el.arrangerEmpty) el.arrangerEmpty.hidden = hasClips || trackCount === 0;
    el.sessionStats.textContent = `${trackCount} track${trackCount === 1 ? '' : 's'} · ${clipCount} clip${clipCount === 1 ? '' : 's'} · ${formatTime(projectEnd(), 1)}`;
  }

  function readMeter(analyser) {
    if (!analyser) return 0;
    try {
      analyser.getFloatTimeDomainData(meterData);
    } catch (error) {
      return 0;
    }
    let sum = 0;
    for (let i = 0; i < meterData.length; i += 1) sum += meterData[i] * meterData[i];
    const rms = Math.sqrt(sum / meterData.length);
    const db = 20 * Math.log10(rms + 1e-9);
    return clamp((db + 60) / 60, 0, 1);
  }

  function updateMeters() {
    if (!audio.graph) {
      if (el.masterMeterMini) el.masterMeterMini.style.width = '0%';
      if (el.masterMeterBar) el.masterMeterBar.style.width = '0%';
      if (el.channelMeterBar) el.channelMeterBar.style.width = '0%';
      if (el.masterGrBar) el.masterGrBar.style.width = '0%';
      if (el.masterGrVal) el.masterGrVal.textContent = '0.0 dB';
      if (el.masterLufsVal) el.masterLufsVal.textContent = '— LUFS';
      if (el.trackSidechainMeter) el.trackSidechainMeter.style.width = '0%';
      return;
    }
    const active = audio.transport.playing || recording;
    const masterLevel = active ? readMeter(audio.graph.master.analyser) : 0;
    if (el.masterMeterMini) el.masterMeterMini.style.width = `${Math.round(masterLevel * 100)}%`;
    if (el.masterMeterBar) el.masterMeterBar.style.width = `${Math.round(masterLevel * 100)}%`;
    if (el.masterGrBar && el.masterGrVal) {
      const red = active && audio.graph.master.limiter && project.master.limiter ? Math.abs(audio.graph.master.limiter.reduction || 0) : 0;
      el.masterGrBar.style.width = `${Math.round(clamp(red / 12, 0, 1) * 100)}%`;
      el.masterGrVal.textContent = `${red > 0.05 ? '-' : ''}${red.toFixed(1)} dB`;
    }
    if (el.masterLufsVal) {
      if (active && audio.graph.master.analyser) {
        try {
          audio.graph.master.analyser.getFloatTimeDomainData(lufsBuf);
          let sum = 0;
          for (let i = 0; i < lufsBuf.length; i += 1) sum += lufsBuf[i] * lufsBuf[i];
          const instant = -0.691 + 10 * Math.log10(sum / lufsBuf.length + 1e-10);
          masterLufsSmooth += (instant - masterLufsSmooth) * 0.14;
          el.masterLufsVal.textContent = masterLufsSmooth > -65 ? `${masterLufsSmooth.toFixed(1)} LUFS` : '— LUFS';
        } catch (e) { /* safe fallback */ }
      } else {
        el.masterLufsVal.textContent = '— LUFS';
      }
    }
    const track = getSelectedTrack();
    const chain = track && audio.graph.tracks.get(track.id);
    const channelLevel = active ? (chain ? readMeter(chain.analyser) : 0) : 0;
    if (el.channelMeterBar) el.channelMeterBar.style.width = `${Math.round(channelLevel * 100)}%`;
    if (el.trackSidechainMeter) {
      const scGain = active && chain && chain.sidechainGain ? chain.sidechainGain.gain.value : 1;
      el.trackSidechainMeter.style.width = `${Math.round(clamp(1 - scGain, 0, 1) * 100)}%`;
    }
    if (mixerOpen && el.mixerStrips) {
      const updateStrip = (key, analyser) => {
        const bar = el.mixerStrips.querySelector(`[data-mixer-meter="${key}"]`);
        const led = el.mixerStrips.querySelector(`[data-mixer-clip="${key}"]`);
        const lvl = active ? readMeter(analyser) : 0;
        const prev = mixerPeakHold.get(key) || 0;
        const hold = Math.max(lvl, prev * 0.94);
        mixerPeakHold.set(key, hold);
        if (lvl > 0.985) mixerClipped.add(key);
        if (bar) bar.style.height = `${Math.round(lvl * 100)}%`;
        if (led) led.classList.toggle('clipped', mixerClipped.has(key));
      };
      for (const t of project.tracks) {
        const n = audio.graph.tracks.get(t.id);
        updateStrip(`t:${t.id}`, n ? n.analyser : null);
      }
      for (const g of project.groups || []) {
        const n = audio.graph.groups.get(g.id);
        updateStrip(`g:${g.id}`, n ? n.analyser : null);
      }
      updateStrip('master', audio.graph.master.analyser);
    }
  }

  function toggleMixerDrawer(forceState) {
    if (!el.mixerDrawer) return;
    mixerOpen = typeof forceState === 'boolean' ? forceState : !mixerOpen;
    el.mixerDrawer.hidden = !mixerOpen;
    if (el.mixerBtn) {
      el.mixerBtn.classList.toggle('active', mixerOpen);
      el.mixerBtn.setAttribute('aria-expanded', String(mixerOpen));
    }
    if (mixerOpen) renderMixerConsole();
  }

  function renderMixerConsole() {
    if (!mixerOpen || !el.mixerStrips) return;
    const html = [];
    for (const t of project.tracks) {
      const hasEq = t.eq && Array.isArray(t.eq.bands) && t.eq.bands.some((b) => Math.abs(b.gain) > 0.05);
      const hasSc = t.sidechain && t.sidechain.sourceTrackId && t.sidechain.amount > 0.005;
      const sel = t.id === ui.selectedTrackId ? ' selected' : '';
      html.push(`
        <div class="mx-strip${sel}" data-mx-kind="track" data-mx-id="${escapeHtml(t.id)}" style="--tc:${escapeHtml(t.color)}">
          <div class="mx-strip-bar"></div>
          <div class="mx-strip-name" data-mx-select="${escapeHtml(t.id)}" title="${escapeHtml(t.name)}">${escapeHtml(t.name)}</div>
          <div class="mx-badges">${hasEq ? '<span class="mx-badge">EQ</span>' : ''}${hasSc ? '<span class="mx-badge sc">SC</span>' : ''}${t.comp && t.comp.enabled ? '<span class="mx-badge">CMP</span>' : ''}</div>
          <div class="mx-send-row"><span>RV</span><input type="range" min="0" max="1" step="0.01" value="${t.sends.reverb}" data-mx-param="reverb" aria-label="${escapeHtml(t.name)} reverb send"></div>
          <div class="mx-send-row"><span>DL</span><input type="range" min="0" max="1" step="0.01" value="${t.sends.delay}" data-mx-param="delay" aria-label="${escapeHtml(t.name)} delay send"></div>
          <div class="mx-pan-row"><span>P</span><input type="range" min="-1" max="1" step="0.01" value="${t.pan}" data-mx-param="pan" aria-label="${escapeHtml(t.name)} pan"></div>
          <div class="mx-fader-area">
            <div class="mx-fader-wrap"><input class="mx-fader" type="range" min="0" max="1.2" step="0.01" value="${t.gain}" data-mx-param="gain" aria-label="${escapeHtml(t.name)} fader"></div>
            <div class="mx-meter-col">
              <div class="mx-clip-led${mixerClipped.has(`t:${t.id}`) ? ' clipped' : ''}" data-mixer-clip="t:${escapeHtml(t.id)}" title="Click to clear clip LED"></div>
              <div class="mx-meter"><b data-mixer-meter="t:${escapeHtml(t.id)}"></b></div>
            </div>
          </div>
          <div class="mx-db" data-mx-db="t:${escapeHtml(t.id)}">${escapeHtml(formatDb(t.gain))}</div>
          <div class="mx-btns">
            <button type="button" class="mute${t.mute ? ' on' : ''}" data-mx-btn="mute">M</button>
            <button type="button" class="solo${t.solo ? ' on' : ''}" data-mx-btn="solo">S</button>
            <button type="button" class="arm${ui.armedTrackId === t.id ? ' on' : ''}" data-mx-btn="arm">R</button>
          </div>
        </div>`);
    }
    for (const g of project.groups || []) {
      html.push(`
        <div class="mx-strip group-strip" data-mx-kind="group" data-mx-id="${escapeHtml(g.id)}" style="--tc:${escapeHtml(g.color)}">
          <div class="mx-strip-bar"></div>
          <div class="mx-strip-name" title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</div>
          <div class="mx-badges"><span class="mx-badge">BUS</span></div>
          <div class="mx-send-row"><span>RV</span><input type="range" min="0" max="1" step="0.01" value="${g.sends.reverb}" data-mx-param="reverb"></div>
          <div class="mx-send-row"><span>DL</span><input type="range" min="0" max="1" step="0.01" value="${g.sends.delay}" data-mx-param="delay"></div>
          <div class="mx-pan-row"><span>P</span><input type="range" min="-1" max="1" step="0.01" value="${g.pan}" data-mx-param="pan"></div>
          <div class="mx-fader-area">
            <div class="mx-fader-wrap"><input class="mx-fader" type="range" min="0" max="1.2" step="0.01" value="${g.gain}" data-mx-param="gain"></div>
            <div class="mx-meter-col">
              <div class="mx-clip-led${mixerClipped.has(`g:${g.id}`) ? ' clipped' : ''}" data-mixer-clip="g:${escapeHtml(g.id)}"></div>
              <div class="mx-meter"><b data-mixer-meter="g:${escapeHtml(g.id)}"></b></div>
            </div>
          </div>
          <div class="mx-db" data-mx-db="g:${escapeHtml(g.id)}">${escapeHtml(formatDb(g.gain))}</div>
          <div class="mx-btns">
            <button type="button" class="mute${g.mute ? ' on' : ''}" data-mx-btn="mute">M</button>
            <button type="button" class="solo${g.solo ? ' on' : ''}" data-mx-btn="solo">S</button>
          </div>
        </div>`);
    }
    html.push(`
      <div class="mx-strip master-strip" data-mx-kind="master" data-mx-id="master">
        <div class="mx-strip-bar"></div>
        <div class="mx-strip-name">MASTER</div>
        <div class="mx-badges">${project.master.limiter ? '<span class="mx-badge sc">LIM</span>' : ''}${(project.master.warmth || 0) > 0.02 ? '<span class="mx-badge">SAT</span>' : ''}</div>
        <div class="mx-fader-area">
          <div class="mx-fader-wrap"><input class="mx-fader" type="range" min="0" max="1.2" step="0.01" value="${project.master.gain}" data-mx-param="gain" aria-label="Master fader"></div>
          <div class="mx-meter-col">
            <div class="mx-clip-led${mixerClipped.has('master') ? ' clipped' : ''}" data-mixer-clip="master" title="Click to clear clip LED"></div>
            <div class="mx-meter"><b data-mixer-meter="master"></b></div>
          </div>
        </div>
        <div class="mx-db" data-mx-db="master">${escapeHtml(formatDb(project.master.gain))}</div>
      </div>`);
    el.mixerStrips.innerHTML = html.join('');
  }

  function bindMixerConsoleEvents() {
    if (!el.mixerStrips) return;
    el.mixerStrips.addEventListener('click', (ev) => {
      const clipLed = ev.target.closest('[data-mixer-clip]');
      if (clipLed) {
        mixerClipped.delete(clipLed.dataset.mixerClip);
        clipLed.classList.remove('clipped');
        return;
      }
      const selName = ev.target.closest('[data-mx-select]');
      if (selName) {
        selectTrack(selName.dataset.mxSelect);
        renderMixerConsole();
        return;
      }
      const btn = ev.target.closest('button[data-mx-btn]');
      if (!btn) return;
      const strip = btn.closest('.mx-strip');
      if (!strip) return;
      const kind = strip.dataset.mxKind;
      const id = strip.dataset.mxId;
      const action = btn.dataset.mxBtn;
      if (kind === 'track') {
        const t = getTrack(id);
        if (!t) return;
        if (action === 'arm') {
          ui.armedTrackId = ui.armedTrackId === t.id ? null : t.id;
        } else {
          beginEdit();
          t[action] = !t[action];
          endEdit(action === 'mute' ? 'Mute track' : 'Solo track');
        }
        syncLiveGraph();
        syncAllTrackRows();
        updateInspector();
        renderMixerConsole();
      } else if (kind === 'group') {
        const g = getGroup(id);
        if (!g) return;
        beginEdit();
        g[action] = !g[action];
        endEdit(action === 'mute' ? 'Mute group' : 'Solo group');
        syncLiveGraph();
        renderMixerConsole();
      }
    });
    el.mixerStrips.addEventListener('input', (ev) => {
      const input = ev.target.closest('input[data-mx-param]');
      if (!input) return;
      const strip = input.closest('.mx-strip');
      if (!strip) return;
      const kind = strip.dataset.mxKind;
      const id = strip.dataset.mxId;
      const param = input.dataset.mxParam;
      const val = parseFloat(input.value);
      if (!Number.isFinite(val)) return;
      beginEdit();
      if (kind === 'track') {
        const t = getTrack(id);
        if (!t) return;
        if (param === 'gain') t.gain = clamp(val, 0, 1.2);
        else if (param === 'pan') t.pan = clamp(val, -1, 1);
        else if (param === 'reverb') t.sends.reverb = clamp(val, 0, 1);
        else if (param === 'delay') t.sends.delay = clamp(val, 0, 1);
        const dbEl = strip.querySelector(`[data-mx-db="t:${id}"]`);
        if (dbEl && param === 'gain') dbEl.textContent = formatDb(t.gain);
        updateTrackRowState(t);
        if (ui.selectedTrackId === t.id) updateInspector();
      } else if (kind === 'group') {
        const g = getGroup(id);
        if (!g) return;
        if (param === 'gain') g.gain = clamp(val, 0, 1.2);
        else if (param === 'pan') g.pan = clamp(val, -1, 1);
        else if (param === 'reverb') g.sends.reverb = clamp(val, 0, 1);
        else if (param === 'delay') g.sends.delay = clamp(val, 0, 1);
        const dbEl = strip.querySelector(`[data-mx-db="g:${id}"]`);
        if (dbEl && param === 'gain') dbEl.textContent = formatDb(g.gain);
      } else if (kind === 'master' && param === 'gain') {
        project.master.gain = clamp(val, 0, 1.2);
        const dbEl = strip.querySelector('[data-mx-db="master"]');
        if (dbEl) dbEl.textContent = formatDb(project.master.gain);
        if (el.masterGain) {
          el.masterGain.value = String(project.master.gain);
          el.masterGainVal.textContent = formatDb(project.master.gain);
        }
      }
      syncLiveGraph();
    });
    el.mixerStrips.addEventListener('change', (ev) => {
      if (ev.target.closest('input[data-mx-param]')) endEdit('Mixer adjustment');
    });
    el.mixerStrips.addEventListener('dblclick', (ev) => {
      const input = ev.target.closest('input[data-mx-param]');
      if (!input) return;
      const p = input.dataset.mxParam;
      input.value = p === 'gain' ? '0.8' : '0';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  function renderAll(options = {}) {
    ensureSelection();
    const scrollLeft = el.arranger ? el.arranger.scrollLeft : 0;
    const scrollTop = el.arranger ? el.arranger.scrollTop : 0;
    updateTimelineGeometry();
    renderRuler();
    renderSections();
    renderTracks();
    updateStaticControls();
    updateProjectName();
    updateSelectionUI();
    updateInspector();
    renderBpmPanel();
    renderModulesPanel();
    if (mixerOpen) renderMixerConsole();
    if (ui.panel === 'clips') renderVaultPanel();
    updateTabUI();
    updateTransportUI();
    updateReadout(ui.position);
    updatePlayheadUI(ui.position);
    updateEmptyState();
    updateActionStates();
    updateHistoryButtons();
    if (el.arranger) {
      if (options.resetScroll) {
        el.arranger.scrollLeft = 0;
        el.arranger.scrollTop = 0;
      } else {
        el.arranger.scrollLeft = scrollLeft;
        el.arranger.scrollTop = scrollTop;
      }
    }
    renderOverview();
  }

  function selectTrack(trackId, options = {}) {
    if (!getTrack(trackId)) return;
    if (options.clearClip !== false && ui.selectedTrackId !== trackId) {
      const found = findClipById(ui.selectedClipId);
      if (!found || found.track.id !== trackId) {
        ui.selectedClipId = null;
        if (ui.selectedClipIds) ui.selectedClipIds.clear();
      }
    }
    ui.selectedTrackId = trackId;
    updateSelectionUI();
    updateInspector();
    if (ui.panel === 'bpm') renderBpmPanel();
  }

  function selectClip(trackId, clipId) {
    if (!getTrack(trackId)) return;
    const found = findClipById(clipId);
    if (!found || found.track.id !== trackId) return;
    ui.selectedTrackId = trackId;
    ui.selectedClipId = clipId;
    if (!ui.selectedClipIds) ui.selectedClipIds = new Set();
    ui.selectedClipIds.clear();
    ui.selectedClipIds.add(clipId);
    updateSelectionUI();
    updateInspector();
  }

  // ------------------------------------------------------------
  // Clip gestures (Soundtrap-style live edge trim, loop-extend, fade, gain, slip, multi-move)
  // ------------------------------------------------------------
  function beginClipDrag(event, track, clip, node, mode) {
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const orig = {
      start: clip.start,
      offset: clip.offset,
      duration: clip.duration,
      loopSpan: clip.loopSpan || 0,
      fadeIn: clip.fadeIn || 0,
      fadeOut: clip.fadeOut || 0,
      gain: clip.gain || 1
    };
    const rec = getBufferRecord(clip.bufferId);
    const maxDuration = rec ? rec.duration : (clip.offset + clip.duration);
    const canvas = node.querySelector('canvas');
    const wasPlaying = audio.transport.playing;
    let moved = false;
    let dropTargetTrackId = track.id;
    let waveRaf = 0;

    // Multi-clip group move snapshots.
    const multiPeers = [];
    if (mode === 'move' && ui.selectedClipIds && ui.selectedClipIds.size > 1 && ui.selectedClipIds.has(clip.id)) {
      for (const peerId of ui.selectedClipIds) {
        if (peerId === clip.id) continue;
        const found = findClipById(peerId);
        if (!found) continue;
        const peerEl = el.tracks ? el.tracks.querySelector(`.clip[data-clip-id="${peerId}"]`) : null;
        multiPeers.push({ clip: found.clip, start0: found.clip.start, el: peerEl });
      }
    }

    beginEdit();
    node.classList.add('dragging');
    try { node.setPointerCapture(event.pointerId); } catch (error) { /* not fatal */ }
    document.body.style.cursor = mode === 'move' ? 'grabbing' : (mode === 'gain' ? 'ns-resize' : 'ew-resize');

    const scheduleWaveRedraw = () => {
      if (waveRaf || !rec || !canvas) return;
      waveRaf = window.requestAnimationFrame(() => {
        waveRaf = 0;
        drawClipWave(canvas, clip, rec);
        updateClipOverlays(node, clip);
      });
    };

    const apply = () => {
      node.style.left = `${clip.start * ui.zoom}px`;
      node.style.width = `${Math.max(12, clip.duration * ui.zoom)}px`;
      updateClipOverlays(node, clip);
      if (mode !== 'move') scheduleWaveRedraw();
    };

    const updateDropTarget = (moveEvent) => {
      if (mode !== 'move' || multiPeers.length) return;
      const under = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
      const lane = under && under.closest ? under.closest('.lane') : null;
      const nextId = lane && lane.dataset.trackId ? lane.dataset.trackId : null;
      if (nextId === dropTargetTrackId) return;
      for (const oldLane of document.querySelectorAll('.lane.drop-target')) oldLane.classList.remove('drop-target');
      dropTargetTrackId = nextId;
      if (lane && nextId && nextId !== track.id) lane.classList.add('drop-target');
    };

    const onMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      moved = true;
      const delta = dx / ui.zoom;
      const bypassSnap = moveEvent.altKey || moveEvent.shiftKey;
      const maybeSnap = (t) => (bypassSnap ? t : snapValue(t));
      let tip = '';

      if (mode === 'move') {
        const nextStart = Math.max(0, maybeSnap(orig.start + delta));
        const shift = nextStart - orig.start;
        clip.start = nextStart;
        for (const peer of multiPeers) {
          peer.clip.start = Math.max(0, peer.start0 + shift);
          if (peer.el) peer.el.style.left = `${peer.clip.start * ui.zoom}px`;
        }
        tip = multiPeers.length
          ? `Move ${multiPeers.length + 1} clips · ${formatTime(clip.start, 2)}`
          : `${formatTime(clip.start, 2)} → ${formatTime(clip.start + clip.duration, 2)}`;
      } else if (mode === 'trim-left') {
        let nextStart = maybeSnap(orig.start + delta);
        nextStart = Math.min(nextStart, orig.start + orig.duration - CLIP_MIN);
        nextStart = Math.max(nextStart, 0);
        const minLeft = orig.start - orig.offset;
        if (nextStart < minLeft) nextStart = minLeft;
        clip.start = nextStart;
        clip.offset = orig.offset + (nextStart - orig.start);
        clip.duration = Math.max(CLIP_MIN, orig.duration - (nextStart - orig.start));
        clip.fadeIn = Math.min(clip.fadeIn, clip.duration);
        clip.fadeOut = Math.min(clip.fadeOut, clip.duration);
        tip = `Trim L · in ${clip.offset.toFixed(2)}s · len ${clip.duration.toFixed(2)}s`;
      } else if (mode === 'trim-right') {
        let end = maybeSnap(orig.start + orig.duration + delta);
        end = Math.max(orig.start + CLIP_MIN, end);
        if ((moveEvent.ctrlKey || moveEvent.metaKey) && moveEvent.altKey && clip.kind !== 'midi') {
          const ratio = clamp((end - orig.start) / Math.max(CLIP_MIN, orig.duration), 0.5, 2.0);
          clip.duration = orig.duration * ratio;
          clip._pendingStretchRatio = ratio;
          tip = `Stretch ×${ratio.toFixed(2)} · ${clip.duration.toFixed(2)}s`;
        } else {
          delete clip._pendingStretchRatio;
          const maxEnd = orig.loopSpan > CLIP_MIN
            ? orig.start + 1e7
            : orig.start + Math.max(CLIP_MIN, maxDuration - orig.offset);
          end = Math.min(end, maxEnd);
          clip.duration = Math.max(CLIP_MIN, end - orig.start);
          clip.fadeIn = Math.min(clip.fadeIn, clip.duration);
          clip.fadeOut = Math.min(clip.fadeOut, clip.duration);
          tip = `Trim R · len ${clip.duration.toFixed(2)}s`;
        }
      } else if (mode === 'loop-right') {
        const baseSpan = orig.loopSpan > CLIP_MIN
          ? orig.loopSpan
          : Math.max(CLIP_MIN, Math.min(orig.duration, maxDuration - orig.offset));
        let end = maybeSnap(orig.start + orig.duration + delta);
        end = Math.max(orig.start + CLIP_MIN, end);
        clip.duration = Math.max(CLIP_MIN, end - orig.start);
        clip.loopSpan = clip.duration > baseSpan + 0.005 ? baseSpan : 0;
        const loops = clip.duration / Math.max(baseSpan, CLIP_MIN);
        tip = clip.loopSpan > 0
          ? `Loop ×${loops.toFixed(2)} · ${clip.duration.toFixed(2)}s`
          : `Unlooped · ${clip.duration.toFixed(2)}s`;
      } else if (mode === 'fade-in') {
        const nextFade = clamp(orig.fadeIn + delta, 0, Math.min(MAX_FADE, clip.duration));
        clip.fadeIn = nextFade;
        tip = `Fade in · ${formatSeconds(nextFade)}`;
        if (el.clipFadeIn) syncClipFadeUI(clip);
      } else if (mode === 'fade-out') {
        const nextFade = clamp(orig.fadeOut - delta, 0, Math.min(MAX_FADE, clip.duration));
        clip.fadeOut = nextFade;
        tip = `Fade out · ${formatSeconds(nextFade)}`;
        if (el.clipFadeOut) syncClipFadeUI(clip);
      } else if (mode === 'gain') {
        const nextGain = clamp(orig.gain - dy / 70, 0, 1.5);
        clip.gain = nextGain;
        tip = `Clip gain · ${formatDb(nextGain)}`;
        if (el.clipGain) {
          el.clipGain.value = String(nextGain);
          el.clipGainVal.textContent = formatDb(nextGain);
        }
      } else if (mode === 'slip') {
        const maxOffset = Math.max(0, maxDuration - Math.min(clip.duration, maxDuration));
        clip.offset = clamp(orig.offset - delta, 0, maxOffset);
        tip = `Slip · offset ${clip.offset.toFixed(2)}s`;
      }
      apply();
      updateDropTarget(moveEvent);
      showClipDragTip(moveEvent.clientX, moveEvent.clientY, tip);
      el.clipSummary.textContent = `${clip.name} · ${formatTime(clip.start, 1)} → ${formatTime(clip.start + clip.duration, 1)} · ${clip.duration.toFixed(2)} s`;
    };

    const cleanup = () => {
      if (waveRaf) {
        window.cancelAnimationFrame(waveRaf);
        waveRaf = 0;
      }
      hideClipDragTip();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      for (const oldLane of document.querySelectorAll('.lane.drop-target')) oldLane.classList.remove('drop-target');
      node.classList.remove('dragging');
      document.body.style.cursor = '';
    };

    const finish = () => {
      const labelMap = {
        move: multiPeers.length ? 'Move clips' : 'Move clip',
        'trim-left': 'Trim clip left',
        'trim-right': 'Trim clip right',
        'loop-right': 'Loop extend clip',
        'fade-in': 'Adjust fade in',
        'fade-out': 'Adjust fade out',
        gain: 'Adjust clip gain',
        slip: 'Slip clip audio'
      };
      const label = labelMap[mode] || 'Edit clip';
      if (!moved) {
        cleanup();
        endEdit(label);
        return;
      }
      if (mode === 'move' && !multiPeers.length && dropTargetTrackId && dropTargetTrackId !== track.id) {
        const targetTrack = getTrack(dropTargetTrackId);
        if (targetTrack && (clip.kind !== 'midi' || targetTrack.kind === 'midi')) {
          const index = track.clips.findIndex((c) => c.id === clip.id);
          if (index >= 0) track.clips.splice(index, 1);
          targetTrack.clips.push(clip);
          ui.selectedTrackId = targetTrack.id;
          ui.selectedClipId = clip.id;
          if (clip.kind === 'midi') {
            midiRenderState.delete(clip.id);
            queueMidiRender(clip.id);
          }
        }
      }
      if (clip._pendingStretchRatio && Math.abs(clip._pendingStretchRatio - 1) > 0.02) {
        const stretchR = clip._pendingStretchRatio;
        delete clip._pendingStretchRatio;
        clip.duration = orig.duration;
        endEdit(label);
        cleanup();
        renderAll();
        stretchSelectedClip(stretchR, 0, clip.id);
        return;
      }
      endEdit(label);
      cleanup();
      if (wasPlaying) {
        const pos = currentPosition();
        stopTransportAt(pos);
        renderAll();
        play({ startPos: pos });
      } else {
        renderAll();
      }
    };

    const onUp = () => finish();
    const onCancel = () => {
      cleanup();
      clip.start = orig.start;
      clip.offset = orig.offset;
      clip.duration = orig.duration;
      clip.loopSpan = orig.loopSpan;
      clip.fadeIn = orig.fadeIn;
      clip.fadeOut = orig.fadeOut;
      clip.gain = orig.gain;
      for (const peer of multiPeers) peer.clip.start = peer.start0;
      endEdit('Clip gesture');
      renderAll();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  // ------------------------------------------------------------
  // Structural mutation helpers
  // ------------------------------------------------------------
  function structuralChange(label, fn, options = {}) {
    if (recording) {
      showToast('Stop recording before changing the session.');
      return false;
    }
    stopLoopPreview();
    stopVaultPreview();
    flushPendingEdit();
    const wasPlaying = audio.transport.playing;
    const pos = currentPosition();
    if (wasPlaying) stopTransportAt(pos);
    beginEdit();
    fn();
    ensureSelection();
    endEdit(label);
    if (options.rebuild) rebuildLiveGraph();
    else syncLiveGraph();
    renderAll();
    if (wasPlaying) play({ startPos: pos });
    return true;
  }

  function cleanAllTracks() {
    if (recording) {
      showToast('Stop recording before cleaning track processing.');
      return;
    }
    if (!project.tracks.length) {
      showToast('There are no tracks to clean.');
      return;
    }
    const ok = structuralChange('Clean all tracks', () => {
      for (const track of project.tracks) resetTrackProcessing(track);
      for (const group of project.groups || []) {
        group.sends = { reverb: 0, delay: 0 };
      }
    }, { rebuild: true });
    if (ok) showToast('All tracks cleaned: Dynamics off, sends 0%, EQ flat. Undo restores.', 'ok', 4200);
  }

  function addEmptyTrack() {
    if (recording) {
      showToast('Stop recording before adding a track.');
      return;
    }
    structuralChange('Add track', () => {
      const track = makeTrack(trackNameUnique('Audio'), nextColorIndex());
      project.tracks.push(track);
      project.modules.tracks[track.id] = true;
      ui.selectedTrackId = track.id;
      ui.selectedClipId = null;
    }, { rebuild: true });
    showToast('Track added.', 'ok', 1800);
  }

  function createGroupForSelectedTrack() {
    const track = getSelectedTrack();
    if (!track) return;
    if (recording) {
      showToast('Stop recording before creating a mix group.');
      return;
    }
    structuralChange('Create mix group', () => {
      const group = {
        id: newId('grp'),
        name: groupNameUnique(),
        color: TRACK_COLORS[(project.groups || []).length % TRACK_COLORS.length],
        gain: 1,
        pan: 0,
        mute: false,
        solo: false,
        sends: { reverb: 0, delay: 0 }
      };
      project.groups = project.groups || [];
      project.groups.push(group);
      track.groupId = group.id;
      ui.selectedGroupId = group.id;
    }, { rebuild: true });
    showToast('Mix group created. Route more tracks from the Channel tab.', 'ok', 3200);
  }

  function assignTrackToGroup(trackId, groupId) {
    const track = getTrack(trackId);
    if (!track) return;
    const next = groupId && getGroup(groupId) ? groupId : '';
    if ((track.groupId || '') === next) return;
    structuralChange('Route track to mix group', () => {
      track.groupId = next;
    }, { rebuild: true });
  }

  function deleteGroup(groupId) {
    const group = getGroup(groupId);
    if (!group) return;
    if (recording) {
      showToast('Stop recording before deleting a mix group.');
      return;
    }
    structuralChange('Delete mix group', () => {
      for (const track of project.tracks) {
        if (track.groupId === groupId) track.groupId = '';
      }
      project.groups = (project.groups || []).filter((item) => item.id !== groupId);
      if (ui.selectedGroupId === groupId) ui.selectedGroupId = null;
    }, { rebuild: true });
    showToast('Group removed. Its tracks are back on the main bus.', 'ok', 3000);
  }

  function deleteTrack(trackId) {
    if (recording) {
      showToast('Stop recording before deleting a track.');
      return;
    }
    const track = getTrack(trackId);
    if (!track) return;
    const removedName = track.name;
    structuralChange('Delete track', () => {
      const index = project.tracks.findIndex((t) => t.id === trackId);
      if (index < 0) return;
      const [removed] = project.tracks.splice(index, 1);
      if (project.modules && project.modules.tracks) delete project.modules.tracks[removed.id];
      if (ui.armedTrackId === removed.id) ui.armedTrackId = null;
      if (ui.selectedClipId && removed.clips.some((c) => c.id === ui.selectedClipId)) ui.selectedClipId = null;
      if (ui.selectedTrackId === removed.id) {
        const next = project.tracks[Math.max(0, index - 1)] || project.tracks[0] || null;
        ui.selectedTrackId = next ? next.id : null;
      }
    }, { rebuild: true });
    showToast(`Deleted “${removedName}”. Undo restores it.`, '', 3200);
  }

  function deleteSelectedClip() {
    const ids = ui.selectedClipIds && ui.selectedClipIds.size > 1
      ? [...ui.selectedClipIds]
      : (ui.selectedClipId ? [ui.selectedClipId] : []);
    if (!ids.length) return;
    const idSet = new Set(ids);
    let removedCount = 0;
    const ok = structuralChange(ids.length > 1 ? 'Delete clips' : 'Delete clip', () => {
      for (const track of project.tracks) {
        const before = track.clips.length;
        track.clips = track.clips.filter((c) => !idSet.has(c.id));
        removedCount += before - track.clips.length;
      }
      ui.selectedClipId = null;
      if (ui.selectedClipIds) ui.selectedClipIds.clear();
    });
    if (!ok) return;
    showToast(removedCount > 1 ? `${removedCount} clips deleted.` : 'Clip deleted.', 'ok', 1800);
  }

  function reverseSelectedClip() {
    const found = getSelectedClip();
    if (!found) return;
    if (found.clip.kind === 'midi') {
      showToast('Reverse applies to audio clips.');
      return;
    }
    const ok = structuralChange('Reverse clip', () => {
      found.clip.reversed = !found.clip.reversed;
    });
    if (!ok) return;
    showToast(found.clip.reversed ? 'Clip reversed.' : 'Clip restored to forward.', 'ok', 1800);
  }

  function duplicateSelectedClip() {
    const ids = ui.selectedClipIds && ui.selectedClipIds.size > 1
      ? [...ui.selectedClipIds]
      : (ui.selectedClipId ? [ui.selectedClipId] : []);
    if (!ids.length) return;
    let lastId = null;
    const nextIds = new Set();
    const ok = structuralChange(ids.length > 1 ? 'Duplicate clips' : 'Duplicate clip', () => {
      for (const id of ids) {
        const found = findClipById(id);
        if (!found) continue;
        const copy = {
          ...found.clip,
          id: newId('clip'),
          start: found.clip.start + found.clip.duration
        };
        if (copy.kind === 'midi') {
          const clonedId = cloneMidiBufferRecord(copy.bufferId, copy.name);
          if (clonedId) copy.bufferId = clonedId;
          copy.notes = deepClone(copy.notes || []);
        }
        found.track.clips.push(copy);
        if (copy.kind === 'midi') midiRenderState.set(copy.id, midiClipSignature(copy, found.track));
        nextIds.add(copy.id);
        lastId = copy.id;
      }
      ui.selectedClipId = lastId;
      ui.selectedClipIds = nextIds;
    });
    if (!ok) return;
    showToast(nextIds.size > 1 ? `${nextIds.size} clips duplicated.` : 'Clip duplicated.', 'ok', 1800);
  }

  function storeClipClipboard(clip) {
    clipClipboard = {
      kind: clip.kind || 'audio',
      bufferId: clip.bufferId,
      name: clip.name,
      offset: clip.offset,
      duration: clip.duration,
      loopSpan: clip.loopSpan || 0,
      reversed: !!clip.reversed,
      sourceDuration: clip.sourceDuration,
      notes: clip.kind === 'midi' ? deepClone(clip.notes || []) : undefined,
      gain: clip.gain,
      fadeIn: clip.fadeIn,
      fadeOut: clip.fadeOut
    };
    updateActionStates();
  }

  function copySelectedClip() {
    const found = getSelectedClip();
    if (!found) return;
    storeClipClipboard(found.clip);
    showToast('Clip copied. Paste at the playhead with Ctrl+V.', 'ok', 2000);
  }

  function cutSelectedClip() {
    const found = getSelectedClip();
    if (!found) return;
    if (recording) {
      showToast('Stop recording before cutting a clip.');
      return;
    }
    storeClipClipboard(found.clip);
    const ok = structuralChange('Cut clip', () => {
      const index = found.track.clips.findIndex((c) => c.id === found.clip.id);
      if (index >= 0) found.track.clips.splice(index, 1);
      ui.selectedClipId = null;
    });
    if (!ok) return;
    showToast('Clip cut. Paste it at the playhead with Ctrl+V.', 'ok', 2000);
  }

  function pasteClipboardClip() {
    if (!clipClipboard) {
      showToast('Copy or cut a clip first.');
      return;
    }
    if (recording) {
      showToast('Stop recording before pasting a clip.');
      return;
    }
    if (!getBufferRecord(clipClipboard.bufferId)) {
      clipClipboard = null;
      updateActionStates();
      showToast('The copied clip’s audio is no longer in this session.', 'error', 4200);
      return;
    }
    const target = getSelectedTrack();
    let needsTrack = !target;
    const start = snapValue(ui.position);
    const ok = structuralChange('Paste clip', () => {
      let destination = target;
      if (clipClipboard.kind === 'midi') {
        if (!destination || destination.kind !== 'midi') {
          destination = makeMidiTrack(trackNameUnique('Pasted MIDI'), MIDI_DEFAULT_INSTRUMENT, nextColorIndex());
          project.tracks.push(destination);
          project.modules.tracks[destination.id] = true;
          needsTrack = true;
        }
      } else if (!destination) {
        destination = makeTrack(trackNameUnique('Pasted audio'), nextColorIndex());
        project.tracks.push(destination);
      }
      const clip = {
        ...clipClipboard,
        id: newId('clip'),
        start
      };
      if (clip.kind === 'midi') {
        const clonedId = cloneMidiBufferRecord(clip.bufferId, clip.name);
        if (clonedId) clip.bufferId = clonedId;
        clip.notes = deepClone(clipClipboard.notes || []);
        clip.sourceDuration = clipClipboard.sourceDuration || Math.max(clip.duration, clip.offset + clip.duration);
      } else {
        delete clip.notes;
        delete clip.sourceDuration;
        delete clip.kind;
        clip.kind = 'audio';
      }
      destination.clips.push(clip);
      if (clip.kind === 'midi') midiRenderState.delete(clip.id);
      ui.selectedTrackId = destination.id;
      ui.selectedClipId = clip.id;
    }, { rebuild: needsTrack });
    if (!ok) return;
    if (clipClipboard && clipClipboard.kind === 'midi' && ui.selectedClipId) queueMidiRender(ui.selectedClipId);
    showToast('Clip pasted at the playhead.', 'ok', 1800);
  }

  function splitSelectedClip() {
    const found = getSelectedClip();
    if (!found) return;
    const { track, clip } = found;
    const at = ui.position;
    if (at <= clip.start + 0.02 || at >= clip.start + clip.duration - 0.02) {
      showToast('Move the playhead inside the selected clip first.');
      return;
    }
    const ok = structuralChange('Split clip', () => {
      const leftDuration = Math.max(CLIP_MIN, at - clip.start);
      const rightDuration = Math.max(CLIP_MIN, clip.duration - leftDuration);
      const right = {
        ...clip,
        id: newId('clip'),
        start: clip.start + leftDuration,
        offset: clip.offset + leftDuration,
        duration: rightDuration,
        fadeIn: Math.min(0.005, rightDuration),
        fadeOut: Math.min(clip.fadeOut, rightDuration)
      };
      if (right.kind === 'midi') {
        const clonedId = cloneMidiBufferRecord(right.bufferId, right.name);
        if (clonedId) right.bufferId = clonedId;
        right.notes = deepClone(right.notes || []);
      }
      clip.duration = leftDuration;
      clip.fadeIn = Math.min(clip.fadeIn, leftDuration);
      clip.fadeOut = Math.min(0.005, leftDuration);
      track.clips.push(right);
      if (right.kind === 'midi') midiRenderState.set(right.id, midiClipSignature(right, track));
      ui.selectedClipId = right.id;
    });
    if (!ok) return;
    showToast('Clip split at the playhead.', 'ok', 1800);
  }

  // ------------------------------------------------------------
  // Drum and synth generators
  // ------------------------------------------------------------
  const DRUM_LANES = [
    { id: 'kick', label: 'Kick', color: '#e4ae61' },
    { id: 'snare', label: 'Snare', color: '#e38278' },
    { id: 'clap', label: 'Clap', color: '#d79a8f' },
    { id: 'closedHat', label: 'Closed hat', color: '#61d5ce' },
    { id: 'openHat', label: 'Open hat', color: '#61d5ce' }
  ];

  const BEAT_PRESETS = {
    'Boom Bap': {
      kick: 'x-----x---x-----',
      snare: '----x-------x---',
      clap: '----------------',
      closedHat: 'x-x-x-x-x-x-x-x-',
      openHat: '----------------'
    },
    'Four on the Floor': {
      kick: 'x---x---x---x---',
      snare: '----------------',
      clap: '----x-------x---',
      closedHat: 'x-xxx-xxx-xxx-xx',
      openHat: '--x---x---x---x-'
    },
    'Electro': {
      kick: 'x--x--x---x--x--',
      snare: '----x---x---x---',
      clap: '----------------',
      closedHat: 'xxxx-xxx-xxxx-xx',
      openHat: '----------------'
    },
    'Trap': {
      kick: 'x-----x---x-----',
      snare: '----x-------x---',
      clap: '----------------',
      closedHat: 'xxxxxxxx-xxx-xxx',
      openHat: '----------------'
    },
    'Broken': {
      kick: 'x--x----x-x-----',
      snare: '----x-------x--x',
      clap: '------x---------',
      closedHat: 'x-x-xxx-x-x-xxx-',
      openHat: '----------x-----'
    },
    'Empty': {
      kick: '----------------',
      snare: '----------------',
      clap: '----------------',
      closedHat: '----------------',
      openHat: '----------------'
    }
  };

  const SYNTH_PRESETS = {
    'Sub Bass': {
      layers: [
        { wave: 'sine', gain: 0.72, detune: 0 },
        { wave: 'triangle', gain: 0.28, detune: 0 }
      ],
      attack: 0.008,
      decay: 0.13,
      sustain: 0.72,
      release: 0.1,
      cutoff: 460,
      q: 0.7,
      cutoffEnd: 240,
      filterDecay: 0.16,
      gain: 0.68,
      defaultOctave: -2,
      defaultGate: 2,
      defaultPattern: { 'C4': 'x--x--x-x--x--x-' }
    },
    'Warm Pad': {
      layers: [
        { wave: 'sawtooth', gain: 0.34, detune: -9 },
        { wave: 'sawtooth', gain: 0.34, detune: 0 },
        { wave: 'sawtooth', gain: 0.34, detune: 9 }
      ],
      attack: 0.18,
      decay: 0.45,
      sustain: 0.78,
      release: 0.4,
      cutoff: 1150,
      q: 0.5,
      cutoffEnd: 900,
      filterDecay: 0.9,
      gain: 0.26,
      defaultOctave: -1,
      defaultGate: 4,
      defaultPattern: {
        'C4': 'x---x---x---x---',
        'E4': 'x---x---x---x---',
        'G4': 'x---x---x---x---'
      }
    },
    'Glass Pluck': {
      layers: [
        { wave: 'triangle', gain: 0.65, detune: 0 },
        { wave: 'sine', gain: 0.38, detune: 7 }
      ],
      attack: 0.004,
      decay: 0.28,
      sustain: 0,
      release: 0.24,
      cutoff: 3400,
      q: 0.9,
      cutoffEnd: 900,
      filterDecay: 0.28,
      gain: 0.45,
      defaultOctave: 0,
      defaultGate: 1,
      defaultPattern: {
        'C4': 'x-------x-------',
        'E4': '----x-------x---',
        'G4': '--x-------x-----',
        'B4': '-------x-------x'
      }
    },
    'Acid Lead': {
      layers: [{ wave: 'sawtooth', gain: 0.7, detune: 0 }],
      attack: 0.004,
      decay: 0.18,
      sustain: 0.35,
      release: 0.12,
      cutoff: 1700,
      q: 7.5,
      cutoffEnd: 380,
      filterDecay: 0.2,
      gain: 0.36,
      defaultOctave: 0,
      defaultGate: 1,
      defaultPattern: {
        'C4': 'x-x-x-x-x-x-x-x-',
        'G4': '---x-------x----'
      }
    }
  };

  const MIDI_INSTRUMENTS = {
    piano: {
      name: 'Concert Piano', kind: 'synth', gm: 0,
      preset: {
        layers: [
          { wave: 'triangle', gain: 0.55, detune: -2 },
          { wave: 'sine', gain: 0.34, detune: 5 }
        ],
        attack: 0.002, decay: 0.55, sustain: 0.12, release: 0.32,
        cutoff: 3000, q: 0.5, cutoffEnd: 1100, filterDecay: 0.8, gain: 0.52
      }
    },
    epiano: {
      name: 'Electric Piano', kind: 'synth', gm: 4,
      preset: {
        layers: [
          { wave: 'sine', gain: 0.62, detune: 0 },
          { wave: 'triangle', gain: 0.34, detune: 7 },
          { wave: 'sine', gain: 0.16, detune: -12 }
        ],
        attack: 0.004, decay: 0.42, sustain: 0.18, release: 0.28,
        cutoff: 2500, q: 0.7, cutoffEnd: 1300, filterDecay: 0.55, gain: 0.42
      }
    },
    guitar: {
      name: 'Nylon Guitar', kind: 'synth', gm: 24,
      preset: {
        layers: [
          { wave: 'triangle', gain: 0.58, detune: 0 },
          { wave: 'sawtooth', gain: 0.16, detune: 4 }
        ],
        attack: 0.003, decay: 0.32, sustain: 0.08, release: 0.18,
        cutoff: 2300, q: 0.8, cutoffEnd: 850, filterDecay: 0.42, gain: 0.42
      }
    },
    strings: {
      name: 'String Ensemble', kind: 'synth', gm: 48,
      preset: {
        layers: [
          { wave: 'sawtooth', gain: 0.31, detune: -8 },
          { wave: 'sawtooth', gain: 0.31, detune: 8 },
          { wave: 'triangle', gain: 0.22, detune: 0 }
        ],
        attack: 0.24, decay: 0.4, sustain: 0.82, release: 0.5,
        cutoff: 2100, q: 0.45, cutoffEnd: 1400, filterDecay: 1.1, gain: 0.23
      }
    },
    pad: { name: 'Warm Pad', kind: 'synth', gm: 89, preset: SYNTH_PRESETS['Warm Pad'] },
    bass: { name: 'Sub Bass', kind: 'synth', gm: 38, preset: SYNTH_PRESETS['Sub Bass'] },
    pluck: { name: 'Glass Pluck', kind: 'synth', gm: 80, preset: SYNTH_PRESETS['Glass Pluck'] },
    lead: { name: 'Acid Lead', kind: 'synth', gm: 81, preset: SYNTH_PRESETS['Acid Lead'] },
    drums: { name: 'Synth Drums', kind: 'drums', gm: 0, preset: null }
  };

  function getMidiInstrument(instrumentId) {
    const id = normalizeMidiInstrument(instrumentId);
    return { id, ...MIDI_INSTRUMENTS[id] };
  }

  function midiInstrumentForGmProgram(program, channel) {
    if (Number(channel) === 9) return 'drums';
    const gm = Math.max(0, Math.min(127, Math.round(num(program, 0))));
    if (gm <= 3) return 'piano';
    if (gm <= 7) return 'epiano';
    if (gm >= 24 && gm <= 31) return 'guitar';
    if (gm >= 32 && gm <= 39) return 'bass';
    if (gm >= 40 && gm <= 47) return 'strings';
    if (gm >= 48 && gm <= 55) return 'strings';
    if (gm >= 56 && gm <= 71) return 'lead';
    if (gm >= 72 && gm <= 79) return 'pluck';
    if (gm >= 80 && gm <= 87) return 'lead';
    if (gm >= 88 && gm <= 95) return 'pad';
    if (gm >= 104 && gm <= 111) return 'guitar';
    if (gm >= 112 && gm <= 119) return 'drums';
    return 'epiano';
  }

  function midiDrumLane(midi) {
    const note = Math.round(num(midi, 36));
    if (note === 35 || note === 36) return 'kick';
    if (note === 37 || note === 38 || note === 40) return 'snare';
    if (note === 39) return 'clap';
    if (note === 42 || note === 44) return 'closedHat';
    if ([46, 49, 51, 52, 53, 55, 57, 59].includes(note)) return 'openHat';
    if (note >= 60 && note <= 69) return 'clap';
    return 'closedHat';
  }

  const LOOP_CATEGORY_META = {
    beats: { label: 'Beats', color: '#e4ae61', icon: 'drum' },
    bass: { label: 'Bass', color: '#61d5ce', icon: 'audio-lines' },
    chords: { label: 'Chords', color: '#8aa2e6', icon: 'layers' },
    leads: { label: 'Leads', color: '#e38278', icon: 'music-2' }
  };

  const LOOP_LIBRARY = [
    { id: 'beat-boom-bap', name: 'Boom Bap', blurb: 'Dusty kick, snare and eighth-note hats.', category: 'beats', kind: 'beat', preset: 'Boom Bap' },
    { id: 'beat-four-floor', name: 'Four on the Floor', blurb: 'Club pulse with open hats.', category: 'beats', kind: 'beat', preset: 'Four on the Floor' },
    { id: 'beat-electro', name: 'Electro', blurb: 'Syncopated kick and busy hats.', category: 'beats', kind: 'beat', preset: 'Electro' },
    { id: 'beat-trap', name: 'Trap', blurb: 'Half-time snare with rolling hats.', category: 'beats', kind: 'beat', preset: 'Trap' },
    { id: 'beat-broken', name: 'Broken', blurb: 'Off-kilter kick and broken snare.', category: 'beats', kind: 'beat', preset: 'Broken' },
    { id: 'bass-sub', name: 'Sub Bass', blurb: 'Round sine and triangle low end.', category: 'bass', kind: 'synth', preset: 'Sub Bass' },
    { id: 'chords-warm-pad', name: 'Warm Pad', blurb: 'Detuned saw chord bed.', category: 'chords', kind: 'synth', preset: 'Warm Pad' },
    { id: 'lead-glass-pluck', name: 'Glass Pluck', blurb: 'Bright sparse arpeggio notes.', category: 'leads', kind: 'synth', preset: 'Glass Pluck' },
    { id: 'lead-acid', name: 'Acid Lead', blurb: 'Squelchy resonant lead line.', category: 'leads', kind: 'synth', preset: 'Acid Lead' }
  ];

  function makeNoiseBuffer(ctx, seconds = 2) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function noiseHit(ctx, dest, time, noise, options) {
    const { duration = 0.15, gain = 0.25, type = 'bandpass', freq = 1800, q = 0.8 } = options;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), time + 0.0025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    const maxOffset = Math.max(0, noise.duration - duration - 0.1);
    src.start(time, Math.random() * maxOffset, duration + 0.02);
    src.stop(time + duration + 0.03);
  }

  function scheduleKick(ctx, dest, time, velocity) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.13);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(0.92 * velocity, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.38);
    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.4);
  }

  function scheduleDrumHit(ctx, dest, lane, time, velocity, noise) {
    if (lane === 'kick') {
      scheduleKick(ctx, dest, time, velocity);
    } else if (lane === 'snare') {
      noiseHit(ctx, dest, time, noise, { duration: 0.18, gain: 0.42 * velocity, type: 'bandpass', freq: 1800, q: 0.8 });
      const body = ctx.createOscillator();
      const env = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(190, time);
      body.frequency.exponentialRampToValueAtTime(120, time + 0.09);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.exponentialRampToValueAtTime(0.22 * velocity, time + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      body.connect(env);
      env.connect(dest);
      body.start(time);
      body.stop(time + 0.16);
    } else if (lane === 'clap') {
      for (const [i, offset] of [0, 0.012, 0.026].entries()) {
        noiseHit(ctx, dest, time + offset, noise, {
          duration: i === 2 ? 0.16 : 0.06,
          gain: (i === 2 ? 0.28 : 0.2) * velocity,
          type: 'bandpass',
          freq: 1200 + i * 180,
          q: 1.2
        });
      }
    } else if (lane === 'closedHat') {
      noiseHit(ctx, dest, time, noise, { duration: 0.045, gain: 0.15 * velocity, type: 'highpass', freq: 7600, q: 0.5 });
    } else if (lane === 'openHat') {
      noiseHit(ctx, dest, time, noise, { duration: 0.24, gain: 0.16 * velocity, type: 'highpass', freq: 6500, q: 0.5 });
    }
  }

  function scheduleDrumPattern(ctx, dest, lanes, barStart, barDuration, noise, swing = 0) {
    const steps = lanes.kick.length;
    const stepDuration = barDuration / steps;
    for (let step = 0; step < steps; step += 1) {
      const when = barStart + step * stepDuration + (step % 2 === 1 ? stepDuration * swing : 0);
      for (const lane of DRUM_LANES) {
        const pattern = lanes[lane.id];
        if (pattern && pattern[step]) scheduleDrumHit(ctx, dest, lane.id, when, 1, noise);
      }
    }
  }

  function patternToArray(pattern, steps) {
    const source = String(pattern || '').replace(/[^x\-.]/g, '').slice(0, 16).padEnd(16, '-');
    const out = new Array(steps).fill(false);
    for (let i = 0; i < steps; i += 1) {
      const src = Math.min(15, Math.floor((i * 16) / Math.max(1, steps)));
      out[i] = source[src] === 'x';
    }
    return out;
  }

  function getBeatPresetLanes(presetName, steps) {
    const preset = BEAT_PRESETS[presetName] || BEAT_PRESETS['Boom Bap'];
    const lanes = {};
    for (const lane of DRUM_LANES) lanes[lane.id] = patternToArray(preset[lane.id], steps);
    return lanes;
  }

  function cloneLanes(lanes) {
    const out = {};
    for (const lane of DRUM_LANES) out[lane.id] = lanes[lane.id].slice();
    return out;
  }

  async function renderBeatPattern(presetName, swingPercent) {
    const rate = audio.ctx.sampleRate;
    const steps = stepCount();
    const bar = barSec();
    const context = new OfflineAudioContext(2, Math.max(1, Math.ceil(bar * rate)), rate);
    const noise = makeNoiseBuffer(context, 2);
    const lanes = getBeatPresetLanes(presetName, steps);
    scheduleDrumPattern(context, context.destination, lanes, 0, bar, noise, clampNum(swingPercent / 100, 0, 0.5, 0));
    return context.startRendering();
  }

  function getDefaultSynthMatrix(presetId) {
    const preset = SYNTH_PRESETS[presetId] || SYNTH_PRESETS['Sub Bass'];
    const steps = stepCount();
    const matrix = [];
    for (let row = 0; row < 12; row += 1) {
      const baseMidi = 71 - row;
      const name = midiToName(baseMidi);
      const pattern = preset.defaultPattern && preset.defaultPattern[name];
      matrix.push(pattern ? patternToArray(pattern, steps) : new Array(steps).fill(false));
    }
    return matrix;
  }

  function synthRowBaseMidi(row) {
    return 71 - row;
  }

  function scheduleSynthVoice(ctx, dest, midi, start, duration, preset, velocity = 1) {
    if (!Number.isFinite(midi) || duration <= 0.01) return;
    const freq = midiToFreq(midi);
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    filter.type = 'lowpass';
    filter.Q.value = preset.q;
    filter.frequency.setValueAtTime(preset.cutoff, start);
    if (preset.cutoffEnd && preset.filterDecay) {
      try {
        filter.frequency.exponentialRampToValueAtTime(preset.cutoffEnd, start + preset.filterDecay);
      } catch (error) {
        filter.frequency.setValueAtTime(preset.cutoffEnd, start + preset.filterDecay);
      }
    }
    const total = Math.max(duration + preset.release, 0.03);
    const attack = Math.max(0.001, preset.attack);
    const decay = Math.max(0.001, preset.decay);
    const release = Math.max(0.01, preset.release);
    const peak = Math.max(0.0001, preset.gain * velocity);
    const sustain = peak * preset.sustain;
    const ampAt = (t) => {
      if (t < attack) return peak * (t / attack);
      if (t < attack + decay) return peak + (sustain - peak) * ((t - attack) / decay);
      if (t < duration) return sustain;
      let atGate = sustain;
      if (duration < attack) atGate = peak * (duration / attack);
      else if (duration < attack + decay) atGate = peak + (sustain - peak) * ((duration - attack) / decay);
      const rel = clamp((t - duration) / release, 0, 1);
      return atGate * (1 - rel);
    };
    const curve = new Float32Array(96);
    for (let i = 0; i < curve.length; i += 1) {
      const t = (i / (curve.length - 1)) * total;
      curve[i] = Math.max(0, Math.min(1, ampAt(t)));
    }
    try {
      amp.gain.setValueCurveAtTime(curve, start, Math.max(0.025, total));
    } catch (error) {
      amp.gain.setValueAtTime(peak, start);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + total);
    }
    for (const layer of preset.layers) {
      const osc = ctx.createOscillator();
      osc.type = layer.wave;
      osc.frequency.value = freq;
      osc.detune.value = layer.detune;
      const layerGain = ctx.createGain();
      layerGain.gain.value = layer.gain;
      osc.connect(layerGain);
      layerGain.connect(filter);
      osc.start(start);
      osc.stop(start + total + 0.04);
    }
    filter.connect(amp);
    amp.connect(dest);
  }

  async function renderSynthPattern(presetId, octave, gateSteps, matrix) {
    const rate = audio.ctx.sampleRate;
    const preset = SYNTH_PRESETS[presetId] || SYNTH_PRESETS['Sub Bass'];
    const steps = stepCount();
    const bar = barSec();
    const stepDur = bar / steps;
    const gate = clampNum(gateSteps, 1, steps, 1);
    const context = new OfflineAudioContext(2, Math.max(1, Math.ceil(bar * rate)), rate);
    for (let row = 0; row < matrix.length; row += 1) {
      const base = synthRowBaseMidi(row) + (Number(octave) || 0) * 12;
      for (let step = 0; step < steps; step += 1) {
        if (!matrix[row] || !matrix[row][step]) continue;
        scheduleSynthVoice(
          context,
          context.destination,
          base,
          step * stepDur + 0.005,
          gate * stepDur * 0.9,
          preset
        );
      }
    }
    return context.startRendering();
  }

  function scheduleMidiNoteVoice(ctx, dest, note, instrumentId, when, durationOverride, velocityOverride, noise) {
    const instrument = getMidiInstrument(instrumentId);
    const velocity = velocityOverride != null ? velocityOverride : note.velocity;
    if (instrument.kind === 'drums') {
      scheduleDrumHit(ctx, dest, midiDrumLane(note.midi), when, clampNum(velocity / 127, 0, 1, 0.8), noise);
      return;
    }
    scheduleSynthVoice(
      ctx,
      dest,
      note.midi,
      when,
      Math.max(MIDI_NOTE_MIN, durationOverride != null ? durationOverride : note.duration),
      instrument.preset,
      clampNum(velocity / 127, 0, 1, 0.8)
    );
  }

  async function renderMidiSource(notes, instrumentId, sourceDuration, sampleRate) {
    const rate = Math.max(8000, num(sampleRate, audio.ctx ? audio.ctx.sampleRate : 48000));
    const duration = clampNum(sourceDuration, MIDI_NOTE_MIN, MAX_FADE, 4);
    const context = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * rate)), rate);
    const instrument = getMidiInstrument(instrumentId);
    const noise = instrument.kind === 'drums' ? makeNoiseBuffer(context, 2) : null;
    const ordered = (Array.isArray(notes) ? notes : []).slice().sort((a, b) => a.start - b.start || a.midi - b.midi);
    for (const note of ordered) {
      const start = clampNum(note.start, 0, Math.max(0, duration - MIDI_NOTE_MIN), 0);
      const noteDuration = clampNum(note.duration, MIDI_NOTE_MIN, Math.max(MIDI_NOTE_MIN, duration - start), MIDI_NOTE_MIN);
      scheduleMidiNoteVoice(context, context.destination, note, instrumentId, start + 0.002, noteDuration, note.velocity, noise);
    }
    return context.startRendering();
  }

  async function createMidiBufferRecord(notes, instrumentId, sourceDuration, name) {
    const buffer = await renderMidiSource(notes, instrumentId, sourceDuration, audio.ctx.sampleRate);
    return createBufferRecord(buffer, name || 'MIDI', null, {
      bpm: project.bpm,
      bpmConfidence: 1,
      bpmSource: 'midi',
      bpmStatus: 'ready',
      origin: 'midi',
      originDetail: getMidiInstrument(instrumentId).name
    });
  }

  // ------------------------------------------------------------
  // Demo session (all audio synthesized locally)
  // ------------------------------------------------------------
  async function buildDemoSession() {
    const rate = audio.ctx.sampleRate;
    const bpm = 96;
    const beatsPerBar = 4;
    const bar = (60 / bpm) * beatsPerBar;
    const bars = 8;
    const total = bar * bars;
    const beat = 60 / bpm;

    // Drums: eight bars of Boom Bap with restrained variation.
    const drumContext = new OfflineAudioContext(2, Math.ceil(total * rate), rate);
    const drumNoise = makeNoiseBuffer(drumContext, 2);
    const baseBeat = getBeatPresetLanes('Boom Bap', 16);
    for (let b = 0; b < bars; b += 1) {
      const lanes = cloneLanes(baseBeat);
      if (b >= 4) {
        lanes.openHat[10] = true;
        lanes.closedHat[10] = false;
      }
      if (b === bars - 1) {
        lanes.snare[14] = true;
        lanes.clap[15] = true;
      }
      scheduleDrumPattern(drumContext, drumContext.destination, lanes, b * bar, bar, drumNoise, 0);
    }
    const drumBuffer = await drumContext.startRendering();

    // Sub bass: eighth-note pulse over Dm – Bb – F – C, two bars each.
    const bassContext = new OfflineAudioContext(2, Math.ceil(total * rate), rate);
    const bassRoots = [38, 34, 41, 36];
    for (let chordIndex = 0; chordIndex < 4; chordIndex += 1) {
      const root = bassRoots[chordIndex];
      for (let b = 0; b < 2; b += 1) {
        const barIndex = chordIndex * 2 + b;
        const offsets = [0, 0, 12, 0, 7, 0, 12, 0];
        for (let n = 0; n < offsets.length; n += 1) {
          const noteStart = barIndex * bar + n * beat * 0.5 + 0.005;
          scheduleSynthVoice(bassContext, bassContext.destination, root + offsets[n], noteStart, beat * 0.46, SYNTH_PRESETS['Sub Bass']);
        }
      }
    }
    const bassBuffer = await bassContext.startRendering();

    // Warm pad: four two-bar chords.
    const padContext = new OfflineAudioContext(2, Math.ceil(total * rate), rate);
    const chords = [
      [50, 53, 57],
      [46, 50, 53],
      [53, 57, 60],
      [48, 52, 55]
    ];
    for (let chordIndex = 0; chordIndex < chords.length; chordIndex += 1) {
      const chordStart = chordIndex * 2 * bar + 0.01;
      for (const midi of chords[chordIndex]) {
        scheduleSynthVoice(padContext, padContext.destination, midi, chordStart, bar * 2 * 0.96, SYNTH_PRESETS['Warm Pad']);
      }
    }
    const padBuffer = await padContext.startRendering();

    // Glass pluck melody, a four-bar phrase repeated twice.
    const leadContext = new OfflineAudioContext(2, Math.ceil(total * rate), rate);
    const melody = [
      [62, 0, 0.5], [65, 0.5, 0.5], [69, 1, 0.75], [67, 1.75, 0.75], [65, 2.5, 0.75], [64, 3.25, 0.75],
      [62, 4, 1], [57, 5, 1], [60, 6, 1], [62, 7, 1],
      [65, 8, 0.5], [69, 8.5, 0.5], [72, 9, 1], [69, 10, 1], [67, 11, 1],
      [65, 12, 1], [64, 13, 1], [62, 14, 2]
    ];
    for (let repeat = 0; repeat < 2; repeat += 1) {
      for (const [midi, startBeat, durationBeats] of melody) {
        scheduleSynthVoice(
          leadContext,
          leadContext.destination,
          midi,
          (repeat * 16 + startBeat) * beat + 0.005,
          durationBeats * beat * 0.92,
          SYNTH_PRESETS['Glass Pluck']
        );
      }
    }
    const leadBuffer = await leadContext.startRendering();

    const demoBuffers = [
      { id: 'buf_demo_drums', name: 'Drums', buffer: drumBuffer },
      { id: 'buf_demo_bass', name: 'Sub Bass', buffer: bassBuffer },
      { id: 'buf_demo_pad', name: 'Warm Pad', buffer: padBuffer },
      { id: 'buf_demo_lead', name: 'Lead', buffer: leadBuffer }
    ].map((item) => ({
      ...item,
      bpm,
      bpmConfidence: 1,
      bpmSource: 'studio',
      bpmStatus: 'ready',
      origin: 'demo',
      originDetail: 'Generated in the browser demo'
    }));
    const clip = (id, bufferId, name) => ({
      id,
      bufferId,
      name,
      start: 0,
      offset: 0,
      duration: total,
      gain: 1,
      fadeIn: 0.01,
      fadeOut: 0.04
    });
    const demoProject = {
      name: 'Blueprint — demo session',
      bpm,
      beatsPerBar,
      metronome: false,
      loop: { enabled: false, start: 0, end: total },
      master: { gain: 0.8, limiter: true, reverbDecay: 2.8, delayFeedback: 0.3 },
      groups: [
        { id: 'grp_demo_rhythm', name: 'Rhythm', color: '#e4ae61', gain: 1, pan: 0, mute: false, solo: false, sends: { reverb: 0, delay: 0 } },
        { id: 'grp_demo_keys', name: 'Keys', color: '#8aa2e6', gain: 1, pan: 0, mute: false, solo: false, sends: { reverb: 0, delay: 0 } }
      ],
      sections: [
        { id: 'sec_demo_intro', name: 'Intro', color: '#61d5ce', start: 0, end: bar * 2 },
        { id: 'sec_demo_groove', name: 'Groove', color: '#e4ae61', start: bar * 2, end: bar * 4 },
        { id: 'sec_demo_lift', name: 'Lift', color: '#8aa2e6', start: bar * 4, end: bar * 6 },
        { id: 'sec_demo_outro', name: 'Outro', color: '#e38278', start: bar * 6, end: bar * 8 }
      ],
      tracks: [
        {
          id: 'trk_demo_drums', name: 'Drums', color: '#e4ae61', groupId: 'grp_demo_rhythm', gain: 0.9, pan: 0, mute: false, solo: false,
          eq: { low: 1.5, mid: -1.5, high: 1.5 },
          comp: { threshold: -16, ratio: 3.5, attack: 0.01, release: 0.18 },
          sends: { reverb: 0.05, delay: 0.02 },
          clips: [clip('clip_demo_drums', 'buf_demo_drums', 'Drums · 8 bars')]
        },
        {
          id: 'trk_demo_bass', name: 'Sub Bass', color: '#61d5ce', groupId: 'grp_demo_rhythm', gain: 0.8, pan: 0, mute: false, solo: false,
          eq: { low: 1.5, mid: -1, high: -2 },
          comp: { threshold: -20, ratio: 3, attack: 0.02, release: 0.2 },
          sends: { reverb: 0.03, delay: 0.02 },
          clips: [clip('clip_demo_bass', 'buf_demo_bass', 'Bass · 8 bars')]
        },
        {
          id: 'trk_demo_pad', name: 'Warm Pad', color: '#8aa2e6', groupId: 'grp_demo_keys', gain: 0.7, pan: -0.15, mute: false, solo: false,
          eq: { low: -1, mid: 0, high: 1.5 },
          comp: { threshold: -20, ratio: 2.2, attack: 0.03, release: 0.3 },
          sends: { reverb: 0.35, delay: 0.05 },
          clips: [clip('clip_demo_pad', 'buf_demo_pad', 'Pad · 8 bars')]
        },
        {
          id: 'trk_demo_lead', name: 'Lead', color: '#e38278', groupId: 'grp_demo_keys', gain: 0.62, pan: 0.16, mute: false, solo: false,
          eq: { low: -1, mid: 1, high: 1.5 },
          comp: { threshold: -19, ratio: 2.5, attack: 0.01, release: 0.16 },
          sends: { reverb: 0.22, delay: 0.16 },
          clips: [clip('clip_demo_lead', 'buf_demo_lead', 'Lead · 8 bars')]
        }
      ]
    };
    return { project: demoProject, buffers: demoBuffers };
  }

  // ------------------------------------------------------------
  // Lab panels
  // ------------------------------------------------------------
  function initLabs() {
    const beatNames = Object.keys(BEAT_PRESETS);
    el.beatPreset.replaceChildren();
    for (const name of beatNames) {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      el.beatPreset.appendChild(option);
    }
    const synthNames = Object.keys(SYNTH_PRESETS);
    el.synthPreset.replaceChildren();
    for (const name of synthNames) {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      el.synthPreset.appendChild(option);
    }
    el.beatPreset.value = 'Boom Bap';
    el.synthPreset.value = 'Sub Bass';
    buildBeatGridFromMemory();
    buildSynthGridFromMemory();

    el.beatPreset.addEventListener('change', () => {
      beatMemory = { preset: el.beatPreset.value, swing: clampNum(el.beatSwing.value, 0, 50, 0), lanes: getBeatPresetLanes(el.beatPreset.value, stepCount()), steps: stepCount() };
      buildBeatGridFromMemory();
    });
    el.beatSwing.addEventListener('input', () => {
      const swing = clampNum(el.beatSwing.value, 0, 50, 0);
      el.beatSwingVal.textContent = `${Math.round(swing)}%`;
      if (beatMemory) beatMemory.swing = swing;
    });
    el.beatGrid.addEventListener('click', (event) => {
      const button = event.target.closest('.step-btn');
      if (!button || !beatMemory) return;
      const lane = button.dataset.lane;
      const step = Number(button.dataset.step);
      if (!beatMemory.lanes[lane] || !Number.isInteger(step)) return;
      beatMemory.lanes[lane][step] = !beatMemory.lanes[lane][step];
      button.setAttribute('aria-pressed', String(beatMemory.lanes[lane][step]));
    });

    el.synthPreset.addEventListener('change', () => {
      const preset = SYNTH_PRESETS[el.synthPreset.value] || SYNTH_PRESETS['Sub Bass'];
      el.synthOctave.value = String(preset.defaultOctave);
      el.synthGate.value = String(preset.defaultGate);
      synthMemory = {
        preset: el.synthPreset.value,
        octave: preset.defaultOctave,
        gate: preset.defaultGate,
        matrix: getDefaultSynthMatrix(el.synthPreset.value),
        steps: stepCount()
      };
      buildSynthGridFromMemory();
    });
    el.synthOctave.addEventListener('change', () => {
      if (!synthMemory) return;
      synthMemory.octave = clampNum(el.synthOctave.value, -2, 1, 0);
      buildSynthGridFromMemory();
    });
    el.synthGate.addEventListener('change', () => {
      if (synthMemory) synthMemory.gate = clampNum(el.synthGate.value, 1, stepCount(), 1);
    });
    el.synthGrid.addEventListener('click', (event) => {
      const button = event.target.closest('.step-btn');
      if (!button || !synthMemory) return;
      const row = Number(button.dataset.row);
      const step = Number(button.dataset.step);
      if (!synthMemory.matrix[row] || !Number.isInteger(step)) return;
      synthMemory.matrix[row][step] = !synthMemory.matrix[row][step];
      button.setAttribute('aria-pressed', String(synthMemory.matrix[row][step]));
    });
  }

  function ensureBeatMemory() {
    const steps = stepCount();
    if (beatMemory && beatMemory.steps === steps && beatMemory.lanes) return;
    const preset = BEAT_PRESETS[el.beatPreset.value] ? el.beatPreset.value : 'Boom Bap';
    el.beatPreset.value = preset;
    beatMemory = {
      preset,
      swing: clampNum(el.beatSwing.value, 0, 50, 0),
      lanes: getBeatPresetLanes(preset, steps),
      steps
    };
  }

  function ensureSynthMemory() {
    const steps = stepCount();
    const preset = SYNTH_PRESETS[el.synthPreset.value] ? el.synthPreset.value : 'Sub Bass';
    el.synthPreset.value = preset;
    if (synthMemory && synthMemory.steps === steps && synthMemory.matrix) return;
    const conf = SYNTH_PRESETS[preset];
    el.synthOctave.value = String(conf.defaultOctave);
    el.synthGate.value = String(conf.defaultGate);
    synthMemory = {
      preset,
      octave: conf.defaultOctave,
      gate: conf.defaultGate,
      matrix: getDefaultSynthMatrix(preset),
      steps
    };
  }

  function buildBeatGridFromMemory() {
    ensureBeatMemory();
    const steps = beatMemory.steps;
    const rows = [];
    const head = document.createElement('div');
    head.className = 'step-row head';
    head.style.gridTemplateColumns = `92px repeat(${steps}, minmax(25px, 1fr))`;
    const laneHead = document.createElement('span');
    laneHead.className = 'step-lane';
    laneHead.textContent = 'STEP';
    head.appendChild(laneHead);
    for (let s = 0; s < steps; s += 1) {
      const n = document.createElement('span');
      n.textContent = String(s + 1);
      head.appendChild(n);
    }
    rows.push(head);
    for (const lane of DRUM_LANES) {
      const row = document.createElement('div');
      row.className = 'step-row';
      row.style.gridTemplateColumns = `92px repeat(${steps}, minmax(25px, 1fr))`;
      const label = document.createElement('div');
      label.className = 'step-lane';
      const dot = document.createElement('i');
      dot.style.background = lane.color;
      label.appendChild(dot);
      label.appendChild(document.createTextNode(lane.label));
      row.appendChild(label);
      for (let s = 0; s < steps; s += 1) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `step-btn${s % 4 === 0 ? ' offset' : ''}`;
        button.style.setProperty('--step-color', lane.color);
        button.dataset.lane = lane.id;
        button.dataset.step = String(s);
        button.setAttribute('aria-pressed', String(!!beatMemory.lanes[lane.id][s]));
        button.setAttribute('aria-label', `${lane.label} step ${s + 1}`);
        row.appendChild(button);
      }
      rows.push(row);
    }
    el.beatGrid.replaceChildren(...rows);
    el.beatSwing.value = String(beatMemory.swing);
    el.beatSwingVal.textContent = `${Math.round(beatMemory.swing)}%`;
    el.beatTempoNote.textContent = `${formatBpmValue(project.bpm)} BPM · ${project.beatsPerBar}/4 · ${steps} steps`;
  }

  function buildSynthGridFromMemory() {
    ensureSynthMemory();
    const steps = synthMemory.steps;
    const rows = [];
    const head = document.createElement('div');
    head.className = 'step-row head synth-row';
    head.style.gridTemplateColumns = `70px repeat(${steps}, minmax(24px, 1fr))`;
    const laneHead = document.createElement('span');
    laneHead.className = 'step-lane';
    laneHead.textContent = 'NOTE';
    head.appendChild(laneHead);
    for (let s = 0; s < steps; s += 1) {
      const n = document.createElement('span');
      n.textContent = String(s + 1);
      head.appendChild(n);
    }
    rows.push(head);
    for (let rowIndex = 0; rowIndex < 12; rowIndex += 1) {
      const baseMidi = synthRowBaseMidi(rowIndex);
      const displayName = midiToName(baseMidi + synthMemory.octave * 12);
      const row = document.createElement('div');
      row.className = `step-row synth-row${displayName.includes('#') ? ' black' : ''}`;
      row.style.gridTemplateColumns = `70px repeat(${steps}, minmax(24px, 1fr))`;
      const label = document.createElement('div');
      label.className = 'step-lane';
      label.textContent = displayName;
      row.appendChild(label);
      for (let s = 0; s < steps; s += 1) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `step-btn${s % 4 === 0 ? ' offset' : ''}`;
        button.style.setProperty('--step-color', '#e4ae61');
        button.dataset.row = String(rowIndex);
        button.dataset.step = String(s);
        button.setAttribute('aria-pressed', String(!!synthMemory.matrix[rowIndex][s]));
        button.setAttribute('aria-label', `${displayName} step ${s + 1}`);
        row.appendChild(button);
      }
      rows.push(row);
    }
    el.synthGrid.replaceChildren(...rows);
    el.synthOctave.value = String(synthMemory.octave);
    el.synthGate.value = String(synthMemory.gate);
    el.synthTempoNote.textContent = `${formatBpmValue(project.bpm)} BPM · ${project.beatsPerBar}/4 · ${steps} steps`;
  }

  function updateLabTargets(select, preferred) {
    const previous = preferred != null ? preferred : select.value;
    select.replaceChildren();
    const newOption = document.createElement('option');
    newOption.value = 'new';
    newOption.textContent = 'New track';
    select.appendChild(newOption);
    for (const track of project.tracks) {
      const option = document.createElement('option');
      option.value = track.id;
      option.textContent = track.name;
      select.appendChild(option);
    }
    if (previous && Array.from(select.options).some((o) => o.value === previous)) select.value = previous;
    else select.value = 'new';
  }

  function openBeatDialog() {
    if (recording) {
      showToast('Stop recording before opening Beat Lab.');
      return;
    }
    ensureBeatMemory();
    el.beatPreset.value = beatMemory.preset;
    buildBeatGridFromMemory();
    updateLabTargets(el.beatTarget);
    if (!el.beatDialog.open) el.beatDialog.showModal();
  }

  function openSynthDialog() {
    if (recording) {
      showToast('Stop recording before opening Synth Lab.');
      return;
    }
    ensureSynthMemory();
    el.synthPreset.value = synthMemory.preset;
    buildSynthGridFromMemory();
    updateLabTargets(el.synthTarget);
    if (!el.synthDialog.open) el.synthDialog.showModal();
  }

  function closeDialog(dialog) {
    if (dialog && dialog.open) dialog.close();
  }

  function addGeneratedClip(params) {
    const { audioBuffer, presetName, kind, target } = params;
    const start = nearestBar(ui.position);
    const isBeat = kind === 'beat';
    const baseName = isBeat ? `Beat — ${presetName}` : `Synth — ${presetName}`;
    const targetTrack = target && target !== 'new' ? getTrack(target) : null;
    const buildTrack = !targetTrack;

    structuralChange(isBeat ? 'Add beat loop' : 'Add synth loop', () => {
      const rec = createBufferRecord(audioBuffer, baseName, null, {
        bpm: project.bpm,
        bpmConfidence: 1,
        bpmSource: 'studio',
        bpmStatus: 'ready',
        origin: params.origin || (isBeat ? 'beat-lab' : 'synth-lab'),
        originDetail: params.originDetail || presetName
      });
      let track = targetTrack;
      if (!track) {
        track = makeTrack(trackNameUnique(baseName), nextColorIndex());
        if (isBeat) {
          track.gain = 0.86;
        } else if (presetName === 'Warm Pad') {
          track.gain = 0.7;
        } else if (presetName === 'Sub Bass') {
          track.gain = 0.82;
        } else {
          track.gain = 0.66;
        }
        project.tracks.push(track);
      }
      const clip = createClip(rec, {
        name: `${presetName} · 1 bar`,
        start,
        fadeIn: 0.005,
        fadeOut: isBeat ? 0.02 : 0.08
      });
      track.clips.push(clip);
      ui.selectedTrackId = track.id;
      ui.selectedClipId = clip.id;
    }, { rebuild: buildTrack });
    showToast(`${presetName} loop added at bar ${Math.round(start / barSec()) + 1}.`, 'ok', 2600);
  }

  // ------------------------------------------------------------
  // MIDI Studio: data, render, and import/export
  // ------------------------------------------------------------
  function populateMidiInstrumentSelects() {
    if (!el.midiInstrument || !el.trackInstrumentSelect) return;
    const markup = MIDI_INSTRUMENT_IDS.map((id) => `<option value="${escapeHtml(id)}">${escapeHtml(MIDI_INSTRUMENTS[id].name)}</option>`).join('');
    if (el.midiInstrument.options.length !== MIDI_INSTRUMENT_IDS.length) el.midiInstrument.innerHTML = markup;
    if (el.trackInstrumentSelect.options.length !== MIDI_INSTRUMENT_IDS.length) el.trackInstrumentSelect.innerHTML = markup;
    if (!el.midiInstrument.value) el.midiInstrument.value = MIDI_DEFAULT_INSTRUMENT;
  }

  function listMidiClips() {
    const result = [];
    for (const track of project.tracks) {
      for (const clip of track.clips) {
        if (clip.kind === 'midi') result.push({ track, clip });
      }
    }
    return result;
  }

  function getMidiClipById(clipId) {
    if (!clipId) return null;
    for (const track of project.tracks) {
      const clip = track.clips.find((item) => item.id === clipId);
      if (clip) return { track, clip };
    }
    return null;
  }

  function getSelectedMidiClip() {
    const found = getSelectedClip();
    if (found && found.clip.kind === 'midi') return found;
    const track = getSelectedTrack();
    if (track && track.kind === 'midi') {
      const clip = track.clips.find((item) => item.kind === 'midi');
      if (clip) return { track, clip };
    }
    return null;
  }

  function midiExportClipTitle(track, clip) {
    const bar = Math.max(1, Math.round(clip.start / barSec()) + 1);
    return `${track.name} · ${clip.name} · bar ${bar}`;
  }

  function midiClipSignature(clip, track) {
    return `${track.instrument}|${(clip.sourceDuration || 0).toFixed(4)}|${clip.notes.map((note) => `${note.midi},${note.start.toFixed(4)},${note.duration.toFixed(4)},${note.velocity}`).join(';')}`;
  }

  function cloneMidiBufferRecord(sourceId, name) {
    const source = getBufferRecord(sourceId);
    if (!source) return '';
    const copy = {
      ...source,
      id: newId('buf'),
      name: name || source.name,
      buffer: source.buffer,
      peaks: source.peaks
    };
    buffers.set(copy.id, copy);
    return copy.id;
  }

  function adoptMidiRenderSignatures() {
    midiRenderState.clear();
    for (const { track, clip } of listMidiClips()) {
      midiRenderState.set(clip.id, midiClipSignature(clip, track));
    }
  }

  async function renderMidiClipFor(track, clip, options = {}) {
    if (!track || !clip || clip.kind !== 'midi' || !audio.ctx) return;
    const rec = getBufferRecord(clip.bufferId);
    if (!rec) return;
    const signature = midiClipSignature(clip, track);
    if (!options.force && rec.origin === 'midi' && midiRenderState.get(clip.id) === signature) return;
    const token = (midiRenderTokens.get(clip.id) || 0) + 1;
    midiRenderTokens.set(clip.id, token);
    const sourceDuration = clampNum(clip.sourceDuration, MIDI_NOTE_MIN, MAX_FADE, Math.max(clip.offset + clip.duration, clip.duration));
    const buffer = await renderMidiSource(clip.notes, track.instrument, sourceDuration, audio.ctx.sampleRate);
    if (midiRenderTokens.get(clip.id) !== token) return;
    if (!getTrack(track.id) || !track.clips.some((item) => item.id === clip.id)) return;
    rec.buffer = buffer;
    rec.duration = buffer.duration;
    rec.peaks = computePeaks(buffer);
    rec.name = clip.name || rec.name;
    rec.bpm = project.bpm;
    rec.bpmConfidence = 1;
    rec.bpmSource = 'midi';
    rec.bpmStatus = 'ready';
    rec.origin = 'midi';
    rec.originDetail = getMidiInstrument(track.instrument).name;
    rec.fileInfo = null;
    rec.scanCtx = null;
    rec.scanError = '';
    clip.sourceDuration = buffer.duration;
    midiRenderState.set(clip.id, midiClipSignature(clip, track));
    savedBufferIds.delete(rec.id);
    markDirty();
    if (el.midiDialog && el.midiDialog.open && midiView.clipId === clip.id) drawMidiRoll();
  }

  async function syncMidiRenders() {
    for (const { track, clip } of listMidiClips()) {
      const rec = getBufferRecord(clip.bufferId);
      if (!rec) continue;
      if (midiRenderState.get(clip.id) === midiClipSignature(clip, track) && rec.origin === 'midi') continue;
      await renderMidiClipFor(track, clip);
    }
  }

  function queueMidiRender(clipId) {
    if (midiView.renderTimer) window.clearTimeout(midiView.renderTimer);
    midiView.renderTimer = window.setTimeout(() => {
      midiView.renderTimer = 0;
      syncMidiRenders().then(() => {
        if (!exporting) {
          renderTracks();
          scheduleOverviewRender();
        }
      }).catch((error) => console.error('[Studio] MIDI render failed', error));
    }, 130);
  }

  async function createMidiClipForTrack(track, options = {}) {
    const duration = clampNum(options.duration, CLIP_MIN, MAX_FADE, 4 * barSec());
    const sourceDuration = clampNum(options.sourceDuration || duration, duration, MAX_FADE, duration);
    const notes = normalizeMidiNotes(options.notes, sourceDuration);
    const name = options.name ? String(options.name).slice(0, 90) : `${getMidiInstrument(track.instrument).name} · ${Math.round(sourceDuration / barSec())} bars`;
    const rec = await createMidiBufferRecord(notes, track.instrument, sourceDuration, name);
    const clip = {
      id: newId('clip'),
      kind: 'midi',
      bufferId: rec.id,
      name,
      start: clampNum(options.start, 0, 1e7, 0),
      offset: 0,
      duration,
      sourceDuration,
      gain: clampNum(options.gain, 0, 1.5, 1),
      fadeIn: clampNum(options.fadeIn, 0, Math.min(MAX_FADE, duration), 0.005),
      fadeOut: clampNum(options.fadeOut, 0, Math.min(MAX_FADE, duration), 0.02),
      notes
    };
    midiRenderState.set(clip.id, midiClipSignature(clip, track));
    return clip;
  }

  async function addMidiTrackFromControls(options = {}) {
    if (recording) {
      showToast('Stop recording before adding a MIDI track.');
      return null;
    }
    if (!audio.ctx) {
      showToast('Web Audio is not available in this browser.');
      return null;
    }
    const instrument = normalizeMidiInstrument(options.instrument || (el.midiInstrument && el.midiInstrument.value));
    const bars = clampNum(options.bars || (el.midiNewBars && el.midiNewBars.value), 1, 64, 4);
    const start = nearestBar(options.start != null ? options.start : ui.position);
    const duration = bars * barSec();
    const trackLabel = options.name ? String(options.name).slice(0, 60) : getMidiInstrument(instrument).name;
    const track = makeMidiTrack(trackNameUnique(trackLabel), instrument, nextColorIndex());
    try {
      const clip = await createMidiClipForTrack(track, {
        name: options.clipName || `${bars}-bar MIDI`,
        start,
        duration,
        notes: options.notes || []
      });
      const ok = structuralChange('Add MIDI track', () => {
        project.tracks.push(track);
        project.modules.tracks[track.id] = true;
        track.clips.push(clip);
        ui.selectedTrackId = track.id;
        ui.selectedClipId = clip.id;
      }, { rebuild: true });
      if (!ok) return null;
      if (options.open !== false) {
        if (!el.midiDialog.open) openMidiStudio(clip.id);
        else loadMidiClip(clip.id, true);
      }
      if (options.silent !== true) showToast(`MIDI track added at bar ${Math.round(start / barSec()) + 1}.`, 'ok', 2200);
      return { track, clip };
    } catch (error) {
      console.error('[Studio] MIDI track creation failed', error);
      showToast('Could not render the MIDI track.', 'error', 4200);
      return null;
    }
  }

  async function addMidiClipToExistingTrack() {
    if (recording) {
      showToast('Stop recording before adding a MIDI clip.');
      return;
    }
    const found = currentMidiStudioClip();
    const selected = getSelectedTrack();
    const track = found ? found.track : (selected && selected.kind === 'midi' ? selected : null);
    if (!track || track.kind !== 'midi') {
      showToast('Select a MIDI track first, or create a new MIDI track.');
      return;
    }
    const bars = clampNum(el.midiNewBars && el.midiNewBars.value, 1, 32, 4);
    const duration = bars * barSec();
    const start = nearestBar(ui.position);
    try {
      const clip = await createMidiClipForTrack(track, {
        name: `${bars}-bar MIDI`,
        start,
        duration,
        notes: []
      });
      const ok = structuralChange('Add MIDI clip', () => {
        track.clips.push(clip);
        ui.selectedTrackId = track.id;
        ui.selectedClipId = clip.id;
      });
      if (!ok) return;
      if (el.midiDialog.open) loadMidiClip(clip.id, true);
      showToast(`New MIDI clip added at bar ${Math.round(start / barSec()) + 1}.`, 'ok', 2000);
    } catch (error) {
      console.error('[Studio] MIDI clip creation failed', error);
      showToast('Could not render the new MIDI clip.', 'error', 3600);
    }
  }

  async function setTrackInstrument(track, instrument) {
    if (!track || track.kind !== 'midi') return;
    const next = normalizeMidiInstrument(instrument);
    if (track.instrument === next) {
      if (el.midiInstrument) el.midiInstrument.value = next;
      if (el.trackInstrumentSelect) el.trackInstrumentSelect.value = next;
      return;
    }
    beginEdit();
    track.instrument = next;
    endEdit('Change MIDI instrument');
    if (el.midiInstrument) el.midiInstrument.value = next;
    if (el.trackInstrumentSelect) el.trackInstrumentSelect.value = next;
    for (const clip of track.clips) if (clip.kind === 'midi') queueMidiRender(clip.id);
    if (el.midiDialog && el.midiDialog.open && midiView.clipId && getMidiClipById(midiView.clipId)) drawMidiRoll();
  }

  function collectMidiExportTracks() {
    const out = [];
    for (const track of project.tracks) {
      const notes = [];
      for (const clip of track.clips) {
        if (clip.kind !== 'midi') continue;
        const windowStart = clip.offset;
        const windowEnd = clip.offset + clip.duration;
        for (const note of clip.notes || []) {
          const noteEnd = note.start + note.duration;
          const start = Math.max(note.start, windowStart);
          const end = Math.min(noteEnd, windowEnd);
          if (end <= start + 0.0005) continue;
          notes.push({
            midi: note.midi,
            velocity: note.velocity,
            startSeconds: clip.start + (start - clip.offset),
            durationSeconds: Math.max(MIDI_NOTE_MIN, end - start)
          });
        }
      }
      if (!notes.length) continue;
      const instrument = getMidiInstrument(track.instrument);
      out.push({
        name: track.name,
        instrument: track.instrument,
        gmProgram: instrument.gm,
        notes: notes.sort((a, b) => a.startSeconds - b.startSeconds || a.midi - b.midi)
      });
    }
    return out;
  }

  function buildMidiExport() {
    if (!window.MidiFile || typeof window.MidiFile.write !== 'function') throw new Error('The MIDI file library is not loaded.');
    const tracks = collectMidiExportTracks();
    if (!tracks.length) throw new Error('There are no MIDI notes to export.');
    const bytes = window.MidiFile.write({
      bpm: project.bpm,
      beatsPerBar: project.beatsPerBar,
      ticksPerQuarter: 480,
      tracks
    });
    return { bytes, tracks, filename: `${slugify(project.name)}.mid` };
  }

  function exportMidiFile() {
    try {
      const result = buildMidiExport();
      downloadBlob(new Blob([result.bytes], { type: 'audio/midi' }), result.filename);
      showToast(`MIDI file exported: ${result.filename} (${result.tracks.length} track${result.tracks.length === 1 ? '' : 's'}).`, 'ok', 3200);
    } catch (error) {
      showToast(error.message || 'No MIDI was exported.', 'error', 3600);
    }
  }

  async function importMidiFile(file) {
    if (!file) return;
    if (recording) {
      showToast('Stop recording before importing MIDI.');
      return;
    }
    if (!window.MidiFile || typeof window.MidiFile.parse !== 'function') {
      showToast('The MIDI file library did not load.', 'error', 4200);
      return;
    }
    if (importBusy || exporting) {
      showToast('Wait for the current import or export to finish.');
      return;
    }
    importBusy = true;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = window.MidiFile.parse(bytes);
      const groups = (parsed.tracks || []).filter((group) => group.notes && group.notes.length);
      if (!groups.length) throw new Error('No playable note events were found in that MIDI file.');
      const taken = new Set(project.tracks.map((track) => track.name));
      const uniqueName = (base) => {
        const candidate = String(base || 'MIDI').slice(0, 60);
        if (!taken.has(candidate)) {
          taken.add(candidate);
          return candidate;
        }
        let n = 2;
        while (taken.has(`${candidate} ${n}`)) n += 1;
        const name = `${candidate} ${n}`;
        taken.add(name);
        return name;
      };
      const additions = [];
      for (const group of groups) {
        const instrument = midiInstrumentForGmProgram(group.program, group.channel);
        const minStart = Math.min(...group.notes.map((note) => note.startSeconds));
        const maxEnd = Math.max(...group.notes.map((note) => note.startSeconds + note.durationSeconds));
        const sourceDuration = Math.max(MIDI_NOTE_MIN, maxEnd - minStart);
        const notes = normalizeMidiNotes(group.notes.map((note) => ({
          midi: note.midi,
          start: Math.max(0, note.startSeconds - minStart),
          duration: note.durationSeconds,
          velocity: note.velocity
        })), sourceDuration);
        const track = makeMidiTrack(uniqueName(group.name), instrument, nextColorIndex());
        const clip = await createMidiClipForTrack(track, {
          name: 'Imported MIDI',
          start: Math.max(0, minStart),
          duration: sourceDuration,
          sourceDuration,
          notes
        });
        additions.push({ track, clip });
      }
      const noContent = project.tracks.every((track) => track.clips.length === 0);
      const nextBpm = parsed.bpm >= 40 && parsed.bpm <= 240 ? parsed.bpm : project.bpm;
      const ts = parsed.timeSignature || {};
      const nextMeter = [3, 4, 5, 6].includes(Number(ts.numerator)) ? Number(ts.numerator) : project.beatsPerBar;
      const ok = structuralChange('Import MIDI', () => {
        if (noContent) {
          project.bpm = nextBpm;
          project.beatsPerBar = nextMeter;
        }
        for (const entry of additions) {
          project.tracks.push(entry.track);
          project.modules.tracks[entry.track.id] = true;
          entry.track.clips.push(entry.clip);
        }
        const first = additions[0];
        ui.selectedTrackId = first.track.id;
        ui.selectedClipId = first.clip.id;
      }, { rebuild: true });
      if (!ok) return;
      if (noContent) {
        for (const entry of additions) {
          const rec = getBufferRecord(entry.clip.bufferId);
          if (rec) {
            rec.bpm = project.bpm;
            rec.bpmConfidence = 1;
            rec.bpmSource = 'midi';
            savedBufferIds.delete(rec.id);
          }
        }
        markDirty();
      }
      adoptMidiRenderSignatures();
      if (el.midiDialog.open) loadMidiClip(additions[0].clip.id, true);
      showToast(`Imported ${additions.length} MIDI track${additions.length === 1 ? '' : 's'}${noContent ? ` at ${formatBpmValue(project.bpm)} BPM` : ''}.`, 'ok', 3600);
    } catch (error) {
      console.error('[Studio] MIDI import failed', error);
      showToast(`Could not import MIDI: ${error.message || 'invalid file'}`, 'error', 5200);
    } finally {
      importBusy = false;
      if (el.midiImportInput) el.midiImportInput.value = '';
    }
  }

  // ------------------------------------------------------------
  // MIDI Studio: dialog, piano roll, input, and audition
  // ------------------------------------------------------------
  function ensureMidiPreviewBus() {
    if (!audio.ctx) return null;
    if (!midiPreviewBus) {
      midiPreviewBus = audio.ctx.createGain();
      midiPreviewBus.gain.value = 0.72;
      midiPreviewBus.connect(audio.ctx.destination);
    }
    return midiPreviewBus;
  }

  function previewMidiNote(track, note, durationOverride) {
    if (!audio.ctx || !track || !note) return;
    if (audio.ctx.state === 'suspended') {
      audio.ctx.resume().catch(() => {});
    }
    const bus = ensureMidiPreviewBus();
    if (!bus) return;
    if (!midiPreviewNoise) midiPreviewNoise = makeNoiseBuffer(audio.ctx, 2);
    const instrument = getMidiInstrument(track.instrument);
    const duration = Math.max(0.05, durationOverride != null ? durationOverride : Math.min(1.2, note.duration || 0.4));
    scheduleMidiNoteVoice(
      audio.ctx,
      bus,
      { midi: note.midi, velocity: note.velocity || 100, duration },
      track.instrument,
      audio.ctx.currentTime + 0.01,
      duration,
      note.velocity || 100,
      instrument.kind === 'drums' ? midiPreviewNoise : null
    );
  }

  function stopMidiAudition() {
    if (!midiAudition) return;
    const playing = midiAudition;
    midiAudition = null;
    try { playing.source.stop(); } catch (error) { /* already stopped */ }
    try { playing.source.disconnect(); } catch (error) { /* no-op */ }
    try { playing.gain.disconnect(); } catch (error) { /* no-op */ }
    if (midiPlayheadFrame) {
      cancelAnimationFrame(midiPlayheadFrame);
      midiPlayheadFrame = 0;
    }
    if (el.midiAuditionBtn) {
      el.midiAuditionBtn.setAttribute('aria-pressed', 'false');
      el.midiAuditionBtn.textContent = 'Audition';
    }
  }

  function auditionPosition() {
    if (!midiAudition || !audio.ctx) return null;
    const elapsed = audio.ctx.currentTime - midiAudition.startTime;
    if (elapsed < 0 || elapsed > midiAudition.duration) return null;
    return midiAudition.offset + elapsed;
  }

  function animateMidiPlayhead() {
    midiPlayheadFrame = 0;
    if (!midiAudition || !el.midiDialog || !el.midiDialog.open) {
      if (midiAudition) stopMidiAudition();
      return;
    }
    if (midiView.clipId === midiAudition.clipId) drawMidiRoll();
    if (audio.ctx.currentTime - midiAudition.startTime >= midiAudition.duration + 0.04) {
      stopMidiAudition();
      return;
    }
    midiPlayheadFrame = requestAnimationFrame(animateMidiPlayhead);
  }

  async function toggleMidiAudition() {
    if (midiAudition) {
      stopMidiAudition();
      return;
    }
    const found = currentMidiStudioClip();
    if (!found || !audio.ctx) return;
    try {
      if (audio.ctx.state === 'suspended') await audio.ctx.resume();
      await renderMidiClipFor(found.track, found.clip);
      const rec = getBufferRecord(found.clip.bufferId);
      if (!rec) {
        showToast('This MIDI clip has no rendered audio yet.', 'error', 3200);
        return;
      }
      const source = audio.ctx.createBufferSource();
      source.buffer = rec.buffer;
      const gain = audio.ctx.createGain();
      gain.gain.value = 0.9;
      source.connect(gain);
      gain.connect(audio.ctx.destination);
      const when = audio.ctx.currentTime + 0.035;
      source.start(when, found.clip.offset, found.clip.duration);
      midiAudition = {
        source,
        gain,
        clipId: found.clip.id,
        startTime: when,
        offset: found.clip.offset,
        duration: found.clip.duration
      };
      source.onended = () => {
        if (midiAudition && midiAudition.source === source) {
          midiAudition = null;
          if (el.midiAuditionBtn) {
            el.midiAuditionBtn.setAttribute('aria-pressed', 'false');
            el.midiAuditionBtn.textContent = 'Audition';
          }
          if (el.midiDialog && el.midiDialog.open) drawMidiRoll();
        }
        try { source.disconnect(); } catch (error) { /* no-op */ }
        try { gain.disconnect(); } catch (error) { /* no-op */ }
      };
      if (el.midiAuditionBtn) {
        el.midiAuditionBtn.setAttribute('aria-pressed', 'true');
        el.midiAuditionBtn.textContent = 'Stop audition';
      }
      drawMidiRoll();
      midiPlayheadFrame = requestAnimationFrame(animateMidiPlayhead);
    } catch (error) {
      console.error('[Studio] MIDI audition failed', error);
      showToast('Could not audition this MIDI clip.', 'error', 3600);
    }
  }

  function currentMidiStudioClip() {
    return getMidiClipById(midiView.clipId);
  }

  function getSelectedMidiNote() {
    const found = currentMidiStudioClip();
    if (!found) return null;
    return found.clip.notes.find((note) => note.id === midiView.selectedNoteId) || null;
  }

  function midiSnapBeats() {
    if (!el.midiSnap) return 0.5;
    if (el.midiSnap.value === 'off') return 0;
    const value = parseFloat(el.midiSnap.value);
    return Number.isFinite(value) && value > 0 ? value : 0.5;
  }

  function snapMidiTime(time) {
    const step = midiSnapBeats() * beatSec();
    if (!step) return Math.max(0, time);
    return Math.max(0, Math.round(time / step) * step);
  }

  function midiPitchAtY(y) {
    const row = Math.floor((y - midiView.rulerHeight) / midiView.rowHeight);
    return midiView.high - row;
  }

  function midiRowLabel(midi, instrument) {
    if (instrument && instrument.kind === 'drums') {
      const lane = midiDrumLane(midi);
      if (midi === 36 || midi === 35) return 'Kick';
      if (midi === 38 || midi === 40) return 'Snare';
      if (midi === 39) return 'Clap';
      if (midi === 42 || midi === 44) return 'Closed hat';
      if (midi === 46 || midi === 49) return 'Open hat';
      return lane === 'closedHat' ? '' : lane;
    }
    return midi % 12 === 0 ? midiToName(midi) : '';
  }

  function populateMidiClipSelect() {
    if (!el.midiClipSelect) return;
    const clips = listMidiClips();
    if (!clips.length) {
      el.midiClipSelect.innerHTML = '<option value="">No MIDI clips</option>';
      el.midiClipSelect.disabled = true;
      return;
    }
    el.midiClipSelect.disabled = false;
    el.midiClipSelect.innerHTML = clips.map(({ track, clip }) => `<option value="${escapeHtml(clip.id)}">${escapeHtml(midiExportClipTitle(track, clip))}</option>`).join('');
    if (midiView.clipId && clips.some(({ clip }) => clip.id === midiView.clipId)) el.midiClipSelect.value = midiView.clipId;
  }

  function updateMidiSelectionFields() {
    const found = currentMidiStudioClip();
    const note = getSelectedMidiNote();
    const has = !!(found && note);
    if (el.midiNoteCount && found) el.midiNoteCount.textContent = `${found.clip.notes.length} note${found.clip.notes.length === 1 ? '' : 's'}`;
    if (el.midiSelectedLabel) {
      el.midiSelectedLabel.textContent = has
        ? `${midiToName(note.midi)} · MIDI ${note.midi} · velocity ${note.velocity}`
        : 'No note selected';
    }
    const fields = [el.midiNotePitch, el.midiNoteStart, el.midiNoteLength, el.midiNoteVelocity];
    for (const field of fields) if (field) field.disabled = !has;
    if (el.midiDeleteNoteBtn) el.midiDeleteNoteBtn.disabled = !has;
    if (!has) return;
    const beat = beatSec();
    if (el.midiNotePitch) el.midiNotePitch.value = String(note.midi);
    if (el.midiNoteStart) el.midiNoteStart.value = String(Math.round((note.start / beat) * 100) / 100);
    if (el.midiNoteLength) el.midiNoteLength.value = String(Math.round((note.duration / beat) * 100) / 100);
    if (el.midiNoteVelocity) el.midiNoteVelocity.value = String(note.velocity);
  }

  function refreshMidiStudio() {
    populateMidiInstrumentSelects();
    if (!el.midiDialog) return;
    const found = getMidiClipById(midiView.clipId);
    if (!found) midiView.clipId = null;
    if (el.midiClipSelect) {
      populateMidiClipSelect();
      if (found) el.midiClipSelect.value = found.clip.id;
    }
    if (el.midiEmpty) el.midiEmpty.hidden = !!found;
    if (el.midiEditor) el.midiEditor.hidden = !found;
    if (el.midiExportBtn) el.midiExportBtn.disabled = !listMidiClips().length;
    if (!found) {
      if (el.midiNoteCount) el.midiNoteCount.textContent = '0 notes';
      updateMidiSelectionFields();
      return;
    }
    const { track, clip } = found;
    if (el.midiInstrument) el.midiInstrument.value = track.instrument;
    if (el.trackInstrumentSelect) el.trackInstrumentSelect.value = track.instrument;
    if (el.midiNoteCount) el.midiNoteCount.textContent = `${clip.notes.length} note${clip.notes.length === 1 ? '' : 's'}`;
    if (midiView.selectedNoteId && !clip.notes.some((note) => note.id === midiView.selectedNoteId)) midiView.selectedNoteId = null;
    updateMidiSelectionFields();
    window.requestAnimationFrame(() => {
      drawMidiRoll();
      if (!midiView.dialogScrolled) {
        midiView.dialogScrolled = true;
        const centerY = midiView.rulerHeight + (midiView.high - 60) * midiView.rowHeight;
        el.midiRollWrap.scrollTop = Math.max(0, centerY - Math.max(80, el.midiRollWrap.clientHeight / 2) + midiView.rowHeight * 3);
      }
    });
  }

  function loadMidiClip(clipId, selectInProject = true) {
    const found = getMidiClipById(clipId);
    if (!found) return;
    stopMidiAudition();
    midiView.clipId = found.clip.id;
    midiView.selectedNoteId = null;
    midiView.dialogScrolled = false;
    if (selectInProject) {
      ui.selectedTrackId = found.track.id;
      ui.selectedClipId = found.clip.id;
      updateSelectionUI();
      updateInspector();
    }
    refreshMidiStudio();
  }

  function openMidiStudio(preferredClipId) {
    if (recording) {
      showToast('Stop recording before opening MIDI Studio.');
      return;
    }
    if (!el.midiDialog) return;
    if (audio.transport.playing) stopTransportAt(currentPosition());
    stopMidiAudition();
    populateMidiInstrumentSelects();
    const found = (preferredClipId && getMidiClipById(preferredClipId)) || getSelectedMidiClip() || listMidiClips()[0] || null;
    midiView.clipId = found ? found.clip.id : null;
    midiView.selectedNoteId = null;
    midiView.dialogScrolled = false;
    if (!el.midiDialog.open) el.midiDialog.showModal();
    refreshMidiStudio();
    if (el.midiCanvas) window.setTimeout(() => el.midiCanvas.focus(), 30);
  }

  function midiRollMetrics() {
    const found = currentMidiStudioClip();
    if (!found) return null;
    const { clip } = found;
    const beat = beatSec();
    const beatsVisible = Math.max(0.25, clip.duration / beat);
    const fitWidth = Math.max(300, (el.midiRollWrap ? el.midiRollWrap.clientWidth : 900) - midiView.keyWidth - 14);
    midiView.pxPerBeat = clamp(fitWidth / Math.max(1, beatsVisible), 12, 72);
    const pxPerSec = midiView.pxPerBeat / beat;
    const gridW = Math.max(220, Math.ceil(beatsVisible * midiView.pxPerBeat));
    return {
      ...found,
      pxPerSec,
      gridW,
      width: midiView.keyWidth + gridW,
      height: midiView.rulerHeight + (midiView.high - midiView.low + 1) * midiView.rowHeight,
      windowStart: clip.offset,
      windowEnd: clip.offset + clip.duration
    };
  }

  function midiRoundedRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawMidiRoll() {
    const metrics = midiRollMetrics();
    const canvas = el.midiCanvas;
    if (!metrics || !canvas || !el.midiDialog || !el.midiDialog.open) return;
    const { clip, track, pxPerSec, gridW, width, height } = metrics;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#060b10';
    ctx.fillRect(0, 0, width, height);
    const instrument = getMidiInstrument(track.instrument);
    const rowHeight = midiView.rowHeight;
    const rows = midiView.high - midiView.low + 1;
    const gridX = midiView.keyWidth;
    const top = midiView.rulerHeight;
    for (let i = 0; i < rows; i += 1) {
      const midi = midiView.high - i;
      const y = top + i * rowHeight;
      const blackKey = [1, 3, 6, 8, 10].includes(midi % 12);
      ctx.fillStyle = blackKey ? '#080d13' : '#0f1822';
      ctx.fillRect(gridX, y, gridW, rowHeight);
      ctx.fillStyle = blackKey ? '#03070b' : '#1d2c3a';
      ctx.fillRect(0, y, midiView.keyWidth, rowHeight);
      ctx.fillStyle = 'rgba(160, 184, 208, 0.08)';
      ctx.fillRect(gridX, y + rowHeight - 1, gridW, 1);
      const label = midiRowLabel(midi, instrument);
      if (label) {
        ctx.fillStyle = instrument.kind === 'drums' ? '#d7c39f' : (blackKey ? '#8b9caf' : '#e2edf8');
        ctx.font = instrument.kind === 'drums' ? '600 7px ui-monospace, monospace' : '600 8px ui-monospace, monospace';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 4, y + rowHeight / 2 + 0.5);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, y + rowHeight - 1, midiView.keyWidth, 1);
    }
    ctx.fillStyle = '#0b1219';
    ctx.fillRect(0, 0, width, top);
    ctx.fillStyle = 'rgba(228,174,97,0.35)';
    ctx.fillRect(0, top - 1, width, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(gridX - 1, 0, 1, height);
    const beat = beatSec();
    const bar = barSec();
    const snap = midiSnapBeats();
    const firstBeat = Math.floor(metrics.windowStart / beat) - 1;
    const lastBeat = Math.ceil(metrics.windowEnd / beat) + 1;
    if (snap > 0 && snap < 1) {
      const sub = snap * beat;
      const firstSub = Math.floor(metrics.windowStart / sub) - 1;
      const lastSub = Math.ceil(metrics.windowEnd / sub) + 1;
      ctx.strokeStyle = 'rgba(115, 143, 170, 0.07)';
      ctx.lineWidth = 1;
      for (let n = firstSub; n <= lastSub; n += 1) {
        const time = n * sub;
        if (Math.abs(time / beat - Math.round(time / beat)) < 0.001) continue;
        const x = Math.round(gridX + (time - metrics.windowStart) * pxPerSec) + 0.5;
        if (x < gridX || x > width) continue;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
    }
    for (let n = firstBeat; n <= lastBeat; n += 1) {
      const time = n * beat;
      const x = gridX + (time - metrics.windowStart) * pxPerSec;
      if (x < gridX - 1 || x > width + 1) continue;
      const isBar = ((n % project.beatsPerBar) + project.beatsPerBar) % project.beatsPerBar === 0;
      ctx.strokeStyle = isBar ? 'rgba(228, 174, 97, 0.28)' : 'rgba(120, 150, 180, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, top);
      ctx.lineTo(Math.round(x) + 0.5, height);
      ctx.stroke();
      if (isBar) {
        ctx.fillStyle = '#9babbc';
        ctx.font = '600 8px ui-monospace, monospace';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(Math.floor(n / project.beatsPerBar) + 1), Math.round(x) + 4, top / 2 + 1);
      }
    }
    const selected = midiView.selectedNoteId;
    const notes = clip.notes.slice().sort((a, b) => a.start - b.start || a.midi - b.midi);
    for (const note of notes) {
      if (note.midi < midiView.low || note.midi > midiView.high) continue;
      const x = gridX + (note.start - metrics.windowStart) * pxPerSec;
      const noteWidth = Math.max(2, note.duration * pxPerSec);
      if (x > width || x + noteWidth < gridX) continue;
      const y = top + (midiView.high - note.midi) * rowHeight + 1;
      const noteHeight = rowHeight - 2;
      ctx.save();
      ctx.globalAlpha = 0.42 + 0.58 * (clampNum(note.velocity, 1, 127, 100) / 127);
      ctx.fillStyle = track.color || '#e4ae61';
      midiRoundedRect(ctx, x, y, noteWidth, noteHeight, 2);
      ctx.fill();
      ctx.restore();
      if (note.id === selected) {
        ctx.strokeStyle = '#fff1d6';
        ctx.lineWidth = 1.4;
        midiRoundedRect(ctx, x + 0.5, y + 0.5, Math.max(1, noteWidth - 1), Math.max(1, noteHeight - 1), 2);
        ctx.stroke();
      }
      if (noteWidth > 24) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, noteWidth, noteHeight);
        ctx.clip();
        ctx.fillStyle = 'rgba(8, 12, 16, 0.82)';
        ctx.font = '600 7px ui-monospace, monospace';
        ctx.textBaseline = 'middle';
        ctx.fillText(instrument.kind === 'drums' ? midiDrumLane(note.midi) : midiToName(note.midi), x + 3, y + noteHeight / 2 + 0.5);
        ctx.restore();
      }
    }
    const play = auditionPosition();
    if (play != null && midiAudition && midiAudition.clipId === clip.id) {
      const x = gridX + (play - metrics.windowStart) * pxPerSec;
      if (x >= gridX && x <= width) {
        ctx.strokeStyle = '#8ef0e8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, top);
        ctx.lineTo(Math.round(x) + 0.5, height);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(8, 12, 16, 0.25)';
    ctx.fillRect(0, 0, 0, 0);
  }

  function midiHitNote(x, y, metrics) {
    const found = currentMidiStudioClip();
    if (!found) return null;
    const gridX = midiView.keyWidth;
    const top = midiView.rulerHeight;
    if (x < gridX || y < top) return null;
    const notes = found.clip.notes.slice().sort((a, b) => b.start - a.start);
    for (const note of notes) {
      if (note.midi < midiView.low || note.midi > midiView.high) continue;
      const nx = gridX + (note.start - metrics.windowStart) * metrics.pxPerSec;
      const nw = Math.max(2, note.duration * metrics.pxPerSec);
      const ny = top + (midiView.high - note.midi) * midiView.rowHeight + 1;
      const nh = midiView.rowHeight - 2;
      if (x < Math.max(gridX, nx) || x > nx + nw || y < ny || y > ny + nh) continue;
      let mode = 'move';
      if (x <= nx + 6) mode = 'resize-left';
      else if (x >= nx + nw - 6) mode = 'resize-right';
      return { note, mode };
    }
    return null;
  }

  function midiSetNotePayload(note, patch) {
    const before = { start: note.start, duration: note.duration, midi: note.midi };
    const found = currentMidiStudioClip();
    const sourceMax = found ? Math.max(MIDI_NOTE_MIN, found.clip.sourceDuration || found.clip.duration) : 1e7;
    Object.assign(note, patch);
    note.start = clampNum(note.start, 0, Math.max(0, sourceMax - MIDI_NOTE_MIN), before.start);
    note.duration = clampNum(note.duration, MIDI_NOTE_MIN, Math.max(MIDI_NOTE_MIN, sourceMax - note.start), before.duration);
    note.midi = Math.round(clampNum(note.midi, 0, 127, before.midi));
    note.velocity = Math.round(clampNum(note.velocity, 1, 127, note.velocity || 100));
  }

  function beginMidiDrag(event, hit, note, metrics) {
    const found = currentMidiStudioClip();
    if (!found) return;
    if (hit) {
      midiView.selectedNoteId = note.id;
      beginEdit();
      midiView.drag = {
        pointerId: event.pointerId,
        mode: hit.mode,
        noteId: note.id,
        startX: event.clientX,
        startY: event.clientY,
        orig: { start: note.start, duration: note.duration, midi: note.midi },
        clipId: found.clip.id
      };
      previewMidiNote(found.track, note);
    } else {
      const gridX = midiView.keyWidth;
      const local = (event.clientX - metrics.clipRect.left - gridX) / metrics.pxPerSec;
      const sourceTime = metrics.windowStart + Math.max(0, local);
      const start = clamp(snapMidiTime(sourceTime), metrics.windowStart, Math.max(metrics.windowStart, metrics.windowEnd - MIDI_NOTE_MIN));
      const pitch = clamp(midiPitchAtY(event.clientY - metrics.clipRect.top), midiView.low, midiView.high);
      const snapBeats = midiSnapBeats() || 0.5;
      const duration = Math.min(snapBeats * beatSec(), Math.max(MIDI_NOTE_MIN, metrics.windowEnd - start));
      const newNote = {
        id: newId('note'),
        midi: pitch,
        start,
        duration: Math.max(MIDI_NOTE_MIN, duration),
        velocity: 100
      };
      beginEdit();
      found.clip.notes.push(newNote);
      midiView.selectedNoteId = newNote.id;
      midiView.drag = {
        pointerId: event.pointerId,
        mode: 'create',
        noteId: newNote.id,
        startX: event.clientX,
        startY: event.clientY,
        orig: { start: newNote.start, duration: newNote.duration, midi: newNote.midi },
        clipId: found.clip.id
      };
      previewMidiNote(found.track, newNote);
    }
    try { el.midiCanvas.setPointerCapture(event.pointerId); } catch (error) { /* no-op */ }
    updateMidiSelectionFields();
    drawMidiRoll();
  }

  function handleMidiPointerDown(event) {
    if (event.button !== 0) return;
    const metrics = midiRollMetrics();
    const found = currentMidiStudioClip();
    const canvas = el.midiCanvas;
    if (!metrics || !found || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    metrics.clipRect = rect;
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x < midiView.keyWidth) {
      if (y >= midiView.rulerHeight) {
        const pitch = midiPitchAtY(y);
        if (pitch >= midiView.low && pitch <= midiView.high) {
          previewMidiNote(found.track, { midi: pitch, velocity: 100, duration: 0.35 }, 0.35);
        }
      }
      return;
    }
    if (y < midiView.rulerHeight) return;
    event.preventDefault();
    stopMidiAudition();
    const hit = midiHitNote(x, y, metrics);
    if (hit) {
      if (midiView.selectedNoteId !== hit.note.id) {
        midiView.selectedNoteId = hit.note.id;
        updateMidiSelectionFields();
        drawMidiRoll();
      }
      beginMidiDrag(event, hit, hit.note, metrics);
      return;
    }
    beginMidiDrag(event, null, null, metrics);
  }

  function handleMidiPointerMove(event) {
    if (!midiView.drag) return;
    if (event.pointerId !== midiView.drag.pointerId) return;
    const found = getMidiClipById(midiView.drag.clipId);
    if (!found) return;
    const note = found.clip.notes.find((item) => item.id === midiView.drag.noteId);
    if (!note) return;
    const metrics = midiRollMetrics();
    if (!metrics) return;
    const dx = event.clientX - midiView.drag.startX;
    const dy = event.clientY - midiView.drag.startY;
    const orig = midiView.drag.orig;
    const snap = midiSnapBeats();
    if (midiView.drag.mode === 'create' || midiView.drag.mode === 'resize-right') {
      const rawEnd = orig.start + (midiView.drag.mode === 'create' ? orig.duration : orig.duration) + dx / metrics.pxPerSec;
      let end = snap ? snapMidiTime(rawEnd) : rawEnd;
      end = clamp(end, orig.start + MIDI_NOTE_MIN, metrics.windowEnd);
      midiSetNotePayload(note, { start: orig.start, duration: end - orig.start, midi: orig.midi });
    } else if (midiView.drag.mode === 'resize-left') {
      let start = snap ? snapMidiTime(orig.start + dx / metrics.pxPerSec) : orig.start + dx / metrics.pxPerSec;
      const end = orig.start + orig.duration;
      start = clamp(start, metrics.windowStart, end - MIDI_NOTE_MIN);
      midiSetNotePayload(note, { start, duration: end - start, midi: orig.midi });
    } else {
      const rawStart = orig.start + dx / metrics.pxPerSec;
      let start = snap ? snapMidiTime(rawStart) : rawStart;
      start = clamp(start, metrics.windowStart, Math.max(metrics.windowStart, metrics.windowEnd - orig.duration));
      const pitch = clamp(orig.midi - Math.round(dy / midiView.rowHeight), midiView.low, midiView.high);
      midiSetNotePayload(note, { start, duration: orig.duration, midi: pitch });
    }
    updateMidiSelectionFields();
    drawMidiRoll();
  }

  function finishMidiDrag(event) {
    if (!midiView.drag) return;
    if (event && event.pointerId != null && event.pointerId !== midiView.drag.pointerId) return;
    const drag = midiView.drag;
    const found = getMidiClipById(drag.clipId);
    midiView.drag = null;
    try { if (el.midiCanvas) el.midiCanvas.releasePointerCapture(drag.pointerId); } catch (error) { /* no-op */ }
    if (!found) return;
    const note = found.clip.notes.find((item) => item.id === drag.noteId);
    if (!note) {
      endEdit('Edit MIDI notes');
      return;
    }
    endEdit(drag.mode === 'create' ? 'Add MIDI note' : drag.mode === 'move' ? 'Move MIDI note' : 'Resize MIDI note');
    previewMidiNote(found.track, note);
    queueMidiRender(found.clip.id);
    updateMidiSelectionFields();
    drawMidiRoll();
  }

  function deleteMidiSelectedNote() {
    const found = currentMidiStudioClip();
    const note = getSelectedMidiNote();
    if (!found || !note) return;
    beginEdit();
    found.clip.notes = found.clip.notes.filter((item) => item.id !== note.id);
    midiView.selectedNoteId = null;
    endEdit('Delete MIDI note');
    queueMidiRender(found.clip.id);
    updateMidiSelectionFields();
    drawMidiRoll();
  }

  function quantizeMidiNotes() {
    const found = currentMidiStudioClip();
    if (!found) return;
    const snap = midiSnapBeats();
    if (!snap) {
      showToast('Choose a snap grid before quantizing.');
      return;
    }
    const step = snap * beatSec();
    beginEdit();
    const sourceMax = found.clip.sourceDuration || found.clip.duration;
    for (const note of found.clip.notes) {
      const start = clamp(Math.round(note.start / step) * step, 0, Math.max(0, sourceMax - MIDI_NOTE_MIN));
      const duration = clamp(Math.max(step, Math.round(note.duration / step) * step), MIDI_NOTE_MIN, Math.max(MIDI_NOTE_MIN, sourceMax - start));
      midiSetNotePayload(note, { start, duration });
    }
    endEdit('Quantize MIDI notes');
    queueMidiRender(found.clip.id);
    updateMidiSelectionFields();
    drawMidiRoll();
    showToast(`Quantized to ${el.midiSnap.options[el.midiSnap.selectedIndex].textContent}.`, 'ok', 1800);
  }

  function bindMidiNoteField(input, handler) {
    if (!input) return;
    input.addEventListener('change', () => {
      const found = currentMidiStudioClip();
      const note = getSelectedMidiNote();
      if (!found || !note) return;
      const raw = parseFloat(input.value);
      if (!Number.isFinite(raw)) {
        updateMidiSelectionFields();
        return;
      }
      beginEdit();
      handler(found, note, raw);
      endEdit('Edit MIDI note');
      queueMidiRender(found.clip.id);
      updateMidiSelectionFields();
      drawMidiRoll();
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        input.blur();
      }
    });
  }

  function updateMidiChannelSection(track, clip) {
    if (!el.midiChannelSection) return;
    const isMidi = !!(track && (track.kind === 'midi' || (clip && clip.kind === 'midi')));
    el.midiChannelSection.hidden = !isMidi;
    if (!isMidi) return;
    populateMidiInstrumentSelects();
    if (el.trackInstrumentSelect) el.trackInstrumentSelect.value = track.instrument || MIDI_DEFAULT_INSTRUMENT;
    if (el.editMidiClipBtn) {
      el.editMidiClipBtn.disabled = !track;
      el.editMidiClipBtn.textContent = track && track.clips.some((item) => item.kind === 'midi') ? 'Open MIDI' : 'New MIDI';
    }
    if (el.midiChannelNote) {
      el.midiChannelNote.textContent = track && track.clips.some((item) => item.kind === 'midi')
        ? `${getMidiInstrument(track.instrument).name}. Open MIDI Studio to edit notes, change instrument, or export a .mid file.`
        : 'This MIDI track has no clip yet. Open MIDI Studio to create one.';
    }
  }

  function openMidiHelp() {
    if (!el.helpDialog || !el.helpDialog.open) {
      if (el.helpBtn) el.helpBtn.click();
    }
    const section = document.getElementById('help-midi');
    if (section) {
      window.setTimeout(() => section.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
    }
  }

  function midiInputOptions(access) {
    if (!el.midiInputSelect) return;
    const previous = el.midiInputSelect.value;
    const options = ['<option value="">Off</option>', '<option value="__enable__">Enable MIDI input…</option>'];
    if (access) {
      for (const input of access.inputs.values()) {
        options.push(`<option value="${escapeHtml(input.id)}">${escapeHtml(input.name || 'MIDI input')}</option>`);
      }
    }
    el.midiInputSelect.innerHTML = options.join('');
    if (previous && Array.from(el.midiInputSelect.options).some((option) => option.value === previous)) el.midiInputSelect.value = previous;
    if (el.midiInputStatus) el.midiInputStatus.textContent = access ? 'Selected input is monitored for auditioning.' : 'No MIDI input enabled';
  }

  function detachMidiInput() {
    if (!midiInputAccess) return;
    for (const [id, handler] of midiInputHandlers) {
      const input = midiInputAccess.inputs.get(id);
      if (input && input.onmidimessage === handler) input.onmidimessage = null;
    }
    midiInputHandlers.clear();
  }

  function attachMidiInput(inputId) {
    detachMidiInput();
    if (!inputId || !midiInputAccess) {
      if (el.midiInputStatus) el.midiInputStatus.textContent = 'No MIDI input enabled';
      return;
    }
    const input = midiInputAccess.inputs.get(inputId);
    if (!input) return;
    const handler = (event) => {
      const data = event.data || [];
      const status = data[0] & 0xf0;
      const noteNumber = data[1] & 0x7f;
      const velocity = data[2] & 0x7f;
      if (status === 0x90 && velocity > 0) {
        const found = currentMidiStudioClip() || getSelectedMidiClip();
        if (found) previewMidiNote(found.track, { midi: noteNumber, velocity, duration: 0.45 }, 0.45);
      }
    };
    input.onmidimessage = handler;
    midiInputHandlers.set(inputId, handler);
    if (el.midiInputStatus) el.midiInputStatus.textContent = `Listening: ${input.name || 'MIDI input'}`;
  }

  async function enableMidiInput() {
    if (!navigator.requestMIDIAccess) {
      if (el.midiInputStatus) el.midiInputStatus.textContent = 'Web MIDI is not available in this browser.';
      showToast('This browser does not expose Web MIDI input.', '', 3400);
      return;
    }
    try {
      midiInputAccess = await navigator.requestMIDIAccess({ sysex: false });
      midiInputAccess.onstatechange = () => midiInputOptions(midiInputAccess);
      midiInputOptions(midiInputAccess);
      const first = Array.from(midiInputAccess.inputs.values())[0];
      if (first) {
        if (el.midiInputSelect) el.midiInputSelect.value = first.id;
        attachMidiInput(first.id);
      } else if (el.midiInputStatus) {
        el.midiInputStatus.textContent = 'MIDI access enabled; no input devices found.';
      }
    } catch (error) {
      midiInputAccess = null;
      midiInputOptions(null);
      if (el.midiInputStatus) el.midiInputStatus.textContent = 'MIDI permission was not granted.';
      showToast('MIDI input permission was not granted.', '', 3200);
    }
  }

  function bindMidiStudioEvents() {
    for (const button of [el.midiBtn, el.emptyMidiBtn, el.soundsMidiBtn]) {
      if (button) button.addEventListener('click', () => openMidiStudio());
    }
    if (el.editMidiClipBtn) {
      el.editMidiClipBtn.addEventListener('click', () => {
        const found = getSelectedMidiClip() || listMidiClips()[0];
        openMidiStudio(found ? found.clip.id : null);
      });
    }
    if (el.midiNewTrackBtn) el.midiNewTrackBtn.addEventListener('click', () => addMidiTrackFromControls());
    if (el.midiNewClipBtn) el.midiNewClipBtn.addEventListener('click', addMidiClipToExistingTrack);
    if (el.midiImportBtn && el.midiImportInput) el.midiImportBtn.addEventListener('click', () => el.midiImportInput.click());
    if (el.midiImportInput) el.midiImportInput.addEventListener('change', () => importMidiFile(el.midiImportInput.files && el.midiImportInput.files[0]));
    if (el.midiExportBtn) el.midiExportBtn.addEventListener('click', exportMidiFile);
    if (el.midiClipSelect) {
      el.midiClipSelect.addEventListener('change', () => {
        if (el.midiClipSelect.value) loadMidiClip(el.midiClipSelect.value, true);
      });
    }
    if (el.midiInstrument) {
      el.midiInstrument.addEventListener('change', () => {
        const found = currentMidiStudioClip();
        if (found) setTrackInstrument(found.track, el.midiInstrument.value);
      });
    }
    if (el.trackInstrumentSelect) {
      el.trackInstrumentSelect.addEventListener('change', () => {
        const track = getSelectedTrack();
        if (track && track.kind === 'midi') setTrackInstrument(track, el.trackInstrumentSelect.value);
      });
    }
    if (el.midiSnap) el.midiSnap.addEventListener('change', drawMidiRoll);
    if (el.midiQuantizeBtn) el.midiQuantizeBtn.addEventListener('click', quantizeMidiNotes);
    if (el.midiAuditionBtn) el.midiAuditionBtn.addEventListener('click', toggleMidiAudition);
    if (el.midiDeleteNoteBtn) el.midiDeleteNoteBtn.addEventListener('click', deleteMidiSelectedNote);
    if (el.midiHelpBtn) el.midiHelpBtn.addEventListener('click', openMidiHelp);
    bindMidiNoteField(el.midiNotePitch, (found, note, raw) => midiSetNotePayload(note, { midi: raw }));
    bindMidiNoteField(el.midiNoteStart, (found, note, raw) => {
      const windowStart = found.clip.offset;
      const windowEnd = found.clip.offset + found.clip.duration;
      const start = clamp(raw * beatSec(), windowStart, Math.max(windowStart, windowEnd - MIDI_NOTE_MIN));
      const duration = clamp(note.duration, MIDI_NOTE_MIN, Math.max(MIDI_NOTE_MIN, windowEnd - start));
      midiSetNotePayload(note, { start, duration });
    });
    bindMidiNoteField(el.midiNoteLength, (found, note, raw) => {
      const windowEnd = found.clip.offset + found.clip.duration;
      const duration = clamp(raw * beatSec(), MIDI_NOTE_MIN, Math.max(MIDI_NOTE_MIN, windowEnd - note.start));
      midiSetNotePayload(note, { duration });
    });
    bindMidiNoteField(el.midiNoteVelocity, (found, note, raw) => midiSetNotePayload(note, { velocity: raw }));
    if (el.midiCanvas) {
      el.midiCanvas.addEventListener('pointerdown', handleMidiPointerDown);
      el.midiCanvas.addEventListener('pointermove', handleMidiPointerMove);
      el.midiCanvas.addEventListener('pointerup', finishMidiDrag);
      el.midiCanvas.addEventListener('pointercancel', finishMidiDrag);
      el.midiCanvas.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        const metrics = midiRollMetrics();
        if (!metrics) return;
        const rect = el.midiCanvas.getBoundingClientRect();
        const hit = midiHitNote(event.clientX - rect.left, event.clientY - rect.top, metrics);
        if (!hit) return;
        midiView.selectedNoteId = hit.note.id;
        updateMidiSelectionFields();
        deleteMidiSelectedNote();
      });
      el.midiCanvas.addEventListener('keydown', (event) => {
        if (event.target && /INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return;
        const note = getSelectedMidiNote();
        if (!note) return;
        const found = currentMidiStudioClip();
        if (!found) return;
        const step = (midiSnapBeats() || 0.5) * beatSec();
        let handled = true;
        if (event.key === 'Delete' || event.key === 'Backspace') deleteMidiSelectedNote();
        else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          const delta = (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 12 : 1);
          beginEdit();
          midiSetNotePayload(note, { midi: note.midi + delta });
          endEdit('Transpose MIDI note');
          queueMidiRender(found.clip.id);
          updateMidiSelectionFields();
          drawMidiRoll();
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          beginEdit();
          midiSetNotePayload(note, { start: note.start + (event.key === 'ArrowRight' ? 1 : -1) * step });
          endEdit('Nudge MIDI note');
          queueMidiRender(found.clip.id);
          updateMidiSelectionFields();
          drawMidiRoll();
        } else {
          handled = false;
        }
        if (handled) {
          event.preventDefault();
          event.stopPropagation();
        }
      });
    }
    if (el.midiDialog) {
      el.midiDialog.addEventListener('close', () => {
        stopMidiAudition();
        if (midiView.drag && history.pending) endEdit('MIDI gesture');
        midiView.drag = null;
        detachMidiInput();
        if (el.midiInputSelect) el.midiInputSelect.value = '';
        if (el.midiInputStatus) el.midiInputStatus.textContent = 'MIDI input off';
        if (midiView.renderTimer) {
          window.clearTimeout(midiView.renderTimer);
          midiView.renderTimer = 0;
          syncMidiRenders().catch(() => {});
        }
      });
      el.midiDialog.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
        }
      });
    }
    if (el.midiInputSelect) {
      el.midiInputSelect.addEventListener('change', async () => {
        const value = el.midiInputSelect.value;
        if (value === '__enable__') {
          await enableMidiInput();
          return;
        }
        if (!value) {
          detachMidiInput();
          if (el.midiInputStatus) el.midiInputStatus.textContent = 'MIDI input off';
          return;
        }
        if (!midiInputAccess) {
          await enableMidiInput();
          if (el.midiInputSelect && midiInputAccess) el.midiInputSelect.value = value;
        }
        attachMidiInput(value);
      });
    }
    window.addEventListener('resize', () => {
      if (el.midiDialog && el.midiDialog.open) drawMidiRoll();
    });
    midiInputOptions(null);
  }

  function initMidiStudio() {
    populateMidiInstrumentSelects();
    if (el.midiInstrument) el.midiInstrument.value = MIDI_DEFAULT_INSTRUMENT;
    bindMidiStudioEvents();
  }

  // ------------------------------------------------------------
  // LYGO AI Portal: local agent lock, human console, and agent API
  // ------------------------------------------------------------
  const AI_MAX_PLAN_BYTES = 600000;
  const AI_MAX_COMMANDS = 64;
  const AI_MAX_COMPOSE_NOTES = 1024;
  const AI_RATE_LIMIT = 150;
  const AI_RATE_WINDOW_MS = 60000;
  const AI_OP_KINDS = {
    getMidiState: 'read',
    exportMidi: 'read',
    compose: 'write',
    createMidiClip: 'write',
    setMidiNotes: 'write',
    setInstrument: 'write'
  };

  function aiProtocol() {
    return window.LYGOStudioAgent || null;
  }

  function aiError(message, code) {
    const error = new Error(message);
    error.code = code || 'AI_ERROR';
    return error;
  }

  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function aiPushAudit(entry) {
    aiAudit.unshift({ time: Date.now(), ...entry });
    if (aiAudit.length > 50) aiAudit.length = 50;
    renderAiAudit();
  }

  function renderAiAudit() {
    if (!el.aiAuditList) return;
    el.aiAuditList.replaceChildren();
    if (!aiAudit.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No agent activity in this tab yet.';
      el.aiAuditList.appendChild(empty);
      return;
    }
    for (const entry of aiAudit) {
      const item = document.createElement('li');
      item.className = entry.ok ? 'ok' : 'fail';
      item.textContent = `${new Date(entry.time).toLocaleTimeString()} · ${entry.source} · ${entry.op} · ${entry.ok ? 'ok' : `failed: ${entry.detail}`}`;
      el.aiAuditList.appendChild(item);
    }
  }

  async function aiGetLock() {
    const proto = aiProtocol();
    if (!proto) return null;
    try { return await proto.readLock(); } catch (error) { return null; }
  }

  async function aiStatusObject() {
    const proto = aiProtocol();
    const lock = await aiGetLock();
    const now = Date.now();
    return {
      protocol: proto ? proto.PROTOCOL : 'LYGO-MUSIC-AGENT-v1',
      version: proto ? proto.VERSION : '1.0.0',
      locked: !!lock,
      agent: lock ? {
        agentId: lock.agentId,
        displayName: lock.displayName,
        role: lock.role,
        intent: lock.intent
      } : null,
      issuedAt: lock ? lock.issuedAt : null,
      expiresAt: lock ? lock.expiresAt : null,
      remainingSeconds: lock ? Math.max(0, Math.round((lock.expiresAt - now) / 1000)) : 0,
      writeAllowed: !!(lock && aiWriteGranted),
      writeGrant: aiWriteGranted,
      readAllowed: !!lock,
      localOnly: true,
      autoPublish: false,
      rateLimit: { commands: AI_RATE_LIMIT, windowSeconds: AI_RATE_WINDOW_MS / 1000 }
    };
  }

  function aiStatusText(lock) {
    if (!lock) return 'Open the public alignment gate to read the charter and seal a six-hour local lock. The lock is a processing receipt, not proof of inner alignment.';
    const remaining = Math.max(0, Math.round((lock.expiresAt - Date.now()) / 60000));
    return `${lock.displayName} (${lock.agentId}) · ${lock.role} · expires in ${remaining} min. Reads use this lock. MIDI edits are ${aiWriteGranted ? 'allowed in this tab' : 'blocked until you enable them below'}.`;
  }

  async function aiRefreshUi() {
    if (!el.aiDialog || !el.aiDialog.open) return;
    const proto = aiProtocol();
    const lock = await aiGetLock();
    if (!proto) {
      if (el.aiStatusTitle) el.aiStatusTitle.textContent = 'AI portal script unavailable';
      if (el.aiStatusText) el.aiStatusText.textContent = 'The LYGO agent protocol script did not load. Reload the Studio.';
      return;
    }
    const changed = (lock ? lock.lockId : '') !== aiLastLockId;
    aiLastLockId = lock ? lock.lockId : '';
    if (changed) {
      aiWriteGranted = false;
      if (el.aiAllowWrites) el.aiAllowWrites.checked = false;
    }
    if (el.aiStatusCard) el.aiStatusCard.classList.toggle('is-locked', !!lock);
    if (el.aiStatusTitle) el.aiStatusTitle.textContent = lock ? 'Aligned and locked' : 'No agent aligned';
    if (el.aiStatusText) el.aiStatusText.textContent = aiStatusText(lock);
    if (el.aiWriteGrantRow) el.aiWriteGrantRow.hidden = !lock;
    if (el.aiUnlockBtn) el.aiUnlockBtn.hidden = !lock;
    if (el.aiCopyReceiptBtn) el.aiCopyReceiptBtn.hidden = !lock;
    if (el.aiLockDetails) {
      el.aiLockDetails.hidden = !lock;
      el.aiLockDetails.textContent = lock ? `${proto.receipt(lock)}\nintent=${lock.intent}` : '';
    }
    if (el.aiAllowWrites) {
      el.aiAllowWrites.disabled = !lock;
      el.aiAllowWrites.checked = !!(lock && aiWriteGranted);
    }
  }

  async function aiAlign(input) {
    const proto = aiProtocol();
    if (!proto) throw aiError('The agent protocol script is not loaded.', 'PROTOCOL_MISSING');
    return proto.align(input);
  }

  async function aiLock(challengeId, proof) {
    const proto = aiProtocol();
    if (!proto) throw aiError('The agent protocol script is not loaded.', 'PROTOCOL_MISSING');
    const record = await proto.lock(challengeId, proof);
    aiLastLockId = record.lockId;
    aiWriteGranted = false;
    if (el.aiDialog && el.aiDialog.open) await aiRefreshUi();
    return record;
  }

  function aiRevoke() {
    const proto = aiProtocol();
    if (!proto) return false;
    proto.revokeLock();
    aiWriteGranted = false;
    aiLastLockId = '';
    if (el.aiAllowWrites) el.aiAllowWrites.checked = false;
    if (el.aiDialog && el.aiDialog.open) aiRefreshUi();
    showToast('Agent alignment lock revoked.', 'ok', 2200);
    return true;
  }

  async function copyTextToClipboard(text, label) {
    try {
      await navigator.clipboard.writeText(String(text));
    } catch (error) {
      const area = document.createElement('textarea');
      area.value = String(text);
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); } catch (copyError) { /* no-op */ }
      area.remove();
    }
    showToast(`${label} copied.`, 'ok', 1800);
  }

  function aiExamplePlan() {
    const bass = [36, 36, 43, 36, 34, 34, 41, 34, 36, 36, 43, 36, 38, 38, 45, 38]
      .map((pitch, index) => ({ pitch, startBeat: index, durationBeats: 0.72, velocity: 102 }));
    const drums = [];
    for (const beat of [0, 2, 4, 6, 8, 10, 12, 14]) drums.push({ pitch: 36, startBeat: beat, durationBeats: 0.2, velocity: 118 });
    for (const beat of [1, 5, 9, 13]) drums.push({ pitch: 38, startBeat: beat, durationBeats: 0.2, velocity: 102 });
    for (let step = 0; step < 32; step += 1) drums.push({ pitch: 42, startBeat: step * 0.5, durationBeats: 0.12, velocity: step % 2 ? 72 : 88 });
    return {
      protocol: 'LYGO-MUSIC-AGENT-v1',
      commands: [
        { op: 'compose', args: { name: 'Agent Bass', instrument: 'bass', bars: 4, startBar: 1, notes: bass } },
        { op: 'compose', args: { name: 'Agent Drums', instrument: 'drums', bars: 4, startBar: 1, notes: drums } }
      ]
    };
  }

  function loadAiExample() {
    if (!el.aiConsoleInput) return;
    el.aiConsoleInput.value = JSON.stringify(aiExamplePlan(), null, 2);
    if (el.aiConsoleStatus) el.aiConsoleStatus.textContent = 'Example plan loaded';
  }

  function parseAiPlan(input) {
    let plan = input;
    if (typeof plan === 'string') {
      if (plan.trim().length > AI_MAX_PLAN_BYTES) throw aiError('Plan is too large.', 'PLAN_TOO_LARGE');
      try { plan = JSON.parse(plan); } catch (error) { throw aiError('Plan is not valid JSON.', 'INVALID_JSON'); }
    }
    if (Array.isArray(plan)) plan = { commands: plan };
    if (!plan || typeof plan !== 'object') throw aiError('Plan must be a JSON object or array.', 'INVALID_PLAN');
    if (plan.protocol && plan.protocol !== 'LYGO-MUSIC-AGENT-v1') throw aiError('Unknown protocol. Use LYGO-MUSIC-AGENT-v1.', 'PROTOCOL_MISMATCH');
    if (!Array.isArray(plan.commands)) throw aiError('Plan must contain a commands array.', 'INVALID_PLAN');
    if (!plan.commands.length) throw aiError('Plan has no commands.', 'EMPTY_PLAN');
    if (plan.commands.length > AI_MAX_COMMANDS) throw aiError(`A plan may contain at most ${AI_MAX_COMMANDS} commands.`, 'TOO_MANY_COMMANDS');
    const commands = plan.commands.map((command, index) => {
      if (!command || typeof command !== 'object' || typeof command.op !== 'string') throw aiError(`Command ${index + 1} is missing an op.`, 'INVALID_COMMAND');
      if (!Object.prototype.hasOwnProperty.call(AI_OP_KINDS, command.op)) throw aiError(`Command op “${command.op}” is not allowlisted.`, 'UNKNOWN_OP');
      const args = command.args && typeof command.args === 'object' && !Array.isArray(command.args) ? command.args : {};
      return { op: command.op, args };
    });
    return { protocol: 'LYGO-MUSIC-AGENT-v1', commands };
  }

  function aiConsumeRate(count) {
    const now = Date.now();
    while (aiRateEvents.length && now - aiRateEvents[0] > AI_RATE_WINDOW_MS) aiRateEvents.shift();
    if (aiRateEvents.length + count > AI_RATE_LIMIT) throw aiError(`Rate limit: at most ${AI_RATE_LIMIT} commands per ${Math.round(AI_RATE_WINDOW_MS / 1000)} seconds.`, 'RATE_LIMITED');
    for (let i = 0; i < count; i += 1) aiRateEvents.push(now);
  }

  function aiNotePitch(value) {
    if (typeof value === 'string' && /^[A-Ga-g][#b]?-?\d$/.test(value.trim())) {
      const match = value.trim().match(/^([A-Ga-g][#b]?)(-?\d)$/);
      const base = NOTE_NAMES.indexOf(match[1].charAt(0).toUpperCase());
      const accidental = match[1].slice(1) === '#' ? 1 : match[1].slice(1) === 'b' ? -1 : 0;
      return (parseInt(match[2], 10) + 1) * 12 + base + accidental;
    }
    return Number(value);
  }

  function aiConvertNotes(rawNotes, sourceDuration) {
    if (rawNotes == null) return [];
    if (!Array.isArray(rawNotes)) throw aiError('notes must be an array.', 'INVALID_NOTES');
    if (rawNotes.length > AI_MAX_COMPOSE_NOTES) throw aiError(`A MIDI clip may receive at most ${AI_MAX_COMPOSE_NOTES} notes per command.`, 'TOO_MANY_NOTES');
    const beat = beatSec();
    const converted = rawNotes.map((note, index) => {
      if (!note || typeof note !== 'object') throw aiError(`Note ${index + 1} is not an object.`, 'INVALID_NOTE');
      const pitch = aiNotePitch(note.pitch != null ? note.pitch : note.midi);
      const startBeat = Number(note.startBeat != null ? note.startBeat : note.start);
      const durationBeats = Number(note.durationBeats != null ? note.durationBeats : note.duration);
      const velocity = note.velocity == null ? 100 : Number(note.velocity);
      if (!Number.isFinite(pitch) || !Number.isFinite(startBeat) || !Number.isFinite(durationBeats) || !Number.isFinite(velocity)) {
        throw aiError(`Note ${index + 1} needs pitch, startBeat, durationBeats, and velocity.`, 'INVALID_NOTE');
      }
      if (pitch < 0 || pitch > 127) throw aiError(`Note ${index + 1} pitch is outside MIDI 0–127.`, 'INVALID_NOTE');
      if (startBeat < 0 || durationBeats <= 0) throw aiError(`Note ${index + 1} has an invalid start or duration.`, 'INVALID_NOTE');
      return {
        midi: pitch,
        start: startBeat * beat,
        duration: durationBeats * beat,
        velocity
      };
    });
    return normalizeMidiNotes(converted, sourceDuration);
  }

  function aiMidiSnapshot(lock) {
    const beat = beatSec();
    const bar = barSec();
    return {
      project: { name: project.name, bpm: project.bpm, beatsPerBar: project.beatsPerBar, barSeconds: bar, beatSeconds: beat },
      writeGrant: aiWriteGranted,
      agent: lock ? lock.agentId : null,
      tracks: project.tracks.map((track) => {
        const clips = track.clips.filter((clip) => clip.kind === 'midi');
        if (!clips.length && track.kind !== 'midi') return null;
        return {
          id: track.id,
          name: track.name,
          kind: track.kind,
          instrument: track.instrument,
          clips: clips.map((clip) => ({
            id: clip.id,
            name: clip.name,
            startSeconds: clip.start,
            startBar: Math.round(clip.start / bar) + 1,
            offsetSeconds: clip.offset,
            durationSeconds: clip.duration,
            sourceDurationSeconds: clip.sourceDuration,
            notes: clip.notes.map((note) => ({
              id: note.id,
              pitch: note.midi,
              startBeat: Math.round((note.start / beat) * 1000) / 1000,
              durationBeats: Math.round((note.duration / beat) * 1000) / 1000,
              velocity: note.velocity
            }))
          }))
        };
      }).filter(Boolean)
    };
  }

  function aiBarToSeconds(value) {
    return (Math.max(1, Math.round(Number(value) || 1)) - 1) * barSec();
  }

  function aiValidateBars(value, fallback = 4) {
    const bars = Number(value == null ? fallback : value);
    if (!Number.isFinite(bars) || Math.round(bars) !== bars || bars < 1 || bars > 32) throw aiError('bars must be an integer from 1 to 32.', 'INVALID_BARS');
    return bars;
  }

  async function aiCompose(args) {
    if (project.tracks.length >= 64) throw aiError('The session already has the maximum 64 tracks.', 'TRACK_LIMIT');
    const instrument = String(args.instrument || MIDI_DEFAULT_INSTRUMENT);
    if (!MIDI_INSTRUMENT_IDS.includes(instrument)) throw aiError(`Unknown instrument “${instrument}”.`, 'UNKNOWN_INSTRUMENT');
    const bars = aiValidateBars(args.bars, 4);
    const startBar = Math.max(1, Math.min(2048, Math.round(Number(args.startBar) || 1)));
    const sourceDuration = bars * barSec();
    const notes = aiConvertNotes(args.notes, sourceDuration);
    const result = await addMidiTrackFromControls({
      instrument,
      bars,
      start: aiBarToSeconds(startBar),
      notes,
      name: args.name ? String(args.name).slice(0, 60) : undefined,
      open: false,
      silent: true
    });
    if (!result) throw aiError('Could not render the requested MIDI track.', 'COMPOSE_FAILED');
    return {
      trackId: result.track.id,
      clipId: result.clip.id,
      name: result.track.name,
      instrument: result.track.instrument,
      bars,
      startBar,
      noteCount: result.clip.notes.length
    };
  }

  async function aiCreateMidiClip(args) {
    const track = getTrack(args.trackId);
    if (!track || track.kind !== 'midi') throw aiError('trackId must identify a MIDI track.', 'UNKNOWN_TRACK');
    const bars = aiValidateBars(args.bars, 4);
    const startBar = Math.max(1, Math.min(2048, Math.round(Number(args.startBar) || 1)));
    const sourceDuration = bars * barSec();
    const notes = aiConvertNotes(args.notes, sourceDuration);
    try {
      const clip = await createMidiClipForTrack(track, {
        name: args.name ? String(args.name).slice(0, 90) : `${bars}-bar MIDI`,
        start: aiBarToSeconds(startBar),
        duration: sourceDuration,
        notes
      });
      const ok = structuralChange('Agent MIDI clip', () => {
        track.clips.push(clip);
        ui.selectedTrackId = track.id;
        ui.selectedClipId = clip.id;
      });
      if (!ok) throw aiError('Could not add the MIDI clip.', 'CLIP_FAILED');
      return { trackId: track.id, clipId: clip.id, name: clip.name, bars, startBar, noteCount: clip.notes.length };
    } catch (error) {
      if (error && error.code) throw error;
      throw aiError(error.message || 'Could not create the MIDI clip.', 'CLIP_FAILED');
    }
  }

  async function aiSetMidiNotes(args) {
    const found = getMidiClipById(args.clipId);
    if (!found || found.clip.kind !== 'midi') throw aiError('clipId must identify a MIDI clip.', 'UNKNOWN_CLIP');
    const sourceDuration = found.clip.sourceDuration || found.clip.duration;
    const notes = aiConvertNotes(args.notes, sourceDuration);
    const ok = structuralChange('Agent MIDI notes', () => {
      found.clip.notes = notes;
    });
    if (!ok) throw aiError('Could not update the MIDI notes.', 'NOTES_FAILED');
    queueMidiRender(found.clip.id);
    return { trackId: found.track.id, clipId: found.clip.id, noteCount: notes.length };
  }

  async function aiSetInstrument(args) {
    const track = getTrack(args.trackId);
    if (!track || track.kind !== 'midi') throw aiError('trackId must identify a MIDI track.', 'UNKNOWN_TRACK');
    if (!MIDI_INSTRUMENT_IDS.includes(String(args.instrument))) throw aiError('Unknown instrument.', 'UNKNOWN_INSTRUMENT');
    await setTrackInstrument(track, args.instrument);
    return { trackId: track.id, instrument: track.instrument };
  }

  async function aiExportMidi() {
    const built = buildMidiExport();
    return {
      filename: built.filename,
      mimeType: 'audio/midi',
      bytes: built.bytes.length,
      trackCount: built.tracks.length,
      base64: bytesToBase64(built.bytes)
    };
  }

  async function aiExecuteCommand(command, lock) {
    switch (command.op) {
      case 'getMidiState':
        return aiMidiSnapshot(lock);
      case 'exportMidi':
        return aiExportMidi();
      case 'compose':
        return aiCompose(command.args);
      case 'createMidiClip':
        return aiCreateMidiClip(command.args);
      case 'setMidiNotes':
        return aiSetMidiNotes(command.args);
      case 'setInstrument':
        return aiSetInstrument(command.args);
      default:
        throw aiError('Unknown command.', 'UNKNOWN_OP');
    }
  }

  async function aiExecutePlan(input, options = {}) {
    const human = options.human === true;
    const source = options.source || (human ? 'human-console' : 'agent-api');
    const proto = aiProtocol();
    if (!proto) return { ok: false, code: 'PROTOCOL_MISSING', error: 'The LYGO agent protocol script is not loaded.' };
    const lock = await aiGetLock();
    if (!lock && !human) return { ok: false, code: 'LOCK_REQUIRED', error: 'Align and lock in at /ai/ before calling the agent API.' };
    let plan;
    try {
      plan = parseAiPlan(input);
      const hasWrite = plan.commands.some((command) => AI_OP_KINDS[command.op] === 'write');
      if (!human && hasWrite && !aiWriteGranted) {
        const error = { ok: false, code: 'WRITE_GRANT_REQUIRED', error: 'The human must enable "Allow the locked agent to edit MIDI in this tab" in the Studio AI Portal.' };
        aiPushAudit({ source, agentId: lock ? lock.agentId : null, op: 'plan', ok: false, detail: error.code });
        return error;
      }
      aiConsumeRate(plan.commands.length);
    } catch (error) {
      const failure = { ok: false, code: error.code || 'INVALID_PLAN', error: error.message || 'Invalid plan.' };
      aiPushAudit({ source, agentId: lock ? lock.agentId : null, op: 'plan', ok: false, detail: failure.code });
      return failure;
    }
    const results = [];
    const agentId = human ? 'human-console' : (lock ? lock.agentId : null);
    for (const command of plan.commands) {
      try {
        const data = await aiExecuteCommand(command, lock);
        results.push({ op: command.op, ok: true, data });
        aiPushAudit({ source, agentId, op: command.op, ok: true, detail: '' });
      } catch (error) {
        const code = error && error.code ? error.code : 'COMMAND_FAILED';
        const message = error && error.message ? error.message : 'Command failed.';
        results.push({ op: command.op, ok: false, code, error: message });
        aiPushAudit({ source, agentId, op: command.op, ok: false, detail: `${code}: ${message}` });
        return { ok: false, code, error: message, protocol: plan.protocol, agentId, writeGrant: aiWriteGranted, results };
      }
    }
    return { ok: true, protocol: plan.protocol, agentId, writeGrant: aiWriteGranted, results };
  }

  function openAiPortal() {
    if (!el.aiDialog) return;
    if (!el.aiDialog.open) el.aiDialog.showModal();
    if (el.aiConsoleOutput && !el.aiConsoleOutput.dataset.hasRun) {
      el.aiConsoleOutput.textContent = 'Nothing run yet. Paste one JSON plan, review it, then click Run plan.';
    }
    aiRefreshUi();
    if (typeof window.setInterval === 'function') {
      if (aiPollTimer) window.clearInterval(aiPollTimer);
      aiPollTimer = window.setInterval(() => {
        if (el.aiDialog && el.aiDialog.open) aiRefreshUi();
      }, 30000);
    }
  }

  async function runAiConsole() {
    if (!el.aiConsoleInput || aiConsoleBusy) return;
    aiConsoleBusy = true;
    if (el.aiConsoleStatus) el.aiConsoleStatus.textContent = 'Running…';
    if (el.aiConsoleOutput) {
      el.aiConsoleOutput.dataset.hasRun = '1';
      el.aiConsoleOutput.textContent = 'Running the plan…';
    }
    try {
      let parsed = el.aiConsoleInput.value;
      parsed = JSON.parse(parsed);
      const result = await aiExecutePlan(parsed, { human: true, source: 'human-console' });
      if (el.aiConsoleStatus) el.aiConsoleStatus.textContent = result.ok ? 'Plan finished' : `Stopped: ${result.code || 'error'}`;
      if (el.aiConsoleOutput) {
        const display = result.ok
          ? { ok: true, protocol: result.protocol, results: result.results }
          : result;
        el.aiConsoleOutput.textContent = JSON.stringify(display, null, 2);
      }
      if (result.ok) showToast('AI plan applied. Undo restores the prior project.', 'ok', 3200);
      else showToast(result.error || 'The plan stopped.', 'error', 4200);
    } catch (error) {
      const message = error instanceof SyntaxError ? 'That is not valid JSON.' : (error.message || 'Could not run the plan.');
      if (el.aiConsoleStatus) el.aiConsoleStatus.textContent = 'Stopped: invalid plan';
      if (el.aiConsoleOutput) el.aiConsoleOutput.textContent = message;
      showToast(message, 'error', 4200);
    } finally {
      aiConsoleBusy = false;
    }
  }

  function bindAiPortalEvents() {
    if (el.aiBtn) el.aiBtn.addEventListener('click', openAiPortal);
    if (el.soundsAiBtn) el.soundsAiBtn.addEventListener('click', openAiPortal);
    if (el.aiRefreshBtn) el.aiRefreshBtn.addEventListener('click', () => aiRefreshUi());
    if (el.aiUnlockBtn) el.aiUnlockBtn.addEventListener('click', () => {
      aiRevoke();
      if (el.aiDialog && el.aiDialog.open) aiRefreshUi();
    });
    if (el.aiCopyReceiptBtn) el.aiCopyReceiptBtn.addEventListener('click', async () => {
      const lock = await aiGetLock();
      const proto = aiProtocol();
      if (!lock || !proto) return;
      copyTextToClipboard(proto.receipt(lock), 'Alignment receipt');
    });
    if (el.aiAllowWrites) el.aiAllowWrites.addEventListener('change', async () => {
      const lock = await aiGetLock();
      if (!lock) {
        el.aiAllowWrites.checked = false;
        aiWriteGranted = false;
        await aiRefreshUi();
        return;
      }
      aiWriteGranted = !!el.aiAllowWrites.checked;
      await aiRefreshUi();
      showToast(aiWriteGranted ? 'Locked agent may edit MIDI in this tab. Close AI Portal to revoke.' : 'Agent MIDI edits blocked.', aiWriteGranted ? 'ok' : '', 3200);
    });
    if (el.aiCopyBriefBtn) el.aiCopyBriefBtn.addEventListener('click', () => {
      const proto = aiProtocol();
      if (proto) copyTextToClipboard(proto.starterPrompt(), 'AI brief');
    });
    if (el.aiLoadExampleBtn) el.aiLoadExampleBtn.addEventListener('click', loadAiExample);
    if (el.aiConsoleRunBtn) el.aiConsoleRunBtn.addEventListener('click', runAiConsole);
    if (el.aiDialog) {
      el.aiDialog.addEventListener('close', () => {
        aiWriteGranted = false;
        if (el.aiAllowWrites) el.aiAllowWrites.checked = false;
        if (aiPollTimer) {
          window.clearInterval(aiPollTimer);
          aiPollTimer = null;
        }
      });
    }
    window.addEventListener('storage', (event) => {
      if (event.key === 'excavationproAiPortalLockV1' && el.aiDialog && el.aiDialog.open) {
        aiLastLockId = '';
        aiRefreshUi();
      }
    });
    window.addEventListener('focus', () => {
      if (el.aiDialog && el.aiDialog.open) aiRefreshUi();
    });
  }

  function initAiPortal() {
    renderAiAudit();
    bindAiPortalEvents();
  }

  function buildAgentApi() {
    const proto = aiProtocol();
    const api = {
      protocol: proto ? proto.PROTOCOL : 'LYGO-MUSIC-AGENT-v1',
      version: proto ? proto.VERSION : '1.0.0',
      manifest: () => (proto ? proto.manifest() : null),
      status: () => aiStatusObject(),
      align: (input) => aiAlign(input),
      lock: (challengeId, proof) => aiLock(challengeId, proof),
      unlock: () => aiRevoke(),
      readLock: () => aiGetLock(),
      execute: (plan) => aiExecutePlan(plan, { human: false, source: 'agent-api' }),
      clipboardReceipt: async () => {
        const lock = await aiGetLock();
        return lock && proto ? proto.receipt(lock) : '';
      }
    };
    return api;
  }

  // ------------------------------------------------------------
  // Clip Vault: browser-local clip bookmarks
  // ------------------------------------------------------------
  function openVaultDb() {
    if (vaultDb) return Promise.resolve(vaultDb);
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB is not available in this browser.'));
        return;
      }
      const request = window.indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('meta')) database.createObjectStore('meta');
        if (!database.objectStoreNames.contains('audio')) database.createObjectStore('audio');
      };
      request.onsuccess = () => {
        vaultDb = request.result;
        resolve(vaultDb);
      };
      request.onerror = () => reject(request.error || new Error('Could not open the Clip Vault.'));
    });
  }

  function sanitizeVaultTags(value) {
    const raw = Array.isArray(value) ? value : String(value || '').split(',');
    const seen = new Set();
    const tags = [];
    for (const entry of raw) {
      const tag = String(entry || '').trim().replace(/\s+/g, ' ').slice(0, 24);
      if (!tag) continue;
      const key = tag.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      tags.push(tag);
      if (tags.length >= 8) break;
    }
    return tags;
  }

  function normalizeVaultFolders(raw) {
    const folders = [];
    const seen = new Set();
    for (const entry of Array.isArray(raw) ? raw : []) {
      if (!entry) continue;
      const name = String(entry.name || '').trim().slice(0, 40);
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const createdAt = Number(entry.createdAt);
      folders.push({
        id: entry.id ? safeId(entry.id, 'fld') : newId('fld'),
        name,
        createdAt: Number.isFinite(createdAt) ? createdAt : Date.now()
      });
    }
    return folders;
  }

  function normalizeVaultItem(raw) {
    if (!raw || !raw.id) return null;
    const rawPeaks = raw.peaks
      && raw.peaks.min && raw.peaks.max
      && typeof raw.peaks.min.length === 'number'
      && typeof raw.peaks.max.length === 'number'
      ? raw.peaks : null;
    const source = raw.source && typeof raw.source === 'object' ? {
      project: String(raw.source.project || '').slice(0, 80),
      track: String(raw.source.track || '').slice(0, 80),
      clip: String(raw.source.clip || '').slice(0, 90)
    } : null;
    const createdAt = Number(raw.createdAt);
    const updatedAt = Number(raw.updatedAt);
    const confidence = Number(raw.bpmConfidence);
    const bpm = finiteBpm(raw.bpm);
    const duration = Math.max(0, Number(raw.duration) || 0);
    const fadeMax = Math.min(MAX_FADE, duration);
    return {
      id: String(raw.id),
      name: String(raw.name || 'Saved clip').slice(0, 90),
      folderId: raw.folderId ? String(raw.folderId) : '',
      tags: sanitizeVaultTags(raw.tags),
      favorite: !!raw.favorite,
      createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
      updatedAt: Number.isFinite(updatedAt) ? updatedAt : (Number.isFinite(createdAt) ? createdAt : Date.now()),
      duration,
      sampleRate: Math.max(0, Number(raw.sampleRate) || 0),
      channels: Math.max(1, Math.round(Number(raw.channels) || 2)),
      peaks: rawPeaks ? { min: Array.from(rawPeaks.min, Number), max: Array.from(rawPeaks.max, Number) } : null,
      gain: clampNum(raw.gain, 0, 1.5, 1),
      fadeIn: clampNum(raw.fadeIn, 0, fadeMax, 0.005),
      fadeOut: clampNum(raw.fadeOut, 0, fadeMax, 0.02),
      bpm,
      bpmConfidence: Number.isFinite(confidence) ? clamp(confidence, 0, 1) : null,
      bpmSource: raw.bpmSource ? String(raw.bpmSource) : '',
      bpmStatus: raw.bpmStatus ? String(raw.bpmStatus) : (bpm != null ? 'ready' : 'unknown'),
      source,
      originDetail: raw.originDetail ? String(raw.originDetail) : 'Clip Vault'
    };
  }

  async function loadVaultFromDb() {
    const database = await openVaultDb();
    const meta = await idbGet(database, 'meta', 'library');
    vault.folders = normalizeVaultFolders(meta && meta.folders);
    const folderIds = new Set(vault.folders.map((folder) => folder.id));
    const items = Array.isArray(meta && meta.items) ? meta.items.map(normalizeVaultItem).filter(Boolean) : [];
    for (const item of items) {
      if (item.folderId && !folderIds.has(item.folderId)) item.folderId = '';
    }
    vault.items = items;
    vault.loaded = true;
    return vault;
  }

  function ensureVaultLoaded() {
    if (vault.loaded) return Promise.resolve(vault);
    if (!vaultLoadPromise) {
      vaultLoadPromise = loadVaultFromDb().catch((error) => {
        vaultLoadPromise = null;
        throw error;
      });
    }
    return vaultLoadPromise;
  }

  function vaultMetaPayload() {
    return {
      format: VAULT_FORMAT,
      version: VAULT_VERSION,
      updatedAt: Date.now(),
      folders: vault.folders,
      items: vault.items
    };
  }

  function broadcastVaultChange() {
    if (!vaultChannel) return;
    try { vaultChannel.postMessage({ type: 'vault-changed' }); } catch (error) { /* closing window */ }
  }

  function initVaultSync() {
    if (typeof window.BroadcastChannel !== 'function') return;
    try {
      vaultChannel = new window.BroadcastChannel('excavationpro-studio-clips');
      vaultChannel.addEventListener('message', async (event) => {
        if (!event.data || event.data.type !== 'vault-changed' || !vault.loaded) return;
        vault.loaded = false;
        vaultLoadPromise = null;
        try {
          await ensureVaultLoaded();
          if (vaultPreview && !findVaultItem(vaultPreview.itemId)) stopVaultPreview();
          if (ui.panel === 'clips') renderVaultPanel();
          if (el.vaultFoldersDialog && el.vaultFoldersDialog.open) renderVaultFoldersDialog();
        } catch (error) {
          console.warn('[Studio] Clip Vault sync failed', error);
        }
      });
    } catch (error) {
      vaultChannel = null;
    }
  }

  async function vaultCommit(options = {}) {
    const database = await openVaultDb();
    await new Promise((resolve, reject) => {
      const tx = database.transaction(['meta', 'audio'], 'readwrite');
      tx.objectStore('meta').put(vaultMetaPayload(), 'library');
      if (options.audio) tx.objectStore('audio').put(options.audio, options.audio.id);
      for (const record of Array.isArray(options.audios) ? options.audios : []) {
        tx.objectStore('audio').put(record, record.id);
      }
      if (options.deleteAudio) tx.objectStore('audio').delete(options.deleteAudio);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Could not save the Clip Vault.'));
      tx.onabort = () => reject(tx.error || new Error('Could not save the Clip Vault.'));
    });
    broadcastVaultChange();
  }

  function vaultAudioRecord(audioBuffer, id) {
    const channels = [];
    for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
      channels.push(new Float32Array(audioBuffer.getChannelData(channel)));
    }
    return { id, sampleRate: audioBuffer.sampleRate, length: audioBuffer.length, channels };
  }

  async function getVaultAudioBuffer(itemId) {
    if (vaultAudioCache.has(itemId)) {
      const cached = vaultAudioCache.get(itemId);
      vaultAudioCache.delete(itemId);
      vaultAudioCache.set(itemId, cached);
      return cached;
    }
    const database = await openVaultDb();
    const saved = await idbGet(database, 'audio', itemId);
    if (!saved || !Array.isArray(saved.channels) || !saved.length) throw new Error('That saved clip audio is missing from this browser.');
    const buffer = audio.ctx.createBuffer(saved.channels.length, saved.length, saved.sampleRate);
    for (let channel = 0; channel < saved.channels.length; channel += 1) {
      buffer.copyToChannel(saved.channels[channel], channel);
    }
    vaultAudioCache.set(itemId, buffer);
    while (vaultAudioCache.size > 8) vaultAudioCache.delete(vaultAudioCache.keys().next().value);
    return buffer;
  }

  function findVaultItem(itemId) {
    return vault.items.find((item) => item.id === itemId) || null;
  }

  function vaultFolderName(folderId) {
    const folder = vault.folders.find((entry) => entry.id === folderId);
    return folder ? folder.name : 'Unsorted';
  }

  function defaultVaultFolderId() {
    if (vault.filter !== 'all' && vault.filter !== 'favorites' && vault.filter !== 'unsorted') {
      return vault.folders.some((folder) => folder.id === vault.filter) ? vault.filter : '';
    }
    return '';
  }

  function fillVaultFolderSelect(selectedId) {
    if (!el.clipSaveFolder) return;
    const current = selectedId && vault.folders.some((folder) => folder.id === selectedId) ? selectedId : '';
    const options = ['<option value="">Unsorted</option>'];
    for (const folder of vault.folders.slice().sort((a, b) => a.name.localeCompare(b.name))) {
      options.push(`<option value="${escapeHtml(folder.id)}">${escapeHtml(folder.name)}</option>`);
    }
    el.clipSaveFolder.innerHTML = options.join('');
    el.clipSaveFolder.value = current;
  }

  function extractClipAudio(track, clip) {
    const rec = getBufferRecord(clip.bufferId);
    if (!rec || !rec.buffer) throw new Error('The clip audio is missing.');
    const source = rec.buffer;
    const sampleRate = source.sampleRate;
    const startFrame = clamp(Math.round(clip.offset * sampleRate), 0, Math.max(0, source.length - 1));
    const frames = Math.max(1, Math.min(source.length - startFrame, Math.round(clip.duration * sampleRate)));
    const output = audio.ctx.createBuffer(source.numberOfChannels, frames, sampleRate);
    for (let channel = 0; channel < source.numberOfChannels; channel += 1) {
      const data = source.getChannelData(channel);
      output.getChannelData(channel).set(data.subarray(startFrame, startFrame + frames));
    }
    return { buffer: output, rec };
  }

  async function saveClipToVault(track, clip, name, folderId, tags) {
    await ensureVaultLoaded();
    const extracted = extractClipAudio(track, clip);
    const now = Date.now();
    const folder = vault.folders.some((entry) => entry.id === folderId) ? folderId : '';
    const item = {
      id: newId('vlt'),
      name: String(name || clip.name || 'Saved clip').trim().slice(0, 90) || 'Saved clip',
      folderId: folder,
      tags: sanitizeVaultTags(tags),
      favorite: false,
      createdAt: now,
      updatedAt: now,
      duration: extracted.buffer.duration,
      sampleRate: extracted.buffer.sampleRate,
      channels: extracted.buffer.numberOfChannels,
      peaks: (() => {
        const peaks = computePeaks(extracted.buffer, 400);
        return { min: Array.from(peaks.min, Number), max: Array.from(peaks.max, Number) };
      })(),
      gain: clampNum(clip.gain, 0, 1.5, 1),
      fadeIn: clampNum(clip.fadeIn, 0, Math.min(MAX_FADE, extracted.buffer.duration), 0.005),
      fadeOut: clampNum(clip.fadeOut, 0, Math.min(MAX_FADE, extracted.buffer.duration), 0.02),
      bpm: finiteBpm(extracted.rec.bpm),
      bpmConfidence: Number.isFinite(extracted.rec.bpmConfidence) ? clamp(extracted.rec.bpmConfidence, 0, 1) : null,
      bpmSource: extracted.rec.bpmSource || '',
      bpmStatus: extracted.rec.bpmStatus || (Number.isFinite(extracted.rec.bpm) ? 'ready' : 'unknown'),
      source: { project: project.name, track: track.name, clip: clip.name },
      originDetail: 'Saved from project'
    };
    vault.items.push(item);
    try {
      await vaultCommit({ audio: vaultAudioRecord(extracted.buffer, item.id) });
    } catch (error) {
      vault.items = vault.items.filter((entry) => entry.id !== item.id);
      throw error;
    }
    return item;
  }

  async function addVaultItemToProject(itemId) {
    if (recording) {
      showToast('Stop recording before adding a saved clip.');
      return;
    }
    try {
      const item = findVaultItem(itemId);
      if (!item) {
        showToast('That saved clip is no longer in the Clip Vault.', 'error', 3600);
        return;
      }
      await ensureVaultLoaded();
      stopVaultPreview();
      stopLoopPreview();
      const audioBuffer = await getVaultAudioBuffer(itemId);
      const start = nearestBar(ui.position);
      const trackName = trackNameUnique(item.name || 'Saved clip');
      structuralChange('Add saved clip', () => {
        const rec = createBufferRecord(audioBuffer, item.name, null, {
          bpm: item.bpm,
          bpmConfidence: item.bpmConfidence,
          bpmSource: item.bpmSource,
          bpmStatus: item.bpmStatus,
          origin: 'vault',
          originDetail: item.source && item.source.project
            ? `From ${item.source.project}${item.source.track ? ` · ${item.source.track}` : ''}`
            : 'Clip Vault'
        });
        const track = makeTrack(trackName, nextColorIndex());
        project.tracks.push(track);
        project.modules.tracks[track.id] = true;
        const clip = createClip(rec, {
          name: item.name,
          start,
          duration: audioBuffer.duration,
          gain: item.gain,
          fadeIn: item.fadeIn,
          fadeOut: item.fadeOut
        });
        track.clips.push(clip);
        ui.selectedTrackId = track.id;
        ui.selectedClipId = clip.id;
      }, { rebuild: true });
      showToast(`Saved clip added at bar ${Math.round(start / barSec()) + 1}.`, 'ok', 2600);
    } catch (error) {
      console.error('[Studio] add saved clip failed', error);
      showToast(`Could not add that saved clip: ${error.message || 'local audio unavailable'}`, 'error', 5200);
    }
  }

  function setVaultPreviewButton(button, playing) {
    if (!button) return;
    button.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-${playing ? 'square' : 'play'}"></use></svg>`;
    button.classList.toggle('is-playing', !!playing);
    button.setAttribute('aria-pressed', String(!!playing));
    button.setAttribute('aria-label', playing ? 'Stop saved clip preview' : 'Preview saved clip');
    button.title = playing ? 'Stop preview' : 'Preview saved clip';
  }

  function stopVaultPreview() {
    const current = vaultPreview;
    vaultPreview = null;
    vaultPreviewToken += 1;
    if (!current) return;
    if (current.source) {
      current.source.onended = null;
      try { current.source.stop(); } catch (error) { /* already stopped */ }
      try { current.source.disconnect(); } catch (error) { /* already disconnected */ }
    }
    if (current.gain) {
      try { current.gain.disconnect(); } catch (error) { /* already disconnected */ }
    }
    if (current.button) setVaultPreviewButton(current.button, false);
  }

  async function toggleVaultPreview(itemId, button) {
    if (recording) {
      showToast('Stop recording before previewing saved clips.');
      return;
    }
    if (vaultPreview && vaultPreview.itemId === itemId) {
      stopVaultPreview();
      return;
    }
    const item = findVaultItem(itemId);
    if (!item) return;
    stopLoopPreview();
    stopVaultPreview();
    const token = vaultPreviewToken;
    vaultPreview = { token, itemId, source: null, gain: null, button: button || null };
    if (button) setVaultPreviewButton(button, true);
    try {
      if (!audio.ctx) throw new Error('Audio is not available.');
      if (audio.ctx.state === 'suspended') await audio.ctx.resume();
      if (vaultPreview && vaultPreview.token === token && audio.ctx.state !== 'running') {
        stopVaultPreview();
        showToast('The browser has not enabled audio yet. Press Play again.', 'error', 4200);
        return;
      }
      const buffer = await getVaultAudioBuffer(itemId);
      if (!vaultPreview || vaultPreview.token !== token) return;
      if (!audio.graph) rebuildLiveGraph();
      const source = audio.ctx.createBufferSource();
      source.buffer = buffer;
      const gain = audio.ctx.createGain();
      const base = clamp(item.gain, 0, 1.5) * 0.78;
      const fadeIn = Math.min(Math.max(0, item.fadeIn), buffer.duration);
      const fadeOut = Math.min(Math.max(0, item.fadeOut), buffer.duration);
      source.connect(gain);
      gain.connect(audio.graph.master.input);
      vaultPreview.source = source;
      vaultPreview.gain = gain;
      source.onended = () => {
        if (!vaultPreview || vaultPreview.token !== token) return;
        try { source.disconnect(); } catch (error) { /* already disconnected */ }
        try { gain.disconnect(); } catch (error) { /* already disconnected */ }
        vaultPreview = null;
        vaultPreviewToken += 1;
        if (button) setVaultPreviewButton(button, false);
      };
      const startTime = audio.ctx.currentTime + 0.015;
      gain.gain.setValueAtTime(0, startTime);
      if (fadeIn > 0) gain.gain.linearRampToValueAtTime(base, startTime + fadeIn);
      else gain.gain.setValueAtTime(base, startTime);
      if (fadeOut > 0) {
        gain.gain.setValueAtTime(base, startTime + buffer.duration - fadeOut);
        gain.gain.linearRampToValueAtTime(0, startTime + buffer.duration);
      } else {
        gain.gain.setValueAtTime(base, startTime + buffer.duration);
      }
      source.start(startTime);
    } catch (error) {
      console.error('[Studio] saved clip preview failed', error);
      if (vaultPreview && vaultPreview.token === token) stopVaultPreview();
      showToast(`Could not preview that saved clip: ${error.message || 'local audio unavailable'}`, 'error', 4600);
    }
  }

  async function toggleVaultFavorite(itemId) {
    const item = findVaultItem(itemId);
    if (!item) return;
    item.favorite = !item.favorite;
    try {
      await vaultCommit();
    } catch (error) {
      item.favorite = !item.favorite;
      showToast('Could not update that favorite.', 'error', 4200);
      return;
    }
    renderVaultPanel();
  }

  async function deleteVaultItem(itemId) {
    const item = findVaultItem(itemId);
    if (!item) return;
    const ok = await confirmAction({
      title: 'Delete saved clip?',
      message: `“${item.name}” will be removed from this browser's Clip Vault. Clips already placed in songs are not affected.`,
      confirmLabel: 'Delete clip'
    });
    if (!ok) return;
    const index = vault.items.findIndex((entry) => entry.id === itemId);
    const removed = vault.items[index];
    vault.items.splice(index, 1);
    if (vaultPreview && vaultPreview.itemId === itemId) stopVaultPreview();
    try {
      await vaultCommit({ deleteAudio: itemId });
    } catch (error) {
      vault.items.splice(index, 0, removed);
      showToast('Could not delete that saved clip.', 'error', 4200);
      return;
    }
    vaultAudioCache.delete(itemId);
    renderVaultPanel();
    if (el.vaultFoldersDialog && el.vaultFoldersDialog.open) renderVaultFoldersDialog();
    showToast(`Deleted “${item.name}” from the Clip Vault.`, 'ok', 2600);
  }

  async function createVaultFolder(name) {
    await ensureVaultLoaded();
    const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!clean) {
      showToast('Name the folder first.', 'error', 3000);
      return null;
    }
    if (vault.folders.some((folder) => folder.name.toLowerCase() === clean.toLowerCase())) {
      showToast('That folder already exists.', 'error', 3200);
      return null;
    }
    const folder = { id: newId('fld'), name: clean, createdAt: Date.now() };
    vault.folders.push(folder);
    try {
      await vaultCommit();
    } catch (error) {
      vault.folders.pop();
      showToast('Could not create that folder.', 'error', 4200);
      return null;
    }
    renderVaultPanel();
    if (el.vaultFoldersDialog && el.vaultFoldersDialog.open) renderVaultFoldersDialog();
    showToast(`Folder “${folder.name}” created.`, 'ok', 2400);
    return folder;
  }

  async function renameVaultFolder(folderId, name) {
    const folder = vault.folders.find((entry) => entry.id === folderId);
    if (!folder) return false;
    const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!clean) {
      showToast('Name the folder first.', 'error', 3000);
      return false;
    }
    if (vault.folders.some((entry) => entry.id !== folderId && entry.name.toLowerCase() === clean.toLowerCase())) {
      showToast('That folder already exists.', 'error', 3200);
      return false;
    }
    const previous = folder.name;
    folder.name = clean;
    try {
      await vaultCommit();
    } catch (error) {
      folder.name = previous;
      showToast('Could not rename that folder.', 'error', 4200);
      return false;
    }
    renderVaultPanel();
    if (el.vaultFoldersDialog && el.vaultFoldersDialog.open) renderVaultFoldersDialog();
    showToast(`Folder renamed to “${folder.name}”.`, 'ok', 2400);
    return true;
  }

  async function deleteVaultFolder(folderId) {
    const folder = vault.folders.find((entry) => entry.id === folderId);
    if (!folder) return;
    const count = vault.items.filter((item) => item.folderId === folderId).length;
    const ok = await confirmAction({
      title: 'Delete folder?',
      message: `“${folder.name}” will be removed. ${count ? `${count} clip${count === 1 ? '' : 's'} will move to Unsorted.` : 'The folder is empty.'} No audio is deleted.`,
      confirmLabel: 'Delete folder'
    });
    if (!ok) return;
    const previousFolders = vault.folders.slice();
    const moved = vault.items.filter((item) => item.folderId === folderId);
    vault.folders = vault.folders.filter((entry) => entry.id !== folderId);
    for (const item of moved) item.folderId = '';
    if (vault.filter === folderId) vault.filter = 'all';
    try {
      await vaultCommit();
    } catch (error) {
      vault.folders = previousFolders;
      for (const item of moved) item.folderId = folderId;
      showToast('Could not delete that folder.', 'error', 4200);
      return;
    }
    renderVaultPanel();
    if (el.vaultFoldersDialog && el.vaultFoldersDialog.open) renderVaultFoldersDialog();
    showToast(`Deleted folder “${folder.name}”.`, 'ok', 2600);
  }

  function openVaultFolderDialog(mode, folderId = null) {
    if (!el.vaultFolderDialog) return;
    if (mode === 'rename') {
      const folder = vault.folders.find((entry) => entry.id === folderId);
      if (!folder) return;
      vaultFolderContext = { mode: 'rename', folderId };
      el.vaultFolderTitle.textContent = 'Rename folder';
      el.vaultFolderNote.textContent = 'The folder name changes; clips stay in it.';
      el.vaultFolderName.value = folder.name;
      el.vaultFolderSubmitBtn.textContent = 'Rename folder';
    } else {
      vaultFolderContext = { mode: 'new' };
      el.vaultFolderTitle.textContent = 'New folder';
      el.vaultFolderNote.textContent = 'Use short names like Intros, Vocal Hits, or Drum Fills.';
      el.vaultFolderName.value = '';
      el.vaultFolderSubmitBtn.textContent = 'Create folder';
    }
    if (!el.vaultFolderDialog.open) el.vaultFolderDialog.showModal();
    window.requestAnimationFrame(() => {
      el.vaultFolderName.focus();
      el.vaultFolderName.select();
    });
  }

  async function handleVaultFolderSave() {
    if (!vaultFolderContext) return;
    const name = el.vaultFolderName.value.trim();
    if (!name) {
      showToast('Name the folder first.', 'error', 3000);
      el.vaultFolderName.focus();
      return;
    }
    const context = vaultFolderContext;
    el.vaultFolderSubmitBtn.disabled = true;
    try {
      if (context.mode === 'rename') await renameVaultFolder(context.folderId, name);
      else await createVaultFolder(name);
      closeDialog(el.vaultFolderDialog);
    } finally {
      el.vaultFolderSubmitBtn.disabled = false;
    }
  }

  function renderVaultFoldersDialog() {
    if (!el.vaultFoldersList) return;
    if (!vault.folders.length) {
      el.vaultFoldersList.innerHTML = '<p class="clips-empty">No folders yet. Create one to group saved clips without deleting anything.</p>';
      return;
    }
    const rows = vault.folders.slice().sort((a, b) => a.name.localeCompare(b.name)).map((folder) => {
      const count = vault.items.filter((item) => item.folderId === folder.id).length;
      return `<div class="vault-folder-row" data-vault-folder-row="${escapeHtml(folder.id)}">
        <span class="vault-folder-dot" aria-hidden="true"></span>
        <div class="vault-folder-copy"><strong>${escapeHtml(folder.name)}</strong><small>${count} clip${count === 1 ? '' : 's'}</small></div>
        <button class="link-btn" type="button" data-vault-folder-action="rename">Rename</button>
        <button class="link-btn danger-text" type="button" data-vault-folder-action="delete">Delete</button>
      </div>`;
    });
    const unsorted = vault.items.filter((item) => !item.folderId).length;
    rows.push(`<div class="vault-folder-row is-unsorted"><span class="vault-folder-dot" aria-hidden="true"></span><div class="vault-folder-copy"><strong>Unsorted</strong><small>${unsorted} clip${unsorted === 1 ? '' : 's'}</small></div></div>`);
    el.vaultFoldersList.innerHTML = rows.join('');
  }

  async function openVaultFoldersDialog() {
    try {
      await ensureVaultLoaded();
    } catch (error) {
      showToast('Could not load the Clip Vault.', 'error', 4200);
      return;
    }
    renderVaultFoldersDialog();
    if (el.vaultFoldersDialog && !el.vaultFoldersDialog.open) el.vaultFoldersDialog.showModal();
  }

  function confirmAction({ title, message, confirmLabel = 'Delete', danger = true }) {
    return new Promise((resolve) => {
      if (confirmResolver) {
        const previous = confirmResolver;
        confirmResolver = null;
        previous(false);
      }
      if (!el.confirmDialog) {
        resolve(window.confirm(`${title}\n\n${message}`));
        return;
      }
      confirmResolver = resolve;
      el.confirmTitle.textContent = title;
      el.confirmMessage.textContent = message;
      el.confirmOkBtn.textContent = confirmLabel;
      el.confirmOkBtn.classList.toggle('danger', !!danger);
      if (el.confirmDialog.open) el.confirmDialog.close();
      el.confirmDialog.showModal();
    });
  }

  function resolveConfirm(value) {
    const resolve = confirmResolver;
    confirmResolver = null;
    if (el.confirmDialog && el.confirmDialog.open) el.confirmDialog.close();
    if (resolve) resolve(value);
  }

  function drawVaultWave(canvas, item) {
    if (!canvas || !item) return;
    const width = 600;
    const height = 72;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, width, height);
    const peaks = item.peaks;
    const center = height / 2;
    if (!peaks || !peaks.min || typeof peaks.min.length !== 'number' || !peaks.min.length) {
      context.fillStyle = 'rgba(238, 244, 250, 0.2)';
      context.fillRect(0, center, width, 1);
      return;
    }
    const count = peaks.min.length;
    for (let x = 0; x < width; x += 1) {
      const index = Math.min(count - 1, Math.floor((x / width) * count));
      const lo = Math.max(-1, Number(peaks.min[index]) || 0);
      const hi = Math.min(1, Number(peaks.max[index]) || 0);
      const y1 = center - hi * center * 0.8;
      const y2 = center - lo * center * 0.8;
      context.fillStyle = item.favorite ? 'rgba(228, 174, 97, 0.8)' : 'rgba(97, 213, 206, 0.74)';
      context.fillRect(x, y1, 1, Math.max(1, y2 - y1));
    }
    context.fillStyle = 'rgba(255, 255, 255, 0.12)';
    context.fillRect(0, center, width, 1);
  }

  function renderVaultPanel() {
    if (!el.clipsList) return;
    if (vaultPreview) stopVaultPreview();
    if (!vault.loaded) {
      if (el.clipsCount) el.clipsCount.textContent = 'Loading…';
      el.clipsList.innerHTML = '<p class="clips-empty">Loading the Clip Vault…</p>';
      ensureVaultLoaded().then(() => { if (ui.panel === 'clips') renderVaultPanel(); }).catch((error) => {
        console.warn('[Studio] Clip Vault load failed', error);
        el.clipsList.innerHTML = '<p class="clips-empty">The Clip Vault could not be loaded. IndexedDB may be unavailable or blocked.</p>';
        if (el.clipsCount) el.clipsCount.textContent = 'Unavailable';
      });
      return;
    }
    const selected = getSelectedClip();
    if (el.clipsSaveSelectedBtn) el.clipsSaveSelectedBtn.disabled = !selected;
    if (el.clipsSearchInput) el.clipsSearchInput.value = vault.search;
    if (el.clipsCount) el.clipsCount.textContent = `${vault.items.length} saved`;
    const validFilter = vault.filter === 'all' || vault.filter === 'favorites' || vault.filter === 'unsorted' || vault.folders.some((folder) => folder.id === vault.filter);
    if (!validFilter) vault.filter = 'all';
    const favoriteCount = vault.items.filter((item) => item.favorite).length;
    const unsortedCount = vault.items.filter((item) => !item.folderId).length;
    const chips = [
      `<button class="clips-filter-chip${vault.filter === 'all' ? ' active' : ''}" type="button" data-vault-filter="all" aria-pressed="${vault.filter === 'all'}">All<span>${vault.items.length}</span></button>`,
      `<button class="clips-filter-chip${vault.filter === 'favorites' ? ' active' : ''}" type="button" data-vault-filter="favorites" aria-pressed="${vault.filter === 'favorites'}">Favorites<span>${favoriteCount}</span></button>`,
      `<button class="clips-filter-chip${vault.filter === 'unsorted' ? ' active' : ''}" type="button" data-vault-filter="unsorted" aria-pressed="${vault.filter === 'unsorted'}">Unsorted<span>${unsortedCount}</span></button>`
    ];
    for (const folder of vault.folders.slice().sort((a, b) => a.name.localeCompare(b.name))) {
      const count = vault.items.filter((item) => item.folderId === folder.id).length;
      const active = vault.filter === folder.id;
      chips.push(`<button class="clips-filter-chip${active ? ' active' : ''}" type="button" data-vault-filter="${escapeHtml(folder.id)}" aria-pressed="${active}">${escapeHtml(folder.name)}<span>${count}</span></button>`);
    }
    if (el.clipsFolderChips) el.clipsFolderChips.innerHTML = chips.join('');
    const query = vault.search.trim().toLowerCase();
    const items = vault.items.filter((item) => {
      if (vault.filter === 'favorites' && !item.favorite) return false;
      if (vault.filter === 'unsorted' && item.folderId) return false;
      if (vault.filter !== 'all' && vault.filter !== 'favorites' && vault.filter !== 'unsorted' && item.folderId !== vault.filter) return false;
      if (!query) return true;
      const haystack = [
        item.name,
        ...item.tags,
        item.folderId ? vaultFolderName(item.folderId) : 'Unsorted',
        item.source ? `${item.source.project} ${item.source.track} ${item.source.clip}` : ''
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    }).sort((a, b) => b.createdAt - a.createdAt);

    if (!vault.items.length) {
      el.clipsList.innerHTML = '<div class="clips-empty"><strong>No saved clips yet.</strong><span>Right-click a clip in the timeline and choose <em>Save to Clips</em>. Use the button above to bookmark the selected clip.</span></div>';
      return;
    }
    if (!items.length) {
      el.clipsList.innerHTML = '<div class="clips-empty"><strong>No clips match this view.</strong><span>Try another folder or clear the search.</span></div>';
      return;
    }
    const playingId = vaultPreview ? vaultPreview.itemId : null;
    el.clipsList.innerHTML = items.map((item) => {
      const playing = item.id === playingId;
      const folderLabel = item.folderId ? vaultFolderName(item.folderId) : 'Unsorted';
      const sourceLine = item.source && item.source.project
        ? `Saved from ${item.source.project}${item.source.track ? ` · ${item.source.track}` : ''}`
        : 'Clip Vault';
      const tags = item.tags.map((tag) => `<span class="clips-tag">${escapeHtml(tag)}</span>`).join('');
      return `<article class="clips-card" data-vault-id="${escapeHtml(item.id)}">
        <div class="clips-card-top">
          <button class="clips-preview${playing ? ' is-playing' : ''}" type="button" data-vault-preview="${escapeHtml(item.id)}" aria-pressed="${playing}" aria-label="${playing ? 'Stop' : 'Preview'} ${escapeHtml(item.name)}" title="${playing ? 'Stop preview' : 'Preview saved clip'}"><svg class="icon" aria-hidden="true"><use href="#i-${playing ? 'square' : 'play'}"></use></svg></button>
          <div class="clips-card-copy">
            <strong title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</strong>
            <small>${formatTime(item.duration, 1)} · ${escapeHtml(folderLabel)}</small>
          </div>
          <button class="clips-fav${item.favorite ? ' on' : ''}" type="button" data-vault-favorite="${escapeHtml(item.id)}" aria-pressed="${item.favorite}" aria-label="${item.favorite ? 'Remove favorite' : 'Mark favorite'} ${escapeHtml(item.name)}" title="${item.favorite ? 'Remove favorite' : 'Mark favorite'}"><svg class="icon" aria-hidden="true"><use href="#i-heart"></use></svg></button>
        </div>
        <canvas class="clips-wave" data-vault-wave="${escapeHtml(item.id)}" width="600" height="72" aria-hidden="true"></canvas>
        <div class="clips-card-meta">${escapeHtml(sourceLine)}</div>
        ${tags ? `<div class="clips-tags">${tags}</div>` : ''}
        <div class="clips-actions">
          <button class="btn compact primary" type="button" data-vault-add="${escapeHtml(item.id)}">Add to project</button>
          <button class="link-btn" type="button" data-vault-edit="${escapeHtml(item.id)}">Edit</button>
          <button class="link-btn danger-text" type="button" data-vault-delete="${escapeHtml(item.id)}">Delete</button>
        </div>
      </article>`;
    }).join('');
    for (const canvas of el.clipsList.querySelectorAll('canvas[data-vault-wave]')) {
      drawVaultWave(canvas, findVaultItem(canvas.dataset.vaultWave));
    }
  }

  async function openClipSaveDialog(trackId, clipId) {
    if (recording) {
      showToast('Stop recording before saving a clip.');
      return;
    }
    try {
      await ensureVaultLoaded();
    } catch (error) {
      showToast('Could not load the Clip Vault.', 'error', 4200);
      return;
    }
    const track = getTrack(trackId);
    const clip = track && track.clips.find((entry) => entry.id === clipId);
    if (!track || !clip) {
      showToast('Select a clip first.');
      return;
    }
    clipSaveContext = { mode: 'clip', trackId, clipId };
    if (el.clipSaveTitle) el.clipSaveTitle.textContent = 'Save clip to Clip Vault';
    if (el.clipSaveNote) el.clipSaveNote.textContent = 'The edited audio region is saved. Track effects and the mix are not baked.';
    if (el.clipSaveName) el.clipSaveName.value = clip.name || 'Saved clip';
    fillVaultFolderSelect(defaultVaultFolderId());
    if (el.clipSaveTags) el.clipSaveTags.value = '';
    if (el.clipSaveInfo) el.clipSaveInfo.textContent = `${formatTime(clip.duration, 1)} · ${track.name} · ${formatTime(clip.start, 1)} start in this session`;
    if (el.clipSaveSubmitBtn) el.clipSaveSubmitBtn.textContent = 'Save to Vault';
    if (el.clipSaveDialog && !el.clipSaveDialog.open) el.clipSaveDialog.showModal();
    window.requestAnimationFrame(() => {
      if (el.clipSaveName) {
        el.clipSaveName.focus();
        el.clipSaveName.select();
      }
    });
  }

  async function openVaultItemDialog(itemId) {
    try {
      await ensureVaultLoaded();
    } catch (error) {
      showToast('Could not load the Clip Vault.', 'error', 4200);
      return;
    }
    const item = findVaultItem(itemId);
    if (!item) return;
    clipSaveContext = { mode: 'edit', itemId };
    if (el.clipSaveTitle) el.clipSaveTitle.textContent = 'Edit saved clip';
    if (el.clipSaveNote) el.clipSaveNote.textContent = 'Rename, refolder, or retag this bookmark. Clips already placed in songs keep their audio and settings.';
    if (el.clipSaveName) el.clipSaveName.value = item.name;
    fillVaultFolderSelect(item.folderId);
    if (el.clipSaveTags) el.clipSaveTags.value = item.tags.join(', ');
    if (el.clipSaveInfo) {
      const from = item.source && item.source.project ? ` · from ${item.source.project}${item.source.track ? ` · ${item.source.track}` : ''}` : '';
      el.clipSaveInfo.textContent = `${formatTime(item.duration, 1)}${from}`;
    }
    if (el.clipSaveSubmitBtn) el.clipSaveSubmitBtn.textContent = 'Save changes';
    if (el.clipSaveDialog && !el.clipSaveDialog.open) el.clipSaveDialog.showModal();
    window.requestAnimationFrame(() => {
      if (el.clipSaveName) {
        el.clipSaveName.focus();
        el.clipSaveName.select();
      }
    });
  }

  function clipMenuItem(action, label, icon, shortcut = '', disabled = false) {
    return `<button class="clip-menu-item" type="button" role="menuitem" data-menu-action="${escapeHtml(action)}"${disabled ? ' disabled' : ''}><svg class="icon" aria-hidden="true"><use href="#i-${escapeHtml(icon)}"></use></svg><span>${escapeHtml(label)}</span>${shortcut ? `<kbd>${escapeHtml(shortcut)}</kbd>` : ''}</button>`;
  }

  function positionClipMenu(x, y) {
    if (!el.clipMenu) return;
    el.clipMenu.hidden = false;
    el.clipMenu.style.left = '0px';
    el.clipMenu.style.top = '0px';
    const box = el.clipMenu.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, Math.max(8, window.innerWidth - box.width - 8)));
    const top = Math.max(8, Math.min(y, Math.max(8, window.innerHeight - box.height - 8)));
    el.clipMenu.style.left = `${left}px`;
    el.clipMenu.style.top = `${top}px`;
    const first = el.clipMenu.querySelector('.clip-menu-item:not(:disabled)');
    if (first) window.requestAnimationFrame(() => first.focus({ preventScroll: true }));
  }

  function showClipMenu(track, clip, x, y) {
    if (!el.clipMenu) return;
    const hasClipboard = !!(clipClipboard && getBufferRecord(clipClipboard.bufferId));
    const canSplit = ui.position > clip.start + 0.01 && ui.position < clip.start + clip.duration - 0.01;
    const items = [
      clipMenuItem('cut', 'Cut', 'scissors', 'Ctrl+X'),
      clipMenuItem('copy', 'Copy', 'copy', 'Ctrl+C'),
      clipMenuItem('paste', 'Paste at playhead', 'clipboard-paste', 'Ctrl+V', !hasClipboard),
      clipMenuItem('duplicate', 'Duplicate', 'layers', 'D'),
      clipMenuItem('delete', 'Delete', 'trash-2', 'Backspace'),
      '<span class="clip-menu-sep" role="separator"></span>',
      clipMenuItem('split', 'Split at playhead', 'split', 'S', !canSplit),
      '<span class="clip-menu-sep" role="separator"></span>',
      clipMenuItem('save-clip', 'Save to Clips', 'save'),
      clipMenuItem('track-report', 'Open track report', 'info')
    ];
    el.clipMenu.innerHTML = items.join('');
    clipMenuContext = {
      kind: 'clip',
      trackId: track.id,
      clipId: clip.id,
      returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null
    };
    positionClipMenu(x, y);
  }

  function showTrackMenu(track, x, y) {
    if (!el.clipMenu) return;
    const hasClipboard = !!(clipClipboard && getBufferRecord(clipClipboard.bufferId));
    const selected = getSelectedClip();
    const selectedOnTrack = !!(selected && selected.track.id === track.id);
    const items = [
      clipMenuItem('track-report', 'Open track report', 'info'),
      clipMenuItem('track-paste', 'Paste at playhead', 'clipboard-paste', 'Ctrl+V', !hasClipboard),
      clipMenuItem('track-save-selected', 'Save selected clip to Clips', 'save', '', !selectedOnTrack),
      '<span class="clip-menu-sep" role="separator"></span>',
      clipMenuItem('open-vault', 'Open Clip Vault', 'folder-open')
    ];
    el.clipMenu.innerHTML = items.join('');
    clipMenuContext = {
      kind: 'track',
      trackId: track.id,
      returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null
    };
    positionClipMenu(x, y);
  }

  function hideClipMenu(restoreFocus = false) {
    if (!el.clipMenu || el.clipMenu.hidden) {
      clipMenuContext = null;
      return;
    }
    const context = clipMenuContext;
    el.clipMenu.hidden = true;
    el.clipMenu.innerHTML = '';
    clipMenuContext = null;
    if (restoreFocus && context && context.returnFocus && document.contains(context.returnFocus)) {
      try { context.returnFocus.focus({ preventScroll: true }); } catch (error) { /* no focus target */ }
    }
  }

  function selectedClipOnTrack(trackId) {
    const selected = getSelectedClip();
    return selected && selected.track.id === trackId ? selected : null;
  }

  async function runClipMenuAction(action) {
    const context = clipMenuContext;
    if (!context) return;
    hideClipMenu(false);
    const track = getTrack(context.trackId);
    if (!track) return;
    if (context.kind === 'clip') {
      const clip = track.clips.find((entry) => entry.id === context.clipId);
      if (!clip) return;
      selectClip(track.id, clip.id);
      if (action === 'cut') cutSelectedClip();
      else if (action === 'copy') copySelectedClip();
      else if (action === 'paste') pasteClipboardClip();
      else if (action === 'duplicate') duplicateSelectedClip();
      else if (action === 'delete') deleteSelectedClip();
      else if (action === 'split') splitSelectedClip();
      else if (action === 'save-clip') await openClipSaveDialog(track.id, clip.id);
      else if (action === 'track-report') openTrackMeta(track.id, clip.bufferId);
      return;
    }
    if (action === 'track-report') {
      const selected = selectedClipOnTrack(track.id);
      openTrackMeta(track.id, selected ? selected.clip.bufferId : null);
    } else if (action === 'track-paste') {
      pasteClipboardClip();
    } else if (action === 'track-save-selected') {
      const selected = selectedClipOnTrack(track.id);
      if (selected) await openClipSaveDialog(track.id, selected.clip.id);
    } else if (action === 'open-vault') {
      showInspectorPanel();
      ui.panel = 'clips';
      updateTabUI();
      updateInspector();
      ensureVaultLoaded().then(renderVaultPanel).catch(() => renderVaultPanel());
    }
  }

  async function saveVaultArchive() {
    if (recording) {
      showToast('Stop recording before exporting the Clip Vault.');
      return;
    }
    if (typeof window.JSZip === 'undefined') {
      showToast('The archive library did not load. The Clip Vault was not exported.', 'error', 4800);
      return;
    }
    try {
      await ensureVaultLoaded();
      if (!vault.items.length) {
        showToast('The Clip Vault is empty. Save a clip first.', '', 3000);
        return;
      }
      stopVaultPreview();
      setLoading('Packing saved clips…');
      const zip = new window.JSZip();
      const exported = [];
      for (const item of vault.items) {
        const audioBuffer = await getVaultAudioBuffer(item.id);
        const file = `audio/${item.id}.wav`;
        zip.file(file, encodeWav(audioBuffer, 24), { compression: 'STORE' });
        exported.push({ ...item, audioFile: file });
      }
      zip.file('vault.json', JSON.stringify({
        brand: 'Excavationpro Studio',
        format: VAULT_FORMAT,
        version: VAULT_VERSION,
        exportedAt: new Date().toISOString(),
        folders: vault.folders,
        items: exported
      }, null, 2), { compression: 'DEFLATE' });
      zip.file('README.txt', [
        'EXCAVATIONPRO STUDIO — CLIP VAULT ZIP',
        '',
        'Import this .epclips file from the Clips tab in the Studio:',
        'https://excavationpro.ca/music/',
        '',
        'It contains vault.json plus 24-bit WAV copies of every saved clip.',
        'The Clip Vault export is separate from a song project ZIP.'
      ].join('\r\n'), { compression: 'DEFLATE' });
      const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `excavationpro-clip-vault-${stamp}.epclips`);
      showToast('Clip Vault ZIP downloaded. Keep it with your project backups.', 'ok', 3600);
    } catch (error) {
      console.error('[Studio] save vault failed', error);
      showToast('Could not export the Clip Vault.', 'error', 5200);
    } finally {
      hideLoading();
    }
  }

  async function importVaultArchive(file) {
    if (!file) return;
    if (recording) {
      showToast('Stop recording before importing a Clip Vault.');
      return;
    }
    if (typeof window.JSZip === 'undefined') {
      showToast('The archive library did not load, so that vault cannot be imported.', 'error', 4800);
      return;
    }
    stopVaultPreview();
    setLoading('Importing Clip Vault…');
    try {
      const zip = await window.JSZip.loadAsync(file);
      const vaultFile = zip.file('vault.json');
      if (!vaultFile) throw new Error('vault.json is missing. Use a .epclips Clip Vault ZIP, not a song project.');
      const meta = JSON.parse(await vaultFile.async('string'));
      if (!meta || meta.format !== VAULT_FORMAT) throw new Error('That ZIP is not an Excavationpro Clip Vault.');
      await ensureVaultLoaded();
      const importedFolders = normalizeVaultFolders(meta.folders);
      const folderMap = new Map();
      const localFoldersByName = new Map(vault.folders.map((folder) => [folder.name.toLowerCase(), folder]));
      const addedFolders = [];
      for (const folder of importedFolders) {
        let local = localFoldersByName.get(folder.name.toLowerCase());
        if (!local) {
          local = { id: newId('fld'), name: folder.name, createdAt: folder.createdAt };
          localFoldersByName.set(folder.name.toLowerCase(), local);
          addedFolders.push(local);
        }
        folderMap.set(folder.id, local.id);
      }
      const addedItems = [];
      const audios = [];
      let skipped = 0;
      for (const raw of Array.isArray(meta.items) ? meta.items : []) {
        try {
          const audioFile = raw.audioFile || `audio/${raw.id}.wav`;
          const entry = zip.file(audioFile);
          if (!entry) throw new Error('audio missing');
          const encoded = await entry.async('arraybuffer');
          const audioBuffer = await audio.ctx.decodeAudioData(encoded.slice(0));
          const id = newId('vlt');
          const item = normalizeVaultItem({
            ...raw,
            id,
            folderId: raw.folderId ? (folderMap.get(String(raw.folderId)) || '') : '',
            createdAt: raw.createdAt || Date.now(),
            updatedAt: Date.now(),
            duration: audioBuffer.duration,
            sampleRate: audioBuffer.sampleRate,
            channels: audioBuffer.numberOfChannels,
            peaks: (() => {
              const peaks = computePeaks(audioBuffer, 400);
              return { min: Array.from(peaks.min, Number), max: Array.from(peaks.max, Number) };
            })()
          });
          if (!item) throw new Error('invalid clip metadata');
          addedItems.push(item);
          audios.push(vaultAudioRecord(audioBuffer, id));
        } catch (error) {
          skipped += 1;
        }
      }
      if (!addedItems.length && !addedFolders.length) {
        showToast('That vault has no clips to import.', '', 3200);
        return;
      }
      const previousFolderCount = vault.folders.length;
      const previousItemCount = vault.items.length;
      vault.folders.push(...addedFolders);
      vault.items.push(...addedItems);
      try {
        await vaultCommit({ audios });
      } catch (error) {
        vault.folders.length = previousFolderCount;
        vault.items.length = previousItemCount;
        throw error;
      }
      vault.filter = 'all';
      vault.search = '';
      if (el.clipsSearchInput) el.clipsSearchInput.value = '';
      renderVaultPanel();
      showToast(`Imported ${addedItems.length} clip${addedItems.length === 1 ? '' : 's'}${skipped ? ` (${skipped} skipped)` : ''}.`, skipped ? '' : 'ok', 4200);
    } catch (error) {
      console.error('[Studio] import vault failed', error);
      showToast(`Could not import that Clip Vault: ${error.message || 'invalid archive'}`, 'error', 6200);
    } finally {
      hideLoading();
    }
  }

  async function handleClipSaveSubmit() {
    if (!clipSaveContext) return;
    const name = String(el.clipSaveName ? el.clipSaveName.value : '').trim().slice(0, 90);
    if (!name) {
      showToast('Give the clip a name first.', 'error', 3000);
      if (el.clipSaveName) el.clipSaveName.focus();
      return;
    }
    const folderId = el.clipSaveFolder ? el.clipSaveFolder.value : '';
    const tags = el.clipSaveTags ? el.clipSaveTags.value : '';
    const context = clipSaveContext;
    if (el.clipSaveSubmitBtn) el.clipSaveSubmitBtn.disabled = true;
    try {
      if (context.mode === 'edit') {
        const item = findVaultItem(context.itemId);
        if (!item) throw new Error('That saved clip no longer exists.');
        const previous = { name: item.name, folderId: item.folderId, tags: item.tags.slice(), updatedAt: item.updatedAt };
        item.name = name;
        item.folderId = vault.folders.some((folder) => folder.id === folderId) ? folderId : '';
        item.tags = sanitizeVaultTags(tags);
        item.updatedAt = Date.now();
        try {
          await vaultCommit();
        } catch (error) {
          Object.assign(item, previous);
          throw error;
        }
        showToast(`Updated “${item.name}”.`, 'ok', 2400);
      } else {
        const track = getTrack(context.trackId);
        const clip = track && track.clips.find((entry) => entry.id === context.clipId);
        if (!track || !clip) throw new Error('That clip is no longer on the timeline.');
        const item = await saveClipToVault(track, clip, name, folderId, tags);
        showToast(`Saved “${item.name}” to the Clip Vault.`, 'ok', 2800);
      }
      closeDialog(el.clipSaveDialog);
      renderVaultPanel();
      if (el.bpmPanel && ui.panel === 'bpm') renderBpmPanel();
    } catch (error) {
      console.error('[Studio] save clip to vault failed', error);
      const message = error && error.name === 'QuotaExceededError'
        ? 'Browser storage is full. Remove some saved clips or project audio first.'
        : (error.message || 'local storage unavailable');
      showToast(`Could not save to the Clip Vault: ${message}`, 'error', 5600);
    } finally {
      if (el.clipSaveSubmitBtn) el.clipSaveSubmitBtn.disabled = false;
    }
  }

  // ------------------------------------------------------------
  // Loop library and preview
  // ------------------------------------------------------------
  function getLibraryLoop(id) {
    return LOOP_LIBRARY.find((loop) => loop.id === id) || null;
  }

  function setLoopPreviewButton(button, loop, playing) {
    if (!button || !loop) return;
    button.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-${playing ? 'square' : 'play'}"></use></svg>`;
    button.classList.toggle('is-playing', playing);
    button.setAttribute('aria-label', playing ? `Stop preview of ${loop.name}` : `Preview ${loop.name}`);
    button.setAttribute('aria-pressed', String(playing));
    button.title = playing ? 'Stop preview' : 'Preview loop';
  }

  function clearLoopPreview() {
    const current = loopPreview;
    loopPreview = null;
    loopPreviewToken += 1;
    if (!current) return;
    if (current.source) {
      current.source.onended = null;
      try { current.source.stop(); } catch (error) { /* already stopped */ }
      try { current.source.disconnect(); } catch (error) { /* already disconnected */ }
    }
    if (current.gain) {
      try { current.gain.disconnect(); } catch (error) { /* already disconnected */ }
    }
    if (current.button) setLoopPreviewButton(current.button, current.loop, false);
  }

  function stopLoopPreview() {
    clearLoopPreview();
  }

  async function getLibraryLoopBuffer(loop) {
    const key = `${loop.id}:${project.bpm}:${project.beatsPerBar}:${audio.ctx.sampleRate}`;
    if (loopBufferCache.has(key)) return loopBufferCache.get(key);
    let buffer;
    if (loop.kind === 'beat') {
      buffer = await renderBeatPattern(loop.preset, 0);
    } else {
      const preset = SYNTH_PRESETS[loop.preset] || SYNTH_PRESETS['Sub Bass'];
      const matrix = getDefaultSynthMatrix(loop.preset);
      buffer = await renderSynthPattern(loop.preset, preset.defaultOctave || 0, preset.defaultGate || 1, matrix);
    }
    if (loopBufferCache.size > 24) loopBufferCache.clear();
    loopBufferCache.set(key, buffer);
    return buffer;
  }

  async function addLibraryLoop(loop, button) {
    if (recording || recordingStarting) {
      showToast('Stop recording before adding a loop.');
      return;
    }
    if (importBusy) {
      showToast('Wait for the audio import to finish.');
      return;
    }
    stopLoopPreview();
    const original = button ? button.innerHTML : '';
    if (button) {
      button.disabled = true;
      button.textContent = 'Adding…';
    }
    try {
      const audioBuffer = await getLibraryLoopBuffer(loop);
      addGeneratedClip({
        audioBuffer,
        presetName: loop.preset,
        kind: loop.kind,
        target: 'new',
        origin: 'loop-library',
        originDetail: loop.name
      });
    } catch (error) {
      console.error('[Studio] library loop add failed', error);
      showToast('Could not add that loop.', 'error', 4800);
    } finally {
      if (button) {
        button.disabled = false;
        button.innerHTML = original;
      }
    }
  }

  async function previewLibraryLoop(loop, button) {
    if (recording || recordingStarting) {
      showToast('Stop recording before previewing loops.');
      return;
    }
    if (importBusy) {
      showToast('Wait for the audio import to finish.');
      return;
    }
    if (loopPreview && loopPreview.loopId === loop.id) {
      clearLoopPreview();
      return;
    }
    clearLoopPreview();
    const token = loopPreviewToken;
    loopPreview = { token, loopId: loop.id, loop, button, source: null, gain: null };
    setLoopPreviewButton(button, loop, true);
    try {
      if (!audio.ctx) throw new Error('Audio is not available.');
      if (audio.ctx.state === 'suspended') await audio.ctx.resume();
      if (token !== loopPreviewToken) return;
      if (audio.ctx.state !== 'running') {
        if (loopPreview && loopPreview.token === token) clearLoopPreview();
        showToast('The browser has not enabled audio yet. Press Play again.', 'error', 4200);
        return;
      }
      const buffer = await getLibraryLoopBuffer(loop);
      if (token !== loopPreviewToken) return;
      const source = audio.ctx.createBufferSource();
      source.buffer = buffer;
      const gain = audio.ctx.createGain();
      gain.gain.value = 0.78;
      source.connect(gain);
      gain.connect(audio.graph.master.input);
      if (loopPreview && loopPreview.token === token) {
        loopPreview.source = source;
        loopPreview.gain = gain;
      }
      source.onended = () => {
        if (!loopPreview || loopPreview.token !== token) return;
        try { source.disconnect(); } catch (error) { /* already disconnected */ }
        try { gain.disconnect(); } catch (error) { /* already disconnected */ }
        loopPreview = null;
        loopPreviewToken += 1;
        setLoopPreviewButton(button, loop, false);
      };
      const bar = barSec();
      const pos = currentPosition();
      const wait = audio.transport.playing
        ? Math.max(0, Math.ceil((pos + 0.015) / bar) * bar - pos)
        : 0;
      const startTime = audio.ctx.currentTime + wait;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(0.78, startTime + 0.006);
      gain.gain.setValueAtTime(0.78, startTime + Math.max(0.006, buffer.duration - 0.025));
      gain.gain.linearRampToValueAtTime(0, startTime + buffer.duration);
      source.start(startTime);
    } catch (error) {
      console.error('[Studio] loop preview failed', error);
      if (loopPreview && loopPreview.token === token) {
        clearLoopPreview();
        showToast('Could not preview that loop.', 'error', 4200);
      }
    }
  }

  function applyLoopFilter(filter) {
    const next = ['all', 'beats', 'bass', 'chords', 'leads'].includes(filter) ? filter : 'all';
    activeLoopFilter = next;
    if (el.loopGrid) {
      for (const card of el.loopGrid.querySelectorAll('.loop-card')) {
        card.hidden = next !== 'all' && card.dataset.category !== next;
      }
    }
    if (el.libraryFilters) {
      for (const button of el.libraryFilters.querySelectorAll('[data-loop-filter]')) {
        const active = button.dataset.loopFilter === next;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      }
    }
  }

  function renderLoopLibraryCards() {
    if (!el.loopGrid) return;
    el.loopGrid.innerHTML = '';
    for (const loop of LOOP_LIBRARY) {
      const meta = LOOP_CATEGORY_META[loop.category] || { label: 'Loop', color: 'var(--amber)', icon: 'music-2' };
      const card = document.createElement('article');
      card.className = 'loop-card';
      card.dataset.category = loop.category;
      card.dataset.loopId = loop.id;
      card.style.setProperty('--loop-accent', meta.color);
      card.innerHTML = `
        <div class="loop-card-head">
          <span class="loop-card-icon"><svg class="icon" aria-hidden="true"><use href="#i-${meta.icon}"></use></svg></span>
          <div>
            <h3>${loop.name}</h3>
            <p>${loop.blurb}</p>
          </div>
        </div>
        <div class="loop-card-foot">
          <span class="loop-tag">${meta.label} · 1 bar</span>
          <div class="loop-card-actions">
            <button class="loop-preview" type="button" data-loop-preview="${loop.id}" title="Preview loop" aria-label="Preview ${loop.name}" aria-pressed="false"><svg class="icon" aria-hidden="true"><use href="#i-play"></use></svg></button>
            <button class="loop-add" type="button" data-loop-add="${loop.id}" aria-label="Add ${loop.name} on a new track"><svg class="icon" aria-hidden="true"><use href="#i-plus"></use></svg>Add</button>
          </div>
        </div>
      `;
      el.loopGrid.appendChild(card);
    }
    loopCardsBuilt = true;
    applyLoopFilter(activeLoopFilter);
  }

  function updateLoopLibrarySummary() {
    if (!el.librarySummary) return;
    el.librarySummary.textContent = `${formatBpmValue(project.bpm)} BPM · ${project.beatsPerBar}/4 · 1-bar loops`;
  }

  function openLoopLibrary() {
    if (recording || recordingStarting) {
      showToast('Stop recording before opening the loop library.');
      return;
    }
    if (!loopCardsBuilt) renderLoopLibraryCards();
    updateLoopLibrarySummary();
    stopLoopPreview();
    if (el.libraryDialog && !el.libraryDialog.open) el.libraryDialog.showModal();
  }

  function requestAudioImport() {
    if (recording || recordingStarting) {
      showToast('Stop recording before importing audio.');
      return;
    }
    stopLoopPreview();
    el.audioInput.click();
  }

  // ------------------------------------------------------------
  // Track report: BPM, waveform, file metadata, and scanner
  // ------------------------------------------------------------
  function originLabel(rec) {
    if (!rec) return 'No source';
    if (rec.origin === 'import') return 'Imported file';
    if (rec.origin === 'demo') return 'Demo · generated in browser';
    if (rec.origin === 'beat-lab') return 'Beat Lab';
    if (rec.origin === 'synth-lab') return 'Synth Lab';
    if (rec.origin === 'loop-library') return 'Sound Library';
    if (rec.origin === 'recording') return 'Microphone take';
    if (rec.origin === 'module') return 'Add-on module';
    if (rec.origin === 'stretch') return 'Time-stretched to project BPM';
    if (rec.fileInfo) return 'Imported file';
    return 'Locally stored audio';
  }

  function bpmSourceLabel(rec) {
    if (!rec) return 'No audio';
    if (rec.bpmStatus === 'detecting') return 'Scanning locally…';
    if (!Number.isFinite(rec.bpm)) {
      if (rec.bpmStatus === 'failed') return 'No clear pulse found';
      if (rec.bpmStatus === 'unavailable') return 'BPM engine unavailable';
      return 'No BPM estimate yet';
    }
    if (rec.bpmSource === 'manual') return 'Manual adjustment';
    if (rec.bpmSource === 'studio') return 'Known studio tempo';
    if (rec.bpmSource === 'stretched') return 'Time-stretched to project BPM';
    if (Number.isFinite(rec.bpmConfidence)) return `Confidence ${Math.round(rec.bpmConfidence * 100)}%`;
    return 'Estimated locally';
  }

  function getTrackMetaSelection(track) {
    const sources = getTrackSources(track);
    if (!sources.length) return { sources, source: null, clip: null };
    let source = trackMetaView.bufferId ? sources.find((item) => item.bufferId === trackMetaView.bufferId) : null;
    if (!source) {
      const selected = track.clips.find((clip) => clip.id === ui.selectedClipId);
      if (selected) source = sources.find((item) => item.bufferId === selected.bufferId) || null;
    }
    if (!source) source = sources[0];
    const selectedClip = track.clips.find((clip) => clip.id === ui.selectedClipId && clip.bufferId === source.bufferId);
    return { sources, source, clip: selectedClip || source.clips[0] || null };
  }

  function trackMetaFallbackMarkup(rec) {
    const rows = [];
    const add = (key, value) => rows.push(`<div><span>${escapeHtml(key)}</span><b>${escapeHtml(value)}</b></div>`);
    add('Source', originLabel(rec));
    if (rec.origin === 'stretch' && rec.originDetail) add('Transform', rec.originDetail);
    if (rec.fileInfo) {
      add('File', rec.fileInfo.name);
      add('Type', rec.fileInfo.type || 'audio file');
      add('Size', formatBytes(rec.fileInfo.size));
      if (rec.fileInfo.lastModified) add('Modified', new Date(rec.fileInfo.lastModified).toLocaleString());
    }
    add('Buffer', rec.name || 'Audio');
    add('Duration', `${rec.buffer.duration.toFixed(2)} s`);
    add('Sample rate', `${rec.buffer.sampleRate.toLocaleString()} Hz`);
    add('Channels', String(rec.buffer.numberOfChannels));
    add('BPM', Number.isFinite(rec.bpm) ? `${formatBpmValue(rec.bpm)} BPM` : 'Not estimated');
    add('Confidence', rec.bpmConfidence != null ? `${Math.round(rec.bpmConfidence * 100)}%` : '—');
    const note = rec.origin === 'stretch'
      ? 'This is a time-stretched copy of the source buffer. The original file tags were not carried into the new buffer; Undo returns to the unstretched timing.'
      : (rec.fileInfo
        ? 'The deep tag report was not saved with this older import. Re-import the original file to capture tags, encoder markers, generator signatures, and the full scanner report.'
        : (rec.origin && rec.origin !== 'import'
          ? 'This sound was generated or recorded locally in the studio. It has no external file tag map to scan.'
          : 'No source file metadata was stored with this buffer. Re-import the original file to run the full scanner report.'));
    const scanNote = rec.scanError ? `<p class="track-meta-err">Scanner note: ${escapeHtml(rec.scanError)}</p>` : '';
    return `<h3>File metadata</h3><div class="track-meta-facts">${rows.join('')}</div><p class="track-meta-fallback-note">${escapeHtml(note)}</p>${scanNote}`;
  }

  async function renderSavedMetaScan(rec) {
    if (!el.metaScanRoot || !rec.scanCtx) return;
    const token = ++trackMetaRenderToken;
    el.metaScanRoot.hidden = false;
    if (metaScannerUI) {
      try { metaScannerUI.render(rec.scanCtx); } catch (error) { console.warn('[Studio] metadata report render failed', error); }
      return;
    }
    el.metaScanRoot.innerHTML = '<p class="meta-loading">Opening the saved scan report…</p>';
    const meta = await getMetaScanner();
    if (token !== trackMetaRenderToken) return;
    if (!meta || typeof meta.createUI !== 'function') {
      el.metaScanRoot.innerHTML = '<p class="meta-loading">The metadata report could not load. Reload the page and try again.</p>';
      return;
    }
    try {
      metaScannerUI = meta.createUI(el.metaScanRoot);
      metaScannerUI.render(rec.scanCtx);
    } catch (error) {
      console.warn('[Studio] metadata UI failed', error);
      el.metaScanRoot.innerHTML = '<p class="meta-loading">The metadata report could not be displayed.</p>';
    }
  }

  function drawTrackMetaWave() {
    const canvas = el.trackMetaWave;
    if (!canvas) return;
    const c = canvas.getContext('2d');
    if (!c) return;
    const track = getTrack(trackMetaView.trackId);
    const selection = track ? getTrackMetaSelection(track) : { source: null, clip: null };
    const source = selection.source;
    const guide = getBpmGuide();
    if (!source) {
      c.clearRect(0, 0, canvas.width, canvas.height);
      if (el.trackMetaWaveNote) el.trackMetaWaveNote.textContent = 'No decoded audio to draw yet.';
      return;
    }
    const rec = source.rec;
    const peaks = rec.peaks;
    const n = peaks.min.length;
    const total = Math.max(rec.duration, 0.001);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssWidth = Math.max(320, Math.round(canvas.clientWidth || 820));
    const cssHeight = 196;
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.height = `${cssHeight}px`;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cssWidth, cssHeight);
    c.fillStyle = '#0a1118';
    c.fillRect(0, 0, cssWidth, cssHeight);
    const mid = cssHeight / 2;
    const scale = cssHeight * 0.37;

    c.fillStyle = 'rgba(174, 205, 230, 0.78)';
    for (let x = 0; x < cssWidth; x += 1) {
      const t0 = x / cssWidth;
      const t1 = (x + 1) / cssWidth;
      let i0 = Math.floor(t0 * n);
      let i1 = Math.ceil(t1 * n);
      if (i1 <= i0) i1 = i0 + 1;
      let lo = 0;
      let hi = 0;
      for (let i = i0; i < i1 && i < n; i += 1) {
        if (peaks.min[i] < lo) lo = peaks.min[i];
        if (peaks.max[i] > hi) hi = peaks.max[i];
      }
      const y1 = mid - hi * scale;
      const y2 = mid - lo * scale;
      c.fillRect(x, y1, 1, Math.max(1, y2 - y1));
    }
    c.fillStyle = 'rgba(255, 255, 255, 0.13)';
    c.fillRect(0, mid, cssWidth, 1);

    if (selection.clip) {
      const x1 = clamp(selection.clip.offset / total, 0, 1) * cssWidth;
      const x2 = clamp((selection.clip.offset + selection.clip.duration) / total, 0, 1) * cssWidth;
      c.fillStyle = 'rgba(228, 174, 97, 0.065)';
      c.fillRect(x1, 0, Math.max(1, x2 - x1), cssHeight);
      c.strokeStyle = 'rgba(255, 209, 143, 0.5)';
      c.lineWidth = 1;
      c.strokeRect(x1 + 0.5, 0.5, Math.max(1, x2 - x1) - 1, cssHeight - 1);
    }

    const beatsPerBar = Math.max(1, Math.round(project.beatsPerBar || 4));
    const drawGrid = (bpm, color, strongColor, dashed) => {
      if (!Number.isFinite(bpm) || bpm <= 0) return;
      const beatSec = 60 / bpm;
      const beatPx = (beatSec / total) * cssWidth;
      const step = beatPx < 7 ? beatsPerBar : 1;
      c.save();
      c.lineWidth = 1;
      for (let beat = 0; beat * beatSec < total; beat += 1) {
        if (beat % step !== 0) continue;
        const x = Math.round((beat * beatSec / total) * cssWidth) + 0.5;
        const isBar = beat % beatsPerBar === 0;
        c.beginPath();
        c.setLineDash(dashed && !isBar ? [3, 4] : []);
        c.strokeStyle = isBar ? strongColor : color;
        c.moveTo(x, 0);
        c.lineTo(x, cssHeight);
        c.stroke();
      }
      c.restore();
    };
    const fileBpm = Number.isFinite(rec.bpm) ? rec.bpm : null;
    drawGrid(guide.anchor, 'rgba(228, 174, 97, 0.19)', 'rgba(255, 209, 143, 0.42)', false);
    if (fileBpm != null && Math.abs(fileBpm - guide.anchor) > 0.02) {
      drawGrid(fileBpm, 'rgba(97, 213, 206, 0.22)', 'rgba(97, 213, 206, 0.48)', true);
    }

    if (el.trackMetaWaveNote) {
      const bits = ['full source waveform'];
      if (fileBpm != null && Math.abs(fileBpm - guide.anchor) > 0.02) {
        bits.push(`teal grid ${formatBpmValue(fileBpm)} BPM`);
        bits.push(`amber grid anchor ${formatBpmValue(guide.anchor)} BPM`);
      } else if (fileBpm != null) {
        bits.push(`project beat grid ${formatBpmValue(fileBpm)} BPM`);
      } else {
        bits.push('no file BPM estimate');
        bits.push(`amber grid anchor ${formatBpmValue(guide.anchor)} BPM`);
      }
      el.trackMetaWaveNote.textContent = bits.join(' · ');
    }
    canvas.setAttribute('aria-label', `${rec.name} waveform${fileBpm != null ? ` with beat grid at ${formatBpmValue(fileBpm)} BPM` : ''}. Project anchor ${formatBpmValue(guide.anchor)} BPM.`);
  }

  function refreshTrackMeta() {
    if (!el.trackMetaDialog) return;
    const track = getTrack(trackMetaView.trackId);
    if (!track) {
      if (el.trackMetaDialog.open) el.trackMetaDialog.close();
      return;
    }
    const selection = getTrackMetaSelection(track);
    const source = selection.source;
    const rec = source ? source.rec : null;
    trackMetaView.bufferId = source ? source.bufferId : null;
    ++trackMetaRenderToken;
    const guide = getBpmGuide();
    const info = getTrackBpmInfo(track);
    el.trackMetaTitle.textContent = track.name || 'Track report';
    el.trackMetaSub.textContent = source
      ? 'BPM Finder tempo estimate, waveform, file metadata, and scanned tags for the selected source.'
      : 'This track does not have any audio yet. Import a file, add a loop, or record a take first.';
    const waveCard = el.trackMetaWave ? el.trackMetaWave.closest('.track-meta-wavecard') : null;
    if (waveCard) waveCard.hidden = !source;
    if (el.trackMetaSources) el.trackMetaSources.hidden = selection.sources.length < 2;
    if (el.trackMetaGenerated) el.trackMetaGenerated.hidden = true;
    if (el.metaScanRoot) {
      el.metaScanRoot.hidden = true;
      if (el.metaScanRoot.dataset) el.metaScanRoot.removeAttribute('aria-busy');
    }
    el.trackMetaAnchor.textContent = `${formatBpmValue(guide.anchor)} BPM`;
    el.trackMetaRange.textContent = `Range ${formatBpmValue(guide.low)}–${formatBpmValue(guide.high)} BPM`;
    el.trackMetaAlign.dataset.state = info.state;
    el.trackMetaAlign.textContent = info.state === 'aligned' ? 'In range'
      : info.state === 'off' ? 'Outside range'
        : info.state === 'detecting' ? 'Scanning'
          : info.state === 'empty' ? 'No audio'
            : '—';
    el.trackMetaAlignNote.textContent = info.state === 'aligned'
      ? 'Every source on this track is inside the project range.'
      : info.state === 'off'
        ? 'At least one source is outside the project range. Compare on the waveform.'
        : info.state === 'detecting'
          ? 'Reading the source clips locally with BPM Finder…'
          : info.state === 'empty'
            ? 'No audio is attached to this track yet.'
            : 'No BPM estimate is available for this track yet.';

    if (el.trackMetaSources) {
      const chips = document.createDocumentFragment();
      for (const item of selection.sources) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `track-meta-source-chip${item.bufferId === trackMetaView.bufferId ? ' is-active' : ''}`;
        chip.setAttribute('aria-pressed', String(item.bufferId === trackMetaView.bufferId));
        chip.textContent = `${item.rec.name}${Number.isFinite(item.rec.bpm) ? ` · ${formatBpmValue(item.rec.bpm)} BPM` : ''}`;
        chip.title = `Show ${item.rec.name}`;
        chip.addEventListener('click', () => {
          trackMetaView.bufferId = item.bufferId;
          refreshTrackMeta();
        });
        chips.appendChild(chip);
      }
      el.trackMetaSources.replaceChildren(chips);
    }

    if (!source) {
      el.trackMetaBpm.textContent = '—';
      el.trackMetaConfidence.textContent = 'No audio';
      el.trackMetaSourceName.textContent = 'No audio on this track';
      el.trackMetaSourceDetail.textContent = 'Import a file, add a loop, or record a take.';
      if (el.trackMetaHalfBtn) el.trackMetaHalfBtn.disabled = true;
      if (el.trackMetaDoubleBtn) el.trackMetaDoubleBtn.disabled = true;
      if (el.trackMetaUseAnchorBtn) {
        el.trackMetaUseAnchorBtn.disabled = true;
        el.trackMetaUseAnchorBtn.textContent = 'Use BPM as project anchor';
      }
      if (el.trackMetaFooter) el.trackMetaFooter.textContent = 'Local analysis · no audio leaves this browser';
      drawTrackMetaWave();
      return;
    }

    el.trackMetaBpm.textContent = Number.isFinite(rec.bpm) ? formatBpmValue(rec.bpm) : '—';
    el.trackMetaConfidence.textContent = bpmSourceLabel(rec);
    el.trackMetaSourceName.textContent = (rec.fileInfo && rec.fileInfo.name) || rec.name || selection.clip.name;
    el.trackMetaSourceDetail.textContent = `${originLabel(rec)}${rec.fileInfo ? ` · ${formatBytes(rec.fileInfo.size)}` : ''}`;
    if (el.trackMetaHalfBtn) el.trackMetaHalfBtn.disabled = !Number.isFinite(rec.bpm) || !!recording;
    if (el.trackMetaDoubleBtn) el.trackMetaDoubleBtn.disabled = !Number.isFinite(rec.bpm) || !!recording;
    if (el.trackMetaUseAnchorBtn) {
      const targetBpm = Number.isFinite(rec.bpm) ? clamp(Math.round(rec.bpm * 10) / 10, 40, 240) : null;
      el.trackMetaUseAnchorBtn.disabled = targetBpm == null || !!recording || Math.abs(targetBpm - project.bpm) < 0.05;
      el.trackMetaUseAnchorBtn.textContent = targetBpm != null
        ? `${Math.abs(targetBpm - project.bpm) < 0.05 ? 'Project anchor' : 'Use'} ${formatBpmValue(targetBpm)} BPM${Math.abs(targetBpm - project.bpm) < 0.05 ? '' : ' as anchor'}`
        : 'Use BPM as project anchor';
    }
    if (el.trackMetaFooter) el.trackMetaFooter.textContent = 'Local analysis · no audio leaves this browser';
    if (rec.scanCtx) {
      renderSavedMetaScan(rec);
    } else {
      if (el.trackMetaGenerated) {
        el.trackMetaGenerated.hidden = false;
        el.trackMetaGenerated.innerHTML = trackMetaFallbackMarkup(rec);
      }
    }
    window.requestAnimationFrame(drawTrackMetaWave);
  }

  function openTrackMeta(trackId, bufferId = null) {
    const track = getTrack(trackId);
    if (!track) return;
    let targetBuffer = bufferId;
    if (!targetBuffer) {
      const selected = track.clips.find((clip) => clip.id === ui.selectedClipId);
      targetBuffer = selected ? selected.bufferId : (track.clips[0] ? track.clips[0].bufferId : null);
    }
    trackMetaView = { trackId, bufferId: targetBuffer };
    if (!el.trackMetaDialog) return;
    if (!el.trackMetaDialog.open) el.trackMetaDialog.showModal();
    refreshTrackMeta();
    window.requestAnimationFrame(drawTrackMetaWave);
  }

  function nudgeTrackMetaBpm(factor) {
    if (recording) {
      showToast('Stop recording before changing a track BPM.');
      return;
    }
    const track = getTrack(trackMetaView.trackId);
    if (!track) return;
    const { source, clip } = getTrackMetaSelection(track);
    if (!source || !Number.isFinite(source.rec.bpm)) {
      showToast('There is no BPM estimate on this source to adjust.');
      return;
    }
    const rec = source.rec;
    const next = clamp(rec.bpm * factor, BPM_MIN, BPM_MAX);
    rec.bpm = next;
    rec.bpmSource = 'manual';
    rec.bpmStatus = 'ready';
    if (rec.scanCtx) {
      rec.scanCtx.bpm = next;
      rec.scanCtx.confidence = rec.bpmConfidence;
    }
    savedBufferIds.delete(rec.id);
    markDirty();
    syncAllTrackRows();
    renderBpmPanel();
    refreshTrackMeta();
    showToast(`BPM adjusted to ${formatBpmValue(next)}${clip ? ` for “${clip.name}”` : ''}.`, 'ok', 2600);
  }

  function useTrackMetaBpmAsAnchor() {
    if (recording) {
      showToast('Stop recording before changing the project BPM anchor.');
      return;
    }
    const track = getTrack(trackMetaView.trackId);
    if (!track) return;
    const { source } = getTrackMetaSelection(track);
    if (!source || !Number.isFinite(source.rec.bpm)) return;
    const next = clamp(Math.round(source.rec.bpm * 10) / 10, 40, 240);
    if (Math.abs(next - project.bpm) < 0.05) {
      refreshTrackMeta();
      return;
    }
    structuralChange('Set project BPM anchor', () => {
      project.bpm = next;
    });
    refreshTrackMeta();
    showToast(`Project BPM anchor set to ${formatBpmValue(next)} BPM.`, 'ok', 2600);
  }

  // ------------------------------------------------------------
  // WAV encoding and immediate downloads
  // ------------------------------------------------------------
  function encodeWav(audioBuffer, bitDepth = 24) {
    const channels = Math.max(1, Math.min(2, audioBuffer.numberOfChannels));
    const length = audioBuffer.length;
    const sampleRate = audioBuffer.sampleRate;
    const depth = bitDepth === 16 ? 16 : 24;
    const bytesPerSample = depth / 8;
    const blockAlign = channels * bytesPerSample;
    const dataSize = length * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
    const writeString = (offset, text) => {
      for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
    };
    writeString(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, depth, true);
    writeString(36, 'data');
    view.setUint32(40, dataSize, true);
    const channelData = [];
    for (let ch = 0; ch < channels; ch += 1) channelData.push(audioBuffer.getChannelData(ch));
    const max = Math.pow(2, depth - 1) - 1;
    let offset = 44;
    for (let i = 0; i < length; i += 1) {
      for (let ch = 0; ch < channels; ch += 1) {
        let sample = clampNum(channelData[ch][i], -1, 1, 0);
        const value = Math.round(sample * max);
        if (depth === 16) {
          view.setInt16(offset, value, true);
          offset += 2;
        } else {
          let encoded = value;
          if (encoded < 0) encoded += 0x1000000;
          view.setUint8(offset, encoded & 0xff);
          view.setUint8(offset + 1, (encoded >> 8) & 0xff);
          view.setUint8(offset + 2, (encoded >> 16) & 0xff);
          offset += 3;
        }
      }
    }
    return buffer;
  }

  function peakOf(audioBuffer) {
    let peak = 0;
    for (let ch = 0; ch < audioBuffer.numberOfChannels; ch += 1) {
      const data = audioBuffer.getChannelData(ch);
      for (let i = 0; i < data.length; i += 1) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
    }
    return peak;
  }

  function formatPeak(peak) {
    if (peak <= 0.000001) return 'Silent';
    return `${(20 * Math.log10(peak)).toFixed(1)} dB`;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // ------------------------------------------------------------
  // Session replacement and restore
  // ------------------------------------------------------------
  async function waitForSaveIdle() {
    let guard = 0;
    while (saveInFlight && guard < 120) {
      guard += 1;
      await new Promise((resolve) => window.setTimeout(resolve, 40));
    }
  }

  // ------------------------------------------------------------
  // Cross-window local-session sync
  // ------------------------------------------------------------
  function broadcastSessionSave(savedAt) {
    if (!sessionSyncChannel) return;
    try {
      sessionSyncChannel.postMessage({ type: 'studio-saved', tabId: studioTabId, savedAt });
    } catch (error) { /* a closing tab can lose its channel */ }
  }

  function initSessionSync() {
    if (typeof window.BroadcastChannel !== 'function') return;
    try {
      sessionSyncChannel = new window.BroadcastChannel('excavationpro-studio-session');
      sessionSyncChannel.addEventListener('message', (event) => {
        const message = event.data;
        if (!message || message.type !== 'studio-saved' || message.tabId === studioTabId) return;
        noteRemoteSessionSave(Number(message.savedAt));
      });
    } catch (error) {
      sessionSyncChannel = null;
    }
  }

  function noteRemoteSessionSave(savedAt) {
    if (!Number.isFinite(savedAt) || savedAt <= 0 || savedAt <= localSessionSavedAt) return;
    remoteSyncPendingAt = Math.max(remoteSyncPendingAt, savedAt);
    if (remoteSyncTimer) return;
    remoteSyncTimer = window.setTimeout(() => {
      remoteSyncTimer = null;
      maybeSyncFromRemote();
    }, 250);
  }

  function notifyRemoteSessionConflict() {
    if (Date.now() - lastRemoteNoticeAt < 4000) return;
    lastRemoteNoticeAt = Date.now();
    showToast('Another studio window saved newer changes. Reload here before editing further.', 'error', 5000);
  }

  async function syncSessionFromDisk() {
    if (sessionSyncReloading) return;
    if (remoteSyncPendingAt <= localSessionSavedAt) return;
    sessionSyncReloading = true;
    try {
      const restored = await restoreSavedSession();
      if (restored) {
        setSaveStatus('Synced from another window');
        for (const toast of el.toastStack ? el.toastStack.children : []) toast.remove();
      }
    } catch (error) {
      console.warn('[Studio] cross-window sync failed', error);
    } finally {
      sessionSyncReloading = false;
    }
    if (remoteSyncPendingAt > localSessionSavedAt && bootComplete) maybeSyncFromRemote();
  }

  function remoteSyncReady() {
    if (!bootComplete || !remoteSyncPendingAt || remoteSyncPendingAt <= localSessionSavedAt) return false;
    if (sessionSyncReloading) return false;
    if (recording || recordingStarting || transportStarting || exporting || importBusy) return false;
    if (saveTimer || saveInFlight || history.pending || audio.transport.playing) return false;
    if (document.querySelector('dialog[open]')) return false;
    const active = document.activeElement;
    if (active) {
      if (active.isContentEditable) return false;
      if (active.tagName === 'TEXTAREA') return false;
      if (active.tagName === 'INPUT') {
        const type = String(active.type || 'text').toLowerCase();
        if (!['range', 'checkbox', 'radio', 'button', 'submit', 'file'].includes(type)) return false;
      }
    }
    return true;
  }

  function maybeSyncFromRemote() {
    if (remoteSyncTimer) return;
    if (!bootComplete || !remoteSyncPendingAt || remoteSyncPendingAt <= localSessionSavedAt) return;
    if (!remoteSyncReady()) {
      if (document.hasFocus()) notifyRemoteSessionConflict();
      return;
    }
    syncSessionFromDisk();
  }

  function syncRemoteOnFocus() {
    if (!bootComplete || !remoteSyncPendingAt || remoteSyncPendingAt <= localSessionSavedAt) return;
    if (remoteSyncTimer) {
      window.clearTimeout(remoteSyncTimer);
      remoteSyncTimer = null;
    }
    if (!remoteSyncReady()) {
      notifyRemoteSessionConflict();
      return;
    }
    syncSessionFromDisk();
  }

  async function replaceSessionData(projectData, bufferData, options = {}) {
    if (recording) {
      showToast('Stop recording before replacing the session.');
      return false;
    }
    flushPendingEdit();
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    stopVaultPreview();
    const wasPlaying = audio.transport.playing;
    if (wasPlaying) stopTransportAt(0);
    await waitForSaveIdle();
    history.undo = [];
    history.redo = [];
    history.pending = null;
    clipClipboard = null;
    project = normalizeProject(projectData);
    buffers.clear();
    savedBufferIds.clear();
    for (const item of bufferData || []) {
      if (!item || !item.buffer) continue;
      createBufferRecord(item.buffer, item.name || 'Audio', item.id, item);
    }
    adoptMidiRenderSignatures();
    ensureSelection();
    ui.selectedTrackId = project.tracks[0] ? project.tracks[0].id : null;
    ui.selectedClipId = null;
    ui.armedTrackId = null;
    ui.position = 0;
    rebuildLiveGraph();
    renderAll({ resetScroll: true });
    if (options.save !== false) {
      try {
        db = await ensureDb();
        await idbClear(db);
        savedBufferIds.clear();
        await saveSessionNow();
      } catch (error) {
        console.error('[Studio] session save', error);
        setSaveStatus('Autosave unavailable — use Save', 'error');
      }
    }
    updateHistoryButtons();
    window.setTimeout(() => { backfillBufferBpms(); }, 800);
    return true;
  }

  async function restoreSavedSession() {
    const loaded = await loadSessionFromDb();
    if (!loaded) return false;
    const available = new Set((loaded.buffers || []).map((b) => b.id));
    for (const track of loaded.project.tracks) {
      for (const clip of track.clips) {
        if (!clip.bufferId || !available.has(clip.bufferId)) throw new Error('A saved clip has no audio.');
      }
    }
    if (audio.transport.playing) stopTransportAt(0);
    project = loaded.project;
    history.undo = [];
    history.redo = [];
    history.pending = null;
    clipClipboard = null;
    localSessionSavedAt = Number(loaded.meta.savedAt) || localSessionSavedAt;
    buffers.clear();
    savedBufferIds.clear();
    for (const item of loaded.buffers) {
      createBufferRecord(item.buffer, item.name, item.id, item);
      savedBufferIds.add(item.id);
    }
    adoptMidiRenderSignatures();
    ui.selectedTrackId = project.tracks[0] ? project.tracks[0].id : null;
    ui.selectedClipId = null;
    ui.armedTrackId = null;
    ui.position = 0;
    rebuildLiveGraph();
    renderAll({ resetScroll: true });
    updateHistoryButtons();
    return true;
  }

  async function loadDemoSession() {
    if (recording) {
      showToast('Stop recording before loading the demo.');
      return;
    }
    setLoading('Building the demo session…');
    try {
      const demo = await buildDemoSession();
      await replaceSessionData(demo.project, demo.buffers, { save: true });
      showToast('Demo session loaded — press Play.', 'ok', 2800);
    } catch (error) {
      console.error('[Studio] demo build failed', error);
      showToast('Could not build the demo session.', 'error', 5000);
    } finally {
      hideLoading();
    }
  }

  async function loadBlankSession() {
    if (recording) {
      showToast('Stop recording before starting a new session.');
      return;
    }
    await replaceSessionData(blankProject(), [], { save: true });
    showToast('Blank session ready.', 'ok', 1800);
  }

  // ------------------------------------------------------------
  // Project archive save / open
  // ------------------------------------------------------------
  async function saveProjectArchive() {
    if (recording) {
      showToast('Stop recording before saving the project.');
      return;
    }
    if (typeof window.JSZip === 'undefined') {
      showToast('The project archive library did not load. Use Export WAV instead.', 'error', 5000);
      return;
    }
    try {
      const zip = new window.JSZip();
      const meta = {
        format: SESSION_FORMAT,
        version: PROJECT_VERSION,
        savedAt: new Date().toISOString(),
        project: serializeProject(),
        buffers: []
      };
      const used = collectUsedBufferIds();
      for (const id of used) {
        const rec = getBufferRecord(id);
        if (!rec) continue;
        const wav = encodeWav(rec.buffer, 24);
        const name = `audio/${id}.wav`;
        zip.file(name, wav, { compression: 'STORE' });
        meta.buffers.push({ id, name: rec.name, file: name, ...bufferAnalysisPayload(rec) });
      }
      zip.file('project.json', JSON.stringify(meta, null, 2), { compression: 'DEFLATE' });
      zip.file('manifest.json', JSON.stringify({
        brand: 'Excavationpro Studio',
        product: 'Music Architect',
        format: SESSION_FORMAT,
        formatVersion: PROJECT_VERSION,
        projectName: project.name,
        savedAt: meta.savedAt,
        audioFiles: meta.buffers.length,
        openWith: 'https://excavationpro.ca/music/'
      }, null, 2), { compression: 'DEFLATE' });
      zip.file('README.txt', [
        'EXCAVATIONPRO STUDIO — MUSIC ARCHITECT PROJECT ZIP',
        '',
        'This .epstudio file is a full project archive, not just a stereo mix.',
        '',
        'To reopen it:',
        '1. Go to https://excavationpro.ca/music/',
        '2. Choose Open ZIP, or drop this file onto the Studio.',
        '',
        'It contains:',
        '- project.json — tracks, clips, mix, BPM, automation, groups, sections, modules, and project settings',
        '- audio/*.wav — every audio buffer used by the project, including rendered MIDI clips',
        '- MIDI clips keep their note data in project.json; the matching audio buffer is stored under audio/',
        '- manifest.json — project identity and version',
        '',
        'Keep this file to return to the full multitrack session on another machine.',
        'It is a standard ZIP container, but the .epstudio extension keeps it branded.',
        'Audio buffers are stored unrendered; the track, master, and add-on settings in',
        'project.json recreate the mix when the project is reopened.',
        'Clip Vault bookmarks are separate; export the vault from the Clips tab to move them.'
      ].join('\r\n'), { compression: 'DEFLATE' });
      const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
      const filename = `${slugify(project.name)}.epstudio`;
      downloadBlob(blob, filename);
      showToast(`Full project ZIP downloaded: ${filename}. Drop it back on the Studio to reopen.`, 'ok', 3800);
    } catch (error) {
      console.error('[Studio] save archive failed', error);
      showToast('Could not build the project archive.', 'error', 5000);
    }
  }

  async function openProjectFile(file) {
    if (!file) return;
    if (recording) {
      showToast('Stop recording before opening a project.');
      return;
    }
    if (typeof window.JSZip === 'undefined') {
      showToast('The project archive library did not load, so that file cannot be opened.', 'error', 5000);
      return;
    }
    setLoading('Opening project archive…');
    try {
      const zip = await window.JSZip.loadAsync(file);
      const projectFile = zip.file('project.json');
      if (!projectFile) throw new Error('project.json is missing.');
      const meta = JSON.parse(await projectFile.async('string'));
      if (!meta || !meta.project) throw new Error('Project data is missing.');
      if (meta.format && meta.format !== SESSION_FORMAT) throw new Error('That archive is not an Excavationpro Studio project.');
      const idMap = new Map();
      const decoded = [];
      for (const entry of meta.buffers || []) {
        const zipEntry = entry.file ? zip.file(entry.file) : null;
        if (!zipEntry) throw new Error(`Audio file missing: ${entry.file || entry.id}`);
        const arrayBuffer = await zipEntry.async('arraybuffer');
        const audioBuffer = await audio.ctx.decodeAudioData(arrayBuffer.slice(0));
        const newBufferId = newId('buf');
        idMap.set(entry.id, newBufferId);
        decoded.push({
          id: newBufferId,
          name: entry.name || entry.id,
          buffer: audioBuffer,
          bpm: entry.bpm,
          bpmConfidence: entry.bpmConfidence,
          bpmSource: entry.bpmSource,
          bpmStatus: entry.bpmStatus,
          origin: entry.origin,
          originDetail: entry.originDetail,
          fileInfo: entry.fileInfo,
          scanCtx: entry.scanCtx,
          scanError: entry.scanError
        });
      }
      const nextProject = normalizeProject(meta.project);
      const available = new Set(decoded.map((b) => b.id));
      for (const track of nextProject.tracks) {
        for (const clip of track.clips) {
          const mapped = idMap.get(clip.bufferId);
          if (!mapped || !available.has(mapped)) throw new Error('A clip references audio that is not in the archive.');
          clip.bufferId = mapped;
        }
      }
      const ok = await replaceSessionData(nextProject, decoded, { save: true });
      if (ok) showToast('Project archive opened.', 'ok', 2400);
    } catch (error) {
      console.error('[Studio] open archive failed', error);
      showToast(`Could not open that project: ${error.message || 'invalid archive'}`, 'error', 6500);
    } finally {
      hideLoading();
      el.projectInput.value = '';
    }
  }

  // ------------------------------------------------------------
  // Microphone recording
  // ------------------------------------------------------------
  function pickRecorderMime() {
    if (!window.MediaRecorder) return '';
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (const candidate of candidates) {
      try {
        if (window.MediaRecorder.isTypeSupported(candidate)) return candidate;
      } catch (error) { /* try next */ }
    }
    return '';
  }

  function stopMicStream(rec) {
    if (!rec || !rec.stream) return;
    for (const track of rec.stream.getTracks()) {
      try { track.stop(); } catch (error) { /* no-op */ }
    }
  }

  function trimBufferStart(buffer, seconds) {
    const startSample = Math.floor(Math.max(0, seconds) * buffer.sampleRate);
    if (startSample <= 0) return buffer;
    const remaining = buffer.length - startSample;
    if (remaining < Math.floor(buffer.sampleRate * 0.02)) return buffer;
    const out = audio.ctx.createBuffer(buffer.numberOfChannels, remaining, buffer.sampleRate);
    for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
      out.copyToChannel(buffer.getChannelData(ch).subarray(startSample), ch);
    }
    return out;
  }

  function updateRecordPill(position) {
    if (!el.recordPill) return;
    if (!recording) {
      el.recordPill.hidden = true;
      return;
    }
    el.recordPill.hidden = false;
    const elapsed = Math.max(0, num(position, 0) - recording.startPos);
    el.recordTime.textContent = formatTime(elapsed, 0);
  }

  async function stretchSelectedClip(ratioInput, semitonesInput, explicitClipId) {
    const found = explicitClipId ? findClipById(explicitClipId) : getSelectedClip();
    if (!found || found.clip.kind === 'midi') {
      showToast('Select an audio clip to pitch or time-stretch.');
      return null;
    }
    const { clip } = found;
    const rec = getBufferRecord(clip.bufferId);
    if (!rec || !rec.buffer) return null;
    const timeRatio = clampNum(ratioInput, 0.5, 2.0, 1);
    const pitchSemitones = clampNum(semitonesInput, -12, 12, 0);
    if (Math.abs(timeRatio - 1) < 0.01 && Math.abs(pitchSemitones) < 0.05) {
      showToast('Adjust Pitch or Stretch before applying.');
      return null;
    }
    openTempoFitDialog('Processing clip', 'Signalsmith Stretch WASM is applying pitch/time-stretch locally…');
    try {
      const worker = await getTempoStretchWorker();
      const data = await worker.process({
        sampleRate: rec.buffer.sampleRate,
        channels: audioBufferToChannels(rec.buffer),
        timeRatio,
        pitchSemitones,
        quality: 'high'
      });
      const outBuf = tempoAudioDataToBuffer(data, audio.ctx);
      closeTempoFitDialog();
      const label = `Pitch/Stretch (${pitchSemitones >= 0 ? '+' : ''}${pitchSemitones}st · ×${timeRatio.toFixed(2)})`;
      structuralChange(label, () => {
        const nextRec = createBufferRecord(outBuf, `${clip.name} · ${pitchSemitones}st`, undefined, { origin: 'stretch' });
        const nextOff = clamp(clip.offset * timeRatio, 0, Math.max(0, outBuf.duration - CLIP_MIN));
        clip.bufferId = nextRec.id;
        clip.offset = nextOff;
        clip.duration = clamp(clip.duration * timeRatio, CLIP_MIN, Math.max(CLIP_MIN, outBuf.duration - nextOff));
        clip.loopSpan = 0;
        clip.fadeIn = Math.min(clip.fadeIn, clip.duration);
        clip.fadeOut = Math.min(clip.fadeOut, clip.duration);
      });
      showToast(`Applied ${pitchSemitones >= 0 ? '+' : ''}${pitchSemitones} st · ×${timeRatio.toFixed(2)}.`, 'ok', 2400);
      return { duration: clip.duration, bufferId: clip.bufferId };
    } catch (error) {
      closeTempoFitDialog();
      showToast(`Clip stretch failed: ${tempoStretchErrorText(error)}`, 'error', 5000);
      return null;
    }
  }

  async function applyVocalPitchSnap(opts = {}) {
    const found = opts.clipId ? findClipById(opts.clipId) : getSelectedClip();
    if (!found || found.clip.kind === 'midi') {
      showToast('Select a vocal/audio clip first.');
      return null;
    }
    const { clip } = found;
    const rec = getBufferRecord(clip.bufferId);
    if (!rec || !rec.buffer) return null;
    const keyIdx = clampNum(opts.keyIdx != null ? opts.keyIdx : (el.clipSnapKey ? el.clipSnapKey.value : 0), 0, 11, 0);
    const scaleId = opts.scaleId || (el.clipSnapScale ? el.clipSnapScale.value : 'major');
    const strength = clampNum(opts.strength != null ? opts.strength : (el.clipSnapStrength ? el.clipSnapStrength.value : 0.85), 0, 1, 0.85);
    const useGate = opts.useGate != null ? !!opts.useGate : !!(el.clipSnapGate && el.clipSnapGate.checked);

    const SCALE_SET = {
      chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      major: [0, 2, 4, 5, 7, 9, 11],
      minor: [0, 2, 3, 5, 7, 8, 10]
    };
    const allowed = new Set((SCALE_SET[scaleId] || SCALE_SET.major).map((n) => (n + keyIdx) % 12));
    openTempoFitDialog('Vocal Pitch Snap', 'Analyzing voiced pitch with Pitchy and correcting via Signalsmith WASM…');
    try {
      const { PitchDetector } = await import('/music/modules/pitch-tuner/vendor/pitchy.js');
      const src = rec.buffer;
      const win = Math.min(2048, src.length);
      const detector = PitchDetector.forFloat32Array(win);
      const ch0 = src.getChannelData(0);
      const sampleWin = new Float32Array(win);
      const hop = Math.max(512, Math.floor(src.sampleRate * 0.08));
      const deltas = [];
      for (let pos = 0; pos + win <= src.length; pos += hop) {
        sampleWin.set(ch0.subarray(pos, pos + win));
        const [freq, clarity] = detector.findPitch(sampleWin, src.sampleRate);
        if (!freq || clarity < 0.72 || freq < 70 || freq > 1100) continue;
        const midi = 69 + 12 * Math.log2(freq / 440);
        const pc = ((Math.round(midi) % 12) + 12) % 12;
        let best = Math.round(midi);
        let bestDist = 99;
        for (let cand = Math.round(midi) - 2; cand <= Math.round(midi) + 2; cand += 1) {
          if (allowed.has(((cand % 12) + 12) % 12)) {
            const d = Math.abs(cand - midi);
            if (d < bestDist) { bestDist = d; best = cand; }
          }
        }
        if (Math.abs(best - midi) <= 1.2 && bestDist < 99) deltas.push(best - midi);
      }
      const avgShift = deltas.length ? (deltas.reduce((a, b) => a + b, 0) / deltas.length) * strength : 0;

      // Optional gentle noise gate + 6.5 kHz de-ess pass before WASM pitch shift.
      let workBuf = src;
      if (useGate) {
        const off = new OfflineAudioContext(src.numberOfChannels, src.length, src.sampleRate);
        const sNode = off.createBufferSource();
        sNode.buffer = src;
        const deEss = off.createBiquadFilter();
        deEss.type = 'peaking';
        deEss.frequency.value = 6500;
        deEss.Q.value = 2.2;
        deEss.gain.value = -4.5;
        const hp = off.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 75;
        sNode.connect(hp); hp.connect(deEss); deEss.connect(off.destination);
        sNode.start(0);
        workBuf = await off.startRendering();
        for (let ch = 0; ch < workBuf.numberOfChannels; ch += 1) {
          const d = workBuf.getChannelData(ch);
          for (let i = 0; i < d.length; i += 1) if (Math.abs(d[i]) < 0.008) d[i] *= 0.25;
        }
      }

      const worker = await getTempoStretchWorker();
      const data = await worker.process({
        sampleRate: workBuf.sampleRate,
        channels: audioBufferToChannels(workBuf),
        timeRatio: 1,
        pitchSemitones: clamp(avgShift, -6, 6),
        quality: 'high'
      });
      const outBuf = tempoAudioDataToBuffer(data, audio.ctx);
      closeTempoFitDialog();
      structuralChange('Vocal Pitch Snap', () => {
        const nextRec = createBufferRecord(outBuf, `${clip.name} · Tuned`, undefined, { origin: 'pitch-snap' });
        clip.bufferId = nextRec.id;
      });
      showToast(`Pitch Snap applied (${avgShift >= 0 ? '+' : ''}${avgShift.toFixed(2)} st · ${deltas.length} voiced frames).`, 'ok', 2800);
      return { voicedFrames: deltas.length, shiftSemitones: Number(avgShift.toFixed(3)), peak: peakOf(outBuf) };
    } catch (error) {
      closeTempoFitDialog();
      showToast(`Pitch Snap failed: ${error.message || 'error'}`, 'error', 4800);
      return null;
    }
  }

  async function bounceTrackInPlace(targetTrackId, targetClipId) {
    const track = targetTrackId ? getTrack(targetTrackId) : getSelectedTrack();
    if (!track || !track.clips.length) {
      showToast('Select a track with clips to bounce.');
      return null;
    }
    const targetClip = targetClipId ? track.clips.find((c) => c.id === targetClipId) : null;
    const start = targetClip ? targetClip.start : Math.min(...track.clips.map((c) => c.start));
    const end = targetClip ? targetClip.start + targetClip.duration : Math.max(...track.clips.map((c) => c.start + c.duration));
    if (!(end > start + 0.02)) return null;
    showToast(`Bouncing “${targetClip ? targetClip.name : track.name}”…`, '', 2000);
    const rendered = await renderMix(start, end, true, { stemMode: true, onlyTrackId: track.id });
    const bounceName = `Bounced · ${targetClip ? targetClip.name : track.name}`;
    let newTrackId = null;
    structuralChange(targetClip ? 'Bounce clip' : 'Bounce track', () => {
      const bTrack = makeTrack(trackNameUnique(bounceName.slice(0, 48)), nextColorIndex());
      project.tracks.push(bTrack);
      project.modules.tracks[bTrack.id] = true;
      const rec = createBufferRecord(rendered.buffer, bounceName, undefined, { origin: 'bounce', bpm: project.bpm, bpmSource: 'project', bpmStatus: 'ready' });
      const clip = createClip(rec, { name: bounceName, start, duration: rendered.buffer.duration });
      bTrack.clips.push(clip);
      newTrackId = bTrack.id;
      ui.selectedTrackId = bTrack.id;
      ui.selectedClipId = clip.id;
    }, { rebuild: true });
    showToast(`Bounced “${bounceName}” (${rendered.buffer.duration.toFixed(1)}s).`, 'ok', 2800);
    return { trackId: newTrackId, duration: rendered.buffer.duration, peak: rendered.peak };
  }

  function drawMasterScope() {
    const canvas = el.masterScopeCanvas;
    if (!canvas || !audio.graph || !audio.graph.master.analyserL || !audio.graph.master.analyserR) return;
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const aL = audio.graph.master.analyserL;
    const aR = audio.graph.master.analyserR;
    aL.getFloatTimeDomainData(scopeL);
    aR.getFloatTimeDomainData(scopeR);

    let sumLL = 0, sumRR = 0, sumLR = 0;
    for (let i = 0; i < scopeL.length; i += 1) {
      sumLL += scopeL[i] * scopeL[i];
      sumRR += scopeR[i] * scopeR[i];
      sumLR += scopeL[i] * scopeR[i];
    }
    const corr = sumLL > 1e-8 && sumRR > 1e-8 ? clamp(sumLR / Math.sqrt(sumLL * sumRR), -1, 1) : 1;
    if (el.masterPhaseBar) el.masterPhaseBar.style.left = `${Math.round(((corr + 1) * 0.5) * 100)}%`;
    if (el.masterPhaseVal) el.masterPhaseVal.textContent = `${corr >= 0 ? '+' : ''}${corr.toFixed(2)}`;

    if (masterScopeMode === 'vec') {
      ctx.fillStyle = 'rgba(6, 10, 16, 0.36)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(145, 164, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(97, 213, 206, 0.82)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      const scale = h * 0.44;
      for (let i = 0; i < scopeL.length; i += 2) {
        const mid = (scopeL[i] + scopeR[i]) * 0.707;
        const side = (scopeL[i] - scopeR[i]) * 0.707;
        const px = w * 0.5 + side * scale * 1.4;
        const py = h * 0.5 - mid * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else {
      if (audio.graph.master.analyser) audio.graph.master.analyser.getByteFrequencyData(scopeSpecFft);
      // Scroll existing spectrogram left by 2px.
      const img = ctx.getImageData(2, 0, w - 2, h);
      ctx.putImageData(img, 0, 0);
      for (let y = 0; y < h; y += 1) {
        const norm = 1 - y / h;
        const idx = Math.min(scopeSpecFft.length - 1, Math.floor(Math.pow(norm, 1.8) * scopeSpecFft.length));
        const v = scopeSpecFft[idx] / 255;
        const r = Math.round(v > 0.5 ? 228 * v : 25 * v);
        const g = Math.round(v > 0.35 ? 213 * v : 80 * v);
        const b = Math.round(140 * v);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(w - 2, y, 2, 1);
      }
    }
  }

  function stopRefPlayback() {
    if (refSource) {
      try { refSource.stop(); refSource.disconnect(); } catch (e) { /* ok */ }
      refSource = null;
    }
  }

  function loadReferenceBuffer(buffer, name) {
    stopRefPlayback();
    refBuffer = buffer;
    refLufs = computeIntegratedLufs(buffer);
    if (el.refAbBtn) el.refAbBtn.disabled = false;
    if (el.refStatus) el.refStatus.textContent = `Loaded “${name}” (${refLufs > -65 ? `${refLufs.toFixed(1)} LUFS` : 'quiet'})`;
    return { name, lufs: Number(refLufs.toFixed(2)), duration: buffer.duration };
  }

  function toggleReferenceAB(forceB) {
    if (!refBuffer || !audio.ctx || !audio.graph) {
      showToast('Load a Reference B track in the Master panel first.');
      return false;
    }
    refAbActive = typeof forceB === 'boolean' ? forceB : !refAbActive;
    const match = !!(el.refMatchLufsCheck && el.refMatchLufsCheck.checked);
    const refGain = match && refLufs > -60 ? clamp(dbToGain(lastMixLufs - refLufs), 0.1, 2.5) : 1;
    if (!refGainNode) {
      refGainNode = audio.ctx.createGain();
      refGainNode.connect(audio.ctx.destination);
    }
    if (audio.graph.master.mixGate) {
      audio.graph.master.mixGate.gain.setTargetAtTime(refAbActive ? 0 : 1, audio.ctx.currentTime, 0.015);
    }
    refGainNode.gain.setTargetAtTime(refAbActive ? refGain : 0, audio.ctx.currentTime, 0.015);
    if (refAbActive && !refSource) {
      const s = audio.ctx.createBufferSource();
      s.buffer = refBuffer;
      s.loop = true;
      s.connect(refGainNode);
      const off = currentPosition() % Math.max(0.1, refBuffer.duration);
      s.start(0, off);
      refSource = s;
    } else if (!refAbActive && refSource) {
      stopRefPlayback();
    }
    if (el.refAbBtn) {
      el.refAbBtn.classList.toggle('on', refAbActive);
      el.refAbBtn.textContent = refAbActive ? 'Playing B (Ref)' : 'Playing A (Mix)';
    }
    showToast(refAbActive ? 'Listening to Reference B' : 'Listening to My Mix (A)', '', 1400);
    return refAbActive;
  }

  function scheduleCountInClicks(bars) {
    if (!audio.ctx || bars <= 0) return 0;
    const beat = beatSec();
    const totalBeats = bars * project.beatsPerBar;
    const dest = audio.ctx.destination;
    for (let i = 0; i < totalBeats; i += 1) {
      const when = audio.ctx.currentTime + 0.05 + i * beat;
      const osc = audio.ctx.createOscillator();
      const g = audio.ctx.createGain();
      osc.frequency.value = i % project.beatsPerBar === 0 ? 1680 : 1040;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.24, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
      osc.connect(g); g.connect(dest);
      osc.start(when); osc.stop(when + 0.08);
    }
    return totalBeats * beat;
  }

  async function startRecording() {
    if (recording || recordingStarting) return;
    if (!window.MediaRecorder) {
      showToast('This browser does not support audio recording.', 'error', 5000);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Microphone access is not available on this page.', 'error', 5000);
      return;
    }
    recordingStarting = true;
    if (el.recordBtn) el.recordBtn.disabled = true;
    let stream = null;
    try {
      if (audio.ctx.state === 'suspended') {
        try { await audio.ctx.resume(); } catch (error) { /* handled below */ }
      }
      if (audio.ctx.state !== 'running') {
        showToast('Click the page once to enable audio, then press Record.', 'error', 4200);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        });
      } catch (error) {
        if (error && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
          showToast('Microphone permission was not granted.', 'error', 5000);
          return;
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (fallbackError) {
          showToast('No microphone could be opened for recording.', 'error', 5000);
          return;
        }
      }
      if (recording) {
        if (stream) stopMicStream({ stream });
        return;
      }
      let startPos = currentPosition();
      const punchValid = autoPunchEnabled && project.loop.end > project.loop.start + 0.1;
      if (punchValid) startPos = project.loop.start;
      if (audio.transport.playing) stopTransportAt(startPos);
      if (startPos >= timelineDuration() - 0.005) startPos = 0;
      ui.position = startPos;
      updatePlayheadUI(startPos);
      updateReadout(startPos);

      const countInBars = el.recCountInSelect ? Number(el.recCountInSelect.value) || 0 : 0;
      if (countInBars > 0) {
        const waitSec = scheduleCountInClicks(countInBars);
        if (el.recordPill) { el.recordPill.hidden = false; }
        if (el.recordTime) el.recordTime.textContent = `CI ${countInBars}b`;
        await new Promise((resolve) => window.setTimeout(resolve, Math.round(waitSec * 1000)));
        if (!recordingStarting) return;
      }

      let track = getTrack(ui.armedTrackId);
      if (!track) {
        const selected = getSelectedTrack();
        if (selected && selected.clips.length === 0) {
          track = selected;
          ui.armedTrackId = track.id;
          syncAllTrackRows();
          updateInspector();
        } else {
          structuralChange('Add recording track', () => {
            const t = makeTrack(trackNameUnique('Recording'), nextColorIndex());
            project.tracks.push(t);
            ui.selectedTrackId = t.id;
            ui.selectedClipId = null;
            ui.armedTrackId = t.id;
          }, { rebuild: true });
          track = getTrack(ui.armedTrackId);
        }
      }
      if (!track) {
        showToast('No armed track was available for the take.', 'error', 4500);
        return;
      }
      if (ui.selectedTrackId !== track.id) selectTrack(track.id);

      const mime = pickRecorderMime();
      let recorder;
      try {
        recorder = mime ? new window.MediaRecorder(stream, { mimeType: mime }) : new window.MediaRecorder(stream);
      } catch (error) {
        showToast('This browser could not create a microphone recorder.', 'error', 5000);
        return;
      }
      const rec = {
        recorder,
        stream,
        chunks: [],
        trackId: track.id,
        startPos,
        leadTrim: 0,
        stopping: false,
        mimeType: recorder.mimeType || mime || 'audio/webm'
      };
      recording = rec;
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) rec.chunks.push(event.data);
      };
      recorder.onerror = (event) => {
        console.error('[Studio] recorder error', event && (event.error || event));
        if (recording === rec) {
          recording = null;
          stopMicStream(rec);
          if (audio.transport.playing) stopTransportAt(currentPosition());
          updateRecordButtonUI();
          if (el.recordPill) el.recordPill.hidden = true;
          updateTransportUI();
          showToast('Recording stopped with an error.', 'error', 4500);
        }
      };
      recorder.onstop = () => {
        finalizeRecording(rec);
      };
      await play({ startPos, recordMode: true, ignoreLoop: true, startDelay: 0.16 });
      if (!audio.transport.playing) {
        recording = null;
        stopMicStream(rec);
        updateRecordButtonUI();
        if (el.recordPill) el.recordPill.hidden = true;
        showToast('Could not start the recording transport.', 'error', 4500);
        return;
      }
      try {
        recorder.start(250);
      } catch (error) {
        recording = null;
        stopMicStream(rec);
        stopTransportAt(startPos);
        updateRecordButtonUI();
        showToast('Could not start the microphone recorder.', 'error', 4500);
        return;
      }
      rec.leadTrim = Math.max(0, audio.transport.startCtx - audio.ctx.currentTime);
      if (punchValid) {
        rec.punchEnd = project.loop.end;
        const punchDurMs = Math.max(100, Math.round((project.loop.end - project.loop.start) * 1000));
        window.setTimeout(() => {
          if (recording === rec && !rec.stopping) {
            showToast('Auto-punch complete.', 'ok', 2000);
            stopRecording();
          }
        }, punchDurMs);
      }
      updateTransportUI();
      updateRecordPill(audio.ctx.currentTime > audio.transport.startCtx ? currentPosition() : startPos);
      showToast('Recording. Use headphones so the microphone does not hear the mix.', '', 3800);
    } finally {
      recordingStarting = false;
      if (el.recordBtn) el.recordBtn.disabled = false;
      if (stream && !recording) stopMicStream({ stream });
    }
  }

  function stopRecording() {
    if (!recording || recording.stopping) return;
    const rec = recording;
    rec.stopping = true;
    const pos = currentPosition();
    if (audio.transport.playing) stopTransportAt(pos);
    try {
      if (rec.recorder && rec.recorder.state !== 'inactive') rec.recorder.stop();
      else finalizeRecording(rec);
    } catch (error) {
      console.error('[Studio] stop recording failed', error);
      recording = null;
      stopMicStream(rec);
      if (el.recordPill) el.recordPill.hidden = true;
      updateRecordButtonUI();
      showToast('Could not finish the recording.', 'error', 4500);
    }
  }

  async function finalizeRecording(rec) {
    if (audio.transport.playing) stopTransportAt(currentPosition());
    stopMicStream(rec);
    try {
      if (!rec.chunks.length) throw new Error('The microphone returned no audio.');
      const blob = new Blob(rec.chunks, { type: rec.mimeType || 'audio/webm' });
      const arrayBuffer = await blob.arrayBuffer();
      let audioBuffer = await audio.ctx.decodeAudioData(arrayBuffer.slice(0));
      if (rec.leadTrim > 0.004) audioBuffer = trimBufferStart(audioBuffer, rec.leadTrim);
      if (!audioBuffer || audioBuffer.duration < 0.04) throw new Error('The take was too short.');
      recording = null;
      if (el.recordPill) el.recordPill.hidden = true;
      updateRecordButtonUI();
      const track = getTrack(rec.trackId);
      if (!track) throw new Error('The armed track no longer exists.');
      const takeNumber = track.clips.filter((c) => /^Take \d+/.test(c.name)).length + 1;
      const takeName = `Take ${takeNumber}`;
      structuralChange('Add recording', () => {
        const bufferRecord = createBufferRecord(audioBuffer, takeName, null, {
          bpm: project.bpm,
          bpmConfidence: 1,
          bpmSource: 'studio',
          bpmStatus: 'ready',
          origin: 'recording',
          originDetail: 'Microphone take'
        });
        const clip = createClip(bufferRecord, {
          name: takeName,
          start: Math.max(0, rec.startPos),
          fadeIn: 0.01,
          fadeOut: 0.04
        });
        track.clips.push(clip);
        ui.selectedTrackId = track.id;
        ui.selectedClipId = clip.id;
        ui.armedTrackId = track.id;
      }, { rebuild: false });
      showToast(`Recording added to “${track.name}” as ${takeName}.`, 'ok', 3000);
    } catch (error) {
      console.error('[Studio] finalize recording failed', error);
      recording = null;
      if (el.recordPill) el.recordPill.hidden = true;
      updateRecordButtonUI();
      updateTransportUI();
      showToast(`Could not add the recording: ${error.message || 'decode failed'}`, 'error', 6000);
    }
  }

  // ------------------------------------------------------------
  // Export WAV / MP3
  // ------------------------------------------------------------
  function ensureLameJs() {
    if (window.lamejs) return Promise.resolve();
    if (lameJsPromise) return lameJsPromise;
    lameJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = LAME_SRC;
      script.async = true;
      script.onload = () => {
        if (window.lamejs) resolve();
        else {
          lameJsPromise = null;
          reject(new Error('The MP3 encoder did not initialize.'));
        }
      };
      script.onerror = () => {
        lameJsPromise = null;
        reject(new Error('Could not load the MP3 encoder.'));
      };
      document.head.appendChild(script);
    });
    return lameJsPromise;
  }

  function floatToInt16(data) {
    const out = new Int16Array(data.length);
    for (let i = 0; i < data.length; i += 1) {
      const s = clamp(num(data[i], 0), -1, 1);
      out[i] = Math.round(s < 0 ? s * 0x8000 : s * 0x7fff);
    }
    return out;
  }

  async function encodeMp3(audioBuffer, kbps = 320, onProgress) {
    if (!window.lamejs || typeof window.lamejs.Mp3Encoder !== 'function') {
      throw new Error('The MP3 encoder is not available.');
    }
    const channels = Math.min(2, audioBuffer.numberOfChannels);
    const sampleRate = audioBuffer.sampleRate;
    const left = floatToInt16(audioBuffer.getChannelData(0));
    const right = channels > 1 ? floatToInt16(audioBuffer.getChannelData(1)) : null;
    const encoder = new window.lamejs.Mp3Encoder(channels, sampleRate, kbps);
    const blockSize = 1152;
    const chunks = [];
    let block = 0;
    for (let offset = 0; offset < left.length; offset += blockSize, block += 1) {
      const end = Math.min(offset + blockSize, left.length);
      const l = left.subarray(offset, end);
      const r = right ? right.subarray(offset, end) : null;
      const encoded = channels > 1 ? encoder.encodeBuffer(l, r) : encoder.encodeBuffer(l);
      if (encoded && encoded.length) chunks.push(new Uint8Array(encoded));
      if (block % 48 === 0) {
        if (onProgress) onProgress(end / left.length);
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
    }
    const tail = encoder.flush();
    if (tail && tail.length) chunks.push(new Uint8Array(tail));
    if (onProgress) onProgress(1);
    return new Blob(chunks, { type: 'audio/mpeg' });
  }

  function getExportFormat() {
    const value = el.exportFormat ? el.exportFormat.value : '24';
    if (value === 'mp3-320') {
      return { value, kind: 'mp3', extension: 'mp3', bitDepth: null, bitrate: 320, label: 'MP3 320 kbps' };
    }
    if (value === 'stems') {
      return { value, kind: 'stems', extension: 'zip', bitDepth: 24, bitrate: null, label: 'Stems ZIP (24-bit WAV)' };
    }
    const bitDepth = value === '16' ? 16 : 24;
    return { value, kind: 'wav', extension: 'wav', bitDepth, bitrate: null, label: `${bitDepth}-bit WAV` };
  }

  function setExportRenderLabel() {
    if (!el.exportRenderBtn) return;
    const format = getExportFormat();
    const label = format.kind === 'stems' ? 'Stems' : format.kind === 'mp3' ? 'MP3' : 'WAV';
    el.exportRenderBtn.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-download"></use></svg>Render ${label}`;
  }

  // ITU-R BS.1770-4 K-weighted integrated loudness (400 ms blocks, 75% overlap, dual gate).
  function computeIntegratedLufs(audioBuffer) {
    if (!audioBuffer || !audioBuffer.length) return -90;
    const sr = audioBuffer.sampleRate || 48000;
    const nCh = Math.min(2, audioBuffer.numberOfChannels);
    const len = audioBuffer.length;
    const designPreFilter = (rate) => {
      const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
      const K = Math.tan(Math.PI * f0 / rate);
      const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
      const a0 = 1 + K / Q + K * K;
      return {
        b0: (Vh + Vb * K / Q + K * K) / a0,
        b1: 2 * (K * K - Vh) / a0,
        b2: (Vh - Vb * K / Q + K * K) / a0,
        a1: 2 * (K * K - 1) / a0,
        a2: (1 - K / Q + K * K) / a0
      };
    };
    const designRlbFilter = (rate) => {
      const f0 = 38.13547087602444, Q = 0.5003270373238773;
      const K = Math.tan(Math.PI * f0 / rate);
      const a0 = 1 + K / Q + K * K;
      return { b0: 1 / a0, b1: -2 / a0, b2: 1 / a0, a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q + K * K) / a0 };
    };
    const applyBiquad = (src, c) => {
      const out = new Float32Array(src.length);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < src.length; i += 1) {
        const x = src[i];
        const y = c.b0 * x + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        out[i] = y;
      }
      return out;
    };
    const pre = designPreFilter(sr);
    const rlb = designRlbFilter(sr);
    const weighted = [];
    for (let ch = 0; ch < nCh; ch += 1) {
      weighted.push(applyBiquad(applyBiquad(audioBuffer.getChannelData(ch), pre), rlb));
    }
    const block = Math.max(1, Math.round(sr * 0.4));
    const step = Math.max(1, Math.round(sr * 0.1));
    const zBlocks = [];
    if (len < block) {
      let sum = 0;
      for (let ch = 0; ch < nCh; ch += 1) {
        const d = weighted[ch];
        for (let i = 0; i < len; i += 1) sum += d[i] * d[i];
      }
      const ms = sum / Math.max(1, len);
      return ms > 1e-12 ? -0.691 + 10 * Math.log10(ms) : -90;
    }
    for (let start = 0; start + block <= len; start += step) {
      let sum = 0;
      for (let ch = 0; ch < nCh; ch += 1) {
        const d = weighted[ch];
        for (let i = start; i < start + block; i += 1) sum += d[i] * d[i];
      }
      zBlocks.push(sum / block);
    }
    const absThresh = Math.pow(10, (-70 + 0.691) / 10);
    const gated1 = zBlocks.filter((z) => z > absThresh);
    if (!gated1.length) return -90;
    const mean1 = gated1.reduce((a, b) => a + b, 0) / gated1.length;
    const relThresh = mean1 * Math.pow(10, -10 / 10);
    const gated2 = gated1.filter((z) => z > relThresh);
    if (!gated2.length) return -90;
    const mean2 = gated2.reduce((a, b) => a + b, 0) / gated2.length;
    return -0.691 + 10 * Math.log10(mean2);
  }

  async function renderMix(start, end, includeTail, options = {}) {
    if (!(end > start + 0.01)) throw new Error('The export range is empty.');
    const rate = audio.ctx.sampleRate;
    const tail = includeTail ? 2 : 0;
    const duration = end - start + tail;
    const context = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * rate)), rate);
    const graph = buildGraph(context, true, options);
    scheduleRangeToGraph(context, graph, start, 0, end, null);
    scheduleAutomationForRange(context, graph, start, 0, end);
    scheduleSidechainForRange(context, graph, start, 0, end);
    const rendered = await context.startRendering();
    let lufs = computeIntegratedLufs(rendered);
    let peak = peakOf(rendered);
    const target = !options.stemMode ? (options.loudnessTarget || 'raw') : 'raw';
    if (!options.stemMode) {
      let gain = 1;
      let ceiling = 0.98;
      if (target === '-14' && lufs > -60) {
        gain = Math.min(dbToGain(-14 - lufs), 16);
        ceiling = dbToGain(-1.0);
      } else if (target === '-9' && lufs > -60) {
        gain = Math.min(dbToGain(-9 - lufs), 24);
        ceiling = dbToGain(-0.5);
      } else if (target === '-1' && peak > 0.0001) {
        gain = dbToGain(-1.0) / peak;
        ceiling = dbToGain(-1.0);
      }
      if (Math.abs(gain - 1) > 0.002 || peak > ceiling) {
        for (let ch = 0; ch < rendered.numberOfChannels; ch += 1) {
          const data = rendered.getChannelData(ch);
          for (let i = 0; i < data.length; i += 1) {
            let v = data[i] * gain;
            // Smooth soft-knee ceiling so loudness normalization never hard-clips.
            const abs = Math.abs(v);
            if (abs > ceiling * 0.85) {
              const knee = ceiling * 0.15;
              const over = abs - ceiling * 0.85;
              v = Math.sign(v) * (ceiling * 0.85 + knee * Math.tanh(over / knee));
            }
            data[i] = clamp(v, -ceiling, ceiling);
          }
        }
        peak = peakOf(rendered);
        lufs = computeIntegratedLufs(rendered);
      }
    }
    return { buffer: rendered, peak, lufs, duration: rendered.duration };
  }

  async function renderStemsZip(start, end, includeTail, onProgress) {
    if (typeof window.JSZip === 'undefined') throw new Error('The archive library is not loaded.');
    const tracks = project.tracks.filter((track) => track.clips.length > 0);
    if (!tracks.length) throw new Error('There are no tracks with clips to render.');
    const zip = new window.JSZip();
    const stems = [];
    for (let index = 0; index < tracks.length; index += 1) {
      const track = tracks[index];
      if (onProgress) onProgress(index, tracks.length, track.name, 'render');
      const rendered = await renderMix(start, end, includeTail, { stemMode: true, onlyTrackId: track.id });
      const fileName = `${String(index + 1).padStart(2, '0')}-${slugify(track.name)}.wav`;
      const wav = encodeWav(rendered.buffer, 24);
      zip.file(`stems/${fileName}`, wav, { compression: 'STORE' });
      stems.push({
        file: `stems/${fileName}`,
        trackId: track.id,
        trackName: track.name,
        groupId: track.groupId || '',
        sampleRate: rendered.buffer.sampleRate,
        channels: rendered.buffer.numberOfChannels,
        duration: rendered.buffer.duration,
        peak: rendered.peak
      });
      if (onProgress) onProgress(index + 1, tracks.length, track.name, 'done');
      await new Promise((resolve) => window.requestAnimationFrame(() => window.setTimeout(resolve, 0)));
    }
    zip.file('stems/manifest.json', JSON.stringify({
      brand: 'Excavationpro Studio',
      product: 'Music Architect',
      format: 'excavationpro-studio-stems',
      version: 1,
      projectName: project.name,
      exportedAt: new Date().toISOString(),
      start,
      end,
      tailIncluded: !!includeTail,
      sampleRate: audio.ctx.sampleRate,
      bitDepth: 24,
      note: 'Per-track stems are rendered with track and group processing and shared reverb/delay sends. Master gain, master limiter, master volume automation, and project-bus add-ons are bypassed.',
      stems
    }, null, 2), { compression: 'DEFLATE' });
    zip.file('stems/README.txt', [
      'EXCAVATIONPRO STUDIO — STEMS ZIP',
      '',
      'Each WAV is one track of the song, including its clip fades, track parametric EQ, compressor,',
      'track add-ons, group bus, and shared reverb/delay sends where routed.',
      '',
      'Master gain, the master limiter, master volume automation, and project-bus add-ons',
      'are bypassed so the stems can be summed and remixed. Export the full mix for the',
      'mastered stereo version.',
      '',
      'Track mute/solo state is honored — muted or solo-excluded tracks will be silent.',
      'Clip gain and clip fades are included. The project/branding is in manifest.json.'
    ].join('\r\n'), { compression: 'DEFLATE' });
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
    return { blob, count: tracks.length };
  }

  function scheduleSupportPrompt(filename) {
    if (supportPromptTimer) window.clearTimeout(supportPromptTimer);
    supportPromptTimer = window.setTimeout(() => {
      supportPromptTimer = null;
      if (!el.supportDialog || el.supportDialog.open) return;
      if (el.supportFileNote) el.supportFileNote.textContent = `${filename} downloaded locally.`;
      el.supportDialog.showModal();
    }, 450);
  }

  function openExportDialog() {
    if (recording) {
      showToast('Stop recording before exporting.');
      return;
    }
    if (projectEnd() <= 0) {
      showToast('Add at least one clip before exporting.');
      return;
    }
    updateExportDialog();
    if (!el.exportDialog.open) el.exportDialog.showModal();
  }

  function updateExportDialog() {
    const end = projectEnd();
    const format = getExportFormat();
    const loopValid = project.loop.end > project.loop.start + 0.05;
    el.exportFullLabel.textContent = `0:00.0 → ${formatTime(end, 1)}`;
    el.exportLoopLabel.textContent = loopValid
      ? `${formatTime(project.loop.start, 1)} → ${formatTime(project.loop.end, 1)}`
      : 'Set a loop region first';
    el.exportLoop.disabled = !loopValid;
    if (!loopValid) el.exportFull.checked = true;
    const useLoop = el.exportLoop.checked && loopValid;
    const start = useLoop ? project.loop.start : 0;
    const stop = useLoop ? project.loop.end : end;
    const tail = el.exportTail.checked;
    const base = slugify(project.name);
    el.exportFileName.textContent = `${base}${useLoop ? '-loop' : '-mix'}.${format.extension}`;
    el.exportDuration.textContent = formatTime(Math.max(0, stop - start) + (tail ? 2 : 0), 1);
    el.exportSampleRate.textContent = `${(audio.ctx.sampleRate / 1000).toFixed(1)} kHz`;
    el.exportPeak.textContent = '—';
    el.exportProgressBar.style.width = '0%';
    el.exportStatus.textContent = format.kind === 'mp3'
      ? 'Ready to encode MP3 locally.'
      : format.kind === 'stems'
        ? 'Ready to render per-track 24-bit WAV stems locally.'
        : 'Ready to render locally.';
    el.exportRenderBtn.disabled = end <= 0;
    setExportRenderLabel();
  }

  async function handleExportRender() {
    if (exporting) return;
    const end = projectEnd();
    const format = getExportFormat();
    const loopValid = project.loop.end > project.loop.start + 0.05;
    const useLoop = el.exportLoop.checked && loopValid;
    const start = useLoop ? project.loop.start : 0;
    const stop = useLoop ? project.loop.end : end;
    const tail = el.exportTail.checked;
    if (!(stop > start + 0.01)) {
      showToast('There is nothing to render in that range.');
      return;
    }
    exporting = true;
    el.exportRenderBtn.disabled = true;
    el.exportRenderBtn.textContent = 'Rendering…';
    el.exportProgressBar.style.width = '18%';
    el.exportStatus.textContent = 'Rendering offline audio…';
    el.exportPeak.textContent = '—';
    await new Promise((resolve) => window.requestAnimationFrame(() => window.setTimeout(resolve, 30)));
    try {
      if (format.kind === 'stems') {
        el.exportStatus.textContent = 'Rendering per-track stems…';
        const result = await renderStemsZip(start, stop, tail, (done, total, name, phase) => {
          el.exportProgressBar.style.width = `${10 + Math.round((done / total) * 82)}%`;
          el.exportStatus.textContent = phase === 'render'
            ? `Rendering stem ${done + 1} of ${total}: ${name}`
            : `Rendered stem ${done} of ${total}: ${name}`;
          if (el.exportFileName) el.exportFileName.textContent = `${slugify(project.name)}${useLoop ? '-loop' : ''}-stems.zip`;
        });
        const filename = `${slugify(project.name)}${useLoop ? '-loop' : ''}-stems.zip`;
        const stemWord = result.count === 1 ? 'stem' : 'stems';
        downloadBlob(result.blob, filename);
        el.exportProgressBar.style.width = '100%';
        el.exportStatus.textContent = `Downloaded ${result.count} ${stemWord} · 24-bit WAV · pre-master`;
        el.exportFileName.textContent = filename;
        showToast(`${result.count} ${stemWord} downloaded as a ZIP · pre-master.`, 'ok', 3600);
        scheduleSupportPrompt(filename);
        return;
      }
      const loudnessTarget = el.exportLoudness ? el.exportLoudness.value : 'raw';
      const rendered = await renderMix(start, stop, tail, { loudnessTarget });
      let blob;
      let filename;
      if (format.kind === 'mp3') {
        el.exportProgressBar.style.width = '64%';
        el.exportStatus.textContent = 'Loading MP3 encoder…';
        await new Promise((resolve) => window.requestAnimationFrame(() => window.setTimeout(resolve, 0)));
        await ensureLameJs();
        el.exportProgressBar.style.width = '70%';
        el.exportStatus.textContent = 'Encoding MP3 320 kbps…';
        blob = await encodeMp3(rendered.buffer, format.bitrate, (ratio) => {
          el.exportProgressBar.style.width = `${70 + Math.round(ratio * 26)}%`;
        });
        filename = `${slugify(project.name)}${useLoop ? '-loop' : '-mix'}.mp3`;
      } else {
        el.exportProgressBar.style.width = '72%';
        el.exportStatus.textContent = 'Encoding WAV…';
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
        const wav = encodeWav(rendered.buffer, format.bitDepth);
        blob = new Blob([wav], { type: 'audio/wav' });
        filename = `${slugify(project.name)}${useLoop ? '-loop' : '-mix'}.wav`;
      }
      downloadBlob(blob, filename);
      const lufsText = Number.isFinite(rendered.lufs) && rendered.lufs > -65 ? `${rendered.lufs.toFixed(1)} LUFS` : '—';
      el.exportPeak.textContent = `${formatPeak(rendered.peak)} / ${lufsText}`;
      el.exportProgressBar.style.width = '100%';
      el.exportStatus.textContent = format.kind === 'mp3'
        ? `Downloaded MP3 320 kbps · ${formatTime(rendered.duration, 1)} · peak ${formatPeak(rendered.peak)} · ${lufsText}`
        : `Downloaded ${format.bitDepth}-bit WAV · ${formatTime(rendered.duration, 1)} · peak ${formatPeak(rendered.peak)} · ${lufsText}`;
      el.exportFileName.textContent = filename;
      showToast(`${format.kind === 'mp3' ? 'MP3' : 'WAV'} mixdown downloaded · ${lufsText}.`, 'ok', 3200);
      scheduleSupportPrompt(filename);
    } catch (error) {
      console.error('[Studio] export failed', error);
      el.exportStatus.textContent = `Export failed: ${error.message || 'unknown error'}`;
      el.exportProgressBar.style.width = '0%';
      showToast('Could not render the mixdown.', 'error', 5000);
    } finally {
      exporting = false;
      el.exportRenderBtn.disabled = false;
      setExportRenderLabel();
    }
  }

  // ------------------------------------------------------------
  // Audio import
  // ------------------------------------------------------------
  const AUDIO_EXT = /\.(wav|mp3|flac|m4a|aac|ogg|opus|wma|webm|aif|aiff)$/i;

  function looksLikeAudio(file) {
    return !!file && (String(file.type || '').startsWith('audio/') || AUDIO_EXT.test(file.name || ''));
  }

  async function importFiles(fileList, options = {}) {
    if (recording) {
      showToast('Stop recording before importing audio.');
      return;
    }
    if (importBusy) {
      showToast('Audio is already being decoded.');
      return;
    }
    const files = Array.from(fileList || []).filter(looksLikeAudio);
    if (!files.length) {
      showToast('No supported audio files were found.');
      return;
    }
    const requestedStart = options.start != null ? Math.max(0, num(options.start, 0)) : Math.max(0, ui.position);
    importBusy = true;
    if (el.importAudioBtn) el.importAudioBtn.disabled = true;
    if (el.modeImportBtn) el.modeImportBtn.disabled = true;
    showToast(`Decoding and scanning ${files.length} file${files.length === 1 ? '' : 's'} locally…`, '', 8000);
    try {
      const decoded = [];
      const failed = [];
      for (const file of files) {
        try {
          const arrayBuffer = await file.arrayBuffer();
          const scanBytes = new Uint8Array(arrayBuffer);
          const audioBuffer = await audio.ctx.decodeAudioData(arrayBuffer.slice(0));
          if (!audioBuffer || audioBuffer.duration < 0.02) throw new Error('too short');
          decoded.push({ file, audioBuffer, bytes: scanBytes });
        } catch (error) {
          failed.push(file.name);
        }
      }
      if (!decoded.length) {
        showToast('The browser could not decode those audio files.', 'error', 6000);
        return;
      }
      for (const item of decoded) {
        try {
          item.analysis = await analyzeImportedAudio(item.file, item.bytes, item.audioBuffer);
        } catch (error) {
          console.warn('[Studio] audio analysis failed', error);
          item.analysis = {
            bpm: null,
            bpmConfidence: null,
            bpmSource: '',
            bpmStatus: 'failed',
            fileInfo: {
              name: item.file.name || 'Audio',
              type: item.file.type || '',
              size: item.file.size || 0,
              lastModified: item.file.lastModified || 0
            },
            scanCtx: null,
            scanError: String((error && error.message) || error || 'Audio analysis failed.')
          };
        }
        delete item.bytes;
      }
      const start = requestedStart;
      const targetTrackId = options.trackId || null;
      structuralChange('Import audio', () => {
        let target = targetTrackId ? getTrack(targetTrackId) : null;
        if (!target) {
          const selected = getSelectedTrack();
          if (selected && selected.clips.length === 0) target = selected;
        }
        let firstTrack = null;
        let firstClip = null;
        decoded.forEach((item, index) => {
          let track = index === 0 ? target : null;
          if (!track) {
            track = makeTrack(trackNameUnique(fileBase(item.file.name)), nextColorIndex());
            project.tracks.push(track);
          }
          const rec = createBufferRecord(item.audioBuffer, fileBase(item.file.name), null, item.analysis || {});
          const clip = createClip(rec, {
            name: fileBase(item.file.name),
            start,
            fadeIn: 0.005,
            fadeOut: 0.02
          });
          track.clips.push(clip);
          if (!firstTrack) {
            firstTrack = track;
            firstClip = clip;
          }
        });
        if (firstTrack) {
          ui.selectedTrackId = firstTrack.id;
          ui.selectedClipId = firstClip ? firstClip.id : null;
        }
      }, { rebuild: true });
      const failedText = failed.length ? ` · ${failed.length} skipped (${failed.slice(0, 2).join(', ')})` : '';
      showToast(`Imported ${decoded.length} file${decoded.length === 1 ? '' : 's'}${failedText}.`, 'ok', 4200);
    } finally {
      importBusy = false;
      if (el.importAudioBtn) el.importAudioBtn.disabled = false;
      if (el.modeImportBtn) el.modeImportBtn.disabled = false;
    }
  }

  // ------------------------------------------------------------
  // Lab render handlers
  // ------------------------------------------------------------
  function setButtonBusy(button, busy, busyText) {
    if (!button) return;
    if (busy) {
      button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.textContent = busyText || 'Rendering…';
    } else {
      button.disabled = false;
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  }

  async function handleBeatRender() {
    if (recording) {
      showToast('Stop recording before adding a generated loop.');
      return;
    }
    if (!beatMemory) ensureBeatMemory();
    setButtonBusy(el.beatAddBtn, true, 'Rendering…');
    try {
      const audioBuffer = await renderBeatPattern(beatMemory.preset, beatMemory.swing);
      addGeneratedClip({
        audioBuffer,
        presetName: beatMemory.preset,
        kind: 'beat',
        target: el.beatTarget.value
      });
      closeDialog(el.beatDialog);
    } catch (error) {
      console.error('[Studio] beat render failed', error);
      showToast('The beat loop could not be rendered.', 'error', 5000);
    } finally {
      setButtonBusy(el.beatAddBtn, false);
    }
  }

  async function handleSynthRender() {
    if (recording) {
      showToast('Stop recording before adding a generated loop.');
      return;
    }
    if (!synthMemory) ensureSynthMemory();
    setButtonBusy(el.synthAddBtn, true, 'Rendering…');
    try {
      const audioBuffer = await renderSynthPattern(synthMemory.preset, synthMemory.octave, synthMemory.gate, synthMemory.matrix);
      addGeneratedClip({
        audioBuffer,
        presetName: synthMemory.preset,
        kind: 'synth',
        target: el.synthTarget.value
      });
      closeDialog(el.synthDialog);
    } catch (error) {
      console.error('[Studio] synth render failed', error);
      showToast('The synth loop could not be rendered.', 'error', 5000);
    } finally {
      setButtonBusy(el.synthAddBtn, false);
    }
  }

  // ------------------------------------------------------------
  // Event wiring
  // ------------------------------------------------------------
  function bindEvents() {
    // Transport.
    el.returnStartBtn.addEventListener('click', () => {
      if (recording) {
        showToast('Stop recording before returning to the start.');
        return;
      }
      returnToStart();
    });
    el.playBtn.addEventListener('click', togglePlay);
    el.recordBtn.addEventListener('click', () => {
      if (recording) stopRecording();
      else startRecording();
    });
    el.recordStopBtn.addEventListener('click', stopRecording);
    el.loopToggle.addEventListener('click', () => {
      structuralChange('Toggle loop', () => {
        project.loop.enabled = !project.loop.enabled;
      });
    });
    el.metroToggle.addEventListener('click', () => {
      structuralChange('Toggle metronome', () => {
        project.metronome = !project.metronome;
      });
    });

    // Toolbar.
    el.addTrackBtn.addEventListener('click', addEmptyTrack);
    el.importAudioBtn.addEventListener('click', requestAudioImport);
    el.audioInput.addEventListener('change', () => {
      const files = Array.from(el.audioInput.files || []);
      el.audioInput.value = '';
      if (files.length) importFiles(files);
    });
    el.libraryBtn.addEventListener('click', openLoopLibrary);
    el.beatLabBtn.addEventListener('click', openBeatDialog);
    el.synthLabBtn.addEventListener('click', openSynthDialog);
    el.splitBtn.addEventListener('click', splitSelectedClip);
    el.duplicateClipBtn.addEventListener('click', duplicateSelectedClip);
    el.deleteClipBtn.addEventListener('click', deleteSelectedClip);
    el.cutClipBtn.addEventListener('click', cutSelectedClip);
    el.copyClipBtn.addEventListener('click', copySelectedClip);
    el.pasteClipBtn.addEventListener('click', pasteClipboardClip);
    el.popoutBtn.addEventListener('click', openPopoutEditor);
    if (el.djStageBtn) el.djStageBtn.addEventListener('click', openDjStage);
    if (el.modeDjStageBtn) el.modeDjStageBtn.addEventListener('click', openDjStage);
    el.modeImportBtn.addEventListener('click', requestAudioImport);
    el.modeFullscreenBtn.addEventListener('click', toggleFullscreen);
    el.exitStudioBtn.addEventListener('click', exitFullEditor);
    el.undoBtn.addEventListener('click', undo);
    el.redoBtn.addEventListener('click', redo);
    el.exportBtn.addEventListener('click', openExportDialog);
    el.helpBtn.addEventListener('click', () => {
      if (!el.helpDialog.open) el.helpDialog.showModal();
    });
    el.newBtn.addEventListener('click', () => {
      if (recording) {
        showToast('Stop recording before starting a new session.');
        return;
      }
      if (!el.newDialog.open) el.newDialog.showModal();
    });
    if (el.cleanAllTracksBtn) el.cleanAllTracksBtn.addEventListener('click', cleanAllTracks);
    el.saveProjectBtn.addEventListener('click', saveProjectArchive);
    el.openProjectBtn.addEventListener('click', () => {
      if (recording) {
        showToast('Stop recording before opening a project.');
        return;
      }
      el.projectInput.click();
    });
    el.projectInput.addEventListener('change', () => {
      const file = el.projectInput.files && el.projectInput.files[0];
      if (file) openProjectFile(file);
    });
    el.emptyImportBtn.addEventListener('click', requestAudioImport);
    el.emptyBeatBtn.addEventListener('click', openBeatDialog);
    el.emptySynthBtn.addEventListener('click', openSynthDialog);
    el.emptyAddTrackBtn.addEventListener('click', addEmptyTrack);
    el.emptyLibraryBtn.addEventListener('click', openLoopLibrary);

    // Sounds tab and loop library.
    el.soundsTab.addEventListener('click', () => {
      ui.panel = 'sounds';
      updateTabUI();
      updateInspector();
    });
    el.soundsLibraryBtn.addEventListener('click', openLoopLibrary);
    el.soundsAddTrackBtn.addEventListener('click', addEmptyTrack);
    el.soundsImportBtn.addEventListener('click', requestAudioImport);
    el.soundsBeatBtn.addEventListener('click', openBeatDialog);
    el.soundsSynthBtn.addEventListener('click', openSynthDialog);
    if (el.soundsClipsBtn) {
      el.soundsClipsBtn.addEventListener('click', () => {
        showInspectorPanel();
        ui.panel = 'clips';
        updateTabUI();
        updateInspector();
        ensureVaultLoaded().then(renderVaultPanel).catch(() => renderVaultPanel());
      });
    }
    el.libraryAddTrackBtn.addEventListener('click', addEmptyTrack);
    el.libraryImportBtn.addEventListener('click', requestAudioImport);
    el.libraryDialog.addEventListener('close', stopLoopPreview);

    // Clip Vault.
    el.clipsTab.addEventListener('click', () => {
      ui.panel = 'clips';
      updateTabUI();
      updateInspector();
      ensureVaultLoaded().then(renderVaultPanel).catch(() => renderVaultPanel());
    });
    const openSelectedClipSave = () => {
      const selected = getSelectedClip();
      if (selected) openClipSaveDialog(selected.track.id, selected.clip.id);
    };
    if (el.clipSaveToVaultBtn) el.clipSaveToVaultBtn.addEventListener('click', openSelectedClipSave);
    if (el.clipsSaveSelectedBtn) el.clipsSaveSelectedBtn.addEventListener('click', openSelectedClipSave);
    if (el.clipsNewFolderBtn) {
      el.clipsNewFolderBtn.addEventListener('click', () => {
        ensureVaultLoaded()
          .then(() => openVaultFolderDialog('new'))
          .catch(() => showToast('Could not load the Clip Vault.', 'error', 4200));
      });
    }
    if (el.clipsManageFoldersBtn) el.clipsManageFoldersBtn.addEventListener('click', openVaultFoldersDialog);
    if (el.clipsSearchInput) {
      el.clipsSearchInput.addEventListener('input', () => {
        vault.search = String(el.clipsSearchInput.value || '');
        renderVaultPanel();
      });
    }
    if (el.clipsFolderChips) {
      el.clipsFolderChips.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-vault-filter]');
        if (!chip) return;
        vault.filter = chip.dataset.vaultFilter;
        renderVaultPanel();
      });
    }
    if (el.clipsList) {
      el.clipsList.addEventListener('click', (event) => {
        const preview = event.target.closest('[data-vault-preview]');
        if (preview) {
          toggleVaultPreview(preview.dataset.vaultPreview, preview);
          return;
        }
        const favorite = event.target.closest('[data-vault-favorite]');
        if (favorite) {
          toggleVaultFavorite(favorite.dataset.vaultFavorite);
          return;
        }
        const add = event.target.closest('[data-vault-add]');
        if (add) {
          addVaultItemToProject(add.dataset.vaultAdd);
          return;
        }
        const edit = event.target.closest('[data-vault-edit]');
        if (edit) {
          openVaultItemDialog(edit.dataset.vaultEdit);
          return;
        }
        const remove = event.target.closest('[data-vault-delete]');
        if (remove) deleteVaultItem(remove.dataset.vaultDelete);
      });
    }
    if (el.clipsExportBtn) el.clipsExportBtn.addEventListener('click', saveVaultArchive);
    if (el.clipsImportBtn && el.clipsImportInput) {
      el.clipsImportBtn.addEventListener('click', () => el.clipsImportInput.click());
      el.clipsImportInput.addEventListener('change', () => {
        const file = el.clipsImportInput.files && el.clipsImportInput.files[0];
        el.clipsImportInput.value = '';
        if (file) importVaultArchive(file);
      });
    }
    if (el.clipSaveSubmitBtn) el.clipSaveSubmitBtn.addEventListener('click', handleClipSaveSubmit);
    if (el.clipSaveName) {
      el.clipSaveName.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          handleClipSaveSubmit();
        }
      });
    }
    if (el.clipSaveTags) {
      el.clipSaveTags.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          handleClipSaveSubmit();
        }
      });
    }
    if (el.clipSaveDialog) {
      el.clipSaveDialog.addEventListener('close', () => { clipSaveContext = null; });
    }
    if (el.vaultFolderSubmitBtn) el.vaultFolderSubmitBtn.addEventListener('click', handleVaultFolderSave);
    if (el.vaultFolderName) {
      el.vaultFolderName.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          handleVaultFolderSave();
        }
      });
    }
    if (el.vaultFolderDialog) {
      el.vaultFolderDialog.addEventListener('close', () => { vaultFolderContext = null; });
    }
    if (el.vaultFolderAddBtn) {
      el.vaultFolderAddBtn.addEventListener('click', () => {
        ensureVaultLoaded()
          .then(() => openVaultFolderDialog('new'))
          .catch(() => showToast('Could not load the Clip Vault.', 'error', 4200));
      });
    }
    if (el.vaultFoldersList) {
      el.vaultFoldersList.addEventListener('click', (event) => {
        const action = event.target.closest('[data-vault-folder-action]');
        if (!action) return;
        const row = action.closest('[data-vault-folder-row]');
        if (!row) return;
        const folderId = row.dataset.vaultFolderRow;
        if (action.dataset.vaultFolderAction === 'rename') openVaultFolderDialog('rename', folderId);
        else if (action.dataset.vaultFolderAction === 'delete') deleteVaultFolder(folderId);
      });
    }
    if (el.confirmOkBtn) el.confirmOkBtn.addEventListener('click', () => resolveConfirm(true));
    if (el.confirmCancelBtn) el.confirmCancelBtn.addEventListener('click', () => resolveConfirm(false));
    if (el.confirmDialog) {
      el.confirmDialog.addEventListener('close', () => {
        if (!confirmResolver) return;
        const resolve = confirmResolver;
        confirmResolver = null;
        resolve(false);
      });
    }

    // Clip context menu and track menu.
    if (el.tracks) {
      el.tracks.addEventListener('contextmenu', (event) => {
        if (event.target.closest('input, textarea, select, button, a')) return;
        const row = event.target.closest('.track-row');
        if (!row) return;
        if (recording) {
          event.preventDefault();
          showToast('Stop recording before editing clips or tracks.');
          return;
        }
        const track = getTrack(row.dataset.trackId);
        if (!track) return;
        hideClipMenu(false);
        const clipEl = event.target.closest('.clip');
        if (clipEl) {
          const clip = track.clips.find((entry) => entry.id === clipEl.dataset.clipId);
          if (!clip) return;
          event.preventDefault();
          selectClip(track.id, clip.id);
          showClipMenu(track, clip, event.clientX, event.clientY);
        } else {
          event.preventDefault();
          selectTrack(track.id);
          showTrackMenu(track, event.clientX, event.clientY);
        }
      });
    }
    if (el.clipMenu) {
      el.clipMenu.addEventListener('click', (event) => {
        const item = event.target.closest('[data-menu-action]');
        if (!item || item.disabled) return;
        runClipMenuAction(item.dataset.menuAction);
      });
      el.clipMenu.addEventListener('keydown', (event) => {
        const items = [...el.clipMenu.querySelectorAll('.clip-menu-item:not(:disabled)')];
        if (!items.length) return;
        const index = items.indexOf(document.activeElement);
        if (event.key === 'Escape') {
          event.preventDefault();
          hideClipMenu(true);
        } else if (event.key === 'ArrowDown') {
          event.preventDefault();
          items[(index + 1 + items.length) % items.length].focus();
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          items[(index - 1 + items.length) % items.length].focus();
        } else if (event.key === 'Home') {
          event.preventDefault();
          items[0].focus();
        } else if (event.key === 'End') {
          event.preventDefault();
          items[items.length - 1].focus();
        }
      });
    }
    document.addEventListener('pointerdown', (event) => {
      if (!el.clipMenu || el.clipMenu.hidden) return;
      if (event.target.closest && event.target.closest('#clipMenu')) return;
      hideClipMenu();
    }, true);
    window.addEventListener('resize', () => hideClipMenu());
    window.addEventListener('blur', () => hideClipMenu());
    if (el.arranger) el.arranger.addEventListener('scroll', () => {
      hideClipMenu();
      scheduleOverviewRender();
    }, { passive: true });
    if (el.overviewMap) {
      el.overviewMap.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        overviewPointer = event.pointerId;
        try { el.overviewMap.setPointerCapture(event.pointerId); } catch (error) { /* browser may refuse */ }
        jumpToOverviewPoint(event);
      });
      el.overviewMap.addEventListener('pointermove', (event) => {
        if (overviewPointer !== event.pointerId) return;
        jumpToOverviewPoint(event);
      });
      const endOverviewDrag = (event) => {
        if (overviewPointer === event.pointerId) overviewPointer = null;
      };
      el.overviewMap.addEventListener('pointerup', endOverviewDrag);
      el.overviewMap.addEventListener('pointercancel', endOverviewDrag);
    }
    if (el.sectionLane) {
      el.sectionLane.addEventListener('dblclick', (event) => {
        if (event.target.closest('.section-span, .section-name-input')) return;
        const rect = el.sectionLane.getBoundingClientRect();
        const time = clamp((event.clientX - rect.left) / ui.zoom, 0, timelineDuration());
        addSectionAt(time);
      });
    }
    if (el.tapTempoBtn) el.tapTempoBtn.addEventListener('click', handleTapTempo);
    window.addEventListener('resize', scheduleOverviewRender);
    initVaultSync();
    el.trackMetaHalfBtn.addEventListener('click', () => nudgeTrackMetaBpm(0.5));
    el.trackMetaDoubleBtn.addEventListener('click', () => nudgeTrackMetaBpm(2));
    el.trackMetaUseAnchorBtn.addEventListener('click', useTrackMetaBpmAsAnchor);
    el.trackMetaDialog.addEventListener('close', () => { trackMetaRenderToken += 1; });
    window.addEventListener('resize', () => {
      if (el.trackMetaDialog && el.trackMetaDialog.open) drawTrackMetaWave();
    });
    el.loopGrid.addEventListener('click', (event) => {
      const previewButton = event.target.closest('[data-loop-preview]');
      if (previewButton) {
        const loop = getLibraryLoop(previewButton.dataset.loopPreview);
        if (loop) previewLibraryLoop(loop, previewButton);
        return;
      }
      const addButton = event.target.closest('[data-loop-add]');
      if (addButton) {
        const loop = getLibraryLoop(addButton.dataset.loopAdd);
        if (loop) addLibraryLoop(loop, addButton);
      }
    });
    if (el.libraryFilters) {
      el.libraryFilters.addEventListener('click', (event) => {
        const button = event.target.closest('[data-loop-filter]');
        if (!button) return;
        stopLoopPreview();
        applyLoopFilter(button.dataset.loopFilter);
      });
    }

    // Session title.
    el.projectName.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        el.projectName.blur();
      }
    });
    el.projectName.addEventListener('change', () => {
      const next = el.projectName.value.trim().slice(0, 64) || 'Untitled session';
      if (next === project.name) {
        el.projectName.value = project.name;
        return;
      }
      beginEdit();
      project.name = next;
      el.projectName.value = next;
      endEdit('Rename session');
    });

    // Tempo, meter, snap, zoom.
    el.bpmInput.addEventListener('change', () => {
      applyProjectTempo(el.bpmInput.value);
      el.bpmInput.value = String(project.bpm);
      renderBpmPanel();
    });
    el.bpmAnchorInput.addEventListener('change', () => {
      applyProjectTempo(el.bpmAnchorInput.value);
      el.bpmAnchorInput.value = String(project.bpm);
      renderBpmPanel();
    });
    el.bpmRangeInput.addEventListener('change', () => {
      applyProjectBpmRange(el.bpmRangeInput.value);
      el.bpmRangeInput.value = String(project.bpmTolerance);
      renderBpmPanel();
    });
    if (el.bpmFitTrackBtn) {
      el.bpmFitTrackBtn.addEventListener('click', () => {
        const selected = getSelectedTrack();
        if (!selected) {
          showToast('Select a track line first.');
          return;
        }
        runTempoFit([selected.id], false);
      });
    }
    if (el.bpmFitAllBtn) {
      el.bpmFitAllBtn.addEventListener('click', () => {
        runTempoFit(project.tracks.map((track) => track.id), true);
      });
    }
    el.meterSelect.addEventListener('change', () => {
      if (recording) {
        el.meterSelect.value = String(project.beatsPerBar);
        showToast('Stop recording before changing the meter.');
        return;
      }
      const next = Number(el.meterSelect.value);
      if (![3, 4, 5, 6].includes(next) || next === project.beatsPerBar) {
        el.meterSelect.value = String(project.beatsPerBar);
        return;
      }
      structuralChange('Change meter', () => {
        project.beatsPerBar = next;
      });
      el.meterSelect.value = String(project.beatsPerBar);
    });
    el.snapSelect.addEventListener('change', () => {
      ui.snap = e2Value(el.snapSelect.value, ['bar', 'beat', 'off'], 'beat');
    });
    el.zoomRange.addEventListener('input', () => setZoom(el.zoomRange.value));
    el.zoomOutBtn.addEventListener('click', () => setZoom(ui.zoom / 1.25));
    el.zoomInBtn.addEventListener('click', () => setZoom(ui.zoom * 1.25));

    if (el.inspectorToggle) {
      el.inspectorToggle.addEventListener('click', () => {
        applyInspectorState(!ui.inspectorCollapsed);
      });
    }
    window.addEventListener('storage', (event) => {
      if (event.key !== INSPECTOR_PREF_KEY) return;
      applyInspectorState(event.newValue === '1', { persist: false });
    });

    // Inspector tabs.
    el.channelTab.addEventListener('click', () => {
      ui.panel = 'channel';
      updateTabUI();
      updateInspector();
    });
    el.masterTab.addEventListener('click', () => {
      ui.panel = 'master';
      updateTabUI();
      updateInspector();
    });
    el.bpmTab.addEventListener('click', () => {
      ui.panel = 'bpm';
      updateTabUI();
      updateInspector();
      renderBpmPanel();
    });

    if (el.modulesTab) {
      el.modulesTab.addEventListener('click', () => {
        ui.panel = 'modules';
        updateTabUI();
        updateInspector();
        if (!moduleRegistry.loaded) loadModuleRegistry().then(renderModulesPanel).catch(renderModulesPanel);
        else renderModulesPanel();
      });
    }
    if (el.modulesMasterToggle) {
      el.modulesMasterToggle.addEventListener('click', () => {
        setModulesEnabled(!project.modules.enabled);
      });
    }
    if (el.modulesList) {
      el.modulesList.addEventListener('click', (event) => {
        const card = event.target.closest('.module-card');
        if (!card) return;
        const def = moduleDef(card.dataset.moduleId);
        if (!def) return;
        const generate = event.target.closest('[data-module-generate]');
        if (generate) {
          generateModuleClip(def.id, generate);
          return;
        }
        const toggle = event.target.closest('[data-module-toggle]');
        if (toggle) {
          const item = project.modules.items[def.id];
          setModuleEnabled(def.id, !(item && item.enabled));
          return;
        }
        const scope = event.target.closest('[data-module-scope]');
        if (scope) {
          const item = project.modules.items[def.id];
          if (!item) return;
          const name = scope.dataset.moduleScope;
          setModuleScope(def.id, name, !item[name]);
        }
      });
      const updateParam = (event, commit) => {
        const input = event.target.closest('[data-module-param]');
        if (!input) return;
        const card = input.closest('.module-card');
        const def = card ? moduleDef(card.dataset.moduleId) : null;
        if (!def) return;
        const item = project.modules.items[def.id];
        if (!item) return;
        const param = def.parameters.find((entry) => entry.id === input.dataset.moduleParam);
        if (!param) return;
        beginEdit();
        const value = input.type === 'checkbox' ? input.checked : input.value;
        const next = setModuleParam(def.id, param.id, value);
        if (param.type !== 'toggle' && param.type !== 'select') {
          const output = input.closest('.module-param') ? input.closest('.module-param').querySelector('[data-module-param-value]') : null;
          if (output) output.textContent = moduleFormatParam(param, next);
        }
        if (commit) endEdit('Adjust add-on');
      };
      el.modulesList.addEventListener('input', (event) => updateParam(event, false));
      el.modulesList.addEventListener('change', (event) => updateParam(event, true));
    }
    if (el.modulesTrackList) {
      el.modulesTrackList.addEventListener('click', (event) => {
        const button = event.target.closest('[data-module-track]');
        if (!button) return;
        const trackId = button.dataset.moduleTrack;
        if (!getTrack(trackId)) return;
        setTrackModulesEnabled(trackId, !isTrackModulesOn(trackId));
      });
    }

    // Channel parameters.
    bindTrackRange(el.trackVolume, el.trackVolumeVal, (track, v) => {
      track.gain = clampNum(v, 0, 1.2, 0.8);
    }, (track) => formatDb(track.gain), 'Adjust track volume');
    bindTrackRange(el.trackPan, el.trackPanVal, (track, v) => {
      track.pan = clampNum(v, -1, 1, 0);
    }, (track) => formatPan(track.pan), 'Adjust track pan');
    bindEqControls();
    if (el.trackDynamicsBtn) {
      el.trackDynamicsBtn.addEventListener('click', () => {
        const track = getSelectedTrack();
        if (!track) return;
        beginEdit();
        const nextEnabled = track.comp.enabled === false;
        track.comp.enabled = nextEnabled;
        if (nextEnabled) {
          if (track.comp.ratio <= 1.0001) track.comp.ratio = 3;
          if (track.comp.threshold >= -0.5) track.comp.threshold = -18;
        }
        endEdit(track.comp.enabled ? 'Enable compressor' : 'Bypass compressor');
        syncLiveGraph();
        updateInspector();
      });
    }
    if (el.trackEqFlatBtn) {
      el.trackEqFlatBtn.addEventListener('click', () => {
        const track = getSelectedTrack();
        if (!track) return;
        beginEdit();
        for (const band of track.eq.bands) band.gain = 0;
        syncEqLegacy(track.eq);
        endEdit('Flatten EQ');
        syncLiveGraph();
        updateInspector();
      });
    }
    if (el.trackEqResetBtn) {
      el.trackEqResetBtn.addEventListener('click', () => {
        const track = getSelectedTrack();
        if (!track) return;
        beginEdit();
        track.eq = makeEq();
        endEdit('Reset EQ bands');
        syncLiveGraph();
        updateInspector();
      });
    }
    bindTrackRange(el.trackThreshold, el.trackThresholdVal, (track, v) => {
      track.comp.threshold = clampNum(v, -48, 0, 0);
    }, (track) => `${Math.round(track.comp.threshold)} dB`, 'Adjust compressor threshold');
    bindTrackRange(el.trackRatio, el.trackRatioVal, (track, v) => {
      track.comp.ratio = clampNum(v, 1, 20, 1);
      if (track.comp.ratio <= 1.0001) track.comp.enabled = false;
    }, (track) => `${track.comp.ratio.toFixed(1)} : 1`, 'Adjust compressor ratio');
    bindTrackRange(el.trackAttack, el.trackAttackVal, (track, v) => {
      track.comp.attack = clampNum(v, 0.001, 0.1, 0.02);
    }, (track) => formatMs(track.comp.attack), 'Adjust compressor attack');
    bindTrackRange(el.trackRelease, el.trackReleaseVal, (track, v) => {
      track.comp.release = clampNum(v, 0.05, 1, 0.2);
    }, (track) => formatMs(track.comp.release), 'Adjust compressor release');
    bindTrackRange(el.trackReverb, el.trackReverbVal, (track, v) => {
      track.sends.reverb = clampNum(v, 0, 1, 0);
    }, (track) => formatPercent(track.sends.reverb), 'Adjust reverb send');
    bindTrackRange(el.trackDelay, el.trackDelayVal, (track, v) => {
      track.sends.delay = clampNum(v, 0, 1, 0);
    }, (track) => formatPercent(track.sends.delay), 'Adjust delay send');

    el.trackMuteBtn.addEventListener('click', () => {
      const track = getSelectedTrack();
      if (!track) return;
      beginEdit();
      track.mute = !track.mute;
      endEdit('Mute track');
      syncLiveGraph();
      syncAllTrackRows();
      updateInspector();
    });
    el.trackSoloBtn.addEventListener('click', () => {
      const track = getSelectedTrack();
      if (!track) return;
      beginEdit();
      track.solo = !track.solo;
      endEdit('Solo track');
      syncLiveGraph();
      syncAllTrackRows();
      updateInspector();
    });
    el.trackArmBtn.addEventListener('click', () => {
      const track = getSelectedTrack();
      if (!track) return;
      ui.armedTrackId = ui.armedTrackId === track.id ? null : track.id;
      syncAllTrackRows();
      updateInspector();
    });

    if (el.trackGroupSelect) {
      el.trackGroupSelect.addEventListener('change', () => {
        const track = getSelectedTrack();
        if (!track) return;
        assignTrackToGroup(track.id, el.trackGroupSelect.value);
      });
    }
    if (el.trackNewGroupBtn) el.trackNewGroupBtn.addEventListener('click', createGroupForSelectedTrack);

    // Automation.
    if (el.trackAutomationTarget) {
      el.trackAutomationTarget.addEventListener('change', () => {
        ui.automationTarget = AUTOMATION_TRACK_TARGETS.includes(el.trackAutomationTarget.value) ? el.trackAutomationTarget.value : 'volume';
        updateAutomationInspectorUI();
        renderTracks();
      });
    }
    if (el.trackAutomationEditBtn) {
      el.trackAutomationEditBtn.addEventListener('click', () => {
        const track = getSelectedTrack();
        if (!track) return;
        openAutomationEditor('track', track.id, ui.automationTarget);
      });
    }
    if (el.trackAutomationClearBtn) {
      el.trackAutomationClearBtn.addEventListener('click', () => {
        const track = getSelectedTrack();
        if (!track) return;
        clearAutomationLane('track', track.id, ui.automationTarget);
      });
    }
    if (el.masterAutomationEditBtn) el.masterAutomationEditBtn.addEventListener('click', () => openAutomationEditor('master', null, 'volume'));
    if (el.masterAutomationClearBtn) el.masterAutomationClearBtn.addEventListener('click', () => clearAutomationLane('master', null, 'volume'));
    if (el.automationAddPointBtn) el.automationAddPointBtn.addEventListener('click', addAutomationAtPlayhead);
    if (el.automationClearAllBtn) el.automationClearAllBtn.addEventListener('click', () => {
      clearAutomationLane(automationEditor.scope, automationEditor.trackId, automationEditor.target);
    });
    if (el.automationCanvas) {
      el.automationCanvas.addEventListener('pointerdown', beginAutomationPointer);
      el.automationCanvas.addEventListener('pointermove', moveAutomationPointer);
      el.automationCanvas.addEventListener('pointerup', endAutomationPointer);
      el.automationCanvas.addEventListener('pointercancel', endAutomationPointer);
      el.automationCanvas.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        removeAutomationPointAt(event);
      });
    }
    if (el.automationDialog) {
      el.automationDialog.addEventListener('close', () => {
        automationEditor.drag = null;
        updateAutomationInspectorUI();
        renderTracks();
      });
    }
    window.addEventListener('resize', () => {
      if (el.automationDialog && el.automationDialog.open) drawAutomationEditor();
      scheduleEqResponse(getSelectedTrack());
    });

    // Clip parameters.
    bindClipRange(el.clipGain, el.clipGainVal, (clip, v) => {
      clip.gain = clampNum(v, 0, 1.5, 1);
    }, (clip) => formatDb(clip.gain), 'Adjust clip gain');
    bindClipFadeControl(el.clipFadeIn, el.clipFadeInInput, el.clipFadeInVal, 'fadeIn', 'Adjust fade in');
    bindClipFadeControl(el.clipFadeOut, el.clipFadeOutInput, el.clipFadeOutVal, 'fadeOut', 'Adjust fade out');
    el.clipCutBtn.addEventListener('click', cutSelectedClip);
    el.clipCopyBtn.addEventListener('click', copySelectedClip);
    el.clipPasteBtn.addEventListener('click', pasteClipboardClip);
    el.clipSplitBtn.addEventListener('click', splitSelectedClip);
    el.clipDuplicateBtn.addEventListener('click', duplicateSelectedClip);
    if (el.clipReverseBtn) el.clipReverseBtn.addEventListener('click', reverseSelectedClip);
    if (el.clipBounceBtn) el.clipBounceBtn.addEventListener('click', () => { const f = getSelectedClip(); if (f) bounceTrackInPlace(f.track.id, f.clip.id); });
    if (el.trackBounceBtn) el.trackBounceBtn.addEventListener('click', () => bounceTrackInPlace());
    if (el.clipPitchSemitones) el.clipPitchSemitones.addEventListener('input', () => { if (el.clipPitchSemitonesVal) el.clipPitchSemitonesVal.textContent = `${Number(el.clipPitchSemitones.value) >= 0 ? '+' : ''}${el.clipPitchSemitones.value} st`; });
    if (el.clipStretchRatio) el.clipStretchRatio.addEventListener('input', () => { if (el.clipStretchRatioVal) el.clipStretchRatioVal.textContent = `${Number(el.clipStretchRatio.value).toFixed(2)}×`; });
    if (el.clipApplyStretchBtn) el.clipApplyStretchBtn.addEventListener('click', () => {
      stretchSelectedClip(el.clipStretchRatio ? el.clipStretchRatio.value : 1, el.clipPitchSemitones ? el.clipPitchSemitones.value : 0);
    });
    if (el.clipSnapKey) el.clipSnapKey.innerHTML = NOTE_NAMES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
    if (el.clipSnapStrength) el.clipSnapStrength.addEventListener('input', () => { if (el.clipSnapStrengthVal) el.clipSnapStrengthVal.textContent = `${Math.round(Number(el.clipSnapStrength.value) * 100)}%`; });
    if (el.clipPitchSnapBtn) el.clipPitchSnapBtn.addEventListener('click', () => applyVocalPitchSnap());
    if (el.recAutoPunchBtn) el.recAutoPunchBtn.addEventListener('click', () => {
      autoPunchEnabled = !autoPunchEnabled;
      el.recAutoPunchBtn.classList.toggle('on', autoPunchEnabled);
      el.recAutoPunchBtn.setAttribute('aria-pressed', String(autoPunchEnabled));
      showToast(autoPunchEnabled ? 'Auto-punch ON (uses Loop region).' : 'Auto-punch OFF.', '', 2000);
    });
    if (el.masterScopeVecBtn) el.masterScopeVecBtn.addEventListener('click', () => {
      masterScopeMode = 'vec';
      el.masterScopeVecBtn.classList.add('on');
      if (el.masterScopeSpecBtn) el.masterScopeSpecBtn.classList.remove('on');
    });
    if (el.masterScopeSpecBtn) el.masterScopeSpecBtn.addEventListener('click', () => {
      masterScopeMode = 'spec';
      el.masterScopeSpecBtn.classList.add('on');
      if (el.masterScopeVecBtn) el.masterScopeVecBtn.classList.remove('on');
    });
    if (el.refLoadBtn && el.refFileInput) {
      el.refLoadBtn.addEventListener('click', () => el.refFileInput.click());
      el.refFileInput.addEventListener('change', async () => {
        const f = el.refFileInput.files?.[0]; if (!f) return;
        try {
          const buf = await audio.ctx.decodeAudioData(await f.arrayBuffer());
          loadReferenceBuffer(buf, f.name.replace(/\.[^.]+$/, ''));
          showToast(`Reference B loaded: ${f.name}`, 'ok', 2200);
        } catch (e) { showToast('Could not decode reference file.', 'error', 3600); }
        el.refFileInput.value = '';
      });
    }
    if (el.refAbBtn) el.refAbBtn.addEventListener('click', () => toggleReferenceAB());
    el.clipDeleteBtn.addEventListener('click', deleteSelectedClip);

    // Master.
    el.masterGain.addEventListener('input', () => {
      beginEdit();
      project.master.gain = clampNum(el.masterGain.value, 0, 1.2, 0.82);
      el.masterGainVal.textContent = formatDb(project.master.gain);
      syncLiveGraph();
    });
    el.masterGain.addEventListener('change', () => endEdit('Adjust master gain'));
    el.masterReverb.addEventListener('input', () => {
      beginEdit();
      project.master.reverbDecay = clampNum(el.masterReverb.value, 0.4, 6, 2.6);
      el.masterReverbVal.textContent = `${project.master.reverbDecay.toFixed(1)} s`;
      syncLiveGraph();
    });
    el.masterReverb.addEventListener('change', () => endEdit('Adjust reverb decay'));
    el.masterDelayFeedback.addEventListener('input', () => {
      beginEdit();
      project.master.delayFeedback = clampNum(el.masterDelayFeedback.value, 0, 0.85, 0.32);
      el.masterDelayFeedbackVal.textContent = formatPercent(project.master.delayFeedback);
      syncLiveGraph();
    });
    el.masterDelayFeedback.addEventListener('change', () => endEdit('Adjust delay feedback'));
    el.masterLimiterBtn.addEventListener('click', () => {
      beginEdit();
      project.master.limiter = !project.master.limiter;
      endEdit('Toggle master limiter');
      syncLiveGraph();
      updateInspector();
      if (mixerOpen) renderMixerConsole();
    });
    if (el.masterBassMonoBtn) {
      el.masterBassMonoBtn.addEventListener('click', () => {
        beginEdit();
        project.master.bassMono = !project.master.bassMono;
        endEdit('Toggle bass mono');
        syncLiveGraph();
        updateInspector();
      });
    }
    if (el.masterLimiterCeiling) {
      el.masterLimiterCeiling.addEventListener('input', () => {
        beginEdit();
        project.master.limiterCeiling = clampNum(el.masterLimiterCeiling.value, -3, -0.1, -1);
        if (el.masterLimiterCeilingVal) el.masterLimiterCeilingVal.textContent = `${project.master.limiterCeiling.toFixed(1)} dB`;
        syncLiveGraph();
      });
      el.masterLimiterCeiling.addEventListener('change', () => endEdit('Adjust limiter ceiling'));
    }
    if (el.masterWarmth) {
      el.masterWarmth.addEventListener('input', () => {
        beginEdit();
        project.master.warmth = clampNum(el.masterWarmth.value, 0, 1, 0);
        if (el.masterWarmthVal) el.masterWarmthVal.textContent = formatPercent(project.master.warmth);
        syncLiveGraph();
      });
      el.masterWarmth.addEventListener('change', () => { endEdit('Adjust analog warmth'); if (mixerOpen) renderMixerConsole(); });
    }
    if (el.masterStereoWidth) {
      el.masterStereoWidth.addEventListener('input', () => {
        beginEdit();
        project.master.stereoWidth = clampNum(el.masterStereoWidth.value, 0, 2, 1);
        if (el.masterStereoWidthVal) el.masterStereoWidthVal.textContent = formatPercent(project.master.stereoWidth);
        syncLiveGraph();
      });
      el.masterStereoWidth.addEventListener('change', () => endEdit('Adjust stereo width'));
    }
    if (el.masterReverbPreset) {
      el.masterReverbPreset.addEventListener('change', () => {
        beginEdit();
        project.master.reverbPreset = el.masterReverbPreset.value;
        endEdit('Change reverb preset');
        syncLiveGraph();
      });
    }
    if (el.masterReverbPreDelay) {
      el.masterReverbPreDelay.addEventListener('input', () => {
        beginEdit();
        project.master.reverbPreDelay = clampNum(el.masterReverbPreDelay.value, 0, 0.12, 0.015);
        if (el.masterReverbPreDelayVal) el.masterReverbPreDelayVal.textContent = formatMs(project.master.reverbPreDelay);
        syncLiveGraph();
      });
      el.masterReverbPreDelay.addEventListener('change', () => endEdit('Adjust reverb pre-delay'));
    }
    if (el.masterReverbDamp) {
      el.masterReverbDamp.addEventListener('input', () => {
        beginEdit();
        project.master.reverbDamp = clampNum(el.masterReverbDamp.value, 1200, 16000, 6500);
        if (el.masterReverbDampVal) el.masterReverbDampVal.textContent = formatHz(project.master.reverbDamp);
        syncLiveGraph();
      });
      el.masterReverbDamp.addEventListener('change', () => endEdit('Adjust reverb damping'));
    }
    if (el.masterDelayDivision) {
      el.masterDelayDivision.addEventListener('change', () => {
        beginEdit();
        project.master.delayDivision = el.masterDelayDivision.value;
        endEdit('Change delay division');
        syncLiveGraph();
      });
    }
    if (el.masterDelayPingPongBtn) {
      el.masterDelayPingPongBtn.addEventListener('click', () => {
        beginEdit();
        project.master.delayPingPong = !project.master.delayPingPong;
        endEdit('Toggle ping-pong delay');
        syncLiveGraph();
        updateInspector();
      });
    }
    // Sidechain controls.
    if (el.trackSidechainSource) {
      el.trackSidechainSource.addEventListener('change', () => {
        const track = getSelectedTrack();
        if (!track) return;
        beginEdit();
        track.sidechain = track.sidechain || { sourceTrackId: '', amount: 0, attack: 0.01, release: 0.18, threshold: -22 };
        track.sidechain.sourceTrackId = el.trackSidechainSource.value || '';
        if (track.sidechain.sourceTrackId && !track.sidechain.amount) track.sidechain.amount = 0.55;
        endEdit('Set sidechain source');
        updateInspector();
        if (mixerOpen) renderMixerConsole();
        if (audio.transport.playing) resyncPlayback();
      });
    }
    if (el.trackSidechainAmount) {
      el.trackSidechainAmount.addEventListener('input', () => {
        const track = getSelectedTrack();
        if (!track) return;
        beginEdit();
        track.sidechain = track.sidechain || { sourceTrackId: '', amount: 0, attack: 0.01, release: 0.18, threshold: -22 };
        track.sidechain.amount = clampNum(el.trackSidechainAmount.value, 0, 1, 0);
        if (el.trackSidechainAmountVal) el.trackSidechainAmountVal.textContent = formatPercent(track.sidechain.amount);
      });
      el.trackSidechainAmount.addEventListener('change', () => {
        endEdit('Adjust sidechain depth');
        if (mixerOpen) renderMixerConsole();
        if (audio.transport.playing) resyncPlayback();
      });
    }
    if (el.trackSidechainRelease) {
      el.trackSidechainRelease.addEventListener('input', () => {
        const track = getSelectedTrack();
        if (!track) return;
        beginEdit();
        track.sidechain = track.sidechain || { sourceTrackId: '', amount: 0, attack: 0.01, release: 0.18, threshold: -22 };
        track.sidechain.release = clampNum(el.trackSidechainRelease.value, 0.04, 0.6, 0.18);
        if (el.trackSidechainReleaseVal) el.trackSidechainReleaseVal.textContent = formatMs(track.sidechain.release);
      });
      el.trackSidechainRelease.addEventListener('change', () => {
        endEdit('Adjust sidechain release');
        if (audio.transport.playing) resyncPlayback();
      });
    }
    if (el.mixerBtn) el.mixerBtn.addEventListener('click', () => toggleMixerDrawer());
    if (el.mixerCloseBtn) el.mixerCloseBtn.addEventListener('click', () => toggleMixerDrawer(false));
    bindMixerConsoleEvents();
    bindEqCanvasInteractions();
    el.loopStartBar.addEventListener('change', commitLoopBars);
    el.loopEndBar.addEventListener('change', commitLoopBars);

    // Dialogs.
    document.addEventListener('click', (event) => {
      const closer = event.target.closest('[data-close-dialog]');
      if (!closer) return;
      const dialog = closer.closest('dialog');
      if (dialog) closeDialog(dialog);
    });
    for (const dialog of document.querySelectorAll('dialog.studio-dialog')) {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        if (dialog === el.tempoFitDialog && tempoFitRunning) return;
        closeDialog(dialog);
      });
    }
    if (el.tempoFitDialog) {
      el.tempoFitDialog.addEventListener('cancel', (event) => {
        if (tempoFitRunning) event.preventDefault();
      });
    }
    el.beatAddBtn.addEventListener('click', handleBeatRender);
    el.synthAddBtn.addEventListener('click', handleSynthRender);
    el.exportRenderBtn.addEventListener('click', handleExportRender);
    for (const input of [el.exportFull, el.exportLoop, el.exportFormat, el.exportTail]) {
      input.addEventListener('change', updateExportDialog);
    }
    el.blankSessionBtn.addEventListener('click', async () => {
      closeDialog(el.newDialog);
      await loadBlankSession();
    });
    el.demoSessionBtn.addEventListener('click', async () => {
      closeDialog(el.newDialog);
      await loadDemoSession();
    });
    el.helpDemoBtn.addEventListener('click', async () => {
      closeDialog(el.helpDialog);
      await loadDemoSession();
    });

    // Ruler scrub.
    el.ruler.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (recording) {
        showToast('Stop recording before seeking.');
        return;
      }
      event.preventDefault();
      const wasPlaying = audio.transport.playing;
      if (wasPlaying) stopTransportAt(currentPosition());
      const setFromEvent = (ev) => {
        const rect = el.ruler.getBoundingClientRect();
        const time = clamp((ev.clientX - rect.left) / ui.zoom, 0, timelineDuration());
        ui.position = time;
        updatePlayheadUI(time);
        updateReadout(time);
      };
      setFromEvent(event);
      const move = (ev) => setFromEvent(ev);
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (wasPlaying && !recording) play({ startPos: ui.position });
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });

    // Keyboard shortcuts.
    document.addEventListener('keydown', (event) => {
      const target = event.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return;
      if (document.querySelector('dialog[open]')) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = String(event.key || '').toLowerCase();
      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (mod && key === 'c') {
        event.preventDefault();
        copySelectedClip();
        return;
      }
      if (mod && key === 'x') {
        event.preventDefault();
        cutSelectedClip();
        return;
      }
      if (mod && key === 'v') {
        event.preventDefault();
        pasteClipboardClip();
        return;
      }
      if (mod || event.altKey || event.repeat) return;
      if (event.code === 'Space' || event.key === ' ') {
        if (tag === 'button' || tag === 'summary') return;
        event.preventDefault();
        togglePlay();
      } else if (key === 's') {
        splitSelectedClip();
      } else if (key === 'd') {
        duplicateSelectedClip();
      } else if (key === 'delete' || key === 'backspace') {
        if (ui.selectedClipId) {
          event.preventDefault();
          deleteSelectedClip();
        }
      } else if (key === 'l') {
        el.loopToggle.click();
      } else if (key === 'm' && event.shiftKey) {
        el.metroToggle.click();
      } else if (key === 'm') {
        event.preventDefault();
        toggleMixerDrawer();
      } else if (key === 't') {
        if (turntableController) {
          event.preventDefault();
          turntableController.open();
        }
      } else if (key === 'j') {
        event.preventDefault();
        openDjStage();
      } else if (key === 'p') {
        if (chopperController) {
          event.preventDefault();
          chopperController.open();
        }
      } else if (key === 'k') {
        if (chordsController) {
          event.preventDefault();
          chordsController.open();
        }
      } else if (key === 'b') {
        if (refBuffer) {
          event.preventDefault();
          toggleReferenceAB();
        }
      } else if (key === 'r' && event.shiftKey) {
        if (ui.selectedClipId) {
          event.preventDefault();
          reverseSelectedClip();
        }
      } else if (key === 'r') {
        if (recording) stopRecording();
        else startRecording();
      } else if (key === 'f') {
        if (STUDIO_MODE) {
          event.preventDefault();
          toggleFullscreen();
        }
      } else if (event.key === '?') {
        if (!el.helpDialog.open) el.helpDialog.showModal();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoom(ui.zoom * 1.25);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        setZoom(ui.zoom / 1.25);
      } else if (event.key === '0') {
        event.preventDefault();
        setZoom(60);
      }
    });

    // File drag and drop.
    const hasFiles = (event) => {
      const types = event.dataTransfer && event.dataTransfer.types;
      return !!types && Array.from(types).includes('Files');
    };
    window.addEventListener('dragenter', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragCount += 1;
      el.dropOverlay.hidden = false;
    });
    window.addEventListener('dragover', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      el.dropOverlay.hidden = false;
    });
    window.addEventListener('dragleave', (event) => {
      if (!hasFiles(event)) return;
      dragCount = Math.max(0, dragCount - 1);
      if (dragCount === 0) el.dropOverlay.hidden = true;
    });
    window.addEventListener('drop', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragCount = 0;
      el.dropOverlay.hidden = true;
      const files = Array.from(event.dataTransfer.files || []);
      if (!files.length) return;
      if (files.length === 1 && /\.epclips$/i.test(files[0].name || '')) {
        importVaultArchive(files[0]);
        return;
      }
      if (files.length === 1 && /\.(epstudio|zip)$/i.test(files[0].name || '')) {
        openProjectFile(files[0]);
        return;
      }
      const target = event.target && event.target.closest ? event.target.closest('.lane') : null;
      if (target) {
        const trackId = target.dataset.trackId;
        const rect = target.getBoundingClientRect();
        const start = clamp((event.clientX - rect.left) / ui.zoom, 0, timelineDuration());
        importFiles(files, { trackId, start });
      } else {
        importFiles(files);
      }
    });

    for (const dialog of document.querySelectorAll('dialog')) {
      dialog.addEventListener('close', () => {
        if (remoteSyncPendingAt > localSessionSavedAt) maybeSyncFromRemote();
      });
    }
    document.addEventListener('focusout', () => {
      if (remoteSyncPendingAt > localSessionSavedAt) {
        window.setTimeout(() => maybeSyncFromRemote(), 0);
      }
    });
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && saveTimer) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
        saveSessionNow();
      } else if (document.visibilityState === 'visible') {
        syncRemoteOnFocus();
      }
    });
    window.addEventListener('focus', syncRemoteOnFocus);
    window.addEventListener('blur', () => {
      if (saveTimer) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
        saveSessionNow();
      }
    });
    window.addEventListener('pagehide', () => {
      if (saveTimer) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
        saveSessionNow();
      }
    });
    window.addEventListener('beforeunload', (event) => {
      if (recording) {
        event.preventDefault();
        event.returnValue = '';
      }
    });
    document.addEventListener('fullscreenchange', updateFullscreenUI);
  }

  function e2Value(value, allowed, fallback) {
    return allowed.includes(value) ? value : fallback;
  }

  function bindEqControls() {
    eqBandRefs.forEach((refs, index) => {
      const apply = (band, param, raw, fromSlider) => {
        if (!Number.isFinite(raw)) return false;
        if (param === 'freq') band.freq = clampNum(Math.round(fromSlider ? eqSliderToFrequency(raw) : raw), 20, 20000, band.freq);
        else if (param === 'gain') band.gain = clampNum(raw, -18, 18, band.gain);
        else band.q = clampNum(raw, 0.3, 8, band.q);
        return true;
      };
      const bindRange = (input, param) => {
        if (!input) return;
        input.addEventListener('input', () => {
          const track = getSelectedTrack();
          if (!track || !track.eq || !Array.isArray(track.eq.bands) || !track.eq.bands[index]) return;
          const raw = parseFloat(input.value);
          if (!Number.isFinite(raw)) return;
          beginEdit();
          apply(track.eq.bands[index], param, raw, true);
          syncEqLegacy(track.eq);
          updateEqInspector(track);
          syncLiveGraph();
        });
        input.addEventListener('change', () => endEdit(`Adjust ${EQ_BAND_DEFAULTS[index].name} EQ ${param}`));
      };
      const bindNumber = (input, param, min, max) => {
        if (!input) return;
        input.addEventListener('change', () => {
          const track = getSelectedTrack();
          if (!track || !track.eq || !Array.isArray(track.eq.bands) || !track.eq.bands[index]) return;
          const raw = parseFloat(input.value);
          if (!Number.isFinite(raw)) {
            updateEqInspector(track);
            return;
          }
          beginEdit();
          apply(track.eq.bands[index], param, clampNum(raw, min, max, 0), false);
          syncEqLegacy(track.eq);
          updateEqInspector(track);
          endEdit(`Adjust ${EQ_BAND_DEFAULTS[index].name} EQ ${param}`);
          syncLiveGraph();
        });
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            input.blur();
          }
        });
      };
      bindRange(refs.freq, 'freq');
      bindRange(refs.gain, 'gain');
      bindRange(refs.q, 'q');
      bindNumber(refs.freqInput, 'freq', 20, 20000);
      bindNumber(refs.gainInput, 'gain', -18, 18);
      bindNumber(refs.qInput, 'q', 0.3, 8);
    });
  }

  function bindTrackRange(input, output, setter, formatter, label) {
    input.addEventListener('input', () => {
      const track = getSelectedTrack();
      if (!track) return;
      beginEdit();
      const parsed = parseFloat(input.value);
      if (!Number.isFinite(parsed)) return;
      setter(track, parsed);
      output.textContent = formatter(track);
      if (input === el.trackVolume) updateTrackRowState(track);
      if (input === el.trackRatio) syncDynamicsButton(track);
      syncLiveGraph();
    });
    input.addEventListener('change', () => endEdit(label));
  }

  function bindClipRange(input, output, setter, formatter, label) {
    input.addEventListener('input', () => {
      if (recording) {
        showToast('Stop recording before editing the clip envelope.');
        return;
      }
      const found = getSelectedClip();
      if (!found) return;
      beginEdit();
      const parsed = parseFloat(input.value);
      if (!Number.isFinite(parsed)) return;
      setter(found.clip, parsed);
      output.textContent = formatter(found.clip);
      const clipEl = el.tracks ? el.tracks.querySelector(`.clip[data-clip-id="${found.clip.id}"]`) : null;
      const rec = getBufferRecord(found.clip.bufferId);
      if (clipEl && rec) {
        drawClipWave(clipEl.querySelector('canvas'), found.clip, rec);
        updateClipOverlays(clipEl, found.clip);
      }
    });
    input.addEventListener('change', () => {
      if (recording) return;
      endEdit(label);
      if (audio.transport.playing) resyncPlayback();
    });
  }

  function bindClipFadeControl(rangeInput, numberInput, output, field, label) {
    if (!rangeInput) return;
    const limit = (clip) => Math.min(MAX_FADE, clip.duration);
    const write = (clip, value) => {
      clip[field] = clampNum(value, 0, limit(clip), clip[field]);
      syncClipFadeUI(clip);
      const clipEl = el.tracks ? el.tracks.querySelector(`.clip[data-clip-id="${clip.id}"]`) : null;
      const rec = getBufferRecord(clip.bufferId);
      if (clipEl && rec) {
        drawClipWave(clipEl.querySelector('canvas'), clip, rec);
        updateClipOverlays(clipEl, clip);
      }
    };
    rangeInput.addEventListener('input', () => {
      if (recording) {
        showToast('Stop recording before editing the clip envelope.');
        return;
      }
      const found = getSelectedClip();
      if (!found) return;
      const parsed = parseFloat(rangeInput.value);
      if (!Number.isFinite(parsed)) return;
      beginEdit();
      write(found.clip, parsed);
    });
    rangeInput.addEventListener('change', () => {
      if (recording) return;
      endEdit(label);
      if (audio.transport.playing) resyncPlayback();
    });
    if (!numberInput) return;
    numberInput.addEventListener('input', () => {
      const found = getSelectedClip();
      const parsed = parseFloat(numberInput.value);
      if (found && Number.isFinite(parsed)) output.textContent = formatSeconds(clampNum(parsed, 0, limit(found.clip), 0));
    });
    numberInput.addEventListener('change', () => {
      if (recording) {
        showToast('Stop recording before editing the clip envelope.');
        return;
      }
      const found = getSelectedClip();
      if (!found) return;
      const parsed = parseFloat(numberInput.value);
      if (!Number.isFinite(parsed)) {
        syncClipFadeUI(found.clip);
        return;
      }
      beginEdit();
      write(found.clip, parsed);
      endEdit(label);
      if (audio.transport.playing) resyncPlayback();
    });
    numberInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        numberInput.blur();
      }
    });
  }

  function commitLoopBars() {
    if (recording) {
      showToast('Stop recording before changing the loop.');
      renderAll();
      return;
    }
    const startRaw = Number(el.loopStartBar.value);
    const endRaw = Number(el.loopEndBar.value);
    if (!Number.isFinite(startRaw) || !Number.isFinite(endRaw)) {
      renderAll();
      return;
    }
    const startBar = clamp(Math.round(startRaw), 1, 2048);
    const endBar = clamp(Math.max(startBar, Math.round(endRaw)), startBar, 2048);
    structuralChange('Set loop region', () => {
      const bar = barSec();
      project.loop.start = (startBar - 1) * bar;
      project.loop.end = endBar * bar;
    });
    const currentBar = barSec();
    el.loopStartBar.value = String(Math.max(1, Math.round(project.loop.start / currentBar) + 1));
    el.loopEndBar.value = String(Math.max(1, Math.round(project.loop.end / currentBar)));
    el.loopStartBarVal.textContent = el.loopStartBar.value;
    el.loopEndBarVal.textContent = el.loopEndBar.value;
  }

  // ------------------------------------------------------------
  // Live DJ Stage v2.2.0 Handoff (forked pop-out window)
  // ------------------------------------------------------------
  const DJ_HANDOFF_DB_NAME = 'epstudio-dj-handoff';
  const DJ_HANDOFF_DB_VERSION = 1;
  const DJ_HANDOFF_STORE = 'handoff';
  const DJ_HANDOFF_CHANNEL = 'excavationpro-dj-stage';
  let djStageChannel = null;
  let djHandoffBusy = false;

  function openDjHandoffDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      const req = window.indexedDB.open(DJ_HANDOFF_DB_NAME, DJ_HANDOFF_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DJ_HANDOFF_STORE)) db.createObjectStore(DJ_HANDOFF_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Could not open DJ handoff DB'));
    });
  }

  async function writeDjHandoff(key, payload) {
    const db = await openDjHandoffDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DJ_HANDOFF_STORE, 'readwrite');
      tx.objectStore(DJ_HANDOFF_STORE).put(payload, key);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('DJ handoff write failed')); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error('DJ handoff write aborted')); };
    });
  }

  async function readDjHandoff(key) {
    const db = await openDjHandoffDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DJ_HANDOFF_STORE, 'readonly');
      const req = tx.objectStore(DJ_HANDOFF_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('DJ handoff read failed'));
      tx.oncomplete = () => db.close();
    });
  }

  function getAudibleDjTracks() {
    const anySolo = project.tracks.some((t) => t.solo) || (project.groups || []).some((g) => g.solo);
    return project.tracks.filter((track) => {
      if (!track.clips || !track.clips.length) return false;
      const group = (project.groups || []).find((g) => g.id === track.groupId);
      const groupSolo = group ? !!group.solo : false;
      const groupMuted = group ? !!(group.mute || group.muted) : false;
      const trackMuted = !!(track.mute || track.muted);
      if (anySolo) return !!(track.solo || groupSolo) && !trackMuted && !groupMuted;
      return !trackMuted && !groupMuted;
    });
  }

  function floatToInt16(f32) {
    const out = new Int16Array(f32.length);
    for (let i = 0; i < f32.length; i += 1) {
      const s = Math.max(-1, Math.min(1, f32[i]));
      out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
    }
    return out;
  }

  async function deleteDjHandoffKey(key) {
    try {
      const db = await openDjHandoffDb();
      await new Promise((resolve) => {
        const tx = db.transaction(DJ_HANDOFF_STORE, 'readwrite');
        tx.objectStore(DJ_HANDOFF_STORE).delete(key);
        tx.oncomplete = () => { db.close(); resolve(true); };
        tx.onerror = () => { db.close(); resolve(false); };
        tx.onabort = () => { db.close(); resolve(false); };
      });
    } catch (err) { /* ignore cleanup errors */ }
  }

  async function prepareDjHandoffPayload() {
    const audible = getAudibleDjTracks();
    const end = projectEnd();
    if (!audible.length || !(end > 0.05)) return null;
    const mixRender = await renderMix(0, end, false, { loudnessTarget: 'raw' });
    const mixBuf = mixRender.buffer;
    const mixL = floatToInt16(mixBuf.getChannelData(0));
    const mixR = floatToInt16(mixBuf.numberOfChannels > 1 ? mixBuf.getChannelData(1) : mixBuf.getChannelData(0));

    // Store each channel under its own IndexedDB key as compact Int16Array
    // so multi-minute songs never hit Chromium's 127 MB per-value serialization limit!
    await writeDjHandoff('active-mix-l', mixL);
    await writeDjHandoff('active-mix-r', mixR);

    const stemMeta = [];
    if (audible.length >= 2 && audible.length <= 4 && end <= 45) {
      for (let i = 0; i < audible.length; i += 1) {
        const track = audible[i];
        try {
          const stRender = await renderMix(0, end, false, { stemMode: true, onlyTrackId: track.id });
          const sb = stRender.buffer;
          await writeDjHandoff(`active-stem-${i}-l`, floatToInt16(sb.getChannelData(0)));
          await writeDjHandoff(`active-stem-${i}-r`, floatToInt16(sb.numberOfChannels > 1 ? sb.getChannelData(1) : sb.getChannelData(0)));
          stemMeta.push({
            id: track.id,
            name: track.name,
            sampleRate: sb.sampleRate,
            length: sb.length
          });
        } catch (err) {
          console.warn('[Studio] DJ stem render skipped for', track.name, err);
        }
      }
    }

    const payload = {
      format: 'int16-split-v2',
      name: project.name || 'Studio Session',
      bpm: project.bpm || 120,
      sampleRate: mixBuf.sampleRate,
      channels: 2,
      length: mixBuf.length,
      duration: mixBuf.duration,
      audibleTrackNames: audible.map((t) => t.name),
      stemMeta,
      timestamp: Date.now()
    };
    // Write lightweight meta LAST so readers never observe a partial handoff.
    await writeDjHandoff('active-meta', payload);
    await deleteDjHandoffKey('active');
    return payload;
  }

  function initDjStageSync() {
    if (typeof window.BroadcastChannel !== 'function') return;
    try {
      djStageChannel = new window.BroadcastChannel(DJ_HANDOFF_CHANNEL);
      djStageChannel.addEventListener('message', async (ev) => {
        const msg = ev.data || {};
        if (msg.type === 'request-studio-refresh') {
          try {
            const payload = await prepareDjHandoffPayload();
            if (payload) djStageChannel.postMessage({ type: 'studio-handoff-ready', timestamp: payload.timestamp });
          } catch (err) {
            console.warn('[Studio] DJ refresh failed', err);
          }
        } else if (msg.type === 'dj-recorded-set') {
          try {
            const rec = await readDjHandoff('recordedSet');
            if (!rec || !rec.left || !rec.length || !audio.ctx) return;
            const buf = audio.ctx.createBuffer(2, rec.length, rec.sampleRate || audio.ctx.sampleRate);
            const l = rec.left instanceof Float32Array ? rec.left : new Float32Array(rec.left);
            const r = rec.right instanceof Float32Array ? rec.right : new Float32Array(rec.right || rec.left);
            buf.getChannelData(0).set(l);
            buf.getChannelData(1).set(r);
            structuralChange('Import DJ Stage set', () => {
              let track = project.tracks.find((t) => t.name === 'DJ Stage Set');
              if (!track) {
                track = makeTrack('DJ Stage Set', nextColorIndex());
                project.tracks.push(track);
                project.modules.tracks[track.id] = true;
              }
              const bRec = createBufferRecord(buf, rec.name || 'DJ Stage Set', undefined, {
                origin: 'dj-stage',
                bpm: rec.bpm || project.bpm,
                bpmSource: 'project',
                bpmStatus: 'ready'
              });
              const clip = createClip(bRec, { name: rec.name || 'DJ Stage Set', start: 0, duration: buf.duration });
              track.clips.push(clip);
              ui.selectedTrackId = track.id;
              ui.selectedClipId = clip.id;
            }, { rebuild: true });
            showToast(`Imported live DJ set (${formatTime(buf.duration, 1)}) onto DJ Stage Set track!`, 'ok', 4200);
          } catch (err) {
            console.warn('[Studio] DJ recorded set import failed', err);
          }
        }
      });
    } catch (err) {
      djStageChannel = null;
    }
  }

  async function openDjStage() {
    if (djHandoffBusy) {
      showToast('Preparing tracks for the DJ Stage…');
      return;
    }
    if (recording || recordingStarting) {
      showToast('Stop recording before opening the Live DJ Stage.');
      return;
    }
    djHandoffBusy = true;
    const url = new URL('/music/dj/', window.location.origin);
    url.searchParams.set('from', 'studio');
    const availW = window.screen && window.screen.availWidth ? window.screen.availWidth : 1440;
    const availH = window.screen && window.screen.availHeight ? window.screen.availHeight : 900;
    const width = Math.min(1680, Math.max(1080, availW - 80));
    const height = Math.min(1000, Math.max(680, availH - 80));
    const left = Math.max(0, Math.round((availW - width) / 2));
    const top = Math.max(0, Math.round((availH - height) / 2));
    const opened = window.open(
      'about:blank',
      'epstudio-dj-stage',
      `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
    if (opened) {
      try {
        opened.document.write('<!doctype html><meta charset="utf-8"><title>Launching Live DJ Stage…</title><body style="margin:0;background:#070a14;color:#ffcf5c;font:700 14px/1.6 system-ui,sans-serif;display:grid;place-items:center;height:100vh;text-align:center"><div><div style="font-size:20px;margin-bottom:6px">PREPARING YOUR STAGE</div><div style="color:#89b8d8;font-weight:500">Rendering unmuted tracks for the 3D booth…</div></div></body>');
        opened.document.close();
        opened.focus();
      } catch (err) { /* no-op */ }
    }
    try {
      const payload = await prepareDjHandoffPayload();
      if (payload && djStageChannel) {
        djStageChannel.postMessage({ type: 'studio-handoff-ready', timestamp: payload.timestamp });
      }
      if (opened && !opened.closed) {
        url.searchParams.set('t', String(payload ? payload.timestamp : Date.now()));
        opened.location.href = url.toString();
      } else {
        showToast('Pop-up blocked. Allow pop-ups to open Live DJ Stage, or visit /music/dj/', 'error', 5200);
      }
    } catch (err) {
      console.error('[Studio] DJ Stage handoff failed', err);
      if (opened && !opened.closed) {
        try {
          opened.document.body.innerHTML = `<div style="max-width:460px;padding:24px;color:#ffcf5c;font:600 14px/1.6 system-ui,sans-serif;text-align:center"><div style="font-size:18px;margin-bottom:8px">Could not render Studio tracks</div><div style="color:#ff9aa2;font-size:12px;margin-bottom:16px">${String(err && err.message || err)}</div><a href="${url.toString()}" style="color:#61d5ce">Open Live DJ Stage anyway →</a></div>`;
        } catch (e) { opened.location.href = url.toString(); }
      }
      showToast('Could not hand off session to DJ Stage.', 'error', 4200);
    } finally {
      djHandoffBusy = false;
    }
  }

  // ------------------------------------------------------------
  // Full editor / pop-out mode
  // ------------------------------------------------------------
  function applyStudioModeChrome() {
    if (!STUDIO_MODE) return;
    document.documentElement.classList.add('studio-mode');
    document.title = 'Excavationpro Studio — Full Editor';
  }

  async function openPopoutEditor() {
    if (recording || recordingStarting) {
      showToast('Stop recording before opening the full editor.');
      return;
    }
    if (importBusy) {
      showToast('Wait for the audio import to finish, then pop out.');
      return;
    }
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('studio', '1');
    url.hash = '';
    const availW = window.screen && window.screen.availWidth ? window.screen.availWidth : 1440;
    const availH = window.screen && window.screen.availHeight ? window.screen.availHeight : 900;
    const width = Math.min(1800, Math.max(1080, availW - 100));
    const height = Math.min(1100, Math.max(720, availH - 100));
    const left = Math.max(0, Math.round((availW - width) / 2));
    const top = Math.max(0, Math.round((availH - height) / 2));
    // Open the window synchronously while the click still has user activation, then
    // finish the local save before navigating it. This avoids loading a stale session.
    const opened = window.open(
      'about:blank',
      'epstudio-full-editor',
      `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
    if (!opened) {
      showToast('Pop-up blocked. Use the Open full editor button on this page instead.', 'error', 5200);
      return;
    }
    try {
      opened.document.write('<!doctype html><meta charset="utf-8"><title>Opening Studio…</title><body style="margin:0;background:#05080c;color:#ffd18f;font:600 13px/1.5 system-ui,sans-serif;display:grid;place-items:center;height:100vh">Opening full editor…</body>');
      opened.document.close();
      opened.focus();
    } catch (error) { /* no-op */ }
    flushPendingEdit();
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    try { await saveSessionNow(); } catch (error) { /* session save reports its own status */ }
    await waitForSaveIdle();
    try { opened.location.href = url.toString(); } catch (error) {
      showToast('The pop-out closed before the editor loaded. Use “Open full editor” instead.', 'error', 4200);
    }
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        if (!document.documentElement.requestFullscreen) {
          showToast('Full screen is not available in this browser.', 'error', 4200);
          return;
        }
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.warn('[Studio] fullscreen failed', error);
      showToast('The browser blocked full screen.', 'error', 4200);
    }
  }

  function updateFullscreenUI() {
    if (!el.modeFullscreenBtn) return;
    const active = !!document.fullscreenElement;
    el.modeFullscreenBtn.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-${active ? 'minimize-2' : 'maximize-2'}"></use></svg><span>${active ? 'Exit full screen' : 'Full screen'}</span>`;
    el.modeFullscreenBtn.setAttribute('aria-pressed', String(active));
  }

  async function exitFullEditor() {
    if (leavingFullEditor) return;
    if (recording || recordingStarting) {
      showToast('Stop recording before leaving the full editor.');
      return;
    }
    leavingFullEditor = true;
    try {
      flushPendingEdit();
      if (saveTimer) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
      }
      try { await saveSessionNow(); } catch (error) { /* save reports its own status */ }
      await waitForSaveIdle();
      if (document.fullscreenElement && document.exitFullscreen) {
        try { await document.exitFullscreen(); } catch (error) { /* browser refused */ }
      }
      if (window.opener && !window.opener.closed) {
        try { window.opener.location.reload(); } catch (error) { /* cross-origin opener */ }
        window.close();
        return;
      }
      window.location.href = '/music/';
    } finally {
      leavingFullEditor = false;
    }
  }

  // ------------------------------------------------------------
  // Startup
  // ------------------------------------------------------------
  async function boot() {
    try {
      try { localStorage.removeItem('epstudioSupportPromptDisabled'); } catch (error) { /* old preference no longer exists */ }
      applyStudioModeChrome();
      applyInspectorState(readInspectorPreference(), { persist: false, render: false });
      initSessionSync();
      initDjStageSync();
      audio.ctx = createLiveContext();
      initLabs();
      buildEqControls();
      bindEvents();
      initMidiStudio();
      initAiPortal();
      if (window.EPStudioChopper) {
        chopperController = window.EPStudioChopper.init({
          getAudioContext: () => audio.ctx,
          getMasterInput: () => (audio.graph && audio.graph.master ? audio.graph.master.input : null),
          getProject: () => project,
          getBuffers: () => buffers,
          getSelectedClip: () => getSelectedClip(),
          getBpm: () => project.bpm,
          playProjectSynced: () => { if (!audio.transport.playing) play({ startPos: currentPosition() }); },
          stopProjectSynced: () => { if (audio.transport.playing) stopTransportAt(currentPosition()); },
          isProjectPlaying: () => !!audio.transport.playing,
          getPlayhead: () => currentPosition(),
          addChoppedClipToTrack: (buffer, name, startPos) => {
            structuralChange('Record MPC chops', () => {
              let track = project.tracks.find((t) => t.name === 'MPC Chops');
              if (!track) {
                track = makeTrack('MPC Chops', nextColorIndex());
                project.tracks.push(track);
                project.modules.tracks[track.id] = true;
              }
              const rec = createBufferRecord(buffer, name, undefined, { origin: 'mpc', bpm: project.bpm, bpmSource: 'project', bpmStatus: 'ready' });
              const clip = createClip(rec, { name, start: Math.max(0, startPos || 0), duration: buffer.duration });
              track.clips.push(clip);
              ui.selectedTrackId = track.id;
              ui.selectedClipId = clip.id;
            }, { rebuild: true });
          },
          showToast
        });
      }
      if (window.EPStudioChords) {
        chordsController = window.EPStudioChords.init({
          getBpm: () => project.bpm,
          playProjectSynced: () => { if (!audio.transport.playing) play({ startPos: currentPosition() }); },
          stopProjectSynced: () => { if (audio.transport.playing) stopTransportAt(currentPosition()); },
          isProjectPlaying: () => !!audio.transport.playing,
          previewChord: (instrument, midis, dur) => {
            const inst = MIDI_INSTRUMENT_IDS.includes(instrument) ? instrument : 'epiano';
            const tmpTrack = { instrument: inst };
            midis.forEach((m) => previewMidiNote(tmpTrack, { midi: m, velocity: 98, duration: dur }, dur));
          },
          createMidiProgression: async ({ name, clipName, instrument, bars, notes }) => {
            const res = await addMidiTrackFromControls({ name, clipName, instrument, bars, notes, open: false, silent: true });
            return !!res;
          },
          showToast
        });
      }
      if (window.EPStudioTurntable) {
        turntableController = window.EPStudioTurntable.init({
          getAudioContext: () => audio.ctx,
          getMasterInput: () => (audio.graph && audio.graph.master ? audio.graph.master.input : null),
          getProject: () => project,
          getBuffers: () => buffers,
          getSelectedClip: () => getSelectedClip(),
          getBpm: () => project.bpm,
          playProjectSynced: () => { if (!audio.transport.playing) play({ startPos: currentPosition() }); },
          stopProjectSynced: () => { if (audio.transport.playing) stopTransportAt(currentPosition()); },
          isProjectPlaying: () => !!audio.transport.playing,
          getPlayhead: () => currentPosition(),
          addRecordedClipToTrack: (buffer, name, startPos) => {
            structuralChange('Record scratch clip', () => {
              let track = project.tracks.find((t) => t.name === 'Turntable Scratch');
              if (!track) {
                track = makeTrack('Turntable Scratch', nextColorIndex());
                project.tracks.push(track);
                project.modules.tracks[track.id] = true;
              }
              const rec = createBufferRecord(buffer, name, undefined, { origin: 'turntable', bpm: project.bpm, bpmSource: 'project', bpmStatus: 'ready' });
              const clip = createClip(rec, { name, start: Math.max(0, startPos || 0), duration: buffer.duration });
              track.clips.push(clip);
              ui.selectedTrackId = track.id;
              ui.selectedClipId = clip.id;
              if (ui.selectedClipIds) { ui.selectedClipIds.clear(); ui.selectedClipIds.add(clip.id); }
            }, { rebuild: true });
          },
          showToast
        });
      }
      await loadModuleRegistry();
      let restored = false;
      try {
        restored = await restoreSavedSession();
      } catch (error) {
        console.warn('[Studio] could not restore the saved session', error);
        restored = false;
      }
      if (!restored) {
        setLoading('Building the demo session…');
        try {
          const demo = await buildDemoSession();
          await replaceSessionData(demo.project, demo.buffers, { save: true });
        } catch (error) {
          console.error('[Studio] could not build the demo', error);
          await replaceSessionData(blankProject(), [], { save: false });
          setSaveStatus('Autosave unavailable — use Save', 'error');
        }
      } else {
        setSaveStatus('Saved locally');
      }
      bootComplete = true;
      hideLoading();
      updateTransportUI();
      updateHistoryButtons();
      updateFullscreenUI();
      window.requestAnimationFrame(tick);
      window.EPStudio = {
        version: '2.1.0',
        getProject: () => snapshotProject(),
        renderMixForQa: (start, end, tail, opts) => renderMix(start, end, tail, opts),
        getTurntableState: () => (turntableController ? turntableController.getState() : null),
        getChopperState: () => (chopperController ? chopperController.getState() : null),
        getChordsState: () => (chordsController ? chordsController.getState() : null),
        getMasterScopeState: () => ({ mode: masterScopeMode, hasRef: !!refBuffer, refLufs, refAbActive }),
        stretchClipForQa: (ratio, semi, clipId) => stretchSelectedClip(ratio, semi, clipId),
        pitchSnapClipForQa: (opts) => applyVocalPitchSnap(opts),
        bounceTrackForQa: (trackId, clipId) => bounceTrackInPlace(trackId, clipId),
        loadReferenceBufferForQa: (rate, secs) => {
          const buf = audio.ctx.createBuffer(2, Math.floor((rate || 48000) * (secs || 2)), rate || 48000);
          for (let ch = 0; ch < 2; ch += 1) {
            const d = buf.getChannelData(ch);
            for (let i = 0; i < d.length; i += 1) d[i] = Math.sin(2 * Math.PI * 220 * i / buf.sampleRate) * 0.25;
          }
          return loadReferenceBuffer(buf, 'QA Ref Sine');
        },
        toggleRefAbForQa: (force) => toggleReferenceAB(force),
        getDiagnostics: () => ({
          bootComplete,
          studioMode: STUDIO_MODE,
          mixerOpen,
          turntableReady: !!turntableController,
          chopperReady: !!chopperController,
          chordsReady: !!chordsController,
          crossfades: project.tracks.reduce((sum, t) => sum + computeTrackOverlaps(t).overlaps.length, 0),
          masterWarmth: project.master.warmth || 0,
          delayPingPong: !!project.master.delayPingPong,
          contextState: audio.ctx ? audio.ctx.state : 'missing',
          sampleRate: audio.ctx ? audio.ctx.sampleRate : 0,
          currentTime: audio.ctx ? audio.ctx.currentTime : 0,
          playing: audio.transport.playing,
          recording: !!recording,
          playhead: currentPosition(),
          projectEnd: projectEnd(),
          timelineDuration: timelineDuration(),
          trackCount: project.tracks.length,
          clipCount: project.tracks.reduce((sum, track) => sum + track.clips.length, 0),
          groupCount: (project.groups || []).length,
          sectionCount: (project.sections || []).length,
          automationPoints: project.tracks.reduce((sum, track) => sum + AUTOMATION_TRACK_TARGETS.reduce((n, target) => n + ((track.automation && track.automation[target]) || []).length, 0), 0) + ((project.master && project.master.automation && project.master.automation.volume) || []).length,
          bufferCount: buffers.size,
          selectedTrackId: ui.selectedTrackId,
          selectedClipId: ui.selectedClipId,
          armedTrackId: ui.armedTrackId,
          clipboard: !!clipClipboard,
          fullscreen: !!document.fullscreenElement,
          mp3EncoderReady: !!window.lamejs,
          sessionSavedAt: localSessionSavedAt,
          syncChannel: !!sessionSyncChannel,
          remoteSyncPending: remoteSyncPendingAt > localSessionSavedAt,
          panel: ui.panel,
          libraryLoops: LOOP_LIBRARY.length,
          loopPreview: loopPreview ? loopPreview.loopId : null,
          bpmTolerance: project.bpmTolerance,
          zoom: ui.zoom,
          bpmBackfillRunning,
          analyzedBuffers: [...buffers.values()].filter((rec) => Number.isFinite(rec.bpm)).length,
          metadataScans: [...buffers.values()].filter((rec) => !!rec.scanCtx).length,
          supportReminder: 'every-export',
          modules: {
            loaded: moduleRegistry.loaded,
            available: moduleRegistry.order.length,
            enabled: Object.values(project.modules.items || {}).filter((item) => item && item.enabled).length,
            wholeProject: !!project.modules.enabled,
            activeInstances: audio.graph && Array.isArray(audio.graph.moduleInstances) ? audio.graph.moduleInstances.length : 0,
            tracks: project.tracks.map((track) => ({ id: track.id, name: track.name, on: isTrackModulesOn(track.id) })),
            errors: moduleRegistry.errors.slice(0, 3)
          },
          trackBpms: project.tracks.map((track) => {
            const info = getTrackBpmInfo(track);
            return { id: track.id, name: track.name, state: info.state, bpm: info.bpmText, delta: info.deltaText || '' };
          }),
          history: { undo: history.undo.length, redo: history.redo.length },
          savedBuffers: savedBufferIds.size
        })
      };
      window.EPStudio.agent = buildAgentApi();
      try {
        if (new URLSearchParams(window.location.search).get('ai') === '1') window.setTimeout(openAiPortal, 60);
      } catch (error) { /* URL parsing is optional */ }
      if (remoteSyncPendingAt > localSessionSavedAt) maybeSyncFromRemote();
      window.setTimeout(() => { getBpmDetector(); getMetaScanner(); }, 900);
      window.setTimeout(() => { backfillBufferBpms(); }, 1300);
    } catch (error) {
      console.error('[Studio] boot failed', error);
      const failure = String((error && error.message) || '');
      const message = /Web Audio API/.test(failure)
        ? 'This browser does not support the Web Audio API. Try a current Chrome, Edge, or Firefox.'
        : 'The studio could not start. Reload the page or try a current browser.';
      if (el.appLoading) {
        el.appLoading.hidden = false;
        const label = el.appLoading.querySelector('span:last-child');
        if (label) label.textContent = message;
      }
      showToast(message, 'error', 7000);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
