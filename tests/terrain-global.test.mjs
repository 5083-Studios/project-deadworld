import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash,webcrypto} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {buildGlobalIndex} from '../tools/terrain/global-index-builder.mjs';
import {decodeGlobalIndex,decodeGlobalTile,createGlobalSampler,createFieldFrame,requiredTerrainTiles,
  buildGlobalField,globalTerrainView,needsTerrainField} from '../src/world-data/global-terrain.js';
import {intersectTerrain} from '../src/world-data/terrain.js';
import {createGlobalTerrainLookup} from '../src/world-data/global-terrain-lookup.js';
const dir=new URL('../assets/terrain/global-v2/',import.meta.url);
const json=async name=>JSON.parse(await readFile(new URL(name,dir),'utf8'));
const index=await json('index-v1.json'),meta=decodeGlobalIndex(index);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const names=(await readdir(fileURLToPath(dir))).filter(n=>/^batch(?:-\d+)?-manifest\.json$/.test(n));
assert.deepEqual(buildGlobalIndex(await Promise.all(names.map(json))),index);
assert.equal(meta.length,288);
assert.equal(meta.reduce((n,t)=>n+t.byteLength,0),68313088);
assert.ok(index.payloadBytes+Buffer.byteLength(JSON.stringify(index)+'\n')<80000000);
const cache=new Map();
// Actual repository assets, not just synthetic fixtures.
for(const t of meta){
  const bytes=await readFile(new URL(t.file,dir));
  assert.equal(sha(bytes),t.sha256,t.file);
  cache.set(t.id,decodeGlobalTile(t,bytes));
}
const sample=createGlobalSampler(cache);
for(const [lat,lon,lo,hi] of [[45.5017,-73.5673,0,200],[36.08,-112.13,500,2500],
  [27.9,86.8,3000,6500],[-25.25,133,100,900],[-7.5,82.5,-6000,-3000],
  [69.6,18.9,-200,900],[-80,130,1500,4500]]){
  const s=sample(lat,lon);assert.ok(s.baseMetres>lo&&s.baseMetres<hi,JSON.stringify(s));
  assert.deepEqual(s,sample(lat,lon));
  const wrapped=sample(lat,lon+360);
  for(const key of Object.keys(s))assert.ok(Math.abs(s[key]-wrapped[key])<1e-6,key);
}
for(const [lat,lon] of [[15,15],[60,0],[-30,120],[0,180],[75,-180]]){
  const e=1e-8;
  assert.ok(Math.abs(sample(lat-e,lon).heightMetres-sample(lat+e,lon).heightMetres)<.05);
  assert.ok(Math.abs(sample(lat,lon-e).heightMetres-sample(lat,lon+e).heightMetres)<.05);
}
for(const lat of [-90,90])assert.deepEqual(sample(lat,0),sample(lat,179));
for(const [lat,lon] of [[0,179.99],[89.99,45],[-90,180],[46,-73],[15,15]]){
  const frame=createFieldFrame(lat,lon),g=frame.geographic(12000,23000),p=frame.position(...g);
  assert.ok(Math.hypot(p.x-12000,p.y-23000)<1e-6);
  const local=new Map(requiredTerrainTiles(lat,lon).map(id=>[id,cache.get(id)]));
  assert.ok(local.size<=32);
  const field=await buildGlobalField(frame,createGlobalSampler(local),()=>true,()=>Promise.resolve());
  const view=globalTerrainView(field,lat,lon);
  assert.ok(view&&Number.isFinite(view.ground));assert.ok(Math.abs(view.ground-sample(lat,lon).heightMetres)<.011);
  assert.ok(Math.abs(intersectTerrain(view,0,-1,0,1.65)-1.65)<.001);
  assert.equal(globalTerrainView(field,-lat,lon+180),null);
}
const cancelled=await buildGlobalField(createFieldFrame(0,0),sample,()=>false);
assert.equal(cancelled,null);
assert.throws(()=>decodeGlobalIndex({...index,payloadBytes:0}));
assert.throws(()=>decodeGlobalTile(meta[0],new Uint8Array(1)));
const initial=globalThis.crypto;
if(!initial)Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
let requests=0,active=0,peak=0;
const lookup=createGlobalTerrainLookup(async url=>{
  active++;peak=Math.max(peak,active);requests++;
  try{return new Uint8Array(await readFile(url));}finally{active--;}
});
assert.equal(lookup(36.08,-112.13),null);
// A rapid teleport during an unfinished job must never return stale terrain.
assert.equal(lookup(69.6,18.9),null);
let view=null;
for(let i=0;i<2000&&!view;i++){
  await new Promise(resolve=>setTimeout(resolve,5));
  view=lookup(69.6,18.9);
}
assert.ok(view&&Math.abs(view.field.frame.lat-69.6)<.05);
assert.equal(lookup(36.08,-112.13),null);
assert.ok(requests<=8&&peak<=4);
console.log('Global terrain: 288 actual SHA-256 checks, coverage/index, seams, poles, metric fields, rays and teleport streaming passed');
