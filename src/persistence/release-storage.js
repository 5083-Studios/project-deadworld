import { Sha256 } from './sha256.js';

const HEX = /^[a-f0-9]{64}$/;
const PATH = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
const MAX_FILES = 100000;
const PIN_GRACE_MS = 15 * 60 * 1000;

export class ReleaseStorageError extends Error {
  constructor(code, message, cause) {
    super(message, {cause});
    this.name = 'ReleaseStorageError';
    this.code = code;
  }
}
const failure = (code,message,cause) => new ReleaseStorageError(code,message,cause);
function typed(error) {
  if(error instanceof ReleaseStorageError) return error;
  if(error?.name === 'QuotaExceededError') return failure('quota','Release storage quota exceeded',error);
  if(error?.name === 'AbortError') return failure('cancelled','Release operation cancelled',error);
  return failure('unavailable','Release storage unavailable',error);
}
function checkAbort(signal) {
  if(signal?.aborted) throw failure('cancelled','Release operation cancelled',signal.reason);
}
function validPath(path) {
  return typeof path === 'string' && path.split('/').every(s=>PATH.test(s) && !s.endsWith('.'));
}
function totalBytes(files) {
  let total=0;
  for(const file of files) {
    total+=file.bytes;
    if(!Number.isSafeInteger(total)) throw failure('invalid-manifest','Release size is not a safe integer');
  }
  return total;
}
export function validateManifest(manifest) {
  const bad=()=>{throw failure('invalid-manifest','Invalid release manifest or inventory identity');};
  if(!manifest || manifest.schemaVersion!==1 || !HEX.test(manifest.releaseId) ||
    typeof manifest.releaseId!=='string' || typeof manifest.sourceCommit!=='string' ||
    !(/^[a-f0-9]{40}$/.test(manifest.sourceCommit) || HEX.test(manifest.sourceCommit)) || manifest.entryPath!=='index.html' ||
    !Array.isArray(manifest.files) || manifest.files.length>MAX_FILES) bad();
  const seen=new Set();
  let prior='';
  const files=manifest.files.map(file=>{
    if(!file || !validPath(file.path) || file.path<=prior || seen.has(file.path.toLowerCase()) ||
      !Number.isSafeInteger(file.bytes) || file.bytes<0 || typeof file.sha256!=='string' || !HEX.test(file.sha256)) bad();
    prior=file.path;
    seen.add(file.path.toLowerCase());
    return Object.freeze({path:file.path,bytes:file.bytes,sha256:file.sha256});
  });
  if(!files.some(f=>f.path==='index.html')) bad();
  totalBytes(files);
  const id=new Sha256().update(new TextEncoder().encode(JSON.stringify(files))).hex();
  if(id!==manifest.releaseId) bad();
  return Object.freeze({schemaVersion:1,releaseId:id,sourceCommit:manifest.sourceCommit,entryPath:'index.html',files:Object.freeze(files)});
}

async function verifyResponse(response,file,signal) {
  checkAbort(signal);
  if(!response || response.status!==200) return false;
  const hash=new Sha256();
  let bytes=0;
  if(response.body) {
    const reader=response.body.getReader();
    const abort=()=>{reader.cancel().catch(()=>{});};
    signal?.addEventListener('abort',abort,{once:true});
    try {
      while(true) {
        checkAbort(signal);
        const {done,value}=await reader.read();
        checkAbort(signal);
        if(done) break;
        bytes+=value.byteLength;
        if(bytes>file.bytes) {await reader.cancel();return false;}
        hash.update(value);
      }
    } catch(error) {
      checkAbort(signal);
      // A broken cached body is not verified; a later install can repair it.
      return false;
    } finally {
      signal?.removeEventListener('abort',abort);
      reader.releaseLock();
    }
  }
  return bytes===file.bytes && hash.hex()===file.sha256;
}
function handleOf(manifest) {
  return Object.freeze({releaseId:manifest.releaseId,entryPath:manifest.entryPath,bytesTotal:totalBytes(manifest.files)});
}
function baseOf(baseUrl) {
  const base=new URL(baseUrl);
  if(!['http:','https:'].includes(base.protocol) || base.search || base.hash ||
    base.username || base.password || !base.pathname.endsWith('/')) throw failure('routing','Expected deployment base URL ending in /');
  return base;
}
const types={
  html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',
  css:'text/css; charset=utf-8',json:'application/json',svg:'image/svg+xml',png:'image/png',
  jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',avif:'image/avif',ico:'image/x-icon',
  wasm:'application/wasm',txt:'text/plain; charset=utf-8',woff:'font/woff',woff2:'font/woff2',
  gltf:'model/gltf+json',glb:'model/gltf-binary',mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',
  mp4:'video/mp4',webm:'video/webm',xml:'application/xml'
};
function mime(path) {return types[path.split('.').at(-1).toLowerCase()] || 'application/octet-stream';}

// Cache Storage has no multi-entry transaction. All writers and readers share one
// origin-scoped Web Lock; a single committed record is the publication boundary.
export function createReleaseStorage({
  baseUrl, cacheStorage=globalThis.caches, locks=globalThis.navigator?.locks,
  serviceWorker=globalThis.navigator?.serviceWorker, now=()=>Date.now(),
  randomId=()=>globalThis.crypto.randomUUID()
}={}) {
  const base=baseOf(baseUrl);
  const namespace='deadworld-release-v3:'+base.href;
  const internal=new URL('__deadworld_release_storage_v3__/',base).href;
  const releasePrefix=new URL('releases/',base).href;
  const contentPrefix=new URL('release-content/',base).href;
  const blobKey=file=>internal+'blob/'+file.sha256+'/'+file.bytes;
  const commitKey=id=>internal+'commit/'+id;
  const pinKey=id=>internal+'pin/'+id;
  const stateKey=internal+'retention';
  const validId=id=>typeof id==='string' && HEX.test(id);
  const validGeneration=n=>Number.isSafeInteger(n) && n>0;
  const validToken=id=>typeof id==='string' && /^[a-f0-9-]{36}$/.test(id);
  const validPair=p=>p===null || (p && validId(p.releaseId) && validGeneration(p.generation));
  const validPreparation=p=>p && validToken(p.id) && validId(p.releaseId) &&
    ['latest','historical','offline'].includes(p.intent) &&
    (p.intent==='latest'?validGeneration(p.generation):p.generation===null) &&
    Number.isFinite(p.expiresAt);
  const fresh=p=>p.expiresAt>now();
  const emptyState=()=>({schemaVersion:3,latest:null,observed:null,historical:[],preparations:[]});
  const downloadKey=internal+'active-download';
  const workerUrl=new URL('release-storage-worker.js',base).href;
  const fileUrl=(id,path)=>contentPrefix+id+'/'+path;

  async function locked(operation,signal,mode='exclusive') {
    try {
      checkAbort(signal);
      if(!cacheStorage || !locks?.request) throw failure('unavailable','Cache Storage and Web Locks are required');
      return await locks.request(namespace,{mode,...(signal?{signal}:{})},async()=>{
        checkAbort(signal);
        return operation(await cacheStorage.open(namespace));
      });
    } catch(error) {throw typed(error);}
  }
  async function readJson(cache,key) {
    const response=await cache.match(key);
    if(!response) return null;
    try {return await response.json();} catch {return null;}
  }
  async function putJson(cache,key,value) {
    await cache.put(key,new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}}));
  }
  async function record(cache,id) {
    if(typeof id!=='string' || !HEX.test(id)) return null;
    const stored=await readJson(cache,commitKey(id));
    if(!stored || !Number.isSafeInteger(stored.sequence) || stored.sequence<1) return null;
    try {
      const manifest=validateManifest(stored.manifest);
      return manifest.releaseId===id?{manifest,sequence:stored.sequence,pendingUntil:stored.pendingUntil??0}:null;
    } catch {return null;}
  }
  async function records(cache) {
    const list=[];
    for(const key of await cache.keys()) {
      if(!key.url.startsWith(internal+'commit/')) continue;
      const item=await record(cache,key.url.slice((internal+'commit/').length));
      if(item) list.push(item);
    }
    return list.sort((a,b)=>b.sequence-a.sequence || a.manifest.releaseId.localeCompare(b.manifest.releaseId));
  }
  async function complete(cache,manifest,signal) {
    for(const file of manifest.files) {
      if(!await verifyResponse(await cache.match(blobKey(file)),file,signal)) return false;
    }
    return true;
  }
  async function removeOrphans(cache) {
    const referenced=new Set((await records(cache)).flatMap(r=>r.manifest.files.map(blobKey)));
    for(const key of await cache.keys()) {
      if(key.url.startsWith(internal+'blob/') && !referenced.has(key.url)) await cache.delete(key);
    }
  }
  // All intent and activation transitions publish as a single cache entry.
  // Missing metadata in a populated namespace is an error, not permission to GC.
  async function retention(cache,initialize=false) {
    const state=await readJson(cache,stateKey);
    if(!state && !await cache.match(stateKey) && !(await cache.keys()).length) {
      const initial=emptyState();
      if(initialize) await putJson(cache,stateKey,initial);
      return initial;
    }
    if(!state || state.schemaVersion!==3 || !validPair(state.latest) || !validPair(state.observed) ||
      (state.latest && (!state.observed || state.latest.generation>state.observed.generation ||
        (state.latest.generation===state.observed.generation && state.latest.releaseId!==state.observed.releaseId))) ||
      !Array.isArray(state.historical) || !state.historical.every(validId) ||
      !Array.isArray(state.preparations) || !state.preparations.every(validPreparation)) {
      throw failure('unavailable','Release retention metadata unavailable');
    }
    return state;
  }
  async function getLastActivated() {
    return locked(async cache=>{
      const state=await retention(cache);
      const item=state.latest && await record(cache,state.latest.releaseId);
      return item && await complete(cache,item.manifest)?handleOf(item.manifest):null;
    },undefined,'shared');
  }
  async function prepareRelease(handle,{intent,generation,signal}={}) {
    if(!['latest','historical','offline'].includes(intent) ||
      (intent==='latest'?!validGeneration(generation):generation!==undefined)) {
      throw failure('invalid-manifest','Invalid release selection intent or generation');
    }
    const controller=await ensureRouting();
    const preparationId=randomId();
    if(!validToken(preparationId)) throw failure('unavailable','Invalid preparation identity');
    const result=await locked(async cache=>{
      if(serviceWorker.controller!==controller) throw failure('routing','Release worker changed before mutation');
      const state=await retention(cache,true);
      const item=await record(cache,handle?.releaseId);
      if(!item || !await complete(cache,item.manifest,signal)) throw failure('integrity','Cannot prepare incomplete release');
      const releaseId=item.manifest.releaseId;
      if(intent==='latest') {
        if(state.observed && (generation<state.observed.generation ||
          (generation===state.observed.generation && releaseId!==state.observed.releaseId))) {
          throw failure('invalid-manifest','Stale or conflicting latest publication generation');
        }
        state.observed={releaseId,generation};
      }
      if(intent==='historical' && !state.historical.includes(releaseId)) state.historical.push(releaseId);
      state.preparations=state.preparations.filter(fresh);
      if(state.preparations.some(p=>p.id===preparationId)) throw failure('unavailable','Duplicate preparation identity');
      state.preparations.push({id:preparationId,releaseId,intent,generation:intent==='latest'?generation:null,
        expiresAt:now()+PIN_GRACE_MS});
      checkAbort(signal);
      await putJson(cache,stateKey,state);
      // Clear the bounded install-to-prepare hold only after preparation commits.
      try {await putJson(cache,commitKey(releaseId),{manifest:item.manifest,sequence:item.sequence});} catch {}
      return Object.freeze({preparationId});
    },signal);
    requestPrune();
    return result;
  }
  async function abandonPreparation(preparationId) {
    const controller=await ensureRouting();
    await locked(async cache=>{
      if(serviceWorker.controller!==controller) throw failure('routing','Release worker changed before mutation');
      const state=await retention(cache,true);
      state.preparations=state.preparations.filter(p=>p.id!==preparationId && fresh(p));
      await putJson(cache,stateKey,state);
    });
    requestPrune();
  }
  // Presence is an advisory atomic metadata snapshot, not a byte check or
  // authorization to mutate. Do not queue behind a long install/verification.
  async function hasHistoricalRetention() {
    try {
      if(!cacheStorage) throw failure('unavailable','Cache Storage is required');
      const state=await retention(await cacheStorage.open(namespace));
      return state.historical.length>0;
    } catch(error) {throw typed(error);}
  }
  async function listRetainedReleases() {
    return locked(async cache=>{
      const state=await retention(cache);
      const items=new Map((await records(cache)).map(r=>[r.manifest.releaseId,r]));
      const historical=new Set(state.historical);
      const ids=new Set([...items.keys(),...historical,
        ...(state.latest?[state.latest.releaseId]:[])]);
      // Within this shared-lock read, verify each unique digest/size once.
      // No cross-call trust or manifest-only "installed" result.
      const verified=new Map();
      const isComplete=async manifest=>{
        for(const file of manifest.files) {
          const key=blobKey(file);
          if(!verified.has(key)) verified.set(key,await verifyResponse(await cache.match(key),file));
          if(!verified.get(key)) return false;
        }
        return true;
      };
      const result=[];
      for(const releaseId of ids) {
        const item=items.get(releaseId);
        result.push(Object.freeze({releaseId,historical:historical.has(releaseId),
          latest:state.latest?.releaseId===releaseId,installed:!!item && await isComplete(item.manifest),
          bytesTotal:item?totalBytes(item.manifest.files):null}));
      }
      return Object.freeze(result);
    },undefined,'shared');
  }
  async function removeHistorical(releaseId) {
    if(!validId(releaseId)) throw failure('invalid-manifest','Invalid release identity');
    const controller=await ensureRouting();
    const result=await locked(async cache=>{
      if(serviceWorker.controller!==controller) throw failure('routing','Release worker changed before mutation');
      const state=await retention(cache,true);
      state.historical=state.historical.filter(id=>id!==releaseId);
      await putJson(cache,stateKey,state);
      const item=await record(cache,releaseId);
      // Physical GC is worker-owned and asynchronous. Never promise freed bytes.
      if(!item) return Object.freeze({releaseId,status:'removed'});
      let held=state.latest?.releaseId===releaseId || item.pendingUntil>now() ||
        state.preparations.some(p=>p.releaseId===releaseId && fresh(p));
      for(const key of await cache.keys()) {
        if(!key.url.startsWith(internal+'pin/')) continue;
        if((await readJson(cache,key.url))?.releaseId===releaseId) held=true;
      }
      const latest=state.latest && await record(cache,state.latest.releaseId);
      if(!latest || !await complete(cache,latest.manifest)) {
        for(const candidate of await records(cache)) {
          if(await complete(cache,candidate.manifest)) {
            if(candidate.manifest.releaseId===releaseId) held=true;
            break;
          }
        }
      }
      return Object.freeze({releaseId,status:held?'retained':'eligible'});
    });
    requestPrune();
    return result;
  }
  async function getInstalled(releaseId) {
    return locked(async cache=>{
      const item=await record(cache,releaseId);
      return item && await complete(cache,item.manifest)?handleOf(item.manifest):null;
    },undefined,'shared');
  }
  async function getLastVerified() {
    return locked(async cache=>{
      for(const item of await records(cache)) {
        if(await complete(cache,item.manifest)) return handleOf(item.manifest);
      }
      return null;
    },undefined,'shared');
  }
  async function stage(cache,manifest,file,fetchFile,signal,transfer,downloadToken) {
    const url=fileUrl(manifest.releaseId,file.path);
    let response;
    try {response=await fetchFile(file,{url,signal,headers:{'X-Deadworld-Release-Download':'1','X-Deadworld-Release-Install':downloadToken}});}
    catch(error) {checkAbort(signal);throw failure('network','Release download failed: '+file.path,error);}
    checkAbort(signal);
    if(!response || response.status!==200 || response.url!==url || response.redirected ||
      response.type==='opaque' || response.type==='opaqueredirect') {
      await response?.body?.cancel().catch(()=>{});
      throw failure('network','Unexpected release response: '+file.path);
    }
    const hash=new Sha256();
    let bytes=0, streamError;
    transfer.start();
    const stream=(response.body || new Blob([]).stream()).pipeThrough(new TransformStream({
      transform(chunk,controller) {
        try {
          checkAbort(signal);
          bytes+=chunk.byteLength;
          if(bytes>file.bytes) throw failure('integrity','Wrong file size: '+file.path);
          transfer.add(chunk.byteLength);
          hash.update(chunk);
          controller.enqueue(chunk);
        } catch(error) {streamError=error;throw error;}
      },
      flush() {
        transfer.stop();
        try {
          checkAbort(signal);
          if(bytes!==file.bytes || hash.hex()!==file.sha256) throw failure('integrity','Wrong size or SHA-256: '+file.path);
        } catch(error) {streamError=error;throw error;}
      }
    }),signal?{signal}:{});
    // Only a verified, completed stream may be referenced by a commit record.
    // Remove a damaged entry first; it cannot be used by any verified release.
    const key=blobKey(file);
    await cache.delete(key);
    try {await cache.put(key,new Response(stream));}
    catch(error) {
      checkAbort(signal);
      if(streamError) throw streamError;
      if(error?.name==='QuotaExceededError') throw error;
      throw failure('network','Could not store complete download: '+file.path,error);
    }
    checkAbort(signal);
    if(!await verifyResponse(await cache.match(key),file,signal)) {
      await cache.delete(key);
      throw failure('integrity','Stored bytes failed verification: '+file.path);
    }
  }
  function requestPrune() {
    // Best-effort maintenance, never part of the atomic commit result.
    try {serviceWorker?.controller?.postMessage({type:'deadworld-release-prune-v3'});} catch {}
  }
  async function install(input,{fetchFile,onProgress=()=>{},signal}={}) {
    const manifest=validateManifest(input);
    if(typeof fetchFile!=='function') throw failure('invalid-manifest','fetchFile callback required');
    const controller=await ensureRouting();
    const result=await locked(async cache=>{
      if(serviceWorker.controller!==controller) throw failure('routing','Release worker changed before mutation');
      await retention(cache,true);
      const bytesTotal=totalBytes(manifest.files);
      let bytesDone=0, networkBytesDone=0, networkBytesTotal, downloadBytesPerSecond;
      const report=()=>{
        const progress={bytesDone,bytesTotal,networkBytesDone};
        if(networkBytesTotal!==undefined) progress.networkBytesTotal=networkBytesTotal;
        if(downloadBytesPerSecond!==undefined) progress.downloadBytesPerSecond=downloadBytesPerSecond;
        try {onProgress(Object.freeze(progress));} catch {}
      };
      // Sample decoded response-body delivery, not cache reads or verified bytes.
      // A zero-byte sample clears the rate; there is no rate between transfers.
      let timer, sampleTime, sampleBytes;
      const transfer={
        start(){
          sampleTime=performance.now();
          sampleBytes=networkBytesDone;
          timer=setInterval(()=>{
            const time=performance.now(), elapsed=time-sampleTime;
            const delta=networkBytesDone-sampleBytes;
            if(elapsed<=0) return;
            const previous=downloadBytesPerSecond;
            downloadBytesPerSecond=delta>0?delta*1000/elapsed:undefined;
            sampleTime=time;
            sampleBytes=networkBytesDone;
            if(delta>0 || previous!==undefined) report();
          },500);
        },
        add(bytes){networkBytesDone+=bytes;},
        stop(){
          if(timer===undefined) return;
          clearInterval(timer);
          timer=undefined;
          downloadBytesPerSecond=undefined;
          report();
        }
      };
      report();
      // Interrupted stages are unreachable; remove only unreferenced blobs.
      await removeOrphans(cache);
      // A previous interrupted installer may have left its single permit.
      await cache.delete(downloadKey);
      let downloadToken;
      try {
        // Plan missing unique blobs under the installation lock. Identical
        // digest/size pairs are fetched once even if several paths use them.
        const plan=new Map();
        for(const file of manifest.files) {
          checkAbort(signal);
          const key=blobKey(file);
          let item=plan.get(key);
          if(!item) {
            item={file,available:await verifyResponse(await cache.match(key),file,signal),requiredBytes:0};
            plan.set(key,item);
          }
          item.requiredBytes+=file.bytes;
        }
        networkBytesTotal=0;
        for(const item of plan.values()) {
          if(item.available) bytesDone+=item.requiredBytes;
          else networkBytesTotal+=item.file.bytes;
        }
        report();
        if([...plan.values()].some(item=>!item.available)) {
          checkAbort(signal);
          downloadToken=randomId();
          if(!/^[a-f0-9-]{36}$/.test(downloadToken)) throw failure('routing','Invalid download permit');
          await putJson(cache,downloadKey,{version:3,token:downloadToken,releaseId:manifest.releaseId});
        }
        for(const item of plan.values()) {
          checkAbort(signal);
          if(item.available) continue;
          try {await stage(cache,manifest,item.file,fetchFile,signal,transfer,downloadToken);}
          finally {transfer.stop();}
          bytesDone+=item.requiredBytes;
          report();
        }
        // Recheck the entire closure immediately before the one-entry commit.
        if(!await complete(cache,manifest,signal)) throw failure('integrity','Release incomplete before commit');
        const previous=await records(cache);
        const sequence=(previous[0]?.sequence||0)+1;
        if(!Number.isSafeInteger(sequence)) throw failure('unavailable','Release sequence exhausted');
        checkAbort(signal);
        if(serviceWorker.controller!==controller) throw failure('routing','Release worker changed during install');
        await putJson(cache,commitKey(manifest.releaseId),{manifest,sequence,pendingUntil:now()+PIN_GRACE_MS});
        // Cancellation after publication cannot undo a complete commit.
        return handleOf(manifest);
      } catch(error) {
        try {await removeOrphans(cache);} catch {}
        throw error;
      } finally {
        // Best effort: never mask the actual install result or a committed release.
        if(downloadToken) {try {await cache.delete(downloadKey);} catch {}}
      }
    },signal);
    requestPrune();
    return result;
  }
  async function ensureRouting() {
    const controller=serviceWorker?.controller;
    if(!controller || controller.scriptURL!==workerUrl) throw failure('routing','Release worker does not control launcher');
    const registration=await serviceWorker.getRegistration(base.href);
    if(registration?.scope!==base.href || registration.active?.scriptURL!==workerUrl) throw failure('routing','Incorrect release worker scope');
    const channel=new MessageChannel();
    try {
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(failure('routing','Release worker did not respond')),5000);
        channel.port1.onmessage=event=>{
          clearTimeout(timer);
          if(event.data?.type==='deadworld-release-ready-v3' && event.data.baseUrl===base.href) resolve();
          else reject(failure('routing','Incompatible release worker'));
        };
        try {controller.postMessage({type:'deadworld-release-probe-v3'},[channel.port2]);}
        catch(error) {clearTimeout(timer);reject(failure('routing','Release worker probe failed',error));}
      });
    } finally {channel.port1.close();}
    if(serviceWorker.controller!==controller) throw failure('routing','Release worker changed during probe');
    return controller;
  }
  const optionKeys=new Set(['debug','xrPerf','xrScale','xrFoveation']);
  function publicEntry(url,id) {
    const u=new URL(url);
    if(u.origin!==base.origin || u.username || u.password || u.hash ||
      ![releasePrefix+'latest/index.html',releasePrefix+id+'/index.html'].includes(u.origin+u.pathname) ||
      [...u.searchParams.keys()].some(k=>!optionKeys.has(k))) throw failure('routing','Invalid public entry');
    // Normalize encoding before storing the exact permitted navigation.
    u.search=u.searchParams.toString();
    return u;
  }
  function matchesIntent(entry,preparation) {
    const latest=entry.origin+entry.pathname===releasePrefix+'latest/index.html';
    return preparation.intent==='historical'?!latest:latest;
  }
  async function pin(handle,{publicEntryUrl,preparationId}={}) {
    const id=handle?.releaseId;
    if(typeof id!=='string' || !HEX.test(id) || !publicEntryUrl) throw failure('routing','Canonical public entry required');
    const entry=publicEntry(publicEntryUrl,id);
    let controller;
    try {controller=await ensureRouting();}
    catch(error) {throw error instanceof ReleaseStorageError?error:failure('routing','Release worker unavailable',error);}
    const token=randomId();
    if(!/^[a-f0-9-]{36}$/.test(token)) throw failure('routing','Invalid reservation identity');
    const result=await locked(async cache=>{
      if(serviceWorker.controller!==controller) throw failure('routing','Release worker changed before mutation');
      const state=await retention(cache);
      const preparation=state.preparations.find(p=>p.id===preparationId && p.releaseId===id && fresh(p));
      if(!preparation || !matchesIntent(entry,preparation)) throw failure('routing','Missing or mismatched release preparation');
      const item=await record(cache,id);
      if(!item || !await complete(cache,item.manifest)) throw failure('integrity','Cannot pin incomplete release');
      if(await cache.match(pinKey(token))) throw failure('routing','Reservation collision');
      await putJson(cache,pinKey(token),{version:3,releaseId:id,createdAt:now(),clientId:null,entry:entry.href,preparation});
      entry.searchParams.set('dw-activate',token);
      return {entryUrl:entry.href,release:async()=>{
        await ensureRouting();
        await locked(async c=>{
          const reservation=await readJson(c,pinKey(token));
          if(reservation?.version===3 && !reservation.clientId) await c.delete(pinKey(token));
        });
        requestPrune();
      }};
    });
    requestPrune();
    return Object.freeze(result);
  }

  // Public navigation is distinct from immutable resource URLs.
  function parseReleaseUrl(url) {
    const u=new URL(url);
    const prefix=[contentPrefix,releasePrefix].find(p=>u.href.startsWith(p));
    if(!prefix) return null;
    const relative=u.pathname.slice(new URL(prefix).pathname.length);
    const slash=relative.indexOf('/');
    const id=relative.slice(0,slash),path=relative.slice(slash+1);
    if(slash<0 || !HEX.test(id) || !validPath(path)) return null;
    return {id,path,legacy:prefix===releasePrefix};
  }
  const validBinding=pin=>pin?.version===3 && validId(pin.releaseId) && validPreparation(pin.preparation) &&
    pin.preparation.releaseId===pin.releaseId && typeof pin.entry==='string' && Number.isFinite(pin.createdAt);
  async function binding(cache,clientId) {
    if(!clientId) return null;
    for(const key of await cache.keys()) {
      if(!key.url.startsWith(internal+'pin/')) continue;
      const pin=await readJson(cache,key.url);
      // The reservation token comes from the durable record key, not the
      // message source URL. No unconsumed or malformed key is authoritative.
      const reservationToken=key.url.slice((internal+'pin/').length);
      if(pin?.clientId===clientId && validBinding(pin) && validToken(reservationToken))
        return {...pin,reservationToken};
    }
    return null;
  }
  // Install owns the exclusive namespace lock while its fetch waits for the
  // worker. This one read-only routing check MUST NOT acquire that lock.
  // The installer publishes a single atomic permit before issuing any fetch;
  // it is not a committed manifest or permission to serve game bytes.
  async function authorizeDownload(clientId,releaseId,token) {
    if(!clientId || !HEX.test(releaseId) || typeof token!=='string' ||
      !/^[a-f0-9-]{36}$/.test(token)) return false;
    try {
      const cache=await cacheStorage.open(namespace);
      const permit=await readJson(cache,downloadKey);
      if(permit?.version!==3 || permit.token!==token || permit.releaseId!==releaseId) return false;
      // The current installer excludes pin transfer/prune. A live game
      // cannot obtain this bypass even if it sends the install headers.
      for(const key of await cache.keys()) {
        if(!key.url.startsWith(internal+'pin/')) continue;
        const pin=await readJson(cache,key.url);
        if(!validBinding(pin) || pin.clientId===clientId) return false;
      }
      return true;
    } catch {return false;}
  }
  const unavailable=()=>new Response('Verified release routing unavailable. Return to the deployment root and retry.',{status:503,headers:{'Cache-Control':'no-store'}});
  async function activate(request,resultingClientId) {
    if(request.method!=='GET' || !resultingClientId) return unavailable();
    const url=new URL(request.url);
    const token=url.searchParams.get('dw-activate');
    if(!/^[a-f0-9-]{36}$/.test(token) || url.searchParams.getAll('dw-activate').length!==1) return unavailable();
    url.searchParams.delete('dw-activate');
    try {
      return await locked(async cache=>{
        const pin=await readJson(cache,pinKey(token));
        if(!validBinding(pin) || pin.clientId || now()-pin.createdAt>PIN_GRACE_MS ||
          pin.entry!==url.href || await binding(cache,resultingClientId)) return unavailable();
        const entry=publicEntry(url.href,pin.releaseId);
        const state=await retention(cache);
        if(!matchesIntent(entry,pin.preparation) || !state.preparations.some(p=>p.id===pin.preparation.id && p.releaseId===pin.releaseId && fresh(p))) return unavailable();
        const item=await record(cache,pin.releaseId);
        if(!item || !await complete(cache,item.manifest)) return unavailable();
        const file=item.manifest.files.find(f=>f.path===item.manifest.entryPath);
        const response=await cache.match(blobKey(file));
        if(!response) return unavailable();
        const bytes=await response.arrayBuffer();
        if(bytes.byteLength!==file.bytes || new Sha256().update(new Uint8Array(bytes)).hex()!==file.sha256) return unavailable();
        const html=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
        // Only the explicit audited document/head layout is supported. Insert
        // the base before the parser can encounter any relative resource.
        const head=/^<!doctype html>\s*<html(?:\s+[\w-]+="[^"<>]*")*\s*>\s*<head\s*>/i.exec(html);
        if(!head || /<\s*base\b/i.test(html)) return unavailable();
        const baseHref=contentPrefix+pin.releaseId+'/';
        const escapeAttr=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
        // Use a validated, encoded absolute public URL, not arbitrary script input.
        const clean=JSON.stringify(url.href).replaceAll('<','\\u003c');
        const envelope='<base href="'+escapeAttr(baseHref)+'"><script>history.replaceState(history.state,"",'+clean+');</script>';
        const body=html.slice(0,head[0].length)+envelope+html.slice(head[0].length);
        // Single record update both consumes the token and establishes the binding.
        await putJson(cache,pinKey(token),{...pin,clientId:resultingClientId,createdAt:now()});
        return new Response(body,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
      });
    } catch {return unavailable();}
  }
  async function serve(request,{resultingClientId='',clientId='',clientUrl=''}={}) {
    const url=new URL(request.url);
    if(request.mode==='navigate') {
      if(url.href.startsWith(releasePrefix) && url.searchParams.has('dw-activate')) return activate(request,resultingClientId);
      return unavailable();
    }
    const route=parseReleaseUrl(request.url);
    if(!route || !['GET','HEAD'].includes(request.method)) return unavailable();
    try {
      return await locked(async cache=>{
        const pin=await binding(cache,clientId);
        if(!pin || pin.releaseId!==route.id || route.legacy) return unavailable();
        const item=await record(cache,route.id);
        const file=item?.manifest.files.find(f=>f.path===route.path);
        if(!file || !await verifyResponse(await cache.match(blobKey(file)),file)) return unavailable();
        const response=await cache.match(blobKey(file));
        if(!response) return unavailable();
        const headers={'Content-Type':mime(file.path),'Content-Length':String(file.bytes),
          'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
        return new Response(request.method==='HEAD'?null:response.body,{headers});
      },undefined,'shared');
    } catch {return unavailable();}
  }
  // Only the controlling worker calls this with the actual message source,
  // never an asserted client id or URL supplied by the sender.
  async function acknowledgeActivation(client) {
    return locked(async cache=>{
      if(!client?.id || !client.url) throw failure('routing','Invalid activation source');
      const pin=await binding(cache,client.id);
      if(!pin) throw failure('routing','Activation does not match a live public-entry binding');
      const entry=publicEntry(pin.entry,pin.releaseId);
      // WindowClient.url can be the creation URL even after the trusted
      // envelope removes dw-activate via history.replaceState. Accept only
      // the exact cleaned URL or the exact original URL reconstructed from
      // this already-consumed binding. Never use a URL token to find a pin.
      const original=new URL(entry.href);
      original.searchParams.set('dw-activate',pin.reservationToken);
      if(pin.entry!==entry.href || (client.url!==entry.href && client.url!==original.href))
        throw failure('routing','Activation does not match the bound public entry');
      if(!matchesIntent(entry,pin.preparation)) throw failure('routing','Activation intent mismatch');
      const item=await record(cache,pin.releaseId);
      if(!item) throw failure('integrity','Activation release missing');
      const state=await retention(cache);
      const p=pin.preparation;
      if(!await complete(cache,item.manifest)) throw failure('integrity','Activation release incomplete');
      if(p.intent==='latest') {
        if(state.latest && (p.generation<state.latest.generation ||
          (p.generation===state.latest.generation && p.releaseId!==state.latest.releaseId))) {
          throw failure('routing','Stale or conflicting activation generation');
        }
        if(!state.observed || p.generation>state.observed.generation ||
          (p.generation===state.observed.generation && p.releaseId!==state.observed.releaseId)) {
          throw failure('routing','Activation generation was not prepared');
        }
        state.latest={releaseId:p.releaseId,generation:p.generation};
      }
      state.preparations=state.preparations.filter(other=>other.id!==p.id && fresh(other));
      await putJson(cache,stateKey,state);
      return Object.freeze({releaseId:p.releaseId,intent:p.intent,generation:p.generation});
    });
  }
  async function prune(listClients) {
    return locked(async cache=>{
      const state=await retention(cache);
      const clients=await listClients();
      const live=new Set(clients.map(c=>c.id));
      const keep=new Set();
      for(const key of await cache.keys()) {
        if(!key.url.startsWith(internal+'pin/')) continue;
        const reservation=await readJson(cache,key.url);
        if(!validBinding(reservation)) throw failure('unavailable','Invalid release binding; refusing garbage collection');
        if(reservation.clientId && live.has(reservation.clientId)) {
          keep.add(reservation.releaseId);
          if(reservation.disconnectedAt!==undefined) {
            delete reservation.disconnectedAt;
            await putJson(cache,key.url,reservation);
          }
        } else if(reservation.clientId && reservation.disconnectedAt===undefined) {
          keep.add(reservation.releaseId);
          await putJson(cache,key.url,{...reservation,disconnectedAt:now()});
        } else if(now()-(reservation.disconnectedAt??reservation.createdAt)<=PIN_GRACE_MS) keep.add(reservation.releaseId);
        else await cache.delete(key);
      }
      state.preparations=state.preparations.filter(fresh);
      for(const p of state.preparations) keep.add(p.releaseId);
      for(const id of state.historical) keep.add(id);
      const installed=await records(cache);
      for(const item of installed) if(item.pendingUntil>now()) keep.add(item.manifest.releaseId);
      if(state.latest) keep.add(state.latest.releaseId);
      // Recovery verification is needed only when a committed release could
      // actually be deleted. Avoid holding the exclusive lock for a redundant
      // full latest scan during every prepare/pin maintenance request.
      if(installed.some(item=>!keep.has(item.manifest.releaseId))) {
        const latest=state.latest && await record(cache,state.latest.releaseId);
        if(!latest || !await complete(cache,latest.manifest)) {
          for(const item of installed) {
            if(await complete(cache,item.manifest)) {keep.add(item.manifest.releaseId);break;}
          }
        }
      }
      if(await cache.match(stateKey)) await putJson(cache,stateKey,state);
      for(const item of installed) {
        if(!keep.has(item.manifest.releaseId)) await cache.delete(commitKey(item.manifest.releaseId));
      }
      await removeOrphans(cache);
    });
  }
  return Object.freeze({getInstalled,getLastVerified,getLastActivated,install,prepareRelease,abandonPreparation,hasHistoricalRetention,listRetainedReleases,removeHistorical,pin,serve,acknowledgeActivation,prune,parseReleaseUrl,releasePrefix,contentPrefix,authorizeDownload});
}
