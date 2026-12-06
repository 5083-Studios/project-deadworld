# VR performance budgets and acceptance

Status: adopted initial engineering budget, 2026-12-06, at owner request in the architectural review of [#15](https://github.com/5083-Studios/project-deadworld/issues/15). R-01/R-02/R-06/R-11–R-13; F-06/F-07/F-10. These are provisional planning limits, not measured hardware capacity or a guarantee of performance. Rebalance through Architect review with Runtime and affected owners, based on evidence; do not silently raise the total or sacrifice required behavior.

## Reference and frame envelopes

Standalone Quest 2 at a supported actual 72 Hz is the initial minimum reference; also validate Quest 3. PC VR and desktop are diagnostic targets, not substitutes. Confirm actual refresh, framebuffer dimensions and quality settings. Do not force refresh or reduce default quality to pass a benchmark without review.

| Per application frame (both eyes combined) | 72 Hz | 90 Hz | 120 Hz |
|---|---:|---:|---:|
| Display period | 13.89 ms | 11.11 ms | 8.33 ms |
| Synchronous CPU target (p95) | 8.00 ms | 6.40 ms | 4.80 ms |
| Application GPU target (p95) | 10.00 ms | 8.00 ms | 6.00 ms |
| Margin outside GPU target | 3.89 ms | 3.11 ms | 2.33 ms |

CPU and GPU may overlap; never add their budgets as if sequential or treat either margin as a measured compositor allowance. Pipeline latency, contention and missed deadlines still matter. Other refresh rates scale allocations by 72 / actual Hz; higher refresh is not mandated.

### Initial allocations at 72 Hz (ms per frame)

| CPU work group | Planning allocation |
|---|---:|
| Runtime, tracking/input, clock and coordination | 1.50 |
| Gameplay simulation (all domains, including future AI/physics) | 2.50 |
| Streaming, preparation and activation on frame-critical thread | 1.00 |
| Visibility, rendering preparation and GPU submission | 2.00 |
| UI, diagnostics and other work | 0.50 |
| Unallocated reserve | 0.50 |
| Total | 8.00 |

| GPU work group | Planning allocation |
|---|---:|
| Terrain, roads and water | 2.00 |
| Sky and environmental effects | 1.00 |
| Structures and static world geometry | 2.00 |
| Vegetation and repeated props | 1.00 |
| Characters, zombies and animation-related drawing | 2.00 |
| UI, transparency and remaining shared passes | 1.00 |
| Unallocated reserve | 1.00 |
| Total | 10.00 |

These are workload groups, not new developer roles. Lighting/shadow cost is charged to the originating pass or shared allocation, never omitted or counted twice. Unimplemented groups' allocations remain reserved; an empty-world prototype MUST NOT consume the whole frame envelope. Domain owners agree measurable suballocations before adding substantial features. Use group timings to guide optimization; percentiles of individual groups do not sum to the total percentile. Validate whole-frame budgets independently.

## Workload and resource bounds

Each substantial system specification MUST identify its performance group, work scaling variables, maximum active/visible entities or chunks, queue limits, CPU/GPU memory limits and resource lifetime, and overload response. Set concrete numeric local caps from representative benchmarks before production acceptance; no global triangle, draw-call or memory cap is claimed without hardware data. Record actual counts, draw calls, triangles, uploads, allocation and memory estimates as available. Bound background job concurrency and per-frame work; stage streaming, geometry generation and upload. Never silently drop required gameplay mutations. Prefer reducing validated visual fidelity and deferring noncritical work to missing tracking or simulation deadlines. No unbounded world-size-dependent per-frame work, caches or queues.

## Verification and merge gates

Runtime owns shared measurements and baseline reports; each domain owns its costs and evidence. Use [existing profiling](../systems/xr-performance.md), extending it through approved contracts when needed. Measure complete application callbacks and both-eye GPU work, p50/p95/p99/max where raw valid samples permit, sample counts, long callback intervals, actual refresh and compositor dropped/presented frames where available. Do not infer presented FPS from callback counts. Unsupported GPU or compositor metrics are unavailable, not zero; if a primary metric is unavailable, document alternative evidence and obtain explicit acceptance of the limitation. Do not calculate pooled percentiles from window percentiles.

- Compare pinned baseline and candidate at identical device/browser, refresh, actual framebuffer size, quality/foveation, debug, location, scene/time, motion and readiness. Record revision, renderer/adapter if available, scenario, workload counts and thermal conditions; isolate resizing, visibility loss and invalid GPU samples.
- At least three matched 30-second steady-state captures for stationary head rotation and locomotion; also test cold load, teleport, chunk transitions and repeated XR entry/exit separately. For major rendering changes run a sustained 15-minute representative session for thermal and memory behavior. Owner performs physical headset tests.
- Initial steady-state gates: full-frame CPU and GPU p95 within envelopes where measurable; p99 within display period where measurable; long application intervals (>1.5 display periods) no more than 1% of valid intervals, with no recurring visible stutter. Record actual compositor misses separately when available. Review transition spikes, readiness, memory plateau and visual comfort separately; no averaging them away.
- Build a repeatable representative neighborhood fixture before accepting the geometry migration for future growth: terrain, streets, opaque buildings including interiors, vegetation/props and animated proxy characters. Declare numeric fixture counts/density, visibility, motion, quality and caps in the benchmark record before comparing. Scale density to find limits; proxy entities are not gameplay implementations. Report actual tested capacity, not promised capacity. Test difficult terrain, seams, dense streets and interiors.
- Each performance-sensitive change MUST report matched regression evidence and its allocated cost, preserve unaffected quality, controls and state semantics, and pass relevant browser/Canvas/XR checks. Block production integration when targets are missed, regressions unexplained or required hardware evidence is missing, unless the owner explicitly approves a recorded temporary exception with scope, risk and follow-up. Existing prototype debt is not retroactively declared compliant. Diagnostic branches and documentation can proceed without production acceptance.

See [ADR-008](adr/008-geometry-rendering.md) for the accepted rendering migration decision. No production implementation is authorized by this budget.
