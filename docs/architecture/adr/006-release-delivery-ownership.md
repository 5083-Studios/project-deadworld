# ADR-006: Release delivery ownership

Status: Accepted — 2026-12-05 (project owner). Ownership only; the subsequently approved mechanism is recorded in [ADR-009](009-stable-release-entry.md) (superseding [ADR-007](007-verified-release-delivery.md)), with retention and successful activation amended by [ADR-010](010-release-retention-and-activation.md). The original proposal is in [issue #7](https://github.com/5083-Studios/project-deadworld/issues/7).

## Context and problem

The game needs a consistent delivery and startup path across online updates and offline use (R-01, R-02, R-08, R-09). Hosting and release packaging had no assigned owner. Release activation, durable installation and UI presentation cross existing role boundaries.

## Alternatives

- Create a dedicated release/infrastructure role: isolates deployment but adds coordination and context overhead before the workload justifies it.
- Extend runtime and persistence ownership: keeps delivery and startup together, with local storage delegated to its existing specialist.

## Decision and rationale

Choose the second option. Extend the existing roles under ADR-005; retain all role identifiers.

- Runtime leads release delivery: launcher, release identity, packaging, hosting configuration, deployment, version verification, download orchestration and release activation policy.
- Persistence owns local release-package storage, storage integrity, atomic installation and recovery. Player saves and UI presets remain separate from replaceable game files.
- UI owns download/update progress and error presentation. Surface retains geographic pack content, format interpretation and streaming.
- Architect defines and reviews shared contracts and ADRs; the owner approves significant mechanisms and implementation scope.

This groups the delivery pipeline with startup and separates durable storage from orchestration. Release packaging MUST NOT transfer ownership of domain assets or logic.

## Consequences and risks

The current launcher and static hosting are not evidence of an implemented release system. Hosting/cache capabilities, storage feasibility, offline launch policy, release identity format, integrity mechanism and installation strategy require separate review; no provider, service worker, database or manifest design is selected here. Scope work into independently verifiable tasks and retrieve only direct contracts. A dedicated release role can be reconsidered if workload or context demands justify it.

Related: [developer registry](../developers.md), [runtime role](../agents/runtime.md), [persistence role](../agents/persistence.md), [UI role](../agents/ui.md), [ADR-002](002-offline-data.md), [ADR-005](005-repository-owned-agent-roles.md).
