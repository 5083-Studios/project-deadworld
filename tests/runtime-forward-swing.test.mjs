import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createForwardSwing } from '../src/input/forward-swing.js';
import { createStartupGate } from '../src/startup.js';

// Exercise the real world coordinator with mocked browser, renderer and clock boundaries.
async function runRuntimeSwingTests(source,createForwardSwing,createStartupGate,assert) {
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
  const gl=new Proxy({},{get:()=>()=>true});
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
  const pose={transform:{matrix},views:[view,view]};
  const left={handedness:'left',gripSpace:{},gamepad:{mapping:'xr-standard',axes:[0,0,0,0],
    buttons:[{},{},{},{touched:true,pressed:false},{pressed:false},{pressed:false}]}};
  const right={handedness:'right',gripSpace:{},gamepad:{mapping:'xr-standard',axes:[0,0,0,0],
    buttons:[{},{},{},{touched:false,pressed:false},{pressed:false},{pressed:false}]}};
  let session,space,xrCallback,l=0,r=0,missing=false;
  function newSession(){
    space=events();
    return session={...events(),visibilityState:'visible',inputSources:[left,right],
      renderState:{},requestReferenceSpace:async()=>space,
      requestAnimationFrame:fn=>{xrCallback=fn;},updateRenderState(state){this.renderState=state;},
      async end(){await this.emit('end');}};
  }
  const navigator={xr:{requestSession:async()=>newSession()}};
  const XRWebGLLayer=class{getViewport(){return {x:0,y:0,width:100,height:100};}};
  const createWorld=new Function('createRenderer','createFallback','createEarthTime','createStartupGate','createForwardSwing',
    'document','window','navigator','XRWebGLLayer','requestAnimationFrame','cancelAnimationFrame','performance',
    source.replace(/^import .*;$/gm,'').replace('export function createWorld','function createWorld')+'\nreturn createWorld;')(
    ()=>value=>renders.push(value),()=>{throw Error('unexpected fallback');},createEarthTime,createStartupGate,createForwardSwing,
    document,window,navigator,XRWebGLLayer,fn=>{desktopFrame=fn;return 1;},noop,{now:()=>0});
  const runtime=createWorld();
  await enter.emit('click');assert(!session,'startup gate');
  assert(runtime.startGame(Object.freeze({'debug.enabled':true})).ok,'start');
  await enter.emit('click');
  function frame(time,tracked=true){
    const before=renders.length;
    xrCallback(time,{session,getViewerPose:()=>tracked?pose:null,getPose:grip=>missing?null:
      {transform:{position:{x:0,z:grip===left.gripSpace?l:r}}}});
    if(!tracked||session.visibilityState!=='visible')return;
    assert(renders.length===before+2,'two eyes');
    const a=renders[before],b=renders[before+1];
    check(Math.hypot(a.east-b.east,a.north-b.north),0,'same per-eye world position');
    return a;
  }
  const delta=(a,b)=>Math.hypot(a.east-b.east,a.north-b.north);
  let a=frame(0);
  l=.1;right.gamepad.axes[3]=-1;let b=frame(50);
  check(delta(a,b),.1,'one hand, conventional axes suppressed');
  right.gamepad.axes[3]=0;right.gamepad.buttons[3].touched=true;
  a=frame(100);l=.2;r=-.1;b=frame(150);check(delta(a,b),.1,'two hands not doubled');
  right.gamepad.buttons[3].touched=false;left.gamepad.buttons[3].touched=false;
  l=.3;a=frame(200);check(delta(b,a),0,'released');
  left.gamepad.axes[3]=-1;b=frame(250);check(delta(a,b),.07,'legacy stick');
  left.gamepad.axes[3]=0;left.gamepad.buttons[3].touched=true;
  a=frame(300);l=.4;b=frame(350);check(delta(a,b),.1,'re-touch');
  left.gamepad.buttons[4].pressed=true;l=.5;a=frame(400);check(delta(b,a),.1,'calendar pause still permits movement');assert(paused,'calendar paused');
  left.gamepad.buttons[4].pressed=false;
  right.gamepad.buttons[4].pressed=true;l=.6;b=frame(450);check(delta(a,b),0,'keypad precedence');
  right.gamepad.buttons[4].pressed=false;frame(500);
  right.gamepad.buttons[4].pressed=true;l=.7;a=frame(550);check(delta(b,a),0,'keypad close');
  right.gamepad.buttons[4].pressed=false;l=.8;b=frame(600);check(delta(a,b),0,'menu exit baseline');
  l=.9;a=frame(650);check(delta(b,a),.1,'menu recovery');
  await space.emit('reset');l=1;b=frame(700);check(delta(a,b),0,'recenter reset');
  await session.emit('visibilitychange');l=1.1;a=frame(750);check(delta(b,a),0,'visibility event reset');
  frame(800,false);l=1.2;b=frame(850);check(delta(a,b),0,'viewer recovery');
  missing=true;l=1.3;a=frame(900);missing=false;l=1.4;b=frame(950);check(delta(a,b),0,'grip recovery');
  l=1.5;a=frame(1150);check(delta(b,a),0,'frame gap');
  assert(runtime.debugTeleport(45,-73),'teleport');l=1.6;b=frame(1200);check(Math.hypot(b.east,b.north),0,'teleport baseline');
  const oldSession=session,oldSpace=space;await session.end();
  assert(oldSession.count('visibilitychange')===0&&oldSpace.count('reset')===0,'listener cleanup');
  await enter.emit('click');l=1.7;a=frame(1250);check(Math.hypot(a.east,a.north),0,'session restart baseline');
  await session.end();assert(typeof desktopFrame==='function','desktop scheduling restored');
}
await runRuntimeSwingTests(readFileSync(new URL('../src/world.js',import.meta.url),'utf8'),createForwardSwing,createStartupGate,(ok,label)=>assert.ok(ok,label));
console.log('Runtime forward swing integration checks passed');
