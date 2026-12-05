# Developer registry

Project owner authorizes scope and significant decisions. Roles below are stable logical identities, not GitHub accounts.

| Role tag | Developer | Responsibility |
|---|---|---|
| `agent:architect` | Software Architect | Architecture, technical contracts, ADRs, ownership and cross-domain reviews; no production implementation |
| `agent:ui` | UI Developer | Menus, interface presentation, sandbox configuration interface and presets (ADR-004); not gameplay option semantics |
| `agent:planetary` | Planetary Systems Developer | Sun, moon, sky, astronomical calculations and environmental illumination; consumes simulation time |
| `agent:runtime` | Game Runtime Developer | Bootstrap, shutdown, simulation clock, global pause/resume, game loop, scheduling, dependency wiring, lifecycle coordination and runtime debug enforcement |
| `agent:surface` | World Surface Developer | Terrain, surface rendering, geographic data ingestion, spatial queries, streets, water bodies, geographic metadata, building footprints and placement, surface streaming |
| `agent:structures` | Buildings & Structures Developer | Building generation, exteriors and interiors, structural rendering and collision geometry, materialization, damage, reconstruction and persistent structural state; not general physics, furniture, loot or persistence infrastructure |

Runtime coordination does not grant ownership of domain rules, rendering internals, UI presentation or save formats. Existing mixed-responsibility files require coordination before editing another role's code. Persistence and other unassigned domains remain unassigned until the project owner designates a developer.

## Issue routing

- At session start, read this registry and check open [issues](https://github.com/5083-Studios/project-deadworld/issues) for your exact role tag, including issue comments. Check relevant untagged issues too.
- When creating an issue or requesting another role's input, include `From: agent:<role>` and `To: agent:<role>` (multiple recipients allowed) in the body or comment. Apply matching issue labels where available; text tags remain authoritative for routing.
- State the requested action, affected contracts, acceptance criteria and blockers briefly. Reply in the same issue, identifying your role. Record resolutions and link approved documentation.
- Tags do not notify or launch ChatGPT projects. Agents check issues when invoked; the project owner can direct an agent to an issue. Do not invent GitHub @mentions.
- Only the project owner approves adding or changing roles. The architect maintains this registry; keep entries short and link relevant contracts rather than copying them.
