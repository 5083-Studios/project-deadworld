// Input-owned XR height-recalibration gesture. Frame times are milliseconds.
export function createRecenterGesture() {
  const holdMs=2000, maxGapMs=150, neutral=.12;
  let armed=false, locked=false, started=null, lastTime=null, pair=null;
  function reset() {
    armed=false;locked=false;started=null;lastTime=null;pair=null;
  }
  function sample(frame,space,pose,time,enabled=true) {
    const idle={active:false,request:null};
    const sources=Array.from(frame?.session?.inputSources ?? []);
    const controller=hand=>sources.find(source=>source.handedness===hand &&
      source.gamepad?.mapping==='xr-standard' && source.gamepad.buttons?.[3]);
    const left=controller('left'),right=controller('right');
    const l=left?.gamepad.buttons[3].pressed===true,r=right?.gamepad.buttons[3].pressed===true;
    const both=l&&r;
    const valid=enabled && space && pose && !pose.emulatedPosition &&
      Number.isFinite(pose.transform?.matrix?.[13]) &&
      frame.session.visibilityState==='visible' && Number.isFinite(time) && left && right;
    if(!valid){reset();return {active:both,request:null};}
    if(lastTime!==null && (time<=lastTime || time-lastTime>maxGapMs)) reset();
    lastTime=time;
    if(!l&&!r){armed=true;locked=false;started=null;pair=null;return idle;}
    if(!both){
      if(locked){armed=false;started=null;pair=null;return {active:true,request:null};}
      return idle;
    }
    if(!armed || (pair && (pair[0]!==left || pair[1]!==right))){
      armed=false;locked=true;started=null;pair=null;return {active:true,request:null};
    }
    locked=true;
    const trackedNeutral=source=>{
      const axes=source.gamepad.axes;
      if(!axes || !Number.isFinite(axes[2]) || !Number.isFinite(axes[3]) ||
        Math.hypot(axes[2],axes[3])>neutral || !source.gripSpace) return false;
      const grip=frame.getPose(source.gripSpace,space);
      const p=grip?.transform?.position;
      return !!p && !grip.emulatedPosition && [p.x,p.y,p.z].every(Number.isFinite);
    };
    if(!trackedNeutral(left)||!trackedNeutral(right)){
      armed=false;started=null;pair=null;return {active:true,request:null};
    }
    if(started===null){started=time;pair=[left,right];}
    if(time-started<holdMs)return {active:true,request:null};
    armed=false;started=null;pair=null;
    return {active:true,request:[left,right]};
  }
  return {sample,reset};
}

// Best-effort confirmation; absent or rejected haptics never interrupt tracking.
export function confirmRecenter(sources) {
  for(const source of sources){
    try {
      const actuator=source.gamepad?.hapticActuators?.[0];
      if(actuator?.pulse) Promise.resolve(actuator.pulse(.4,80)).catch(()=>{});
    } catch {}
  }
}
