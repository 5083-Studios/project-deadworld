import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createEcosystemAtlas} from '../src/world-data/ecosystems.js';
import {decodeEcosystemPackage,openEcosystemPackage} from '../src/world-data/ecosystem-package.js';

const meta={id:1,name:'A',biomeId:1,biome:'Forest',realm:'Test'};
const make=(coords,id=1)=>{
  const bytes=[69,67,79,49,1];
  function u(x){while(x>=128){bytes.push((x&127)|128);x=Math.floor(x/128)}bytes.push(x)}
  for(const n of [id,1,1,coords.length])u(n);
  let x=0,y=0;
  for(const [a,b] of coords){
    for(const d of [a-x,b-y])u(d<0?-2*d-1:2*d);
    x=a;y=b;
  }
  return Uint8Array.from(bytes);
};
const rect=[[0,0],[100000,0],[100000,100000],[0,100000],[0,0]];
const v=make(rect);
const decoded=decodeEcosystemPackage(v,[meta]);
assert.deepEqual(decoded.counts,{regions:1,parts:1,rings:1,vertices:5});
assert.equal(createEcosystemAtlas(decoded.data).lookup(.5,.5).region.id,1);
assert.equal(createEcosystemAtlas(decoded.data).lookup(5,5).status,'unmapped');
for(const invalid of [v.slice(0,-1),Uint8Array.from([...v,0]),Uint8Array.from([0,...v.slice(1)]),
  make(rect.slice(0,-1)),make([[0,0],[1,0],[1,0],[0,0]]),
  make([[17000000,0],[-17000000,0],[-17000000,100000],[17000000,0]]),
  Uint8Array.from([69,67,79,49,129,0,...v.slice(5)]),make(rect,2)]){
  assert.throws(()=>decodeEcosystemPackage(invalid,[meta]));
}
assert.throws(()=>decodeEcosystemPackage(v,[meta,meta]));
const polar=make([[-18000000,-8990000],[0,-8990000],[18000000,-8990000],[0,-9000000],[-18000000,-8990000]]);
assert.equal(createEcosystemAtlas(decodeEcosystemPackage(polar,[meta]).data).lookup(-89.95,0).region.id,1);

const dictionary=new TextEncoder().encode(JSON.stringify([meta]));
const sha=async bytes=>Array.from(new Uint8Array(await webcrypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const manifest={format:'ECO1',status:'validated',coverage_valid:true,coordinate_scale:100000,
  geometry_bytes:v.length,dictionary_bytes:dictionary.length,geometry_sha256:await sha(v),dictionary_sha256:await sha(dictionary),
  ids_retained:1,parts:1,rings:1,vertices:5};
assert.equal((await openEcosystemPackage(manifest,v,dictionary,webcrypto.subtle)).lookup(.5,.5).region.id,1);
await assert.rejects(openEcosystemPackage({...manifest,status:'experimental'},v,dictionary,webcrypto.subtle));
await assert.rejects(openEcosystemPackage({...manifest,geometry_sha256:'0'.repeat(64)},v,dictionary,webcrypto.subtle));
await assert.rejects(openEcosystemPackage({...manifest,vertices:6},v,dictionary,webcrypto.subtle));
const independent={...manifest,validation:'independent-polygons-v1',coverage_valid:false,
  sample_total:20000,sample_equal:19900};
assert.equal((await openEcosystemPackage(independent,v,dictionary,webcrypto.subtle)).lookup(.5,.5).region.id,1);
await assert.rejects(openEcosystemPackage({...independent,sample_equal:19899},v,dictionary,webcrypto.subtle));
await assert.rejects(openEcosystemPackage({...independent,validation:'unknown'},v,dictionary,webcrypto.subtle));
await assert.rejects(openEcosystemPackage({...independent,status:'experimental'},v,dictionary,webcrypto.subtle));
console.log('ECO1 package checks passed');

if(process.argv[2]){
  const {readFile}=await import('node:fs/promises');
  const {join}=await import('node:path');
  const dir=process.argv[2];
  const manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
  const geometry=await readFile(join(dir,'ecosystems.bin'));
  const dictionary=await readFile(join(dir,'catalog.json'));
  const atlas=await openEcosystemPackage(manifest,geometry,dictionary,webcrypto.subtle);
  assert.equal(atlas.regionCount,847);
  assert.equal(atlas.regionById(0).id,0);
  for(const lat of [-89.95,-60,-20,0,20,60,89.95]){
    assert.deepEqual(atlas.lookup(lat,-180),atlas.lookup(lat,180));
  }
  assert.equal(atlas.lookup(90,0).status,'unresolved-pole');
  assert.equal(atlas.lookup(-90,0).status,'unresolved-pole');
  console.log('Global atlas loaded; manifest and binary checks passed. Source-relative geographic acceptance is separate.');
  const {loadLocalEcosystemAtlas}=await import('../src/world-data/ecosystem-local.js');
  const root=new URL('https://local.test/assets/ecosystems/');
  const files=new Map([
    ['manifest.json',new TextEncoder().encode(JSON.stringify(manifest))],
    ['ecosystems.bin',geometry],['catalog.json',dictionary]
  ]);
  let calls=0, mode='valid';
  const fetcher=async url=>{
    calls++;
    const file=url.pathname.split('/').at(-1);
    let bytes=files.get(file);
    if(mode==='missing'||!bytes)return new Response(null,{status:404});
    if(mode==='oversized'&&file==='catalog.json')bytes=new Uint8Array(bytes.length+1);
    if(mode==='truncated'&&file==='ecosystems.bin')bytes=bytes.subarray(0,-1);
    return new Response(bytes);
  };
  assert.equal(calls,0);
  const local=await loadLocalEcosystemAtlas({root,fetcher,subtle:webcrypto.subtle});
  assert.equal(calls,3);
  assert.equal(local.regionCount,847);
  assert.deepEqual(local.lookup(45.5017,-73.5673),atlas.lookup(45.5017,-73.5673));
  for(const bad of ['missing','oversized','truncated']){
    mode=bad;
    await assert.rejects(loadLocalEcosystemAtlas({root,fetcher,subtle:webcrypto.subtle}));
  }
  console.log('Explicit local atlas loader checks passed');

}
