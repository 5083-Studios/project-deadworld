# Project Deadworld

Project Deadworld is a simulation-first VR zombie apocalypse survival game inspired by Project Zomboid. The vision is to survive on a persistent, real-scale Earth, explore real-world locations with procedurally generated interiors and contents, and interact physically with the environment using VR motion controls. The game is designed for single-player and offline play first, with small-group cooperative multiplayer and independent persistent servers envisioned later.

The current prototype is a browser-based Earth-scale simulation with desktop and WebXR controls, built with native JavaScript modules and served from static files. The [game vision and product requirements](docs/architecture/requirements.md#game-vision) describe the intended game, not features already implemented.

## Run locally

From the repository root, run `python -m http.server 8000` and open http://localhost:8000/. For headset testing, serve the repository root over HTTPS and open it in the Quest browser.

## Test the verified release launcher (issue #7)

On Windows, double-click `init_server.bat` from a clean committed checkout with Node.js, Git and Python installed. It builds a fresh sibling release directory (keeping previous builds), starts the local server on port 8000, and opens your default browser after the server binds successfully. The launcher opens a dedicated Python console; press Ctrl+C (either Ctrl key) or close that window to stop it without the Windows batch termination confirmation. Under ADR-009, ordinary gameplay remains at `/releases/latest/index.html`; historical links use `/releases/<releaseId>/index.html`. The batch launchers retain prior published v2 history in the new stage. Keep the stage named by `.deadworld-release-publication` beside the repository; older superseded sibling stages may be deleted manually after a successful subsequent publication. A duplicate server on port 8000 is rejected, not terminated.

Both Windows batch files first present four XR performance presets: 1 = full/default resolution (baseline), 2 = 80% resolution, 3 = 70% resolution, 4 = 80% resolution plus maximum supported fixed foveation. All four enable desktop/XR performance logging via `xrPerf=1`. The selected URL is printed and opened automatically. Exiting XR attempts to download a local performance JSON; desktop-only tests can export through the developer console. See [XR performance experiments](docs/systems/xr-performance.md#phase-2-collecting-and-exporting-test-evidence) for the exact export command and owner headset test procedure.

For Sandbox Debug mode On by default, double-click `init_server_debug.bat` instead. It uses the same menu and build/server workflow, adding `debug=1` to the chosen URL; Start remains explicit.

Alternatively, use Node 22, Git and Python 3 from a clean committed checkout:

```sh
node tools/build-release.mjs ../deadworld-release
python tools/serve-release.py ../deadworld-release --port 8000
```

Open http://127.0.0.1:8000/ in a normal desktop browser. The generated site's main URL checks the manifest, installs/verifies the current full-world prototype, displays download progress and opens the original Start/Options screen only after verified worker routing. Reload the **main URL**, not the pinned game URL, to check again. The original repository-root HTTP workflow above is deliberately unchanged for development. Use a fresh output directory for every build. The test origin binds to localhost; a headset needs a separately configured HTTPS origin serving the generated site. No production host or deployment is configured by this change.

See [release build and acceptance](tools/README-release.md#integrated-release-test) for second-release, failure and cache tests and production publication requirements.

## Project layout

| Location | Responsibility |
| --- | --- |
| `index.html`, `styles/` | Page structure and presentation |
| `src/main.js`, `src/startup.js` | Composition root and one-shot runtime startup gate |
| `src/world.js` | Simulation loop, movement, desktop input and XR sessions |
| `src/simulation/` | Sky coordinates and simulation clock |
| `src/rendering/` | WebGL renderer, Canvas fallback and shared asset URLs |
| `src/ui/` | Startup menu, sandbox schema and presets, desktop controls and coordinate entry |
| `assets/` | Ground textures and astronomical catalogs with their license |

The player-facing project name is defined once as `PROJECT_NAME` in `src/ui/branding.js`. The browser tab and both interface headings use this value.

## Startup integration (issue #1)

The runtime initializes a frozen scenario preview, with movement, debug mutations and VR entry unavailable until a successful `startGame(snapshot)`. The UI owns the Start Game / Options menu, validation, presets, and diagnostic visibility. The runtime owns the `debug.enabled` option (boolean, default false unless the page URL contains exactly one `debug=1` parameter), one-shot start, clock and command permissions. Open `http://localhost:8000/?debug=1` in development or append `?debug=1` to the generated release launcher’s main URL to initialize Sandbox Debug mode On. Missing, other or repeated debug values leave it Off. The option remains editable; resetting it restores the URL-dependent default, and loading a preset replaces the draft as usual. The initial menu exposes Start and Options; Start validates the selected configuration and opens the runtime gate.

The composition root passes the UI a direct `startGame` callback, read-only `runtime.isStarted()` / `runtime.isDebugEnabled()` / `runtime.getConfiguration()` queries, and `runtime.debugTeleport(lat, lon)` (boolean result; degrees). The finalized snapshot is a frozen plain object of namespaced scalar fields, e.g. `Object.freeze({'debug.enabled':false})`. The runtime validates its own option, rejects malformed snapshots, and calls the injected `validateFinalizedConfiguration(snapshot)` (strict boolean true on success) for the complete schema. The composition root injects the complete registered schema validator. Start returns `{ok:true}` or `{ok:false,reason}`; failure keeps the startup gate closed, and a second successful start is rejected. Existing clock-only debug pause remains distinct from startup pause. Desktop development input is debug-only; normal XR locomotion and VR entry remain available after start even with debug disabled. No live option editing or save restore is added.

Register new grouped options in `src/ui/sandbox-options.js` (commented examples included). Named presets use browser localStorage and portable JSON; they are not world saves. See [sandbox UI specification](docs/systems/sandbox-ui.md).

Regression: `node tests/runtime-startup.test.mjs`, `node tests/runtime-debug-url.test.mjs` and `node tests/sandbox-ui.test.mjs`. Browser and Quest acceptance remain pending.

## VR eye-height recalibration (issue #14)

While standing upright in active VR, click and hold both neutral thumbsticks for two seconds, then release both. Locomotion is suppressed during the gesture; a short pulse on each supported controller confirms the new eye-height calibration. This works without Debug mode and does not change geographic position or viewing direction. Tracking loss, session/reference reset, interrupted frame sampling or opening the debug keypad cancels the hold. In Debug mode, compare the `[Deadworld XR]` `player-request` calibration reset and subsequent pose diagnostics when investigating height. Regression: `node tests/recenter-gesture.test.mjs`.

## Contributing

Use relative ES module imports with explicit file extensions. Keep sky calculations shared between renderers. Group new assets by type and keep attribution with the files. When changing movement or time controls, check desktop and immersive input paths. For rendering changes, exercise both WebGL and the Canvas fallback.

## Architecture

The accepted [architecture baseline](docs/architecture/README.md) defines product requirements, evolutionary module organization, offline-first world data, simulation lifecycle, persistence, and bounded development tasks. See the [architectural decision records](docs/architecture/adr/README.md) and [incremental rollout](docs/architecture/rollout.md). The baseline describes the intended evolution of the prototype, not capabilities already implemented.

## Soil visual pilot

See [global soil atlas pilot](docs/systems/soil-global-pilot.md) for the offline full-world atlas, build instructions and verification limitations. [Soil visual pilot](docs/systems/soil-visual-pilot.md) documents the original ten city test coordinates and the material catalog. The global atlas replaces the city-only coverage when installed; both files are included on the review branch.
