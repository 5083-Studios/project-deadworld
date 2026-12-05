# Global terrain ingestion — batch 04

Status: converted and locally verified; batch 03 upload verified and paths normalized; batch 04 awaiting owner upload. Global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: dbaad6a27799f043c73cdfc51037865d3fa78d34d64092fbed02b89656b060bf.

20 distinct 15° × 15° tiles: 8 complete the 0°–15° N band (180° W–60° W); 12 cover 15°–30° N, 0°–180° E. No overlap with prior batches. 259,200,000 source pixels; 4,500 one-degree blocks (2,263 fine, 2,237 deep); 1,941,377 records; 7,765,508 binary bytes; 1,231,250 manifest bytes. Reused exact batch 01 converter and provisional global-block-cells-v1 layout. Source grid and valid elevations, block offsets/counts/extents, per-block min/max, binary SHA-256 and ZIP CRC verified. Flat ZIP contains 20 binaries and unique batch-04-manifest.json, to avoid nesting on upload.

Cumulative: 60/288 tiles, 5,505,922 records, 22,023,688 binary bytes. All 21 batch 03 Git SHA-256 blob IDs and sizes match original ZIP. Owner upload nested them under global-v2/global-v2; moved unchanged blobs to canonical directory in commit 524e0e6232c3d04f9d713e34459562620c9c21f7144b84c32ca2b4e6d0db2b3e. Verified canonical directory now contains 40 binaries and 3 manifests, no subfolder. Deployed HTTP not tested.

No runtime, main or shared contracts changed. Global budget calibration, seams, poles, coast classification and bounded streaming remain pending. Context: AGENTS, registry, role, batch 03 report, exact converter from original ZIP, prior batch manifests, issue list and GitHub directory metadata; conservatively under 20k retrieved tokens. See #6.
