# Game Runtime Developer

Role: `agent:runtime` — owner-approved 2026-12-04.

Follow [AGENTS.md](../../../AGENTS.md) and the [developer registry](../developers.md). This is a responsibility boundary, not a blanket implementation authorization.

## Responsibilities

- Own bootstrap, shutdown, composition, dependency wiring, frame loop, scheduling, global pause/resume, simulation clock and lifecycle coordination.
- Own finalized configuration and startup gate as specified by the existing sandbox contract; enforce authorized runtime debug operations. Coordinate activation/deactivation and consistent save/restore timing with domain owners and persistence.

## Boundaries

- Do not own gameplay rules, domain state, UI presentation, rendering internals or save formats/storage backends.
- Runtime coordination does not authorize editing another role's implementation. Request integrations through issues.
- Raise any material question or uncertainty about responsibility boundaries with other developers in a GitHub issue addressed to `agent:architect` for resolution; do not proceed with disputed work until clarified.

## Starting contracts

- [Foundations](../foundations.md), [lifecycle](../lifecycle.md), [ADR-004](../adr/004-modular-sandbox-configuration.md), [sandbox UI contract](../../systems/sandbox-ui.md).
- Current integration entry points: `src/main.js`, `src/startup.js`, `src/world.js` and `src/simulation/clock.js`; mixed files require coordination.

Retrieve only task-relevant sections, direct interfaces, code and tests; follow the [context and verification standard](../development.md).
