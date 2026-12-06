import assert from 'node:assert/strict';
import { useConstantSurfaceShader, constantSurfaceVertex, constantSurfaceFragment } from '../src/rendering/surface-diagnostic.js';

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
console.log('Surface constant baseline: 15 assertions passed');
