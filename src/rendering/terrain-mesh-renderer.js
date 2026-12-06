import {planTerrainChunks,buildTerrainChunk,FIELD_CELLS} from './terrain-mesh.js';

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
// Derive separate programs from unchanged original material and sky expressions.
// Fail closed on unexpected source structure rather than silently changing lighting.
export function makeGeometrySources(legacy){
  const slice=(a,b)=>{const i=legacy.indexOf(a),j=legacy.indexOf(b,i+a.length);if(i<0||j<0)throw Error('Unexpected legacy shader structure');return legacy.slice(i,j);};
  const skyUniforms=slice('  precision highp float;','  uniform vec2 uRegionOffset');
  const skyMath=slice('    vec3 ray = normalize(vRay);','    float b=(R+uHeight)');
  const skyBody=slice('      sky+=vec3(.28','      gl_FragColor=vec4(sky,1.);')+'      gl_FragColor=vec4(sky,1.);';
  const background=skyUniforms+'  void main(){\n'+skyMath+skyBody+'\n  }';
  const material=slice('      vec2 uv=pos/uRegionSize+.5;','      if(terrainHit){');
  const horizonMath=slice('    float elevation=uSun.y;','    float air=exp');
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
  `+horizonMath+material+`
      vec3 normal=normalize(vNormal);
      dirt*=clamp(1.+.55*sunlit*(max(0.,dot(normal,uSun))-max(0.,uSun.y)),.45,1.55);
      vec3 soil=dirt*light;
      float haze=(1.-exp(-distance*.00017))*.81;
      gl_FragColor=vec4(mix(soil,horizon,haze),1.);
    }`;
  return {vertex:vertexSource,fragment,background};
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
    const l={field:view.field,cx:c[0],cy:c[1],plan:planTerrainChunks(view),next:0,vertices:0,indices:0,vbo:null,ibo:null};
    pending=l;l.vbo=gl.createBuffer();l.ibo=gl.createBuffer();
    if(!l.vbo||!l.ibo)throw Error('Terrain mesh buffer unavailable');
    gl.bindBuffer(gl.ARRAY_BUFFER,l.vbo);gl.bufferData(gl.ARRAY_BUFFER,MAX_VERTICES*20,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,l.ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,MAX_INDICES*2,gl.STATIC_DRAW);checkError();
  }
  function step(){
    const l=pending,m=buildTerrainChunk(l.field,l.plan[l.next]);
    if(l.vertices+m.vertices.length/5>MAX_VERTICES||l.indices+m.indices.length>MAX_INDICES)throw Error('Terrain mesh buffer cap exceeded');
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
      if(!Number.isFinite(error)||error>ANCHOR_ERROR_LIMIT)return {ready:false,reason:'anchor height error',error};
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
    try{gl.drawElements(gl.TRIANGLES,l.indices,gl.UNSIGNED_SHORT,0);}
    finally{
      gl.disableVertexAttribArray(shader.aField);gl.disableVertexAttribArray(shader.aGradient);
      gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);
      gl.disable(gl.DEPTH_TEST);gl.depthMask(true);
    }
  }
  return {prepare,draw,reset,dispose(){reset();gl.deleteProgram(shader.p);gl.canvas?.removeEventListener?.('webglcontextlost',reset);}};
}
