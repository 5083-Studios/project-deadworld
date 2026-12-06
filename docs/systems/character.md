# Character height contract

Status: initial height-only model implemented on draft [PR #12](https://github.com/5083-Studios/project-deadworld/pull/12), reviewed at commit `1cdb910f43250ac4dffeb78b28e1d94b09049435ccb2f81e765e9af533c89da8`. Not merged or integrated at review time (2026-12-05 local). Integration tracked in [issue #13](https://github.com/5083-Studios/project-deadworld/issues/13).

References: [requirements](../architecture/requirements.md) R-02, R-11–R-13; [foundations](../architecture/foundations.md) F-01–F-03, F-06–F-08; [lifecycle](../architecture/lifecycle.md).

## Purpose and ownership

Provide a single authoritative anatomical height for initial character and eye-level integration. [Character](../architecture/agents/character.md) owns intrinsic attributes and validation; [Input](../architecture/agents/input.md) owns eye-level mapping, camera and tracking; [Runtime](../architecture/agents/runtime.md) owns creation and explicit dependency wiring. This is not a character-creation UI, avatar model, collision-shape specification, physiology system or save format.

## Reviewed public contract (PR #12)

| Operation / field | Contract |
|---|---|
| `createCharacter({heightMeters = 1.75} = {})` | Factory exported by `src/simulation/character.js`; creates a distinct immutable object containing `heightMeters`. |
| `heightMeters` | Numeric metres, standing anatomical height from sole to crown; finite and strictly positive. Not standing eye height or tracked headset height. |
| Default | 1.75 m when omitted or undefined; provisional developer-selected pilot value, not an approved universal character height or anthropometric rule. |
| Failure | Invalid field values (zero, negatives, non-finite numbers, strings, null) throw `RangeError`; no valid instance is created. The pilot does not define malformed outer argument handling beyond JavaScript semantics. |

The object is frozen; consumers MUST NOT mutate or duplicate authoritative height. No height mutation operation, update cadence, event, identity schema, persistence or deferred simulation is introduced. The model has no browser/XR dependencies. No new shared mechanism or significant refactor is required.

## Integration review

The following requirements apply to the scoped integration, which is **not yet implemented or verified**:

- Runtime MUST create the character via the factory and pass its read-only height dependency explicitly to the player-control consumer at composition/startup, consistent with the existing preview and startup gate. Do not instantiate a separate character per camera, renderer, eye or frame. Invalid initialization MUST fail safely without opening the gameplay gate or silently replacing invalid supplied values with defaults.
- Input MUST distinguish anatomical height, derived standing eye level (metres), and tracked head/eye poses in the XR reference space. Character height is an input to calibration, not a replacement for live tracking. Input owns the exact mapping and calibration policy; no formula, eye-to-crown distance, automatic scaling of tracked poses, or change in gameplay defaults is selected here.
- In the reviewed main version, `src/world.js` uses 1.65 m for desktop eye level (both transform and render height), zero floor offset with `local-floor`, and 1.65 m fallback offset with `local`. These are legacy camera values, not character height. Preserve real vertical tracking and crouching, room-scale motion, per-eye pose differences and consistent floor/reference-space handling. Apply an intended calibration offset at most once; do not add a full standing height to an already floor-relative tracked pose. Desktop transform and rendering height must agree.
- Coordinate changes in mixed `src/world.js` and `src/main.js` through #13 and [issue #10](https://github.com/5083-Studios/project-deadworld/issues/10) / [PR #11](https://github.com/5083-Studios/project-deadworld/pull/11). Keep arm-swing displacement sampling in its existing tracking-space contract; avoid unrelated locomotion changes. No dependency on PR #11's unmerged implementation is mandated.
- Input and Runtime MUST agree on the narrow interface and calibration semantics before wiring; seek owner approval for significant shared-contract or gameplay-policy changes under F-08. This document records the existing pilot and integration constraints, not merge approval or authorization for additional features.

## Acceptance and remaining work

- Character: `tests/character.test.mjs` covers the default, supplied value, independent frozen instances and invalid field values. PR #12 reports 13 assertions passed in a JS isolate; native Node execution was not reported. Architect reviewed the diff, not an independent test run.
- Runtime/Input: verify one explicit authoritative instance, invalid initialization, unchanged startup/debug gating, desktop camera/render height consistency and both XR reference-space paths. Exercise standing/crouching, recentering, tracking loss/recovery, session re-entry, stereo consistency and coexistence with the #10 locomotion pilot where integrated.
- Record native test results, browser smoke and Quest hardware verification (or explicit limitations) before claiming integrated acceptance. No live game, HTTP or Quest verification has occurred in this architecture review.

Retrieve this contract, the affected role specification, applicable foundations and only the relevant composition/input code and tests. Extend this document as actual character features are introduced.
