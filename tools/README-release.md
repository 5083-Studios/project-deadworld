# Release inventory generator (issue #7)

Status: implemented, verification pending. References: R-08/R-09/R-12/R-13, ADR-002/006, architect approval in issue #7.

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

## Build identity migration (#36)

Runtime staging now calls the unchanged content digest `buildHash`. The v1 wire alias `releaseId`, paths and persistence protocol remain temporarily unchanged. A numbered build gets an immutable `buildId` of form `0.YYYY.MM.DD.NNNN`, UTC date of first registration and daily sequence 0001–9999. The registry maps hashes to IDs in both directions; identical content always reuses the first ID. Staging is not public publication and assigns no release version.

Optional file-backed registration: set `DEADWORLD_BUILD_REGISTRY` to the absolute path of an existing, single authoritative JSON file outside the checkout, initialized once with `{"schemaVersion":1,"builds":[]}`. All producers must use the same shared file on a filesystem supporting exclusive directory creation and atomic rename. Do not create independent registries or recreate a lost one. A locked/missing/corrupt registry fails the build; retry a busy lock, and only remove a stale lock after confirming no writer is active. Retain backups. No registry configured means an explicitly unnumbered development build; existing local launcher remains functional. The project-wide default allocation authority and final wire/worker/offline/UI migration require coordination in #36. This opt-in adapter does not establish a global authority by itself.

Regression: `node tests/build-identity.test.mjs`, `node tests/release-build.test.mjs`, `node tests/release-manifest.test.mjs`, `node tests/release-launcher.test.mjs`. No publication, storage implementation or UI changes. Context: contributor guide, registry/runtime role, development standard, ADR-006/007, launcher/storage contracts, build scripts and tests, #7/#35/#36; estimated below 50k visible tokens, not tokenizer-measured. Browser/Quest and cross-machine shared-filesystem tests remain outstanding.
