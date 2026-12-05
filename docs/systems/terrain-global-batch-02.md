# Global terrain ingestion — batch 02

Status: converted, locally verified and uploaded. All 11 Git SHA-256 blob IDs and lengths match original local files for batch 02. Global runtime integration is pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Owner-provided archive SHA-256: cc98f310812fbd1ceb293ed3a8897d376595187fd211df7b6c60faedc93ca29d.

Ten distinct 15° × 15° tiles, 15° S–0°, longitude 150° E–180° and 120° W–0°. No overlap with batch 01. 129,600,000 source pixels, 2,250 blocks (870 fine, 1,380 deep), 784,380 records, 3,137,520 payload bytes, 616,886 manifest bytes. Reused the exact batch 01 converter; all source grids, sample validity, block offsets, counts, elevations, output SHA-256 and ZIP CRC verified. Distinct manifest filename batch-02-manifest.json prevents overwriting batch 01.

| Tile | Bytes | SHA-256 |
|---|---:|---|
| N00E150 | 331732 | ec8a402e5aaf81ae7f7dba96178c3340d22a1c6ad98e444b3e3d456862427f45 |
| N00E165 | 227448 | 232d0be438f46f14d4b315c1ec63256633e8e58c9c11c2c3d1cd4419c448bcd2 |
| N00W015 | 72820 | d49e171d4903d40bfecb47ebfbecd663de2213c5642d6ac37c9b652a26294e06 |
| N00W030 | 8092 | 229f3556b0280c22b666b80092366314f9eaa973b3157604e8367a37ac6df5fe |
| N00W045 | 497148 | 463a4ff3e4ef247f143371946cba8d003a9852b6c20d6676b0daeed8c20d01e4 |
| N00W060 | 810000 | d5b879fa469d4bd5be6a703811d0b96807d461e6b22a52863015ebadd26f492f |
| N00W075 | 810000 | 8cf3feb8e2ef9b839358c907ccc5e91408231fcbf20983c4004823553a5b0d51 |
| N00W090 | 342520 | 5137e9dd42fe5570e26bef0da5b85c84894f56013fdd8acd5cae22c26f1b8231 |
| N00W105 | 26072 | 94ea4d7d0a3df81890f4b8c5468ef55213b9979155d0e3d9897759718b6b5a92 |
| N00W120 | 11688 | 2d871f97c77c19535523bef17709fa5ec7dd81a173b921404bc4e8e7837eb000 |

Cumulative converted: 20/288 tiles, 1,851,945 records, 7,407,780 binary bytes. Batch 01 all 11 uploaded files (10 binaries and manifest) have Git SHA-256 blob IDs and lengths matching original local files. This verifies repository content identity, not deployed HTTP availability. Both batches use provisional global-block-cells-v1 staging layout. The 80 MB global target, seams, polar sampling, coast classification and bounded runtime streaming remain unresolved; no runtime, main, or shared contracts changed. Context: AGENTS, developers, surface role, prior batch report and converter, global-v2 directory metadata, issue #6. Estimate under 15k tokens for retrieved project context. See #6.
