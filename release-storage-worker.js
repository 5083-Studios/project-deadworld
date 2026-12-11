import { createReleaseStorage } from './src/persistence/release-storage.js';

const baseUrl=self.registration.scope;
const storage=createReleaseStorage({baseUrl,serviceWorker:null});
const publicPrefix=storage.releasePrefix;
const immutablePrefix=storage.contentPrefix;
const options=['debug','xrPerf','xrScale','xrFoveation'];
const unavailable=()=>new Response('Verified release routing unavailable. Return to the deployment root and retry.',{status:503,headers:{'Cache-Control':'no-store'}});
self.addEventListener('install',event=>{event.waitUntil(self.skipWaiting());});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim());});
self.addEventListener('message',event=>{
  if(event.data?.type==='deadworld-release-probe-v2') {
    event.ports[0]?.postMessage({type:'deadworld-release-ready-v2',baseUrl});
  }
  // Old clients may still request maintenance; never claim to be a v1 controller.
  if(event.data?.type==='deadworld-release-prune-v1') {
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
  const publicRoute=request.url.startsWith(publicPrefix);
  const immutable=request.url.startsWith(immutablePrefix);
  if(!publicRoute && !immutable) return;
  event.respondWith((async()=>{
    if(request.mode==='navigate') {
      if(immutable || request.method!=='GET') return unavailable();
      if(url.searchParams.has('dw-pin')) {
        const latest=new URL('releases/latest/index.html',baseUrl);
        for(const key of options) for(const value of url.searchParams.getAll(key)) latest.searchParams.append(key,value);
        return Response.redirect(latest.href,302);
      }
      if(url.searchParams.has('dw-activate')) return storage.serve(request,{resultingClientId:event.resultingClientId});
      // No cached game entry is ever used for ordinary navigation.
      try {return await fetch(request,{cache:'no-store'});}
      catch {return unavailable();}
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
