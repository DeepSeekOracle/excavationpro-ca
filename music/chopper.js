/* Excavationpro Studio — 16-Pad MPC Sample Chopper & Beat Slicer
   Transient onset detection, even grid slicing, draggable slice markers, choke groups,
   per-pad pitch/reverse/LPF, QWERTY + Web MIDI triggering, and offline-rendered timeline capture. */
(function () {
  'use strict';

  const PAD_KEYS = ['1', '2', '3', '4', 'q', 'w', 'e', 'r', 'a', 's', 'd', 'f', 'z', 'x', 'c', 'v'];
  const PAD_COUNT = 16;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function makeEvenSlices(duration, count) {
    const n = clamp(count, 2, PAD_COUNT);
    const out = [];
    for (let i = 0; i < PAD_COUNT; i += 1) {
      const idx = i % n;
      const start = (idx / n) * duration;
      const end = ((idx + 1) / n) * duration;
      out.push({ start, end });
    }
    return out;
  }

  function detectTransients(buffer, sensitivity) {
    const sr = buffer.sampleRate;
    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
    const hop = Math.max(128, Math.floor(sr * 0.01));
    const bins = Math.floor(buffer.length / hop);
    const rms = new Float32Array(bins);
    for (let b = 0; b < bins; b += 1) {
      const a = b * hop;
      const e = Math.min(buffer.length, a + hop);
      let s = 0;
      for (let i = a; i < e; i += 1) {
        const v = (ch0[i] + ch1[i]) * 0.5;
        s += v * v;
      }
      rms[b] = Math.sqrt(s / Math.max(1, e - a));
    }
    const flux = new Float32Array(bins);
    let maxFlux = 0;
    for (let b = 1; b < bins; b += 1) {
      const d = Math.max(0, rms[b] - rms[b - 1] * 0.85);
      flux[b] = d;
      if (d > maxFlux) maxFlux = d;
    }
    if (maxFlux < 1e-5) return makeEvenSlices(buffer.duration, 16);
    const thresh = maxFlux * (0.58 - clamp(sensitivity, 0, 1) * 0.44);
    const minGap = Math.max(4, Math.floor(0.08 / (hop / sr)));
    const marks = [0];
    let last = 0;
    for (let b = 2; b < bins - 1; b += 1) {
      if (b - last < minGap) continue;
      if (flux[b] >= thresh && flux[b] >= flux[b - 1] && flux[b] >= flux[b + 1]) {
        marks.push(b * (hop / sr));
        last = b;
        if (marks.length >= PAD_COUNT) break;
      }
    }
    const slices = [];
    for (let i = 0; i < PAD_COUNT; i += 1) {
      if (i < marks.length) {
        const start = marks[i];
        const end = i + 1 < marks.length ? marks[i + 1] : buffer.duration;
        slices.push({ start, end: Math.max(start + 0.03, end) });
      } else {
        const fallback = makeEvenSlices(buffer.duration, Math.max(4, marks.length));
        slices.push(fallback[i]);
      }
    }
    return slices;
  }

  async function synthChopLoop(id, sampleRate, bpm) {
    const rate = sampleRate || 48000;
    const beat = 60 / clamp(bpm || 96, 50, 200);
    const dur = beat * 8;
    const off = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * rate)), rate);
    const nBuf = off.createBuffer(1, Math.ceil(rate * 0.2), rate);
    const nd = nBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i += 1) nd[i] = Math.random() * 2 - 1;

    if (id === 'soul') {
      const chords = [
        [220, 261.63, 329.63, 392.0],
        [196, 246.94, 293.66, 369.99],
        [174.61, 220, 261.63, 329.63],
        [164.81, 196, 246.94, 329.63]
      ];
      chords.forEach((notes, ci) => {
        const t0 = ci * beat * 2;
        notes.forEach((f, ni) => {
          const o = off.createOscillator();
          o.type = ni === 0 ? 'triangle' : 'sawtooth';
          o.frequency.value = f;
          const lp = off.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(1600, t0);
          lp.frequency.exponentialRampToValueAtTime(420, t0 + beat * 1.9);
          const g = off.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(ni === 0 ? 0.26 : 0.12, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + beat * 1.95);
          o.connect(lp); lp.connect(g); g.connect(off.destination);
          o.start(t0); o.stop(t0 + beat * 2);
        });
      });
    } else {
      // Dusty boom-bap breakbeat loop for slicing.
      const step = beat / 4;
      for (let bar = 0; bar < 2; bar += 1) {
        const b0 = bar * beat * 4;
        [0, 3, 6, 10, 14].forEach((s) => {
          const t = b0 + s * step;
          if (s === 14 && bar === 0) return;
          const o = off.createOscillator();
          o.frequency.setValueAtTime(150, t);
          o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
          const g = off.createGain();
          g.gain.setValueAtTime(0.9, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
          o.connect(g); g.connect(off.destination);
          o.start(t); o.stop(t + 0.2);
        });
        [4, 12].forEach((s) => {
          const t = b0 + s * step;
          const src = off.createBufferSource(); src.buffer = nBuf;
          const bp = off.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1750; bp.Q.value = 0.8;
          const g = off.createGain(); g.gain.setValueAtTime(0.68, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
          src.connect(bp); bp.connect(g); g.connect(off.destination); src.start(t);
        });
        for (let s = 0; s < 16; s += 2) {
          const t = b0 + s * step;
          const src = off.createBufferSource(); src.buffer = nBuf;
          const hp = off.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7600;
          const g = off.createGain(); g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
          src.connect(hp); hp.connect(g); g.connect(off.destination); src.start(t);
        }
      }
    }
    return off.startRendering();
  }

  window.EPStudioChopper = {
    init(api) {
      const dialog = document.getElementById('chopperDialog');
      if (!dialog) return null;

      const el = {
        openBtn: document.getElementById('chopperBtn'),
        wave: document.getElementById('chopWave'),
        padGrid: document.getElementById('chopPadGrid'),
        sourceName: document.getElementById('chopSourceName'),
        clipSelect: document.getElementById('chopClipSelect'),
        loadClipBtn: document.getElementById('chopLoadClipBtn'),
        loadFileBtn: document.getElementById('chopLoadFileBtn'),
        fileInput: document.getElementById('chopFileInput'),
        soulBtn: document.getElementById('chopSoulBtn'),
        breakBtn: document.getElementById('chopBreakBtn'),
        sensitivity: document.getElementById('chopSensitivity'),
        autoBtn: document.getElementById('chopAutoBtn'),
        even4Btn: document.getElementById('chopEven4Btn'),
        even8Btn: document.getElementById('chopEven8Btn'),
        even16Btn: document.getElementById('chopEven16Btn'),
        padTitle: document.getElementById('chopPadTitle'),
        padChoke: document.getElementById('chopPadChoke'),
        padPitch: document.getElementById('chopPadPitch'),
        padPitchVal: document.getElementById('chopPadPitchVal'),
        padReverse: document.getElementById('chopPadReverse'),
        padFilter: document.getElementById('chopPadFilter'),
        padFilterVal: document.getElementById('chopPadFilterVal'),
        quantize: document.getElementById('chopQuantize'),
        syncCheck: document.getElementById('chopSyncCheck'),
        recBtn: document.getElementById('chopRecBtn'),
        recStatus: document.getElementById('chopRecStatus')
      };

      const pads = Array.from({ length: PAD_COUNT }, (_, i) => ({
        index: i,
        key: PAD_KEYS[i].toUpperCase(),
        start: 0,
        end: 0.25,
        choke: 1,
        pitch: 0,
        reverse: false,
        cutoff: 18000
      }));

      const state = {
        buffer: null,
        revBuffer: null,
        peaks: null,
        sourceName: 'None',
        selectedPad: 0,
        activeVoices: new Map(),
        recording: false,
        recEvents: [],
        recStartAt: 0,
        recTimelinePos: 0,
        dragSliceIdx: -1
      };

      function buildRevBuffer(src) {
        const ctx = api.getAudioContext();
        if (!ctx || !src) return null;
        const rev = ctx.createBuffer(src.numberOfChannels, src.length, src.sampleRate);
        for (let ch = 0; ch < src.numberOfChannels; ch += 1) {
          const from = src.getChannelData(ch);
          const to = rev.getChannelData(ch);
          const last = from.length - 1;
          for (let i = 0; i <= last; i += 1) to[i] = from[last - i];
        }
        return rev;
      }

      function computePeaks(buf) {
        const n = 420;
        const min = new Float32Array(n);
        const max = new Float32Array(n);
        const l = buf.getChannelData(0);
        const step = Math.max(1, buf.length / n);
        for (let i = 0; i < n; i += 1) {
          const a = Math.floor(i * step);
          const b = Math.min(buf.length, Math.ceil((i + 1) * step));
          let lo = 0, hi = 0;
          for (let j = a; j < b; j += 1) {
            if (l[j] < lo) lo = l[j];
            if (l[j] > hi) hi = l[j];
          }
          min[i] = lo; max[i] = hi;
        }
        return { min, max };
      }

      function applySlices(slices) {
        for (let i = 0; i < PAD_COUNT; i += 1) {
          if (slices[i]) {
            pads[i].start = slices[i].start;
            pads[i].end = slices[i].end;
          }
        }
        drawWave();
        renderPadGrid();
      }

      function loadBuffer(buf, name) {
        state.buffer = buf;
        state.revBuffer = buildRevBuffer(buf);
        state.peaks = computePeaks(buf);
        state.sourceName = name;
        if (el.sourceName) el.sourceName.textContent = `${name} · ${buf.duration.toFixed(2)}s`;
        applySlices(detectTransients(buf, parseFloat(el.sensitivity ? el.sensitivity.value : '0.55')));
        selectPad(0);
      }

      function drawWave() {
        const canvas = el.wave;
        if (!canvas) return;
        const w = Math.max(300, Math.round(canvas.getBoundingClientRect().width || 620));
        const h = 110;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr;
          canvas.height = h * dpr;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#070b11';
        ctx.fillRect(0, 0, w, h);
        if (!state.buffer || !state.peaks) return;

        const dur = Math.max(0.001, state.buffer.duration);
        const sel = pads[state.selectedPad];
        if (sel) {
          const sx = (sel.start / dur) * w;
          const ex = (sel.end / dur) * w;
          ctx.fillStyle = 'rgba(228,174,97,0.16)';
          ctx.fillRect(sx, 0, Math.max(2, ex - sx), h);
        }

        const n = state.peaks.min.length;
        ctx.fillStyle = 'rgba(97,213,206,0.72)';
        for (let x = 0; x < w; x += 1) {
          const idx = Math.floor((x / w) * n);
          const lo = state.peaks.min[idx];
          const hi = state.peaks.max[idx];
          ctx.fillRect(x, h / 2 - hi * (h * 0.42), 1, Math.max(1, (hi - lo) * (h * 0.42)));
        }

        pads.forEach((p, i) => {
          const x = (p.start / dur) * w;
          const isSel = i === state.selectedPad;
          ctx.fillStyle = isSel ? '#ffefd4' : 'rgba(228,174,97,0.75)';
          ctx.fillRect(x, 0, isSel ? 2 : 1, h);
          ctx.fillStyle = isSel ? '#61d5ce' : 'rgba(228,174,97,0.9)';
          ctx.fillRect(x, 0, 15, 13);
          ctx.fillStyle = '#081018';
          ctx.font = '700 8px ui-monospace, monospace';
          ctx.fillText(String(i + 1), x + 2, 10);
        });
      }

      function renderPadGrid() {
        if (!el.padGrid) return;
        el.padGrid.innerHTML = pads.map((p, i) => {
          const cls = `mpc-pad${i === state.selectedPad ? ' selected' : ''}${p.reverse ? ' rev' : ''}`;
          return `<button type="button" class="${cls}" data-pad="${i}">
            <span class="mpc-pad-num">${i + 1}</span>
            <span class="mpc-pad-key">${p.key}</span>
            <span class="mpc-pad-meta">${p.start.toFixed(2)}s${p.choke ? ` · C${p.choke}` : ''}</span>
          </button>`;
        }).join('');
      }

      function selectPad(idx) {
        state.selectedPad = clamp(idx, 0, PAD_COUNT - 1);
        const p = pads[state.selectedPad];
        if (el.padTitle) el.padTitle.textContent = `Pad ${p.index + 1} (${p.key})`;
        if (el.padChoke) el.padChoke.value = String(p.choke);
        if (el.padPitch) el.padPitch.value = String(p.pitch);
        if (el.padPitchVal) el.padPitchVal.textContent = `${p.pitch >= 0 ? '+' : ''}${p.pitch} st`;
        if (el.padReverse) {
          el.padReverse.classList.toggle('on', p.reverse);
          el.padReverse.setAttribute('aria-pressed', String(p.reverse));
        }
        if (el.padFilter) el.padFilter.value = String(p.cutoff);
        if (el.padFilterVal) el.padFilterVal.textContent = p.cutoff >= 1000 ? `${(p.cutoff / 1000).toFixed(1)} kHz` : `${Math.round(p.cutoff)} Hz`;
        renderPadGrid();
        drawWave();
      }

      function triggerPad(idx) {
        const ctx = api.getAudioContext();
        if (!ctx || !state.buffer) return;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const p = pads[idx];
        if (!p) return;
        selectPad(idx);

        // Choke existing voice in same choke group.
        if (p.choke > 0 && state.activeVoices.has(p.choke)) {
          const prev = state.activeVoices.get(p.choke);
          try {
            const now = ctx.currentTime;
            prev.gain.gain.cancelScheduledValues(now);
            prev.gain.gain.setTargetAtTime(0.0001, now, 0.003);
            prev.src.stop(now + 0.02);
          } catch (e) { /* already stopped */ }
          state.activeVoices.delete(p.choke);
        }

        const buf = p.reverse && state.revBuffer ? state.revBuffer : state.buffer;
        const dur = Math.max(0.03, p.end - p.start);
        const offset = p.reverse ? Math.max(0, buf.duration - p.end) : clamp(p.start, 0, Math.max(0, buf.duration - 0.02));
        const rate = Math.pow(2, p.pitch / 12);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = clamp(p.cutoff, 180, 20000);
        const g = ctx.createGain();
        const now = ctx.currentTime;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.95, now + 0.004);
        const dest = api.getMasterInput() || ctx.destination;
        src.connect(lpf); lpf.connect(g); g.connect(dest);
        src.start(now, offset, Math.min(dur, buf.duration - offset));
        if (p.choke > 0) state.activeVoices.set(p.choke, { src, gain: g });

        const btn = el.padGrid ? el.padGrid.querySelector(`[data-pad="${idx}"]`) : null;
        if (btn) {
          btn.classList.add('hit');
          window.setTimeout(() => btn.classList.remove('hit'), 110);
        }

        if (state.recording) {
          let t = (performance.now() - state.recStartAt) / 1000;
          const q = el.quantize ? el.quantize.value : 'off';
          if (q !== 'off') {
            const barSec = (60 / clamp(api.getBpm() || 96, 40, 240)) * 4;
            const grid = q === '1/16' ? barSec / 16 : barSec / 8;
            t = Math.max(0, Math.round(t / grid) * grid);
          }
          state.recEvents.push({
            t,
            start: p.start,
            end: p.end,
            choke: p.choke,
            pitch: p.pitch,
            reverse: p.reverse,
            cutoff: p.cutoff
          });
          if (el.recStatus) el.recStatus.textContent = `Recording… ${state.recEvents.length} hit${state.recEvents.length === 1 ? '' : 's'} captured`;
        }
      }

      async function renderAndSavePerformance() {
        const events = state.recEvents.slice().sort((a, b) => a.t - b.t);
        state.recEvents = [];
        if (!events.length || !state.buffer) {
          if (el.recStatus) el.recStatus.textContent = 'No pad hits captured.';
          return;
        }
        const ctx = api.getAudioContext();
        const maxEnd = Math.max(...events.map((ev) => ev.t + (ev.end - ev.start) / Math.pow(2, ev.pitch / 12) + 0.15));
        const off = new OfflineAudioContext(2, Math.max(1, Math.ceil(maxEnd * ctx.sampleRate)), ctx.sampleRate);
        const revBuf = state.revBuffer || buildRevBuffer(state.buffer);
        const chokeEnd = new Map();
        for (let i = 0; i < events.length; i += 1) {
          const ev = events[i];
          const srcBuf = ev.reverse && revBuf ? revBuf : state.buffer;
          const rate = Math.pow(2, ev.pitch / 12);
          const rawDur = Math.max(0.03, ev.end - ev.start);
          let playDur = rawDur / rate;
          if (ev.choke > 0) {
            const nextSame = events.find((n, ni) => ni > i && n.choke === ev.choke);
            if (nextSame && nextSame.t < ev.t + playDur) playDur = Math.max(0.015, nextSame.t - ev.t);
          }
          const offset = ev.reverse ? Math.max(0, srcBuf.duration - ev.end) : clamp(ev.start, 0, Math.max(0, srcBuf.duration - 0.02));
          const s = off.createBufferSource();
          s.buffer = srcBuf;
          s.playbackRate.value = rate;
          const lpf = off.createBiquadFilter();
          lpf.type = 'lowpass';
          lpf.frequency.value = clamp(ev.cutoff, 180, 20000);
          const g = off.createGain();
          g.gain.setValueAtTime(0.0001, ev.t);
          g.gain.linearRampToValueAtTime(0.95, ev.t + 0.004);
          g.gain.setValueAtTime(0.95, Math.max(ev.t + 0.005, ev.t + playDur - 0.008));
          g.gain.linearRampToValueAtTime(0.0001, ev.t + playDur);
          s.connect(lpf); lpf.connect(g); g.connect(off.destination);
          s.start(ev.t, offset, Math.min(rawDur, srcBuf.duration - offset));
          chokeEnd.set(ev.choke, ev.t + playDur);
        }
        const rendered = await off.startRendering();
        api.addChoppedClipToTrack(rendered, `MPC · ${state.sourceName}`, state.recTimelinePos);
        if (el.recStatus) el.recStatus.textContent = `Saved ${events.length} hits (${rendered.duration.toFixed(2)}s) to MPC Chops!`;
        api.showToast(`MPC performance (${events.length} hits) added to timeline.`, 'ok', 2600);
      }

      function populateClips() {
        if (!el.clipSelect) return;
        const p = api.getProject();
        const opts = ['<option value="">Select a project clip…</option>'];
        for (const t of (p && p.tracks) || []) {
          for (const c of t.clips) {
            if (c.kind === 'midi') continue;
            opts.push(`<option value="${c.id}">${t.name} — ${c.name}</option>`);
          }
        }
        el.clipSelect.innerHTML = opts.join('');
      }

      async function loadBuiltin(id) {
        const ctx = api.getAudioContext();
        const buf = await synthChopLoop(id, ctx ? ctx.sampleRate : 48000, api.getBpm());
        loadBuffer(buf, id === 'soul' ? 'Soul Chop 96 BPM' : 'Dusty Break 96 BPM');
      }

      // Wire draggable slice markers on waveform canvas.
      if (el.wave) {
        el.wave.addEventListener('pointerdown', (ev) => {
          if (!state.buffer) return;
          const r = el.wave.getBoundingClientRect();
          const x = ev.clientX - r.left;
          const dur = state.buffer.duration;
          let best = -1, bestDist = 14;
          pads.forEach((p, i) => {
            const d = Math.abs((p.start / dur) * r.width - x);
            if (d < bestDist) { bestDist = d; best = i; }
          });
          if (best >= 0) {
            state.dragSliceIdx = best;
            selectPad(best);
            ev.preventDefault();
          }
        });
        window.addEventListener('pointermove', (ev) => {
          if (state.dragSliceIdx < 0 || !state.buffer) return;
          const r = el.wave.getBoundingClientRect();
          const t = clamp(((ev.clientX - r.left) / r.width) * state.buffer.duration, 0, state.buffer.duration - 0.03);
          const p = pads[state.dragSliceIdx];
          p.start = t;
          if (p.end < t + 0.04) p.end = Math.min(state.buffer.duration, t + 0.08);
          drawWave();
          renderPadGrid();
        });
        window.addEventListener('pointerup', () => { state.dragSliceIdx = -1; });
      }

      if (el.padGrid) {
        el.padGrid.addEventListener('pointerdown', (ev) => {
          const btn = ev.target.closest('button[data-pad]');
          if (btn) { ev.preventDefault(); triggerPad(Number(btn.dataset.pad)); }
        });
      }
      if (el.soulBtn) el.soulBtn.addEventListener('click', () => loadBuiltin('soul'));
      if (el.breakBtn) el.breakBtn.addEventListener('click', () => loadBuiltin('break'));
      if (el.autoBtn) el.autoBtn.addEventListener('click', () => {
        if (state.buffer) applySlices(detectTransients(state.buffer, parseFloat(el.sensitivity ? el.sensitivity.value : '0.55')));
      });
      if (el.even4Btn) el.even4Btn.addEventListener('click', () => { if (state.buffer) applySlices(makeEvenSlices(state.buffer.duration, 4)); });
      if (el.even8Btn) el.even8Btn.addEventListener('click', () => { if (state.buffer) applySlices(makeEvenSlices(state.buffer.duration, 8)); });
      if (el.even16Btn) el.even16Btn.addEventListener('click', () => { if (state.buffer) applySlices(makeEvenSlices(state.buffer.duration, 16)); });

      if (el.loadClipBtn) {
        el.loadClipBtn.addEventListener('click', () => {
          const id = el.clipSelect ? el.clipSelect.value : '';
          let found = null;
          if (id) {
            for (const t of api.getProject().tracks || []) {
              const c = t.clips.find((x) => x.id === id);
              if (c) { found = c; break; }
            }
          } else {
            const s = api.getSelectedClip();
            if (s && s.clip.kind !== 'midi') found = s.clip;
          }
          if (!found) { api.showToast('Pick an audio clip first.'); return; }
          const rec = api.getBuffers().get(found.bufferId);
          if (rec && rec.buffer) loadBuffer(rec.buffer, found.name);
        });
      }
      if (el.loadFileBtn && el.fileInput) {
        el.loadFileBtn.addEventListener('click', () => el.fileInput.click());
        el.fileInput.addEventListener('change', async () => {
          const f = el.fileInput.files && el.fileInput.files[0];
          if (!f) return;
          try {
            const ctx = api.getAudioContext();
            const buf = await ctx.decodeAudioData(await f.arrayBuffer());
            loadBuffer(buf, f.name.replace(/\.[^.]+$/, ''));
          } catch (e) { api.showToast('Could not decode audio file.', 'error', 3400); }
          el.fileInput.value = '';
        });
      }

      if (el.padChoke) el.padChoke.addEventListener('change', () => { pads[state.selectedPad].choke = Number(el.padChoke.value) || 0; renderPadGrid(); });
      if (el.padPitch) el.padPitch.addEventListener('input', () => {
        const v = Number(el.padPitch.value) || 0;
        pads[state.selectedPad].pitch = v;
        if (el.padPitchVal) el.padPitchVal.textContent = `${v >= 0 ? '+' : ''}${v} st`;
      });
      if (el.padReverse) el.padReverse.addEventListener('click', () => {
        const p = pads[state.selectedPad];
        p.reverse = !p.reverse;
        el.padReverse.classList.toggle('on', p.reverse);
        el.padReverse.setAttribute('aria-pressed', String(p.reverse));
        renderPadGrid();
      });
      if (el.padFilter) el.padFilter.addEventListener('input', () => {
        const v = Number(el.padFilter.value) || 18000;
        pads[state.selectedPad].cutoff = v;
        if (el.padFilterVal) el.padFilterVal.textContent = v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`;
      });

      if (el.recBtn) {
        el.recBtn.addEventListener('click', async () => {
          if (state.recording) {
            state.recording = false;
            el.recBtn.classList.remove('active');
            el.recBtn.textContent = 'Rec Pads';
            if (el.syncCheck && el.syncCheck.checked && api.isProjectPlaying()) api.stopProjectSynced();
            await renderAndSavePerformance();
            return;
          }
          state.recEvents = [];
          state.recStartAt = performance.now();
          state.recTimelinePos = api.getPlayhead ? api.getPlayhead() : 0;
          state.recording = true;
          el.recBtn.classList.add('active');
          el.recBtn.textContent = 'Stop Rec';
          if (el.recStatus) el.recStatus.textContent = 'Hit pads to record…';
          if (el.syncCheck && el.syncCheck.checked && !api.isProjectPlaying()) api.playProjectSynced();
        });
      }

      async function open() {
        populateClips();
        if (!dialog.open) dialog.showModal();
        if (!state.buffer) await loadBuiltin('soul');
        else drawWave();
      }
      if (el.openBtn) el.openBtn.addEventListener('click', open);

      dialog.addEventListener('keydown', (ev) => {
        const tag = ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'select' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const idx = PAD_KEYS.indexOf(String(ev.key || '').toLowerCase());
        if (idx >= 0) {
          ev.preventDefault();
          triggerPad(idx);
        }
      });

      dialog.addEventListener('close', () => {
        if (state.recording) {
          state.recording = false;
          if (el.recBtn) { el.recBtn.classList.remove('active'); el.recBtn.textContent = 'Rec Pads'; }
          renderAndSavePerformance();
        }
      });

      return {
        open,
        triggerPad,
        handleMidiNote: (note) => {
          if (!dialog.open) return false;
          const idx = ((note - 36) % PAD_COUNT + PAD_COUNT) % PAD_COUNT;
          triggerPad(idx);
          return true;
        },
        getState: () => ({
          open: dialog.open,
          sourceName: state.sourceName,
          padCount: PAD_COUNT,
          selectedPad: state.selectedPad,
          recording: state.recording,
          sliceCount: pads.filter((p) => p.end > p.start).length
        })
      };
    }
  };
})();
