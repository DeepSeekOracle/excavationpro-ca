/* GLITCHWING TACTICS — League bracket engine (Phase 1)
   Pure logic: no DOM, no Three.js. Build an elimination bracket, fill it with
   lobby players + AI commanders, resolve AI-vs-AI matches instantly, hand the
   player's own match to the live engine, and crown a champion.

   Usage:
     const lg = createLeague({ size: 8, players: [{name:'YOU', human:true}], rng });
     lg.currentMatch();            // next unresolved match
     lg.resolveMatch(id, winner);  // AI sim or live result
     lg.champion();                // null until final resolved
*/

export const AI_CALLSIGNS = [
  'CADET-07', 'VETERAN-1', 'ACE-13', 'GHOST-9', 'RAPTOR-2', 'NOMAD-5',
  'VULTURE-8', 'SABRE-3', 'ONYX-6', 'TYPHOON-4', 'RAVEN-11', 'STRIKE-14'
];

export function makeLeagueRng(seed){
  let a = (seed >>> 0) || 1337;
  return function(){
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Build the full single-elimination structure: rounds of pairs, byes if needed. */
export function buildBracket(entrants){
  const rounds = [];
  let roundNo = 1;
  let count = Math.max(1, Math.ceil(entrants.length / 2));
  // round 1 from the entrants
  const first = [];
  for (let i = 0; i < entrants.length; i += 2){
    first.push({ id: `r1m${first.length}`, round: 1, a: entrants[i] || null, b: entrants[i + 1] || null, winner: null });
  }
  rounds.push({ round: 1, matches: first });
  count = first.length;
  // later rounds: empty slots, filled as winners advance
  roundNo = 2;
  while (count > 1){
    const n = Math.ceil(count / 2);
    const ms = [];
    for (let i = 0; i < n; i++){
      ms.push({ id: `r${roundNo}m${i}`, round: roundNo, a: null, b: null, winner: null });
    }
    rounds.push({ round: roundNo, matches: ms });
    count = n; roundNo++;
  }
  return rounds;
}

export function createLeague(opts){
  const o = opts || {};
  const size = o.size || 8;
  const rng = o.rng || makeLeagueRng(o.seed || Date.now());
  const humans = (o.players || []).filter(p => p && p.name);
  const aiCount = Math.max(0, size - humans.length);

  const pool = AI_CALLSIGNS.slice();
  const ai = [];
  for (let i = 0; i < aiCount; i++){
    const idx = Math.floor(rng() * pool.length);
    const name = pool.splice(idx, 1)[0] || ('AI-' + (i + 1));
    ai.push({ name, human: false, ai: true, level: 3 + Math.floor(rng() * 3) });
  }

  const entrants = [
    ...humans.map((p, i) => ({ name: p.name, human: true, seed: i + 1, level: p.level || 3 })),
    ...ai
  ];
  // shuffle the AI into the bracket so the human isn't always top seed
  for (let i = entrants.length - 1; i > 0; i--){
    if (entrants[i].human) continue;
    const j = Math.floor(rng() * (i + 1));
    if (entrants[j].human) continue;
    const t = entrants[i]; entrants[i] = entrants[j]; entrants[j] = t;
  }

  const rounds = buildBracket(entrants);
  const state = {
    size,
    rounds,
    rng,
    humans,
    champion: null,
    createdAt: Date.now(),
    stats: {}
  };

  function allMatches(){
    return state.rounds.flatMap(r => r.matches);
  }

  function currentMatch(){
    const pending = allMatches().find(m => !m.winner && m.a && m.b);
    return pending || null;
  }

  function slotFor(round, matchIdx, which){
    return state.rounds[round - 1] ? state.rounds[round - 1].matches[matchIdx] : null;
  }

  function resolveMatch(id, winnerName){
    const m = allMatches().find(x => x.id === id);
    if (!m) return null;
    const win = winnerName === m.b.name ? m.b : m.a;
    m.winner = win.name;
    m.loser = win.name === m.a.name ? m.b.name : m.a.name;
    m.resolvedAt = Date.now();
    // feed the winner into the next round
    const nextRound = state.rounds[m.round];
    if (nextRound){
      const slot = m.id.match(/m(\d+)$/);
      const idx = slot ? Math.floor(Number(slot[1]) / 2) : 0;
      const nm = nextRound.matches[idx];
      if (nm){
        if (!nm.a) nm.a = win;
        else if (!nm.b) nm.b = win;
      }
    }
    const final = state.rounds[state.rounds.length - 1].matches[0];
    if (final && final.winner && final.a && final.b){
      state.champion = final.winner;
    }
    return win.name;
  }

  /* Simulate one AI-vs-AI match with a seeded result (higher level + form wins more). */
  function simulateMatch(id){
    const m = allMatches().find(x => x.id === id);
    if (!m || !m.a || !m.b) return null;
    withRng: {
      const roll = state.rng();
      const pA = 0.5 + (m.a.level - m.b.level) * 0.06;
      const winner = roll < Math.max(0.15, Math.min(0.85, pA)) ? m.a.name : m.b.name;
      return resolveMatch(id, winner);
    }
  }

  function cardStats(name){
    const m = allMatches().filter(x => x.winner);
    const wins = m.filter(x => x.winner === name).length;
    const losses = m.filter(x => x.loser === name).length;
    return { name, wins, losses, champion: state.champion === name };
  }

  return {
    size, rounds: state.rounds,
    entrants,
    humans,
    createdAt: state.createdAt,
    currentMatch,
    resolveMatch,
    simulateMatch,
    cardStats,
    champion(){ return state.champion; },
    allMatches,
    pending(){ return allMatches().filter(m => !m.winner && m.a && m.b).length; }
  };
}
