import Tuna from './vendor/tuna.js?v=1.1.3';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : min));
}

function applyParams(effect, params = {}) {
  effect.rate = clamp(params.rate == null ? 0.25 : params.rate, 0.05, 8);
  effect.depth = clamp(params.depth == null ? 70 : params.depth, 0, 100) / 100;
  effect.feedback = clamp(params.feedback == null ? 55 : params.feedback, 0, 90) / 100;
}

function stopLfo(lfo) {
  if (!lfo) return;
  try { lfo.output.onaudioprocess = null; } catch (error) { /* already stopped */ }
  try { lfo.output.disconnect(); } catch (error) { /* already disconnected */ }
}

export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const tuna = new Tuna(context);
  const effect = new tuna.Phaser();
  applyParams(effect, options.params || {});
  input.connect(effect.input);
  effect.output.connect(output);

  return {
    input,
    output,
    update(params) {
      applyParams(effect, params || {});
    },
    destroy() {
      try { input.disconnect(); } catch (error) { /* already disconnected */ }
      try { effect.input.disconnect(); } catch (error) { /* already disconnected */ }
      try { effect.output.disconnect(); } catch (error) { /* already disconnected */ }
      stopLfo(effect.lfoL);
      stopLfo(effect.lfoR);
    }
  };
}
