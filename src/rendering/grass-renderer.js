// Surface-owned grass pilot. One shared preparation, opaque depth-tested cards per eye.
import {grassAt,grassSeason,paintGrassAtlas} from './grass-generator.js';
import {getGrassGraphicsSettings,DEFAULT_GRASS_GRAPHICS,grassQuality} from './grass-graphics.js';
import {FIELD_CELLS} from './terrain-mesh.js';
import {inverseAxes} from './terrain-mesh-renderer.js';
import {materialAt} from '../world-data/soil-lookup.js';

export const GRASS_TEST_SITE=Object.freeze({id:'maisonneuve',lat:45.56492,lon:-73.56165,radius:35});
// Owner-requested 1 km² circular test area (area, not a 1 km linear radius).
export const GRASS_DOWNTOWN_TEST_SITE=Object.freeze({id:'downtown',lat:45.50170,lon:-73.56730,radius:Math.sqrt(1_000_000/Math.PI)});
export const GRASS_TEST_SITES=Object.freeze([GRASS_TEST_SITE,GRASS_DOWNTOWN_TEST_SITE]);
const R=6371000,RAD=Math.PI/180,STEP=2;
const local=(site,lat,lon)=>[(lon-site.lon)*RAD*R*Math.cos(site.lat*RAD),(lat-site.lat)*RAD*R];
const geographic=(site,e,n)=>[site.lat+n/(R*RAD),site.lon+e/(R*RAD*Math.cos(site.lat*RAD))];
const hash=(x,y)=>Math.imul(x^334,73856093)^Math.imul(y,19349663);
const unit=n=>(n>>>0)/4294967296;
// Owner-authorized synthetic test habitats, not surveyed land-cover masks.
// Soil's filled global atlas alone cannot prove land; reject unknown/shore IDs too.
export function grassTestSiteAt(lat,lon){
  if(!Number.isFinite(lat)||!Number.isFinite(lon))return null;
  return GRASS_TEST_SITES.find(site=>Math.hypot(...local(site,lat,lon))<=site.radius)??null;
}
export function grassPilotEligible(lat,lon){return grassTestSiteAt(lat,lon)!==null;}
export function grassCell(field,x,y){
  const dx=field.pack.width/FIELD_CELLS,dy=field.pack.height/FIELD_CELLS;
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=field.pack.width||y>=field.pack.height)return null;
  const i=Math.floor(x/dx),j=Math.floor(y/dy),a=i*dx,b=j*dy,u=x/dx-i,v=y/dy-j;
  const h=[field.sample(a,b),field.sample(a+dx,b),field.sample(a+dx,b+dy),field.sample(a,b+dy)];
  if(!h.every(Number.isFinite))return null;
  return {origin:[a,b],size:[dx,dy],heights:h,height:u>=v?(1-u)*h[0]+(u-v)*h[1]+v*h[2]:(1-v)*h[0]+(v-u)*h[3]+u*h[2]};
}
// Avalanche the stable cell/candidate hash before converting to a probability.
function random01(x){
  x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
  return unit(x^(x>>>16));
}
// Quality alone changes at the specified radial boundaries. Density is uniform
// unless the player explicitly opts into distance thinning.
export function grassLod(settings,d){
  const near=Math.min(settings.detailMeters,settings.distanceMeters);
  if(settings.quality==='high'){
    if(d<=near)return 'high';
    return d<=(near+settings.distanceMeters)/2?'medium':'low';
  }
  if(settings.quality==='medium')return d<=near?'medium':'low';
  return settings.quality;
}
// Fraction of base density retained; linear ramp beyond the detail radius.
// A zero-width outer band (detail >= range) never thins.
export function grassDensityRetention(settings,d){
  const near=Math.min(settings.detailMeters,settings.distanceMeters),span=settings.distanceMeters-near;
  if(span<=0||d<=near)return 1;
  return 1-settings.thinningPercent/100*Math.min(1,(d-near)/span);
}
// Streaming iteration avoids an object array of every clump during GPU builds.
// Stable seeded prefix in each 2m cell; no total clump cap; optional stable distance thinning.
// Live pilot's existing <=32 clumps/m² support is independent of all settings.
// 105x105 cells at maximum range; <=128 attempts/cell for supported profiles.
function* iterateGrassCandidates(p,season,lat,lon,settings){
  const site=grassTestSiteAt(lat,lon);
  if(!site||!season.presence||!p.groundCoverage||settings.quality==='off')return;
  const [e,n]=local(site,lat,lon),cx=Math.floor(e/STEP),cy=Math.floor(n/STEP);
  const center=[(cx+.5)*STEP,(cy+.5)*STEP],radius=settings.distanceMeters+2;
  const bound=Math.ceil(site.radius/STEP),span=Math.ceil(radius/STEP)+1;
  const target=Math.min(32,p.clumpsPerSquareMeter)*settings.densityPercent/100*STEP*STEP;
  if(!target)return;
  for(let j=Math.max(-bound,cy-span);j<=Math.min(bound-1,cy+span);j++){
    for(let i=Math.max(-bound,cx-span);i<=Math.min(bound-1,cx+span);i++){
      const cellX=(i+.5)*STEP,cellY=(j+.5)*STEP,d=Math.hypot(cellX-center[0],cellY-center[1]);
      if(d>radius+1.5||Math.hypot(cellX,cellY)>site.radius+1.5)continue;
      const seed=hash(i,j),attempts=Math.floor(target)+(random01(seed^0x15e92a3d)<target%1?1:0);
      const offset=Math.floor(random01(seed^0x5d8ac191)*144);
      for(let k=0;k<attempts;k++){
        const slot=(offset+53*k)%144,h=seed^Math.imul(slot+1,0x9e3779b1);
        const x=(i+(slot%12+random01(h^0x2ad7931))/12)*STEP;
        const y=(j+(Math.floor(slot/12)+random01(h^0x7ad231c))/12)*STEP;
        const d=Math.hypot(x-center[0],y-center[1]);
        if(d>radius||Math.hypot(x,y)>site.radius)continue;
        const coverage=random01(hash(Math.floor(x*2),Math.floor(y*2))^0x1234abcd);
        if(coverage>=p.groundCoverage||random01(h^0x396ab245)>=season.presence)continue;
        if(settings.thinningPercent&&random01(h^0x7f4a7c15)>=grassDensityRetention(settings,d))continue;
        const quality=grassLod(settings,d);
        yield {e:x,n:y,variant:Math.floor(random01(h^0x5c9a121)*4),
          angle:random01(h^0x6b8429ad)*Math.PI,d,quality,cards:grassQuality[quality].crossed?2:1};
      }
    }
  }
}
// Diagnostic/test helper; runtime consumes the iterator directly.
export function grassCandidates(p,season,lat,lon,settings=DEFAULT_GRASS_GRAPHICS){
  return Array.from(iterateGrassCandidates(p,season,lat,lon,settings));
}
const vs=`
precision highp float;
attribute vec3 aBase;
attribute vec2 aAxis;
attribute float aVariant;
attribute vec2 aCorner;
uniform vec4 uCrop;
uniform float uTile,uScale;
uniform vec2 uAnchor,uPatchOrigin,uPatchSize;
uniform vec4 uPatchHeights;
uniform float uGround;
uniform mat2 uInverseAxes;
uniform vec3 uEye;
uniform mat3 uView;
uniform mat4 uProjection;
varying mediump vec2 vUV;
varying mediump float vDistance;
float baseHeight(){
  vec2 p=(aBase.xy-uPatchOrigin)/uPatchSize;
  if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))return aBase.z;
  vec2 anchor=clamp((uAnchor-uPatchOrigin)/uPatchSize,vec2(0.),vec2(1.));
  vec2 d=p-anchor;
  if(length(d)<.000001)return uGround;
  // Ray from anchor to the cell edge. Interpolate the same four-triangle fan as terrain.
  vec2 t=vec2(1.e10);
  if(d.x>0.)t.x=(1.-anchor.x)/d.x;
  else if(d.x<0.)t.x=-anchor.x/d.x;
  if(d.y>0.)t.y=(1.-anchor.y)/d.y;
  else if(d.y<0.)t.y=-anchor.y/d.y;
  float k=max(1.,min(t.x,t.y));
  vec2 edge=clamp(anchor+d*k,0.,1.);
  float h;
  if(t.x<t.y)h=d.x>0.?mix(uPatchHeights.y,uPatchHeights.z,edge.y):mix(uPatchHeights.x,uPatchHeights.w,edge.y);
  else h=d.y>0.?mix(uPatchHeights.w,uPatchHeights.z,edge.x):mix(uPatchHeights.x,uPatchHeights.y,edge.x);
  return mix(uGround,h,1./k);
}
void main(){
  vec2 en=uInverseAxes*(aBase.xy-uAnchor);
  vec2 off=uInverseAxes*(aAxis*aCorner.x*uCrop.x/uScale);
  float up=baseHeight()-uGround-dot(en,en)/(2.*6371000.);
  float row=mix(uCrop.y,uCrop.z,aCorner.y);
  vec3 pos=vec3(en.x+off.x,up+(uTile-4.-row)/uScale-.012,-en.y-off.y);
  vDistance=length(en);vUV=vec2((aVariant*uTile+uTile*.5+aCorner.x*uCrop.x)/(4.*uTile),row/uTile);
  gl_Position=uProjection*vec4(uView*(pos-uEye),1.);
}`;
const fs=`
precision mediump float;
uniform sampler2D uGrass;
uniform vec3 uSun;
uniform float uMoonlight,uIllumination,uRange;
varying mediump vec2 vUV;
varying mediump float vDistance;
void main(){
  vec4 c=texture2D(uGrass,vUV);
  if(vDistance>=uRange || c.a<.43)discard;
  float daylight=smoothstep(-.13,.26,uSun.y);
  float light=clamp(.055+.85*daylight+.26*uMoonlight+.12*uIllumination*daylight,.045,1.);
  gl_FragColor=vec4(c.rgb*light,1.);
}`;
const TIERS=['low','medium','high'];
const CORNERS=new Float32Array([-1,0,1,0,1,1,-1,0,1,1,-1,1]);
// Compact per-card instances: field x/y/height, field-space unit axis, variant.
// Six shared corner vertices, 24 bytes/card rather than 192 expanded bytes.
// Grow geometrically, never truncate; the search radius and cell size bound work.
export function buildGrassCards(p,season,terrain,region,frame,settings=DEFAULT_GRASS_GRAPHICS){
  const site=grassTestSiteAt(frame.lat,frame.lon);
  const batches=Object.fromEntries(TIERS.map(q=>[q,{data:new Float32Array(0),count:0,clumps:0}]));
  let clumps=0;
  if(site){
    const f=terrain.field,inv=inverseAxes(terrain.axes);
    for(const c of iterateGrassCandidates(p,season,frame.lat,frame.lon,settings)){
      const [lat,lon]=geographic(site,c.e,c.n),pos=f.frame.position(lat,lon);
      if(!pos)continue;
      const [a,b,d,e]=inv,dx=pos.x-terrain.x,dy=pos.y-terrain.y;
      const id=materialAt(region,a*dx+d*dy,b*dx+e*dy);
      if(id<1||id>32)continue;
      const cell=grassCell(f,pos.x,pos.y);if(!cell)continue;
      const {x,y,axes}=pos,batch=batches[c.quality];
      const needed=(batch.count+c.cards)*6;
      if(needed>batch.data.length){
        const data=new Float32Array(Math.max(6144,2*batch.data.length,needed));
        data.set(batch.data);batch.data=data;
      }
      for(let k=0;k<c.cards;k++){
        const angle=c.angle+k*Math.PI/2,ex=Math.cos(angle),ny=Math.sin(angle);
        const ox=axes[0]*ex+axes[2]*ny,oy=axes[1]*ex+axes[3]*ny,i=batch.count++*6;
        batch.data[i]=x;batch.data[i+1]=y;batch.data[i+2]=cell.height;
        batch.data[i+3]=ox;batch.data[i+4]=oy;batch.data[i+5]=c.variant;
      }
      batch.clumps++;clumps++;
    }
  }
  for(const batch of Object.values(batches))batch.instances=batch.data.subarray(0,batch.count*6),delete batch.data;
  return {batches,clumps};
}
function crop(p,season,texture){
  const {tile,scale}=texture;
  return {tile,scale,half:Math.min(tile/2-1,Math.ceil((p.clumpWidthMeters*.35+p.heightMeters*p.curvature*.68)*(1+p.variation.size)*scale+3)),
    bottom:tile-2,top:Math.max(1,Math.floor(tile-4-p.heightMeters*(1+p.variation.size)*season.heightFactor*(season.seedFactor>0?p.seedHeads.heightFactor:1)*scale-4))};
}
export function createGrassRenderer(gl,program,canvasFactory=()=>document.createElement('canvas'),readSettings=getGrassGraphicsSettings){
  let data=null,shader=null,cornerBuffer=null,canvas=null,ctx=null,instanced=null;
  let profile=null,seasonKey=null,field=null,map=null,cellKey=null,failed=false,appliedSettings=null;
  const batches=new Map();
  const reset=()=>{for(const b of batches.values())b.count=0;profile=seasonKey=field=map=cellKey=appliedSettings=null;};
  function release(){
    reset();for(const b of batches.values()){if(b.buffer)gl.deleteBuffer(b.buffer);if(b.texture)gl.deleteTexture(b.texture);}
    batches.clear();if(cornerBuffer)gl.deleteBuffer(cornerBuffer);if(shader)gl.deleteProgram(shader.p);
    cornerBuffer=shader=canvas=ctx=instanced=null;
  }
  function setData(value){release();data=value;failed=false;}
  function init(){
    if(shader)return;
    instanced=gl.getExtension('ANGLE_instanced_arrays');
    if(!instanced)throw Error('Grass requires ANGLE_instanced_arrays');
    shader=program(gl,vs,fs);cornerBuffer=gl.createBuffer();
    canvas=canvasFactory();ctx=canvas.getContext('2d');
    if(!cornerBuffer||!ctx)throw Error('Grass resources unavailable');
    gl.bindBuffer(gl.ARRAY_BUFFER,cornerBuffer);gl.bufferData(gl.ARRAY_BUFFER,CORNERS,gl.STATIC_DRAW);
  }
  function ensureBatch(q){
    if(batches.has(q))return batches.get(q);
    const b={buffer:gl.createBuffer(),texture:gl.createTexture(),count:0,crop:null};batches.set(q,b);
    if(!b.buffer||!b.texture)throw Error('Grass batch resources unavailable');
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,b.texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return b;
  }
  function prepare(s){
    const settings=readSettings();
    if(settings.quality==='off'){if(shader)release();else reset();return;}
    if(!data||!s.ready||failed){reset();return;}
    const site=grassTestSiteAt(s.frame.lat,s.frame.lon);
    if(!site){reset();return;}
    try{
      const {frame,terrain,region}=s,[e,n]=local(site,frame.lat,frame.lon),key=site.id+':'+Math.floor(e/STEP)+','+Math.floor(n/STEP);
      // Only query ecosystem again when the shared local cell changes.
      const changed=key!==cellKey||terrain.field!==field||region.map!==map;
      const p=changed?grassAt(data.atlas,data.catalog,frame.lat,frame.lon,true).profile:profile;
      if(!p){reset();return;}
      const season=grassSeason(p,frame.date);
      if(!season.presence){reset();return;}
      const nextKey=[p.ecosystemId,season.heightFactor,season.dryness,season.seedFactor,season.presence].join('/');
      init();
      const textureChanged=nextKey!==seasonKey||p!==profile;
      if(changed||textureChanged||settings!==appliedSettings){
        const cards=buildGrassCards(p,season,terrain,region,frame,settings);
        for(const q of TIERS){
          const group=cards.batches[q];
          if(!group.count){
            const b=batches.get(q);if(b){gl.deleteBuffer(b.buffer);gl.deleteTexture(b.texture);batches.delete(q);}
            continue;
          }
          const b=ensureBatch(q),quality=grassQuality[q];
          if(textureChanged||!b.crop){
            const appearance=quality.seedHeads?season:{...season,seedFactor:0};
            if(canvas.width!==quality.tile*4||canvas.height!==quality.tile){canvas.width=quality.tile*4;canvas.height=quality.tile;}
            b.crop=crop(p,appearance,paintGrassAtlas(ctx,p,appearance,quality.tile));
            gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,b.texture);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
            gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
            gl.generateMipmap(gl.TEXTURE_2D);
          }
          gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);gl.bufferData(gl.ARRAY_BUFFER,group.instances,gl.DYNAMIC_DRAW);
          b.count=group.count;
        }
        profile=p;seasonKey=nextKey;field=terrain.field;map=region.map;cellKey=key;appliedSettings=settings;
        if(gl.isContextLost?.()||gl.getError()!==gl.NO_ERROR)throw Error('Grass GPU upload unavailable');
      }
    }catch(e){release();failed=true;console.warn('Grass pilot unavailable:',e);}
  }
  function draw(s,eye){
    if(!shader||!appliedSettings||![...batches.values()].some(b=>b.count))return;
    const {terrain,sky,lighting}=s,m=eye.transform,patch=grassCell(terrain.field,terrain.x,terrain.y);
    if(!patch)return;
    gl.useProgram(shader.p);
    gl.uniform2f(shader.uAnchor,terrain.x,terrain.y);gl.uniform1f(shader.uGround,terrain.ground);
    gl.uniform2fv(shader.uPatchOrigin,patch.origin);gl.uniform2fv(shader.uPatchSize,patch.size);
    gl.uniform4fv(shader.uPatchHeights,patch.heights);
    gl.uniformMatrix2fv(shader.uInverseAxes,false,inverseAxes(terrain.axes));
    gl.uniform3f(shader.uEye,m[12],m[13],m[14]);
    gl.uniformMatrix3fv(shader.uView,false,[m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10]]);
    gl.uniformMatrix4fv(shader.uProjection,false,eye.projection);
    gl.uniform3fv(shader.uSun,sky.sun);gl.uniform1f(shader.uMoonlight,sky.moon.moonlight*lighting.moon);
    gl.uniform1f(shader.uIllumination,lighting.illumination);
    gl.uniform1f(shader.uRange,appliedSettings.distanceMeters);
    gl.activeTexture(gl.TEXTURE0);gl.uniform1i(shader.uGrass,0);
    gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);
    const attributes=[[shader.aBase,3,0],[shader.aAxis,2,12],[shader.aVariant,1,20]];
    try{
      gl.bindBuffer(gl.ARRAY_BUFFER,cornerBuffer);
      gl.enableVertexAttribArray(shader.aCorner);gl.vertexAttribPointer(shader.aCorner,2,gl.FLOAT,false,0,0);
      for(const q of TIERS){
        const b=batches.get(q);if(!b?.count)continue;
        const c=b.crop;
        gl.bindTexture(gl.TEXTURE_2D,b.texture);
        gl.uniform4f(shader.uCrop,c.half,c.bottom,c.top,0);
        gl.uniform1f(shader.uTile,c.tile);gl.uniform1f(shader.uScale,c.scale);
        gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
        for(const [loc,size,offset] of attributes){
          gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,24,offset);
          instanced.vertexAttribDivisorANGLE(loc,1);
        }
        instanced.drawArraysInstancedANGLE(gl.TRIANGLES,0,6,b.count);
      }
    }finally{
      for(const [loc] of attributes){instanced.vertexAttribDivisorANGLE(loc,0);gl.disableVertexAttribArray(loc);}
      gl.disableVertexAttribArray(shader.aCorner);gl.bindBuffer(gl.ARRAY_BUFFER,null);
      gl.disable(gl.DEPTH_TEST);gl.depthMask(true);
    }
  }
  function dispose(){release();data=null;failed=false;}
  return {setData,prepare,draw,dispose};
}
