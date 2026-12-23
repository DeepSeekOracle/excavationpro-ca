function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const highpass = context.createBiquadFilter();
  const lowShelf = context.createBiquadFilter();
  const presence = context.createBiquadFilter();
  const air = context.createBiquadFilter();
  const comp = context.createDynamicsCompressor();
  const makeup = context.createGain();
  const params = {
    presence: 3.5,
    air: 2.5,
    warmth: 0,
    compression: 55
  };

  highpass.type = 'highpass';
  highpass.frequency.value = 80;
  highpass.Q.value = 0.7;
  lowShelf.type = 'lowshelf';
  lowShelf.frequency.value = 180;
  presence.type = 'peaking';
  presence.frequency.value = 3200;
  presence.Q.value = 0.85;
  air.type = 'highshelf';
  air.frequency.value = 9000;
  comp.knee.value = 10;
  comp.attack.value = 0.006;
  comp.release.value = 0.16;

  input.connect(highpass);
  highpass.connect(lowShelf);
  lowShelf.connect(presence);
  presence.connect(air);
  air.connect(comp);
  comp.connect(makeup);
  makeup.connect(output);

  function update(next = {}) {
    params.presence = clamp(Number(next.presence), 0, 12) || 0;
    params.air = clamp(Number(next.air), 0, 12) || 0;
    params.warmth = clamp(Number(next.warmth), -6, 6) || 0;
    params.compression = clamp(Number(next.compression), 0, 100) || 0;
    presence.gain.value = params.presence;
    air.gain.value = params.air;
    lowShelf.gain.value = params.warmth;
    const amount = params.compression / 100;
    comp.threshold.value = -14 - amount * 18;
    comp.ratio.value = 1 + amount * 4;
    makeup.gain.value = 0.9 + amount * 0.08;
  }

  function destroy() {
    for (const node of [input, highpass, lowShelf, presence, air, comp, makeup, output]) {
      try { node.disconnect(); } catch (error) { /* already disconnected */ }
    }
  }

  update(options.params || {});
  return { input, output, update, destroy };
}
