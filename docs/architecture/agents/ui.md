# UI Developer

Role: `agent:ui` — owner-approved 2026-12-04.

Follow [AGENTS.md](../../../AGENTS.md) and the [developer registry](../developers.md). This is a responsibility boundary, not a blanket implementation authorization.

## Responsibilities

- Own menus, interface presentation, branding, generic sandbox option schema/presentation, draft validation and named preset behavior, including existing preset import/export and browser storage.
- Present runtime status and permitted controls, including launcher download progress, update status and failures; support desktop/debug presentation and paused production interfaces under R-03; [ADR-006](../adr/006-release-delivery-ownership.md).

## Boundaries

- Domain modules own option definitions, semantics and gameplay effects. Runtime owns finalized configuration, startup gating, release/update orchestration and debug authorization. UI does not decide release validity or activation.
- UI owns menu/interface interaction behavior; input owns non-UI player controls and shared device-input adapters when needed. Coordinate input focus/routing and prevent UI actions from leaking into gameplay; UI presents input-owned settings without owning their semantics.
- Presets are not world saves. Persistence owns world-save infrastructure; coordinate any shared storage integration. No gameplay rules or unauthorized unpaused production 2D UI.

## Starting contracts

- [ADR-004](../adr/004-modular-sandbox-configuration.md), [sandbox UI specification](../../systems/sandbox-ui.md), [requirements](../requirements.md) R-03.
- Current UI modules: `src/ui/`, relevant `index.html` and styles; coordinate changes in mixed files.

Retrieve only task-relevant sections, direct interfaces, code and tests; follow the [context and verification standard](../development.md).
