# Terrain elevation pilot

Status: Version 2 real source packs installed; second visual and hardware acceptance pending. Owner-approved branch task: issue #6.
References: [world data](../architecture/world-data.md), [ADR-002](../architecture/adr/002-offline-data.md), [surface role](../architecture/agents/surface.md).

## Scope and contracts

Provide deterministic geographically anchored elevation queries and a shared surface preview for ten land regions of at least 100 km². Keep the existing WRB soil material layer and runtime/structures/persistence interfaces unchanged. This is a regional experiment, not a production planetary pack, physical collision mesh, navigation, or full-resolution LOD system.

The existing renderers intersect a sphere analytically, and the runtime creates a depth-free WebGL context. The pilot adds a bounded heightfield ray intersection to those renderers rather than changing the shared runtime or XR context. Eye height is relative to local generated ground. The surface query retains absolute source-derived metres. The legacy sphere remains outside installed packs; no fabricated terrain records are returned there.

## Data and deterministic reconstruction

- Source selected for the pilot: NOAA NCEI ETOPO 2022 v1 15-arc-second ice-surface elevation (about 460 m at the equator; EGM2008 heights), retrieved via the provider's documented ERDDAP subset interface. DOI 10.25921/fd45-gt74. Free use and redistribution per source metadata, without warranty. See https://www.ncei.noaa.gov/products/etopo-global-relief-model and https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.html.
- Version 1 pilot lattice: fixed .025° latitude spacing (~2.78 km), longitude spacing chosen to be ~2.5 km at the midpoint of each fixed 5° latitude band. Each pilot region has 7×7 nodes, plus source halo for local statistics. Canonical indices are independent of camera/teleport. Within a band, adjacent windows share identical global node coordinates. Cross-band interpolation, poles and coastal transitions need dedicated future design/tests; do not extrapolate this format to a production world yet.
- V2 nodes are four bytes: signed little-endian int16 elevation metres; little-endian uint16 attributes: bits 0–5 roughness, 6–11 steepness, 12–15 direction. Roughness is detrended source residual RMS encoded as round(6*log2(1+RMS metres)), clipped to 0–63; decode 2^(index/6)-1. Steepness is the 90th percentile of source slope angles calculated from east/north metric gradients, quantized to 0–63 across 0–90°. Direction is the dominant source gradient axis, with downhill sign selected by mean gradient, quantized to 16 clockwise-from-north bearings. A flat or isotropic area has little meaningful direction. No elevation sign-based ocean classification.
- V2 bilinearly interpolates base heights, RMS and steepness; direction uses weighted circular vectors and axial orientation to avoid the 0/360 seam and handle opposing canyon walls. The same permanent Earth-centered seed drives multiscale noise. Steeper areas get stronger, sharpened contour-oriented residuals, while flat areas retain low relief. This is a synthetic approximation, not recovered surveyed cliff geometry. Terrain generation and pack versions both increase to 2; v1 is intentionally rejected. The directional amplitude/shape calibration remains experimental.
- Local pack manifests specify source URLs, source bytes and SHA-256, pack geometry, byte count, hash, min/max elevation and residual statistics. The reader validates lengths, versions and bounds, then verifies SHA-256 in HTTPS/localhost. It loads up to 32 small pilot packs and retains one 257×257 RGBA preview field; eventual regional streaming is not implemented.
- V2 shared preview fields encode heights in centimetres using RGB 24-bit unsigned values biased by 8388608. WebGL now uses nearest filtering and explicitly decodes four complete texels before interpolation; Canvas uses the same numerical interpolation. This addresses suspected byte-filter precision artifacts. Ray traversal uses up to 128 steps, a 180 m step cap and 18 bisections; narrow ridges may still be missed, especially at distance. Slope lighting and soil material remain unchanged. Stars may overlay raised terrain at night. Real browser visual acceptance, seam behavior, performance and collision remain unverified.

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

Installed total area ~2,512 km²; raw binary payload 10×49×4 = 1,960 bytes, excluding manifests and temporary source files. Concatenated payload gzip measures 1,893 bytes. Source mean P90 slopes include Grand Canyon 23.08°, Himalaya 32.91°, Colorado plains 1.20° and Australian Outback 0.61°. No planetary conversion or global 80 MB budget validation yet. 100–200 km deep-ocean cells, coastal masks and variable-band stitching are deferred.

## Build and test

From repository root, install developer-side NumPy and Rasterio, then use the original archive and the installed manifest as the region definition (v1 or v2):

    python tools/terrain/build_pilot_v2.py ETOPO_2022_v1_15s.zip --regions assets/terrain/manifest-v2.json --out assets/terrain

The v1 CSV ingestion script is retained for historical reproduction only; do not use it to overwrite v2 assets. Keep raw source snapshots outside Git history.

The owner supplied ten official 15-arc-second ice-surface GeoTIFF tiles in ETOPO_2022_v1_15s.zip. Regional pixel-center windows were extracted locally using Rasterio, with NumPy least-squares plane fitting and the documented roughness encoding. All ten packs are now installed with a ready manifest, source archive and per-tile SHA-256 hashes, CC0-1.0 license metadata, and measured payload size. The v2 GeoTIFF converter is now in the repository and verifies all ten source tile hashes. The source archive is not committed.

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
- Verification: V2 core/test bodies executed in JS isolate: 19 synthetic assertions passed (including signed heights, wrapped longitude, circular direction, quantization, repeatability, invalid version/bytes, ray and field precision). Both renderer JS bodies and loader parsed in isolate; this is not browser or GLSL verification. Geometry independently calculated for all ten installed regions. Python converter tests committed but not executed from a repository checkout; full HTTP browser and Quest tests not performed. Real-source conversion completed locally; all ten remote Git blob IDs match locally computed Git blob hashes, and the committed JS decoder/field builder succeeded on all ten corresponding original payloads in isolation. Connector base64 readback re-encodes binary content, so direct raw HTTP byte readback remains unverified. Land coverage is based on selected window geometry, not a separate shoreline mask. Keep issue open.

## V2 loading regression follow-up

V2 initially reused V1 asset URLs. Mixed cached manifests/pack bytes can cause the version, length or SHA checks to reject terrain; an individual bad pack previously rejected the whole batch. Use `manifest-v2.json` and `*-v2.bin` exclusively in the V2 loader, with no-store requests and isolated pack failures. The previous asset paths are retained on the pilot for compatibility/review only. Console reports the loaded region count and the individual failed region/reason. This is a targeted mitigation for a suspected cache/delivery regression, not a confirmed browser root cause. Full deployed preview and Quest checks remain pending.
