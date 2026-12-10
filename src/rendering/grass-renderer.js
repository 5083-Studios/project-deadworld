// Surface-owned grass pilot. One shared preparation, opaque depth-tested cards per eye.
import {grassAt,grassSeason,grassPatch,paintGrassAtlas} from './grass-generator.js';
import {FIELD_CELLS} from './terrain-mesh.js';
import {inverseAxes} from './terrain-mesh-renderer.js';
import {materialAt} from '../world-data/soil-lookup.js';

export const GRASS_TEST_SITE=Object.freeze({lat:45.56492,lon:-73.56165,radius:35});
export const MAX_GRASS_CLUMPS=1600;
const R=6371000,RAD=Math.PI/180,STEP=2,RANGE=10;
const SITE=GRASS_TEST_SITE,cosLat=Math.cos(SITE.lat*RAD);
const local=(lat,lon)=>[(lon-SITE.lon)*RAD*R*cosLat,(lat-SITE.lat)*RAD*R];
const geographic=(e,n)=>[SITE.lat+n/(R*RAD),SITE.lon+e/(R*RAD*cosLat)];
const hash=(x,y)=>Math.imul(x^334,73856093)^Math.imul(y,19349663);
const unit=n=>(n>>>0)/4294967296;
// The independently identified park is a deliberately limited synthetic grass habitat.
// Soil's filled global atlas alone cannot prove land; reject unknown/shore IDs too.
export function grassPilotEligible(lat,lon){
  const [e,n]=local(lat,lon);
  return Number.isFinite(e)&&Number.isFinite(n)&&Math.hypot(e,n)<=SITE.radius;
}
export function grassCell(field,x,y){
  const dx=field.pack.width/FIELD_CELLS,dy=field.pack.height/FIELD_CELLS;
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=field.pack.width||y>=field.pack.height)return null;
  const i=Math.floor(x/dx),j=Math.floor(y/dy),a=i*dx,b=j*dy,u=x/dx-i,v=y/dy-j;
  const h=[field.sample(a,b),field.sample(a+dx,b),field.sample(a+dx,b+dy),field.sample(a,b+dy)];
  if(!h.every(Number.isFinite))return null;
  return {origin:[a,b],size:[dx,dy],heights:h,height:u>=v?(1-u)*h[0]+(u-v)*h[1]+v*h[2]:(1-v)*h[0]+(v-u)*h[3]+u*h[2]};
}
// Stable park-local cells. Same candidate positions on movement/re-entry; bounded radius,
// deterministic distance thinning (one cross at distance), closest candidates retained.
export function grassCandidates(p,season,lat,lon){
  const [e,n]=local(lat,lon),cx=Math.floor(e/STEP),cy=Math.floor(n/STEP);
  if(!grassPilotEligible(lat,lon)||!season.presence)return [];
  const center=[(cx+.5)*STEP,(cy+.5)*STEP],out=[];
  // Pilot workload cap independent of configurable future profile density.
  const bounded=p.clumpsPerSquareMeter>32?{...p,clumpsPerSquareMeter:32}:p;
  for(let j=cy-5;j<=cy+5;j++)for(let i=cx-5;i<=cx+5;i++){
    const seed=hash(i,j);
    for(const c of grassPatch(bounded,season,STEP,seed)){
      const x=i*STEP+c.east,y=j*STEP+c.north,d=Math.hypot(x-center[0],y-center[1]);
      if(d>RANGE||Math.hypot(x,y)>SITE.radius)continue;
      const h=hash(Math.floor(x*1000),Math.floor(y*1000));
      if(d>5&&unit(h)>.48)continue;
      out.push({e:x,n:y,variant:c.variant,angle:unit(h^0x6b8429ad)*Math.PI,d,cards:d<=5?2:1});
    }
  }
  out.sort((a,b)=>a.d-b.d);
  return out.slice(0,MAX_GRASS_CLUMPS);
}
const vs=`
precision highp float;
attribute vec3 aBase;
attribute vec3 aOffset;
attribute vec2 aUV;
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
  vec2 off=uInverseAxes*aOffset.xz;
  float up=baseHeight()-uGround-dot(en,en)/(2.*6371000.);
  vec3 pos=vec3(en.x+off.x,up+aOffset.y,-en.y-off.y);
  vDistance=length(en);vUV=aUV;
  gl_Position=uProjection*vec4(uView*(pos-uEye),1.);
}`;
const fs=`
precision mediump float;
uniform sampler2D uGrass;
uniform vec3 uSun;
uniform float uMoonlight,uIllumination;
varying mediump vec2 vUV;
varying mediump float vDistance;
void main(){
  vec4 c=texture2D(uGrass,vUV);
  if(c.a<.43 || vDistance>11.)discard;
  float daylight=smoothstep(-.13,.26,uSun.y);
  float light=clamp(.055+.85*daylight+.26*uMoonlight+.12*uIllumination*daylight,.045,1.);
  gl_FragColor=vec4(c.rgb*light,1.);
}`;
// CPU card build stores field-space base and offset separately; the vertex shader
// projects using the current anchor/eye, with no stereo-specific generation.
export function buildGrassCards(p,season,terrain,region,frame,texture){
  const f=terrain.field,points=grassCandidates(p,season,frame.lat,frame.lon),out=[];
  const scale=texture.scale,tile=texture.tile,inv=inverseAxes(terrain.axes);
  // Tight, fixed horizontal crop and seasonal vertical crop to reduce alpha overdraw.
  const half=Math.min(tile/2-1,Math.ceil((p.clumpWidthMeters*.35+p.heightMeters*p.curvature*.68)*(1+p.variation.size)*scale+3));
  const bottom=tile-2,top=Math.max(1,Math.floor(tile-4-p.heightMeters*(1+p.variation.size)*season.heightFactor*(season.seedFactor>0?p.seedHeads.heightFactor:1)*scale-4));
  let clumps=0;
  for(const c of points){
    const [lat,lon]=geographic(c.e,c.n),pos=f.frame.position(lat,lon);
    if(!pos)continue;
    const [a,b,d,e]=inv,dx=pos.x-terrain.x,dy=pos.y-terrain.y;
    const id=materialAt(region,a*dx+d*dy,b*dx+e*dy);
    if(id<1||id>32)continue;
    const cell=grassCell(f,pos.x,pos.y);if(!cell)continue;
    const {x,y,axes}=pos;
    for(let k=0;k<c.cards;k++){
      const angle=c.angle+k*Math.PI/2,ex=Math.cos(angle)*half/scale,ny=Math.sin(angle)*half/scale;
      const ox=axes[0]*ex+axes[2]*ny,oy=axes[1]*ex+axes[3]*ny;
      const lo=(c.variant*tile+tile/2-half)/512,hi=(c.variant*tile+tile/2+half)/512;
      for(const [side,row] of [[-1,bottom],[1,bottom],[1,top],[-1,bottom],[1,top],[-1,top]]){
        out.push(x,y,cell.height,side*ox,(tile-4-row)/scale-.012,side*oy,side<0?lo:hi,row/tile);
      }
    }
    clumps++;
  }
  return {vertices:new Float32Array(out),clumps};
}
export function createGrassRenderer(gl,program,canvasFactory=()=>document.createElement('canvas')){
  let data=null,shader=null,buffer=null,texture=null,canvas=null,ctx=null;
  let profile=null,seasonKey=null,atlasSize=null,field=null,map=null,cellKey=null,count=0,failed=false;
  const reset=()=>{count=0;profile=seasonKey=atlasSize=field=map=cellKey=null;};
  function release(){
    reset();if(buffer)gl.deleteBuffer(buffer);if(texture)gl.deleteTexture(texture);if(shader)gl.deleteProgram(shader.p);
    buffer=texture=shader=canvas=ctx=null;
  }
  function setData(value){release();data=value;failed=false;}
  function init(){
    if(shader)return;
    shader=program(gl,vs,fs);buffer=gl.createBuffer();texture=gl.createTexture();
    canvas=canvasFactory();canvas.width=512;canvas.height=128;ctx=canvas.getContext('2d');
    if(!buffer||!texture||!ctx)throw Error('Grass resources unavailable');
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  function prepare(s){
    if(!data||!s.ready||failed||!grassPilotEligible(s.frame.lat,s.frame.lon)){reset();return;}
    try{
      const {frame,terrain,region}=s,[e,n]=local(frame.lat,frame.lon),key=Math.floor(e/STEP)+','+Math.floor(n/STEP);
      // Only query ecosystem again when the shared local cell changes.
      const changed=key!==cellKey||terrain.field!==field||region.map!==map;
      const p=changed?grassAt(data.atlas,data.catalog,frame.lat,frame.lon,true).profile:profile;
      if(!p){reset();return;}
      const season=grassSeason(p,frame.date);
      if(!season.presence){reset();return;}
      const nextKey=[p.ecosystemId,season.heightFactor,season.dryness,season.seedFactor,season.presence].join('/');
      init();
      const textureChanged=nextKey!==seasonKey||p!==profile;
      if(textureChanged){
        atlasSize=paintGrassAtlas(ctx,p,season);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      if(changed||textureChanged){
        const cards=buildGrassCards(p,season,terrain,region,frame,atlasSize);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,cards.vertices,gl.DYNAMIC_DRAW);
        count=cards.vertices.length/8;
        profile=p;seasonKey=nextKey;field=terrain.field;map=region.map;cellKey=key;
        if(gl.isContextLost?.()||gl.getError()!==gl.NO_ERROR)throw Error('Grass GPU upload unavailable');
      }
    }catch(e){release();failed=true;console.warn('Grass pilot unavailable:',e);}
  }
  function draw(s,eye){
    if(!count||!shader)return;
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
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(shader.uGrass,0);
    gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(const [loc,size,offset] of [[shader.aBase,3,0],[shader.aOffset,3,12],[shader.aUV,2,24]]){
      gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,32,offset);
    }
    try{gl.drawArrays(gl.TRIANGLES,0,count);}
    finally{for(const loc of [shader.aBase,shader.aOffset,shader.aUV])gl.disableVertexAttribArray(loc);
      gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.disable(gl.DEPTH_TEST);gl.depthMask(true);}
  }
  function dispose(){release();data=null;failed=false;}
  return {setData,prepare,draw,dispose};
}
