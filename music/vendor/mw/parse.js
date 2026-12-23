/* LYGO / BPMfinder — DEEP META WAVE SCANNER
 * part 1 of 5: byte-level container and tag parsing.
 * No dependencies, no network, no upload. Everything runs on the ArrayBuffer.
 */

const td = new TextDecoder('utf-8', { fatal: false });
const tdLatin = new TextDecoder('latin1', { fatal: false });
const tdUtf16 = new TextDecoder('utf-16le', { fatal: false });

export function u8(b, o) { return b[o]; }
export function u16be(b, o) { return (b[o] << 8) | b[o + 1]; }
export function u16le(b, o) { return b[o] | (b[o + 1] << 8); }
export function u24be(b, o) { return (b[o] << 16) | (b[o + 1] << 8) | b[o + 2]; }
export function u32be(b, o) { return ((b[o] << 24) >>> 0) + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]); }
export function u32le(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
export function u64be(b, o) { return u32be(b, o) * 4294967296 + u32be(b, o + 4); }
export function syncsafe(b, o) {
  return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
}
export function fourcc(b, o) { return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]); }
export function atomName(b, o) {
  const ch = function (x) { return x === 0xa9 ? '\u00a9' : String.fromCharCode(x); };
  return ch(b[o]) + ch(b[o + 1]) + ch(b[o + 2]) + ch(b[o + 3]);
}
export function threecc(b, o) { return String.fromCharCode(b[o], b[o + 1], b[o + 2]); }

export function text(b, start, end) {
  if (end <= start) return '';
  return td.decode(b.subarray(start, end)).replace(/\u0000+$/g, '').trim();
}
export function latin(b, start, end) {
  if (end <= start) return '';
  return tdLatin.decode(b.subarray(start, end)).replace(/\u0000+$/g, '').replace(/\u0000/g, ' ').trim();
}

/* ID3 text payloads are encoding-prefixed. */
export function id3Text(b, start, end) {
  if (end <= start) return '';
  const enc = b[start];
  const s = start + 1;
  let out = '';
  if (enc === 0) out = tdLatin.decode(b.subarray(s, end));
  else if (enc === 1) out = tdUtf16.decode(b.subarray(s, end));
  else if (enc === 2) {
    const swapped = new Uint8Array(end - s);
    for (let i = s; i + 1 < end; i += 2) { swapped[i - s] = b[i + 1]; swapped[i - s + 1] = b[i]; }
    out = tdUtf16.decode(swapped);
  } else out = td.decode(b.subarray(s, end));
  return out.replace(/\u0000+$/g, '').replace(/\u0000/g, ' / ').trim();
}

export function stripNulls(s) { return (s || '').replace(/\u0000/g, '').trim(); }

export function hexPreview(b, start, len) {
  const n = Math.min(len, 32);
  let out = '';
  for (let i = 0; i < n; i++) out += b[start + i].toString(16).padStart(2, '0');
  return out + (len > n ? '…' : '');
}

export function printableRatio(b, start, len) {
  const n = Math.min(len, 512);
  if (!n) return 0;
  let ok = 0;
  for (let i = 0; i < n; i++) {
    const c = b[start + i];
    if (c === 9 || c === 10 || c === 13 || (c >= 32 && c < 127) || c >= 160) ok++;
  }
  return ok / n;
}

export function fmtBytes(n) {
  if (n == null) return '—';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(2) + ' MB';
}

/* ---------------------------------------------------------------- container */

export function detectContainer(b, name) {
  const ext = (name || '').split('.').pop().toLowerCase();
  const sig = (o, s) => { for (let i = 0; i < s.length; i++) if (b[o + i] !== s.charCodeAt(i)) return false; return true; };

  if (b.length > 12 && sig(0, 'RIFF') && sig(8, 'WAVE')) return { format: 'wav', label: 'RIFF / WAVE' };
  if (b.length > 12 && sig(0, 'RF64')) return { format: 'wav', label: 'RF64 / WAVE (64-bit)' };
  if (b.length > 12 && sig(0, 'FORM') && (sig(8, 'AIFF') || sig(8, 'AIFC'))) return { format: 'aiff', label: 'AIFF / AIFC' };
  if (b.length > 4 && sig(0, 'fLaC')) return { format: 'flac', label: 'FLAC' };
  if (b.length > 4 && sig(0, 'OggS')) return { format: 'ogg', label: 'Ogg' };
  if (b.length > 8 && sig(4, 'ftyp')) return { format: 'mp4', label: 'MP4 / M4A' };
  if (b.length > 3 && sig(0, 'ID3')) {
    // an MP3 carrying ID3v2, or a FLAC/other with a stray ID3 header
    if (b.length > 10 && sig(10, 'fLaC')) return { format: 'flac', label: 'FLAC (with ID3 prefix)' };
    return { format: 'mp3', label: 'MPEG audio (ID3v2)' };
  }
  if (b.length > 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return { format: 'mp3', label: 'MPEG audio (frame sync)' };
  if (b.length > 4 && sig(0, 'MAC ')) return { format: 'ape', label: "Monkey's Audio" };
  if (ext === 'mp3') return { format: 'mp3', label: 'MPEG audio (by extension)' };
  if (ext === 'm4a' || ext === 'mp4') return { format: 'mp4', label: 'MP4 / M4A (by extension)' };
  if (ext === 'wav') return { format: 'wav', label: 'WAVE (by extension)' };
  if (ext === 'flac') return { format: 'flac', label: 'FLAC (by extension)' };
  return { format: 'unknown', label: 'unrecognised container' };
}

/* ---------------------------------------------------------------- ID3v2 */

const ID3_FRAMES = {
  TIT2: 'Title', TPE1: 'Artist', TPE2: 'Album artist', TALB: 'Album', TDRC: 'Year',
  TYER: 'Year', TCON: 'Genre', TRCK: 'Track', TPOS: 'Disc', TCOM: 'Composer',
  TPE3: 'Conductor', TPE4: 'Remixer', TEXT: 'Lyricist', TLAN: 'Language',
  TSSE: 'Encoder settings', TENC: 'Encoded by', TCOP: 'Copyright', TPUB: 'Publisher',
  TOWN: 'Owner', TOAL: 'Original album', TOPE: 'Original artist', TDOR: 'Original date',
  TIT1: 'Content group', TIT3: 'Subtitle', TBPM: 'BPM', TKEY: 'Initial key', TMOO: 'Mood',
  TSST: 'Set subtitle', TSRC: 'ISRC', TXXX: 'User text', COMM: 'Comment', USLT: 'Lyrics',
  APIC: 'Cover art', PRIV: 'Private frame', GEOB: 'Binary object', POPM: 'Popularimeter',
  WXXX: 'User URL', UFID: 'Unique file id', MCDI: 'CD table of contents', PCNT: 'Play count',
  GRP1: 'Grouping', MVNM: 'Movement', MVIN: 'Movement no.', RVA2: 'Relative volume',
  CHAP: 'Chapter', CTOC: 'Chapter index', WOAR: 'Artist URL', WCOM: 'Commercial URL',
  TOWN2: 'Owner', AENC: 'Audio encryption', ENCR: 'Encryption method', SIGN: 'Signature'
};

function decodePair(b, s, e) {
  const enc = b[s];
  let sep = -1;
  if (enc === 1 || enc === 2) {
    for (let i = s + 1; i + 1 < e; i += 2) {
      if (b[i] === 0 && b[i + 1] === 0) { sep = i; break; }
    }
  } else {
    for (let i = s + 1; i < e; i++) if (b[i] === 0) { sep = i; break; }
  }
  if (sep < 0) return { a: id3Text(b, s, e), b: '' };
  const a = id3Text(b, s, sep + (enc === 1 || enc === 2 ? 2 : 1));
  const bStart = sep + (enc === 1 || enc === 2 ? 2 : 1);
  const bb = (enc === 0) ? latin(b, bStart, e) : (enc === 1 || enc === 2)
    ? id3Text(b, (function () { const tmp = new Uint8Array(e - bStart + 1); tmp[0] = enc; tmp.set(b.subarray(bStart, e), 1); return tmp; })(), 0, e - bStart + 1)
    : td.decode(b.subarray(bStart, e));
  return { a: a, b: (bb || '').replace(/\u0000+$/g, '').trim() };
}

export function parseID3v2(b, tags, notes) {
  if (b.length < 10) return 0;
  const major = b[3], flags = b[5];
  const size = syncsafe(b, 6);
  const end = Math.min(b.length, 10 + size);
  notes.push('ID3v2.' + major + ' tag, ' + fmtBytes(size) + ', flags 0x' + flags.toString(16).padStart(2, '0') +
    ((flags & 0x80) ? ' [unsynchronised]' : '') + ((flags & 0x40) ? ' [extended header]' : ''));

  let p = 10;
  if (flags & 0x40) p += major === 4 ? syncsafe(b, p) : u32be(b, p) + 4;

  const seen = {};
  while (p + 10 <= end) {
    const id = fourcc(b, p);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    let fsize, fflags = 0;
    if (major === 2) { fsize = u24be(b, p + 3); p += 6; }
    else if (major === 3) { fsize = u32be(b, p + 4); fflags = u16be(b, p + 8); p += 10; }
    else { fsize = syncsafe(b, p + 4); fflags = u16be(b, p + 8); p += 10; }
    if (fsize <= 0 || p + fsize > end + 1) break;
    const s = p, e = Math.min(p + fsize, end);
    const label = ID3_FRAMES[id] || ('frame ' + id);
    let value = '';
    try {
      if (id === 'TXXX') {
        const pr = decodePair(b, s, e);
        value = (pr.a ? pr.a + ' = ' : '') + pr.b;
      } else if (id === 'COMM' || id === 'USLT') {
        const enc = b[s];
        const lang = latin(b, s + 1, s + 4);
        const pr = decodePair(b, s + 4, e);
        value = '[' + lang + '] ' + (pr.a ? pr.a + ': ' : '') + pr.b;
      } else if (id === 'APIC') {
        value = 'embedded image, ' + fmtBytes(fsize);
        const enc = b[s];
        let q = s + 1;
        while (q < e && b[q] !== 0) q++;
        const mime = latin(b, s + 1, q);
        value = mime + ' image, ' + fmtBytes(fsize - (q - s));
      } else if (id === 'PRIV') {
        let q = s;
        while (q < e && b[q] !== 0) q++;
        value = 'owner "' + latin(b, s, q) + '", ' + fmtBytes(e - q - 1) + ' payload';
      } else if (id === 'UFID') {
        let q = s;
        while (q < e && b[q] !== 0) q++;
        value = 'owner "' + latin(b, s, q) + '"';
      } else if (id === 'MCDI') {
        value = 'CD table of contents present (' + fmtBytes(fsize) + ')';
      } else if (id === 'POPM') {
        let q = s;
        while (q < e && b[q] !== 0) q++;
        value = latin(b, s, q) + ' rating=' + (b[q + 1] || 0);
      } else if (id.charAt(0) === 'T') {
        value = id3Text(b, s, e);
      } else if (id.charAt(0) === 'W') {
        value = latin(b, s, e);
      } else {
        value = fmtBytes(fsize) + ' binary';
      }
    } catch (err) { value = fmtBytes(fsize) + ' (unreadable)'; }

    seen[id] = (seen[id] || 0) + 1;
    tags.push({
      container: 'ID3v2.' + major,
      key: id + (seen[id] > 1 ? ' #' + seen[id] : ''),
      label: label,
      value: stripNulls(value) || '(empty)',
      bytes: fsize
    });
    p = e;
  }
  if (end >= b.length) notes.push('ID3v2 tag runs to the end of the file — no audio after it (possible tag-only file).');
  return end;
}

/* ---------------------------------------------------------------- ID3v1 / APE */

export function parseID3v1(b, tags, notes) {
  if (b.length < 128) return;
  const o = b.length - 128;
  if (threecc(b, o) !== 'TAG') {
    if (b.length > 227 && fourcc(b, b.length - 227) === 'TAG+') notes.push('ID3v1.1 enhanced tag (TAG+) present.');
    return;
  }
  const f = (s, e) => latin(b, s, e).replace(/\u0000/g, '').trim();
  const add = (k, v) => { if (v) tags.push({ container: 'ID3v1', key: k, label: k, value: v, bytes: 30 }); };
  add('Title', f(o + 3, o + 33));
  add('Artist', f(o + 33, o + 63));
  add('Album', f(o + 63, o + 93));
  add('Year', f(o + 93, o + 97));
  add('Comment', f(o + 97, o + 127));
  const genre = b[o + 127];
  tags.push({ container: 'ID3v1', key: 'Genre', label: 'Genre', value: 'code ' + genre, bytes: 1 });
  notes.push('ID3v1 block present (legacy 128-byte footer).');
}

export function parseAPEv2(b, tags, notes) {
  const idx = findLast(b, 'APETAGEX');
  if (idx < 0) return;
  const size = u32le(b, idx + 12);
  const count = u32le(b, idx + 16);
  notes.push('APEv2 tag: ' + count + ' items, ' + fmtBytes(size) + '.');
  let p = idx - size + 32;
  for (let i = 0; i < count && p + 8 < idx; i++) {
    const vsize = u32le(b, p);
    const flags = u32le(b, p + 4);
    let q = p + 8;
    let key = '';
    while (q < idx && b[q] !== 0) { key += String.fromCharCode(b[q]); q++; }
    const start = q + 1;
    const value = text(b, start, Math.min(start + vsize, b.length));
    tags.push({ container: 'APEv2', key: key, label: key, value: value || hexPreview(b, start, vsize), bytes: vsize });
    p = start + vsize + (vsize % 2);
  }
}

function findLast(b, s) {
  const first = s.charCodeAt(0);
  for (let i = b.length - s.length; i >= 0; i--) {
    if (b[i] !== first) continue;
    let ok = true;
    for (let j = 1; j < s.length; j++) if (b[i + j] !== s.charCodeAt(j)) { ok = false; break; }
    if (ok) return i;
  }
  return -1;
}

/* ---------------------------------------------------------------- FLAC */

const FLAC_BLOCKS = { 0: 'STREAMINFO', 1: 'PADDING', 2: 'APPLICATION', 3: 'SEEKTABLE', 4: 'VORBIS_COMMENT', 5: 'CUESHEET', 6: 'PICTURE' };

export function parseFLAC(b, tags, notes, info) {
  let p = 4;
  let last = false;
  while (!last && p + 4 <= b.length) {
    const head = b[p];
    last = (head & 0x80) !== 0;
    const type = head & 0x7f;
    const len = u24be(b, p + 1);
    const s = p + 4;
    const name = FLAC_BLOCKS[type] || ('block ' + type);
    if (type === 0 && len >= 34) {
      const sr = (b[s + 10] << 12) | (b[s + 11] << 4) | (b[s + 12] >> 4);
      const ch = ((b[s + 12] >> 1) & 0x07) + 1;
      const bps = (((b[s + 12] & 1) << 4) | (b[s + 13] >> 4)) + 1;
      const total = ((b[s + 13] & 0x0f) * 4294967296) + u32be(b, s + 14);
      info.push({ k: 'Sample rate', v: sr + ' Hz' });
      info.push({ k: 'Channels', v: String(ch) });
      info.push({ k: 'Bit depth', v: bps + '-bit' });
      if (total) info.push({ k: 'Samples', v: total.toLocaleString() + ' (' + (total / sr).toFixed(2) + ' s)' });
      const md5 = hexPreview(b, s + 18, 16);
      info.push({ k: 'STREAMINFO MD5', v: md5 });
    }
    if (type === 4 && len > 8) parseVorbisComment(b, s, s + len, 'FLAC', tags, notes);
    if (type === 6) tags.push({ container: 'FLAC', key: 'PICTURE', label: 'Cover art', value: fmtBytes(len) + ' embedded image', bytes: len });
    if (type === 2) tags.push({ container: 'FLAC', key: 'APPLICATION', label: 'Application block', value: fourcc(b, s) + ' (' + fmtBytes(len) + ')', bytes: len });
    notes.push('FLAC ' + name + ' block, ' + fmtBytes(len));
    p = s + len;
  }
}

export function parseVorbisComment(b, s, e, container, tags, notes) {
  let p = s;
  const vlen = u32le(b, p); p += 4;
  const vendor = text(b, p, Math.min(p + vlen, e)); p += vlen;
  notes.push(container + ' vendor string: "' + vendor + '"');
  tags.push({ container: container, key: 'VENDOR', label: 'Encoder vendor', value: vendor || '(empty)', bytes: vlen });
  const n = u32le(b, p); p += 4;
  for (let i = 0; i < n && p + 4 <= e; i++) {
    const len = u32le(b, p); p += 4;
    const raw = text(b, p, Math.min(p + len, e));
    p += len;
    const eq = raw.indexOf('=');
    const key = eq > 0 ? raw.slice(0, eq) : raw;
    const val = eq > 0 ? raw.slice(eq + 1) : '';
    tags.push({ container: container, key: key.toUpperCase(), label: key, value: val, bytes: len });
  }
}

/* ---------------------------------------------------------------- Ogg */

export function parseOgg(b, tags, notes) {
  const vIdx = indexOf(b, '\x03vorbis');
  const oIdx = indexOf(b, 'OpusTags');
  if (vIdx >= 0) parseVorbisComment(b, vIdx + 7, b.length, 'Vorbis', tags, notes);
  else if (oIdx >= 0) parseVorbisComment(b, oIdx + 8, b.length, 'Opus', tags, notes);
  else notes.push('Ogg container, no comment header found in the first pass.');
  const serial = b.length > 30 ? u32le(b, 14) : 0;
  notes.push('Ogg logical stream serial 0x' + serial.toString(16));
}

function indexOf(b, s) {
  const first = s.charCodeAt(0);
  const n = b.length - s.length;
  for (let i = 0; i <= n; i++) {
    if (b[i] !== first) continue;
    let ok = true;
    for (let j = 1; j < s.length; j++) if (b[i + j] !== s.charCodeAt(j)) { ok = false; break; }
    if (ok) return i;
  }
  return -1;
}

/* ---------------------------------------------------------------- WAV */

export function parseWAV(b, tags, notes, info) {
  let p = 12;
  while (p + 8 <= b.length) {
    const id = fourcc(b, p);
    const size = u32le(b, p + 4);
    const s = p + 8;
    const e = Math.min(s + size, b.length);
    if (id === 'fmt ' && size >= 16) {
      const fmt = u16le(b, s);
      const ch = u16le(b, s + 2);
      const sr = u32le(b, s + 4);
      const bps = u16le(b, s + 14);
      info.push({ k: 'Sample rate', v: sr + ' Hz' });
      info.push({ k: 'Channels', v: String(ch) });
      info.push({ k: 'Bit depth', v: bps + '-bit' });
      info.push({ k: 'Format tag', v: (fmt === 1 ? 'PCM' : fmt === 3 ? 'IEEE float' : fmt === 0xfffe ? 'extensible' : '0x' + fmt.toString(16)) });
    } else if (id === 'LIST' && fourcc(b, s) === 'INFO') {
      let q = s + 4;
      while (q + 8 <= e) {
        const sid = fourcc(b, q);
        const slen = u32le(b, q + 4);
        const val = latin(b, q + 8, Math.min(q + 8 + slen, e));
        const map = { INAM: 'Title', IART: 'Artist', ICMT: 'Comment', ICRD: 'Created', ISFT: 'Software', IENG: 'Engineer', ITCH: 'Technician', IGNR: 'Genre', IPRD: 'Product', ISBJ: 'Subject', ICOP: 'Copyright', IKEY: 'Keywords', IMED: 'Medium', ISRC: 'Source', ISRF: 'Source form' };
        tags.push({ container: 'RIFF LIST/INFO', key: sid, label: map[sid] || sid, value: val, bytes: slen });
        q += 8 + slen + (slen % 2);
      }
    } else if (id === 'id3 ' || id === 'ID3 ') {
      notes.push('WAVE file carries an embedded ID3 tag (' + fmtBytes(size) + ').');
      const sub = b.subarray(s, e);
      if (sub.length > 10 && threecc(sub, 0) === 'ID3') parseID3v2(sub, tags, notes);
    } else if (id === 'bext') {
      const originator = latin(b, s, s + 32);
      const ref = latin(b, s + 32, s + 64);
      const date = latin(b, s + 64, s + 74);
      const time = latin(b, s + 74, s + 82);
      notes.push('Broadcast Wave (bext) chunk — a production master, not a distributor transcode.');
      tags.push({ container: 'bext', key: 'Originator', label: 'Originator', value: originator, bytes: 32 });
      tags.push({ container: 'bext', key: 'OriginatorRef', label: 'Originator reference', value: ref, bytes: 32 });
      tags.push({ container: 'bext', key: 'OriginationDate', label: 'Origination date', value: (date + ' ' + time).trim(), bytes: 18 });
      if (size > 602) {
        let q = s + 602, hist = '';
        while (q < e && b[q] !== 0) hist += String.fromCharCode(b[q++]);
        if (hist) tags.push({ container: 'bext', key: 'CodingHistory', label: 'Coding history', value: hist.slice(0, 400), bytes: e - s - 602 });
      }
    } else if (id === 'iXML' || id === 'axml' || id === 'XMP ') {
      const raw = text(b, s, e).slice(0, 300);
      tags.push({ container: 'RIFF ' + id.trim(), key: id.trim(), label: 'XML metadata', value: raw || '(binary)', bytes: size });
    } else if (id === 'smpl' || id === 'cue ' || id === 'adtl' || id === 'inst') {
      tags.push({ container: 'RIFF', key: id.trim(), label: 'Sample / cue metadata', value: fmtBytes(size), bytes: size });
    } else if (id === 'PAD ' || id === 'JUNK' || id === 'fact' || id === 'PEAK') {
      tags.push({ container: 'RIFF', key: id.trim(), label: id.trim(), value: fmtBytes(size), bytes: size });
    } else if (id === 'data') {
      info.push({ k: 'Audio data', v: fmtBytes(size) });
    } else {
      tags.push({ container: 'RIFF', key: id, label: 'Chunk ' + id, value: fmtBytes(size), bytes: size });
    }
    p = s + size + (size % 2);
  }
}

/* ---------------------------------------------------------------- AIFF */

export function parseAIFF(b, tags, notes, info) {
  let p = 12;
  while (p + 8 <= b.length) {
    const id = fourcc(b, p);
    const size = u32be(b, p + 4);
    const s = p + 8;
    const e = Math.min(s + size, b.length);
    if (id === 'COMM' && size >= 18) {
      const ch = u16be(b, s);
      const frames = u32be(b, s + 2);
      const bps = u16be(b, s + 6);
      const rate = ext80(b, s + 8);
      info.push({ k: 'Channels', v: String(ch) });
      info.push({ k: 'Bit depth', v: bps + '-bit' });
      info.push({ k: 'Sample rate', v: Math.round(rate) + ' Hz' });
      info.push({ k: 'Frames', v: frames.toLocaleString() });
    } else if (id === 'NAME' || id === 'AUTH' || id === '(c) ' || id === 'ANNO') {
      const map = { NAME: 'Title', AUTH: 'Artist', '(c) ': 'Copyright', ANNO: 'Annotation' };
      tags.push({ container: 'AIFF', key: id, label: map[id] || id, value: text(b, s, e), bytes: size });
    } else if (id === 'ID3 ' || id === 'id3 ') {
      const sub = b.subarray(s, e);
      if (sub.length > 10 && threecc(sub, 0) === 'ID3') parseID3v2(sub, tags, notes);
    }
    p = s + size + (size % 2);
  }
}

function ext80(b, o) {
  const exp = ((b[o] & 0x7f) << 8) | b[o + 1];
  let mant = 0;
  for (let i = 2; i < 10; i++) mant = mant * 256 + b[o + i];
  if (exp === 0 && mant === 0) return 0;
  return mant * Math.pow(2, exp - 16383 - 63);
}

/* ---------------------------------------------------------------- MP4 */

const MP4_ATOMS = {
  '\u00a9nam': 'Title', '\u00a9ART': 'Artist', '\u00a9alb': 'Album', '\u00a9day': 'Date',
  '\u00a9too': 'Encoder', '\u00a9cmt': 'Comment', '\u00a9gen': 'Genre', '\u00a9wrt': 'Composer',
  '\u00a9lyr': 'Lyrics', '\u00a9grp': 'Grouping', '\u00a9cpy': 'Copyright', '\u00a9des': 'Description',
  'covr': 'Cover art', 'trkn': 'Track', 'disk': 'Disc', 'tmpo': 'BPM', 'cpil': 'Compilation',
  'aART': 'Album artist', 'soal': 'Sort album', 'soar': 'Sort artist', 'sonm': 'Sort name'
};

export function parseMP4(b, tags, notes, info) {
  const ftyp = b.length > 12 ? fourcc(b, 4) : '';
  notes.push('MP4 brand: ' + ftyp);
  const walk = (start, end, depth) => {
    let p = start;
    let guard = 0;
    while (p + 8 <= end && guard++ < 400) {
      let size = u32be(b, p);
      const type = fourcc(b, p + 4);
      let head = 8;
      if (size === 1) { size = u64be(b, p + 8); head = 16; }
      if (size === 0) size = end - p;
      if (size < head || p + size > end + 1) break;
      const s = p + head, e = p + size;
      if (type === 'moov' || type === 'udta' || type === 'trak' || type === 'mdia') walk(s, e, depth + 1);
      else if (type === 'meta') walk(s + 4, e, depth + 1);
      else if (type === 'ilst') walkIlst(s, e);
      p += size;
    }
  };
  const walkIlst = (start, end) => {
    let p = start;
    let guard = 0;
    while (p + 8 <= end && guard++ < 200) {
      let size = u32be(b, p);
      const type = fourcc(b, p + 4);
      if (size < 8 || p + size > end + 1) break;
      let q = p + 8;
      let value = '';
      let bytes = size - 8;
      while (q + 8 <= p + size) {
        const dsize = u32be(b, q);
        const dtype = fourcc(b, q + 4);
        if (dsize < 8 || q + dsize > p + size + 1) break;
        if (dtype === 'data') {
          const kind = u32be(b, q + 8) & 0xffffff;
          const ds = q + 16;
          const de = q + dsize;
          if (type === 'covr') value = fmtBytes(de - ds) + ' image (type ' + kind + ')';
          else if (kind === 1) value = text(b, ds, de);
          else if (kind === 21 || kind === 0) value = text(b, ds, de) || ('0x' + hexPreview(b, ds, Math.min(8, de - ds)));
          else value = hexPreview(b, ds, de - ds);
        } else if (dtype === 'mean' || dtype === 'name') {
          // freeform atom ---- : mean = com.apple.iTunes, name = field name
          if (dtype === 'name') value = '[' + text(b, q + 12, q + dsize) + '] ' + value;
        }
        q += dsize;
      }
      const key = atomName(b, p + 4);
      const label = MP4_ATOMS[key] || ('atom ' + key.replace(/[^\x20-\x7e\u00a9]/g, '?'));
      tags.push({ container: 'MP4 / ilst', key: key, label: label, value: value || '(empty)', bytes: bytes });
      p += size;
    }
  };
  walk(0, b.length, 0);
}

/* ---------------------------------------------------------------- public */

export function parseAll(bytes, filename) {
  const tags = [];
  const notes = [];
  const info = [];
  const c = detectContainer(bytes, filename);
  let offset = 0;

  try {
    if (c.format === 'mp3') {
      if (bytes.length > 10 && threecc(bytes, 0) === 'ID3') offset = parseID3v2(bytes, tags, notes);
      parseID3v1(bytes, tags, notes);
      parseAPEv2(bytes, tags, notes);
      if (offset) {
        // first MPEG frame header after the tag tells us bitrate/sample rate
        for (let i = offset; i < Math.min(offset + 8192, bytes.length - 4); i++) {
          if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) {
            const h = mp3Header(bytes, i);
            if (h) { info.push({ k: 'MPEG', v: h.version + ' layer ' + h.layer }); info.push({ k: 'Bitrate', v: h.bitrate + ' kbps' }); info.push({ k: 'Sample rate', v: h.sr + ' Hz' }); info.push({ k: 'Channel mode', v: h.mode }); }
            break;
          }
        }
      }
    } else if (c.format === 'flac') {
      if (threecc(bytes, 0) === 'ID3') { const o = parseID3v2(bytes, tags, notes); notes.push('FLAC file starts with an ID3 tag — non-standard, usually a tagging tool round-trip.'); }
      parseFLAC(bytes, tags, notes, info);
    } else if (c.format === 'ogg') {
      parseOgg(bytes, tags, notes);
    } else if (c.format === 'wav') {
      parseWAV(bytes, tags, notes, info);
    } else if (c.format === 'aiff') {
      parseAIFF(bytes, tags, notes, info);
    } else if (c.format === 'mp4') {
      parseMP4(bytes, tags, notes, info);
    } else if (c.format === 'ape') {
      parseAPEv2(bytes, tags, notes);
      parseID3v1(bytes, tags, notes);
    }
  } catch (err) {
    notes.push('parser error: ' + (err && err.message ? err.message : String(err)));
  }

  return { container: c, tags: tags, notes: notes, info: info };
}

function mp3Header(b, o) {
  const versionBits = (b[o + 1] >> 3) & 3;
  const layerBits = (b[o + 1] >> 1) & 3;
  const brIndex = (b[o + 2] >> 4) & 0xf;
  const srIndex = (b[o + 2] >> 2) & 3;
  const chMode = (b[o + 3] >> 6) & 3;
  if (brIndex === 0 || brIndex === 15 || srIndex === 3) return null;
  const versions = { 3: 'MPEG-1', 2: 'MPEG-2', 0: 'MPEG-2.5' };
  const layers = { 3: 'I', 2: 'II', 1: 'III' };
  const bitratesV1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const rates = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  return {
    version: versions[versionBits] || 'MPEG',
    layer: layers[layerBits] || '?',
    bitrate: bitratesV1L3[brIndex] || 0,
    sr: (rates[versionBits] || rates[3])[srIndex] || 0,
    mode: ['stereo', 'joint stereo', 'dual channel', 'mono'][chMode]
  };
}
