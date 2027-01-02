/* Excavationpro Studio v3.0.0 — Live DJ Stage Audio Engine
   Universal any-genre Web Audio DJ engine with Studio unmuted-stem handoff,
   Endless Hugging Face Radio dual-deck crossfade streaming, live Visual FX
   module insert rack (7 original studio-built modules), 4-band isolator crossover,
   BPM detection, XY Glass build/drop countdown, ECHO/ROLL/SWEEP/SING IT FX,
   live pyro/crowd one-shots, auto-vibe analyzer, and live set PCM WAV recording. */

import { VISUAL_FX_CATALOG } from '../modules/_shared/fx-visual-core.js?v=3.8.0';
import { RadioCatalogLoader } from './radio-loader.js?v=3.8.0';

const HANDOFF_DB_NAME = 'epstudio-dj-handoff';
const HANDOFF_DB_VERSION = 1;
const HANDOFF_STORE = 'handoff';
const HANDOFF_CHANNEL = 'excavationpro-dj-stage';

export const DEMO_TRACKS = [
  { id: 'knock', title: '01 KNOCK', subtitle: 'Festival Bass', bpm: 140, vibe: 'edm', bars: 8 },
  { id: 'midnight', title: '02 MIDNIGHT BOUNCE', subtitle: 'Boom-Bap Groove', bpm: 96, vibe: 'hiphop', bars: 8 },
  { id: 'golden', title: '03 GOLDEN HOUR', subtitle: 'Sunset House', bpm: 118, vibe: 'chill', bars: 8 }
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function dbToGain(db) {
  return Math.pow(10, db / 20);
}

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function openHandoffDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(HANDOFF_DB_NAME, HANDOFF_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HANDOFF_STORE)) {
        db.createObjectStore(HANDOFF_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open handoff DB'));
  });
}

async function idbRead(key) {
  const db = await openHandoffDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HANDOFF_STORE, 'readonly');
    const req = tx.objectStore(HANDOFF_STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || new Error('Handoff read failed'));
    tx.oncomplete = () => db.close();
  });
}

async function idbWrite(key, value) {
  const db = await openHandoffDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HANDOFF_STORE, 'readwrite');
    tx.objectStore(HANDOFF_STORE).put(value, key);
    tx.oncomplete = () => { db.close(); resolve(true); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Handoff write failed')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Handoff write aborted')); };
  });
}

function computeTriBandPeaks(buffer, buckets = 320) {
  const low = new Float32Array(buckets);
  const mid = new Float32Array(buckets);
  const high = new Float32Array(buckets);
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const len = ch0.length;
  const step = Math.max(1, len / buckets);
  // Cheap one-pole low/high split to color the CDJ waveform meaningfully.
  let lp = 0;
  let hpPrev = 0;
  for (let i = 0; i < buckets; i += 1) {
    const start = Math.floor(i * step);
    const end = Math.min(len, Math.ceil((i + 1) * step));
    let lSum = 0;
    let mSum = 0;
    let hSum = 0;
    let count = 0;
    const stride = Math.max(1, Math.floor((end - start) / 128));
    for (let j = start; j < end; j += stride) {
      const s = (ch0[j] + ch1[j]) * 0.5;
      lp += (s - lp) * 0.08;
      const hp = s - hpPrev;
      hpPrev = hpPrev * 0.62 + s * 0.38;
      const m = s - lp - hp * 0.5;
      lSum += Math.abs(lp);
      mSum += Math.abs(m);
      hSum += Math.abs(hp);
      count += 1;
    }
    if (count > 0) {
      low[i] = clamp((lSum / count) * 2.8, 0, 1);
      mid[i] = clamp((mSum / count) * 3.0, 0, 1);
      high[i] = clamp((hSum / count) * 2.2, 0, 1);
    }
  }
  return { low, mid, high, buckets };
}

function createNoiseBuffer(ctx, seconds = 2.0, pink = false) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch += 1) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0;
    let seed = (0x9e3779b9 ^ (ch * 0x85ebca6b) ^ (len * 17)) >>> 0;
    for (let i = 0; i < len; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const w = (seed / 4294967296) * 2 - 1;
      if (pink) {
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = clamp((b0 + b1 + b2 + w * 0.08) * 2.4, -1, 1);
      } else {
        d[i] = w;
      }
    }
  }
  return buf;
}

function createStadiumImpulse(ctx, seconds = 2.6, decay = 2.4) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch += 1) {
    const d = buf.getChannelData(ch);
    let seed = (0x517cc1b7 ^ (ch * 0x27d4eb2f)) >>> 0;
    for (let i = 0; i < len; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const r = (seed / 4294967296) * 2 - 1;
      const t = i / len;
      const env = Math.pow(1 - t, decay) * (0.65 + 0.35 * Math.min(1, i / (sr * 0.035)));
      d[i] = r * env;
    }
  }
  return buf;
}

function encodeWav16(audioBuffer) {
  const numCh = Math.min(2, audioBuffer.numberOfChannels);
  const sr = audioBuffer.sampleRate;
  const len = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = len * blockAlign;
  const arrayBuf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuf);
  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const chData = [];
  for (let c = 0; c < numCh; c += 1) chData.push(audioBuffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < len; i += 1) {
    for (let c = 0; c < numCh; c += 1) {
      const s = clamp(chData[c][i], -1, 1);
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuf], { type: 'audio/wav' });
}

// Fast local autocorrelation BPM fallback when bpm-detective rejects short/quiet files.
function estimateBpmFallback(buffer) {
  try {
    const sr = buffer.sampleRate;
    const data = buffer.getChannelData(0);
    const maxSec = Math.min(buffer.duration, 45);
    const hop = Math.max(128, Math.floor(sr * 0.01));
    const frames = Math.floor((maxSec * sr) / hop);
    if (frames < 80) return 120;
    const env = new Float32Array(frames);
    for (let f = 0; f < frames; f += 1) {
      const a = f * hop;
      const b = Math.min(data.length, a + hop);
      let s = 0;
      for (let i = a; i < b; i += 1) s += data[i] * data[i];
      env[f] = Math.sqrt(s / Math.max(1, b - a));
    }
    const flux = new Float32Array(frames);
    for (let f = 1; f < frames; f += 1) flux[f] = Math.max(0, env[f] - env[f - 1]);
    const fps = sr / hop;
    let bestBpm = 120;
    let bestScore = -1;
    for (let bpm = 72; bpm <= 165; bpm += 1) {
      const lag = (fps * 60) / bpm;
      const lagI = Math.round(lag);
      let score = 0;
      for (let i = lagI; i < frames; i += 1) score += flux[i] * flux[i - lagI];
      // Gentle bias toward common music tempos.
      const weight = 1 - Math.abs(bpm - 120) / 360;
      if (score * weight > bestScore) {
        bestScore = score * weight;
        bestBpm = bpm;
      }
    }
    return bestBpm;
  } catch (e) {
    return 120;
  }
}

async function synthDemoTrack(def, sampleRate = 48000) {
  const bpm = def.bpm;
  const beat = 60 / bpm;
  const bars = def.bars || 8;
  const dur = beat * 4 * bars;
  const off = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * sampleRate)), sampleRate);

  const comp = off.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.008;
  comp.release.value = 0.14;
  const master = off.createGain();
  master.gain.value = 0.86;
  comp.connect(master);
  master.connect(off.destination);

  const noise = createNoiseBuffer(off, 1.2, false);

  const trigKick = (t, gain = 0.95, f0 = 152, f1 = 42, len = 0.24) => {
    const o = off.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + 0.085);
    const g = off.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(comp);
    o.start(t);
    o.stop(t + len + 0.02);
    // Punch click.
    const c = off.createOscillator();
    c.type = 'triangle';
    c.frequency.setValueAtTime(620, t);
    c.frequency.exponentialRampToValueAtTime(110, t + 0.025);
    const cg = off.createGain();
    cg.gain.setValueAtTime(gain * 0.28, t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    c.connect(cg);
    cg.connect(comp);
    c.start(t);
    c.stop(t + 0.035);
  };

  const trigSnare = (t, gain = 0.56, sharp = 1900) => {
    const s = off.createBufferSource();
    s.buffer = noise;
    const bp = off.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = sharp;
    bp.Q.value = 0.85;
    const g = off.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    s.connect(bp);
    bp.connect(g);
    g.connect(comp);
    s.start(t);
    s.stop(t + 0.18);

    const body = off.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, t);
    body.frequency.exponentialRampToValueAtTime(115, t + 0.08);
    const bg = off.createGain();
    bg.gain.setValueAtTime(gain * 0.42, t);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    body.connect(bg);
    bg.connect(comp);
    body.start(t);
    body.stop(t + 0.1);
  };

  const trigHat = (t, gain = 0.16, open = false) => {
    const s = off.createBufferSource();
    s.buffer = noise;
    const hp = off.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 6800 : 8600;
    const g = off.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.19 : 0.05));
    s.connect(hp);
    hp.connect(g);
    g.connect(comp);
    s.start(t);
    s.stop(t + (open ? 0.21 : 0.06));
  };

  if (def.id === 'knock') {
    // 140 BPM Festival Bass / EDM with dramatic groove & riser bars.
    const bassNotes = [38, 38, 41, 38, 38, 43, 41, 36]; // D minor / F
    const leadPattern = [62, 65, 69, 74, 72, 69, 65, 64];
    for (let bar = 0; bar < bars; bar += 1) {
      const b0 = bar * beat * 4;
      const isBuild = bar === 3 || bar === 7;
      for (let q = 0; q < 4; q += 1) {
        const t = b0 + q * beat;
        if (!isBuild || q < 2) trigKick(t, 0.96, 168, 39, 0.25);
        if (q === 1 || q === 3) trigSnare(t, isBuild ? 0.62 : 0.52, 2200);
        trigHat(t + beat * 0.5, 0.18, q === 3);
      }
      if (isBuild) {
        // Snare roll building into drop.
        for (let k = 0; k < 8; k += 1) {
          const rt = b0 + beat * 2 + (k * beat) / 4;
          trigSnare(rt, 0.2 + k * 0.055, 1900 + k * 240);
        }
      }
      // Growling sawtooth sub bass.
      const root = bassNotes[bar % bassNotes.length];
      for (let s = 0; s < 8; s += 1) {
        const st = b0 + s * beat * 0.5;
        const note = s === 3 ? root + 12 : (s === 6 ? root + 3 : root);
        const o1 = off.createOscillator();
        const o2 = off.createOscillator();
        o1.type = 'sawtooth';
        o2.type = 'square';
        o1.frequency.setValueAtTime(midiToFreq(note), st);
        o2.frequency.setValueAtTime(midiToFreq(note) * 0.5, st);
        const lp = off.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 5.5;
        const cutoffPeak = (bar >= 4 || s % 2 === 0) ? 1450 : 620;
        lp.frequency.setValueAtTime(cutoffPeak, st);
        lp.frequency.exponentialRampToValueAtTime(160, st + beat * 0.42);
        const g = off.createGain();
        g.gain.setValueAtTime(0.0001, st);
        g.gain.linearRampToValueAtTime(s % 2 === 0 ? 0.24 : 0.34, st + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, st + beat * 0.46);
        o1.connect(lp);
        o2.connect(lp);
        lp.connect(g);
        g.connect(comp);
        o1.start(st); o2.start(st);
        o1.stop(st + beat * 0.48); o2.stop(st + beat * 0.48);
      }
      // Stadium supersaw stabs on bars 0-2, 4-6.
      if (!isBuild) {
        [0, 1.5, 2.5].forEach((offsetBeat, i) => {
          const st = b0 + offsetBeat * beat;
          const chord = i === 0 ? [root + 24, root + 27, root + 31] : [root + 24, root + 31, root + 34];
          chord.forEach((m, idx) => {
            [-0.007, 0.007].forEach((det) => {
              const o = off.createOscillator();
              o.type = 'sawtooth';
              o.frequency.value = midiToFreq(m) * (1 + det);
              const hp = off.createBiquadFilter();
              hp.type = 'highpass';
              hp.frequency.value = 320;
              const lp = off.createBiquadFilter();
              lp.type = 'lowpass';
              lp.frequency.setValueAtTime(4200, st);
              lp.frequency.exponentialRampToValueAtTime(1100, st + beat * 0.6);
              const pan = off.createStereoPanner();
              pan.pan.value = (idx - 1) * 0.42;
              const g = off.createGain();
              g.gain.setValueAtTime(0.0001, st);
              g.gain.linearRampToValueAtTime(0.068, st + 0.01);
              g.gain.exponentialRampToValueAtTime(0.0001, st + beat * 0.65);
              o.connect(hp); hp.connect(lp); lp.connect(pan); pan.connect(g); g.connect(comp);
              o.start(st); o.stop(st + beat * 0.7);
            });
          });
        });
      }
      // High energy pluck top line on second half.
      if (bar >= 4) {
        for (let k = 0; k < 8; k += 1) {
          const lt = b0 + k * beat * 0.5;
          const m = leadPattern[(k + bar) % leadPattern.length];
          const o = off.createOscillator();
          o.type = 'triangle';
          o.frequency.value = midiToFreq(m);
          const g = off.createGain();
          g.gain.setValueAtTime(0.0001, lt);
          g.gain.linearRampToValueAtTime(0.11, lt + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, lt + beat * 0.36);
          const pan = off.createStereoPanner();
          pan.pan.value = Math.sin(k * 1.1) * 0.5;
          o.connect(pan); pan.connect(g); g.connect(comp);
          o.start(lt); o.stop(lt + beat * 0.4);
        }
      }
    }
  } else if (def.id === 'midnight') {
    // 96 BPM Hip-Hop / Boom-Bap with warm Rhodes chords and sliding 808s.
    const chords = [
      [53, 56, 60, 63], // Fm7
      [51, 55, 58, 62], // Ebmaj7
      [49, 53, 56, 60], // Dbmaj7
      [48, 51, 55, 58]  // Cm7
    ];
    for (let bar = 0; bar < bars; bar += 1) {
      const b0 = bar * beat * 4;
      const swing = beat * 0.045;
      // Kick pattern.
      [0, 1.5, 2.75].forEach((kb) => trigKick(b0 + kb * beat, 0.94, 128, 36, 0.34));
      if (bar % 2 === 1) trigKick(b0 + 3.5 * beat, 0.72, 120, 38, 0.25);
      // Snare on 2 & 4.
      trigSnare(b0 + beat, 0.62, 1500);
      trigSnare(b0 + 3 * beat, 0.66, 1650);
      // Swung hats.
      for (let h = 0; h < 8; h += 1) {
        const ht = b0 + h * beat * 0.5 + (h % 2 === 1 ? swing : 0);
        trigHat(ht, h % 2 === 0 ? 0.14 : 0.09, h === 6);
      }
      // Deep 808 root.
      const chord = chords[bar % chords.length];
      const bassRoot = chord[0] - 12;
      const o = off.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(midiToFreq(bassRoot), b0);
      o.frequency.exponentialRampToValueAtTime(midiToFreq(bassRoot - (bar % 2 === 1 ? 2 : 0)), b0 + beat * 3.2);
      const bg = off.createGain();
      bg.gain.setValueAtTime(0.0001, b0);
      bg.gain.linearRampToValueAtTime(0.55, b0 + 0.02);
      bg.gain.setValueAtTime(0.45, b0 + beat * 2.5);
      bg.gain.exponentialRampToValueAtTime(0.0001, b0 + beat * 3.85);
      o.connect(bg); bg.connect(comp);
      o.start(b0); o.stop(b0 + beat * 3.9);

      // Warm electric piano chords.
      [0, 2.5].forEach((offB, ci) => {
        const ct = b0 + offB * beat;
        const cLen = ci === 0 ? beat * 2.1 : beat * 1.4;
        chord.forEach((m, idx) => {
          const ep = off.createOscillator();
          ep.type = 'sine';
          ep.frequency.value = midiToFreq(m + 12);
          const ov = off.createOscillator();
          ov.type = 'triangle';
          ov.frequency.value = midiToFreq(m + 24);
          const og = off.createGain();
          og.gain.setValueAtTime(0.04, ct);
          og.gain.exponentialRampToValueAtTime(0.0001, ct + 0.4);
          const g = off.createGain();
          g.gain.setValueAtTime(0.0001, ct);
          g.gain.linearRampToValueAtTime(0.11, ct + 0.025);
          g.gain.exponentialRampToValueAtTime(0.0001, ct + cLen);
          const pan = off.createStereoPanner();
          pan.pan.value = (idx - 1.5) * 0.22;
          ep.connect(g); ov.connect(og); og.connect(g); g.connect(pan); pan.connect(comp);
          ep.start(ct); ov.start(ct);
          ep.stop(ct + cLen + 0.05); ov.stop(ct + cLen + 0.05);
        });
      });
    }
  } else {
    // 118 BPM Melodic Sunset House (chill / golden hour).
    const chords = [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [55, 59, 62, 67], // G6
      [52, 55, 59, 62]  // Em7
    ];
    for (let bar = 0; bar < bars; bar += 1) {
      const b0 = bar * beat * 4;
      const chord = chords[bar % chords.length];
      for (let q = 0; q < 4; q += 1) {
        const t = b0 + q * beat;
        trigKick(t, 0.72, 118, 44, 0.24);
        if (q === 1 || q === 3) trigSnare(t, 0.28, 2400);
        trigHat(t + beat * 0.5, 0.14, true);
      }
      // Lush sunset pad.
      chord.forEach((m, idx) => {
        const o = off.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiToFreq(m) * (1 + (idx - 1.5) * 0.002);
        const lp = off.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(950, b0);
        lp.frequency.linearRampToValueAtTime(1650, b0 + beat * 2);
        lp.frequency.linearRampToValueAtTime(880, b0 + beat * 4);
        const g = off.createGain();
        g.gain.setValueAtTime(0.0001, b0);
        g.gain.linearRampToValueAtTime(0.068, b0 + 0.25);
        g.gain.setValueAtTime(0.062, b0 + beat * 3.4);
        g.gain.exponentialRampToValueAtTime(0.0001, b0 + beat * 4);
        const pan = off.createStereoPanner();
        pan.pan.value = (idx - 1.5) * 0.3;
        o.connect(lp); lp.connect(pan); pan.connect(g); g.connect(comp);
        o.start(b0); o.stop(b0 + beat * 4.02);
      });
      // Rolling warm bass.
      for (let e = 0; e < 4; e += 1) {
        const bt = b0 + e * beat + beat * 0.5;
        const bo = off.createOscillator();
        bo.type = 'triangle';
        bo.frequency.value = midiToFreq(chord[0] - 12);
        const bg = off.createGain();
        bg.gain.setValueAtTime(0.0001, bt);
        bg.gain.linearRampToValueAtTime(0.32, bt + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.0001, bt + beat * 0.45);
        bo.connect(bg); bg.connect(comp);
        bo.start(bt); bo.stop(bt + beat * 0.48);
      }
      // Shimmer arp pluck.
      for (let a = 0; a < 8; a += 1) {
        const at = b0 + a * beat * 0.5;
        const note = chord[a % chord.length] + 12 + (a >= 6 ? 12 : 0);
        const ao = off.createOscillator();
        ao.type = 'triangle';
        ao.frequency.value = midiToFreq(note);
        const ag = off.createGain();
        ag.gain.setValueAtTime(0.0001, at);
        ag.gain.linearRampToValueAtTime(0.085, at + 0.01);
        ag.gain.exponentialRampToValueAtTime(0.0001, at + beat * 0.42);
        const pan = off.createStereoPanner();
        pan.pan.value = (a % 2 === 0 ? -0.45 : 0.45);
        ao.connect(pan); pan.connect(ag); ag.connect(comp);
        ao.start(at); ao.stop(at + beat * 0.45);
      }
    }
  }
  return off.startRendering();
}

export class DJAudioEngine {
  constructor(opts = {}) {
    this.onEvent = typeof opts.onEvent === 'function' ? opts.onEvent : () => {};
    this.ctx = null;
    this.initialized = false;
    this.bpmDetectorPromise = null;

    // Track state.
    this.trackTitle = '01 KNOCK';
    this.trackSubtitle = 'Festival Bass';
    this.trackSource = 'demo'; // 'demo' | 'studio' | 'file'
    this.trackSourceId = 'knock';
    this.bpm = 140;
    this.detectedBpm = 140;
    this.duration = 0;
    this.mixBuffer = null;
    this.mixPeaks = null;
    this.stemBuffers = []; // [{ id, name, buffer }]
    this.studioTrackNames = [];
    this.mixerMode = 'isolator'; // 'isolator' | 'stems'
    this.channelGains = [1, 1, 1, 1];
    this.channelLabels = ['LOW', 'DRUMS', 'VOCAL', 'AIR'];
    this.masterGainValue = 0.92;

    // Transport.
    this.playing = false;
    this.songOffset = 0; // seconds into track when started
    this.playStartCtxTime = 0;
    this.playbackRate = 1.0;
    this.jogNudge = 0;
    this.braked = false;
    this.activeSources = [];
    this.loop = true;

    // Performance FX & Drop state machine.
    this.fx = {
      echo: false,
      roll: false,
      sweep: false,
      singIt: false,
      glassDown: false,
      glassX: 0.5,
      glassY: 0.5
    };
    this.tension = 0;
    this.dropState = 'groove'; // 'groove' | 'build' | 'wait' | 'hit'
    this.waitBeatsLeft = 0;
    this.waitBeatTarget = 4;
    this.waitStartedAt = 0;
    this.waitDeadline = 0;
    this.lastDropResult = null; // { label, km, time, perfect }
    this.lastCallout = null; // { text, color, time }
    this.cleanDrops = 0;
    this.syncStreak = 0;
    this.crowdEnergy = 0.72;
    this.crowdTarget = 0.72;
    this.singItGlow = 0;
    this.fireAmount = 0;
    this.co2Amount = 0;
    this.shockwaveAmount = 0;
    this.vibeOverride = 'auto';
    this.autoVibe = 'edm';
    this.lastEventTime = 0;

    // Analyzer state.
    this.fftData = null;
    this.timeData = null;
    this.prevBass = 0;
    this.prevKickBand = 0;
    this.prevHigh = 0;
    this.kickBaseline = 0.08;
    this.highBaseline = 0.05;
    this.kickHit = 0;
    this.snareHit = 0;
    this.kickPulseId = 0;
    this.snarePulseId = 0;
    this.audioActive = 0;
    this.beatPresence = 0;
    this.energyAvg = 0.05;
    this.bassAvg = 0.06;
    this.vocalRatio = 0.25;
    this.rmsSlow = 0.05;
    this.rmsMed = 0.04;
    this.percEnergy = 0.02;
    this.bassModAvg = 0.02;
    this.crowdHype = 0.08;
    this.crowdMood = 'chill';
    this.grooveDrive = 0.04;
    this.beatIntervals = [];
    this.lastBeatOnsetAt = 0;
    this.jumpDrive = 0;
    this.swayDrive = 0.08;
    this.lighterDrive = 0.04;
    this.dropBoostUntil = 0;
    this.lastKickAt = 0;
    this.lastSnareAt = 0;
    this.beatIndex = -1;
    this.barBeat = 1;
    this.beatPhase = 0;
    this.onsetHistory = [];
    this.percOnsetHistory = [];
    this.lastDrumAt = 0;
    this.tapTimes = [];
    this.bandMeters = [0, 0, 0, 0];
    this.rollTimer = null;
    this.riserTimer = null;
    this.analysisTimer = null;
    this.lastAnalysisTime = performance.now();
    this.kickWarmupSamples = 12;
    this.lastFrameTime = performance.now();
    this.curSub = 0;
    this.curKickBand = 0;
    this.curBass = 0;
    this.curLowMid = 0;
    this.curVocal = 0;
    this.curHigh = 0;
    this.curRms = 0;
    this.curKickPunch = 0;
    this.curTimeSinceKick = 99;
    this.curEffectiveHype = 0.08;
    this.waveEnergy = 0;

    // Recording.
    this.recording = false;
    this.recChunksL = [];
    this.recChunksR = [];
    this.recStartTime = 0;
    this.lastRecorded = null;
    this.channel = typeof window.BroadcastChannel === 'function'
      ? new window.BroadcastChannel(HANDOFF_CHANNEL)
      : null;

    // Live Visual FX Module insert slot state (7 original studio-built modules).
    this.modRegistry = new Map();
    this.activeModId = 'stereo-orbit';
    this.activeModMeta = VISUAL_FX_CATALOG[0];
    this.activeModInstance = null;
    this.activeModEntry = null;
    this.activeModParams = {};
    this.activeModMix = 0;
    this.modBypassGain = null;
    this.modIn = null;
    this.modWetGain = null;

    // Dual-deck Endless Hugging Face Radio streaming state.
    this.radioCatalog = new RadioCatalogLoader();
    this.radioDecks = [null, null]; // [{ audio, srcNode, gainNode, track, ready }]
    this.activeRadioDeck = 0;
    this.radioMode = false;
    this.radioCrossfading = false;
    this.radioPreloadedTrack = null;
    this.radioFailTimer = 0;
    this.radioPeaksWriteIdx = 0;
    this.radioPeaksLastAt = 0;
    this.radioTrackCount = 0;
    this.radioCurrentTrack = null;
    this.radioNextTrack = null;
    this.radioLoadToken = 0;

    // Audio nodes.
    this.sourceBus = null;
    this.chGainNodes = [];
    this.chAnalysers = [];
    this.chTimeBufs = [];
    this.fxIn = null;
    this.fxFilter = null;
    this.rollGate = null;
    this.sweepFilter = null;
    this.singFilter = null;
    this.singReverb = null;
    this.singRevGain = null;
    this.echoDelayL = null;
    this.echoDelayR = null;
    this.echoFeedback = null;
    this.echoSend = null;
    this.riserSrc = null;
    this.riserFilter = null;
    this.riserGain = null;
    this.oneShotBus = null;
    this.masterGain = null;
    this.limiter = null;
    this.analyser = null;
    this.recTap = null;
    this.noiseBuf = null;
    this.pinkBuf = null;
    this.stadiumIr = null;
  }

  emit(type, payload = {}) {
    this.onEvent(type, payload);
  }

  async resumeContext(timeoutMs = 400) {
    if (!this.ctx || this.ctx.state !== 'suspended') return;
    await Promise.race([
      this.ctx.resume().catch(() => {}),
      new Promise((r) => window.setTimeout(r, timeoutMs))
    ]);
  }

  async init(fromGesture = false) {
    if (this.initialized) {
      if (fromGesture) await this.resumeContext(400);
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('Web Audio API is not supported in this browser.');
    this.ctx = new AC({ latencyHint: 'interactive' });
    this.noiseBuf = createNoiseBuffer(this.ctx, 2.0, false);
    this.pinkBuf = createNoiseBuffer(this.ctx, 2.2, true);
    this.stadiumIr = createStadiumImpulse(this.ctx, 2.6, 2.3);

    this.sourceBus = this.ctx.createGain();
    this.sourceBus.gain.value = 1;

    this.fxIn = this.ctx.createGain();
    this.fxIn.gain.value = 1;

    // Main performance filter (Glass XY + drop mute gate).
    this.fxFilter = this.ctx.createBiquadFilter();
    this.fxFilter.type = 'highpass';
    this.fxFilter.frequency.value = 18;
    this.fxFilter.Q.value = 1.0;

    // SING IT vocal focus HPF.
    this.singFilter = this.ctx.createBiquadFilter();
    this.singFilter.type = 'highpass';
    this.singFilter.frequency.value = 18;
    this.singFilter.Q.value = 0.8;

    // Resonant SWEEP FX.
    this.sweepFilter = this.ctx.createBiquadFilter();
    this.sweepFilter.type = 'allpass';
    this.sweepFilter.frequency.value = 1200;
    this.sweepFilter.Q.value = 4.5;

    // Beat-synced ROLL stutter gate.
    this.rollGate = this.ctx.createGain();
    this.rollGate.gain.value = 1;

    // Drop silence gate (drops clean during WAIT while echo tail lingers).
    this.dropGate = this.ctx.createGain();
    this.dropGate.gain.value = 1;

    // Stadium reverb send for SING IT.
    this.singReverb = this.ctx.createConvolver();
    this.singReverb.buffer = this.stadiumIr;
    this.singRevGain = this.ctx.createGain();
    this.singRevGain.gain.value = 0;

    // Tempo-synced dub ECHO send.
    this.echoSend = this.ctx.createGain();
    this.echoSend.gain.value = 0;
    this.echoDelayL = this.ctx.createDelay(2.0);
    this.echoDelayR = this.ctx.createDelay(2.0);
    this.echoHp = this.ctx.createBiquadFilter();
    this.echoHp.type = 'highpass';
    this.echoHp.frequency.value = 320;
    this.echoFeedback = this.ctx.createGain();
    this.echoFeedback.gain.value = 0.56;
    const echoMerger = this.ctx.createChannelMerger(2);
    this.echoReturn = this.ctx.createGain();
    this.echoReturn.gain.value = 0.68;

    this.echoSend.connect(this.echoHp);
    this.echoHp.connect(this.echoDelayL);
    this.echoDelayL.connect(this.echoDelayR);
    this.echoDelayR.connect(this.echoFeedback);
    this.echoFeedback.connect(this.echoDelayL);
    this.echoDelayL.connect(echoMerger, 0, 0);
    this.echoDelayR.connect(echoMerger, 0, 1);
    echoMerger.connect(this.echoReturn);

    // One-shot & riser bus (stays audible during WAIT cut!).
    this.oneShotBus = this.ctx.createGain();
    this.oneShotBus.gain.value = 0.9;

    // Master bus & soft safety limiter.
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.masterGainValue;
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -2.2;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.09;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.66;
    this.fftData = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeData = new Float32Array(this.analyser.fftSize);

    // 4-channel meter & gain banks.
    this.chGainNodes = [];
    this.chAnalysers = [];
    this.chTimeBufs = [];
    for (let i = 0; i < 4; i += 1) {
      const g = this.ctx.createGain();
      g.gain.value = this.channelGains[i];
      const an = this.ctx.createAnalyser();
      an.fftSize = 256;
      g.connect(an);
      g.connect(this.fxIn);
      this.chGainNodes.push(g);
      this.chAnalysers.push(an);
      this.chTimeBufs.push(new Float32Array(128));
    }

    // Wire main processing chain + Visual FX Module dry/wet insert rack (Clean 0% bypass by default!).
    this.modBypassGain = this.ctx.createGain();
    this.modBypassGain.gain.value = 1;
    this.modIn = this.ctx.createGain();
    this.modIn.gain.value = 1;
    this.modWetGain = this.ctx.createGain();
    this.modWetGain.gain.value = 0;

    this.fxIn.connect(this.fxFilter);
    this.fxFilter.connect(this.singFilter);
    this.singFilter.connect(this.sweepFilter);
    this.sweepFilter.connect(this.rollGate);
    this.rollGate.connect(this.dropGate);

    this.dropGate.connect(this.modBypassGain);
    this.modBypassGain.connect(this.masterGain);
    this.dropGate.connect(this.modIn);
    this.modWetGain.connect(this.masterGain);

    // Sends stay open across drop gate so tails ring dramatically during WAIT.
    this.rollGate.connect(this.echoSend);
    this.echoReturn.connect(this.masterGain);
    this.singFilter.connect(this.singReverb);
    this.singReverb.connect(this.singRevGain);
    this.singRevGain.connect(this.masterGain);

    this.oneShotBus.connect(this.masterGain);
    this.masterGain.connect(this.limiter);
    this.limiter.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    // Lazy-prepare dual-deck Radio stream audio graphs (CORS enabled before setting src!).
    this.ensureRadioDecks();
    // Load initial visual FX module cleanly without blocking audio start.
    this.setVisualModule(this.activeModId, null, this.activeModMix).catch(() => {});

    // PCM Recorder tap (silent sink prevents feedback).
    this.recTap = this.ctx.createScriptProcessor(2048, 2, 2);
    this.recTap.onaudioprocess = (ev) => {
      ev.outputBuffer.getChannelData(0).fill(0);
      ev.outputBuffer.getChannelData(1).fill(0);
      if (!this.recording) return;
      const in0 = ev.inputBuffer.getChannelData(0);
      const in1 = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : in0;
      this.recChunksL.push(new Float32Array(in0));
      this.recChunksR.push(new Float32Array(in1));
    };
    const silentSink = this.ctx.createGain();
    silentSink.gain.value = 0;
    this.limiter.connect(this.recTap);
    this.recTap.connect(silentSink);
    silentSink.connect(this.ctx.destination);

    this.updateEchoTimes();
    this.initialized = true;
    if (!this.analysisTimer) {
      this.lastAnalysisTime = performance.now();
      this.analysisTimer = window.setInterval(() => {
        if (this.initialized && this.analyser) this.sampleAudioAnalysis();
      }, 40);
    }
    if (fromGesture) await this.resumeContext(400);
  }

  async detectBpm(buffer) {
    try {
      if (!this.bpmDetectorPromise) {
        this.bpmDetectorPromise = import('/music/vendor/bpm-detective.esm.js').then((m) => m.default || m.guess || m);
      }
      const detect = await this.bpmDetectorPromise;
      const fn = typeof detect === 'function' ? detect : (detect && typeof detect.analyze === 'function' ? detect.analyze : null);
      if (fn) {
        const res = fn(buffer);
        const val = typeof res === 'number' ? res : (res && res.bpm ? res.bpm : NaN);
        if (Number.isFinite(val) && val >= 55 && val <= 200) return Math.round(val);
      }
    } catch (e) { /* fallback below */ }
    return estimateBpmFallback(buffer);
  }

  updateEchoTimes() {
    if (!this.ctx || !this.echoDelayL || !this.echoDelayR) return;
    const beat = 60 / clamp(this.bpm || 120, 40, 240);
    const now = this.ctx.currentTime;
    this.echoDelayL.delayTime.setTargetAtTime(clamp(beat * 0.75, 0.12, 1.4), now, 0.03);
    this.echoDelayR.delayTime.setTargetAtTime(clamp(beat * 0.5, 0.1, 1.2), now, 0.03);
  }

  stopActiveSources() {
    for (const s of this.activeSources) {
      try { s.stop(); } catch (e) { /* ok */ }
      try { s.disconnect(); } catch (e) { /* ok */ }
    }
    this.activeSources = [];
  }

  buildBufferFromChannels(left, right, sampleRate) {
    const len = Math.min(left.length, (right || left).length);
    const buf = this.ctx.createBuffer(2, Math.max(1, len), sampleRate || this.ctx.sampleRate);
    buf.getChannelData(0).set(left.subarray(0, len));
    buf.getChannelData(1).set((right || left).subarray(0, len));
    return buf;
  }

  async loadDemo(id = 'knock', autoPlay = false, shouldCancel = null) {
    await this.init();
    if (shouldCancel && shouldCancel()) return null;
    const def = DEMO_TRACKS.find((d) => d.id === id) || DEMO_TRACKS[0];
    const wasPlaying = this.playing;
    const buf = await synthDemoTrack(def, this.ctx.sampleRate);
    if (shouldCancel && shouldCancel()) return null;
    this.pause();
    this.stopRadioDecks();
    this.mixBuffer = buf;
    this.mixPeaks = computeTriBandPeaks(buf, 320);
    this.stemBuffers = [];
    this.studioTrackNames = [];
    this.trackTitle = def.title;
    this.trackSubtitle = def.subtitle;
    this.trackSource = 'demo';
    this.trackSourceId = def.id;
    this.bpm = def.bpm;
    this.detectedBpm = def.bpm;
    this.autoVibe = def.vibe;
    this.duration = buf.duration;
    this.songOffset = 0;
    this.mixerMode = 'isolator';
    this.channelLabels = ['LOW', 'DRUMS', 'VOCAL', 'AIR'];
    this.resetFxState();
    this.updateEchoTimes();
    this.emit('track-loaded', this.getMeta());
    if (autoPlay || wasPlaying) this.play();
    return this.getMeta();
  }

  async loadSyntheticTestBuffer(kind = 'silence') {
    await this.init();
    if (kind === 'edm-beat') {
      return this.loadDemo('knock', true);
    }
    const sr = this.ctx.sampleRate || 48000;
    const durSec = 6.0;
    const len = Math.floor(sr * durSec);
    const buf = this.ctx.createBuffer(2, len, sr);
    const chL = buf.getChannelData(0);
    const chR = buf.getChannelData(1);

    let title = 'TEST SILENCE';
    let subtitle = 'Synthetic Silence Signal';
    let bpm = 120;
    if (kind === 'pad') {
      title = 'TEST BEATLESS PAD';
      subtitle = 'Synthetic Loud Ambient Pad (No Drums)';
      bpm = 128;
      // Mathematically C1-continuous integer-cycle 12s looping pad: zero loop wrap transient!
      const padDurSec = 12.0;
      const padLen = Math.floor(sr * padDurSec);
      const padBuf = this.ctx.createBuffer(2, padLen, sr);
      const pL = padBuf.getChannelData(0);
      const pR = padBuf.getChannelData(1);
      const freqs = [220, 277, 330, 440];
      for (let i = 0; i < padLen; i += 1) {
        const t = i / sr;
        const env = 0.94 + 0.06 * Math.sin(2 * Math.PI * (1 / 6) * t);
        const bassPad = Math.sin(2 * Math.PI * 85 * t) * 0.11;
        let chord = 0;
        for (let k = 0; k < freqs.length; k += 1) {
          chord += Math.sin(2 * Math.PI * freqs[k] * t + k * 0.4) * 0.045;
        }
        pL[i] = (bassPad + chord + Math.sin(2 * Math.PI * 221 * t) * 0.03) * env;
        pR[i] = (bassPad + chord + Math.sin(2 * Math.PI * 331 * t) * 0.03) * env;
      }
      this.pause();
      this.stopRadioDecks();
      this.mixBuffer = padBuf;
      this.mixPeaks = computeTriBandPeaks(padBuf, 320);
      this.stemBuffers = [];
      this.studioTrackNames = [];
      this.trackTitle = title;
      this.trackSubtitle = subtitle;
      this.trackSource = 'test';
      this.trackSourceId = `test-${kind}`;
      this.bpm = bpm;
      this.detectedBpm = bpm;
      this.duration = padBuf.duration;
      this.songOffset = 0;
      this.mixerMode = 'isolator';
      this.channelLabels = ['LOW', 'DRUMS', 'VOCAL', 'AIR'];
      this.resetFxState();
      this.updateEchoTimes();
      this.emit('track-loaded', this.getMeta());
      this.play();
      return this.getMeta();
    }

    this.pause();
    this.stopRadioDecks();
    this.mixBuffer = buf;
    this.mixPeaks = computeTriBandPeaks(buf, 320);
    this.stemBuffers = [];
    this.studioTrackNames = [];
    this.trackTitle = title;
    this.trackSubtitle = subtitle;
    this.trackSource = 'test';
    this.trackSourceId = `test-${kind}`;
    this.bpm = bpm;
    this.detectedBpm = bpm;
    this.duration = buf.duration;
    this.songOffset = 0;
    this.mixerMode = 'isolator';
    this.channelLabels = ['LOW', 'DRUMS', 'VOCAL', 'AIR'];
    this.resetFxState();
    this.updateEchoTimes();
    this.emit('track-loaded', this.getMeta());
    this.play();
    return this.getMeta();
  }

  async loadAudioFile(file, autoPlay = true) {
    await this.init();
    const ab = await file.arrayBuffer();
    const buf = await this.ctx.decodeAudioData(ab.slice(0));
    const bpm = await this.detectBpm(buf);
    this.pause();
    this.stopRadioDecks();
    this.mixBuffer = buf;
    this.mixPeaks = computeTriBandPeaks(buf, 320);
    this.stemBuffers = [];
    this.studioTrackNames = [];
    this.trackTitle = file.name.replace(/\.[^.]+$/, '').toUpperCase().slice(0, 32) || 'LOCAL TRACK';
    this.trackSubtitle = 'Local Audio';
    this.trackSource = 'file';
    this.trackSourceId = file.name;
    this.bpm = clamp(bpm, 55, 200);
    this.detectedBpm = this.bpm;
    this.duration = buf.duration;
    this.songOffset = 0;
    this.mixerMode = 'isolator';
    this.channelLabels = ['LOW', 'DRUMS', 'VOCAL', 'AIR'];
    this.resetFxState();
    this.updateEchoTimes();
    this.emit('track-loaded', this.getMeta());
    if (autoPlay) this.play();
    return this.getMeta();
  }

  int16ToFloat32(arr) {
    if (arr instanceof Float32Array) return arr;
    const src = arr instanceof Int16Array ? arr : new Int16Array(arr);
    const out = new Float32Array(src.length);
    for (let i = 0; i < src.length; i += 1) {
      const v = src[i];
      out[i] = v < 0 ? v / 0x8000 : v / 0x7fff;
    }
    return out;
  }

  async loadFromStudioHandoff(autoPlay = false, shouldCancel = null) {
    await this.init();
    if (shouldCancel && shouldCancel()) return null;
    let payload = null;
    let mixL = null;
    let mixR = null;
    const stems = [];

    try {
      const meta = await idbRead('active-meta');
      if (meta && meta.format === 'int16-split-v2' && meta.length) {
        const [rawL, rawR] = await Promise.all([idbRead('active-mix-l'), idbRead('active-mix-r')]);
        if (rawL) {
          mixL = this.int16ToFloat32(rawL);
          mixR = rawR ? this.int16ToFloat32(rawR) : mixL;
          payload = meta;
          if (Array.isArray(meta.stemMeta)) {
            for (let i = 0; i < Math.min(4, meta.stemMeta.length); i += 1) {
              const sm = meta.stemMeta[i];
              const [sl, srRaw] = await Promise.all([idbRead(`active-stem-${i}-l`), idbRead(`active-stem-${i}-r`)]);
              if (!sl) continue;
              const l = this.int16ToFloat32(sl);
              const r = srRaw ? this.int16ToFloat32(srRaw) : l;
              stems.push({
                id: sm.id || `stem-${stems.length}`,
                name: String(sm.name || `Track ${stems.length + 1}`).toUpperCase().slice(0, 12),
                buffer: this.buildBufferFromChannels(l, r, sm.sampleRate || meta.sampleRate || this.ctx.sampleRate)
              });
            }
          }
        }
      }
    } catch (e) {
      console.warn('[DJ Stage] split handoff read failed, trying legacy', e);
    }

    // Legacy fallback for previously saved single-record handoffs.
    if (!payload) {
      try {
        const legacy = await idbRead('active');
        if (legacy && legacy.mixLeft && legacy.length) {
          payload = legacy;
          mixL = legacy.mixLeft instanceof Float32Array ? legacy.mixLeft : new Float32Array(legacy.mixLeft);
          mixR = legacy.mixRight instanceof Float32Array ? legacy.mixRight : new Float32Array(legacy.mixRight || legacy.mixLeft);
          if (Array.isArray(legacy.stems)) {
            for (const st of legacy.stems.slice(0, 4)) {
              if (!st || !st.left) continue;
              const l = st.left instanceof Float32Array ? st.left : new Float32Array(st.left);
              const r = st.right instanceof Float32Array ? st.right : new Float32Array(st.right || st.left);
              stems.push({
                id: st.id || `stem-${stems.length}`,
                name: String(st.name || `Track ${stems.length + 1}`).toUpperCase().slice(0, 12),
                buffer: this.buildBufferFromChannels(l, r, st.sampleRate || legacy.sampleRate || this.ctx.sampleRate)
              });
            }
          }
        }
      } catch (e) {
        return null;
      }
    }
    if (!payload || !mixL || !payload.length) return null;
    if (shouldCancel && shouldCancel()) return null;

    this.pause();
    this.stopRadioDecks();
    const sr = payload.sampleRate || this.ctx.sampleRate;
    const mixBuf = this.buildBufferFromChannels(mixL, mixR || mixL, sr);
    this.mixBuffer = mixBuf;
    this.mixPeaks = computeTriBandPeaks(mixBuf, 320);
    this.stemBuffers = stems;
    this.studioTrackNames = Array.isArray(payload.audibleTrackNames) ? payload.audibleTrackNames : stems.map((s) => s.name);
    this.trackTitle = String(payload.name || 'STUDIO MIX').toUpperCase().slice(0, 32);
    this.trackSubtitle = this.studioTrackNames.length
      ? `${this.studioTrackNames.length} unmuted track${this.studioTrackNames.length === 1 ? '' : 's'}`
      : 'Studio Mixdown';
    this.trackSource = 'studio';
    this.trackSourceId = String(payload.timestamp || Date.now());
    this.bpm = clamp(Number(payload.bpm) || 120, 40, 240);
    this.detectedBpm = this.bpm;
    this.duration = mixBuf.duration;
    this.songOffset = 0;

    if (stems.length >= 2) {
      this.mixerMode = 'stems';
      this.channelLabels = [0, 1, 2, 3].map((i) => (stems[i] ? stems[i].name : '—'));
    } else {
      this.mixerMode = 'isolator';
      this.channelLabels = ['LOW', 'DRUMS', 'VOCAL', 'AIR'];
    }
    this.resetFxState();
    this.updateEchoTimes();
    this.emit('track-loaded', this.getMeta());
    if (autoPlay) this.play();
    return this.getMeta();
  }

  // ---- Visual FX Module Insert Rack (shared 7 modules from /music/modules/) ----
  getModuleCatalog() {
    return VISUAL_FX_CATALOG;
  }

  async ensureModuleLoaded(id) {
    const meta = VISUAL_FX_CATALOG.find((m) => m.id === id);
    if (!meta) return null;
    if (this.modRegistry.has(id)) return this.modRegistry.get(id);
    const [jsonRes, entry] = await Promise.all([
      fetch(`/music/modules/${id}/module.json?v=3.2.0`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      import(`/music/modules/${id}/index.js?v=3.2.0`)
    ]);
    const rec = { meta, manifest: jsonRes, entry };
    this.modRegistry.set(id, rec);
    return rec;
  }

  async setVisualModule(id, paramOverrides = null, mixOverride = null) {
    const rec = await this.ensureModuleLoaded(id);
    if (!rec) return null;
    this.activeModId = rec.meta.id;
    this.activeModMeta = rec.meta;
    this.activeModEntry = rec.entry;
    if (mixOverride !== null && mixOverride !== undefined && Number.isFinite(Number(mixOverride))) {
      this.activeModMix = clamp(Number(mixOverride), 0, 1);
    }

    // Build normalized default params from manifest + any overrides.
    const nextParams = {};
    const defs = rec.manifest && Array.isArray(rec.manifest.parameters) ? rec.manifest.parameters : [];
    for (const p of defs) nextParams[p.id] = p.default;
    if (paramOverrides && typeof paramOverrides === 'object') {
      Object.assign(nextParams, paramOverrides);
    }
    this.activeModParams = nextParams;

    // Hot-swap DSP node on live AudioContext cleanly (with safe fallback if audio not booted yet).
    if (this.ctx && this.modIn && this.modWetGain && typeof rec.entry.createInstance === 'function') {
      const oldInst = this.activeModInstance;
      try {
        const inst = rec.entry.createInstance(this.ctx, { params: nextParams });
        if (inst && inst.input && inst.output) {
          this.modIn.disconnect();
          this.modIn.connect(inst.input);
          inst.output.connect(this.modWetGain);
          this.activeModInstance = inst;
          this.applyVisualModuleMix();
        }
      } catch (err) {
        console.warn('[DJ Stage] visual module insert failed', id, err);
        this.activeModInstance = null;
        this.modWetGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
        this.modBypassGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.02);
      }
      if (oldInst && typeof oldInst.destroy === 'function') {
        try { oldInst.destroy(); } catch (e) { /* ok */ }
      }
    }
    this.emit('visual-module', this.getVisualModuleState());
    return this.getVisualModuleState();
  }

  applyVisualModuleMix() {
    if (!this.ctx || !this.modBypassGain || !this.modWetGain) return;
    const now = this.ctx.currentTime;
    const hasInst = !!this.activeModInstance;
    if (!hasInst || this.activeModMix <= 0.001) {
      this.modWetGain.gain.setTargetAtTime(0, now, 0.04);
      this.modBypassGain.gain.setTargetAtTime(1, now, 0.04);
      return;
    }
    const wet = clamp(this.activeModMix, 0, 1);
    const dry = 1 - wet;
    this.modWetGain.gain.setTargetAtTime(wet, now, 0.04);
    this.modBypassGain.gain.setTargetAtTime(dry, now, 0.04);
  }

  setVisualModuleMix(val) {
    this.activeModMix = clamp(Number(val), 0, 1);
    this.applyVisualModuleMix();
    this.emit('visual-module', this.getVisualModuleState());
  }

  setVisualModuleParam(key, val) {
    if (!key) return;
    this.activeModParams[key] = Number(val);
    if (this.activeModInstance && typeof this.activeModInstance.update === 'function') {
      try { this.activeModInstance.update(this.activeModParams); } catch (e) { /* ok */ }
    }
    this.emit('visual-module', this.getVisualModuleState());
  }

  setVisualModuleXY(ux, uy) {
    const m = this.activeModMeta;
    if (!m) return;
    const x = clamp(Number(ux), 0, 1);
    const y = clamp(Number(uy), 0, 1);
    this.fx.glassX = x;
    this.fx.glassY = y;
    const xVal = Math.round(m.xMin + x * (m.xMax - m.xMin));
    const yVal = Math.round(m.yMin + y * (m.yMax - m.yMin));
    this.activeModParams[m.xParam] = xVal;
    this.activeModParams[m.yParam] = yVal;
    if (this.activeModInstance && typeof this.activeModInstance.update === 'function') {
      try { this.activeModInstance.update(this.activeModParams); } catch (e) { /* ok */ }
    }
  }

  getVisualModuleState() {
    const rec = this.modRegistry.get(this.activeModId);
    return {
      id: this.activeModId,
      name: this.activeModMeta ? this.activeModMeta.name : this.activeModId,
      short: this.activeModMeta ? this.activeModMeta.short : '',
      accent: this.activeModMeta ? this.activeModMeta.accent : '#38e8ff',
      mix: this.activeModMix,
      params: { ...this.activeModParams },
      parameters: rec && rec.manifest && Array.isArray(rec.manifest.parameters) ? rec.manifest.parameters : [],
      meta: this.activeModMeta,
      entry: this.activeModEntry
    };
  }

  // ---- Endless Hugging Face Radio Dual-Deck Crossfade Streaming ----
  ensureRadioDecks() {
    if (!this.ctx || this.radioDecks[0]) return;
    for (let i = 0; i < 2; i += 1) {
      const el = document.createElement('audio');
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.playsInline = true;
      const srcNode = this.ctx.createMediaElementSource(el);
      const gainNode = this.ctx.createGain();
      gainNode.gain.value = 0;
      srcNode.connect(gainNode);
      this.createIsolatorGraph(gainNode);
      const deck = { idx: i, audio: el, srcNode, gainNode, track: null, ready: false };

      el.addEventListener('canplay', () => { deck.ready = true; });
      el.addEventListener('ended', () => {
        if (this.radioMode && i === this.activeRadioDeck && !this.radioCrossfading) {
          this.nextRadioTrack(0.6);
        }
      });
      el.addEventListener('error', () => {
        if (this.radioMode && i === this.activeRadioDeck && !this.radioCrossfading) {
          console.warn('[DJ Radio] stream failed, advancing:', deck.track && deck.track.title);
          this.nextRadioTrack(0.4);
        }
      });
      this.radioDecks[i] = deck;
    }
  }

  stopRadioDecks() {
    this.radioMode = false;
    this.radioCrossfading = false;
    if (this.radioFailTimer) { window.clearTimeout(this.radioFailTimer); this.radioFailTimer = 0; }
    for (const d of this.radioDecks) {
      if (!d) continue;
      try { d.audio.pause(); } catch (e) { /* ok */ }
      if (this.ctx) {
        d.gainNode.gain.cancelScheduledValues(this.ctx.currentTime);
        d.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      }
    }
  }

  initSyntheticPeaks() {
    const n = 256;
    this.mixPeaks = {
      buckets: n,
      low: new Float32Array(n).fill(0.18),
      mid: new Float32Array(n).fill(0.16),
      high: new Float32Array(n).fill(0.12)
    };
    this.radioPeaksWriteIdx = 0;
  }

  async startRadioMode({ filter = 'music', startSha = null, autoPlay = true, fromGesture = false } = {}) {
    if (!this.initialized && autoPlay) await this.init(fromGesture || autoPlay);
    this.stopActiveSources();
    this.radioCatalog.setFilter(filter);
    const info = await this.radioCatalog.load();
    if (!info.loaded) {
      this.emit('radio-error', { message: 'Radio playlist unavailable.' });
      return null;
    }
    this.radioMode = true;
    this.trackSource = 'radio';
    this.mixerMode = 'isolator';
    this.channelLabels = ['LOW', 'DRUMS', 'VOCAL', 'AIR'];
    this.initSyntheticPeaks();
    const first = (startSha && this.radioCatalog.pickBySha(startSha)) || this.radioCatalog.nextTrack();
    if (!first) return null;
    await this.playRadioTrackOnDeck(first, this.activeRadioDeck, 0, autoPlay);
    this.preloadStandbyRadioDeck();
    return this.getMeta();
  }

  preloadStandbyRadioDeck() {
    const standbyIdx = 1 - this.activeRadioDeck;
    const deck = this.radioDecks[standbyIdx];
    const next = this.radioCatalog.peekNext();
    this.radioNextTrack = next;
    if (!deck || !next || (deck.track && deck.track.stream_url === next.stream_url)) return;
    deck.ready = false;
    deck.track = next;
    deck.audio.crossOrigin = 'anonymous';
    deck.audio.src = next.stream_url;
    try { deck.audio.load(); } catch (e) { /* ok */ }
    this.radioPreloadedTrack = next;
  }

  async playRadioTrackOnDeck(track, deckIdx, fadeInSec = 0, autoPlay = true) {
    if (!track) return;
    const token = ++this.radioLoadToken;
    this.radioCurrentTrack = track;
    this.resetEnergyTracker();
    this.trackTitle = String(track.title || 'RADIO TRACK').toUpperCase().slice(0, 34);
    this.trackSubtitle = `Endless Radio · ${this.radioCatalog.pool.length.toLocaleString()} tracks`;
    this.trackSource = 'radio';
    this.trackSourceId = track.sha256 || track.stream_url;
    this.bpm = track.bpmHint || this.bpm || 112;
    this.detectedBpm = this.bpm;
    this.duration = 0;
    this.songOffset = 0;
    this.radioTrackCount += 1;

    if (!this.radioDecks[0] && this.ctx) this.ensureRadioDecks();
    const deck = this.radioDecks[deckIdx];
    if (deck) {
      if (!deck.track || deck.track.stream_url !== track.stream_url) {
        deck.ready = false;
        deck.track = track;
        deck.audio.crossOrigin = 'anonymous';
        deck.audio.src = track.stream_url;
      }
      deck.audio.currentTime = 0;
      if (autoPlay && this.ctx) {
        const now = this.ctx.currentTime;
        deck.gainNode.gain.cancelScheduledValues(now);
        if (fadeInSec > 0.05) {
          deck.gainNode.gain.setValueAtTime(0.001, now);
          deck.gainNode.gain.linearRampToValueAtTime(1.0, now + fadeInSec);
        } else {
          deck.gainNode.gain.setValueAtTime(1.0, now);
        }
        await this.resumeContext(350);
        this.playing = true;
      }
    }

    if (this.radioFailTimer) window.clearTimeout(this.radioFailTimer);
    if (autoPlay && this.radioMode) {
      this.radioFailTimer = window.setTimeout(() => {
        if (token === this.radioLoadToken && this.radioMode && deck && deck.audio.readyState === 0) {
          this.nextRadioTrack(0.5);
        }
      }, 9000);
    }

    this.emit('track-loaded', this.getMeta());
    this.emit('radio-track-changed', {
      track,
      vibe: this.getActiveVibe(),
      count: this.radioTrackCount,
      pool: this.radioCatalog.getPoolInfo()
    });

    if (autoPlay && this.ctx && deck) {
      deck.audio.play().catch((err) => {
        console.warn('[DJ Radio] autoplay/stream blocked:', err);
        if (token !== this.radioLoadToken || !this.radioMode) return;
        if (err && err.name === 'NotAllowedError') {
          this.playing = false;
          this.emit('transport', { playing: false });
        } else {
          this.nextRadioTrack(0.5);
        }
      });
    }
  }

  async nextRadioTrack(crossfadeSec = 4.2) {
    if (!this.radioCatalog.loaded) {
      return this.startRadioMode({ autoPlay: true });
    }
    if (this.radioCrossfading) return null;
    const outIdx = this.activeRadioDeck;
    const inIdx = 1 - outIdx;
    const next = this.radioCatalog.nextTrack();
    if (!next) return null;

    this.radioMode = true;
    this.radioCrossfading = true;
    const outDeck = this.radioDecks[outIdx];
    const inDeck = this.radioDecks[inIdx];

    if (!inDeck || !this.ctx) {
      this.activeRadioDeck = inIdx;
      this.radioCrossfading = false;
      await this.playRadioTrackOnDeck(next, inIdx, 0, true);
      return this.getMeta();
    }

    const fade = clamp(Number(crossfadeSec) || 0, 0.25, 8.0);
    const now = this.ctx.currentTime;
    if (!inDeck.track || inDeck.track.stream_url !== next.stream_url) {
      inDeck.track = next;
      inDeck.audio.crossOrigin = 'anonymous';
      inDeck.audio.src = next.stream_url;
    }
    try { inDeck.audio.currentTime = 0; } catch (e) { /* ok */ }
    inDeck.audio.play().catch(() => {});

    // Smooth equal-power crossfade curve!
    const steps = 16;
    const outCurve = new Float32Array(steps);
    const inCurve = new Float32Array(steps);
    const startOut = outDeck ? Math.max(0.001, outDeck.gainNode.gain.value || 1) : 1;
    for (let s = 0; s < steps; s += 1) {
      const u = s / (steps - 1);
      outCurve[s] = Math.cos(u * Math.PI * 0.5) * startOut;
      inCurve[s] = Math.sin(u * Math.PI * 0.5);
    }
    if (outDeck) {
      outDeck.gainNode.gain.cancelScheduledValues(now);
      outDeck.gainNode.gain.setValueCurveAtTime(outCurve, now, fade);
    }
    inDeck.gainNode.gain.cancelScheduledValues(now);
    inDeck.gainNode.gain.setValueCurveAtTime(inCurve, now, fade);

    this.activeRadioDeck = inIdx;
    this.radioCurrentTrack = next;
    this.resetEnergyTracker();
    this.trackTitle = String(next.title || 'RADIO TRACK').toUpperCase().slice(0, 34);
    this.trackSubtitle = `Endless Radio · ${this.radioCatalog.pool.length.toLocaleString()} tracks`;
    this.trackSource = 'radio';
    this.trackSourceId = next.sha256 || next.stream_url;
    if (next.bpmHint) this.bpm = next.bpmHint;
    this.playing = true;
    this.pushCallout('MIX IN', '#38e8ff');
    this.emit('track-loaded', this.getMeta());
    this.emit('radio-track-changed', {
      track: next,
      vibe: this.getActiveVibe(),
      count: ++this.radioTrackCount,
      pool: this.radioCatalog.getPoolInfo()
    });

    window.setTimeout(() => {
      if (outDeck && this.activeRadioDeck !== outIdx) {
        try { outDeck.audio.pause(); } catch (e) { /* ok */ }
        if (this.ctx) outDeck.gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
      }
      this.radioCrossfading = false;
      this.preloadStandbyRadioDeck();
    }, Math.round(fade * 1000) + 180);

    return this.getMeta();
  }

  async prevRadioTrack() {
    if (!this.radioCatalog.loaded) return null;
    const prev = this.radioCatalog.prevTrack();
    if (!prev) return null;
    this.stopRadioDecks();
    this.radioMode = true;
    await this.playRadioTrackOnDeck(prev, this.activeRadioDeck, 0.4, true);
    this.preloadStandbyRadioDeck();
    return this.getMeta();
  }

  setRadioFilter(filter) {
    const info = this.radioCatalog.setFilter(filter);
    this.preloadStandbyRadioDeck();
    this.emit('track-loaded', this.getMeta());
    return info;
  }

  getActiveVibe() {
    return this.vibeOverride === 'auto' ? this.autoVibe : this.vibeOverride;
  }

  requestStudioRefresh() {
    if (!this.channel) return;
    this.channel.postMessage({ type: 'request-studio-refresh', timestamp: Date.now() });
  }

  resetEnergyTracker() {
    this.rmsSlow = 0.05;
    this.rmsMed = 0.04;
    this.bassAvg = 0.06;
    this.bassModAvg = 0.02;
    this.percEnergy = 0.02;
    this.crowdHype = 0.08;
    this.beatPresence = 0;
    this.audioActive = 0;
    this.jumpDrive = 0;
    this.grooveDrive = 0.04;
    this.kickBaseline = 0.08;
    this.highBaseline = 0.05;
    this.prevKickBand = 0;
    this.prevBass = 0;
    this.prevHigh = 0;
    this.onsetHistory = [];
    this.percOnsetHistory = [];
    this.beatIntervals = [];
    this.lastBeatOnsetAt = 0;
    this.lastKickAt = 0;
    this.lastSnareAt = 0;
    this.lastDrumAt = 0;
    this.dropBoostUntil = 0;
    this.waveEnergy = 0;
    this.kickWarmupSamples = 12;
  }

  resetFxState() {
    this.resetEnergyTracker();
    this.fx.echo = false;
    this.fx.roll = false;
    this.fx.sweep = false;
    this.fx.singIt = false;
    this.fx.glassDown = false;
    this.tension = 0;
    this.dropState = 'groove';
    this.waitBeatsLeft = 0;
    this.braked = false;
    this.playbackRate = 1.0;
    this.jogNudge = 0;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.dropGate.gain.setTargetAtTime(1, now, 0.01);
      this.rollGate.gain.setTargetAtTime(1, now, 0.01);
      this.echoSend.gain.setTargetAtTime(0, now, 0.02);
      this.singRevGain.gain.setTargetAtTime(0, now, 0.02);
      this.fxFilter.type = 'highpass';
      this.fxFilter.frequency.setTargetAtTime(18, now, 0.02);
      this.fxFilter.Q.setTargetAtTime(1.0, now, 0.02);
      this.singFilter.frequency.setTargetAtTime(18, now, 0.02);
      this.sweepFilter.type = 'allpass';
    }
    this.stopRollLoop();
    this.stopRiser();
  }

  createIsolatorGraph(src) {
    // 4-band parallel crossover feeding chGainNodes[0..3] cleanly.
    const low = this.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 185;
    low.Q.value = 0.707;

    const midLoA = this.ctx.createBiquadFilter();
    midLoA.type = 'highpass';
    midLoA.frequency.value = 185;
    midLoA.Q.value = 0.707;
    const midLoB = this.ctx.createBiquadFilter();
    midLoB.type = 'lowpass';
    midLoB.frequency.value = 920;
    midLoB.Q.value = 0.707;

    const midHiA = this.ctx.createBiquadFilter();
    midHiA.type = 'highpass';
    midHiA.frequency.value = 920;
    midHiA.Q.value = 0.707;
    const midHiB = this.ctx.createBiquadFilter();
    midHiB.type = 'lowpass';
    midHiB.frequency.value = 4600;
    midHiB.Q.value = 0.707;

    const high = this.ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 4600;
    high.Q.value = 0.707;

    src.connect(low);
    low.connect(this.chGainNodes[0]);

    src.connect(midLoA);
    midLoA.connect(midLoB);
    midLoB.connect(this.chGainNodes[1]);

    src.connect(midHiA);
    midHiA.connect(midHiB);
    midHiB.connect(this.chGainNodes[2]);

    src.connect(high);
    high.connect(this.chGainNodes[3]);
  }

  play(offsetOverride) {
    if (!this.initialized) return;
    if (this.trackSource === 'radio') {
      const deck = this.radioDecks[this.activeRadioDeck];
      if (!deck) return;
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* ok */ } }
      this.radioMode = true;
      deck.gainNode.gain.setTargetAtTime(1, this.ctx.currentTime, 0.04);
      deck.audio.play().catch(() => {});
      this.playing = true;
      this.emit('transport', { playing: true });
      return;
    }
    if (!this.mixBuffer) return;
    if (this.ctx.state === 'suspended') {
      try { this.ctx.resume(); } catch (e) { /* ok */ }
    }
    this.stopRadioDecks();
    this.stopActiveSources();
    if (Number.isFinite(offsetOverride)) {
      this.songOffset = clamp(offsetOverride, 0, Math.max(0, this.duration - 0.01));
    }
    const offset = this.songOffset % Math.max(0.01, this.duration);
    this.playStartCtxTime = this.ctx.currentTime;

    if (this.mixerMode === 'stems' && this.stemBuffers.length >= 2) {
      this.stemBuffers.slice(0, 4).forEach((st, idx) => {
        const s = this.ctx.createBufferSource();
        s.buffer = st.buffer;
        s.loop = this.loop;
        s.playbackRate.value = this.getEffectiveRate();
        s.connect(this.chGainNodes[idx]);
        s.start(0, offset % Math.max(0.01, st.buffer.duration));
        this.activeSources.push(s);
      });
    } else {
      const s = this.ctx.createBufferSource();
      s.buffer = this.mixBuffer;
      s.loop = this.loop;
      s.playbackRate.value = this.getEffectiveRate();
      this.createIsolatorGraph(s);
      s.start(0, offset);
      this.activeSources.push(s);
    }
    this.playing = true;
    this.emit('transport', { playing: true });
  }

  pause() {
    if (!this.playing) return;
    if (this.trackSource === 'radio') {
      const deck = this.radioDecks[this.activeRadioDeck];
      if (deck) { try { deck.audio.pause(); } catch (e) { /* ok */ } }
      this.playing = false;
      this.emit('transport', { playing: false });
      return;
    }
    this.songOffset = this.getSongPosition();
    this.stopActiveSources();
    this.playing = false;
    this.stopRollLoop();
    this.stopRiser();
    this.emit('transport', { playing: false });
  }

  togglePlay() {
    if (this.playing) this.pause();
    else this.play();
    return this.playing;
  }

  restart() {
    this.songOffset = 0;
    this.resetFxState();
    this.play(0);
  }

  getEffectiveRate() {
    if (this.braked) return 0.001;
    return clamp(this.playbackRate + this.jogNudge, 0.25, 2.0);
  }

  applyPlaybackRate() {
    if (!this.ctx) return;
    const rate = this.getEffectiveRate();
    const now = this.ctx.currentTime;
    for (const s of this.activeSources) {
      try { s.playbackRate.setTargetAtTime(rate, now, 0.045); } catch (e) { /* ok */ }
    }
  }

  nudgeJog(delta) {
    this.jogNudge = clamp(delta, -0.45, 0.45);
    this.applyPlaybackRate();
  }

  setBrake(active) {
    this.braked = !!active;
    this.applyPlaybackRate();
    this.pushCallout(active ? 'BRAKE' : 'DROP IN', active ? '#ff8b6b' : '#61d5ce');
  }

  getSongPosition() {
    if (this.trackSource === 'radio') {
      const deck = this.radioDecks[this.activeRadioDeck];
      if (deck && deck.audio) {
        const d = deck.audio.duration;
        if (Number.isFinite(d) && d > 0) this.duration = d;
        return Number.isFinite(deck.audio.currentTime) ? deck.audio.currentTime : 0;
      }
      return 0;
    }
    if (!this.duration) return 0;
    if (!this.playing || !this.ctx) return this.songOffset % this.duration;
    const elapsed = (this.ctx.currentTime - this.playStartCtxTime) * this.playbackRate;
    return (this.songOffset + Math.max(0, elapsed)) % this.duration;
  }

  setMixerMode(mode) {
    const next = mode === 'stems' && this.stemBuffers.length >= 2 ? 'stems' : 'isolator';
    if (next === this.mixerMode) return;
    const pos = this.getSongPosition();
    const wasPlaying = this.playing;
    this.mixerMode = next;
    this.channelLabels = next === 'stems'
      ? [0, 1, 2, 3].map((i) => (this.stemBuffers[i] ? this.stemBuffers[i].name : '—'))
      : ['LOW', 'DRUMS', 'VOCAL', 'AIR'];
    if (wasPlaying) this.play(pos);
    this.emit('mixer-mode', { mode: this.mixerMode, labels: this.channelLabels });
  }

  setChannelGain(index, val) {
    const i = clamp(Math.round(index), 0, 3);
    const v = clamp(Number(val), 0, 1.35);
    this.channelGains[i] = v;
    if (this.chGainNodes[i] && this.ctx) {
      this.chGainNodes[i].gain.setTargetAtTime(v, this.ctx.currentTime, 0.015);
    }
  }

  setMasterGain(val) {
    this.masterGainValue = clamp(Number(val), 0, 1.25);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterGainValue, this.ctx.currentTime, 0.015);
    }
  }

  setBpm(bpm) {
    this.bpm = clamp(Number(bpm) || 120, 40, 240);
    this.updateEchoTimes();
    this.emit('bpm', { bpm: this.bpm });
  }

  multiplyBpm(factor) {
    this.setBpm(Math.round(this.bpm * factor * 10) / 10);
  }

  tapBpm() {
    const now = performance.now();
    this.tapTimes = this.tapTimes.filter((t) => now - t < 2800);
    this.tapTimes.push(now);
    if (this.tapTimes.length >= 2) {
      let sum = 0;
      for (let i = 1; i < this.tapTimes.length; i += 1) sum += this.tapTimes[i] - this.tapTimes[i - 1];
      const avgMs = sum / (this.tapTimes.length - 1);
      if (avgMs > 240 && avgMs < 1500) {
        this.setBpm(Math.round(60000 / avgMs));
      }
    }
    return this.bpm;
  }

  setVibeOverride(vibe) {
    this.vibeOverride = ['auto', 'country', 'rnb', 'edm', 'hiphop', 'rock', 'chill'].includes(vibe) ? vibe : 'auto';
  }

  pushCallout(text, color = '#61d5ce') {
    this.lastCallout = { text, color, time: performance.now() };
  }

  // ---- XY Glass Pad & WAIT / HIT ON 4 Drop State Machine ----
  startRiser() {
    if (!this.ctx || this.riserSrc) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 280;
    bp.Q.value = 4.2;
    const g = this.ctx.createGain();
    g.gain.value = 0.001;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.oneShotBus);
    src.start();
    this.riserSrc = src;
    this.riserFilter = bp;
    this.riserGain = g;
  }

  stopRiser() {
    if (!this.riserSrc) return;
    const src = this.riserSrc;
    const g = this.riserGain;
    this.riserSrc = null;
    this.riserFilter = null;
    this.riserGain = null;
    try {
      const now = this.ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0.0001, now, 0.025);
      src.stop(now + 0.14);
    } catch (e) { /* ok */ }
  }

  setGlassPad(down, x = 0.5, y = 0.5) {
    this.fx.glassX = clamp(Number(x), 0, 1);
    this.fx.glassY = clamp(Number(y), 0, 1);

    if (down) {
      if (this.dropState === 'wait') {
        this.triggerDropHit();
        return;
      }
      if (!this.fx.glassDown) {
        this.fx.glassDown = true;
        this.dropState = 'build';
        this.startRiser();
      }
      if (this.ctx) {
        const now = this.ctx.currentTime;
        const hpFreq = 90 + Math.pow(this.fx.glassX, 1.8) * 3200 + this.tension * 1800;
        const q = 1.6 + (1 - this.fx.glassY) * 7.5;
        this.fxFilter.type = 'highpass';
        this.fxFilter.frequency.setTargetAtTime(clamp(hpFreq, 40, 7200), now, 0.025);
        this.fxFilter.Q.setTargetAtTime(q, now, 0.025);
        if (this.riserFilter && this.riserGain) {
          this.riserFilter.frequency.setTargetAtTime(280 + this.tension * 4200 + this.fx.glassX * 1600, now, 0.04);
          this.riserGain.gain.setTargetAtTime(0.04 + this.tension * 0.22, now, 0.04);
        }
      }
    } else if (this.fx.glassDown) {
      this.fx.glassDown = false;
      this.stopRiser();
      const inGold = this.tension >= 0.55;
      if (inGold && this.playing) {
        // Enter WAIT suspense drop window!
        this.dropState = 'wait';
        const beatMs = (60 / clamp(this.bpm, 50, 220)) * 1000;
        this.waitStartedAt = performance.now();
        this.waitBeatTarget = 4;
        this.waitDeadline = this.waitStartedAt + beatMs * 4.1;
        // Ring echo tail cleanly while cutting main beat.
        if (this.ctx) {
          const now = this.ctx.currentTime;
          this.echoSend.gain.setTargetAtTime(0.75, now, 0.015);
          this.dropGate.gain.setTargetAtTime(0.02, now, 0.025);
          this.fxFilter.frequency.setTargetAtTime(18, now, 0.03);
          this.fxFilter.Q.setTargetAtTime(1.0, now, 0.03);
          this.playRiserSnap();
        }
        this.crowdTarget = Math.min(1, this.crowdTarget + 0.08);
        this.emit('drop-wait', { beats: 4 });
      } else {
        this.dropState = 'groove';
        this.tension = 0;
        if (this.ctx) {
          const now = this.ctx.currentTime;
          this.fxFilter.frequency.setTargetAtTime(18, now, 0.04);
          this.fxFilter.Q.setTargetAtTime(1.0, now, 0.04);
          this.dropGate.gain.setTargetAtTime(1, now, 0.04);
        }
      }
    }
  }

  triggerDropHit() {
    if (!this.ctx) return { label: 'HIT', km: 0, perfect: false };
    const nowPerf = performance.now();
    const beatMs = (60 / clamp(this.bpm, 50, 220)) * 1000;
    const elapsed = this.dropState === 'wait' ? nowPerf - this.waitStartedAt : beatMs * 3;
    const beatsIn = elapsed / beatMs;
    const distFromTarget = Math.abs(beatsIn - 3.0); // Countdown WAIT -> 3 -> 2 -> 1 -> HIT (beat 4)
    const perfect = this.dropState !== 'wait' || distFromTarget < 0.85 || beatsIn >= 2.2;
    const label = perfect ? 'PERFECT' : 'GREAT';
    const km = Number((14 + this.tension * 14 + Math.random() * 6 + this.cleanDrops * 1.4).toFixed(1));

    this.dropState = 'hit';
    this.tension = 0;
    this.cleanDrops += 1;
    this.syncStreak += 1;
    this.crowdTarget = clamp(this.crowdTarget + 0.14, 0.45, 1.0);
    this.crowdEnergy = Math.min(1, this.crowdEnergy + 0.18);
    this.fireAmount = Math.max(this.fireAmount, 1.0);
    this.co2Amount = Math.max(this.co2Amount, 0.9);
    this.shockwaveAmount = 1.0;
    this.dropBoostUntil = nowPerf + 5200;
    this.kickPulseId += 1;
    this.lastKickAt = nowPerf;
    this.lastDrumAt = nowPerf;
    this.onsetHistory.push(nowPerf);
    this.percOnsetHistory.push(nowPerf);
    this.beatPresence = Math.max(this.beatPresence, 0.92);
    this.lastDropResult = { label, km, time: nowPerf, perfect };

    const now = this.ctx.currentTime;
    this.dropGate.gain.cancelScheduledValues(now);
    this.dropGate.gain.setTargetAtTime(1.0, now, 0.008);
    this.fxFilter.frequency.setTargetAtTime(18, now, 0.015);
    this.fxFilter.Q.setTargetAtTime(1.0, now, 0.015);
    this.echoSend.gain.setTargetAtTime(this.fx.echo ? 0.65 : 0, now, 0.08);
    this.stopRiser();
    this.playImpactBoom();
    this.playCrowdSwell(1.0);
    this.emit('drop-hit', this.lastDropResult);

    window.setTimeout(() => {
      if (this.dropState === 'hit') this.dropState = 'groove';
    }, 1500);
    return this.lastDropResult;
  }

  // ---- Performance FX ----
  setEcho(active) {
    this.fx.echo = !!active;
    if (this.ctx) {
      this.echoSend.gain.setTargetAtTime(active ? 0.72 : 0, this.ctx.currentTime, 0.02);
    }
    if (active) {
      this.syncStreak += 1;
      this.pushCallout('1  ECHO', '#58e3ff');
      this.emit('fx', { fx: 'echo', active });
    }
  }

  stopRollLoop() {
    if (this.rollTimer) {
      window.clearInterval(this.rollTimer);
      this.rollTimer = null;
    }
    if (this.ctx && this.rollGate) {
      this.rollGate.gain.setTargetAtTime(1, this.ctx.currentTime, 0.008);
    }
  }

  setRoll(active) {
    this.fx.roll = !!active;
    this.stopRollLoop();
    if (active && this.ctx) {
      this.syncStreak += 1;
      this.pushCallout('2  ROLL', '#ffbb54');
      const stepMs = Math.max(45, (60 / clamp(this.bpm, 50, 220)) * 250); // 1/16 note gate
      let open = true;
      this.rollTimer = window.setInterval(() => {
        if (!this.fx.roll || !this.ctx) { this.stopRollLoop(); return; }
        open = !open;
        this.rollGate.gain.setTargetAtTime(open ? 1.0 : 0.06, this.ctx.currentTime, 0.004);
      }, stepMs);
      this.emit('fx', { fx: 'roll', active });
    }
  }

  setSweep(active) {
    this.fx.sweep = !!active;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (active) {
      this.sweepFilter.type = 'bandpass';
      this.sweepFilter.Q.value = 3.2;
      this.syncStreak += 1;
      this.pushCallout('3  SWEEP', '#c98aff');
      this.emit('fx', { fx: 'sweep', active });
    } else {
      this.sweepFilter.type = 'allpass';
      this.sweepFilter.frequency.setTargetAtTime(1200, now, 0.04);
    }
  }

  setSingIt(active) {
    const next = !!active;
    if (next === this.fx.singIt) return;
    this.fx.singIt = next;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (next) {
      this.singFilter.frequency.setTargetAtTime(420, now, 0.06);
      this.singRevGain.gain.setTargetAtTime(0.68, now, 0.08);
      this.crowdTarget = Math.min(1, this.crowdTarget + 0.06);
      this.playCrowdSwell(0.55);
      this.emit('sing-it', { active: true });
    } else {
      this.singFilter.frequency.setTargetAtTime(18, now, 0.025);
      this.singRevGain.gain.setTargetAtTime(0, now, 0.09);
      // Release bonus if close to beat!
      const nearBeat = this.beatPhase < 0.24 || this.beatPhase > 0.78;
      if (nearBeat) {
        this.syncStreak += 1;
        this.shockwaveAmount = Math.max(this.shockwaveAmount, 0.55);
        this.pushCallout('ON BEAT!', '#61f5cc');
      }
      this.playImpactBoom(0.55);
      this.emit('sing-it', { active: false, onBeat: nearBeat });
    }
  }

  // ---- Synthesized DJ One-Shots & Stage Pyro Audio ----
  playRiserSnap() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.setValueAtTime(3200, now); bp.frequency.exponentialRampToValueAtTime(750, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    s.connect(bp); bp.connect(g); g.connect(this.oneShotBus);
    s.start(now); s.stop(now + 0.25);
  }

  playImpactBoom(scale = 1.0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(132, now);
    o.frequency.exponentialRampToValueAtTime(31, now + 0.58);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.85 * scale, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    o.connect(g); g.connect(this.oneShotBus);
    o.start(now); o.stop(now + 1.0);
  }

  playCrowdSwell(intensity = 0.7) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(720, now);
    bp.frequency.linearRampToValueAtTime(1250, now + 0.4);
    bp.frequency.exponentialRampToValueAtTime(620, now + 1.8);
    bp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32 * intensity, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
    s.connect(bp); bp.connect(g); g.connect(this.oneShotBus);
    s.start(now); s.stop(now + 1.9);
  }

  triggerPad(id) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.crowdTarget = Math.min(1, this.crowdTarget + 0.025);
    if (id === 'kick') {
      this.playImpactBoom(0.85);
      this.kickHit = 1;
      this.kickPulseId += 1;
      this.lastKickAt = performance.now();
      this.lastDrumAt = this.lastKickAt;
      this.onsetHistory.push(this.lastKickAt);
      this.percOnsetHistory.push(this.lastKickAt);
      this.shockwaveAmount = Math.max(this.shockwaveAmount, 0.55);
      this.pushCallout('KICK', '#e4ae61');
    } else if (id === 'snare') {
      const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 0.9;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.55, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      s.connect(bp); bp.connect(g); g.connect(this.oneShotBus); s.start(now); s.stop(now + 0.18);
      this.snareHit = 1;
      this.snarePulseId += 1;
      this.lastSnareAt = performance.now();
      this.lastDrumAt = this.lastSnareAt;
      this.percOnsetHistory.push(this.lastSnareAt);
      this.pushCallout('SNARE', '#61d5ce');
    } else if (id === 'crowd') {
      this.playCrowdSwell(1.0);
      this.crowdTarget = Math.min(1, this.crowdTarget + 0.06);
      this.pushCallout('CROWD', '#ffd18f');
    } else if (id === 'hey') {
      // Classic festival brass/vocal hype stab.
      [220, 330, 440, 554.37].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.24);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 1100 + i * 280; bp.Q.value = 3.2;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.14, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        o.connect(bp); bp.connect(g); g.connect(this.oneShotBus);
        o.start(now); o.stop(now + 0.3);
      });
      this.pushCallout('HEY!', '#ffcf5c');
    } else if (id === 'co2') {
      const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.setValueAtTime(1800, now); hp.frequency.exponentialRampToValueAtTime(5200, now + 0.8);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.45, now + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      s.connect(hp); hp.connect(g); g.connect(this.oneShotBus); s.start(now); s.stop(now + 1.0);
      this.co2Amount = 1.0;
      this.pushCallout('CO2', '#a8f0ff');
    } else if (id === 'fire') {
      const s = this.ctx.createBufferSource();
      s.buffer = this.pinkBuf;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(980, now); lp.frequency.exponentialRampToValueAtTime(190, now + 0.72);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.75, now + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
      s.connect(lp); lp.connect(g); g.connect(this.oneShotBus); s.start(now); s.stop(now + 0.82);
      this.playImpactBoom(0.45);
      this.fireAmount = 1.0;
      this.crowdTarget = Math.min(1, this.crowdTarget + 0.05);
      this.pushCallout('FIRE', '#ff7b29');
    } else if (id === 'backspin') {
      const old = this.playbackRate;
      this.playbackRate = 0.25;
      this.applyPlaybackRate();
      const z = this.ctx.createOscillator(); z.type = 'sawtooth';
      z.frequency.setValueAtTime(980, now); z.frequency.exponentialRampToValueAtTime(180, now + 0.34);
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.16, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      z.connect(lp); lp.connect(g); g.connect(this.oneShotBus); z.start(now); z.stop(now + 0.38);
      window.setTimeout(() => { this.playbackRate = old; this.applyPlaybackRate(); }, 280);
      this.pushCallout('SPINBACK', '#e38278');
    }
    this.emit('pad', { id });
  }

  // Silent visual-only FX accents for autonomous Show Director cues (ZERO audio disruption!).
  triggerVisualAccent(kind = 'co2') {
    if (kind === 'co2') {
      this.co2Amount = Math.max(this.co2Amount, 0.88);
    } else if (kind === 'fire') {
      this.fireAmount = Math.max(this.fireAmount, 0.78);
    } else if (kind === 'shockwave') {
      this.shockwaveAmount = Math.max(this.shockwaveAmount, 0.85);
    } else if (kind === 'drop-visual') {
      this.co2Amount = Math.max(this.co2Amount, 0.92);
      this.shockwaveAmount = Math.max(this.shockwaveAmount, 0.82);
      if (this.curEffectiveHype >= 0.72) {
        this.fireAmount = Math.max(this.fireAmount, 0.72);
      }
    }
  }

  // ---- Recording ----
  startRecording() {
    if (!this.initialized) return false;
    this.recChunksL = [];
    this.recChunksR = [];
    this.recStartTime = performance.now();
    this.recording = true;
    this.emit('recording', { recording: true });
    return true;
  }

  stopRecording() {
    if (!this.recording) return null;
    this.recording = false;
    const total = this.recChunksL.reduce((acc, a) => acc + a.length, 0);
    if (total < 1024) {
      this.recChunksL = [];
      this.recChunksR = [];
      this.emit('recording', { recording: false, saved: false });
      return null;
    }
    const buf = this.ctx.createBuffer(2, total, this.ctx.sampleRate);
    const dL = buf.getChannelData(0);
    const dR = buf.getChannelData(1);
    let off = 0;
    for (let i = 0; i < this.recChunksL.length; i += 1) {
      dL.set(this.recChunksL[i], off);
      dR.set(this.recChunksR[i], off);
      off += this.recChunksL[i].length;
    }
    this.recChunksL = [];
    this.recChunksR = [];
    const blob = encodeWav16(buf);
    this.lastRecorded = {
      blob,
      audioBuffer: buf,
      duration: buf.duration,
      sampleRate: buf.sampleRate,
      filename: `ep-dj-set-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.wav`
    };
    this.emit('recording', { recording: false, saved: true, duration: buf.duration, size: blob.size });
    return this.lastRecorded;
  }

  async sendRecordedSetToStudio() {
    if (!this.lastRecorded || !this.lastRecorded.audioBuffer) return false;
    const buf = this.lastRecorded.audioBuffer;
    await idbWrite('recordedSet', {
      name: `DJ Set · ${this.trackTitle}`,
      sampleRate: buf.sampleRate,
      length: buf.length,
      left: new Float32Array(buf.getChannelData(0)),
      right: new Float32Array(buf.getChannelData(1)),
      bpm: this.bpm,
      timestamp: Date.now()
    });
    if (this.channel) {
      this.channel.postMessage({ type: 'dj-recorded-set', timestamp: Date.now() });
    }
    return true;
  }

  // ---- FPS-Independent 25 Hz Audio Onset & Energy Analyzer ----
  sampleAudioAnalysis() {
    if (!this.initialized || !this.analyser || !this.fftData || !this.timeData) return;
    const nowPerf = performance.now();
    const aDt = clamp((nowPerf - this.lastAnalysisTime) / 1000, 0.005, 0.25);
    this.lastAnalysisTime = nowPerf;
    const expAlpha = (rate) => 1 - Math.exp(-rate * aDt);

    this.analyser.getByteFrequencyData(this.fftData);
    this.analyser.getFloatTimeDomainData(this.timeData);
    const binHz = this.ctx.sampleRate / this.analyser.fftSize;
    const bandAvg = (hz0, hz1) => {
      const i0 = Math.max(0, Math.floor(hz0 / binHz));
      const i1 = Math.min(this.fftData.length - 1, Math.ceil(hz1 / binHz));
      let sum = 0;
      let cnt = 0;
      for (let i = i0; i <= i1; i += 1) { sum += this.fftData[i]; cnt += 1; }
      return cnt ? (sum / cnt) / 255 : 0;
    };
    const sub = bandAvg(20, 80);
    const kickBand = bandAvg(40, 155);
    const bass = bandAvg(60, 200);
    const lowMid = bandAvg(200, 750);
    const vocal = bandAvg(750, 3200);
    const high = bandAvg(3800, 12000);
    let sq = 0;
    for (let i = 0; i < this.timeData.length; i += 1) sq += this.timeData[i] * this.timeData[i];
    const rms = clamp(Math.sqrt(sq / this.timeData.length) * 2.3, 0, 1);

    this.curSub = sub;
    this.curKickBand = kickBand;
    this.curBass = bass;
    this.curLowMid = lowMid;
    this.curVocal = vocal;
    this.curHigh = high;
    this.curRms = rms;

    // Update per-channel meters.
    for (let c = 0; c < 4; c += 1) {
      this.chAnalysers[c].getFloatTimeDomainData(this.chTimeBufs[c]);
      let s = 0;
      const arr = this.chTimeBufs[c];
      for (let j = 0; j < arr.length; j += 1) s += arr[j] * arr[j];
      const lvl = clamp(Math.sqrt(s / arr.length) * 3.1, 0, 1);
      this.bandMeters[c] = lvl > this.bandMeters[c] ? lvl : this.bandMeters[c] * 0.86 + lvl * 0.14;
    }

    // Sweep LFO modulation.
    if (this.fx.sweep && this.sweepFilter) {
      const lfo = 0.5 + 0.5 * Math.sin((nowPerf / 1000) * (this.bpm / 60) * Math.PI * 0.8);
      this.sweepFilter.frequency.setTargetAtTime(220 + lfo * 3400, this.ctx.currentTime, 0.02);
    }

    // Real audio activity gate (silence / paused / very quiet intros -> 0).
    const rawAudioActive = (this.playing && rms > 0.028) ? clamp((rms - 0.024) / 0.055, 0, 1) : 0;
    this.audioActive += (rawAudioActive - this.audioActive) * expAlpha(rawAudioActive > this.audioActive ? 8.0 : 4.5);

    // Dual-band transient-only onset detection at steady 25 Hz (rejects flat pads, sustained bass drones, & silence).
    if (this.kickWarmupSamples > 0) {
      if (this.playing && rms > 0.028) this.kickWarmupSamples -= 1;
      this.kickBaseline = kickBand;
      this.highBaseline = high;
      this.prevKickBand = kickBand;
      this.prevBass = bass;
      this.prevHigh = high;
      this.kickHit *= Math.pow(0.015, aDt);
      this.snareHit *= Math.pow(0.02, aDt);
    } else {
      this.kickBaseline += (kickBand - this.kickBaseline) * expAlpha(1.15);
      this.highBaseline += (high - this.highBaseline) * expAlpha(1.15);
      const kickFlux = kickBand - this.prevKickBand;
      this.prevKickBand = this.prevKickBand * 0.50 + kickBand * 0.50;
      const bassFlux = bass - this.prevBass;
      this.prevBass = this.prevBass * 0.58 + bass * 0.42;
      const kickAboveBase = kickBand - this.kickBaseline;
      if (
        this.playing &&
        rms > 0.045 &&
        (kickFlux > 0.040 || bassFlux > 0.046) &&
        kickBand > Math.max(0.18, this.kickBaseline * 1.18) &&
        kickAboveBase > 0.036 &&
        nowPerf - this.lastKickAt > 185
      ) {
        this.kickHit = 1.0;
        this.kickPulseId += 1;
        if (this.lastBeatOnsetAt > 0) {
          const ioi = nowPerf - this.lastBeatOnsetAt;
          if (ioi >= 340 && ioi <= 950) {
            this.beatIntervals.push(ioi);
            if (this.beatIntervals.length > 12) this.beatIntervals.shift();
            if (this.trackSource === 'radio' && !(this.radioCurrentTrack && this.radioCurrentTrack.bpmHint) && this.beatIntervals.length >= 6) {
              const sorted = this.beatIntervals.slice().sort((a, b) => a - b);
              const med = sorted[Math.floor(sorted.length / 2)];
              const liveBpm = clamp(Math.round(60000 / med), 68, 172);
              this.bpm += (liveBpm - this.bpm) * 0.18;
            }
          }
        }
        this.lastBeatOnsetAt = nowPerf;
        this.lastKickAt = nowPerf;
        this.lastDrumAt = nowPerf;
        this.onsetHistory.push(nowPerf);
        this.percOnsetHistory.push(nowPerf);
      } else {
        this.kickHit *= Math.pow(0.015, aDt);
      }

      const highFlux = high - this.prevHigh;
      this.prevHigh = this.prevHigh * 0.58 + high * 0.42;
      const highAboveBase = high - this.highBaseline;
      if (
        this.playing &&
        rms > 0.045 &&
        highFlux > 0.048 &&
        high > Math.max(0.12, this.highBaseline * 1.24) &&
        highAboveBase > 0.026 &&
        nowPerf - this.lastSnareAt > 165
      ) {
        this.snareHit = 1.0;
        this.snarePulseId += 1;
        this.lastSnareAt = nowPerf;
        this.lastDrumAt = nowPerf;
        this.percOnsetHistory.push(nowPerf);
      } else {
        this.snareHit *= Math.pow(0.02, aDt);
      }
    }
    this.onsetHistory = this.onsetHistory.filter((t) => nowPerf - t < 3200);
    this.percOnsetHistory = this.percOnsetHistory.filter((t) => nowPerf - t < 3200);

    // Crowd energy dynamics.
    if (this.playing) {
      const songLift = 0.56 + rms * 0.34 + bass * 0.14;
      this.crowdTarget += (songLift - this.crowdTarget) * expAlpha(0.45);
    } else {
      this.crowdTarget += (0.45 - this.crowdTarget) * expAlpha(0.6);
    }
    this.crowdEnergy += (this.crowdTarget - this.crowdEnergy) * expAlpha(2.5);

    // Real-time musical energy, onset density & crowd mood analyzer.
    const instEnergy = clamp(rms * 0.72 + bass * 0.28, 0, 1);
    this.energyAvg += (instEnergy - this.energyAvg) * expAlpha(1.2);
    this.bassAvg += (bass - this.bassAvg) * expAlpha(1.8);
    this.rmsSlow += (rms - this.rmsSlow) * expAlpha(0.16);
    this.rmsMed += (rms - this.rmsMed) * expAlpha(1.5);
    const curKickFlux = kickBand - this.kickBaseline;
    this.percEnergy += (clamp(this.snareHit * 0.65 + high * 0.7, 0, 1) - this.percEnergy) * expAlpha(1.3);
    this.bassModAvg += (clamp(Math.max(0, curKickFlux) * 4.5 + this.kickHit * 0.55, 0, 1) - this.bassModAvg) * expAlpha(1.4);
    this.curKickPunch = clamp((kickBand - this.kickBaseline * 1.12) * 3.8, 0, 1);
    const rawVocalRatio = vocal / (bass + high + 0.08);
    this.vocalRatio += (clamp(rawVocalRatio, 0, 1.5) - this.vocalRatio) * expAlpha(1.6);
    this.curTimeSinceKick = this.lastKickAt > 0 ? (nowPerf - this.lastKickAt) / 1000 : 99;
    const timeSinceDrumSec = this.lastDrumAt > 0 ? (nowPerf - this.lastDrumAt) / 1000 : 99;
    const drumsPerSec = this.percOnsetHistory.length / 3.2;
    const inDropBoost = nowPerf < this.dropBoostUntil;

    const rhythmLocked = this.percOnsetHistory.length >= 2 && timeSinceDrumSec < 1.65 && drumsPerSec >= 0.55;
    const targetBeatPresence = (!this.playing || this.audioActive < 0.22)
      ? 0
      : (inDropBoost && this.audioActive > 0.32
        ? 1.0
        : (rhythmLocked
          ? clamp(0.45 + (drumsPerSec - 0.50) * 0.32 + clamp((this.bassModAvg - 0.04) * 1.8, 0, 0.32), 0, 1)
          : 0));
    this.beatPresence += (targetBeatPresence - this.beatPresence) * expAlpha(targetBeatPresence > this.beatPresence ? 4.8 : 4.2);

    const rmsNorm = clamp((this.rmsMed - 0.05) / 0.24, 0, 1);
    const bassNorm = clamp((this.bassAvg - 0.12) / 0.34, 0, 1);
    const densityNorm = clamp((drumsPerSec - 0.55) / 1.80, 0, 1);
    const bpmNorm = clamp((this.bpm - 90) / 48, 0, 1);
    const punchNorm = clamp(((this.bassModAvg + this.percEnergy) * 0.5 - 0.04) / 0.24, 0, 1);
    let rawHype =
      this.beatPresence < 0.22
        ? clamp(rmsNorm * 0.20 + bassNorm * 0.06, 0, 0.24)
        : clamp(
            0.22 * rmsNorm +
            0.18 * bassNorm +
            0.28 * densityNorm +
            0.16 * punchNorm +
            0.24 * bpmNorm,
            0,
            1
          ) * (0.58 + 0.42 * this.beatPresence);
    if (this.vocalRatio > 0.52 && this.bassAvg < 0.42 && (this.bpm < 118 || this.beatPresence < 0.52)) rawHype *= 0.68;
    if (this.bpm <= 104 && this.bassAvg < 0.46) rawHype *= 0.75;
    rawHype += clamp((this.rmsMed - this.rmsSlow) * 1.2, -0.10, 0.18) * this.beatPresence;
    rawHype = clamp(rawHype, 0, 1);
    if (!this.playing || this.dropState === 'wait' || this.fx.singIt || this.audioActive < 0.15) {
      rawHype = 0.06;
    } else if (inDropBoost && this.audioActive > 0.32) {
      rawHype = Math.max(rawHype, 0.94);
    }
    this.crowdHype += (rawHype - this.crowdHype) * expAlpha(rawHype > this.crowdHype ? 3.2 : 3.0);

    let effectiveHype = this.crowdHype;
    if (this.vibeOverride === 'rnb' || this.vibeOverride === 'chill') {
      effectiveHype = Math.min(this.crowdHype, 0.30);
    } else if (this.vibeOverride === 'country') {
      effectiveHype = Math.min(this.crowdHype, 0.48);
    } else if (this.vibeOverride === 'edm' || this.vibeOverride === 'rock') {
      effectiveHype = (this.audioActive > 0.25 && this.beatPresence > 0.35)
        ? clamp(this.crowdHype * 1.18 + 0.14 * this.beatPresence, 0, 1)
        : Math.min(this.crowdHype, 0.26);
    }
    this.curEffectiveHype = clamp(effectiveHype, 0, 1);
    this.crowdMood = this.curEffectiveHype < 0.30 ? 'chill' : (this.curEffectiveHype < 0.58 ? 'groove' : (this.curEffectiveHype < 0.82 ? 'hype' : 'peak'));

    // Auto-Vibe classifier for lighting palette.
    if (this.trackSource !== 'demo' || this.vibeOverride === 'auto') {
      if (this.playing && rms > 0.04) {
        const titleAcoustic = /\b(country|acoustic|guitar|folk|nashville|whiskey|boots|highway|heartland|ballad|unplugged)\b/i.test(String(this.trackTitle || ''));
        if (titleAcoustic || (this.bpm >= 74 && this.bpm <= 122 && this.vocalRatio > 0.48 && this.bassAvg < 0.50 && this.curEffectiveHype >= 0.22 && this.curEffectiveHype < 0.62 && high < 0.34)) {
          this.autoVibe = 'country';
        } else if (this.curEffectiveHype < 0.32 && this.vocalRatio > 0.42) {
          this.autoVibe = 'rnb';
        } else if (this.curEffectiveHype < 0.38 && this.bpm < 124) {
          this.autoVibe = 'chill';
        } else if (this.bpm >= 124 && this.curEffectiveHype >= 0.54) {
          this.autoVibe = 'edm';
        } else if (this.bpm >= 106 && this.bpm <= 136 && vocal > 0.26 && high > 0.2 && this.curEffectiveHype >= 0.46 && this.trackSource !== 'demo') {
          this.autoVibe = 'rock';
        } else if (this.bpm >= 80 && this.bpm <= 116 && bass >= 0.18) {
          this.autoVibe = 'hiphop';
        } else {
          this.autoVibe = this.curEffectiveHype >= 0.52 ? 'edm' : 'chill';
        }
      }
    }

    // Smooth continuous musical waveform envelope (melodic + vocal + percussive energy).
    const rawWave = (this.playing && this.audioActive > 0.12)
      ? clamp(rms * 0.52 + bass * 0.22 + vocal * 0.24 + lowMid * 0.18, 0, 1)
      : 0;
    this.waveEnergy += (rawWave - this.waveEnergy) * expAlpha(rawWave > this.waveEnergy ? 3.5 : 2.2);

    // Strictly beat- & audio-gated crowd physics drives!
    const beatJumpGate = clamp((this.beatPresence - 0.38) / 0.36, 0, 1) * clamp((this.audioActive - 0.20) / 0.28, 0, 1);
    const targetJump = (!this.playing || this.fx.singIt || this.dropState === 'wait' || beatJumpGate <= 0.01)
      ? 0
      : (inDropBoost ? 0.98 * this.audioActive : (this.curEffectiveHype < 0.42 ? 0 : clamp(0.24 + ((this.curEffectiveHype - 0.42) / 0.38) * 0.76, 0, 1) * beatJumpGate));
    const targetGroove = (!this.playing || this.dropState === 'wait' || this.audioActive < 0.12)
      ? 0
      : this.audioActive * (0.08 + this.beatPresence * (0.28 + clamp(this.curEffectiveHype * 0.78, 0, 0.64)));
    const targetSway = (!this.playing || this.audioActive < 0.10)
      ? 0.06
      : clamp(1.02 - this.curEffectiveHype * 0.85, 0.22, 1.0) * (0.25 + this.audioActive * 0.75);
    const targetLighters = this.fx.singIt
      ? 0.95
      : (this.audioActive < 0.16 ? 0.02 : clamp(0.86 - this.curEffectiveHype * 1.35, 0.03, 0.86) * clamp(this.audioActive * 1.4, 0, 1));

    this.jumpDrive += (targetJump - this.jumpDrive) * expAlpha(targetJump > this.jumpDrive ? 4.8 : 5.2);
    this.grooveDrive += (targetGroove - this.grooveDrive) * expAlpha(3.4);
    this.swayDrive += (targetSway - this.swayDrive) * expAlpha(2.5);
    this.lighterDrive += (targetLighters - this.lighterDrive) * expAlpha(1.9);
  }

  // ---- 60 FPS Telemetry & Auto-Vibe Classifier ----
  getTelemetry() {
    const nowPerf = performance.now();
    const elapsedSec = (nowPerf - this.lastFrameTime) / 1000;
    const dt = clamp(elapsedSec, 0.001, 0.1);
    this.lastFrameTime = nowPerf;

    if (this.initialized && this.analyser && nowPerf - this.lastAnalysisTime >= 30) {
      this.sampleAudioAnalysis();
    }
    const sub = this.curSub;
    const bass = this.curBass;
    const lowMid = this.curLowMid;
    const vocal = this.curVocal;
    const high = this.curHigh;
    const rms = this.curRms;
    const kickPunch = this.curKickPunch;
    const timeSinceKickSec = this.curTimeSinceKick;
    const effectiveHype = this.curEffectiveHype;
    const activeVibe = this.vibeOverride === 'auto' ? this.autoVibe : this.vibeOverride;

    // Beat clock from song position & BPM.
    const pos = this.getSongPosition();
    const beatDur = 60 / clamp(this.bpm, 40, 240);
    const totalBeats = pos / beatDur;
    this.beatPhase = totalBeats % 1;
    this.beatIndex = Math.floor(totalBeats);
    this.barBeat = (this.beatIndex % 4) + 1;

    // Tension charge when holding XY Glass Pad.
    if (this.fx.glassDown && this.dropState === 'build') {
      const chargeRate = clamp(this.bpm / 120, 0.6, 1.5) * 0.26;
      this.tension = clamp(this.tension + dt * chargeRate, 0, 1);
      if (this.ctx && this.riserGain && this.riserFilter) {
        this.riserFilter.frequency.setTargetAtTime(280 + this.tension * 4200 + this.fx.glassX * 1600, this.ctx.currentTime, 0.03);
        this.riserGain.gain.setTargetAtTime(0.04 + this.tension * 0.22, this.ctx.currentTime, 0.03);
      }
      if (this.tension >= 0.995) {
        this.setGlassPad(false, this.fx.glassX, this.fx.glassY);
      }
    }

    // WAIT countdown tracking + auto-recover so music never stays silent forever.
    if (this.dropState === 'wait') {
      const beatMs = beatDur * 1000;
      const elapsedBeats = (nowPerf - this.waitStartedAt) / beatMs;
      this.waitBeatsLeft = Math.max(0, 4 - elapsedBeats);
      if (nowPerf >= this.waitDeadline) {
        this.triggerDropHit();
      }
    }

    // Smooth FX decay.
    this.fireAmount = Math.max(0, this.fireAmount - dt * 0.95);
    this.co2Amount = Math.max(0, this.co2Amount - dt * 0.72);
    this.shockwaveAmount = Math.max(0, this.shockwaveAmount - dt * 1.45);
    this.singItGlow += ((this.fx.singIt ? 1 : 0) - this.singItGlow) * Math.min(1, dt * 5.0);

    // Endless Radio pre-buffer + automatic smooth DJ crossfade into next song!
    if (this.radioMode && this.playing && this.trackSource === 'radio') {
      const deck = this.radioDecks[this.activeRadioDeck];
      if (deck && deck.audio && Number.isFinite(deck.audio.duration) && deck.audio.duration > 10) {
        this.duration = deck.audio.duration;
        const rem = deck.audio.duration - deck.audio.currentTime;
        if (rem <= 14 && !this.radioPreloadedTrack) {
          this.preloadStandbyRadioDeck();
        }
        if (rem <= 4.5 && !this.radioCrossfading) {
          this.nextRadioTrack(4.2);
        }
      }
      // Feed live rolling synthetic CDJ peaks while streaming from Hugging Face.
      if (this.mixPeaks && nowPerf - this.radioPeaksLastAt > 95) {
        this.radioPeaksLastAt = nowPerf;
        const wi = this.radioPeaksWriteIdx % this.mixPeaks.buckets;
        this.mixPeaks.low[wi] = clamp(bass * 1.25, 0.05, 1);
        this.mixPeaks.mid[wi] = clamp((lowMid + vocal) * 0.72, 0.05, 1);
        this.mixPeaks.high[wi] = clamp(high * 1.3, 0.04, 1);
        this.radioPeaksWriteIdx += 1;
      }
    }

    return {
      dt,
      time: nowPerf,
      playing: this.playing,
      pos,
      duration: this.duration,
      bpm: this.bpm,
      beatPhase: this.beatPhase,
      beatIndex: this.beatIndex,
      barBeat: this.barBeat,
      sub,
      bass,
      lowMid,
      vocal,
      high,
      rms,
      kickHit: this.kickHit,
      snareHit: this.snareHit,
      kickPunch,
      audioActive: this.audioActive,
      beatPresence: this.beatPresence,
      kickPulseId: this.kickPulseId,
      snarePulseId: this.snarePulseId,
      timeSinceKick: timeSinceKickSec,
      energyAvg: this.energyAvg,
      waveEnergy: this.waveEnergy,
      rmsSlow: this.rmsSlow,
      rmsMed: this.rmsMed,
      vocalRatio: this.vocalRatio,
      jumpDrive: this.jumpDrive,
      swayDrive: this.swayDrive,
      lighterDrive: this.lighterDrive,
      bandMeters: this.bandMeters,
      channelGains: this.channelGains,
      channelLabels: this.channelLabels,
      fft: this.fftData,
      timeWave: this.timeData,
      peaks: this.mixPeaks,
      trackTitle: this.trackTitle,
      vibe: activeVibe,
      crowdEnergy: this.crowdEnergy,
      crowdHype: effectiveHype,
      crowdMood: this.crowdMood,
      grooveDrive: this.grooveDrive,
      tension: this.tension,
      dropState: this.dropState,
      waitBeatsLeft: this.waitBeatsLeft,
      lastDropResult: this.lastDropResult && (nowPerf - this.lastDropResult.time < 2200) ? this.lastDropResult : null,
      lastCallout: this.lastCallout && (nowPerf - this.lastCallout.time < 1600) ? this.lastCallout : null,
      cleanDrops: this.cleanDrops,
      syncStreak: this.syncStreak,
      singIt: this.fx.singIt,
      singItGlow: this.singItGlow,
      echo: this.fx.echo,
      roll: this.fx.roll,
      sweep: this.fx.sweep,
      glassDown: this.fx.glassDown,
      glassX: this.fx.glassX,
      glassY: this.fx.glassY,
      fireAmount: this.fireAmount,
      co2Amount: this.co2Amount,
      shockwaveAmount: this.shockwaveAmount,
      radioMode: this.radioMode,
      radioCrossfading: this.radioCrossfading,
      visualModuleId: this.activeModId,
      visualModuleName: this.activeModMeta ? this.activeModMeta.name : '',
      visualModuleMix: this.activeModMix,
      visualModuleParams: this.activeModParams
    };
  }

  getMeta() {
    return {
      title: this.trackTitle,
      subtitle: this.trackSubtitle,
      source: this.trackSource,
      sourceId: this.trackSourceId,
      bpm: this.bpm,
      detectedBpm: this.detectedBpm,
      duration: this.duration,
      playing: this.playing,
      mixerMode: this.mixerMode,
      canUseStems: this.stemBuffers.length >= 2,
      channelLabels: this.channelLabels.slice(),
      studioTrackNames: this.studioTrackNames.slice(),
      vibeOverride: this.vibeOverride,
      autoVibe: this.autoVibe,
      recording: this.recording,
      hasRecording: !!this.lastRecorded,
      recordingFilename: this.lastRecorded ? this.lastRecorded.filename : null,
      radioMode: this.radioMode,
      radioInfo: this.radioCatalog.getPoolInfo(),
      visualModuleId: this.activeModId,
      visualModuleName: this.activeModMeta ? this.activeModMeta.name : '',
      visualModuleMix: this.activeModMix
    };
  }
}
