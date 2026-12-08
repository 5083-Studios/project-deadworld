import {materialIndex} from './soil-appearance.js';
import {pilotZones,shoreZones} from './soil-pilot-data.js';
import {atlasCell,loadGlobalSoilAtlas} from './soil-global.js';

export const MAP_SIZE=256;
const HALF=.005, METRES_PER_DEGREE=6371000*Math.PI/180;
const wrap=d=>((d+180)%360+360)%360-180;
function inside(ring,x,y){
  let yes=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;
  }
  return yes;
}
function mappedId(z,lon,lat,shores){
  const hits=shores.filter(s=>inside(s.ring,lon,lat));
  if(hits.length){
    const ids=[...new Set(hits.map(s=>materialIndex[s.soilId]||0))];
    return ids.length===1?ids[0]:0;
  }
  return inside(z.ring,lon,lat)?materialIndex[z.soilId]||0:0;
}
function createPilotLookup(zones,shores){
  // Pilot sites are widely separated; only one local raster is needed at a time.
  // Local equirectangular metric projection; cell centres approximate polygon edges.
  let cached=null;
  return function regionFor(lat,lon){
    let best=null,distance=20000;
    for(const z of zones){
      const dx=wrap(lon-z.lon)*METRES_PER_DEGREE*Math.cos(z.lat*Math.PI/180);
      const dy=(lat-z.lat)*METRES_PER_DEGREE,d=Math.hypot(dx,dy);
      if(d<distance){distance=d;best={zone:z,dx,dy};}
    }
    if(!best)return null;
    const {zone,dx,dy}=best;
    if(!cached||cached.zone!==zone){
      const sizeX=2*HALF*METRES_PER_DEGREE*Math.cos(zone.lat*Math.PI/180),sizeY=2*HALF*METRES_PER_DEGREE;
      const pixels=new Uint8Array(MAP_SIZE*MAP_SIZE);
      const local=shores.filter(s=>s.ring.some(([x,y])=>Math.abs(wrap(x-zone.lon))<.05&&Math.abs(y-zone.lat)<.05));
      for(let y=0;y<MAP_SIZE;y++)for(let x=0;x<MAP_SIZE;x++){
        const lon=zone.lon+((x+.5)/MAP_SIZE-.5)*2*HALF;
        const lat=zone.lat+((y+.5)/MAP_SIZE-.5)*2*HALF;
        pixels[y*MAP_SIZE+x]=mappedId(zone,lon,lat,local);
      }
      cached={zone,pixels,sizeX,sizeY};
    }
    return {map:cached,dx,dy};
  };
}
export function materialAt(region,eastMetres,northMetres){
  if(!region)return 0;
  const {map,dx,dy}=region;
  const u=(dx+eastMetres)/map.sizeX+.5,v=(dy+northMetres)/map.sizeY+.5;
  if(!(u>=0&&u<1&&v>=0&&v<1))return 0;
  return map.pixels[Math.floor(v*MAP_SIZE)*MAP_SIZE+Math.floor(u*MAP_SIZE)];
}

// A 32 km tangent window covers the visible ground horizon at current player heights.
// Great-circle destinations avoid antimeridian/polar singularities.
const R=6371000,RAD=Math.PI/180,SIZE=32000,RECENTER=1000;
export function soilDestination(lat,lon,east,north){
  const distance=Math.hypot(east,north);
  if(distance===0)return [lat,wrap(lon)];
  const a=lat*RAD,b=lon*RAD,arc=distance/R,br=Math.atan2(east,north);
  const y=Math.sin(arc)*Math.sin(br);
  const x=Math.cos(a)*Math.cos(arc)-Math.sin(a)*Math.sin(arc)*Math.cos(br);
  const z=Math.sin(a)*Math.cos(arc)+Math.cos(a)*Math.sin(arc)*Math.cos(br);
  return [Math.atan2(z,Math.hypot(x,y))/RAD,wrap((b+Math.atan2(y,x))/RAD)];
}
function offset(lat,lon,y,x){
  const a=lat*RAD,b=y*RAD,d=wrap(x-lon)*RAD;
  const e=Math.cos(b)*Math.sin(d),n=Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(d);
  const k=Math.hypot(e,n),dot=Math.sin(a)*Math.sin(b)+Math.cos(a)*Math.cos(b)*Math.cos(d);
  const arc=Math.atan2(k,dot),scale=k>1e-15?R*arc/k:0;
  return {dx:e*scale,dy:n*scale,distance:R*arc};
}
function insideWrapped(ring,lon,lat){
  // Unwrap relative to the first vertex, not the query, to avoid the opposite
  // meridian being interpreted as inside a small dateline-crossing polygon.
  const origin=ring[0][0];
  return inside(ring.map(([x,y])=>[wrap(x-origin),y]),wrap(lon-origin),lat);
}
export function globalMaterialAt(atlas,lat,lon,zones=pilotZones,shores=shoreZones){
  const base=atlasCell(atlas,lat,lon)&63;
  const hits=new Set(shores.filter(s=>s.ring.length>=3&&insideWrapped(s.ring,lon,lat))
    .map(s=>materialIndex[s.soilId]).filter(id=>id>=33&&id<=37));
  if(hits.size===1)return [...hits][0];
  // Conflicting shore classifications cannot erase soil.
  const z=zones.find(z=>Math.abs(lat-z.lat)<.01&&Math.abs(wrap(lon-z.lon))<.01&&insideWrapped(z.ring,lon,lat));
  return z?(materialIndex[z.soilId]||base):base;
}
export function createSoilLookup(zones=pilotZones,shores=shoreZones,atlas){
  // Renderer factories run only after Play validation. Keep the synchronous lookup
  // contract; pending data is unavailable, not a pilot or fabricated global map.
  if(atlas===undefined&&typeof document!=='undefined'){
    let ready=null;
    loadGlobalSoilAtlas().then(bytes=>{ready=createSoilLookup(zones,shores,bytes);});
    return (lat,lon)=>ready?ready(lat,lon):null;
  }
  if(!atlas)return createPilotLookup(zones,shores);
  let cached=null;
  return (lat,lon)=>{
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90)return null;
    lon=wrap(lon);
    let delta=cached?offset(cached.lat,cached.lon,lat,lon):null;
    if(!delta||delta.distance>RECENTER||Math.abs(wrap(lon-cached.lon))>.1){
      const pixels=new Uint8Array(MAP_SIZE*MAP_SIZE);
      for(let y=0;y<MAP_SIZE;y++)for(let x=0;x<MAP_SIZE;x++){
        const [a,b]=soilDestination(lat,lon,((x+.5)/MAP_SIZE-.5)*SIZE,((y+.5)/MAP_SIZE-.5)*SIZE);
        pixels[y*MAP_SIZE+x]=globalMaterialAt(atlas,a,b,zones,shores);
      }
      cached={lat,lon,pixels,sizeX:SIZE,sizeY:SIZE};
      delta={dx:0,dy:0};
    }
    return {map:cached,dx:delta.dx,dy:delta.dy};
  };
}
