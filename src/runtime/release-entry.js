import '../ui/branding.js';
import { initializeReleaseLoading } from '../ui/release-loading.js';
import { createReleaseStorage } from '../persistence/release-storage.js';
import { canonicalReleaseEntry, createReleaseLauncher, ensureReleaseController } from './release-launcher.js';

// Module location, not the public route, identifies the deployment base.
const baseUrl=new URL('../../',import.meta.url).href;
const {selection,publicEntryUrl}=canonicalReleaseEntry(baseUrl,window.location.href);
const root=document.querySelector('#loading');
function launch() {
  initializeReleaseLoading({
    root,
    createLauncher:onSnapshot=>{
      try {
        return createReleaseLauncher({
          baseUrl,selection,publicEntryUrl,storage:createReleaseStorage({baseUrl}),onSnapshot,deferNavigation:true,
          ensureController:(signal,{onlineVerified})=>
            ensureReleaseController(baseUrl,signal,{requireFresh:onlineVerified}),
          navigate:entryUrl=>window.location.replace(entryUrl),
          redirectLatest:entryUrl=>window.location.replace(entryUrl)
        });
      } catch(error) {
        const reason=error.code||'unavailable';
        const check=()=>onSnapshot({phase:'error',reason,latestUrl:new URL('releases/latest/index.html',baseUrl).href});
        return {check,retry:()=>window.location.reload(),launchOffline:()=>false,continueLaunch:()=>false,cancel:()=>{},
          listRetainedReleases:async()=>{throw Object.assign(Error('Release management unavailable'),{code:reason});},
          removeHistorical:async()=>Object.freeze({ok:false,reason})};
      }
    }
  });
}
// Root bootstrap is outside the v1 worker's release prefix. Upgrade before
// entering the stable public namespace.
if(window.location.href!==publicEntryUrl) {
  ensureReleaseController(baseUrl,new AbortController().signal).then(
    ()=>window.location.replace(publicEntryUrl),
    ()=>{
      root.textContent='Release launcher could not update its worker. Check the server and retry from the deployment root.';
      const retry=document.createElement('button');retry.textContent='Retry';
      retry.onclick=()=>window.location.reload();root.append(retry);
    });
} else launch();
window.addEventListener('pageshow',event=>{if(event.persisted)window.location.reload();});
