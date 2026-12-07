import { skyAt } from '../simulation/sky.js';
import { atmosphereLighting } from '../simulation/atmosphere-options.js';
import { starCatalog } from './assets.js';
import { buildSoilBlend } from './soil-blend.js';
import { createSoilLookup, MAP_SIZE } from '../world-data/soil-lookup.js';
import { buildSoilPattern, PATTERN_SIZE } from './soil-pattern.js';
import { createTerrainLookup } from '../world-data/terrain-lookup.js';
import { FIELD_SIZE } from '../world-data/terrain.js';
import {createTerrainMeshRenderer,makeGeometrySources} from './terrain-mesh-renderer.js';

const landVert = `
  attribute vec2 aPos;
  uniform mat3 uRotation;
  uniform vec4 uFrustum;
  varying highp vec3 vRay;
  void main(){
    gl_Position = vec4(aPos, 0., 1.);
    vRay = uRotation * vec3((aPos + uFrustum.zw) / uFrustum.xy, -1.);
  }`;
const landFrag = `
  precision highp float;
  varying vec3 vRay;
  uniform vec3 uSun;
  uniform vec3 uApparentSun;
  uniform float uVerticalScale;
  uniform vec3 uMoon, uMoonLight, uMoonColor;
  uniform float uMoonRadius, uMoonScale, uMoonlight;
  uniform vec3 uTwilightStrength;
  uniform float uHeight;
  uniform vec2 uRegionOffset, uRegionSize;
  uniform float uRegionActive;
  uniform sampler2D uSoilMap, uBlendColor, uBlendRecipe, uSoilPattern;
  uniform vec3 uBlendWaveA, uBlendWaveB;
  const float R = 6371000.;
  uniform sampler2D uTerrain;
  uniform vec2 uTerrainOffset,uTerrainSize;
  uniform mat2 uTerrainAxes;
  vec2 terrainDelta(vec3 ray){return uTerrainAxes*vec2(ray.x,-ray.z);}
  uniform float uTerrainActive,uTerrainGround,uTerrainMaximum,uTerrainGrid;
  bool terrainContains(vec2 p){return all(greaterThanEqual(p,vec2(0.)))&&all(lessThanEqual(p,uTerrainSize));}
  float terrainTexel(vec2 p){
    vec3 b=floor(texture2D(uTerrain,(p+.5)/uTerrainGrid).rgb*255.+.5);
    return (dot(b,vec3(65536.,256.,1.))-8388608.)*.01;
  }
  float terrainHeight(vec2 p){
    vec2 f=clamp(p/uTerrainSize,0.,1.)*(uTerrainGrid-1.);
    vec2 i=min(floor(f),vec2(uTerrainGrid-2.));
    vec2 t=f-i;
    return mix(mix(terrainTexel(i),terrainTexel(i+vec2(1.,0.)),t.x),
      mix(terrainTexel(i+vec2(0.,1.)),terrainTexel(i+vec2(1.,1.)),t.x),t.y);
  }
  float terrainDifference(vec3 ray,float t){
    return uHeight+ray.y*t+dot(ray.xz,ray.xz)*t*t/(2.*R)
      -(terrainHeight(uTerrainOffset+terrainDelta(ray)*t)-uTerrainGround);
  }
  float terrainDistance(vec3 ray){
    float t=0.,previous=0.;
    for(int i=0;i<128;i++){
      t+=min(180.,max(.12,t*.10));
      if(t>24000.||!terrainContains(uTerrainOffset+terrainDelta(ray)*t))return -1.;
      if(ray.y>=0.&&uHeight+ray.y*t>uTerrainMaximum-uTerrainGround)return -1.;
      if(terrainDifference(ray,t)<=0.){
        float lo=previous,hi=t;
        for(int j=0;j<18;j++){float mid=(lo+hi)*.5;if(terrainDifference(ray,mid)<=0.)hi=mid;else lo=mid;}
        return hi;
      }
      previous=t;
    }
    return -1.;
  }
  void main(){
    vec3 ray = normalize(vRay);
    float elevation=uSun.y;
    float day=smoothstep(-.13,.16,elevation);
    float twilight=(.03*smoothstep(-.309,-.105,elevation)+.97*smoothstep(-.105,-.012,elevation))*(1.-smoothstep(.01,.30,elevation));
    float glow=max(0.,dot(ray,uSun));
    float facing=pow(glow,4.);
    vec3 zenith=mix(vec3(.008,.014,.036),vec3(.105,.346,.60),day);
    zenith+=vec3(.085,.039,.075)*twilight*uTwilightStrength.y;
    vec3 horizon=mix(vec3(.042,.057,.086),vec3(.736,.821,.849),day);
    horizon=mix(horizon,vec3(.93,.571,.355),clamp(twilight*(.38+.56*facing)*uTwilightStrength.x,0.,1.));
    float air=exp(-max(0.,ray.y)*3.5);
    vec3 sky=mix(zenith,horizon,air);
    float b=(R+uHeight)*ray.y;
    float h=uHeight*(2.*R+uHeight);
    float disc=b*b-h;
    float distance=-1.;
    if(b<0.&&disc>=0.)distance=h/(-b+sqrt(disc));
    bool terrainHit=false;
    if(uTerrainActive>.5){
      float td=terrainDistance(ray);
      if(td>=0.){distance=td;terrainHit=true;}
      else if(distance>=0.&&terrainContains(uTerrainOffset+terrainDelta(ray)*distance))distance=-1.;
    }
    if(distance>=0.){
      // Select the material at the ground intersection, not at the camera.
      vec2 pos=vec2(ray.x,-ray.z)*distance+uRegionOffset;
      vec2 uv=pos/uRegionSize+.5;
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
      if(terrainHit){
        vec2 p=uTerrainOffset+terrainDelta(ray)*distance;
        vec2 d=uTerrainSize/(uTerrainGrid-1.);
        float gx=(terrainHeight(p+vec2(d.x,0.))-terrainHeight(p-vec2(d.x,0.)))/(2.*d.x);
        float gy=(terrainHeight(p+vec2(0.,d.y))-terrainHeight(p-vec2(0.,d.y)))/(2.*d.y);
        vec2 localGradient=vec2(dot(uTerrainAxes[0],vec2(gx,gy)),dot(uTerrainAxes[1],vec2(gx,gy)));
        vec3 normal=normalize(vec3(-localGradient.x,1.,localGradient.y));
        dirt*=clamp(1.+.55*sunlit*(max(0.,dot(normal,uSun))-max(0.,uSun.y)),.45,1.55);
      }
      vec3 soil=dirt*light;
      float haze=(1.-exp(-distance*.00017))*.81;
      gl_FragColor=vec4(mix(soil,horizon,haze),1.);
    }else{
      sky+=vec3(.28,.19,.085)*pow(glow,24.)*smoothstep(-.13,.03,elevation);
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
      gl_FragColor=vec4(sky,1.);
    }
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
  const land=program(gl,landVert,landFrag),stars=program(gl,starVert,starFrag);
  const triangle=gl.createBuffer(), catalog=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const lookup=createSoilLookup(),terrainLookup=createTerrainLookup();
  const terrainTexture=gl.createTexture();let uploadedTerrain=null;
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
  bind(4,terrainTexture);nearest();
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,0,0,255]));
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
  let geometry=null,background=null,preview=null,programsAttempted=false,prepared=null,lastMode=null;
  function uploadTerrain(terrain){
    bind(4,terrainTexture);
    if(terrain&&terrain.field!==uploadedTerrain){
      const f=terrain.field;
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,f.size,f.size,0,gl.RGBA,gl.UNSIGNED_BYTE,f.pixels);
      uploadedTerrain=f;
    }
  }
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
        const sources=makeGeometrySources(landFrag);
        // Independent programs: a mesh shader failure cannot re-enable the ray marcher.
        try{background=program(gl,landVert,sources.background);}catch(e){console.warn('Geometry sky unavailable:',e);}
        try{preview=program(gl,landVert,sources.preview);}catch(e){console.warn('Geometry preview unavailable:',e);}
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
    return status;
  }
  function render({projection,transform,lat,lon,date,east,north,height,geometryFrame,geometryEye}){
    if(geometryFrame&&prepared?.frame!==geometryFrame)prepareGeometryFrame(geometryFrame);
    const snapshot=geometryFrame?prepared:null;
    const sky=snapshot?snapshot.sky:skyAt(lat,lon,date);
    const lighting=snapshot?snapshot.lighting:atmosphereLighting(getConfiguration(),sky.sun);
    const meshReady=Boolean(snapshot?.ready&&geometryEye);
    // Candidate mode NEVER selects the old terrain ray marcher, even with no depth.
    const pass=snapshot?(meshReady?background:(snapshot.status.mode==='preview'?preview:background)):land;
    const m=transform;
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
    if(geometryFrame)gl.depthMask(false);
    if(!pass){
      // Last-resort explicit unavailable display, restricted to this eye's viewport.
      const v=geometryEye?.viewport;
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
    if(!snapshot||pass===preview){
    gl.uniform1f(pass.uHeight,Math.max(.01,height));
    if(!snapshot){
    const terrain=snapshot?snapshot.terrain:terrainLookup(lat,lon);
    if(!snapshot)uploadTerrain(terrain);
    bind(4,terrainTexture);gl.uniform1i(land.uTerrain,4);
    gl.uniform1f(land.uTerrainActive,terrain?1:0);
    gl.uniformMatrix2fv(land.uTerrainAxes,false,terrain?.axes??[1,0,0,1]);
    gl.uniform2f(land.uTerrainOffset,terrain?.x??0,terrain?.y??0);
    gl.uniform2f(land.uTerrainSize,terrain?.field.pack.width??1,terrain?.field.pack.height??1);
    gl.uniform1f(land.uTerrainGround,terrain?.ground??0);
    gl.uniform1f(land.uTerrainMaximum,terrain?.field.maxHeight??0);
    gl.uniform1f(land.uTerrainGrid,terrain?.field.size??FIELD_SIZE);
    }
    const region=snapshot?snapshot.region:lookup(lat,lon);
    if(!snapshot)uploadSoil(region);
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
    }
    if(geometryFrame){gl.disable(gl.DEPTH_TEST);gl.depthMask(true);}
  }
  render.prepareGeometryFrame=prepareGeometryFrame;
  return render;
};
