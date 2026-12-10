"""Offline topology-aware RESOLVE Ecoregions 2017 -> ECO1.
Requires Fiona and Shapely >=2.1. No source downloads or gameplay side effects.
"""
import argparse
import hashlib
import json
import random
import sys
from pathlib import Path

import fiona
import shapely as s
from shapely.geometry import Polygon, LineString, box, shape, mapping
from shapely.strtree import STRtree

SCALE = 100000
GRID = 1 / SCALE
LIMITS = (2048, 100000, 200000, 4000000)
SOURCE_SHA = "be36d6209e443038d02e309f0447c6e7f2a62f5fe60c605ffe90d064952f2a60"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def parts(g):
    if g.geom_type == "Polygon":
        return [] if g.is_empty else [g]
    if hasattr(g, "geoms"):
        return [p for child in g.geoms for p in parts(child)]
    return []


class Progress:
    """Approximate work-stage completion, not a wall-clock ETA."""
    def __init__(self):
        self.last = None

    def report(self, percent, label):
        state = (int(percent), label)
        if state != self.last:
            print(f"[{state[0]:3d}%] {label}", file=sys.stderr, flush=True)
            self.last = state

    def items(self, start, end, label, done, total):
        if total:
            self.report(start + (end-start)*done/total, label)


def note(progress, percent, label):
    if progress is not None:
        progress.report(percent, label)


def tick(progress, start, end, label, done, total):
    if progress is not None:
        progress.items(start, end, label, done, total)


def read_features(features, progress=None):
    catalog, grouped = {}, {}
    invalid = lost = 0
    total = len(features) if progress is not None else 0
    for index, f in enumerate(features, 1):
        p = f["properties"]
        id_, biome = int(p["ECO_ID"]), int(p["BIOME_NUM"])
        if id_ != float(p["ECO_ID"]) or biome != float(p["BIOME_NUM"]) or not 0 <= id_ <= 0xffffffff or not 0 <= biome <= 255:
            raise ValueError("Invalid source ID")
        m = dict(id=id_, name=p["ECO_NAME"], biomeId=biome,
                 biome=p["BIOME_NAME"], realm=p["REALM"])
        if any(not isinstance(m[k], str) or not 0 < len(m[k]) <= 512 for k in ("name", "biome", "realm")):
            raise ValueError("Invalid metadata")
        if id_ in catalog and catalog[id_] != m:
            raise ValueError("Conflicting source metadata")
        catalog[id_] = m
        g = shape(f["geometry"])
        invalid += not g.is_valid
        repaired = parts(s.make_valid(g))
        if not repaired:
            raise ValueError(f"No polygonal source geometry: {id_}")
        for poly in repaired:
            w, south, e, north = poly.bounds
            # Source coordinates may exceed the legal range by floating-point noise.
            # The much coarser ECO1 precision grid snaps those values to the edge.
            epsilon = 1e-9
            if w < -180-epsilon or e > 180+epsilon or south < -90-epsilon or north > 90+epsilon:
                raise ValueError(f"Out-of-range source geometry: {id_}")
            rounded = parts(s.set_precision(poly, GRID))
            lost += not rounded
            grouped.setdefault(id_, []).extend(rounded)
        tick(progress, 2, 24, 'Normalizing source features', index, total)
    if not catalog or len(catalog) > LIMITS[0] or any(not grouped.get(i) for i in catalog):
        raise ValueError("Empty atlas or lost source identity")
    ids = sorted(catalog)
    geometries = []
    for index, id_ in enumerate(ids, 1):
        geometries.append(s.union_all(grouped[id_], grid_size=GRID))
        tick(progress, 24, 35, 'Combining ecosystem identities', index, len(ids))
    return [catalog[i] for i in ids], geometries, dict(invalid_source_features=invalid, subgrid_components_lost=lost)


def require_coverage(catalog, groups, stage):
    flat = [p for g in groups for p in g]
    if s.coverage_is_valid(flat):
        return
    ids = [m["id"] for m, group in zip(catalog, groups) for _ in group]
    invalid = s.coverage_invalid_edges(flat)
    affected = [(id_, edge) for id_, edge in zip(ids, invalid) if not edge.is_empty]
    examples = [(id_, tuple(round(v, 6) for v in edge.bounds))
                for id_, edge in affected[:12]]
    raise ValueError(f"{stage} invalid: {len(affected)} affected polygons; "
                     f"ecosystem IDs and edge bounds: {examples}; "
                     f"Shapely {s.__version__}, GEOS {s.geos_version_string}")


def split_touching_rings(poly):
    """Partition a valid face at touching rings using existing vertices only.

    A shell/hole or hole/hole touch can confuse GEOS coverage validation
    when a neighboring face occupies only part of that corner.
    Add interior triangulation chords, not artificial land or water.
    """
    rings = [LineString(r.coords) for r in [poly.exterior, *poly.interiors]]
    if len(rings) == 1:
        return [poly]
    tree = STRtree(rings)
    pairs = [(a, int(b)) for a, ring in enumerate(rings)
             for b in tree.query(ring, predicate="intersects") if b < a]
    if not pairs:
        return [poly]
    vertices = [set(r.coords) for r in rings]
    triangles = s.constrained_delaunay_triangles(poly)
    edges = set(tuple(sorted((a, b))) for tri in s.get_parts(triangles)
                for a, b in zip(tri.exterior.coords, list(tri.exterior.coords)[1:]))
    cuts = []
    for a, b in pairs:
        u, v = vertices[a], vertices[b]
        shared = u & v
        candidates = [LineString([x, y]) for x, y in edges
                      if ((x in u and y in v) or (x in v and y in u))
                      and x not in shared and y not in shared]
        candidates = [e for e in candidates if poly.contains(e.interpolate(.5, normalized=True))]
        if candidates:
            cuts.append(min(candidates, key=lambda e: (e.length, e.wkb)))
    if not cuts:
        return [poly]
    lines = s.union_all([poly.boundary, *cuts])
    revised = [p for p in s.polygonize(list(s.get_parts(lines))).geoms
               if poly.covers(p.representative_point())]
    if (not revised or not s.coverage_is_valid(revised)
            or not s.union_all(revised).equals(poly)):
        raise ValueError("Touching-ring repair changed a face or its coverage")
    return revised


def repair_touching_faces(catalog, groups):
    flat = [p for g in groups for p in g]
    if s.coverage_is_valid(flat):
        return groups, 0
    invalid = s.coverage_invalid_edges(flat)
    tree = STRtree(flat)
    candidates = set()
    for i, edge in enumerate(invalid):
        if not edge.is_empty:
            candidates.update(tree.query(flat[i], predicate="intersects"))
    result, index, split_count = [], 0, 0
    for group in groups:
        revised = []
        for poly in group:
            new = split_touching_rings(poly) if index in candidates else [poly]
            split_count += len(new) > 1
            revised.extend(new)
            index += 1
        result.append(revised)
    require_coverage(catalog, result, "Polygonized source faces after touching-ring repair")
    return result, split_count


def make_coverage(catalog, geometries, progress=None):
    # Node all borders once. Polygonized faces have matching shared edges.
    # Uncovered faces (including source holes and oceans) stay uncovered.
    note(progress, 35, 'Noding global boundaries (GEOS operation)')
    boundaries = s.union_all([g.boundary for g in geometries], grid_size=GRID)
    note(progress, 43, 'Polygonizing global boundaries (GEOS operation)')
    faces = list(s.polygonize(list(s.get_parts(boundaries))).geoms)
    tree = STRtree(geometries)
    groups = [[] for _ in catalog]
    overlap_faces = 0
    overlap_area = 0.0
    for index, face in enumerate(faces, 1):
        tick(progress, 48, 61, 'Assigning polygonized faces', index-1, len(faces))
        point = face.representative_point()
        matches = list(tree.query(point, predicate="within"))
        if not matches:
            continue
        if len(matches) > 1:
            overlap_faces += 1
            overlap_area += face.area
        # Resolve only pre-existing source overlaps. Prefer a named ecoregion
        # over generic Rock and Ice (0), then the smaller stable source ID.
        winner = min(matches, key=lambda i: (catalog[i]["id"] == 0, catalog[i]["id"]))
        groups[winner].append(face)
    if any(not g for g in groups):
        raise ValueError("Coverage repair lost an ecosystem identity")
    # Polygonized faces already share exactly noded edges. A second
    # precision-overlay union can disturb them; dissolve as a coverage instead.
    note(progress, 61, 'Validating and repairing touching rings (GEOS operation)')
    groups, split_count = repair_touching_faces(catalog, groups)
    result = []
    for index, group in enumerate(groups, 1):
        result.append(parts(s.coverage_union_all(group)))
        tick(progress, 64, 69, 'Dissolving faces by identity', index, len(groups))
    flat = [p for g in result for p in g]
    retained_faces = not s.coverage_is_valid(flat)
    if retained_faces:
        # Keep the verified faces rather than introduce a mismatched shared
        # edge. Same-ID internal boundaries are invisible to the atlas lookup.
        result = groups
        flat = [p for g in result for p in g]
    require_coverage(catalog, result, "Dissolved source coverage")
    note(progress, 70, 'Checking original footprint (GEOS operation)')
    source_union = s.union_all(geometries, grid_size=GRID)
    repaired_union = s.union_all(flat, grid_size=GRID)
    if not source_union.equals(repaired_union):
        raise ValueError("Coverage repair changed source footprint")
    return result, dict(source_overlap_faces=overlap_faces, source_overlap_area_degrees2=overlap_area,
                        retained_undissolved_faces=retained_faces, touching_faces_split=split_count)


def simplify_coverage(groups, tolerance, progress=None):
    flat = [p for g in groups for p in g]
    note(progress, 76, 'Simplifying shared boundaries (GEOS operation)')
    simplified = s.coverage_simplify(flat, tolerance, simplify_boundary=True) if tolerance else flat
    result, offset = [], 0
    for index, group in enumerate(groups, 1):
        revised = []
        for old, new in zip(group, simplified[offset:offset+len(group)]):
            new = s.set_precision(new, GRID)
            if new.geom_type != "Polygon" or new.is_empty or not new.is_valid:
                raise ValueError("Simplification collapsed a polygon")
            if len(new.interiors) != len(old.interiors):
                raise ValueError("Simplification lost a source hole")
            revised.append(new)
        result.append(revised)
        offset += len(group)
        tick(progress, 80, 85, 'Checking simplified polygons', index, len(groups))
    require_coverage([{"id": i} for i in range(len(result))], result,
                     "Simplified coverage (catalog indices)")
    return result


def uint(value):
    if not 0 <= value <= 0xffffffff:
        raise ValueError("Invalid varint")
    b = bytearray()
    while value >= 128:
        b.append((value & 127) | 128)
        value >>= 7
    b.append(value)
    return b


def encode(catalog, groups, progress=None):
    out = bytearray(b"ECO1") + uint(len(catalog))
    pc = rc = vc = 0
    for index, (meta, group) in enumerate(zip(catalog, groups), 1):
        out += uint(meta["id"]) + uint(len(group))
        for poly in sorted(group, key=lambda p: s.normalize(p).wkb):
            poly = s.normalize(poly)
            rings = [poly.exterior, *poly.interiors]
            out += uint(len(rings))
            pc += 1
            for ring in rings:
                coords = [(round(x*SCALE), round(y*SCALE)) for x, y in ring.coords]
                safe = [coords[0]]
                for a, b in zip(coords, coords[1:]):
                    if abs(a[0]-b[0]) > 180*SCALE:
                        # A horizontal polar edge in planar source coordinates
                        # is split without changing its locus. Never guess a
                        # dateline crossing elsewhere.
                        if a[1] != b[1] or abs(a[1]) < 89*SCALE:
                            raise ValueError(f"Uncut longitude edge: {meta['id']}")
                        safe.append(((a[0]+b[0])//2,a[1]))
                    safe.append(b)
                out += uint(len(safe))
                x = y = 0
                for nx, ny in safe:
                    if abs(nx)>180*SCALE or abs(ny)>90*SCALE:
                        raise ValueError("Coordinate out of range")
                    for delta in (nx-x, ny-y):
                        out += uint(2*delta if delta >= 0 else -2*delta-1)
                    x,y = nx,ny
                rc += 1
                vc += len(safe)
        tick(progress, 94, 99, 'Encoding ECO1 payload', index, len(catalog))
    if any(n > cap for n, cap in zip((len(catalog),pc,rc,vc), LIMITS)) or len(out)>96*1024*1024:
        raise ValueError("Package exceeds bounded reader limits")
    return bytes(out), dict(parts=pc,rings=rc,vertices=vc)


def compare_samples(original, final, total=20000, progress=None):
    a,b = STRtree(original),STRtree(final)
    rng = random.Random(318)
    same = new_overlap = lost = gained = 0
    for index in range(total):
        p = s.Point(rng.uniform(-180,180),rng.uniform(-90,90))
        x,y = set(a.query(p,predicate="within")),set(b.query(p,predicate="within"))
        same += x==y
        new_overlap += len(y)>1 and len(x)<=1
        lost += bool(x) and not y
        gained += bool(y) and not x
        tick(progress, 88, 94, 'Comparing geographic samples', index+1, total)
    return dict(sample_seed=318,sample_total=total,sample_equal=same,
                new_sample_overlaps=new_overlap,sample_lost=lost,sample_gained=gained)


def convert(source, output, tolerance):
    progress = Progress()
    note(progress, 0, 'Reading source and verifying SHA-256')
    source_bytes = source.read_bytes()
    source_hash = sha(source_bytes)
    if source_hash != SOURCE_SHA:
        raise ValueError("Source does not match the recorded owner-supplied archive")
    del source_bytes
    uri = "zip://" + str(source.resolve())
    layers = [n for n in fiona.listlayers(uri) if n.lower()=="ecoregions2017"]
    if len(layers)!=1:
        raise ValueError("Expected Ecoregions2017 layer")
    with fiona.open(uri,layer=layers[0]) as ds:
        if ds.crs.to_epsg()!=4326:
            raise ValueError("Expected EPSG:4326")
        note(progress, 2, 'Normalizing source features')
        catalog, original, stats = read_features(ds, progress)
    if len(catalog)!=847:
        raise ValueError("Expected all 847 source identities")
    groups, repairs = make_coverage(catalog,original,progress)
    final = simplify_coverage(groups,tolerance,progress)
    note(progress, 85, 'Preparing geographic sample comparison (GEOS operation)')
    sample = compare_samples(original,[s.union_all(g,grid_size=GRID) for g in final],progress=progress)
    if sample["sample_equal"] < 19960 or sample["new_sample_overlaps"]:
        raise ValueError(f"Geographic sample gate failed: {sample}")
    geometry,counts = encode(catalog,final,progress)
    dictionary=json.dumps(catalog,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode()
    manifest=dict(status="validated",format="ECO1",source="RESOLVE Ecoregions 2017",
        source_url="https://storage.googleapis.com/teow2016/Ecoregions2017.zip",
        citation="Dinerstein et al. 2017, doi:10.1093/biosci/bix014",license="CC BY 4.0",
        source_sha256=source_hash,coordinate_scale=SCALE,simplification_degrees=tolerance,
        coverage_valid=True,ids_retained=len(catalog),geometry_bytes=len(geometry),
        dictionary_bytes=len(dictionary),geometry_sha256=sha(geometry),dictionary_sha256=sha(dictionary),
        overlap_policy="nonzero ID before 0, then lowest ID; only original overlaps",
        shapely_version=s.__version__,geos_version=s.geos_version_string,**stats,**repairs,**sample,**counts)
    note(progress, 99, "Writing payloads and manifest")
    output.mkdir(parents=True,exist_ok=False)
    (output/"ecosystems.bin").write_bytes(geometry)
    (output/"catalog.json").write_bytes(dictionary)
    (output/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    note(progress, 100, 'Conversion complete')
    return manifest


def self_test():
    def feature(i,g):
        return dict(properties=dict(ECO_ID=i,ECO_NAME=str(i),BIOME_NUM=1,BIOME_NAME="Forest",REALM="Test"),geometry=mapping(g))
    a=Polygon([(0,0),(1,0),(1.01,.5),(1,1),(0,1),(0,0)])
    b=Polygon([(1,0),(2,0),(2,1),(1,1),(1.01,.5),(1,0)])
    catalog,original,_=read_features([feature(1,a),feature(2,b),feature(1,box(5,5,5.001,5.001))])
    groups,stats=make_coverage(catalog,original)
    assert stats["source_overlap_faces"]==0
    final=simplify_coverage(groups,.01)
    assert len(final[0])==2 and s.coverage_is_valid([p for g in final for p in g])
    payload,counts=encode(catalog,final)
    assert payload[:4]==b"ECO1" and counts["parts"]==3
    catalog,original,_=read_features([feature(0,box(0,0,2,2)),feature(1,box(1,1,3,3))])
    groups,stats=make_coverage(catalog,original)
    assert stats["source_overlap_faces"]==1
    assert not s.union_all(groups[0]).contains(s.Point(1.5,1.5))
    assert s.union_all(groups[1]).contains(s.Point(1.5,1.5))
    # Multiple adjacent faces of one identity must dissolve without
    # deleting a node on the shared border with another identity.
    c = [{"id": 0}, {"id": 1}, {"id": 2}]
    source = [box(0,0,2,2), box(1,1,3,3), box(2,0,4,1)]
    groups, stats = make_coverage(c, source)
    require_coverage(c, groups, "Regression coverage")
    assert not stats["retained_undissolved_faces"]
    assert [sum(p.area for p in g) for g in groups] == [3,4,2]
    # A hole touching its shell can trigger invalid-edge diagnostics on a
    # neighboring valid face that occupies only a portion of the hole.
    outer = Polygon([(-5,0),(0,0),(5,0),(5,-5),(-5,-5)],
                    [[(0,0),(2,-1),(-2,-2),(-1,-1),(0,0)]])
    neighbor = Polygon([(0,0),(2,-1),(-2,-2),(-1,-1),(0,-1)])
    fixed, count = repair_touching_faces([{"id": 1}, {"id": 2}], [[outer], [neighbor]])
    assert s.union_all(fixed[0]).equals(outer)
    assert s.union_all(fixed[1]).equals(neighbor)
    assert s.coverage_is_valid([p for g in fixed for p in g])
    # Actual source feature 134 reaches 180.0000000000001 degrees.
    _, edge, _ = read_features([feature(1, box(179.9, -85, 180.0000000000001, -84.9))])
    assert edge[0].bounds[2] == 180
    try:
        read_features([feature(1, box(179.9, -85, 180.001, -84.9))])
    except ValueError:
        pass
    else:
        raise AssertionError("Materially out-of-range coordinate accepted")
    print("Synthetic topology and ECO1 conversion checks passed")


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source",type=Path,nargs="?")
    p.add_argument("output",type=Path,nargs="?")
    p.add_argument("--tolerance",type=float,default=.01)
    p.add_argument("--self-test",action="store_true")
    args=p.parse_args()
    if args.self_test:
        self_test()
    elif args.source and args.output and 0<=args.tolerance<=.05:
        print(json.dumps(convert(args.source,args.output,args.tolerance),indent=2))
    else:
        p.error("provide original source ZIP and a new output directory, or --self-test")
