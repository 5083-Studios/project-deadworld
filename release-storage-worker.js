import { createReleaseStorage } from './src/persistence/release-storage.js';

const baseUrl=self.registration.scope;
const storage=createReleaseStorage({baseUrl,serviceWorker:null});
const publicPrefix=storage.releasePrefix;
const immutablePrefix=storage.contentPrefix;
const options=['debug','xrPerf','xrScale','xrFoveation'];
const unavailable=()=>new Response('Verified release routing unavailable. Return to the deployment root and retry.',{status:503,headers:{'Cache-Control':'no-store'}});

// The retained launcher is not a release or a latest-version pointer. Keep one
// bounded, independently committed closure plus copies for live offline shells.
// No game-install lock is acquired here. Bump the schema/namespace when the
// worker/launcher protocol ceases to be compatible with these retained bytes.
const shellNamespace='deadworld-release-shell-v3:'+baseUrl;
const shellInternal=new URL('__deadworld_release_shell_v3__/',baseUrl).href;
const shellCurrent=shellInternal+'current';
const shellClientKey=id=>shellInternal+'client/'+encodeURIComponent(id);
const shellPaths=Object.freeze({
  'index.html':'text/html; charset=utf-8',
  'styles/release-loading.css':'text/css; charset=utf-8',
  'styles/brand.css':'text/css; charset=utf-8',
  'assets/fonts/Anton-Regular.ttf':'font/ttf',
  'src/runtime/release-entry.js':'text/javascript; charset=utf-8',
  'src/runtime/release-launcher.js':'text/javascript; charset=utf-8',
  'src/ui/branding.js':'text/javascript; charset=utf-8',
  'src/ui/release-loading.js':'text/javascript; charset=utf-8',
  'src/persistence/release-storage.js':'text/javascript; charset=utf-8',
  'src/persistence/sha256.js':'text/javascript; charset=utf-8'
});
const shellFiles=Object.keys(shellPaths);
const shellResources=new Map(shellFiles.slice(1).map(path=>[new URL(path,baseUrl).href,path]));
const SHELL_LIMIT=2*1024*1024;
const SHELL_GRACE=15*60*1000;
const textDecoder=new TextDecoder('utf-8',{fatal:true});
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const shellHash=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
const encodeBytes=bytes=>{
  let binary='';
  for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
};
const decodeBytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function boundedBytes(response,limit) {
  if(!response?.body) throw Error('Missing shell body');
  const reader=response.body.getReader(),chunks=[];
  let size=0;
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();throw Error('Launcher closure exceeds limit');}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const result=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength;}
  return result;
}
function compatibleShell(files) {
  const html=textDecoder.decode(decodeBytes(files['index.html']));
  const entry=textDecoder.decode(decodeBytes(files['src/runtime/release-entry.js']));
  const launcher=textDecoder.decode(decodeBytes(files['src/runtime/release-launcher.js']));
  const adapter=textDecoder.decode(decodeBytes(files['src/persistence/release-storage.js']));
  return /<head\s*>/i.test(html) && !/<\s*base\b/i.test(html) &&
    /id=["']loading["']/.test(html) &&
    html.includes('./src/runtime/release-entry.js') && html.includes('./styles/release-loading.css') &&
    entry.includes('canonicalReleaseEntry') && launcher.includes('deadworld-release-probe-v3') &&
    adapter.includes('deadworld-release-probe-v3') && adapter.includes('X-Deadworld-Release-Install');
}
async function fetchShellFiles(signal) {
  const files={};
  let total=0;
  for(const path of shellFiles) {
    const url=new URL(path,baseUrl).href;
    const response=await fetch(url,{cache:'no-store',redirect:'error',signal});
    if(response.status!==200 || response.url!==url || response.redirected)
      throw Error('Unexpected launcher dependency response');
    const type=(response.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();
    const valid=path.endsWith('.js')?['text/javascript','application/javascript','application/x-javascript'].includes(type):
      path.endsWith('.ttf')?['font/ttf','application/octet-stream','application/x-font-ttf','application/font-sfnt'].includes(type):
      type===shellPaths[path].split(';')[0];
    if(!valid)throw Error('Unexpected launcher dependency MIME');
    const bytes=await boundedBytes(response,SHELL_LIMIT-total);
    if(!bytes.length)throw Error('Empty launcher dependency');
    total+=bytes.length;
    files[path]=encodeBytes(bytes);
  }
  if(!compatibleShell(files))throw Error('Incompatible launcher closure');
  return files;
}
async function readShell(cache,key) {
  const response=await cache.match(key);
  if(!response)return null;
  const record=JSON.parse(textDecoder.decode(await boundedBytes(response,SHELL_LIMIT*2)));
  if(record.schema!==1 || !record.files ||
    JSON.stringify(Object.keys(record.files))!==JSON.stringify(shellFiles) ||
    shellFiles.some(path=>typeof record.files[path]!=='string') ||
    await shellHash(JSON.stringify(record.files))!==record.digest ||
    !compatibleShell(record.files))throw Error('Invalid retained launcher closure');
  return record;
}
const shellRecord=value=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
async function shellLocked(operation,mode='exclusive') {
  return navigator.locks.request(shellNamespace,{mode},async()=>operation(await caches.open(shellNamespace)));
}
async function pruneShellClients(cache) {
  const live=new Set((await self.clients.matchAll({type:'window',includeUncontrolled:true})).map(client=>client.id));
  for(const key of await cache.keys()) {
    if(!key.url.startsWith(shellInternal+'client/'))continue;
    const id=decodeURIComponent(key.url.slice((shellInternal+'client/').length));
    if(live.has(id))continue;
    try {
      const record=await readShell(cache,key.url);
      if(!record || Date.now()-record.createdAt>SHELL_GRACE)await cache.delete(key);
    } catch {await cache.delete(key);}
  }
}
let warming;
function retainShell() {
  if(warming)return warming;
  warming=(async()=>{
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),10000);
    try {
      // A stable, complete two-pass read rejects a publication change during
      // capture. All mutable requests bypass HTTP cache; no manifest is retained.
      const files=await fetchShellFiles(abort.signal);
      const digest=await shellHash(JSON.stringify(files));
      const confirmation=await fetchShellFiles(abort.signal);
      if(await shellHash(JSON.stringify(confirmation))!==digest)throw Error('Launcher changed during capture');
      await shellLocked(async cache=>{
        await pruneShellClients(cache);
        let previous;
        try {previous=await readShell(cache,shellCurrent);} catch {}
        if(previous?.digest!==digest)
          await cache.put(shellCurrent,shellRecord({schema:1,digest,files,createdAt:Date.now()}));
      });
    } catch {
      // A failed/incomplete/quota-limited refresh never replaces the last closure
      // and never prevents an otherwise valid online worker from activating.
    } finally {clearTimeout(timer);}
  })().finally(()=>{warming=undefined;});
  return warming;
}
function canonicalShellEntry(url) {
  const relative=url.pathname.slice(new URL(baseUrl).pathname.length);
  const historical=/^releases\/([a-f0-9]{64})(?:\/(?:index\.html)?)?$/.exec(relative);
  const id=historical&&!url.searchParams.has('dw-pin')?historical[1]:'latest';
  const canonical=new URL('releases/'+id+'/index.html',baseUrl);
  for(const key of options)for(const value of url.searchParams.getAll(key))canonical.searchParams.append(key,value);
  return canonical;
}
const shellUnavailable=()=>new Response('Offline launcher is not available. Reconnect and open the deployment root once to prepare offline play.',{
  status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}
});
async function offlineEntry(url,resultingClientId) {
  const canonical=canonicalShellEntry(url);
  if(url.href!==canonical.href)return Response.redirect(canonical.href,302);
  if(!resultingClientId)return shellUnavailable();
  try {
    return await shellLocked(async cache=>{
      const record=await readShell(cache,shellCurrent);
      if(!record)return shellUnavailable();
      const html=textDecoder.decode(decodeBytes(record.files['index.html']));
      const base=baseUrl.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
      const body=html.replace(/<head\s*>/i,head=>head+'<base href="'+base+'">');
      // Keep the exact closure for this shell client even if online refresh
      // replaces the current record before all its modules/CSS have loaded.
      await pruneShellClients(cache);
      await cache.put(shellClientKey(resultingClientId),shellRecord({...record,createdAt:Date.now()}));
      return new Response(body,{headers:{'Content-Type':shellPaths['index.html'],
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
    });
  } catch {return shellUnavailable();}
}
async function shellResource(request,path,clientId) {
  if(!clientId)return fetch(request,{cache:'no-store'});
  try {
    const record=await shellLocked(cache=>readShell(cache,shellClientKey(clientId)),'shared');
    if(!record)return fetch(request,{cache:'no-store'});
    const bytes=decodeBytes(record.files[path]);
    return new Response(bytes,{headers:{'Content-Type':shellPaths[path],
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  } catch {return shellUnavailable();}
}

self.addEventListener('install',event=>{event.waitUntil((async()=>{await retainShell();await self.skipWaiting();})());});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim());});
self.addEventListener('message',event=>{
  if(event.data?.type==='deadworld-release-probe-v3') {
    event.ports[0]?.postMessage({type:'deadworld-release-ready-v3',baseUrl});
  }
  // Only v3 messages may mutate the integrated namespace.
  if(event.data?.type==='deadworld-release-activated-v3') {
    const port=event.ports[0];
    if(!port)return;
    event.waitUntil((async()=>{
      try {
        const source=event.source;
        if(source?.type!=='window' || !source.id) throw Object.assign(Error('Invalid activation source'),{code:'routing'});
        const result=await storage.acknowledgeActivation(source);
        port.postMessage({type:'deadworld-release-activation-result-v3',ok:true,...result});
      } catch(error) {
        port.postMessage({type:'deadworld-release-activation-result-v3',ok:false,reason:error?.code||'unavailable'});
        return;
      }
      // Successful acknowledgement can newly make the prior latest eligible.
      // Maintenance is best effort and must never change the durable result.
      try {await storage.prune(()=>self.clients.matchAll({type:'all',includeUncontrolled:true}));} catch {}
    })());
  }
  if(event.data?.type==='deadworld-release-prune-v3') {
    event.waitUntil(storage.prune(()=>self.clients.matchAll({type:'all',includeUncontrolled:true})));
  }
});
function launcherUrl(url) {
  if(!url?.startsWith(baseUrl)) return false;
  const path=new URL(url).pathname;
  return [new URL(baseUrl).pathname,new URL('index.html',baseUrl).pathname].includes(path) ||
    /^\/(?:latest|[a-f0-9]{64})\/index\.html$/.test(path.slice(new URL(publicPrefix).pathname.length-1)) &&
    url.startsWith(publicPrefix);
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  const url=new URL(request.url);
  const publicRoute=request.url.startsWith(publicPrefix) || url.origin+url.pathname===publicPrefix.slice(0,-1);
  const immutable=request.url.startsWith(immutablePrefix);
  const rootEntry=[baseUrl,new URL('index.html',baseUrl).href].includes(url.origin+url.pathname);
  const resource=shellResources.get(request.url);
  if(!publicRoute && !immutable && !(rootEntry&&request.mode==='navigate') && !resource) return;
  event.respondWith((async()=>{
    if(resource) {
      if(request.method!=='GET' || request.mode==='navigate')return fetch(request,{cache:'no-store'});
      return shellResource(request,resource,event.clientId);
    }
    if(request.mode==='navigate') {
      if(immutable || request.method!=='GET') return unavailable();
      if(url.searchParams.has('dw-pin')) {
        const latest=new URL('releases/latest/index.html',baseUrl);
        for(const key of options) for(const value of url.searchParams.getAll(key)) latest.searchParams.append(key,value);
        return Response.redirect(latest.href,302);
      }
      if(url.searchParams.has('dw-activate')) return storage.serve(request,{resultingClientId:event.resultingClientId});
      // Network-first on every ordinary navigation. Only a thrown network
      // failure may use the retained launcher; HTTP errors stay authoritative.
      try {
        const response=await fetch(request,{cache:'no-store'});
        if(response.status===200)event.waitUntil?.(retainShell());
        return response;
      } catch {return offlineEntry(url,event.resultingClientId);}
    }
    const client=event.clientId?await self.clients.get(event.clientId):null;
    if(!client) return unavailable();
    const route=storage.parseReleaseUrl(request.url);
    // Never wait for the install's Web Lock on its intercepted download.
    // Failed explicit bypasses fail immediately rather than queuing on it.
    if(immutable && route && launcherUrl(client.url) && request.method==='GET' &&
      request.headers.get('X-Deadworld-Release-Download')==='1') {
      if(!await storage.authorizeDownload(client.id,route.id,
        request.headers.get('X-Deadworld-Release-Install'))) return unavailable();
      return fetch(request);
    }
    return storage.serve(request,{clientId:client.id,clientUrl:client.url});
  })().catch(unavailable));
});
