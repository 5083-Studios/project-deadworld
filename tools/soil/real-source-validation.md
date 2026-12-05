# Real-source city pilot — 2026-12-05

Status: partial verification, issue #4 / PR #5.

Source: ISRIC – World Soil Information, *Soils of the World, according to WRB 2014 (update 2015)*, [metadata](https://data.isric.org/srv/api/records/wrb2014-map), [DOI](https://doi.org/10.17027/isric-wdcsoils-h7aa-qm24), ODbL 1.0 per source metadata. User-provided archive WRB2014_soil_map.zip, 84,018,260 bytes, SHA-256 500b9329051ba06c890f83008862ec6ddc3995d8afd9ead219e544aac66cdbe2. 18 WGS84 shapefile layers, 300,076 features total (including non-soil classes).

## Reproduction
Python 3.12+ with Fiona, Shapely 2 and pyproj; Node 22 for the existing JS pilot:
```sh
python tools/soil/extract_wrb.py /path/to/WRB2014_soil_map.zip /tmp/wrb-pilot
node tools/soil/pilot.mjs /tmp/wrb-pilot/city-clips.geojson SU_SYMBOL
```
Outputs are local derived data, not production packs. Clip geometries are limited to matched polygons in small city-center windows; they do not assert coverage of the whole window. Invalid candidate geometries are repaired for sampling, not globally. Source metadata and hashes are retained in the report. Nearest mapped soil is an approximate local azimuthal-equidistant distance to a recognized soil polygon within 25 km; it is diagnostic only and not an automatic fallback.

## Observed records

| City | Source symbol | Sand / silt / clay (%) | Gravel (source T_GRAVEL) | Organic carbon (source T_OC) | Source layer / feature ID |
|---|---|---|---:|---:|---|
| Montréal | CM | 42 / 36 / 22 | 9 | 1.00 | CM / 5802 |
| Los Angeles | FL | 39 / 41 / 20 | 4 | 0.90 | FL_LP_RG_Rocks / 29832 |
| São Paulo | FR | 52 / 7 / 41 | 1 | 1.90 | FR_NT_PT / 3954 |
| London | UR | unavailable | — | — | UR / 300 |
| Cairo | FL | 41 / 39 / 20 | 1 | 0.47 | FL_LP_RG_Rocks / 39738 |
| Nairobi | UR | unavailable | — | — | UR / 535 |
| Cape Town | PZ | 77 / 18 / 5 | 1 | 2.48 | PZ_HR / 15625 |
| Delhi | LX | 47 / 32 / 21 | 4 | 0.82 | LX_AC / 5153 |
| Tokyo | GL | 37 / 40 / 23 | 4 | 1.07 | GL_PL_Stagnosol / 6416 |
| Sydney | PZ | 90 / 7 / 3 | 3 | 2.85 | PZ_HR / 15619 |

All ten coordinates intersect exactly one source feature. Eight map to existing WRB catalog IDs; two are UR (urban, ISSOIL=0), with no measured soil composition. Nearest recognized soil: London FL approximately 13.3 km; Nairobi VR approximately 2.3 km. Do not substitute those automatically. Raw SHARE for mapped points ranges 15–67; no claim of majority composition or exact local soil. T_OC is organic carbon, not organic matter. No color data identified in these source fields.

## Verification and limitations
- Python archive extraction reproduced all ten records exactly in two runs (independent extracted-shapefile scan and portable ZIP adapter).
- Existing committed JavaScript lookup function bodies executed in JS isolate: ten synthetic checks passed and ten real clipped polygon lookups agreed with GIS results (8 mapped, 2 unmapped UR). Node CLI integration, browser and Quest not tested; no runtime or renderer changes.
- Global mapping needs a verified crosswalk: CR.shp lacks SU_SYMBOL entirely, and source codes DS, GR, PD, RK, GG, WR, NI, UR are not catalog IDs. Preserve unresolved codes and explicit non-soil classes. Do not blindly use numeric SU_CODE or layer names as group IDs.
- 5,000-zone simplification, 20 MB target, color/texture calibration and actual OSM shore testing remain pending. No source archive, derived GIS polygons or release packages committed. Distribution license review remains a gate.
- Context: existing scoped pilot, role/architecture guidance, issue #4, pilot.mjs, source layer schema/field summaries, ten GIS point records. Conservative cumulative estimate below 60,000 tokens, including tool outputs. No unrelated subsystem changed.
