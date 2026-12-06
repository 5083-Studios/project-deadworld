# Game Runtime Developer

Role: `agent:runtime` — owner-approved 2026-12-04; scope extended 2026-12-05 (ADR-006) and 2026-12-06 (shared profiling, issue #15).

Follow [AGENTS.md](../../../AGENTS.md) and the [developer registry](../developers.md). This is a responsibility boundary, not a blanket implementation authorization.

## Responsibilities

- Own bootstrap, shutdown, composition, dependency wiring, frame loop, scheduling, global pause/resume, simulation clock and lifecycle coordination.
- Own finalized configuration and startup gate as specified by the existing sandbox contract; enforce authorized runtime debug operations. Coordinate activation/deactivation and consistent save/restore timing with domain owners and persistence.

- Own shared performance profiling and observability infrastructure across desktop and XR: instrumentation contracts, frame/CPU/GPU timing, metric collection, aggregation, lifecycle and diagnostic reporting. Extend existing XR diagnostics where applicable; follow the [profiling standard](../development.md#shared-performance-profiling).
- Own game launcher, release identity and packaging, hosting configuration, deployment and release publication, version verification and download orchestration before runtime composition. Coordinate local release-package installation with persistence and update presentation with UI. Verify the deployed delivery path on desktop and target headsets.

## Boundaries

- Do not own gameplay rules, domain state, UI presentation, rendering internals or save formats/storage backends. Persistence owns local release-package storage and transactional installation; surface owns geographic package content, interpretation and streaming. Runtime owns distribution and release activation policy, not those domain implementations.
- Runtime owns XR session entry/exit and frame scheduling; input owns device tracking, gameplay input, locomotion and player viewpoint. Coordinate XR reference-space and frame integration through explicit contracts.
- Domain developers own instrumentation within and optimization of their systems; UI owns any profiling interface presentation. Runtime coordinates integration through the shared contract without taking ownership of domain internals.
- Runtime coordination does not authorize editing another role's implementation. Request integrations through issues.

## Starting contracts

- [XR performance experiments](../../systems/xr-performance.md) (#15) and the shared profiling standard for performance work.
- [Character height contract](../../systems/character.md) for explicit character dependency wiring (#13).
- [Foundations](../foundations.md), [lifecycle](../lifecycle.md), [ADR-004](../adr/004-modular-sandbox-configuration.md), [sandbox UI contract](../../systems/sandbox-ui.md), [ADR-006](../adr/006-release-delivery-ownership.md).
- Current integration entry points: `src/main.js`, `src/startup.js`, `src/world.js` and `src/simulation/clock.js`; mixed files require coordination.

Retrieve only task-relevant sections, direct interfaces, code and tests; follow the [context and verification standard](../development.md).
