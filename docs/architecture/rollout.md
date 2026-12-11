# Repository assessment and incremental rollout

Status: Initial baseline accepted 2026-12-04; implementation backlog remains proposed. Repository: [5083-Studios/project-deadworld](https://github.com/5083-Studios/project-deadworld), main. Review of repository tree and relevant source files via GitHub connector; no checkout/build/headset execution or measured token/performance baseline. Observations below describe the prototype before documentation integration. No implementation changes authorized.

## Verified observations

| Path | Observation | Implication |
|---|---|---|
| `AGENTS.md` | Native modules, explicit ownership/dependencies, acyclic imports, UI independence, direct calls/events distinction, resource cleanup and smoke-test guidance | Preserve; supplement with context and lifecycle rules via architecture links |
| `README.md`, `index.html`, `src/main.js` | Static files, module entry; local HTTP desktop / HTTPS headset instructions | Offline intent is feasible in principle; direct file opening not supported as a verified path |
| `src/world.js` | Combines location/movement, input, XR sessions, HUD, DOM, frame scheduling; separate desktop and XR frame functions | Large coordination surface; extract incrementally only with approval where architectural |
| `src/world.js` | Unconditionally draws head-relative HUD during XR; pause control toggles clock, not whole world loop | Production UI and world-pause requirements are not yet met; preserve debug functionality until approved migration |
| `src/simulation/clock.js` | Singleton clock with DOM queries/listeners and time edits; `now()` derives simulated date from real monotonic time at rate 144 | Violates existing simulation/UI separation intent; new time semantics need pure clock boundary and explicit suspend policy |
| `src/simulation/sky.js`, `src/rendering/*` | Shared sky calculation, WebGL/Canvas preview, local catalog/texture loading | Useful separation; preserve existing appearance and resource paths while introducing world geometry incrementally |
| `src/ui/teleport.js` | Parses coordinates and emits DOM event | Existing debug operation; transition to explicit gameplay/debug operation only when needed |
| Repository tree before baseline | No dedicated architecture docs, test directory, package manager manifest, world packs or save system observed | Foundation docs are new; do not assume these implementation capabilities exist |

No code defects were reproduced in execution. Existing debug HUD is not intrinsically a defect; the risk is conflating it with production gameplay. The existing clock's pause is a calendar feature, not proof of compliant future world-pause behavior.

## Surface integration follow-up — 2026-12-05

Source: [surface handoff #8](https://github.com/5083-Studios/project-deadworld/issues/8), system notes and source inspection at main `33e56fb`. This supplements the historical baseline above; owner-authorized preview merges are not production or headset acceptance.

- Global soil and terrain previews are integrated. See [soil](../systems/soil-global-pilot.md) and [terrain](../systems/terrain-global-runtime.md) for formats, provenance, interfaces and test evidence. Reported terrain payload plus index is 68,398,822 bytes (within the approved 80 MB terrain target); compressed soil atlas is 416,024 bytes. Neither establishes complete game size. Inferred soil is not measured soil; verified shore polygons are absent.
- Same-origin HTTP fetching is not proof of installed offline operation. Geographic payloads, staging manifests and old pilot assets in Git are prototype delivery debt; ADR-002's production retention policy is unchanged. Preserve exact compatible pack bytes and provenance. Exclude non-runtime staging/obsolete pilot files from releases only after checking actual dependencies.
- Renderer fields are not authoritative physical terrain or building placement contracts. Analytic sphere and city-pilot fallbacks do not establish global data availability. Physical elevation, collision, coastline/water semantics and shared spatial contracts remain unresolved.
- Source inspection confirms bounded terrain response reads and tile hash checks. Soil decompression and decoded hash verification are bounded/required, but the manifest and compressed response are read in full without an enforced actual-byte limit (`src/world-data/soil-global.js`). This is a surface-owned hardening candidate under F-10 and world-data reader bounds.
- Full native module-graph tests, WebGL/Canvas browser checks, Quest 2/3 frame time and peak memory, recenter/LOD stability and installed/offline operation remain outstanding. Reported isolated tests are useful but not end-to-end acceptance. The terrain raw-tile bound excludes temporary allocations and other resources. Context estimates are not independently measured.

### Follow-up routing (proposed; not implementation authorization)

- Surface: bounded soil response handling and browser/Quest validation; retain explicit missing-data and provenance semantics.
- Runtime and persistence, with surface input in [issue #7](https://github.com/5083-Studios/project-deadworld/issues/7): identify launch-critical vs optional/streamed packs, define release inventory and exact pack identity/retention, and verify compatible local delivery. Mechanism remains subject to approval under [ADR-006](adr/006-release-delivery-ownership.md).
- Future cross-domain consumers: propose a physical/geographic query contract only when needed; do not elevate visual fields into authoritative simulation state.

No change to accepted ADRs, ownership, coordinate standard or shared contracts is required by this handoff.

## Verified release delivery follow-up — 2026-12-05

[ADR-007](adr/007-verified-release-delivery.md) records the mechanism approved after the surface handoff; ADR-006 ownership is unchanged. The generated test release now composes runtime launcher, persistence adapter and UI; raw-source development entry remains separate. The audited current prototype inventory is reported as 325 files / 69,506,285 bytes at the integration commit, not a long-term pack size or independently measured build. Runtime reports the owner's local flow working after the Git provenance fix. The storage adapter, launcher and UI code and contracts were inspected; tests were not independently rerun in this architecture review.

- [Launcher](../systems/release-launcher.md), [storage](../systems/release-storage.md), and [release build/acceptance](../../tools/README-release.md) define the current interfaces and evidence. All three manifest validators accept both Git object ID lengths; content hashes remain SHA-256. Transfer telemetry is distinct from verified progress.
- Real production hosting, cache/header behavior, complete native browser regressions, Quest 2/3 compatibility and memory, two-tab/worker-upgrade behavior, cold offline bootstrap and save/preset survival remain open acceptance gates in [issue #7](https://github.com/5083-Studios/project-deadworld/issues/7). Do not treat local integration or mocked regressions as production acceptance. No new role or global architectural invariant is required.

## Candidate tasks (not authorized implementation)

The following is an ordered starting backlog, not a fixed release roadmap. Every implementation task still requires its own scoped brief, acceptance checks and explicit authorization. Dependencies listed are only for this sequence. D-01 was completed by owner approval on 2026-12-04; D-02 is the documentation integration in this baseline.

| ID | Narrow outcome | Prerequisite | Validation |
|---|---|---|---|
| D-01 | Review baseline and accept/revise individual ADRs | None | Owner decisions recorded; requirements checked |
| D-02 | Add approved architecture index and link from AGENTS/README | D-01 | Relative links valid; existing instructions preserved |
| T-01 | Characterize existing clock behavior with focused tests; no runtime changes | D-02 | Repeatable tests document rate, pause and day/time editing |
| T-02 | Propose clock contract for simulated elapsed/calendar time and debug edits | T-01 | Units, pause/resume, suspend, ordering and failure defined |
| T-03 | Separate clock arithmetic from DOM without changing observable prototype behavior | Approved T-02 and explicit refactor clearance | Tests and desktop/VR smoke checks |
| T-04 | Define and implement one explicit single-player pause transition in a separately scoped task | T-03 | No simulated elapsed advance or gameplay mutation while paused |
| I-01 | Identify debug vs production UI mode boundary and document controls | D-02 | HUD and debug capabilities classified |
| I-02 | Gate existing XR HUD behind approved debug/pause mode | I-01 and explicit behavior-change approval | Unpaused production no HUD; debug works; headset test |
| W-01 | Produce a single-neighborhood static geographic extract fixture and measure byte counts | D-02 | Licensed reproducible fixture; measured by layer |
| W-02 | Propose minimal package manifest and stable geographic identity for that fixture | W-01 | Validate identity, bounds, provenance, hashes and missing pack |
| W-03 | Validate one local offline package read on Quest 2/3 and desktop | W-02 | No network calls during installed-data use; memory and failures measured |
| W-04 | Specify first-load/materialization contract for one building pattern and one item | W-02 | Activation trigger, ID, ownership, retry and durable absence specified |
| P-01 | Propose a portable minimal save envelope and validate export/import with fixture records | W-04 | Matching versions accepted, corrupted/incompatible rejected |
| L-01 | Specify one deferred behavior (e.g. simple decay) and its interval contract | T-02, W-04 | Concrete active/deferred equivalence tolerance and failure cases |
| L-02 | Verify one generated item's persistent identity across unload/reload and deferred update | P-01, L-01 | Focused lifecycle test including retry and no respawn |
| W-05 | Measure one limited historical weather sample and storage footprint | W-01 | Resolution, time period, compression and coverage recorded |

Tasks combining multiple changes (e.g. proposing and implementing a transition) must be split again at execution if they cannot fit the scoped task/context limits. No whole-system implementation is implied. Before T-03, I-02 or other architectural refactoring, obtain clearance. Before selecting a package format or full-world download, measure contrasting neighborhoods and weather costs; before choosing an offline bootstrap, prove secure XR operation on target headsets. Multiplayer stays at the contract-boundary stage until actual requirements justify more.

## Risks and limitations

- Full-world compressed geographic/weather/asset size is unknown; do not promise under 10 GB.
- Historical save recovery requires retention of matching packages as well as source code.
- Browser quotas and secure-context requirements can affect offline headset feasibility.
- Deferred interaction across systems needs historical inputs and explicit ordering; no universal exact algorithm exists.
- Generated interiors are plausible reconstructions; geographic coverage and source licensing vary.
- Quest performance and Steam Frame compatibility are untested; context compliance has not been measured.

## Rendering performance follow-up — 2026-12-06

Issue [#15](https://github.com/5083-Studios/project-deadworld/issues/15) identifies material elevation-shader GPU cost in desktop diagnostics. At that review the fullscreen ray-marched terrain was a scalability risk, with depth testing disabled. The owner accepted the [initial VR budgets](performance.md) and [geometry-rendering decision](adr/008-geometry-rendering.md); roles remained unchanged.

## Integration follow-up — 2026-12-07

- Rendering: geometry is now default on main (merge `d37653c`); expensive elevation ray marching was physically removed (`8edf5a2`). Owner reported black peripheral bars gone and explicitly approved merge before full performance acceptance. See [terrain geometry](../systems/terrain-mesh-integration.md) and [XR performance](../systems/xr-performance.md) for the implemented frame, bounded fallback and evidence. No fresh quantitative post-fix, standalone Quest, populated-workload, thermal or memory compliance established. Star occlusion (#16) remains separate; visual geometry is not physical collision authority.
- Character/startup: #13 integration merged; #18 adds separate UTC scenario settings. See [character](../systems/character.md), [startup](../systems/game-startup.md) and [player input](../systems/player-input.md). The forward-swing pilot is on main; later directional/gait/grounded movement proposals (#20) remain backlog, and the reported height defect (#14) remains unconfirmed. Full native/browser/headset acceptance and provisional character randomization review remain outstanding.
- Existing ADRs and developer responsibilities remain unchanged. This review inspected main source and issue evidence, not an independent build or hardware test; no measured context compliance claimed.

## Stable release entry migration — 2026-12-10

[ADR-009](adr/009-stable-release-entry.md) supersedes ADR-007 following #35. Existing v1 exact-pin navigation, URL-derived client identity, releases/ content paths and local listener reuse are known deviations from the new accepted contract. Persistence must implement and test v2 pin/worker routing first; Runtime then integrates publication and entry; UI adapts status. Windows exclusive bind can proceed independently. Pilot branch only; browser/headset and production gates remain open. See the launcher/storage contracts for the normative target and legacy implementation status.

## Main integration follow-up — 2026-12-11

- [PR #38](https://github.com/5083-Studios/project-deadworld/pull/38): vegetation pilot and ADR-009 stable entry integrated. Surface owns ecosystem lookup, seasonal recipes, local placement, renderer and graphics-option semantics; Runtime owns post-Play loading, active-world lifetime and profiling; UI owns settings presentation. All 847 ecosystem identities have recipes including explicit grass-free profiles. This is synthetic habitat, not surveyed land cover or physical vegetation state. See [grass](../systems/grass-pilot.md) and [startup](../systems/game-startup.md). The existing 1 ms GPU allocation for vegetation and repeated props at 72 Hz remains unchanged; native package/browser/GLSL, representative scene, Quest frame-time, memory and thermal acceptance remain outstanding. No new role or frame contract.
- [PR #40](https://github.com/5083-Studios/project-deadworld/pull/40) / [#37 closure](https://github.com/5083-Studios/project-deadworld/issues/37#issuecomment-7638437474): v3 retention, generation and usable-menu acknowledgement, Settings-only purge and stable routing merged at `ec39905`; ADR-010 amends ADR-009. PR #39 was superseded. Owner confirmed manual two-release acceptance and final targeted retests at `8d5c4ac`; development closure is valid. Existing focused native and mocked test evidence remains linked from [launcher](../systems/release-launcher.md), [storage](../systems/release-storage.md) and [release build](../../tools/README-release.md). No complete native browser/worker or Quest acceptance, production deployment, legacy namespace migration/deletion or measured context compliance claimed. Transient invalid-manifest failure resolved on retry; root cause unconfirmed, final diagnostic regression not executed. Reopen #37 on recurrence. Production hosting, target hardware, old-namespace record disposition and remaining release gates stay open as deployment considerations.

This documentation-only review reconciles accepted contracts and recorded evidence; tests were not independently rerun. No implementation or further migration authorized.
