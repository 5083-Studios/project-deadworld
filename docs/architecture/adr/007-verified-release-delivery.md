# ADR-007: Verified release delivery and startup

Status: Superseded by [ADR-009](009-stable-release-entry.md) — 2026-12-10. Historical decision: Accepted — 2026-12-05, by the architect under explicit project-owner delegation in [issue #7](https://github.com/5083-Studios/project-deadworld/issues/7#issuecomment-7444878044). Implementation and acceptance evidence are separate from this decision; no production host is selected.

## Context and problem

R-01, R-02, R-08, R-09, R-12 and R-13 require a browser-playable game with a fresh online entry, locally usable installed content, reproducible releases and bounded development. Direct static entry with mutable module URLs can start a mixed or stale release. ADR-006 assigns responsibility but does not select the mechanism.

## Alternatives

- Ordinary HTTP caching/version query strings: simplest, but insufficient to prove complete, consistent local installation and offline availability.
- Download a monolithic archive on every change: simple identity, but wastes bandwidth/storage and complicates native ES module serving.
- Immutable release inventory, verified local installation and separate launcher: allows deterministic identities, reuse, explicit failure handling and bounded role interfaces, with browser-storage/worker complexity.

## Decision

Choose the third alternative. Runtime owns release packaging, online discovery, download orchestration, activation and publication; persistence owns installation, storage integrity and recovery; UI owns presentation. Surface retains geographic content and pack semantics. ADR-006 remains authoritative for ownership.

- A generated deployment root MUST check the network manifest on every new launcher visit, including restored launcher pages. Mutable launcher/manifest/worker dependency paths MUST bypass stale browser and edge caches (`Cache-Control: no-store`, CDN bypass); an online check MUST NOT use a cached manifest. A successful check pins one release for the startup attempt. No hot updates during gameplay.
- v1 manifests contain `schemaVersion`, `releaseId`, `sourceCommit`, `entryPath`, and `files`. Identity is SHA-256 of UTF-8 JSON.stringify of the ASCII-path-sorted file array with fixed key order `path,bytes,sha256`. `sourceCommit` is provenance only (full lowercase 40- or 64-hex Git object ID). File hashes cover exact decoded bytes. Reject unsafe/ambiguous paths, invalid sizes/digests, identity mismatch and unexpected redirects. The generator and [storage contract](../../systems/release-storage.md) define exact encoding and limits.
- Immutable, deployment-base-relative `releases/<releaseId>/` URLs preserve the audited runnable dependency closure. Publish complete files first, compatible mutable shell/worker next, manifest pointer last. Never overwrite immutable content; retain releases required by existing clients and historical recovery. Optional geographic packs remain independently versioned under ADR-002; the current prototype's full-globe inventory is not a permanent requirement to download every future pack.
- Storage MUST independently verify bytes, reuse matching verified digest/size content where possible, publish only a complete committed installation, and protect existing valid installations on interrupted/failed updates. Storage and transfer resources MUST be bounded. Scoped module service worker and Cache Storage are the approved initial candidate, with Web Locks and a single commit record used in the current adapter; target-browser feasibility remains a verification requirement. No multi-entry Cache Storage transaction is assumed.
- Require a compatible controlling worker and verified release pin before game navigation. Preserve the pin token; release only abandoned reservations, never an active game's pin. Missing/corrupt release bytes MUST fail closed or be repaired and verified against the same release. No unverified network fallback or mixed versions. Save and preset storage MUST NOT be cleared by release maintenance. HTTPS is the production trust boundary; hashes do not protect against a compromised origin.
- If online discovery or install fails, a complete verified compatible local release MAY be offered explicitly, clearly marked not confirmed latest. Never silently downgrade. Recheck local completeness on selection. If none exists, block. Cold offline bootstrap remains unimplemented; preserve local HTTP development and explicit local-serving alternatives. Game Start/Options and debug authorization remain separate from delivery readiness.
- Use immutable replacement UI snapshots and explicit retry/cancel/offline commands. Verified bytes include reused assets and are not network speed or proof of commit. Optional measured decoded-payload transfer metrics exclude reused content; omit unavailable/stalled rates and clear stale values. ETA describes transfer only, never total verification/install time. Runtime owns version status; UI owns labels and formatting.

## Rationale and consequences

Separating release identity, install commit and activation prevents exposing partially installed content; content reuse avoids redundant transfer. A stable launcher and base-relative immutable paths work with static serving and project subpaths. Native ES modules and existing game startup can remain unchanged. Browser secure-context, Web Locks, service-worker lifecycle, quota/eviction and cache integrity introduce platform and performance risks. Large-pack verification, repeated reads and cache retention require actual Quest measurements rather than inferred limits. Provider selection, live publication and any incompatible worker/storage protocol change require separate review as applicable.

## Validation and status

Local integration was authorized before full browser acceptance for test releases only. Runtime reports owner confirmation of a working local release flow following provenance fixes ([issue #7 update](https://github.com/5083-Studios/project-deadworld/issues/7#issuecomment-7449995674)); this is not an independently reproduced or production verification. Keep the issue open until required desktop/Quest 2/3, fresh same-URL two-release, stale shell/worker, corrupt/missing bytes, interruption, quota, concurrent tabs/pins, worker upgrade, cold offline launch, save/preset survival, memory and production header/CDN checks are recorded. No provider migration or production readiness is implied.

## Related contracts

- [ADR-006 ownership](006-release-delivery-ownership.md), [ADR-002 world data](002-offline-data.md), [ADR-004 sandbox initialization](004-modular-sandbox-configuration.md).
- [Launcher orchestration and UI snapshot contract](../../systems/release-launcher.md), [local release storage](../../systems/release-storage.md), [release build and acceptance](../../../tools/README-release.md).
