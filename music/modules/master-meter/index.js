function decibels(value) {
  return value > 0 ? 20 * Math.log10(value) : -90;
}

export function createInstance(context) {
  const input = context.createGain();
  const output = context.createGain();
  input.channelCount = 2;
  input.channelCountMode = 'explicit';
  input.channelInterpretation = 'speakers';

  const splitter = context.createChannelSplitter(2);
  const left = context.createAnalyser();
  const right = context.createAnalyser();
  left.fftSize = 2048;
  right.fftSize = 2048;
  left.smoothingTimeConstant = 0.2;
  right.smoothingTimeConstant = 0.2;

  input.connect(output);
  input.connect(splitter);
  splitter.connect(left, 0);
  splitter.connect(right, 1);

  const leftData = new Float32Array(left.fftSize);
  const rightData = new Float32Array(right.fftSize);

  function read() {
    left.getFloatTimeDomainData(leftData);
    right.getFloatTimeDomainData(rightData);
    let sumL = 0;
    let sumR = 0;
    let sumLL = 0;
    let sumRR = 0;
    let sumLR = 0;
    let peak = 0;
    const length = leftData.length;
    for (let i = 0; i < length; i += 1) {
      const l = leftData[i];
      const r = rightData[i];
      sumL += l;
      sumR += r;
      sumLL += l * l;
      sumRR += r * r;
      sumLR += l * r;
      const absL = Math.abs(l);
      const absR = Math.abs(r);
      if (absL > peak) peak = absL;
      if (absR > peak) peak = absR;
    }
    const rms = Math.sqrt((sumLL + sumRR) / (length * 2));
    if (rms < 0.00045) {
      return { label: '—', detail: 'No signal', active: false };
    }
    const meanL = sumL / length;
    const meanR = sumR / length;
    const varL = sumLL / length - meanL * meanL;
    const varR = sumRR / length - meanR * meanR;
    const covariance = sumLR / length - meanL * meanR;
    const correlation = varL > 1e-9 && varR > 1e-9
      ? covariance / Math.sqrt(varL * varR)
      : 0;
    const clippedCorrelation = Math.max(-1, Math.min(1, correlation));
    const peakDb = decibels(peak);
    const crest = decibels(peak / rms);
    const sign = clippedCorrelation >= 0 ? '+' : '';
    return {
      label: `${decibels(rms).toFixed(1)} dB`,
      detail: `RMS · peak ${peakDb.toFixed(1)} dBFS · crest ${crest.toFixed(1)} dB · stereo ${sign}${clippedCorrelation.toFixed(2)}`,
      active: true
    };
  }

  return {
    input,
    output,
    read,
    destroy() {
      try { input.disconnect(); } catch (error) { /* already disconnected */ }
      try { output.disconnect(); } catch (error) { /* already disconnected */ }
      try { splitter.disconnect(); } catch (error) { /* already disconnected */ }
      try { left.disconnect(); } catch (error) { /* already disconnected */ }
      try { right.disconnect(); } catch (error) { /* already disconnected */ }
    }
  };
}
