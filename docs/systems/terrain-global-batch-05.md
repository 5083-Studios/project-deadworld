# Global terrain ingestion — batch 05

Status: converted, locally verified and uploaded. All 21 Git blob IDs and sizes match original files. Global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: 787a9a6fbe72507798d0899463b77f534501614fdb3de3d3a680f195be202c75.

20 distinct 15° × 15° tiles: 12 complete the 15°–30° N band (180° W–0°); 8 cover 30°–45° N, 0°–120° E. No overlap with prior 60 tiles. 259,200,000 source pixels; 4,500 one-degree blocks (2,627 fine, 1,873 deep); 1,982,953 records; 7,931,812 binary bytes; 1,234,760 manifest bytes. Exact batch 01 converter verified byte-identical before use. Source grid and valid elevations, block offsets/counts/extents, per-block min/max, binary SHA-256 and ZIP CRC verified. Flat ZIP contains 20 binaries and unique batch-05-manifest.json.

Cumulative: 80/288 tiles, 7,488,875 records, 29,955,500 binary bytes. All 21 batch 04 Git SHA-256 blob IDs and sizes match original ZIP; canonical directory has 60 binaries and 4 manifests. Deployed HTTP not tested.

No runtime, main or shared contracts changed. Global 80 MB target not yet verified; seams, poles, coast classification and bounded streaming remain pending. Context: AGENTS, registry, role, batch 04 report, exact converter from original ZIP, prior batch manifests, issue list and GitHub directory metadata; conservatively under 20k retrieved tokens. See #6.
