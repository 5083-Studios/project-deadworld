import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReleaseStorage} from '../src/persistence/release-storage.js';

const baseUrl='https://example.test/game/';
const encode=s=>new TextEncoder().encode(s);
const hash=b=>createHash('sha256').update(b).digest('hex');
function manifestOf(data) {
  const files=Object.keys(data).sort().map(path=>{
    const b=encode(data[path]);
    return {path,bytes:b.length,sha256:hash(b)};
  });
  return {schemaVersion:1,releaseId:hash(encode(JSON.stringify(files))),
    sourceCommit:'a'.repeat(40),entryPath:'index.html',files};
}
const entries=new Map();
const cache={
  async match(key){return entries.get(key)?.clone();},
  async put(key,response){entries.set(key,new Response(await response.arrayBuffer()));},
  async delete(key){return entries.delete(key);},
  async keys(){return [...entries.keys()].map(url=>({url}));}
};
const worker={scriptURL:baseUrl+'release-storage-worker.js',
  postMessage(message,ports){if(message.type==='deadworld-release-probe-v3')
    ports[0].postMessage({type:'deadworld-release-ready-v3',baseUrl});}};
const serviceWorker={controller:worker,getRegistration:async()=>({scope:baseUrl,active:worker})};
const storage=createReleaseStorage({baseUrl,cacheStorage:{open:async()=>cache},
  locks:{request:async(_name,_options,fn)=>fn()},serviceWorker});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let calls=[],progress=[];
function responseFor(body,url) {
  const response=new Response(body);
  Object.defineProperty(response,'url',{value:url});
  return response;
}
function fetchFor(data) {
  return async(file,{url})=>{calls.push(file.path);return responseFor(data[file.path],url);};
}
function install(data,fetchFile=fetchFor(data),signal) {
  calls=[];progress=[];
  return storage.install(manifestOf(data),{fetchFile,signal,onProgress:p=>progress.push(p)});
}
function checkTotals(verified,network) {
  assert.equal(progress[0].bytesDone,0);
  assert.equal(progress[0].networkBytesTotal,undefined);
  const last=progress.at(-1);
  assert.equal(last.bytesDone,verified);
  assert.equal(last.bytesTotal,verified);
  assert.equal(last.networkBytesDone,network);
  assert.equal(last.networkBytesTotal,network);
  assert.equal(last.downloadBytesPerSecond,undefined);
  for(let i=1;i<progress.length;i++) {
    assert.ok(progress[i].bytesDone>=progress[i-1].bytesDone);
    assert.ok(progress[i].networkBytesDone>=progress[i-1].networkBytesDone);
    assert.ok(progress[i].networkBytesDone<=progress[i].networkBytesTotal);
    assert.equal(progress[i].networkBytesTotal,network);
    assert.ok(Object.isFrozen(progress[i]));
  }
}
const first={'index.html':'abc','copy.js':'abc','other.js':'defg'};
await install(first);
assert.deepEqual(calls,['copy.js','other.js']);
checkTotals(10,7);
await install(first);
assert.deepEqual(calls,[]);
checkTotals(10,0);
const changed={...first,'other.js':'123456'};
await install(changed);
assert.deepEqual(calls,['other.js']);
checkTotals(12,6);

// Controlled body delivery: rate becomes known during a partial download,
// clears on a stall, and stays absent after transfer/verification completes.
const slow={...changed,'other.js':'abcdefgh'};
await install(slow,async(file,{url})=>{
  calls.push(file.path);
  return responseFor(new ReadableStream({
    async start(controller){
      controller.enqueue(encode('abcd'));
      await wait(1250);
      controller.enqueue(encode('efgh'));
      controller.close();
    }
  }),url);
});
checkTotals(14,8);
const sampled=progress.findIndex(p=>p.downloadBytesPerSecond>0);
assert.ok(sampled>=0,'Expected a measured rate during transfer');
assert.equal(progress[sampled].networkBytesDone,4);
assert.ok(progress.slice(sampled+1).some(p=>p.networkBytesDone===4 &&
  p.downloadBytesPerSecond===undefined),'Expected stalled rate to clear');

// A failed update cannot expose a partial installation or change the fallback.
const bad={...slow,'other.js':'bad!'};
await assert.rejects(install(bad,async(_file,{url})=>responseFor('nope',url)),{code:'integrity'});
assert.equal(await storage.getInstalled(manifestOf(bad).releaseId),null);
assert.equal((await storage.getLastVerified()).releaseId,manifestOf(slow).releaseId);
const abort=new AbortController();
const cancelled={...slow,'other.js':'cancelled'};
await assert.rejects(storage.install(manifestOf(cancelled),{
  fetchFile:fetchFor(cancelled),signal:abort.signal,
  onProgress:p=>{if(p.networkBytesTotal!==undefined)abort.abort();}
}),{code:'cancelled'});
assert.equal(await storage.getInstalled(manifestOf(cancelled).releaseId),null);
console.log('Release storage telemetry tests passed');
