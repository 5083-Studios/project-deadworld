import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createReleaseStorage} from '../src/persistence/release-storage.js';

const baseUrl='https://example.test/game/';
const worker={scriptURL:baseUrl+'release-storage-worker.js',
  postMessage(message,ports){if(message.type==='deadworld-release-probe-v3')
    ports[0].postMessage({type:'deadworld-release-ready-v3',baseUrl});}};
const serviceWorker={controller:worker,getRegistration:async()=>({scope:baseUrl,active:worker})};
const namespaces=new Map();
let quota=false,blockLocks=false,blobReads=0;
const cacheStorage={async open(name){
  if(!namespaces.has(name)) namespaces.set(name,new Map());
  const entries=namespaces.get(name);
  return {async match(key){if(key.includes('/blob/'))blobReads++;return entries.get(key)?.clone();},
    async put(key,response){
      if(quota && key.includes('/retention')) throw new DOMException('quota','QuotaExceededError');
      entries.set(key,new Response(await response.arrayBuffer()));
    },
    async delete(key){return entries.delete(typeof key==='string'?key:key.url);},
    async keys(){return [...entries.keys()].map(url=>({url}));}};
}};
let clock=1000;
const options={baseUrl,cacheStorage,locks:{request:async(_name,_options,fn)=>{if(blockLocks)throw Error('Presence must not request a lock');return fn();}},
  serviceWorker,now:()=>clock,randomId:randomUUID};
let storage=createReleaseStorage(options);
const hash=b=>createHash('sha256').update(b).digest('hex');
function data(label){
  const content={'index.html':'<!doctype html><html><head></head><body>'+label+'</body></html>','shared.js':'shared'};
  const files=Object.keys(content).sort().map(path=>({path,bytes:Buffer.byteLength(content[path]),sha256:hash(content[path])}));
  return {manifest:{schemaVersion:1,releaseId:hash(JSON.stringify(files)),
    sourceCommit:'a'.repeat(40),entryPath:'index.html',files},content};
}
const A=data('a'),B=data('b'),C=data('c'),H=data('historical'),D=data('d');
let calls=[];
async function install(d){
  return storage.install(d.manifest,{fetchFile:async(file,{url,headers})=>{
    assert.ok(url.startsWith(baseUrl+'release-content/'+d.manifest.releaseId+'/'));
    assert.equal(await storage.authorizeDownload('launcher',d.manifest.releaseId,headers['X-Deadworld-Release-Install']),true);
    assert.equal(await storage.authorizeDownload('launcher',d.manifest.releaseId,'invalid'),false);
    calls.push(file.path);const response=new Response(d.content[file.path]);
    Object.defineProperty(response,'url',{value:url});return response;
  }});
}
async function prepare(handle,intent,generation){
  return storage.prepareRelease(handle,{intent,...(generation===undefined?{}:{generation})});
}
let clientNumber=0;
async function navigate(handle,preparation,historical=false,query=''){
  const publicEntryUrl=baseUrl+'releases/'+(historical?handle.releaseId:'latest')+'/index.html'+query;
  const pin=await storage.pin(handle,{...preparation,publicEntryUrl});
  const client={id:'client-'+ ++clientNumber,url:pin.entryUrl};
  const response=await storage.serve({url:client.url,method:'GET',mode:'navigate'},{resultingClientId:client.id});
  assert.equal(response.status,200);
  assert.equal((await storage.serve({url:pin.entryUrl,method:'GET',mode:'navigate'},{resultingClientId:'replay-'+clientNumber})).status,503);
  client.url=publicEntryUrl;
  return {client,pin};
}
const installed=async d=>!!await storage.getInstalled(d.manifest.releaseId);
const latest=async()=> (await storage.getLastActivated())?.releaseId??null;
const prune=clients=>storage.prune(async()=>clients??[]);
const advance=()=>{clock+=16*60*1000;};
const incompatible={...worker,postMessage(message,ports){ports[0]?.postMessage({type:'deadworld-release-ready-v2',baseUrl});}};
serviceWorker.controller=incompatible;
await assert.rejects(install(A),{code:'routing'});
serviceWorker.controller=worker;
assert.equal(await storage.hasHistoricalRetention(),false);
const ha=await install(A);
assert.equal(await latest(),null,'Install is not activation');
const pa=await prepare(ha,'latest',1);
const a=await navigate(ha,pa,false,'?debug=1&xrPerf=1');
await assert.rejects(storage.acknowledgeActivation({...a.client,id:'wrong'}),{code:'routing'});
await assert.rejects(storage.acknowledgeActivation({...a.client,id:'wrong',url:a.pin.entryUrl}),{code:'routing'});
const otherToken=new URL(a.pin.entryUrl);
otherToken.searchParams.set('dw-activate',randomUUID());
await assert.rejects(storage.acknowledgeActivation({...a.client,url:otherToken.href}),{code:'routing'});
const otherOptions=new URL(a.pin.entryUrl);
otherOptions.searchParams.set('debug','0');
await assert.rejects(storage.acknowledgeActivation({...a.client,url:otherOptions.href}),{code:'routing'});
await assert.rejects(storage.acknowledgeActivation({...a.client,url:a.client.url+'&dw-activate='+new URL(a.pin.entryUrl).searchParams.get('dw-activate')+'&dw-activate='+randomUUID()}),{code:'routing'});
assert.equal(await latest(),null,'Invalid ack promoted latest');
await storage.acknowledgeActivation({...a.client,url:a.pin.entryUrl}); // creation URL
assert.equal(await latest(),ha.releaseId);
await storage.acknowledgeActivation(a.client); // lost-ack retry
assert.equal((await storage.serve({url:baseUrl+'release-content/'+ha.releaseId+'/shared.js',method:'GET',mode:'cors'},{clientId:a.client.id})).status,200);
assert.equal((await storage.serve({url:baseUrl+'release-content/'+ha.releaseId+'/shared.js',method:'GET',mode:'cors'},{clientId:'foreign'})).status,503);

calls=[];
const hb=await install(B);
assert.deepEqual(calls,['index.html'],'Shared blob was downloaded again');
const pb=await prepare(hb,'latest',2);
const b=await navigate(hb,pb);
await prune([b.client]);
assert.equal(await latest(),ha.releaseId);
assert.ok(await installed(A),'Previous latest lost before activation');
quota=true;
await assert.rejects(storage.acknowledgeActivation(b.client),{code:'quota'});
quota=false;
assert.equal(await latest(),ha.releaseId,'Failed acknowledgement displaced previous latest');
await storage.acknowledgeActivation(b.client);
assert.equal(await latest(),hb.releaseId);
advance();await prune([b.client]);
assert.equal(await installed(A),false,'Obsolete latest was not reclaimed');
assert.ok(await installed(B));

const hh=await install(H);
blockLocks=true;
let beforeReads=blobReads;
assert.equal(await storage.hasHistoricalRetention(),false,'Install alone is not historical intent');
assert.equal(blobReads,beforeReads);
blockLocks=false;
const ph=await prepare(hh,'historical');
blockLocks=true;
beforeReads=blobReads;
assert.equal(await storage.hasHistoricalRetention(),true);
assert.equal(blobReads,beforeReads,'Presence read hashed release blobs');
blockLocks=false;
beforeReads=blobReads;
const retained=await storage.listRetainedReleases();
assert.equal(blobReads-beforeReads,3,'Shared blob should be verified once in detailed read');
assert.equal(retained.find(x=>x.releaseId===hh.releaseId).installed,true);
await assert.rejects(storage.pin(hh,{...ph,publicEntryUrl:baseUrl+'releases/latest/index.html'}),{code:'routing'});
const historic=await navigate(hh,ph,true);
await storage.acknowledgeActivation({...historic.client,url:historic.pin.entryUrl});
await storage.abandonPreparation(ph.preparationId);
storage=createReleaseStorage(options); // durable restart
advance();await prune([]);
assert.ok(await installed(H),'Historical cache hit intent lost after restart');
assert.equal(await latest(),hb.releaseId);

const hc=await install(C);
const pc=await prepare(hc,'latest',3);
const c=await navigate(hc,pc);
const hd=await install(D);
const pd=await prepare(hd,'latest',4);
const d=await navigate(hd,pd);
await storage.acknowledgeActivation(d.client);
await assert.rejects(storage.acknowledgeActivation(c.client),{code:'routing'});
assert.equal(await latest(),hd.releaseId);
await assert.rejects(prepare(hc,'latest',4),{code:'invalid-manifest'});
advance();await prune([c.client]);
assert.ok(await installed(C),'Live older client lost release');
assert.ok(await installed(H),'Historical release was collected');
await prune([]);
assert.ok(await installed(C),'Disconnected binding needs grace');
advance();await prune([]);
assert.equal(await installed(C),false);
assert.equal(await installed(B),false);

const hLatest=await prepare(hh,'latest',5); // deliberate higher-generation rollback
const h=await navigate(hh,hLatest);
await storage.acknowledgeActivation(h.client);
assert.equal(await latest(),hh.releaseId);
assert.equal((await storage.listRetainedReleases()).find(x=>x.releaseId===hh.releaseId).historical,true);
const offline=await prepare(hh,'offline');
const o=await navigate(hh,offline);
await storage.acknowledgeActivation({...o.client,url:o.pin.entryUrl});
assert.equal(await latest(),hh.releaseId);
assert.equal((await storage.removeHistorical(hh.releaseId)).status,'retained','Current latest must survive explicit removal');
advance();await prune([]);
assert.ok(await installed(H));
assert.equal((await storage.listRetainedReleases()).find(x=>x.releaseId===hh.releaseId).historical,false);
assert.equal(await storage.hasHistoricalRetention(),false);

const historical=await install(A);
const pHistorical=await prepare(historical,'historical');
await storage.abandonPreparation(pHistorical.preparationId);
assert.ok(await installed(A));
assert.equal((await storage.removeHistorical(historical.releaseId)).status,'eligible');
await prune([]);
assert.equal(await installed(A),false);
assert.ok(await installed(H),'Shared asset GC damaged current release');
assert.deepEqual([...namespaces.keys()],['deadworld-release-v3:'+baseUrl]);
const stateKey=baseUrl+'__deadworld_release_storage_v3__/retention';
const entries=namespaces.get('deadworld-release-v3:'+baseUrl);
const previousState=entries.get(stateKey);
entries.set(stateKey,new Response('{"schemaVersion":3,"historical":[]}'));
await assert.rejects(storage.hasHistoricalRetention(),{code:'unavailable'});
entries.delete(stateKey);
await assert.rejects(storage.hasHistoricalRetention(),{code:'unavailable'});
entries.set(stateKey,previousState);
assert.equal(await storage.hasHistoricalRetention(),false);
console.log('Release retention tests passed');
