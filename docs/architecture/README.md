# Deadworld architecture index

Baseline 0.1 — 2026-12-04. **Accepted by the project owner.** This is a documentation-only baseline for incremental adoption. The requirements in [requirements.md](requirements.md) capture owner-approved direction; the architectural mechanisms and normative rules in the other documents define the accepted baseline. Existing prototype deviations are documented in [rollout.md](rollout.md). No code migration is authorized by this package.

## Read by task

| Task | Minimum starting documents (plus relevant code and direct contracts) |
|---|---|
| Any feature | Repository `AGENTS.md`, developer registry and own role specification, requirements, foundations, development standard, affected system specification |
| Input, VR, rendering | [Input role](agents/input.md) for player controls, foundations, development standard, [performance budgets](performance.md), [player input](../systems/player-input.md), [character height](../systems/character.md), [terrain geometry](../systems/terrain-mesh-integration.md) as applicable |
| Character attributes, physiology, health | [Character role](agents/character.md), foundations, lifecycle, [character height](../systems/character.md) and applicable direct consumer contracts |
| World content, generation, streaming | World data, lifecycle, affected content specifications; [grass pilot](../systems/grass-pilot.md) and [startup](../systems/game-startup.md) for vegetation |
| Time, decay, save, activation | Lifecycle, applicable state-owner specification |
| Sandbox options, initialization | [ADR-004](adr/004-modular-sandbox-configuration.md), [startup contract](../systems/game-startup.md), foundations, lifecycle for persistence, affected system specifications |
| Game launcher, release packaging, hosting, deployment | [ADR-006](adr/006-release-delivery-ownership.md), [ADR-009](adr/009-stable-release-entry.md), [ADR-010](adr/010-release-retention-and-activation.md), [launcher](../systems/release-launcher.md), [storage](../systems/release-storage.md); [build/hosting](../../tools/README-release.md) and ADR-002 when relevant |
| Architecture decision | Foundations, relevant requirements and ADRs |

## Documents

- [Developer registry](developers.md): ownership, role tags, individual role specifications and issue routing; [common agent bootstrap](agents/README.md).
- [Requirements](requirements.md): approved product direction, boundaries and open questions.
- [Foundations](foundations.md): dependency rules, responsibility boundaries and runtime organization.
- [World data](world-data.md): geography, procedural generation, packaging, weather and offline operation.
- [Lifecycle and persistence](lifecycle.md): activity states, time, save identity, authority and failure semantics.
- [Performance budgets](performance.md): mandatory initial VR envelopes, workload allocations and acceptance gates (#15).
- [Development standard](development.md): task scope, context budget, tests, performance and system specification template.
- [Repository assessment and rollout](rollout.md): observed implementation and bounded migration candidates.
- [Decision records](adr/README.md): accepted ADRs, not implementation authorizations.

- [Character height](../systems/character.md): integrated immutable anatomical height and ownership (#13).
- [Player input](../systems/player-input.md): implemented forward-swing pilot and eye calibration (#10/#14).
- [Game startup](../systems/game-startup.md): separate scenario, sandbox and character payloads (#13/#18).
- [Sandbox initialization UI](../systems/sandbox-ui.md): schema, initialization menu and presets.
- [Release launcher](../systems/release-launcher.md): discovery, successful activation, Settings management, UI snapshot and telemetry contracts.
- [Local release storage](../systems/release-storage.md): install, integrity, pinning, retention, garbage collection and recovery.
- [Lunar environment](../systems/lunar-environment.md): offline lunar ephemeris and sky rendering.
- [Atmospheric lighting sandbox controls](../systems/atmosphere-lighting.md): environment option definitions and live read-only rendering.

System specifications and contract indexes are added only when a system is introduced. The index MUST be updated with their locations; avoid creating empty placeholder modules or specs. The baseline is linked from the repository contributor guide and README.

- [Soil visual pilot](../systems/soil-visual-pilot.md): versioned appearance recipes and local geographic lookup.
- [Global soil atlas and surface appearance](../systems/soil-global-pilot.md): active global preview, source/inference provenance, shared visual blending and validation limits.
- [Global terrain runtime preview](../systems/terrain-global-runtime.md): active elevation package, bounded streaming, renderer field and verification limits; [record encoding and regional pilot](../systems/terrain-pilot.md).

- [XR performance experiments](../systems/xr-performance.md): runtime diagnostics, default geometry frame contract and opt-in layer settings (#15).
- [Terrain geometry](../systems/terrain-mesh-integration.md): current WebGL mesh renderer, bounded fallback and remaining acceptance gates (ADR-008).

- [Procedural grass pilot](../systems/grass-pilot.md): integrated WebGL pilot, all 847 ecosystem identities, seasonal generation, graphics settings and lifecycle; physical VR acceptance pending.

- [Procedural tree skeleton pilot](../systems/tree-skeleton-pilot.md): isolated Surface branch, 12 parametric growth forms and four LOD tiers; impostor and live renderer pending.
