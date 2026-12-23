/* part 4 of 5: verdict, score, and the copyable report. */

import { categoryLabel, severityCounts } from './markers.js';

const SEV_LABEL = { critical: 'FLAG', warn: 'REVIEW', info: 'NOTE' };

export function buildVerdict(findings) {
  const c = severityCounts(findings);
  const ai = findings.filter(function (f) { return f.category === 'ai'; });
  const tracker = findings.filter(function (f) { return f.category === 'tracker'; });
  const structural = findings.filter(function (f) { return f.category === 'forensic'; });

  let level = 'clear';
  let headline = 'NO FLAGS';
  let sub = 'No generator, distributor, or tracking marker turned up. ' +
    (c.info ? c.info + ' measured note' + (c.info === 1 ? '' : 's') + ' below — read them before calling a file clean.' : 'The file is ordinary.');

  if (c.critical) {
    level = 'flagged';
    headline = 'FLAGGED';
    const bits = [];
    if (ai.length) bits.push('a generator marker');
    if (tracker.length) bits.push('a content-tracking marker');
    if (structural.length) bits.push('a structural watermark signal');
    sub = 'This file carries ' + bits.join(' and ') + '. Read the evidence below before you publish or licence it.';
  } else if (c.warn >= 2) {
    level = 'review';
    headline = 'REVIEW';
    sub = 'No critical marker, but ' + c.warn + ' warning-level signals. Worth a listen and a second look.';
  } else if (c.warn === 1) {
    level = 'review';
    headline = 'REVIEW';
    sub = 'One warning-level signal. It may be harmless — the evidence below says which.';
  }

  let score = 100;
  findings.forEach(function (f) {
    if (f.severity === 'critical') score -= 26;
    else if (f.severity === 'warn') score -= 8;
    else score -= 2;
  });
  score = Math.max(0, Math.min(100, score));

  return { level: level, headline: headline, sub: sub, score: score, counts: c, aiCount: ai.length, trackerCount: tracker.length };
}

export function coverageChecks(ctx) {
  return [
    { name: 'Container + tag map', ran: !!ctx.parsed, detail: ctx.parsed ? ctx.parsed.container.label + ', ' + ctx.parsed.tags.length + ' tag fields' : 'not run' },
    { name: 'Signature sweep', ran: ctx.signatures != null, detail: ctx.signatures != null ? ctx.signatures.length + ' matches' : 'not run' },
    { name: 'Spectral analysis', ran: !!ctx.metrics, detail: ctx.metrics ? 'cutoff ' + Math.round(ctx.metrics.spectralEdgeHz) + ' Hz' : 'needs a decodable buffer' },
    { name: 'LSB plane probe', ran: !!(ctx.lsb && ctx.lsb.supported), detail: ctx.lsb ? (ctx.lsb.supported ? ctx.lsb.samples.toLocaleString() + ' samples' : ctx.lsb.reason) : 'WAV only' },
    { name: 'Audio fingerprint / watermark decode', ran: false, detail: 'not possible in a browser — no vendor key, and watermarks are designed not to be readable without one' }
  ];
}

function pad(s, n) { s = String(s == null ? '' : s); return s.length >= n ? s : s + ' '.repeat(n - s.length); }
function line(ch, n) { return new Array(n + 1).join(ch); }

export function toText(ctx) {
  const L = [];
  const stamp = new Date().toISOString();
  L.push(line('=', 66));
  L.push('LYGO META WAVE SCAN');
  L.push('BPMfinder.ca/app.html — deep metadata + wave forensics');
  L.push(line('=', 66));
  L.push('File          : ' + (ctx.fileName || '(unnamed)'));
  L.push('Scanned       : ' + stamp);
  L.push('Size          : ' + ctx.sizeLabel);
  L.push('Container     : ' + (ctx.parsed ? ctx.parsed.container.label : 'unknown'));
  if (ctx.metrics) {
    L.push('Audio         : ' + ctx.metrics.sampleRate + ' Hz, ' + ctx.metrics.channels + ' ch, ' +
      ctx.metrics.durationSec.toFixed(2) + ' s');
  }
  if (ctx.bpm) L.push('Tempo         : ' + Number(ctx.bpm).toFixed(1) + ' BPM' + (ctx.confidence != null ? ' (' + Math.round(ctx.confidence * 100) + '% confidence)' : ''));
  L.push('Verdict       : ' + ctx.verdict.headline + ' — score ' + ctx.verdict.score + '/100');
  L.push('');
  L.push('TAG MAP (' + (ctx.parsed ? ctx.parsed.tags.length : 0) + ' fields)');
  L.push(line('-', 66));
  if (ctx.parsed && ctx.parsed.tags.length) {
    ctx.parsed.tags.forEach(function (t) {
      L.push('[' + pad(t.container, 12) + '] ' + pad(t.key, 10) + ' ' + pad(t.label, 22) + ' ' + String(t.value).slice(0, 120));
    });
  } else {
    L.push('(no readable tags in this container)');
  }
  L.push('');
  L.push('AUDIO FORENSICS');
  L.push(line('-', 66));
  if (ctx.metrics) {
    const m = ctx.metrics;
    L.push('Peak / RMS    : ' + m.peakDb.toFixed(2) + ' dBFS / ' + m.rmsDb.toFixed(2) + ' dBFS  (crest ' + m.crestDb.toFixed(1) + ' dB)');
    L.push('DC offset     : ' + (m.dcOffset * 100).toFixed(3) + ' %');
    L.push('Clipping      : ' + m.clipping.toLocaleString() + ' samples');
    L.push('Silence edges : head ' + m.headSilenceSec.toFixed(2) + ' s / tail ' + m.tailSilenceSec.toFixed(2) + ' s');
    L.push('Spectral edge : ' + Math.round(m.spectralEdgeHz) + ' Hz');
    L.push('15-20k energy : ' + (m.highBandRatio * 100).toFixed(3) + ' % of low band, flatness ' + m.flatness15to20k.toFixed(3));
    L.push('>20k energy   : ' + (m.ultraRatio * 100).toFixed(3) + ' %');
    L.push('Stereo corr.  : ' + m.stereoCorrelation.toFixed(3));
  } else {
    L.push('(audio could not be measured)');
  }
  if (ctx.lsb) {
    L.push('LSB plane     : ' + (ctx.lsb.supported
      ? (ctx.lsb.onesRatio * 100).toFixed(1) + '% ones, entropy ' + ctx.lsb.entropyBits.toFixed(2) + ' bits, max autocorr ' + ctx.lsb.maxAutocorrelation.toFixed(2) + ' @ lag ' + ctx.lsb.maxAutocorrLag
      : 'skipped — ' + ctx.lsb.reason));
  }
  L.push('');
  L.push('FINDINGS (' + ctx.findings.length + ')');
  L.push(line('-', 66));
  if (ctx.findings.length) {
    ctx.findings.forEach(function (f) {
      L.push('[' + pad(SEV_LABEL[f.severity] || f.severity, 6) + '] ' + f.name + '  <' + categoryLabel(f.category) + '>');
      L.push('           ' + f.note);
    });
  } else {
    L.push('(none)');
  }
  L.push('');
  L.push('COVERAGE');
  L.push(line('-', 66));
  ctx.coverage.forEach(function (c) {
    L.push((c.ran ? '[x] ' : '[ ] ') + c.name + ' — ' + c.detail);
  });
  if (ctx.parsed && ctx.parsed.notes.length) {
    L.push('');
    L.push('PARSER NOTES');
    L.push(line('-', 66));
    ctx.parsed.notes.forEach(function (n) { L.push('· ' + n); });
  }
  L.push('');
  L.push('READ THIS');
  L.push(line('-', 66));
  L.push('A scan reports what is written in the file and what the waveform measures.');
  L.push('No marker found does not prove a file is original or human-made: most');
  L.push('professional watermarking is inaudible and unreadable without the vendor key.');
  L.push('A marker found is evidence, not a court ruling — it tells you where to look.');
  L.push(line('=', 66));
  return L.join('\n');
}

export function toJSON(ctx) {
  return JSON.stringify({
    tool: 'LYGO Meta Wave Scanner',
    version: ctx.version,
    url: 'https://bpmfinder.ca/app.html',
    scannedAt: new Date().toISOString(),
    file: {
      name: ctx.fileName, sizeBytes: ctx.size, sizeLabel: ctx.sizeLabel,
      type: ctx.fileType,
      container: ctx.parsed ? ctx.parsed.container : null
    },
    tempo: ctx.bpm != null ? { bpm: Number(Number(ctx.bpm).toFixed(2)), confidence: ctx.confidence } : null,
    verdict: {
      level: ctx.verdict.level, headline: ctx.verdict.headline,
      score: ctx.verdict.score, summary: ctx.verdict.sub, counts: ctx.verdict.counts
    },
    tags: ctx.parsed ? ctx.parsed.tags : [],
    audio: ctx.metrics || null,
    lsb: ctx.lsb || null,
    findings: ctx.findings.map(function (f) {
      return { severity: f.severity, category: f.category, categoryLabel: categoryLabel(f.category), name: f.name, note: f.note };
    }),
    coverage: ctx.coverage,
    parserNotes: ctx.parsed ? ctx.parsed.notes : [],
    caveat: 'Absence of markers is not proof of originality. Presence is evidence, not a ruling.'
  }, null, 2);
}
