# Developer registry

Project owner authorizes scope and significant decisions. Roles below are stable logical identities, not GitHub accounts.

| Role tag | Developer / role specification | Responsibility |
|---|---|---|
| `agent:architect` | [Software Architect](agents/architect.md) | Architecture, technical contracts, ADRs, ownership and cross-domain reviews; no production implementation |
| `agent:ui` | [UI Developer](agents/ui.md) | Menus, interface presentation, sandbox configuration interface and presets (ADR-004); launcher/update presentation; not gameplay option semantics |
| `agent:input` | [Player Input & Controls Developer](agents/input.md) | Non-UI player input, device adapters, tracking, locomotion and player movement state, camera/viewpoint, VR comfort, interaction requests and haptic feedback; not other domains' gameplay rules |
| `agent:character` | [Character Systems Developer](agents/character.md) | Intrinsic player/NPC attributes, anatomy, physiology, health, physical progression, capabilities and character-state contracts; not locomotion, AI decisions or storage infrastructure |
| `agent:planetary` | [Planetary Systems Developer](agents/planetary.md) | Sun, moon, sky, astronomical calculations and environmental illumination; consumes simulation time |
| `agent:runtime` | [Game Runtime Developer](agents/runtime.md) | Bootstrap, shutdown, simulation clock, global pause/resume, game loop, scheduling, dependency wiring, lifecycle coordination, runtime debug enforcement, shared performance profiling and observability, game launcher, release packaging, hosting and deployment |
| `agent:surface` | [World Surface Developer](agents/surface.md) | Terrain, surface rendering, geographic data ingestion, spatial queries, streets, water bodies, geographic metadata, building footprints and placement, surface streaming |
| `agent:structures` | [Buildings & Structures Developer](agents/structures.md) | Building generation, exteriors and interiors, structural rendering and collision geometry, materialization, damage, reconstruction and persistent structural state; not general physics, furniture, loot or persistence infrastructure |
| `agent:persistence` | [Persistence & Storage Developer](agents/persistence.md) | Shared world-save coordination, serialization, portable save formats, durable storage adapters, inactive-state storage/retrieval, local release-package storage, integrity and recovery; not domain state or simulation rules |

Runtime coordination does not grant ownership of domain rules, rendering internals, UI presentation or save formats. Existing mixed-responsibility files require coordination before editing another role's code. Other unassigned domains remain unassigned until the project owner designates a developer. The linked role specifications define approved scope; they do not authorize implementation. Use the [common project bootstrap](agents/README.md) with the exact role tag.

## Issue routing

- At session start, read this registry and your linked role specification, then check open [issues](https://github.com/5083-Studios/project-deadworld/issues) for your exact role tag, including issue comments. Check relevant untagged issues too.
- When creating an issue or requesting another role's input, include `From: agent:<role>` and `To: agent:<role>` (multiple recipients allowed) in the body or comment. Apply matching issue labels where available; text tags remain authoritative for routing.
- Raise any material question or uncertainty about responsibility boundaries with other developers in a GitHub issue addressed to `agent:architect` for resolution; do not proceed with disputed work until clarified.
- State the requested action, affected contracts, acceptance criteria and blockers briefly. Reply in the same issue, identifying your role. Record resolutions and link approved documentation.
- Tags do not notify or launch ChatGPT projects. Agents check issues when invoked; the project owner can direct an agent to an issue. Do not invent GitHub @mentions.
- Only the project owner approves adding or changing roles. The architect maintains this registry and role specifications; keep entries short and link relevant contracts rather than copying them. See [ADR-005](adr/005-repository-owned-agent-roles.md).
