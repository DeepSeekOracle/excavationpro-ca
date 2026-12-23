# Signalsmith Stretch vendor (Tempo fit)

This folder is the **offline PCM worker subset** of `signalsmith-stretch-js@0.2.0` (MIT).

Source: https://github.com/olehkhomyk/SignalsmithStretch.js
Engine: Signalsmith Stretch 1.3.2 + Signalsmith Linear 0.3.1 (MIT).

Included:

- `dist/core/` — processing engine and validation
- `dist/wasm/` — Emscripten wrapper and prebuilt WASM
- `dist/worker/` — Web Worker client/worker used by Tempo fit
- `LICENSE`, `THIRD_PARTY_LICENSES.md`, `UPSTREAM-README.md`

The upstream AudioWorklet/real-time browser helpers and source maps are not vendored because
the studio only runs Tempo fit as an offline, full-buffer job in a Web Worker. Tempo fit imports
`dist/worker/index.js` lazily; the worker fetches the WASM from this same folder. No remote code
is loaded.
