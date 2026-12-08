import assert from 'node:assert/strict';
import { createSwingTrace } from '../src/input/swing-trace.js';
function runTraceTests(assert,create){
  const makeSession=()=>{
    let end=null;
    return {visibilityState:'visible',addEventListener(type,listener){assert.equal(type,'end');end=listener;},
      removeEventListener(type,listener){assert.equal(type,'end');assert.equal(listener,end);end=null;},
      finish(){end?.();},listenerCount(){return end?1:0;}};
  };
  const exports=[],trace=create({limit:2,download:r=>exports.push(r)});
  assert.equal(trace.snapshot(),null);assert.equal(trace.exportTrace(),false);
  const a=makeSession(),b=makeSession();
  trace.beginFrame(a,0).status='movement';
  trace.beginFrame(a,14).rawPointingHeadingRad=.1;
  assert.equal(trace.beginFrame(a,28),null);
  assert.equal(trace.beginFrame(b,30),null);
  assert.equal(trace.snapshot().omitted,1);assert.equal(trace.snapshot().frames.length,2);
  assert.equal(trace.snapshot().frames[1].intervalMs,14);
  a.finish();assert.equal(a.listenerCount(),0);assert.equal(exports.length,1);
  assert.equal(exports[0].ended,true);assert.equal(exports[0].schemaVersion,2);
  assert.equal(trace.exportTrace(),true);assert.equal(exports.length,2);
  trace.beginFrame(b,40);assert.equal(trace.snapshot().session,2);
  assert.equal(trace.snapshot().omitted,0);assert.equal(trace.snapshot().frames[0].intervalMs,null);
  b.finish();assert.equal(b.listenerCount(),0);assert.equal(exports.length,3);
}
runTraceTests(assert,createSwingTrace);
console.log('Swing trace checks passed');
