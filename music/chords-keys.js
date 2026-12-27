/* Excavationpro Studio — Chord Progression Builder & Live QWERTY Synth Keyboard
   Generates diatonic chords, 7ths/9ths, arpeggios/strums, presets, and live MIDI capture. */
(function () {
  'use strict';

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const SCALES = {
    major: { label: 'Major', intervals: [0, 2, 4, 5, 7, 9, 11], numerals: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'] },
    minor: { label: 'Minor', intervals: [0, 2, 3, 5, 7, 8, 10], numerals: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'] },
    dorian: { label: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10], numerals: ['i', 'ii', 'III', 'IV', 'v', 'vi°', 'VII'] },
    harmonic: { label: 'Harmonic Minor', intervals: [0, 2, 3, 5, 7, 8, 11], numerals: ['i', 'ii°', 'III+', 'iv', 'V', 'VI', 'vii°'] },
    phrygian: { label: 'Phrygian', intervals: [0, 1, 3, 5, 7, 8, 10], numerals: ['i', 'II', 'III', 'iv', 'v°', 'VI', 'vii'] }
  };
  const PRESETS = [
    { id: 'pop', name: 'Pop I–V–vi–IV', scale: 'major', degrees: [0, 4, 5, 3] },
    { id: 'trap', name: 'Dark Trap i–VI–III–VII', scale: 'minor', degrees: [0, 5, 2, 6] },
    { id: 'neosoul', name: 'Neo-Soul ii–V–I–vi', scale: 'major', degrees: [1, 4, 0, 5] },
    { id: 'lofi', name: 'Lo-Fi IV–iii–ii–I', scale: 'major', degrees: [3, 2, 1, 0] },
    { id: 'cinema', name: 'Cinematic i–iv–VI–V', scale: 'harmonic', degrees: [0, 3, 5, 4] }
  ];
  const KEYBOARD_MAP = [
    { key: 'a', offset: 0, black: false },
    { key: 'w', offset: 1, black: true },
    { key: 's', offset: 2, black: false },
    { key: 'e', offset: 3, black: true },
    { key: 'd', offset: 4, black: false },
    { key: 'f', offset: 5, black: false },
    { key: 't', offset: 6, black: true },
    { key: 'g', offset: 7, black: false },
    { key: 'y', offset: 8, black: true },
    { key: 'h', offset: 9, black: false },
    { key: 'u', offset: 10, black: true },
    { key: 'j', offset: 11, black: false },
    { key: 'k', offset: 12, black: false },
    { key: 'o', offset: 13, black: true },
    { key: 'l', offset: 14, black: false },
    { key: 'p', offset: 15, black: true },
    { key: ';', offset: 16, black: false }
  ];

  function buildChordMidis(rootIdx, scaleId, degree, voicing, baseOctave) {
    const scale = SCALES[scaleId] || SCALES.major;
    const intervals = scale.intervals;
    const rootMidi = (baseOctave + 1) * 12 + rootIdx;
    const noteAt = (step) => {
      const oct = Math.floor(step / 7);
      const deg = ((step % 7) + 7) % 7;
      return rootMidi + intervals[deg] + oct * 12;
    };
    const r = noteAt(degree);
    if (voicing === 'power') return [r, r + 7, r + 12];
    const third = noteAt(degree + 2);
    const fifth = noteAt(degree + 4);
    if (voicing === 'triad') return [r, third, fifth];
    const seventh = noteAt(degree + 6);
    if (voicing === '7th') return [r, third, fifth, seventh];
    const ninth = noteAt(degree + 8);
    return [r, third, fifth, seventh, ninth];
  }

  function chordNameFor(midis) {
    if (!midis.length) return '?';
    const root = NOTE_NAMES[midis[0] % 12];
    const diffs = midis.map((m) => (m - midis[0] + 120) % 12);
    if (diffs.includes(3) && diffs.includes(6)) return `${root}°`;
    if (diffs.includes(3)) return diffs.includes(10) ? (midis.length >= 5 ? `${root}m9` : `${root}m7`) : `${root}m`;
    if (diffs.includes(4)) return diffs.includes(11) ? (midis.length >= 5 ? `${root}maj9` : `${root}maj7`) : (diffs.includes(10) ? `${root}7` : root);
    if (diffs.includes(7) && midis.length === 3) return `${root}5`;
    return root;
  }

  window.EPStudioChords = {
    init(api) {
      const dialog = document.getElementById('chordsDialog');
      if (!dialog) return null;

      const el = {
        openBtn: document.getElementById('chordsBtn'),
        keySelect: document.getElementById('chkKey'),
        scaleSelect: document.getElementById('chkScale'),
        voicingSelect: document.getElementById('chkVoicing'),
        patternSelect: document.getElementById('chkPattern'),
        instSelect: document.getElementById('chkInstrument'),
        presetRow: document.getElementById('chkPresets'),
        chordPads: document.getElementById('chkChordPads'),
        progBar: document.getElementById('chkProgression'),
        clearProgBtn: document.getElementById('chkClearProgBtn'),
        addTimelineBtn: document.getElementById('chkAddTimelineBtn'),
        octaveVal: document.getElementById('chkOctaveVal'),
        octDownBtn: document.getElementById('chkOctDownBtn'),
        octUpBtn: document.getElementById('chkOctUpBtn'),
        piano: document.getElementById('chkPiano'),
        recMidiBtn: document.getElementById('chkRecMidiBtn'),
        recStatus: document.getElementById('chkRecStatus')
      };

      const state = {
        rootIdx: 5, // F default for great trap/neo-soul feel
        scaleId: 'minor',
        voicing: '7th',
        pattern: 'whole',
        instrument: 'epiano',
        octave: 4,
        progression: [],
        recording: false,
        recStartAt: 0,
        recNotes: [],
        heldNotes: new Map()
      };

      if (el.keySelect) {
        el.keySelect.innerHTML = NOTE_NAMES.map((n, i) => `<option value="${i}"${i === state.rootIdx ? ' selected' : ''}>${n}</option>`).join('');
      }
      if (el.presetRow) {
        el.presetRow.innerHTML = PRESETS.map((p) => `<button type="button" class="btn compact" data-preset="${p.id}">${p.name}</button>`).join('');
      }

      function renderChordPads() {
        if (!el.chordPads) return;
        const scale = SCALES[state.scaleId] || SCALES.major;
        el.chordPads.innerHTML = scale.numerals.map((num, deg) => {
          const midis = buildChordMidis(state.rootIdx, state.scaleId, deg, state.voicing, 3);
          const cname = chordNameFor(midis);
          return `<button type="button" class="chk-chord-pad" data-deg="${deg}">
            <span class="chk-num">${num}</span>
            <strong>${cname}</strong>
            <small>${midis.slice(0, 4).map((m) => NOTE_NAMES[m % 12]).join(' ')}</small>
          </button>`;
        }).join('');
      }

      function renderProgression() {
        if (!el.progBar) return;
        if (!state.progression.length) {
          el.progBar.innerHTML = '<span class="chk-empty">Click chord pads above or a preset to build your progression.</span>';
          return;
        }
        el.progBar.innerHTML = state.progression.map((item, idx) =>
          `<button type="button" class="chk-slot" data-slot="${idx}" title="Click to remove">${item.name}<small>Bar ${idx + 1}</small></button>`
        ).join('');
      }

      function renderPiano() {
        if (!el.piano) return;
        if (el.octaveVal) el.octaveVal.textContent = `C${state.octave}`;
        el.piano.innerHTML = KEYBOARD_MAP.map((k) => {
          const midi = (state.octave + 1) * 12 + k.offset;
          const label = `${NOTE_NAMES[midi % 12]}${k.offset === 0 || k.offset === 12 ? Math.floor(midi / 12) - 1 : ''}`;
          return `<button type="button" class="chk-key${k.black ? ' black' : ''}" data-midi="${midi}" data-key="${k.key}">
            <span>${label}</span><small>${k.key.toUpperCase()}</small>
          </button>`;
        }).join('');
      }

      function auditionChord(midis, dur = 1.2) {
        api.previewChord(state.instrument, midis, dur);
      }

      function buildProgressionNotes() {
        const beat = 60 / Math.max(40, Math.min(240, api.getBpm() || 96));
        const barSec = beat * 4;
        const notes = [];
        state.progression.forEach((slot, bi) => {
          const barStart = bi * barSec;
          const midis = slot.midis;
          if (state.pattern === 'whole') {
            midis.forEach((midi) => notes.push({ midi, start: barStart, duration: barSec * 0.94, velocity: 96 }));
          } else if (state.pattern === 'stabs') {
            [0, 1.5, 3].forEach((b) => {
              midis.forEach((midi) => notes.push({ midi, start: barStart + b * beat, duration: beat * 0.48, velocity: b === 0 ? 108 : 90 }));
            });
          } else if (state.pattern === 'strum') {
            midis.forEach((midi, ni) => notes.push({ midi, start: barStart + ni * 0.045, duration: Math.max(0.2, barSec * 0.9 - ni * 0.045), velocity: 92 + ni * 4 }));
          } else {
            const ordered = state.pattern === 'arpDown' ? [...midis].reverse() : midis;
            const steps = 8;
            for (let s = 0; s < steps; s += 1) {
              const midi = ordered[s % ordered.length];
              notes.push({ midi, start: barStart + s * (beat * 0.5), duration: beat * 0.42, velocity: s % 2 === 0 ? 102 : 84 });
            }
          }
        });
        return { bars: Math.max(1, state.progression.length), notes };
      }

      async function dropProgressionToTimeline() {
        if (!state.progression.length) {
          api.showToast('Add at least one chord first.');
          return;
        }
        const built = buildProgressionNotes();
        const label = `${NOTE_NAMES[state.rootIdx]} ${SCALES[state.scaleId].label} Chords`;
        const ok = await api.createMidiProgression({
          name: label,
          clipName: `${built.bars}-bar ${state.pattern}`,
          instrument: state.instrument,
          bars: built.bars,
          notes: built.notes
        });
        if (ok) api.showToast(`Added “${label}” (${built.notes.length} notes) to timeline!`, 'ok', 2600);
      }

      function playKeyDown(midi) {
        if (state.heldNotes.has(midi)) return;
        api.previewChord(state.instrument, [midi], 0.85);
        state.heldNotes.set(midi, performance.now());
        const keyEl = el.piano ? el.piano.querySelector(`[data-midi="${midi}"]`) : null;
        if (keyEl) keyEl.classList.add('active');
        if (state.recording) {
          if (el.recStatus) el.recStatus.textContent = `Recording… ${state.recNotes.length + state.heldNotes.size} notes`;
        }
      }

      function playKeyUp(midi) {
        const downAt = state.heldNotes.get(midi);
        if (downAt == null) return;
        state.heldNotes.delete(midi);
        const keyEl = el.piano ? el.piano.querySelector(`[data-midi="${midi}"]`) : null;
        if (keyEl) keyEl.classList.remove('active');
        if (state.recording) {
          const start = Math.max(0, (downAt - state.recStartAt) / 1000);
          const duration = Math.max(0.08, (performance.now() - downAt) / 1000);
          state.recNotes.push({ midi, start, duration, velocity: 100 });
        }
      }

      async function stopMidiRecording() {
        state.recording = false;
        if (el.recMidiBtn) { el.recMidiBtn.classList.remove('active'); el.recMidiBtn.textContent = 'Rec MIDI Live'; }
        if (api.isProjectPlaying()) api.stopProjectSynced();
        if (!state.recNotes.length) {
          if (el.recStatus) el.recStatus.textContent = 'No notes played.';
          return;
        }
        const barSec = (60 / Math.max(40, Math.min(240, api.getBpm() || 96))) * 4;
        const end = Math.max(...state.recNotes.map((n) => n.start + n.duration));
        const bars = Math.max(1, Math.min(32, Math.ceil(end / barSec)));
        await api.createMidiProgression({
          name: `Live ${state.instrument}`,
          clipName: `${bars}-bar live take`,
          instrument: state.instrument,
          bars,
          notes: state.recNotes
        });
        if (el.recStatus) el.recStatus.textContent = `Saved ${state.recNotes.length} notes (${bars} bars) to timeline!`;
        state.recNotes = [];
      }

      // Wire events.
      if (el.keySelect) el.keySelect.addEventListener('change', () => { state.rootIdx = Number(el.keySelect.value); renderChordPads(); });
      if (el.scaleSelect) el.scaleSelect.addEventListener('change', () => { state.scaleId = el.scaleSelect.value; renderChordPads(); });
      if (el.voicingSelect) el.voicingSelect.addEventListener('change', () => { state.voicing = el.voicingSelect.value; renderChordPads(); });
      if (el.patternSelect) el.patternSelect.addEventListener('change', () => { state.pattern = el.patternSelect.value; });
      if (el.instSelect) el.instSelect.addEventListener('change', () => { state.instrument = el.instSelect.value; });

      if (el.presetRow) {
        el.presetRow.addEventListener('click', (ev) => {
          const btn = ev.target.closest('button[data-preset]');
          if (!btn) return;
          const preset = PRESETS.find((p) => p.id === btn.dataset.preset);
          if (!preset) return;
          state.scaleId = preset.scale;
          if (el.scaleSelect) el.scaleSelect.value = preset.scale;
          state.progression = preset.degrees.map((deg) => {
            const midis = buildChordMidis(state.rootIdx, state.scaleId, deg, state.voicing, 3);
            return { deg, midis, name: chordNameFor(midis) };
          });
          renderChordPads();
          renderProgression();
          if (state.progression[0]) auditionChord(state.progression[0].midis, 1.0);
        });
      }

      if (el.chordPads) {
        el.chordPads.addEventListener('click', (ev) => {
          const btn = ev.target.closest('button[data-deg]');
          if (!btn) return;
          const deg = Number(btn.dataset.deg);
          const midis = buildChordMidis(state.rootIdx, state.scaleId, deg, state.voicing, 3);
          auditionChord(midis, 1.1);
          if (state.progression.length < 16) {
            state.progression.push({ deg, midis, name: chordNameFor(midis) });
            renderProgression();
          }
        });
      }
      if (el.progBar) {
        el.progBar.addEventListener('click', (ev) => {
          const btn = ev.target.closest('button[data-slot]');
          if (!btn) return;
          state.progression.splice(Number(btn.dataset.slot), 1);
          renderProgression();
        });
      }
      if (el.clearProgBtn) el.clearProgBtn.addEventListener('click', () => { state.progression = []; renderProgression(); });
      if (el.addTimelineBtn) el.addTimelineBtn.addEventListener('click', dropProgressionToTimeline);

      if (el.octDownBtn) el.octDownBtn.addEventListener('click', () => { state.octave = Math.max(2, state.octave - 1); renderPiano(); });
      if (el.octUpBtn) el.octUpBtn.addEventListener('click', () => { state.octave = Math.min(6, state.octave + 1); renderPiano(); });
      if (el.piano) {
        el.piano.addEventListener('pointerdown', (ev) => {
          const k = ev.target.closest('button[data-midi]');
          if (k) { ev.preventDefault(); playKeyDown(Number(k.dataset.midi)); }
        });
        window.addEventListener('pointerup', () => {
          for (const m of [...state.heldNotes.keys()]) playKeyUp(m);
        });
      }

      if (el.recMidiBtn) {
        el.recMidiBtn.addEventListener('click', () => {
          if (state.recording) { stopMidiRecording(); return; }
          state.recNotes = [];
          state.recStartAt = performance.now();
          state.recording = true;
          el.recMidiBtn.classList.add('active');
          el.recMidiBtn.textContent = 'Stop Rec';
          if (el.recStatus) el.recStatus.textContent = 'Play keys (A–K) or click piano…';
          if (!api.isProjectPlaying()) api.playProjectSynced();
        });
      }

      dialog.addEventListener('keydown', (ev) => {
        const tag = ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'select' || ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
        const k = String(ev.key || '').toLowerCase();
        if (k === 'z') { state.octave = Math.max(2, state.octave - 1); renderPiano(); return; }
        if (k === 'x') { state.octave = Math.min(6, state.octave + 1); renderPiano(); return; }
        const entry = KEYBOARD_MAP.find((e) => e.key === k);
        if (entry) {
          ev.preventDefault();
          playKeyDown((state.octave + 1) * 12 + entry.offset);
        }
      });
      dialog.addEventListener('keyup', (ev) => {
        const entry = KEYBOARD_MAP.find((e) => e.key === String(ev.key || '').toLowerCase());
        if (entry) playKeyUp((state.octave + 1) * 12 + entry.offset);
      });

      function open() {
        renderChordPads();
        renderProgression();
        renderPiano();
        if (!dialog.open) dialog.showModal();
      }
      if (el.openBtn) el.openBtn.addEventListener('click', open);

      return {
        open,
        playKeyDown,
        playKeyUp,
        loadPresetAndAdd: async (presetId) => {
          const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
          state.scaleId = preset.scale;
          if (el.scaleSelect) el.scaleSelect.value = preset.scale;
          state.progression = preset.degrees.map((deg) => {
            const midis = buildChordMidis(state.rootIdx, state.scaleId, deg, state.voicing, 3);
            return { deg, midis, name: chordNameFor(midis) };
          });
          renderChordPads();
          renderProgression();
          await dropProgressionToTimeline();
        },
        getState: () => ({
          open: dialog.open,
          key: NOTE_NAMES[state.rootIdx],
          scale: state.scaleId,
          voicing: state.voicing,
          progressionLength: state.progression.length,
          octave: state.octave,
          recording: state.recording
        })
      };
    }
  };
})();
