"""Offline independent-polygon RESOLVE Ecoregions 2017 -> ECO1.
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
from shapely.geometry import Polygon, box, shape, mapping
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


def safe_edges(poly):
    for ring in [poly.exterior, *poly.interiors]:
        coords = list(ring.coords)
        for a, b in zip(coords, coords[1:]):
            if abs(a[0]-b[0]) > 180 and not (a[1] == b[1] and abs(a[1]) >= 89):
                return False
    return True


def simplify_part(poly, tolerance):
    # Preserve each component and its interior anchor, not a global coverage.
    anchor = poly.representative_point()
    # Fast simplification first. More expensive local topology preservation
    # is only needed if this component loses its anchor or becomes invalid.
    for tol, preserve in dict.fromkeys(((tolerance, False), (tolerance, True),
                                       (tolerance/4, True), (0, True))):
        candidate = s.simplify(poly, tol, preserve_topology=preserve) if tol else poly
        if candidate.is_empty or not candidate.is_valid:
            continue
        rounded = parts(s.set_precision(candidate, GRID))
        if (rounded and all(p.is_valid and safe_edges(p) for p in rounded)
                and any(p.covers(anchor) for p in rounded)):
            return rounded, (preserve and bool(tol)) or tol != tolerance
    # The fixed ECO1 grid may split a narrow connection or collapse a
    # subgrid island. Keep every representable piece of the original.
    rounded = parts(s.set_precision(poly, GRID))
    if any(not p.is_valid or not safe_edges(p) for p in rounded):
        raise ValueError("Unsafe original polygon after quantization")
    return rounded, True


def read_features(features, tolerance, progress=None):
    catalog, original, final = {}, {}, {}
    stats = dict(invalid_source_features=0, source_parts=0,
                 subgrid_components_lost=0, components_using_fallback=0)
    total = len(features)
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
        original.setdefault(id_, [])
        final.setdefault(id_, [])
        g = shape(f["geometry"])
        if not g.is_valid:
            stats["invalid_source_features"] += 1
            g = s.make_valid(g)
        repaired = parts(g)
        if not repaired:
            raise ValueError(f"No polygonal source geometry: {id_}")
        for poly in repaired:
            w, south, e, north = poly.bounds
            epsilon = 1e-9
            if w < -180-epsilon or e > 180+epsilon or south < -90-epsilon or north > 90+epsilon:
                raise ValueError(f"Out-of-range source geometry: {id_}")
            original[id_].append(poly)
            stats["source_parts"] += 1
            try:
                revised, fallback = simplify_part(poly, tolerance)
            except ValueError as exc:
                raise ValueError(f"Ecosystem {id_}: {exc}") from exc
            stats["components_using_fallback"] += fallback
            stats["subgrid_components_lost"] += not revised
            final[id_].extend(revised)
        tick(progress, 2, 80, "Simplifying ecosystems and retaining islands", index, total)
    ids = sorted(catalog)
    if not ids or len(ids) > LIMITS[0] or any(not final[i] for i in ids):
        raise ValueError("Empty atlas or lost source identity")
    return [catalog[i] for i in ids], [original[i] for i in ids], [final[i] for i in ids], stats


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
    def indexed(groups):
        flat = [p for group in groups for p in group]
        owners = [i for i, group in enumerate(groups) for _ in group]
        return STRtree(flat), owners

    a, ai = indexed(original)
    b, bi = indexed(final)
    rng = random.Random(318)
    same = new_overlap = lost = gained = 0

    def matches(tree, owners, point):
        result = set()
        for j in tree.query(point):
            geom = tree.geometries[j]
            s.prepare(geom)
            if geom.contains(point):
                result.add(owners[j])
        return result

    for index in range(total):
        p = s.Point(rng.uniform(-180,180), rng.uniform(-90,90))
        x, y = matches(a, ai, p), matches(b, bi, p)
        same += x == y
        new_overlap += len(y) > 1 and len(x) <= 1
        lost += bool(x) and not y
        gained += bool(y) and not x
        tick(progress, 80, 94, "Comparing geographic samples", index+1, total)
    return dict(sample_seed=318, sample_total=total, sample_equal=same,
                new_sample_overlaps=new_overlap, sample_lost=lost, sample_gained=gained)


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
        note(progress, 2, "Simplifying ecosystems and retaining islands")
        catalog, original, final, stats = read_features(ds, tolerance, progress)
    if len(catalog) != 847:
        raise ValueError("Expected all 847 source identities")
    note(progress, 80, "Comparing geographic samples")
    sample = compare_samples(original, final, progress=progress)
    if sample["sample_equal"] < 19900:
        raise ValueError(f"Geographic sample gate failed: {sample}")
    geometry,counts = encode(catalog,final,progress)
    dictionary=json.dumps(catalog,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode()
    manifest=dict(status="validated",format="ECO1",validation="independent-polygons-v1",source="RESOLVE Ecoregions 2017",
        source_url="https://storage.googleapis.com/teow2016/Ecoregions2017.zip",
        citation="Dinerstein et al. 2017, doi:10.1093/biosci/bix014",license="CC BY 4.0",
        source_sha256=source_hash,coordinate_scale=SCALE,simplification_degrees=tolerance,
        coverage_valid=False,ids_retained=len(catalog),geometry_bytes=len(geometry),
        dictionary_bytes=len(dictionary),geometry_sha256=sha(geometry),dictionary_sha256=sha(dictionary),
        overlap_policy="independent polygons; minor overlaps and gaps measured by samples",
        shapely_version=s.__version__,geos_version=s.geos_version_string,**stats,**sample,**counts)
    note(progress, 99, "Writing payloads and manifest")
    output.mkdir(parents=True,exist_ok=False)
    (output/"ecosystems.bin").write_bytes(geometry)
    (output/"catalog.json").write_bytes(dictionary)
    (output/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    note(progress, 100, 'Conversion complete')
    return manifest


def self_test():
    def feature(i, g):
        return dict(properties=dict(ECO_ID=i,ECO_NAME=str(i),BIOME_NUM=1,
                    BIOME_NAME="Forest",REALM="Test"),geometry=mapping(g))

    a = Polygon([(0,0),(1,0),(1.001,.5),(1,1),(0,1),(0,0)],
                [[(.2,.2),(.4,.2),(.4,.4),(.2,.4),(.2,.2)]])
    island = box(5,5,5.0001,5.0001)
    b = box(.999,0,2,1)
    catalog, original, final, stats = read_features(
        [feature(1,a),feature(1,island),feature(2,b)], .01)
    assert len(final[0]) == 2 and stats["subgrid_components_lost"] == 0
    assert any(p.covers(island.representative_point()) for p in final[0])
    assert not final[0][0].covers(s.Point(.3,.3))
    assert all(p.is_valid for group in final for p in group)
    assert len(catalog) == 2
    payload, counts = encode(catalog,final)
    assert payload[:4] == b"ECO1" and counts["parts"] == 3
    assert compare_samples(original,original,100)["sample_equal"] == 100

    # Original-source roundoff at the Antarctic longitude boundary.
    _, _, edge, _ = read_features([feature(1,box(179.9,-85,180.0000000000001,-84.9))], .01)
    assert edge[0][0].bounds[2] == 180
    try:
        read_features([feature(1,box(179.9,-85,180.001,-84.9))], .01)
    except ValueError:
        pass
    else:
        raise AssertionError("Materially out-of-range coordinate accepted")
    print("Independent polygon, island, overlap and ECO1 checks passed")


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
