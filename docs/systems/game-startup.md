# Game startup contract

Status: implemented on main (#1, #13, #18); full browser and headset acceptance pending. References: [ADR-004](../architecture/adr/004-modular-sandbox-configuration.md), F-01/F-03/F-06 and R-03/R-12.

UI owns the separate drafts, validation and screen flow: Start Game → Where and When → Sandbox Options → Character Creation → Play. Back retains drafts; only Play requests startup. Runtime owns the one-shot gate, character creation, finalized configuration and initial UTC simulation epoch. See [sandbox UI](sandbox-ui.md) and [character](character.md).

`runtime.startGame(snapshot, characterProperties, startSettings)` forwards to `src/startup.js`:
- `snapshot`: frozen, validated namespaced scalar configuration; sandbox presets contain only these fields.
- `characterProperties`: separate `{heightMeters}` payload, validated by Character's factory.
- `startSettings`: separate plain `{date:'YYYY-MM-DD', time:'HH:MM'}` object, UTC, strict real date and 24-hour time; omitted uses the scenario default. UI currently offers dates in 1991 and quarter-hour time choices; Runtime validates calendar syntax, not UI range. Location remains deferred.

On success `{ok:true}` publishes one immutable character/configuration and effective settings, then begins the clock at the selected epoch; menu time does not advance it. `getStartSettings()` returns the frozen effective date/time/epochMs (null before Start); `getDefaultStartSettings()` exposes the preview default. Invalid configuration, character or settings return `{ok:false,reason}` without starting. Repeat/reentrant starts are rejected. Runtime debug permissions remain separate from scenario settings. No save/restore or live configuration editing contract added.

Validate invalid dates/heights/configuration, default compatibility, UTC independence, navigation/draft retention, one-shot start and menu pause using `tests/runtime-startup.test.mjs` and `tests/sandbox-reset.test.mjs`. Issue reports describe isolated checks; native full browser/Quest verification was not independently run.
