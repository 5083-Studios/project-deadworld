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
