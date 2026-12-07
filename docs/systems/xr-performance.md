# XR performance experiments (issue #15)

Owner-authorized runtime Phases 1 and 2 (runtime-local capture/export); hardware acceptance pending. The project owner is the only person who can test a physical Meta Quest; agents must not claim headset verification. R-01/R-02/R-12/R-13, F-06/F-07/F-10 and [VR performance standard](../architecture/development.md#vr-performance) and [performance budgets and acceptance gates](../architecture/performance.md). Runtime owns XR layer creation and per-session measurements. Surface owns terrain rendering and the controlled terrain-on/off comparison; no renderer, camera calibration, input or simulation changes here.

## Test procedure

Append to the normal generated release launcher URL (or raw development index):

- `?xrPerf=1`: default render settings, desktop and XR measurements, local JSON export.
- `?xrPerf=1&xrScale=0.8`: request 80% linear framebuffer scale.
- `?xrPerf=1&xrScale=0.7`: request 70% linear framebuffer scale.
- `?xrPerf=1&xrScale=0.8&xrFoveation=1`: also request strongest fixed foveation if supported.

On Windows, `init_server.bat` and `init_server_debug.bat` offer these four presets as options 1–4 in the order shown above. The debug wrapper adds `debug=1`. Direct Python server invocation accepts `--xr-preset 1` through `--xr-preset 4`; omitting it preserves the original URL behavior. Run `python tests/serve-release.test.py` to check the preset URL mapping.

Scale accepts 0.5–1, foveation 0–1. Missing, malformed or duplicate values preserve defaults; no forced refresh change. The launcher forwards only these options and the existing debug flag, preserving its verified release pin. Settings are page-local, not persisted. xrPerf=1 explicitly opts into diagnostics and local report export without requiring the debug HUD; optional &debug=1 remains the existing sandbox default.

Enter immersive VR, allow terrain to load, and compare the same location, direction/head motion, time of day, browser, headset and debug setting for at least 30 seconds per configuration. Repeat walking and teleporting. Inspect remote browser console for [Deadworld XR performance]: session-start framebuffer dimensions, reported refresh, foveation support/value, callback FPS, interval/CPU/GPU mean/p95/max, and long intervals. Repeat on the actual headset when the owner can test; distinguish native Quest Browser from PC VR/Virtual Desktop. Scale/foveation are requests; actual browser behavior may differ.

## Measurement semantics

Bounded windows report approximately every two seconds or 240 rendered callbacks. Callback timestamps measure application delivery, not compositor-presented FPS. Long intervals exceed 1.5 times reported refresh budget, not an exact dropped-frame count. CPU milliseconds measure synchronous callback work. Optional WebGL1 EXT_disjoint_timer_query samples GPU command time asynchronously; one outstanding query, no waits, disjoint samples discarded. GPU samples may be sparse or lag one window; absent support gives null metrics. Visibility loss, unrendered frames and session end reset samples/delete pending queries. No new animation loop, production HUD or persistent state. No instrumentation without xrPerf=1. The same monitor is used by the mutually exclusive desktop and XR frame loops; it is not a second animation loop.

## Verification

Run `node --experimental-default-type=module tests/xr-performance.test.mjs` and existing launcher checks. Browser smoke: default/explicit/invalid parameters, repeated XR entry/exit, tracking loss/recenter, unchanged desktop and input behavior. Compare terrain on/off when Surface supplies controlled toggle. No hardware improvement claimed before measurement. Coordination: [#15](https://github.com/5083-Studios/project-deadworld/issues/15).

## Phase 2: collecting and exporting test evidence

After pulling main, rebuild with the existing batch file. All four presets enable collection. For desktop rotation use `init_server_debug.bat` and keep the same Debug setting for all comparisons; mouse camera controls require Debug. Start the game before measuring. The desktop monitor starts only after successful startup, pauses at XR entry, and resumes after exit. On XR exit, the runtime automatically attempts a local JSON download named `deadworld-performance-<UTC timestamp>.json`. The file contains the page's recent desktop and XR records, labelled separately. Find it in the browser's Downloads list or device Downloads folder. No network upload, storage backend, or telemetry service is used.

If the automatic download is blocked (browser policy varies), remain on the activated game page rather than refreshing. On PC open Developer Tools (F12), Console, and execute:

```js
(await import(new URL('src/main.js', location.href).href)).runtime.exportPerformance()
```

Use the same command after a desktop-only test. If downloads are blocked, inspect or copy the JSON from the console instead:

```js
JSON.stringify((await import(new URL('src/main.js', location.href).href)).runtime.performanceSnapshot())
```

These are owner/developer diagnostics of the existing runtime module, not a domain instrumentation API. They only exist on an opted-in, successfully initialized game page, and flush any partial window before exporting. A return of true indicates the download was requested, not that the browser saved it. Browser/standalone Quest download behavior is not yet verified; a visible export control belongs to UI and requires coordination. Closing or reloading the page loses the in-memory report. Export before refreshing, and do not assume that PC browser downloads are on the physical headset.

### Owner test matrix

1. On desktop, load preset 1, start in Debug, wait for terrain to settle, keep the geographic position fixed and rotate the camera steadily for at least 30 seconds. Export immediately.
2. On PC VR, test presets 1 and 3, then 4 if useful. Keep location, time, Debug, headset refresh, Virtual Desktop and browser settings constant. After terrain settles, remain still briefly, then rotate your head for at least 30 seconds without moving geographically. Exit VR and retain the downloaded report. Repeat in a fresh page per preset.
3. Where possible repeat in native Quest Browser (no Virtual Desktop). Record headset model, GPU/PC if used, browser, connection mode, refresh/resolution settings, game location, time and subjective stutter. Send the JSON files with the corresponding scenario notes. Test #14 calibration separately.

### Report schema and limits

Schema version 1; top-level release ID (null for raw development), renderer, browser user agent, requested scale/foveation, export timestamp, count of omitted oldest records, and up to 300 ordered window/lifecycle records. No session pin, URLs, save data or headset poses. Each window has monotonic start/end times in ms, rendered frame count, application callback FPS, interval/CPU/GPU mean/p95/max and sample counts, raw rounded interval samples (at most 240 per window), known XR refresh/long intervals, and actual framebuffer size at reporting time where available. Desktop refresh and long-interval threshold are unavailable rather than inferred from FPS. XR layer dimensions and foveation are the values read when the layer is created. Keep dimensions/settings constant within a measurement.

Runtime coordinator stages are **synchronous CPU** milliseconds per rendered frame: `prepareMs` (callback start through pre-render preparation, including tracking, movement and clock calls in XR), `sceneMs` (renderer call, summed over eyes), `debugMs` (instrument update plus XR HUD draws, if present). These are broad coordinator phases, not individual domain timings; framebuffer setup, per-eye transforms and profiler overhead can remain in the unassigned portion of total CPU time. GPU timer measurements are asynchronous whole-callback command timings, not per-stage GPU costs; unsupported/disjoint samples are null or omitted from summaries. Window report aggregation/console overhead is not included in the reported synchronous CPU duration, but can affect subsequent callback intervals.

Flush partial windows at export, visibility discontinuity and mode exit; reset pending queries and cadence at visibility loss/unrendered callbacks. XR session-end records count callbacks that did not render; this is not a compositor dropped-frame counter. The oldest records are evicted at the bound (about 10 minutes at 2-second windows, less when windows are shorter or there are lifecycle events). Use short separate test runs. Report creation and download occur outside the frame callback. No renderer internals, gameplay, camera calibration, default resolution, tracking or scheduling order were changed.

### Phase 2 boundaries

The runtime-local extension does not establish a new cross-domain contract. Domain instrumentation, UI presentation, shared renderer/planetary isolation and targeted frame-loop or camera optimizations need evidence and/or the shared profiling ADR review requested by the architect in #15. Existing Phase 1 and Phase 2 regression checks are in `tests/xr-performance.test.mjs`; hardware verification remains owner-only.


## ADR-008 experimental geometry integration (branch only)

Task: provide depth-capable frame coordination for Surface integration, per scoped architecture clearance in #15. Opt in on the raw development/activated game URL using `xrPerf=1&geometry=1`; launcher forwarding was added in the subsequent integrated benchmark task below. Default path unchanged. Desktop requests a depth buffer; XR requests depth in the layer and renderState depthNear=.05 m, depthFar=40000 m. This is a provisional candidate range for Surface/Input review, not a validated precision policy. XR uses actual view projection matrices, including asymmetry. Desktop uses a matching finite perspective. Runtime binds framebuffer and clears depth to 1 with depthMask(true), LESS and viewport-scoped scissor, restoring prior scissor. XR HUD remains depth-disabled.

Renderer compatibility: the existing callable renderer continues to receive its legacy arguments. In candidate mode Runtime additionally supplies `geometryFrame` (one shared object per callback: lat/lon degrees, date, east/north metres at head-center, eyes array, depthBits) and `geometryEye` (member of eyes: transform, projection, viewport). Transform is calibrated camera-to-world orientation with horizontal translations relative to the geographic head anchor, absolute calibrated eye Y above anchor ground, in east/up/-north metres. Projection is the actual eye matrix; viewport is pixel x/y/width/height. Treat inputs as read-only for that synchronous callback. The optional callable property `render.prepareGeometryFrame(frame)` is invoked once before draws if depthBits>0; Surface must use this to resolve common terrain/soil/environment readiness and publish one coherent geometry or legacy decision for all eyes. If absent, or no usable depth, retain legacy renderer; no depth-dependent consumers on fallback. Surface owns readiness, draw implementation, state cleanup and resources. Runtime resets depth test/write state before XR HUD. At the original Runtime handoff the legacy renderer ignored the new inputs; Surface has since integrated the mesh pass (see below).

Depth bits are inspected per candidate callback, XR session report includes requested depth and observed attachment bits at layer creation (actual support still requires browser testing). Candidate diagnostics retain existing timing and export. No input/calibration algorithm changes. Native fixture command: node --experimental-default-type=module tests/geometry-runtime.test.mjs. 15 assertions executed using JS-isolate fixtures (not native Node), coordinator syntax parsed. No real browser/GLSL, Canvas, depth overlap, hardware or performance verification. Candidate depth range, precision, near-ground error, fallback and both-eye readiness still require domain integration and review; no main merge. Context manifest: AGENTS, registry/runtime, architecture index/requirements/foundations/development/performance/ADR-008, #15, relevant issue index, main/world, XR performance module/spec, renderer interface and mesh spec. Conservative retrieved context estimate under 60k tokens, not tokenizer measured.


### Integrated candidate benchmark (after Surface b2e775e and Planetary review)

The candidate mesh is now integrated on this experimental branch. Launcher forwards geometry alongside the existing explicit diagnostic allowlist; duplicates remain rejected by Runtime's geometryCandidate parser, and the release pin remains intact. Test both URLs with the same checkout/build, device and settings:
- A (legacy): `?debug=1&xrPerf=1`
- B (candidate): `?debug=1&xrPerf=1&geometry=1`

Use the normal generated launcher URL or a securely served development page. For generated releases rebuild after switching to this branch; use the same preset (1 for full resolution) and add geometry=1 to the launcher or activated page for B. Do not refresh before exporting a capture. Start a fresh page for each run, start in Debug, keep viewport and simulated time fixed (pause clock), and use the same location, camera motion, quality, configuration and readiness. Wait for the terrain/soil field to settle; B must log **Surface geometry: mesh**, not legacy. Record console transitions including fallback reason; the geometryCandidate report flag identifies the requested mode, not actual mesh readiness. Exclude startup, resize, visibility and fallback from steady-state comparisons, report them separately. If mode changes during a capture, repeat after stable readiness; do not label mixed measurements as mesh-only. Three matched 30-second runs per stationary rotation and locomotion per mode/device; cold load, teleport, repeated XR entry/exit and long-session gates remain separate. Also check flat/steep terrain, dawn/dusk, moon and night mountain silhouettes, both eyes, Canvas preview, and #14 calibration. Owner alone tests physical headsets. Export using existing runtime.exportPerformance() or automatic XR exit download.

Window JSON now includes bounded cpuSamplesMs and gpuSamplesMs (rounded to .001 ms, at most 240 each per window); empty GPU array means no valid samples, not zero cost. Summaries remain unchanged; console logs omit raw arrays. Derive pooled p50/p95/p99 from raw valid samples only, not window percentiles. GPU timer is sparse, asynchronous and may cross a window boundary; do not attribute samples around transitions to a specific renderer. No domain-level GPU allocation measurement or compositor metrics established by this change. Readiness metadata in JSON requires Surface coordination; console is the current source of readiness evidence.

Verification: 64 XR/desktop performance and launcher assertions passed using exact monitor/test bodies and URL/assert fixtures in JS isolate, coordinator syntax parsed. Native repository checkout blocked by DNS; headless Chromium initialization failed (EGL/ANGLE and timeout), including a minimal WebGL canvas probe, so no actual game/browser/GLSL/Canvas or hardware smoke result and no measured speedup. Main remains unchanged. Scope R-01/02/11–13, F-06/07/10, ADR-008 and performance.md. Context: AGENTS, registry/runtime, architecture/performance and accepted ADR context, #15, relevant open issue index, main entry, candidate mesh integration, world and WebGL integration excerpts, launcher/monitor/spec/tests; conservative retrieved text <60k tokens, not tokenizer measured.
