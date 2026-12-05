import {materials} from '../world-data/soil-appearance.js';

// Visual-only filter; the original material IDs remain authoritative.
// A 125 m atlas-render texel, with a [1,2,1] kernel, has a ~275 m
// 10–90% transition after bilinear sampling. Shores use a narrower filter.
export const SOIL_BLEND_METRES=250, SHORE_BLEND_METRES=125;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const TAU=2*Math.PI,R=6371000,RAD=Math.PI/180;
const directions=[[.73,.28,.62,83],[-.31,.82,.48,37]];
export function blendWaves(lat,lon){
  const a=lat*RAD,b=lon*RAD,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  return directions.map(([x,y,z,period])=>{
    const k=TAU/period;
    const phase=(R*k*(x*ca*cb+y*ca*sb+z*sa))%TAU;
    return new Float32Array([phase,k*(-x*sb+y*cb),k*(-x*sa*cb-y*sa*sb+z*ca)]);
  });
}
function kernel(width,step){
  const side=clamp((width/step-1)*.25,0,.5);
  return [side,1-2*side,side];
}
const rgb=materials.map(m=>m?m.color:[0,0,0]);
const weights=materials.map(m=>m?m.weights.map(w=>Math.round(w*255)):[0,0,0,0]);

export function buildSoilBlend(map){
  const n=Math.sqrt(map.pixels.length);
  if(!Number.isInteger(n))throw Error('Invalid soil visual raster');
  const color=new Uint8Array(n*n*4),recipe=new Uint8Array(n*n*4);
  const normalX=kernel(SOIL_BLEND_METRES,map.sizeX/n),normalY=kernel(SOIL_BLEND_METRES,map.sizeY/n);
  const shoreX=kernel(SHORE_BLEND_METRES,map.sizeX/n),shoreY=kernel(SHORE_BLEND_METRES,map.sizeY/n);
  const ids=new Uint8Array(9),acc=new Float64Array(7);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const center=map.pixels[y*n+x],i=(y*n+x)*4;
    let same=true,shore=false,k=0;
    for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
      const id=map.pixels[clamp(y+oy,0,n-1)*n+clamp(x+ox,0,n-1)];
      ids[k++]=id;same=same&&id===center;shore=shore||id>=33;
    }
    if(same){
      color.set(rgb[center],i);color[i+3]=center?255:0;recipe.set(weights[center],i);continue;
    }
    const kx=shore?shoreX:normalX,ky=shore?shoreY:normalY;
    let total=0;acc.fill(0);
    for(let j=0;j<9;j++){
      const id=ids[j];if(!id)continue;
      const w=kx[j%3]*ky[Math.floor(j/3)];total+=w;
      for(let c=0;c<3;c++)acc[c]+=w*rgb[id][c];
      for(let c=0;c<4;c++)acc[c+3]+=w*weights[id][c];
    }
    // Unmapped pilot cells must stay masked by the original ID texture.
    // Extend a neighbouring appearance into the filter guard to avoid a dark fringe.
    if(!total){
      const id=ids.find(id=>id!==0)||0;
      color.set(rgb[id],i);color[i+3]=id?255:0;recipe.set(weights[id],i);continue;
    }
    for(let c=0;c<3;c++)color[i+c]=Math.round(acc[c]/total);
    color[i+3]=255;
    for(let c=0;c<4;c++)recipe[i+c]=Math.round(acc[c+3]/total);
  }
  return {color,recipe,n,sizeX:map.sizeX,sizeY:map.sizeY,
    waves:blendWaves(map.lat??map.zone.lat,map.lon??map.zone.lon)};
}

// World-anchored wave phase and tangent gradient. Approximation error increases
// with distance from the local map center; the near field is stable on recenter.
export function sampleSoilBlend(field,x,y,out){
  const [a,b]=field.waves;
  const p=a[0]+a[1]*x+a[2]*y,q=b[0]+b[1]*x+b[2]*y;
  const shoreScale=1; // Distortion is bounded to 30 m per axis.
  const u=clamp(((x+shoreScale*(22*Math.sin(p)+8*Math.sin(q)))/field.sizeX+.5)*field.n-.5,0,field.n-1);
  const v=clamp(((y+shoreScale*(22*Math.cos(p)+8*Math.cos(q)))/field.sizeY+.5)*field.n-.5,0,field.n-1);
  const ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy;
  const x1=Math.min(ix+1,field.n-1),y1=Math.min(iy+1,field.n-1);
  const i00=(iy*field.n+ix)*4,i10=(iy*field.n+x1)*4,i01=(y1*field.n+ix)*4,i11=(y1*field.n+x1)*4;
  for(let c=0;c<7;c++){
    const data=c<3?field.color:field.recipe,k=c<3?c:c-3;
    const value=mix(mix(data[i00+k],data[i10+k],fx),mix(data[i01+k],data[i11+k],fx),fy);
    out[c]=c<3?value:value/255;
  }
  return out;
}
