# Character height contract

Status: integrated on main via [PR #12](https://github.com/5083-Studios/project-deadworld/pull/12) at owner request; verification remains open in [#13](https://github.com/5083-Studios/project-deadworld/issues/13). References: [requirements](../architecture/requirements.md) R-02, R-11–R-13; [foundations](../architecture/foundations.md) F-01–F-03, F-06–F-08; [lifecycle](../architecture/lifecycle.md).

## Ownership and scope

Character owns intrinsic attributes and validation; Runtime creates one authoritative instance at successful startup; UI collects a separate draft; Input consumes height read-only and owns eye-height mapping, tracking and calibration. See [startup](game-startup.md), [sandbox UI](sandbox-ui.md) and [player input](player-input.md). This height-only model does not define an avatar, collision shape, physiology, identity or save schema.

## Public contract

`createCharacter({heightMeters = 1.75} = {})` in `src/simulation/character.js` returns a distinct frozen object containing `heightMeters`, the standing sole-to-crown anatomical height in metres. It MUST be a finite positive number; invalid supplied values throw RangeError. Omitted/undefined height defaults to 1.75 m, a provisional pilot value. No mutation operation, events, browser dependencies or implicit conversion. Outer argument handling follows JavaScript semantics.

Runtime MUST create the character through the factory on accepted Play, not separately per eye, renderer or frame. Invalid initialization MUST leave gameplay closed; do not silently replace invalid supplied height. Consumers MUST NOT mutate or duplicate the authoritative height. Before Start there is no player character.

Input's current provisional nominal eye height is anatomical height × 33/35 (1.65 m at 1.75 m); this is not an anatomical invariant. Use it only for eye-level derivation and calibration as described in [player input](player-input.md). Preserve real tracking, crouching, room-scale displacement, stereo and Earth-scale metres. Character height MUST NOT rescale the world or replace tracked poses. UI's provisional random suggestion (150–200 cm) is not a Character validity bound and remains subject to Character review.

## Verification

`tests/character.test.mjs` covers factory behavior; runtime startup and eye-height regressions cover integration. #13 reports isolated checks and an owner-directed merge before full testing. Native regression, HTTP/browser and Quest checks remain unverified in this review. Verify custom heights, failed/repeated starts, desktop eye level, standing/crouching, both XR reference spaces, recalibration, tracking/session resets and stereo. The perceived excessive-height report [#14](https://github.com/5083-Studios/project-deadworld/issues/14) remains unconfirmed; do not treat it as a diagnosed character defect.
