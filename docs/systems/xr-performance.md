# XR performance experiments (issue #15)

Owner-authorized runtime Phases 1 and 2 (runtime-local capture/export); hardware acceptance pending. The project owner is the only person who can test a physical Meta Quest; agents must not claim headset verification. R-01/R-02/R-12/R-13, F-06/F-07/F-10 and [VR performance standard](../architecture/development.md#vr-performance) and [performance budgets and acceptance gates](../architecture/performance.md). Runtime owns XR layer creation and per-session measurements. Surface owns terrain rendering; Runtime owns geometry frame coordination, not camera calibration, input or simulation rules.

## Test procedure

Append to the normal generated release launcher URL (or raw development index):

- `?xrPerf=1`: default render settings, desktop and XR measurements, local JSON export.
- `?xrPerf=1&xrScale=0.8`: request 80% linear framebuffer scale.
- `?xrPerf=1&xrScale=0.7`: request 70% linear framebuffer scale.
- `?xrPerf=1&xrScale=0.8&xrFoveation=1`: also request strongest fixed foveation if supported.

On Windows, `init_server.bat` and `init_server_debug.bat` offer these four presets as options 1–4 in the order shown above. The debug wrapper adds `debug=1`. Direct Python server invocation accepts `--xr-preset 1` through `--xr-preset 4`; omitting it preserves the original URL behavior. Run `python tests/serve-release.test.py` to check the preset URL mapping.

Scale accepts 0.5–1, foveation 0–1. Missing, malformed or duplicate values preserve defaults; no forced refresh change. The launcher forwards only these options and the existing debug flag, preserving its verified release pin. Settings are page-local, not persisted. In a verified ADR-009 game, the document base identifies the exact immutable release; the public location does not. Use document.baseURI for diagnostic imports. xrPerf=1 explicitly opts into diagnostics and local report export without requiring the debug HUD; optional &debug=1 remains the existing sandbox default.

Enter immersive VR, allow terrain to load, and compare the same location, direction/head motion, time of day, browser, headset and debug setting for at least 30 seconds per configuration. Repeat walking and teleporting. Inspect remote browser console for [Deadworld XR performance]: session-start framebuffer dimensions, reported refresh, foveation support/value, callback FPS, interval/CPU/GPU mean/p95/max, and long intervals. Repeat on the actual headset when the owner can test; distinguish native Quest Browser from PC VR/Virtual Desktop. Scale/foveation are requests; actual browser behavior may differ.

## Measurement semantics

Bounded windows report approximately every two seconds or 240 rendered callbacks. Callback timestamps measure application delivery, not compositor-presented FPS. Long intervals exceed 1.5 times reported refresh budget, not an exact dropped-frame count. CPU milliseconds measure synchronous callback work. Optional WebGL1 EXT_disjoint_timer_query samples GPU command time asynchronously; one outstanding query, no waits, disjoint samples discarded. GPU samples may be sparse or lag one window; absent support gives null metrics. Visibility loss, unrendered frames and session end reset samples/delete pending queries. No new animation loop, production HUD or persistent state. No instrumentation without xrPerf=1. The same monitor is used by the mutually exclusive desktop and XR frame loops; it is not a second animation loop.

## Verification

Run `node --experimental-default-type=module tests/xr-performance.test.mjs` and existing launcher checks. Browser smoke: default/explicit/invalid parameters, repeated XR entry/exit, tracking loss/recenter, unchanged desktop and input behavior. Compare terrain on/off when Surface supplies controlled toggle. No hardware improvement claimed before measurement. Coordination: [#15](https://github.com/5083-Studios/project-deadworld/issues/15).

## Phase 2: collecting and exporting test evidence

After pulling main, rebuild with the existing batch file. All four presets enable collection. For desktop rotation use `init_server_debug.bat` and keep the same Debug setting for all comparisons; mouse camera controls require Debug. Start the game before measuring. The desktop monitor starts only after successful startup, pauses at XR entry, and resumes after exit. On XR exit, the runtime automatically attempts a local JSON download named `deadworld-performance-<UTC timestamp>.json`. The file contains the page's recent desktop and XR records, labelled separately. Find it in the browser's Downloads list or device Downloads folder. No network upload, storage backend, or telemetry service is used.

If the automatic download is blocked (browser policy varies), remain on the activated game page rather than refreshing. On PC open Developer Tools (F12), Console, and execute:

```js
(await import(new URL('src/main.js', document.baseURI).href)).runtime.exportPerformance()
```

Use the same command after a desktop-only test. If downloads are blocked, inspect or copy the JSON from the console instead:

```js
JSON.stringify((await import(new URL('src/main.js', document.baseURI).href)).runtime.performanceSnapshot())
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


## ADR-008 default geometry integration (#15)

Owner confirmed that Surface's corrective revision 640b740 eliminated visible black peripheral bars during VR head rotation and explicitly directed default activation, removal of the expensive legacy renderer, and merge to main. This is explicit owner acceptance of merging before full quantitative hardware/workload validation; remaining verification is not waived as a long-term performance goal.

Every WebGL desktop and XR frame now supplies geometryFrame and geometryEye, independent of xrPerf or URL flags. The old geometry query parameter is ignored and no longer forwarded by the release launcher. WebGL requests depth by default, XR renderState requests depthNear=.05 m and depthFar=40000 m (provisional precision range); actual asymmetric XR projections retained. Runtime clears depth to 1 with depthMask(true), LESS, viewport-scoped scissor and restored scissor state. Canvas desktop preview remains supported.

Frame contract: geometryFrame shares lat/lon degrees, date, east/north metres at head-center, eyes array and depthBits; each geometryEye supplies camera-to-world transform with horizontal translation relative to head-center, calibrated eye Y above anchor ground, actual projection and pixel viewport. Runtime calls prepareGeometryFrame once before draws, including when depth unavailable. Surface supplies immutable mode/reason (mesh, preview, sky, unavailable) and handles readiness. No raymarch fallback is reachable through Runtime. Temporary bounded-cost preview/sky/unavailable remains for missing data or GPU resources; no valid opaque depth in preview. Surface completed removal of the dormant ray-march shader, resources and obsolete alternate draw path in `8edf5a2`; see [terrain geometry](terrain-mesh-integration.md). No calibration or gameplay changes.

Performance reports are retained for future gameplay profiling: opt in with xrPerf=1, or use the existing four batch presets. WebGL metadata terrainPipeline identifies the normal geometry pipeline; terrain-mode events record actual mode/reason and monotonic timeMs at transition, including desktop/XR changes. Windows include raw cpuSamplesMs, gpuSamplesMs and intervalSamplesMs (up to 240 each); empty GPU samples mean unavailable, not zero. Use raw samples for pooled percentiles, exclude transitions, do not interpret requested pipeline as proof of mesh readiness. Console summaries omit raw arrays. Exit VR for automatic download, or on the activated game page use F12 Console:

```js
(await import(new URL('src/main.js', document.baseURI).href)).runtime.exportPerformance()
```

If blocked, copy JSON.stringify((await import(new URL('src/main.js', document.baseURI).href)).runtime.performanceSnapshot()) before refreshing. Production play does not need xrPerf. Historical A/B evidence remains in #15 and Git history. Existing quality and performance tests remain useful regressions; native browser/Canvas, post-default headset test, depth/proxy, horizon and standalone hardware budgets still need evidence. Owner's corrected VR report is qualitative; no fresh measured speedup claimed.
