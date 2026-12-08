import { createCharacter } from './simulation/character.js';

// Runtime owns startup and the debug option's semantics. UI owns schema validation.
// Read once at page initialization; a URL flag changes only the declared default.
const debugValues = new URLSearchParams(globalThis.location?.search).getAll('debug');
export const debugOptionDefinition = Object.freeze({
  id:'debug.enabled', type:'boolean', default:debugValues.length === 1 && debugValues[0] === '1',
  description:'Enable desktop development controls and desktop/XR diagnostics and debug commands.'
});

// Calendar input is local mean solar time at spawn; the simulation instant is UTC.
// East-positive longitude uses the clock's four minutes per degree.
function calendarSettings(epochMs, solarOffsetMs) {
  const instant = new Date(epochMs).getTime();
  const iso = new Date(instant + solarOffsetMs).toISOString();
  return Object.freeze({date:iso.slice(0,10), time:iso.slice(11,16), epochMs:instant});
}

function parseStartSettings(settings, solarOffsetMs) {
  if(!settings || typeof settings !== 'object') return null;
  const prototype = Object.getPrototypeOf(settings);
  if(prototype !== Object.prototype && prototype !== null) return null;
  const keys = Reflect.ownKeys(settings);
  if(keys.length !== 2 || !keys.includes('date') || !keys.includes('time')) return null;
  const date = Object.getOwnPropertyDescriptor(settings,'date');
  const time = Object.getOwnPropertyDescriptor(settings,'time');
  if(!date?.enumerable || !time?.enumerable || !Object.hasOwn(date,'value') || !Object.hasOwn(time,'value')) return null;
  if(typeof date.value !== 'string' || typeof time.value !== 'string' ||
     !/^\d{4}-\d{2}-\d{2}$/.test(date.value) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time.value)) return null;
  const iso = date.value + 'T' + time.value + ':00.000Z';
  const epochMs = Date.parse(iso);
  if(!Number.isFinite(epochMs) || new Date(epochMs).toISOString() !== iso) return null;
  const utcEpoch = epochMs - solarOffsetMs;
  if(!Number.isFinite(new Date(utcEpoch).getTime())) return null;
  return calendarSettings(utcEpoch, solarOffsetMs);
}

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
  validateFinalizedConfiguration = snapshot => Object.keys(snapshot).length === 1,
  defaultStartEpoch = null,
  spawnLongitudeDegrees = 0,
  prepareStart = () => true
} = {}) {
  if(!Number.isFinite(spawnLongitudeDegrees) || Math.abs(spawnLongitudeDegrees)>180)
    throw new RangeError('Invalid spawn longitude');
  const solarOffsetMs = Math.round(spawnLongitudeDegrees * 4 * 60000);
  const defaultSettings = defaultStartEpoch === null ? null : calendarSettings(defaultStartEpoch, solarOffsetMs);
  let configuration = null, character = null, startSettings = null, starting = false;
  function startGame(snapshot, characterProperties, requestedStartSettings) {
    if(configuration) return {ok:false, reason:'already-started'};
    if(starting) return {ok:false, reason:'start-in-progress'};
    starting = true;
    try {
      if(!validRuntimeSnapshot(snapshot) || validateFinalizedConfiguration(snapshot) !== true)
        return {ok:false, reason:'invalid-configuration'};
      const nextSettings = requestedStartSettings === undefined ? defaultSettings : parseStartSettings(requestedStartSettings, solarOffsetMs);
      if(requestedStartSettings !== undefined && !nextSettings)
        return {ok:false, reason:'invalid-start-settings'};
      const finalized = Object.freeze({...snapshot});
      let nextCharacter;
      try {
        nextCharacter = createCharacter(characterProperties);
      } catch {
        return {ok:false, reason:'invalid-character'};
      }
      // Prepare runtime resources only after every input has passed validation.
      try {
        if(prepareStart() !== true) return {ok:false, reason:'renderer-unavailable'};
      } catch {
        return {ok:false, reason:'runtime-unavailable'};
      }
      character = nextCharacter;
      startSettings = nextSettings;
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
    getCharacter: () => character,
    getStartSettings: () => startSettings,
    getDefaultStartSettings: () => defaultSettings
  });
}
