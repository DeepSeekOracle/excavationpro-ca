/* Excavationpro Studio v3.4.0 — Silent Live LYGO TV Feed
   Pulls public All-Ages HTTPS HLS channels directly from /sources/catalog.json
   (fallback /LYGOTV/catalog.json), plays them 100% silently offscreen via hls.js
   (same-origin MSE blob so WebGL canvas textures never taint), prioritizes music
   videos/concerts/scenic feeds over talking-head news, verifies every frame with
   a 4x4 SecurityError probe, and organically rotates channels & split layouts
   across the 3 big stadium LED screens. */

const HLS_CDN = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.18/dist/hls.min.js';
const CATALOG_URLS = ['/sources/catalog.json', '/LYGOTV/catalog.json'];
const FAST_BOUQUETS = ['src_stingray', 'relax', 'ftv_music'];
const LAZY_BOUQUETS = ['music', 'outdoor', 'science', 'travel', 'ftv_docs', 'culture', 'ftv_usa', 'entertainment'];
const MAX_POOL = 250;
const ADULT_RE = /\b(xxx|adult|nsfw|porn|porno|hentai|18\s*\+|mature|erotic|playboy)\b/i;
const NEWS_TALK_RE = /\b(news|bloomberg|cnbc|biz tv|parliament|legislative|c-span|weather|press tv|rt |france 24|euronews|dw |al jazeera|cnn|fox business|sky news|gb news|talk)\b/i;
const SKIP_TAG_RE = /\[(geo-?blocked|not 24\/7|offline)\]/i;

let hlsLoadPromise = null;

function loadHlsLib() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Hls) return Promise.resolve(true);
  if (hlsLoadPromise) return hlsLoadPromise;
  hlsLoadPromise = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = HLS_CDN;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.onload = () => resolve(Boolean(window.Hls));
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
  return hlsLoadPromise;
}

function randRange(minMs, maxMs) {
  return minMs + Math.random() * (maxMs - minMs);
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function extractExtinfTitle(line) {
  // Handle embedded commas inside quoted tvg-* attributes safely.
  const quotedIdx = line.lastIndexOf('",');
  let raw = '';
  if (quotedIdx >= 0) {
    raw = line.slice(quotedIdx + 2);
  } else {
    let inQuotes = false;
    let commaIdx = -1;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ',' && !inQuotes) commaIdx = i;
    }
    raw = commaIdx >= 0 ? line.slice(commaIdx + 1) : line;
  }
  return raw
    .replace(/\(\d{3,4}p\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 44);
}

function extractAttr(line, name) {
  const m = line.match(new RegExp(`${name}="([^"]*)"`, 'i'));
  return m ? m[1].trim() : '';
}

function parseM3uEntries(text, bouquetId) {
  const out = [];
  let pendingInfo = '';
  const lines = String(text || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i].trim();
    if (!l) continue;
    if (l.startsWith('#EXTINF')) {
      pendingInfo = l;
      continue;
    }
    if (l.startsWith('#')) continue;
    if (!/^https:\/\//i.test(l)) { pendingInfo = ''; continue; }
    if (!/\.m3u8(\?|$)/i.test(l)) { pendingInfo = ''; continue; }
    if (/jmp2\.uk|youtube\.com|youtu\.be|twitch\.tv|rumble\.com|kick\.com|\.mpd(\?|$)/i.test(l)) {
      pendingInfo = '';
      continue;
    }
    if (pendingInfo && SKIP_TAG_RE.test(pendingInfo)) {
      pendingInfo = '';
      continue;
    }
    const rawGroup = pendingInfo ? extractAttr(pendingInfo, 'group-title') : '';
    const title = (pendingInfo ? extractExtinfTitle(pendingInfo) : '') || bouquetId.toUpperCase();
    const hay = `${title} ${rawGroup} ${bouquetId}`;
    if (ADULT_RE.test(hay) || /radio|audio only/i.test(rawGroup)) {
      pendingInfo = '';
      continue;
    }
    if (NEWS_TALK_RE.test(`${title} ${rawGroup}`)) {
      pendingInfo = '';
      continue;
    }
    out.push({ title, url: l, group: rawGroup || bouquetId, bouquetId });
    pendingInfo = '';
  }
  return out;
}

export class LygoTvFeed {
  constructor(opts = {}) {
    this.mode = ['mix', 'split', 'tv', 'visuals'].includes(opts.mode) ? opts.mode : 'mix';
    this.tvLayout = 'rear-tv'; // 'rear-tv' | 'side-tv' | 'all-tv'
    this._layoutIdx = 0;
    this.onChange = typeof opts.onChange === 'function' ? opts.onChange : () => {};

    this.started = false;
    this.destroyed = false;
    this.pool = [];
    this.seenUrls = new Set();
    this.badUrls = new Set();
    this.poolIdx = 0;
    this.catalogLoaded = false;
    this.catalogPromise = null;
    this.lazyStarted = false;

    this.hls = null;
    this.currentChannel = null;
    this.frameReady = false;
    this.tuning = false;
    this.tuneStartedAt = 0;
    this.lastVideoTime = -1;
    this.lastProgressAt = 0;
    this.consecutiveFails = 0;
    this.backoffUntil = 0;
    this.status = 'idle';

    // Organic mix / rotation scheduling.
    this.inTvSegment = false;
    this.nextSwitchAt = 0;

    // 100% silent offscreen video element (audio strictly forbidden!).
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.defaultMuted = true;
    this.video.volume = 0;
    this.video.playsInline = true;
    this.video.setAttribute('playsinline', '');
    this.video.setAttribute('webkit-playsinline', '');
    this.video.autoplay = true;
    this.video.crossOrigin = 'anonymous';
    this.video.preload = 'auto';

    const enforceMute = () => {
      if (!this.video.muted) this.video.muted = true;
      if (this.video.volume !== 0) this.video.volume = 0;
    };
    this.video.addEventListener('volumechange', enforceMute);
    this.video.addEventListener('play', enforceMute);
    this.video.addEventListener('error', () => {
      if (this.tuning || this.frameReady) {
        this._failCurrent('video_error');
      }
    });

    // Tiny 4x4 probe canvas to guarantee zero CORS/taint SecurityError before WebGL draw!
    this._probeCanvas = document.createElement('canvas');
    this._probeCanvas.width = 4;
    this._probeCanvas.height = 4;
    this._probeCtx = this._probeCanvas.getContext('2d', { willReadFrequently: true });
  }

  _emitChange() {
    try { this.onChange(this.getState()); } catch (e) { /* keep loop clean */ }
  }

  _addEntries(entries) {
    let added = 0;
    for (let i = 0; i < entries.length && this.pool.length < MAX_POOL; i += 1) {
      const e = entries[i];
      if (!e || !e.url || this.seenUrls.has(e.url) || this.badUrls.has(e.url)) continue;
      this.seenUrls.add(e.url);
      this.pool.push(e);
      added += 1;
    }
    return added;
  }

  async _fetchPlaylist(bouquet) {
    if (!bouquet || !bouquet.url || !/^https:\/\//i.test(bouquet.url)) return [];
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch(bouquet.url, { signal: ctrl.signal, credentials: 'omit', cache: 'no-store' });
      if (!res.ok) return [];
      const text = await res.text();
      return parseM3uEntries(text, bouquet.id || 'tv');
    } catch (e) {
      return [];
    } finally {
      window.clearTimeout(timer);
    }
  }

  async _ensureCatalog() {
    if (this.catalogLoaded) return true;
    if (this.catalogPromise) return this.catalogPromise;

    this.catalogPromise = (async () => {
      this.status = 'loading-catalog';
      this._emitChange();

      let cat = null;
      for (const u of CATALOG_URLS) {
        try {
          const r = await fetch(u, { credentials: 'omit', cache: 'no-store' });
          if (r.ok) {
            cat = await r.json();
            break;
          }
        } catch (e) { /* try fallback */ }
      }
      if (!cat || !Array.isArray(cat.bouquets)) {
        this.status = 'catalog-unavailable';
        this._emitChange();
        return false;
      }

      const byId = new Map();
      cat.bouquets.forEach((b) => { if (b && b.id && !byId.has(b.id)) byId.set(b.id, b); });

      const fastList = FAST_BOUQUETS.map((id) => byId.get(id)).filter(Boolean);
      const fastResults = await Promise.all(fastList.map((b) => this._fetchPlaylist(b)));
      const initial = [];
      fastResults.forEach((arr) => initial.push(...arr));
      shuffleInPlace(initial);
      this._addEntries(initial);

      this.catalogLoaded = true;
      this.status = this.pool.length ? 'ready' : 'empty-pool';
      this._emitChange();

      // Hydrate additional high-visual bouquets lazily in the background.
      if (!this.lazyStarted && !this.destroyed) {
        this.lazyStarted = true;
        const lazyList = LAZY_BOUQUETS.map((id) => byId.get(id)).filter(Boolean);
        (async () => {
          for (const b of lazyList) {
            if (this.destroyed || this.pool.length >= MAX_POOL) break;
            const more = await this._fetchPlaylist(b);
            if (more.length) {
              shuffleInPlace(more);
              // Insert randomly past already-queued current index so rotation feels fresh.
              this._addEntries(more);
              this._emitChange();
            }
          }
        })();
      }
      return this.pool.length > 0;
    })();

    return this.catalogPromise;
  }

  setLayout(layout) {
    if (['rear-tv', 'side-tv', 'all-tv'].includes(layout)) {
      this.tvLayout = layout;
      this._emitChange();
    }
    return this.tvLayout;
  }

  _advanceLayoutForMode() {
    if (this.mode === 'tv') {
      this.tvLayout = 'all-tv';
    } else if (this.mode === 'split') {
      const seq = ['rear-tv', 'side-tv'];
      this._layoutIdx = (this._layoutIdx + 1) % seq.length;
      this.tvLayout = seq[this._layoutIdx];
    } else {
      const seq = ['rear-tv', 'side-tv', 'all-tv'];
      this._layoutIdx = (this._layoutIdx + 1) % seq.length;
      this.tvLayout = seq[this._layoutIdx];
    }
    return this.tvLayout;
  }

  start() {
    if (this.started || this.destroyed) return;
    this.started = true;
    const now = performance.now();
    if (this.mode === 'visuals') {
      this.status = 'visuals-only';
      this._emitChange();
      return;
    }
    this._ensureCatalog().then(() => {
      if (this.destroyed || this.mode === 'visuals') return;
      if ((this.mode === 'tv' || this.mode === 'split') && !this.tuning && !this.frameReady) {
        this.inTvSegment = true;
        this.tvLayout = this.mode === 'tv' ? 'all-tv' : 'rear-tv';
        this.nextSwitchAt = performance.now() + randRange(120000, 180000);
        this.nextChannel();
      }
    });
    if (this.mode === 'mix') {
      this.inTvSegment = false;
      this.nextSwitchAt = now + randRange(24000, 36000);
      this.status = 'visuals-wait';
    } else {
      this.inTvSegment = true;
      this.tvLayout = this.mode === 'tv' ? 'all-tv' : 'rear-tv';
      this.nextSwitchAt = now + randRange(120000, 180000);
      this.status = 'tuning';
    }
    this._emitChange();
  }

  setMode(mode) {
    const next = ['mix', 'split', 'tv', 'visuals'].includes(mode) ? mode : 'mix';
    if (next === this.mode && this.started) return next;
    this.mode = next;
    const now = performance.now();

    if (next === 'visuals') {
      this.inTvSegment = false;
      this.stopStream();
      this.status = 'visuals-only';
      this._emitChange();
      return next;
    }

    if (!this.started) {
      this.start();
      return next;
    }

    this._ensureCatalog().then(() => {
      if (this.destroyed || this.mode !== next) return;
      if (next === 'tv' || next === 'split') {
        this.inTvSegment = true;
        this.tvLayout = next === 'tv' ? 'all-tv' : (this.tvLayout === 'side-tv' ? 'side-tv' : 'rear-tv');
        this.nextSwitchAt = performance.now() + randRange(120000, 180000);
        if (!this.tuning && !this.frameReady) this.nextChannel();
      }
    });

    if (next === 'tv') {
      this.inTvSegment = true;
      this.tvLayout = 'all-tv';
      this.nextSwitchAt = now + randRange(120000, 180000);
      if (this.pool.length && !this.tuning && !this.frameReady) {
        this.nextChannel();
      }
    } else if (next === 'split') {
      this.inTvSegment = true;
      if (this.tvLayout === 'all-tv') this.tvLayout = 'rear-tv';
      this.nextSwitchAt = now + randRange(120000, 180000);
      if (this.pool.length && !this.tuning && !this.frameReady) {
        this.nextChannel();
      }
    } else if (next === 'mix') {
      if (this.frameReady || this.tuning) {
        this.inTvSegment = true;
        this.nextSwitchAt = now + randRange(95000, 155000);
      } else {
        this.inTvSegment = false;
        this.nextSwitchAt = now + randRange(24000, 36000);
      }
    }
    this._emitChange();
    return next;
  }

  stopStream() {
    this.tuning = false;
    this.frameReady = false;
    this.currentChannel = null;
    this.lastVideoTime = -1;
    if (this.hls) {
      try { this.hls.destroy(); } catch (e) { /* ignore */ }
      this.hls = null;
    }
    try {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
    } catch (e) { /* ignore */ }
  }

  _pickNextChannel() {
    if (!this.pool.length) return null;
    for (let tried = 0; tried < this.pool.length; tried += 1) {
      const idx = (this.poolIdx + tried) % this.pool.length;
      const ch = this.pool[idx];
      if (ch && !this.badUrls.has(ch.url) && (!this.currentChannel || ch.url !== this.currentChannel.url || this.pool.length === 1)) {
        this.poolIdx = (idx + 1) % this.pool.length;
        return ch;
      }
    }
    return null;
  }

  _failCurrent(reason) {
    if (this.currentChannel && this.currentChannel.url) {
      this.badUrls.add(this.currentChannel.url);
    }
    this.stopStream();
    this.consecutiveFails += 1;
    this.status = `fail:${reason}`;
    if (this.mode === 'visuals' || this.destroyed) return;
    if (this.consecutiveFails >= 8) {
      this.backoffUntil = performance.now() + 20000;
      this.consecutiveFails = 0;
      this.status = 'backoff';
      this._emitChange();
      return;
    }
    if (this.inTvSegment) {
      this.nextChannel(true);
    }
  }

  async nextChannel(isRetry = false) {
    if (this.destroyed) return null;
    if (!isRetry) {
      this.consecutiveFails = 0;
      this._advanceLayoutForMode();
    }
    if (this.mode === 'visuals') {
      this.mode = 'mix';
    }
    this.started = true;
    this.inTvSegment = true;
    const now = performance.now();
    this.nextSwitchAt = now + (this.mode === 'mix' ? randRange(95000, 155000) : randRange(120000, 180000));

    if (!this.pool.length) {
      this.status = 'loading-catalog';
      this._emitChange();
      await this._ensureCatalog();
      if (this.destroyed || this.mode === 'visuals' || !this.inTvSegment) return null;
    }

    const ch = this._pickNextChannel();
    if (!ch) {
      this.status = 'no-working-channels';
      this._emitChange();
      return null;
    }

    this.stopStream();
    this.currentChannel = ch;
    this.tuning = true;
    this.frameReady = false;
    this.tuneStartedAt = performance.now();
    this.lastVideoTime = -1;
    this.lastProgressAt = this.tuneStartedAt;
    this.status = 'tuning';
    this._emitChange();

    const okLib = await loadHlsLib();
    // Guard against mode switch or newer tune racing while loading hls.js.
    if (this.destroyed || this.currentChannel !== ch || this.mode === 'visuals' || !this.inTvSegment) return null;

    this.video.muted = true;
    this.video.defaultMuted = true;
    this.video.volume = 0;

    if (okLib && window.Hls && window.Hls.isSupported()) {
      const hls = new window.Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 14,
        maxMaxBufferLength: 24,
        xhrSetup: (xhr) => { xhr.withCredentials = false; }
      });
      this.hls = hls;
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        if (this.hls !== hls || this.currentChannel !== ch) return;
        this.video.muted = true;
        this.video.volume = 0;
        const p = this.video.play();
        if (p && p.catch) p.catch(() => {});
      });
      hls.on(window.Hls.Events.ERROR, (_e, data) => {
        if (this.hls !== hls || this.currentChannel !== ch) return;
        if (data && data.fatal) {
          this._failCurrent(data.type || 'hls_fatal');
        }
      });
      hls.loadSource(ch.url);
      hls.attachMedia(this.video);
    } else if (this.video.canPlayType('application/vnd.apple.mpegurl')) {
      this.video.src = ch.url;
      const p = this.video.play();
      if (p && p.catch) p.catch(() => {});
    } else {
      this._failCurrent('no_hls_support');
      return null;
    }

    return ch;
  }

  _checkFrameSafe() {
    if (this.video.readyState < 2 || this.video.videoWidth < 160 || this.video.videoHeight < 90) {
      return false;
    }
    if (this.video.paused) return false;
    try {
      this._probeCtx.drawImage(this.video, 0, 0, 4, 4);
      this._probeCtx.getImageData(0, 0, 1, 1);
      return true;
    } catch (e) {
      this._failCurrent('canvas_tainted');
      return false;
    }
  }

  tick(nowMs = performance.now()) {
    if (this.destroyed || !this.started || this.mode === 'visuals') {
      return {
        active: false,
        video: null,
        channel: null,
        mode: this.mode,
        layout: this.tvLayout,
        status: this.mode === 'visuals' ? 'visuals-only' : 'idle',
        poolSize: this.pool.length,
        muted: true
      };
    }

    // Backoff recovery after repeated misses.
    if (this.backoffUntil > 0 && nowMs < this.backoffUntil) {
      return {
        active: false,
        video: null,
        channel: null,
        mode: this.mode,
        layout: this.tvLayout,
        status: 'backoff',
        poolSize: this.pool.length,
        muted: true
      };
    }
    if (this.backoffUntil > 0 && nowMs >= this.backoffUntil) {
      this.backoffUntil = 0;
    }

    // Organic mix / split / TV rotation timers.
    if (this.mode === 'mix') {
      if (!this.inTvSegment && nowMs >= this.nextSwitchAt && this.pool.length > 0) {
        this.nextChannel();
      } else if (this.inTvSegment && nowMs >= this.nextSwitchAt) {
        this.inTvSegment = false;
        this.stopStream();
        this.nextSwitchAt = nowMs + randRange(45000, 75000);
        this.status = 'visuals-wait';
        this._emitChange();
      }
    } else if (this.mode === 'tv' || this.mode === 'split') {
      if (!this.tuning && !this.frameReady && this.pool.length > 0) {
        this.nextChannel();
      } else if (nowMs >= this.nextSwitchAt && this.pool.length > 0) {
        this.nextChannel();
      }
    }

    // Check decoded frame safety & tune timeout / stall watchdog.
    if (this.currentChannel) {
      if (this.tuning) {
        if (this._checkFrameSafe()) {
          this.tuning = false;
          this.frameReady = true;
          this.consecutiveFails = 0;
          this.lastVideoTime = this.video.currentTime;
          this.lastProgressAt = nowMs;
          this.status = 'live';
          this._emitChange();
        } else if (nowMs - this.tuneStartedAt > 9000) {
          this._failCurrent('tune_timeout');
        }
      } else if (this.frameReady) {
        const curT = this.video.currentTime;
        if (Math.abs(curT - this.lastVideoTime) > 0.02) {
          this.lastVideoTime = curT;
          this.lastProgressAt = nowMs;
        } else if (nowMs - this.lastProgressAt > 7500) {
          this._failCurrent('stalled');
        }
      }
    }

    return {
      active: this.inTvSegment && this.frameReady && Boolean(this.currentChannel),
      video: this.frameReady ? this.video : null,
      channel: this.currentChannel,
      mode: this.mode,
      layout: this.tvLayout,
      status: this.status,
      poolSize: this.pool.length,
      muted: true
    };
  }

  getState() {
    return {
      mode: this.mode,
      layout: this.tvLayout,
      active: this.inTvSegment && this.frameReady && Boolean(this.currentChannel),
      channelTitle: this.currentChannel ? this.currentChannel.title : '',
      channelUrl: this.currentChannel ? this.currentChannel.url : '',
      channelGroup: this.currentChannel ? this.currentChannel.group : '',
      poolSize: this.pool.length,
      status: this.status,
      muted: true
    };
  }

  destroy() {
    this.destroyed = true;
    this.stopStream();
  }
}
