import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readSurfaceDiagnostic, terrainRenderActive, terrainFreeFragment, surfaceDiagnosticFragment, useConstantSurfaceShader, constantSurfaceVertex, constantSurfaceFragment } from '../src/rendering/surface-diagnostic.js';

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
const variants=['march64','nearest-height','gradient-off','refine6'];
for(const mode of variants){
  assert.equal(readSurfaceDiagnostic('?xrPerf=1&surfaceTest='+mode),mode);
  assert.equal(readSurfaceDiagnostic('?surfaceTest='+mode),'normal');
  assert.equal(readSurfaceDiagnostic('?xrPerf=1&surfaceTest='+mode+'&surfaceTest=terrain-free'),'normal');
  assert.equal(terrainRenderActive({},mode),1);
  assert.equal(terrainRenderActive(null,mode),0);
  const shader=surfaceDiagnosticFragment(original,mode);
  assert.match(shader,/terrainDistance\(ray\)/);
  assert.match(shader,/texture2D\(uSoilPattern/);
  assert.match(shader,/gl_FragColor=vec4\(sky,1\.\);/);
}
for(const mode of ['normal','constant','terrain-off']) assert.equal(surfaceDiagnosticFragment(original,mode),original);
assert.equal(surfaceDiagnosticFragment(original,'terrain-free'),stripped);
const march=surfaceDiagnosticFragment(original,'march64');
assert.equal(march,original.replace('i<128','i<64'));
const refine=surfaceDiagnosticFragment(original,'refine6');
assert.equal(refine,original.replace('j<18','j<6'));
const nearest=surfaceDiagnosticFragment(original,'nearest-height');
assert.match(nearest,/return terrainTexel\(floor\(f\+\.5\)\);/);
assert.equal(nearest.slice(0,nearest.indexOf('float terrainHeight')),original.slice(0,original.indexOf('float terrainHeight')));
assert.equal(nearest.slice(nearest.indexOf('float terrainDifference')),original.slice(original.indexOf('float terrainDifference')));
const gradient=surfaceDiagnosticFragment(original,'gradient-off');
assert.doesNotMatch(gradient,/if\(terrainHit\)/);
assert.equal(gradient,original.replace(/\/\* SURFACE_TERRAIN_BEGIN \*\/\s*if\(terrainHit\)\{[\s\S]*?\/\* SURFACE_TERRAIN_END \*\//,''));
assert.throws(()=>surfaceDiagnosticFragment(original.replace('i<128','i<127'),'march64'),/anchor is invalid/);
assert.throws(()=>surfaceDiagnosticFragment(original.replace('j<18','j<17'),'refine6'),/anchor is invalid/);
assert.throws(()=>surfaceDiagnosticFragment(original.replace('vec2 t=f-i;','vec2 t=f;'),'nearest-height'),/anchor is invalid/);
assert.throws(()=>surfaceDiagnosticFragment(original.replace('if(terrainHit)','if(false)'),'gradient-off'),/marker is invalid/);
console.log('Surface diagnostics: 96 assertions passed');
