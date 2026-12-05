# Global terrain ingestion — batch 14 and complete coverage audit

Status: all 288 NOAA source extents converted and locally verified. Batch 14 awaiting owner upload. Batches 01–13 present at canonical repository path by count and aggregate size. Runtime integration pending.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Two individually supplied TIFFs were wrapped in a local uncompressed ZIP for the unchanged batch 01 converter (byte-for-byte comparison passed). Local wrapper SHA-256: 0b120a4511c0e2e81a9632b3c3d76cb522ab11bc8e5dc73469206fe0f29c8227.

| Source tile | Source SHA-256 | Binary bytes | Binary SHA-256 |
|---|---|---:|---|
| N75E000 | c1bfb120e78d83f06d68cb6464fac4e23af02a7113d6e9f94dfe2a32db133e22 | 176724 | 0a5929dc3ba96c590513208784d595d0ba4c0efa8986b56dac107f3013709b8e |
| N75E015 | 7edeb128b4f56a317d80e6918aa07e0fff3b9b29b0a1b6c8389061a854ae979d | 306604 | fb60702c97b00d8304dafc5594268774ddd88ca37a9617e52ef278db091b67ff |

Batch 14: 25,920,000 valid source samples; 450 one-degree blocks (112 deep, 338 fine); 120,832 records; 483,328 payload bytes; 123,782 manifest bytes. Flat ZIP contains two binaries and unique batch-14-manifest.json, total 379,559 bytes.

Full audit read all 14 original converted ZIPs, tested their CRCs, checked every binary against manifest SHA-256, size and record count, checked each block's contiguous offset, length, elevation extrema and exact geographic extent. The 288 distinct tile extents exactly equal the expected 12 latitude bands × 24 longitude sectors. No duplicate or missing extents. 64,800 one-degree blocks, 31,612 deep and 33,188 fine. Total 17,078,272 four-byte records, 68,313,088 binary bytes. Verbose staging manifests total 17,756,033 bytes; combined 86,069,121 bytes. Headroom to 80,000,000-byte binary target: 11,686,912 bytes. Compact runtime index required; total runtime storage budget not yet verified.

Repository inspection: 286 binaries, 13 manifests, no nested directories, 67,829,760 binary bytes. Counts and aggregate size match local batches 01–13. Per-file Git hash comparison of batches 12–13 remains pending. No changes to main, runtime or shared contracts. No runtime/browser/XR verification performed; seam interpolation, polar handling, coast classification and bounded streaming pending. Context: AGENTS, registry, role, issue list/comments, batch 13 report, original converter, all 14 local ZIPs, directory metadata; under 30k retrieved tokens. See #6.
