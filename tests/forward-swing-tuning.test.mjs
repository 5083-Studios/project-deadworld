import assert from 'node:assert/strict';
import { createForwardSwing } from '../src/input/forward-swing.js';

function runTuningTests(assert,createForwardSwing){
  const space={}, left={handedness:'left',gripSpace:{},gamepad:{mapping:'xr-standard',
    buttons:[{},{},{},{touched:true,pressed:false}],axes:[0,0,0,0]}};
  let z=0,missing=false,emulated=false;
  const pose={transform:{matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,1.65,0,1]}};
  const frame={session:{visibilityState:'visible',inputSources:[left]},
    getPose:()=>missing?null:{emulatedPosition:emulated,transform:{position:{x:0,z}}}};
  const d=createForwardSwing();
  const sample=(time,enabled=true,ref=space)=>{const diag={};const result=d.sample(frame,ref,pose,time,enabled,diag);return {...result,...diag};};
  const close=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-8,label);
  function begin(){d.reset();z=0;left.gamepad.buttons[3].touched=true;left.gamepad.buttons[3].pressed=false;
    left.gamepad.axes[2]=0;missing=false;emulated=false;frame.session.visibilityState='visible';frame.session.inputSources=[left];sample(0);}
  begin();z=.05;let a=sample(50);
  close(a.distance,.075,'1.5x normal walk');
  close(a.swingDistanceM,.05,'raw diagnostic stays raw');
  close(a.gain,1.5,'walking gain');
  close(a.fadeMs,100,'walking fade');
  let b=sample(100),c=sample(150);
  close(b.distance,.05625,'first 50 ms tail');
  close(c.distance,.01875,'second 50 ms tail');
  close(sample(200).distance,0,'walk tail ends');
  close(b.distance+c.distance,.075,'bounded linear tail integral');
  begin();z=.05;sample(50);let tail=0;
  for(let t=60;t<=150;t+=10)tail+=sample(t).distance;
  close(tail,.075,'tail frame-rate independent');
  begin();for(let i=1;i<=9;i++){z=i*.1;a=sample(i*50);}
  close(a.strokeAmplitudeM,.9,'wide stroke detected');
  close(a.gain,2.1,'wide stroke run gain');
  close(a.fadeMs,200,'running fade');
  close(a.distance,.21,'longer stride at equal instantaneous speed');
  z=.8;b=sample(500);close(b.gain,2.1,'run persists through reversal');
  tail=0;for(let t=550;t<=700;t+=50)tail+=sample(t).distance;
  close(tail,.42,'longer run tail');
  close(sample(750).distance,0,'run stops');
  z=.75;a=sample(800);close(a.gain,1.5,'return to walking after idle');
  begin();for(let i=1;i<=7;i++){z=i*.1;a=sample(i*50);}
  close(a.gain,1.7,'smooth intermediate stride gain');
  close(a.fadeMs,100+100/3,'smooth intermediate fade');
  begin();z=.05;sample(50);z=.1;a=sample(100);
  close(a.distance,.075,'constant input no extra tail');
  for(const [label,interrupt] of [
    ['thumb release',()=>{left.gamepad.buttons[3].touched=false;}],
    ['click',()=>{left.gamepad.buttons[3].pressed=true;}],
    ['tilt',()=>{left.gamepad.axes[2]=.5;}],
    ['missing grip',()=>{missing=true;}],
    ['emulated grip',()=>{emulated=true;}],
    ['disconnect',()=>{frame.session.inputSources=[];}],
    ['visibility loss',()=>{frame.session.visibilityState='hidden';}],
    ['tracking jump',()=>{z+=2;}],
    ['reset',()=>{d.reset();}]
  ]){
    begin();z=.05;sample(50);interrupt();close(sample(100).distance,0,label+' cancels tail');
  }
  begin();z=.05;sample(50);close(sample(100,false).distance,0,'menu cancels tail');
  begin();z=.05;sample(50);close(sample(200).distance,0,'gap cancels tail');
  begin();z=.05;sample(50);close(sample(100,true,{}).distance,0,'space change cancels tail');
}
runTuningTests(assert,createForwardSwing);
console.log('Swing tuning checks passed');
