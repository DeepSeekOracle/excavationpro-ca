/* part 2 of 5: signature database and tag evidence.
 * Findings are EVIDENCE, not verdicts. The report says which is which.
 */

const SIGS = [
  // ---- AI music generators / generation stacks
  ['suno', 'Suno', 'ai', 'critical', 'AI music generator. Suno writes its own name into the file or its export chain often leaves it in a comment.'],
  ['udio', 'Udio', 'ai', 'critical', 'AI music generator.'],
  ['riffusion', 'Riffusion', 'ai', 'critical', 'AI music generator (spectrogram diffusion).'],
  ['musicgen', 'MusicGen (Meta)', 'ai', 'critical', 'Meta audio generation model.'],
  ['audiocraft', 'AudioCraft (Meta)', 'ai', 'critical', 'Meta audio generation toolkit.'],
  ['stable audio', 'Stable Audio', 'ai', 'critical', 'Stability AI audio generation.'],
  ['elevenlabs', 'ElevenLabs', 'ai', 'critical', 'AI voice / audio generation.'],
  ['musiclm', 'MusicLM (Google)', 'ai', 'critical', 'Google music generation model.'],
  ['lyria', 'Lyria (Google)', 'ai', 'critical', 'Google music generation model.'],
  ['google llm', 'Google LLM marker', 'ai', 'warn', 'A Google generation stack is named in the payload.'],
  ['gemini', 'Gemini', 'ai', 'warn', 'Google Gemini marker in the file.'],
  ['boomy', 'Boomy', 'ai', 'warn', 'AI music platform.'],
  ['soundraw', 'Soundraw', 'ai', 'warn', 'AI music platform.'],
  ['mubert', 'Mubert', 'ai', 'warn', 'AI music platform.'],
  ['aiva', 'AIVA', 'ai', 'warn', 'AI composer.'],
  ['beatoven', 'Beatoven', 'ai', 'warn', 'AI music platform.'],
  ['loudly', 'Loudly', 'ai', 'warn', 'AI music platform.'],
  ['mureka', 'Mureka', 'ai', 'warn', 'AI music platform.'],
  ['sonauto', 'Sonauto', 'ai', 'warn', 'AI music platform.'],
  ['tuney', 'Tuney', 'ai', 'warn', 'AI music platform.'],
  ['ace studio', 'ACE Studio', 'ai', 'warn', 'AI singing voice tool.'],
  ['splash pro', 'Splash Pro', 'ai', 'warn', 'AI music tool.'],

  // ---- distribution / mastering
  ['distrokid', 'DistroKid', 'distributor', 'warn', 'Distributed through DistroKid; expect an ISRC and platform id.'],
  ['tunecore', 'TuneCore', 'distributor', 'warn', 'Distributed through TuneCore.'],
  ['cdbaby', 'CD Baby', 'distributor', 'warn', 'Distributed through CD Baby.', 'cdbaby'],
  ['cd baby', 'CD Baby', 'distributor', 'warn', 'Distributed through CD Baby.', 'cdbaby'],
  ['amuse', 'Amuse', 'distributor', 'info', 'Distribution platform marker.'],
  ['ditto', 'Ditto Music', 'distributor', 'info', 'Distribution platform marker.'],
  ['routenote', 'RouteNote', 'distributor', 'info', 'Distribution platform marker.'],
  ['symphonic', 'Symphonic', 'distributor', 'info', 'Distribution platform marker.'],
  ['unitedmasters', 'UnitedMasters', 'distributor', 'info', 'Distribution platform marker.'],
  ['onerpm', 'ONErpm', 'distributor', 'info', 'Distribution platform marker.'],
  ['soundon', 'SoundOn', 'distributor', 'info', 'Distribution platform marker.'],
  ['landr', 'LANDR', 'mastering', 'info', 'Automated mastering service.'],
  ['emastered', 'eMastered', 'mastering', 'info', 'Automated mastering service.'],

  // ---- DAWs and editors
  ['ableton', 'Ableton Live', 'daw', 'info', 'Exported from a DAW.'],
  ['logic pro', 'Logic Pro', 'daw', 'info', 'Exported from a DAW.'],
  ['garageband', 'GarageBand', 'daw', 'info', 'Exported from GarageBand.'],
  ['fl studio', 'FL Studio', 'daw', 'info', 'Exported from a DAW.'],
  ['reaper', 'REAPER', 'daw', 'info', 'Exported from a DAW.'],
  ['cubase', 'Cubase', 'daw', 'info', 'Exported from a DAW.'],
  ['studio one', 'Studio One', 'daw', 'info', 'Exported from a DAW.'],
  ['pro tools', 'Pro Tools', 'daw', 'info', 'Exported from a DAW.'],
  ['audacity', 'Audacity', 'editor', 'warn', 'Edited in Audacity — a lossless edit, but check the export settings.'],
  ['adobe audition', 'Adobe Audition', 'editor', 'info', 'Edited in Audition.'],
  ['bandlab', 'BandLab', 'daw', 'info', 'Browser/cloud DAW marker.'],
  ['izotope', 'iZotope', 'processing', 'info', 'iZotope processing (Ozone / RX).'],
  ['ozone', 'iZotope Ozone', 'processing', 'info', 'Mastering chain marker.'],

  // ---- encoders and muxers
  ['libmp3lame', 'LAME encoder', 'encoder', 'info', 'LAME MP3 encoder string.'],
  ['lame3', 'LAME 3.x', 'encoder', 'info', 'LAME MP3 encoder string.'],
  ['lavf', 'FFmpeg muxer (Lavf)', 'encoder', 'info', 'Muxed by FFmpeg — usual for converters, batch tools, bots, and many AI export pipelines.', 'ffmpeg'],
  ['lavc', 'FFmpeg codec (Lavc)', 'encoder', 'info', 'Encoded by FFmpeg.', 'ffmpeg'],
  ['ffmpeg', 'FFmpeg', 'encoder', 'info', 'FFmpeg appears in the file.', 'ffmpeg'],
  ['sox', 'SoX', 'encoder', 'info', 'SoX audio processing.'],
  ['exact audio copy', 'Exact Audio Copy', 'rip', 'info', 'CD rip tool; the file is a CD transfer, not a studio master.'],
  ['xld', 'X Lossless Decoder', 'rip', 'info', 'CD rip tool.'],

  // ---- content tracking / identification
  ['content id', 'YouTube Content ID', 'tracker', 'critical', 'Content ID marker — the file is registered to an automated copyright system.'],
  ['audible magic', 'Audible Magic', 'tracker', 'critical', 'Fingerprint tracking vendor.'],
  ['acrcloud', 'ACRCloud', 'tracker', 'critical', 'Audio fingerprinting vendor.'],
  ['bmat', 'BMAT', 'tracker', 'warn', 'Broadcast monitoring / fingerprinting vendor.'],
  ['gracenote', 'Gracenote', 'tracker', 'warn', 'Gracenote identification metadata.'],
  ['shazam', 'Shazam', 'tracker', 'warn', 'Shazam identification metadata.'],
  ['musixmatch', 'Musixmatch', 'tracker', 'info', 'Lyrics matching service.'],

  // ---- DJ and library software (these are the usual "tracker waves")
  ['serato', 'Serato', 'library', 'info', 'DJ library metadata (cue points, beatgrid) written into the file.'],
  ['mixed in key', 'Mixed In Key', 'library', 'info', 'Key detection metadata.'],
  ['traktor', 'Traktor', 'library', 'info', 'DJ library metadata.'],
  ['rekordbox', 'rekordbox', 'library', 'info', 'Pioneer rekordbox analysis metadata.'],
  ['itunes', 'iTunes / Music', 'library', 'info', 'Apple library metadata.']
];

const CATEGORY_LABEL = {
  ai: 'AI generation', distributor: 'Distribution', mastering: 'Mastering', daw: 'DAW export',
  editor: 'Editor', processing: 'Processing', encoder: 'Encoder / muxer', rip: 'CD rip',
  tracker: 'Content tracking', library: 'Library / DJ software'
};

const SEVERITY_ORDER = { critical: 0, warn: 1, info: 2 };

export function categoryLabel(c) { return CATEGORY_LABEL[c] || c; }

/* One pass over the bytes, indexed by first character.
 * The old version ran a separate scan per signature — 80 passes over the file,
 * which on a 10 MB track is close to a billion byte compares and freezes the tab.
 * Now every byte is touched once and only the candidates that share a first
 * letter are compared. */
const SIG_INDEX = (function () {
  const map = Object.create(null);
  for (let i = 0; i < SIGS.length; i++) {
    const c = SIGS[i][0].charCodeAt(0) | 0x20;
    (map[c] || (map[c] = [])).push(i);
  }
  return map;
})();

function sweep(bytes, from, to, found) {
  const last = to;
  for (let i = from; i < last; i++) {
    let c = bytes[i];
    if (c >= 65 && c <= 90) c |= 0x20;
    const list = SIG_INDEX[c];
    if (!list) continue;
    for (let k = 0; k < list.length; k++) {
      const idx = list[k];
      if (found.has(idx)) continue;
      const needle = SIGS[idx][0];
      const n = needle.length;
      if (i + n > last) continue;
      let ok = true;
      for (let j = 1; j < n; j++) {
        let x = bytes[i + j];
        if (x >= 65 && x <= 90) x |= 0x20;
        if (x !== needle.charCodeAt(j)) { ok = false; break; }
      }
      if (ok) found.set(idx, i);
    }
  }
}

export function scanByteSignatures(bytes) {
  const out = [];
  const seenGroups = {};
  const found = new Map();

  if (bytes.length <= 12000000) {
    sweep(bytes, 0, bytes.length, found);
  } else {
    // big file: head and tail only, which is where tags and footers live
    const edge = 4000000;
    sweep(bytes, 0, edge, found);
    sweep(bytes, bytes.length - edge, bytes.length, found);
  }

  const order = Array.from(found.keys()).sort(function (a, b) { return a - b; });
  for (let o = 0; o < order.length; o++) {
    const idx = order[o];
    const def = SIGS[idx];
    const group = def[5];
    if (group) {
      if (seenGroups[group]) continue;
      seenGroups[group] = true;
    }
    out.push({
      id: 'sig:' + def[0],
      name: def[1],
      category: def[2],
      severity: def[3],
      note: def[4],
      where: '@0x' + found.get(idx).toString(16).toUpperCase()
    });
  }
  return out;
}

/* Tag-level evidence: what the tag names and values themselves say. */
export function scanTags(parsed) {
  const out = [];
  const tags = parsed.tags;

  const txxx = tags.filter(function (t) { return t.key.indexOf('TXXX') === 0; });
  txxx.forEach(function (t) {
    const v = String(t.value || '');
    if (/prompt|style|lyrics|suno|udio|generate/i.test(v)) {
      out.push({
        id: 'tag:txxx-prompt', name: 'Generator prompt stuck in TXXX', category: 'ai', severity: 'critical',
        note: 'A user text frame reads like a generation prompt rather than a mastering note: ' + v.slice(0, 160)
      });
    }
  });

  tags.forEach(function (t) {
    const v = String(t.value || '');
    if (t.key === 'TSSE' || t.label === 'Encoder settings') {
      out.push({ id: 'tag:tsse', name: 'Encoder settings frame', category: 'encoder', severity: 'info', note: 'TSSE = "' + v + '"' });
    }
    if (t.key === 'TENC') out.push({ id: 'tag:tenc', name: 'Encoded-by frame', category: 'encoder', severity: 'info', note: 'TENC = "' + v + '"' });
    if (t.key === 'TSRC') out.push({ id: 'tag:isrc', name: 'ISRC present', category: 'distributor', severity: 'info', note: 'ISRC ' + v + ' — this file has been through a distribution pipeline.' });
    if (t.key === 'MCDI') out.push({ id: 'tag:cd', name: 'CD table of contents', category: 'rip', severity: 'info', note: 'The tag carries a CD TOC, so the file is a CD transfer.' });
    if (t.key.indexOf('PRIV') === 0) {
      out.push({ id: 'tag:priv', name: 'Private frame (' + v + ')', category: 'library', severity: 'info', note: 'Application-specific payload written by a player or DJ tool.' });
    }
    if (t.key === 'GEOB') out.push({ id: 'tag:geob', name: 'Embedded binary object', category: 'library', severity: 'warn', note: 'A GEOB frame carries an arbitrary object; it is not audio and not a standard tag.' });
    if (/^[A-Za-z0-9+\/]{80,}={0,2}$/.test(v)) {
      out.push({ id: 'tag:blob', name: 'Base64-looking payload in ' + t.key, category: 'library', severity: 'warn', note: 'A long base64 string is embedded in ' + t.label + ' (' + v.length + ' chars). Could be a marker, could be artwork or a cache.' });
    }
    if (/^[0-9a-f]{64,}$/i.test(v)) {
      out.push({ id: 'tag:hex', name: 'Long hex payload in ' + t.key, category: 'library', severity: 'warn', note: 'A ' + v.length + '-character hex string is embedded — possible digest or watermark record.' });
    }
  });

  // Encoding chain tells you how the file was produced
  const enc = tags.filter(function (t) { return /Lavf|FFmpeg|LAME|libmp3lame/i.test(String(t.value || '')); });
  if (enc.length) {
    out.push({ id: 'chain:ffmpeg', name: 'Re-encoded by a generic muxer', category: 'encoder', severity: 'info', note: 'Encoder chain: ' + enc.map(function (t) { return t.key + '="' + String(t.value).slice(0, 60) + '"'; }).join('; ') });
  }

  return out;
}

export function mergeFindings() {
  const all = [];
  for (let i = 0; i < arguments.length; i++) all.push.apply(all, arguments[i] || []);
  const seen = {};
  const out = [];
  all.forEach(function (f) {
    const k = f.category + '|' + f.name;
    if (seen[k]) {
      if (f.note && seen[k].note.indexOf(f.note) < 0) seen[k].note += '; ' + f.note;
      return;
    }
    seen[k] = f;
    out.push(f);
  });
  const rank = function (s) { const v = SEVERITY_ORDER[s]; return v === undefined ? 9 : v; };
  out.sort(function (a, b) { return rank(a.severity) - rank(b.severity); });
  return out;
}

export function severityCounts(findings) {
  const c = { critical: 0, warn: 0, info: 0 };
  findings.forEach(function (f) { c[f.severity] = (c[f.severity] || 0) + 1; });
  return c;
}
