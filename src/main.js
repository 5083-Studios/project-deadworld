import './ui/controls.js';
import { createWorld } from './world.js';
import { initializeTeleport } from './ui/teleport.js';
import { sandboxSchema } from './ui/sandbox-options.js';
import { initializeStartupMenu } from './ui/startup-menu.js';

export { debugOptionDefinition } from './startup.js';
export const runtime = createWorld({validateFinalizedConfiguration:sandboxSchema.validateFinalizedConfiguration});
export const startGame = runtime.startGame;
initializeTeleport(runtime.debugTeleport);
initializeStartupMenu({schema:sandboxSchema,runtime});
