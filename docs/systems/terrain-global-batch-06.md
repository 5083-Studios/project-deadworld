# Global terrain ingestion — batch 06

Status: converted, locally verified and uploaded. All 21 Git blob IDs and sizes match original files. Global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: d2e53e442f25ecbe0145d7a73fccb6eb629da5c2b8f7ab684e8c9d7cc6afca9a.

20 distinct 15° × 15° tiles: 16 complete the 30°–45° N band (180° W–0° and 120°–180° E); 4 cover 45°–60° N, 0°–60° E. No overlap with prior 80 tiles. 259,200,000 source pixels; 4,500 one-degree blocks (2,331 fine, 2,169 deep); 1,492,089 records; 5,968,356 binary bytes; 1,231,975 manifest bytes. Used exact converter extracted from batch 01 ZIP. Source grid and valid elevations, block offsets/counts/extents, per-block min/max, binary SHA-256 and ZIP CRC verified. Flat ZIP contains 20 binaries and unique batch-06-manifest.json.

Cumulative: 100/288 tiles, 8,980,964 records, 35,923,856 binary bytes. All 21 batch 05 Git SHA-256 blob IDs and sizes match original ZIP; canonical directory has 80 binaries and 5 manifests. Deployed HTTP not tested.

No runtime, main or shared contracts changed. Global 80 MB target not yet verified; seams, poles, coast classification and bounded streaming remain pending. Context: AGENTS, registry, role, batch 05 report, exact converter from original ZIP, prior batch manifests, issue list and GitHub directory metadata; conservatively under 20k retrieved tokens. See #6.
