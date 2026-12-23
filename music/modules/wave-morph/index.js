function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function makeCurve(foldAmount) {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * 2 - 1;
    let y = Math.tanh(x * 1.6);
    if (foldAmount > 0.0001) {
      y = Math.sin(y * (foldAmount * 5 + 1) * Math.PI * 0.5);
    }
    curve[i] = clamp(y, -1, 1);
  }
  return curve;
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const driveGain = context.createGain();
  const shaper = context.createWaveShaper();
  const tone = context.createBiquadFilter();
  const wet = context.createGain();
  const dry = context.createGain();
  const params = { drive: 35, fold: 25, tone: 70, mix: 55 };
  let foldKey = -1;

  shaper.oversample = '2x';
  tone.type = 'lowpass';
  tone.Q.value = 0.85;

  input.connect(driveGain);
  driveGain.connect(shaper);
  shaper.connect(tone);
  tone.connect(wet);
  wet.connect(output);
  input.connect(dry);
  dry.connect(output);

  function update(next = {}) {
    params.drive = clamp(Number(next.drive), 0, 100) || 0;
    params.fold = clamp(Number(next.fold), 0, 100) || 0;
    params.tone = clamp(Number(next.tone), 0, 100) || 0;
    params.mix = clamp(Number(next.mix), 0, 100) || 0;
    driveGain.gain.value = 1 + (params.drive / 100) * 9;
    tone.frequency.value = 1400 + (params.tone / 100) * 13000;
    const mix = clamp(params.mix / 100, 0, 1);
    wet.gain.value = mix * 0.9;
    dry.gain.value = 1 - mix;
    if (params.fold !== foldKey) {
      shaper.curve = makeCurve(params.fold / 100);
      foldKey = params.fold;
    }
  }

  function destroy() {
    for (const node of [input, driveGain, shaper, tone, wet, dry, output]) {
      try { node.disconnect(); } catch (error) { /* already disconnected */ }
    }
  }

  update(options.params || {});
  return { input, output, update, destroy };
}
