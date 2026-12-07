import assert from 'node:assert/strict';
import { createForwardSwing } from '../src/input/forward-swing.js';
import { createSwingTrace } from '../src/input/swing-trace.js';

function runTraceTests(assert,createForwardSwing,createSwingTrace){
  const handlers=new Set(), reports=[];
  const session={visibilityState:'visible',inputSources:[],
    addEventListener(type,fn){if(type==='end')handlers.add(fn);},
    removeEventListener(type,fn){if(type==='end')handlers.delete(fn);}};
  const trace=createSwingTrace({limit:2,releaseId:'test',download:report=>reports.push(report)});
  assert.equal(trace.snapshot(),null);
  assert.equal(trace.exportTrace(),false);
  const row=trace.beginFrame(session,0);row.appliedM=.1;
  assert.equal(row.intervalMs,null);
  assert.equal(handlers.size,1);
  assert.equal(trace.beginFrame(session,20).intervalMs,20);
  assert.equal(trace.beginFrame(session,40),null);
  assert.equal(trace.snapshot().omitted,1);
  assert.equal(trace.snapshot().frames.length,2);
  assert.equal(trace.exportTrace(),true);
  assert.equal(reports.length,1);
  for(const end of [...handlers])end();
  assert.equal(handlers.size,0);
  assert.equal(reports.length,2);
  assert.equal(reports[1].ended,true);
  assert.equal(reports[1].frames[0].appliedM,.1);
  assert.equal(trace.beginFrame(session,100).intervalMs,null);
  assert.equal(trace.snapshot().session,2);
  assert.equal(trace.snapshot().omitted,0);
  assert.equal(trace.snapshot().frames.length,1);
  for(const end of [...handlers])end();
  assert.equal(handlers.size,0);
  assert.throws(()=>createSwingTrace({limit:0}),RangeError);

  const plain=createForwardSwing(),instrumented=createForwardSwing();
  const space={}, hand={handedness:'left',profiles:['oculus-touch-v3'],gripSpace:{},
    gamepad:{mapping:'xr-standard',axes:[0,0,0,0],buttons:[{},{},{},{touched:true,pressed:false}]}};
  session.inputSources=[hand];
  let z=0,missing=false,emulated=false,queryCount=0;
  const frame={session,getPose(){queryCount++;return missing?null:{emulatedPosition:emulated,transform:{position:{x:0,z}}};}};
  const pose={transform:{matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,1.65,0,1]}};
  function sample(t,enabled=true){
    const diag={};
    const a=plain.sample(frame,space,pose,t,enabled),b=instrumented.sample(frame,space,pose,t,enabled,diag);
    assert.deepEqual(a,b);
    return diag;
  }
  let d=sample(0);assert.equal(d.hands[0].reason,'baseline');
  z=.1;d=sample(50);assert.equal(d.hands[0].reason,'accepted');assert.equal(d.swingDistanceM,.1);
  z=.1001;d=sample(100);assert.equal(d.hands[0].reason,'below-noise');
  hand.gamepad.buttons[3].touched=false;queryCount=0;d=sample(150);
  assert.equal(d.hands[0].reason,'not-touched');assert.equal(queryCount,1);assert.ok(d.hands[0].relativeXZ);
  hand.gamepad.buttons[3].touched=true;hand.gamepad.axes[2]=.2;d=sample(200);assert.equal(d.hands[0].reason,'tilted');
  hand.gamepad.axes[2]=0;hand.gamepad.buttons[3].pressed=true;d=sample(250);assert.equal(d.hands[0].reason,'pressed');
  hand.gamepad.buttons[3].pressed=false;missing=true;d=sample(300);assert.equal(d.hands[0].reason,'missing-grip-pose');
  missing=false;emulated=true;d=sample(350);assert.equal(d.hands[0].reason,'emulated-grip');
  emulated=false;sample(400);z=1;d=sample(450);assert.equal(d.hands[0].reason,'tracking-jump');
  z=1.1;d=sample(650);assert.equal(d.baseline,'frame-gap');assert.equal(d.hands[0].reason,'baseline');
  d=sample(700,false);assert.equal(d.detectorStatus,'input-blocked');
  d=sample(750);assert.equal(d.baseline,'new');
  session.visibilityState='visible-blurred';d=sample(800);assert.equal(d.detectorStatus,'not-visible');
}
runTraceTests(assert,createForwardSwing,createSwingTrace);
console.log('Locomotion diagnostic checks passed');
