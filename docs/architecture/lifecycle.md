# Simulation lifecycle, time and persistence

Status: Accepted — 2026-12-04. Requirements: R-05–R-10. See [ADR-003](adr/003-local-deferred-state.md).

## Activity is independent of visibility

Separate three concerns: availability of immutable content, materialized persistent state, and active runtime representation. GPU visibility is a rendering decision. Data can be prefetched before simulation, and nearby off-screen entities can remain active. Activity may be spatial, graph-based (electric networks) or entity-specific (encountered survivors). A module defines its own criteria within bounded shared coordination; no global distance threshold is mandated.

```mermaid
stateDiagram-v2
    [*] --> Unmaterialized
    Unmaterialized --> Activating: Explicit first materialization
    Inactive --> Activating: Return / activation request
    Activating --> Active: Validate, catch up, commit, publish
    Activating --> Inactive: Failure with prior durable state
    Activating --> Unmaterialized: Failure before initial commit
    Active --> Deactivating: Activity ends
    Deactivating --> Inactive: Commit and release resources
    Deactivating --> Active: Commit failed / cancel
```

The diagram describes logical lifecycle, not a fixed implementation or region-level universal state machine. A generated building can persist while its containing region has no runtime object. Activation must not expose partially generated or partially caught-up state. Pending work is not committed merely because rendering is ready. If activation is slow, use a safe loading transition rather than a frame-time spike or silently allowing interaction with stale state.

## Time semantics

Single-player world time advances only during running gameplay. Pause, closure and offline real-world elapsed time do not advance simulation. Platform suspension or tracking/session loss must have an explicit policy; proposed safe default is pause when gameplay cannot run. No catch-up based on wall-clock time after reload. Preserve a monotonic game elapsed time for progression and a calendar mapping for environmental conditions. Debug time jumps must be explicit and cannot accidentally cause duplicate or negative aging; backward jumps require a separately defined debug policy. Multiplayer server pause semantics are not defined here.

Detailed systems specify their update cadence, input snapshot timing, allowed elapsed interval, accuracy and ordering. A frame is not a universal simulation tick. Scheduler work must be bounded, instrumented and independent of per-eye rendering. No fixed tick rate is imposed before real workload measurements.

## Deferred simulation

A state owner records its last successfully processed simulation timestamp or equivalent interval marker. On activation, process the interval from that marker to the target simulated time using the system's deferred model and required historical inputs. Generation initializes the timestamp according to the system specification; whether newly generated objects have pre-existing age/history is a feature-level choice. No automatic aging from an arbitrary global epoch.

Deferred models MUST define inputs, dependencies, approximation and error/behavior tolerances, interval boundaries, order of coupled changes, and handling of missing history. Do not blindly replay every frame or every small time step over months. Where decay, power and weather interact, define historical dependency summaries or a jointly scheduled ordered catch-up contract. Do not imply that independently evaluating the same elapsed time yields coherent results. Unvisited regions do not require detailed simulation or a full generated object record. Inactive zombie behavior, if implemented, can use bounded deferred changes such as damaged doors/windows; no general autonomous environment simulation is assumed. Encountered survivors may be assigned an explicit simplified background model; transitions between full and background simulation must not double-count time.

Commit deferred changes and interval markers together. A retry must not apply an interval twice. Cross-region effects and entities that migrate need defined transfer ownership and durable identity. Missing required input or save-write failure leaves the last consistent state intact and reports the failure; avoid partial mutation. Deferred work can be split into resumable bounded jobs if justified; any intermediate checkpoint semantics must be explicit.

## Save model

Ownership: [Persistence & Storage Developer](agents/persistence.md) owns shared save coordination, format and storage infrastructure; [Game Runtime Developer](agents/runtime.md) owns lifecycle scheduling and safe checkpoint/restore timing. State owners retain authoritative domain state, snapshot/restore semantics and deferred rules. UI retains presentation and sandbox presets. See [developer registry](developers.md) for coordination.

Use a logical portable save envelope, independent of browser storage technology. It identifies the world/save, exact game release/commit and format version, required data/content pack IDs and hashes, simulation time, authoritative state records and any metadata required for safe regeneration. The eventual serialization format is not selected. State owners provide coherent snapshot/restore contracts; a save coordinator captures a consistent checkpoint across owners at a defined revision/time. Keep baseline content and transient runtime resources out of the save unless indispensable. Persist state changes and identities of all materialized content, including durable absence where needed.

Browser storage is a convenience for autosave; user-exported files are the portable recovery path. Import validates envelope, size, schema, references, version and pack availability before replacing a current world. Do not execute imported data, allow arbitrary file paths or trust decompressed sizes. Incompatible versions should be rejected with actionable version/pack information; migration is optional, not a release gate. A failed import cannot overwrite the current save. Detect quota errors and interrupted writes, preserve the previous valid checkpoint, and expose export/recovery options. Retain historical releases and matching data packs as distribution policy, not as an automatic consequence of Git commits.

## Acceptance examples

- First activation generates a cabinet and a bottle; unload, save/restart and reload yield the same identities and placement unless changed by valid operations.
- Move the bottle to a different region, destroy it, and return to the cabinet: no duplicate or respawn. An empty generated region also stays empty unless a defined behavior changes it.
- Pause or close for 72 real hours: no game-time progression. Advance six simulated months elsewhere and return: deferred decay runs once with the correct interval and inputs.
- Inject a failure between catch-up calculation and durable commit: restore the old state and marker; retry gives one committed result. No active system observes half-applied changes.
- Transition an encountered survivor between active and simplified processing; each elapsed interval is owned once.
- Export/import into another browser installation using the matching version and packs; reject a wrong version or corrupt/missing pack without destroying a valid existing save.

These are prospective tests, not claims of implemented functionality.
