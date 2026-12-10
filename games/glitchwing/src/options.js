import * as audio from './audio.js?v=20261208b';
import { sfx, setVolume as setSfxVolume } from './sfx.js?v=20261208b';
import { comms } from './comms.js?v=20261208b';
import { music } from './music.js?v=20261208b';
import { announcer } from './announcer.js?v=20261208b';
import { applyFxSettings } from './fx.js?v=20261208b';

let save = null;

function setSeg(node, value){
  if (!node) return;
  node.querySelectorAll('button').forEach(function(b){
    b.classList.toggle('on', String(b.dataset.v) === String(value));
  });
}

export function applySettings(s){
  if (!s) return;
  const master = s.master == null ? 0.75 : s.master;
  const sfxVol = s.sfx == null ? 0.85 : s.sfx;
  const commsVol = s.comms == null ? 0.85 : s.comms;
  const ostVol = s.musicVol == null ? 0.55 : s.musicVol;
  const src = s.musicSource || 'game';
  audio.setLevels(s);
  setSfxVolume(master * sfxVol * 0.88);
  music.setVolume(master, ostVol);
  music.setEnabled(src === 'game');
  if (src !== 'radio'){
    const r = window.HavenRadio;
    if (r && r.playing && r.playing()) r.pause();
  }
  const annVol = s.announcer == null ? 0.7 : s.announcer;
  const voiceOff = (s.commsMode === 'off') || (s.commsMode === 'mute') || (master * annVol) <= 0.01;
  comms.configure({
    mode: s.commsMode || 'voice',
    volume: master * commsVol,
    subtitles: s.subtitles !== false
  });
  // the announcer ("pilot") had no path to the master/comms sliders before this
  announcer.setVolume(master * annVol);
  announcer.setMuted(voiceOff);
  applyFxSettings(s);
  const grain = document.getElementById('grain');
  if (grain) grain.style.display = s.scanlines === false ? 'none' : '';
}

export function voiceState(){ try { return announcer.state(); } catch (_) { return null; } }

export function initOptions(current, onChange){
  save = current;
  const master = document.getElementById('optMaster');
  const sfxIn  = document.getElementById('optSfx');
  const comIn  = document.getElementById('optComms');
  const annIn  = document.getElementById('optAnnouncer');
  const wind   = document.getElementById('optWind');
  const ostIn  = document.getElementById('optOstVol');
  const outM   = document.getElementById('optMasterV');
  const outS   = document.getElementById('optSfxV');
  const outC   = document.getElementById('optCommsV');
  const outA   = document.getElementById('optAnnouncerV');
  const outW   = document.getElementById('optWindV');
  const outO   = document.getElementById('optOstVolV');
  const callIn = document.getElementById('optCallsign');

  const sync = function(){
    const st = save.settings;
    master.value = Math.round((st.master ?? 0.75) * 100); outM.textContent = master.value;
    sfxIn.value  = Math.round((st.sfx ?? 0.85) * 100);    outS.textContent = sfxIn.value;
    if (comIn){ comIn.value = Math.round((st.comms ?? 0.85) * 100); outC.textContent = comIn.value; }
    if (annIn){ annIn.value = Math.round((st.announcer ?? 0.7) * 100); if (outA) outA.textContent = annIn.value; }
    wind.value   = Math.round((st.wind ?? 0.18) * 100);   outW.textContent = wind.value;
    if (ostIn){ ostIn.value = Math.round((st.musicVol ?? 0.55) * 100); if (outO) outO.textContent = ostIn.value + '%'; }
    setSeg(document.getElementById('segMusicSource'), st.musicSource || 'game');
    setSeg(document.getElementById('segCommsMode'), st.commsMode || 'voice');
    setSeg(document.getElementById('segSubtitles'), st.subtitles === false ? 0 : 1);
    setSeg(document.getElementById('segShake'),     st.shake === false ? 0 : 1);
    setSeg(document.getElementById('segFlash'),     st.flashFx === false ? 0 : 1);
    setSeg(document.getElementById('segScanlines'), st.scanlines === false ? 0 : 1);
    setSeg(document.getElementById('segHitNums'),   st.hitNumbers === false ? 0 : 1);
    setSeg(document.getElementById('segAutoFire'),  st.autoFire === false ? 0 : 1);
    setSeg(document.getElementById('segScale'),     st.scale || 'auto');
    if (callIn) callIn.value = save.callsign || 'PILOT';
    applySettings(st);
  };
  sync();

  const apply = function(){
    save.settings.master = Number(master.value) / 100;
    save.settings.sfx    = Number(sfxIn.value) / 100;
    if (comIn) save.settings.comms = Number(comIn.value) / 100;
    if (annIn) save.settings.announcer = Number(annIn.value) / 100;
    save.settings.wind   = Number(wind.value) / 100;
    if (ostIn){ save.settings.musicVol = Number(ostIn.value) / 100; if (outO) outO.textContent = ostIn.value + '%'; }
    outM.textContent = master.value;
    outS.textContent = sfxIn.value;
    if (outC && comIn) outC.textContent = comIn.value;
    if (outA && annIn) outA.textContent = annIn.value;
    outW.textContent = wind.value;
    applySettings(save.settings);
    onChange(save);
  };
  [master, sfxIn, comIn, annIn, wind, ostIn].forEach(function(n){ if (n) n.addEventListener('input', apply); });

  const bindSeg = function(id, fn){
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', function(e){
      const b = e.target.closest('button'); if (!b) return;
      fn(b.dataset.v);
      setSeg(this, b.dataset.v);
      applySettings(save.settings);
      onChange(save);
      audio.click();
    });
  };

  bindSeg('segMusicSource', v => {
    save.settings.musicSource = v;
    if (v === 'game'){
      const r = window.HavenRadio;
      if (r && r.playing && r.playing()) r.pause();
      music.unlock();
      music.setEnabled(true);
    } else if (v === 'radio'){
      music.setEnabled(false);
      const r = window.HavenRadio;
      if (r && r.play) r.play();
    } else {
      music.setEnabled(false);
      const r = window.HavenRadio;
      if (r && r.playing && r.playing()) r.pause();
    }
    syncMusicUI();
  });
  bindSeg('segCommsMode', v => { save.settings.commsMode = v; });
  bindSeg('segSubtitles', v => { save.settings.subtitles = v === '1'; });
  bindSeg('segShake',     v => { save.settings.shake = v === '1'; });
  bindSeg('segFlash',     v => { save.settings.flashFx = v === '1'; applyFxSettings(save.settings); });
  bindSeg('segScanlines', v => { save.settings.scanlines = v === '1'; });
  bindSeg('segHitNums',   v => { save.settings.hitNumbers = v === '1'; });
  bindSeg('segAutoFire',  v => { save.settings.autoFire = v === '1'; });
  bindSeg('segScale',     v => { save.settings.scale = v; });

  if (callIn){
    callIn.addEventListener('input', function(){
      const clean = callIn.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10);
      callIn.value = clean;
      save.callsign = clean || 'PILOT';
      onChange(save);
    });
  }

  const btnTestSfx = document.getElementById('btnTestSfx');
  if (btnTestSfx) btnTestSfx.addEventListener('click', function(){
    sfx.unlock();
    applySettings(save.settings);
    sfx.lock();
    setTimeout(() => sfx.boom(125), 110);
  });

  const btnTestAnnouncer = document.getElementById('btnTestAnnouncer');
  if (btnTestAnnouncer) btnTestAnnouncer.addEventListener('click', function(){
    sfx.unlock();
    applySettings(save.settings);
    try { announcer.say('start', { priority: 3 }); } catch (_) {}
  });

  const btnTestComms = document.getElementById('btnTestComms');
  if (btnTestComms) btnTestComms.addEventListener('click', function(){
    sfx.unlock();
    applySettings(save.settings);
    comms.test();
  });

  /* ---- Integrated Music Player (Options modal + Sea Assault & Desert Sortie pause menus) ---- */
  const musicSets = [
    { kind: 'opt',   ost: null,          play: 'optMusicPlay', next: 'optMusicNext', mute: 'optMusicMute', vol: 'optMusicVol', out: 'optMusicVolV', track: 'optMusicTrack', tag: null },
    { kind: 'pause', ost: 'arcMusicOst', play: 'arcMusicPlay', next: 'arcMusicNext', mute: null,           vol: 'arcMusicVol', out: 'arcMusicVolV', track: 'arcMusicTrack', tag: 'arcMusicTag' },
    { kind: 'pause', ost: 'fltMusicOst', play: 'fltMusicPlay', next: 'fltMusicNext', mute: null,           vol: 'fltMusicVol', out: 'fltMusicVolV', track: 'fltMusicTrack', tag: 'fltMusicTag' }
  ];

  function syncMusicUI(){
    const r = window.HavenRadio;
    const isPlaying = !!(r && r.playing && r.playing());
    const isMuted = !!(r && r.muted && r.muted());
    const radioPct = r && r.vol ? Math.round(r.vol() * 100) : 50;
    const ostPct = Math.round(((save && save.settings && save.settings.musicVol != null) ? save.settings.musicVol : 0.55) * 100);
    const src = (save && save.settings && save.settings.musicSource) || 'game';
    const ms = music.state();
    const rawTitle = (r && r.track && r.track()) || (document.getElementById('radioTitle')?.textContent || '').replace(/^[▶❚\s]+/, '');
    const radioLabel = rawTitle ? ((isPlaying ? '▶ ' : '') + rawTitle) : (isPlaying ? '▶ PLAYING' : 'READY');
    const ostLabel = src === 'game' ? ('▶ ' + ms.track) : (src === 'radio' ? 'PAUSED (RADIO)' : 'OFF');

    const optOstTrack = document.getElementById('optOstTrack');
    if (optOstTrack) optOstTrack.textContent = ostLabel;
    setSeg(document.getElementById('segMusicSource'), src);

    for (const m of musicSets){
      const bp = document.getElementById(m.play);
      if (bp){
        bp.textContent = isPlaying ? 'PAUSE' : (m.kind === 'pause' ? 'RADIO' : 'PLAY');
        bp.classList.toggle('on', isPlaying);
      }
      const bo = m.ost ? document.getElementById(m.ost) : null;
      if (bo){
        bo.classList.toggle('on', src === 'game');
      }
      const bm = m.mute ? document.getElementById(m.mute) : null;
      if (bm){
        bm.textContent = isMuted ? 'UNMUTE' : 'MUTE';
        bm.classList.toggle('on', isMuted);
      }
      const tg = m.tag ? document.getElementById(m.tag) : null;
      if (tg) tg.textContent = src === 'game' ? 'GAME OST' : (src === 'radio' ? 'HAVEN RADIO' : 'MUSIC OFF');
      const tr = document.getElementById(m.track);
      if (tr) tr.textContent = (m.kind === 'pause' && src !== 'radio') ? ostLabel : radioLabel;
      const sl = document.getElementById(m.vol);
      const curPct = (m.kind === 'pause' && src === 'game') ? ostPct : radioPct;
      if (sl && document.activeElement !== sl) sl.value = String(curPct);
      const ov = document.getElementById(m.out);
      if (ov) ov.textContent = curPct + '%';
    }
  }

  for (const m of musicSets){
    const bo = m.ost ? document.getElementById(m.ost) : null;
    if (bo) bo.addEventListener('click', function(){
      const isGame = (save.settings.musicSource || 'game') === 'game';
      save.settings.musicSource = isGame ? 'off' : 'game';
      if (save.settings.musicSource === 'game'){
        const r = window.HavenRadio;
        if (r && r.playing && r.playing()) r.pause();
        music.unlock();
        music.setEnabled(true);
      } else {
        music.setEnabled(false);
      }
      applySettings(save.settings);
      onChange(save);
      syncMusicUI();
      audio.click();
    });
    const bp = document.getElementById(m.play);
    if (bp) bp.addEventListener('click', function(){
      const r = window.HavenRadio;
      if (!r) return;
      if (r.playing()) r.pause(); else r.play();
      syncMusicUI();
    });
    const bn = document.getElementById(m.next);
    if (bn) bn.addEventListener('click', function(){
      const r = window.HavenRadio;
      if (r && r.next) r.next();
      else { const d = document.getElementById('radioNext'); if (d) d.click(); }
      syncMusicUI();
    });
    const bm = m.mute ? document.getElementById(m.mute) : null;
    if (bm) bm.addEventListener('click', function(){
      const r = window.HavenRadio;
      if (r && r.toggleMute) r.toggleMute();
      else { const d = document.getElementById('radioMute'); if (d) d.click(); }
      syncMusicUI();
    });
    const sl = document.getElementById(m.vol);
    if (sl) sl.addEventListener('input', function(){
      const v = Number(sl.value) / 100;
      const src = (save && save.settings && save.settings.musicSource) || 'game';
      if (m.kind === 'pause' && src === 'game'){
        save.settings.musicVol = v;
        if (ostIn){ ostIn.value = String(Math.round(v * 100)); if (outO) outO.textContent = ostIn.value + '%'; }
        applySettings(save.settings);
        onChange(save);
      } else {
        const r = window.HavenRadio;
        if (r && r.setVol) r.setVol(v);
      }
      syncMusicUI();
    });
  }
  syncMusicUI();
  setInterval(syncMusicUI, 600);

  document.getElementById('btnWipe').addEventListener('click', function(){
    if (!confirm('Clear the local save (best score, mission count) and reload?')) return;
    try { localStorage.removeItem('glitchwing.save.v1'); } catch (_) {}
    location.reload();
  });

  return { sync, syncMusicUI };
}
