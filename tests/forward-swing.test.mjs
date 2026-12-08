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
  side=.1;sample(300);check(diag.swingDistanceM,.1,'lateral movement yields horizontal travel');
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

function runLiveConfigurationTests(create,assert) {
  let configuration=null, time=0, z=0, y=-.75;
  const space={}, left={handedness:'left',gripSpace:{},gamepad:{mapping:'xr-standard',buttons:[{},{},{},{touched:true,pressed:false}],axes:[0,0,0,0]}};
  const frame={session:{visibilityState:'visible',inputSources:[left]},getPose:()=>({transform:{position:{x:0,y,z}}})};
  const pose={transform:{matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}};
  const detector=create(()=>configuration);
  const diag={};
  const sample=(delta=0,ms=20)=>{z+=delta;time+=ms;return detector.sample(frame,space,pose,time,true,diag);};
  const update=patch=>configuration=Object.freeze({...configuration,...patch});
  sample();
  for(let i=0;i<12;i++)sample(.04);
  const oldGain=diag.gain;
  update({'input.run_response':120});
  assert(sample(.04).distance>0,'live edit retains tracking history');
  assert(diag.gain>oldGain,'higher response increases gain');
  update({'input.sprint_speed':7});
  for(let i=0;i<30;i++){
    assert(sample(i%20<10?.06:-.06).distance<=7*.02+1e-9,'live sprint cap');
    assert(diag.outputSpeedMps<=7+1e-9,'live internal velocity cap');
  }
  update({'input.smoothness':140});
  sample(.06);
  assert(diag.fadeMs>1000,'upper smoothness increases swing fade');
  update({'input.smoothness':85});
  sample(.06);
  assert(diag.fadeMs<=1020+1e-9,'lower smoothness bounds swing fade');
  // Quiet hands outside the waist still engage confirmed braking.
  y=-.3;sample();
  update({'input.stop_response':125});
  for(let i=0;i<6;i++)sample();
  assert(diag.quietBraking,'higher stopping response engages after 112 ms');
  update({'input.smoothness':80});
  let rejected=false;
  try{sample();}catch(error){rejected=error instanceof RangeError;}
  assert(rejected,'invalid live smoothness rejected');
  update({'input.smoothness':100});
  detector.reset();
  assert(sample().distance===0,'reset clears motion after live edits');
}

runLiveConfigurationTests(createForwardSwing,(condition,label)=>assert.ok(condition,label));

function runDirectionalTests(create,assert){
  const space={}, hand=(handedness,touched)=>({handedness,gripSpace:{},gamepad:{mapping:'xr-standard',buttons:[{},{},{},{touched,pressed:false}],axes:[0,0,0,0]}});
  const left=hand('left',true),right=hand('right',false);
  const positions=new Map([[left.gripSpace,{x:0,y:-.75,z:0}],[right.gripSpace,{x:0,y:-.75,z:0}]]);
  const gripMatrix=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  const frame={session:{visibilityState:'visible',inputSources:[left,right]},getPose:g=>({transform:{position:positions.get(g),matrix:gripMatrix}})};
  const detector=create();let now=0,yaw=0;const diag={};
  const sample=()=>detector.sample(frame,space,{transform:{matrix:[1,0,0,0,0,1,0,0,Math.sin(yaw),0,Math.cos(yaw),0,0,0,0,1]}},now+=50,true,diag);
  const change=(hand,x,z)=>{const p=positions.get(hand.gripSpace);p.x+=x;p.z+=z;};
  const reset=(two=false)=>{detector.reset();right.gamepad.buttons[3].touched=two;sample();};
  const near=(a,b)=>Math.abs(a-b)<1e-9;
  sample();change(left,0,-.1);let a=sample();
  assert(a.dz<0&&near(a.dx,0),'forward stroke');
  change(left,0,.1);a=sample();assert(a.dz<0&&near(a.dx,0),'return preserves travel');
  yaw=Math.PI/2;change(left,0,-.1);a=sample();assert(a.dz<0&&near(a.dx,0),'head turn does not redirect');
  reset();change(left,.1,0);a=sample();assert(a.dx>0&&near(a.dz,0),'right strafe independent of head');
  change(left,-.1,0);a=sample();assert(a.dx>0&&near(a.dz,0),'sideways return preserves travel');
  reset();change(left,-.1,0);a=sample();assert(a.dx<0&&near(a.dz,0),'left strafe');
  reset();change(left,.07,-.07);a=sample();assert(a.dx>0&&near(a.dx,-a.dz),'diagonal equal components');
  reset(true);change(left,0,-.1);change(right,0,.1);a=sample();
  assert(a.dz<0&&near(a.dx,0),'alternating fore/aft arms share forward direction');
  change(left,0,.1);change(right,0,-.1);a=sample();
  assert(a.dz<0&&near(a.dx,0),'alternating return phase does not cancel');
  reset(true);change(left,.1,0);change(right,-.1,0);a=sample();
  assert(near(a.distance,0)&&diag.opposingCancellation,'opposite lateral forward axes cancel');
  change(left,-.1,0);change(right,.1,0);a=sample();
  assert(near(a.distance,0),'opposite lateral return strokes cancel');
  reset(true);change(left,.1,0);change(right,0,-.1);a=sample();
  assert(a.dx>0&&near(a.dx,-a.dz),'two perpendicular forward commands average diagonally');
  reset(true);change(left,.1,0);change(right,-.05,0);a=sample();
  assert(a.dx>0&&near(a.dz,0),'unequal opposition moves along stronger resultant');
  reset();change(left,0,-.1);sample();
  for(let i=0;i<10;i++){change(left,.1,0);a=sample();}
  assert(a.dx>0&&Math.abs(a.dx)>Math.abs(a.dz)*3,'change swing axis while moving');
  a=sample();assert(a.dx>0&&Math.abs(a.dx)>Math.abs(a.dz)*3,'no-motion tail retains heading');
  for(let i=0;i<10;i++)a=sample();
  assert(near(a.distance,0),'quiet braking stops vector');
  change(left,.1,0);sample();left.gamepad.buttons[3].touched=false;a=sample();
  assert(!a.active&&near(a.dx,0)&&near(a.dz,0),'release clears both components');
}
runDirectionalTests(createForwardSwing,(condition,label)=>assert.ok(condition,label));
console.log('Directional swing checks passed');
