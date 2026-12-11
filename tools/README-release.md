# Release inventory generator (issue #7)

**Current staged build:** see [v3 publication and retention](#v3-publication-and-retention-issue-37). Older v1/v2 instructions are historical where superseded. Current main uses [ADR-009](../docs/architecture/adr/009-stable-release-entry.md) plus [ADR-010](../docs/architecture/adr/010-release-retention-and-activation.md); PR #40 merged for development, not production.

Status: implemented, verification pending. References: R-08/R-09/R-12/R-13, ADR-002/006, architect approval in issue #7.

## Historical v2 target (ADR-009 / issue #35)

The legacy build/serving instructions below record v1 behavior; use the v3 publication section and ADR-009/010 for current implementation. Do not publish partially migrated artifacts. Production publication remains unauthorized.

- Stage public launcher entry for releases/latest/index.html and historical routes; root and releases/ canonicalize after compatible worker bootstrap. Resolve deployment base correctly for nested paths. The public routes serve the shell, never raw unverified game index; internal release-content/<releaseId>/ serves immutable inventoried game bytes. Direct internal navigation is not a play entry.
- Write release-manifests/<releaseId>.json before advancing release-manifest.json; the historical manifest describes the same immutable inventory (sourceCommit provenance may differ between builds with identical bytes; retain the first published historical record). Serve exact historical manifest or authoritative 404/410 for absent/retired IDs; do not redirect manifest requests. Retain published historical manifests, content and matching optional pack artifacts until owner-approved retirement. Local staged origins must retain/serve the intended prior published releases across rebuilds for same-origin historical tests, without silently claiming unserved sibling directories are published. No overwrite of immutable objects. Publish content, historical manifest, compatible shell/worker, latest pointer last. All mutable shell, worker, manifest paths no-store/CDN bypass. Raw-source dev server stays separate.
- Windows launch must use an exclusive socket bind (no address reuse allowing duplicate listeners) before browser launch; fail with endpoint/port conflict guidance, do not kill other processes. Log checkout sourceCommit, staged manifest releaseId, actual listening endpoint and served manifest ID. Exercise both batch entries and deliberate double launch; stop prior listener and verify current staged/served IDs against checked-out commit.
- Acceptance: two successive committed builds at same origin, stable latest URL after Continue, reload/history/bookmarks and exact historical URL, two different concurrent game clients, malformed and confirmed absent vs offline historical IDs, no hard refresh/cache clear, legacy dw-pin migration, cold offline explicit selection, worker upgrade and debug/XR preservation. Reuse existing integrity, corruption, quota, interruption, save/preset and desktop/Quest gates. No production claim from local fixture.

## Legacy build and acceptance record

Run from a clean, immutable staging snapshot using Node:
```sh
node tools/release-manifest.mjs STAGING_ROOT inventory.json COMMIT_SHA manifest.json
node tests/release-manifest.test.mjs
```
The inventory is an explicit JSON array of required deployment-relative file paths, including index.html. The caller must audit the full runnable dependency closure and stage required data packs; this tool does not discover dependencies, copy files, check Git cleanliness, publish, or install. Optional geographic packs are independently versioned. Output must not already exist; do not write directly to a live manifest pointer.

Canonical identity is lowercase SHA-256 of UTF-8 JSON.stringify(files), with entries sorted by ASCII path and keys in order path, bytes, sha256. Paths use slash-separated ASCII segments beginning with a letter, digit, underscore or hyphen; subsequent characters may include dots, but not a trailing dot. Reject duplicates including case collisions, symlinks and non-regular files. Bytes are exact file bytes; hashes stream sequentially in 64 KiB chunks. Source commit is provenance, not part of content identity. Input staging must remain immutable throughout hashing.

Scope: generator and fixture tests only; no change to current local HTTP startup, storage, UI, deployment or gameplay. Missing/unsafe input fails before manifest writing. Acceptance: stable identity under reordered input, changed bytes change identity, expected digests and sizes, rejection of unsafe paths and missing files. Actual test execution, browser/worker feasibility, actual closure audit, deployment and Quest verification are pending. Context: AGENTS, registry, runtime role, architecture index/development/foundations/requirements, ADR-002/006, issue #7, index.html, main.js, README and targeted GitHub tool outputs; conservative estimate below 40k tokens, not tokenizer-measured. Shared interfaces and ADR coordination recorded in issue #7.

## Integrated release test

Status: owner approved integration before real-browser acceptance in issue #7. Build from a clean committed checkout (Node 22, Git), then use the localhost test origin (Python 3):

```sh
node tools/build-release.mjs ../deadworld-release
python tools/serve-release.py ../deadworld-release --port 8000
```

Open http://127.0.0.1:8000/ (not file://). The staged site has launcher.html renamed to index.html, its runtime/UI/storage module closure and scoped worker at the base; the original game index and runnable code/assets are under releases/<releaseId>/. No game composition before the verified pin. The existing raw repository index remains the direct development entry. The generated manifest is written last in the isolated stage, then the site directory is published to a new local path; the command refuses an existing output. The current full-world prototype requires the active star catalog, soil atlas and all 288 current terrain tiles (approximately 69 MB plus game code/textures), not the old regional pilot, terrain staging metadata or source archives. Terrain index hashes and total bytes are checked; this is the current playable scope, not a generic dependency discovery system. Reaudit when adding new asset types or paths. No domain content is changed.

Acceptance on a disposable origin:
1. Open the root; observe checking, download/verification, progress and Start/Options. Reload the root and check no immutable files are downloaded again; local verification still runs. Inspect the network panel.
2. Commit a small game-file change, build into a different directory, restart the test server at the same port with that output. Open the same root URL; verify new version, reuse of unchanged bytes and correct Start/Options. Preserve old release folders when testing simultaneous versions on the same origin.
3. Interrupt a changed download, retry; test explicit local fallback, missing/corrupt bytes, two tabs, quota and persistence of presets. Test the storage browser fixture on a separate disposable origin. A cold offline root is not implemented; only an already-loaded launcher can offer explicit local fallback. Do not use production player data for destructive test cases.
4. Inspect response headers: root, manifest, launcher modules and worker must have Cache-Control: no-store. Test real desktop and Quest 2/3 HTTPS origins; check service worker control and game rendering. Local server intentionally sends no-store for every response; production may cache immutable release files, but not the mutable shell/manifest/worker graph.

For a real publication, upload the complete new immutable releases/<releaseId>/ directory first, then the compatible mutable shell and worker, then atomically replace release-manifest.json last. Never overwrite an immutable release directory, retain previous releases and pinned clients, and configure CDN/navigation bypass and no-store on every mutable path. The local builder is a staging tool, not a host-specific deployment or CDN configuration. Production origin/provider and response headers remain unverified; do not serve the raw source repository as the release site.

Task: integrate the approved runtime/storage/UI APIs and stage a testable release without editing their domain implementations. References: R-01/02/08/09/12/13, F-03/05/08/10, ADR-006, issue #7 approval. Context: AGENTS, registry/runtime role/bootstrap, architecture index/relevant requirements/foundations/development, ADR-006, issue #7 handoffs, main/index/README, launcher and storage contracts, targeted runtime/asset paths, repository tree, UI fixture and terrain index contract. Estimated under 60k initial and 100k cumulative by conservative visible text count; not tokenizer-measured. Regression: node tests/release-build.test.mjs; node tests/release-manifest.test.mjs; node tests/release-launcher.test.mjs; node tests/release-loading.test.mjs; node tests/release-storage-telemetry.test.mjs. Real browser/Quest, production cache headers, cold offline root, and worker upgrade acceptance remain open.

## Source commit compatibility correction

Git sourceCommit is provenance only: preserve the full lowercase 40-hex SHA-1 or 64-hex SHA-256 Git object ID, never truncate or substitute it. Release IDs and file digests remain 64-hex SHA-256 with unchanged canonical encoding. This addresses the owner's Windows build failure in issue #7. Generator and runtime validation corrected, and regression fixtures extended (including SHA-256 Git checkout); persistence adapter and worker validation corrected as well. Owner reports local release flow working after these corrections; full browser, Windows and deployment acceptance remains pending. See [ADR-007](../docs/architecture/adr/007-verified-release-delivery.md).

## v2 pilot local build and serving (#35)

Build a fresh stage with `node tools/build-release.mjs NEW_OUTPUT_DIRECTORY [--retain-from PREVIOUS_V2_SITE]`. The generated root shell bootstraps the v2 worker, public nested shells use a relative deployment base, and immutable game bytes live under release-content. The local HTTP server serves the launcher for well-formed unpublished historical IDs so the exact manifest endpoint can return 404; it does not substitute a historical manifest. The batch launchers retain all previously published v2 history by copying and verifying the prior bound publication recorded in .deadworld-release-publication beside the repository. V1 staging directories are not automatically published as v2 historical releases. Do not delete the recorded prior stage before its successor is published. Existing historical records keep first-publication sourceCommit; latest pointer reflects the current checkout. Exclusive Windows socket binding rejects a second server, never kills it. Logs identify source commit and served release. No production host is configured; static hosting must implement equivalent public shell fallback and immutable content routing. Cold offline bootstrap, browser migration, BFCache, actual Windows and Quest acceptance remain outstanding.

Regression evidence: `node tests/release-build.test.mjs`, `node tests/release-launcher.test.mjs` and `python tests/release-server.test.py` passed on Node 22.16.0/Python 3.13.5 (exact committed code, Git SHA-256 blob-checked; fixture assets, Linux loopback). Full real-data build and browser/Windows/Quest acceptance remain pending. Retention currently copies and re-verifies prior historical content into the new stage; disk and staging cost grows with published history. No automatic retirement or deletion of user data.


## v3 publication and retention (issue #37)

ADR-009 stable routing stays unchanged. Use the usual Windows init_server.bat or init_server_debug.bat after stopping the previous server. They continue to stage fresh directories, carry all previously published historical inventories/content from the recorded successfully bound site, and use the exclusive listener plus expected-previous record check. The v3 builder automatically advances the generation of the prior pointer (including identical republish or intentional rollback); first publication on a new origin or from a pre-v3 stage without a generation starts at 1. A malformed/missing generation on a known v3 prior stage or a non-increasing explicit generation fails. Do not reset or delete .deadworld-release-publication or its referenced stage on the same v3 browser origin. The previous pointer is authoritative, not time, commit order or hash.

Manual staging (new output each time):
```sh
node tools/build-release.mjs ../deadworld-v3-A
node tools/build-release.mjs ../deadworld-v3-B --retain-from ../deadworld-v3-A
python tools/serve-release.py ../deadworld-v3-B --port 8000
```
An external publisher may pass `--generation N` for a positive safe-integer value allocated from its serialized durable latest pointer, greater than any prior publication. Generation exists only on root latest pointer; historical manifest/inventory and SHA-256 release identity unchanged. Stage complete files and immutable historical manifests before compatible shell/worker, advance pointer last. Local bind records successful publication, preventing stale concurrent staged candidates from serving. Logs include generation. No production deployment mechanism added. Old browser namespaces and previously staged directories are untouched; no migration, no automatic deletion. Pre-v3 published historical bytes remain available as archives but are not guaranteed compatible with v3 startup/Settings or activation; do not republish pre-v3 runtime as latest under v3. Use a disposable origin for initial integration tests; confirm any deliberate historical test records in old namespaces with owner before switching the existing origin.

Game inventory includes immutable menu management, activation module, adapter and SHA dependency, retains all current vegetation/terrain assets and integrity checks. Shell closure unchanged except v3 handshake. Browser-local GC is separate from server-side publication history. Native Node fixture passed on verified copies; real full game build, Windows and browser/Quest acceptance outstanding.


## Integrated #37 acceptance checklist (owner test)

Initial candidate `480ae2be` included Runtime, UI and Persistence fixture reconciliation. Owner confirmed manual checks and targeted final retests at `8d5c4ac`; PR #40 merged at `ec39905`. See [#37 closure](https://github.com/5083-Studios/project-deadworld/issues/37#issuecomment-7638437474). The following checklist remains for regression and target-origin verification; it is not complete native/browser/Quest acceptance or deployment authorization.

On a clean checkout of main, run these focused commands using Node 22 and Python 3:

```sh
node tests/release-manifest.test.mjs
node tests/release-build.test.mjs
node tests/release-launcher.test.mjs
node tests/release-activation.test.mjs
node tests/game-release-management.test.mjs
node tests/release-loading.test.mjs
node tests/purge-settings.test.mjs
node tests/startup-menu-entry.test.mjs
node tests/release-storage-retention.test.mjs
node tests/release-storage-telemetry.test.mjs
node tests/release-storage-download-lock.test.mjs
node tests/release-storage-offline-shell.test.mjs
python tests/release-server.test.py
```

For the real service worker/Web Locks fixture, run `node tests/release-storage-download-browser.mjs`, open the disposable localhost URL it prints, require PASS, and stop the fixture. These tests include mocked storage/worker scenarios as well as actual Node/Git and browser paths; passing Node fixtures alone is not browser acceptance.

For full-game acceptance, use a new disposable localhost port and new staging directories, not the normal batch publication record or existing browser origin. Do not clear any browser storage or delete prior publication directories. Stop the test server between publications. A is the v3 Runtime source revision before the UI reconciliation; B is the merged v3 main revision (or the exact accepted revision `8d5c4ac9b685ec6e669b3f6dd54bb3356e923096c2c05d1af206c4482e443a98` for historical reproduction), with distinct runnable inventory. Start from a clean working tree (do not discard local changes).

```sh
git fetch origin
git switch --detach 12a68917b7f591cb4d71321f28ac089a88fd706e9f5c23c2356b780e8e9c5409
node tools/build-release.mjs ../deadworld-37-accept-A
git switch main
node tools/build-release.mjs ../deadworld-37-accept-B --retain-from ../deadworld-37-accept-A
python tools/serve-release.py ../deadworld-37-accept-A --port 8001
```

Ensure main is current with the intended remote revision before staging B; do not discard local changes. Use a fresh unused port/directory names if the examples already exist. Save the logged release IDs A and B and generations. Use the same test origin for the following sequence.

1. Open http://127.0.0.1:8001/ and Continue to A's main menu. Verify public URL ends in /releases/latest/index.html; no activation token remains. Close the game tab.
2. Stop the A server (Ctrl+C); run `python tools/serve-release.py ../deadworld-37-accept-B --port 8001`. Open the same URL. Cancel B before Continue if offered, then retry; verify no silent downgrade. After B Continue, verify main menu, no activation failure warning, latest URL unchanged, Settings rendering group available, and Purge old versions hidden if no deliberate history.
3. Open /releases/<A releaseId>/index.html explicitly. Verify historical flag and latest link, exact A identity and Continue. Close its tab or keep it open to exercise live protection. Return to latest B and Settings; A must be listed. Cancel a purge confirmation; A stays listed. Confirm individual purge; A disappears from deliberately retained list; protected bytes may remain. Open A again by exact URL and verify deliberate retention is restored. Deliberately visit /releases/<B releaseId>/index.html too; B is historical AND latest. Back at B latest, verify both list entries and also-latest label, confirm Purge all, verify per-ID outcomes remain visible inside the group until Settings reopens and B still works. Reopen Settings and verify the group hides only when confirmed empty.
4. Verify refresh/back/forward return to validation, two tabs can use distinct releases, Play still starts the vegetation-enabled game and graphics/preset settings are unchanged by purge. For offline test, first let the compatible online launcher finish capturing its shell. Retain A deliberately again; close game tabs; stop server; open latest and exact historical A URLs. Require offline disclosure and explicit selection/Continue, never substitute another release for A; historical offline validation must hide the latest link and show a single release ID. Reconnect and verify fresh online discovery. A missing or evicted offline shell must report failure, not silently claim success. For production/Quest acceptance, repeat relevant checks on the target secure origin and hardware.
5. Check actual retention metadata via the existing public storage API if needed; do not infer reclaimed bytes from disappearance in Settings. The regression fixtures separately exercise failed activation writes, generation ordering/rollback, quota, concurrent installs, shared blobs and disconnected grace. A manual cancellation is not evidence of a failed durable activation write.

Report the checkout SHA, logged IDs/generations, browser/device, PASS/FAIL for the native fixture and each relevant scenario, and any console errors (omit reservation tokens). The old development origin remains untouched; obtain owner disposition for any deliberately retained old-namespace records before switching it to v3.

Runtime acceptance session: at source revision 480ae2be, compared build/manifest/test Git SHA-256 blob IDs and reran native Node 22.16.0 build regression successfully. Also transferred exact Git-blob-verified game-release-management/activation source and tests and passed both native Node fixtures (real MessageChannel for activation, mocked worker/storage). Current environment git ls-remote fails DNS; minimal Chromium localhost navigation was attempted and returned ERR_BLOCKED_BY_ADMINISTRATOR, so full game and real worker acceptance cannot be completed here. Remaining native fixture suite and Windows/Quest checks are not newly verified by Runtime in this session; prior agent mock verification remains evidence only. No production code changed in this acceptance pass. This was a pre-merge test record. Owner subsequently authorized development merge and closure; production gates remain.
