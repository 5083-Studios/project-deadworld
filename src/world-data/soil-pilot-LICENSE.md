# Soil pilot geographic data license

`soil-pilot-data.js` contains small clipped/rounded records derived from ISRIC – World Soil Information, *Soils of the World, according to WRB 2014 (update 2015)*. Source metadata: https://data.isric.org/srv/api/records/wrb2014-map. Original archive: https://files.isric.org/public/WRB/WRB2014_soil_map.zip, SHA-256 500b9329051ba06c890f83008862ec6ddc3995d8afd9ead219e544aac66cdbe2.

The derived geographic data is made available under the Open Database License 1.0: https://opendatacommons.org/licenses/odbl/1-0/. This file in its entirety is the distributed pilot database; it is separate from the software and original appearance recipes. The source polygons were clipped to ±0.005° of ten city centers; coordinates rounded to ten decimal places. London and Nairobi are inferred from nearby soils, not measured city soils. See `tools/soil/real-source-validation.md` and `tools/soil/extract_wrb.py` for reproduction.

No OpenStreetMap data is included yet. For future OSM-derived shore records, retain separate ODbL provenance and © OpenStreetMap contributors attribution. Full release pack licensing and retention remain review gates.
