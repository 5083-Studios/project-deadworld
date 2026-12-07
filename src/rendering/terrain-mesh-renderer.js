import {planTerrainChunks,buildTerrainChunk,FIELD_CELLS,CHUNK_CELLS,CHUNKS_PER_AXIS} from './terrain-mesh.js';

export const MAX_VERTICES=32768,MAX_INDICES=196608,ANCHOR_ERROR_LIMIT=.20;
const R=6371000;
export function inverseAxes(a){
  const [x,y,z,w]=a,det=x*w-y*z;
  if(!Number.isFinite(det)||Math.abs(det)<1e-8)throw Error('Invalid terrain axes');
  return [w/det,-y/det,-z/det,x/det];
}
function anchorChunk(v){return [Math.min(7,Math.floor(v.x/v.field.pack.width*8)),Math.min(7,Math.floor(v.y/v.field.pack.height*8))];}
// Compare the full-resolution SW-NE triangle interpolation with the bilinear reference.
export function anchorHeightError(view){
  const {field,x,y,ground}=view,dx=field.pack.width/FIELD_CELLS,dy=field.pack.height/FIELD_CELLS;
  const i=Math.min(FIELD_CELLS-1,Math.floor(x/dx)),j=Math.min(FIELD_CELLS-1,Math.floor(y/dy)),u=x/dx-i,v=y/dy-j,a=inverseAxes(view.axes);
  const h=(ix,iy)=>{
    const X=ix*dx-x,Y=iy*dy-y,e=a[0]*X+a[2]*Y,n=a[1]*X+a[3]*Y;
    return field.sample(ix*dx,iy*dy)-ground-(e*e+n*n)/(2*R);
  };
  const sw=h(i,j),ne=h(i+1,j+1);
  return Math.abs(u>=v?(1-u)*sw+(u-v)*h(i+1,j)+v*ne:(1-v)*sw+(v-u)*h(i,j+1)+u*ne);
}
// Replace only the head-anchor cell with a fan sampled from the SAME bilinear field.
// Neighboring edges retain their exact source endpoints. No eye-height or global datum shift.
export function anchorCellPatch(view){
  const {field,x,y}=view,dx=field.pack.width/FIELD_CELLS,dy=field.pack.height/FIELD_CELLS;
  const i=Math.min(FIELD_CELLS-1,Math.floor(x/dx)),j=Math.min(FIELD_CELLS-1,Math.floor(y/dy));
  const sample=(a,b)=>{
    const h=field.sample(a,b);if(!Number.isFinite(h))throw Error('Invalid anchor cell sample');return h;
  };
  const points=[[i*dx,j*dy],[(i+1)*dx,j*dy],[(i+1)*dx,(j+1)*dy],[i*dx,(j+1)*dy],[x,y]];
  const vertices=new Float32Array(points.flatMap(([a,b])=>{
    const x0=Math.max(0,a-dx),x1=Math.min(field.pack.width,a+dx),y0=Math.max(0,b-dy),y1=Math.min(field.pack.height,b+dy);
    return [a,b,sample(a,b),(sample(x1,b)-sample(x0,b))/(x1-x0),(sample(a,y1)-sample(a,y0))/(y1-y0)];
  }));
  return {i,j,vertices};
}
const PATCH_VERT=MAX_VERTICES-5,PATCH_INDEX=MAX_INDICES-12;
const PATCH_INDICES=Uint16Array.from([4,0,1,4,1,2,4,2,3,4,3,0],i=>i+PATCH_VERT);
const vertexSource=`
  precision highp float;
  attribute vec3 aField;
  attribute vec2 aGradient;
  uniform vec2 uAnchor,uRegionOffset;
  uniform mat2 uAxes,uInverseAxes;
  uniform float uGround;
  uniform vec3 uEye;
  uniform mat3 uView;
  uniform mat4 uProjection;
  varying highp vec2 vPos;
  varying highp vec3 vNormal,vEyeDelta;
  void main(){
    vec2 en=uInverseAxes*(aField.xy-uAnchor);
    float up=aField.z-uGround-dot(en,en)/(2.*6371000.);
    vec2 slope=vec2(dot(uAxes[0],aGradient),dot(uAxes[1],aGradient))-en/6371000.;
    vNormal=vec3(-slope.x,1.,slope.y);
    vPos=en+uRegionOffset;
    vEyeDelta=vec3(en.x,up,-en.y)-uEye;
    gl_Position=uProjection*vec4(uView*vEyeDelta,1.);
  }`;
// Shared GLSL blocks keep sky and soil formulas identical in the mesh and loading passes.
const skyUniforms=`  precision highp float;
  varying vec3 vRay;
  uniform vec3 uSun;
  uniform vec3 uApparentSun;
  uniform float uVerticalScale;
  uniform vec3 uMoon, uMoonLight, uMoonColor;
  uniform float uMoonRadius, uMoonScale, uMoonlight;
  uniform vec3 uTwilightStrength;
  uniform float uHeight;
`;
const horizonMath=`    float elevation=uSun.y;
    float day=smoothstep(-.13,.16,elevation);
    float twilight=(.03*smoothstep(-.309,-.105,elevation)+.97*smoothstep(-.105,-.012,elevation))*(1.-smoothstep(.01,.30,elevation));
    float glow=max(0.,dot(ray,uSun));
    float facing=pow(glow,4.);
    vec3 zenith=mix(vec3(.008,.014,.036),vec3(.105,.346,.60),day);
    zenith+=vec3(.085,.039,.075)*twilight*uTwilightStrength.y;
    vec3 horizon=mix(vec3(.042,.057,.086),vec3(.736,.821,.849),day);
    horizon=mix(horizon,vec3(.93,.571,.355),clamp(twilight*(.38+.56*facing)*uTwilightStrength.x,0.,1.));
`;
const skyMix=`    float air=exp(-max(0.,ray.y)*3.5);
    vec3 sky=mix(zenith,horizon,air);
`;
const skyBody=`      sky+=vec3(.28,.19,.085)*pow(glow,24.)*smoothstep(-.13,.03,elevation);
      sky+=vec3(.29,.21,.10)*pow(glow,220.)*smoothstep(-.035,.04,elevation);
      vec3 delta=ray-uApparentSun;
      delta.y*=uVerticalScale;
      float sep=length(delta);
      float solar=1.-smoothstep(.00415,.00515,sep);
      sky=mix(sky,mix(vec3(1.,.63,.23),vec3(1.,.98,.86),smoothstep(-.006,.17,elevation)),solar);
      // Angular disk at infinity; tangent normal gives the Sun-facing terminator.
      if(dot(ray,uMoon)>.9998 && solar<.01){
        vec3 tangent=ray-uMoon*dot(ray,uMoon);
        vec3 up=vec3(0.,1.,0.)-uMoon*uMoon.y;
        tangent+=(uMoonScale-1.)*up*dot(tangent,up)/max(1e-8,dot(up,up));
        vec3 offset=tangent/uMoonRadius;
        float r=length(offset);
        if(r<1.15){
          float mu=sqrt(max(0.,1.-min(1.,r*r)));
          vec3 normal=normalize(offset-uMoon*mu);
          float incidence=max(0.,dot(normal,uMoonLight));
          float lit=clamp(2.*incidence/max(.001,incidence+mu),0.,1.);
          float edge=1.-smoothstep(.86,1.12,r);
          sky=sky*(1.-edge*(1.-day))+edge*uMoonColor*lit;
        }
      }
      gl_FragColor=vec4(sky,1.);`;
const material=`      vec2 uv=pos/uRegionSize+.5;
      if(uRegionActive<.5 || any(lessThan(uv,vec2(0.))) || any(greaterThanEqual(uv,vec2(1.)))){
        gl_FragColor=vec4(0.,0.,0.,1.);return;
      }
      float id=floor(texture2D(uSoilMap,uv).r*255.+.5);
      if(id<.5){gl_FragColor=vec4(0.,0.,0.,1.);return;}
      // Keep IDs nearest-filtered; interpolate actual colors and recipes, never IDs.
      float p=uBlendWaveA.x+dot(uBlendWaveA.yz,pos);
      float q=uBlendWaveB.x+dot(uBlendWaveB.yz,pos);
      vec2 warp=22.*vec2(sin(p),cos(p))+8.*vec2(sin(q),cos(q));
      vec2 blendUV=(pos+warp)/uRegionSize+.5;
      vec3 base=texture2D(uBlendColor,blendUV).rgb;
      vec4 weights=texture2D(uBlendRecipe,blendUV);
      vec4 pattern=texture2D(uSoilPattern,pos/2.);
      // Broader, rotated ground-space patterns survive grazing-angle mip filtering.
      vec2 rotated=vec2(.8*pos.x+.6*pos.y,-.6*pos.x+.8*pos.y);
      vec4 medium=texture2D(uSoilPattern,rotated/24.+vec2(.37,.19));
      vec4 broad=texture2D(uSoilPattern,pos/192.+vec2(.13,.71));
      float shade=clamp(1.+2.*dot(pattern-.5,weights)
        +1.5*dot(medium-.5,weights)+1.1*dot(broad-.5,weights),.35,1.65);
      vec3 dirt=base*shade;
      float sunlit=smoothstep(-.09,.26,elevation);
      vec3 light=mix(vec3(.108,.133,.17),vec3(1.04,1.03,1.),sunlit);
      light+=vec3(.27,.085,.015)*twilight*uTwilightStrength.z;
      light+=vec3(.025,.029,.036)*uMoonlight*(1.-day);
`;

export function makeGeometrySources(){
  const background=`${skyUniforms}  void main(){
    vec3 ray = normalize(vRay);
${horizonMath}${skyMix}${skyBody}
  }`;
  const fragment=`
    precision highp float;
    varying highp vec2 vPos;
    varying highp vec3 vNormal,vEyeDelta;
    uniform vec3 uSun,uTwilightStrength;
    uniform float uMoonlight,uRegionActive;
    uniform vec2 uRegionSize;
    uniform sampler2D uSoilMap,uBlendColor,uBlendRecipe,uSoilPattern;
    uniform vec3 uBlendWaveA,uBlendWaveB;
    void main(){
      vec3 ray=normalize(vEyeDelta);
      vec2 pos=vPos;
      float distance=length(vEyeDelta);
  ${horizonMath}${material}
      vec3 normal=normalize(vNormal);
      dirt*=clamp(1.+.55*sunlit*(max(0.,dot(normal,uSun))-max(0.,uSun.y)),.45,1.55);
      vec3 soil=dirt*light;
      float haze=(1.-exp(-distance*.00017))*.81;
      gl_FragColor=vec4(mix(soil,horizon,haze),1.);
    }`;
  // Analytic spherical loading preview: no geographic elevation or opaque depth.
  const preview=`
${skyUniforms}  uniform vec2 uRegionOffset, uRegionSize;
  uniform float uRegionActive;
  uniform sampler2D uSoilMap, uBlendColor, uBlendRecipe, uSoilPattern;
  uniform vec3 uBlendWaveA, uBlendWaveB;
  const float R = 6371000.;
  void main(){
    vec3 ray = normalize(vRay);
${horizonMath}${skyMix}    float b=(R+uHeight)*ray.y;
    float h=uHeight*(2.*R+uHeight);
    float disc=b*b-h;
    float distance=-1.;
    if(b<0.&&disc>=0.)distance=h/(-b+sqrt(disc));
    if(distance>=0.){
      // Select the material at the ground intersection, not at the camera.
      vec2 pos=vec2(ray.x,-ray.z)*distance+uRegionOffset;
${material}      vec3 soil=dirt*light;
      float haze=(1.-exp(-distance*.00017))*.81;
      gl_FragColor=vec4(mix(soil,horizon,haze),1.);
    }else{
${skyBody}
    }
  }`;
  return {vertex:vertexSource,fragment,background,preview};
}
export function createTerrainMeshRenderer(gl,program,sources){
  const shader=program(gl,sources.vertex,sources.fragment);
  let active=null,pending=null,failedField=null;
  const release=l=>{if(l){gl.deleteBuffer(l.vbo);gl.deleteBuffer(l.ibo);}};
  const discard=()=>{release(pending);pending=null;};
  const reset=()=>{discard();release(active);active=null;failedField=null;};
  gl.canvas?.addEventListener?.('webglcontextlost',reset);
  const same=(l,v,c)=>l?.field===v.field&&l.cx===c[0]&&l.cy===c[1];
  const compatible=(l,v,c)=>l?.field===v.field&&Math.abs(l.cx-c[0])<=1&&Math.abs(l.cy-c[1])<=1;
  function checkError(){if(gl.isContextLost?.()||gl.getError()!==gl.NO_ERROR)throw Error('Terrain mesh GPU allocation/upload failed');}
  function begin(view,c){
    const l={field:view.field,cx:c[0],cy:c[1],plan:planTerrainChunks(view),next:0,vertices:0,indices:0,vbo:null,ibo:null,offsets:[],patch:null};
    pending=l;l.vbo=gl.createBuffer();l.ibo=gl.createBuffer();
    if(!l.vbo||!l.ibo)throw Error('Terrain mesh buffer unavailable');
    gl.bindBuffer(gl.ARRAY_BUFFER,l.vbo);gl.bufferData(gl.ARRAY_BUFFER,MAX_VERTICES*20,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,l.ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,MAX_INDICES*2,gl.STATIC_DRAW);checkError();
  }
  function step(){
    const l=pending,m=buildTerrainChunk(l.field,l.plan[l.next]);
    if(l.vertices+m.vertices.length/5>PATCH_VERT||l.indices+m.indices.length>PATCH_INDEX)throw Error('Terrain mesh buffer cap exceeded');
    l.offsets[l.next]=l.indices;
    const shifted=Uint16Array.from(m.indices,i=>i+l.vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER,l.vbo);gl.bufferSubData(gl.ARRAY_BUFFER,l.vertices*20,m.vertices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,l.ibo);gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,l.indices*2,shifted);checkError();
    l.vertices+=m.vertices.length/5;l.indices+=shifted.length;l.next++;
    if(l.next===l.plan.length){release(active);active=l;pending=null;}
  }
  function prepare(view){
    if(!view||gl.isContextLost?.()){reset();return {ready:false,reason:'field unavailable'};}
    const c=anchorChunk(view);
    if(active&&!compatible(active,view,c)){release(active);active=null;}
    if(pending&&!same(pending,view,c))discard();
    if(failedField===view.field)return {ready:false,reason:'GPU/build failure'};
    try{
      if(!same(active,view,c)&&!pending)begin(view,c);
      if(pending)step();
      if(!compatible(active,view,c))return {ready:false,reason:'mesh staging'};
      const error=anchorHeightError(view);
      if(!Number.isFinite(error))throw Error('Invalid anchor height error');
      // The active layout always has step=1 in its own anchor chunk and immediate neighbors.
      // Replace this cell even for small errors so room-scale movement stays continuous.
      if(active.patch?.x!==view.x||active.patch?.y!==view.y){
        const p=anchorCellPatch(view),cx=Math.floor(p.i/CHUNK_CELLS),cy=Math.floor(p.j/CHUNK_CELLS);
        const chunkId=cy*CHUNKS_PER_AXIS+cx,c=active.plan[chunkId];
        if(c.step!==1)throw Error('Anchor cell is not full resolution');
        const offset=active.offsets[chunkId]+((p.j%CHUNK_CELLS)*CHUNK_CELLS+p.i%CHUNK_CELLS)*6;
        gl.bindBuffer(gl.ARRAY_BUFFER,active.vbo);gl.bufferSubData(gl.ARRAY_BUFFER,PATCH_VERT*20,p.vertices);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,active.ibo);gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,PATCH_INDEX*2,PATCH_INDICES);
        checkError();
        active.patch={x:view.x,y:view.y,offset};
      }
      return {ready:true,layout:active,error};
    }catch(e){discard();release(active);active=null;failedField=view.field;console.warn('Terrain mesh fallback:',e);return {ready:false,reason:'GPU/build failure'};}
    finally{gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);}
  }
  function draw(s,eye){
    const {terrain,region,sky,lighting,blendField,mesh}=s,l=mesh.layout,m=eye.transform;
    gl.useProgram(shader.p);
    gl.uniform2f(shader.uAnchor,terrain.x,terrain.y);
    gl.uniformMatrix2fv(shader.uAxes,false,terrain.axes);
    gl.uniformMatrix2fv(shader.uInverseAxes,false,inverseAxes(terrain.axes));
    gl.uniform1f(shader.uGround,terrain.ground);
    gl.uniform3f(shader.uEye,m[12],m[13],m[14]);
    gl.uniformMatrix3fv(shader.uView,false,[m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10]]);
    gl.uniformMatrix4fv(shader.uProjection,false,eye.projection);
    gl.uniform3fv(shader.uSun,sky.sun);gl.uniform1f(shader.uMoonlight,sky.moon.moonlight*lighting.moon);
    gl.uniform3f(shader.uTwilightStrength,lighting.horizon,lighting.zenith,lighting.illumination);
    gl.uniform1f(shader.uRegionActive,1);gl.uniform2f(shader.uRegionOffset,region.dx,region.dy);
    gl.uniform2f(shader.uRegionSize,region.map.sizeX,region.map.sizeY);
    gl.uniform1i(shader.uSoilMap,0);gl.uniform1i(shader.uBlendColor,1);gl.uniform1i(shader.uBlendRecipe,2);gl.uniform1i(shader.uSoilPattern,3);
    gl.uniform3fv(shader.uBlendWaveA,blendField.waves[0]);gl.uniform3fv(shader.uBlendWaveB,blendField.waves[1]);
    gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);
    gl.bindBuffer(gl.ARRAY_BUFFER,l.vbo);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,l.ibo);
    gl.enableVertexAttribArray(shader.aField);gl.vertexAttribPointer(shader.aField,3,gl.FLOAT,false,20,0);
    gl.enableVertexAttribArray(shader.aGradient);gl.vertexAttribPointer(shader.aGradient,2,gl.FLOAT,false,20,12);
    try{
      const draw=(count,offset)=>{if(count>0)gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,offset*2);};
      const at=l.patch.offset;
      draw(at,0);draw(l.indices-at-6,at+6);draw(12,PATCH_INDEX);
    }
    finally{
      gl.disableVertexAttribArray(shader.aField);gl.disableVertexAttribArray(shader.aGradient);
      gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);
      gl.disable(gl.DEPTH_TEST);gl.depthMask(true);
    }
  }
  return {prepare,draw,reset,dispose(){reset();gl.deleteProgram(shader.p);gl.canvas?.removeEventListener?.('webglcontextlost',reset);}};
}
