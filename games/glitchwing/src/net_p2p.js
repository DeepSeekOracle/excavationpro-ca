/* Serverless WebRTC P2P multiplayer transport for GLITCHWING PVP Arena.
   Zero backend server: uses vendored PeerJS 1.5.4 + public STUN/signaling to form
   a low-latency star-relayed WebRTC room (2–6 human pilots + optional AI bots).
   Supports private 4-character room codes, shareable ?pvp=CODE invite URLs, and
   auto-matchmaking Public Arena ('PUB1' auto-join or auto-host). */

const CODE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'ep-gw-pvp-';
import { ICE_SERVERS, hasRelay } from './rtc.js?v=20261208b';

const MAX_PLAYERS = 16;

const PEER_CFG = {
  debug: 0,
  config: { iceServers: ICE_SERVERS }
};

export function randomRoomCode(){
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_ALPHA[Math.floor(Math.random() * CODE_ALPHA.length)];
  return s;
}

export function cleanRoomCode(raw){
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function createP2PClient(){
  let peer = null;
  let hostConn = null;          // client -> host DataConnection
  const clients = new Map();    // host: peerId -> { conn, info }
  let role = 'none';            // 'none' | 'host' | 'client'
  let roomCode = '';
  let myId = '';
  let status = 'idle';          // 'idle' | 'connecting' | 'hosting' | 'connected' | 'error'
  let statusMsg = 'OFFLINE · HOST OR JOIN A ROOM';
  let inMatch = false;
  let myProfile = { callsign: 'PILOT', plane: 'kestrel', team: 'blue' };
  let settings = { mode: 'tdm', map: 'archipelago', bots: 5, killLimit: 15, timeLimit: 300 };
  let roster = [];              // [{ id, callsign, plane, team, isHost, ready, rtt }]
  let chatLog = [];             // bounded host room chat backlog (synced to joiners)
  let pingTimer = 0;

  const handlers = {
    status: new Set(),
    roster: new Set(),
    settings: new Set(),
    start: new Set(),
    state: new Set(),
    event: new Set(),
    chat: new Set()
  };

  function emit(kind, payload){
    const set = handlers[kind];
    if (!set) return;
    for (const fn of set){
      try { fn(payload); } catch (e) { console.error('[p2p]', kind, e); }
    }
  }

  function setStatus(st, msg){
    status = st;
    statusMsg = msg || st;
    emit('status', { status, message: statusMsg, roomCode, role, myId, inMatch });
  }

  function nextTeam(){
    let b = 0, r = 0;
    for (const p of roster){
      if (p.team === 'red') r++; else b++;
    }
    return b <= r ? 'blue' : 'red';
  }

  function rebuildHostRoster(){
    const list = [{
      id: myId,
      callsign: myProfile.callsign,
      plane: myProfile.plane,
      team: myProfile.team || 'blue',
      isHost: true,
      ready: true,
      rtt: 0
    }];
    for (const [pid, rec] of clients.entries()){
      if (!rec.conn || !rec.conn.open) continue;
      list.push({
        id: pid,
        callsign: rec.info.callsign || 'PILOT',
        plane: rec.info.plane || 'kestrel',
        team: rec.info.team || 'red',
        isHost: false,
        ready: true,
        rtt: rec.info.rtt || 0
      });
    }
    roster = list;
    broadcastHost({ t: 'roster', roster, settings, inMatch });
    emit('roster', roster);
    emit('settings', settings);
  }

  function broadcastHost(msg, excludeId){
    for (const [pid, rec] of clients.entries()){
      if (pid === excludeId) continue;
      if (rec.conn && rec.conn.open){
        try { rec.conn.send(msg); } catch (_) {}
      }
    }
  }

  function pushHostChat(pkt){
    chatLog.push(pkt);
    if (chatLog.length > 40) chatLog.shift();
    broadcastHost(pkt);
    emit('chat', pkt);
  }

  function emitRoomSys(text){
    const pkt = { t: 'chat', from: 'sys', callsign: 'SYSTEM', team: 'sys', plane: '', text: String(text || '').slice(0, 140), ts: Date.now(), sys: true };
    if (role === 'host') pushHostChat(pkt);
    else emit('chat', pkt);
  }

  function sendToHost(msg){
    if (hostConn && hostConn.open){
      try { hostConn.send(msg); } catch (_) {}
    }
  }

  function handleHostPacket(fromId, msg){
    if (!msg || typeof msg !== 'object') return;
    const rec = clients.get(fromId);
    if (!rec) return;

    if (msg.t === 'hello'){
      rec.info.callsign = String(msg.callsign || 'PILOT').slice(0, 12).toUpperCase();
      rec.info.plane = String(msg.plane || 'kestrel');
      if (!rec.info.team) rec.info.team = nextTeam();
      rebuildHostRoster();
      // Sync recent room chat history to joining pilot before announcing arrival
      if (chatLog.length){
        try { rec.conn.send({ t: 'chatSync', messages: chatLog.slice(-30) }); } catch (_) {}
      }
      emitRoomSys(rec.info.callsign + ' JOINED ROOM (' + rec.info.plane.toUpperCase() + ')');
      // If a match is already live, let late joiners drop straight in!
      if (inMatch){
        try { rec.conn.send({ t: 'start', settings, roster, seed: 1337, lateJoin: true }); } catch (_) {}
      }
      return;
    }
    if (msg.t === 'profile'){
      const prevPlane = rec.info.plane;
      if (msg.callsign) rec.info.callsign = String(msg.callsign).slice(0, 12).toUpperCase();
      if (msg.plane) rec.info.plane = String(msg.plane);
      if (msg.team === 'blue' || msg.team === 'red') rec.info.team = msg.team;
      rebuildHostRoster();
      if (msg.plane && prevPlane && prevPlane !== rec.info.plane){
        emitRoomSys(rec.info.callsign + ' SWAPPED TO ' + rec.info.plane.toUpperCase());
      }
      return;
    }
    if (msg.t === 'ping'){
      try { rec.conn.send({ t: 'pong', ts: msg.ts }); } catch (_) {}
      return;
    }
    if (msg.t === 'pong'){
      rec.info.rtt = Math.max(1, Math.round(performance.now() - (msg.ts || 0)));
      return;
    }
    if (msg.t === 'st'){
      msg.id = fromId;
      broadcastHost(msg, fromId);
      emit('state', msg);
      return;
    }
    if (msg.t === 'ev'){
      msg.from = fromId;
      broadcastHost(msg, fromId);
      emit('event', msg);
      return;
    }
    if (msg.t === 'chat'){
      const clean = String(msg.text || '').trim().slice(0, 140);
      if (!clean) return;
      const out = {
        t: 'chat', from: fromId, callsign: rec.info.callsign || 'PILOT',
        team: rec.info.team || 'red', plane: rec.info.plane || 'kestrel',
        text: clean, ts: Date.now(), sys: false
      };
      pushHostChat(out);
      return;
    }
    if (msg.t === 'rearm'){
      emitRoomSys((rec.info.callsign || 'PILOT') + ' RETURNED TO HANGAR TO RE-ARM');
    }
  }

  function handleClientPacket(msg){
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'roster'){
      roster = Array.isArray(msg.roster) ? msg.roster : [];
      if (msg.settings) settings = Object.assign({}, settings, msg.settings);
      inMatch = !!msg.inMatch;
      const me = roster.find(p => p.id === myId);
      if (me) myProfile.team = me.team;
      emit('roster', roster);
      emit('settings', settings);
      return;
    }
    if (msg.t === 'start'){
      if (msg.settings) settings = Object.assign({}, settings, msg.settings);
      if (Array.isArray(msg.roster)) roster = msg.roster;
      inMatch = true;
      emit('start', { settings, roster, lateJoin: !!msg.lateJoin });
      return;
    }
    if (msg.t === 'ping'){
      sendToHost({ t: 'pong', ts: msg.ts });
      return;
    }
    if (msg.t === 'pong'){
      const rtt = Math.max(1, Math.round(performance.now() - (msg.ts || 0)));
      const me = roster.find(p => p.id === myId);
      if (me) me.rtt = rtt;
      return;
    }
    if (msg.t === 'st'){
      emit('state', msg);
      return;
    }
    if (msg.t === 'ev'){
      emit('event', msg);
      return;
    }
    if (msg.t === 'chatSync' && Array.isArray(msg.messages)){
      for (const m of msg.messages){
        if (m && typeof m === 'object') emit('chat', m);
      }
      return;
    }
    if (msg.t === 'chat'){
      emit('chat', msg);
    }
  }

  function leave(silent){
    if (pingTimer){ clearInterval(pingTimer); pingTimer = 0; }
    for (const rec of clients.values()){
      try { rec.conn.close(); } catch (_) {}
    }
    clients.clear();
    if (hostConn){ try { hostConn.close(); } catch (_) {} hostConn = null; }
    if (peer){ try { peer.destroy(); } catch (_) {} peer = null; }
    role = 'none';
    roomCode = '';
    myId = '';
    inMatch = false;
    roster = [];
    chatLog = [];
    if (!silent) setStatus('idle', 'OFFLINE · HOST OR JOIN A ROOM');
    emit('roster', roster);
  }

  function ensurePeerLib(){
    if (typeof window === 'undefined' || typeof window.Peer !== 'function'){
      throw new Error('PeerJS library not loaded');
    }
  }

  function startPingLoop(){
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = setInterval(() => {
      const ts = performance.now();
      if (role === 'host'){
        broadcastHost({ t: 'ping', ts });
      } else if (role === 'client'){
        sendToHost({ t: 'ping', ts });
      }
    }, 3000);
  }

  function hostRoom(codeRaw, profile){
    leave(true);
    ensurePeerLib();
    const code = cleanRoomCode(codeRaw) || randomRoomCode();
    roomCode = code;
    role = 'host';
    myProfile = Object.assign({ callsign: 'PILOT', plane: 'kestrel', team: 'blue' }, profile || {});
    myProfile.team = 'blue';
    const targetId = PEER_PREFIX + code;
    setStatus('connecting', 'OPENING ROOM ' + code + '...');

    return new Promise((resolve, reject) => {
      let settled = false;
      const to = setTimeout(() => {
        if (!settled){
          settled = true;
          leave(true);
          setStatus('error', 'SIGNALING TIMEOUT — TRY AGAIN');
          reject(new Error('host-timeout'));
        }
      }, 12000);

      try {
        peer = new window.Peer(targetId, PEER_CFG);
      } catch (e) {
        clearTimeout(to);
        setStatus('error', 'WEBRTC UNAVAILABLE');
        reject(e);
        return;
      }

      peer.on('open', (id) => {
        if (settled) return;
        settled = true;
        clearTimeout(to);
        myId = id;
        chatLog = [];
        setStatus('hosting', 'HOSTING ROOM ' + code + ' · SHARE CODE OR LINK');
        rebuildHostRoster();
        emitRoomSys('ROOM ' + code + ' OPEN — CHAT HERE TO ORGANIZE LOADOUTS & LAUNCH');
        startPingLoop();
        resolve({ code, id, role: 'host' });
      });

      peer.on('connection', (conn) => {
        if (clients.size + 1 >= MAX_PLAYERS){
          conn.on('open', () => {
            try { conn.send({ t: 'ev', kind: 'full' }); } catch (_) {}
            setTimeout(() => { try { conn.close(); } catch (_) {} }, 150);
          });
          return;
        }
        const pid = conn.peer;
        clients.set(pid, { conn, info: { callsign: 'PILOT', plane: 'kestrel', team: nextTeam(), rtt: 0 } });
        conn.on('open', () => {
          rebuildHostRoster();
        });
        conn.on('data', (d) => handleHostPacket(pid, d));
        conn.on('close', () => {
          const leftRec = clients.get(pid);
          clients.delete(pid);
          emit('event', { from: pid, kind: 'leave' });
          rebuildHostRoster();
          if (leftRec && leftRec.info && leftRec.info.callsign){
            emitRoomSys(leftRec.info.callsign + ' LEFT ROOM');
          }
        });
        conn.on('error', () => {
          clients.delete(pid);
          rebuildHostRoster();
        });
      });

      peer.on('error', (err) => {
        const et = err && err.type ? err.type : String(err);
        if (!settled){
          settled = true;
          clearTimeout(to);
          leave(true);
          setStatus('error', et === 'unavailable-id' ? ('ROOM ' + code + ' ALREADY IN USE') : ('NET ERROR: ' + et.toUpperCase()));
          reject(err);
        }
      });

      peer.on('disconnected', () => {
        if (peer && !peer.destroyed){
          try { peer.reconnect(); } catch (_) {}
        }
      });
    });
  }

  function joinRoom(codeRaw, profile, timeoutMs){
    leave(true);
    ensurePeerLib();
    const code = cleanRoomCode(codeRaw);
    if (!code) return Promise.reject(new Error('empty-code'));
    roomCode = code;
    role = 'client';
    myProfile = Object.assign({ callsign: 'PILOT', plane: 'kestrel', team: 'red' }, profile || {});
    const targetId = PEER_PREFIX + code;
    setStatus('connecting', 'CONNECTING TO ROOM ' + code + '...');

    return new Promise((resolve, reject) => {
      let settled = false;
      const to = setTimeout(() => {
        if (!settled){
          settled = true;
          leave(true);
          setStatus('error', 'ROOM ' + code + ' NOT FOUND OR TIMED OUT');
          reject(new Error('join-timeout'));
        }
      }, timeoutMs || 10000);

      try {
        peer = new window.Peer(undefined, PEER_CFG);
      } catch (e) {
        clearTimeout(to);
        setStatus('error', 'WEBRTC UNAVAILABLE');
        reject(e);
        return;
      }

      peer.on('open', (id) => {
        myId = id;
        const conn = peer.connect(targetId, { reliable: true, serialization: 'json' });
        hostConn = conn;
        conn.on('open', () => {
          if (settled) return;
          settled = true;
          clearTimeout(to);
          setStatus('connected', 'CONNECTED TO ROOM ' + code + ' · WAITING FOR LAUNCH');
          sendToHost({ t: 'hello', callsign: myProfile.callsign, plane: myProfile.plane });
          startPingLoop();
          resolve({ code, id, role: 'client' });
        });
        conn.on('data', handleClientPacket);
        conn.on('close', () => {
          const wasIn = inMatch;
          leave(true);
          setStatus('error', wasIn ? 'HOST DISCONNECTED FROM MATCH' : 'HOST CLOSED ROOM ' + code);
          emit('event', { kind: 'hostLeft' });
        });
        conn.on('error', (err) => {
          if (!settled){
            settled = true;
            clearTimeout(to);
            leave(true);
            setStatus('error', 'CONNECTION FAILED (STRICT NAT OR CLOSED ROOM)' + (hasRelay() ? '' : ' · NO RELAY CONFIGURED'));
            reject(err);
          }
        });
      });

      peer.on('error', (err) => {
        const et = err && err.type ? err.type : String(err);
        if (!settled){
          settled = true;
          clearTimeout(to);
          leave(true);
          setStatus('error', et === 'peer-unavailable' ? ('ROOM ' + code + ' NOT FOUND') : ('NET ERROR: ' + et.toUpperCase()));
          reject(err);
        }
      });
    });
  }

  async function joinPublic(profile){
    const pubCode = 'PUB1';
    setStatus('connecting', 'SEARCHING PUBLIC ARENA...');
    try {
      return await joinRoom(pubCode, profile, 3600);
    } catch (_) {
      setStatus('connecting', 'NO PUBLIC HOST FOUND — OPENING PUBLIC ARENA...');
      return await hostRoom(pubCode, profile);
    }
  }

  function updateProfile(patch){
    const prevPlane = myProfile.plane;
    Object.assign(myProfile, patch || {});
    if (role === 'host'){
      rebuildHostRoster();
      if (patch && patch.plane && prevPlane && prevPlane !== myProfile.plane){
        emitRoomSys((myProfile.callsign || 'HOST') + ' SWAPPED TO ' + String(myProfile.plane).toUpperCase());
      }
    } else if (role === 'client'){
      sendToHost({ t: 'profile', callsign: myProfile.callsign, plane: myProfile.plane, team: myProfile.team });
    }
  }

  function updateSettings(patch){
    if (role === 'client') return;
    settings = Object.assign({}, settings, patch || {});
    if (role === 'host') rebuildHostRoster();
    else emit('settings', Object.assign({}, settings));
  }

  function launchMatch(){
    if (role !== 'host') return false;
    inMatch = true;
    emitRoomSys('LAUNCHING ' + String(settings.map || 'arena').toUpperCase() + ' · ' + String(settings.mode || 'tdm').toUpperCase());
    const payload = { t: 'start', settings, roster, seed: 1337, lateJoin: false };
    broadcastHost(payload);
    emit('start', { settings, roster, lateJoin: false });
    return true;
  }

  function endMatchLobby(){
    inMatch = false;
    if (role === 'host'){
      rebuildHostRoster();
      emitRoomSys('RETURNED TO HANGAR — RE-ARM OR SWAP PLANES BEFORE NEXT SORTIE');
    } else if (role === 'client'){
      sendToHost({ t: 'rearm' });
    }
  }

  function sendState(st){
    const pkt = Object.assign({ t: 'st', id: myId }, st);
    if (role === 'host') broadcastHost(pkt);
    else if (role === 'client') sendToHost(pkt);
  }

  function sendEvent(kind, data){
    const pkt = Object.assign({ t: 'ev', from: myId, kind }, data || {});
    if (role === 'host') broadcastHost(pkt);
    else if (role === 'client') sendToHost(pkt);
  }

  function sendChat(text){
    const clean = String(text || '').trim().slice(0, 140);
    if (!clean) return false;
    if (role === 'host'){
      const out = {
        t: 'chat', from: myId, callsign: myProfile.callsign || 'PILOT',
        team: myProfile.team || 'blue', plane: myProfile.plane || 'kestrel',
        text: clean, ts: Date.now(), sys: false
      };
      pushHostChat(out);
      return true;
    } else if (role === 'client'){
      sendToHost({ t: 'chat', text: clean });
      return true;
    }
    return false;
  }

  return {
    on(kind, fn){ if (handlers[kind]) handlers[kind].add(fn); return () => handlers[kind] && handlers[kind].delete(fn); },
    hostRoom,
    joinRoom,
    joinPublic,
    leave,
    updateProfile,
    updateSettings,
    launchMatch,
    endMatchLobby,
    sendState,
    sendEvent,
    sendChat,
    getState(){
      return { status, message: statusMsg, roomCode, role, myId, inMatch, roster: roster.slice(), settings: Object.assign({}, settings), profile: Object.assign({}, myProfile) };
    }
  };
}
