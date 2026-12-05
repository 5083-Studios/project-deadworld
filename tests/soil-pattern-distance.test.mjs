import {buildPatternMips,soilShade} from '../src/rendering/soil-pattern.js';
import assert from 'node:assert/strict';
const mips=buildPatternMips(),weights=[.3,.5,.3,.2];
function range(footprint){
  const samples=Array.from({length:256},(_,i)=>soilShade(mips,i*.71,i*.39,footprint,weights));
  assert(samples.every(x=>x>=.35&&x<=1.65));
  return Math.max(...samples)-Math.min(...samples);
}
assert(range(256)>.02,'medium and broad detail survive fine mip collapse');
assert(range(1024)>.02,'broad detail survives larger footprint');
assert(range(32768)<1e-10,'all scales eventually filter to constant');
