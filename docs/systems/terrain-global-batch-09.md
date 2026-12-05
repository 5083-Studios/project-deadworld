# Global terrain ingestion — batch 09

Status: converted and locally verified; batch 07 upload verified; batches 08 and 09 awaiting owner upload at inspection. Global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: 05f2265dbf6f50450baf42988fb6fb44c22499aa1186db21562d0402d6cdf95a.

40 distinct 15° × 15° tiles: 2 complete 60°–75° N (180° W–150° W), 24 cover 75°–90° N, 14 cover 15°–30° S (30° W–180° E). No overlap with prior 140 tiles. 518,400,000 source pixels; 9,000 one-degree blocks (4,002 fine, 4,998 deep); 1,641,588 records; 6,566,352 binary bytes; 2,460,057 manifest bytes. Used exact converter extracted from batch 01 ZIP. Source grid, valid elevations, source SHA-256, block offsets/counts/extents, per-block min/max, binary SHA-256 and both ZIP CRC checks passed. Flat ZIP contains 40 binaries and unique batch-09-manifest.json.

Cumulative: 180/288 tiles, 13,783,740 records, 55,134,960 binary bytes. Previous totals and uniqueness independently checked against all eight local manifests. All 21 batch 07 Git SHA-256 blob IDs and sizes match original ZIP; canonical directory had 120 binaries and 7 manifests. Batch 08 absent at inspection. Owner advised to upload batches 08 and 09. Deployed HTTP not tested.

No runtime, main or shared contracts changed. Global 80 MB target not yet verified; seams, poles, coast classification and bounded streaming remain pending. Context: AGENTS, registry, role, batch 08 report, exact converter from original ZIP, prior batch manifests, issue list and GitHub directory metadata; conservatively under 20k retrieved tokens. See #6.
