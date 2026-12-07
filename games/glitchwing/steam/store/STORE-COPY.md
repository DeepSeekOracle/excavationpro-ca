# Steam store copy — GLITCHWING JET FIGHTER

Paste-ready text for the Steamworks store form. Keep it in sync with the build.

## Title

GLITCHWING JET FIGHTER

## Short description (max 300 characters)

> A retro-3D pixel dogfighter. Ten jets and choppers, signature specials, 1v1–8v8 PvP with smart
> wingmen, 2-player co-op, and a 64×64 km desert campaign. One jet. One desert. No second chance.

## Long description

> **Retro-3D pixel combat, built for quick sorties and long rivalries.**
>
> GLITCHWING is a fast arcade dogfighter rendered in a chunky pixel style over real 3D terrain — sunset
> carrier strips, island archipelagos, canyon canyons and salt flats, with the sea rolling underneath.
>
> ### Ten airframes, ten specials
> Kestrel, Falcon-X, Warthog, Spectre, Viper-V, Valkyrie, Predator, Harpy VT-88, Nightstar SR-X and
> Wasp-4. Every one has its own handling, gun configuration and an `[R]` signature special — Aegis
> barrier, Overdrive core, Flak pulse, EMP burst, stealth cloak, swarm salvo and more.
>
> ### PvP that actually dogfights
> 1v1 to 8v8 in four arenas, from the 6.4 km Iron Anvil to the 14.4 km Storm Archipelago. Hangar
> upgrades feed straight into PvP, every fighter carries a regenerating energy shield, and bots use
> real air-combat manoeuvres — escorts fly your wingtips, peel for you when someone gets on your six,
> and bracket your target when you lock.
>
> ### Play with a friend, no server
> Two-player co-op Sea Assault over a direct peer-to-peer link: one invite code, no account, no
> matchmaking queue.
>
> ### The desert is the boss
> A persistent 64×64 km campaign with towns, bunkers, SAM sites, convoys and named bosses that
> telegraph their attacks. Clear it in 3rd person or the pixel 1st-person cockpit.
>
> ### Built to be replayed
> 20 arcade stages, 10 bosses, upgrade paths per weapon, trophy cards you can share, and a hangar that
> remembers everything locally.
>
> **No accounts. No always-online requirement for single-player. No microtransactions.**

## Feature bullets (for the "About" section)

- 10 unique jets, tiltrotors and attack choppers, each with a signature `[R]` special
- 1v1 · 2v2 · 3v3 · 4v4 · 6v6 · 8v8 PvP across four arenas (6.4 → 14.4 km)
- Smart wingman AI: escort, peel, flank, evade with flares, break off to repair
- 2-player online co-op over WebRTC — direct, no server, no account
- Persistent Desert Sortie campaign: towns, bunkers, SAMs, convoys, named bosses
- 3rd person and pixel 1st-person cockpit views
- Gamepad and touch controls, remappable difficulty tiers up to Insane Mode
- Reduced-flash setting and full subtitles

## Tags

Action, Arcade, Shooter, Flight, PvP, Co-op, Multiplayer, Pixel Graphics, Retro, 3D, Jet, Combat

## System requirements

| | minimum | recommended |
|---|---|---|
| OS | Windows 10 64-bit | Windows 11 64-bit |
| CPU | dual-core 2.4 GHz | quad-core 3.0 GHz |
| RAM | 4 GB | 8 GB |
| GPU | DirectX 11, WebGL2-capable (GTX 660 / Intel HD 4000 class) | GTX 1050 / RX 560 or better |
| Storage | 400 MB | 400 MB |
| Network | internet connection for PvP / co-op (signaling + NAT traversal); single-player is offline | — |

## Disclosures

- **AI content**: voice chatter and announcer lines were produced with a local text-to-speech engine
  (Piper). Music is original studio work. Code and art are human-authored with AI tooling assistance.
- **Content**: mild sci-fi aerial combat and explosions. Flashing damage effects exist; there is a
  FLASH EFFECTS = REDUCED option and a photosensitivity note in the game.
- **Rights**: see `../CREDITS.md` — third-party components are three.js (MIT) and PeerJS (MIT); 3D city
  models are CC0 (Kenney).

## Asset → Steamworks field

| Steamworks field | file |
|---|---|
| Header capsule | `store/capsules/header_capsule_460x215.png` |
| Small capsule | `store/capsules/small_capsule_231x87.png` |
| Main capsule | `store/capsules/main_capsule_616x353.png` |
| Vertical capsule | `store/capsules/vertical_capsule_374x448.png` |
| Library capsule | `store/capsules/library_capsule_600x900.png` |
| Library hero | `store/capsules/library_hero_3840x1240.png` |
| Library logo | `store/capsules/library_logo_1280x720.png` |
| Screenshots (5+ required, 1920×1080) | `store/screenshots/*.png` |
| Trailer | regenerate with `node steam/trailer.mjs`, or replace with a hand cut |

## Honest gaps before this is a real store page

1. **Trailer**: the generated clip is a placeholder (hub + arcade only). A real trailer needs a 30–60 s
   hand cut with the 8v8 and co-op moments and a title card.
2. **Capsules**: composed placeholders. Worth one art pass on the main capsule especially.
3. **Store page layout**: screenshots should be ordered PvP → arcade → co-op → desert → hub.
