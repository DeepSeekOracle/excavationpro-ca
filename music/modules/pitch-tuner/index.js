import { PitchDetector } from './vendor/pitchy.js';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function noteFor(frequency) {
  const midi = 69 + 12 * Math.log2(frequency / 440);
  const nearest = Math.round(midi);
  const cents = Math.round((midi - nearest) * 100);
  const name = `${NOTE_NAMES[((nearest % 12) + 12) % 12]}${Math.floor(nearest / 12) - 1}`;
  return { name, cents };
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const analyser = context.createAnalyser();
  const detector = PitchDetector.forFloat32Array(2048);
  const samples = new Float32Array(analyser.fftSize);
  const params = { clarity: 0.8 };

  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.35;
  input.connect(analyser);
  input.connect(output);

  function update(next = {}) {
    params.clarity = clamp(Number(next.clarity), 0.5, 0.98) || 0.8;
  }

  function read() {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
    const rms = Math.sqrt(sum / samples.length);
    if (rms < 0.004) return { label: '—', detail: 'Listening for a note', active: false };
    const [frequency, clarity] = detector.findPitch(samples, context.sampleRate);
    if (!frequency || clarity < params.clarity) {
      return { label: '—', detail: 'No clear note', active: false, clarity };
    }
    const { name, cents } = noteFor(frequency);
    return {
      label: name,
      detail: `${frequency.toFixed(1)} Hz · ${cents >= 0 ? '+' : ''}${cents}¢`,
      active: true,
      clarity
    };
  }

  function destroy() {
    for (const node of [input, analyser, output]) {
      try { node.disconnect(); } catch (error) { /* already disconnected */ }
    }
  }

  update(options.params || {});
  return { input, output, update, read, destroy };
}
