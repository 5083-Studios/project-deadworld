// Input-only directional locomotion experiment (#29). World scale stays in metres; gain maps arm travel to stride.
// Sandbox calibration is player comfort/input mapping, not character physiology.
export const inputOptionGroup = Object.freeze({
  id:'input', label:'Input', options:Object.freeze([
    {id:'input.run_response',label:'Running responsiveness',type:'slider',default:100,min:80,max:120,step:5,units:'%',description:'Higher values reach running speed with shorter arm swings; lower values require longer swings.'},
    {id:'input.sprint_speed',label:'Maximum sprint speed',type:'slider',default:10,min:7,max:12,step:.5,units:'m/s',description:'Maximum arm-swing movement speed; an input ceiling, not a character capability.'},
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
  let velocityX=0, velocityZ=0, stopRate=0, fadeDuration=minFade;
  const speed=()=>Math.hypot(velocityX,velocityZ);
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
    const oldSpeed=speed();
    if(oldSpeed>maxTravelSpeed){velocityX*=maxTravelSpeed/oldSpeed;velocityZ*=maxTravelSpeed/oldSpeed;}
    minSmoothing=.20*smoothness;maxSmoothing=.28*smoothness;
    minFade=.28*smoothness;maxFade=1.20*smoothness;
    restHold=.05/stopResponse;restFade=.04/stopResponse;
    quietHold=.14/stopResponse;quietFade=.16/stopResponse;
    lastConfiguration=snapshot;
  }
  refreshConfiguration();
  function stop(){velocityX=0;velocityZ=0;stopRate=0;fadeDuration=minFade;}
  function reset() {
    previous.clear();
    stop();
    lastTime = null;
    lastSpace = null;
  }
  // Optional synchronous test observation only; no recording or extra pose queries.
  function sample(frame, space, viewerPose, time, enabled = true, diagnostic = null) {
    refreshConfiguration();
    const stopped = {active:false, distance:0, dx:0, dz:0};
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
    // Heading is only for the waist-rest heuristic, not steering.
    const hasHeading=Number.isFinite(length)&&length>=.001;
    const fx=hasHeading?-matrix[8]/length:0, fz=hasHeading?-matrix[10]/length:0;
    const dt = lastTime === null ? 0 : (time-lastTime)/1000;
    const continuous = lastSpace === space && dt > 0 && dt <= maxGap/1000;
    const next = new Map();
    let active = false, distance = 0, count = 0, amplitude=0, discontinuity=!continuous;
    let selected=null, restedCount=0, quietCount=0, stoppedCount=0;
    let driveX=0,driveZ=0,driveCount=0,driveTotal=0;
    for (const source of frame.session.inputSources) {
      if (source.handedness !== 'left' && source.handedness !== 'right') continue;
      const pad = source.gamepad, thumb = pad?.buttons?.[3], axes = pad?.axes;
      // xr-standard: buttons[3] and axes[2:4] identify the thumbstick.
      const hand=diagnostic?{}:null;
      if(hand)diagnostic.hands.push(hand);
      if (pad?.mapping !== 'xr-standard' || thumb?.touched !== true ||
          thumb.pressed || !axes || axes.length < 4 ||
          !Number.isFinite(axes[2]) || !Number.isFinite(axes[3]) ||
          Math.hypot(axes[2],axes[3]) > neutral) continue;
      active = true;
      if (!source.gripSpace) continue;
      const pose = frame.getPose(source.gripSpace,space);
      const p = pose?.transform?.position;
      if (!p || pose.emulatedPosition || !Number.isFinite(p.x) || !Number.isFinite(p.z)){
        continue;
      }
      const y=Number.isFinite(p.y)&&Number.isFinite(hy)?p.y-hy:null;
      const current = {x:p.x-hx,y,z:p.z-hz,sign:0,axisX:0,axisZ:0,stroke:0,completed:0,idle:0,restIdle:0,quietIdle:0};
      const fore=current.x*fx+current.z*fz, lateral=current.x*fz-current.z*fx;
      // Approximate hanging-arm region relative to raw headset, not a tracked waist.
      const nearRest=hasHeading && y!==null && y<=-restDrop && Math.abs(fore)<=restForward && Math.abs(lateral)<=restLateral;
      next.set(source,current);
      const prior = continuous ? previous.get(source) : null;
      if (!prior) continue;
      const dx = current.x-prior.x, dz = current.z-prior.z;
      const horizontal=Math.hypot(dx,dz);
      const spatialSpeed=y!==null&&prior.y!==null?Math.hypot(dx,y-prior.y,dz)/dt:null;
      const travel=horizontal;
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
      if(hand)hand.rested=rested;
      const accepted=travel/dt >= noiseSpeed;
      // Horizontal stroke length and a signed forward axis per hand. Fold
      // return strokes onto that axis so they contribute pace, not reversal.
      current.sign=prior.sign;current.axisX=prior.axisX;current.axisZ=prior.axisZ;
      current.stroke=prior.stroke;current.completed=prior.completed;
      current.idle=accepted?0:prior.idle+dt;
      const idleLimit=fadeFor(Math.max(prior.stroke,prior.completed));
      if(prior.idle>=idleLimit || current.idle>=idleLimit){
        current.sign=0;current.axisX=0;current.axisZ=0;current.stroke=0;current.completed=0;
      }
      if(accepted){
        const ux=dx/travel,uz=dz/travel;
        const alignment=ux*current.axisX+uz*current.axisZ;
        let sign=1;
        if(current.sign===0){
          // Grip forward only resolves initial polarity when clearly aligned;
          // lateral/ambiguous motion uses the initial physical stroke itself.
          const grip=pose.transform.matrix;
          const gripLength=Math.hypot(grip?.[8]??0,grip?.[10]??0);
          if(gripLength>=.5 && Number.isFinite(gripLength)){
            const gripAlignment=(-ux*grip[8]-uz*grip[10])/gripLength;
            if(gripAlignment<=-.85)sign=-1;
          }
        }else if(Math.abs(alignment)>=.5){
          sign=alignment<0?-1:1;
        }else{
          // A substantially different axis steers without first stopping.
          current.completed=current.stroke;current.stroke=0;
        }
        if(current.sign!==0&&sign!==current.sign){
          if(current.stroke>0)current.completed=current.stroke;
          current.stroke=0;
        }
        current.sign=sign;current.axisX=ux*sign;current.axisZ=uz*sign;
        current.stroke=Math.min(maxStroke,current.stroke+travel);
      }
      const handAmplitude=Math.max(current.stroke,current.completed);
      amplitude=Math.max(amplitude,handAmplitude);
      const acceptedDistance=accepted?travel:0;
      const handGain=strideGain(handAmplitude);
      const weightedDistance=acceptedDistance*handGain;
      // Average moving hands' stride-weighted forward vectors, without
      // diluting one-handed movement with a stationary hand.
      if(accepted){
        driveX+=current.axisX*weightedDistance;driveZ+=current.axisZ*weightedDistance;
        driveTotal+=weightedDistance;driveCount++;
      }
      // The strongest stride still sets the existing filter tuning.
      if(!selected || weightedDistance>selected.weightedDistance ||
          (weightedDistance===selected.weightedDistance && handAmplitude>selected.amplitude)){
        selected={hand:source.handedness,amplitude:handAmplitude,distance:acceptedDistance,
          gain:handGain,weightedDistance};
      }
      distance += acceptedDistance;
      count++;
    }
    // No residual movement from a removed, invalid or newly reacquired contributor.
    // Remaining reliable hands may still produce their own fresh displacement.
    for(const source of previous.keys())if(!next.has(source))discontinuity=true;
    if(discontinuity || !active || !count)stop();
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
    if(braking)for(const hand of next.values()){hand.sign=0;hand.axisX=0;hand.axisZ=0;hand.stroke=0;hand.completed=0;hand.idle=0;}
    const resultant=Math.hypot(driveX,driveZ);
    // Equal opposite commands cancel, including previous momentum.
    const cancelled=driveCount>1 && resultant<=driveTotal*1e-6;
    const target=driveCount&&!braking&&!cancelled?Math.min(maxTravelSpeed,resultant/(driveCount*dt)):0;
    let outX=0,outZ=0;
    if(cancelled)stop();
    else if(count && active){
      if(target>0){
        const targetX=target*driveX/resultant,targetZ=target*driveZ/resultant;
        // Exact integration of the existing filter in two dimensions.
        const weight=-Math.expm1(-dt/smoothingTime);
        outX=targetX*dt+(velocityX-targetX)*smoothingTime*weight;
        outZ=targetZ*dt+(velocityZ-targetZ)*smoothingTime*weight;
        velocityX+=(targetX-velocityX)*weight;velocityZ+=(targetZ-velocityZ)*weight;
        fadeDuration=fade;stopRate=0;
      }else if(speed()>0){
        const velocity=speed();
        if(stopRate===0)stopRate=velocity/fadeDuration;
        if(braking){const limit=restBraking?restFade:quietFade;
          fadeDuration=Math.min(fadeDuration,limit);stopRate=Math.max(stopRate,velocity/limit);}
        const tailTime=Math.min(dt,velocity/stopRate);
        const tailDistance=velocity*tailTime-.5*stopRate*tailTime*tailTime;
        outX=velocityX/velocity*tailDistance;outZ=velocityZ/velocity*tailDistance;
        const remaining=Math.max(0,velocity-stopRate*dt);
        velocityX*=remaining/velocity;velocityZ*=remaining/velocity;
        if(remaining<1e-9){velocityX=0;velocityZ=0;stopRate=0;}
      }
    }
    const outputLength=Math.hypot(outX,outZ);
    if(outputLength>maxTravelSpeed*dt){const scale=maxTravelSpeed*dt/outputLength;outX*=scale;outZ*=scale;}
    // Signed tracking-space metres; -Z is tracking forward.
    const result={active,distance:Math.hypot(outX,outZ),dx:outX,dz:outZ};
    if(diagnostic){
      diagnostic.swingDistanceM=rawDistance;diagnostic.strokeAmplitudeM=amplitude;diagnostic.gain=gain;
      diagnostic.selectedHand=selected?.hand??null;diagnostic.selectedDistanceM=selected?.distance??0;
      diagnostic.restBraking=restBraking;diagnostic.quietBraking=quietBraking;
      diagnostic.restedContributors=restedCount;diagnostic.fadeMs=fadeDuration*1000;
      diagnostic.targetSpeedMps=target;diagnostic.outputSpeedMps=speed();
      diagnostic.opposingCancellation=cancelled;
    }
    return result;
  }
  return {sample,reset};
}
