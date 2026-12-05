# Sandbox initialization UI

Status: implemented for issue #1; ADR-004, R-03, R-07, F-01/F-03. Browser and headset smoke tests pending.

## Ownership and contract

UI owns draft values, schema validation, named browser presets and presentation. Runtime owns the finalized configuration and startup gate. Each module owns its field definitions and semantics. Register its exported definitions in src/ui/sandbox-options.js under a group; see commented examples. Group IDs and field suffixes use lowercase ASCII letters, digits, underscores and hyphens, starting with a letter. Fields have globally unique group.option IDs, label, description, type and default, optional units and constraints. Types: boolean, number (finite, optional min/max/step), text (optional minLength/maxLength), select (nonempty unique string-valued choices). No root-level fields. Invalid schemas fail initialization.

sandboxSchema.definitions is the read-only presentation schema; defaults() creates a new draft; finalize(draft) rejects missing, extra or invalid fields and returns a frozen scalar object; validateFinalizedConfiguration(snapshot) returns a strict boolean. Composition passes the validator to createWorld and wires runtime.startGame, isStarted, isDebugEnabled, getConfiguration and debugTeleport to presentation. Modules receive finalized values through explicit dependency wiring, e.g. snapshot['debug.enabled']; runtime.getConfiguration() is null before Start. No live editing, global service locator or gameplay rule in the UI.

## Lifecycle and presets

Startup overlay blocks the existing desktop controls until runtime accepts Start. Options edits the draft without starting; Back retains edits. Debug defaults Off; On shows existing desktop diagnostics and runtime-gated XR HUD/commands. Off hides diagnostics and desktop development instructions, leaves Enter VR and Controls. Immersive XR has no DOM overlay. The current runtime does not expose an XR session query; desktop mirror visibility during immersive mode is not a new contract.

Named presets use localStorage keys with prefix deadworld.sandbox.preset.v1:. Save / replace explicitly overwrites a matching name. Import/export use versioned JSON {format:"deadworld-sandbox-preset",version:1,values:{...}}. Imported values must match the complete current schema; incompatible versions, missing/unknown fields, invalid values and oversized files are rejected before draft replacement. Browser storage failures report errors; download/import remain independent. Presets are not world saves. No automatic preset load; defaults on refresh. No multiplayer or live mutation.

The options screen uses a category navigation list on the left and a single selected group on the right (navigation wraps above on narrow screens). The first registered group is selected initially; switching groups or returning from Back preserves draft values. Field descriptions are native hover tooltips on labels and inputs and remain available through aria-describedby. Preset controls occupy a separate bottom section. Each registered field has a Reset to default icon button immediately to the right of its input; each group has a Reset group to defaults button affecting every field in that group. Both restore the current schema defaults (not the last loaded preset), update the visible controls immediately, retain unrelated draft values, and never write saved presets or start gameplay. Changes are included in subsequent explicit preset saves/exports and Start validation. Buttons have scoped accessible names and are disabled during asynchronous preset import with the other options buttons.

## Verification

Run node tests/sandbox-reset.test.mjs (DOM-double regression: all four field types, group isolation, checkbox label, finalized draft), node tests/sandbox-ui.test.mjs and node tests/runtime-startup.test.mjs. Serve the root over HTTP for desktop checks and HTTPS on Quest. Check idle startup (no clock/movement), options/back, all field types with a test group, save/load, download/import, rejected import leaves draft, Start once, diagnostics on/off, controls and teleport feedback, Canvas fallback and repeated VR entry/exit. Pure schema/preset checks executed in JS isolate during implementation; browser/Quest and full runtime regression not executed in this session (no checkout).

Context manifest: AGENTS.md, architecture requirements/foundations/development/lifecycle/ADR-004 and developer registry, issue #1, main/startup/world interfaces, index/styles/UI modules and README. Conservative cumulative estimate under 40k tokens (tool outputs and authored code included). No gameplay rules modified.

Reset task: ADR-004, R-03, F-01; UI-only draft controls, no contract or persistence changes. Context: contributor guide, architecture baseline/developer registry/lifecycle/ADR-004, issue #1 and comments, main, startup menu, schema/options, index/styles, sandbox tests and this specification; conservative cumulative estimate under 35k tokens. Browser/Quest visual smoke checks pending.

Category layout task: UI-only changes to startup-menu.js, index.html, world.css and sandbox-reset.test.mjs; no schema/runtime/preset format changes. Regression covers initial category selection, switching and draft retention, icon reset and group isolation. Desktop/Quest visual checks remain pending.
