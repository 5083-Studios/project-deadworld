import { skyAt } from '../simulation/sky.js';
import { atmosphereLighting } from '../simulation/atmosphere-options.js';
import { starCatalog } from './assets.js';
import { buildSoilBlend } from './soil-blend.js';
import { createSoilLookup, MAP_SIZE } from '../world-data/soil-lookup.js';
import { buildSoilPattern, PATTERN_SIZE } from './soil-pattern.js';
import { createTerrainLookup } from '../world-data/terrain-lookup.js';
import {createTerrainMeshRenderer,makeGeometrySources} from './terrain-mesh-renderer.js';
import {createGrassRenderer} from './grass-renderer.js';

const backgroundVert = `
  attribute vec2 aPos;
  uniform mat3 uRotation;
  uniform vec4 uFrustum;
  varying highp vec3 vRay;
  void main(){
    gl_Position = vec4(aPos, 0., 1.);
    vRay = uRotation * vec3((aPos + uFrustum.zw) / uFrustum.xy, -1.);
  }`;
const starVert=`
  attribute vec3 aDirection;
  attribute vec2 aPhotometry;
  uniform mat3 uCatalog;
  uniform mat3 uView;
  uniform mat4 uProjection;
  uniform float uIntensity;
  uniform float uPixelScale;
  uniform vec3 uMoon;
  uniform float uMoonCosRadius;
  varying lowp vec4 vColor;
  void main(){
    vec3 direction=uCatalog*aDirection;
    vec3 eye=uView*direction;
    gl_Position=uProjection*vec4(eye,0.);
    gl_Position.z=0.;
    if(direction.y<0. || eye.z>=0. || dot(direction,uMoon)>uMoonCosRadius) gl_Position=vec4(2.,2.,0.,1.);
    float magnitude=aPhotometry.x;
    float nominal=clamp((2.7-.30*magnitude)*uPixelScale,1.2,7.);
    // A wider footprint keeps faint stars visible between pixel centres during head motion.
    gl_PointSize=max(2.4,nominal);
    vec3 color=mix(vec3(.69,.80,1.),vec3(1.,.82,.65),smoothstep(-.16,1.5,aPhotometry.y));
    float alpha=clamp(1.15-.145*magnitude,.12,1.)*smoothstep(0.,.15,direction.y)*uIntensity;
    vColor=vec4(color,alpha*nominal*nominal/(gl_PointSize*gl_PointSize));
  }`;
const starFrag=`
  precision mediump float;
  varying vec4 vColor;
  void main(){float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vColor.rgb,vColor.a*(1.-smoothstep(.1,.5,r)));}`;
function program(gl, vs, fs) {
  const p=gl.createProgram();
  for (const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src); gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader); gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const result={p};
  for(const [kind,count] of [['uniform',gl.ACTIVE_UNIFORMS],['attrib',gl.ACTIVE_ATTRIBUTES]]){
    for(let i=0;i<gl.getProgramParameter(p,count);i++){
      const name=(kind==='uniform'?gl.getActiveUniform(p,i):gl.getActiveAttrib(p,i)).name;
      result[name]=kind==='uniform'?gl.getUniformLocation(p,name):gl.getAttribLocation(p,name);
    }
  }
  return result;
}

export function createRenderer(gl,getConfiguration=()=>null){
  const stars=program(gl,starVert,starFrag);
  const triangle=gl.createBuffer(), catalog=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const lookup=createSoilLookup(),terrainLookup=createTerrainLookup();
  const mapTexture=gl.createTexture(),colorTexture=gl.createTexture(),recipeTexture=gl.createTexture(),patternTexture=gl.createTexture();
  function bind(unit,tex){
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);
  }
  function nearest(){
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  bind(0,mapTexture);nearest();
  gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,MAP_SIZE,MAP_SIZE,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,new Uint8Array(MAP_SIZE*MAP_SIZE));
  for(const [unit,texture] of [[1,colorTexture],[2,recipeTexture]]){
    bind(unit,texture);nearest();
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,MAP_SIZE,MAP_SIZE,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  }
  bind(3,patternTexture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,PATTERN_SIZE,PATTERN_SIZE,0,gl.RGBA,gl.UNSIGNED_BYTE,buildSoilPattern());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
  if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  let uploadedMap=null,blendField=null;
  let count=0;
  fetch(starCatalog).then(response=>{if(!response.ok) throw new Error('Star catalog unavailable');return response.arrayBuffer();}).then(bytes=>{
    gl.bindBuffer(gl.ARRAY_BUFFER,catalog);gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);count=bytes.byteLength/20;
  }).catch(console.error);
  const grass=createGrassRenderer(gl,program);
  let geometry=null,background=null,preview=null,programsAttempted=false,prepared=null,lastMode=null;
  function uploadSoil(region){
    bind(0,mapTexture);
    if(region&&region.map!==uploadedMap){
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,MAP_SIZE,MAP_SIZE,gl.LUMINANCE,gl.UNSIGNED_BYTE,region.map.pixels);
      blendField=buildSoilBlend(region.map);
      bind(1,colorTexture);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,MAP_SIZE,MAP_SIZE,gl.RGBA,gl.UNSIGNED_BYTE,blendField.color);
      bind(2,recipeTexture);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,MAP_SIZE,MAP_SIZE,gl.RGBA,gl.UNSIGNED_BYTE,blendField.recipe);
      uploadedMap=region.map;
    }
  }
  function prepareGeometryFrame(frame){
    const terrain=terrainLookup(frame.lat,frame.lon),region=lookup(frame.lat,frame.lon);
    const sky=skyAt(frame.lat,frame.lon,frame.date),lighting=atmosphereLighting(getConfiguration(),sky.sun);
    uploadSoil(region);
    if(!programsAttempted){
      programsAttempted=true;
      try{
        const sources=makeGeometrySources();
        // Independent programs retain a bounded loading preview if the mesh is unavailable.
        try{background=program(gl,backgroundVert,sources.background);}catch(e){console.warn('Geometry sky unavailable:',e);}
        try{preview=program(gl,backgroundVert,sources.preview);}catch(e){console.warn('Geometry preview unavailable:',e);}
        try{geometry=createTerrainMeshRenderer(gl,program,sources);}catch(e){console.warn('Geometry program unavailable:',e);}
      }catch(e){console.warn('Geometry source unavailable:',e);}
    }
    const mesh=frame.depthBits>0&&geometry?geometry.prepare(terrain):{ready:false,reason:frame.depthBits>0?'program unavailable':'depth unavailable'};
    const ready=Boolean(mesh.ready&&region&&blendField&&background);
    const reason=ready?'ready':mesh.ready?(!background?'program unavailable':'soil unavailable'):mesh.reason;
    const mode=ready?'mesh':preview&&region?'preview':background?'sky':'unavailable';
    const status=Object.freeze({mode,reason});
    const label=mode==='mesh'?'mesh':mode+': '+reason;
    if(label!==lastMode){console.info('Surface geometry:',label,mesh.error??'');lastMode=label;}
    prepared={frame,terrain,region,sky,lighting,blendField,mesh,ready,status};
    grass.prepare(prepared);
    return status;
  }
  function render({projection,transform,lat,lon,date,east,north,height,geometryFrame,geometryEye}){
    // Runtime supplies one common frame and a calibrated eye for every WebGL draw.
    // Direct callers without that contract receive only the bounded loading preview.
    const frame=geometryFrame??{lat,lon,date,east,north,eyes:[],depthBits:0};
    if(prepared?.frame!==frame)prepareGeometryFrame(frame);
    const snapshot=prepared,{sky,lighting}=snapshot;
    const meshReady=Boolean(snapshot.ready&&geometryEye);
    const pass=meshReady?background:(snapshot.status.mode==='preview'?preview:background);
    const m=transform;
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
    gl.depthMask(false);
    if(!pass){
      // Last-resort explicit unavailable display, restricted to this eye's viewport.
      const v=geometryEye?.viewport??{x:0,y:0,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight};
      if(v){
        const enabled=gl.isEnabled(gl.SCISSOR_TEST),box=gl.getParameter(gl.SCISSOR_BOX),color=gl.getParameter(gl.COLOR_CLEAR_VALUE);
        gl.enable(gl.SCISSOR_TEST);gl.scissor(v.x,v.y,v.width,v.height);
        gl.clearColor(.025,.035,.05,1);gl.clear(gl.COLOR_BUFFER_BIT);
        gl.clearColor(...color);gl.scissor(...box);if(!enabled)gl.disable(gl.SCISSOR_TEST);
      }
      gl.depthMask(true);return;
    }
    gl.useProgram(pass.p);
    gl.uniformMatrix3fv(pass.uRotation,false,[m[0],m[1],m[2],m[4],m[5],m[6],m[8],m[9],m[10]]);
    gl.uniform4f(pass.uFrustum,projection[0],projection[5],projection[8],projection[9]);
    gl.uniform3fv(pass.uSun,sky.sun);
    gl.uniform3fv(pass.uApparentSun,sky.apparentSun);
    gl.uniform1f(pass.uVerticalScale,sky.verticalScale);
    gl.uniform3fv(pass.uMoon,sky.moon.apparent);
    gl.uniform3fv(pass.uMoonLight,sky.moon.light);
    gl.uniform3fv(pass.uMoonColor,sky.moon.color);
    gl.uniform1f(pass.uMoonRadius,sky.moon.angularRadius);
    gl.uniform1f(pass.uMoonScale,sky.moon.verticalScale);
    if(pass.uMoonlight!=null)gl.uniform1f(pass.uMoonlight,sky.moon.moonlight*lighting.moon);
    gl.uniform3f(pass.uTwilightStrength,lighting.horizon,lighting.zenith,lighting.illumination);
    if(pass===preview){
    gl.uniform1f(pass.uHeight,Math.max(.01,height));
    const region=snapshot.region;
    bind(0,mapTexture);
    gl.uniform1f(pass.uRegionActive,region?1:0);
    gl.uniform2f(pass.uRegionOffset,region?.dx??0,region?.dy??0);
    gl.uniform2f(pass.uRegionSize,region?.map.sizeX??1,region?.map.sizeY??1);
    gl.uniform1i(pass.uSoilMap,0);
    bind(1,colorTexture);gl.uniform1i(pass.uBlendColor,1);
    bind(2,recipeTexture);gl.uniform1i(pass.uBlendRecipe,2);
    bind(3,patternTexture);gl.uniform1i(pass.uSoilPattern,3);
    if(blendField){
      gl.uniform3fv(pass.uBlendWaveA,blendField.waves[0]);
      gl.uniform3fv(pass.uBlendWaveB,blendField.waves[1]);
    }
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
    gl.enableVertexAttribArray(pass.aPos);gl.vertexAttribPointer(pass.aPos,2,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(pass.aPos);
    if(count && sky.sun[1]<=.005){
    gl.useProgram(stars.p);
    gl.uniformMatrix3fv(stars.uCatalog,false,sky.stars);
    gl.uniformMatrix3fv(stars.uView,false,[m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10]]);
    gl.uniformMatrix4fv(stars.uProjection,false,projection);
    gl.uniform3fv(stars.uMoon,sky.moon.apparent);
    gl.uniform1f(stars.uMoonCosRadius,Math.cos(sky.moon.angularRadius));
    gl.uniform1f(stars.uIntensity,Math.min(1,Math.max(0,-sky.sun[1]/.23)));
    gl.uniform1f(stars.uPixelScale,Math.max(.9,Math.min(1.8,gl.drawingBufferHeight/850)));
    gl.bindBuffer(gl.ARRAY_BUFFER,catalog);
    gl.enableVertexAttribArray(stars.aDirection);gl.vertexAttribPointer(stars.aDirection,3,gl.FLOAT,false,20,0);
    gl.enableVertexAttribArray(stars.aPhotometry);gl.vertexAttribPointer(stars.aPhotometry,2,gl.FLOAT,false,20,12);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
    gl.drawArrays(gl.POINTS,0,count);
    gl.disableVertexAttribArray(stars.aDirection);gl.disableVertexAttribArray(stars.aPhotometry);gl.disable(gl.BLEND);
    }
    if(meshReady){
      bind(0,mapTexture);bind(1,colorTexture);bind(2,recipeTexture);bind(3,patternTexture);gl.activeTexture(gl.TEXTURE0);
      geometry.draw(snapshot,geometryEye);
      grass.draw(snapshot,geometryEye);
    }
    gl.disable(gl.DEPTH_TEST);gl.depthMask(true);
  }
  render.prepareGeometryFrame=prepareGeometryFrame;
  // Runtime supplies verified data after game activation; null releases grass resources.
  render.setVegetationData=data=>{grass.setData(data);prepared=null;};
  render.disposeVegetation=()=>{grass.dispose();prepared=null;};
  return render;
};
