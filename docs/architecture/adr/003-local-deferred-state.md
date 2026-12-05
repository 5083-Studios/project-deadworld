# ADR-003: Local, deferred simulation and portable saves

Status: Accepted — 2026-12-04 (project owner)

## Context and problem
Materialized world contents persist, inactive regions catch up on return, and single-player time pauses on closure (R-05–R-10). Near-complete persistence must not require storing or simulating the whole planet. Future small multiplayer needs clear authority.

## Alternatives
- Continuous global simulation: avoids deferred approximation but untenable scope for standalone devices and conflicts with requirements.
- Discard/regenerate inactive contents: low storage but violates persistence.
- Persist materialized state and process bounded deferred intervals: matches requirements, with explicit approximation and consistency costs.

## Decision and rationale
Choose the third option. Separate immutable baseline and save-owned materialized state; use stable identities and durable absence; commit generation and deferred effects with markers consistently. Portable version-identified saves and in-process authority initially. Make migrations optional. Background survivor handling is a future specific model, not global simulation. Exact encoding, timestamps, storage and algorithms remain to be specified per scoped task.

## Consequences and risks
Cross-system effects require explicit historical contracts and order; catch-up can overload frames without bounded processing. Save/version/pack retention is needed; browser storage is not sole recovery. Validate no duplicate generation, no double aging, paused-time semantics, interrupted writes and import failures. Avoid prematurely introducing replication or universal event sourcing.

Related: [lifecycle](../lifecycle.md), [world data](../world-data.md), [foundations](../foundations.md).
