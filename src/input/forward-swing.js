// Input-only forward locomotion pilot. World scale stays in metres; gain maps arm travel to stride.
export function createForwardSwing() {
  // Tracking coordinates and returned distance are metres; time is milliseconds.
  // One controller represents one leg; the missing leg is complementary, not additive.
  const noiseSpeed = 0.04, maxSpeed = 5, maxGap = 100, neutral = 0.12;
  // Provisional Quest tuning: ordinary strokes map to walking; wider strokes
  // progressively increase stride length and the short deceleration interval.
  const walkGain=1.5, runGain=2.1, runStart=.60, runFull=.90;
  const walkFade=.10, runFade=.20;
  let previous = new Map(), lastTime = null, lastSpace = null;
  let velocity=0, deceleration=0;
  function stop(){velocity=0;deceleration=0;}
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
    const hx = matrix[12], hz = matrix[14];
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
              if(q&&!rejectedPose.emulatedPosition&&Number.isFinite(q.x)&&Number.isFinite(q.z))
                hand.relativeXZ=[q.x-hx,q.z-hz];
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
      if(hand)hand.relativeXZ=[p.x-hx,p.z-hz];
      const current = {x:p.x-hx,z:p.z-hz,sign:0,stroke:0,completed:0,idle:0};
      next.set(source,current);
      const prior = continuous ? previous.get(source) : null;
      if (!prior){if(hand)hand.reason='baseline';continue;}
      const dx = current.x-prior.x, dz = current.z-prior.z;
      const horizontal=Math.hypot(dx,dz);
      const signed=dx*fx+dz*fz, travel=Math.abs(signed);
      if(hand){hand.deltaXZ=[dx,dz];hand.horizontalM=horizontal;hand.projectedM=travel;hand.horizontalMps=horizontal/dt;}
      if (horizontal > maxSpeed*dt){if(hand)hand.reason='tracking-jump';discontinuity=true;continue;}
      const accepted=travel/dt >= noiseSpeed;
      if(hand){hand.reason=accepted?'accepted':'below-noise';hand.acceptedM=accepted?travel:0;}
      // Track one-way fore/aft stroke travel, not instantaneous controller speed.
      // Keep the preceding stroke during reversal; do not grow from sub-noise jitter.
      current.sign=prior.sign;current.stroke=prior.stroke;current.completed=prior.completed;
      current.idle=accepted?0:prior.idle+dt;
      if(current.idle>=runFade){current.sign=0;current.stroke=0;current.completed=0;}
      if(accepted){
        const sign=Math.sign(signed);
        if(current.sign!==0&&sign!==current.sign){
          current.completed=current.stroke;current.stroke=0;
        }
        current.sign=sign;
        current.stroke=Math.min(runFull,current.stroke+travel);
      }
      const handAmplitude=Math.max(current.stroke,current.completed);
      amplitude=Math.max(amplitude,handAmplitude);
      if(hand){hand.strokeM=current.stroke;hand.amplitudeM=handAmplitude;}
      distance += accepted ? travel : 0;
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
    const blend=Math.max(0,Math.min(1,(amplitude-runStart)/(runFull-runStart)));
    const gain=walkGain+(runGain-walkGain)*blend;
    const fade=walkFade+(runFade-walkFade)*blend;
    const target=count?rawDistance*gain/dt:0;
    let tunedDistance=rawDistance*gain;
    if(count && active){
      if(target>=velocity){
        velocity=target;
        deceleration=target/fade;
      }else if(deceleration>0){
        // Integrate only the portion of the linear deceleration above fresh input.
        // This gives a short, frame-rate-independent tail, never a delayed start.
        const tailTime=Math.min(dt,(velocity-target)/deceleration);
        tunedDistance+=(velocity-target)*tailTime-.5*deceleration*tailTime*tailTime;
        velocity=Math.max(target,velocity-deceleration*dt);
        if(velocity===0)deceleration=0;
      }
    }
    const result={active,distance:tunedDistance};
    if(diagnostic){
      diagnostic.detectorStatus='sampled';diagnostic.active=active;diagnostic.contributors=count;
      diagnostic.swingDistanceM=rawDistance;diagnostic.tunedDistanceM=tunedDistance;
      diagnostic.strokeAmplitudeM=amplitude;diagnostic.runBlend=blend;diagnostic.gain=gain;
      diagnostic.fadeMs=fade*1000;diagnostic.targetSpeedMps=target;diagnostic.outputSpeedMps=velocity;
      diagnostic.fadeDistanceM=tunedDistance-rawDistance*gain;
    }
    return result;
  }
  return {sample,reset};
}
