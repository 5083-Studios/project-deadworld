# Soil visual pilot (agent:surface)

Status: original owner-approved city pilot; implemented on draft PR #5, verification limited. The [global atlas pilot](soil-global-pilot.md) supersedes the city-only coverage when its data package is installed. The unmapped/black behavior described below is only the original fallback pilot. R-04, R-08, R-11, R-12; ADR-002; [world data](../architecture/world-data.md). Issue #4.

## Purpose and scope
Replace the legacy single dirt image in WebGL and Canvas with a versioned 32-WRB-soil and five-shore appearance catalog. Each ID has a representative dry albedo (sRGB byte values), fine grain, clod, coarse-fragment and crack weights. These are authored visual approximations informed by WRB characteristics, not scientific measured color or unique compositions. No vegetation, dynamics, mineral simulation, physics, persistence or global 5,000-zone conversion.

## Data and lookup
`src/world-data/soil-appearance.js`: stable version 1 indices 1–37; 0 = unavailable. `soil-pilot-data.js`: ten source polygon clips, WGS84 longitude/latitude degrees, ±0.005° each, approximately 0.7–1.1 km wide by 1.1 km high. Eight source group matches and two explicitly inferred urban assignments (London FL, Nairobi VR). Source attributes and feature IDs in the validation report. Geographic license in `soil-pilot-LICENSE.md`. No actual OSM polygons installed.
`createSoilLookup()` returns a renderer-owned bounded read-only local raster lookup. `regionFor(lat,lon)` returns null outside 20 km of a pilot site, otherwise a local 256² 8-bit material-ID raster and camera offsets in metres. Ground intersections query the raster, not the observer's position. Polygon edges are approximated by cell-center sampling (~3–4.4 m); local equirectangular projection appropriate only for this pilot. Explicit shore polygons take precedence inside the local window; contradictory shore IDs and unclassified/unavailable ground return 0. Pilot accepts simple local rings, not a global geometry/index contract. No automatic coverage outside clips. Not suitable for polar/antimeridian production partitioning.
Both renderers use a deterministic repeating 2 m grain/clod/stone/crack tile with prefiltered mip levels and common appearance definitions. WebGL samples a local ID texture plus palette and pattern textures, Canvas queries the same ID raster and CPU mip data. No soil at ID 0: opaque black below the horizon, sky remains rendered. No authoritative changes to game state. Pilot uses existing shared center geolocation in XR; exact per-eye geographic projection requires future coordination. One local raster cached at a time; texture allocations remain renderer-lifetime. Legacy JPG is no longer loaded; retained asset history is untouched.

## Test
Check out branch `surface/soil-pilot` (PR #5); serve repository root over HTTP as usual. Enable Debug in Options, start, set local daylight (e.g. noon), teleport using latitude/longitude. Look down at soil:
| City | Latitude | Longitude | Expected |
|---|---:|---:|---|
| Montréal | 45.5017 | -73.5673 | CM, brown |
| Los Angeles | 34.0522 | -118.2437 | FL, alluvial brown |
| São Paulo | -23.5505 | -46.6333 | FR, red-brown |
| London | 51.5074 | -0.1278 | FL, estimated |
| Cairo | 30.0444 | 31.2357 | FL |
| Nairobi | -1.2921 | 36.8219 | VR, estimated dark cracked clay |
| Cape Town | -33.9249 | 18.4241 | PZ, gray-brown sandy |
| Delhi | 28.6139 | 77.209 | LX, ochre |
| Tokyo | 35.6762 | 139.6503 | GL, gray-brown |
| Sydney | -33.8688 | 151.2093 | PZ |
| Unmapped | 0 | 0 | no soil |
Teleport from a mapped site to 0,0 and back to check no stale tile. Cross a clip boundary to check only mapped intersections are drawn. Check Canvas fallback and both eyes on Quest.
Run `node tests/soil-visual.test.mjs` (Node 22). Actual committed module bodies passed pure-data checks in JS isolate: ten city IDs, outside clips, unmapped, Cairo boundary, shore priority/conflict with synthetic fixtures, catalog ranges, periodic and deterministic pattern, mip chain. Both changed renderer JS bodies parsed. Full repository browser/Node module graph and actual Quest not tested here because repository clone DNS unavailable. No verified OSM shore coverage, real-color calibration or full map pack yet. No performance guarantee; profile on hardware before expansion.
Context manifest: AGENTS, registry, surface role, architecture index/requirements/foundations/world-data/lifecycle/development/ADR-002, issue #4/comments, main/world render calls, renderer and assets files, pilot source validation and original GIS clip extraction, WRB reference and ISRIC metadata. Conservative context estimate below 60k initial and 100k cumulative, including tool results. No unrelated domain changes.
