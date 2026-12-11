import { createReleaseStorage } from './src/persistence/release-storage.js';

// The runtime registers this module worker at the deployment base, not inside /releases/.
const baseUrl=self.registration.scope;
const storage=createReleaseStorage({baseUrl,serviceWorker:null});
self.addEventListener('install',event=>{event.waitUntil(self.skipWaiting());});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim());});

self.addEventListener('message',event=>{
  if(event.data?.type==='deadworld-release-probe-v2') {
    event.ports[0]?.postMessage({type:'deadworld-release-ready-v2',baseUrl});
  }
  if(event.data?.type==='deadworld-release-prune-v2') {
    event.waitUntil(storage.prune(()=>self.clients.matchAll({type:'all',includeUncontrolled:true})));
  }
  if(event.data?.type==='deadworld-release-activated-v2') {
    const port=event.ports[0];
    if(!port) return; // Activation requires an acknowledgement channel.
    event.waitUntil((async()=>{
      try {
        const source=event.source;
        if(!source?.id || source.type!=='window') throw new Error('Invalid activation source');
        const client=await self.clients.get(source.id);
        if(!client || client.type!=='window') throw new Error('Missing activation client');
        const result=await storage.acknowledgeActivation(client);
        port.postMessage({type:'deadworld-release-activation-result-v2',ok:true,...result});
      } catch(error) {
        port.postMessage({type:'deadworld-release-activation-result-v2',ok:false,
          reason:error.code||'routing'});
        return;
      }
      // Acknowledgement is durable even if subsequent GC fails.
      await storage.prune(()=>self.clients.matchAll({type:'all',includeUncontrolled:true})).catch(()=>{});
    })());
  }
});
self.addEventListener('fetch',event=>{
  // Root, launcher, manifest, worker and unrelated origin data are not served from storage.
  if(!event.request.url.startsWith(storage.releasePrefix)) return;
  event.respondWith((async()=>{
    const client=event.clientId?await self.clients.get(event.clientId):null;
    // Explicit launcher downloads must reach the immutable origin; release clients
    // never receive this bypass. Runtime supplies redirect:'error' and cache:'no-store'.
    if(event.request.mode!=='navigate' && event.request.method==='GET' &&
      event.request.headers.get('X-Deadworld-Release-Download')==='1' &&
      client?.url.startsWith(baseUrl) && !client.url.startsWith(storage.releasePrefix)) {
      return fetch(event.request);
    }
    return storage.serve(event.request,{
      resultingClientId:event.resultingClientId,
      clientReleaseId:client?storage.parseReleaseUrl(client.url)?.id:null
    });
  })().catch(()=>new Response('Verified release routing unavailable',{status:503})));
});
