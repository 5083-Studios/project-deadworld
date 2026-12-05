# Geographic data, content and offline delivery

Status: Accepted — 2026-12-04. Requirements: R-04, R-05, R-08, R-09. See [ADR-002](adr/002-offline-data.md).

## Layers and ownership

1. External source snapshots: geography, terrain where needed and weather/cloud data. Used by a developer-side ingestion pipeline, not the live simulation.
2. Versioned game data packages: normalized street and building features, regional metadata, weather samples and indexes. Immutable while referenced by a save.
3. Reusable content definitions: building components, compatible floorplan patterns, regional styles, furniture, items, clothing and placement rules. No speculative universal content framework.
4. Per-save materialized world: chosen floorplans, placed objects, identity and changes; authoritative after generation. Save-owned state never overwritten by newly installed source data.
5. Active runtime representation: loaded data, instantiated physics/render objects and active simulations. Disposable if durable state has been committed.

```mermaid
flowchart LR
    X[Source snapshots] --> Y[Offline conversion]
    Y --> P[Versioned packs]
    P --> M[Materialization]
    K[Reusable definitions] --> M
    M --> S[Save-owned state]
    S --> R[Active runtime]
    R -->|committed changes| S
```

## Data delivery

Use authorized bulk extracts, not runtime OpenStreetMap queries or scraping public tiles. Build self-contained regional packages; allow a complete-world collection of the same packages if measured total size is acceptable. Optional studio-controlled hosting may deliver identical bytes; downloading is separate from normal gameplay. Local package lookup MUST work without internet for installed regions. Missing packages are explicit unavailable geography, not silently fabricated real-world streets/buildings. Prefetch may load bytes, but never commits generated objects.

Keep ordinary Git history for code, schemas, manifests, small fixture data and small reusable assets. Large immutable package bytes SHOULD live in separately retained release artifacts, storage or mirrored local archives. A commit by itself cannot guarantee that the corresponding external pack is available years later. Save metadata must identify exact required packs. Define retention and distribution before depending on historical-version recovery.

Proposed pack manifest information: pack ID, format version, geographic coverage, snapshot provenance/date, content compatibility ID, byte lengths, hashes, required dependencies and license/attribution. Exact encoding, compression, partitioning and hosting provider remain undecided. Verify lengths/hashes and compatibility before installing; avoid silently replacing data referenced by existing worlds. Data readers MUST bound decode memory, validate records and report missing/corrupt data. Treat packages and saves as data, never executable code.

## Geographic coordinates

Global identity/location must be independent of render origin. Use explicitly named geographic units and local metric coordinates for detailed physics/rendering. Evaluate a suitable global geodetic model and local tangent/region frames; current prototype uses a spherical Earth and radians internally. Do not adopt a specific projection or cell size without checking poles, antimeridian, region boundaries, long-distance travel and numerical precision. Stable source identifiers must include feature type and package identity where relevant; internal generated identity must not depend on current floating-point render position. Coordinate conversions and rebasing need dedicated tests before detailed geometry depends on them.

## Materialization

- Street and actual building existence/placement derive from available geographic features. Region/style metadata selects compatible reusable components. Generated interiors are plausible, not claims of verified real floorplans.
- On first explicit materialization, select a pattern and parameters, instantiate furniture/small items as appropriate, and assign stable world-scoped IDs. Persist the outcome and an explicit materialized marker atomically (including an empty result). Never reroll on unload, crash/retry, reentry or changes in rendering visibility. Exact generation seeds/algorithms are a later design choice; stable seeded generation can help testing, but a seed alone is not a durable record of mutable generated contents.
- Allow separate materialization granularity for exterior, interior and loot, with explicit ownership and cross-boundary references. First speculative prefetch should not create state. Whether distant exterior rendering counts as building first load is open (R-05); resolve before implementing the trigger.
- Location/container transfers preserve object identity; a moved or destroyed generated object cannot reappear in its original location. Decay/removal needs durable absence semantics (tombstone or equivalent) if a baseline could regenerate it. Save only a compact authoritative representation, not GPU resources or copies of all immutable map bytes.

## Weather and cloud data

Use preprocessed, locally stored real-world historical data (ERA5 is a candidate, not a selected dependency). Read values by location and simulated calendar time; define units, time mapping, interpolation and missing-data behavior in a weather-system spec. Cached samples do not eliminate runtime interpolation or gameplay effects. They are not a guarantee of neighborhood-accurate microclimate.

Raw size illustration: 0.25-degree global grid (1440 × 721 points), hourly for 365 days, one 2-byte value per point ≈ 18.2 GB uncompressed; six variables ≈ 109 GB. This is an arithmetic illustration, not an estimate of compressed final game data. Coarser sampling, region coverage, selected variables, reduced temporal detail and compression can reduce it considerably. Weather history required for deferred changes must be available for the intervals those rules consume; do not assume current conditions apply retrospectively.

## Offline feasibility and measurements

As reported for 2026-12-01, compressed raw OSM planet PBF is approximately 89.5 GB. A 10 GB optimized world is not established. Start with a small neighborhood plus contrasting urban/rural regions later; measure compressed installed bytes, bytes by layer, peak decode memory, load time and reconstruction quality. Extrapolation must be weighted by density and coverage, with uncertainty. Include assets, weather, indexes and installation overhead in total, report saves separately. Avoid a planetary conversion until the format and quality are justified.

Browser native modules generally need local HTTP or HTTPS; immersive XR requires a secure context. On a headset, a LAN HTTP URL is not equivalent to localhost. Validate an offline deployment path on the actual Quest devices. Browser-managed storage can be quota-limited and evicted; never make it the only durable copy of a player's save. Consider local file serving, browser storage and installed packaging only after bounded experiments.

## References (reviewed 2026-12-04)

- [OSM Planet snapshots](https://wiki.openstreetmap.org/wiki/Planet.osm); [reported dated size](https://wiki.openstreetmap.org/wiki/Planet.osm?setlang=de).
- [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/), [vector policy](https://operations.osmfoundation.org/policies/vector/), [attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines). Preserve ODbL provenance, attribution and applicable share-alike obligations; review derived-database licensing before distribution.
- [ERA5 hourly single levels](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels?tab=overview). Verify selected dataset license and redistribution terms.
- [MDN modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules/Modules_on_the_web), [WebXR](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API), [storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).
- [GitHub large file limits](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github).
