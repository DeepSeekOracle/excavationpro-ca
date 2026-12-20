# Steam store assets

Everything here is generated from the real build, so it can be regenerated after any visual change.

| step | command | output |
|---|---|---|
| screenshots (1920×1080) | `node steam/capture.mjs` | `store/screenshots/*.png` |
| clean key art (no UI) | `node steam/capture-art.mjs` | `store/art/hub-clean.png` |
| capsules | `python steam/capsules.py` | `store/capsules/*.png` |
| trailer (placeholder) | `node steam/trailer.mjs` | `store/trailer/trailer_1920x1080.mp4` |

`capture.mjs` needs `NODE_PATH` pointing at a Playwright install (this PC:
`C:\Users\justi\source\LYGOapps\node_modules`). The trailer needs ffmpeg on PATH and is **not**
committed — regenerate it, or replace it with a hand-edited cut.

## Screenshot set (what each shows)

| file | what it proves |
|---|---|
| `01-hub` | sunset airbase key art, MATCH SIZE strip, live v3.0.0 build badge |
| `02-hangar` | full-width 3D fighter hangar turntable showcasing 12-plane roster + CITADEL OVERLORD |
| `03a-arcade-stage-banner` | stage banner + tracer fire, arcade identity |
| `03b-arcade-combat` | missile in flight, comms subtitles, HUD |
| `04-pvp-3v3` | wingmen on the wingtips (`WING · ESCORT`), PVP radar, shield bar |
| `05-pvp-tactical-map` | 14.4 KM archipelago tactical map |
| `06-desert-sortie` | Desert Sortie full 16:9 viewport in 3rd person, airborne |
| `07-pvp-8v8` | 16 pilots live, 7 wingmen escorts — the biggest lobby |
| `08-tactics-lobby` | Squadron Tactics arcade command bridge (AI / Public / League · 8 / Stances) |
| `09-tactics-battle` | Squadron Tactics live 3D Carrier CVN-79 hex board + HD 3D unit shop cards |

## Capsules (Steam slot → file)

| Steam slot | size | file |
|---|---|---|
| Main capsule | 616×353 | `capsules/main_capsule_616x353.png` |
| Header capsule | 460×215 | `capsules/header_capsule_460x215.png` |
| Small capsule | 231×87 | `capsules/small_capsule_231x87.png` |
| Library capsule | 600×900 | `capsules/library_capsule_600x900.png` |
| Vertical capsule | 374×448 | `capsules/vertical_capsule_374x448.png` |
| Library hero | 3840×1240 | `capsules/library_hero_3840x1240.png` |
| Library logo | 1280×720 (transparent) | `capsules/library_logo_1280x720.png` |

**These are production-shaped placeholders, not final art.** They are composed from real game art and
the game's own pixel wordmark; a designed capsule can replace any of them at the same size without any
code change. The main capsule is the one I would have an artist redo first — Steam weighs it heavily.

## Store copy

`store/STORE-COPY.md` holds the short/long description, feature list, tags and system requirements,
plus the AI-disclosure and content-survey notes. Copy it into the Steamworks form.
