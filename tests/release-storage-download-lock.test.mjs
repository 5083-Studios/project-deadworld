import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReleaseStorage} from '../src/persistence/release-storage.js';

const baseUrl='https://example.test/game/';
const namespace='deadworld-release-v1:'+baseUrl;
const internal=new URL('__deadworld_release_storage_v1__/',baseUrl).href;
const publicEntryUrl=new URL('releases/latest/index.html',baseUrl).href;
const header='X-Deadworld-Release-Download';
const permitHeader='X-Deadworld-Release-Install';
const entries=new Map();
const cache={
  async match(key){return entries.get(typeof key==='string'?key:key.url)?.clone();},
  async put(key,response){entries.set(key,new Response(await response.arrayBuffer()));},
  async delete(key){return entries.delete(typeof key==='string'?key:key.url);},
  async keys(){return [...entries.keys()].map(url=>({url}));}
};
const caches={open:async name=>{assert.equal(name,namespace);return cache;}};
// Serialize all lock requests, including shared readers. This intentionally
// blocks a shared request behind the install's exclusive lock, unlike the old
// immediate-execution mock. A queued reader cannot run until the writer exits.
let tail=Promise.resolve(), held=false;
const locks={request(name,options,fn){
  assert.equal(name,namespace);
  const result=tail.then(async()=>{
    if(options.signal?.aborted) throw new DOMException('Cancelled','AbortError');
    held=true;
    try{return await fn();}finally{held=false;}
  });
  tail=result.catch(()=>{});
  return result;
}};
const clients=new Map([['launcher',{id:'launcher',url:publicEntryUrl}]]);
const handlers=new Map();
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks}});
Object.defineProperty(globalThis,'caches',{configurable:true,value:caches});
globalThis.self={
  registration:{scope:baseUrl},
  clients:{get:async id=>clients.get(id),matchAll:async()=>[...clients.values()],claim:async()=>{}},
  skipWaiting:async()=>{},
  addEventListener:(type,fn)=>handlers.set(type,fn)
};
const origin=new Map();
let originCalls=[];
let duringDownload;
globalThis.fetch=async request=>{
  assert.ok(held,'Installer must hold lock during network fetch');
  originCalls.push(request.url);
  if(duringDownload) await duringDownload(request);
  const content=origin.get(request.url);
  const result=new Response(content??'missing',{status:content===undefined?404:200});
  Object.defineProperty(result,'url',{value:request.url});
  return result;
};
await import('../release-storage-worker.js');
const workerFetch=(url,{clientId='launcher',resultingClientId='',mode='cors',method='GET',headers={}}={})=>{
  let result;
  handlers.get('fetch')({request:{url,mode,method,headers:new Headers(headers)},clientId,resultingClientId,
    respondWith(promise){result=promise;}});
  assert.ok(result,'Worker did not intercept');
  return result;
};
const controller={scriptURL:new URL('release-storage-worker.js',baseUrl).href,
  postMessage(data,ports=[]){handlers.get('message')({data,ports,waitUntil(){}});}};
const serviceWorker={controller,getRegistration:async()=>({scope:baseUrl,active:controller})};
const storage=createReleaseStorage({baseUrl,cacheStorage:caches,locks,serviceWorker});
const hash=value=>createHash('sha256').update(value).digest('hex');
const manifestOf=data=>{
  const files=Object.keys(data).sort().map(path=>({path,bytes:Buffer.byteLength(data[path]),sha256:hash(data[path])}));
  const manifest={schemaVersion:1,sourceCommit:'a'.repeat(40),releaseId:hash(JSON.stringify(files)),entryPath:'index.html',files};
  for(const [path,value] of Object.entries(data)) origin.set(new URL('release-content/'+manifest.releaseId+'/'+path,baseUrl).href,value);
  return manifest;
};
const html='<!doctype html><html><head></head><body>game</body></html>';
const a=manifestOf({'index.html':html,'data.txt':'A'});
const b=manifestOf({'index.html':html,'data.txt':'B'});
const c=manifestOf({'index.html':html,'data.txt':'C'});
const contentUrl=(m,path)=>new URL('release-content/'+m.releaseId+'/'+path,baseUrl).href;
const install=(m,signal)=>storage.install(m,{signal,fetchFile:(_file,{url,headers})=>workerFetch(url,{headers})});
async function deadline(promise){
  let timer;
  try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Installer/worker lock deadlock')),3000);})]);}
  finally{clearTimeout(timer);}
}
const ha=await deadline(install(a));
assert.equal(originCalls.length,2);
assert.equal(ha.releaseId,a.releaseId);
assert.ok(!entries.has(internal+'active-download'),'Permit leaked after success');
const pin=await storage.pin(ha,{publicEntryUrl});
const activated=await workerFetch(pin.entryUrl,{mode:'navigate',resultingClientId:'game'});
assert.equal(activated.status,200);
assert.match(await activated.text(),/release-content\//);
clients.set('game',{id:'game',url:publicEntryUrl});
assert.equal(await (await workerFetch(contentUrl(a,'data.txt'),{clientId:'game'})).text(),'A');
let spoofStatus;
duringDownload=async request=>{
  // Even while the exclusive install lock is held, a game with BOTH headers
  // must be rejected without waiting for that lock or reaching origin.
  spoofStatus=(await workerFetch(request.url,{clientId:'game',
    headers:{[header]:'1',[permitHeader]:request.headers.get(permitHeader)}})).status;
  assert.equal((await workerFetch(request.url,{headers:{[header]:'1'}})).status,503);
};
originCalls=[];
await deadline(install(b));
duringDownload=null;
assert.equal(spoofStatus,503);
assert.deepEqual(originCalls,[contentUrl(b,'data.txt')]);
assert.equal(await (await workerFetch(contentUrl(a,'data.txt'),{clientId:'game'})).text(),'A');
assert.equal((await workerFetch(contentUrl(b,'data.txt'),{clientId:'game'})).status,503);
originCalls=[];
await deadline(install(b));
assert.equal(originCalls.length,0,'Unchanged install must not fetch');
const abort=new AbortController();
duringDownload=async()=>abort.abort();
await assert.rejects(deadline(install(c,abort.signal)),{code:'cancelled'});
duringDownload=null;
assert.equal(await storage.getInstalled(c.releaseId),null);
assert.equal((await storage.getLastVerified()).releaseId,b.releaseId);
assert.ok(!entries.has(internal+'active-download'),'Permit leaked after cancel');
await deadline(install(c));
assert.equal((await storage.getInstalled(c.releaseId)).releaseId,c.releaseId);
assert.ok(!entries.has(internal+'active-download'));
assert.equal((await workerFetch(contentUrl(c,'data.txt'),{headers:{[header]:'1',[permitHeader]:'0'.repeat(36)}})).status,503);
console.log('PASS: blocking lock, actual worker handler, first/update/reuse, live pin, spoof, cancellation/retry');
