# Global terrain ingestion — batch 10

Status: converted and locally verified; batches 01–09 present at canonical repository path by file count and total binary size; batch 10 awaiting owner upload. Global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: 017b945647b0eb2e2fc4182591aa2291a979f251332a6dc3cd2516060f7fbbf7.

30 distinct 15° × 15° tiles: ten complete 15°–30° S (180° W–30° W), twenty cover 30°–45° S (0°–180° E and 120° W–0°). No overlap with prior 180 tiles. 388,800,000 source pixels; 6,750 one-degree blocks (1,836 fine, 4,914 deep); 1,425,594 records; 5,702,376 binary bytes; 1,848,784 manifest bytes. Used exact converter extracted from batch 01 ZIP. Source grid, valid elevations, source SHA-256, block offsets/counts/extents, per-block min/max, binary SHA-256 and both ZIP CRC checks passed. Flat ZIP contains 30 binaries and unique batch-10-manifest.json.

Cumulative: 210/288 tiles, 15,209,334 records, 60,837,336 binary bytes. Previous totals and uniqueness independently checked against all nine local manifests. Canonical GitHub directory contains 180 binaries and nine manifests, with aggregate binary size 55,134,960 bytes, matching prior totals. Per-file Git hash comparison for batches 08 and 09 not yet performed. Deployed HTTP not tested.

No runtime, main or shared contracts changed. Global 80 MB target not yet verified; seams, poles, coast classification and bounded streaming remain pending. Context: AGENTS, registry, role, issue list, batch 09 report, original converter, local manifests and GitHub directory metadata; conservatively under 20k retrieved tokens. See #6.
