/* WebRTC ICE configuration for PVP and 2P co-op.
   Default: public STUN only. That is enough for most home networks and phones on their own carrier,
   but strict/symmetric NATs need a TURN relay to connect. A relay can be injected at runtime without
   touching the game — before the modules run:

     window.GLITCHWING_TURN = { urls: 'turn:relay.example.com:3478', username: '…', credential: '…' };
     // or an array of such objects

   The desktop shell / Steam build would set this from its own config; the browser build runs on STUN. */
const STUN = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

function relayEntries(){
  if (typeof window === 'undefined') return [];
  const cfg = window.GLITCHWING_TURN;
  if (!cfg) return [];
  return Array.isArray(cfg) ? cfg : [cfg];
}

export const ICE_SERVERS = [...STUN, ...relayEntries()];

/* True when a TURN relay is configured, so failure text can say whether a relay was even available. */
export function hasRelay(){
  return ICE_SERVERS.length > STUN.length;
}
