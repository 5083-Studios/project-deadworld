import assert from 'node:assert/strict';
import { createForwardSwing } from '../src/input/forward-swing.js';

function runTuningTests(assert,createForwardSwing){
  const space={}, left={handedness:'left',gripSpace:{},gamepad:{mapping:'xr-standard',
    buttons:[{},{},{},{touched:true,pressed:false}],axes:[0,0,0,0]}};
  const right={...left,handedness:'right',gripSpace:{},gamepad:{mapping:'xr-standard',
    buttons:[{},{},{},{touched:true,pressed:false}],axes:[0,0,0,0]}};
  let z=0,r=0,missing=false,emulated=false;
  const pose={transform:{matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,1.65,0,1]}};
  const frame={session:{visibilityState:'visible',inputSources:[left]},
    getPose:grip=>missing?null:{emulatedPosition:emulated,transform:{position:{x:0,z:grip===left.gripSpace?z:r}}}};
  const d=createForwardSwing();
  const sample=(time,enabled=true,ref=space)=>{const diag={};const result=d.sample(frame,ref,pose,time,enabled,diag);return {...result,...diag};};
  const close=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-8,label);
  function begin(){d.reset();z=0;r=0;left.gamepad.buttons[3].touched=true;left.gamepad.buttons[3].pressed=false;
    left.gamepad.axes[2]=0;missing=false;emulated=false;frame.session.visibilityState='visible';frame.session.inputSources=[left];sample(0);}
  begin();z=.05;let a=sample(50);
  close(a.swingDistanceM,.05,'raw diagnostic stays raw');
  close(a.gain,2+3*(.05/.9)**2,'quadratic gain from first movement');
  assert.ok(a.distance>0 && a.distance<a.targetSpeedMps*.05,'smooth acceleration');
  const initial=a.outputSpeedMps, duration=a.fadeMs/1000;
  let tail=0, last=initial;
  for(let t=100;t<=550;t+=50){
    const b=sample(t);tail+=b.distance;
    assert.ok(b.outputSpeedMps<=last+1e-9,'monotonic stop');last=b.outputSpeedMps;
  }
  close(tail,initial*duration/2,'bounded linear stop integral');
  close(last,0,'exact stop');
  begin();z=.05;a=sample(50);tail=0;
  for(let t=60;t<=550;t+=10)tail+=sample(t).distance;
  close(tail,initial*duration/2,'stop frame-rate independent');
  // Equal raw speed, three increasing amplitudes; quadratic bonus.
  begin();let gains=[];
  for(let i=1;i<=9;i++){z=i*.1;a=sample(i*50);if(i%3===0)gains.push(a.gain);}
  close(gains[0],2+3/9,'short stroke gain');
  close(gains[1],2+3*4/9,'medium stroke gain');
  close(gains[2],5,'max stroke gain');
  assert.ok(gains[2]-gains[1]>gains[1]-gains[0],'increasing marginal stride gain');
  close(a.fadeMs,900,'wide stroke longer fade');
  close(a.strokeAmplitudeM,.9,'wide stroke detected');
  for(let i=10;i<=14;i++){z=i*.1;a=sample(i*50);}
  close(a.gain,5,'gain capped beyond maximum stroke');
  close(a.targetSpeedMps,5,'hard speed cap');
  assert.ok(a.outputSpeedMps<=5,'smoothed speed bounded');
  z=1.3;a=sample(750);close(a.gain,5,'gain retained on reversal');
  // Sustained rhythmic swing: no stop at reversal and cadence still matters.
  function rhythm(amplitude,period,twoHands='none'){
    begin();let speeds=[],distance=0,fade=0;
    if(twoHands!=='none'){frame.session.inputSources=[left,right];sample(0);}
    // Measure whole cycles after settling, at the same cadence.
    for(let t=10;t<=period*8;t+=10){
      z=amplitude/2*(1-Math.cos(2*Math.PI*t/period));
      r=twoHands==='matched'?-z:twoHands==='weak'?-z*.5:0;
      const b=sample(t);
      if(t>period*3){speeds.push(b.outputSpeedMps);distance+=b.distance;fade=Math.max(fade,b.fadeMs);}
    }
    return {min:Math.min(...speeds),max:Math.max(...speeds),distance,mean:distance/(period*5/1000),fade};
  }
  const normal=rhythm(.4,1400),faster=rhythm(.4,1000),wider=rhythm(.7,1400);
  assert.ok(normal.min>.15,'normal swing keeps moving through reversal');
  assert.ok(faster.mean>normal.mean,'higher cadence increases travel');
  assert.ok(wider.mean/normal.mean>=2&&wider.mean/normal.mean<=3,'40 to 70 cm doubles or triples speed at matched cadence');
  assert.ok(wider.fade/normal.fade>=2&&wider.fade/normal.fade<=3,'40 to 70 cm doubles or triples fade');
  assert.ok(normal.max<5&&faster.max<=5&&wider.max<=5,'rhythm speed cap');
  for(const mode of ['matched','weak','idle']){
    const two=rhythm(.4,1400,mode);
    close(two.distance,normal.distance,mode+' second hand does not dilute or double travel');
  }
  begin();frame.session.inputSources=[left,right];sample(0);
  z=.05;r=.025;a=sample(50);
  close(a.swingDistanceM,.0375,'historical average retained for diagnostics');
  close(a.selectedDistanceM,.05,'stronger hand selected');
  assert.equal(a.selectedHand,'left');
  z=.05;r=.1;a=sample(100);
  assert.equal(a.selectedHand,'right');
  // Releasing a contributing hand cannot carry its old velocity forward.
  right.gamepad.buttons[3].touched=false;a=sample(150);
  close(a.distance,0,'partial release cancels previous residual');
  right.gamepad.buttons[3].touched=true;
  console.log('Steady rhythm comparison',JSON.stringify({normal,wider,faster,ratio:wider.mean/normal.mean,fadeRatio:wider.fade/normal.fade}));
  // Independent of sample partition for constant input and fixed gain (at cap).
  function steady(step){
    begin();for(let i=1;i<=10;i++){z=i*.1;sample(i*50);}
    let distance=0;
    for(let t=500+step;t<=1000;t+=step){z=1+(t-500)*.002;distance+=sample(t).distance;}
    return distance;
  }
  close(steady(10),steady(50),'constant-input integration independent of frame partition');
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
