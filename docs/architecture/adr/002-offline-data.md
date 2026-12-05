# ADR-002: Offline-first world data packages

Status: Accepted — 2026-12-04 (project owner)

## Context and problem
The entire Earth is the long-term map, but offline play and minimal external dependency are priorities (R-04, R-08, R-09). Raw data exceeds the preferred full download size; optimized size is unknown. Browser storage and headset secure-context support need verification.

## Alternatives
- Mandatory runtime third-party maps/weather: small install but external availability, policy, consistency and offline risks.
- Mandatory full-world package: simple runtime, potentially unacceptable download and device storage.
- Versioned local regional packages, optional complete collection and studio-hosted distribution: local runtime and flexible size, with ingestion/distribution overhead.

## Decision and rationale
Choose regional packages with optional full-world collection using identical local access contracts. Ingest bulk datasets outside gameplay. Keep immutable provenance and manifests; retain exact bytes for historical release recovery. Avoid committing large world packages to normal Git history. Browser local serving or installed packaging is the accepted offline direction, not a selected implementation. Prefer a full download if measured feasible under the owner's approximately 10 GB preference. No provider, compression, storage engine or file format is chosen.

## Consequences and risks
Requires an ingestion pipeline, package retention, attribution and missing-data behavior. License review and reproducible sample measurements are mandatory before distribution. Verify offline desktop and actual headset behavior, storage quota, package integrity and decode memory. Geographic coverage quality remains variable. Reversible distribution choice if package reader stays independent of delivery.

Related: [world data](../world-data.md), [requirements](../requirements.md).
