import {materialIndex} from './soil-appearance.js';
import {pilotZones,shoreZones} from './soil-pilot-data.js';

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
export function createSoilLookup(zones=pilotZones,shores=shoreZones){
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
