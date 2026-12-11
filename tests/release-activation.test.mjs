import assert from 'node:assert/strict';
import { acknowledgeReleaseActivation } from '../src/runtime/release-activation.js';

const releaseId='a'.repeat(64),base='https://example.test/project/';
const location=new URL(base+'releases/'+releaseId+'/index.html?dw-pin=fixture');
const response={type:'deadworld-release-activation-result-v2',ok:true,releaseId,intent:'latest',generation:7};
let sent=0;
const serviceWorker={controller:{scriptURL:base+'release-storage-worker.js',
  postMessage(data,[port]) {
    assert.deepEqual(data,{type:'deadworld-release-activated-v2'});
    sent++;
    if(sent>1)port.postMessage(response);
  }}};
assert.deepEqual(await acknowledgeReleaseActivation({location,serviceWorker,timeoutMs:20}),{
  ok:true,releaseId,intent:'latest',generation:7});
assert.equal(sent,2);
assert.deepEqual(await acknowledgeReleaseActivation({location:new URL(base),serviceWorker}),{ok:true});
assert.deepEqual(await acknowledgeReleaseActivation({location:new URL(base+'releases/'+releaseId+'/index.html'),serviceWorker}),
  {ok:false,reason:'routing'});
for(const data of [
  {...response,ok:false,reason:'integrity'},
  {...response,releaseId:'b'.repeat(64)},
  {...response,generation:0},
  {...response,intent:'historical',generation:7},
  {...response,type:'unrecognized'}
]){
  serviceWorker.controller.postMessage=(_,[port])=>port.postMessage(data);
  const result=await acknowledgeReleaseActivation({location,serviceWorker,timeoutMs:50});
  assert.equal(result.ok,false);
  assert.equal(result.reason,data.ok===false?'integrity':'routing');
}
for(const intent of ['historical','offline']){
  serviceWorker.controller.postMessage=(_,[port])=>port.postMessage({...response,intent,generation:null});
  assert.deepEqual(await acknowledgeReleaseActivation({location,serviceWorker,timeoutMs:50}),{
    ok:true,releaseId,intent,generation:null});
}
serviceWorker.controller.postMessage=()=>{};
assert.deepEqual(await acknowledgeReleaseActivation({location,serviceWorker,timeoutMs:5}),{ok:false,reason:'unavailable'});
console.log('Release activation fixtures passed');
