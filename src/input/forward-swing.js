// Input-only forward locomotion pilot. No world mutation or device-specific gain.
export function createForwardSwing() {
  // Tracking coordinates and returned distance are metres; time is milliseconds.
  // One controller represents one leg; the missing leg is complementary, not additive.
  const noiseSpeed = 0.04, maxSpeed = 5, maxGap = 100, neutral = 0.12;
  let previous = new Map(), lastTime = null, lastSpace = null;
  function reset() {
    previous.clear();
    lastTime = null;
    lastSpace = null;
  }
  function sample(frame, space, viewerPose, time, enabled = true) {
    const stopped = {active:false, distance:0};
    const matrix = viewerPose?.transform?.matrix;
    if (!enabled || !space || !matrix || viewerPose.emulatedPosition ||
        frame?.session?.visibilityState !== 'visible' || !Number.isFinite(time)) {
      reset();
      return stopped;
    }
    const hx = matrix[12], hz = matrix[14];
    const length = Math.hypot(matrix[8],matrix[10]);
    if (![hx,hz,length].every(Number.isFinite) || length < 0.001) {
      reset();
      return stopped;
    }
    const fx = -matrix[8]/length, fz = -matrix[10]/length;
    const dt = lastTime === null ? 0 : (time-lastTime)/1000;
    const continuous = lastSpace === space && dt > 0 && dt <= maxGap/1000;
    const next = new Map();
    let active = false, distance = 0, count = 0;
    for (const source of frame.session.inputSources) {
      if (source.handedness !== 'left' && source.handedness !== 'right') continue;
      const pad = source.gamepad, thumb = pad?.buttons?.[3], axes = pad?.axes;
      // xr-standard: buttons[3] and axes[2:4] identify the thumbstick.
      if (pad?.mapping !== 'xr-standard' || thumb?.touched !== true ||
          thumb.pressed || !axes || axes.length < 4 ||
          !Number.isFinite(axes[2]) || !Number.isFinite(axes[3]) ||
          Math.hypot(axes[2],axes[3]) > neutral) continue;
      active = true;
      if (!source.gripSpace) continue;
      const pose = frame.getPose(source.gripSpace,space);
      const p = pose?.transform?.position;
      if (!p || pose.emulatedPosition || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
      const current = {x:p.x-hx,z:p.z-hz};
      next.set(source,current);
      const prior = continuous ? previous.get(source) : null;
      if (!prior) continue;
      const dx = current.x-prior.x, dz = current.z-prior.z;
      if (Math.hypot(dx,dz) > maxSpeed*dt) continue;
      const travel = Math.abs(dx*fx+dz*fz);
      distance += travel/dt >= noiseSpeed ? travel : 0;
      count++;
    }
    previous = next;
    lastTime = time;
    lastSpace = space;
    return {active,distance:count ? distance/count : 0};
  }
  return {sample,reset};
}
