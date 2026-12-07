/* HTML escaping for anything that arrives from a peer (callsigns, team names, standings).
   Peer data is attacker-controlled: it must never be concatenated into innerHTML raw. */
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value){
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => MAP[c]);
}

/* Only red/blue are valid teams; anything else is coerced so it cannot break a class attribute. */
export function safeTeam(value){
  const t = String(value || '').toLowerCase();
  return t === 'red' || t === 'blue' ? t : 'blue';
}
