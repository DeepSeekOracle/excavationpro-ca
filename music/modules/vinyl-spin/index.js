function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const highpass = context.createBiquadFilter();
  const lowpass = context.createBiquadFilter();
  const preGain = context.createGain();
  const shaper = context.createWaveShaper();
  const postGain = context.createGain();
  const delay = context.createDelay(0.06);
  const wowOsc = context.createOscillator();
  const flutterOsc = context.createOscillator();
  const wowDepth = context.createGain();
  const flutterDepth = context.createGain();
  const params = { tone: 45, wow: 28, flutter: 18, drive: 22 };
  const curve = new Float32Array(2048);

  for (let i = 0; i < curve.length; i += 1) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 2.1) / Math.tanh(2.1);
  }

  highpass.type = 'highpass';
  highpass.frequency.value = 45;
  highpass.Q.value = 0.7;
  lowpass.type = 'lowpass';
  lowpass.Q.value = 0.75;
  shaper.curve = curve;
  shaper.oversample = '2x';
  delay.delayTime.value = 0.014;
  wowOsc.type = 'sine';
  wowOsc.frequency.value = 0.55;
  flutterOsc.type = 'sine';
  flutterOsc.frequency.value = 6.4;
  wowDepth.gain.value = 0.00095;
  flutterDepth.gain.value = 0.00012;

  input.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(preGain);
  preGain.connect(shaper);
  shaper.connect(postGain);
  postGain.connect(delay);
  delay.connect(output);
  wowOsc.connect(wowDepth);
  flutterOsc.connect(flutterDepth);
  wowDepth.connect(delay.delayTime);
  flutterDepth.connect(delay.delayTime);
  wowOsc.start(0);
  flutterOsc.start(0);

  function update(next = {}) {
    params.tone = clamp(Number(next.tone), 0, 100) || 0;
    params.wow = clamp(Number(next.wow), 0, 100) || 0;
    params.flutter = clamp(Number(next.flutter), 0, 100) || 0;
    params.drive = clamp(Number(next.drive), 0, 100) || 0;
    lowpass.frequency.value = 13000 * Math.pow(0.16, params.tone / 100);
    wowDepth.gain.value = (params.wow / 100) * 0.0034;
    flutterDepth.gain.value = (params.flutter / 100) * 0.0006;
    preGain.gain.value = 1 + (params.drive / 100) * 3;
    postGain.gain.value = 1 / (1 + (params.drive / 100) * 1.2);
  }

  function destroy() {
    for (const osc of [wowOsc, flutterOsc]) {
      try { osc.stop(); } catch (error) { /* already stopped */ }
    }
    for (const node of [input, highpass, lowpass, preGain, shaper, postGain, delay, wowOsc, flutterOsc, wowDepth, flutterDepth, output]) {
      try { node.disconnect(); } catch (error) { /* already disconnected */ }
    }
  }

  update(options.params || {});
  return { input, output, update, destroy };
}
