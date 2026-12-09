/* LYGO / BPMfinder — DEEP META WAVE SCANNER
 * Orchestrator. Ties the parsers, the signature sweep, the waveform forensics,
 * the verdict, and the report panel together.
 */

import { parseAll, fmtBytes } from './parse.js';
import { scanByteSignatures, scanTags, mergeFindings } from './markers.js';
import { analyzeBuffer, wavLsbProbe, forensicFindings } from './forensics.js';
import { buildVerdict, coverageChecks } from './report.js';
import { createUI } from './ui.js';

export const VERSION = '1.0.0';
export { createUI };

function yieldToPaint() {
  return new Promise(function (res) { setTimeout(res, 16); });
}

export async function scan(opts) {
  const ui = opts.ui;
  const file = opts.file;
  let bytes = opts.bytes;
  if (bytes && bytes.buffer && !(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
  if (!bytes && file) bytes = new Uint8Array(await file.arrayBuffer());

  if (ui) ui.setBusy(file ? file.name : 'audio');
  await yieldToPaint();

  const parsed = parseAll(bytes, file ? file.name : (opts.name || 'audio'));
  await yieldToPaint();

  const signatures = scanByteSignatures(bytes);
  const tagFindings = scanTags(parsed);

  let metrics = null;
  try {
    if (opts.buffer) metrics = analyzeBuffer(opts.buffer);
  } catch (e) {
    parsed.notes.push('audio analysis failed: ' + (e && e.message ? e.message : String(e)));
  }
  await yieldToPaint();

  let lsb = null;
  if (parsed.container.format === 'wav') {
    try { lsb = wavLsbProbe(bytes); } catch (e) { lsb = { supported: false, reason: 'LSB probe failed: ' + e.message }; }
  }

  const findings = mergeFindings(signatures, tagFindings, forensicFindings(metrics, lsb));
  const verdict = buildVerdict(findings);

  const ctx = {
    version: VERSION,
    fileName: file ? file.name : (opts.name || 'audio'),
    fileType: file ? (file.type || '') : '',
    size: bytes.length,
    sizeLabel: fmtBytes(bytes.length),
    parsed: parsed,
    signatures: signatures,
    metrics: metrics,
    lsb: lsb,
    findings: findings,
    verdict: verdict,
    bpm: opts.bpm != null ? opts.bpm : null,
    confidence: opts.confidence != null ? opts.confidence : null
  };
  ctx.coverage = coverageChecks(ctx);

  if (ui) ui.render(ctx);
  return ctx;
}
