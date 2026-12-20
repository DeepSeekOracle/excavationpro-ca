# CREDITS & CONTENT RIGHTS — GLITCHWING JET FIGHTER

Steam requires a content-rights declaration with the build. This file is that record: what is in the
game, who owns it, and under which licence.

## Owned by the studio (© ExcavationPro / Justin Helmer)

| content | where | rights |
|---|---|---|
| Game code, design, levels, tuning, HUD, pixel font, 3D airframes (14 sculpted Blender GLBs in `assets/models/aircraft/` covering all 12 playable vehicles + 2 additional Desert/Menu enemy aircraft, plus voxel Arcade waves/bosses), 3-switch pixel-art shader & Mach afterburners, prop art, effect art | `src/`, `assets/` (except below) | original work, all rights reserved |
| Music — `intercept.mp3`, `engagement.mp3`, `landing.mp3` | `assets/music/` | **original compositions owned by the studio** (also published on the ExcavationPro artist pages: Spotify / Apple Music / YouTube Music / TuneCore) |
| Voice lines — comms chatter and announcer callouts (`assets/comms/`, `assets/announcer/`) | `assets/comms/`, `assets/announcer/` | studio-owned recordings, produced with a **local text-to-speech engine (Piper)**; disclosed for the Steam AI-content survey |
| Radio player links | `assets/radio.js` | links out to the studio's own stations; no third-party audio is bundled |

## Third-party (bundled, licence-compliant)

| content | where | licence | attribution |
|---|---|---|---|
| three.js r185 + `GLTFLoader`, `BufferGeometryUtils`, `SkeletonUtils` | `vendor/` | MIT | `vendor/three-LICENSE` |
| PeerJS 1.5.4 (WebRTC data channels) | `vendor/peerjs.min.js` | MIT | `vendor/peerjs-LICENSE` (added with the build) |
| Kenney 3D city / industrial models (19 GLBs) | `assets/models/` | CC0 | Kenney — no attribution required, credited here as courtesy |

Fonts are the browser/OS stack (`ui-monospace`, `Consolas`, system fallbacks); no font files are
bundled.

## Not bundled

- No third-party music, sound effects, textures, fonts or code samples are redistributed with the game.
- STUN is provided by public servers at runtime (Google, Cloudflare); no TURN credentials ship with the
  browser build.

## Steam submission notes

1. **AI disclosure**: voice lines were synthesised locally (Piper). Music is human-composed studio
   work. State this accurately in the Steamworks AI disclosure form.
2. **Content survey**: mild sci-fi violence (aircraft combat, explosions), flashing hit/damage effects
   (there is a FLASH EFFECTS = REDUCED option and a photosensitivity note in HOW TO PLAY).
3. Keep this file in the shipped build (`desktop/` packages the game folder) and in the repo.

_Last verified: 2026-12-20 — v3.0.0 (Steam Release)._
