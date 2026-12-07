# Glitchwing QA

Browser QA that drives the real game over a throwaway static server — no mocks, no external network.

| suite | what it proves |
|---|---|
| `qa_hardening.mjs` | peer strings are escaped (unit), debug surface hidden without `?debug=1`, GPU context-loss panel appears, build badge matches the release |
| `qa_fixes.mjs` | Arcade `[R]` overdrive cannot leave HULL as NaN, Desert Harpy 1st-person flak pulse does not crash, PVP canyon banner renders |
| `qa_full.mjs` | all 10 vehicles, 7 upgrade cards, trophy card + 8 share links, Desert 3rd person, all 4 PVP arenas (`hasNaN: false`), mobile 390×844 layout |
| `qa_soak.mjs` | long 8v8 PVP soak (15 bots): fps floor, heap, renderer counters, NaN state. Not in the push gate — run by hand: `node qa_soak.mjs 300 30` |

Every suite exits **non-zero** on any finding, console error, page error or HTTP 404, so CI can gate on it.
Screenshots land in `qa/artifacts/` (gitignored).

## Run locally (Windows)

```powershell
$env:NODE_PATH = 'C:\Users\justi\source\LYGOapps\node_modules'
node games\glitchwing\qa\qa_hardening.mjs
node games\glitchwing\qa\qa_fixes.mjs
node games\glitchwing\qa\qa_full.mjs
```

`qa_hardening.mjs` also imports `src/escape.js` directly for its unit checks, so it needs no browser for
those four assertions (it still launches one for the DOM checks).

## Run in CI

`.github/workflows/glitchwing-qa.yml` runs `npm ci` + `npx playwright install chromium` and then the
three suites on every push that touches `games/glitchwing/**`. Artifacts are uploaded even on failure.

> Note: the game exposes `window.__gw` only with `?debug=1`; the suites append it themselves. Do not
> remove that parameter — without it the state hooks are intentionally undefined.
