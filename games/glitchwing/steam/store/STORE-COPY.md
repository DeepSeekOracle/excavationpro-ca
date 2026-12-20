# Steam store copy — GLITCHWING JET FIGHTER

Paste-ready text for the Steamworks store form. Keep it in sync with the build.

## Title

GLITCHWING JET FIGHTER

## Short description (max 300 characters)

> A retro-3D pixel dogfighter & tactical auto-battler. Twelve jets, choppers & boss airfortresses, 1v1–8v8 PvP + Wave Survival, 2P co-op, Squadron Tactics auto-battler & 8-fighter League, and a 64×64 km desert campaign.

## Long description

> **Retro-3D pixel combat, built for quick sorties, tactical command, and long rivalries.**
>
> GLITCHWING JET FIGHTER is a razor-sharp 60 FPS retro-3D pixel dogfighter and tactical auto-battler over real 3D worlds — sunset carrier strips, island archipelagos, red-rock canyons, arctic expanses, and desert salt flats.
>
> ### Twelve airframes, twelve specials (including playable Bosses)
> Kestrel PX-01, Falcon-X, Warthog A-70, Spectre F-99, Viper-V, Valkyrie X-09, Predator stealth chopper, Harpy VT-88 tiltrotor, Nightstar SR-X, Wasp-4, plus two unlockable heavy boss airframes: the twin-boom **JACKAL-38** gunship and the quad-engine **CITADEL OVERLORD** flagship airfortress. Every craft features sculpted 3D pixel-art geometry with 1px ink silhouettes, Mach shock-diamond afterburners, and a signature `[R]` special — Overdrive Core, Mach Blink, Aegis Fortress, ECM Ghost Jam, Flak Barrage, Citadel Salvo, Optical Stealth, and more.
>
> ### Squadron Tactics Auto-Battler & 8-Fighter League
> Command a squadron from the carrier deck in a full TFT-style military auto-battler: 20 aircraft and boss flagships across 5 rarity tiers, 10 military trait synergies, 3-star merges, tactical doctrines, 5 arenas, solo AI duels, direct 1v1 P2P rooms, and 8-fighter knockout League brackets with shareable champion cards.
>
> ### PvP that actually dogfights + Wave Survival
> 1v1 to 8v8 in four arenas, from the 6.4 km Iron Anvil to the 14.4 km Storm Archipelago, plus escalating Human-vs-AI Wave Survival. Hangar upgrades feed straight into PvP, every fighter carries a regenerating energy shield, and bots use real air-combat manoeuvres — escorts fly your wingtips, peel when someone gets on your six, and bracket your locked target.
>
> ### Play with a friend, no server
> Two-player co-op Sea Assault, PvP arenas, and Squadron Tactics 1v1 run over direct peer-to-peer WebRTC links: one 4-letter invite code, no account, no matchmaking queue.
>
> ### The desert is the boss
> A persistent 64×64 km open-world campaign with 5 cities, 13 towns & refineries, 3 command bunkers, SAM sites, highway convoys, hunter waves, and named air bosses that telegraph their attacks. Fly it in Tactical, 3rd-person, or pixel 1st-person cockpit view.
>
> ### Built to be replayed
> 10 Sea Assault stages with 20 escalating Stage Level tiers (up to LVL 20 INSANE), weapon & airframe upgrade trees, shareable trophy cards, and local offline progression.
>
> **No accounts. No ads. No always-online requirement for single-player. No microtransactions.**

## Feature bullets (for the "About" section)

- 12 playable jets, tiltrotors, attack choppers & heavy boss airfortresses (14 sculpted 3D pixel-art GLBs), each with a signature `[R]` special
- **Squadron Tactics** auto-battler: 20 units, 10 synergies, 3★ merges, doctrines, 5 arenas, solo AI, 1v1 P2P & 8-fighter League brackets
- 1v1 · 2v2 · 3v3 · 4v4 · 6v6 · 8v8 PvP + Human-vs-AI Wave Survival across four arenas (6.4 → 14.4 km)
- Smart wingman AI: escort, peel, flank, evade with flares, break off to repair
- 2-player online Sea Assault co-op & 1v1 duels over direct WebRTC — no server, no account
- Persistent 64×64 km Desert Sortie campaign: cities, bunkers, SAMs, convoys, hunter waves & named bosses
- Tactical, 3rd-person, and pixel 1st-person cockpit views
- Gamepad and keyboard/mouse controls, 20 Stage Level difficulty tiers up to Insane Mode
- Reduced-flash accessibility setting and full radio comms subtitles

## Tags

Action, Arcade, Shooter, Flight, Auto Battler, PvP, Co-op, Multiplayer, Pixel Graphics, Retro, 3D, Jet, Combat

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
