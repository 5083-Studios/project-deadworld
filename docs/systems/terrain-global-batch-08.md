# Global terrain ingestion — batch 08

Status: converted and locally verified; batch 06 upload verified; batches 07 and 08 awaiting owner upload. Global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: 2d1bff5e76f6442609f2ee22e7aaac4968c8593718824ee9d9a6b9fdcb5ab2ae.

20 distinct 15° × 15° tiles cover portions of 60°–75° N (30°–180° E and 150° W–0°). No overlap with prior 120 tiles. 259,200,000 source pixels; 4,500 one-degree blocks (4,189 fine, 311 deep); 1,433,231 records; 5,732,924 binary bytes; 1,237,304 manifest bytes. Used exact converter extracted from batch 01 ZIP. Source grid, valid elevations, source hashes, block offsets/counts/extents, per-block min/max, binary SHA-256 and ZIP CRC verified. Flat ZIP contains 20 binaries and unique batch-08-manifest.json.

Cumulative: 140/288 tiles, 12,142,152 records, 48,568,608 binary bytes. Previous totals and uniqueness independently checked against all seven local manifests. All 21 batch 06 Git SHA-256 blob IDs and sizes match original ZIP; canonical directory has 100 binaries and 6 manifests. Batch 07 absent from canonical directory at inspection, owner advised to upload both batches 07 and 08. Deployed HTTP not tested.

No runtime, main or shared contracts changed. Global 80 MB target not yet verified; seams, poles, coast classification and bounded streaming remain pending. Context: AGENTS, registry, role, batch 07 report, exact converter from original ZIP, prior batch manifests, issue list and GitHub directory metadata; conservatively under 20k retrieved tokens. See #6.
