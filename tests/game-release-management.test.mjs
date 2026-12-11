import assert from 'node:assert/strict';
import { createGameReleaseManagement, gameReleaseBase } from '../src/runtime/game-release-management.js';

const base='https://example.test/project/';
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64);
const stable=base+'release-content/'+a+'/';
const latest=base+'releases/latest/index.html';
const pinned=base+'releases/'+a+'/index.html?dw-pin=fixture';
assert.equal(gameReleaseBase(stable,latest),base);
assert.equal(gameReleaseBase(stable,base+'releases/'+a+'/index.html'),base);
assert.equal(gameReleaseBase(stable,base+'releases/'+b+'/index.html'),null);
assert.equal(gameReleaseBase(pinned,pinned),null);
assert.equal(gameReleaseBase(pinned.split('?')[0],pinned.split('?')[0]),null);
assert.equal(gameReleaseBase(base,base),null);
assert.equal(gameReleaseBase(stable,'https://other.test/project/releases/latest/index.html'),null);
let created=0,allow=true,records=[
  {releaseId:a,historical:true,latest:true,installed:true,bytesTotal:10},
  {releaseId:b,historical:true,latest:false,installed:true,bytesTotal:15},
  {releaseId:c,historical:false,latest:false,installed:true,bytesTotal:20}
],calls=[],readError=null,writeError=null,writeGate=null;
const createStorage=options=>{
  assert.deepEqual(options,{baseUrl:base});created++;
  return {
    async listRetainedReleases(){if(readError)throw readError;return records;},
    async removeHistorical(id){
      calls.push(id);
      if(writeGate)await writeGate;
      if(writeError)throw writeError;
      records=records.map(r=>r.releaseId===id?{...r,historical:false}:r);
      return {releaseId:id,status:id===a?'retained':'eligible'};
    }
  };
};
assert.equal(createGameReleaseManagement({documentBaseUrl:base,locationUrl:base,createStorage}),null);
const management=createGameReleaseManagement({documentBaseUrl:stable,locationUrl:latest,createStorage,canManage:()=>allow});
assert.equal(created,0);
const listed=await management.listRetainedReleases();
assert.deepEqual(listed.map(r=>r.releaseId),[a,b]);
assert.equal(listed[0].latest,true);
assert.ok(Object.isFrozen(listed)&&listed.every(Object.isFrozen));
assert.equal(created,1);
assert.deepEqual(await management.removeHistorical('invalid'),{ok:false,reason:'invalid-manifest'});
assert.deepEqual(calls,[]);
readError=Object.assign(Error(),{code:'quota'});
await assert.rejects(management.listRetainedReleases(),e=>e.code==='quota');
readError=null;
writeError=Object.assign(Error(),{code:'routing'});
assert.deepEqual(await management.removeHistorical(b),{ok:false,reason:'routing'});
assert.equal((await management.listRetainedReleases()).length,2);
writeError=null;
let resume;
writeGate=new Promise(resolve=>resume=resolve);
const removal=management.removeHistorical(a);
assert.deepEqual(await management.removeHistorical(b),{ok:false,reason:'routing'});
resume();
assert.deepEqual(await removal,{ok:true,releaseId:a,status:'retained'});
assert.deepEqual(await management.removeHistorical(b),{ok:true,releaseId:b,status:'eligible'});
assert.deepEqual(await management.listRetainedReleases(),[]);
assert.equal(records.find(r=>r.releaseId===a).latest,true);
assert.equal(records.find(r=>r.releaseId===c).historical,false);
allow=false;
await assert.rejects(management.listRetainedReleases(),e=>e.code==='routing');
assert.deepEqual(await management.removeHistorical(c),{ok:false,reason:'routing'});
const incompatible=createGameReleaseManagement({documentBaseUrl:stable,locationUrl:latest,createStorage:()=>({})});
await assert.rejects(incompatible.listRetainedReleases(),e=>e.code==='incompatible');
assert.deepEqual(await incompatible.removeHistorical(a),{ok:false,reason:'incompatible'});
// A presence query must not trigger the expensive detailed verification.
let present=true,presenceCalls=0;
const fast=createGameReleaseManagement({documentBaseUrl:stable,locationUrl:latest,createStorage:()=>({
  async hasHistoricalRetention(){presenceCalls++;return present;},
  async listRetainedReleases(){throw Error('Detailed read must not run');},
  async removeHistorical(){throw Error('Read must not mutate');}
})});
assert.equal(await fast.hasHistoricalRetention(),true);
present=false;
assert.equal(await fast.hasHistoricalRetention(),false);
present=null;
await assert.rejects(fast.hasHistoricalRetention(),e=>e.code==='integrity');
assert.equal(presenceCalls,3);
const fallback=createGameReleaseManagement({documentBaseUrl:stable,locationUrl:latest,createStorage:()=>({
  async listRetainedReleases(){return [{historical:true}];},
  async removeHistorical(){throw Error('Read must not mutate');}
})});
assert.equal(await fallback.hasHistoricalRetention(),true);
await assert.rejects(incompatible.hasHistoricalRetention(),e=>e.code==='incompatible');
console.log('Game release management fixtures passed');
