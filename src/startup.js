import { createCharacter } from './simulation/character.js';

// Runtime owns startup and the debug option's semantics. UI owns schema validation.
// Read once at page initialization; a URL flag changes only the declared default.
const debugValues = new URLSearchParams(globalThis.location?.search).getAll('debug');
export const debugOptionDefinition = Object.freeze({
  id:'debug.enabled', type:'boolean', default:debugValues.length === 1 && debugValues[0] === '1',
  description:'Enable desktop development controls and desktop/XR diagnostics and debug commands.'
});

function validRuntimeSnapshot(snapshot) {
  if(!snapshot || typeof snapshot !== 'object' || !Object.isFrozen(snapshot)) return false;
  const prototype = Object.getPrototypeOf(snapshot);
  if(prototype !== Object.prototype && prototype !== null) return false;
  for(const key of Reflect.ownKeys(snapshot)) {
    const field = Object.getOwnPropertyDescriptor(snapshot,key);
    if(typeof key !== 'string' || !field.enumerable || !Object.hasOwn(field,'value')) return false;
    const value = field.value;
    if(typeof value !== 'boolean' && typeof value !== 'string' &&
       !(typeof value === 'number' && Number.isFinite(value))) return false;
  }
  return Object.hasOwn(snapshot,'debug.enabled') && typeof snapshot['debug.enabled'] === 'boolean';
}

// Until the UI schema is connected, only the runtime-owned option is accepted.
// The composition root injects the full schema's finalized-snapshot validator.
export function createStartupGate({
  validateFinalizedConfiguration = snapshot => Object.keys(snapshot).length === 1
} = {}) {
  let configuration = null, character = null, starting = false;
  function startGame(snapshot, characterProperties) {
    if(configuration) return {ok:false, reason:'already-started'};
    if(starting) return {ok:false, reason:'start-in-progress'};
    starting = true;
    try {
      if(!validRuntimeSnapshot(snapshot) || validateFinalizedConfiguration(snapshot) !== true)
        return {ok:false, reason:'invalid-configuration'};
      const finalized = Object.freeze({...snapshot});
      let nextCharacter;
      try {
        nextCharacter = createCharacter(characterProperties);
      } catch {
        return {ok:false, reason:'invalid-character'};
      }
      character = nextCharacter;
      configuration = finalized;
      return {ok:true};
    } catch {
      return {ok:false, reason:'invalid-configuration'};
    } finally {
      starting = false;
    }
  }
  return Object.freeze({
    startGame,
    isStarted: () => configuration !== null,
    isDebugEnabled: () => configuration?.['debug.enabled'] === true,
    getConfiguration: () => configuration,
    getCharacter: () => character
  });
}
