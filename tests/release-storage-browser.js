import {createReleaseStorage,validateManifest} from '../src/persistence/release-storage.js';
import {Sha256} from '../src/persistence/sha256.js';

const output=document.querySelector('#result');
const assert=(condition,message)=>{if(!condition) throw Error(message);};
const encode=text=>new TextEncoder().encode(text);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
async function manifestOf(data) {
  const files=[];
  for(const path of Object.keys(data).sort()) {
    const bytes=encode(data[path]);
    files.push({path,bytes:bytes.length,sha256:await digest(bytes)});
  }
  return {schemaVersion:1,releaseId:await digest(encode(JSON.stringify(files))),sourceCommit:'a'.repeat(40),entryPath:'index.html',files};
}
async function rejects(operation,code) {
  try {await operation();} catch(error) {assert(error.code===code,'Expected '+code+', got '+error.code+': '+error.message);return;}
  throw Error('Expected rejection '+code);
}
const baseUrl=new URL('../',location.href).href;
const namespace='deadworld-release-v3:'+baseUrl;
const storage=createReleaseStorage({baseUrl});
const makeData=n=>({
  'index.html':'<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="app.css"><script type="module" src="app.js"></script></head><body><p>'+n+'</p></body></html>',
  'app.css':'body { --fixture: loaded; }',
  'app.js':'document.body.dataset.loaded="yes"; document.body.dataset.value=await (await fetch("value.txt")).text();',
  'value.txt':String(n)
});
function fakeFetch(data,calls,override) {
  return async(file,{url,signal,headers})=>{
    calls.push(file.path);
    assert(headers['X-Deadworld-Release-Download']==='1','Missing download bypass header');
    if(signal?.aborted) throw new DOMException('Cancelled','AbortError');
    const response=new Response(override?.(file)??data[file.path]);
    Object.defineProperty(response,'url',{value:url});
    return response;
  };
}
async function waitForControl() {
  if(navigator.serviceWorker.controller) return;
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('No worker control')),10000);
    navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve();},{once:true});
    if(navigator.serviceWorker.controller){clearTimeout(timer);resolve();}
  });
}
async function acknowledge(frame) {
  // Execute in the game document realm so the worker receives its actual
  // WindowClient as source, after the envelope has cleaned location.href.
  return frame.contentWindow.eval(`new Promise((resolve,reject)=>{
    const channel=new MessageChannel();
    const timer=setTimeout(()=>reject(Error('Activation ack timed out')),5000);
    channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
    navigator.serviceWorker.controller.postMessage({type:'deadworld-release-activated-v3'},[channel.port2]);
  })`);
}
async function run() {
  assert(['localhost','127.0.0.1'].includes(location.hostname) && location.search==='?isolated-test',
    'Use a disposable localhost origin and ?isolated-test; never run against game storage.');
  // The fixture explicitly owns only this test namespace on a disposable origin.
  await caches.delete(namespace);
  const sentinel=await caches.open('deadworld-fixture-unrelated');
  await sentinel.put(new URL('fixture-sentinel',baseUrl),new Response('preserve'));
  localStorage.setItem('deadworld-fixture-preset','preserve');
  try {
    for(const size of [0,1,55,56,63,64,65,4097,1000000]) {
      const bytes=Uint8Array.from({length:size},(_,i)=>(i*37+11)&255);
      const hash=new Sha256();
      for(let i=0;i<size;i+=71) hash.update(bytes.subarray(i,i+71));
      assert(hash.hex()===await digest(bytes),'SHA-256 mismatch '+size);
    }
    const a=makeData(1), b=makeData(2), c=makeData(3), d=makeData(4);
    const ma=await manifestOf(a), mb=await manifestOf(b), mc=await manifestOf(c), md=await manifestOf(d);
    // Install and navigate the SHA-256 Git provenance release through the real worker.
    const legacy=validateManifest(ma);
    ma.sourceCommit='b'.repeat(64);
    assert(validateManifest(ma).sourceCommit===ma.sourceCommit &&
      legacy.releaseId===ma.releaseId,'Provenance must not alter release identity');
    for(const sourceCommit of ['a'.repeat(39),'a'.repeat(41),'a'.repeat(63),
      'a'.repeat(65),'g'.repeat(64),'A'.repeat(64),'a'.repeat(64)+'\n',null,123]) {
      await rejects(()=>validateManifest({...ma,sourceCommit}),'invalid-manifest');
    }
    await rejects(()=>validateManifest({...ma,releaseId:'0'.repeat(64)}),'invalid-manifest');
    await rejects(()=>validateManifest({...ma,files:[{...ma.files[0],path:'../app.js'},ma.files[1]]}),'invalid-manifest');
    await navigator.serviceWorker.register(new URL('release-storage-worker.js',baseUrl),{type:'module',scope:baseUrl,updateViaCache:'none'});
    await waitForControl();
    let calls=[],progress=[];
    const ha=await storage.install(ma,{fetchFile:fakeFetch(a,calls),onProgress:p=>progress.push(p)});
    assert(calls.length===4 && ha.releaseId===ma.releaseId,'First install');
    assert(progress[0].bytesDone===0 && progress.at(-1).bytesDone===ha.bytesTotal &&
      progress.every((p,i)=>!i||p.bytesDone>=progress[i-1].bytesDone),'Verified progress');
    calls=[];
    await storage.install(ma,{fetchFile:fakeFetch(a,calls)});
    assert(calls.length===0,'Unchanged release redownloaded');
    calls=[];
    await storage.install(mb,{fetchFile:fakeFetch(b,calls)});
    assert(calls.join()==='index.html,value.txt','Unchanged asset was not reused');
    await rejects(()=>storage.install(mc,{fetchFile:fakeFetch(c,[],()=> 'invalid')}),'integrity');
    assert(!(await storage.getInstalled(mc.releaseId)) && (await storage.getLastVerified()).releaseId===mb.releaseId,'Failed update exposed or replaced previous');
    // A malicious size for a digest already used by a valid release must not remove that blob.
    const sizeConflict=ma.files.map(f=>f.path==='app.js'?{...f,bytes:f.bytes+1}:f);
    const wrong={...ma,files:sizeConflict,releaseId:await digest(encode(JSON.stringify(sizeConflict)))};
    await rejects(()=>storage.install(wrong,{fetchFile:fakeFetch(a,[])}),'integrity');
    assert(await storage.getInstalled(ma.releaseId),'Size conflict damaged prior release');
    const controller=new AbortController();
    await rejects(()=>storage.install(mc,{fetchFile:fakeFetch(c,[]),signal:controller.signal,
      onProgress:p=>{if(p.bytesDone>0) controller.abort();}}),'cancelled');
    assert(!(await storage.getInstalled(mc.releaseId)),'Cancelled install committed');
    const quotaStorage=createReleaseStorage({baseUrl,cacheStorage:{open:async name=>{
      const cache=await caches.open(name);
      return {match:key=>cache.match(key),keys:()=>cache.keys(),delete:key=>cache.delete(key),
        put:async(key,response)=>{if(key.includes('/blob/')) throw new DOMException('Fixture quota','QuotaExceededError');return cache.put(key,response);}};
    }}});
    await rejects(()=>quotaStorage.install(mc,{fetchFile:fakeFetch(c,[])}),'quota');
    assert((await storage.getLastVerified()).releaseId===mb.releaseId,'Quota failure replaced previous');
    await navigator.serviceWorker.register(new URL('release-storage-worker.js',baseUrl),{type:'module',scope:baseUrl,updateViaCache:'none'});
    await waitForControl();
    assert((await storage.getInstalled(ma.releaseId))?.releaseId===ma.releaseId,'SHA-256 provenance commit not readable');
    const publicEntryUrl=new URL('releases/latest/index.html?debug=1&xrPerf=1',baseUrl).href;
    const pa=await storage.prepareRelease(ha,{intent:'latest',generation:1});
    const pin=await storage.pin(ha,{publicEntryUrl,...pa});
    const iframe=document.createElement('iframe');
    iframe.src=pin.entryUrl;
    document.body.append(iframe);
    await new Promise((resolve,reject)=>{
      const deadline=Date.now()+10000;
      const check=()=>{
        if(iframe.contentDocument?.body?.dataset.value==='1') resolve();
        else if(Date.now()>deadline) reject(Error('Pinned release module did not execute'));
        else setTimeout(check,50);
      };check();
    });
    const ack=await acknowledge(iframe);
    assert(ack.ok && ack.releaseId===ha.releaseId && (await storage.getLastActivated()).releaseId===ha.releaseId,
      'Durable activation failed: '+JSON.stringify(ack));
    assert(!await storage.hasHistoricalRetention(),'Latest activation created historical intent');
    assert(iframe.contentWindow.location.href===publicEntryUrl,'Activation token or unstable public URL');
    assert(iframe.contentDocument.baseURI===new URL('release-content/'+ma.releaseId+'/',baseUrl).href,'Wrong immutable base');
    assert(iframe.contentWindow.getComputedStyle(iframe.contentDocument.body).getPropertyValue('--fixture').trim()==='loaded','Relative CSS not loaded');
    const historical=new URL('releases/'+mb.releaseId+'/index.html',baseUrl).href;
    const hb=await storage.getInstalled(mb.releaseId);
    const pb=await storage.prepareRelease(hb,{intent:'historical'});
    const pinB=await storage.pin(hb,{publicEntryUrl:historical,...pb});
    const second=document.createElement('iframe');
    second.src=pinB.entryUrl;
    document.body.append(second);
    await new Promise((resolve,reject)=>{
      const deadline=Date.now()+10000;
      const check=()=>{
        if(second.contentDocument?.body?.dataset.value==='2') resolve();
        else if(Date.now()>deadline) reject(Error('Historical release did not execute'));
        else setTimeout(check,50);
      };check();
    });
    assert(second.contentWindow.location.href===historical,'Wrong historical entry');
    const historicalAck=await acknowledge(second);
    assert(historicalAck.ok && historicalAck.releaseId===hb.releaseId && historicalAck.intent==='historical' &&
      historicalAck.generation===null,'Historical activation failed: '+JSON.stringify(historicalAck));
    assert((await storage.getLastActivated()).releaseId===ha.releaseId,'Historical acknowledgement promoted latest');
    assert(await storage.hasHistoricalRetention(),'Historical intent missing');
    const replay=document.createElement('iframe');
    await new Promise(resolve=>{replay.onload=resolve;replay.src=pin.entryUrl;document.body.append(replay);});
    assert(replay.contentDocument.body.dataset.loaded!=='yes','Consumed token replayed');
    replay.remove();
    assert((await second.contentWindow.fetch(new URL('release-content/'+ma.releaseId+'/value.txt',baseUrl))).status===503,'Cross-client release access');
    assert(await (await iframe.contentWindow.fetch('value.txt')).text()==='1','Latest tab changed identity');
    const bypassUrl=new URL('release-content/'+md.releaseId+'/index.html',baseUrl);
    const blocked=await fetch(bypassUrl);
    assert(blocked.status===503,'Missing release was not fail-closed');
    const bypass=await fetch(bypassUrl,{headers:{'X-Deadworld-Release-Download':'1'},cache:'no-store'});
    assert(bypass.status===503,'Non-launcher fixture received download bypass');
    assert((await iframe.contentWindow.fetch(bypassUrl,{headers:{'X-Deadworld-Release-Download':'1'}})).status===503,
      'Game client bypassed verified routing');
    calls=[];
    await Promise.all([storage.install(mc,{fetchFile:fakeFetch(c,calls)}),storage.install(mc,{fetchFile:fakeFetch(c,calls)})]);
    assert(calls.join()==='index.html,value.txt','Competing installs downloaded duplicate content');
    await storage.install(md,{fetchFile:fakeFetch(d,[])});
    // The worker's maintenance obtains real client IDs; do not substitute URL-based fake clients.
    assert(await storage.getInstalled(ma.releaseId),'Pinned old release was pruned');
    const cache=await caches.open(namespace);
    const missing=md.files.find(f=>f.path==='index.html');
    const key=(await cache.keys()).find(k=>k.url.endsWith('/blob/'+missing.sha256+'/'+missing.bytes));
    await cache.delete(key);
    assert(!(await storage.getInstalled(md.releaseId)),'Evicted release reported complete');
    assert((await storage.getLastVerified()).releaseId===mc.releaseId,'Offline recovery did not find previous complete release');
    calls=[];
    await storage.install(md,{fetchFile:fakeFetch(d,calls)});
    assert(calls.join()==='index.html','Evicted file repair did not reuse verified content');
    assert((await (await sentinel.match(new URL('fixture-sentinel',baseUrl))).text())==='preserve' &&
      localStorage.getItem('deadworld-fixture-preset')==='preserve','Unrelated storage modified');
    await pin.release();
    assert(await (await iframe.contentWindow.fetch('value.txt')).text()==='1','release() removed live pin');
    // Plain HTTP fixture has no launcher at the public route: reload must not
    // serve game bytes from the consumed activation.
    await new Promise(resolve=>{second.onload=resolve;second.contentWindow.location.reload();});
    assert(second.contentDocument.body.dataset.loaded!=='yes','Ordinary reload reused game binding');
    second.remove();
    iframe.remove();
    output.textContent='PASS: streaming SHA-256, Git SHA-1/SHA-256 provenance and worker navigation, first/repeat/update, integrity, size conflict, cancellation, quota, worker routing, concurrent install, old pin, eviction/recovery, unrelated storage';
    document.title='PASS';
  } finally {
    // The disposable origin is isolated from actual saves and releases.
    localStorage.removeItem('deadworld-fixture-preset');
    await caches.delete('deadworld-fixture-unrelated');
  }
}
run().catch(error=>{output.textContent='FAIL: '+error.stack;document.title='FAIL';});
