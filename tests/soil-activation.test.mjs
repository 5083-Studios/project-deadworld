import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const originalFetch=globalThis.fetch;
const originalError=console.error;
const originalDocument=globalThis.document;
try{
  globalThis.document={};
  let requests=0,release;
  const gate=new Promise(resolve=>{release=resolve;});
  const bytes=new Uint8Array(3600*1800).fill(7);
  const manifest={format:1,width:3600,height:1800,rawBytes:bytes.length,packedBytes:bytes.length,
    rawSha256:createHash('sha256').update(bytes).digest('hex')};
  globalThis.fetch=async url=>{
    requests++;
    await gate;
    return String(url).endsWith('.json')?{ok:true,json:async()=>manifest}:{ok:true,arrayBuffer:async()=>bytes.buffer};
  };
  const {createSoilLookup,materialAt}=await import('../src/world-data/soil-lookup.js');
  const {loadGlobalSoilAtlas}=await import('../src/world-data/soil-global.js');
  assert.equal(requests,0,'menu imports must not load the atlas');
  assert.equal(createSoilLookup([],[],null)(0,0),null);
  assert.equal(requests,0,'explicit fixtures must not activate the atlas');
  const first=createSoilLookup([],[]),second=createSoilLookup([],[]);
  assert.equal(requests,2,'activation shares one pair of requests');
  assert.equal(first(0,0),null,'pending data is not global coverage');
  assert.equal(second(0,0),null);
  const pending=loadGlobalSoilAtlas();
  assert.equal(pending,loadGlobalSoilAtlas());
  release();
  await pending;
  assert.equal(materialAt(first(0,0),0,0),7);
  assert.equal(materialAt(second(0,0),0,0),7);
  assert.equal(requests,2);
  // Separate module instance to test failure independently of the successful cache.
  const failed=await import('../src/world-data/soil-global.js?failure');
  let errors=0;
  console.error=()=>{errors++;};
  globalThis.fetch=async()=>({ok:false});
  assert.equal(await failed.loadGlobalSoilAtlas(),null);
  assert.equal(await failed.loadGlobalSoilAtlas(),null);
  assert.equal(errors,1,'missing data is reported once');
  console.log('Deferred soil atlas activation passed.');
}finally{
  globalThis.fetch=originalFetch;
  console.error=originalError;
  if(originalDocument===undefined)delete globalThis.document;
  else globalThis.document=originalDocument;
}
