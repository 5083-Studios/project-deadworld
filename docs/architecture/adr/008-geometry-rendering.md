# ADR-008 — Geometry-based world rendering

Status: Accepted — 2026-12-06, explicitly approved by the project owner. Owner requested architectural update and performance budgets, and declined a new rendering developer. Detailed migration/shared-contract clearance remains subject to explicit scoped approval under F-08/R-12. Issue: [#15](https://github.com/5083-Studios/project-deadworld/issues/15).

## Context and evidence

At the time of the decision, the WebGL preview drew a fullscreen triangle with per-fragment terrain intersection (up to 128 marching and 18 refinement iterations, interpolated height reads), disables depth testing/culling, and the XR layer requested no depth. It is not a scalable populated-world baseline. Surface's desktop A–H diagnostic at 1270×971 reports normal mean GPU 17.18 ms, constant shader 0.65 ms, uniform terrain bypass 7.70 ms, terrain GLSL removed 0.87 ms; simplified height sampling 7.55 ms and reduced refinement 6.99 ms. Evidence strongly implicates elevation shader work but has unequal, short sample coverage and unverified adapter/view/readiness/quality; no standalone Quest extrapolation or definitive compiler attribution. See [consolidated report](https://github.com/5083-Studios/project-deadworld/issues/15#issuecomment-7454524188). Upcoming buildings, vegetation and animated entities need efficient occlusion and bounded geometry.

## Alternatives

- Optimize existing ray marcher: low migration cost, useful diagnostic or interim fallback, but retains per-pixel intersection work and lacks a general depth-tested geometry pipeline.
- Evolve to rasterized terrain and world geometry: selected; exploits standard depth/culling/instancing, allows local scaling and separate passes; requires projection, resource, LOD and appearance validation.
- Adopt a third-party engine or rewrite the game: disproportionate migration/dependency/context cost at present; not selected.

## Decision

Use one shared depth-tested geometry path for desktop and stereo XR, preserving the existing renderer until a branch candidate passes. Terrain uses bounded camera-relative chunks derived from the existing geographic heightfield, with distance/error-based LOD and crack-free transitions; preserve planetary curvature, seams, pole/dateline behavior, eye alignment and soil appearance. Define distant horizon/fallback explicitly; visual terrain remains non-authoritative. Separate sky/celestial background from opaque geometry and subsequent transparency/debug passes; preserve planetary lighting contract and per-eye coherent snapshot. Use culling, batching and instancing where justified; choose animated geometry and distance-dependent visual detail for future entities. No new gameplay materialization, collision authority, data formats or simulation changes implied. Keep Canvas preview functioning; full future 3D parity is not assumed. Evaluate WebGL 2 against actual target browsers/headsets before selecting it; no backend or external engine mandate. Follow [performance budget](../performance.md).

## Ownership and sequencing (no new developer role)

Existing role boundaries remain unchanged. Surface leads terrain prototype and proposes the minimal shared render interface needed for geometry; Runtime coordinates integration, XR layer/depth setup, frame scheduling and shared profiling; Planetary owns sky and illumination changes; Structures reviews future geometry consumer needs; Input validates view/calibration contract (#14). Architect reviews shared contracts and resolves ownership. Shared graphics internals have no permanent assigned owner; before touching them, explicitly identify the files, accountable implementer and affected owners in #15 and obtain owner clearance. Runtime coordination does not transfer domain rendering ownership. Future unassigned domains are not allocated to any existing role.

1. Runtime + Surface record baseline and agree reproducible workloads and target-device evidence; Surface proposes bounded mesh/LOD prototype and smallest depth/projection/draw contract; Runtime and Planetary review integration and Structures reviews consumer requirements.
2. Architect reviews contract (coordinate units/reference frame, depth conventions, viewport/per-eye draw order, resource ownership/cleanup, visibility and fallback, bounded work and tests). Owner approves scoped work before shared changes.
3. Surface prototypes terrain on an experimental branch; Runtime handles its authorized XR integration; Planetary handles its own appearance changes as needed. Preserve current main path and compare against pinned baseline with equivalent quality. Do not prolong ray-march tuning as the primary migration strategy.
4. Validate representative populated geometry fixture, budgets and headset acceptance; require owner approval before production merge. Split work into independently verifiable tasks under R-13, with local contracts and no dependency on unrelated implementation internals.

## Consequences and risks

Depth precision at planetary scale, seams/LOD popping, mesh creation/upload stalls, GPU memory, materials and stereo consistency require explicit tests; no performance win assumed. Retain reversible fallback until acceptance. Exact chunk sizes, LOD distances, projection/depth representation, draw API and backend choice remain open pending prototype evidence. No production code changes or role expansion authorized by this ADR.

## Implementation follow-up — 2026-12-07

Owner explicitly approved default geometry and legacy removal after the corrected VR test, with outstanding performance gates excepted for this merge. Main merge `d37653c` enabled depth-tested geometry by default; cleanup `8edf5a2` removed the old elevation ray-march shader/resources. Reversal is through Git history, not a maintained legacy render path. The bounded analytic spherical preview (no geographic elevation or valid opaque depth), sky or unavailable clear replaces expensive fallback. See [terrain geometry](../../systems/terrain-mesh-integration.md) and [XR performance](../../systems/xr-performance.md) for current interfaces and limits. No change to ownership, physical authority or the performance budgets; representative populated workloads and standalone hardware acceptance remain open. The original decision and migration rationale above are retained as history.
