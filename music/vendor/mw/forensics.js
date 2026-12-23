/* part 3 of 5: audio-domain forensics.
 * Everything here is measured from the decoded samples — no metadata involved.
 * These measures describe the FILE. They cannot prove who made it.
 */

const FFT_N = 4096;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

function avgSpectrum(chan, start, n) {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    re[i] = (chan[start + i] || 0) * w;
  }
  fft(re, im);
  const mag = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
  return mag;
}

export function analyzeBuffer(buffer) {
  const sr = buffer.sampleRate;
  const channels = buffer.numberOfChannels;
  const L = buffer.getChannelData(0);
  const R = channels > 1 ? buffer.getChannelData(1) : null;
  const n = L.length;

  let peak = 0, sumSq = 0, sum = 0, clip = 0;
  for (let i = 0; i < n; i++) {
    const v = L[i];
    const a = v < 0 ? -v : v;
    if (a > peak) peak = a;
    sumSq += v * v;
    sum += v;
    if (a >= 0.999) clip++;
  }
  if (R) {
    for (let i = 0; i < n; i++) {
      const a = R[i] < 0 ? -R[i] : R[i];
      if (a > peak) peak = a;
      if (a >= 0.999) clip++;
    }
  }
  const rms = Math.sqrt(sumSq / Math.max(1, n));
  const db = function (x) { return x > 0 ? 20 * Math.log10(x) : -140; };

  // silence at head and tail
  const silentAt = function (dir) {
    const step = 1;
    let i = dir > 0 ? 0 : n - 1;
    let count = 0;
    while (dir > 0 ? i < n : i >= 0) {
      if (Math.abs(L[i]) > 1e-4) break;
      count++; i += step * dir;
    }
    return count / sr;
  };

  // spectral average across the track
  const windows = 8;
  const spec = new Float64Array(FFT_N / 2);
  let used = 0;
  for (let w = 0; w < windows; w++) {
    const start = Math.floor((n - FFT_N) * (w / Math.max(1, windows - 1)));
    if (start < 0) break;
    const m = avgSpectrum(L, start, FFT_N);
    for (let i = 0; i < m.length; i++) spec[i] += m[i];
    used++;
  }
  let maxMag = 0;
  if (used) for (let i = 0; i < spec.length; i++) { spec[i] /= used; if (spec[i] > maxMag) maxMag = spec[i]; }

  const binHz = sr / FFT_N;
  const bandEnergy = function (f0, f1) {
    let e = 0;
    const a = Math.max(1, Math.floor(f0 / binHz));
    const b = Math.min(spec.length - 1, Math.ceil(f1 / binHz));
    for (let i = a; i <= b; i++) e += spec[i] * spec[i];
    return e;
  };
  const total = bandEnergy(20, sr / 2);
  const lowTotal = bandEnergy(20, 16000) || 1e-20;

  // spectral edge: highest frequency still carrying meaningful energy
  let edge = 0;
  const threshold = maxMag * 0.0025;
  for (let i = spec.length - 1; i > 4; i--) {
    if (spec[i] > threshold) { edge = i * binHz; break; }
  }

  // spectral flatness in the 15-20 kHz band (noise injected by some watermarkers)
  let logSum = 0, linSum = 0, count = 0;
  const fa = Math.floor(15000 / binHz), fb = Math.min(spec.length - 1, Math.floor(20000 / binHz));
  for (let i = fa; i <= fb; i++) {
    const v = Math.max(spec[i], 1e-12);
    logSum += Math.log(v); linSum += v; count++;
  }
  const flatness = count ? Math.exp(logSum / count) / (linSum / count) : 0;

  // stereo image
  let corr = 1;
  if (R) {
    let sl = 0, sr2 = 0, sll = 0, srr = 0;
    const step = Math.max(1, Math.floor(n / 200000));
    let cnt = 0;
    for (let i = 0; i < n; i += step) {
      const a = L[i], b = R[i];
      sl += a; sr2 += b; sll += a * a; srr += b * b;
      cnt++;
    }
    // Pearson on the decimated signal
    let num = 0, da = 0, db2 = 0;
    for (let i = 0; i < n; i += step) {
      const a = L[i], b = R[i];
      num += a * b; da += a * a; db2 += b * b;
    }
    corr = num / (Math.sqrt(da * db2) || 1);
  }

  // high-band energy ratio and ultrasonic content
  const high = bandEnergy(16000, Math.min(20000, sr / 2));
  const ultra = sr > 40000 ? bandEnergy(20000, sr / 2) : 0;
  const highRatio = high / lowTotal;
  const ultraRatio = ultra / lowTotal;

  return {
    sampleRate: sr,
    channels: channels,
    frames: n,
    durationSec: n / sr,
    peak: peak,
    peakDb: db(peak),
    rms: rms,
    rmsDb: db(rms),
    crestDb: db(peak) - db(rms),
    dcOffset: sum / Math.max(1, n),
    clipping: clip,
    headSilenceSec: silentAt(1),
    tailSilenceSec: silentAt(-1),
    spectralEdgeHz: edge,
    totalEnergy: total,
    midBandEnergy: bandEnergy(8000, Math.min(16000, sr / 2)),
    highBandRatio: highRatio,
    ultraRatio: ultraRatio,
    flatness15to20k: flatness,
    stereoCorrelation: corr
  };
}

/* ------------------------------------------------------------- WAV LSB plane */

export function wavLsbProbe(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = function (o) { return dv.getUint32(o, true); };
  if (dv.byteLength < 44) return null;
  let p = 12, fmt = null, dataOff = -1, dataLen = 0;
  while (p + 8 <= dv.byteLength) {
    let id = '';
    for (let i = 0; i < 4; i++) id += String.fromCharCode(dv.getUint8(p + i));
    const size = u32(p + 4);
    const s = p + 8;
    if (id === 'fmt ') {
      fmt = { audioFormat: dv.getUint16(s, true), channels: dv.getUint16(s + 2, true), sampleRate: u32(s + 4), bits: dv.getUint16(s + 14, true) };
    } else if (id === 'data') {
      dataOff = s; dataLen = Math.min(size, dv.byteLength - s);
    }
    p = s + size + (size % 2);
  }
  if (!fmt || dataOff < 0) return null;
  if (fmt.audioFormat !== 1 || fmt.bits !== 16) {
    return { supported: false, reason: 'LSB analysis needs 16-bit PCM WAV (this is ' + fmt.bits + '-bit, format ' + fmt.audioFormat + ').' };
  }
  // Silence has no dither, so a quiet track would fake a "constant LSB" result.
  // Only samples above -54 dBFS carry a meaningful low bit.
  const total = Math.min(Math.floor(dataLen / 2), 4000000);
  const bits = [];
  const bits1 = [];
  let ones = 0;
  for (let i = 0; i < total && bits.length < 2000000; i++) {
    const v = dv.getInt16(dataOff + i * 2, true);
    if (v <= 64 && v >= -64) continue;
    const bit = v & 1;
    bits.push(bit);
    bits1.push((v >> 1) & 1);
    ones += bit;
  }
  const samples = bits.length;
  if (samples < 2000) {
    return { supported: false, reason: 'not enough non-silent audio to test the low bit (' + samples + ' samples)' };
  }
  const p1 = ones / samples;
  const entropy = -(p1 * Math.log2(p1 || 1e-12) + (1 - p1) * Math.log2((1 - p1) || 1e-12));
  let maxAc = 0, maxLag = 0;
  const lags = [1, 2, 3, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096];
  for (let li = 0; li < lags.length; li++) {
    const lag = lags[li];
    if (lag >= samples / 2) continue;
    let same = 0, tot = 0;
    for (let i = 0; i + lag < samples; i += 1 + (samples > 400000 ? 3 : 0)) {
      if (bits[i] === bits[i + lag]) same++;
      tot++;
    }
    const ac = (same / tot) * 2 - 1;
    if (Math.abs(ac) > Math.abs(maxAc)) { maxAc = ac; maxLag = lag; }
  }
  // Control: the second-lowest bit. A real waveform correlates in every low
  // bit at the same lag; a written LSB pattern only structures bit 0.
  let acNext = 0;
  if (maxLag > 0) {
    let same = 0, tot = 0;
    for (let i = 0; i + maxLag < samples; i += 1 + (samples > 400000 ? 3 : 0)) {
      if (bits1[i] === bits1[i + maxLag]) same++;
      tot++;
    }
    acNext = tot ? (same / tot) * 2 - 1 : 0;
  }

  return {
    supported: true, samples: samples, onesRatio: p1, entropyBits: entropy,
    maxAutocorrelation: maxAc, maxAutocorrLag: maxLag,
    nextBitAutocorrelation: acNext,
    sampleRate: fmt.sampleRate, channels: fmt.channels
  };
}

/* ------------------------------------------------------------- findings */

export function forensicFindings(m, lsb) {
  const out = [];
  // The LSB probe reads bytes, not samples, so it still counts when the audio
  // could not be decoded (a corrupt WAV is exactly when you want it).
  m = m || {};
  if (!lsb && !m.sampleRate) return out;

  const edge = m.spectralEdgeHz;
  const midBandShare = m.totalEnergy > 0 ? (m.midBandEnergy / m.totalEnergy) : 0;
  if (edge > 0 && m.sampleRate >= 44100) {
    if (edge > 10000 && edge < 16500 && midBandShare > 0.02) {
      out.push({ id: 'audio:cutoff-low', name: 'Hard spectral cutoff at ' + Math.round(edge / 100) / 10 + ' kHz', category: 'encoder', severity: 'warn',
        note: 'A brick wall below 16.5 kHz is the signature of a low-bitrate lossy encode (roughly 96-128 kbps MP3/AAC). The audio was re-encoded after it was made.' });
    } else if (edge > 10000 && edge < 19000 && midBandShare > 0.02) {
      out.push({ id: 'audio:cutoff-mid', name: 'Spectral cutoff at ' + Math.round(edge / 100) / 10 + ' kHz', category: 'encoder', severity: 'info',
        note: 'Common for 160-192 kbps MP3 or AAC. Not evidence of anything else — just the encode ceiling.' });
    } else if (edge > 21000 && m.sampleRate >= 48000 && midBandShare > 0.02) {
      out.push({ id: 'audio:cutoff-high', name: 'Full-band content to ' + Math.round(edge / 100) / 10 + ' kHz', category: 'encoder', severity: 'info',
        note: 'Content survives near Nyquist — consistent with a lossless master or a high-bitrate encode.' });
    }
  }

  if (m.headSilenceSec > 0.4 || m.tailSilenceSec > 0.4) {
    out.push({ id: 'audio:silence', name: 'Long digital silence at the edges', category: 'export', severity: 'info',
      note: 'Head ' + m.headSilenceSec.toFixed(2) + ' s, tail ' + m.tailSilenceSec.toFixed(2) + ' s of exact silence. Generated and batch-rendered files often carry fixed padding; a hand edit usually trims it.' });
  }

  if (m.dcOffset > 0.0015 || m.dcOffset < -0.0015) {
    out.push({ id: 'audio:dc', name: 'DC offset ' + (m.dcOffset * 100).toFixed(2) + '%', category: 'processing', severity: 'info',
      note: 'The waveform sits off centre. Common after cheap processing or a bad render; inaudible in most cases but it eats headroom.' });
  }

  if (m.clipping > 0) {
    out.push({ id: 'audio:clip', name: m.clipping.toLocaleString() + ' clipped samples', category: 'processing', severity: 'warn',
      note: 'Samples at full scale. Either the master was pushed into a limiter or the export was normalised destructively.' });
  }

  if (m.crestDb < 7) {
    out.push({ id: 'audio:loud', name: 'Crest factor ' + m.crestDb.toFixed(1) + ' dB', category: 'processing', severity: 'info',
      note: 'Very dense. Streaming-loud master; the dynamics have already been spent.' });
  }

  if (m.channels > 1 && m.stereoCorrelation > 0.995) {
    out.push({ id: 'audio:mono', name: 'Channels are effectively identical', category: 'processing', severity: 'info',
      note: 'Correlation ' + m.stereoCorrelation.toFixed(3) + ' — this is mono presented as stereo.' });
  }

  if (m.sampleRate >= 44100 && m.ultraRatio > 0.02) {
    out.push({ id: 'audio:ultra', name: 'Unusual energy above 20 kHz', category: 'forensic', severity: 'warn',
      note: 'Some watermark and upscaler chains park energy above the audible band. Ratio ' + (m.ultraRatio * 100).toFixed(1) + '% of the low-band energy. Most real masters are near zero here.' });
  }

  if (m.flatness15to20k > 0.2 && m.highBandRatio > 0.01) {
    out.push({ id: 'audio:flat-high', name: 'Noise-like high band', category: 'forensic', severity: 'warn',
      note: 'The 15-20 kHz band is unusually flat (flatness ' + m.flatness15to20k.toFixed(3) + '). A noise-shaped encode does this; so do some watermarkers. Listen before you believe it.' });
  }

  if (lsb && lsb.supported) {
    if (lsb.onesRatio > 0.985 || lsb.onesRatio < 0.015) {
      out.push({ id: 'audio:lsb-bias', name: 'Lowest bit is almost constant', category: 'forensic', severity: 'warn',
        note: (lsb.onesRatio * 100).toFixed(1) + '% ones across ' + lsb.samples.toLocaleString() + ' samples. Real audio dithers this plane; a constant plane means the bit depth was truncated, or something wrote into it.' });
    }
    if (Math.abs(lsb.maxAutocorrelation) > 0.5) {
      if (Math.abs(lsb.nextBitAutocorrelation || 0) > 0.35) {
        // the plane above is just as periodic, so this is the waveform, not a payload
        out.push({ id: 'audio:lsb-tonal', name: 'Low-bit periodicity follows the waveform', category: 'forensic', severity: 'info',
          note: 'The lowest bit repeats at lag ' + lsb.maxAutocorrLag + ' (correlation ' + lsb.maxAutocorrelation.toFixed(2) + '), but so does the next bit (' + lsb.nextBitAutocorrelation.toFixed(2) + '). Tonal or synthetic material does this. Not a watermark by itself.' });
      } else {
        out.push({ id: 'audio:lsb-periodic', name: 'Repeating pattern in the lowest bit', category: 'forensic', severity: 'critical',
          note: 'Correlation ' + lsb.maxAutocorrelation.toFixed(2) + ' at a lag of ' + lsb.maxAutocorrLag + ' samples in the lowest bit, while the next bit stays at ' + (lsb.nextBitAutocorrelation || 0).toFixed(2) + '. Only the LSB plane is structured — the classic shape of an LSB watermark or steganography payload.' });
      }
    }
    if (lsb.entropyBits < 0.6) {
      out.push({ id: 'audio:lsb-entropy', name: 'Low entropy in the LSB plane', category: 'forensic', severity: 'info',
        note: 'Entropy ' + lsb.entropyBits.toFixed(2) + ' bits. The bit plane is far more orderly than dither would leave it.' });
    }
  }

  return out;
}
