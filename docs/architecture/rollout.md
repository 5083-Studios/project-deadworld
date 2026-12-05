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
