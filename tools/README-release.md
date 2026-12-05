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
