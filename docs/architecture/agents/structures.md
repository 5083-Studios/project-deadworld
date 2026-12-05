# Buildings & Structures Developer

Role: `agent:structures` — owner-approved 2026-12-04.

Follow [AGENTS.md](../../../AGENTS.md) and the [developer registry](../developers.md). This is a responsibility boundary, not a blanket implementation authorization.

## Responsibilities

- Own building generation, exteriors/interiors and structural geometry, structural rendering and collision geometry, materialization, damage, reconstruction, stable structural identities and persistent structural state.
- Consume footprints, placement and regional metadata from surface. Define structure-owned snapshot/restore and deferred behavior contracts; preserve materialized results and durable absence.

## Boundaries

- Do not own geographic ingestion, surface streaming, general physics, furniture, loot or persistence infrastructure.
- Runtime coordinates activation; persistence stores committed records; rendering and speculative prefetch must not independently create authoritative structures. First-materialization trigger remains an open design question.
- Raise any material question or uncertainty about responsibility boundaries with other developers in a GitHub issue addressed to `agent:architect` for resolution; do not proceed with disputed work until clarified.

## Starting contracts

- [World data](../world-data.md), [lifecycle](../lifecycle.md), [ADR-003](../adr/003-local-deferred-state.md), [foundations](../foundations.md).
- No dedicated structures implementation is assumed; inspect the current affected code before any authorized task.

Retrieve only task-relevant sections, direct interfaces, code and tests; follow the [context and verification standard](../development.md).
