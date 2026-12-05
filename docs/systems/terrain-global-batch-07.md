# Global terrain ingestion — batch 07

Status: converted, locally verified and uploaded. All 21 Git blob IDs and sizes match original files. Global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Archive SHA-256: a630ae306061b3848596e87817766b8de83527485eb9d662e768c00ff1bb6eef.

20 distinct 15° × 15° tiles complete the 45°–60° N band (60°–180° E and 180° W–0°). No overlap with prior 100 tiles. 259,200,000 source pixels; 4,500 one-degree blocks (3,223 fine, 1,277 deep); 1,727,957 records; 6,911,828 binary bytes; 1,236,844 manifest bytes. Used exact converter extracted from batch 01 ZIP. Source grid and valid elevations, block offsets/counts/extents, per-block min/max, binary SHA-256 and ZIP CRC verified. Flat ZIP contains 20 binaries and unique batch-07-manifest.json.

Cumulative: 120/288 tiles, 10,708,921 records, 42,835,684 binary bytes. Previous totals independently recomputed from all six local manifests. GitHub branch tree at 5246cb177f877db7ca6531fcf4995ba9c8169e1729dbf278094b88dafcbbaa1d contains no batch 06 files; canonical directory contains 80 binaries and 5 manifests. Owner advised to upload both batches 06 and 07. Deployed HTTP not tested.

No runtime, main or shared contracts changed. Global 80 MB target not yet verified; seams, poles, coast classification and bounded streaming remain pending. Context: AGENTS, registry, role, batch 06 report, exact converter from original ZIP, prior batch manifests, issue list and GitHub directory/tree metadata; conservatively under 20k retrieved tokens. See #6.
