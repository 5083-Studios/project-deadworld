import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStartupGate } from '../src/startup.js';
import { readXrPerformanceOptions } from '../src/runtime/xr-performance.js';

async function verifyDeferredStartup(source,createStartupGate,readXrPerformanceOptions,assert) {
  const off=Object.freeze({'debug.enabled':false});
  const on=Object.freeze({'debug.enabled':true});
  const settings={date:'1991-08-17',time:'09:00'};
  const noop=()=>{};
  for(const mode of ['webgl','canvas','failure','production-webgl','production-canvas','webgl-rejected','webgl-abandoned']) {
    const production=mode.startsWith('production-');
    const canvasMode=mode.endsWith('canvas');
    const snapshot=production?off:on;
    const calls={context:0,renderer:0,clock:0,begin:0,input:0,listeners:0,frames:0};
    const canvas={getContext(){calls.context++;return canvasMode?null:{};},
      addEventListener(){calls.listeners++;}};
    const enter={addEventListener(){calls.listeners++;}};
    const document={getElementById:id=>({world:canvas,enter,status:{}}[id]),
      addEventListener(){calls.listeners++;}};
    const events=new Map();
    const window={addEventListener(type,fn){calls.listeners++;events.set(type,fn);},
      removeEventListener(type,fn){if(events.get(type)===fn)events.delete(type);}};
    let loads=0,sets=0,disposals=0,signal,resolveLoad,rejectLoad;
    const data=Object.freeze({atlas:{},catalog:{}});
    const load=options=>{loads++;signal=options.signal;return new Promise((resolve,reject)=>{resolveLoad=resolve;rejectLoad=reject;});};
    const renderer=()=>{calls.renderer++;if(mode==='failure')throw Error('renderer failed');return canvasMode?noop:Object.assign(()=>{}, {setVegetationData(value){assert.equal(value,data);sets++;},disposeVegetation(){disposals++;}});};
    const input=()=>{calls.input++;return {reset:noop};};
    const clock=()=>{calls.clock++;return {begin(time,epoch){calls.begin++;assert.equal(epoch,Date.UTC(1991,7,17,9)-Math.round(-73.5673*240000));}};};
    const names=['createRenderer','createFallback','createEarthTime','createStartupGate',
      'readXrPerformanceOptions','createForwardSwing','createEyeHeightCalibration','createRecenterGesture',
      'document','window','requestAnimationFrame','performance','loadLocalVegetation','AbortController','console'];
    const createWorld=new Function(...names,source.replace(/^import .*;$/gm,'')
      .replace('export function createWorld','function createWorld')+'\nreturn createWorld;')(
      renderer,renderer,clock,createStartupGate,readXrPerformanceOptions,input,input,input,
      document,window,()=>++calls.frames,{now:()=>0},load,AbortController,console);
    const runtime=createWorld();
    const idle={...calls};
    assert.deepEqual(idle,{context:0,renderer:0,clock:0,begin:0,input:0,listeners:0,frames:0});
    assert.equal(enter.disabled,true);
    assert.equal(runtime.isStarted(),false);
    assert.equal(loads,0);
    assert.equal(runtime.getConfiguration(),null);
    assert.equal(runtime.getStartSettings(),null);
    assert.equal(runtime.debugTeleport(0,0),false);
    assert.equal(runtime.resetCameraCalibration(),false);
    for(const args of [[{},undefined,settings],[off,{heightMeters:0},settings],
      [off,undefined,{date:'1991-02-30',time:'09:00'}]]) {
      assert.equal(runtime.startGame(...args).ok,false);
      assert.deepEqual(calls,idle);
      assert.equal(loads,0);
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
      assert.equal(loads,0);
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
      assert.equal(loads,canvasMode?0:1);
      assert.equal(sets,0);
      if(!canvasMode){
        const hide=events.get('pagehide');
        assert.equal(typeof hide,'function');
        hide({persisted:true});
        assert.equal(signal.aborted,false);
        if(mode==='webgl-abandoned')hide({persisted:false});
        if(mode==='webgl-rejected')rejectLoad(Error('test missing vegetation'));
        else resolveLoad(data);
        await Promise.resolve();await Promise.resolve();
        assert.equal(sets,mode==='webgl-abandoned'||mode==='webgl-rejected'?0:1);
        if(mode!=='webgl-abandoned')hide({persisted:false});
        assert.equal(signal.aborted,true);
        assert.equal(disposals,1);
        assert.equal(events.has('pagehide'),false);
      }
    }
  }
}
await verifyDeferredStartup(readFileSync(new URL('../src/world.js',import.meta.url),'utf8'),
  createStartupGate,readXrPerformanceOptions,assert);
console.log('Deferred world startup checks passed');
