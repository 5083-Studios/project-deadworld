#!/usr/bin/env python3
"""Rebuild terrain v2 from the ten original ETOPO 2022 surface GeoTIFFs.
Requires numpy and rasterio; developer-side only. The v1 manifest supplies fixed region bounds.
"""
import argparse, hashlib, json, math, struct, gzip, zipfile
from pathlib import Path
import numpy as np
from rasterio.io import MemoryFile

R = 6371000

def sha(data): return hashlib.sha256(data).hexdigest()

def summarize(z, x, y, dx, dy):
    """Coordinates x/y are metres east/north relative to target node; z is metres."""
    a = np.column_stack((np.ones(z.size), x.ravel()/dx, y.ravel()/dy))
    coef, _, rank, _ = np.linalg.lstsq(a, z.ravel(), rcond=None)
    if rank != 3: raise ValueError('Degenerate source neighborhood')
    rms = float(np.sqrt(np.mean((z.ravel()-a@coef)**2)))
    east = float(x[0,1]-x[0,0]); north = float(y[1,0]-y[0,0])
    gy,gx = np.gradient(z, north, east)
    slopes = np.degrees(np.arctan(np.hypot(gx,gy)))
    steep = float(np.percentile(slopes,90))
    # Dominant gradient axis (second moment); choose its downhill sign by mean gradient.
    xx,yy,xy = float(np.sum(gx*gx)),float(np.sum(gy*gy)),float(np.sum(gx*gy))
    theta = .5*math.atan2(2*xy,xx-yy)
    ex,ny = math.cos(theta),math.sin(theta)
    if float(np.mean(gx))*ex+float(np.mean(gy))*ny>0: ex,ny=-ex,-ny
    direction = (math.degrees(math.atan2(ex,ny))+360)%360 if steep>0.01 else 0
    q = min(63,max(0,round(6*math.log2(1+rms))))
    s = min(63,max(0,round(steep*63/90)))
    d = round(direction/22.5)%16
    height = round(float(coef[0]))
    if not -12000<=height<=10000: raise ValueError('Invalid fitted elevation')
    return height,q,s,d,rms,steep

def convert(ds,m):
    if ds.crs.to_epsg()!=9518 or ds.width!=3600 or ds.height!=3600 or not math.isclose(ds.transform.a,1/240,abs_tol=1e-12) or not math.isclose(ds.transform.e,-1/240,abs_tol=1e-12):
        raise ValueError('Unexpected ETOPO grid or datum')
    packed=bytearray(); stats=[]
    dy=m['stepLatDeg'];dx=m['stepLonDeg'];T=ds.transform
    for j in range(m['rows']):
        for i in range(m['cols']):
            lat=m['southDeg']+j*dy;lon=m['westDeg']+i*dx
            left,right=lon-dx/2,lon+dx/2;bottom,top=lat-dy/2,lat+dy/2
            c0=math.ceil((left-T.c)/T.a-.5-1e-9);c1=math.floor((right-T.c)/T.a-.5+1e-9)
            r0=math.ceil((T.f-top)/(-T.e)-.5-1e-9);r1=math.floor((T.f-bottom)/(-T.e)-.5+1e-9)
            if not(0<=r0<r1<ds.height and 0<=c0<c1<ds.width): raise ValueError('Incomplete source window')
            z=ds.read(1,window=((r0,r1+1),(c0,c1+1)),masked=True).astype('float64')
            if np.any(np.ma.getmaskarray(z)) or not np.all(np.isfinite(z)) or np.any((z<-12000)|(z>10000)): raise ValueError('Missing or invalid elevation')
            z=np.asarray(z); mx=R*math.pi/180*math.cos(math.radians(lat));my=R*math.pi/180
            x,y=np.meshgrid((T.c+(np.arange(c0,c1+1)+.5)*T.a-lon)*mx,(T.f+(np.arange(r0,r1+1)+.5)*T.e-lat)*my)
            h,q,s,d,rms,steep=summarize(z,x,y,dx*mx,dy*my)
            packed.extend(struct.pack('<hH',h,q|(s<<6)|(d<<12)));stats.append((h,rms,steep,z.size))
    return bytes(packed),np.asarray(stats)

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('zip',type=Path);p.add_argument('--regions',type=Path,required=True);p.add_argument('--out',type=Path,default=Path('assets/terrain'));a=p.parse_args()
    m=json.loads(a.regions.read_text());assert len(m['packs'])==10
    results=[]
    with zipfile.ZipFile(a.zip) as archive:
        for entry in m['packs']:
            name=entry['tileFile'];raw=archive.read(name)
            if sha(raw)!=entry['tileSha256']: raise ValueError('Source SHA mismatch: '+name)
            with MemoryFile(raw) as mem,mem.open() as ds: data,stats=convert(ds,entry)
            entry.update(file=entry['id']+'-v2.bin',formatVersion=2,generatorVersion=2,byteLength=len(data),sha256=sha(data),minElevationMetres=int(stats[:,0].min()),maxElevationMetres=int(stats[:,0].max()),maxResidualRmsMetres=float(stats[:,1].max()),avgResidualRmsMetres=float(stats[:,1].mean()),meanP90SlopeDeg=float(stats[:,2].mean()),maxP90SlopeDeg=float(stats[:,2].max()),minSourceSamplesPerNode=int(stats[:,3].min()),maxSourceSamplesPerNode=int(stats[:,3].max()))
            results.append((entry,data))
    combined=b''.join(d for _,d in results)
    m.update(formatVersion=2,generatorVersion=2,status='ready',license='CC0-1.0',sourceArchiveSha256=sha(a.zip.read_bytes()),recordLayout='LE int16 metres; LE uint16 roughness bits 0-5, P90 steepness bits 6-11, downhill direction bits 12-15',payloadBytes=len(combined),gzipPayloadBytes=len(gzip.compress(combined,mtime=0)))
    a.out.mkdir(parents=True,exist_ok=True)
    for entry,data in results: (a.out/entry['file']).write_bytes(data)
    (a.out/'manifest-v2.json').write_text(json.dumps(m,indent=2)+'\n')

if __name__=='__main__': main()
