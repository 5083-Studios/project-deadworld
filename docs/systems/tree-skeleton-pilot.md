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

## Foliage geometry and phenology pilot — owner-approved 2026-12-12

Status: implemented on the isolated Surface branch, CPU regression verified; visual/GPU and game integration gates remain open. This section supersedes earlier descriptions of absent foliage and unimplemented **viewer** impostors; bare skeleton API remains unchanged. Scope R-04/R-08/R-11, F-02/F-06/F-07/F-10. No runtime, UI menu, save, physics, ecoregion species distribution or material changes.

### Botanical reference and families

Original parametric meshes, not digitized specimens, exhaustive taxonomic classifications or calibrated species data. Examples are visual targets. Research: [University of Texas Biodiversity Center — leaf forms](https://biodiversity.utexas.edu/news/features/botany-basics-understanding-leaves), [BC plant identification — leaves](https://opentextbc.ca/plantidentification/chapter/plant-morphology-leaves/), [Natural Resources Canada — conifer identification](https://tidcf.nrcan.gc.ca/en/trees/identification/conifers), [BC plant identification — conifers](https://opentextbc.ca/plantidentification/chapter/plant-morphology-conifers/), [UF/IFAS — palm morphology](https://ask.ifas.ufl.edu/publication/ep473), [Royal Botanic Gardens Victoria — Dicksonia](https://vicflora.rbg.vic.gov.au/flora/taxon/9c9ecf70-9027-490a-b26e-add18d163bf7), [NC State Extension — Yucca rostrata](https://plants.ces.ncsu.edu/plants/yucca-rostrata/). Their distinguishing morphological features inform the following simplifications:

| ID | Reusable unit | Example |
|---|---|---|
| simple-broadleaf | tapered blades along shoot | beech |
| lobed-broadleaf | alternating expanded/recessed blade edges | oak, maple approximation |
| narrow-lanceolate | long narrow blade | willow, eucalyptus |
| leathery-broadleaf | fuller blade profile, lower default curvature; actual leatheriness belongs to material | magnolia |
| pinnate-compound | paired leaflets along central rachis | ash, walnut |
| bipinnate-compound | secondary rachises with smaller paired leaflets | acacia, mimosa |
| palmate-compound | radiating leaflets | buckeye, kapok |
| needle-clusters | needle bundles | pine, larch |
| needle-sprays | individually attached needles | spruce, fir |
| scale-sprays | short overlapping paired foliage | cypress, thuja |
| pinnate-fronds | arched rachis with lateral pinnae | coconut, date palm |
| fan-fronds | fan of radiating segments | palmetto, fan palm |
| fern-fronds | arching divided pinnae | tree fern |
| succulent-rosettes | radiating sword-like blades | tree yucca |
| none | no foliage | cacti, leafless specimens |

Broadleaf families use leaf or needle-or-leaf sockets; conifers use needle-or-leaf or specified woody families (including columnar and umbrella); palm/frond families use terminal frond sockets. Rosette is also allowed on multi-stem, tortuous and decurrent woody sockets for tree-like yuccas. No leaf socket is fabricated on cactus skeletons. Compatibility is a pilot morphology guard, not a species suitability claim. Fan segments are separated approximations; maple lobes, fern tertiary division, scale arrangement and true volumetric succulent thickness need species-specific visual review.

### CPU and GPU interface

Native ES module `src/rendering/trees/foliage.js` exports `foliageFamilies`, `foliageDefaults(family)`, `compatibleFoliage(skeletonFamily,socketKind,family)`, `generateTreeFoliage(skeleton,family,options)`, `buildTreeFoliageLod(foliage,lod)`, and `MAX_FOLIAGE_TRIANGLES_PER_SPECIMEN`. Requires canonical v2 skeleton output. Both inputs and outputs are local metric Y-up; reusable mesh grows along +Z. No material identifiers or color baked into geometry. Geometry positions/normals/UVs are Float32, indices Uint32; return buffers are consumer-owned. Immutable instance records contain ID = socket ID × 32 + slot, socket ID, slot and column-major uniform-scale mat4 anchored on canonical socket. Coverage uses a seed/socket hash threshold and never rerolls retained transforms. Growth scales the same shoots around their attachment. Size/orientation variation derives from seed and stable instance ID. No per-frame randomness.

Options/ranges: lengthMeters (.01–8), widthMeters (.002–5), clusterMeters (.02–5; shoot length, not used by terminal fronds/rosettes), density (integer 0–32 shoots/fronds per socket), leafletCount (integer 1–32; used where relevant, some shape-specific caps), curvature/coverage/growth/distribution/angularVariation (0–1), droop (0–90°), orientation (−90–90°), sizeVariation (0–.75). Terminal foliage fans radially around socket direction; distribution is not applicable there. Unknown family/option, incompatible socket or invalid range rejects. Foliage-free is explicit and accepts no options; no sockets at zero branches can be previewed bare. Combined bounds conservatively include full-grown foliage in all geometric tiers, even if currently shed. This intentionally keeps scale stable as seasons change.

Geometry key includes version, family, LOD and shape parameters only; seed, coverage, growth, density and instance orientation are separate. Identical keys yield identical reusable mesh arrays; no global unbounded cache. Detailed/medium/low progressively simplify blade segmentation, foliage subdivision and retain every 1st/2nd/4th canonical shoot respectively; subset transforms are identical across LOD, but visual density reduces and internal leaf locations are approximated. Low uses simplified opaque geometry, not alpha-textured cards (material phase pending). Pure impostor descriptor includes combined bounds and eight azimuth views; the viewer performs actual rasterization, not the CPU builder. No production GPU resource manager/LOD hysteresis or world instance batching yet.

### Species phenology separation (owner approved)

`src/rendering/trees/phenology.js` accepts a sorted array of 1–366 keyframes (annual phase in [0,1), coverage/growth/senescence in [0,1]) and caller-provided year phase and optional phase offset (0–1). Linear cyclic interpolation across year boundaries; arbitrary keyframes support multiple growth/fall cycles. Outputs coverage and growth for geometry and senescence for future material response. Geometry/material remain independent and never decide when a species sheds leaves. No calendar, weather, hemisphere inference, persistence or live simulation; caller supplies regional phase. Illustrative evergreen, temperate-deciduous and dry-deciduous profiles are viewer fixtures only. Research: [Cerrado and seasonal tropical leafing patterns](https://www.mdpi.com/2072-4292/11/19/2267), [seasonal tropical forest leaf phenology variation](https://besjournals.onlinelibrary.wiley.com/doi/10.1111/1365-2435.70240), [Miombo woodland water relations and leaf display](https://academic.oup.com/treephys/article/39/1/104/5038979). These support differing timing/degree of leaf loss, not the sample calendar values. Future species data must calibrate profiles per region; no universal four-season rule. Later materials should consume senescence and growth for color response but own no calendar.

### Existing interactive preview

Serve root as before and open `/tools/vegetation/tree-preview.html`. Skeleton controls preserved. Compatible foliage dropdown, all geometry parameters, foliage toggle, manual coverage/growth or selectable illustrative phenology with annual phase and offset. Diagnostic material colors only. WebGL 2 draws a single reusable foliage mesh with `drawElementsInstanced` and a packed mat4 attribute per shoot. Reuses one uploaded geometry key across seed/phenology changes. Fourth LOD bakes medium skeleton + foliage into eight 256×256 RGBA textures using an offscreen framebuffer and shared depth renderbuffer (2 MiB color plus 128 KiB depth), then displays two-triangle alpha-cutout quad with nearest azimuth. Fixed .12 rad elevation and no per-pixel depth or parallax; view snapping and lighting changes remain visible. Grid/socket markers are diagnostics, not baked. All allocated preview resources owned by page, deleted on non-persisted pagehide. Context loss requires reload. No new game UI.

### Verification and performance gates

Vegetation/repeated-props group: existing shared 1 ms GPU planning allocation on Quest 2 at 72 Hz, not a measured foliage allocation. No per-frame work in game. Preview generates only one specimen; at most 97 sockets × 32 shoots = 3104 transforms (~194 KiB raw mat4). CPU mesh generation remains bounded by input limits; detailed/medium/low builder refuses >1,000,000 submitted foliage triangles per specimen as a diagnostic safety ceiling, not an acceptable VR target. Viewer stages CPU validation before replacing visible geometry. Default combination sweep peak 357,280 foliage triangles: still too heavy for dense stands without measured LOD/caching and budget tuning. Instancing reduces upload/draw overhead but not triangle or overdraw cost. No claim of production VR readiness. Later live integration needs explicit bounded shared variant cache, batched transforms across trees, budgets and per-frame scheduling with Runtime, fixed per-eye visibility snapshot and measured hysteresis; geographic placement, collision and material baking not part of this task.

Tests: `node --experimental-default-type=module tests/tree-foliage.test.mjs` and existing skeleton test. In JavaScript isolate, actual branch source with import/export syntax adapted for isolated execution: 48 skeleton defaults, 432 structural stress combinations, 273 compatible foliage/seed combinations passed, including invalid combinations, finite buffers, transformed bounds, nested LOD IDs/transforms, zero foliage, stable coverage subset, triangle guard and cyclic phenology. Geometry key stability across seed/growth checked separately. Viewer script syntax parsed; actual native Node module invocation, HTTP/browser rendering, shader compilation, framebuffer and headset tests not verified in this environment. Owner visual review required.

Task context: repository instructions, registry, Surface role, applicable issue summaries, architecture index/requirements/foundations/development/performance/world-data/lifecycle/ADR-002, main entry, existing skeleton spec/module/tests/viewer, new foliage and phenology modules/tests, botanical references above. Estimated minimal reference path <35k tokens; actual window usage not measured. No shared-contract changes or new architecture decisions beyond approved local pilot. 


## Foliage materials and optimized cluster LOD — 2026-12-12

Owner-authorized isolated Surface pilot. Supersedes diagnostic foliage colors and opaque-only foliage LOD descriptions above. Bark materials, species/ecoregion distribution, runtime integration and shared contracts remain unchanged.

### Material library

`src/rendering/trees/foliage-material.js` exports 14 independent optical presets: temperate-deciduous, red-deciduous, tropical-glossy, dry-deciduous, sclerophyll, glaucous, dark-needles, blue-needles, deciduous-needles, scale-foliage, palm, fern, succulent and silver-pubescent. Each has young/mature/senescent RGB triplets (normalized display-space artistic targets), gloss, transmission and variation (all 0–1). sampleFoliageMaterial validates overrides and interpolates young to mature via growth, then toward senescent via senescence. Coverage remains the geometry/phenology concern. No region calendar or species occurrence data in this library. The presets cover contrasting optical appearances worldwide, not a validated assignment to all 847 ecoregions. Research: [leaf optical structure](https://pmc.ncbi.nlm.nih.gov/articles/PMC8309337/), [surface wax and pubescence phenotypes](https://pmc.ncbi.nlm.nih.gov/articles/PMC10024457/), [leaf optical properties and phenological age](https://link.springer.com/chapter/10.1007/978-3-030-33157-3_14). Research informs qualitative design; numeric colors and optical parameters are provisional artistic approximations, not measured spectra or PBR values.

### Optimized representation

`src/rendering/trees/foliage-clusters.js` exposes buildOptimizedTreeFoliageLod(foliage,lod,{legacy=false}) and bakeFoliageCluster(geometry). Detailed retains full geometry for shoots satisfying (socketId+slot)%8===0; remaining shoots use two crossed, tight rectangular alpha-cutout cards. Medium and low use crossed cards on the same every-second/every-fourth canonical shoot subsets as the original LODs. No attachment or instance reroll; signed per-instance variation derives from seed and ID, identical across tiers. The legacy builder is retained for comparison, including the diagnostic triangle ceiling. Batches expose geometry key, matrices, instance IDs, variation and triangle count; one draw per nonempty geometry/card batch. Impostor descriptor keeps eight views and combined bounds; viewer rasterizes the optimized medium skeleton and foliage into full-tree impostors (two display triangles). No live game renderer, global variant cache or distance hysteresis is introduced.

The deterministic CPU rasterizer projects the existing detailed mesh onto local XZ and YZ planes with depth resolution, neutral grayscale leaf shading and alpha coverage. The atlas has two 128² tiles with four-pixel gutters. CPU RGBA is packed for GPU upload as RG8 (shading/coverage), one active 256x128 texture: 65,536 bytes at level zero, 87,296 bytes including mip levels 0–4. Texture key depends on geometry shape only; seed, coverage, growth and material controls do not change the atlas key. The preview caches one atlas and reuses it until shape changes. Four triangles per card cluster, depth writes, no blended transparency, alpha threshold .35, one texture sample per card fragment. Instanced color variation uses one float per shoot (68 bytes with mat4). Optical response is approximate; geometry uses simple diffuse, backlight and specular terms; cards use baked grayscale and inexpensive tint/sheen approximations. Thin needles may lose coverage in coarse mips; crossed cards can look planar from some angles and their alpha discard still incurs fragment work. Actual GPU overdraw/timing is unmeasured. Impostor color storage is now allocated only while its LOD is active (2 MiB + 128 KiB depth), freed when leaving it; the original eight azimuths and fixed elevation remain.

### Viewer and verification

Serve repository root via python -m http.server 8000, visit /tools/vegetation/tree-preview.html. Existing controls remain. Select automatic recommended material or any of the 14 presets independently of foliage geometry, edit three colors and optical sliders, manually edit senescence or choose a phenology profile, and toggle original geometry for A/B comparison. Statistics include original/current foliage triangles, reduction, total displayed tree triangles, foliage batches, texture allocation and instance bytes. Impostor stats distinguish display from bake triangles. The current material is included when baking impostors. No external assets required.

Run node --experimental-default-type=module tests/tree-foliage-material.test.mjs. The exact committed regression suite passed in a JS isolate: 91 compatible default combinations at seed 42, all 14 family atlases deterministic and nonempty in both views, stable matrices and variation, original subset identity, material endpoints, winter absence and season-neutral atlas key. Aggregate original → optimized foliage triangles: detailed 6,423,664 → 880,016; medium 728,208 → 48,028; low 186,984 → 26,996. Peak detailed 357,280 → 44,620; medium 42,680 → 1,540; low 6,380 → 880 (peaks need not be the same specimen). These are submitted CPU geometry counts, not measured GPU throughput. Viewer JS syntax parsed and a mocked DOM/WebGL control-flow smoke test exercised selection, season, all LODs, legacy and reset. Headless Chromium graphics initialization failed (EGL/ANGLE); real HTTP browser visual/shader tests and physical headset profiling remain unverified. No claim of satisfying the shared 1 ms vegetation GPU allocation. Pilot defaults (one eighth detailed shoots, atlas dimensions, opacity threshold, palette) need owner visual review; dense stands still need bounded shared cache, batched tree instances, screen-space/overdraw testing and runtime coordination.


## Bark material and texture pilot — 2026-12-12

Owner-approved isolated Surface work (R-04/R-08/R-11, F-02/F-06/F-07/F-10). No game runtime, UI menu, shared contract, release packaging or physics changes. Prior foliage/phenology behavior preserved. The material/UV/shader/viewer code is committed; **actual CC0 texture images are not present yet** because source binary downloads are unavailable in the execution environment. Asset acquisition and visual acceptance are outstanding. The preview displays an explicit flat fallback and missing-asset diagnostic; it does not synthesize bark or fetch images at runtime.

### API and mapping

`src/rendering/trees/bark-material.js` exposes 18 frozen presets, `suggestedBarkMaterial(skeletonFamily)`, `sampleBarkMaterial(id,seed,overrides)`, `barkTextureDimensions` and `barkTextureBytes`. Materials: smooth-grey, smooth-tropical, smooth-lenticellate, fine-vertical-fissures, deep-vertical-fissures, interlocking-ridges, fine-scaly, large-scaly-plates, reddish-fibrous, grey-fibrous, white-papery, reddish-papery, mottled-exfoliating, thick-corky, dark-irregular-cracked, ringed-palm, rough-fibrous-palm, green-succulent-epidermis. This is a qualitative visual library, not a measured species catalog or an ecoregion assignment.

Overrides: baseTint RGB 0–1, variation 0–.4, horizontalScale and verticalScale .25–8, roughness 0–1, normalIntensity 0–2, maturity 0–1, deterministicOffset boolean. Seed uint32; independent hashed offsets and tint variation stable across LODs. Maturity blends preset young tint toward neutral mature tint and normal strength from 25% to 100%; no second age texture or biological aging simulation. Preset values, auto assignments and .5 m nominal repeat size are provisional artistic choices. No texture pattern generated mathematically.

The skeleton builder retains legacy UVs and adds three Float32 bark attributes per existing vertex: normalized angular U, centerline arc length V in metres, and nominal circumference repeat density. The shader rounds circumferential repeats to integers per axis so tile seams close; scale is quantized horizontally, especially on narrow branches. Vertical repetition follows measured path length rather than knot count. Continuous transported woody frames reduce twists at curvature thresholds. Existing triangles, vertex counts, socket placement, paths and bounds are unchanged; ring orientation can change. Elliptical pads preserve their reference frame. Taper uses base circumference repeats, so extreme tips may compress texture horizontally; caps have approximate UVs and intersecting branch/root junctions can still show texture discontinuities. No watertight junctions or displacement are added. These are visual acceptance risks.

`src/rendering/trees/bark-textures.js` owns a single preview texture pair, one in-flight pair, request coalescing, deletion and local-only URLs. It checks dimensions, reports unavailable assets, and uses complete 1×1 fallback textures. Provenance/hash verification is a separate offline step; the browser validates dimensions, not copyright or hashes. The viewer renders the original skeleton in one opaque draw, detailed normal-map shading with derivative tangent frame, medium/low albedo-only shading, and complete medium-geometry impostors with normal detail baked into the eight views. Foliage batches remain instanced; skeleton instancing across multiple specimens is not implemented by this single-tree preview. Future shared rendering should batch bark material/geometry keys and pass deterministic parameters per instance, not create textures per tree.

### Local assets and licenses

Source catalog: `assets/trees/bark/sources.json`. Only CC0 1.0 source candidates from [Poly Haven](https://polyhaven.com/license), [ambientCG](https://docs.ambientcg.com/license/), [CC0 Materials](https://cc0materials.com/faq) and [TextureCan](https://www.texturecan.com/terms/). Source URLs and qualitative proxy notes are recorded individually. The cactus is a pre-baked artist-authored material from [Plants 0006](https://www.texturecan.com/details/257/); use the body-only maps. Some visual families use a related-species proxy, notably reddish paperbark, grey fibrous and dark irregular cracked bark. Sources must be visually inspected; downloaded maps, matching normals, source orientation and seamlessness have not yet been validated. No unlicensed imagery or placeholder texture is distributed.

See `assets/trees/bark/README.md` for the build-time import and verification commands. The importer resizes albedo to 512×512 RGB PNG and normals to 256×512 RGB PNG, normalizes vectors and records original/output SHA-256 and license provenance. Runtime uses sRGB8_ALPHA8 albedo and linear RGBA8 normal, repeated tiling and mipmaps. The resampling is offline and requires Pillow; gameplay never needs Python or internet access.

### Performance and verification

Per resident pair exactly 2,097,152 estimated bytes (2 MiB) with complete mipmaps in RGBA8/sRGB8_ALPHA8; 18 pairs would use 36 MiB. Placeholder pair is 8 bytes. These estimates exclude driver overhead, decoding and temporary uploads. Additional UV storage is 12 bytes per existing skeleton vertex. No additional skeleton triangles or bark draw calls; detailed sampling is albedo plus normal, medium/low one albedo, impostor display one existing baked color sample. Preview owns one pair instead of preloading all families. No global GPU cache or live-world scheduling introduced.

Compression investigation: [Khronos KTX2/Basis Universal guidance](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXDeveloperGuide.md). Target native ETC2 RGB8 (4 bpp) + EAC RG11 (8 bpp, reconstruct positive Z) gives 349,576 bytes per pair incl. block-rounded mips (6.00 MiB for 18); ASTC 6×6 albedo + ASTC 4×4 normal gives 333,232 bytes (5.72 MiB for 18). High-quality UASTC for normal maps and ASTC/ETC2 capability selection are recommended next; neither compressed files nor transcoder have been integrated. Preview reports extension availability, not validated compression support or GPU performance. No alteration of the existing 1 ms vegetation group planning allocation. Production bounded cache size, batch limits, loading schedules and device performance require Runtime coordination and physical tests.

`node --experimental-default-type=module tests/tree-bark.test.mjs` passed in JavaScript isolate with native import/export syntax adapted: 18 material presets, 108 UV meshes, deterministic seeds, parameter validation, closed UV seams, metric V, memory and unchanged vertex/triangle counts. Existing skeleton (48 defaults, 432 stress), foliage (273 cases), optimized foliage (91 cases, 14 atlases) suites also passed in isolate with previous triangle totals unchanged. Preview JS syntax parsed; headless Chromium EGL/ANGLE initialization failed, so actual WebGL shader compilation, texture upload/draw, HTTP visual smoke test, importer network execution, seamlessness and headset profiling are **not verified**. Actual assets must be installed before visual approval. No claim of live game readiness.

Context manifest: repository contributor instructions, registry, Surface role, tree pilot specification, relevant issue summaries, skeleton, foliage and preview source/tests, CC0 source/license pages, performance guidance from prior task. Task-specific changes only.
