import assert from 'node:assert/strict';
import { readSurfaceDiagnostic, terrainRenderActive, useConstantSurfaceShader, constantSurfaceVertex, constantSurfaceFragment } from '../src/rendering/surface-diagnostic.js';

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
for (const mode of ['normal','constant','terrain-off']) {
  assert.equal(terrainRenderActive(null,mode),0);
  assert.equal(terrainRenderActive({},mode),mode==='terrain-off'?0:1);
}
assert.equal(useConstantSurfaceShader('?xrPerf=1&surfaceTest=terrain-off'),false);
console.log('Surface diagnostics: 33 assertions passed');
