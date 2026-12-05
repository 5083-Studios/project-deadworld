"""Offline developer pilot: extract actual ISRIC source polygons around ten city points."""
import argparse
import hashlib
import json
import math
from pathlib import Path
from zipfile import ZipFile

import fiona
from pyproj import CRS, Transformer
from shapely import make_valid
from shapely.geometry import Point, box, mapping, shape
from shapely.ops import transform

CITIES = [('Montréal', 45.5017, -73.5673), ('Los Angeles', 34.0522, -118.2437),
          ('São Paulo', -23.5505, -46.6333), ('London', 51.5074, -0.1278),
          ('Cairo', 30.0444, 31.2357), ('Nairobi', -1.2921, 36.8219),
          ('Cape Town', -33.9249, 18.4241), ('Delhi', 28.6139, 77.209),
          ('Tokyo', 35.6762, 139.6503), ('Sydney', -33.8688, 151.2093)]
KNOWN = set('AC AL AN AT AR CH CL CM CR DU FR FL GL GY HS KS LP LX LV NT PH PL PT PZ RG RT SC SN ST TC UM VR'.split())
FIELDS = 'ID GRIDCODE MU_GLOBAL SU_SYMBOL SU_CODE ISSOIL SHARE T_SAND T_SILT T_CLAY T_GRAVEL T_OC T_USDA_TEX'.split()


def extract(path):
    with ZipFile(path) as archive:
        layers = sorted(n for n in archive.namelist() if n.endswith('.shp') and '/' not in n)
    if not layers:
        raise ValueError('No root-level shapefile layers in archive')
    results = [{'city': city, 'latitude': y, 'longitude': x, 'matches': [], 'nearestMappedSoil': None}
               for city, y, x in CITIES]
    transforms = [Transformer.from_crs('EPSG:4326', CRS.from_proj4(
        f'+proj=aeqd +lat_0={y} +lon_0={x} +datum=WGS84 +units=m'), always_xy=True).transform
                  for _, y, x in CITIES]
    features, missing_symbol_layers, count = [], [], 0
    for layer in layers:
        with fiona.open(f'zip://{path.resolve()}!{layer}') as source:
            count += len(source)
            if source.crs.to_epsg() != 4326:
                raise ValueError(f'{layer}: expected EPSG:4326')
            if 'SU_SYMBOL' not in source.schema['properties']:
                missing_symbol_layers.append(layer)
            for i, (_, y, x) in enumerate(CITIES):
                dx, dy = .35 / max(.1, math.cos(math.radians(y))), .35
                bounds = (x-dx, y-dy, x+dx, y+dy)
                point = Point(x, y)
                for f in source.filter(bbox=bounds):
                    if f.geometry is None:
                        continue
                    geometry = shape(f.geometry)
                    if not geometry.is_valid:
                        geometry = make_valid(geometry)
                    props = {k: f.properties.get(k) for k in FIELDS}
                    props.update(layer=layer, featureId=f.id)
                    if geometry.covers(point):
                        results[i]['matches'].append(props)
                        clip = geometry.intersection(box(x-.005, y-.005, x+.005, y+.005))
                        if clip.geom_type not in ('Polygon', 'MultiPolygon'):
                            raise ValueError(f'{layer}/{f.id}: non-polygon city intersection')
                        features.append({'type': 'Feature', 'properties': props, 'geometry': mapping(clip)})
                    if props['SU_SYMBOL'] not in KNOWN or props['ISSOIL'] != 1:
                        continue
                    clip = geometry.intersection(box(*bounds))
                    if clip.is_empty:
                        continue
                    distance = transform(transforms[i], clip).distance(Point(0, 0))
                    best = results[i]['nearestMappedSoil']
                    if distance <= 25000 and (best is None or distance < best['distanceM']):
                        results[i]['nearestMappedSoil'] = {'distanceM': distance, **props}
    with path.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    report = {'source': 'ISRIC WRB2014 soil map, update 2015',
              'sourceUrl': 'https://doi.org/10.17027/isric-wdcsoils-h7aa-qm24',
              'sourceLicense': 'ODbL 1.0', 'sourceSha256': digest, 'sourceBytes': path.stat().st_size,
              'sourceFeatureCount': count, 'layerCount': len(layers), 'classificationField': 'SU_SYMBOL',
              'missingSymbolLayers': missing_symbol_layers, 'results': results}
    return report, {'type': 'FeatureCollection', 'features': features}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    report, clips = extract(args.archive)
    args.output.mkdir(parents=True, exist_ok=True)
    for name, payload in [('city-report.json', report), ('city-clips.geojson', clips)]:
        (args.output / name).write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
