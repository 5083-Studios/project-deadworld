#!/usr/bin/env python3
"""Prepare local CC0 bark maps. Network access is build-time only."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import urllib.parse
import urllib.request
import zipfile
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / "assets" / "trees" / "bark"
SOURCES = json.loads((ROOT / "sources.json").read_text(encoding="utf-8"))
LIMIT = 80 * 1024 * 1024
SIZE = {"albedo": (512, 512), "normal": (256, 512)}
Image.MAX_IMAGE_PIXELS = 32 * 1024 * 1024

def digest(data):
    return hashlib.sha256(data).hexdigest()

def fetch(url):
    if urllib.parse.urlparse(url).scheme != "https":
        raise ValueError("HTTPS source required")
    request = urllib.request.Request(url, headers={"User-Agent": "ProjectDeadworldBarkImporter/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        data = response.read(LIMIT + 1)
    if len(data) > LIMIT:
        raise ValueError("source download exceeds limit")
    return data

def polyhaven(source):
    maps = json.loads(fetch("https://api.polyhaven.com/files/" + source["asset"]))
    def file(key, formats):
        for resolution in ("1k", "2k"):
            variants = maps.get(key, {}).get(resolution, {})
            for ext in formats:
                entry = variants.get(ext)
                if entry and "url" in entry:
                    return fetch(entry["url"]), entry["url"]
        raise ValueError("missing supported map: " + key)
    a, au = file("diff", ("png", "jpg"))
    n, nu = file("nor_gl", ("png", "jpg"))
    return a, n, [au, nu]

def ambientcg(source):
    url = "https://ambientcg.com/get?file=" + source["asset"] + "_1K-JPG.zip"
    with zipfile.ZipFile(io.BytesIO(fetch(url))) as archive:
        def extract(suffix):
            entries = [x for x in archive.infolist() if x.filename.lower().endswith(suffix)]
            if len(entries) != 1 or entries[0].file_size > LIMIT:
                raise ValueError("missing or oversized archive member: " + suffix)
            return archive.read(entries[0])
        return extract("_color.jpg"), extract("_normalgl.jpg"), [url]

def cc0materials(source):
    # The provider's single-map download endpoint can return either an image or a zip.
    def file(name):
        query = urllib.parse.urlencode({"format": "PNG", "maps": name, "res": "1K"})
        url = "https://cc0materials.com/api/download/" + source["asset"] + "?" + query
        data = fetch(url)
        if zipfile.is_zipfile(io.BytesIO(data)):
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                entries = [x for x in archive.infolist() if x.filename.lower().endswith((".png", ".jpg", ".jpeg"))]
                if len(entries) != 1 or entries[0].file_size > LIMIT:
                    raise ValueError("ambiguous single-map archive")
                data = archive.read(entries[0])
        return data, url
    a, au = file("Diffuse")
    n, nu = file("Normal (GL)")
    return a, n, [au, nu]

def prepare(data, kind, dx=False):
    with Image.open(io.BytesIO(data)) as im:
        im.load()
        rgb = im.convert("RGB").resize(SIZE[kind], Image.Resampling.LANCZOS)
    if kind == "normal":
        def normalize(pixel):
            x, y, z = [c / 127.5 - 1 for c in pixel]
            if dx:
                y = -y
            z = max(0.0, z)
            length = (x*x + y*y + z*z)**.5
            vector = (0, 0, 1) if length < .00001 else (x/length, y/length, z/length)
            return tuple(round((c+1)*127.5) for c in vector)
        rgb.putdata([normalize(p) for p in rgb.getdata()])
    out = io.BytesIO()
    rgb.save(out, format="PNG", optimize=True)
    return out.getvalue()

def install(name, a, n, urls, dx=False):
    source = SOURCES[name]
    if source["license"] != "CC0-1.0":
        raise ValueError("not a permitted source")
    maps = {"albedo": prepare(a, "albedo"), "normal": prepare(n, "normal", dx)}
    dest = ROOT / name
    dest.mkdir(parents=True, exist_ok=True)
    metadata = {
        "source": source,
        "downloadUrls": urls,
        "originalSha256": {"albedo": digest(a), "normal": digest(n)},
        "sourceNormal": "DX" if dx else "GL",
        "processedSha256": {k: digest(v) for k, v in maps.items()},
        "dimensions": SIZE,
        "processing": "RGB PNG resize; normalized GL normal vectors; no synthesized bark",
    }
    # Metadata is published last; interrupted imports fail verification.
    for key, data in maps.items():
        temp = dest / (key + ".tmp")
        temp.write_bytes(data)
        temp.replace(dest / (key + ".png"))
    temp = dest / "provenance.tmp"
    temp.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    temp.replace(dest / "provenance.json")

def verify(name):
    dest = ROOT / name
    try:
        metadata = json.loads((dest / "provenance.json").read_text(encoding="utf-8"))
        if metadata["source"] != SOURCES[name] or metadata["source"]["license"] != "CC0-1.0":
            raise ValueError("unapproved provenance")
        for kind, size in SIZE.items():
            data = (dest / (kind + ".png")).read_bytes()
            if digest(data) != metadata["processedSha256"][kind]:
                raise ValueError("hash mismatch: " + kind)
            with Image.open(io.BytesIO(data)) as im:
                if im.size != size or im.mode != "RGB" or im.format != "PNG":
                    raise ValueError("incorrect map format: " + kind)
                im.verify()
        return True
    except (OSError, ValueError, KeyError) as err:
        print(f"{name}: {err}")
        return False

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--only", choices=SOURCES, help="prepare or verify one family")
    p.add_argument("--verify", action="store_true", help="no network; verify installed files")
    p.add_argument("--manual", nargs=3, metavar=("ID", "ALBEDO", "NORMAL"),
                   help="import files from the exact listed CC0 source after checking license and appearance")
    p.add_argument("--normal-dx", action="store_true", help="convert a manual DirectX normal map")
    args = p.parse_args()
    if args.manual:
        if args.verify or args.only:
            p.error("--manual is exclusive with --verify and --only")
        name, a, n = args.manual
        if name not in SOURCES:
            p.error("unknown family")
        install(name, Path(a).read_bytes(), Path(n).read_bytes(), [SOURCES[name]["source"]], args.normal_dx)
        return 0 if verify(name) else 1
    if args.normal_dx:
        p.error("--normal-dx requires --manual")
    names = [args.only] if args.only else list(SOURCES)
    failures = 0
    for index, name in enumerate(names, 1):
        print(f"[{index}/{len(names)}] {name}", flush=True)
        if not args.verify:
            source = SOURCES[name]
            if source["provider"] == "manual":
                if not verify(name):
                    print("Manual source:", source["source"], source["notes"])
                    failures += 1
                continue
            try:
                a, n, urls = {"polyhaven": polyhaven, "ambientcg": ambientcg, "cc0materials": cc0materials}[source["provider"]](source)
                install(name, a, n, urls)
            except Exception as err:
                print(f"Import failed: {err}")
                failures += 1
                continue
        if not verify(name):
            failures += 1
    print(f"{len(names)-failures}/{len(names)} verified; {failures} missing or failed.")
    return 1 if failures else 0

if __name__ == "__main__":
    raise SystemExit(main())
