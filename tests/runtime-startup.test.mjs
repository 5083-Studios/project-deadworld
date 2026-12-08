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
// New-game settings are independent of sandbox and character drafts.
const startGate = createStartupGate({defaultStartEpoch:epoch+12345});
const selectedClock = createEarthTime(epoch+12345,startGate.isDebugEnabled);
assert.equal(startGate.getStartSettings(),null);
assert.deepEqual(startGate.getDefaultStartSettings(),{date:'1989-01-01',time:'21:00',epochMs:epoch+12345});
assert.ok(Object.isFrozen(startGate.getDefaultStartSettings()));
for(const settings of [null,{},[],{date:'2023-02-29',time:'12:00'},
  {date:'2024-02-30',time:'12:00'},{date:'2024-13-01',time:'12:00'},
  {date:'2024-01-01',time:'24:00'},{date:'2024-01-01',time:'12:60'},
  {date:'2024-1-01',time:'12:00'},{date:'2024-01-01',time:'12:00Z'},
  {date:'2024-01-01',time:'12:00',extra:true},
  {get date(){throw Error('must not execute');},time:'12:00'}]) {
  assert.deepEqual(startGate.startGame(off,{heightMeters:1.82},settings),{ok:false,reason:'invalid-start-settings'});
  assert.equal(startGate.isStarted(),false);
  assert.equal(startGate.getStartSettings(),null);
  assert.equal(startGate.getCharacter(),null);
  assert.equal(selectedClock.now(origin+60000).getTime(),epoch+12345);
}
const requested = {date:'2024-02-29',time:'03:15'};
assert.deepEqual(startGate.startGame(off,{heightMeters:0},requested),{ok:false,reason:'invalid-character'});
assert.equal(startGate.getStartSettings(),null);
assert.deepEqual(startGate.startGame(off,{heightMeters:1.82},requested),{ok:true});
requested.date='2025-01-01';
const selected = startGate.getStartSettings();
assert.deepEqual(selected,{date:'2024-02-29',time:'03:15',epochMs:Date.UTC(2024,1,29,3,15)});
assert.ok(Object.isFrozen(selected));
assert.equal(selectedClock.begin(origin+60000,NaN),false);
assert.equal(selectedClock.isPaused(),true);
assert.equal(selectedClock.begin(origin+60000,selected.epochMs),true);
assert.equal(selectedClock.now(origin+60000).toISOString(),'2024-02-29T03:15:00.000Z');
assert.equal(selectedClock.now(origin+61000).getTime(),selected.epochMs+144000);
assert.equal(startGate.startGame(off,undefined,{date:'2024-01-01',time:'00:00'}).reason,'already-started');
assert.equal(selectedClock.begin(origin+62000,epoch),false);
const legacyGate = createStartupGate({defaultStartEpoch:epoch+12345});
assert.equal(legacyGate.startGame(off).ok,true);
assert.equal(legacyGate.getStartSettings().epochMs,epoch+12345);
// Local solar conversion uses spawn longitude, not device timezone.
for(const longitude of [-73.5673, 179.5, -179.5, 0]) {
  const localGate=createStartupGate({spawnLongitudeDegrees:longitude,defaultStartEpoch:epoch});
  const date='1991-08-17', time=longitude>0?'00:00':'23:45';
  assert.equal(localGate.startGame(off,undefined,{date,time}).ok,true);
  const selected=localGate.getStartSettings();
  const expected=Date.parse(date+'T'+time+':00.000Z')-Math.round(longitude*240000);
  assert.deepEqual(selected,{date,time,epochMs:expected});
  const clock=createEarthTime(expected,()=>false);
  assert.equal(clock.local(new Date(expected),longitude).clock,time+':00');
  assert.equal(clock.begin(1000,expected),true);
  assert.equal(clock.suspend(2000),true);
  assert.equal(clock.now(5000).getTime(),expected+144000);
  assert.equal(clock.resume(5000),true);
  assert.equal(clock.now(6000).getTime(),expected+288000);
}
const pausedClock=createEarthTime(epoch,()=>true);
pausedClock.begin();pausedClock.togglePause();pausedClock.suspend();pausedClock.resume();
assert.equal(pausedClock.isPaused(),true);
delete globalThis.document;
console.log('Runtime startup and calendar debug regression checks passed');
