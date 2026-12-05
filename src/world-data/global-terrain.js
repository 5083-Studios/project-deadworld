import {EARTH_RADIUS_M,wrapLongitude,roughnessMetres,steepnessDegrees,reconstructTerrain,FIELD_SIZE} from './terrain.js';
const R=EARTH_RADIUS_M,rad=Math.PI/180,deg=1/rad,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t,blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const colsAllowed=new Set([0,1,2,3,4,5,6,8,10,12,15,16,20,24,30]);
const HALF=16000,GRID=FIELD_SIZE;
export const MAX_TILE_BYTES=810000,MAX_INDEX_BYTES=128*1024,MAX_CACHED_TILES=32;
export const FIELD_RECENTER_METRES=4000;
function basis(lat,lon){
  const a=lat*rad,b=lon*rad,c=Math.cos(a),s=Math.sin(a),x=Math.cos(b),y=Math.sin(b);
  return {p:[c*x,c*y,s],e:[-y,x,0],n:[-s*x,-s*y,c]};
}
export function tileFilename(id){
  const north=Math.floor(id/24)*15-75,west=id%24*15-180;
  return 'etopo_2022_v1_15s_'+(north<0?'s':'n')+String(Math.abs(north)).padStart(2,'0')+
    (west<0?'w':'e')+String(Math.abs(west)).padStart(3,'0')+'_surface.bin';
}
export function decodeGlobalIndex(index){
  if(index.formatVersion!==2||index.generatorVersion!==2||index.layout!=='global-block-index-v1'||
     !Array.isArray(index.tiles)||index.tiles.length!==288)throw Error('Invalid global terrain index');
  let total=0;
  const tiles=index.tiles.map((entry,id)=>{
    if(!Array.isArray(entry)||entry.length!==2||!/^[0-9a-f]{64}$/.test(entry[0])||
       typeof entry[1]!=='string'||!/^[0-9a-u]{225}$/.test(entry[1]))throw Error('Invalid global terrain tile index');
    const cols=Uint8Array.from(entry[1],c=>parseInt(c,36)),offsets=new Uint32Array(225);
    let length=0;
    for(let j=0;j<225;j++){
      if(!colsAllowed.has(cols[j]))throw Error('Invalid block columns');
      offsets[j]=length;length+=4*(cols[j]?30*cols[j]:1);
    }
    if(length>MAX_TILE_BYTES)throw Error('Oversized terrain tile');
    total+=length;
    return {id,file:tileFilename(id),sha256:entry[0],cols,offsets,byteLength:length};
  });
  if(total!==index.payloadBytes||total>80000000)throw Error('Global terrain size mismatch');
  return tiles;
}
export function decodeGlobalTile(meta,bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length!==meta.byteLength)throw Error('Global terrain tile length mismatch');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=0;i<bytes.length;i+=4){
    const h=view.getInt16(i,true);if(h< -12000||h>10000)throw Error('Invalid global terrain elevation');
  }
  return {meta,view};
}
const vectors=Array.from({length:16},(_,i)=>{
  const a=i*Math.PI/8;return [Math.sin(a),Math.cos(a),Math.cos(2*a),Math.sin(2*a)];
});
const rmsValues=Array.from({length:64},(_,i)=>roughnessMetres(i));
function tileId(south,west){return Math.floor((south+90)/15)*24+Math.floor((west+180)/15);}
function blockAt(cache,south,west){
  west=wrapLongitude(west);
  const tile=cache.get(tileId(south,west));if(!tile)throw Error('Missing terrain tile '+tileId(south,west));
  const j=(south+90)%15*15+(west+180)%15;
  return {tile,cols:tile.meta.cols[j]||1,deep:tile.meta.cols[j]===0,offset:tile.meta.offsets[j]};
}
function read(block,row,col){
  const k=block.offset+4*(block.deep?0:row*block.cols+col);
  const h=block.tile.view.getInt16(k,true),a=block.tile.view.getUint16(k+2,true),s=(a>>>6)&63,d=vectors[a>>>12];
  return [h,rmsValues[a&63],s,d[0]*s,d[1]*s,d[2]*s,d[3]*s];
}
// Fixed 30 latitude rows per degree; deep blocks reuse one value.
// Cross longitude boundaries between adjacent cell centres of unequal spacing.
function rowSample(cache,row,lon){
  const south=Math.floor(row/30)-90,r=row%30,west=Math.floor(lon);
  const b=blockAt(cache,south,west),x=(lon-west)*b.cols-.5,i=Math.floor(x);
  if(i>=0&&i<b.cols-1)return blend(read(b,r,i),read(b,r,i+1),x-i);
  if(i<0){
    const a=blockAt(cache,south,west-1),half=.5/a.cols,span=half+.5/b.cols;
    return blend(read(a,r,a.cols-1),read(b,r,0),(lon-west+half)/span);
  }
  const a=blockAt(cache,south,west+1),half=.5/b.cols,span=half+.5/a.cols;
  return blend(read(b,r,b.cols-1),read(a,r,0),(lon-west-1+half)/span);
}
// Exact pole is one point. Average the final latitude ring with equal area weights.
function poleSample(cache,row){
  const sum=new Array(7).fill(0),south=Math.floor(row/30)-90,r=row%30;
  for(let west=-180;west<180;west++){
    const b=blockAt(cache,south,west);
    for(let col=0;col<b.cols;col++){
      const a=read(b,r,col);
      for(let k=0;k<3;k++)sum[k]+=a[k]/b.cols/360;
    }
  }
  return sum;
}
export function createGlobalSampler(cache){
  const poles=new Map();
  return (lat,lon)=>{
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat< -90||lat>90)throw Error('Invalid terrain coordinates');
    lon=wrapLongitude(lon);
    const y=(lat+90)*30-.5,j=Math.floor(y);
    let a;
    if(j<0||j>=5399){
      const row=j<0?0:5399;
      if(!poles.has(row))poles.set(row,poleSample(cache,row));
      const w=clamp((90-Math.abs(lat))*60,0,1);
      a=w===0?poles.get(row):blend(poles.get(row),rowSample(cache,row,lon),w);
      if(w===0)lon=0;
    }else a=blend(rowSample(cache,j,lon),rowSample(cache,j+1,lon),y-j);
    return reconstructTerrain(lat,lon,a[0],a[1],steepnessDegrees(a[2]),a[3],a[4],a[5],a[6]);
  };
}
// Gnomonic tangent plane: invertible across antimeridian and poles.
export function createFieldFrame(lat,lon){
  const origin=basis(lat,lon);
  function geographic(x,y){
    const u=(x-HALF)/R,v=(y-HALF)/R;
    const p=origin.p.map((q,i)=>q+u*origin.e[i]+v*origin.n[i]);
    return [Math.atan2(p[2],Math.hypot(p[0],p[1]))*deg,wrapLongitude(Math.atan2(p[1],p[0])*deg)];
  }
  function position(a,b){
    const local=basis(a,b),d=dot(local.p,origin.p);
    if(d<=0)return null;
    const x=dot(local.p,origin.e)/d,y=dot(local.p,origin.n)/d;
    // Column-major Jacobian maps local east/north metres into field coordinates.
    const axes=[(dot(local.e,origin.e)-x*dot(local.e,origin.p))/d,
      (dot(local.e,origin.n)-y*dot(local.e,origin.p))/d,
      (dot(local.n,origin.e)-x*dot(local.n,origin.p))/d,
      (dot(local.n,origin.n)-y*dot(local.n,origin.p))/d];
    return {x:HALF+R*x,y:HALF+R*y,axes};
  }
  return {lat,lon:wrapLongitude(lon),geographic,position};
}
// Conservative enclosing cap, with one-degree interpolation halo.
export function requiredTerrainTiles(lat,lon){
  const radius=Math.atan(Math.SQRT2*HALF/R),delta=radius*deg;
  const lo=Math.max(-90,lat-delta-1),hi=Math.min(90,lat+delta+1);
  const all=lo<=-90||hi>=90;
  const span=all?180:Math.min(180,Math.asin(Math.min(1,Math.sin(radius)/Math.cos(lat*rad)))*deg+1);
  const ids=[];
  for(let row=0;row<12;row++){
    const south=row*15-90;if(south>hi||south+15<lo)continue;
    for(let col=0;col<24;col++){
      const west=col*15-180;
      if(all||Math.abs(wrapLongitude(west+7.5-lon))<=span+7.5)ids.push(row*24+col);
    }
  }
  if(ids.length>MAX_CACHED_TILES)throw Error('Terrain neighborhood exceeds cache limit');
  return ids;
}
export async function buildGlobalField(frame,sampler,stillCurrent=()=>true,yieldWork=()=>new Promise(resolve=>setTimeout(resolve,0))){
  const size=GRID,width=2*HALF,height=width,pixels=new Uint8Array(size*size*4);
  let maxHeight=-Infinity;
  for(let j=0;j<size;j++){
    if(j%4===0){if(!stillCurrent())return null;if(j)await yieldWork();if(!stillCurrent())return null;}
    for(let i=0;i<size;i++){
      const [lat,lon]=frame.geographic(i/(size-1)*width,j/(size-1)*height);
      const h=sampler(lat,lon).heightMetres;if(!Number.isFinite(h))throw Error('Invalid reconstructed terrain height');
      const q=clamp(Math.round(h*100)+8388608,0,16777215),k=4*(j*size+i);
      pixels[k]=q>>>16;pixels[k+1]=(q>>>8)&255;pixels[k+2]=q&255;pixels[k+3]=255;
      maxHeight=Math.max(maxHeight,(q-8388608)*.01);
    }
  }
  function sample(x,y){
    if(x<0||y<0||x>width||y>height)return null;
    const u=x/width*(size-1),v=y/height*(size-1),i=Math.min(size-2,Math.floor(u)),j=Math.min(size-2,Math.floor(v));
    const read=(a,b)=>{const k=4*(b*size+a);return (pixels[k]*65536+pixels[k+1]*256+pixels[k+2]-8388608)*.01;};
    return mix(mix(read(i,j),read(i+1,j),u-i),mix(read(i,j+1),read(i+1,j+1),u-i),v-j);
  }
  return {frame,pack:{width,height},size,pixels,maxHeight,sample};
}
export function globalTerrainView(field,lat,lon){
  if(!field)return null;
  const p=field.frame.position(lat,lon);if(!p)return null;
  const ground=field.sample(p.x,p.y);
  return ground===null?null:{field,...p,ground};
}
export function needsTerrainField(frame,lat,lon){
  const p=frame?.position(lat,lon);
  return !p||Math.hypot(p.x-HALF,p.y-HALF)>FIELD_RECENTER_METRES;
}
