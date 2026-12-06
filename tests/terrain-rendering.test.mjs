import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {terrainFloatPixels,supportsLinearTerrain,optimizedTerrainFragment} from '../src/rendering/terrain-rendering.js';
import {readSurfaceDiagnostic} from '../src/rendering/surface-diagnostic.js';

const field={size:3,pixels:new Uint8Array(36)};
const heights=[-8388608,-1000000,-256,-1,0,1,255,256,8388607];
for(let i=0;i<heights.length;i++){
  const h=heights[i]+8388608,k=i*4;
  field.pixels.set([h>>>16,(h>>>8)&255,h&255,255],k);
}
const originalPixels=field.pixels.slice();
const values=terrainFloatPixels(field);
assert.deepEqual(Array.from(values),heights);
assert.deepEqual(field.pixels,originalPixels);
assert.throws(()=>terrainFloatPixels({...field,size:1}));
assert.throws(()=>terrainFloatPixels({...field,pixels:new Uint8Array(4)}));
assert.equal(terrainFloatPixels({size:257,pixels:new Uint8Array(257*257*4)}).byteLength,257*257*4);
for(const extensions of [[],['OES_texture_float'],['OES_texture_float_linear'],['OES_texture_float','OES_texture_float_linear']]){
  assert.equal(supportsLinearTerrain({getExtension:name=>extensions.includes(name)?{}:null}),extensions.length===2);
}
for(const mode of ['optimized','optimized-packed']){
  assert.equal(readSurfaceDiagnostic('?xrPerf=1&surfaceTest='+mode),mode);
  assert.equal(readSurfaceDiagnostic('?surfaceTest='+mode),'normal');
  assert.equal(readSurfaceDiagnostic('?xrPerf=1&surfaceTest='+mode+'&surfaceTest=constant'),'normal');
}
const source=readFileSync(new URL('../src/rendering/webgl.js',import.meta.url),'utf8').match(/const landFrag = `([\s\S]*?)`;/)[1];
const fast=optimizedTerrainFragment(source,true),fallback=optimizedTerrainFragment(source,false);
for(const shader of [fast,fallback]){
  assert.match(shader,/i<128/);
  assert.match(shader,/j<8/);
  assert.match(shader,/max\(\.01,t\*\.0004\)/);
  assert.match(shader,/if\(hi-lo<=tolerance\)break/);
  assert.match(shader,/if\(terrainHit\)/);
  assert.match(shader,/texture2D\(uSoilPattern/);
  assert.match(shader,/gl_FragColor=vec4\(sky,1\.\);/);
  assert.doesNotMatch(shader,/j<18/);
}
assert.match(fast,/uniform highp sampler2D uTerrain/);
assert.match(fast,/texture2D\(uTerrain,\(f\+\.5\)\/uTerrainGrid\)\.r\*\.01/);
assert.doesNotMatch(fast,/terrainTexel\(/);
assert.match(fallback,/terrainTexel\(/);
assert.throws(()=>optimizedTerrainFragment(source.replace('j<18','j<17'),true));
assert.throws(()=>optimizedTerrainFragment(source.replace('vec2 t=f-i;','vec2 t=f;'),true));

// Mirror the bracket-only algorithm over every reachable coarse interval.
// This validates the geometric bound, not driver texture-filter precision.
let previous=0,t=0,checked=0;
for(let i=0;i<128;i++){
  t+=Math.min(180,Math.max(.12,t*.10));
  if(t>24000)break;
  const tolerance=Math.max(.01,t*.0004);
  for(const fraction of [.001,.15,.5,.85,.999]){
    const hit=previous+(t-previous)*fraction;
    let lo=previous,hi=t;
    for(let j=0;j<8;j++){
      if(hi-lo<=tolerance)break;
      const mid=(lo+hi)*.5;
      if(mid>=hit)hi=mid;else lo=mid;
    }
    assert.ok(hi>=hit&&lo<=hit&&hi-lo<=tolerance+1e-9);
    checked++;
  }
  previous=t;
}
console.log('Terrain optimization assertions passed; '+checked+' refinement brackets checked');
