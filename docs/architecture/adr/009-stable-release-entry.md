# ADR-009: Stable public release entry and verified client activation

Status: Accepted — 2026-12-10 (project owner; [issue #35](https://github.com/5083-Studios/project-deadworld/issues/35) and subsequent architecture approval). Supersedes [ADR-007](007-verified-release-delivery.md). Initially authorized on surface/vegetation-pilot; subsequently merged to main in [PR #38](https://github.com/5083-Studios/project-deadworld/pull/38). **Amended by [ADR-010](010-release-retention-and-activation.md)** for publication generation, successful activation acknowledgement, retention/GC, latest offline fallback and incompatible namespace migration. Stable routing and all non-conflicting invariants remain accepted. No production deployment authorized.

## Context and alternatives

Issue #35 confirmed two independent defects: concurrent Windows listeners served a stale manifest; refreshing an old internal pinned URL bypassed current release discovery. A hash in the ordinary browser location conflates navigation intent with runtime identity.

- Keep exact pinned navigation: rejected; reload and bookmarks bypass discovery.
- Use mutable resource URLs or a global latest mapping: rejected; concurrent clients can mix releases.
- Separate stable public entry from immutable content, with a verified per-client pin: accepted. Retains native modules and same-origin storage without a new service or iframe.

## Decision

All paths below are relative to the deployment base, including subpath deployments.

| Path | Contract |
|---|---|
| / and /releases/ | Canonicalize to /releases/latest/index.html. |
| /releases/latest/ or /releases/latest/index.html | Latest-mode launcher; ordinary gameplay retains the latter URL. |
| /releases/<64 lowercase hex releaseId>/ or its index.html | Historical-mode launcher; canonicalize to its index.html, respect published identity. |
| Malformed ID or authoritatively confirmed unpublished ID | Canonicalize to latest, with a fresh latest check. |
| /release-content/<releaseId>/<path> | Immutable bytes only; never a public game entry. |
| /release-manifest.json | Current release pointer, always fresh online. |
| /release-manifests/<releaseId>.json | Exact historical manifest, independently verifiable; no mutable pointer substitution. |

- Every ordinary navigation, refresh, bookmark and history restore MUST reenter discovery and verification for its selected mode. Suspend restored gameplay before it can resume, including BFCache restores. Preserve allowlisted debug/XR parameters, not internal reservation tokens. A legacy game entry with dw-pin is ordinary latest intent. Outage, timeout, malformed response and ambiguous absence MUST NOT be treated as a confirmed unpublished historical ID. The launcher contract defines discovery and canonicalization.
- Runtime owns entry policy, publication, packaging, orchestration and the Windows launcher; Persistence owns storage, integrity, worker routing and pin lifecycle; UI owns presentation. [ADR-006](006-release-delivery-ownership.md) remains authoritative for ownership.
- Before game activation, require a compatible controlling worker, complete verified installation and a one-use activation reservation tied to the selected public entry and exact release. Transfer atomically to the resulting game client before serving game HTML. Remove the transient activation parameter before gameplay; subsequent navigation cannot reuse it. Active gameplay remains pinned; no polling or hot swap. Release client identity, not public URL, governs all release requests and retention. No unverified network fallback, mixed versions or release content served to an unpinned game client.
- Serve the exact verified release entry through the worker at the public URL with a minimal trusted activation envelope as specified in the [storage contract](../../systems/release-storage.md). Resolve document-relative resources against the immutable content directory; verify module, CSS, asset and dynamic-fetch closure and deployment-subpath behavior. The stored inventory bytes and their SHA-256 identity are never rewritten. The trusted routing envelope is not itself an inventory file.
- v1 manifests retain schemaVersion, releaseId, sourceCommit, entryPath and files. Identity is SHA-256 of UTF-8 JSON.stringify of the ASCII-path-sorted file array with key order path,bytes,sha256. SourceCommit is provenance only (full lowercase 40- or 64-hex Git object ID). Hash exact decoded file bytes; independently reject unsafe paths, invalid lengths/digests, identity mismatch and unexpected redirects. No schema/identity change is needed.
- Publish complete immutable content and historical manifest before compatible shell/worker, then atomically advance the latest pointer last. Retain all published historical manifests and matching content/data artifacts until an explicit owner-approved retirement policy; retain releases needed by active clients regardless. Local automatic-latest retention is bounded; deliberately retained historical releases follow ADR-010. Local retention is distinct from published availability. Independently version optional geographic packs per ADR-002.
- Mutable launcher, manifest lookup, worker and dependency paths MUST bypass browser/edge stale caches (no-store, CDN bypass). A separately retained compatible launcher shell MAY bootstrap an offline attempt after network failure, never certify latest. Latest mode prefers the complete verified last successful activation, otherwise a verified recovery candidate, explicitly disclosed as unconfirmed latest; historical mode may offer only the exact requested locally verified release, or block. See ADR-010. Recheck completeness on selection. No silent downgrade or substitution. Cold offline entry is a migration acceptance gate, not existing functionality.
- Keep the verified storage commit model, digest/size reuse, bounded sequential transfers, Web Locks and dedicated Cache Storage namespace. Interrupted or failed installs MUST preserve existing valid installations; missing/corrupt bytes fail closed or are repaired against the same manifest. Preserve saves and presets. HTTPS is the production trust boundary; hashes are not signatures against a compromised origin.
- Preserve explicit Continue, immutable UI snapshots and retry/cancel/offline commands. Verified progress includes reused bytes; network telemetry excludes them, clears stale rates and estimates transfer only. Game startup/debug authorization remains separate from delivery readiness.
- Windows local server MUST bind exclusively before opening the browser; occupied port fails clearly without killing another process. Report checkout sourceCommit, staged/served releaseId and listening endpoint. The independent port fix need not wait for worker migration.

## Migration and consequences

**Historical v2 migration plan:** the owner subsequently waived v1 migration for development; ADR-010 supersedes incompatible v2 migration requirements with isolated v3 namespaces, untouched legacy caches and explicit owner disposition. The original plan below is retained for traceability, not current implementation instructions.

The existing v1 worker intercepts all releases/ URLs and derives release identity from the client URL. A v2 routing handshake and backward-compatible migration are required; preserve v1 committed records and live v1 pins and route legacy subresources only for their already-active clients. Do not activate new public routing against a v1 worker. Upgrade/recover through deployment-root bootstrap; a stale v1 controller can intercept a direct public URL before the new shell loads, so verify recovery and clearly disclose any unavoidable first-upgrade limitation. No destructive origin reset or cache-clearing instruction. No mixed-protocol publication.

Persistence implements the routing/activation contract first, with mocked and real-browser fixtures; Runtime implements the launcher and publication consumer second (exclusive bind may proceed independently); UI adjusts presentation third. Integrate only after compatible worker and runtime are ready. The architecture adds a narrow routing protocol, not game-system dependencies.

## Validation

Original #35 acceptance gate (historical issue tracking; retain the applicable technical checks, not a requirement to reopen a closed development issue): the Windows two-launch conflict, two committed releases on the same origin, reload/bookmarks/history/BFCache, independent latest/historical tabs, legacy pin/worker recovery (as applicable under ADR-010), historical publication/absence/outage, offline exact selection, corrupt/evicted data, worker upgrade/restart, one-use reservation replay, concurrent installs/prune, debug/XR flags and save/preset survival pass. Test all resource references including dynamic fetch and subpath deployments. Run normal and debug batch paths; record actual served IDs and browser evidence. Retain ADR-007's outstanding desktop/Quest 2/3, cold offline, memory/time, production header/CDN and hosting acceptance gates; no production readiness implied.

## Related contracts

[Launcher](../../systems/release-launcher.md), [storage](../../systems/release-storage.md), [build/hosting](../../../tools/README-release.md), [ADR-006](006-release-delivery-ownership.md), [ADR-002](002-offline-data.md), [ADR-004](004-modular-sandbox-configuration.md).
