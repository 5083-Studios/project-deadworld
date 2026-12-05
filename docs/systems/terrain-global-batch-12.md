# Global terrain ingestion — batch 12

Status: converted and locally verified; batch 10 upload verified; batches 11 and 12 awaiting owner upload. Global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: 641ae69ab10da865bd26db84dacb52e1d2af82221ff7c3dd86802c0135b89ec9.

20 distinct 15° × 15° tiles: 12 complete 60°–75° S (180° W–0°); 8 cover 75°–90° S (0°–120° E). No overlap with prior 250 tiles. 259,200,000 source pixels, 4,500 one-degree blocks (2,565 fine, 1,935 deep), 443,865 records, 1,775,460 binary bytes, 1,235,143 manifest bytes. Exact batch 01 converter extracted and compared byte-for-byte with batch 11 converter. Source grid, elevations, source and archive SHA-256, block extents/offsets/counts/elevation extrema, binary SHA-256, and source/output ZIP CRC verified. Flat ZIP contains 20 binaries and unique batch-12-manifest.json.

Cumulative: 270/288 tiles, 16,535,508 records, 66,142,032 binary bytes and 16,643,069 verbose staging metadata bytes. Recomputed from all 12 local manifests; 270 distinct extents. Canonical GitHub directory contains 210 binaries and ten manifests, 60,837,336 payload bytes. All 31 batch 10 Git SHA-256 blob IDs and sizes match original ZIP. Batch 11 absent at inspection.

Remaining exact source tiles: N75E000, N75E015, S75E120, S75E135, S75E150, S75E165, and S75W015 through S75W180 in increments of 15 degrees. Total 18. All use ETOPO_2022_v1_15s_ prefix and _surface.tif suffix.

Remaining 13,857,968 bytes of 80 MB binary target; current binary plus verbose metadata already exceeds 80 MB, so compact runtime index and total storage calibration remain necessary. No runtime, main or shared contract changes. Seam interpolation, polar handling, coast classification and bounded streaming pending. Context: AGENTS, registry, role, issue list/comments, batch 11 report, original converter, prior manifests and directory metadata; under 30k retrieved tokens. See #6.
