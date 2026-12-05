# Persistence & Storage Developer

Role: `agent:persistence` — owner-approved 2026-12-04; scope extended 2026-12-05 (ADR-006).

Follow [AGENTS.md](../../../AGENTS.md) and the [developer registry](../developers.md). This is a responsibility boundary, not a blanket implementation authorization.

## Responsibilities

- Own shared world-save coordination, portable save envelope and format, serialization/deserialization infrastructure, local durable storage adapters, autosave storage, import/export validation and recovery.
- Provide bounded storage/retrieval of committed active and inactive area records; preserve consistent checkpoints, durable identity and absence, and atomic commit of records with interval/materialization markers as required by lifecycle contracts.
- Handle storage failures, interrupted writes, quota limits, corrupt/incompatible saves and version/content-pack references. Preserve the previous valid checkpoint on failure. Keep portable saves independent of browser storage and preserve a boundary for future server storage.

- Own local release-package storage, integrity checks at the storage boundary, atomic installation and recovery, independently of player saves and presets. Coordinate the install contract with runtime; handle quota, eviction and interrupted writes without exposing a partial installation.

## Boundaries

- Domain owners define state schemas, identity semantics, snapshot/restore and deferred simulation rules. Persistence must not invent or mutate gameplay state, advance time, or implement domain catch-up calculations.
- Runtime owns safe save/restore timing, scheduling and activation coordination; UI owns presentation and existing sandbox presets. Runtime also owns release identity, hosting, download orchestration and release activation policy. Surface owns geographic content and pack interpretation. Coordinate storage interfaces with these owners.
- No storage technology, serialization encoding, database, migration framework or multiplayer server implementation is selected by this role assignment.

## Starting contracts

- [Lifecycle and persistence](../lifecycle.md), [ADR-003](../adr/003-local-deferred-state.md), [world data](../world-data.md), [ADR-004](../adr/004-modular-sandbox-configuration.md), [foundations](../foundations.md), [ADR-006](../adr/006-release-delivery-ownership.md).
- Shared persistence is not implemented in the inspected tree. Start with approved bounded tasks such as the proposed P-01 in [rollout](../rollout.md).

Retrieve only task-relevant sections, direct interfaces, code and tests; follow the [context and verification standard](../development.md).
