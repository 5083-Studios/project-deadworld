import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readSurfaceDiagnostic, terrainRenderActive, terrainFreeFragment, useConstantSurfaceShader, constantSurfaceVertex, constantSurfaceFragment } from '../src/rendering/surface-diagnostic.js';

const cases = [
  [undefined,false], ['',false], ['?xrPerf=1',false],
  ['?surfaceTest=constant',false], ['?xrPerf=0&surfaceTest=constant',false],
  ['?xrPerf=1&surfaceTest=constant',true],
  ['?debug=1&surfaceTest=constant&xrPerf=1',true],
  ['?xrPerf=1&surfaceTest=Constant',false],
  ['?xrPerf=1&surfaceTest=unknown',false],
  ['?xrPerf=1&xrPerf=1&surfaceTest=constant',false],
  ['?xrPerf=1&surfaceTest=constant&surfaceTest=constant',false],
  ['?xrPerf=1&surfaceTest=constant&surfaceTest=off',false],
];
for (const [query,expected] of cases) assert.equal(useConstantSurfaceShader(query),expected,String(query));
assert.match(constantSurfaceVertex,/gl_Position\s*=\s*vec4\(aPos,0\.,1\.\)/);
assert.match(constantSurfaceFragment,/gl_FragColor\s*=\s*vec4\(\.2,\.4,\.6,1\.\)/);
assert.doesNotMatch(constantSurfaceFragment,/texture|sampler|uniform|varying|\bfor\b/);
const diagnosticCases = [
  [undefined,'normal'], ['?xrPerf=1','normal'],
  ['?xrPerf=1&surfaceTest=constant','constant'],
  ['?xrPerf=1&surfaceTest=terrain-off','terrain-off'],
  ['?debug=1&surfaceTest=terrain-off&xrPerf=1','terrain-off'],
  ['?surfaceTest=terrain-off','normal'],
  ['?xrPerf=0&surfaceTest=terrain-off','normal'],
  ['?xrPerf=1&xrPerf=1&surfaceTest=terrain-off','normal'],
  ['?xrPerf=1&surfaceTest=terrain-off&surfaceTest=constant','normal'],
  ['?xrPerf=1&surfaceTest=terrain-off&surfaceTest=terrain-off','normal'],
  ['?xrPerf=1&surfaceTest=unknown','normal'],
];
for (const [query,expected] of diagnosticCases) assert.equal(readSurfaceDiagnostic(query),expected,String(query));
for (const mode of ['normal','constant','terrain-off','terrain-free']) {
  assert.equal(terrainRenderActive(null,mode),0);
  assert.equal(terrainRenderActive({},mode),mode==='terrain-off'||mode==='terrain-free'?0:1);
}
assert.equal(useConstantSurfaceShader('?xrPerf=1&surfaceTest=terrain-off'),false);
for (const [query,expected] of [
  ['?xrPerf=1&surfaceTest=terrain-free','terrain-free'],
  ['?surfaceTest=terrain-free','normal'],
  ['?xrPerf=0&surfaceTest=terrain-free','normal'],
  ['?xrPerf=1&xrPerf=1&surfaceTest=terrain-free','normal'],
  ['?xrPerf=1&surfaceTest=terrain-free&surfaceTest=terrain-off','normal'],
  ['?xrPerf=1&surfaceTest=terrain-free&surfaceTest=terrain-free','normal'],
]) assert.equal(readSurfaceDiagnostic(query),expected,String(query));
const webgl=readFileSync(new URL('../src/rendering/webgl.js',import.meta.url),'utf8');
const original=webgl.match(/const landFrag = `([\s\S]*?)`;/)[1];
const stripped=terrainFreeFragment(original);
assert.match(original,/terrainDistance\(ray\)/);
assert.doesNotMatch(stripped,/\buTerrain\w*|\bterrain(?:Hit|Delta|Contains|Texel|Height|Difference|Distance)\b|SURFACE_TERRAIN_/);
assert.match(stripped,/if\(b<0\.&&disc>=0\.\)distance=h\/\(-b\+sqrt\(disc\)\);/);
assert.match(stripped,/texture2D\(uSoilPattern/);
assert.match(stripped,/gl_FragColor=vec4\(sky,1\.\);/);
assert.equal(stripped,original.split('/* SURFACE_TERRAIN_BEGIN */').map((part,i)=>i?part.split('/* SURFACE_TERRAIN_END */')[1]:part).join(''));
assert.throws(()=>terrainFreeFragment(original.replace('/* SURFACE_TERRAIN_BEGIN */','')), /markers are invalid/);
assert.throws(()=>terrainFreeFragment(original+'\nuniform float uTerrainExtra;'), /markers are invalid/);
console.log('Surface diagnostics: 49 assertions passed');
