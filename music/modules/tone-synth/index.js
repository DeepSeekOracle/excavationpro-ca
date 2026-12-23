const KEY_OFFSETS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ENGINES = new Set(['keys', 'pad', 'bass', 'drums']);
const ENGINE_NAMES = { keys: 'Keys', pad: 'Pad', bass: 'Bass', drums: 'Drums' };

let toneLoadPromise = null;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : min));
}

function toneUrl() {
  return new URL('./vendor/Tone.js', import.meta.url).href;
}

function loadTone() {
  if (window.Tone) return Promise.resolve(window.Tone);
  if (!toneLoadPromise) {
    toneLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${toneUrl()}?v=15.1.22`;
      script.async = true;
      script.onload = () => {
        if (window.Tone) resolve(window.Tone);
        else {
          toneLoadPromise = null;
          reject(new Error('Tone.js loaded but did not initialize.'));
        }
      };
      script.onerror = () => {
        toneLoadPromise = null;
        reject(new Error('Tone.js could not be loaded from the add-on folder.'));
      };
      document.head.appendChild(script);
    });
  }
  return toneLoadPromise;
}

function midiHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function spaceDelay(Tone, stepSeconds, space) {
  const wet = clamp(space, 0, 100) / 100 * 0.35;
  return new Tone.FeedbackDelay({
    delayTime: Math.max(0.04, stepSeconds),
    feedback: 0.22,
    wet
  }).toDestination();
}

function renderKeys(Tone, destination, rootMidi, steps, stepSeconds) {
  const synth = new Tone.PolySynth(Tone.Synth, {
    volume: -13,
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.008, decay: 0.18, sustain: 0.28, release: 0.3 }
  }).connect(destination);
  const arpeggio = [0, 4, 7, 12, 7, 4, 0, 7];
  for (let step = 0; step < steps; step += 1) {
    const semitones = arpeggio[step % arpeggio.length];
    synth.triggerAttackRelease(midiHz(rootMidi + semitones), stepSeconds * 0.82, step * stepSeconds);
  }
}

function renderPad(Tone, destination, rootMidi, duration) {
  const filter = new Tone.Filter(1200, 'lowpass').connect(destination);
  const synth = new Tone.PolySynth(Tone.Synth, {
    volume: -21,
    oscillator: { type: 'fatsawtooth', count: 2, spread: 20 },
    envelope: { attack: 0.35, decay: 0.25, sustain: 0.55, release: 0.7 }
  }).connect(filter);
  const chord = [0, 7, 12, 16].map((semitones) => midiHz(rootMidi + semitones));
  synth.triggerAttackRelease(chord, Math.max(0.1, duration * 0.97), 0.02);
}

function renderBass(Tone, destination, rootMidi, steps, stepSeconds) {
  const synth = new Tone.MonoSynth({
    volume: -10,
    oscillator: { type: 'sawtooth' },
    filter: { Q: 1, type: 'lowpass', rolloff: -24 },
    envelope: { attack: 0.005, decay: 0.2, sustain: 0.35, release: 0.15 },
    filterEnvelope: {
      attack: 0.001,
      decay: 0.18,
      sustain: 0.25,
      release: 0.2,
      baseFrequency: 90,
      octaves: 2.2
    }
  }).connect(destination);
  const pattern = [0, 0, 7, 0, 0, 7, 10, 7];
  for (let step = 0; step < steps; step += 1) {
    const semitones = pattern[step % pattern.length];
    synth.triggerAttackRelease(midiHz(rootMidi + semitones), stepSeconds * 0.76, step * stepSeconds);
  }
}

function renderDrums(Tone, destination, steps, stepSeconds) {
  const kick = new Tone.MembraneSynth({
    volume: -9,
    pitchDecay: 0.045,
    octaves: 4,
    oscillator: { type: 'sine' },
    envelope: { attack: 0.001, decay: 0.32, sustain: 0.012, release: 0.1 }
  }).connect(destination);
  const snare = new Tone.NoiseSynth({
    volume: -17,
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.14, sustain: 0, release: 0.03 }
  }).connect(destination);
  const hat = new Tone.MetalSynth({
    volume: -26,
    frequency: 240,
    harmonicity: 5.1,
    modulationIndex: 32,
    resonance: 6000,
    octaves: 1.5,
    envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.012 }
  }).connect(destination);
  for (let step = 0; step < steps; step += 1) {
    const time = step * stepSeconds;
    if (step % 2 === 0) kick.triggerAttackRelease('C1', 0.03, time);
    if (step % 4 === 2) snare.triggerAttackRelease(0.12, time);
    hat.triggerAttackRelease('C6', 0.025, time, step % 2 ? 0.22 : 0.34);
  }
}

export async function generate(options = {}) {
  const sampleRate = clamp(options.sampleRate || 48000, 8000, 192000);
  const bpm = clamp(options.bpm || 96, 30, 300);
  const beatsPerBar = clamp(options.beatsPerBar || 4, 1, 16);
  const params = options.params || {};
  const engine = ENGINES.has(params.engine) ? params.engine : 'keys';
  const key = Object.prototype.hasOwnProperty.call(KEY_OFFSETS, params.key) ? params.key : 'C';
  const space = clamp(params.space == null ? 30 : params.space, 0, 100);
  const duration = (60 / bpm) * beatsPerBar;
  const steps = Math.max(1, Math.round(beatsPerBar * 2));
  const stepSeconds = duration / steps;
  const offset = KEY_OFFSETS[key];
  const rootMidi = engine === 'pad' ? 48 + offset : engine === 'bass' ? 36 + offset : 60 + offset;

  const Tone = await loadTone();
  if (!Tone || typeof Tone.Offline !== 'function') throw new Error('Tone.js offline rendering is unavailable.');

  const rendered = await Tone.Offline(async () => {
    const destination = spaceDelay(Tone, stepSeconds, space);
    if (engine === 'keys') renderKeys(Tone, destination, rootMidi, steps, stepSeconds);
    else if (engine === 'pad') renderPad(Tone, destination, rootMidi, duration);
    else if (engine === 'bass') renderBass(Tone, destination, rootMidi, steps, stepSeconds);
    else renderDrums(Tone, destination, steps, stepSeconds);
  }, duration, 2, sampleRate);

  let buffer = rendered.get();
  const frames = Math.max(1, Math.round(duration * sampleRate));
  if (buffer.length > frames) buffer = buffer.slice(0, frames);
  if (!buffer || buffer.length < 1) throw new Error('Tone.js returned an empty render.');

  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let frame = 0; frame < data.length; frame += 1) peak = Math.max(peak, Math.abs(data[frame]));
  }
  if (peak > 0.96) {
    const scale = 0.9 / peak;
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let frame = 0; frame < data.length; frame += 1) data[frame] *= scale;
    }
  }

  return {
    buffer,
    name: 'Tone Synth',
    clipName: `Tone Synth · ${ENGINE_NAMES[engine]} · 1 bar`,
    originDetail: `Tone.js 15 · ${ENGINE_NAMES[engine]} engine`
  };
}
