# Product and architectural requirements

Status: owner-confirmed direction, accepted 2026-12-04. The identifiers below are traceability labels, not new product decisions.

## Game vision

Project Deadworld is a simulation-first VR zombie apocalypse survival game inspired by Project Zomboid. The intended player experience is to survive in a persistent world built at the scale of the real Earth, exploring recognizable geography, entering buildings, manipulating objects with motion controls, and managing a physical inventory rather than relying on conventional on-screen gameplay menus.

Real-world geographic data establishes locations, streets and building placement; region-appropriate procedural content fills in details such as interiors and objects. The world retains the consequences of player actions, while natural decay and limited zombie activity can change previously visited locations. Prioritize coherent simulation and immersion over arcade abstractions, with simplifications evaluated feature by feature. Detailed simulation is limited to active areas; deferred simulation preserves continuity elsewhere without continuously simulating the planet.

Standalone VR is a primary target. Develop the game incrementally, neighborhood by neighborhood, with offline-capable single-player gameplay and player-owned portable saves first. Small-group cooperative play and independent persistent servers are future goals, not current implementation requirements.

This vision summarizes the approved direction; the requirements below and applicable architecture contracts govern specific behavior and constraints.

| ID | Requirement |
|---|---|
| R-01 | Browser-playable VR survival game, simulation-first, inspired by Project Zomboid; technology choices can evolve. |
| R-02 | Primary internal testing: standalone Meta Quest 2 and Quest 3; accommodate additional devices including Steam Frame when their browser/XR capabilities permit. |
| R-03 | Production gameplay uses motion-controlled manipulation of items and physical inventory; no conventional 2D interface during gameplay, except while paused. Keyboard/mouse development mode and debug overlays/commands are permitted. |
| R-04 | Real Earth at real-world scale, developed neighborhood by neighborhood. Geographic data supplies streets, names, locations and building existence; reusable region-appropriate construction and content blocks provide appearance. |
| R-05 | Building floorplans, furnishings and small items are generated procedurally on initial relevant load/activation; materialized results persist when inactive and are not rerolled. Regional patterns also influence objects and zombie clothing. |
| R-06 | Detailed simulation is limited to active areas. Visited areas retain their state and undergo deferred simulation on return, including decay and potentially limited zombie-induced changes such as doors/windows. Initially only the player is a general state-changing agent. Previously encountered survivors, if introduced, may continue simplified simulation when inactive; unencountered survivors do not need continuous simulation. |
| R-07 | Single-player simulated time stops when paused or closed. Persistence is near complete, with legitimate changes such as decay/removal. |
| R-08 | Game data can be stored locally. Installed content is potentially playable offline; preference for a full offline download if total necessary data is below approximately 10 GB. Larger data distribution alternatives are open for review. Minimize uncontrolled runtime dependencies. Pre-cache real-world weather and cloud conditions. |
| R-09 | Player-owned, portable save files can be exported/imported independently of browser. Old save compatibility is low priority; breaking changes are acceptable to mature the game. Historical versions should remain available through repository history, with matching data artifacts retained if needed. |
| R-10 | Single-player first; future small-group co-op and independent persistent servers. No current obligation to implement network transport or multiplayer gameplay. |
| R-11 | Build, test and adjust systems incrementally; tolerable simplification/arcade behavior is decided feature by feature. No exhaustive system design required upfront. |
| R-12 | Preserve the prototype and evolve incrementally. Internal contract-preserving refactoring is welcome; significant architectural refactors require explicit owner clearance. |
| R-13 | Organize source code, documentation and issue retrieval so reasonably scoped tasks remain accessible to models with a 100,000-token context window (reference initial context target ≤60,000 tokens). This is an architectural design constraint, not an execution cap. Agents MAY use their full available capacity for necessary task work. No agent is assigned an entire unspecified system. |
| R-14 | Ordinary browser entry, refresh, bookmarks and history select and verify the latest online release through a stable public URL; intentional published historical links select the requested release. Active gameplay remains pinned; offline use requires disclosed explicit selection. Keep the previous working automatic latest until replacement activation succeeds; deliberately selected historical versions remain locally retained until explicitly removed, subject to browser quota/eviction and active/recovery protection. Preserve saves and presets. See [ADR-009](adr/009-stable-release-entry.md), [ADR-010](adr/010-release-retention-and-activation.md) and issues #35/#37. |

## Open design questions (not blockers for this baseline)

- Exact boundary between building first load and first materialization, including preload/visibility triggers. Proposed default: explicit activation/materialization, never speculative GPU prefetch.
- Geographic representation, partition granularity, terrain sources, building matching and package format; decide from neighborhood benchmarks.
- Weather sampling resolution, historical period, repetition policy, time interpolation and missing-data behavior; use measured data volume and game requirements.
- Simulation rates, fidelity, activity policies, content densities, physics and hardware performance budgets; determine per feature from measured evidence.
- Persistent server pause semantics, conflict handling and networking model; defer until co-op requirements are defined.
- Offline bootstrap: direct `file://` is not reliably compatible with current ES modules; local serving or an installed equivalent is the accepted direction, with the specific bootstrap mechanism and headset verification outstanding.

The 10 GB figure is a preference, not a demonstrated target or a mandatory cap. Real geography does not imply every interior, material or object is factually reconstructed. No assumption of continuous worldwide agent simulation is permitted.
