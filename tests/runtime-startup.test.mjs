import assert from 'node:assert/strict';
import { createStartupGate, debugOptionDefinition } from '../src/startup.js';
import { createEarthTime } from '../src/simulation/clock.js';

const frozen = value => Object.freeze(value);
const off = frozen({'debug.enabled':false});
const on = frozen({'debug.enabled':true});
assert.equal(debugOptionDefinition.default,false);
const gate = createStartupGate();
assert.equal(gate.isStarted(),false);
assert.equal(gate.isDebugEnabled(),false);
assert.equal(gate.getConfiguration(),null);
for(const value of [null,{}, {'debug.enabled':true},frozen({}),frozen({'debug.enabled':'false'}),
  frozen({'debug.enabled':true,other:1}),frozen({'debug.enabled':true,other:Infinity}),
  frozen({'debug.enabled':true,get other(){throw Error('must not execute');}})]) {
  assert.deepEqual(gate.startGame(value),{ok:false,reason:'invalid-configuration'});
  assert.equal(gate.isStarted(),false);
}
assert.deepEqual(gate.startGame(off),{ok:true});
assert.equal(gate.isStarted(),true);
assert.equal(gate.isDebugEnabled(),false);
assert.ok(Object.isFrozen(gate.getConfiguration()));
assert.deepEqual(gate.startGame(on),{ok:false,reason:'already-started'});
assert.equal(gate.getConfiguration()['debug.enabled'],false);

const characterGate = createStartupGate();
assert.equal(characterGate.getCharacter(),null);
for(const heightMeters of [0,-1,Infinity,NaN,'1.8',null]) {
  assert.deepEqual(characterGate.startGame(off,{heightMeters}),{ok:false,reason:'invalid-character'});
  assert.equal(characterGate.isStarted(),false);
  assert.equal(characterGate.getCharacter(),null);
  assert.equal(characterGate.getConfiguration(),null);
}
assert.deepEqual(characterGate.startGame(off,{heightMeters:1.82}),{ok:true});
const character = characterGate.getCharacter();
assert.equal(character.heightMeters,1.82);
assert.ok(Object.isFrozen(character));
assert.deepEqual(characterGate.startGame(on,{heightMeters:1.9}),{ok:false,reason:'already-started'});
assert.equal(characterGate.getCharacter(),character);
assert.equal(gate.getCharacter().heightMeters,1.75);
assert.notEqual(gate.getCharacter(),character);

const schemaGate = createStartupGate({
  validateFinalizedConfiguration: snapshot => Object.keys(snapshot).length === 2 && snapshot['world.seed'] === 7
});
assert.equal(schemaGate.startGame(frozen({'debug.enabled':true,'world.seed':8})).ok,false);
assert.equal(schemaGate.startGame(frozen({'debug.enabled':true,'world.seed':7})).ok,true);
assert.equal(schemaGate.isDebugEnabled(),true);
const failedGate = createStartupGate({validateFinalizedConfiguration:()=>{throw Error('bad schema');}});
assert.equal(failedGate.startGame(on).ok,false);
assert.equal(failedGate.isStarted(),false);

// Existing clock UI bindings are mocked; no DOM or wall-clock delay required.
const elements = new Map();
globalThis.document = {getElementById(id){
  if(!elements.has(id)) elements.set(id,{addEventListener(){},textContent:'',value:'',hidden:false});
  return elements.get(id);
}};
const epoch = Date.UTC(1989,0,1,21), origin = performance.now();
const offGate = createStartupGate();
const offClock = createEarthTime(epoch,offGate.isDebugEnabled);
assert.equal(offClock.now(origin+60000).getTime(),epoch);
assert.equal(offClock.isPaused(),true);
assert.equal(offClock.togglePause(),false);
assert.equal(offClock.setDay(2,0),false);
assert.equal(offClock.setSolarTime('12:00',0),false);
assert.equal(offGate.startGame(off).ok,true);
assert.equal(offClock.begin(origin+60000),true);
assert.equal(offClock.now(origin+60000).getTime(),epoch);
assert.equal(offClock.now(origin+61000).getTime(),epoch+144000);
assert.equal(offClock.begin(origin+62000),false);
assert.equal(offClock.togglePause(),false);
assert.equal(offClock.setDay(2,0),false);
assert.equal(offClock.setSolarTime('12:00',0),false);
assert.equal(offClock.isPaused(),false);

const onGate = createStartupGate();
const onClock = createEarthTime(epoch,onGate.isDebugEnabled);
assert.equal(onClock.setDay(2,0),false);
assert.equal(onGate.startGame(on).ok,true);
onClock.begin();
assert.equal(onClock.togglePause(),true);
assert.equal(onClock.setDay(2,0),true);
assert.equal(onClock.setSolarTime('12:00',0),true);
assert.equal(onClock.now().toISOString(),'1989-01-02T12:00:00.000Z');
assert.equal(onClock.togglePause(),false);
assert.equal(onClock.isPaused(),false);
delete globalThis.document;
console.log('Runtime startup and calendar debug regression checks passed');
