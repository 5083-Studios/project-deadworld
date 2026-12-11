"""Offline ESA WorldCover 2021 vegetation pilot. Requires numpy and rasterio."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import from_bounds, Window

BOUNDS = (-43.4, -23.02, -43.2, -22.82)  # west, south, east, north
TILE = "ESA_WorldCover_10m_2021_v200_S24W045_Map.tif"
FIELDS = {"trees": 10, "shrubs": 20, "grassland": 30, "cropland": 40,
          "mangroves": 95, "herbaceous_wetland": 90}
VALID = (10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100)
N = 12  # 12 x 12 source pixels; 0.001 degree per output cell
PIXEL = 1 / 12000


def aggregate(a):
    if a.dtype != np.uint8 or a.ndim != 2 or any(s == 0 or s % N for s in a.shape):
        raise ValueError("Expected nonempty uint8 raster aligned to 12-pixel cells")
    if not np.isin(a, (0, *VALID)).all():
        raise ValueError("Unexpected WorldCover class")
    blocks = a.reshape(a.shape[0] // N, N, a.shape[1] // N, N)
    counts = [(blocks == c).sum(axis=(1, 3)) for c in FIELDS.values()]
    counts.append((blocks != 0).sum(axis=(1, 3)))
    return np.stack(counts, axis=-1).astype(np.uint8)


def read_region(ds, bounds):
    t = ds.transform
    if (ds.crs is None or ds.crs.to_epsg() != 4326 or ds.count != 1
            or ds.dtypes[0] != "uint8" or ds.nodata not in (None, 0)
            or not np.allclose((t.a, t.e, t.b, t.d), (PIXEL, -PIXEL, 0, 0), atol=1e-12, rtol=0)):
        raise ValueError("Unexpected source CRS, resolution, band or nodata")
    w = from_bounds(*bounds, transform=t)
    values = (w.col_off, w.row_off, w.width, w.height)
    rounded = tuple(round(v) for v in values)
    if not np.allclose(values, rounded, atol=1e-6, rtol=0):
        raise ValueError("Unaligned source window")
    x, y, width, height = rounded
    if (x < 0 or y < 0 or width <= 0 or height <= 0 or x + width > ds.width
            or y + height > ds.height or width * height > 6_000_000
            or any(v % N for v in rounded)):
        raise ValueError("Window outside source, pilot limit or cell grid")
    return ds.read(1, window=Window(*rounded), masked=True).filled(0)


def sha256_file(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def convert(source, output):
    with rasterio.open(source) as ds:
        if (ds.width, ds.height) != (36000, 36000) or not np.allclose(
                tuple(ds.bounds), (-45, -24, -42, -21), atol=1e-8, rtol=0):
            raise ValueError("Expected S24W045 WorldCover tile extent")
        a = read_region(ds, BOUNDS)
    cells = aggregate(a)
    payload = cells.tobytes(order="C")
    valid = int(cells[:, :, -1].sum())
    manifest = {
        "format": "vegetation-pilot-v1", "source": "ESA WorldCover 10 m 2021 v200",
        "doi": "10.5281/zenodo.7254221", "license": "CC-BY-4.0",
        "attribution": "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium",
        "source_tile": TILE, "source_sha256": sha256_file(source),
        "bounds_wsen_degrees": BOUNDS, "cell_degrees": 0.001,
        "rows": cells.shape[0], "columns": cells.shape[1],
        "order": "north-to-south rows, west-to-east columns, interleaved uint8 counts",
        "fields": [*FIELDS, "valid_pixels"], "pixels_per_cell": N * N,
        "bytes": len(payload), "sha256": hashlib.sha256(payload).hexdigest(),
        "valid_pixels": valid, "total_pixels": int(a.size),
        "class_pixel_counts": {str(int(c)): int((a == c).sum()) for c in np.unique(a)},
    }
    output.mkdir(parents=True, exist_ok=False)
    (output / "vegetation.bin").write_bytes(payload)
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def self_test():
    from rasterio.io import MemoryFile
    from rasterio.transform import from_origin
    a = np.zeros((24, 24), dtype=np.uint8)
    a[:12, :12] = 10
    a[:6, 12:] = 20
    a[6:12, 12:] = 30
    a[12:, :12] = 50
    a[12:18, 12:] = 95
    with MemoryFile() as f:
        with f.open(driver="GTiff", width=24, height=24, count=1, dtype="uint8",
                    crs="EPSG:4326", transform=from_origin(-43.4, -22.82, PIXEL, PIXEL), nodata=0) as ds:
            ds.write(a, 1)
            b = read_region(ds, (-43.4, -22.822, -43.398, -22.82))
            assert np.array_equal(a, b)
    result = aggregate(b)
    assert result.shape == (2, 2, 7)
    assert result[0, 0].tolist() == [144, 0, 0, 0, 0, 0, 144]
    assert result[0, 1].tolist() == [0, 72, 72, 0, 0, 0, 144]
    assert result[1, 0].tolist() == [0, 0, 0, 0, 0, 0, 144]
    assert result[1, 1].tolist() == [0, 0, 0, 0, 72, 0, 72]
    assert aggregate(np.zeros((12, 12), np.uint8)).sum() == 0
    assert result.nbytes == 28
    for bad in (np.full((12, 12), 99, np.uint8), np.zeros((11, 12), np.uint8)):
        try:
            aggregate(bad)
        except ValueError:
            continue
        raise AssertionError("Invalid input accepted")
    print("Vegetation pilot synthetic GeoTIFF checks passed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?")
    parser.add_argument("output", type=Path, nargs="?")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    elif args.source and args.output:
        print(json.dumps(convert(args.source, args.output), indent=2))
    else:
        parser.error("provide local source GeoTIFF and new output directory, or --self-test")
