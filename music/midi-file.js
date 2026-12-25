/* Excavationpro Studio — Standard MIDI File reader/writer.
   Pure JavaScript, no dependencies. Supports metrical type 0/1/2 files,
   running status, tempo maps, time signatures, program changes, and notes. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MidiFile = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_BYTES = 8 * 1024 * 1024;
  const DEFAULT_TEMPO = 500000;
  const CHANNEL_MESSAGES = new Set([0x80, 0x90, 0xA0, 0xB0, 0xC0, 0xD0, 0xE0]);

  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    throw new Error('MIDI input must be an ArrayBuffer or Uint8Array.');
  }

  function readU32(bytes, offset) {
    return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
  }

  function readU16(bytes, offset) {
    return (bytes[offset] << 8) | bytes[offset + 1];
  }

  function ascii(bytes, offset, length) {
    let out = '';
    for (let i = 0; i < length; i += 1) out += String.fromCharCode(bytes[offset + i] || 0);
    return out;
  }

  function readVarLen(bytes, state, limit) {
    let value = 0;
    let count = 0;
    while (state.pos < limit) {
      const byte = bytes[state.pos];
      state.pos += 1;
      value = (value << 7) | (byte & 0x7f);
      count += 1;
      if (!(byte & 0x80)) return value;
      if (count > 4) throw new Error('MIDI variable-length value is too long.');
    }
    throw new Error('MIDI file ended inside a variable-length value.');
  }

  function writeVarLen(value) {
    let n = Math.max(0, Math.floor(Number(value) || 0));
    const out = [n & 0x7f];
    n >>>= 7;
    while (n > 0) {
      out.unshift((n & 0x7f) | 0x80);
      n >>>= 7;
    }
    return out;
  }

  function utf8Text(bytes) {
    try {
      if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
    } catch (error) { /* fall through */ }
    return Array.from(bytes).map((v) => String.fromCharCode(v)).join('');
  }

  function parseTempoMapForDivision(tempoEvents, ticksPerQuarter) {
    const tpq = Math.max(1, Number(ticksPerQuarter) || 480);
    const events = [];
    const sorted = (tempoEvents || []).slice().sort((a, b) => a.tick - b.tick);
    if (!sorted.length || sorted[0].tick > 0) events.push({ tick: 0, usPerQuarter: DEFAULT_TEMPO });
    for (const event of sorted) {
      const us = Number(event.usPerQuarter);
      if (!Number.isFinite(us) || us <= 0) continue;
      if (events.length && events[events.length - 1].tick === event.tick) events[events.length - 1].usPerQuarter = us;
      else events.push({ tick: event.tick, usPerQuarter: us });
    }
    if (!events.length || events[0].tick !== 0) events.unshift({ tick: 0, usPerQuarter: DEFAULT_TEMPO });
    let seconds = 0;
    for (let i = 0; i < events.length; i += 1) {
      const event = events[i];
      if (i > 0) {
        const prev = events[i - 1];
        seconds += ((event.tick - prev.tick) / tpq) * (prev.usPerQuarter / 1000000);
      }
      event.seconds = seconds;
    }
    return events;
  }

  function tickToSeconds(map, tick, ticksPerQuarter) {
    const t = Math.max(0, Number(tick) || 0);
    if (!map.length) return (t / Math.max(1, ticksPerQuarter)) * (DEFAULT_TEMPO / 1000000);
    let lo = 0;
    let hi = map.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (map[mid].tick <= t) lo = mid;
      else hi = mid - 1;
    }
    const event = map[lo];
    return event.seconds + ((t - event.tick) / Math.max(1, ticksPerQuarter)) * (event.usPerQuarter / 1000000);
  }

  function parse(input) {
    const bytes = toBytes(input);
    if (bytes.length < 14) throw new Error('MIDI file is too short.');
    if (bytes.length > MAX_BYTES) throw new Error('MIDI file is larger than 8 MB.');
    if (ascii(bytes, 0, 4) !== 'MThd') throw new Error('Not a Standard MIDI File (missing MThd).');
    const headerLength = readU32(bytes, 4);
    if (headerLength < 6 || 8 + headerLength > bytes.length) throw new Error('MIDI header is invalid.');
    const format = readU16(bytes, 8);
    const trackCount = readU16(bytes, 10);
    const division = readU16(bytes, 12);
    if (division & 0x8000) throw new Error('SMPTE-division MIDI files are not supported.');
    const ticksPerQuarter = division || 480;
    if (![0, 1, 2].includes(format)) throw new Error('Unsupported MIDI format.');
    if (!trackCount || trackCount > 256) throw new Error('MIDI track count is invalid.');
    let pos = 8 + headerLength;
    const rawTracks = [];
    const tempoEvents = [];
    let timeSignature = null;
    const warnings = [];
    for (let trackIndex = 0; trackIndex < trackCount; trackIndex += 1) {
      if (pos + 8 > bytes.length) throw new Error('MIDI track chunk is missing.');
      const chunkId = ascii(bytes, pos, 4);
      const chunkLength = readU32(bytes, pos + 4);
      pos += 8;
      if (chunkId !== 'MTrk') throw new Error('Unexpected MIDI chunk.');
      if (chunkLength > bytes.length - pos) throw new Error('MIDI track extends past the file.');
      const end = pos + chunkLength;
      const limit = end;
      const state = { pos };
      let tick = 0;
      let running = 0;
      let lastTick = 0;
      let name = '';
      const programs = {};
      const activeNotes = new Map();
      const notes = [];
      let programForNote = 0;
      while (state.pos < limit) {
        tick += readVarLen(bytes, state, limit);
        if (tick > 100000000) throw new Error('MIDI track tick position is implausible.');
        lastTick = tick;
        if (state.pos >= limit) break;
        let status = bytes[state.pos];
        let firstData = null;
        if (status < 0x80) {
          if (!running) throw new Error('MIDI running status has no previous status.');
          firstData = status;
          status = running;
          state.pos += 1;
        } else {
          state.pos += 1;
          if (status < 0xF0) running = status;
        }
        if (status === 0xFF) {
          running = 0;
          if (state.pos >= limit) throw new Error('MIDI meta event is truncated.');
          const metaType = bytes[state.pos];
          state.pos += 1;
          const length = readVarLen(bytes, state, limit);
          if (state.pos + length > limit) throw new Error('MIDI meta event is truncated.');
          if (metaType === 0x03) name = utf8Text(bytes.slice(state.pos, state.pos + length)).trim().slice(0, 90);
          else if (metaType === 0x51 && length === 3) {
            const us = (bytes[state.pos] << 16) | (bytes[state.pos + 1] << 8) | bytes[state.pos + 2];
            if (us > 0) tempoEvents.push({ tick, usPerQuarter: us });
          } else if (metaType === 0x58 && length >= 2) {
            const numerator = bytes[state.pos];
            const denominatorPower = bytes[state.pos + 1];
            if (!timeSignature) timeSignature = { numerator, denominator: Math.pow(2, denominatorPower) || 4 };
          } else if (metaType === 0x2F) {
            state.pos += length;
            break;
          }
          state.pos += length;
          continue;
        }
        if (status === 0xF0 || status === 0xF7) {
          running = 0;
          const length = readVarLen(bytes, state, limit);
          if (state.pos + length > limit) throw new Error('MIDI SysEx event is truncated.');
          state.pos += length;
          continue;
        }
        if (status < 0x80 || status >= 0xF0) {
          running = 0;
          state.pos += 1;
          continue;
        }
        const messageType = status & 0xF0;
        const channel = status & 0x0F;
        if (!CHANNEL_MESSAGES.has(messageType)) {
          state.pos += 1;
          continue;
        }
        const data1 = firstData != null ? firstData : (state.pos < limit ? bytes[state.pos++] : 0);
        const twoByte = messageType !== 0xC0 && messageType !== 0xD0;
        const data2 = twoByte ? (state.pos < limit ? bytes[state.pos++] : 0) : 0;
        if (messageType === 0xC0) {
          programs[channel] = data1 & 0x7f;
        } else if (messageType === 0x90 && data2 > 0) {
          programForNote = programs[channel] || 0;
          const key = `${channel}:${data1}`;
          if (!activeNotes.has(key)) activeNotes.set(key, []);
          activeNotes.get(key).push({ tick, midi: data1 & 0x7f, velocity: data2 & 0x7f, program: programForNote });
        } else if (messageType === 0x80 || (messageType === 0x90 && data2 === 0)) {
          const key = `${channel}:${data1}`;
          const queue = activeNotes.get(key);
          if (queue && queue.length) {
            const on = queue.shift();
            if (tick > on.tick) {
              notes.push({
                midi: on.midi,
                startTick: on.tick,
                durationTick: tick - on.tick,
                velocity: on.velocity,
                channel,
                program: on.program
              });
            }
          }
        }
      }
      rawTracks.push({ name, notes, channels: Object.keys(programs).map(Number), programs, lastTick });
      pos = end;
    }
    const tempoMap = parseTempoMapForDivision(tempoEvents, ticksPerQuarter);
    const bpm = tempoMap.length ? 60000000 / tempoMap[0].usPerQuarter : 120;
    const groups = [];
    for (let trackIndex = 0; trackIndex < rawTracks.length; trackIndex += 1) {
      const raw = rawTracks[trackIndex];
      const byGroup = new Map();
      for (const note of raw.notes) {
        const program = note.channel === 9 ? 0 : note.program || 0;
        const key = `${note.channel}:${program}`;
        if (!byGroup.has(key)) byGroup.set(key, { channel: note.channel, program, notes: [] });
        byGroup.get(key).notes.push(note);
      }
      for (const group of byGroup.values()) {
        const baseName = raw.name || `MIDI Track ${trackIndex + 1}`;
        const name = group.channel === 9
          ? (/(drum|kit|perc)/i.test(baseName) ? baseName : `${baseName} · Drums`)
          : `${baseName}${byGroup.size > 1 ? ` · Ch ${group.channel + 1}` : ''}`;
        groups.push({
          name: name.slice(0, 90),
          channel: group.channel,
          program: group.program,
          notes: group.notes.map((note) => ({
            midi: note.midi,
            velocity: note.velocity,
            startTick: note.startTick,
            durationTick: note.durationTick,
            startSeconds: tickToSeconds(tempoMap, note.startTick, ticksPerQuarter),
            durationSeconds: Math.max(0.01, tickToSeconds(tempoMap, note.startTick + note.durationTick, ticksPerQuarter) - tickToSeconds(tempoMap, note.startTick, ticksPerQuarter))
          })).sort((a, b) => a.startSeconds - b.startSeconds || a.midi - b.midi)
        });
      }
    }
    groups.sort((a, b) => a.notes[0].startSeconds - b.notes[0].startSeconds);
    if (!groups.length) warnings.push('No note events were found.');
    return {
      format,
      ticksPerQuarter,
      bpm,
      timeSignature: timeSignature || { numerator: 4, denominator: 4 },
      tempoMap,
      tracks: groups,
      warnings
    };
  }

  function secondsToTick(seconds, bpm, ticksPerQuarter) {
    return Math.max(0, Math.round((Number(seconds) || 0) * (Number(bpm) || 120) / 60 * (ticksPerQuarter || 480)));
  }

  function channelForTrack(index, instrumentId) {
    if (instrumentId === 'drums') return 9;
    const available = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
    return available[index % available.length];
  }

  function encodeTrack(events) {
    const sorted = events.slice().sort((a, b) => a.tick - b.tick || a.order - b.order);
    const bytes = [];
    let previousTick = 0;
    for (const event of sorted) {
      const delta = Math.max(0, event.tick - previousTick);
      previousTick = event.tick;
      bytes.push(...writeVarLen(delta));
      bytes.push(...event.bytes);
    }
    bytes.push(...writeVarLen(0), 0xFF, 0x2F, 0x00);
    return bytes;
  }

  function write(input) {
    const options = input || {};
    const tracks = Array.isArray(options.tracks) ? options.tracks : [];
    const bpm = Number(options.bpm) > 0 ? Number(options.bpm) : 96;
    const ticksPerQuarter = Number(options.ticksPerQuarter) > 0 ? Number(options.ticksPerQuarter) : 480;
    const beatsPerBar = [3, 4, 5, 6].includes(Number(options.beatsPerBar)) ? Number(options.beatsPerBar) : 4;
    const usPerQuarter = Math.round(60000000 / bpm);
    const conductorName = Array.from('Music Architect').map((ch) => ch.charCodeAt(0));
    const tempoTrack = [
      { tick: 0, order: 0, bytes: [0xFF, 0x03, ...writeVarLen(conductorName.length), ...conductorName] },
      { tick: 0, order: 1, bytes: [0xFF, 0x51, 0x03, (usPerQuarter >> 16) & 0xff, (usPerQuarter >> 8) & 0xff, usPerQuarter & 0xff] },
      { tick: 0, order: 2, bytes: [0xFF, 0x58, 0x04, beatsPerBar & 0xff, 2, 24, 8] }
    ];
    const chunks = [encodeTrack(tempoTrack)];
    let channelIndex = 0;
    for (const track of tracks) {
      const name = String(track.name || 'MIDI').slice(0, 90);
      const instrument = String(track.instrument || 'epiano');
      const channel = channelForTrack(channelIndex, instrument);
      if (instrument !== 'drums') channelIndex += 1;
      const program = Math.max(0, Math.min(127, Number(track.gmProgram) || 0));
      const events = [];
      const nameBytes = Array.from(name).map((ch) => ch.charCodeAt(0)).slice(0, 90);
      events.push({ tick: 0, order: 0, bytes: [0xFF, 0x03, ...writeVarLen(nameBytes.length), ...nameBytes] });
      events.push({ tick: 0, order: 1, bytes: [0xC0 | channel, program & 0x7f] });
      for (const note of track.notes || []) {
        const midi = Math.max(0, Math.min(127, Math.round(Number(note.midi) || 60)));
        const velocity = Math.max(1, Math.min(127, Math.round(Number(note.velocity) || 100)));
        const start = Math.max(0, Number(note.startSeconds) || 0);
        const duration = Math.max(0.01, Number(note.durationSeconds) || 0.25);
        const startTick = secondsToTick(start, bpm, ticksPerQuarter);
        const endTick = Math.max(startTick + 1, secondsToTick(start + duration, bpm, ticksPerQuarter));
        events.push({ tick: endTick, order: 2, bytes: [0x80 | channel, midi, 0] });
        events.push({ tick: startTick, order: 3, bytes: [0x90 | channel, midi, velocity] });
      }
      chunks.push(encodeTrack(events));
    }
    const header = [
      0x4D, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06,
      0x00, 0x01,
      (chunks.length >> 8) & 0xff, chunks.length & 0xff,
      (ticksPerQuarter >> 8) & 0xff, ticksPerQuarter & 0xff
    ];
    const total = header.length + chunks.reduce((sum, chunk) => sum + 8 + chunk.length, 0);
    const out = new Uint8Array(total);
    out.set(header, 0);
    let offset = header.length;
    for (const chunk of chunks) {
      out[offset++] = 0x4D; out[offset++] = 0x54; out[offset++] = 0x72; out[offset++] = 0x6B;
      out[offset++] = (chunk.length >> 24) & 0xff;
      out[offset++] = (chunk.length >> 16) & 0xff;
      out[offset++] = (chunk.length >> 8) & 0xff;
      out[offset++] = chunk.length & 0xff;
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }

  return {
    parse,
    write,
    secondsToTick,
    tickToSeconds,
    parseTempoMap: parseTempoMapForDivision,
    MAX_BYTES,
    VERSION: '1.0.0'
  };
});
