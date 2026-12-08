import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createForwardSwing } from '../src/input/forward-swing.js';
import { createStartupGate } from '../src/startup.js';
import { standingEyeHeightMeters, createEyeHeightCalibration } from '../src/input/eye-height.js';
import { createRecenterGesture, confirmRecenter } from '../src/input/recenter-gesture.js';
import * as xr from '../src/runtime/xr-performance.js';

// Exercise the real world coordinator with mocked browser, renderer and clock boundaries.
async function runRuntimeSwingTests(source,createForwardSwing,createStartupGate,standingEyeHeightMeters,createEyeHeightCalibration,assert) {
  const check=(actual,expected,label)=>assert(Math.abs(actual-expected)<1e-8,label+': '+actual);
  const events=()=>{
    const listeners=new Map();
    return {
      addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);},
      removeEventListener(type,fn){listeners.get(type)?.delete(fn);},
      async emit(type,event={}){for(const fn of [...(listeners.get(type)||[])])await fn(event);},
      count(type){return listeners.get(type)?.size||0;}
    };
  };
  const noop=()=>{};
  const gl=new Proxy({getParameter:()=>[0,0,100,100]},{get:(target,key)=>target[key]??(()=>true)});
  const canvas={...events(),getContext:()=>gl,clientWidth:100,clientHeight:100};
  const enter={...events()},status={};
  const document={...events(),getElementById:id=>({world:canvas,enter,status}[id]||null),
    createElement:()=>({getContext:()=>new Proxy({},{get:()=>noop})})};
  const window=events(), renders=[];
  let paused=true, desktopFrame;
  const createEarthTime=()=>({begin(){paused=false;},isPaused:()=>paused,
    togglePause(){paused=!paused;},now:()=>new Date('1989-01-01T21:00:00Z'),
    local:()=>({clock:'12:00',date:'Jan 1',day:1,maxDay:365}),refresh:noop});
  const matrix=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  const view={projectionMatrix:matrix,transform:{matrix,inverse:{matrix}}};
  const secondEyeMatrix=matrix.slice();
  const secondEye={...view,transform:{matrix:secondEyeMatrix,inverse:{matrix:secondEyeMatrix}}};
  const pose={transform:{matrix},views:[view,secondEye]};
  function headHeight(y){matrix[13]=y;secondEyeMatrix[13]=y+.01;}
  headHeight(2.25);
  const left={handedness:'left',gripSpace:{},gamepad:{mapping:'xr-standard',axes:[0,0,0,0],
    buttons:[{},{},{},{touched:true,pressed:false},{pressed:false},{pressed:false}]}};
  const right={handedness:'right',gripSpace:{},gamepad:{mapping:'xr-standard',axes:[0,0,0,0],
    buttons:[{},{},{},{touched:false,pressed:false},{pressed:false},{pressed:false}]}};
  let session,space,xrCallback,l=0,r=0,missing=false,localOnly=false;
  function newSession(){
    space=events();
    return session={...events(),visibilityState:'visible',inputSources:[left,right],
      renderState:{},requestReferenceSpace:async type=>{if(localOnly&&type==='local-floor')throw Error('no floor space');return space;},
      requestAnimationFrame:fn=>{xrCallback=fn;},updateRenderState(state){this.renderState=state;},
      async end(){await this.emit('end');}};
  }
  const navigator={xr:{requestSession:async()=>newSession()}};
  const XRWebGLLayer=class{getViewport(){return {x:0,y:0,width:100,height:100};}};
  const renderer=value=>renders.push(value);
  renderer.prepareGeometryFrame=()=>({mode:'mesh'});
  const createWorld=new Function('createRenderer','createFallback','createEarthTime','createStartupGate','createForwardSwing','standingEyeHeightMeters','createEyeHeightCalibration',
    'createRecenterGesture','confirmRecenter','readXrPerformanceOptions','createXrLayer','createXrPerformanceMonitor','createPerformanceReport','downloadPerformanceReport','geometryDepthRange','geometryProjection','geometryEye','clearGeometryDepth',
    'document','window','navigator','XRWebGLLayer','requestAnimationFrame','cancelAnimationFrame','performance','console',
    source.replace(/^import .*;$/gm,'').replace('export function createWorld','function createWorld')+'\nreturn createWorld;')(
    ()=>renderer,()=>{throw Error('unexpected fallback');},createEarthTime,createStartupGate,createForwardSwing,standingEyeHeightMeters,createEyeHeightCalibration,
    createRecenterGesture,confirmRecenter,()=>xr.readXrPerformanceOptions(''),(session,gl,options)=>xr.createXrLayer(session,gl,options,XRWebGLLayer),
    xr.createXrPerformanceMonitor,xr.createPerformanceReport,xr.downloadPerformanceReport,xr.geometryDepthRange,xr.geometryProjection,xr.geometryEye,xr.clearGeometryDepth,
    document,window,navigator,XRWebGLLayer,fn=>{desktopFrame=fn;return 1;},noop,{now:()=>0},console);
  const runtime=createWorld();
  await enter.emit('click');assert(!session,'startup gate');
  assert(runtime.startGame(Object.freeze({'debug.enabled':true}),{heightMeters:2.1}).ok,'start');
  await enter.emit('click');
  function frame(time,tracked=true){
    const before=renders.length;
    xrCallback(time,{session,getViewerPose:()=>tracked?pose:null,getPose:grip=>missing?null:
      {transform:{position:{x:0,z:grip===left.gripSpace?l:r}}}});
    if(!tracked||session.visibilityState!=='visible')return;
    assert(renders.length===before+2,'two eyes');
    const a=renders[before],b=renders[before+1];
    check(Math.hypot(a.east-b.east,a.north-b.north),0,'same per-eye world position');
    assert(Math.abs(a.height-b.height+.01)<1e-6,'preserved stereo vertical difference');
    assert(Math.abs(a.height-a.transform[13])<1e-8,'camera and renderer heights agree');
    return a;
  }
  const delta=(a,b)=>Math.hypot(a.east-b.east,a.north-b.north);
  let a=frame(0);
  assert(Math.abs(a.height-1.98)<1e-6,'custom character height calibrated');
  l=.1;right.gamepad.axes[3]=-1;let b=frame(50);
  const gain=2+Math.expm1(.8)/Math.expm1(3.2),tau=.20+.08*(gain-2)/8;
  const firstSwing=2*gain*(.05-tau*(-Math.expm1(-.05/tau)));
  check(delta(a,b),firstSwing,'one hand, conventional axes suppressed');
  right.gamepad.axes[3]=0;right.gamepad.buttons[3].touched=true;
  a=frame(100);l=.2;r=-.1;b=frame(150);assert(delta(a,b)>0&&delta(a,b)<.25,'two hands produce bounded forward travel');
  right.gamepad.buttons[3].touched=false;left.gamepad.buttons[3].touched=false;
  l=.3;a=frame(200);check(delta(b,a),0,'released');
  left.gamepad.axes[3]=-1;b=frame(250);check(delta(a,b),.07,'legacy stick');
  left.gamepad.axes[3]=0;left.gamepad.buttons[3].touched=true;
  a=frame(300);l=.4;b=frame(350);check(delta(a,b),firstSwing,'re-touch');
  left.gamepad.buttons[4].pressed=true;l=.5;a=frame(400);assert(delta(b,a)>0&&delta(b,a)<.25,'calendar pause still permits movement');assert(paused,'calendar paused');
  left.gamepad.buttons[4].pressed=false;
  right.gamepad.buttons[4].pressed=true;l=.6;b=frame(450);check(delta(a,b),0,'keypad precedence');
  right.gamepad.buttons[4].pressed=false;frame(500);
  right.gamepad.buttons[4].pressed=true;l=.7;a=frame(550);check(delta(b,a),0,'keypad close');
  right.gamepad.buttons[4].pressed=false;l=.8;b=frame(600);check(delta(a,b),0,'menu exit baseline');
  l=.9;a=frame(650);check(delta(b,a),firstSwing,'menu recovery');
  await space.emit('reset');l=1;b=frame(700);check(delta(a,b),0,'recenter reset');
  await session.emit('visibilitychange');l=1.1;a=frame(750);check(delta(b,a),0,'visibility event reset');
  frame(800,false);headHeight(1.85);l=1.2;b=frame(850);check(delta(a,b),0,'viewer recovery');
  assert(Math.abs(b.height-1.58)<1e-6,'crouch survives lost tracking');
  headHeight(2.25);
  missing=true;l=1.3;a=frame(900);missing=false;l=1.4;b=frame(950);check(delta(a,b),0,'grip recovery');
  l=1.5;a=frame(1150);check(delta(b,a),0,'frame gap');
  assert(runtime.debugTeleport(45,-73),'teleport');l=1.6;b=frame(1200);check(Math.hypot(b.east,b.north),0,'teleport baseline');
  const oldSession=session,oldSpace=space;await session.end();
  assert(oldSession.count('visibilitychange')===0&&oldSpace.count('reset')===0,'listener cleanup');
  localOnly=true;headHeight(.2);await enter.emit('click');l=1.7;a=frame(1250);check(Math.hypot(a.east,a.north),0,'session restart baseline');
  assert(Math.abs(a.height-1.98)<1e-6,'local fallback calibrates without double offset');
  headHeight(-.2);a=frame(1300);assert(Math.abs(a.height-1.58)<1e-6,'local fallback preserves crouch');
  await session.end();assert(typeof desktopFrame==='function','desktop scheduling restored');
}
await runRuntimeSwingTests(readFileSync(new URL('../src/world.js',import.meta.url),'utf8'),createForwardSwing,createStartupGate,standingEyeHeightMeters,createEyeHeightCalibration,(ok,label)=>assert.ok(ok,label));
console.log('Runtime forward swing integration checks passed');
