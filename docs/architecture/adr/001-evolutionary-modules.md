# ADR-001: Evolutionary modular runtime

Status: Accepted — 2026-12-04 (project owner)

## Context and problem
Deadworld will grow through bounded tasks, with changing priorities, browser VR constraints and a 100k context limit (R-01–R-03, R-10–R-13). Existing native modules already prescribe ownership and acyclic imports, but coordination is concentrated in world.js.

## Alternatives
- Continue adding features to the current coordinator: lowest immediate effort, increasing coupling and task context.
- Adopt a full ECS/plugin architecture or replace the engine now: possible scalability benefits, but speculative complexity, migration risk and unmeasured performance.
- Evolve a modular monolith with explicit contracts and platform adapters: preserves work and enables incremental extraction.

## Decision and rationale
Choose the third option. Local state owners, narrow public operations, explicit composition, shared gameplay authority for VR/debug, and read-only presentation. Keep future networking as a boundary, not a subsystem. Introduce new patterns only with measured or concrete requirements. This best preserves existing implementation and constrains task knowledge without imposing engine lock-in.

## Consequences and risks
Requires contract discipline and focused integration tests. Some operations need explicit cross-owner coordination. Too-fine modules can increase context, so keep cohesion and avoid speculative interfaces. No code refactor is authorized. Validate dependency graph, task token manifests and behavior on target headsets before claiming success.

Related: [foundations](../foundations.md), [development](../development.md), [rollout](../rollout.md).
