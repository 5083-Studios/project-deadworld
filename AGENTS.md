# Project Deadworld contributor guide

These instructions apply throughout the repository.

## Organize by responsibility

- Start at `src/main.js` and trace the affected feature before editing. Use native ES modules with explicit relative imports and file extensions.
- Keep simulation rules in `src/simulation/`, drawing and GPU resources in `src/rendering/`, interface behavior in `src/ui/`, and presentation in `styles/`. Keep assets grouped by type under `assets/` with their licenses.
- Give a new gameplay system a descriptive module. Give it a directory when it needs several related modules. Keep its rules, state, and public operations together.
- Use `src/world.js` for composition, lifecycle coordination and frame scheduling, not domain logic. When modifying a responsibility implemented there, prefer extracting the affected logic into its owning module rather than extending the mixed implementation. Coordinate cross-domain changes with Runtime, keep behavior outside the authorized task unchanged, and do not refactor unrelated code. Update the README when entry points, directory responsibilities, or run instructions change.

## Make systems work together

- Assign one owner to each piece of mutable game state. Other systems request changes through that owner's public operations. Pass dependencies explicitly and keep imports acyclic.
- Keep game rules independent of the DOM, WebGL, and controller APIs. Route desktop and XR input through the same gameplay operations. Have both renderers consume the same simulation results.
- Use direct calls when an action needs a result or a defined order. Use events for independent reactions to completed changes. Document cross-system event names, payloads, and the system that emits them.
- Make update order explicit wherever one system consumes another's output in the same frame. Keep elapsed real time separate from simulated calendar time. Name units and coordinate conventions at module boundaries.
- Give listeners, timers, and GPU resources a clear owner and cleanup point when their lifetime ends. Check repeated entry into and exit from XR when changing session-scoped resources.

## Keep changes reviewable

- Follow existing naming and formatting in the code you touch. Prefer readable functions and narrow interfaces. Introduce shared abstractions when multiple callers genuinely share behavior.
- Keep each change focused. Preserve existing controls and behavior outside its scope. Explain unusual constraints, units, and ordering assumptions near the code that relies on them.
- Run affected checks and serve the repository root over HTTP for a browser smoke test. Exercise the user action and its downstream effects. For shared rendering changes, check WebGL and Canvas. For XR changes, record whether a headset was tested.
- Add a focused regression test when existing checks would miss a fixed bug or a cross-system contract. State what was verified and what still requires manual testing.

## Architecture and task context

- Follow the accepted [architecture baseline](docs/architecture/README.md), including [requirements](docs/architecture/requirements.md), [foundations](docs/architecture/foundations.md) and [development standard](docs/architecture/development.md). Use the index to retrieve applicable system contracts and ADRs; do not load unrelated systems.
- Scope tasks to one independently verifiable outcome. Design the repository for models with 100,000-token windows; do not cap actual task context or omit necessary source inspection, reasoning, implementation or verification. Keep avoidable context overhead low and follow the [context design and actual-window warning rules](docs/architecture/development.md#context-budget).
- Significant architectural refactoring and shared-contract changes require explicit owner approval. Existing prototype deviations are tracked in the [rollout](docs/architecture/rollout.md); do not refactor unrelated code merely to align it with the baseline. Internal contract-preserving refactoring within the authorized task is permitted.

- For sandbox options, follow [ADR-004](docs/architecture/adr/004-modular-sandbox-configuration.md); modules own option semantics, and the UI consumes their definitions through the shared contract.

## Developer coordination

- At session start, read the [developer registry](docs/architecture/developers.md) and your linked role specification. Treat the current repository version as authoritative; do not load unrelated role specifications. Use role tags to route cross-domain requests and identify your replies. If required instructions are inaccessible, disclose the blocker and do not perform work whose authorization or scope cannot be verified.
- Check relevant open [GitHub Issues](https://github.com/5083-Studios/project-deadworld/issues) at the start of each work session. Use issues for cross-domain requests and architecture reviews; identify affected owners and contracts. Do not modify another developer's domain.
- Record decisions and resolutions in the issue; update authoritative repository documentation for approved decisions.
