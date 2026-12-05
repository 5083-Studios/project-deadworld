#!/usr/bin/env python3
"""Build ten regional terrain packs from NOAA ETOPO 2022 15-arc-second CSV subsets.
Developer-side only; no network requests are made by gameplay. Python 3 standard library.
"""
import argparse
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import struct
import urllib.request
import urllib.parse
import gzip

R = 6371000
STEP_LAT = 0.025
N = 7
SOURCE = "https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.csv"
CITATION = "NOAA National Centers for Environmental Information, ETOPO 2022 15 Arc-Second Global Relief Model (ice surface), EGM2008 heights; doi:10.25921/fd45-gt74"
REGIONS = [
    ("laurentians",46.10,-74.20),
    ("grand-canyon",36.08,-112.13),
    ("colorado-plains",39.00,-103.00),
    ("alps",46.50,10.50),
    ("sahara",24.50,12.00),
    ("andes",-13.50,-72.00),
    ("himalaya",27.90,86.80),
    ("japan-alps",36.20,137.60),
    ("australian-outback",-25.25,133.00),
    ("drakensberg",-29.40,29.30),
]

def sha(data):
    return hashlib.sha256(data).hexdigest()

def geometry(name, lat, lon):
    # Fixed 5-degree latitude bands choose canonical longitude lattice spacing.
    # This pilot stays inside one band per pack; cross-band topology is a later task.
    band = math.floor((lat+90)/5)
    midpoint = -90 + band*5 + 2.5
    columns = max(4, round(2*math.pi*R*math.cos(math.radians(midpoint))/2500))
    step_lon = 360/columns
    south = -90 + (round((lat+90)/STEP_LAT)-3)*STEP_LAT
    west = -180 + (round((lon+180)/step_lon)-3)*step_lon
    north = south+(N-1)*STEP_LAT
    east = west+(N-1)*step_lon
    if south < -90+band*5 or north > -85+band*5:
        raise ValueError(f"{name}: pack crosses a latitude-band boundary")
    area = R**2*math.radians(east-west)*(math.sin(math.radians(north))-math.sin(math.radians(south)))/1e6
    if area < 100:
        raise ValueError(f"{name}: insufficient coverage")
    return dict(id=name,formatVersion=1,generatorVersion=1,rows=N,cols=N,
                southDeg=south,westDeg=west,stepLatDeg=STEP_LAT,stepLonDeg=step_lon,
                requestedCenter=[lat,lon],areaKm2=area)

def source_query(m):
    # Source grid centers are offset by half of a 15-arc-second cell.
    # Include a half target-cell halo so every boundary node has real observations.
    lat0=m["southDeg"]-m["stepLatDeg"]/2
    lat1=m["southDeg"]+(N-.5)*m["stepLatDeg"]
    lon0=(m["westDeg"]-m["stepLonDeg"]/2)%360
    lon1=lon0+N*m["stepLonDeg"]
    if lon1>=360:
        raise ValueError("Split source requests at the prime meridian; not needed in this pilot")
    i0=math.floor((lat0+90)*240-.5); i1=math.ceil((lat1+90)*240-.5)
    j0=math.floor(lon0*240-.5); j1=math.ceil(lon1*240-.5)
    if not (0<=i0<=i1<43200 and 0<=j0<=j1<86400):
        raise ValueError("Source bounds invalid")
    query=f"z[{i0}:1:{i1}][{j0}:1:{j1}]"
    return SOURCE+"?"+urllib.parse.quote(query,safe=":"), (i0,i1,j0,j1)

def parse_source(raw, indices):
    i0,i1,j0,j1=indices
    if len(raw)>8_000_000:
        raise ValueError("Source CSV exceeds pilot limit")
    reader=csv.reader(io.StringIO(raw.decode("utf-8-sig")))
    header=next(reader)
    if header!=["latitude","longitude","z"]:
        raise ValueError(f"Unexpected source columns {header}")
    points={}
    for row in reader:
        if not row: continue
        if row[0]=="degrees_north": continue
        if len(row)!=3: raise ValueError("Invalid source row")
        lat,lon,z=map(float,row)
        if not all(map(math.isfinite,(lat,lon,z))) or not -12000<=z<=10000:
            raise ValueError("Source contains missing or invalid heights")
        i=round((lat+90)*240-.5); j=round(lon*240-.5)
        if not (i0<=i<=i1 and j0<=j<=j1) or (i,j) in points:
            raise ValueError("Duplicate or out-of-range source coordinate")
        if abs(lat-(-90+(i+.5)/240))>1e-5 or abs(lon-(j+.5)/240)>1e-5:
            raise ValueError("Unexpected source grid spacing")
        points[i,j]=z
    if len(points)!=(i1-i0+1)*(j1-j0+1):
        raise ValueError("Incomplete source rectangle")
    return points

def reduce_node(points, lat, lon, dy, dx):
    # Fit and remove a local plane: roughness measures residual relief,
    # not simply steepness or elevation above sea level.
    a=[]
    for (i,j),z in points.items():
        y=(-90+(i+.5)/240-lat)/dy
        x=(((j+.5)/240-lon+180)%360-180)/dx
        if abs(x)<=.5+1e-10 and abs(y)<=.5+1e-10:
            a.append((x,y,z))
    if len(a)<4:
        raise ValueError("Insufficient source observations at target node")
    n=len(a)
    mx,my,mz=(sum(t[k] for t in a)/n for k in range(3))
    xx=sum((x-mx)**2 for x,y,z in a)
    yy=sum((y-my)**2 for x,y,z in a)
    xy=sum((x-mx)*(y-my) for x,y,z in a)
    xz=sum((x-mx)*(z-mz) for x,y,z in a)
    yz=sum((y-my)*(z-mz) for x,y,z in a)
    det=xx*yy-xy*xy
    if det<=1e-12: raise ValueError("Degenerate source sample geometry")
    b=(xz*yy-yz*xy)/det
    c=(yz*xx-xz*xy)/det
    height=mz-b*mx-c*my
    rms=math.sqrt(sum((z-(height+b*x+c*y))**2 for x,y,z in a)/n)
    quant=round(height)
    if not -12000<=quant<=10000: raise ValueError("Derived height out of range")
    index=min(255,max(0,round(24*math.log2(1+rms))))
    return quant,index,rms

def convert(meta, raw):
    url,indices=source_query(meta)
    points=parse_source(raw,indices)
    packed=bytearray(); heights=[]; roughness=[]; clipped=0
    for j in range(meta["rows"]):
        for i in range(meta["cols"]):
            h,q,rms=reduce_node(points,meta["southDeg"]+j*meta["stepLatDeg"],
                meta["westDeg"]+i*meta["stepLonDeg"],meta["stepLatDeg"],meta["stepLonDeg"])
            packed.extend(struct.pack("<hB",h,q)); heights.append(h); roughness.append(rms)
            clipped+=rms>2**(255/24)-1
    data=bytes(packed)
    return dict(meta,sourceUrl=url,sourceSha256=sha(raw),sourceBytes=len(raw),sourceSamples=len(points),
        byteLength=len(data),sha256=sha(data),file=meta["id"]+".bin",
        minElevationMetres=min(heights),maxElevationMetres=max(heights),
        maxResidualRmsMetres=max(roughness),roughnessClippedNodes=clipped),data

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir",type=Path,default=Path("terrain-source"))
    parser.add_argument("--out",type=Path,default=Path("terrain-v1-output"))
    parser.add_argument("--download",action="store_true",help="Explicitly fetch authorized regional CSV subsets")
    parser.add_argument("--plan",action="store_true",help="Print exact source URLs and planned areas; no downloads")
    args=parser.parse_args()
    metas=[geometry(*r) for r in REGIONS]
    if args.plan:
        for m in metas: print(m["id"],f'{m["areaKm2"]:.1f} km²',source_query(m)[0])
        return
    args.source_dir.mkdir(parents=True,exist_ok=True)
    results=[]
    for m in metas:
        path=args.source_dir/(m["id"]+".csv")
        if args.download and not path.exists():
            url,_=source_query(m)
            req=urllib.request.Request(url,headers={"User-Agent":"Deadworld terrain developer ingestion/1"})
            with urllib.request.urlopen(req,timeout=90) as response:
                raw=response.read(8_000_001)
            if len(raw)>8_000_000: raise ValueError("Source response exceeds limit")
            # Only retain complete, validated source extracts.
            parse_source(raw,source_query(m)[1])
            path.write_bytes(raw)
        raw=path.read_bytes()
        results.append(convert(m,raw))
    # No output is published if any region fails to convert.
    args.out.mkdir(parents=True,exist_ok=True)
    for m,data in results:
        (args.out/m["file"]).write_bytes(data)
    manifest=dict(formatVersion=1,generatorVersion=1,status="ready",source=CITATION,
        sourceDataset="ETOPO_2022_v1_15s",verticalDatum="EGM2008",sourceTerms="Free use and redistribution; no warranty, see source metadata",
        packs=[m for m,data in results],payloadBytes=sum(len(d) for m,d in results),
        gzipPayloadBytes=len(gzip.compress(b"".join(d for m,d in results),mtime=0)))
    (args.out/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(manifest,indent=2))

if __name__=="__main__": main()
