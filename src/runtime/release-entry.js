import '../ui/branding.js';
import { initializeReleaseLoading } from '../ui/release-loading.js';
import { createReleaseStorage } from '../persistence/release-storage.js';
import { createReleaseLauncher, ensureReleaseController, forwardDebugStartupQuery, parseLauncherSelection } from './release-launcher.js';

// All launcher routes import this module from the canonical deployment base.
const baseUrl=new URL('../../',import.meta.url).href;
initializeReleaseLoading({
  root:document.querySelector('#loading'),
  createLauncher:onSnapshot=>{
    try {
      return createReleaseLauncher({
        baseUrl,...parseLauncherSelection(baseUrl,window.location.href),
        storage:createReleaseStorage({baseUrl}),onSnapshot,deferNavigation:true,
        ensureController:(signal,{latestConfirmed})=>
          ensureReleaseController(baseUrl,signal,{requireFresh:latestConfirmed}),
        // Preserve the storage reservation token; the worker transfers the pin.
        navigate:entryUrl=>window.location.replace(forwardDebugStartupQuery(entryUrl,window.location.search))
      });
    } catch(error) {
      const check=()=>onSnapshot({phase:'error',reason:error.code||'unavailable'});
      return {check,retry:()=>window.location.reload(),launchOffline:()=>false,cancel:()=>{}};
    }
  }
});
// A restored launcher must not retain an earlier online version check.
window.addEventListener('pageshow',event=>{
  if(event.persisted) window.location.reload();
});
