# Global terrain ingestion — batch 11

Status: converted and locally verified; batches 08 and 09 upload hashes checked; batches 10 and 11 awaiting owner upload. Global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: af1d2c982b10f33392708161ab994c63158029e4dff3e5adafd1fd17d68d9cfc.

40 distinct 15° × 15° tiles: four complete 30°–45° S (180° W–120° W), 24 cover 45°–60° S, twelve cover 60°–75° S (0°–180° E). No overlap with prior 210 tiles. 518,400,000 source pixels; 9,000 one-degree blocks (2,271 fine, 6,729 deep); 882,309 records; 3,529,236 binary bytes; 2,463,329 manifest bytes. Exact batch 01 converter extracted and compared with batch 10 converter. Validated source grid, elevations, source SHA-256, complete block extents, offsets/counts, elevation extrema, binary SHA-256 and source/output ZIP CRC. Flat ZIP contains 40 binaries and batch-11-manifest.json.

Cumulative: 250/288 tiles, 16,091,643 records, 64,366,572 binary bytes. Prior totals independently recomputed from ten local manifests. Canonical GitHub directory contains 180 binaries and nine manifests (55,134,960 binary bytes). Compared batch 08/09 file sizes and Git SHA-256 blob IDs with original ZIPs (62 files); batch 10 not present at inspection.

Remaining exact source tiles: N75E000 and N75E015 (60°–75° N, 0°–30° E); S60W015 through S60W180 at 15° longitude increments; S75E000 through S75E165 and S75W015 through S75W180 at 15° increments. All names use ETOPO_2022_v1_15s_ prefix and _surface.tif suffix. The two northern tiles were skipped in earlier batches; this follows actual manifest extent inventory rather than assumed sequential coverage.

No runtime, main or shared contract changes. Remaining binary budget 15,633,428 bytes, excluding metadata. Compact runtime index, global budget validation, seams, poles, coast classification and bounded streaming remain pending. Context: AGENTS, registry, role, issue list and comments, batch 10 report, original converter, ten prior manifests and GitHub directory metadata; under 30k retrieved tokens. See #6.
