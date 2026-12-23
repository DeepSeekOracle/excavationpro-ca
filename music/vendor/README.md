# Vendored browser libraries

These files are served from this site so the studio works without a third-party CDN.

| Library | Version | License | Source | Local files |
| --- | --- | --- | --- | --- |
| JSZip | 3.10.1 | MIT | https://github.com/Stuk/jszip | `jszip.min.js`, `JSZIP-LICENSE.txt` |
| lamejs (`@breezystack/lamejs`) | 1.2.7 | LGPL-3.0 | https://github.com/gideonstele/lamejs | `lamejs.iife.js`, `LAMEJS-LICENSE.txt`, `LGPL-3.0.txt` |
| Lucide | 0.468.0 | ISC | https://lucide.dev | icons are inlined in `../index.html`; `LUCIDE-LICENSE.txt` |
| bpm-detective | 2.0.5 | MIT | https://github.com/tornqvist/bpm-detective | `bpm-detective.esm.js`, `BPM-DETECTIVE-LICENSE.txt` |
| LYGO / BPMfinder metadata-wave scanner | 1.0.0 | Site-owned LYGO code | https://bpmfinder.ca/app.html | `mw/index.js`, `mw/parse.js`, `mw/markers.js`, `mw/forensics.js`, `mw/report.js`, `mw/ui.js`, `mw.css` |
| Pitchy + fft.js (Pitch Tuner add-on) | 4.1.0 / 4.0.4 | MIT | https://github.com/ianprime0509/pitchy | `../modules/pitch-tuner/vendor/pitchy.js`, `fft.esm.js`, `LICENSE-PITCHY.txt`, `LICENSE-FFT.txt` |
| Signalsmith Stretch JS (Tempo fit engine) | 0.2.0 wrapper / 1.3.2 engine | MIT | https://github.com/olehkhomyk/SignalsmithStretch.js | `signalsmith/dist/...`, `LICENSE`, `THIRD_PARTY_LICENSES.md` |
| Tone.js (Tone Synth add-on) | 15.1.22 | MIT | https://tonejs.github.io/ | `../modules/tone-synth/vendor/Tone.js` + license files |
| Tuna.js (Tuna Chorus + Tuna Phaser add-ons) | 1.1.3 | MIT | https://github.com/Theodeus/tuna | `../modules/tuna-chorus/vendor/`, `../modules/tuna-phaser/vendor/` |

The MP3 encoder is loaded only when an MP3 export is requested. lamejs is the JavaScript port of LAME; the upstream LAME project is at https://lame.sourceforge.io/.

bpm-detective provides the local tempo estimate; the LYGO / BPMfinder scanner provides the deep tag, generator-signature, and waveform report. Both run locally in the browser. The scanner CSS is bridged to the studio's theme in `mw.css`.

Pitchy 4.1.0 and its fft.js 4.0.4 dependency are vendored inside the Pitch Tuner add-on as browser ES modules. Only the module import/export wiring was adapted; both MIT notices are retained. The deeper metadata scanner's `ui.js` is patched to preserve one scannedAt timestamp per loaded report.

Signalsmith Stretch powers Tempo fit entirely in a local Web Worker, using the MIT wrapper's prebuilt WASM. Tone.js 15.1.22 (UMD) is lazily loaded only when Tone Synth is first used; it includes `standardized-audio-context` and `tslib`, whose license texts sit beside it. Tuna.js 1.1.3 is vendored as its browser ES module in each Tuna add-on. No remote code is executed by the studio.
