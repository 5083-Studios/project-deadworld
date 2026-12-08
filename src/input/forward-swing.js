// Input-only forward locomotion pilot. World scale stays in metres; gain maps arm travel to stride.
export function createForwardSwing() {
  // Tracking coordinates and returned distance are metres; time is milliseconds.
  // One controller represents one leg; the missing leg is complementary, not additive.
  const noiseSpeed = 0.04, maxSpeed = 5, maxGap = 100, neutral = 0.12;
  // Exponential stride bonus anchored near the existing 40 cm walk gain.
  // No discrete run state; the sprint cap is an input limit, not a physiological limit.
  const baseGain=2, maxGain=10, maxStroke=.90, maxTravelSpeed=10;
  const minSmoothing=.20, maxSmoothing=.28, minFade=.28, maxFade=1.20;
  const restDrop=.65, restForward=.20, restLateral=.45;
  const restSpeed=.12, restHold=.05, restFade=.04;
  const quietHold=.14, quietFade=.16;
  const strideGain=amplitude=>Math.min(maxGain,baseGain+1.0*Math.expm1(8*Math.min(amplitude,maxStroke))/Math.expm1(3.2));
  const strideBlend=amplitude=>(strideGain(amplitude)-baseGain)/(maxGain-baseGain);
  const fadeFor=amplitude=>Math.min(maxFade,minFade+.30*(amplitude/.40)**2);
  let previous = new Map(), lastTime = null, lastSpace = null;
  let velocity=0, stopRate=0, fadeDuration=minFade;
  function stop(){velocity=0;stopRate=0;fadeDuration=minFade;}
  function reset() {
    previous.clear();
    stop();
    lastTime = null;
    lastSpace = null;
  }
  function sample(frame, space, viewerPose, time, enabled = true, diagnostic = null) {
    const stopped = {active:false, distance:0};
    const matrix = viewerPose?.transform?.matrix;
    if(diagnostic){diagnostic.hands=[];diagnostic.detectorStatus='sampling';}
    if (!enabled || !space || !matrix || viewerPose.emulatedPosition ||
        frame?.session?.visibilityState !== 'visible' || !Number.isFinite(time)) {
      if(diagnostic)diagnostic.detectorStatus=!enabled?'input-blocked':!space?'no-space':!matrix?'no-viewer-pose':viewerPose.emulatedPosition?'emulated-viewer':frame?.session?.visibilityState!=='visible'?'not-visible':'invalid-time';
      reset();
      return stopped;
    }
    const hx = matrix[12], hy = matrix[13], hz = matrix[14];
    const length = Math.hypot(matrix[8],matrix[10]);
    if (![hx,hz,length].every(Number.isFinite) || length < 0.001) {
      if(diagnostic)diagnostic.detectorStatus='invalid-heading';
      reset();
      return stopped;
    }
    const fx = -matrix[8]/length, fz = -matrix[10]/length;
    const dt = lastTime === null ? 0 : (time-lastTime)/1000;
    const continuous = lastSpace === space && dt > 0 && dt <= maxGap/1000;
    if(diagnostic){diagnostic.detectorDtMs=lastTime===null?null:dt*1000;diagnostic.continuous=continuous;diagnostic.baseline=lastTime===null?'new':lastSpace!==space?'space-change':dt<=0?'nonpositive-time':dt>maxGap/1000?'frame-gap':'continuous';}
    const next = new Map();
    let active = false, distance = 0, count = 0, amplitude=0, discontinuity=!continuous;
    let selected=null, restedCount=0, quietCount=0, stoppedCount=0;
    for (const source of frame.session.inputSources) {
      if (source.handedness !== 'left' && source.handedness !== 'right') continue;
      const pad = source.gamepad, thumb = pad?.buttons?.[3], axes = pad?.axes;
      // xr-standard: buttons[3] and axes[2:4] identify the thumbstick.
      const hand=diagnostic&&diagnostic.hands.length<4?{
        hand:source.handedness,mapping:pad?.mapping??null,
        profiles:Array.from(source.profiles??[]).slice(0,4).map(p=>String(p).slice(0,80)),
        buttons:Array.from(pad?.buttons??[]).slice(0,8).map(b=>[b?.touched??null,b?.pressed??null]),
        axes:Array.from(axes??[]).slice(0,8),touched:thumb?.touched??null,pressed:thumb?.pressed??null,
        tilt:axes&&axes.length>=4?Math.hypot(axes[2],axes[3]):null
      }:null;
      if(hand)diagnostic.hands.push(hand);
      const rejection=pad?.mapping!=='xr-standard'?'mapping':thumb?.touched!==true?'not-touched':
        thumb.pressed?'pressed':!axes||axes.length<4?'missing-axes':
        !Number.isFinite(axes[2])||!Number.isFinite(axes[3])?'invalid-axes':
        Math.hypot(axes[2],axes[3])>neutral?'tilted':null;
      if(rejection){
        if(hand){
          hand.reason=rejection;
          // Diagnostic-only extra pose for gated hands; never feeds movement history.
          if(source.gripSpace){
            try {
              const rejectedPose=frame.getPose(source.gripSpace,space);
              const q=rejectedPose?.transform?.position;
              if(q&&!rejectedPose.emulatedPosition&&Number.isFinite(q.x)&&Number.isFinite(q.z)){
                hand.relativeXZ=[q.x-hx,q.z-hz];
                hand.relativeYM=Number.isFinite(q.y)&&Number.isFinite(hy)?q.y-hy:null;
              }
            } catch {}
          }
        }
        continue;
      }
      active = true;
      if (!source.gripSpace){if(hand)hand.reason='missing-grip-space';continue;}
      const pose = frame.getPose(source.gripSpace,space);
      const p = pose?.transform?.position;
      if (!p || pose.emulatedPosition || !Number.isFinite(p.x) || !Number.isFinite(p.z)){
        if(hand)hand.reason=!p?'missing-grip-pose':pose.emulatedPosition?'emulated-grip':'invalid-grip';
        continue;
      }
      const y=Number.isFinite(p.y)&&Number.isFinite(hy)?p.y-hy:null;
      const current = {x:p.x-hx,y,z:p.z-hz,sign:0,stroke:0,completed:0,idle:0,restIdle:0,quietIdle:0};
      const fore=current.x*fx+current.z*fz, lateral=current.x*fz-current.z*fx;
      // Approximate hanging-arm region relative to raw headset, not a tracked waist.
      const nearRest=y!==null && y<=-restDrop && Math.abs(fore)<=restForward && Math.abs(lateral)<=restLateral;
      if(hand){hand.relativeXZ=[current.x,current.z];hand.relativeYM=y;
        hand.foreOffsetM=fore;hand.lateralOffsetM=lateral;hand.nearRest=nearRest;}
      next.set(source,current);
      const prior = continuous ? previous.get(source) : null;
      if (!prior){if(hand)hand.reason='baseline';continue;}
      const dx = current.x-prior.x, dz = current.z-prior.z;
      const horizontal=Math.hypot(dx,dz);
      const spatialSpeed=y!==null&&prior.y!==null?Math.hypot(dx,y-prior.y,dz)/dt:null;
      const signed=dx*fx+dz*fz, travel=Math.abs(signed);
      if(hand){hand.deltaXZ=[dx,dz];hand.horizontalM=horizontal;hand.projectedM=travel;hand.horizontalMps=horizontal/dt;}
      if (horizontal > maxSpeed*dt){if(hand)hand.reason='tracking-jump';discontinuity=true;continue;}
      // A moving arm passing the waist is not a stop. All eligible hands
      // must be quiet, but only one needs to be in the hanging-arm region.
      const quiet=spatialSpeed!==null&&spatialSpeed<=restSpeed;
      current.quietIdle=quiet?prior.quietIdle+dt:0;
      current.restIdle=quiet&&nearRest?prior.restIdle+dt:0;
      const rested=current.restIdle>=restHold;
      if(rested)restedCount++;
      if(current.quietIdle>=restHold)quietCount++;
      if(current.quietIdle>=quietHold)stoppedCount++;
      if(hand){hand.spatialSpeedMps=spatialSpeed;hand.restIdleMs=current.restIdle*1000;
        hand.quietIdleMs=current.quietIdle*1000;hand.rested=rested;}
      const accepted=travel/dt >= noiseSpeed;
      if(hand){hand.reason=accepted?'accepted':'below-noise';hand.acceptedM=accepted?travel:0;}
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
        current.stroke=Math.min(maxStroke,current.stroke+travel);
      }
      const handAmplitude=Math.max(current.stroke,current.completed);
      amplitude=Math.max(amplitude,handAmplitude);
      const acceptedDistance=accepted?travel:0;
      const handGain=strideGain(handAmplitude);
      const weightedDistance=acceptedDistance*handGain;
      // One hand can represent the complementary leg. Select the stronger
      // per-hand command, without summing or diluting it with a stationary hand.
      if(!selected || weightedDistance>selected.weightedDistance ||
          (weightedDistance===selected.weightedDistance && handAmplitude>selected.amplitude)){
        selected={hand:source.handedness,amplitude:handAmplitude,distance:acceptedDistance,
          gain:handGain,weightedDistance};
      }
      if(hand){hand.strokeM=current.stroke;hand.amplitudeM=handAmplitude;
        hand.gain=handGain;hand.targetSpeedMps=Math.min(maxTravelSpeed,weightedDistance/dt);}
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
    if(braking)for(const hand of next.values()){hand.sign=0;hand.stroke=0;hand.completed=0;hand.idle=0;}
    const target=selected&&!braking?Math.min(maxTravelSpeed,selected.weightedDistance/dt):0;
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
    const result={active,distance:tunedDistance};
    if(diagnostic){
      diagnostic.detectorStatus='sampled';diagnostic.active=active;diagnostic.contributors=count;
      diagnostic.swingDistanceM=rawDistance;diagnostic.tunedDistanceM=tunedDistance;
      diagnostic.strokeAmplitudeM=amplitude;diagnostic.runBlend=blend;diagnostic.gain=gain;
      diagnostic.selectedHand=selected?.hand??null;
      diagnostic.selectedDistanceM=selected?.distance??0;
      diagnostic.selectedStrokeM=driveAmplitude;
      diagnostic.combination='strongest-hand';
      diagnostic.gainCurve='exponential-v3';diagnostic.restBraking=restBraking;
      diagnostic.quietBraking=quietBraking;diagnostic.quietContributors=quietCount;
      diagnostic.restedContributors=restedCount;
      diagnostic.fadeMs=fadeDuration*1000;diagnostic.targetSpeedMps=target;diagnostic.outputSpeedMps=velocity;
      diagnostic.fadeDistanceM=target===0?tunedDistance:0;
      diagnostic.smoothingDeltaM=tunedDistance-target*dt;
      diagnostic.smoothingTimeMs=smoothingTime*1000;diagnostic.speedCapMps=maxTravelSpeed;
    }
    return result;
  }
  return {sample,reset};
}
