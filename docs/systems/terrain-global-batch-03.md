# Global terrain ingestion — batch 03

Status: converted, locally verified and uploaded. All 21 Git blob IDs and sizes match original files. Nested upload paths normalized to assets/terrain/global-v2; global runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface (DOI 10.25921/fd45-gt74, CC0-1.0). Archive SHA-256: 743fc7f7a1a90a0f59ba5f2a4cd1bcd5d0e5855d8be3f77050bd291e4e52ec0e.

20 distinct 15° × 15° tiles: 4 complete the 15° S–0° band (180° W–120° W); 16 cover 0°–15° N (60° W–180° E). No overlap with prior batches. 259,200,000 source pixels; 4,500 blocks (1,900 fine, 2,600 deep); 1,712,600 records; 6,850,400 binary bytes. Same batch 01 converter and provisional global-block-cells-v1 layout. Source grid and valid elevation checks, block offsets/counts/extents, binary SHA-256 and ZIP CRC verified. Distinct batch-03-manifest.json avoids overwriting earlier manifests.

Cumulative: 40/288 tiles, 3,564,545 records, 14,258,180 binary bytes. Batch 02 all 11 Git SHA-256 blob IDs and lengths match original local files; deployed HTTP availability not tested. Global target calibration, seam interpolation, polar sampling, coast classification and bounded runtime streaming remain pending. No runtime, main or shared contract changes. Context: AGENTS, developer registry, surface role, batch 02 report, converter, prior local manifests, issue list and GitHub directory metadata; conservatively under 15k retrieved tokens. See #6.
