/* Excavationpro Studio v3.0.0 — Endless Radio Catalog Loader
   Connects the Live DJ Show directly to Justin's Hugging Face music catalog
   (/listen-data.js with /data/public_stream_playlist.json fallback).
   Uses Fisher-Yates shuffle bags, respects music.html favorites, and extracts BPM hints. */

function isHavenTrack(t) {
  if (!t) return false;
  const hay = [t.title, t.album, t.artist, ...(t.aliases || [])].join(' ').toLowerCase();
  return hay.includes('eternal haven') || hay.includes('haven book') || hay.includes('audiobook') || hay.includes('book i') || hay.includes('book ii') || hay.includes('book iii');
}

function isSignalTrack(t) {
  if (!t) return false;
  return t.kind === 'signal' || String(t.album || '').toLowerCase() === 'lygo signal' || String(t.artist || '').toLowerCase() === 'lygo signal';
}

function isSpokenOrTiny(t) {
  if (!t) return true;
  if (!t.stream_url) return true;
  if (Number(t.size) > 0 && Number(t.size) < 350000) return true;
  const title = String(t.title || '').toLowerCase();
  if (title.startsWith('(audio) book ')) return true;
  return false;
}

export function extractBpmHint(title) {
  const m = String(title || '').match(/\b(\d{2,3})\s*bpm\b/i);
  if (!m) return null;
  const v = parseInt(m[1], 10);
  return Number.isFinite(v) && v >= 58 && v <= 200 ? v : null;
}

function loadFavoritesSet() {
  const set = new Set();
  const keys = ['ep_listen_favs_v1', 'listen_favs_v1', 'justinhelmer_favs'];
  for (const k of keys) {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) arr.forEach((v) => set.add(String(v)));
    } catch (e) { /* ok */ }
  }
  return set;
}

function trackKey(t) {
  return t && (t.sha256 || t.stream_url || t.title || '');
}

function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

function injectScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src^="${src.split('?')[0]}"]`);
    if (existing && window.__LISTEN_BOOT__) { resolve(true); return; }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

export class RadioCatalogLoader {
  constructor() {
    this.loaded = false;
    this.allTracks = [];
    this.filter = 'music'; // 'music' | 'all' | 'favorites'
    this.pool = [];
    this.bag = [];
    this.history = [];
    this.favs = loadFavoritesSet();
    this.current = null;
  }

  async load() {
    if (this.loaded && this.allTracks.length) return this.getPoolInfo();
    let rawTracks = [];

    // 1. Primary: shared /listen-data.js boot bundle used by music.html (fastest, includes metadata).
    try {
      if (!window.__LISTEN_BOOT__) {
        await injectScript('/listen-data.js');
      }
      const pl = window.__LISTEN_BOOT__ && window.__LISTEN_BOOT__.playlist;
      if (pl && Array.isArray(pl.tracks)) rawTracks = pl.tracks;
    } catch (e) { /* fallback below */ }

    // 2. Fallback: direct JSON playlist fetch if /listen-data.js wasn't available.
    if (!rawTracks.length) {
      try {
        const res = await fetch('/data/public_stream_playlist.json');
        if (res.ok) {
          const json = await res.json();
          if (json && Array.isArray(json.tracks)) rawTracks = json.tracks;
        }
      } catch (e) { /* handled below */ }
    }

    // Deduplicate valid stream URLs.
    const seen = new Set();
    const clean = [];
    for (const t of rawTracks) {
      if (!t || !t.stream_url) continue;
      const key = t.sha256 || t.stream_url;
      if (seen.has(key)) continue;
      seen.add(key);
      clean.push({
        sha256: t.sha256 || '',
        title: String(t.title || 'Untitled Track').trim(),
        artist: String(t.artist || 'Excavationpro').trim(),
        album: String(t.album || '').trim(),
        size: Number(t.size) || 0,
        stream_url: t.stream_url,
        bpmHint: extractBpmHint(t.title),
        isHaven: isHavenTrack(t),
        isSignal: isSignalTrack(t),
        isTinyOrBook: isSpokenOrTiny(t)
      });
    }
    this.allTracks = clean;
    this.loaded = clean.length > 0;
    this.favs = loadFavoritesSet();
    this.rebuildPool();
    return this.getPoolInfo();
  }

  setFilter(mode = 'music') {
    const valid = ['music', 'all', 'favorites'].includes(mode) ? mode : 'music';
    this.filter = valid;
    this.favs = loadFavoritesSet();
    this.rebuildPool();
    return this.getPoolInfo();
  }

  rebuildPool() {
    let list = this.allTracks;
    if (this.filter === 'music') {
      list = this.allTracks.filter((t) => !t.isHaven && !t.isSignal && !t.isTinyOrBook);
    } else if (this.filter === 'favorites') {
      list = this.allTracks.filter((t) => this.favs.has(trackKey(t)));
      if (!list.length) list = this.allTracks.filter((t) => !t.isHaven && !t.isSignal && !t.isTinyOrBook);
    }
    this.pool = list.length ? list : this.allTracks;
    this.bag = shuffleArray(this.pool);
  }

  pickBySha(sha) {
    if (!sha) return null;
    const hit = this.allTracks.find((t) => t.sha256 === sha);
    if (hit) {
      if (this.current && this.current.stream_url !== hit.stream_url) {
        this.history.push(this.current);
      }
      this.current = hit;
    }
    return hit || null;
  }

  nextTrack() {
    if (!this.pool.length) return null;
    if (!this.bag.length) this.bag = shuffleArray(this.pool);
    let pick = this.bag.pop();
    if (this.current && this.pool.length > 1 && pick.stream_url === this.current.stream_url) {
      if (!this.bag.length) this.bag = shuffleArray(this.pool);
      pick = this.bag.pop();
    }
    if (this.current) {
      this.history.push(this.current);
      if (this.history.length > 60) this.history.shift();
    }
    this.current = pick;
    return pick;
  }

  peekNext() {
    if (!this.pool.length) return null;
    if (!this.bag.length) this.bag = shuffleArray(this.pool);
    return this.bag[this.bag.length - 1] || null;
  }

  prevTrack() {
    if (this.history.length) {
      const prev = this.history.pop();
      this.current = prev;
      return prev;
    }
    return this.nextTrack();
  }

  getPoolInfo() {
    return {
      loaded: this.loaded,
      filter: this.filter,
      totalTracks: this.allTracks.length,
      poolCount: this.pool.length,
      favoritesCount: this.allTracks.filter((t) => this.favs.has(trackKey(t))).length,
      currentTitle: this.current ? this.current.title : ''
    };
  }
}
