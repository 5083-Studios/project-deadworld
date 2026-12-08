// Controller-pointing locomotion experiment (#29), based on the accepted forward gait. World scale stays in metres; gain maps arm travel to stride.
// Sandbox calibration is player comfort/input mapping, not character physiology.
export const inputOptionGroup = Object.freeze({
  id:'input', label:'Input', options:Object.freeze([
    {id:'input.run_response',label:'Running responsiveness',type:'slider',default:100,min:80,max:120,step:5,units:'%',description:'Higher values reach running speed with shorter arm swings; lower values require longer swings.'},
    {id:'input.sprint_speed',label:'Maximum sprint speed',type:'slider',default:10,min:7,max:12,step:.5,units:'m/s',description:'Maximum forward arm-swing movement speed; an input ceiling, not a character capability.'},
    {id:'input.smoothness',label:'Movement smoothness',type:'slider',default:100,min:85,max:140,step:5,units:'%',description:'Higher values smooth changes in pace and carry movement through swing reversals.'},
    {id:'input.stop_response',label:'Stopping responsiveness',type:'slider',default:100,min:75,max:125,step:5,units:'%',description:'Higher values stop more quickly once hands are confirmed still, especially near the waist.'}
  ].map(Object.freeze))
});

function optionValue(snapshot, id) {
  const definition=inputOptionGroup.options.find(option=>option.id===id);
  const value=snapshot && Object.hasOwn(snapshot,id)?snapshot[id]:definition.default;
  if(!Number.isFinite(value)||value<definition.min||value>definition.max||
      Math.abs((value-definition.min)/definition.step-Math.round((value-definition.min)/definition.step))>1e-8)
    throw new RangeError('Invalid input option: '+id);
  return value;
}

// A reader supplies the current immutable, validated configuration. A fixed
// snapshot remains supported for standalone tests and consumers.
export function createForwardSwing(configuration) {
  const readConfiguration=typeof configuration==='function'?configuration:()=>configuration;
  // Tracking coordinates and returned distance are metres; time is milliseconds.
  const noiseSpeed = 0.04, maxSpeed = 5, maxGap = 100, neutral = 0.12;
  const baseGain=2, maxGain=10, maxStroke=.90;
  const restDrop=.65, restForward=.20, restLateral=.45, restSpeed=.12;
  let lastConfiguration, response=1, smoothness=1, stopResponse=1, maxTravelSpeed=10;
  let minSmoothing=.20, maxSmoothing=.28, minFade=.28, maxFade=1.20;
  let restHold=.05, restFade=.04, quietHold=.14, quietFade=.16;
  const strideGain=amplitude=>Math.min(maxGain,baseGain+Math.expm1(8*Math.min(amplitude*response,maxStroke))/Math.expm1(3.2));
  const strideBlend=amplitude=>(strideGain(amplitude)-baseGain)/(maxGain-baseGain);
  const fadeFor=amplitude=>Math.min(maxFade,minFade+.30*smoothness*(amplitude/.40)**2);
  let previous = new Map(), lastTime = null, lastSpace = null;
  let velocity=0, stopRate=0, fadeDuration=minFade;
  // Tracking-space yaw: zero is -Z, positive turns toward +X.
  let heading=null, gaitForward=null, turnSign=0, turnAge=0, turning=false;
  let sprintGuard=false, turnCandidate=null;
  const aimMinHorizontal=.45, aimMinAgreement=.25, lateralScale=1.5;
  const sprintEnter=6, sprintExit=5.3, sprintStroke=.60, sprintHold=.38;
  const sprintAgreement=25*Math.PI/180, sprintCandidateTolerance=12*Math.PI/180;
  const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  function clearTurn(){turnSign=0;turnAge=0;turning=false;turnCandidate=null;}
  function clearSteering(){heading=null;gaitForward=null;sprintGuard=false;clearTurn();}
  function refreshConfiguration() {
    const snapshot=readConfiguration();
    if(snapshot===lastConfiguration)return;
    // Validate the complete update before changing any detector state.
    const nextResponse=optionValue(snapshot,'input.run_response')/100;
    const nextSmoothness=optionValue(snapshot,'input.smoothness')/100;
    const nextStopResponse=optionValue(snapshot,'input.stop_response')/100;
    const nextCap=optionValue(snapshot,'input.sprint_speed');
    const fadeRatio=nextSmoothness/smoothness;
    fadeDuration*=fadeRatio;
    if(stopRate>0)stopRate/=fadeRatio;
    response=nextResponse;smoothness=nextSmoothness;stopResponse=nextStopResponse;
    maxTravelSpeed=nextCap;
    velocity=Math.min(velocity,maxTravelSpeed);
    minSmoothing=.20*smoothness;maxSmoothing=.28*smoothness;
    minFade=.28*smoothness;maxFade=1.20*smoothness;
    restHold=.05/stopResponse;restFade=.04/stopResponse;
    quietHold=.14/stopResponse;quietFade=.16/stopResponse;
    lastConfiguration=snapshot;
  }
  refreshConfiguration();
  function stop(){velocity=0;stopRate=0;fadeDuration=minFade;}
  function reset() {
    previous.clear();
    clearSteering();
    stop();
    lastTime = null;
    lastSpace = null;
  }
  // Optional synchronous test observation only; no recording.
  function sample(frame, space, viewerPose, time, enabled = true, diagnostic = null) {
    refreshConfiguration();
    const stopped = {active:false, distance:0, heading:null};
    const matrix = viewerPose?.transform?.matrix;
    if(diagnostic)diagnostic.hands=[];
    if (!enabled || !space || !matrix || viewerPose.emulatedPosition ||
        frame?.session?.visibilityState !== 'visible' || !Number.isFinite(time)) {
      reset();
      return stopped;
    }
    const hx = matrix[12], hy = matrix[13], hz = matrix[14];
    const length = Math.hypot(matrix[8],matrix[10]);
    if (![hx,hz].every(Number.isFinite)) {
      reset();
      return stopped;
    }
    // Head yaw is retained only for the accepted waist-rest test.
    const headValid=Number.isFinite(length)&&length>=.001;
    const fx=headValid?-matrix[8]/length:0, fz=headValid?-matrix[10]/length:0;
    const dt = lastTime === null ? 0 : (time-lastTime)/1000;
    const continuous = lastSpace === space && dt > 0 && dt <= maxGap/1000;
    const next = new Map();
    let active = false, distance = 0, count = 0, amplitude=0, discontinuity=!continuous;
    let selected=null, restedCount=0, quietCount=0, stoppedCount=0;
    let aimX=0,aimZ=0,aimWeight=0,aimCount=0,armsMoving=false,priorAmplitude=0;
    // Read grip position for gait and target ray for pointing; neither uses head yaw.
    if(!continuous)clearSteering();
    for (const source of frame.session.inputSources) {
      if (source.handedness !== 'left' && source.handedness !== 'right') continue;
      const pad = source.gamepad, thumb = pad?.buttons?.[3], axes = pad?.axes;
      // xr-standard: buttons[3] and axes[2:4] identify the thumbstick.
      const hand=diagnostic?{hand:source.handedness,touched:thumb?.touched===true,pressed:thumb?.pressed===true,axes:axes?[axes[2]??null,axes[3]??null]:null,status:'inactive'}:null;
      if(hand)diagnostic.hands.push(hand);
      if (pad?.mapping !== 'xr-standard' || thumb?.touched !== true ||
          thumb.pressed || !axes || axes.length < 4 ||
          !Number.isFinite(axes[2]) || !Number.isFinite(axes[3]) ||
          Math.hypot(axes[2],axes[3]) > neutral) continue;
      active = true;
      if(hand)hand.status='missing-grip';
      if (!source.gripSpace) continue;
      const pose = frame.getPose(source.gripSpace,space);
      const p = pose?.transform?.position;
      if (!p || pose.emulatedPosition || !Number.isFinite(p.x) || !Number.isFinite(p.z)){
        continue;
      }
      const y=Number.isFinite(p.y)&&Number.isFinite(hy)?p.y-hy:null;
      // WebXR targetRaySpace -Z is the actual pointing ray (not the grip axis).
      if(hand){hand.status='missing-aim';hand.gripRelativeM=[p.x-hx,y,p.z-hz];}
      const aimPose=source.targetRaySpace?frame.getPose(source.targetRaySpace,space):null;
      const ray=aimPose?.transform?.matrix;
      if(!ray || aimPose.emulatedPosition || !Number.isFinite(ray[8]) || !Number.isFinite(ray[10]))continue;
      const prior=continuous?previous.get(source):null;
      const horizontalAim=Math.hypot(ray[8],ray[10]);
      // A steep ray has poorly conditioned azimuth. Do not retain or vote
      // with its last yaw: this caused the recorded return-stroke side lurch.
      const ax=horizontalAim>=aimMinHorizontal?-ray[8]/horizontalAim:null;
      const az=horizontalAim>=aimMinHorizontal?-ray[10]/horizontalAim:null;
      const confidence=ax===null?0:horizontalAim**2;
      const current={x:p.x-hx,y,z:p.z-hz,ax,az,sign:0,stroke:0,completed:0,idle:0,restIdle:0,quietIdle:0,lateralEnergy:0,foreEnergy:0};
      if(hand){hand.status='tracked';hand.ray=[-ray[8],-ray[9],-ray[10]];hand.horizontalAim=horizontalAim;hand.aimHeld=false;hand.aimExcluded=ax===null;hand.aimWeight=confidence;hand.aimHeadingRad=ax===null?null:Math.atan2(ax,-az);}
      if(prior && Math.hypot(current.x-prior.x,current.z-prior.z)>maxSpeed*dt){
        if(hand)hand.status='tracking-jump';
        discontinuity=true;next.set(source,current);continue;
      }
      next.set(source,current);
      if(prior)priorAmplitude=Math.max(priorAmplitude,prior.stroke,prior.completed);
      if(confidence>0){aimX+=ax*confidence;aimZ+=az*confidence;aimWeight+=confidence;aimCount++;}
      if(prior && Math.hypot(current.x-prior.x,current.z-prior.z)>=noiseSpeed*dt)armsMoving=true;
    }
    // Fresh, confidence-weighted pointing rays. Opposing reliable rays
    // suppress locomotion rather than normalize a tiny resultant.
    for(const source of previous.keys())if(!next.has(source))discontinuity=true;
    if(discontinuity)clearSteering();
    // Hysteresis keeps the safeguard engaged through ordinary sprint reversals.
    const wasGuarded=sprintGuard;
    if(!discontinuity){
      if(sprintGuard && velocity<sprintExit)sprintGuard=false;
      else if(!sprintGuard && velocity>=sprintEnter && priorAmplitude>=sprintStroke)sprintGuard=true;
    }
    if(wasGuarded!==sprintGuard)clearTurn();
    const agreement=aimWeight>0?Math.hypot(aimX,aimZ)/aimWeight:0;
    const freshAim=aimCount>0 && agreement>=aimMinAgreement;
    // While both tracked rays are steep, retain the shared travel heading,
    // not either hand's stale yaw. Actual tracking loss still clears state.
    const heldHeading=aimCount===0 && next.size>0 && heading!==null;
    const aimValid=freshAim||heldHeading;
    const desired=freshAim?Math.atan2(aimX,-aimZ):null;
    const speedBlend=Math.min(1,velocity/6);
    const deadband=(4+5*speedBlend)*Math.PI/180;
    const turnHold=sprintGuard?sprintHold:.10+.14*speedBlend;
    const turnSmoothing=.18+.12*speedBlend;
    // At wide-swing sprint pace, a two-hand turn needs fresh bilateral
    // evidence; a single yaw outlier or a steep return ray cannot steer.
    // A true one-hand gait still steers with the longer candidate dwell.
    let sprintTurnSupported=true;
    if(sprintGuard&&heading!==null&&next.size>1&&freshAim){
      const delta=angleDelta(desired,heading);
      const threshold=turning?2*Math.PI/180:deadband;
      sprintTurnSupported=aimCount===next.size;
      for(const hand of next.values()){
        if(hand.ax===null){sprintTurnSupported=false;break;}
        const handYaw=Math.atan2(hand.ax,-hand.az);
        const handDelta=angleDelta(handYaw,heading);
        if(Math.sign(handDelta)!==Math.sign(delta)||Math.abs(handDelta)<=threshold||
           Math.abs(angleDelta(handYaw,desired))>sprintAgreement/2){
          sprintTurnSupported=false;break;
        }
      }
    }
    if(freshAim){
      if(gaitForward===null&&headValid)gaitForward=Math.atan2(fx,-fz);
      if(heading===null)heading=desired;
      else if(armsMoving && sprintTurnSupported){
        const delta=angleDelta(desired,heading);
        const sign=Math.sign(delta);
        // Fast return-stroke wrist excursions must not change the heading.
        // A deliberate turn persists on one side of the current heading.
        if(turning && (sign!==turnSign || Math.abs(delta)<2*Math.PI/180))clearTurn();
        if(!turning){
          if(Math.abs(delta)<=deadband)clearTurn();
          else{
            // A candidate must remain near the same absolute pointing yaw,
            // not merely on the same side, during a high-speed turn dwell.
            if(sign!==turnSign || (sprintGuard&&turnCandidate!==null&&
                Math.abs(angleDelta(desired,turnCandidate))>sprintCandidateTolerance)){
              clearTurn();turnSign=sign;turnCandidate=desired;
            }
            turnAge+=dt;
            if(turnAge>=turnHold)turning=true;
          }
        }
        if(turning)heading+=delta*(-Math.expm1(-dt/turnSmoothing));
      }else clearTurn();
    }else if(heldHeading)clearTurn();
    else clearSteering();
    // Classify physical stroke energy, not steering angle, against the initial
    // body-forward proxy. Squared components make left/right mirror symmetric.
    // No torso sensor: initial headset azimuth is frozen during the gait.
    const bodyX=gaitForward===null?0:Math.sin(gaitForward),bodyZ=gaitForward===null?-1:-Math.cos(gaitForward);
    // The original scalar gait measures travel along the selected forward axis.
    // Only that axis changes: signed stroke reversals remain speed-only.
    const sx=heading===null?0:Math.sin(heading),sz=heading===null?0:-Math.cos(heading);
    for(const [source,current] of next){
      const prior=continuous?previous.get(source):null;
      if(!prior)continue;
      const y=current.y;
      const fore=current.x*fx+current.z*fz,lateral=current.x*fz-current.z*fx;
      const nearRest=headValid && y!==null && y<=-restDrop && Math.abs(fore)<=restForward && Math.abs(lateral)<=restLateral;
      const dx = current.x-prior.x, dz = current.z-prior.z;
      const horizontal=Math.hypot(dx,dz);
      const spatialSpeed=y!==null&&prior.y!==null?Math.hypot(dx,y-prior.y,dz)/dt:null;
      const signed=dx*sx+dz*sz, travel=Math.abs(signed);
      if (horizontal > maxSpeed*dt){discontinuity=true;continue;}
      // A moving arm passing the waist is not a stop. All eligible hands
      // must be quiet, but only one needs to be in the hanging-arm region.
      const quiet=spatialSpeed!==null&&spatialSpeed<=restSpeed;
      current.quietIdle=quiet?prior.quietIdle+dt:0;
      current.restIdle=quiet&&nearRest?prior.restIdle+dt:0;
      const rested=current.restIdle>=restHold;
      if(rested)restedCount++;
      if(current.quietIdle>=restHold)quietCount++;
      if(current.quietIdle>=quietHold)stoppedCount++;
      const hand=diagnostic?diagnostic.hands.find(h=>h.hand===source.handedness):null;
      if(hand){hand.rested=rested;hand.deltaM=[dx,y!==null&&prior.y!==null?y-prior.y:null,dz];hand.projectedM=signed;hand.spatialSpeedMps=spatialSpeed;}
      const accepted=travel/dt >= noiseSpeed;
      current.lateralEnergy=prior.lateralEnergy;current.foreEnergy=prior.foreEnergy;
      if(gaitForward!==null && horizontal/dt>=noiseSpeed){
        const lat=(dx*-bodyZ+dz*bodyX)/dt,fore=(dx*bodyX+dz*bodyZ)/dt;
        const weight=prior.lateralEnergy+prior.foreEnergy===0?1:-Math.expm1(-dt/.25);
        current.lateralEnergy+=(lat*lat-current.lateralEnergy)*weight;
        current.foreEnergy+=(fore*fore-current.foreEnergy)*weight;
      }
      const energy=current.lateralEnergy+current.foreEnergy;
      const compensation=1+(lateralScale-1)*(gaitForward!==null&&energy>0?current.lateralEnergy/energy:0);
      // Track one-way fore/aft stroke travel, not instantaneous controller speed.
      // Keep the preceding stroke during reversal; do not grow from sub-noise jitter.
      current.sign=prior.sign;current.stroke=prior.stroke;current.completed=prior.completed;
      current.idle=accepted?0:prior.idle+dt;
      if(current.idle>=fadeFor(Math.max(prior.stroke,prior.completed))){current.sign=0;current.stroke=0;current.completed=0;}
      if(accepted){
        const sign=Math.sign(signed);
        if(current.sign!==0&&sign!==current.sign){
          current.completed=current.stroke;current.stroke=0;
        }
        current.sign=sign;
        current.stroke=Math.min(maxStroke,current.stroke+travel*compensation);
      }
      const handAmplitude=Math.max(current.stroke,current.completed);
      amplitude=Math.max(amplitude,handAmplitude);
      const acceptedDistance=accepted?travel:0;
      const handGain=strideGain(handAmplitude);
      const weightedDistance=acceptedDistance*compensation*handGain;
      if(hand){hand.accepted=accepted;hand.strokeM=current.stroke;hand.completedStrokeM=current.completed;hand.gain=handGain;hand.weightedDistanceM=weightedDistance;hand.lateralCompensation=compensation;hand.lateralEnergy=current.lateralEnergy;hand.foreEnergy=current.foreEnergy;}
      // One hand can represent the complementary leg. Select the stronger
      // per-hand command, without summing or diluting it with a stationary hand.
      if(!selected || weightedDistance>selected.weightedDistance ||
          (weightedDistance===selected.weightedDistance && handAmplitude>selected.amplitude)){
        selected={hand:source.handedness,amplitude:handAmplitude,distance:acceptedDistance,
          gain:handGain,weightedDistance,compensation};
      }
      distance += acceptedDistance;
      count++;
    }
    // No residual movement from a removed, invalid or newly reacquired contributor.
    // Remaining reliable hands may still produce their own fresh displacement.
    for(const source of previous.keys())if(!next.has(source))discontinuity=true;
    if(discontinuity || !active || !count || !aimValid)stop();
    if(!aimValid)for(const hand of next.values()){hand.sign=0;hand.stroke=0;hand.completed=0;hand.idle=0;hand.lateralEnergy=0;hand.foreEnergy=0;}
    previous = next;
    lastTime = time;
    lastSpace = space;
    const rawDistance=count?distance/count:0;
    const driveAmplitude=selected?.amplitude??0;
    const blend=strideBlend(driveAmplitude);
    const gain=selected?.gain??baseGain;
    const fade=fadeFor(driveAmplitude);
    const smoothingTime=minSmoothing+(maxSmoothing-minSmoothing)*blend;
    const reliable=count>0 && count===next.size;
    const restBraking=reliable && restedCount>0 && quietCount===count;
    const quietBraking=reliable && stoppedCount===count;
    const braking=restBraking||quietBraking;
    // Confirmed stop overrides tiny drift and clears old running stride.
    if(braking)for(const hand of next.values()){hand.sign=0;hand.stroke=0;hand.completed=0;hand.idle=0;hand.lateralEnergy=0;hand.foreEnergy=0;}
    const target=selected&&!braking&&aimValid?Math.min(maxTravelSpeed,selected.weightedDistance/dt):0;
    let tunedDistance=0;
    if(count && active){
      if(target>0){
        // Exact integration of a one-pole speed filter with constant input over
        // this tracking interval. Smooth both acceleration and deceleration;
        // cadence remains proportional to measured travel per second.
        const weight=-Math.expm1(-dt/smoothingTime);
        tunedDistance=target*dt+(velocity-target)*smoothingTime*weight;
        velocity+=(target-velocity)*weight;
        fadeDuration=fade;stopRate=0;
      }else if(velocity>0){
        // At a reversal or a genuine stop, retain speed briefly, then reach
        // exactly zero within the bounded fade. No extrapolation after gate loss.
        if(stopRate===0)stopRate=velocity/fadeDuration;
        if(braking){const limit=restBraking?restFade:quietFade;
          fadeDuration=Math.min(fadeDuration,limit);stopRate=Math.max(stopRate,velocity/limit);}
        const tailTime=Math.min(dt,velocity/stopRate);
        tunedDistance=velocity*tailTime-.5*stopRate*tailTime*tailTime;
        velocity=Math.max(0,velocity-stopRate*dt);
        if(velocity<1e-9){velocity=0;stopRate=0;}
      }
    }
    tunedDistance=Math.max(0,Math.min(maxTravelSpeed*dt,tunedDistance));
    const result={active,distance:tunedDistance,heading};
    if(braking&&velocity===0)clearSteering();
    if(diagnostic){
      diagnostic.swingDistanceM=rawDistance;diagnostic.strokeAmplitudeM=amplitude;diagnostic.gain=gain;
      diagnostic.selectedHand=selected?.hand??null;diagnostic.selectedDistanceM=selected?.distance??0;
      diagnostic.restBraking=restBraking;diagnostic.quietBraking=quietBraking;
      diagnostic.restedContributors=restedCount;diagnostic.fadeMs=fadeDuration*1000;
      diagnostic.targetSpeedMps=target;diagnostic.outputSpeedMps=velocity;
      diagnostic.pointingHeadingRad=result.heading;diagnostic.rawPointingHeadingRad=desired;diagnostic.pointingAgreement=agreement;
      diagnostic.gaitForwardRad=gaitForward;diagnostic.lateralCompensation=selected?.compensation??1;diagnostic.aimWeight=aimWeight;diagnostic.aimCount=aimCount;diagnostic.heldHeading=heldHeading;diagnostic.turnPendingMs=turnAge*1000;diagnostic.turning=turning;diagnostic.sprintGuard=sprintGuard;diagnostic.sprintTurnSupported=sprintTurnSupported;diagnostic.sprintPriorStrokeM=priorAmplitude;diagnostic.turnCandidateRad=turnCandidate;
      diagnostic.headHeadingRad=headValid?Math.atan2(fx,-fz):null;diagnostic.tunedDistanceM=tunedDistance;diagnostic.configuration={response,smoothness,stopResponse,maxTravelSpeed};
    }
    return result;
  }
  return {sample,reset};
}
