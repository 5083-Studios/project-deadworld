# XR performance experiments (issue #15)

Owner-authorized runtime Phase 1; hardware acceptance pending. R-01/R-02/R-12/R-13, F-06/F-07/F-10 and [VR performance standard](../architecture/development.md#vr-performance). Runtime owns XR layer creation and per-session measurements. Surface owns terrain rendering and the controlled terrain-on/off comparison; no renderer, camera calibration, input or simulation changes here.

## Test procedure

Append to the normal generated release launcher URL (or raw development index):

- `?xrPerf=1`: default render settings, console measurements.
- `?xrPerf=1&xrScale=0.8`: request 80% linear framebuffer scale.
- `?xrPerf=1&xrScale=0.7`: request 70% linear framebuffer scale.
- `?xrPerf=1&xrScale=0.8&xrFoveation=1`: also request strongest fixed foveation if supported.

On Windows, `init_server.bat` and `init_server_debug.bat` offer these four presets as options 1–4 in the order shown above. The debug wrapper adds `debug=1`. Direct Python server invocation accepts `--xr-preset 1` through `--xr-preset 4`; omitting it preserves the original URL behavior. Run `python tests/serve-release.test.py` to check the preset URL mapping.

Scale accepts 0.5–1, foveation 0–1. Missing, malformed or duplicate values preserve defaults; no forced refresh change. The launcher forwards only these options and the existing debug flag, preserving its verified release pin. Settings are page-local, not persisted. xrPerf=1 explicitly opts into console-only diagnostics without the debug HUD; optional &debug=1 remains the existing sandbox default.

Enter immersive VR, allow terrain to load, and compare the same location, direction/head motion, time of day, browser, headset and debug setting for at least 30 seconds per configuration. Repeat walking and teleporting. Inspect remote browser console for [Deadworld XR performance]: session-start framebuffer dimensions, reported refresh, foveation support/value, callback FPS, interval/CPU/GPU mean/p95/max, and long intervals. Repeat on Quest 2 and 3 where available. Scale/foveation are requests; actual browser behavior may differ.

## Measurement semantics

Bounded windows report approximately every two seconds or 240 rendered callbacks. Callback timestamps measure application delivery, not compositor-presented FPS. Long intervals exceed 1.5 times reported refresh budget, not an exact dropped-frame count. CPU milliseconds measure synchronous callback work. Optional WebGL1 EXT_disjoint_timer_query samples GPU command time asynchronously; one outstanding query, no waits, disjoint samples discarded. GPU samples may be sparse or lag one window; absent support gives null metrics. Visibility loss, unrendered frames and session end reset samples/delete pending queries. No new animation loop, production HUD or persistent state. No instrumentation without xrPerf=1.

## Verification

Run `node --experimental-default-type=module tests/xr-performance.test.mjs` and existing launcher checks. Browser smoke: default/explicit/invalid parameters, repeated XR entry/exit, tracking loss/recenter, unchanged desktop and input behavior. Compare terrain on/off when Surface supplies controlled toggle. No hardware improvement claimed before measurement. Coordination: [#15](https://github.com/5083-Studios/project-deadworld/issues/15).
