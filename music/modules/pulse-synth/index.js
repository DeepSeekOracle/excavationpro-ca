function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

const PATTERNS = {
  8: [0, 7, 12, 7, 0, 7, 15, 7],
  16: [0, 0, 7, 0, 12, 7, 0, 7, 0, 3, 7, 10, 12, 10, 7, 3]
};

const ROOT_HZ = 110;
const WAVES = new Set(['sawtooth', 'square', 'triangle', 'sine']);

export async function generate(options = {}) {
  const sampleRate = clamp(Number(options.sampleRate) || 48000, 8000, 192000);
  const bpm = clamp(Number(options.bpm) || 96, 30, 300);
  const beatsPerBar = clamp(Number(options.beatsPerBar) || 4, 1, 16);
  const params = options.params || {};
  const wave = WAVES.has(params.wave) ? params.wave : 'sawtooth';
  const divisions = String(params.division) === '16' ? 16 : 8;
  const cutoff = clamp(Number(params.cutoff) || 1800, 300, 8000);
  const detune = clamp(Number(params.detune) || 0, 0, 40);
  const duration = (60 / bpm) * beatsPerBar;
  const steps = PATTERNS[divisions];
  const stepDuration = duration / steps.length;
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) throw new Error('This browser cannot render modules offline.');
  const context = new Offline(2, Math.max(1, Math.ceil(duration * sampleRate)), sampleRate);
  const master = context.createGain();
  master.gain.value = 0.24;
  master.connect(context.destination);

  for (let index = 0; index < steps.length; index += 1) {
    const start = index * stepDuration;
    const semitones = steps[index];
    const frequency = ROOT_HZ * Math.pow(2, semitones / 12);
    const end = Math.min(duration, start + stepDuration * 0.92);
    const envelope = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 1.8;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(0.5, start + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, Math.max(start + 0.02, end - 0.004));
    filter.connect(envelope);
    envelope.connect(master);
    for (const shift of [-detune, detune]) {
      const osc = context.createOscillator();
      osc.type = wave;
      osc.frequency.value = frequency;
      osc.detune.value = shift;
      osc.connect(filter);
      osc.start(start);
      osc.stop(Math.min(duration, end + 0.01));
    }
  }

  const buffer = await context.startRendering();
  return {
    buffer,
    name: 'Pulse Synth',
    clipName: 'Pulse Synth · 1 bar',
    originDetail: 'Pulse Synth module'
  };
}
