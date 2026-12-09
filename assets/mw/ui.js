/* part 5 of 5: the readable report panel. */

import { categoryLabel } from './markers.js';
import { toText, toJSON } from './report.js';

const SEV_ORDER = { critical: 0, warn: 1, info: 2 };

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function row(k, v, mono) {
  return '<div class="mw-row"><span class="mw-k">' + esc(k) + '</span><span class="mw-v' + (mono ? ' mono' : '') + '">' + esc(v) + '</span></div>';
}

export function createUI(root) {
  let lastCtx = null;
  let showAll = false;
  let filterText = '';

  root.innerHTML = [
    '<div class="mw-head">',
    '  <div class="mw-titles">',
    '    <p class="mw-eyebrow">Deep meta wave scan</p>',
    '    <h2 id="mwTitle">Metadata and wave report</h2>',
    '    <p class="mw-file" id="mwFile">waiting for a file</p>',
    '  </div>',
    '  <div class="mw-verdict is-idle" id="mwVerdict">',
    '    <span class="mw-level" id="mwLevel">IDLE</span>',
    '    <span class="mw-score"><span id="mwScore">--</span><small>/100</small></span>',
    '  </div>',
    '</div>',
    '<p class="mw-sub" id="mwSub">Drop a track above and the scan fills this box. Nothing leaves your browser.</p>',
    '<div class="mw-badges" id="mwBadges"></div>',
    '<div class="mw-grid" id="mwGrid"></div>',
    '<div class="mw-section" id="mwFindingsWrap" hidden>',
    '  <h3>Findings <span class="mw-count" id="mwFindCount">0</span></h3>',
    '  <ul class="mw-findings" id="mwFindings"></ul>',
    '</div>',
    '<div class="mw-section" id="mwTagsWrap" hidden>',
    '  <h3>Tag map <span class="mw-count" id="mwTagCount">0</span></h3>',
    '  <div class="mw-tools"><input type="search" id="mwFilter" placeholder="filter tags (title, artist, encoder, ID3…)" aria-label="Filter tags"></div>',
    '  <div class="mw-tags" id="mwTags"></div>',
    '  <button type="button" class="mw-more" id="mwMore" hidden>Show all tags</button>',
    '</div>',
    '<div class="mw-section" id="mwCoverageWrap" hidden>',
    '  <h3>Coverage <span class="mw-hint">what ran, what could not</span></h3>',
    '  <ul class="mw-coverage" id="mwCoverage"></ul>',
    '</div>',
    '<div class="mw-section" id="mwNotesWrap" hidden>',
    '  <h3>Parser notes</h3>',
    '  <ul class="mw-notes" id="mwNotes"></ul>',
    '</div>',
    '<div class="mw-actions" id="mwActions" hidden>',
    '  <button type="button" class="mw-btn primary" id="mwCopyText">Copy report</button>',
    '  <button type="button" class="mw-btn" id="mwCopyJson">Copy JSON</button>',
    '  <button type="button" class="mw-btn" id="mwSaveTxt">Save .txt</button>',
    '  <button type="button" class="mw-btn" id="mwSaveJson">Save .json</button>',
    '  <span class="mw-copied" id="mwCopied" aria-live="polite"></span>',
    '</div>',
    '<p class="mw-caveat">A scan reads what is written in the file and what the waveform measures. No marker found is not proof of originality — professional watermarks are inaudible and unreadable without the vendor key. A marker found is evidence, not a court ruling.</p>'
  ].join('');

  const $ = function (id) { return root.querySelector('#' + id); };
  const verdictBox = $('mwVerdict');
  const copied = $('mwCopied');

  let timer = null;
  function flash(msg) {
    copied.textContent = msg;
    clearTimeout(timer);
    timer = setTimeout(function () { copied.textContent = ''; }, 2600);
  }

  async function copy(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      flash(okMsg);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); flash(okMsg); } catch (e2) { flash('Copy blocked — select the text and copy manually.'); }
      document.body.removeChild(ta);
    }
  }

  function save(name, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  $('mwCopyText').addEventListener('click', function () { if (lastCtx) copy(toText(lastCtx), 'Report copied.'); });
  $('mwCopyJson').addEventListener('click', function () { if (lastCtx) copy(toJSON(lastCtx), 'JSON copied.'); });
  $('mwSaveTxt').addEventListener('click', function () {
    if (!lastCtx) return;
    save(safeName(lastCtx.fileName) + '-meta-scan.txt', toText(lastCtx), 'text/plain');
  });
  $('mwSaveJson').addEventListener('click', function () {
    if (!lastCtx) return;
    save(safeName(lastCtx.fileName) + '-meta-scan.json', toJSON(lastCtx), 'application/json');
  });
  $('mwFilter').addEventListener('input', function (e) {
    filterText = e.target.value.toLowerCase();
    renderTags();
  });
  $('mwMore').addEventListener('click', function () { showAll = true; renderTags(); });

  function safeName(n) {
    return String(n || 'track').replace(/\.[^.]+$/, '').replace(/[^a-z0-9._-]+/gi, '-').slice(0, 60) || 'track';
  }

  function renderBadges(v) {
    const c = v.counts;
    const items = [];
    if (c.critical) items.push('<span class="mw-badge crit">' + c.critical + ' flag' + (c.critical === 1 ? '' : 's') + '</span>');
    if (c.warn) items.push('<span class="mw-badge warn">' + c.warn + ' review</span>');
    if (c.info) items.push('<span class="mw-badge info">' + c.info + ' note' + (c.info === 1 ? '' : 's') + '</span>');
    if (!items.length) items.push('<span class="mw-badge clear">no markers</span>');
    $('mwBadges').innerHTML = items.join('');
  }

  function renderGrid(ctx) {
    const m = ctx.metrics;
    const p = ctx.parsed;
    const file = [
      row('Name', ctx.fileName || '(unnamed)'),
      row('Size', ctx.sizeLabel, true),
      row('Type', ctx.fileType || '—', true),
      row('Container', p ? p.container.label : 'unknown', true),
      row('Tag fields', p ? String(p.tags.length) : '0', true),
      row('Scanned', new Date(ctx.scannedAt || Date.now()).toLocaleString())
    ].join('');

    const audio = m ? [
      row('Sample rate', m.sampleRate.toLocaleString() + ' Hz', true),
      row('Channels', String(m.channels), true),
      row('Duration', m.durationSec.toFixed(2) + ' s', true),
      row('Peak / RMS', m.peakDb.toFixed(2) + ' / ' + m.rmsDb.toFixed(2) + ' dBFS', true),
      row('Crest', m.crestDb.toFixed(1) + ' dB', true),
      row('Spectral edge', Math.round(m.spectralEdgeHz).toLocaleString() + ' Hz', true),
      row('High band', (m.highBandRatio * 100).toFixed(3) + ' %', true),
      row('Stereo', m.channels > 1 ? m.stereoCorrelation.toFixed(3) : 'mono', true)
    ].join('') : row('Audio', 'could not be decoded');

    $('mwGrid').innerHTML =
      '<div class="mw-box"><h3>The file</h3>' + file + '</div>' +
      '<div class="mw-box"><h3>The waveform</h3>' + audio + '</div>';
  }

  function renderFindings(findings) {
    const wrap = $('mwFindingsWrap');
    if (!findings.length) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    $('mwFindCount').textContent = String(findings.length);
    $('mwFindings').innerHTML = findings.map(function (f) {
      return '<li class="mw-find ' + f.severity + '">' +
        '<div class="mw-find-top"><span class="mw-sev">' + (f.severity === 'critical' ? 'FLAG' : f.severity === 'warn' ? 'REVIEW' : 'NOTE') + '</span>' +
        '<strong>' + esc(f.name) + '</strong><span class="mw-cat">' + esc(categoryLabel(f.category)) + '</span></div>' +
        '<p>' + esc(f.note) + '</p></li>';
    }).join('');
  }

  function renderTags() {
    if (!lastCtx || !lastCtx.parsed) return;
    const all = lastCtx.parsed.tags;
    const shown = all.filter(function (t) {
      if (!filterText) return true;
      return (t.key + ' ' + t.label + ' ' + t.value + ' ' + t.container).toLowerCase().indexOf(filterText) >= 0;
    });
    const limit = showAll ? shown.length : 60;
    const slice = shown.slice(0, limit);
    $('mwTagCount').textContent = String(all.length);
    $('mwTags').innerHTML = slice.length
      ? slice.map(function (t) {
        return '<div class="mw-tag"><div class="mw-tag-head">' +
          '<span class="mw-tag-src">' + esc(t.container) + '</span>' +
          '<span class="mw-tag-key">' + esc(t.key) + '</span>' +
          '<span class="mw-tag-label">' + esc(t.label) + '</span></div>' +
          '<span class="mw-tag-val">' + esc(String(t.value).slice(0, 400)) + '</span></div>';
      }).join('')
      : '<p class="mw-empty">No tag matches "' + esc(filterText) + '".</p>';
    const more = $('mwMore');
    more.hidden = shown.length <= limit;
    more.textContent = 'Show all ' + shown.length + ' tags';
  }

  function renderCoverage(ctx) {
    $('mwCoverageWrap').hidden = false;
    $('mwCoverage').innerHTML = ctx.coverage.map(function (c) {
      return '<li class="' + (c.ran ? 'ran' : 'skipped') + '"><span class="mw-check">' + (c.ran ? '✓' : '✗') + '</span>' +
        '<span class="mw-cov-name">' + esc(c.name) + '</span><span class="mw-cov-detail">' + esc(c.detail) + '</span></li>';
    }).join('');
  }

  function renderNotes(ctx) {
    const notes = (ctx.parsed && ctx.parsed.notes) || [];
    $('mwNotesWrap').hidden = !notes.length;
    $('mwNotes').innerHTML = notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
  }

  return {
    setBusy(fileName) {
      root.hidden = false;
      $('mwFile').textContent = fileName || '';
      $('mwLevel').textContent = 'SCANNING';
      $('mwScore').textContent = '··';
      verdictBox.className = 'mw-verdict is-busy';
      $('mwSub').textContent = 'Reading container, tags, and waveform…';
    },
    render(ctx) {
      lastCtx = ctx;
      ctx.scannedAt = Date.now();
      root.hidden = false;
      showAll = false;
      filterText = '';
      $('mwFile').textContent = (ctx.fileName || '') + (ctx.parsed ? ' · ' + ctx.parsed.container.label : '');
      $('mwLevel').textContent = ctx.verdict.headline;
      $('mwScore').textContent = String(ctx.verdict.score);
      verdictBox.className = 'mw-verdict is-' + ctx.verdict.level;
      $('mwSub').textContent = ctx.verdict.sub;
      $('mwActions').hidden = false;
      renderBadges(ctx.verdict);
      renderGrid(ctx);
      renderFindings(ctx.findings);
      $('mwTagsWrap').hidden = !(ctx.parsed && ctx.parsed.tags.length);
      renderTags();
      renderCoverage(ctx);
      renderNotes(ctx);
    },
    fail(err) {
      root.hidden = false;
      $('mwLevel').textContent = 'ERROR';
      verdictBox.className = 'mw-verdict is-review';
      $('mwSub').textContent = 'The scan could not finish: ' + (err && err.message ? err.message : String(err));
    },
    getText() { return lastCtx ? toText(lastCtx) : ''; },
    getJson() { return lastCtx ? toJSON(lastCtx) : ''; }
  };
}
