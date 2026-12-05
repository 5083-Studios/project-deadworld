// Terrain pack v2. All geographic inputs are degrees; elevations/roughness are metres.
export const FORMAT_VERSION=2, GENERATOR_VERSION=2, EARTH_RADIUS_M=6371000;
const rad=Math.PI/180, seed=0x6c8e9cf5;
export const wrapLongitude=x=>((x+180)%360+360)%360-180;
const mix=(a,b,t)=>a+(b-a)*t, smooth=t=>t*t*(3-2*t);
export const roughnessMetres=i=>2**(i/6)-1;
export const steepnessDegrees=i=>i*90/63;
export const directionDegrees=i=>i*22.5;
function hash(x,y,z,octave){
  let h=seed^Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca77)^Math.imul(z,0xc2b2ae3d)^Math.imul(octave+1,0x27d4eb2d);
  h=Math.imul(h^(h>>>16),0x7feb352d); h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/2147483648-1;
}
function noise(x,y,z,octave){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
  const u=smooth(x-i),v=smooth(y-j),w=smooth(z-k);
  const row=(dy,dz)=>mix(hash(i,j+dy,k+dz,octave),hash(i+1,j+dy,k+dz,octave),u);
  return mix(mix(row(0,0),row(1,0),v),mix(row(0,1),row(1,1),v),w);
}
// Geographic coordinates, not the current tile, camera, time or save, define the noise lattice.
export function geographicNoise(latDeg,lonDeg){
  const a=latDeg*rad,b=wrapLongitude(lonDeg)*rad,c=Math.cos(a);
  const x=EARTH_RADIUS_M*c*Math.cos(b),y=EARTH_RADIUS_M*c*Math.sin(b),z=EARTH_RADIUS_M*Math.sin(a);
  return [[2700,.55],[900,.30],[300,.15]].reduce((sum,[scale,weight],i)=>sum+weight*noise(x/scale,y/scale,z/scale,i),0);
}
// Shared deterministic reconstruction for regional nodes and global cells.
export function reconstructTerrain(lat,lon,base,rms,slope,east,north,ax,ay){
    const angle=Math.atan2(east,north);
    // Axial orientation is useful even when opposing canyon walls have opposite bearings.
    const axis=.5*Math.atan2(ay,ax);
    const coherence=Math.min(1,Math.hypot(ax,ay)/Math.max(.0001,slope*63/90));
    const cliff=smooth(Math.max(0,Math.min(1,(slope-6)/38)));
    const generic=geographicNoise(lat,lon);
    // Sample a symmetric contour-aligned kernel in Earth-fixed coordinates.
    // Symmetry avoids a discontinuity when the axial bearing reverses sign.
    const a=lat*rad,b=wrapLongitude(lon)*rad;
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
    const px=EARTH_RADIUS_M*ca*cb,py=EARTH_RADIUS_M*ca*sb,pz=EARTH_RADIUS_M*sa;
    const e=Math.cos(axis),n=-Math.sin(axis);
    const tx=-e*sb-n*sa*cb,ty=e*cb-n*sa*sb,tz=n*ca;
    const at=d=>noise((px+tx*d)/460,(py+ty*d)/460,(pz+tz*d)/460,3);
    const ridge=.5*at(0)+.25*(at(-240)+at(240));
    const gain=2+4*cliff;
    const shaped=Math.tanh(gain*ridge)/Math.tanh(gain);
    const detail=rms*(2.2+1.6*cliff)*mix(generic,shaped,.75*cliff*coherence);
    return {baseMetres:base,roughnessMetres:rms,steepnessDeg:slope,
      directionDeg:(angle/rad+360)%360,heightMetres:base+detail};
}
export function decodeTerrainPack(meta,bytes){
  const {rows,cols,southDeg,westDeg,stepLatDeg,stepLonDeg}=meta;
  if(meta.formatVersion!==FORMAT_VERSION||meta.generatorVersion!==GENERATOR_VERSION||
      !Number.isInteger(rows)||!Number.isInteger(cols)||rows<2||cols<2||rows*cols>65536||
      ![southDeg,westDeg,stepLatDeg,stepLonDeg].every(Number.isFinite)||
      southDeg<-90||southDeg+(rows-1)*stepLatDeg>90||westDeg<-180||westDeg>=180||
      stepLatDeg<=0||stepLonDeg<=0||(cols-1)*stepLonDeg>=180||
      !(bytes instanceof Uint8Array)||bytes.length!==rows*cols*4||meta.byteLength!==bytes.length)
    throw Error('Invalid terrain pack geometry or byte length');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const elevation=new Int16Array(rows*cols),roughness=new Uint8Array(rows*cols),steepness=new Uint8Array(rows*cols),direction=new Uint8Array(rows*cols);
  for(let i=0;i<elevation.length;i++){
    elevation[i]=view.getInt16(i*4,true);
    const attributes=view.getUint16(i*4+2,true);
    roughness[i]=attributes&63;steepness[i]=(attributes>>>6)&63;direction[i]=attributes>>>12;
    if(elevation[i]<-12000||elevation[i]>10000)throw Error('Invalid terrain elevation');
  }
  const midpoint=southDeg+(rows-1)*stepLatDeg/2;
  const metreLat=EARTH_RADIUS_M*rad,metreLon=metreLat*Math.cos(midpoint*rad);
  const width=(cols-1)*stepLonDeg*metreLon,height=(rows-1)*stepLatDeg*metreLat;
  function position(lat,lon){
    if(!Number.isFinite(lat)||!Number.isFinite(lon))return null;
    const x=wrapLongitude(lon-westDeg)/stepLonDeg,y=(lat-southDeg)/stepLatDeg;
    if(x< -1e-8||y< -1e-8||x>cols-1+1e-8||y>rows-1+1e-8)return null;
    return [Math.max(0,Math.min(cols-1,x)),Math.max(0,Math.min(rows-1,y))];
  }
  function sample(lat,lon){
    const p=position(lat,lon);if(!p)return null;
    const [x,y]=p,i=Math.min(cols-2,Math.floor(x)),j=Math.min(rows-2,Math.floor(y)),u=x-i,v=y-j;
    const k=j*cols+i;
    const interp=f=>mix(mix(f(k),f(k+1),u),mix(f(k+cols),f(k+cols+1),u),v);
    const base=interp(n=>elevation[n]),rms=interp(n=>roughnessMetres(roughness[n]));
    const slope=interp(n=>steepnessDegrees(steepness[n]));
    // Interpolate bearings as vectors (not numeric angles); 359° and 1° meet at north.
    const east=interp(n=>Math.sin(directionDegrees(direction[n])*rad)*steepness[n]);
    const north=interp(n=>Math.cos(directionDegrees(direction[n])*rad)*steepness[n]);
    const ax=interp(n=>Math.cos(2*directionDegrees(direction[n])*rad)*steepness[n]);
    const ay=interp(n=>Math.sin(2*directionDegrees(direction[n])*rad)*steepness[n]);
    return reconstructTerrain(lat,lon,base,rms,slope,east,north,ax,ay);
  }
  return Object.freeze({id:meta.id,meta:Object.freeze({...meta}),width,height,metreLat,metreLon,position,sample});
}
// RGB stores an unsigned 24-bit centimetre height, offset by 8388608.
// Decode each texel before interpolation; filtering packed bytes can introduce cliffs.
export const FIELD_SIZE=257;
export function createTerrainField(pack,size=FIELD_SIZE){
  if(!Number.isInteger(size)||size<2||size>257)throw Error('Invalid terrain field size');
  const {southDeg,westDeg,stepLatDeg,stepLonDeg,rows,cols}=pack.meta;
  const pixels=new Uint8Array(size*size*4);let maxHeight=-Infinity;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const lat=southDeg+j/(size-1)*(rows-1)*stepLatDeg,lon=westDeg+i/(size-1)*(cols-1)*stepLonDeg;
    const height=pack.sample(lat,lon).heightMetres;
    const h=Math.max(0,Math.min(16777215,Math.round(height*100)+8388608)),k=4*(j*size+i);
    pixels[k]=h>>>16;pixels[k+1]=(h>>>8)&255;pixels[k+2]=h&255;pixels[k+3]=255;
    maxHeight=Math.max(maxHeight,(h-8388608)*.01);
  }
  function sample(x,y){
    if(x<0||y<0||x>pack.width||y>pack.height)return null;
    const u=x/pack.width*(size-1),v=y/pack.height*(size-1),i=Math.min(size-2,Math.floor(u)),j=Math.min(size-2,Math.floor(v));
    const read=(a,b)=>{const k=4*(b*size+a);return (pixels[k]*65536+pixels[k+1]*256+pixels[k+2]-8388608)*.01;};
    return mix(mix(read(i,j),read(i+1,j),u-i),mix(read(i,j+1),read(i+1,j+1),u-i),v-j);
  }
  return Object.freeze({pack,size,pixels,sample,maxHeight});
}
export function terrainView(field,lat,lon){
  const p=field.pack.position(lat,lon);if(!p)return null;
  const x=p[0]/(field.pack.meta.cols-1)*field.pack.width,y=p[1]/(field.pack.meta.rows-1)*field.pack.height;
  return {field,x,y,ground:field.sample(x,y)};
}
// Shared bounded ray-heightfield preview. Direction must be unit length; t is metres.
export function intersectTerrain(view,dx,dy,dz,eyeHeight){
  if(!view)return null;
  const {field,x,y,ground}=view;
  const a=view.axes??[1,0,0,1],tx=a[0]*dx-a[2]*dz,ty=a[1]*dx-a[3]*dz;
  let previous=0,t=0;
  const difference=d=>{
    const h=field.sample(x+tx*d,y+ty*d);
    return h===null?null:eyeHeight+dy*d+(dx*dx+dz*dz)*d*d/(2*EARTH_RADIUS_M)-(h-ground);
  };
  for(let i=0;i<128;i++){
    t+=Math.min(180,Math.max(.12,t*.10));
    if(t>24000)return null;
    if(dy>=0&&eyeHeight+dy*t>field.maxHeight-ground)return null;
    const d=difference(t);
    if(d===null)return null;
    if(d<=0){
      let lo=previous,hi=t;
      for(let k=0;k<18;k++){const mid=(lo+hi)/2;if(difference(mid)<=0)hi=mid;else lo=mid;}
      return hi;
    }
    previous=t;
  }
  return null;
}
