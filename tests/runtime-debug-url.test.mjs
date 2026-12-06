import assert from 'node:assert/strict';
import { forwardDebugStartupQuery } from '../src/runtime/release-launcher.js';

const pinned='https://example.test/project/releases/'+'a'.repeat(64)+'/index.html?dw-pin=fixture';
const cases=[
  ['',false],['?debug=1',true],['?debug=0',false],['?debug=true',false],
  ['?debug',false],['?debug=1&debug=0',false],['?debug=1&debug=1',false],
  ['?other=1&debug=1',true],['?DEBUG=1',false],['?debug=%31',true]
];
for(const [i,[search,expected]] of cases.entries()) {
  const destination=forwardDebugStartupQuery(pinned,search);
  const url=new URL(destination);
  assert.equal(url.origin,new URL(pinned).origin);
  assert.equal(url.pathname,new URL(pinned).pathname);
  assert.equal(url.searchParams.get('dw-pin'),'fixture');
  assert.equal(url.searchParams.has('other'),false);
  assert.deepEqual(url.searchParams.getAll('debug'),new URLSearchParams(search).getAll('debug'));
  for(const locationSearch of [search,url.search]) {
    globalThis.location={search:locationSearch};
    const {debugOptionDefinition,createStartupGate}=await import('../src/startup.js?case='+i+'&search='+encodeURIComponent(locationSearch));
    assert.equal(debugOptionDefinition.default,expected);
    const gate=createStartupGate();
    assert.equal(gate.isStarted(),false);
    assert.equal(gate.isDebugEnabled(),false);
    assert.equal(gate.startGame(Object.freeze({'debug.enabled':expected})).ok,true);
    assert.equal(gate.isDebugEnabled(),expected);
  }
}
// Exercise the unchanged production schema registration, including explicit override.
globalThis.location={search:'?debug=1'};
const {sandboxSchema}=await import('../src/ui/sandbox-options.js');
const {createStartupGate}=await import('../src/startup.js');
assert.equal(sandboxSchema.defaults()['debug.enabled'],true);
for(const value of [true,false]) {
  const draft={...sandboxSchema.defaults(),'debug.enabled':value};
  const snapshot=sandboxSchema.finalize(draft);
  const gate=createStartupGate({validateFinalizedConfiguration:sandboxSchema.validateFinalizedConfiguration});
  assert.equal(gate.isDebugEnabled(),false);
  assert.equal(gate.startGame(snapshot).ok,true);
  assert.equal(gate.isDebugEnabled(),value);
}
delete globalThis.location;
console.log('Runtime debug URL and release query regression checks passed');
