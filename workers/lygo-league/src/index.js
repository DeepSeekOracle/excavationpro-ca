/**
 * LYGO LEAGUE HALL — Cloudflare Worker + KV (free tier safe)
 *
 *  POST /league/win   { name, achievement, ts, proof }
 *  GET  /league/top10 -> { winners: [ { name, achievement, ts } ], count }
 *
 * Throttling (keeps us far under the free tier: 1000 KV writes/day, 100k reads/day):
 *   - per-IP:  1 submission / 60 s, 10 / day
 *   - global:  1 submission / 2 s, 500 / day (hard cap)
 *   - payload: name <= 24 chars, achievement <= 80 chars, JSON <= 1 KB
 *   - stored list: newest 100 only, older entries pruned on write
 *   - counters use KV with expirationTtl so they self-clean
 * Reads (top10) are cheap and not IP-throttled; edge cache for 60 s.
 */

const ALLOWED_ORIGINS = [
  'https://excavationpro.ca',
  'https://www.excavationpro.ca',
  'http://127.0.0.1:8899',
  'http://localhost:8899'
];

const MAX_NAME = 24;
const MAX_ACH = 80;
const MAX_BODY = 1024;
const RECENT_KEY = 'league:recent';
const RECENT_KEEP = 100;

function cors(origin){
  const ok = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': ok,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400'
  };
}

function json(obj, status, origin, extra){
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors(origin), extra || {})
  });
}

function clean(s, max){
  return String(s || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);
}

async function bump(env, key, ttl){
  const cur = Number(await env.LEAGUE.get(key)) || 0;
  await env.LEAGUE.put(key, String(cur + 1), { expirationTtl: ttl });
  return cur + 1;
}

async function announce(env, entry){
  // optional: mirror champions into the GLITCHWING Discord room (#glitchwing-league)
  if (!env.DISCORD_WEBHOOK) return;
  const body = {
    username: 'GLITCHWING League',
    allowed_mentions: { parse: [] },
    embeds: [{
      title: 'NEW LEAGUE CHAMPION',
      description: '**' + entry.name + '** — ' + entry.achievement,
      color: 0xFFD048,
      footer: { text: 'excavationpro.ca/games/glitchwing/' }
    }]
  };
  try {
    await fetch(env.DISCORD_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch (_) { /* announcements must never fail a win */ }
}

export default {
  async fetch(request, env, ctx){
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });

    if (url.pathname === '/league/top10' && request.method === 'GET'){
      const raw = await env.LEAGUE.get(RECENT_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const cache = 'public, max-age=60, s-maxage=60';
      return json({ winners: list.slice(0, 10), count: list.length }, 200, origin, { 'Cache-Control': cache });
    }

    if (url.pathname === '/league/win' && request.method === 'POST'){
      const bodyText = await request.text();
      if (bodyText.length > MAX_BODY) return json({ error: 'payload too large' }, 413, origin);

      let body;
      try { body = JSON.parse(bodyText); } catch (_) { return json({ error: 'bad json' }, 400, origin); }

      const name = clean(body.name, MAX_NAME);
      const achievement = clean(body.achievement, MAX_ACH);
      if (!name || !achievement) return json({ error: 'name and achievement required' }, 400, origin);

      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const now = Date.now();

      // per-IP: 1 / 60s, 10 / day
      const ipMin = `rl:ip:min:${ip}`;
      const ipDay = `rl:ip:day:${ip}:${new Date(now).toISOString().slice(0, 10)}`;
      if (await env.LEAGUE.get(ipMin)) return json({ error: 'slow down (60s)' }, 429, origin);
      if (Number(await env.LEAGUE.get(ipDay)) >= 10) return json({ error: 'daily limit' }, 429, origin);

      // global: 1 / 2s, 500 / day
      // NOTE: KV expirationTtl minimum is 60 s, so the 2 s gate uses a timestamp
      // key instead of a short-lived flag (a 2 s TTL throws 1101).
      const gLast = Number(await env.LEAGUE.get('rl:g:last')) || 0;
      const gDay = `rl:g:day:${new Date(now).toISOString().slice(0, 10)}`;
      if (now - gLast < 2000) return json({ error: 'busy, retry' }, 429, origin);
      if (Number(await env.LEAGUE.get(gDay)) >= 500) return json({ error: 'closed for today' }, 429, origin);
      await env.LEAGUE.put('rl:g:last', String(now));

      // record
      const raw = await env.LEAGUE.get(RECENT_KEY);
      const list = raw ? JSON.parse(raw) : [];
      list.unshift({ name, achievement, ts: Number(body.ts) || now });
      const trimmed = list.slice(0, RECENT_KEEP);
      await env.LEAGUE.put(RECENT_KEY, JSON.stringify(trimmed));

      // counters (cheap writes, self-cleaning)
      await env.LEAGUE.put(ipMin, '1', { expirationTtl: 60 });
      await bump(env, ipDay, 90000);
      await bump(env, gDay, 90000);

      const entry = trimmed.find(w => w.name === name && w.ts === (Number(body.ts) || now));
      if (entry){
        const task = announce(env, entry);
        if (ctx && ctx.waitUntil) ctx.waitUntil(task); else await task;
      }
      return json({ ok: true, rank: trimmed.findIndex(w => w.name === name && w.ts === (Number(body.ts) || now)) + 1 }, 200, origin);
    }

    if (url.pathname === '/' || url.pathname === '/league'){
      return json({ service: 'lygo-league', endpoints: ['POST /league/win', 'GET /league/top10'] }, 200, origin);
    }

    return json({ error: 'not found' }, 404, origin);
  }
};
