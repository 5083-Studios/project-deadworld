import assert from 'node:assert/strict';
import { acknowledgeReleaseActivation } from '../src/runtime/release-activation.js';
const releaseId='a'.repeat(64),base='https://example.test/project/';
const documentBaseUrl=base+'release-content/'+releaseId+'/';
const location=new URL(base+'releases/latest/index.html');
const response={type:'deadworld-release-activation-result-v3',ok:true,releaseId,intent:'latest',generation:7};
let sent=0;
const serviceWorker={controller:{scriptURL:base+'release-storage-worker.js',
  postMessage(data,[port]){
    assert.deepEqual(data,{type:'deadworld-release-activated-v3'});
    sent++;if(sent>1)port.postMessage(response);
  }}};
const opts={location,documentBaseUrl,serviceWorker,timeoutMs:20};
assert.deepEqual(await acknowledgeReleaseActivation(opts),{ok:true,releaseId,intent:'latest',generation:7});
assert.equal(sent,2);
assert.deepEqual(await acknowledgeReleaseActivation({location:new URL(base),documentBaseUrl:base,serviceWorker}),{ok:true});
for(const data of [{...response,ok:false,reason:'integrity'},{...response,releaseId:'b'.repeat(64)},
  {...response,generation:0},{...response,intent:'historical',generation:null},{...response,type:'deadworld-release-activation-result-v2'}]){
  serviceWorker.controller.postMessage=(_,[port])=>port.postMessage(data);
  const result=await acknowledgeReleaseActivation(opts);
  assert.equal(result.ok,false);
  assert.equal(result.reason,data.ok===false?'integrity':'routing');
}
for(const intent of ['historical','offline']){
  serviceWorker.controller.postMessage=(_,[port])=>port.postMessage({...response,intent,generation:null});
  assert.deepEqual(await acknowledgeReleaseActivation({...opts,location:intent==='historical'?new URL(base+'releases/'+releaseId+'/index.html'):location}),
    {ok:true,releaseId,intent,generation:null});
}
serviceWorker.controller.postMessage=()=>{};
assert.deepEqual(await acknowledgeReleaseActivation({...opts,timeoutMs:5}),{ok:false,reason:'unavailable'});
console.log('Stable release activation fixtures passed');
