# LYGO League Hall — Worker + KV

**DEPLOYED:** https://lygo-league.lygo-studio-delta9.workers.dev
KV namespace `LEAGUE` = `abbfff4e99b0475c9ec6d4e08aead05b` (account `2bd43b1f758b915845ff1d1396c427f5`).
Live smoke tests: `POST /league/win` → `{ok:true,rank:1}`, `GET /league/top10` → 200.

**KV gotchas learned the hard way**
- `expirationTtl` minimum is **60 s** — a 2 s TTL throws Worker 1101. The 2 s global gate uses a timestamp key instead.
- KV is **eventually consistent up to ~60 s**: after clearing `league:recent`, `/top10` keeps serving the old list until propagation, and edge cache adds another 60 s (cache-bust `?b=` helps only for the edge layer).


Public leaderboard for Glitchwing Squadron Tactics league winners.
`POST /league/win` records a result, `GET /league/top10` returns the ten most recent.

## Free-tier budget (why the throttles)

Cloudflare Workers free plan: **100,000 requests/day**, KV free: **100,000 reads/day,
1,000 writes/day**. This handler is tuned so even a busy day stays far under it:

| guard | value | worst-case writes/day |
|---|---|---|
| per-IP cooldown | 1 / 60 s | — |
| per-IP daily cap | 10 | 10 × IPs, but bounded by daily cap below |
| global cooldown | 1 / 2 s | 43,200 theoretical, blocked by daily cap |
| **global daily cap** | **500 submissions** | ~500 records + ~1,000 counter writes |
| stored list | newest 100 only | 1 KV write per submission |
| read path | edge cache 60 s | top10 reads mostly served from cache |

Worst case ≈ **1,500 KV writes/day** (50 % over the free write budget if the cap is
reached exactly — the global cap of 500 submissions plus counters keeps it at
~1,500; if you want a hard floor under 1,000, lower the daily cap to 300).

## Discord mirror

Champions are announced into **#glitchwing-league** (`1580292766762803390`) through the
webhook stored as the Worker secret `DISCORD_WEBHOOK`. If the secret is absent the
announce is skipped and the win still records — announcements never fail a write.

```powershell
# never commit this URL; it is a credential
npx wrangler secret put DISCORD_WEBHOOK
```

Verified 2026-12-09: win POST → embed `NEW LEAGUE CHAMPION` appeared in the channel,
test message deleted afterwards.

## Setup

```powershell
cd C:\Users\justi\source\excavationpro-ca\workers\lygo-league
npx wrangler login          # only once, or set CLOUDFLARE_API_TOKEN
npx wrangler kv namespace create LEAGUE
# paste the returned id into wrangler.toml -> kv_namespaces[0].id
npx wrangler deploy
```

Local test without deploying:

```powershell
npx wrangler dev            # http://127.0.0.1:8787
curl -X POST http://127.0.0.1:8787/league/win -H "Content-Type: application/json" -d "{\"name\":\"PILOT\",\"achievement\":\"LEAGUE CHAMPION · 3-0\"}"
curl http://127.0.0.1:8787/league/top10
```

## API

```
POST /league/win
  body: { "name": "PILOT", "achievement": "LEAGUE CHAMPION · 3-0", "ts": 1730000000000, "proof": "<optional string>" }
  200 → { ok: true, rank: n }
  400 bad json / missing fields · 413 too large · 429 throttled

GET /league/top10
  200 → { winners: [{ name, achievement, ts }], count }
```

CORS is limited to `excavationpro.ca`, `www`, and local dev ports.

## Wire-up in the game

`src/main.js` only needs one helper:

```js
const LEAGUE_API = 'https://lygo-league.<account>.workers.dev';
async function postLeagueWin(name, achievement){
  try {
    await fetch(LEAGUE_API + '/league/win', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, achievement, ts: Date.now() })
    });
  } catch (_) { /* offline: keep the local record */ }
}
```

and the hub (`/games/`) fetches `GET /league/top10` to render the LEAGUE HALL strip.
