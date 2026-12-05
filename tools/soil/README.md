# Soil pilot (agent:surface)

Status: Approved pilot scope, partial verification (real source data blocked).

## Task: sample ten city coordinates from offline soil and shore extracts

References: R-04, R-08, R-11, R-13; ADR-002; [world-data](../../docs/architecture/world-data.md).
Owner-approved direction: 32 WRB groups; 5,000 global dominant-soil zones (target); OSM shore overrides kept separate; approximately 20 MB target for global soil layer, to be measured. Static appearance/composition, no vegetation, weather, gameplay or save changes.

Current renderer is unchanged. This pilot is a developer-side read-only point lookup and reporting tool, not a production package format or rendering integration. The 32-entry catalog exposes nullable color, texture, sand, silt, clay, organic matter and gravel percentages. Null means uncalibrated, not zero. WRB group alone cannot establish exact color or composition.

## Run
Requires Node.js 22 or compatible. No dependencies for the point-sampling tool.
```sh
node tools/soil/pilot.mjs --self-test
node tools/soil/pilot.mjs --catalog
node tools/soil/pilot.mjs soil.geojson WRB_FIELD shore.geojson > city-report.json
```
Omit shore.geojson to explicitly report the shore layer as not installed.

Source: ISRIC, *Soils of the World, according to WRB 2014, update 2015*, https://data.isric.org/srv/api/records/wrb2014-map ; bulk GIS ZIP https://files.isric.org/public/WRB/WRB2014_soil_map.zip (metadata states ODbL 1.0). Extract locally; inspect layers and attributes using ogrinfo. With GDAL, convert selected local polygon clips around the ten coordinates (listed in pilot.mjs) to RFC 7946 2D GeoJSON in WGS84, preserving the actual WRB field. Example per region: `ogr2ogr -f GeoJSON -t_srs EPSG:4326 -dim XY -lco RFC7946=YES -spat xmin ymin xmax ymax -spat_srs EPSG:4326 region.geojson source.shp`. Combine regional FeatureCollection features locally, preserving attributes. Supply the actual class field name, not the placeholder WRB_FIELD; if the source uses a different coding system, document and validate the crosswalk before import. This source field has not been verified against the ZIP. Do not copy the source ZIP or generated real data into Git history.

Shore source: authorized local OSM regional bulk extracts, ODbL 1.0, © OpenStreetMap contributors (https://www.openstreetmap.org/copyright). Extract mapped beach and tidalflat polygons, and explicitly coastal rock/shingle polygons (normalize a verified coastal marker to boolean coastal). Preserve natural, wetland and surface tags. Do not infer sand from a coastline or an unclassified beach. No live queries or tile scraping. Record original snapshot URL/date/hash and extraction commands separately. The pilot reports hashes and byte counts of its immediate inputs, not complete source provenance. Full package manifest/retention and license review are release gates. Keep source layers independent.

## Contract and acceptance
Input: regional WGS84 GeoJSON Polygon/MultiPolygon, longitude then latitude in degrees, 2D closed rings; split at antimeridian before import; max 32 MiB and one million vertices per input. Use valid source geometries; this pilot does not perform GIS topology repair or handle polar topology. Output: 10 point reports with soil ID, mapping status, source values, independent shore override/status, input SHA-256 and byte count. Missing, unknown and conflicting classifications are explicit; no fabricated default. City center coordinates are sampling locations, not citywide classifications. No surface type for an unclassified beach; it remains beach-unspecified. Overlapping contradictory shore overrides remain ambiguous.
Acceptance: catalog has 32 unique IDs, ten deterministic synthetic city lookups pass, shore override does not change underlying soil, holes/missing/unmapped/conflicting classifications are distinguished; real-source results, regional coverage validation, topology, complete provenance and measured performance remain pending. Real soil colors/composition need calibrated representative values. No global zone simplification, production spatial index, pack installer, renderer or persistence changes in this task.
Context manifest: AGENTS.md; architecture README, requirements, foundations, developers, agents/surface, agents/README, development, world-data, lifecycle, ADR-002; root README; main.js and first 100 lines of world.js; open issue #1/comments; ISRIC source metadata; tool schemas. Conservative estimate below 35,000 initial / 60,000 total tokens (character/word estimate including tool outputs and conversation).
Verification: ten synthetic city cases and additional catalog, missing/unmapped/conflict and hole assertions passed in a JS execution isolate using the same function bodies. Node CLI and real GIS extraction not run here; DNS and download blocked. Browser/XR smoke tests not run; no game entry or renderer changed.
