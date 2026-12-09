"""Offline RESOLVE Ecoregions 2017 polygon import. Python 3, Fiona, Shapely >=2.1."""
import argparse
import hashlib
import json
from pathlib import Path

import fiona
import shapely
from shapely.geometry import shape

FORMAT = "ecoregions-polygon-v1"
MAX_BYTES = 96 * 1024 * 1024
MAX_VERTICES = 4_000_000
MAX_POLYGONS = 100_000
MAX_REFERENCES = 1_000_000


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def polygon_parts(g):
    if g.geom_type == "Polygon":
        return [g]
    if g.geom_type == "MultiPolygon":
        return list(g.geoms)
    raise ValueError("Expected polygon or multipolygon")


def build(features, tolerance):
    regions = {}
    parts = []
    ids = []
    for feature in features:
        p = feature["properties"]
        id_, biome_id = int(p["ECO_ID"]), int(p["BIOME_NUM"])
        if id_ < 0 or biome_id < 0 or biome_id > 255 or id_ != float(p["ECO_ID"]) or biome_id != float(p["BIOME_NUM"]):
            raise ValueError("Invalid source ID")
        meta = dict(id=id_, name=p["ECO_NAME"], biomeId=biome_id,
                    biome=p["BIOME_NAME"], realm=p["REALM"])
        if not all(isinstance(meta[k], str) and 0 < len(meta[k]) <= 512 for k in ("name", "biome", "realm")):
            raise ValueError("Missing metadata")
        if id_ in regions:
            if any(regions[id_][k] != v for k, v in meta.items()):
                raise ValueError("Conflicting source ID metadata")
        else:
            regions[id_] = dict(meta, polygons=[])
        g = shape(feature["geometry"])
        if g.is_empty or not g.is_valid:
            raise ValueError(f"Invalid source geometry for {id_}; investigate before conversion")
        for poly in polygon_parts(g):
            parts.append(poly)
            ids.append(id_)
    if not regions or len(regions) > 2048 or len(parts) > MAX_POLYGONS:
        raise ValueError("Atlas count limit")
    # Only simplify valid coverages as a whole to preserve shared edges.
    # Never independently simplify neighbouring polygons.
    if tolerance:
        if not shapely.coverage_is_valid(parts):
            raise ValueError("Source is not an edge-matched coverage; retry --tolerance 0 or inspect source")
        parts = shapely.coverage_simplify(parts, tolerance, simplify_boundary=False)
        if not shapely.coverage_is_valid(parts):
            raise ValueError("Simplification invalidated coverage")
    vertex_count = references = 0
    for id_, poly in zip(ids, parts):
        if poly.is_empty or not poly.is_valid or poly.geom_type != "Polygon":
            raise ValueError("Polygon lost or invalid after simplification")
        west, south, east, north = poly.bounds
        if west < -180 or east > 180 or south < -90 or north > 90:
            raise ValueError("Coordinates outside EPSG:4326 bounds")
        index = lambda v, offset, maximum: min(maximum, int((v + offset) // 5))
        references += (index(east,180,71)-index(west,180,71)+1)*(index(north,90,35)-index(south,90,35)+1)
        if references > MAX_REFERENCES:
            raise ValueError("Spatial index cap exceeded")
        rings = []
        for ring in [poly.exterior, *poly.interiors]:
            coords = [[float(x), float(y)] for x, y in ring.coords]
            for a, b in zip(coords, coords[1:]):
                if abs(a[0]-b[0]) > 180 and not (a[1] == b[1] and abs(a[1]) == 90):
                    raise ValueError(f"Uncut antimeridian edge for {id_}; inspect original geometry")
            vertex_count += len(coords)
            if vertex_count > MAX_VERTICES:
                raise ValueError("Vertex cap exceeded; evaluate a bounded regional representation")
            rings.append(coords)
        regions[id_]["polygons"].append(rings)
    return dict(format=FORMAT, regions=[regions[k] for k in sorted(regions)]), vertex_count


def convert(source, output, tolerance):
    if source.suffix.lower() == ".zip":
        uri = "zip://" + str(source.resolve())
        layers = fiona.listlayers(uri)
        matches = [name for name in layers if name.lower() == "ecoregions2017"]
        if len(matches) != 1:
            raise ValueError("Expected Ecoregions2017 shapefile in source archive")
        options = {"layer": matches[0]}
    else:
        uri, options = str(source), {}
    with fiona.open(uri, **options) as ds:
        if ds.crs.to_epsg() != 4326:
            raise ValueError("Expected WGS84 geographic coordinates")
        atlas, vertices = build(ds, tolerance)
    payload = json.dumps(atlas, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    if len(payload) > MAX_BYTES:
        raise ValueError("Package exceeds experimental 96 MiB cap")
    manifest = dict(format=FORMAT, source="RESOLVE Ecoregions 2017",
                    source_url="https://storage.googleapis.com/teow2016/Ecoregions2017.zip",
                    citation="Dinerstein et al. 2017, BioScience, doi:10.1093/biosci/bix014",
                    license="CC-BY-4.0", source_sha256=digest(source) if source.suffix.lower()==".zip" else None,
                    simplification_tolerance_degrees=tolerance, coastline_simplified=False,
                    regions=len(atlas["regions"]), vertices=vertices,
                    bytes=len(payload), sha256=hashlib.sha256(payload).hexdigest(),
                    coverage="source polygons only; unmatched points remain unknown")
    output.mkdir(parents=True, exist_ok=False)
    (output / "ecosystems.json").write_bytes(payload)
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2)+"\n", encoding="utf-8")
    return manifest


def self_test():
    from shapely.geometry import box, mapping
    def f(i, g):
        return {"properties": {"ECO_ID": i, "ECO_NAME": str(i), "BIOME_NUM": 1,
                               "BIOME_NAME": "Synthetic", "REALM": "Synthetic"},
                "geometry": mapping(g)}
    for tolerance in (0, 0.005):
        atlas, vertices = build([f(1, box(0,0,1,1)), f(2, box(1,0,2,1))], tolerance)
        assert len(atlas["regions"]) == 2 and vertices == 10
    try:
        build([f(1, box(0,0,2,2)), f(2, box(1,1,3,3))], 0.005)
    except ValueError:
        pass
    else:
        raise AssertionError("Overlapping coverage was simplified")
    print("Synthetic ecosystem conversion checks passed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?")
    parser.add_argument("output", type=Path, nargs="?")
    parser.add_argument("--tolerance", type=float, default=0.005)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    elif args.source and args.output and 0 <= args.tolerance <= 0.05:
        print(json.dumps(convert(args.source, args.output, args.tolerance), indent=2))
    else:
        parser.error("provide source ZIP and new output directory, or --self-test")
