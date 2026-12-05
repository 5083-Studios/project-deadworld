# ADR-005: Repository-owned agent roles

Status: Accepted — 2026-12-04 (project owner).

## Context and problem

Long-lived domain agents require stable, discoverable responsibilities. Duplicating detailed instructions in external AI projects risks drift and increases context usage. Persistence also needs an accountable owner independent of runtime scheduling and gameplay state.

## Alternatives

- Maintain role-specific external project instructions: simple initially, but duplicates governance outside Git and risks stale ownership.
- Centralize all role details in a single large instruction file: discoverable, but forces unrelated context on every task.
- Keep concise common bootstrap instructions and a repository registry linking individual role specifications: versioned, platform-independent and selectively retrievable.

## Decision and rationale

Choose the third option. Register the Persistence & Storage Developer as `agent:persistence`; preserve existing role tags and boundaries. Runtime owns lifecycle coordination; persistence owns shared save/storage infrastructure; gameplay modules retain their state and rules. The registry links each role specification, and root contributor instructions require agents to read their own specification at session start. Only the project owner may approve role additions or scope changes. The architect maintains the registry and specifications.

## Consequences and risks

External project settings need only a role identifier and common bootstrap instructions. Agents must have repository access; stale copies are not authoritative. Role files assign responsibility but do not authorize implementation, select technology or prove context compliance. Cross-domain changes still require coordination and applicable approvals.

Related: [developer registry](../developers.md), [agent bootstrap](../agents/README.md), [development standard](../development.md), [lifecycle](../lifecycle.md), [ADR-003](003-local-deferred-state.md).
