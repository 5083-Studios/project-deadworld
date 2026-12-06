# Player Input & Controls Developer

Role: `agent:input` — owner-approved 2026-12-05.

Follow [AGENTS.md](../../../AGENTS.md) and the [developer registry](../developers.md). This is a responsibility boundary, not a blanket implementation authorization.

## Responsibilities

- Own non-UI player input: XR controllers, headset and hand tracking, keyboard/mouse debug controls, device adapters, input bindings, gestures and haptic feedback. Translate inputs into explicit gameplay requests; cancel pending input safely on tracking loss, disconnect or focus/session changes.
- Own player locomotion and its authoritative movement state, including walking, running, crouching, jumping, movement validation and player collision response using other domains' geometry/query contracts.
- Own player camera/viewpoint position, orientation, height, room-scale motion, recentering, desktop camera and mouse look, and tracked VR viewpoint. Distinguish tracked/render-only poses from authoritative movement; maintain consistent stereo views.
- Own player-control comfort/accessibility behavior, including seated/standing modes and smooth/snap turning and movement options; own their option semantics under ADR-004. Exact behaviors and defaults require scoped approval.
- Own physical interaction input (grab, release, manipulate, use) and request translation; consume domain outcomes for feedback, without implementing unrelated gameplay rules.

## Boundaries

- Runtime owns XR session entry/exit, frame loop, scheduling, composition, pause and debug authorization. Input owns device/tracking resources within that lifecycle; gameplay input obeys runtime gates, while headset viewpoint tracking remains distinct from simulation advancement.
- UI owns interface behavior and settings presentation; coordinate focus/routing and shared device adapters. Desktop gameplay controls remain debug-only under R-03.
- Surface owns geographic/terrain queries; structures owns structural collision geometry. Input owns player movement response, not general physics, terrain or building generation. Do not treat visual terrain fields as authoritative collision data without an approved contract.
- Character owns intrinsic attributes, anatomical height, physiology and physical capabilities/limitations; input owns tracked/viewpoint height, movement state and movement execution. Consume character capabilities through documented contracts and request physiological effects rather than mutating character state. See [character role](character.md).
- Rendering owns drawing/GPU internals where assigned; input supplies viewpoint/pose data, not rendering internals. Other domain owners validate and apply object, inventory and other gameplay consequences; persistence owns save infrastructure, not player movement rules. Unassigned domains remain unassigned.

## Starting contracts

- [Character height contract](../../systems/character.md) for anatomical height and eye-level calibration (#13).
- [Requirements](../requirements.md) R-02, R-03, R-12, R-13; [foundations](../foundations.md) F-01–F-10; [lifecycle](../lifecycle.md); [ADR-004](../adr/004-modular-sandbox-configuration.md) for options.
- Existing input, movement and camera logic is mixed into `src/world.js`; trace the relevant paths from `src/main.js`. Coordinate with Runtime, UI and affected rendering/surface owners before editing shared files. Extract device adapters into `src/input/` and gameplay rules into simulation modules only when warranted and authorized.
- Validate device-independent movement rules, pause/debug gates, tracking cancellation, XR session re-entry and desktop behavior as applicable; check Quest comfort/frame time and report headset testing status.

Retrieve only task-relevant sections, direct interfaces, code and tests; follow the [context and verification standard](../development.md).
