import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { createReleaseLauncher, validateReleaseManifest, ensureReleaseController, canonicalReleaseEntry } from '../src/runtime/release-launcher.js';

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
const token='00000000-0000-0000-0000-000000000001';
const entry=h=>base+'releases/latest/index.html?dw-activate='+token;
const response=(url,body,redirected=false)=>Object.assign({url,status:200,redirected},{body:new Response(body).body});

function fixture({installed=null,networkError=false,badManifest=false,redirected=false,installError=false,
  pinError=false,wrongHandle=false,wrongEntry=false,oldHandle=old,deferNavigation=false,selection={mode:'latest'},missing=false,generation=3,expireOnce=false,activatedHandle=oldHandle,debug=false,prepareError=false}={}) {
  const calls=[],snapshots=[];let pinAttempts=0;
  const storage={
    async getInstalled(id){calls.push(['get',id]);return id===old.releaseId?oldHandle:installed;},
    async getLastVerified(){calls.push(['fallback']);return oldHandle;},
    async getLastActivated(){calls.push(['activated']);return activatedHandle;},
    async prepareRelease(h,options){calls.push(['prepare',h.releaseId,options.intent,options.generation]);if(prepareError)throw Object.assign(Error('Stale or conflicting latest publication generation'),{code:'invalid-manifest'});return {preparationId:'fixture'};},
    async abandonPreparation(id){calls.push(['abandon',id]);},
    async listRetainedReleases(){return [];},
    async removeHistorical(id){calls.push(['remove',id]);return {releaseId:id,status:'eligible'};},
    async install(m,{fetchFile,onProgress,signal}){
      calls.push(['install',m.releaseId]);
      await fetchFile(m.files[0],{url:base+'release-content/'+m.releaseId+'/index.html',signal,
        headers:{'X-Deadworld-Release-Download':'1','X-Deadworld-Release-Install':'fixture'}});
      onProgress({bytesDone:1,bytesTotal:4,networkBytesDone:1,networkBytesTotal:4,downloadBytesPerSecond:2});
      onProgress({bytesDone:4,bytesTotal:4,networkBytesDone:4,networkBytesTotal:4});
      if(installError) throw Object.assign(new Error('quota'),{code:'quota'});
      return wrongHandle?old:handle;
    },
    async pin(h,{publicEntryUrl,preparationId}){
      assert.equal(preparationId,'fixture');
      calls.push(['pin',h.releaseId]);
      if(expireOnce&&++pinAttempts===1)throw Object.assign(Error('expired'),{code:'routing'});
      if(pinError) throw Object.assign(new Error('routing'),{code:'routing'});
      return {entryUrl:wrongEntry?base+'releases/'+old.releaseId+'/index.html?dw-activate='+token:publicEntryUrl+'?dw-activate='+token,release:async()=>{calls.push(['release']);}};
    }
  };
  const launcher=createReleaseLauncher({baseUrl:base,storage,cryptoImpl:webcrypto,deferNavigation,selection,...(debug?{publicEntryUrl:base+'releases/latest/index.html?debug=1'}:{}),
    redirectLatest:async url=>{calls.push(['redirect',url]);},
    onSnapshot:s=>snapshots.push(s),ensureController:async()=>{calls.push(['control']);},
    navigate:async url=>{calls.push(['navigate',url]);},
    fetchImpl:async(url,options)=>{
      calls.push(['fetch',url,options.cache,options.redirect,options.headers]);
      if(url.endsWith('release-manifest.json')||url.includes('/release-manifests/')){
        if(missing)return {...response(url,''),status:404};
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
  assert.deepEqual(kinds(f),['fetch','control','get','activated','install','fetch','prepare','control','pin','navigate']);
  assert.equal(f.calls[0][1],base+'release-manifest.json');
  assert.deepEqual(f.calls[5].slice(2),['no-store','error',{'X-Deadworld-Release-Download':'1','X-Deadworld-Release-Install':'fixture'}]);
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
    sw.controller={scriptURL:url,postMessage(_message,[port]){port.postMessage({type:'deadworld-release-ready-v3',baseUrl:base});}};sw.dispatchEvent(new Event('controllerchange'));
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
{
  const historical={mode:'historical',releaseId:manifest.releaseId};
  const f=fixture({selection:historical,installed:handle});
  assert.equal(await f.launcher.check(),true);
  assert.equal(f.calls[0][1],base+'release-manifests/'+manifest.releaseId+'.json');
  assert.equal(f.launcher.getSnapshot().onlineVerified,true);
  assert.equal(f.launcher.getSnapshot().latestConfirmed,false);
  assert.equal(f.calls.at(-1)[1],base+'releases/'+manifest.releaseId+'/index.html?dw-activate='+token);
  const missing=fixture({selection:historical,missing:true});
  assert.equal(await missing.launcher.check(),false);
  assert.deepEqual(missing.calls.at(-1),['redirect',base+'releases/latest/index.html']);
  const offline=fixture({selection:historical,networkError:true,installed:handle});
  assert.equal(await offline.launcher.check(),false);
  assert.equal(offline.launcher.getSnapshot().phase,'offline-available');
  assert.equal(offline.launcher.getSnapshot().latestUrl,'');
  assert.equal(await offline.launcher.launchOffline(),true);
  assert.equal(offline.launcher.getSnapshot().latestUrl,'');
  assert.equal(offline.launcher.getSnapshot().onlineVerified,false);
  const absent=fixture({selection:historical,networkError:true});
  await absent.launcher.check();assert.equal(absent.launcher.getSnapshot().phase,'error');
  const wrong=fixture({selection:{mode:'historical',releaseId:old.releaseId}});
  await wrong.launcher.check();assert.equal(wrong.launcher.getSnapshot().onlineVerified,false);
  assert(!kinds(wrong).includes('redirect'));
}
{
  const latest=base+'releases/latest/index.html';
  for(const path of ['', 'releases/', 'releases/invalid/index.html',
    'releases/'+old.releaseId+'/index.html?dw-pin=legacy&debug=1'])
    assert.equal(canonicalReleaseEntry(base,base+path).publicEntryUrl,latest+(path.includes('debug')?'?debug=1':''));
  assert.equal(canonicalReleaseEntry(base,base+'releases/'+old.releaseId+'/').selection.releaseId,old.releaseId);
  assert.equal(canonicalReleaseEntry(base,latest+'?dw-activate=stale&xrPerf=1').publicEntryUrl,latest+'?xrPerf=1');
}
for(const generation of [0,-1,1.5,Number.MAX_SAFE_INTEGER+1,null,undefined]){
  const f=fixture({generation:generation===undefined?'missing':generation});
  assert.equal(await f.launcher.check(),false);
  assert.equal(f.launcher.getSnapshot().reason,'invalid-manifest');
  assert(!kinds(f).includes('prepare'));
}
{
  const f=fixture({installed:handle,deferNavigation:true,expireOnce:true});
  assert.equal(await f.launcher.check(),true);
  assert.deepEqual(f.calls.find(c=>c[0]==='prepare'),['prepare',manifest.releaseId,'latest',3]);
  assert.equal(await f.launcher.continueLaunch(),true);
  assert.equal(kinds(f).filter(k=>k==='prepare').length,2);
}
{
  const f=fixture({selection:{mode:'historical',releaseId:manifest.releaseId},installed:handle,deferNavigation:true});
  await f.launcher.check();
  assert.deepEqual(f.calls.find(c=>c[0]==='prepare'),['prepare',manifest.releaseId,'historical',undefined]);
  assert.equal(f.launcher.getSnapshot().latestUrl,base+'releases/latest/index.html');
  assert.deepEqual(await f.launcher.removeHistorical(manifest.releaseId),{ok:true,releaseId:manifest.releaseId,status:'eligible'});
  assert.equal(await f.launcher.continueLaunch(),false);
  assert(kinds(f).includes('abandon'));
}
{
  const f=fixture({networkError:true,activatedHandle:null});
  await f.launcher.check();
  assert.equal(f.launcher.getSnapshot().recovery,true);
  assert.equal(await f.launcher.launchOffline(),true);
  assert.deepEqual(f.calls.find(c=>c[0]==='prepare'),['prepare',old.releaseId,'offline',undefined]);
  assert.equal(f.launcher.getSnapshot().recovery,true);
}
{
  const f=fixture({selection:{mode:'historical',releaseId:manifest.releaseId},installed:handle,networkError:true});
  await f.launcher.check();
  assert.equal(await f.launcher.launchOffline(),true);
  assert.deepEqual(f.calls.find(c=>c[0]==='prepare'),['prepare',manifest.releaseId,'historical',undefined]);
}
{
  const f=fixture({selection:{mode:'historical',releaseId:manifest.releaseId},installed:handle,
    networkError:true,deferNavigation:true});
  assert.equal(await f.launcher.check(),false);
  assert.equal(f.launcher.getSnapshot().latestUrl,'');
  assert.equal(await f.launcher.launchOffline(),true);
  assert.equal(f.launcher.getSnapshot().phase,'awaiting-continue');
  assert.equal(f.launcher.getSnapshot().latestUrl,'');
  assert.equal(await f.launcher.continueLaunch(),true);
  assert.equal(f.launcher.getSnapshot().latestUrl,'');
}
{
  const warnings=[],infos=[],warn=console.warn,info=console.info;
  console.warn=(...args)=>warnings.push(args);console.info=(...args)=>infos.push(args);
  try {
    const f=fixture({debug:true,installed:handle,prepareError:true,activatedHandle:null});
    assert.equal(await f.launcher.check(),false);
    assert.equal(f.launcher.getSnapshot().reason,'invalid-manifest');
    assert.equal(f.launcher.getSnapshot().recovery,true);
    assert.deepEqual(warnings[0],['[Deadworld release failure]',{
      stage:'preparation-or-navigation',reason:'invalid-manifest',detail:'Stale or conflicting latest publication generation',
      releaseId:manifest.releaseId,sourceCommit:manifest.sourceCommit,generation:3}]);
    assert.equal(infos[0][1].generation,3);
    const bad=fixture({debug:true,badManifest:true});
    assert.equal(await bad.launcher.check(),false);
    assert.equal(warnings[1][1].stage,'manifest-discovery');
    assert.equal(warnings[1][1].detail,'Invalid release inventory');
    assert.equal(warnings[1][1].releaseId,undefined);
    const normal=fixture({prepareError:true,installed:handle});
    await normal.launcher.check();assert.equal(warnings.length,2);
  }finally{console.warn=warn;console.info=info;}
}
console.log('Release launcher fixtures passed');
