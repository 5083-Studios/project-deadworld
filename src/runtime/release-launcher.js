// Delivery gate; the game composition root is not imported here.
const HEX=/^[a-f0-9]{64}$/;
const MAX_MANIFEST_BYTES=32*1024*1024;
const MAX_FILES=100000;

// Forward only allowlisted startup/diagnostic options, preserving the release pin.
export function forwardDebugStartupQuery(entryUrl,search) {
  const query=new URLSearchParams(search);
  const values=['debug','xrPerf','xrScale','xrFoveation'].flatMap(key=>query.getAll(key).map(value=>[key,value]));
  if(!values.length) return entryUrl;
  const entry=new URL(entryUrl);
  for(const [key,value] of values)entry.searchParams.append(key,value);
  return entry.href;
}

export function canonicalReleaseEntry(baseUrl,locationUrl) {
  const base=baseOf(baseUrl), location=new URL(locationUrl);
  if(location.origin!==base.origin || !location.pathname.startsWith(base.pathname))
    throw fail('routing','Entry outside deployment');
  const relative=location.pathname.slice(base.pathname.length);
  const match=/^releases\/([a-f0-9]{64})(?:\/(?:index\.html)?)?$/.exec(relative);
  const selection=Object.freeze(match&&!location.searchParams.has('dw-pin')?
    {mode:'historical',releaseId:match[1]}:{mode:'latest'});
  return Object.freeze({selection,publicEntryUrl:forwardDebugStartupQuery(
    new URL('releases/'+(selection.releaseId||'latest')+'/index.html',base).href,location.search)});
}

export class ReleaseLauncherError extends Error {
  constructor(code,message) {super(message);this.code=code;}
}
const fail=(code,message)=>new ReleaseLauncherError(code,message);
function abortCheck(signal) {
  if(signal.aborted) throw fail('cancelled','Release check cancelled');
}
function baseOf(value) {
  const base=new URL(value);
  const local=['localhost','127.0.0.1','[::1]'].includes(base.hostname);
  if(!(base.protocol==='https:' || (base.protocol==='http:' && local)) ||
    base.username || base.password || base.search || base.hash || !base.pathname.endsWith('/'))
    throw fail('routing','Expected secure deployment base ending in /');
  return base;
}

export async function validateReleaseManifest(input,cryptoImpl=globalThis.crypto) {
  const bad=()=>{throw fail('invalid-manifest','Invalid release inventory');};
  if(!input || input.schemaVersion!==1 || typeof input.releaseId!=='string' ||
    !HEX.test(input.releaseId) || typeof input.sourceCommit!=='string' ||
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(input.sourceCommit) || input.entryPath!=='index.html' ||
    !Array.isArray(input.files) || input.files.length>MAX_FILES) bad();
  let previous='',total=0;
  const seen=new Set();
  const files=input.files.map(file=>{
    if(!file || typeof file.path!=='string' || file.path<=previous ||
      !file.path.split('/').every(s=>/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(s)&&!s.endsWith('.')) ||
      seen.has(file.path.toLowerCase()) || !Number.isSafeInteger(file.bytes) ||
      file.bytes<0 || typeof file.sha256!=='string' || !HEX.test(file.sha256)) bad();
    previous=file.path;seen.add(file.path.toLowerCase());
    total+=file.bytes;
    if(!Number.isSafeInteger(total)) bad();
    return Object.freeze({path:file.path,bytes:file.bytes,sha256:file.sha256});
  });
  if(!files.some(f=>f.path==='index.html')) bad();
  if(!cryptoImpl?.subtle) throw fail('unavailable','Web Crypto unavailable');
  const encoded=new TextEncoder().encode(JSON.stringify(files));
  if(encoded.byteLength>MAX_MANIFEST_BYTES) bad();
  const digest=await cryptoImpl.subtle.digest('SHA-256',encoded);
  const id=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  if(id!==input.releaseId) bad();
  return Object.freeze({schemaVersion:1,releaseId:id,sourceCommit:input.sourceCommit,
    entryPath:'index.html',files:Object.freeze(files)});
}

async function readManifest(response,signal) {
  if(!response.body) throw fail('invalid-manifest','Missing manifest body');
  const reader=response.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0,json='';
  const abort=()=>{reader.cancel().catch(()=>{});};
  signal.addEventListener('abort',abort,{once:true});
  try {
    while(true) {
      abortCheck(signal);
      const {done,value}=await reader.read();
      abortCheck(signal);
      if(done) break;
      bytes+=value.byteLength;
      if(bytes>MAX_MANIFEST_BYTES) {
        await reader.cancel();
        throw fail('invalid-manifest','Manifest exceeds size limit');
      }
      json+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(json+decoder.decode());
  } catch(error) {
    if(signal.aborted) throw fail('cancelled','Release check cancelled');
    if(error instanceof ReleaseLauncherError) throw error;
    if(error instanceof SyntaxError || error instanceof TypeError)
      throw fail('invalid-manifest','Unreadable manifest');
    throw fail('network','Manifest read failed');
  } finally {
    signal.removeEventListener('abort',abort);
    reader.releaseLock();
  }
}

async function networkResponse(fetchImpl,url,options) {
  let response;
  try {const {historicalLookup,...fetchOptions}=options;response=await fetchImpl(url,fetchOptions);}
  catch(error) {
    if(options.signal?.aborted) throw fail('cancelled','Release check cancelled');
    throw fail('network','Release request failed');
  }
  if(response.redirected || response.url!==url) throw fail('network','Unexpected release response');
  if((response.status===404 || response.status===410) && options.historicalLookup)
    throw fail('unpublished','Historical release is not published');
  if(response.status!==200)
    throw fail('network','Unexpected release response');
  return response;
}

export function createReleaseLauncher({baseUrl,storage,ensureController,navigate,
  onSnapshot=()=>{},fetchImpl=globalThis.fetch,cryptoImpl=globalThis.crypto,
  manifestTimeoutMs=30000,deferNavigation=false,selection={mode:'latest'},publicEntryUrl,redirectLatest}) {
  const base=baseOf(baseUrl);
  if(!selection || !['latest','historical'].includes(selection.mode) ||
    (selection.mode==='historical' && (typeof selection.releaseId!=='string'||!HEX.test(selection.releaseId))))
    throw fail('routing','Invalid release selection');
  const historical=selection.mode==='historical';
  const requested=historical?selection.releaseId:undefined;
  const expected=new URL('releases/'+(requested||'latest')+'/index.html',base);
  const publicEntry=new URL(publicEntryUrl||expected.href);
  publicEntry.search=publicEntry.searchParams.toString();
  if(publicEntry.origin!==expected.origin || publicEntry.pathname!==expected.pathname ||
    publicEntry.username||publicEntry.password||publicEntry.hash ||
    [...publicEntry.searchParams.keys()].some(key=>!['debug','xrPerf','xrScale','xrFoveation'].includes(key)))
    throw fail('routing','Invalid public entry');
  const modeFields={selectionMode:selection.mode,...(historical?{requestedReleaseId:requested}:{})};
  const status=onlineVerified=>({onlineVerified,latestConfirmed:onlineVerified&&!historical});
  let current=null,offline=null,activated=false,ready=null;
  let snapshot=Object.freeze({phase:'checking',...modeFields});
  const publish=value=>{
    snapshot=Object.freeze({...modeFields,...value});
    onSnapshot(snapshot);
  };
  const codeOf=error=>error?.code || 'unavailable';
  function validHandle(handle,id,total) {
    return handle && HEX.test(handle.releaseId) && typeof handle.releaseId==='string' &&
      handle.entryPath==='index.html' && Number.isSafeInteger(handle.bytesTotal) &&
      handle.bytesTotal>=0 && (id===undefined || handle.releaseId===id) &&
      (total===undefined || handle.bytesTotal===total);
  }
  async function activate(handle,signal,onlineVerified,versionStatus) {
    abortCheck(signal);
    await ensureController(signal,status(onlineVerified));
    abortCheck(signal);
    if(historical && handle.releaseId!==requested) throw fail('integrity','Historical selection changed');
    const reservation=await storage.pin(handle,{publicEntryUrl:publicEntry.href});
    try {
      abortCheck(signal);
      const entry=new URL(reservation.entryUrl);
      const tokens=entry.searchParams.getAll('dw-activate');
      entry.searchParams.delete('dw-activate');
      if(tokens.length!==1 || !/^[a-f0-9-]{36}$/.test(tokens[0]) || entry.href!==publicEntry.href)
        throw fail('routing','Unexpected activation entry URL');
      publish({phase:'ready',releaseId:handle.releaseId,bytesDone:handle.bytesTotal,
        bytesTotal:handle.bytesTotal,...status(onlineVerified),...(versionStatus?{versionStatus}:{})});
      abortCheck(signal);
      await navigate(reservation.entryUrl);
      activated=true;
      return true;
    } catch(error) {
      await reservation.release();
      throw error;
    }
  }
  async function finishVerification(handle,signal,onlineVerified,versionStatus) {
    if(!deferNavigation) return activate(handle,signal,onlineVerified,versionStatus);
    await ensureController(signal,status(onlineVerified));
    abortCheck(signal);
    ready={handle,onlineVerified,versionStatus};
    publish({phase:'awaiting-continue',releaseId:handle.releaseId,bytesDone:handle.bytesTotal,
      bytesTotal:handle.bytesTotal,...status(onlineVerified),...(versionStatus?{versionStatus}:{})});
    return true;
  }
  async function continueLaunch() {
    if(current || activated || !ready) return false;
    const chosen=ready;ready=null;
    const controller=new AbortController();current=controller;
    try {
      // Reserve at click time: an idle verification screen must not age out a pin.
      return await activate(chosen.handle,controller.signal,chosen.onlineVerified,chosen.versionStatus);
    } catch(error) {
      publish({phase:'error',reason:controller.signal.aborted?'cancelled':codeOf(error)});
      return false;
    } finally {current=null;}
  }
  async function discover(signal) {
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,manifestTimeoutMs);
    try {
      abortCheck(signal);
      const url=new URL(historical?'release-manifests/'+requested+'.json':'release-manifest.json',base).href;
      const response=await networkResponse(fetchImpl,url,{signal:controller.signal,
        redirect:'error',cache:'no-store',historicalLookup:historical});
      const manifest=await readManifest(response,controller.signal);
      const validated=await validateReleaseManifest(manifest,cryptoImpl);
      abortCheck(controller.signal);
      if(historical && validated.releaseId!==requested) throw fail('invalid-manifest','Historical manifest identity mismatch');
      return validated;
    } catch(error) {
      if(controller.signal.aborted && !signal.aborted) throw fail('network','Manifest check timed out');
      throw error;
    } finally {
      clearTimeout(timer);signal.removeEventListener('abort',cancel);
    }
  }
  async function run(useOffline) {
    if(current || activated || ready || (useOffline && !offline)) return false;
    const controller=new AbortController();
    current=controller;
    const signal=controller.signal;
    const chosen=offline;
    offline=null;
    try {
      publish({phase:'checking'});
      if(useOffline) {
        const handle=await storage.getInstalled(chosen.releaseId);
        if(!validHandle(handle,chosen.releaseId,chosen.bytesTotal))
          throw fail('unavailable','Offline release no longer complete');
        return await finishVerification(handle,signal,false);
      }
      const manifest=await discover(signal);
      abortCheck(signal);
      // Startup diagnostics: report the verified online manifest, never the pin token.
      const debugValues=new URLSearchParams(globalThis.location?.search).getAll('debug');
      if(debugValues.length===1 && debugValues[0]==='1')
        console.info('[Deadworld release]',{releaseId:manifest.releaseId,sourceCommit:manifest.sourceCommit});
      const total=manifest.files.reduce((sum,file)=>sum+file.bytes,0);
      let versionStatus;
      const progress=(phase,bytesDone,telemetry={})=>publish({phase,...status(true),releaseId:manifest.releaseId,
        bytesDone,bytesTotal:total,...(versionStatus?{versionStatus}:{}),
        ...Object.fromEntries(['networkBytesDone','networkBytesTotal','downloadBytesPerSecond']
          .filter(key=>Number.isFinite(telemetry[key]) && telemetry[key]>=0 &&
            (key!=='downloadBytesPerSecond' || telemetry[key]>0))
          .map(key=>[key,telemetry[key]]))});
      progress('verifying',0);
      let handle=await storage.getInstalled(manifest.releaseId);
      abortCheck(signal);
      if(handle) versionStatus='current';
      else {
        // A verified fallback identifies an update; absence cannot distinguish repair from first install.
        try {
          const previous=historical?null:await storage.getLastVerified();
          if(validHandle(previous)) versionStatus=previous.releaseId===manifest.releaseId?'repair':'new-version';
        } catch {}
        abortCheck(signal);
        progress('downloading',0);
        handle=await storage.install(manifest,{
          signal,
          fetchFile:(file,{url,signal:downloadSignal,headers})=>{
            const expected=new URL('release-content/'+manifest.releaseId+'/'+file.path,base).href;
            if(url!==expected) throw fail('routing','Unexpected download URL');
            return networkResponse(fetchImpl,url,{signal:downloadSignal,headers,
              redirect:'error',cache:'no-store'});
          },
          onProgress:telemetry=>progress(telemetry.bytesDone===total?'verifying':'downloading',telemetry.bytesDone,telemetry)
        });
      }
      if(!validHandle(handle,manifest.releaseId,total)) throw fail('integrity','Unexpected installed release');
      return await finishVerification(handle,signal,true,versionStatus);
    } catch(error) {
      const reason=signal.aborted?'cancelled':codeOf(error);
      if(!signal.aborted && reason==='unpublished' && historical) {
        if(redirectLatest) {
          await redirectLatest(forwardDebugStartupQuery(new URL('releases/latest/index.html',base).href,publicEntry.search));
          return false;
        }
        publish({phase:'error',reason,...status(false)});
        return false;
      }
      if(!signal.aborted && !useOffline) {
        try {
          const fallback=historical?await storage.getInstalled(requested):await storage.getLastVerified();
          if(!signal.aborted && validHandle(fallback,requested)) offline=fallback;
        } catch {}
      }
      publish(offline?{phase:'offline-available',releaseId:offline.releaseId,
        bytesTotal:offline.bytesTotal,reason,...status(false)}:{phase:'error',reason,...status(false)});
      return false;
    } finally {current=null;}
  }
  return Object.freeze({
    check:()=>run(false),retry:()=>run(false),launchOffline:()=>run(true),
    continueLaunch,
    cancel:()=>{if(current)current.abort();else if(ready){ready=null;publish({phase:'error',reason:'cancelled'});}},getSnapshot:()=>snapshot
  });
}

// Confirm the actual controlling worker rather than its script URL alone.
export async function probeReleaseController(baseUrl,controller,{timeoutMs=1000,signal}={}) {
  const base=baseOf(baseUrl);
  if(controller?.scriptURL!==new URL('release-storage-worker.js',base).href || signal?.aborted) return false;
  const channel=new MessageChannel();
  let timer,abort;
  try {
    return await new Promise(resolve=>{
      timer=setTimeout(()=>resolve(false),timeoutMs);
      abort=()=>resolve(false);
      signal?.addEventListener('abort',abort,{once:true});
      channel.port1.onmessage=event=>resolve(event.data?.type==='deadworld-release-ready-v2' &&
        event.data.baseUrl===base.href);
      try {controller.postMessage({type:'deadworld-release-probe-v2'},[channel.port2]);}
      catch {resolve(false);}
    });
  } finally {
    clearTimeout(timer);signal?.removeEventListener('abort',abort);
    channel.port1.close();channel.port2.close();
  }
}
export async function ensureReleaseController(baseUrl,signal,{serviceWorker=globalThis.navigator?.serviceWorker,
  timeoutMs=30000,requireFresh=true}={}) {
  const base=baseOf(baseUrl);
  if(!serviceWorker) throw fail('unavailable','Service worker unavailable');
  abortCheck(signal);
  const script=new URL('release-storage-worker.js',base).href;
  const deadline=Date.now()+timeoutMs;
  let timer,abort,registration;
  try {
    await Promise.race([
      (async()=>{
        if(requireFresh) {
          registration=await serviceWorker.register(script,{type:'module',scope:base.href,updateViaCache:'none'});
          if(registration.active) await registration.update();
        }
        while(!signal.aborted && Date.now()<deadline) {
          const controller=serviceWorker.controller;
          if(!registration?.installing && !registration?.waiting &&
            await probeReleaseController(base.href,controller,{signal,timeoutMs:Math.min(1000,Math.max(1,deadline-Date.now()))}) &&
            controller===serviceWorker.controller) return;
          if(!requireFresh) throw fail('routing','Compatible offline worker unavailable');
          await new Promise(resolve=>setTimeout(resolve,50));
        }
        abortCheck(signal);
        throw fail('routing','Worker control timed out');
      })(),
      new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(fail('routing','Worker control timed out')),timeoutMs);
        abort=()=>reject(fail('cancelled','Release check cancelled'));
        signal.addEventListener('abort',abort,{once:true});
      })
    ]);
    abortCheck(signal);
  } finally {clearTimeout(timer);signal.removeEventListener('abort',abort);}
}
