import './ui/controls.js';
import { createWorld } from './world.js';
import { initializeTeleport } from './ui/teleport.js';
import { sandboxSchema } from './ui/sandbox-options.js';
import { initializeStartupMenu } from './ui/startup-menu.js';
import { acknowledgeReleaseActivation } from './runtime/release-activation.js';
import { createGameReleaseManagement } from './runtime/game-release-management.js';
import { createReleaseStorage } from './persistence/release-storage.js';

export { debugOptionDefinition } from './startup.js';
export const runtime = createWorld({validateFinalizedConfiguration:sandboxSchema.validateFinalizedConfiguration});
export const startGame = runtime.startGame;
initializeTeleport(runtime.debugTeleport);
const releaseManagement=createGameReleaseManagement({
  documentBaseUrl:document.baseURI,locationUrl:window.location.href,
  createStorage:createReleaseStorage,canManage:()=>!runtime.isStarted()
});
initializeStartupMenu({schema:sandboxSchema,runtime,releaseManagement});
// Usable menu initialization precedes durable latest activation.
export const releaseActivation=acknowledgeReleaseActivation();
releaseActivation.then(result=>{
  if(!result.ok){
    console.error('[Deadworld] Release activation recording failed:',result.reason);
    window.dispatchEvent(new CustomEvent('deadworld-release-activation-failed',{detail:result}));
  }
});

// The verified entry envelope supplies the immutable content base. Raw-source
// development is deliberately independent of release routing.
if(new URL(document.baseURI).pathname.match(/\/release-content\/[a-f0-9]{64}\/$/)) {
  const stop=()=>{
    document.documentElement.inert=true;
    runtime.suspendForNavigation();
  };
  window.addEventListener('pagehide',event=>{if(event.persisted)stop();});
  window.addEventListener('pageshow',event=>{
    if(event.persisted){stop();window.location.reload();}
  });
  // Compatible controllers preserve durable bindings; an incompatible one
  // requires a new verified startup instead of unverified game requests.
  navigator.serviceWorker?.addEventListener('controllerchange',()=>{
    const controller=navigator.serviceWorker.controller;
    const baseUrl=new URL('../../',document.baseURI).href;
    const expected=new URL('release-storage-worker.js',baseUrl).href;
    if(controller?.scriptURL!==expected){stop();window.location.reload();return;}
    const channel=new MessageChannel();
    const reject=()=>{channel.port1.close();stop();window.location.reload();};
    const timer=setTimeout(reject,1000);
    channel.port1.onmessage=event=>{
      clearTimeout(timer);channel.port1.close();
      if(event.data?.type!=='deadworld-release-ready-v3'||event.data.baseUrl!==baseUrl||
        navigator.serviceWorker.controller!==controller) reject();
    };
    try {controller.postMessage({type:'deadworld-release-probe-v3'},[channel.port2]);}
    catch {clearTimeout(timer);reject();}
  });
}
