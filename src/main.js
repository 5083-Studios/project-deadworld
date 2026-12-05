import './ui/controls.js';
import { createWorld } from './world.js';
import './ui/teleport.js';

export { debugOptionDefinition } from './startup.js';

// UI integration will inject the full finalized-snapshot validator here and
// receive startGame and read-only runtime queries as explicit dependencies.
export const runtime = createWorld();
export const startGame = runtime.startGame;
