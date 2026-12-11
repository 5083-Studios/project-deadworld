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
// The verified release entry opens the usable main menu synchronously.
// Raw source development has no release pin and needs no acknowledgement.
export const releaseActivation=acknowledgeReleaseActivation();
releaseActivation.then(result=>{
  if(!result.ok) {
    console.error('[Deadworld] Release activation recording failed:',result.reason);
    window.dispatchEvent(new CustomEvent('deadworld-release-activation-failed',{detail:result}));
  }
});
