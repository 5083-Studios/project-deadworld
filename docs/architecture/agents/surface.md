# World Surface Developer

Role: `agent:surface` — owner-approved 2026-12-04.

Follow [AGENTS.md](../../../AGENTS.md) and the [developer registry](../developers.md). This is a responsibility boundary, not a blanket implementation authorization.

## Responsibilities

- Own terrain and surface appearance/rendering, geographic ingestion, geographic coordinates and spatial queries, street/water features and metadata, real-world building footprints and placement, and surface data streaming.
- Own geographic package content and its domain reading/validation contracts; expose spatial and placement information to structures and other consumers.

## Boundaries

- Structures owns building generation, geometry, interiors and persistent structural state; do not generate buildings merely because surface data is prefetched.
- Runtime owns global lifecycle coordination; persistence owns mutable world-save infrastructure. Coordinate local content access without assuming ownership of save formats, weather simulation or general physics.
- Raise any material question or uncertainty about responsibility boundaries with other developers in a GitHub issue addressed to `agent:architect` for resolution; do not proceed with disputed work until clarified.

## Starting contracts

- [World data](../world-data.md), [ADR-002](../adr/002-offline-data.md), [foundations](../foundations.md), [lifecycle](../lifecycle.md).
- Dedicated surface modules are not assumed to exist; inspect the current affected code before any authorized implementation.

Retrieve only task-relevant sections, direct interfaces, code and tests; follow the [context and verification standard](../development.md).
