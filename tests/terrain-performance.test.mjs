import assert from 'node:assert/strict';
import {readTerrainPerformanceOptions} from '../src/rendering/terrain-performance.js';

const cases=[
  ['',false,true],
  ['?terrain=off',false,true],
  ['?xrPerf=1',true,true],
  ['?xrPerf=1&terrain=off',true,false],
  ['?xrPerf=1&terrain=on',true,true],
  ['?xrPerf=1&terrain=OFF',true,true],
  ['?xrPerf=1&terrain=off&terrain=off',true,true],
  ['?xrPerf=1&xrPerf=1&terrain=off',false,true],
  ['?xrPerf=0&terrain=off',false,true],
  ['?xrPerf=1&xrScale=0.8&debug=1&terrain=off',true,false],
];
for(const [search,diagnostic,raymarch] of cases)
  assert.deepEqual(readTerrainPerformanceOptions(new URLSearchParams(search)),{diagnostic,raymarch},search);
console.log('Terrain performance: '+cases.length+' option cases passed');
