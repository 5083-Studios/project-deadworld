# ADR-004: Modular sandbox configuration

Status: Accepted — 2026-12-04, project owner.

## Context

Players configure a new world before gameplay. Independent system developers must be able to expose options without requiring UI changes or knowledge of unrelated systems. See [foundations](../foundations.md), [lifecycle](../lifecycle.md) and [development standard](../development.md).

## Decision

- Each module owns its option definitions. Expose them through a shared schema-driven contract with stable namespaced identifiers, types, defaults, descriptions, applicable units and validation constraints. Composition connects definitions to the generic UI without importing private gameplay internals.
- The UI owns player interaction, not gameplay behavior. Validate and finalize the initial world configuration before gameplay starts; modules consume configuration through explicit read-only interfaces consistent with F-01. A centralized hardcoded catalog of gameplay rules is not required.
- Configuration MAY be modified during gameplay through authorized debug operations. Whether and how changes affect gameplay MUST be defined by the responsible module developer and approved by the project owner. Read-only consumption does not imply an immutable configuration for the entire session. No unrestricted shared mutation or universal live-update behavior is authorized.
- World-specific configuration MUST be included in portable saves. Restore and validate it before dependent gameplay initialization, consistent with the save compatibility policy.

## Alternatives and rationale

A hardcoded central menu would couple UI changes to each gameplay feature. Independent module-specific menus would duplicate interaction and validation. A shared schema-driven interface preserves ownership and bounds task context while enabling a consistent player experience.

## Consequences and validation

The UI developer owns generic option presentation and the shared configuration interface; gameplay developers own option semantics and effects. Coordinate bootstrap, persistence and cross-domain changes through GitHub Issues. Exact API, configuration state owner, debug mutation semantics per option, and future multiplayer authority remain implementation decisions to review; this ADR does not authorize code changes or mandate a registry framework.

Verify that a new module option appears without gameplay-specific UI code, invalid values cannot initialize a world, readers cannot bypass ownership, approved debug changes obey the module contract, and portable save/restore preserves world configuration. These are prospective acceptance checks, not implemented capabilities.
