import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStartupGate } from '../src/startup.js';
import { readXrPerformanceOptions } from '../src/runtime/xr-performance.js';

function verifyDeferredStartup(source,createStartupGate,readXrPerformanceOptions,assert) {
  const off=Object.freeze({'debug.enabled':false});
  const on=Object.freeze({'debug.enabled':true});
  const settings={date:'1991-08-17',time:'09:00'};
  const noop=()=>{};
  for(const mode of ['webgl','canvas','failure','production-webgl','production-canvas']) {
    const production=mode.startsWith('production-');
    const canvasMode=mode.endsWith('canvas');
    const snapshot=production?off:on;
    const calls={context:0,renderer:0,clock:0,begin:0,input:0,listeners:0,frames:0};
    const canvas={getContext(){calls.context++;return canvasMode?null:{};},
      addEventListener(){calls.listeners++;}};
    const enter={addEventListener(){calls.listeners++;}};
    const document={getElementById:id=>({world:canvas,enter,status:{}}[id]),
      addEventListener(){calls.listeners++;}};
    const window={addEventListener(){calls.listeners++;}};
    const renderer=()=>{calls.renderer++;if(mode==='failure')throw Error('renderer failed');return noop;};
    const input=()=>{calls.input++;return {reset:noop};};
    const clock=()=>{calls.clock++;return {begin(time,epoch){calls.begin++;assert.equal(epoch,Date.UTC(1991,7,17,9)-Math.round(-73.5673*240000));}};};
    const names=['createRenderer','createFallback','createEarthTime','createStartupGate',
      'readXrPerformanceOptions','createForwardSwing','createEyeHeightCalibration','createRecenterGesture',
      'document','window','requestAnimationFrame','performance'];
    const createWorld=new Function(...names,source.replace(/^import .*;$/gm,'')
      .replace('export function createWorld','function createWorld')+'\nreturn createWorld;')(
      renderer,renderer,clock,createStartupGate,readXrPerformanceOptions,input,input,input,
      document,window,()=>++calls.frames,{now:()=>0});
    const runtime=createWorld();
    const idle={...calls};
    assert.deepEqual(idle,{context:0,renderer:0,clock:0,begin:0,input:0,listeners:0,frames:0});
    assert.equal(enter.disabled,true);
    assert.equal(runtime.isStarted(),false);
    assert.equal(runtime.getConfiguration(),null);
    assert.equal(runtime.getStartSettings(),null);
    assert.equal(runtime.debugTeleport(0,0),false);
    assert.equal(runtime.resetCameraCalibration(),false);
    for(const args of [[{},undefined,settings],[off,{heightMeters:0},settings],
      [off,undefined,{date:'1991-02-30',time:'09:00'}]]) {
      assert.equal(runtime.startGame(...args).ok,false);
      assert.deepEqual(calls,idle);
      assert.equal(runtime.isStarted(),false);
    }
    const result=runtime.startGame(snapshot,{heightMeters:1.8},settings);
    assert.equal(calls.context,1);
    assert.equal(calls.renderer,1);
    if(mode==='failure'){
      assert.deepEqual(result,{ok:false,reason:'renderer-unavailable'});
      assert.equal(runtime.isStarted(),false);
      assert.equal(runtime.getConfiguration(),null);
      assert.equal(runtime.getStartSettings(),null);
      assert.equal(calls.frames,0);
      assert.equal(calls.clock,0);
      assert.equal(calls.listeners,0);
      assert.equal(runtime.startGame(off,undefined,settings).ok,false);
      assert.equal(calls.context,1);
      assert.equal(enter.disabled,true);
    }else{
      assert.equal(result.ok,true);
      assert.equal(runtime.isStarted(),true);
      assert.equal(calls.clock,1);
      assert.equal(calls.begin,production?0:1);
      assert.equal(calls.input,3);
      assert.ok(calls.listeners>0);
      assert.equal(calls.frames,production?0:1);
      assert.equal(enter.disabled,canvasMode);
      assert.equal(runtime.startGame(off,undefined,settings).reason,'already-started');
      assert.equal(calls.frames,production?0:1);
      assert.equal(calls.renderer,1);
    }
  }
}
verifyDeferredStartup(readFileSync(new URL('../src/world.js',import.meta.url),'utf8'),
  createStartupGate,readXrPerformanceOptions,assert);
console.log('Deferred world startup checks passed');
