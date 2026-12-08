# Player input: eye calibration and forward-swing pilot

Status: implemented on main; [#10](https://github.com/5083-Studios/project-deadworld/issues/10), [#14](https://github.com/5083-Studios/project-deadworld/issues/14). [Input](../architecture/agents/input.md) owns these policies; Runtime coordinates frames and startup; Character supplies [anatomical height](character.md) read-only; Surface owns geographic/rendered ground data. F-01/F-02/F-06/F-07/F-09/F-10.

## Eye level

`src/input/eye-height.js`: nominal standing eye height is heightMeters × 33/35 (provisional), or 1.65 m before startup. Desktop transform and renderer height agree. XR samples the first reliable non-emulated viewer pose assuming upright stance, then applies the common vertical offset (nominal minus raw head Y) to both eyes in the active reference space, retaining physical displacement and stereo. Runtime integration clamps the common offset so the lowest head/eye stays at least 0.02 m above its reference ground. This is not terrain collision or a world-scale change. Reset calibration on reference/session resets and supported explicit recalibration; see #14 and the README for the two-neutral-thumbstick hold/release gesture. The reported excessive camera height is unconfirmed.

## Forward swing

`src/input/forward-swing.js` exposes `createForwardSwing().sample(frame, space, viewerPose, time, enabled)` returning `{active,distance}` (metres), and `reset()`. Neutral touched, unpressed xr-standard thumbstick activates one or both hands. Measure absolute horizontal head-relative grip displacement projected onto head-forward; select the stronger stride-weighted command, never sum both hands. Reject noise below 0.04 m/s, horizontal tracking jumps above 5 m/s and gaps over 100 ms. Runtime samples once per XR frame before per-eye draws, converts distance to m/s for existing movement, and active swing excludes legacy stick motion. Menu/recenter, release, tracking loss, disconnect and lifecycle resets cancel residual motion. No world rescaling, collision, camera bob or character-state mutation.

### Accepted first-version calibration

Owner accepted the sixth diagnostic iteration (#10; prototype PR #19, commit `24298fa`). Lengths are tracking metres, times seconds and speeds m/s unless noted.

- Track one-way fore/aft stroke travel (capped at 0.90 m), retaining the preceding completed stroke through reversal. Gain is `min(10, 2 + expm1(8 * stroke) / expm1(3.2))`; target is the strongest hand's accepted travel per second times its gain, capped at 10 m/s (36 km/h). This is an input prototype ceiling, not an anatomical capability or stamina rule.
- Integrate a time-based velocity filter with time constant 0.20–0.28 s, interpolated by normalized gain. Zero-input momentum fades linearly over `min(1.20, 0.28 + 0.30 * (stroke / 0.40)^2)` seconds unless confirmed braking shortens it.
- When all eligible continuously tracked hands are quiet (3D head-relative speed ≤0.12 m/s) for 140 ms, shorten the remaining fade to at most 160 ms. If at least one is also quiet in the approximate waist region (≥0.65 m below head, within ±0.20 m fore/aft and ±0.45 m laterally) for 50 ms and all are quiet for 50 ms, shorten it to at most 40 ms. Confirmed stops clear stroke history. No waist brake while either contributing hand is moving; missing vertical tracking disables quiet recognition. This is a heuristic, not anatomical waist tracking.
- The temporary trace recorder and automatic locomotion downloads stay on the historical diagnostic branch. Focused regression tests remain; optional synchronous test observation is not used by runtime. Existing runtime performance reporting is unaffected.

Owner physically accepted the last diagnostic revision; supplied recording contained 2,710 callbacks, 37.389 seconds of active swing, 152.600 m applied travel and 9.237 m/s peak output; tuned and applied travel agreed within floating-point error. No confirmed waist/quiet braking frames occurred in this recording, so it does not independently verify that heuristic. Retest integrated main for device comfort and lifecycle behavior.

The exact tuning is pilot behavior, not a permanent shared invariant. Later strafing, reverse movement, contradictory input policy, sensitivity, gait/head bob and grounded locomotion in [#20](https://github.com/5083-Studios/project-deadworld/issues/20) are backlog only; each needs separate scope/approval. Verify tracking loss, reset, stereo, manual calibration and coexistence with stick input on Quest; #10/#14 report evidence and unresolved limitations. Integrated-main browser/headset validation remains outstanding; see the integration PR for automated verification.


### Sandbox input calibration (owner-approved, 2026-12-07; #28)

Input owns the four option definitions and movement effects in `src/input/forward-swing.js`; module authors may register their own definitions in the existing sandbox registry without requesting separate UI permission (owner clarification). Default 100% / 10 m/s preserves the accepted pilot. `createForwardSwing(configuration)` accepts a fixed snapshot or read-only configuration reader; world passes the existing `gate.getConfiguration` reader. Replacement immutable snapshots take effect on the next sample, without clearing tracking/stroke history. Missing fields use defaults for standalone/legacy test consumers; finalized game configuration is validated by the full sandbox schema. Invalid provided values throw RangeError.

| ID | Range / step | Default | Effect |
|---|---|---|---|
| input.run_response | 80–120%, 5% | 100% | Multiply measured stroke amplitude in the gain curve by response/100. |
| input.sprint_speed | 7–12 m/s, 0.5 m/s | 10 m/s | Bound target, internal speed and integrated output immediately. |
| input.smoothness | 85–140%, 5% | 100% | Scale filter time constants and unconfirmed fade duration; retain existing momentum when edited. |
| input.stop_response | 75–125%, 5% | 100% | Divide quiet/waist confirmation and braking times by response/100; confirmed stop still overrides smoothness. |

These are provisional input calibration limits, not character capability or height rules. At 140% smoothing the maximum unconfirmed fade is 1.68 s; confirmed-stop braking remains separate. Owner approved live debug edits specifically for these four fields under ADR-004. Runtime owns authorization and finalized snapshot replacement; UI owns in-game editing. At this revision there is no such write operation or editor; #28 tracks both. No production live mutation or save contract introduced.

Verification: existing and added forward-swing regressions passed in a JS isolate against fetched source (including live gain/cap/fade/quiet-braking changes, invalid values, tracking continuity and reset). Native Node, full HTTP browser and Quest tests not run. Scope: input detector, input registry entry, input detector construction, focused regression and this specification; ADR-004, F-01/F-03/F-06, R-02/R-03/R-12. Context: contributor guide, registry/input role, architecture and sandbox/startup/player-input contracts, #28, main, startup gate, detector and relevant world call sites, registry and tests; no unrelated refactoring.


## Controller-pointing experiment, second iteration (#29; test branch only)

Owner rejected the first displacement-vector experiment after headset testing. This iteration rebuilds from the main scalar gait instead. Use the WebXR `targetRaySpace` negative Z pointing direction, not the grip orientation or the direction of a stroke (see https://www.w3.org/TR/webxr/#dom-xrinputsource-targetrayspace). Project onto the horizontal tracking plane and average the normalized azimuth vectors of eligible tracked controllers equally. A single touched controller suffices; two nearly opposing rays (mean vector length below 0.25) suppress travel. Near-vertical rays (horizontal projection below 0.35) retain their own last reliable azimuth while tracking is valid; no initial heading is invented. Smooth azimuth by shortest-angle exponential interpolation (0.18 s), update while arms move, retain it during stationary fade. Head yaw remains only for waist detection. Tracking/session discontinuities clear steering; loss of a contributor cancels residual pace as before.

The accepted scalar stroke tracking, strongest-hand selection, gain, cap, smoothness, fade, quiet/waist braking and slider ranges are unchanged: replace only the forward axis used for stroke projection with the smoothed pointing azimuth. The sample additionally returns `heading` (radians relative to tracking -Z, positive toward +X, null when unavailable); the existing movement call uses `xrYaw+heading` for swing, and headset heading for stick. No vector pace averaging or return-stroke polarity heuristic. One extra target-ray pose per eligible hand per frame, bounded per-hand state; no new shared service. The numerical steering thresholds are provisional and need Quest validation.

Scope: input detector, existing movement call site, regression checks and this spec; no main, UI, scheduling or other domain changes. R-02/R-03/R-12, F-01/F-06/F-09/F-10. Context: contributor guide, registry/input role, architecture and player-input contracts, #29, main entry/detector/movement call and tests. Synthetic tests and world syntax verified in JS isolate; no HTTP browser or Quest verification or matched frame-budget measurements. First experimental revision retained in history only.


### Third directional iteration: shorter lateral strokes, steadier heading and trace

Owner confirmed second iteration is promising; reports difficulty sprinting sideways and side-to-side path oscillation during wide running strokes. Experiment uses `1 + 0.5 sin²(heading - gaitForward)` to scale accepted stroke amplitude and projected travel for the existing pace mapping (1× forward, 1.25× diagonal, 1.5× lateral). Raw noise, tracking jump, quiet speed and waist tests are unscaled; cap remains unchanged. With no torso sensor, gaitForward is the head azimuth at gait activation, frozen until discontinuity or confirmed full stop; this is a proxy, not true body heading. Start a gait while looking body-forward for correct compensation; looking around after starting does not change its reference.

Steering ignores transient yaw excursions via speed-dependent deadband (4–9 degrees), same-side persistence (100–240 ms) and smoothing (180–300 ms), blended by current scalar pace up to 6 m/s. Deliberate persistent turns follow the pointing ray; confirmed full stop clears steering for the next gait. Short alternating wrist deviations are rejected; sustained one-sided deviations may still steer. No new options or cap changes; thresholds provisional.

Reuses the prior input-only trace from #19 on the diagnostic branch, now schema 2: `xrPerf=1` and Debug enable up to 9000 movement callbacks per session with automatic export on XR end and manual `runtime.exportLocomotionDiagnostics()`. Contains relative hand positions/deltas, raw target rays, heading, compensation, dwell, stride/gain, config, speed/braking and applied tracking-space displacement; no absolute world coordinates, upload or persistence. Existing shared profiler remains unchanged. Trace frame objects only allocated when enabled, no additional pose queries. Synthetic regression and syntax checks; Quest behavior, browser downloads and performance budget remain unverified. No production merge pending owner acceptance.
