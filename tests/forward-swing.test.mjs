import assert from 'node:assert/strict';
import { createForwardSwing } from '../src/input/forward-swing.js';

function runForwardSwingTests(create,assert) {
  const space = {}, left = {handedness:'left',gripSpace:{},gamepad:{mapping:'xr-standard',buttons:[{},{},{},{touched:true,pressed:false}],axes:[0,0,0,0]}};
  const right = {handedness:'right',gripSpace:{},gamepad:{mapping:'xr-standard',buttons:[{},{},{},{touched:false,pressed:false}],axes:[0,0,0,0]}};
  let headX=0,headZ=0,headYaw=0,l=0,r=0,side=0,missing=false,emulated=false;
  const frame={session:{visibilityState:'visible',inputSources:[left,right]},getPose(grip){
    if(missing&&grip===left.gripSpace)return null;
    return {emulatedPosition:emulated,transform:{position:{x:headX+side,z:headZ+(grip===left.gripSpace?l:r)}}};
  }};
  const detector=create();
  let diag={};
  const sample=(t,enabled=true,reference=space)=>{
    diag={};
    return detector.sample(frame,reference,{transform:{matrix:[0,0,0,0,0,0,0,0,Math.sin(headYaw),0,Math.cos(headYaw),0,headX,0,headZ,1]}},t,enabled,diag);
  };
  const check=(value,expected,label)=>assert(Math.abs(value-expected)<1e-9,label);
  check(sample(0).distance,0,'first sample');
  l=.1;sample(50);check(diag.swingDistanceM,.1,'single forward half swing');
  l=0;sample(100);check(diag.swingDistanceM,.1,'single reverse half swing');
  right.gamepad.buttons[3].touched=true;sample(150);
  l=.1;r=-.1;sample(200);check(diag.swingDistanceM,.1,'opposite swings not doubled');
  headX=.1;headZ=.1;sample(250);check(diag.swingDistanceM,0,'head translation alone yields no raw travel');
  side=.1;sample(300);check(diag.swingDistanceM,0,'lateral movement yields no raw travel');
  l+=.001;sample(350);check(diag.swingDistanceM,0,'noise rejection');
  left.gamepad.buttons[3].touched=false;right.gamepad.buttons[3].touched=false;l+=.1;r-=.1;
  const released=sample(400);assert(!released.active,'release gate');check(released.distance,0,'release stop');
  left.gamepad.buttons[3].touched=true;check(sample(450).distance,0,'re-touch baseline');
  left.gamepad.buttons[3].pressed=true;assert(!sample(500).active,'click cancels');
  left.gamepad.buttons[3].pressed=false;left.gamepad.axes[2]=.5;assert(!sample(550).active,'tilt cancels');
  left.gamepad.axes[2]=0;sample(600);l+=.1;missing=true;check(sample(650).distance,0,'tracking loss');
  missing=false;check(sample(700).distance,0,'tracking recovery baseline');
  emulated=true;l+=.1;check(sample(750).distance,0,'emulated pose rejected');emulated=false;check(sample(800).distance,0,'emulated recovery');
  l+=.1;check(sample(1000).distance,0,'frame gap');
  l+=1;check(sample(1050).distance,0,'tracking jump');
  l+=.1;check(sample(1100,false).distance,0,'menu disabled');
  check(sample(1150).distance,0,'menu exit baseline');
  frame.session.visibilityState='visible-blurred';l+=.1;check(sample(1200).distance,0,'blur');
  frame.session.visibilityState='visible';check(sample(1250).distance,0,'focus recovery baseline');
  frame.session.inputSources=[right];check(sample(1300).distance,0,'disconnect');
  frame.session.inputSources=[left,right];check(sample(1350).distance,0,'reconnect');
  detector.reset();l+=.1;check(sample(1400).distance,0,'explicit reset');
  l+=.1;check(sample(1450,true,{}).distance,0,'reference change');
}

runForwardSwingTests(createForwardSwing,(condition,label)=>assert.ok(condition,label));
console.log('Forward swing checks passed');
