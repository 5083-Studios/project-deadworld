import { createReleaseStorage } from './src/persistence/release-storage.js';

// The runtime registers this module worker at the deployment base, not inside /releases/.
const baseUrl=self.registration.scope;
const storage=createReleaseStorage({baseUrl,serviceWorker:null});
self.addEventListener('install',event=>{event.waitUntil(self.skipWaiting());});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim());});

self.addEventListener('message',event=>{
  if(event.data?.type==='deadworld-release-probe-v1') {
    event.ports[0]?.postMessage({type:'deadworld-release-ready-v1',baseUrl});
  }
  if(event.data?.type==='deadworld-release-prune-v1') {
    event.waitUntil(storage.prune(()=>self.clients.matchAll({type:'all',includeUncontrolled:true})));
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
