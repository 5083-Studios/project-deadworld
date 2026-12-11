import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { createReleaseLauncher, validateReleaseManifest, ensureReleaseController, parseLauncherSelection } from '../src/runtime/release-launcher.js';

const base='https://example.test/project/';
const files=[{path:'index.html',bytes:4,sha256:createHash('sha256').update('game').digest('hex')}];
const manifest={schemaVersion:1,releaseId:createHash('sha256').update(JSON.stringify(files)).digest('hex'),
  sourceCommit:'a'.repeat(40),entryPath:'index.html',files,generation:3};
const longCommit='b'.repeat(64);
assert.equal((await validateReleaseManifest({...manifest,sourceCommit:longCommit},webcrypto)).sourceCommit,longCommit);
for(const sourceCommit of ['a'.repeat(39),'a'.repeat(41),'a'.repeat(63),'a'.repeat(65),'G'.repeat(64),123])
  await assert.rejects(validateReleaseManifest({...manifest,sourceCommit},webcrypto),e=>e.code==='invalid-manifest');
const handle={releaseId:manifest.releaseId,entryPath:'index.html',bytesTotal:4};
const old={...handle,releaseId:'b'.repeat(64)};
const entry=h=>base+'releases/'+h.releaseId+'/index.html?dw-pin=fixture';
const response=(url,body,redirected=false)=>Object.assign({url,status:200,redirected},{body:new Response(body).body});

function fixture({installed=null,networkError=false,badManifest=false,redirected=false,installError=false,
  pinError=false,wrongHandle=false,wrongEntry=false,oldHandle=old,deferNavigation=false,selectionMode='latest',requestedId=manifest.releaseId,generation=3,expireOnce=false}={}) {
  const calls=[],snapshots=[];let pinAttempts=0;
  const storage={
    async getInstalled(id){calls.push(['get',id]);return id===old.releaseId?oldHandle:installed;},
    async getLastVerified(){calls.push(['fallback']);return oldHandle;},
    async getLastActivated(){calls.push(['activated']);return oldHandle;},
    async prepareRelease(h,options){calls.push(['prepare',h.releaseId,options.intent,options.generation]);return {preparationId:'fixture'};},
    async abandonPreparation(id){calls.push(['abandon',id]);},
    async listRetainedReleases(){return [];},
    async removeHistorical(id){calls.push(['remove',id]);return {releaseId:id,status:'eligible'};},
    async install(m,{fetchFile,onProgress,signal}){
      calls.push(['install',m.releaseId]);
      await fetchFile(m.files[0],{url:base+'releases/'+m.releaseId+'/index.html',signal,
        headers:{'X-Deadworld-Release-Download':'1'}});
      onProgress({bytesDone:1,bytesTotal:4,networkBytesDone:1,networkBytesTotal:4,downloadBytesPerSecond:2});
      onProgress({bytesDone:4,bytesTotal:4,networkBytesDone:4,networkBytesTotal:4});
      if(installError) throw Object.assign(new Error('quota'),{code:'quota'});
      return wrongHandle?old:handle;
    },
    async pin(h,{preparationId}){
      assert.equal(preparationId,'fixture');
      calls.push(['pin',h.releaseId]);
      if(expireOnce&&++pinAttempts===1)throw Object.assign(new Error('expired'),{code:'routing'});
      if(pinError) throw Object.assign(new Error('routing'),{code:'routing'});
      return {entryUrl:wrongEntry?entry(old):entry(h),release:async()=>{calls.push(['release']);}};
    }
  };
  const launcher=createReleaseLauncher({baseUrl:base,storage,cryptoImpl:webcrypto,deferNavigation,selectionMode,...(selectionMode==='historical'?{releaseId:requestedId}:{}),
    onSnapshot:s=>snapshots.push(s),ensureController:async()=>{calls.push(['control']);},
    navigate:async url=>{calls.push(['navigate',url]);},
    fetchImpl:async(url,options)=>{
      calls.push(['fetch',url,options.cache,options.redirect,options.headers]);
      if(url.endsWith('release-manifest.json')){
        if(networkError) throw new Error('offline');
        return response(url,JSON.stringify(badManifest?{...manifest,releaseId:'c'.repeat(64)}:{...manifest,generation}),redirected);
      }
      return response(url,'game');
    }});
  return {launcher,calls,snapshots};
}
const kinds=f=>f.calls.map(c=>c[0]);
{
  const f=fixture();
  assert.equal(await f.launcher.check(),true);
  assert.deepEqual(kinds(f),['fetch','control','get','fallback','install','fetch','prepare','control','pin','navigate']);
  assert.equal(f.calls[0][1],base+'release-manifest.json');
  assert.deepEqual(f.calls[5].slice(2),['no-store','error',{'X-Deadworld-Release-Download':'1'}]);
  assert.equal(f.calls.at(-1)[1],entry(handle));
  assert.deepEqual(f.snapshots.map(s=>s.phase),['checking','verifying','downloading','downloading','verifying','ready']);
  assert.equal(f.launcher.getSnapshot().latestConfirmed,true);
  assert.equal(f.snapshots[3].downloadBytesPerSecond,2);
  assert.equal(f.snapshots[3].networkBytesTotal,4);
  assert.equal(f.snapshots[4].downloadBytesPerSecond,undefined);
  assert.equal(f.launcher.getSnapshot().networkBytesDone,undefined);
  assert.equal(f.launcher.getSnapshot().versionStatus,'new-version');
  assert.equal(await f.launcher.retry(),false);
}
{
  const f=fixture({installed:handle});
  assert.equal(await f.launcher.check(),true);
  assert.deepEqual(kinds(f),['fetch','control','get','prepare','control','pin','navigate']);
  assert.equal(f.launcher.getSnapshot().versionStatus,'current');
}
for(const options of [{networkError:true},{badManifest:true},{redirected:true},{installError:true},
  {pinError:true},{wrongHandle:true},{wrongEntry:true}]){
  const f=fixture(options);
  assert.equal(await f.launcher.check(),false);
  assert.equal(f.launcher.getSnapshot().phase,'offline-available');
  assert.equal(f.launcher.getSnapshot().latestConfirmed,false);
  assert.ok(!kinds(f).includes('navigate'));
  if(options.wrongEntry) assert.ok(kinds(f).includes('release'));
}
{
  const f=fixture({networkError:true});
  assert.equal(await f.launcher.launchOffline(),false);
  await f.launcher.check();
  assert.equal(await f.launcher.launchOffline(),true);
  assert.equal(f.calls.at(-1)[1],entry(old));
  assert.equal(f.launcher.getSnapshot().latestConfirmed,false);
}
{
  const f=fixture({networkError:true,oldHandle:null});
  assert.equal(await f.launcher.check(),false);
  assert.equal(f.launcher.getSnapshot().phase,'error');
  assert.equal(await f.launcher.launchOffline(),false);
}
{
  const f=fixture();
  const first=f.launcher.check();
  assert.equal(await f.launcher.check(),false);
  f.launcher.cancel();
  assert.equal(await first,false);
  assert.equal(f.launcher.getSnapshot().reason,'cancelled');
  assert.ok(!kinds(f).includes('navigate'));
}
for(const invalid of [{...manifest,files:[{...files[0],path:'../index.html'}]},
  {...manifest,files:[...files,...files]},{...manifest,files:[{...files[0],bytes:-1}]},
  {...manifest,entryPath:'main.js'},{...manifest,schemaVersion:2}]){
  await assert.rejects(validateReleaseManifest(invalid,webcrypto),e=>e.code==='invalid-manifest');
}
{
  const sw=new EventTarget();
  let registration;
  sw.register=async(url,opts)=>{registration={url,opts};return {active:{},update:async()=>{
    sw.controller={scriptURL:url,postMessage(data,[port]){assert.equal(data.type,'deadworld-release-probe-v2');port.postMessage({type:'deadworld-release-ready-v2',baseUrl:base});}};sw.dispatchEvent(new Event('controllerchange'));
  }};};
  await ensureReleaseController(base,new AbortController().signal,{serviceWorker:sw,timeoutMs:1000});
  assert.deepEqual(registration,{url:base+'release-storage-worker.js',opts:{type:'module',scope:base,updateViaCache:'none'}});
  sw.register=async()=>{throw new Error('offline registration must not run');};
  await ensureReleaseController(base,new AbortController().signal,{serviceWorker:sw,requireFresh:false});
}
{
  const f=fixture({installed:handle,deferNavigation:true});
  assert.equal(await f.launcher.continueLaunch(),false);
  assert.equal(await f.launcher.check(),true);
  assert.equal(f.launcher.getSnapshot().phase,'awaiting-continue');
  assert.deepEqual(kinds(f),['fetch','control','get','prepare']);
  assert.equal(await f.launcher.retry(),false);
  const continuation=f.launcher.continueLaunch();
  assert.equal(await f.launcher.continueLaunch(),false);
  assert.equal(await continuation,true);
  assert.deepEqual(kinds(f),['fetch','control','get','prepare','control','pin','navigate']);
  assert.equal(f.calls.at(-1)[1],entry(handle));
}
{
  const f=fixture({installed:handle,deferNavigation:true,pinError:true});
  assert.equal(await f.launcher.check(),true);
  assert.equal(await f.launcher.continueLaunch(),false);
  assert.equal(f.launcher.getSnapshot().phase,'error');
  assert.ok(!kinds(f).includes('navigate'));
}
{
  const f=fixture({installed:handle,deferNavigation:true});
  await f.launcher.check();
  f.launcher.cancel();
  assert.equal(await f.launcher.continueLaunch(),false);
  assert.equal(f.launcher.getSnapshot().reason,'cancelled');
}
assert.deepEqual(parseLauncherSelection(base,base+'latest/'),{selectionMode:'latest'});
assert.deepEqual(parseLauncherSelection(base,base+'history/'+manifest.releaseId+'/'),{selectionMode:'historical',releaseId:manifest.releaseId});
assert.throws(()=>parseLauncherSelection(base,base+'releases/'+manifest.releaseId+'/index.html'));
{
  const f=fixture({installed:handle,selectionMode:'historical',deferNavigation:true});
  assert.equal(await f.launcher.check(),true);
  assert.equal(f.calls[0][1],base+'releases/'+manifest.releaseId+'/release-manifest.json');
  assert.deepEqual(f.calls[0][4],{'X-Deadworld-Release-Download':'1'});
  assert.deepEqual(f.calls.find(c=>c[0]==='prepare'),['prepare',manifest.releaseId,'historical',undefined]);
  assert.equal(f.launcher.getSnapshot().selectionMode,'historical');
  assert.equal(f.launcher.getSnapshot().latestConfirmed,false);
  assert.equal(f.launcher.getSnapshot().latestUrl,base+'latest/');
  assert.deepEqual(await f.launcher.removeHistorical(manifest.releaseId),{ok:true,releaseId:manifest.releaseId,status:'eligible'});
  assert.equal(await f.launcher.continueLaunch(),false);
  assert.ok(kinds(f).includes('abandon'));
}
{
  const f=fixture({networkError:true,selectionMode:'historical',installed:handle});
  assert.equal(await f.launcher.check(),false);
  assert.equal(f.launcher.getSnapshot().releaseId,manifest.releaseId);
  assert.equal(await f.launcher.launchOffline(),true);
  assert.equal(f.calls.find(c=>c[0]==='prepare')[2],'historical');
}
{
  const f=fixture({networkError:true,selectionMode:'historical',installed:null});
  assert.equal(await f.launcher.check(),false);
  assert.equal(f.launcher.getSnapshot().phase,'error');
  assert.ok(!kinds(f).includes('activated'));
}
for(const generation of [0,-1,1.5,Number.MAX_SAFE_INTEGER+1,null]) {
  const f=fixture({generation});
  assert.equal(await f.launcher.check(),false);
  assert.equal(f.launcher.getSnapshot().reason,'invalid-manifest');
  assert.ok(!kinds(f).includes('prepare'));
}
{
  const f=fixture({installed:handle,deferNavigation:true,expireOnce:true});
  assert.equal(await f.launcher.check(),true);
  assert.equal(await f.launcher.continueLaunch(),true);
  assert.equal(kinds(f).filter(k=>k==='prepare').length,2);
}
{
  const f=fixture({networkError:true});
  await f.launcher.check();
  await f.launcher.launchOffline();
  assert.deepEqual(f.calls.find(c=>c[0]==='prepare'),['prepare',old.releaseId,'offline',undefined]);
}
console.log('Release launcher fixtures passed');
