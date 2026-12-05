# Global terrain ingestion — batch 13

Status: converted and locally verified; batch 11 upload verified by matching Git blob hashes and sizes; batches 12 and 13 awaiting owner upload. Global runtime integration pending. Two source tiles are missing.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: a04a728ee4bc945398ca5f35b5b72bb8abb1810d4f0dd3e8a427298bd337dfe1.

16 distinct 15° × 15° tiles complete 75°–90° S. No overlap with prior 270 tiles. 207,360,000 source pixels, 3,600 one-degree blocks (3,588 fine, 12 deep), 421,932 records, 1,687,728 binary bytes, 989,182 manifest bytes. Reused original batch 01 converter byte-identical to batch 12. Source grids and valid elevations checked by converter, source file SHA-256 and CRC checked during reads, block offsets/counts/extents/elevation extrema and binary SHA-256 validated, output ZIP CRC passed. Flat ZIP contains 16 binaries and unique batch-13-manifest.json.

Cumulative audit across all thirteen local manifests: 286/288 distinct 15-degree extents, 16,957,440 records, 67,829,760 binary bytes and 17,632,251 verbose staging metadata bytes. Exactly two missing extents: south=60, west=0 and south=60, west=15. Required files ETOPO_2022_v1_15s_N75E000_surface.tif and ETOPO_2022_v1_15s_N75E015_surface.tif. No synthetic substitutions. Canonical branch directory contains 250 binaries and eleven manifests, 64,366,572 payload bytes. Batch 11 all 41 local Git blob SHA-256 values and sizes match repository listing. Batch 12 absent at inspection.

Binary headroom to 80 MB: 12,170,240 bytes. Binary plus staging metadata totals 85,462,011 bytes; compact runtime index required. No main, runtime or shared contract changes. Global seam interpolation, polar handling, coast classification and bounded streaming pending. Context: AGENTS, registry, role, issue list/comments, batch 12 report, original converter, thirteen local manifests and directory metadata; under 30k retrieved tokens. See #6.
