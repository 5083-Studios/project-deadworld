# Vegetation data pilot (agent:surface)

Status: owner requested first vegetation feature ingestion and test; converter verified on synthetic rasters, real source acquisition blocked by execution-environment DNS. R-04/R-08/R-11, ADR-002, world-data.md. Experimental tools only; no public runtime contract, rendering, state, package delivery or other geographic layer changed. Do not merge as completed real-data ingestion.

## Input and run

ESA WorldCover 10 m 2021 v200, DOI https://doi.org/10.5281/zenodo.7254221, CC BY 4.0; official access https://esa-worldcover.org/en/data-access. Expected AWS object (tile lower-left -24,-45):
https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_S24W045_Map.tif
URL derived from provider naming convention; actual object download not verified in this environment. Obtain original GeoTIFF from official distribution, not rendered map tiles.

From repository root, with Python, numpy and rasterio installed:

    python tools/vegetation/convert.py --self-test
    python tools/vegetation/convert.py ESA_WorldCover_10m_2021_v200_S24W045_Map.tif vegetation-rio

Output directory must not already exist. Only the 2400 x 2400 source-pixel window west -43.4, south -23.02, east -43.2, north -22.82 degrees is decoded. 200 x 200 cells, each 12 x 12 source pixels (0.001 degree, approximately 103 x 111 metres at Rio). Geographic rather than constant metric cells; pilot encoding not approved globally. Seven uint8 counts (trees, shrubs, grassland, cropland, mangroves, herbaceous wetland, valid pixels); each 0–144. Class share of valid pixels = count / valid count; missing pixels are explicitly distinct from observed nonvegetation. All-zero valid count is unknown. These are dominant-class pixel shares, not canopy closure or stems per area; botanical species and under-canopy vegetation not available. Cropland and wetland labels are not exact plant types. No inference of water or rock geography from nonvegetation. Row order north to south, columns west to east. Manifest records extent, attribution, source and payload SHA-256, counts and bytes. 280,000 payload bytes uncompressed; no global extrapolation approved.

## Verification

Local Python synthetic GeoTIFF self-test passed: mixed coverage, built land, nodata, bad classes, misaligned shape, orientation and counts. Separate temporary sparse synthetic 36000 x 36000 tile with 2400 x 2400 known crop passed full converter, 200 x 200 dimensions, 280000 bytes, 5760000 valid pixels, orientation, class counts and payload hash. Synthetic data not committed or described as real Rio data. Real raster download blocked by DNS; no real coverage, visual validation, installed package or browser/headset test. No gameplay code changed. Next: obtain source, convert, verify source class histogram and spot-check contrasting locations against source pixels; then consider runtime or visualization in separate scope. No whole-Earth conversion.

Context: AGENTS, registry, surface role, relevant issue summaries, requirements, foundations, development, world-data, lifecycle, ADR-002, main entry, official dataset access and catalog. Conservative retrieved reference context under 20k tokens; no bulk raster in model context. No architectural decisions or shared contracts modified.
