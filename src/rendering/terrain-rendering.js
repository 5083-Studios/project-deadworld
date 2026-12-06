// Renderer-only conversion: keep the original geographic field and CPU sampler intact.
// Signed centimetres fit exactly in Float32 (the source is a 24-bit offset integer).
export function terrainFloatPixels(field){
  const {size,pixels}=field;
  if(!Number.isInteger(size)||size<2||size>257||!(pixels instanceof Uint8Array)||pixels.length!==size*size*4)
    throw Error('Invalid terrain texture field');
  const values=new Float32Array(size*size);
  for(let i=0,k=0;i<values.length;i++,k+=4)
    values[i]=pixels[k]*65536+pixels[k+1]*256+pixels[k+2]-8388608;
  return values;
}

export function supportsLinearTerrain(gl){
  return !!(gl.getExtension('OES_texture_float')&&gl.getExtension('OES_texture_float_linear'));
}

function replaceOne(source,before,after){
  if(source.split(before).length!==2)throw Error('Invalid terrain optimization shader anchor');
  return source.replace(before,after);
}

// The coarse march is unchanged. At most eight bisections reduce its bracket
// to <= max(1 cm, 0.04% of the coarse hit distance), in ray-distance metres.
// Return the inside endpoint, as before; near/far intersections use the same rule.
export const adaptiveRefinement = `float tolerance=max(.01,t*.0004);
        for(int j=0;j<8;j++){
          if(hi-lo<=tolerance)break;
          float mid=(lo+hi)*.5;
          if(terrainDifference(ray,mid)<=0.)hi=mid;else lo=mid;
        }`;

export function optimizedTerrainFragment(source,linear){
  let result=replaceOne(source,
    'for(int j=0;j<18;j++){float mid=(lo+hi)*.5;if(terrainDifference(ray,mid)<=0.)hi=mid;else lo=mid;}',
    adaptiveRefinement);
  if(!linear)return result;
  result=replaceOne(result,'uniform sampler2D uTerrain;','uniform highp sampler2D uTerrain;');
  return replaceOne(result,`  float terrainTexel(vec2 p){
    vec3 b=floor(texture2D(uTerrain,(p+.5)/uTerrainGrid).rgb*255.+.5);
    return (dot(b,vec3(65536.,256.,1.))-8388608.)*.01;
  }
  float terrainHeight(vec2 p){
    vec2 f=clamp(p/uTerrainSize,0.,1.)*(uTerrainGrid-1.);
    vec2 i=min(floor(f),vec2(uTerrainGrid-2.));
    vec2 t=f-i;
    return mix(mix(terrainTexel(i),terrainTexel(i+vec2(1.,0.)),t.x),
      mix(terrainTexel(i+vec2(0.,1.)),terrainTexel(i+vec2(1.,1.)),t.x),t.y);
  }`,`  float terrainHeight(vec2 p){
    vec2 f=clamp(p/uTerrainSize,0.,1.)*(uTerrainGrid-1.);
    return texture2D(uTerrain,(f+.5)/uTerrainGrid).r*.01;
  }`);
}
