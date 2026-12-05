# Global terrain ingestion — batch 01

Status: converted, locally verified and uploaded to the terrain-pilot branch. All ten binary packs and the manifest have matching Git SHA-256 blob IDs and lengths. Not yet integrated into the runtime.

Source: NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74, CC0-1.0. Owner-provided archive SHA-256: d9b7d6ba05f5c46da1f79a0eb14c0f8f794244efbc7c05268f5734fcf03ec067. Actual GeoTIFF bounds: 15° S–0°, 0°–150° E. N00 is the northern edge.

10 source tiles, 129,600,000 input pixels, 2,250 one-degree blocks, 1,185 fine blocks and 1,065 deep blocks. 1,067,565 records, 4,270,260 payload bytes, 616,876 bytes of JSON block metadata. All block offsets, counts, extents, elevation bounds and output hashes verified. Flat and plane encoding tests passed.

Provisional staging scheme: existing V2 four-byte record encoding, cell centers, 30 fine latitude cells per degree and latitude-adjusted longitude subdivisions, 1 record per degree block only if every source elevation is below -1000 m. This is a depth proxy, not verified coast classification. Global 80 MB budget, polar sampling, seam interpolation, local preview streaming and current loader compatibility are unresolved. Existing pilot packs remain intact. This is not a production format approval.

| Source tile suffix | Binary bytes | SHA-256 |
|---|---:|---|
| N00E000 | 302964 | c2fb47950dad2b161913a7bdee3051ffbb1be380466fc706223bcbea4d3c46bd |
| N00E015 | 810000 | 4ad1a875db06a90b458995aa900dcb606de686f8010f1971b24271ff9ca17934 |
| N00E030 | 644584 | da96cd8b731d6d9a15a1e72e2916a77bee5f519bce0cf5bf12717ce9ec0833a3 |
| N00E045 | 234640 | bb7cbe7220998219e1c7e03e823f1bfbb24cfa237e24ddd7daa76b18ffee247e |
| N00E060 | 115972 | c608728c50c75cfbd0e67849d5fae85a664b15fcdb18c0737086a93e157669e0 |
| N00E075 | 900 | e02f81f5956716ed50b5b5738f0b5a1a80926eaa446e1b15adf3979ab4712bfa |
| N00E090 | 173508 | 9c21490ac2a46830cf2f3488258905b1d55424f2fc5b9f42672a8a2c2d22830c |
| N00E105 | 518724 | 3038cc3bffa97576453c199a596152b014bab9fede835bbb9446f0198d900fec |
| N00E120 | 763252 | b18d4f8113d4e1fac3116d17741b830ccc8c77c79cbdfb97b345f6da04be77f0 |
| N00E135 | 705716 | ca1304aa5c60f79a0c6f8a30a9821f4aea5d43d83c71d2e1a7f65db0c9a06489 |

Converted files, detailed batch manifest and reproducible converter delivered to owner as deadworld-terrain-batch-01.zip. Direct Git network DNS fails and connector cannot ingest local binary file references. No runtime or binary assets changed; browser/Quest verification not applicable to staged data. See issue #6.
