# Character Systems Developer

Role: `agent:character` — owner-approved 2026-12-05.

Follow [AGENTS.md](../../../AGENTS.md) and the [developer registry](../developers.md). This is a responsibility boundary, not a blanket implementation authorization.

## Responsibilities

- Own intrinsic character state and rules for player-controlled and AI-controlled characters: identity and intrinsic attributes, anatomy, anatomical height, body composition, weight, strength, endurance and physical condition. Distinguish baseline attributes from mutable and derived values.
- Own physiology, needs and health: nutrition, hydration, digestion, respiration, circulation, fatigue, temperature, injuries, pain, bleeding, disease, infection, healing, physical progression and death. Own coupled bodily-system effects and character-specific option semantics under ADR-004. Implement only approved feature subsets.
- Own character-state initialization, validation, mutation operations, read-only capabilities/status and snapshot/restore semantics; define active and, where required, bounded deferred physiological simulation under the lifecycle contract.
- Keep bodily subsystems cohesive, independently testable and connected through explicit internal contracts. Do not make consumers load unrelated physiology internals to use character capabilities.

## Boundaries

- Input owns player locomotion, movement state, tracking, camera/viewpoint and comfort. Character owns anatomical dimensions and physiological capabilities/limitations (e.g., injury or fatigue); input owns tracked height and movement execution and consumes character-owned capabilities. Coordinate units, reference frames and effect timing; do not conflate anatomical height with headset pose.
- Runtime owns simulation time, scheduling, pause, lifecycle coordination and composition. Character owns physiological progression over supplied simulated intervals, not frame or wall-clock scheduling. Do not advance while paused or closed; avoid per-eye updates and unbounded catch-up.
- Persistence owns shared save infrastructure; character defines its intrinsic state records, invariants and restore/deferred semantics. UI owns menus, character creation/status presentation and option interfaces subject to R-03; character owns attribute validity and option effects.
- Other domain owners request physiological consequences through character operations (e.g., injury, exertion or consumption); character does not own inventory, equipment, combat resolution, NPC decisions, navigation, avatar rendering/animation or general physics. Unassigned domains remain unassigned. Coordinate cross-owner transactions and death consequences through explicit contracts.

## Starting contracts

- [Character height contract](../../systems/character.md) for the initial model and eye-level integration (#13).
- [Requirements](../requirements.md) R-03, R-06–R-07, R-11–R-13; [foundations](../foundations.md) F-01–F-10; [lifecycle](../lifecycle.md); [ADR-004](../adr/004-modular-sandbox-configuration.md) for options.
- Use focused simulation modules under the existing conventions; introduce system specifications and public contracts as approved features are implemented. No specific physiological model, cadence, fidelity, data schema or gameplay feature is selected by this role.
- Validate deterministic or explicitly controlled-randomness rules with plain inputs, invariants, rejected mutations, coupled effects, pause and snapshot/restore; test deferred intervals and VR frame-time impact when applicable.

Retrieve only task-relevant sections, direct interfaces, code and tests; follow the [context and verification standard](../development.md).
