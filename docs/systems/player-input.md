# Player input: eye calibration and controller-directed arm swing

Status: implemented on main; [#10](https://github.com/5083-Studios/project-deadworld/issues/10), [#14](https://github.com/5083-Studios/project-deadworld/issues/14). [Input](../architecture/agents/input.md) owns these policies; Runtime coordinates frames and startup; Character supplies [anatomical height](character.md) read-only; Surface owns geographic/rendered ground data. F-01/F-02/F-06/F-07/F-09/F-10.

## Eye level

`src/input/eye-height.js`: nominal standing eye height is heightMeters × 33/35 (provisional), or 1.65 m before startup. Desktop transform and renderer height agree. XR samples the first reliable non-emulated viewer pose assuming upright stance, then applies the common vertical offset (nominal minus raw head Y) to both eyes in the active reference space, retaining physical displacement and stereo. Runtime integration clamps the common offset so the lowest head/eye stays at least 0.02 m above its reference ground. This is not terrain collision or a world-scale change. Reset calibration on reference/session resets and supported explicit recalibration; see #14 and the README for the two-neutral-thumbstick hold/release gesture. The reported excessive camera height is unconfirmed.

## Controller-directed arm swing

`src/input/forward-swing.js` exposes `createForwardSwing().sample(frame, space, viewerPose, time, enabled)` returning `{active,distance,heading}` (metres and tracking-space yaw radians, null if unavailable), and `reset()`. Neutral touched, unpressed xr-standard thumbstick activates one or both hands. Measure absolute horizontal head-relative grip displacement projected onto the established controller-pointing heading; select the stronger stride-weighted command, never sum both hands. Reject noise below 0.04 m/s, horizontal tracking jumps above 5 m/s and gaps over 100 ms. Runtime samples once per XR frame before per-eye draws, converts distance to m/s for existing movement, and active swing excludes legacy stick motion. Menu/recenter, release, tracking loss, disconnect and lifecycle resets cancel residual motion. No world rescaling, collision, camera bob or character-state mutation.

### Accepted first-version calibration

Owner accepted the sixth diagnostic iteration (#10; prototype PR #19, commit `24298fa`). Lengths are tracking metres, times seconds and speeds m/s unless noted.

- Track one-way fore/aft stroke travel (capped at 0.90 m), retaining the preceding completed stroke through reversal. Gain is `min(10, 2 + expm1(8 * stroke) / expm1(3.2))`; target is the strongest hand's accepted travel per second times its gain, capped at 10 m/s (36 km/h). This is an input prototype ceiling, not an anatomical capability or stamina rule.
- Integrate a time-based velocity filter with time constant 0.20–0.28 s, interpolated by normalized gain. Zero-input momentum fades linearly over `min(1.20, 0.28 + 0.30 * (stroke / 0.40)^2)` seconds unless confirmed braking shortens it.
- When all eligible continuously tracked hands are quiet (3D head-relative speed ≤0.12 m/s) for 140 ms, shorten the remaining fade to at most 160 ms. If at least one is also quiet in the approximate waist region (≥0.65 m below head, within ±0.20 m fore/aft and ±0.45 m laterally) for 50 ms and all are quiet for 50 ms, shorten it to at most 40 ms. Confirmed stops clear stroke history. No waist brake while either contributing hand is moving; missing vertical tracking disables quiet recognition. This is a heuristic, not anatomical waist tracking.
- The temporary trace recorder and automatic locomotion downloads remain in historical commits only; no recorder or export hooks in main. Focused regression tests remain; optional synchronous test observation is not used by runtime. Existing runtime performance reporting is unaffected.

Owner physically accepted the last diagnostic revision; supplied recording contained 2,710 callbacks, 37.389 seconds of active swing, 152.600 m applied travel and 9.237 m/s peak output; tuned and applied travel agreed within floating-point error. No confirmed waist/quiet braking frames occurred in this recording, so it does not independently verify that heuristic. Retest integrated main for device comfort and lifecycle behavior.

The exact tuning is pilot behavior, not a permanent shared invariant. Further gait, reverse movement, sensitivity, gait/head bob and grounded locomotion in [#20](https://github.com/5083-Studios/project-deadworld/issues/20) are backlog only; each needs separate scope/approval. Verify tracking loss, reset, stereo, manual calibration and coexistence with stick input on Quest; #10/#14 report evidence and unresolved limitations. Integrated-main browser/headset validation remains outstanding; see the integration PR for automated verification.


### Sandbox input calibration (owner-approved, 2026-12-07; #28)

Input owns the five option definitions and movement effects in `src/input/forward-swing.js`; module authors may register their own definitions in the existing sandbox registry without requesting separate UI permission (owner clarification). Defaults preserve the accepted pilot, including 150% sideways compensation. `createForwardSwing(configuration)` accepts a fixed snapshot or read-only configuration reader; world passes the existing `gate.getConfiguration` reader. Replacement immutable snapshots take effect on the next sample, without clearing tracking/stroke history. Missing fields use defaults for standalone/legacy test consumers; finalized game configuration is validated by the full sandbox schema. Invalid provided values throw RangeError.

| ID | Range / step | Default | Effect |
|---|---|---|---|
| input.run_response | 80–120%, 5% | 100% | Multiply measured stroke amplitude in the gain curve by response/100. |
| input.sprint_speed | 7–12 m/s, 0.5 m/s | 10 m/s | Bound target, internal speed and integrated output immediately. |
| input.smoothness | 85–140%, 5% | 100% | Scale filter time constants and unconfirmed fade duration; retain existing momentum when edited. |
| input.lateral_compensation | 100–200%, 5% | 150% | Maximum physical lateral stroke multiplier; forward 1×, diagonal interpolated. New accepted samples use the live value; prior stroke and momentum history retained. |
| input.stop_response | 75–125%, 5% | 100% | Divide quiet/waist confirmation and braking times by response/100; confirmed stop still overrides smoothness. |

These are provisional input calibration limits, not character capability or height rules. At 140% smoothing the maximum unconfirmed fade is 1.68 s; confirmed-stop braking remains separate. Owner approved live configuration reading for these input fields under ADR-004. Runtime owns authorization and finalized snapshot replacement; UI owns in-game editing. At this revision there is no such write operation or editor; #28 tracks both. No production live mutation or save contract introduced.

Verification: existing and added forward-swing regressions passed in a JS isolate against fetched source (including live gain/cap/fade/quiet-braking changes, invalid values, tracking continuity and reset). Native Node, full HTTP browser and Quest tests not run. Scope: input detector, input registry entry, input detector construction, focused regression and this specification; ADR-004, F-01/F-03/F-06, R-02/R-03/R-12. Context: contributor guide, registry/input role, architecture and sandbox/startup/player-input contracts, #28, main, startup gate, detector and relevant world call sites, registry and tests; no unrelated refactoring.


## Accepted directional steering (#29)

Owner physically accepted iteration 5 (`db99822`) as the initial version, and authorized integration into main with adjustable sideways compensation and removal of experimental telemetry. The prior scalar pace, caps, braking and four slider defaults remain. Use WebXR targetRaySpace -Z; exclude horizontal ray projection below 0.45, weight normalized fresh horizontal azimuths by squared projection, and cancel conflicting reliable rays if normalized resultant agreement <0.25. If all valid tracked rays are steep, retain the shared established heading; no initial heading invented. World uses XR alignment plus this yaw for swing travel, and headset heading for stick. No return-stroke vector voting.

Steering uses a speed-dependent 4–9° deadband, 100–240 ms turn dwell, and 180–300 ms smoothing up to 6 m/s. Wide sprint guard enters at 6 m/s and prior compensated stroke ≥0.60 m, exits below 5.3 m/s or reset. Two active tracked hands must both provide fresh votes on the same turn side within 12.5° of the weighted desired heading. Guarded candidate must persist 380 ms within 12° of starting candidate. One-hand gait has the longer dwell without bilateral requirement. Unsupported turns hold heading; deliberate full-speed turns can require more coordination. Head yaw is not used to steer.

Per-hand lateral compensation uses the physical horizontal stroke energy ratio lateral²/(lateral²+fore²) with 250 ms smoothing against initial head azimuth frozen at gait activation as a body-forward proxy. Multiplier is `1+(slider/100-1)*ratio`. Apply to accepted stroke and projected travel only; noise, jumps and rest detection remain physical, sprint cap remains enforced. Live reads use the existing immutable configuration reader and retain prior compensated stroke history; forward-only strokes are unaffected. Default 150% reproduces accepted calibration; 100–200% bounds are provisional input comfort limits, not physiology. Without torso tracking, start facing body-forward. Actual tracking loss/reset and confirmed stops retain existing cancellation behavior.

Regression fixtures retain optional synchronous observations for deterministic testing only. Removed experiment recorder, download/export API and trace lifecycle test, preserved shared Runtime performance diagnostics. Tests cover original gait, tracking and live calibration, lateral symmetry/default/min/max/invalid values, steep ray rejection and extreme sprint steering. No new browser/headset or measured frame overhead verification for cleaned integration. Scope: input-owned detector, movement call, tests and this contract; ADR-004, R-02/R-03/R-12, F-01/F-03/F-06/F-09/F-10.
