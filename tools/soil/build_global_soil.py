"""Build deterministic 0.1 degree offline soil atlas; bytes north-to-south, west-to-east.
Bits 0..5: stable appearance ID; bit 7: inferred nearest mapped raster cell.
"""
import argparse, collections, gzip, hashlib, json, math
from pathlib import Path
from zipfile import ZipFile
import fiona
import numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from scipy.ndimage import binary_erosion
from scipy.spatial import cKDTree

GROUPS='AC AL AN AT AR CH CL CM CR DU FR FL GL GY HS KS LP LX LV NT PH PL PT PZ RG RT SC SN ST TC UM VR'.split()
SOURCE_SHA='500b9329051ba06c890f83008862ec6ddc3995d8afd9ead219e544aac66cdbe2'
W,H=3600,1800

def xyz(rows,cols):
    lat=np.deg2rad(90-(rows+.5)*180/H); lon=np.deg2rad(-180+(cols+.5)*360/W)
    c=np.cos(lat)
    return np.column_stack((c*np.cos(lon),c*np.sin(lon),np.sin(lat)))

def build(archive,out):
    with archive.open('rb') as f: source_sha=hashlib.file_digest(f,'sha256').hexdigest()
    if source_sha!=SOURCE_SHA: raise ValueError('Unexpected WRB source snapshot')
    atlas=np.zeros((H,W),dtype=np.uint8); transform=from_bounds(-180,-90,180,90,W,H)
    counts=collections.Counter(); skipped=collections.Counter(); overlaps=0
    with ZipFile(archive) as z: layers=sorted(n for n in z.namelist() if n.endswith('.shp') and '/' not in n)
    for layer in layers:
        with fiona.open(f'zip://{archive.resolve()}!{layer}') as src:
            if src.crs.to_epsg()!=4326: raise ValueError(f'{layer}: unexpected CRS')
            records=[]
            for f in src:
                p=f.properties; code=p.get('SU_SYMBOL')
                if layer=='CR.shp' and code is None: code='CR'
                if p.get('ISSOIL')!=1 or code not in GROUPS or not f.geometry:
                    skipped[str(code)]+=1; continue
                counts[code]+=1; records.append((f.geometry.__geo_interface__,GROUPS.index(code)+1))
            if records:
                data=rasterize(records,out_shape=atlas.shape,transform=transform,dtype='uint8')
                overlaps+=int(np.count_nonzero((atlas!=0)&(data!=0)&(atlas!=data)))
                atlas[(atlas==0)&(data!=0)]=data[(atlas==0)&(data!=0)]
        print(layer,len(records),flush=True)
    known=atlas!=0
    if not known.any(): raise ValueError('No recognized soils')
    padded=np.pad(known,((1,1),(1,1)),mode='wrap')
    padded[0,:]=False; padded[-1,:]=False
    edge=known & ~binary_erosion(padded,structure=np.ones((3,3),bool))[1:-1,1:-1]
    r,c=np.nonzero(edge); tree=cKDTree(xyz(r,c)); labels=atlas[r,c]
    for start in range(0,H,20):
        rr,cc=np.nonzero(~known[start:start+20]); rr+=start
        if len(rr):
            _,i=tree.query(xyz(rr,cc),workers=4); atlas[rr,cc]=labels[i]|128
    if not np.all((atlas&63)>0) or not np.all((atlas&63)<=32): raise ValueError('Invalid coverage')
    raw=atlas.tobytes(); packed=gzip.compress(raw,compresslevel=9,mtime=0)
    out.mkdir(parents=True,exist_ok=True); (out/'soil-global.bin.gz').write_bytes(packed)
    report={'format':1,'width':W,'height':H,'sourceSha256':source_sha,'source':'ISRIC WRB2014 update 2015','license':'ODbL-1.0','rawSha256':hashlib.sha256(raw).hexdigest(),'packedSha256':hashlib.sha256(packed).hexdigest(),'rawBytes':len(raw),'packedBytes':len(packed),'mappedCells':int(known.sum()),'inferredCells':int((~known).sum()),'unassignedCells':int(np.count_nonzero((atlas&63)==0)),'conflictingRasterCells':overlaps,'mappedFeatureCounts':dict(counts),'unmappedFeatureCounts':dict(skipped),'shoreFeatures':0,'method':'cell-center rasterization; first sorted source layer wins; nearest boundary cell on unit sphere; CR layer classification inferred from layer identity, legacy codes left unmapped'}
    (out/'soil-global.json').write_text(json.dumps(report,indent=2)+'\n'); print(json.dumps(report),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('archive',type=Path); p.add_argument('output',type=Path); a=p.parse_args(); build(a.archive,a.output)
