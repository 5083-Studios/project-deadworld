# Procedural tree skeleton pilot (agent:surface)

Status: owner-authorized isolated pilot on surface/tree-pilot; not integrated into the game. R-04, R-08, R-11, F-02/F-06/F-07/F-10; [grass pilot](grass-pilot.md), [performance](../architecture/performance.md).

## Purpose and family selection

Generate original reusable bare stems and branches, not a biological growth simulation or a claim of exhaustive species coverage. Botanical architecture distinguishes growth axis persistence, lateral versus terminal branching, and axis orientation. We group these into 12 practical visual generators instead of reproducing the 23 formal architectural models. Species examples are visual targets, not calibrated species records.

| Family ID | Structural target | Examples |
|---|---|---|
| excurrent | persistent leader with narrowing crown and radial branch levels | spruce, fir, young pine |
| tiered | persistent leader, horizontal broad branch levels | Araucaria, some tropical tiered trees |
| columnar | narrow crown with ascending branches | cypress, poplar |
| decurrent | spreading and forking broadleaf crown | oak, maple, beech |
| umbrella | raised, wide crown with relatively flat ends | umbrella thorn, stone pine |
| tortuous | irregular bent trunk and branches | Cerrado pequi, twisted scrub trees |
| multi-stem | basal branching, several stems | alder scrub, dwarf birch, coppice |
| pendulous | descending outer branches | willow, weeping trees |
| palm | single unbranched curved or upright stem with terminal frond socket | coconut, date palm, tree fern |
| candelabra | thick upright succulent arms, optional unbranched column | saguaro, columnar Euphorbia |
| segmented-succulent | flattened photosynthetic stem segments | prickly pear |
| tropical-emergent | tall clear bole, elevated crown and optional basal root proxies | tropical emergents |

Research: [Barthélémy & Caraglio, 2007, plant architecture](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949/); [Chomicki et al., 2017, evolution and ecology of architecture](https://pmc.ncbi.nlm.nih.gov/articles/PMC5710528/); [FAO Brazil forest characteristics](https://fra-data.fao.org/assessments/fra/2025/BRA/originalDataPoints/2004/forestCharacteristics/); [UF/IFAS palm morphology](https://ask.ifas.ufl.edu/publication/ep473); [NPS desert cacti](https://www.nps.gov/orpi/learn/nature/cacti.htm). These inform qualitative morphology only. Distinctive stilt roots, forked palms, globular cacti, true plank buttresses, age-driven transitions and more faithful branching topology still require extensions or calibration if regional species need them. Current family names and defaults are pilot design choices.

## Local API

src/rendering/trees/skeleton.js exports treeSkeletonFamilies, treeSkeletonDefaults(family), treeLods, generateTreeSkeleton(family, seed, options), buildTreeSkeletonLod(skeleton,lod). Native ES module, pure CPU math, no dependencies or world state. All positions are local metres, Y up, origin at trunk base. Seed is uint32. Options: heightMeters (.25–120), diameterMeters (.015–12, no greater than height), spreadFactor (.05–3), branchCount (integer 0–32, palm 0), sizeVariation (0–.45), baseFlare (0–2). Unknown families/options and out-of-range values throw. Nominal dimensions are not final minimum/maximum species limits; seeded size factor scales height and diameter together (diameter exponent .85), and spread scales with height. Species range sampling, environmental variation, and ecological distribution are later tasks.

Immutable versioned skeleton contains paths (ID, parent axis, order, kind, point arrays, radius array, aspect, azimuth), sockets (ID, axisId, kind, position, unit direction), height and diameter and conservative local bounds. Each attached axis starts on an existing parent knot. Socket kinds leaf, needle-or-leaf, frond define preliminary compatibility categories; succulent paths have no leaf sockets. Actual foliage compatibility validation and attachments of reusable foliage meshes are not yet implemented. Root paths are approximate geometry, not collision.

## Four LOD tiers (owner requirement)

| Tier | Current implementation |
|---|---|
| detailed | 10 radial sides, all axes |
| medium | 6 sides, all axes up to order 2 (also retains succulent pads) |
| low | 4 sides, retains primary structural axes and pads |
| impostor | descriptor only: canonical bounds, 8 proposed azimuth views, no baked texture or draw implementation yet |

All tiers consume the same canonical skeleton, so there is no per-distance reseeding. Sockets stay canonical; future foliage LOD must choose/aggregate them without moving the specimen. Mesh returns Float32 positions/normals/UVs and Uint32 indices, freshly allocated; no GL buffers. Branch junctions overlap rather than being watertight; normals and silhouettes need visual review. Impostor bounds currently cover bare structure only and must include foliage when baked. The eventual instanced renderer must use stable bounded variant IDs, explicit resource cleanup, shared per-eye snapshot and distance hysteresis. LOD distances, screen-size adjustment, cache/instance budgets and impostor baking are not set by this pilot. No per-frame work is introduced.

## Task record and verification

Approved scope: create branch from main, implement reusable skeleton generation and four LOD tiers. Out of scope: foliage meshes/materials, species catalog, ecosystem placement, collision/physics, rendering integration, GPU instancing/cache, game lifecycle, persistence, graphics UI. No production changes or shared contract changes. Acceptance for this slice: deterministic same seed, connected axes, finite mesh buffers, valid indices, decreasing mesh triangle counts, stable bounds. Test: node --experimental-default-type=module tests/tree-skeleton.test.mjs. Forty-eight default family/seed cases executed in JavaScript isolate; 360 high-branch-count stress cases also passed in isolate. Native Node, HTTP browser, visual, GPU and headset checks not run; no performance claims. Current max 32 primary branches, two secondary branches per primary for woody forms, plus up to five root proxies, nine base trunk knots (version 2 additionally inserts up to 32 attachment knots). Geometry budgets are provisional and not measured VR limits; existing vegetation allocation is unchanged. No activation, events or persistent state in this slice.

Context manifest: AGENTS, developer registry, Surface role, architecture index/requirements/foundations/development/world-data/lifecycle/performance, main entry, vegetation-related world.js lines, grass pilot, relevant issue summaries, this module/tests and linked research. Estimated reference context below 30k tokens; actual model usage not measured. Next: visually review bare models, calibrate shapes and species parameter ranges; then separately add foliage/material compatibility and cached geometry variants. Runtime integration requires coordination.

## Inspect the actual skeleton meshes

Serve the branch repository root via `python -m http.server 8000` and open `http://localhost:8000/tools/vegetation/tree-preview.html`. The isolated WebGL 2 viewer imports the real skeleton module; choose any family, seed, mesh LOD, nominal height/diameter, spread, independent structural parameters or branch count, orbit by dragging, zoom with the wheel, and toggle canonical socket markers. Colors are diagnostic only; fixed metric scale is the default, with a selectable vertical span and optional auto-fit. The 1 m ground grid and 1.75 m human line reference share the model's local metric coordinates. Impostor is deliberately excluded because no baked geometry exists. No game startup, external resources or UI integration. Preview JavaScript syntax parsed successfully in isolate; browser shader compilation and physical visual checks remain pending.

## Version 2 — owner-approved structural refinement

The prior combined curvatureFactor is replaced by independent controls (no live consumer of v1). All new options are validated, stored in the immutable version-2 skeleton and have family-specific defaults exposed through treeSkeletonDefaults(family).

| Option | Range / meaning |
|---|---|
| crownStart | 0–.95, exact first primary branch attachment as a fraction of vertical trunk-axis height; palm fixed at 1, multi-stem fixed at 0. Root buttress proxies are excluded. |
| trunkInclinationDegrees | 0–60; straight chord tilt away from vertical, seeded direction, with unchanged vertical height |
| trunkCurvature | 0–1; transverse displacement up to half the vertical height, family-specific single arc or double wave, independent of chord inclination |
| branchCurvature | 0–1; transverse mid-branch displacement up to .55 times the attachment-to-tip chord; secondary branches and succulent segments also bend |
| branchInclinationDegrees | −90 to +90; primary chord angle above horizontal before ground/top clipping; a tiny lateral component avoids degenerate geometry at vertical endpoints, family-specific elbow and secondary-axis behavior preserved |
| trunkTaper, branchTaper | 0–1; fractional radius reduction, with a 3.5% minimum tip radius (succulent pads retain an elliptical shape) |
| branchAsymmetry | 0–1; seeded length and azimuth variation, independently controlled |

Height refers to vertical trunk-axis extent, not curve length or exact mesh bounding-box height; generated diameter refers to nominal base trunk diameter before flare. Both are independently controllable at fixed seed and sizeVariation. Fixed metric view is independent of model bounds; oversized specimens can extend beyond the viewport, so change the fixed view height or zoom manually. Auto-fit remains available. The human reference is schematic diagnostic line geometry, not a character model. Palm disables irrelevant branch controls; basal growth locks crownStart to ground. Values at extremes are artistic controls, not botanical guarantees. No changes to LOD selection, impostor, caching or live gameplay.

Verification: existing 48 default regression cases passed in JavaScript isolate, plus focused assertions for independent height/diameter, exact crown attachment, lean and curvature independence, taper and asymmetry, and 432 extreme combinations across all families, seeds and three mesh LODs. Viewer JavaScript syntax parsed; actual browser rendering, shader compilation and VR performance remain unverified. Test command unchanged. Context reading path unchanged plus the preview and its tests. No shared-contract changes.
