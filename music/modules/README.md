# Music Architect add-on modules

The Add-ons tab loads whatever is listed in `index.json`. Modules are separate ES modules: adding a new one does **not** require editing `studio.js` or `index.html`.

## Install a module

1. Make a folder under `music/modules/<id>/` with a `module.json` and an ES module (default `index.js`).
2. Add the folder/id to the `modules` array in `music/modules/index.json`.
3. Add the files to the site. Reload the studio. The Add-ons tab lists the module; the user can switch it on and route it.

The module files are served locally. The studio never loads arbitrary remote code. Only add modules you trust.

## `module.json`

```json
{
  "id": "my-module",
  "name": "My Module",
  "version": "1.0.0",
  "category": "effect",
  "kind": "effect",
  "description": "Short description shown on the Add-ons board.",
  "license": "MIT",
  "source": "https://example.com/source",
  "scopes": ["track", "project"],
  "defaultScopes": ["track"],
  "parameters": [
    { "id": "amount", "label": "Amount", "type": "range", "min": 0, "max": 100, "step": 1, "default": 50, "unit": "%" }
  ]
}
```

- `kind`: `effect`, `analyzer` or `generator`.
- `scopes`: `track`, `project`, or both. `generator` modules use `[]`.
- `defaultScopes`: where a newly enabled module starts.
- Parameter types: `range`, `select` (with an `options` array) or `toggle`.
- `license` and `source` are shown in the board. Keep third-party license notices with the module.

## Effect and analyzer modules

Export a synchronous `createInstance(context, options)`:

```js
export function createInstance(context, options = {}) {
  const input = context.createGain();
  const output = context.createGain();
  // wire your processing between input and output
  return {
    input,
    output,
    update(params) { /* live parameter changes */ },
    read() { return { label: '—', detail: '' }; }, // optional, analyzers only
    destroy() { /* disconnect anything you created */ }
  };
}
```

- `context` is a live `AudioContext` or an export `OfflineAudioContext`. The module must work in both.
- `input` and `output` are required for effects and analyzers. The host inserts them into the track chain (post-fader) or the project bus (master input), respecting the routing switches.
- `update(params)` is strongly recommended so sliders change sound while playing. The host passes the normalized parameter object.
- `read()` is polled only while the Add-ons tab is open and playback is running. Return `{ label, detail, active }`.
- `destroy()` should stop oscillators and disconnect every node you made.

## Generator modules

Export an async `generate(options)`:

```js
export async function generate({ sampleRate, bpm, beatsPerBar, params }) {
  // render a buffer with OfflineAudioContext or any local method
  return { buffer, name: 'My Clip', clipName: 'My Clip · 1 bar', originDetail: 'My Module' };
}
```

The host adds the returned AudioBuffer as a new track and clip at the playhead bar. The project tempo is passed in; a generator is not inserted into the audio chain.

## Optional custom UI

The host provides generic controls from `module.json`. A module can also export `mountPanel(container, api)` for advanced UI. The API includes `getParams()`, `setParam(id, value)`, `getInstances()`, `getTrackName(trackId)`, `showToast()`, and `refresh()`. Rerender only when needed; the host recreates panels when routing or enable state changes.

## Routing and the master switch

- **Whole project** is a master switch for the entire add-on system. Off means no module receives audio.
- **Track lines** switch each track line's track-scoped processing on/off. The same switch is mirrored on the track header puzzle button.
- Per-module **Project bus** and **Track lines** buttons choose the module's scope. A module can be on either or both.
- The regular editor path is unchanged when no modules are active. Module routing, parameters and switches are stored in IndexedDB and `.epstudio` archives.

## Included modules

- **Pitch Tuner** (analyzer, MIT): Pitchy 4.1.0 (`vendor/pitchy.js`) + fft.js 4.0.4, adapted to browser ES modules. License files are in `vendor/`.
- **Voice Clarity** (effect, studio-built): high-pass, warmth / presence / air EQ, gentle compression.
- **Vinyl Spin** (effect, studio-built): tone roll-off, wow, flutter, warm drive.
- **Wave Morph** (effect, studio-built): wave shaping with drive, foldback, tone and wet/dry.
- **Pulse Synth** (generator, studio-built): one-bar pulse arpeggio at the project tempo.
- **Tone Synth** (generator, MIT): Tone.js 15.1.22 synth pack. Keys, pad, bass, and drum engines render one bar at the project tempo. Tone.js is lazily loaded from `vendor/Tone.js`.
- **Master Meter** (analyzer, studio-built): stereo RMS, sample peak, crest factor, and correlation on a track line or the project bus.
- **Tuna Chorus** (effect, MIT): Tuna.js 1.1.3 stereo chorus with rate, depth, and feedback.
- **Tuna Phaser** (effect, MIT): Tuna.js 1.1.3 stereo phaser with rate, depth, and feedback.

## Free sources for future modules

- Tone.js (MIT) — synth and effects toolkit: https://tonejs.github.io/ (already used by Tone Synth)
- Tuna.js (MIT) — Web Audio effects: https://github.com/Theodeus/tuna (already used by Tuna Chorus / Phaser)
- Signalsmith Stretch (MIT) — high-quality pitch/time stretch: https://github.com/Signalsmith-Audio/signalsmith-stretch (already powers core Tempo fit)
- Pitchy (MIT) — pitch detection: https://github.com/ianprime0509/pitchy (already used by Pitch Tuner)
- RNNoise (BSD-3-Clause) — voice denoising: https://github.com/xiph/rnnoise — strong candidate for a future voice module.
- Rubber Band (GPL-2.0) — high-quality time/pitch library. Not selected because its GPL licence is a poor fit for this site's mixed-licence bundle.
- SoundTouchJS (MPL-2.0) — pitch/tempo tooling; Signalsmith Stretch was chosen for its MIT licence and offline PCM support.

Check each project's current license and browser/offline-support requirements before wiring it in.
