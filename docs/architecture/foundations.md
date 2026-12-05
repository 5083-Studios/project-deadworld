# Architectural foundations

Status: Accepted — 2026-12-04. Requirements: R-01–R-13. See [ADR-001](adr/001-evolutionary-modules.md).

## Approach

Evolve the existing native ES module application into a modular monolith: one local runtime initially, with explicit responsibilities and no distributed-system overhead. Keep the game independent of browser device APIs at gameplay boundaries, not by rewriting the prototype or abstracting every platform service. Prefer direct calls and small data contracts. No mandatory ECS, plugin framework, global event bus, dependency injection container, worker pool or physics engine is selected.

```mermaid
flowchart TD
    XR[XR input adapter] --> A[Gameplay operations / authority]
    KB[Desktop debug adapter] --> A
    C[Composition and scheduling] --> A
    C --> S[State-owning simulation modules]
    A --> S
    S --> P[Explicit read models]
    P --> R[Rendering and physical feedback]
    C --> W[World data and activation coordination]
    W --> S
    C --> D[Persistence coordination]
    D --> S
    W --> B[Local content access]
    D --> F[Local save storage adapter]
```

Arrows represent logical calls or consumption, not a required import graph. The composition root wires dependencies. Coordination does not confer ownership of domain state.

## Invariants

- F-01: Every mutable authoritative state field MUST have one accountable module. Mutation requests go through that owner's operations; readers receive immutable values, snapshots or documented read-only views. Shared references MUST NOT permit bypassing invariants.
- F-02: Gameplay rules MUST NOT depend on DOM, WebGL, XRSession, browser storage, or controller events. Adapters translate those inputs into domain operations and project results into presentation. Device tracking and render-only prediction are not authoritative world mutation.
- F-03: Imports MUST be acyclic; direct dependencies declared in module specifications. Consumers MUST NOT import another module's private internals. The composition root is the place to connect concrete dependencies. No global service locator.
- F-04: Use explicit calls for commands, queries and ordered effects. Events MAY notify independent consumers after committed changes; define emitter, payload, ordering, duplicate/failure behavior. No critical state transition may rely on undocumented event ordering.
- F-05: Cross-owner operations such as moving an item between locations MUST specify the coordinator, validation, atomic commit/rollback or other consistency mechanism. Never expose duplicate ownership or half-applied persistent changes.
- F-06: Separate render frame time, monotonic simulation progression and simulated calendar time. Specify units, coordinate frame, ranges and failure semantics at every relevant boundary.
- F-07: Rendering MUST NOT create authoritative objects or advance gameplay state. Per-eye rendering is a projection of a consistent runtime snapshot. Rendering, loaded-data and active-simulation boundaries can differ.
- F-08: A system MUST expose only the operations required by existing consumers. Introduce infrastructure when concrete use cases justify it. New shared mechanisms and significant contract changes require a proposed ADR and owner approval.
- F-09: Gameplay interaction validates authority and current state at execution, not merely at input capture. Physical grabs, releases, inventory placement and debug equivalents use the same state-owning rules. Tracking loss, device disconnect and invalid targets have explicit cancellation behavior when implemented.
- F-10: Resource lifetimes (listeners, GPU resources, sessions, jobs, loaded data) MUST have a responsible owner and cleanup path. No unbounded caches, queues or active entities.

## Incremental organization

Retain the current repository convention. Proposed future locations are illustrative, not directories to create immediately.

| Location | Responsibility |
|---|---|
| `src/main.js` | Existing browser entry; eventually explicit composition/bootstrap |
| `src/world.js` | Existing coordinator; reduce feature-specific logic only in approved bounded changes |
| `src/simulation/<system>/` | Cohesive game state, rules and public operations; a single file is fine for small modules |
| `src/rendering/` | Rendering and GPU resources, read-only consumption of game state |
| `src/ui/` | Browser UI, pause and debug presentation; no production unpaused 2D interface |
| `src/input/` (when needed) | Device-specific adapters and tracking lifecycle |
| `src/world-data/` (when needed) | Spatial lookup, baseline package reading, content generation/activation coordination |
| `src/persistence/` (when needed) | Save coordination, format and storage adapters |
| `assets/` | Small reusable content and attribution; large distributable packs outside normal Git history |
| `tests/` (when needed) | Focused unit, integration and contract tests |
| `docs/architecture/`, `docs/systems/` | Global constraints, ADRs, local system specs and interfaces |

Physical interactions may eventually require high-frequency pose/physics inputs, but domain consequences must be routed through the same authority as debug interactions. Desktop debug access may intentionally bypass *player* restrictions only through explicit privileged operations that maintain state invariants. Do not force an identical low-level input model for VR and mouse.

## Authority and future multiplayer

The initial authority is in-process and single-player. Domain operations SHOULD identify the acting entity when relevant and return explicit success/rejection. Device adapters are request producers, not owners. Preserve boundaries that later permit a server to own durable state and validate player requests. Do not implement transport, replication, prediction, rollback or a distributed event system now. A future ADR must choose server authority, simulation ownership, pause policy and reconnection semantics.

## Validation

A candidate module can be exercised with plain inputs outside the headset; its direct contracts are sufficient to understand normal use; dependency checks detect forbidden cycles/private imports; tests demonstrate rejected actions do not mutate state and completed cross-owner transitions conserve identity. The runtime must be profiled before asserting scalability. See [development](development.md).
