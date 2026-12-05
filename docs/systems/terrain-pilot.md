# Terrain elevation pilot

Status: Ten real source packs installed; visual and hardware acceptance pending. Owner-approved branch task: issue #6.
References: [world data](../architecture/world-data.md), [ADR-002](../architecture/adr/002-offline-data.md), [surface role](../architecture/agents/surface.md).

## Scope and contracts

Provide deterministic geographically anchored elevation queries and a shared surface preview for ten land regions of at least 100 km². Keep the existing WRB soil material layer and runtime/structures/persistence interfaces unchanged. This is a regional experiment, not a production planetary pack, physical collision mesh, navigation, or full-resolution LOD system.

The existing renderers intersect a sphere analytically, and the runtime creates a depth-free WebGL context. The pilot adds a bounded heightfield ray intersection to those renderers rather than changing the shared runtime or XR context. Eye height is relative to local generated ground. The surface query retains absolute source-derived metres. The legacy sphere remains outside installed packs; no fabricated terrain records are returned there.

## Data and deterministic reconstruction

- Source selected for the pilot: NOAA NCEI ETOPO 2022 v1 15-arc-second ice-surface elevation (about 460 m at the equator; EGM2008 heights), retrieved via the provider's documented ERDDAP subset interface. DOI 10.25921/fd45-gt74. Free use and redistribution per source metadata, without warranty. See https://www.ncei.noaa.gov/products/etopo-global-relief-model and https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.html.
- Version 1 pilot lattice: fixed .025° latitude spacing (~2.78 km), longitude spacing chosen to be ~2.5 km at the midpoint of each fixed 5° latitude band. Each pilot region has 7×7 nodes, plus source halo for local statistics. Canonical indices are independent of camera/teleport. Within a band, adjacent windows share identical global node coordinates. Cross-band interpolation, poles and coastal transitions need dedicated future design/tests; do not extrapolate this format to a production world yet.
- Each node is exactly three bytes: little-endian signed int16 elevation metres, then uint8 roughness. For each node, a plane fitted to source samples in a target-sized neighborhood produces its center elevation and detrended RMS residual. Encode roughness as round(24*log2(1+RMS metres)), clamped to [0,255]. Decode as 2^(index/24)-1 metres. No elevation sign-based ocean classification.
- Bilinearly interpolate elevation and decoded RMS. Add a fixed 32-bit-seeded three-dimensional value-noise field on a geographic Earth-centered coordinate lattice, wavelengths 2700/900/300 m, weighted .55/.30/.15. The generator has no random calls or dependence on tile load order, time, player, render origin or save. Its roughness multiplier is an experimental calibration (2*RMS); local detail is synthetic and cannot restore surveyed peaks lost in coarse sampling. Fixed seed and algorithm version must not silently change.
- Local pack manifests specify source URLs, source bytes and SHA-256, pack geometry, byte count, hash, min/max elevation and residual statistics. The reader validates lengths, versions and bounds, then verifies SHA-256 in HTTPS/localhost. It loads up to 32 small pilot packs and retains one 193×193 RGBA preview field; eventual regional streaming is not implemented.
- The shared field encodes heights at one-metre quantization, linearly interpolated by CPU and GPU. Approximate ray traversal is bounded to 80 increasing steps, 24 km and 10 bisections. Terrain geometry and slope lighting are drawn using the existing soil material. Stars may overlay raised terrain at night because existing star occlusion assumes a spherical horizon. Ray stepping may miss narrow distant ridges; preview resampling, pack-edge discontinuity and lack of physical collision remain limitations. Canvas reduces preview resolution when a pack is active; Quest cost not measured.

## Ten installed source windows

| ID | Latitude | Longitude | Planned area km² |
|---|---:|---:|---:|
| laurentians | 46.1000 | -74.2000 | 256.8 |
| grand-canyon | 36.0800 | -112.1300 | 254.9 |
| colorado-plains | 39.0000 | -103.0000 | 245.1 |
| alps | 46.5000 | 10.5000 | 254.9 |
| sahara | 24.5000 | 12.0000 | 246.4 |
| andes | -13.5000 | -72.0000 | 249.2 |
| himalaya | 27.9000 | 86.8000 | 249.3 |
| japan-alps | 36.2000 | 137.6000 | 254.5 |
| australian-outback | -25.2500 | 133.0000 | 255.1 |
| drakensberg | -29.4000 | 29.3000 | 245.7 |

Installed total area ~2,512 km²; raw binary payload 10×49×3 = 1,470 bytes, excluding manifests and temporary source files. Concatenated payload gzip measures 1,430 bytes. Full planet under 80 MB is a target, not a verified result. 100–200 km deep-ocean cells, a land/coastal mask, variable-band stitching, safe coastal geometry, and a global budget measurement are deferred.

## Build and test

From repository root, Python 3 standard library only:

    python tools/terrain/build_pilot.py --plan
    python tools/terrain/build_pilot.py --download

The latter obtains and retains ten exact rectangular CSV source subsets in terrain-source/, validates their coordinates and completeness, derives packs, and only publishes the ready manifest after all ten have converted. If provided source CSVs already exist in terrain-source/, omit --download. Keep raw source snapshots outside ordinary Git history; retain their hashes and files for reproducibility. Commit only generated assets/terrain/*.bin and manifest.json after review.

The owner supplied ten official 15-arc-second ice-surface GeoTIFF tiles in ETOPO_2022_v1_15s.zip. Regional pixel-center windows were extracted locally using Rasterio, with NumPy least-squares plane fitting and the documented roughness encoding. All ten packs are now installed with a ready manifest, source archive and per-tile SHA-256 hashes, CC0-1.0 license metadata, and measured payload size. The GeoTIFF conversion was performed locally; the committed Python converter still expects ERDDAP CSV subsets and does not yet directly ingest GeoTIFFs. Source archive is not committed.

Run:
    python -m unittest discover -s tools/terrain -p 'test_*.py'
    node --experimental-default-type=module tests/terrain.test.mjs
    python -m http.server 8000

Open localhost:8000, start in debug mode, teleport to each coordinate above, and compare slopes/horizon, walk in both directions, teleport away and back, inspect coverage boundary and test WebGL and Canvas. Use HTTPS for Quest. Check frame timing, XR entry/exit, visual horizon and soil regression. The developer must inspect actual source reports before approving the data.

## Task record

- Status: owner-approved scoped scaffolding and ten real-source packs installed; visual/hardware acceptance pending.
- In scope: src/world-data/terrain.js and terrain-lookup.js, tools/terrain/build_pilot.py and tests, assets/terrain/manifest.json, terrain-specific additions to src/rendering/webgl.js and canvas.js.
- Out of scope: runtime depth context, player physics, structures, save format, global ocean/coastline data and full planet conversion. No main changes.
- Invariants: immutable source packs, explicit unavailable geography, bounded decoder and preview, degrees/metres, fixed generation, no runtime third-party downloads. No new shared contract.
- Context manifest: AGENTS.md, developers.md, agents/surface.md, world-data.md, ADR-002, foundations.md, lifecycle.md, development.md; src/main.js, src/world.js, src/rendering/webgl.js and canvas.js; relevant issues #4 and #6 and soil review comments. Conservatively estimated initial project retrieval ~18k tokens from character count/4, overall task <60k including code and tool outputs; no unrelated domain specs loaded.
- Verification: exact committed JS core/test body executed in JS isolate: 13 synthetic assertions passed (including signed heights, wrapped longitude, shared edge, repeatability, invalid bytes, ray and field tests). Both renderer JS bodies and loader parsed in isolate; this is not browser or GLSL verification. Geometry independently calculated for all ten installed regions. Python converter tests committed but not executed from a repository checkout; full HTTP browser and Quest tests not performed. Real-source conversion completed locally; all ten remote Git blob IDs match locally computed Git blob hashes, and the committed JS decoder/field builder succeeded on all ten corresponding original payloads in isolation. Connector base64 readback re-encodes binary content, so direct raw HTTP byte readback remains unverified. Land coverage is based on selected window geometry, not a separate shoreline mask. Keep issue open.
