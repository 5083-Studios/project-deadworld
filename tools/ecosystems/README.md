# Terrestrial ecosystem package (agent:surface)

Status: owner authorized finalizing the internal ecosystem dataset on surface/vegetation-pilot. ECO1 converter, decoder and regression tests implemented. **Global package acceptance remains blocked by access to the original source bytes in this session.** The committed 3,400,887-byte candidate ZIP is experimental; do not install it as the final atlas. Issue #32. R-04, R-08, R-11; ADR-002 and world-data.md.

## Source and reproducible conversion

RESOLVE Ecoregions 2017, Dinerstein et al. (2017), https://doi.org/10.1093/biosci/bix014, CC BY 4.0. Original archive https://storage.googleapis.com/teow2016/Ecoregions2017.zip. The owner-supplied snapshot is identified by SHA-256 in convert.py and source-measurements.md. 847 source identities including generic Rock and Ice (ID 0). Preserve attribution and disclose modifications.

Python 3, Fiona and Shapely >=2.1. Run from repository root:

    python tools/ecosystems/convert.py --self-test
    python tools/ecosystems/convert.py Ecoregions2017.zip ecosystem-pack
    node --experimental-default-type=module tests/ecosystems.test.mjs
    node --experimental-default-type=module tests/ecosystem-package.test.mjs
    node --experimental-default-type=module tests/ecosystem-package.test.mjs ecosystem-pack

Converter repairs invalid source features, quantizes to 1e-5 degrees, nodes all boundaries and polygonizes a common coverage before applying coverage-wide 0.01-degree simplification. Source holes and oceans are not filled. Existing overlaps are assigned deterministically to nonzero ID before generic ID 0, then lowest ID; the manifest reports overlap face count and area (planar degree squared, not physical area). This is an internal pilot policy, not an assertion of ecological truth. It is not a shared architecture decision. Subgrid components that collapse during source precision reduction are counted, and no identity may disappear. A change to the source footprint during overlap repair, invalid coverage, collapsed simplified polygons, lost holes, unsplit nonpolar longitude edges, excessive size or failing sample agreement stops conversion. Simplification can shift the exterior coastline; the independent water/terrain layers remain authoritative. Horizontal near-polar long edges are subdivided along the original planar line, not reinterpreted as a dateline crossing. No automatic fallback to independent simplification.

The new acceptance sample uses 20,000 reproducible uniform longitude/latitude points (Python random.Random, seed 318), comparing repaired/quantized source match sets with the final coverage. Gate: at least 19,960 matches (99.8%) and no new overlap points; topological validation is additionally required. This threshold is a provisional internal engineering choice, not an owner-approved geographic precision SLA. The earlier 99.835% experiment is not a test of the revised pipeline. Uniform sampling underweights small islands and boundary regions; full geographic verification must additionally inspect polar/dateline, boundary and small-component cases on the real output.

## Format and reader

Output is a new directory containing ecosystems.bin, catalog.json, manifest.json. The manifest records source hash, format, scale, topology status, repair/simplification settings, counts, sample metrics and both payload lengths and SHA-256 digests. ECO1: ASCII magic, unsigned varint region count, then strictly ascending source ID and part count; per part ring count, per ring vertex count, zigzag delta longitude/latitude integers at 1e-5 degrees, unsigned base-128 varints. Exterior first, holes follow; each ring starts delta origin zero. Catalog contains id, name, biomeId, biome and realm. Experimental candidate uses the same basic encoding but is not accepted by the final reader.

src/world-data/ecosystem-package.js exports openEcosystemPackage(manifest,geometryBytes,dictionaryBytes,subtle=crypto.subtle), returning an immutable atlas after verifying payload sizes, SHA-256, catalog correspondence, binary bounds and counts. Manifest must declare validated coverage. Caller supplies local raw files; no network or startup behavior. Explicit caps: 96 MiB binary, 2 MiB dictionary, 2048 IDs, 100k parts, 200k rings, 4m vertices; existing atlas limits index references to 1m. These are defensive caps, not measured headset memory budgets. Low-level decodeEcosystemPackage is structural validation only; it does not authorize experimental data or recompute global topology.

src/world-data/ecosystems.js exposes the existing immutable atlas. Internal index bins span 5 degrees, not vegetation tiles. lookup(latitudeDegrees,longitudeDegrees) returns {status,region,matches}: mapped, ambiguous at shared borders, unmapped, unresolved-pole. No match is not proof of water. regionById(id) and regionCount expose metadata. No vegetation density, species, placement, rendering, mutable world state, game startup or shared lifecycle changes. Runtime integration is separate and must defer loading until game start.

## Verification and remaining work

Task: final internal ECO1 atlas. Scope: surface converter, reader, tests, dataset validation, provenance; no other domains. Acceptance: all 847 IDs, valid shared topology, reproducible source and payload hashes, bounded decoder, global source comparisons, boundary/island/polar checks and final retained bytes. Context: AGENTS.md, developer registry, surface role, development, world-data, ADR-002, main entry point, issue #32, converter/reader/tests and recorded source measurements (estimated relevant reference context under 20k tokens).

This session: repository candidate ZIP retrieved and decompressed; internal manifest and catalog structure observed, not final geometry validation. 13 synchronous decoder/lookup assertions passed against committed code in JS isolate including after the numerical-stability refinement. Native Shapely 2.1.2 smoke tests of polygonized coverage, overlap resolution, island preservation and simplified coverage passed on two synthetic examples; full committed Python converter and native Node test suite not executed. Source ZIP unavailable in current conversation/library and direct download unavailable; real conversion, final package installation, source/geometry comparison, memory/load-time, HTTP browser and headset checks remain pending. No final validated dataset has been committed. The previous source experiment is recorded separately in source-measurements.md.
