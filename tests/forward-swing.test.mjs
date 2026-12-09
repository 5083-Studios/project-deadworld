import assert from 'node:assert/strict';
import { createForwardSwing } from '../src/input/forward-swing.js';

function runForwardSwingTests(create,assert) {
  const space = {}, left = {handedness:'left',gripSpace:{},targetRaySpace:{},gamepad:{mapping:'xr-standard',buttons:[{},{},{},{touched:true,pressed:false}],axes:[0,0,0,0]}};
  const right = {handedness:'right',gripSpace:{},targetRaySpace:{},gamepad:{mapping:'xr-standard',buttons:[{},{},{},{touched:false,pressed:false}],axes:[0,0,0,0]}};
  let headX=0,headZ=0,headYaw=0,l=0,r=0,side=0,missing=false,emulated=false;
  const frame={session:{visibilityState:'visible',inputSources:[left,right]},getPose(grip){
    if(missing&&grip===left.gripSpace)return null;
    return {emulatedPosition:emulated,transform:{matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],position:{x:headX+side,z:headZ+(grip===left.gripSpace?l:r)}}};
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

function runLiveConfigurationTests(create,assert) {
  let configuration=null, time=0, z=0, y=-.75;
  const space={}, left={handedness:'left',gripSpace:{},targetRaySpace:{},gamepad:{mapping:'xr-standard',buttons:[{},{},{},{touched:true,pressed:false}],axes:[0,0,0,0]}};
  const frame={session:{visibilityState:'visible',inputSources:[left]},getPose:()=>({transform:{matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],position:{x:0,y,z}}})};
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

function runPointingTests(create,assert){
  const space={}, make=handedness=>({handedness,gripSpace:{},targetRaySpace:{},gamepad:{mapping:'xr-standard',buttons:[{},{},{},{touched:true,pressed:false}],axes:[0,0,0,0]}});
  const left=make('left'),right=make('right');
  const hands=[left,right],data=hands.map(()=>({x:0,y:-.3,z:0,yaw:0,pitch:0,lost:false}));
  let headYaw=0,time=0;
  const matrix=(yaw,pitch=0)=>[1,0,0,0,0,1,0,0,-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch),0,0,0,0,1];
  const frame={session:{visibilityState:'visible',inputSources:hands},getPose(g){
    const i=hands.findIndex(h=>g===h.gripSpace||g===h.targetRaySpace),p=data[i];
    if(g===hands[i].targetRaySpace)return p.lost?null:{transform:{matrix:matrix(p.yaw,p.pitch)}};
    return {transform:{position:p}};
  }};
  let configuration=null;
  const detector=create(()=>configuration);const diag={};
  const sample=()=>detector.sample(frame,space,{transform:{matrix:matrix(headYaw)}},time+=50,true,diag);
  const near=(a,b)=>Math.abs(a-b)<1e-8;
  const reset=(yaw=0,two=true)=>{detector.reset();right.gamepad.buttons[3].touched=two;for(const p of data){p.yaw=yaw;p.pitch=0;p.lost=false;}sample();};
  const swing=(dx,dz)=>{data[0].x+=dx;data[0].z+=dz;data[1].x-=dx;data[1].z-=dz;return sample();};
  reset();let a=swing(0,-.1);assert(a.distance>0&&near(a.heading,0),'normal alternating gait');
  a=swing(0,.1);assert(a.distance>0&&near(a.heading,0),'return stroke maintains aim');
  headYaw=Math.PI/2;a=swing(0,-.1);assert(a.distance>0&&near(a.heading,0),'head turn does not steer or change pace axis');
  reset(Math.PI/2);a=swing(.1,0);assert(a.distance>0&&near(a.heading,Math.PI/2),'sideways pointing strafe');
  a=swing(-.1,0);assert(a.distance>0&&near(a.heading,Math.PI/2),'sideways alternating return');
  reset(-Math.PI/2);a=swing(-.1,0);assert(a.distance>0&&near(a.heading,-Math.PI/2),'left pointing');
  reset(Math.PI/4);a=swing(.07,-.07);assert(a.distance>0&&near(a.heading,Math.PI/4),'diagonal pointing');
  data[0].pitch=data[1].pitch=Math.PI/2;a=swing(-.07,.07);assert(a.distance>0&&near(a.heading,Math.PI/4),'vertical ray retains last reliable yaw');
  reset(0);data[1].yaw=Math.PI; a=swing(0,-.1);assert(a.distance===0&&a.heading===null,'opposite rays cancel');
  reset(0);data[0].yaw=data[1].yaw=Math.PI/2;for(let i=0;i<45;i++)a=swing(i%2?.1:-.1,0);
  assert(a.distance>0&&Math.abs(a.heading-Math.PI/2)<.04,'steers smoothly while swinging');
  const before=a.heading;data[0].yaw=data[1].yaw=0;a=sample();assert(near(a.heading,before),'stationary fade holds last heading');
  for(let i=0;i<12;i++)a=sample();assert(a.distance===0,'quiet stop preserved');
  // Full lateral compensation is referenced to the initial head azimuth, not live gaze.
  headYaw=0;reset(Math.PI/2);a=swing(.1,0);
  assert(near(diag.lateralCompensation,1.5)&&near(diag.strokeAmplitudeM,.15),'side stroke compensation');
  headYaw=Math.PI/2;a=swing(-.1,0);assert(near(diag.lateralCompensation,1.5),'head turn does not change lateral compensation');
  headYaw=0;reset(Math.PI/4);a=swing(.07,-.07);assert(near(diag.lateralCompensation,1.25),'diagonal compensation');
  reset(0);for(let i=0;i<24;i++)a=swing(0,i%12<6?-.1:.1);
  assert(diag.outputSpeedMps>5,'running before wrist oscillation');
  for(let i=0;i<24;i++){data[0].yaw=data[1].yaw=(i%4<2?1:-1)*.35;a=swing(0,i%12<6?-.1:.1);assert(Math.abs(a.heading)<.01,'short alternating wrist excursions do not steer sprint');}
  // Reproduce the recorded backswing: stale left yaw -124°, nearly vertical
  // left ray, near-horizontal right ray straight ahead. No lurch permitted.
  reset(0);for(let i=0;i<24;i++)a=swing(0,i%12<6?-.1:.1);
  data[0].yaw=-124*Math.PI/180;data[0].pitch=Math.acos(.21);
  for(let i=0;i<12;i++){a=swing(0,i%12<6?-.1:.1);assert(Math.abs(a.heading)<.01,'steep left return ray cannot steer');}
  assert(diag.hands[0].aimExcluded&&diag.hands[0].aimWeight===0,'no stale ray vote');
  data[0].pitch=Math.acos(.50);data[0].yaw=-.7;
  data[1].yaw=0;data[1].pitch=0;
  a=swing(0,-.1);assert(diag.hands[0].aimWeight<diag.hands[1].aimWeight,'steeper fresh ray weighted less');
  // Full-range sprint: one returning wrist stays off-axis longer than the
  // old persistence threshold, even while its ray remains reasonably flat.
  for(const side of [0,1]){
    reset(0);let travel=0;
    for(let i=0;i<48;i++)a=swing(0,i%16<8?-.1:.1);
    assert(diag.sprintGuard&&diag.outputSpeedMps>6,'wide sprint guard engaged');
    data[side].yaw=(side===0?-1:1)*Math.PI/3;
    data[side].pitch=Math.acos(.8);
    for(let i=0;i<16;i++){
      a=swing(0,i%16<8?-.1:.1);travel+=a.distance;
      assert(Math.abs(a.heading)<.01,'sustained one-wrist deviation cannot steer wide sprint');
      assert(!diag.sprintTurnSupported,'bilateral evidence absent');
    }
    assert(travel>4,'guard does not stop sprint pace');
    data[side].pitch=Math.acos(.2);data[1-side].yaw=.6;
    for(let i=0;i<8;i++){
      a=swing(0,i%16<8?-.1:.1);
      assert(Math.abs(a.heading)<.01,'one fresh ray cannot redirect two-hand sprint');
    }
    // Both hands intentionally turn together. The longer confirmation must
    // still allow actual changes of direction without releasing the controls.
    data[0].pitch=data[1].pitch=0;data[0].yaw=data[1].yaw=.65;
    for(let i=0;i<24;i++)a=swing(0,i%16<8?-.1:.1);
    assert(a.heading>.35&&a.distance>0,'sustained bilateral sprint turn remains possible');
  }
  reset(0,false);
  for(let i=0;i<48;i++)a=swing(0,i%16<8?-.1:.1);
  assert(diag.sprintGuard,'one-hand wide sprint guard engaged');
  data[0].yaw=.65;
  for(let i=0;i<24;i++)a=swing(0,i%16<8?-.1:.1);
  assert(a.heading>.35&&a.distance>0,'one-hand sustained sprint turn remains possible');
  // Mirror physical strokes at equal cadence, even if the pointing angle
  // differs from body-side by the same amount in either direction.
  const lateralRun=sign=>{
    headYaw=0;reset(sign*Math.PI/3);let distance=0;
    for(let i=0;i<60;i++){a=swing(sign*(i%12<6?.075:-.075),0);distance+=a.distance;}
    assert(near(diag.lateralCompensation,1.5),'physical lateral stroke gets full compensation independently of pointing angle');
    return distance;
  };
  assert(near(lateralRun(1),lateralRun(-1)),'mirrored lateral gait pace is identical');
  headYaw=0;reset(Math.PI/2);a=swing(.1,0);
  assert(near(diag.lateralCompensation,1.5),'accepted default');
  configuration=Object.freeze({'input.lateral_compensation':100});a=swing(.1,0);
  assert(a.distance>0&&near(diag.lateralCompensation,1),'live minimum no extra compensation or reset');
  configuration=Object.freeze({'input.lateral_compensation':200});a=swing(-.1,0);
  assert(a.distance>0&&near(diag.lateralCompensation,2),'live maximum compensation');
  reset(0);a=swing(0,-.1);assert(near(diag.lateralCompensation,1),'forward gait unchanged at maximum');
  configuration=Object.freeze({'input.lateral_compensation':205});let rejected=false;
  try{sample();}catch(error){rejected=error instanceof RangeError;}
  assert(rejected,'out-of-range lateral compensation rejected');
  configuration=Object.freeze({'input.lateral_compensation':152});rejected=false;
  try{sample();}catch(error){rejected=error instanceof RangeError;}
  assert(rejected,'off-step lateral compensation rejected');
  configuration=null;
  reset(0,false);a=swing(0,-.1);assert(a.distance>0,'one hand works');
  data[0].lost=true;a=swing(0,.1);assert(a.distance===0&&a.heading===null,'aim tracking loss cancels');
  data[0].lost=false;a=sample();assert(a.distance===0,'reacquisition baseline');
}
runPointingTests(createForwardSwing,(condition,label)=>assert.ok(condition,label));
console.log('Controller pointing checks passed');
