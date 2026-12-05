import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {loadTerrainPacks} from '../src/world-data/terrain-lookup.js';
const originalFetch=globalThis.fetch, originalError=console.error;
let broken=false;const failures=[];
globalThis.fetch=async(url,options)=>{
  assert.equal(options.cache,'no-store');
  assert.ok(url.pathname.endsWith('manifest-v2.json')||url.pathname.endsWith('-v2.bin'));
  if(broken&&url.pathname.endsWith('grand-canyon-v2.bin'))return new Response(new Uint8Array(147));
  const bytes=await readFile(fileURLToPath(url));
  return new Response(bytes);
};
console.error=(...args)=>failures.push(args);
try{
  const all=await loadTerrainPacks();
  assert.equal(all.length,10);
  assert.ok(all.find(p=>p.id==='grand-canyon').sample(36.08,-112.13).steepnessDeg>20);
  broken=true;
  const partial=await loadTerrainPacks();
  assert.equal(partial.length,9);
  assert.ok(!partial.some(p=>p.id==='grand-canyon'));
  assert.ok(failures.some(args=>String(args[0]).includes('grand-canyon')));
  console.log('Terrain loader: all ten verified; stale V1 pack isolated');
}finally{globalThis.fetch=originalFetch;console.error=originalError;}
