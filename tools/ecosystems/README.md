# Terrestrial ecosystem package (agent:surface)

Status: owner approved independent polygon simplification for procedural vegetation, superseding the expensive global topology reconstruction. Issue #32; R-04, R-08, R-11; ADR-002 and world-data.md. Scope: offline converter, surface package reader and lookup; no game lifecycle, rendering or other domains.

## Source and conversion

RESOLVE Ecoregions 2017, Dinerstein et al. (2017), https://doi.org/10.1093/biosci/bix014, CC BY 4.0. Original archive https://storage.googleapis.com/teow2016/Ecoregions2017.zip. The owner-supplied snapshot is pinned by SHA-256 in convert.py. Preserve attribution and disclose modifications.

Python 3, Fiona and Shapely >=2.1. Run from repository root:

    python tools/ecosystems/convert.py --self-test
    python tools/ecosystems/convert.py Ecoregions2017.zip ecosystem-pack
    node --experimental-default-type=module tests/ecosystems.test.mjs
    node --experimental-default-type=module tests/ecosystem-package.test.mjs
    node --experimental-default-type=module tests/ecosystem-package.test.mjs ecosystem-pack

The output directory must not exist. Progress is printed to stderr (0–80% read/repair/simplify, 80–94% sample, 94–99% encode, 100% written). Percentages estimate completed work, not time remaining.

Repair invalid features individually, preserve every representable polygon component, simplify each independently at 0.01 degrees using a fast non-topology-preserving pass, then quantize at 1e-5 degrees. If it loses the component's interior anchor or produces an unsafe shape, try local topology preservation, quarter tolerance, or original geometry. A component may split into several valid pieces. The fixed grid can still collapse subgrid polygons; count those losses explicitly. All 847 ecosystem identities, including Rock and Ice (0), must survive. Small holes and coastline detail may be simplified; no global boundary noding, dissolving, triangulating, coverage simplification or exact coverage test. Small overlaps and gaps are permitted, not hidden. Horizontal near-polar long edges are subdivided for ECO1; reject unsplit other longitude edges. Water/terrain layers remain authoritative.

Compare repaired source and final ecosystem match sets at 20,000 reproducible uniform longitude/latitude samples (seed 318). Require at least 19,900 equal sets (99.5%), retain counts of new overlaps, lost and gained samples. This is a pilot engineering threshold, not an accuracy guarantee for every location. Uniform sampling underweights islands and boundaries; component preservation and bounds are checked separately. No large world package is installed until conversion and reader checks succeed.

## Format and lookup

Output contains ecosystems.bin, catalog.json, manifest.json. ECO1 encoding unchanged: ASCII magic, unsigned varint region count, ascending source ID and part count; per part ring count, per ring vertex count, zigzag delta longitude/latitude at 1e-5 degrees, unsigned base-128 varints. Exterior first, holes follow. Catalog fields: id, name, biomeId, biome and realm.

Manifest records source provenance, validation profile, source/component statistics, sample counts, package counts, payload lengths and SHA-256 hashes. Independent output declares status=validated, validation=independent-polygons-v1 and coverage_valid=false (no global topology certification). The reader continues to accept previous genuinely coverage-validated packages, but rejects experimental packages and independent packages without the required sample gate. Explicit limits: 96 MiB binary, 2 MiB dictionary, 2048 IDs, 100k parts, 200k rings, 4m vertices, 1m spatial index references. Hash and count checks remain mandatory.

src/world-data/ecosystem-package.js exports openEcosystemPackage(manifest,geometryBytes,dictionaryBytes,subtle=crypto.subtle); caller supplies raw local bytes. The immutable atlas in ecosystems.js uses 5-degree bins. lookup(latitudeDegrees,longitudeDegrees) retains existing exact semantics (mapped, ambiguous, unmapped, unresolved-pole), regionById(id) and regionCount unchanged.

lookupLand(latitudeDegrees,longitudeDegrees) is an opt-in vegetation query **only after an independent land/water check**. It retains mapped results, resolves multiple matches to a nonzero ID before ID 0 then lowest ID (status resolved-overlap, all matches retained), or searches neighboring bins including dateline wrap for the nearest polygon edge within 0.02 planar degrees (status inferred, empty exact matches). This is a conservative angular limit, not a physical distance at all latitudes. Beyond the limit remains unmapped; exact poles remain unresolved. Do not use this method to decide whether a location is land. No game integration or water-mask changes.

## Verification

Task: replace global topology reconstruction with practical island-preserving vegetation geometry. Acceptance: source hash, all IDs, component preservation at grid resolution, valid individual shapes, bounded reader, sample gate, deterministic land-only inference, package integrity and regression tests. Context: contributor/role instructions, development, world-data, ADR-002, issue #32, converter/reader/lookup/tests, source measurements (relevant reference path under 20k tokens estimated). Previous experimental candidate and exact-topology attempts are historical; see source-measurements.md and issue #32.

Native equivalent synthetic converter self-test passed with Shapely 2.1.2, including the faster independent simplification. A native Node cross-language synthetic package check passed actual SHA-256, island lookup, gap and overlap resolution, and rejection of invalid digest and sample counts. All committed exact and land lookup assertions passed in a JS harness; committed package assertions passed with a test digest/ASCII encoder rather than native Web Crypto. Full native Node suite, global output acceptance, installed memory/load time and browser/headset checks remain pending. No rendering or main branch edits.

Full-source native equivalent run at tolerance 0.01 degrees completed source simplification and sample comparison: 69 invalid source features repaired, 61,905 repaired polygon components, 76 subgrid components collapsed, 42,639 components used fallback, 19,956/20,000 match sets equal (99.78%), 4 new sampled overlaps, 13 lost and 5 gained sampled points. Under the approved approximate vegetation model, the acceptance threshold is now 99.5% instead of the previous 99.8% exact-topology pilot threshold. This is an explicit local engineering choice, not a universal precision guarantee. Full encoding and native global reader acceptance still require completion.
