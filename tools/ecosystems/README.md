# Terrestrial ecosystem polygon pilot (agent:surface)

Status: owner approved ecosystem concept and RESOLVE polygon ingestion on surface/vegetation-pilot. Lookup and conversion scaffolding committed; actual dataset import blocked. Supersedes the immediate WorldCover Rio pilot (issue #32), which is deferred, not production. R-04, R-08, R-11; ADR-002 and world-data.md.

## Source and conversion

RESOLVE Ecoregions 2017, 846 terrestrial ecoregions in the published dataset; CC BY 4.0. Dinerstein et al., BioScience (2017), https://doi.org/10.1093/biosci/bix014. Source catalog https://developers.google.com/earth-engine/datasets/catalog/RESOLVE_ECOREGIONS_2017. Documented original archive https://storage.googleapis.com/teow2016/Ecoregions2017.zip. Download attempt failed DNS; no real geometry or IDs are asserted.

Install Python Fiona and Shapely >=2.1. From repository root:

    python tools/ecosystems/convert.py --self-test
    python tools/ecosystems/convert.py Ecoregions2017.zip ecosystem-pack
    node --experimental-default-type=module tests/ecosystems.test.mjs

Input WGS84 shapefile ZIP; output new directory with ecosystems.json and manifest.json (source archive SHA-256, payload SHA-256, size, source citation, license, simplification settings and counts). Each region uses original ECO_ID, ECO_NAME, BIOME_NUM, BIOME_NAME, REALM. Polygons retain separate islands and holes. Default experimental simplification 0.005 degrees applies only to edge-matched coverage, preserving shared edges and external boundary; invalid topology stops conversion. Retry --tolerance 0 for valid individual polygons not forming a valid coverage; still subject to limits. Dateline-crossing unsplit geometry rejected, not silently distorted. Real dataset may require repair, field mapping or a smaller regional layout after inspection. No global size claim. The cap is 96 MiB serialized data, 4 million vertices, 100k polygons, 1 million bin references, 2048 identities, not an approved headset memory target.

## Concept and use

src/world-data/ecosystems.js exposes createEcosystemAtlas(decodedVerifiedPackage). It is surface-owned, immutable, synchronous and not wired to game startup or rendering. Caller must verify manifest size/hash before decoding; no live fetch or package installer introduced. Internal index bins span 5 degrees, not vegetation generation tiles. lookup(latitudeDegrees, longitudeDegrees) returns frozen {status, region, matches}. Status mapped: unique source identity; ambiguous: multiple source identities (including common edges); unmapped: no source geometry; unresolved-pole: exactly +/-90 degrees. Never infer land/water, density, plant species or terrain elevation from this result. regionById(id) returns frozen metadata or null. No fabricated gap fill, no transitions, no per-frame lookup requirement, no vegetation rendering, no mutable world state. Geographic package compatibility and integration remain future tasks. Runtime loading only after game start is required when actually integrated.

## Evidence and remaining checks

16 synthetic JS checks executed against committed reader source in JS isolate with assert shim: holes, shared boundaries, longitude wrap, explicit unknown/pole, invalid data, immutable metadata and copied geometry. Native Shapely 2.1 coverage validity/simplification API smoke checks passed on adjacent and overlapping boxes. Full Python converter self-test and real-data import not yet executed against committed converter; no full source checkout, HTTP or headset tests. Next: obtain original ZIP, verify schema and geometry, run converter, measure size and counts against source, validate known points, boundary consistency, islands, antimeridian and gaps before any integration. A failed coverage check requires evidence-based repair/representation decision, not silent loss. No changes to main or shared runtime/architecture. Context: AGENTS, registry, own role, relevant issue summaries, world-data, ADR-002, development, main, previous vegetation README, dataset catalog; estimated reference context under 20k tokens, actual remaining context unknown.
