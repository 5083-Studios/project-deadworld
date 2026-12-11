import { createRenderer } from './rendering/webgl.js';
import { createFallback } from './rendering/canvas.js';
import { loadLocalVegetation } from './world-data/vegetation-local.js';
import { createEarthTime } from './simulation/clock.js';
import { createStartupGate } from './startup.js';
import { readXrPerformanceOptions, createXrLayer, createXrPerformanceMonitor, createPerformanceReport, downloadPerformanceReport, geometryDepthRange, geometryProjection, geometryEye, clearGeometryDepth } from './runtime/xr-performance.js';
import { standingEyeHeightMeters, createEyeHeightCalibration } from './input/eye-height.js';
import { createForwardSwing } from './input/forward-swing.js';
import { createRecenterGesture, confirmRecenter } from './input/recenter-gesture.js';
export function createWorld({validateFinalizedConfiguration} = {}) {
  const rad = Math.PI / 180;
  const latitude = 45.5017 * rad, longitude = -73.5673 * rad;
  // The scenario begins on 1989-01-01, shortly before local sunset.
  const midnight = Date.UTC(1989,0,1);
  const ordinal = 1;
  const gamma = (ordinal-1)*2*Math.PI/365;
  const eq = 229.18*(0.000075+0.001868*Math.cos(gamma)-0.032077*Math.sin(gamma)-0.014615*Math.cos(2*gamma)-0.040849*Math.sin(2*gamma));
  const decl = 0.006918-0.399912*Math.cos(gamma)+0.070257*Math.sin(gamma)-0.006758*Math.cos(2*gamma)+0.000907*Math.sin(2*gamma)-0.002697*Math.cos(3*gamma)+0.00148*Math.sin(3*gamma);
  const sunsetHour = Math.acos(-Math.tan(latitude)*Math.tan(decl));
  const epoch = midnight + (720-4*longitude/rad-eq+4*sunsetHour/rad-18)*60000;
  const xrOptions=readXrPerformanceOptions(globalThis.location?.search);
  document.getElementById('enter').disabled = true;
  let active = null, activationFailed = false, navigationSuspended=false;
  const gate = createStartupGate({
    validateFinalizedConfiguration,defaultStartEpoch:epoch,spawnLongitudeDegrees:longitude/rad,
    prepareStart() {
      if(activationFailed||navigationSuspended) return false;
      try {
        active = createActiveWorld(gate,epoch,decl,latitude,longitude,xrOptions);
        return active !== null;
      } finally {
        // A failed resource initialization requires reload; do not retry partial GPU allocations.
        activationFailed = active === null;
      }
    }
  });
  function startGame(finalizedConfiguration,characterProperties,startSettings) {
    if(navigationSuspended) return {ok:false,reason:'navigation-suspended'};
    const result = gate.startGame(finalizedConfiguration,characterProperties,startSettings);
    if(result.ok) active.beginGameplay();
    return result;
  }
  return Object.freeze({startGame,isStarted:gate.isStarted,isDebugEnabled:gate.isDebugEnabled,
    getConfiguration:gate.getConfiguration,getStartSettings:gate.getStartSettings,
    getDefaultStartSettings:gate.getDefaultStartSettings,
    suspendForNavigation:()=>{navigationSuspended=true;active?.suspendForNavigation();},
    debugTeleport:(...args)=>!navigationSuspended&&(active?.debugTeleport(...args) ?? false),
    resetCameraCalibration:()=>!navigationSuspended&&(active?.resetCameraCalibration() ?? false),
    ...(xrOptions.enabled?{
      exportPerformance:()=>active?.exportPerformance() ?? false,
      performanceSnapshot:()=>active?.performanceSnapshot() ?? null
    }:{})});
}

function createActiveWorld(gate,epoch,decl,initialLatitude,initialLongitude,xrOptions) {
  const rad = Math.PI / 180, radius = 6371000;
  const walk = 1.4, car = 200 / 3.6;
  let latitude=initialLatitude, longitude=initialLongitude, east=0, north=0;
  const el = id => document.getElementById(id);
  const canvas = el('world'), enter = el('enter'), status = el('status');
  enter.disabled = true;
  let gl, render;
  const show = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };
  try {
    gl = canvas.getContext('webgl', {alpha:false, antialias:false, depth:true, stencil:false});
    if(!gl) show(status, 'Desktop preview · VR requires WebGL');
    render = gl ? createRenderer(gl,gate.getConfiguration) : createFallback(canvas,gate.getConfiguration);
  } catch (error) {
    show(status, 'World renderer failed: ' + error.message);
    return null;
  }

  const earthTime = createEarthTime(epoch,gate.isDebugEnabled);
  let yaw = 2*Math.PI-Math.acos(Math.sin(decl)/Math.cos(latitude));
  let pitch = -0.06, speed = 0, lastTime = null, session = null, space = null;
  let xrYaw = yaw, signedHeading = yaw, displayTick = -Infinity;
  let desktopRequest = 0, hud, navigationSuspended=false;
  let productionClockStarted=false;
  function suspendProduction(timestamp=performance.now()) {
    if(!gate.isDebugEnabled()) earthTime.suspend(timestamp);
  }
  function resumeProduction(timestamp) {
    if(gate.isDebugEnabled()) return;
    if(!productionClockStarted) productionClockStarted=earthTime.begin(timestamp,gate.getStartSettings().epochMs);
    else earthTime.resume(timestamp);
  }
  let xrPerformance=null, desktopPerformance=null, xrSkippedFrames=0;
  const pressed = new Set();
  const forwardSwing = createForwardSwing(gate.getConfiguration);
  const eyeCalibration = createEyeHeightCalibration();
  const recenterGesture = createRecenterGesture();
  let referenceSpaceType=null, xrSessionNumber=0, calibrationNumber=0;
  let calibrationStartedAt=null, firstAcceptedAt=null, settledLogged=false;
  const releaseId=new URL(document.baseURI).pathname.match(/\/(?:release-content|releases)\/([a-f0-9]{64})\/(?:index\.html)?$/)?.[1] ?? null;
  const performanceHistory=xrOptions.enabled?createPerformanceReport({
    releaseId,requestedScale:xrOptions.scale??null,requestedFoveation:xrOptions.foveation??null,
    renderer:gl?'webgl1':'canvas2d',userAgent:navigator.userAgent,terrainPipeline:gl?'mesh':'canvas-preview'
  }):null;
  function recordPerformance(mode,metrics,details={}) {
    const entry={mode,releaseId,debug:gate.isDebugEnabled(),...details,...metrics};
    performanceHistory.record(entry);
    const {intervalSamplesMs,cpuSamplesMs,gpuSamplesMs,...summary}=entry;
    console.info(mode==='xr'?'[Deadworld XR performance]':'[Deadworld desktop performance]',summary);
  }
  let lastTerrainMode=null,lastTerrainReason=null,lastTerrainContext=null;
  function prepareTerrainFrame(frame,mode,time){
    const status=render.prepareGeometryFrame(frame);
    if(performanceHistory&&status&&(mode!==lastTerrainContext||status.mode!==lastTerrainMode||status.reason!==lastTerrainReason)){
      lastTerrainContext=mode;lastTerrainMode=status.mode;lastTerrainReason=status.reason;
      recordPerformance(mode,{event:'terrain-mode',timeMs:time,terrainMode:status.mode,reason:status.reason},
        mode==='xr'?{session:xrSessionNumber}:{});
    }
  }
  function startDesktopPerformance(){
    if(!performanceHistory || desktopPerformance || !gate.isStarted())return;
    const report=metrics=>recordPerformance('desktop',metrics,{
      framebufferWidth:gl?gl.drawingBufferWidth:canvas.width,
      framebufferHeight:gl?gl.drawingBufferHeight:canvas.height
    });
    desktopPerformance=createXrPerformanceMonitor({gl,report});
    report({event:'session-start',gpuTimerSupported:desktopPerformance.gpuTimerSupported});
  }
  function stopDesktopPerformance(){
    if(!desktopPerformance)return;
    desktopPerformance.flush();desktopPerformance.dispose();desktopPerformance=null;
    recordPerformance('desktop',{event:'session-end'});
  }
  // Diagnostic-only operation for the owner, not a gameplay or domain service.
  function exportPerformance(){
    if(!performanceHistory)return false;
    desktopPerformance?.flush();xrPerformance?.flush();
    const snapshot=performanceHistory.snapshot();
    try{downloadPerformanceReport(snapshot);return true;}
    catch(error){console.warn('[Deadworld performance] Download failed; use performanceSnapshot()',error);return false;}
  }
  function performanceSnapshot(){
    if(!performanceHistory)return null;
    desktopPerformance?.flush();xrPerformance?.flush();
    return performanceHistory.snapshot();
  }
  function xrDiagnostic(event,details={}) {
    if(gate.isDebugEnabled()) console.info('[Deadworld XR]',{event,releaseId,
      session:xrSessionNumber,calibration:calibrationNumber,referenceSpaceType,...details});
  }
  function resetReferenceCalibration(reason) {
    eyeCalibration.reset();forwardSwing.reset();lastTime=null;speed=0;
    if(reason!=='player-request')recenterGesture.reset();
    calibrationNumber++;calibrationStartedAt=performance.now();firstAcceptedAt=null;settledLogged=false;
    xrDiagnostic('calibration-reset',{reason});
  }
  // Runtime lifecycle operation; Input supplies the intentional player gesture.
  // Only the existing eye-height calibration is invalidated, not heading or world position.
  function resetCameraCalibration() {
    if(!gate.isStarted() || !session || !space) return false;
    resetReferenceCalibration('player-request');
    return true;
  }

  let roomAnchor = null, trackedHead = null, keypad = null;
  let aHeld=false, bHeld=false, xHeld=false, yHeld=false, triggerHeld=false, stickHeld=false, movementLocked=false;
  const padKeys = ['7','8','9','Latitude','4','5','6','Longitude','1','2','3','Delete','±','0','.','Teleport'];
  const dayKeys = ['7','8','9','4','5','6','1','2','3','Delete','0','Set day'];
  const timeKeys = [...dayKeys.slice(0,-1),'Set time'];
  function clockEntry(digits){return digits.slice(0,2).padEnd(2,'–')+':'+digits.slice(2).padEnd(2,'–');}
  function validLocation(lat,lon) {
    return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
  }
  function teleport(lat,lon) {
    if(!gate.isDebugEnabled() || !validLocation(lat,lon)) return false;
    latitude=lat*rad; longitude=lon*rad;
    east=0; north=0; speed=0; pressed.clear(); displayTick=-Infinity;
    roomAnchor=trackedHead && {...trackedHead};
    forwardSwing.reset();
    return true;
  }
  window.addEventListener('earthwalk-teleport',event=>{
    if(gate.isDebugEnabled() && event.detail) teleport(event.detail.lat,event.detail.lon);
  });
  function pressPadKey(lon,solar){
    if(keypad.mode!=='teleport'){
      const timePad=keypad.mode==='time';
      const key=(timePad?timeKeys:dayKeys)[keypad.index];
      if(key==='Set day'){
        const day=Number(keypad.values[0]);
        if(day>=1 && day<=solar.maxDay && earthTime.setDay(day,lon/rad)){
          keypad=null;movementLocked=true;
        }else keypad.message='Enter a whole day from 1 to '+solar.maxDay;
      }else if(key==='Set time'){
        const value=clockEntry(keypad.values[0]);
        if(/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value) && earthTime.setSolarTime(value,lon/rad)){
          keypad=null;movementLocked=true;
        }else keypad.message='Use four digits for a time from 00:00 to 23:59';
      }else{
        let value=keypad.replace?'':keypad.values[0];
        if(key==='Delete')value=value.slice(0,-1);
        else if(value.length<(timePad?4:3))value+=key;
        keypad.values[0]=value;keypad.replace=false;keypad.message='';
      }
      displayTick=-Infinity;
      return;
    }
    const key=padKeys[keypad.index];
    if(key==='Latitude'||key==='Longitude'){
      keypad.field=key==='Latitude'?0:1; keypad.replace=true;
    }else if(key==='Teleport'){
      const values=keypad.values.map(s=>/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)?Number(s):NaN);
      if(teleport(...values)){keypad=null;movementLocked=true;}
      else keypad.message='Latitude −90 to 90 · Longitude −180 to 180';
    }else{
      const i=keypad.field;
      let value=keypad.values[i];
      if(key==='±'){
        value=keypad.replace?'-':(value.startsWith('-')?value.slice(1):'-'+value);
      }else if(key==='Delete'){
        value=keypad.replace?'':value.slice(0,-1);
      }else{
        if(keypad.replace)value='';
        if(value.length<14 && !(key==='.'&&value.includes('.'))) value+=key;
      }
      keypad.values[i]=value;keypad.replace=false;keypad.message='';
    }
    displayTick=-Infinity;
  }
  function menuInput(inputs,lat,lon,date){
    let a=false,b=false,pause=false,editTime=false,trigger=false,x=0,y=0;
    for(const input of inputs){
      const buttons=input.gamepad?.buttons;
      if(input.handedness==='right'){
        if(buttons?.[4]?.pressed)a=true;
        if(buttons?.[5]?.pressed)b=true;
      }else if(input.handedness==='left'){
        if(buttons?.[4]?.pressed)pause=true;
        if(buttons?.[5]?.pressed)editTime=true;
      }
      if(buttons?.[0]?.pressed)trigger=true;
      const [sx,sy]=stick(input);
      if(Math.hypot(sx,sy)>Math.hypot(x,y)){x=sx;y=sy;}
    }
    const activeStick=Math.max(Math.abs(x),Math.abs(y))>.48;
    const neutralStick=Math.max(Math.abs(x),Math.abs(y))<.18;
    if(pause&&!xHeld){
      earthTime.togglePause(); displayTick=-Infinity;
    }
    const paused=earthTime.isPaused();
    if(keypad?.mode==='time'&&!paused){keypad=null;movementLocked=true;displayTick=-Infinity;}
    const mode=a&&!aHeld?'teleport':b&&!bHeld?'day':editTime&&!yHeld&&paused?'time':'';
    const toggled=Boolean(mode);
    if(toggled){
      if(keypad?.mode===mode)keypad=null;
      else {
        let values;
        if(mode==='teleport') values=[(lat/rad).toFixed(5),(lon/rad).toFixed(5)];
        else {
          const solar=earthTime.local(earthTime.now(),lon/rad);
          values=[mode==='day'?String(solar.day):solar.clock.slice(0,5).replace(':','')];
        }
        keypad={mode,values,field:0,replace:true,index:0,message:''};
      }
      movementLocked=true;stickHeld=activeStick;displayTick=-Infinity;
    }
    if(keypad && !toggled){
      if(activeStick&&!stickHeld){
        const cols=keypad.mode==='teleport'?4:3, row=Math.floor(keypad.index/cols),col=keypad.index%cols;
        if(Math.abs(x)>Math.abs(y)) keypad.index=cols*row+(col+Math.sign(x)+cols)%cols;
        else keypad.index=cols*((row-Math.sign(y)+4)%4)+col;
        stickHeld=true;displayTick=-Infinity;
      }
      if(trigger&&!triggerHeld)pressPadKey(lon,keypad.mode==='day'?earthTime.local(date,lon/rad):null);
    }
    if(neutralStick){stickHeld=false;if(!keypad)movementLocked=false;}
    aHeld=a;bHeld=b;xHeld=pause;yHeld=editTime;triggerHeld=trigger;
    return !!keypad || movementLocked || toggled;
  }

  function destination(lat, lon, distanceEast, distanceNorth) {
    const distance = Math.hypot(distanceEast,distanceNorth);
    if (!distance) return [lat,lon,0];
    const bearing = Math.atan2(distanceEast,distanceNorth), arc = distance/radius;
    const meridional = Math.cos(lat)*Math.cos(arc)-Math.sin(lat)*Math.sin(arc)*Math.cos(bearing);
    const transverse = Math.sin(arc)*Math.sin(bearing);
    const sinNext = Math.sin(lat)*Math.cos(arc)+Math.cos(lat)*Math.sin(arc)*Math.cos(bearing);
    const nextLat = Math.atan2(sinNext,Math.hypot(meridional,transverse));
    const nextLon = lon+Math.atan2(transverse,meridional);
    const finalBearing = Math.atan2(Math.sin(bearing)*Math.cos(lat),
      Math.cos(lat)*Math.cos(arc)*Math.cos(bearing)-Math.sin(lat)*Math.sin(arc));
    return [nextLat, Math.atan2(Math.sin(nextLon),Math.cos(nextLon)), finalBearing-bearing];
  }
  function move(right, forward, heading, dt) {
    if(!gate.isStarted()) return;
    const magnitude = Math.hypot(right,forward), scale = magnitude>car ? car/magnitude : 1;
    speed = magnitude*scale;
    const dx = (right*Math.cos(heading)+forward*Math.sin(heading))*dt*scale;
    const dn = (forward*Math.cos(heading)-right*Math.sin(heading))*dt*scale;
    const [lat,lon,turn] = destination(latitude,longitude,dx,dn);
    latitude=lat; longitude=lon; east+=dx; north+=dn;
    if (session) xrYaw+=turn; else yaw+=turn;
  }
  function elapsed(time) {
    if(!gate.isStarted()) return 0;
    const dt = lastTime===null ? 0 : Math.max(0,time-lastTime)/1000;
    lastTime=time;
    return dt;
  }
  function stick(source) {
    const axes=source.gamepad?.axes;
    if (!axes || axes.length<2) return [0,0];
    const index=axes.length>=4 ? 2 : 0;
    const x=axes[index], y=-axes[index+1], mag=Math.hypot(x,y);
    const dead=0.12;
    if (mag<=dead) return [0,0];
    const factor=(Math.min(mag,1)-dead)/((1-dead)*mag);
    return [x*factor,y*factor];
  }
  function rotate(m, angle) {
    const c=Math.cos(angle), s=Math.sin(angle), out=new Float32Array(m);
    for(let i=0;i<16;i+=4){out[i]=c*m[i]-s*m[i+2];out[i+2]=s*m[i]+c*m[i+2];}
    return out;
  }
  function fmt(v,pos,neg){return Math.abs(v/rad).toFixed(5)+'° '+(v>=0?pos:neg);}
  const civilFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone:'America/Toronto', year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'short'
  });
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const directions = ['N','NE','E','SE','S','SW','W','NW'];
  function readInstruments(date, angle) {
    const p = Object.fromEntries(civilFormat.formatToParts(date).map(v=>[v.type,v.value]));
    const dayOfYear = 1+(Date.UTC(+p.year,+p.month-1,+p.day)-Date.UTC(+p.year,0,1))/86400000;
    const degrees = ((angle/rad)%360+360)%360;
    const cardinal = directions[Math.round(degrees/45)%8];
    return {
      clock:p.hour+':'+p.minute+':'+p.second+' '+p.timeZoneName,
      date:months[+p.month-1]+' '+Number(p.day)+', '+p.year+' · Day '+dayOfYear,
      heading:String(Math.round(degrees)%360).padStart(3,'0')+'° '+cardinal,
      northAngle:-degrees
    };
  }
  function info(time,date,lat,lon) {
    if(!gate.isDebugEnabled() || time-displayTick<180) return;
    displayTick=time;
    const la=fmt(lat,'N','S'), lo=fmt(lon,'E','W');
    const coord=la+'   '+lo, instruments=readInstruments(date,signedHeading);
    show(el('coords'),coord);show(el('lat'),la);show(el('lon'),lo);
    show(el('clock'),instruments.clock);show(el('simdate'),instruments.date);
    show(el('speed'),(speed*3.6).toFixed(1)+' km/h');
    show(el('heading'),instruments.heading);
    const needle=el('needle');
    if(needle)needle.style.transform='rotate('+instruments.northAngle+'deg)';
    const solar=earthTime.local(date,lon/rad);
    show(el('solar-clock'),solar.clock);show(el('solar-date'),solar.date);
    earthTime.refresh(date,lon/rad);
    if(session && hud) hud.update(coord,instruments,solar);
  }

  function desktop(time) {
    if(navigationSuspended || !gate.isStarted() || session || !gate.isDebugEnabled()) return;
    const monitor=desktopPerformance&&!document.hidden?desktopPerformance:null;
    if(!monitor){runDesktop(time);return;}
    const start=monitor.begin(),stages={};let rendered=false;
    try{runDesktop(time,stages,start);rendered=true;}
    finally{monitor.end(time,start,rendered,stages);}
  }
  function runDesktop(time,stages,start) {
    desktopRequest=requestAnimationFrame(desktop);
    const dt=elapsed(time), ratio=Math.min(1.5,window.devicePixelRatio||1);
    const w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const x=Number(pressed.has('KeyD')||pressed.has('ArrowRight'))-Number(pressed.has('KeyA')||pressed.has('ArrowLeft'));
    const y=Number(pressed.has('KeyW')||pressed.has('ArrowUp'))-Number(pressed.has('KeyS')||pressed.has('ArrowDown'));
    const factor=(pressed.has('ShiftLeft')||pressed.has('ShiftRight')?car:walk)/Math.max(1,Math.hypot(x,y));
    if(gate.isDebugEnabled()) {
      move(x*factor,y*factor,yaw,dt);
      signedHeading=yaw;
    }
    const cp=Math.cos(pitch),sp=Math.sin(pitch),f=1/Math.tan(32*rad);
    const eyeHeight=standingEyeHeightMeters(gate.getCharacter());
    const transform=rotate([1,0,0,0,0,cp,sp,0,0,-sp,cp,0,0,eyeHeight,0,1],yaw);
    const projection=gl?geometryProjection(f*h/w,f):new Float32Array([f*h/w,0,0,0,0,f,0,0,0,0,-1.0001,-1,0,0,-.10001,0]);
    const date=earthTime.now(time);
    if (gl) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,w,h);
      clearGeometryDepth(gl,{x:0,y:0,width:w,height:h});
    }
    const beforeScene=stages?performance.now():0;
    if(stages)stages.prepareMs=beforeScene-start;
    const scene={projection,transform,lat:latitude/rad,lon:longitude/rad,date,east,north,height:eyeHeight};
    if(gl){
      const eye=geometryEye(transform,transform,projection,{x:0,y:0,width:w,height:h});
      const frame={lat:scene.lat,lon:scene.lon,date,east,north,eyes:[eye],depthBits:gl.getParameter(gl.DEPTH_BITS)};
      scene.geometryFrame=frame;scene.geometryEye=eye;
      prepareTerrainFrame(frame,'desktop',time);
    }
    render(scene);
    const beforeInfo=stages?performance.now():0;
    if(stages)stages.sceneMs=beforeInfo-beforeScene;
    info(time,date,latitude,longitude);
    if(stages)stages.debugMs=performance.now()-beforeInfo;
  }
  let drag=null;
  canvas.addEventListener('pointerdown',e=>{if(!gate.isDebugEnabled())return;canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};});
  canvas.addEventListener('pointermove',e=>{
    if(!gate.isDebugEnabled()||!drag||e.pointerId!==drag.id)return;
    yaw+=(e.clientX-drag.x)*0.004; pitch=Math.max(-1.53,Math.min(1.53,pitch-(e.clientY-drag.y)*0.004));
    drag.x=e.clientX;drag.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture',()=>drag=null);
  const keys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'];
  const isField=target=>target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName);
  document.addEventListener('focusin',e=>{if(isField(e.target))pressed.clear();});
  window.addEventListener('keydown',e=>{if(gate.isDebugEnabled()&&!isField(e.target)&&keys.includes(e.code)&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();pressed.add(e.code);}});
  window.addEventListener('keyup',e=>pressed.delete(e.code));
  window.addEventListener('blur',()=>{pressed.clear();lastTime=null;});
  document.addEventListener('visibilitychange',()=>{
    pressed.clear();lastTime=null;forwardSwing.reset();
    if(desktopPerformance){desktopPerformance.flush();desktopPerformance.reset();
      recordPerformance('desktop',{event:'visibility',hidden:document.hidden});}
  });

  // A small stereoscopic panel 1.35 m from the viewer, using each eye's own frustum.
  function makeHud() {
    const vs='attribute vec2 corner; uniform mat4 projection, eyeInverse, head; uniform vec3 panel; varying vec2 uv; void main(){uv=vec2(corner.x,1.-corner.y);gl_Position=projection*eyeInverse*head*vec4((corner.x-.5)*panel.x,(corner.y-.5)*panel.y+panel.z,-1.35,1.);}';
    const fs='precision mediump float; varying vec2 uv; uniform sampler2D label;void main(){gl_FragColor=texture2D(label,uv);}';
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);gl.attachShader(program,sh);gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const corner=gl.getAttribLocation(program,'corner');
    const loc=Object.fromEntries(['projection','eyeInverse','head','label','panel'].map(k=>[k,gl.getUniformLocation(program,k)]));
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
    const tex=gl.createTexture(), image=document.createElement('canvas');image.width=1024;image.height=244;
    const ctx=image.getContext('2d');
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    return {
      update(coord, instruments, solar){
        const height=keypad?680:298;
        if(image.height!==height)image.height=height;
        ctx.clearRect(0,0,1024,height);
        if(keypad){
          ctx.fillStyle='rgba(12,18,22,.96)';ctx.fillRect(0,0,1024,height);
          ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle='#fff';ctx.font='bold 43px sans-serif';
          const dayPad=keypad.mode==='day', timePad=keypad.mode==='time', cols=dayPad||timePad?3:4, cell=968/cols;
          ctx.fillText(dayPad?'Set day of year':timePad?'Set local mean solar time':'Teleport',34,53);
          ctx.font='27px sans-serif';ctx.fillText('Thumbstick to select · Trigger to press · '+(dayPad?'B':timePad?'Y':'A')+' to close',34,105);
          if(dayPad||timePad){
            ctx.fillStyle='#674b39';ctx.fillRect(34,141,950,76);
            ctx.fillStyle='#fff';ctx.font='32px monospace';
            ctx.fillText(timePad?clockEntry(keypad.values[0])+' · Solar time':('Day '+(keypad.values[0]||'…')+' of '+solar.maxDay+' · '+solar.year),48,181);
          }else for(let i=0;i<2;i++){
            const x=34+i*491;
            ctx.fillStyle=i===keypad.field?'#674b39':'#273236';ctx.fillRect(x,141,466,76);
            ctx.fillStyle='#fff';ctx.font='29px monospace';ctx.fillText((i?'LON  ':'LAT  ')+(keypad.values[i]||'…'),x+14,181);
          }
          (dayPad?dayKeys:timePad?timeKeys:padKeys).forEach((key,i)=>{
            const x=34+cell*(i%cols),y=242+87*Math.floor(i/cols);
            ctx.fillStyle=i===keypad.index?'#ffbe8b':'#303d41';ctx.fillRect(x,y,cell-17,72);
            ctx.fillStyle=i===keypad.index?'#172023':'#fff';ctx.font='34px sans-serif';ctx.textAlign='center';
            ctx.fillText(key,x+(cell-17)/2,y+36);
          });
          ctx.textAlign='left';ctx.fillStyle='#f0d2b6';ctx.font='27px sans-serif';
          ctx.fillText(keypad.message||(timePad?'Enter four digits · HH:MM · Calendar paused':dayPad?'Local solar calendar · The time of day is preserved':'Negative latitude = south · Negative longitude = west'),34,632);
        }else{
        ctx.fillStyle='rgba(12,18,22,.78)';ctx.fillRect(0,0,1024,height);
        ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#fff';
        ctx.font='bold 37px monospace';ctx.fillText(coord,30,48);
        ctx.font='30px sans-serif';ctx.fillText('Montréal · '+instruments.clock,30,100);
        ctx.fillStyle='#e1e6e6';ctx.fillText(instruments.date,30,136);
        ctx.fillStyle='#fff';ctx.fillText('Local mean solar time · '+solar.clock,30,184);
        ctx.fillStyle='#e1e6e6';ctx.fillText(solar.date,30,220);
        ctx.save();ctx.translate(877,79);
        ctx.beginPath();ctx.arc(0,0,45,0,Math.PI*2);
        ctx.strokeStyle='#aeb9b9';ctx.lineWidth=2;ctx.stroke();
        ctx.rotate(instruments.northAngle*rad);
        ctx.fillStyle='#ffbd8c';ctx.beginPath();ctx.moveTo(0,-35);ctx.lineTo(12,10);
        ctx.lineTo(0,4);ctx.lineTo(-12,10);ctx.closePath();ctx.fill();
        ctx.restore();ctx.textAlign='center';ctx.font='31px monospace';ctx.fillStyle='#fff';
        ctx.fillText(instruments.heading+' TRUE',877,164);
        ctx.textAlign='left';ctx.font='24px sans-serif';ctx.fillStyle='#ddc5ac';
        const paused=earthTime.isPaused();
        ctx.fillText('A · Teleport     B · Set day     X · '+(paused?'Resume     Y · Set solar time':'Pause calendar'),30,265);
        if(paused){ctx.textAlign='center';ctx.fillStyle='#ffc296';ctx.fillText('PAUSED',877,216);}
        }
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      },
      draw(view,pose){
        gl.useProgram(program);gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(corner);gl.vertexAttribPointer(corner,2,gl.FLOAT,false,0,0);
        gl.uniform3f(loc.panel,keypad ? .99 : .58,keypad ? .657 : .169,keypad?0:-.28);
        gl.uniformMatrix4fv(loc.projection,false,view.projectionMatrix);
        gl.uniformMatrix4fv(loc.eyeInverse,false,view.transform.inverse.matrix);
        gl.uniformMatrix4fv(loc.head,false,pose.transform.matrix);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(loc.label,0);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(corner);gl.disable(gl.BLEND);
      }
    };
  }
  function xrFrame(time,frame) {
    const monitor=frame.session===session?xrPerformance:null;
    if(!monitor){runXrFrame(time,frame);return;}
    const start=monitor.begin(),stages={};let rendered=false;
    try{rendered=runXrFrame(time,frame,stages,start)===true;}
    finally{if(!rendered)xrSkippedFrames++;monitor.end(time,start,rendered,stages);}
  }
  function runXrFrame(time,frame,stages,start) {
    const active=frame.session;
    if(navigationSuspended || active!==session) return;
    if(!gate.isStarted()){forwardSwing.reset();recenterGesture.reset();return;}
    active.requestAnimationFrame(xrFrame);
    const pose=frame.getViewerPose(space),dt=elapsed(time);
    if(!pose||active.visibilityState!=='visible'){
      suspendProduction(time);
      forwardSwing.reset();recenterGesture.reset();lastTime=null;speed=0;return;
    }
    const raw=pose.transform.matrix;
    // Gesture is sampled once, before calibration and per-eye rendering.
    const debugMenuCommand=gate.isDebugEnabled() && Array.from(active.inputSources).some(source=>
      source.gamepad?.buttons?.[4]?.pressed || source.gamepad?.buttons?.[5]?.pressed);
    const recenter=recenterGesture.sample(frame,space,pose,time,!keypad && !movementLocked && !debugMenuCommand);
    const requested=recenter.request && resetCameraCalibration();
    const calibratedOffset=eyeCalibration.sample(gate.getCharacter(),raw[13],pose.emulatedPosition);
    if(calibratedOffset===null){suspendProduction(time);forwardSwing.reset();recenterGesture.reset();lastTime=null;speed=0;return;}
    if(requested)confirmRecenter(recenter.request);
    resumeProduction(time);
    // Apply a common vertical translation to both eyes, even near the ground.
    const lowestEye=Math.min(raw[13],...pose.views.map(view=>view.transform.matrix[13]));
    const eyeOffset=Math.max(calibratedOffset,.02-lowestEye);
    if(firstAcceptedAt===null || (!settledLogged && time-firstAcceptedAt>=1000)) {
      const first=firstAcceptedAt===null;
      if(first) firstAcceptedAt=time; else settledLogged=true;
      xrDiagnostic(first?'first-accepted-pose':'settled-pose',{
        elapsedMs:time-calibrationStartedAt,characterHeightMeters:gate.getCharacter().heightMeters,
        rawHeadY:raw[13],calibrationOffsetMeters:calibratedOffset,appliedOffsetMeters:eyeOffset,
        calibratedHeadY:raw[13]+eyeOffset,emulatedPosition:pose.emulatedPosition,
        eyes:pose.views.map(view=>({eye:view.eye,rawY:view.transform.matrix[13],
          calibratedY:view.transform.matrix[13]+eyeOffset}))});
    }
    trackedHead={x:raw[12],z:raw[14]};
    function anchored(m){
      const adjusted=new Float32Array(m);
      adjusted[12]-=roomAnchor?.x||0;adjusted[14]-=roomAnchor?.z||0;
      adjusted[13]+=eyeOffset;
      return rotate(adjusted,xrYaw);
    }
    let center=anchored(raw);
    const current=destination(latitude,longitude,center[12],-center[14]);
    const editing=gate.isDebugEnabled() && menuInput(active.inputSources,current[0],current[1],earthTime.now(time));
    center=anchored(raw);
    const heading=Math.hypot(center[8],center[10])>.001 ? Math.atan2(-center[8],center[10]) : signedHeading;
    let right=0,forward=0,movementHeading=heading;
    // Sample once per frame in tracking space; convert metres to the existing m/s command.
    const swing=forwardSwing.sample(frame,space,pose,time,!editing && !recenter.active);
    if(swing.active){
      // Controller azimuth is relative to XR space; stick retains headset heading.
      if(swing.heading!==null){forward=dt>0?swing.distance/dt:0;movementHeading=xrYaw+swing.heading;}
    }else if(!editing && !recenter.active)for(const input of active.inputSources) {
      if(input.handedness!=='left'&&input.handedness!=='right')continue;
      const [x,y]=stick(input),gain=input.handedness==='left'?walk:car;
      right+=gain*x;forward+=gain*y;
    }
    move(right,forward,movementHeading,dt);signedHeading=heading;
    const date=earthTime.now(time), layer=active.renderState.baseLayer;
    if(!layer)return;
    center=anchored(raw);
    const [lat,lon]=destination(latitude,longitude,center[12],-center[14]);
    const beforeInfo=stages?performance.now():0;
    if(stages){stages.prepareMs=beforeInfo-start;stages.sceneMs=0;}
    info(time,date,lat,lon);
    if(stages)stages.debugMs=performance.now()-beforeInfo;
    gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
    const geometryViews=Array.from(pose.views,view=>geometryEye(anchored(view.transform.matrix),center,view.projectionMatrix,layer.getViewport(view)));
    const geometryFrame={lat:lat/rad,lon:lon/rad,date,east:east+center[12],north:north-center[14],eyes:geometryViews,depthBits:gl.getParameter(gl.DEPTH_BITS)};
    prepareTerrainFrame(geometryFrame,'xr',time);
    let eyeIndex=0;
    for(const view of pose.views){
      const v=layer.getViewport(view);gl.viewport(v.x,v.y,v.width,v.height);
      clearGeometryDepth(gl,v);
      const transform=anchored(view.transform.matrix);
      const beforeScene=stages?performance.now():0;
      render({projection:view.projectionMatrix,transform,lat:lat/rad,lon:lon/rad,date,
        east:east+transform[12],north:north-transform[14],height:transform[13],geometryFrame,geometryEye:geometryViews[eyeIndex++]});
      gl.disable(gl.DEPTH_TEST);gl.depthMask(true);
      if(stages)stages.sceneMs+=performance.now()-beforeScene;
      if(gate.isDebugEnabled() && hud){
        const beforeHud=stages?performance.now():0;
        hud.draw(view,pose);
        if(stages)stages.debugMs+=performance.now()-beforeHud;
      }
    }
    return true;
  }
  async function begin() {
    if(navigationSuspended || !gate.isStarted() || enter.disabled) return;
    if(!gl){show(status,'VR requires WebGL. Reload in a supported VR browser.');return;}
    if(session){await session.end();return;}
    if(!navigator.xr){show(status,'Open this world in Meta Quest Browser to enter VR.');return;}
    enter.disabled=true;
    try{
      const active=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});
      if(navigationSuspended){await active.end();return;}
      session=active; cancelAnimationFrame(desktopRequest); stopDesktopPerformance(); pressed.clear(); lastTime=null; xrYaw=yaw;
      xrSkippedFrames=0;
      const resetSwing=()=>{
        if(active.visibilityState!=='visible')suspendProduction();
        forwardSwing.reset();recenterGesture.reset();lastTime=null;
        if(xrPerformance){xrPerformance.flush();xrPerformance.reset();
          recordPerformance('xr',{event:'visibility',visibility:active.visibilityState,session:xrSessionNumber});}
      };
      xrSessionNumber++;calibrationNumber=0;referenceSpaceType=null;
      const resetReference=()=>resetReferenceCalibration('reference-space-reset');
      resetReferenceCalibration('session-entry');
      active.addEventListener('visibilitychange',resetSwing);
      active.addEventListener('end',()=>{
        suspendProduction();
        active.removeEventListener('visibilitychange',resetSwing);
        const hadPerformance=!!xrPerformance;
        if(xrPerformance){
          xrPerformance.flush();xrPerformance.dispose();xrPerformance=null;
          recordPerformance('xr',{event:'session-end',session:xrSessionNumber,unrenderedCallbacks:xrSkippedFrames});
        }
        space?.removeEventListener('reset',resetReference);
        resetReferenceCalibration('session-end');referenceSpaceType=null;
        keypad=null;roomAnchor=null;trackedHead=null;aHeld=false;bHeld=false;xHeld=false;yHeld=false;triggerHeld=false;stickHeld=false;movementLocked=false;
        session=null;space=null;lastTime=null;displayTick=-Infinity;yaw=signedHeading;
        show(enter,'Enter VR');enter.disabled=false;
        show(status,gate.isDebugEnabled()?'Desktop preview':'Game paused. Enter VR to resume.');
        // The headset owner can retrieve the JSON from browser downloads after leaving VR.
        // Browsers may block automatic downloads; explicit export remains available.
        if(hadPerformance)exportPerformance();
        if(!navigationSuspended && gate.isDebugEnabled()){
          startDesktopPerformance();
          desktopRequest=requestAnimationFrame(desktop);
        }
      },{once:true});
      if(gl.makeXRCompatible)await gl.makeXRCompatible();
      if(session!==active)return;
      let nextSpace,nextType;
      try {nextSpace=await active.requestReferenceSpace('local-floor');nextType='local-floor';}
      catch {if(session!==active)return;nextSpace=await active.requestReferenceSpace('local');nextType='local';}
      if(session!==active)return;
      space=nextSpace;referenceSpaceType=nextType;
      xrDiagnostic('reference-space-selected');
      space.addEventListener('reset',resetReference);
      const {layer,details}=createXrLayer(active,gl,xrOptions);
      active.updateRenderState({baseLayer:layer,...geometryDepthRange});
      gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);details.depthBits=gl.getParameter(gl.DEPTH_BITS);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      if(xrOptions.enabled){
        const report=metrics=>recordPerformance('xr',metrics,{...details,session:xrSessionNumber});
        xrPerformance=createXrPerformanceMonitor({gl,report,refreshRate:()=>active.frameRate});
        report({event:'session-start',refreshRateHz:active.frameRate??null,
          gpuTimerSupported:xrPerformance.gpuTimerSupported});
      }
      if(gate.isDebugEnabled()) hud ||= makeHud();
      displayTick=-Infinity;
      show(enter,'Exit VR');show(status,'Immersive VR');enter.disabled=false;
      active.requestAnimationFrame(xrFrame);
    }catch(error){
      if(session) await session.end().catch(()=>{});
      show(status,'VR session could not start. '+error.message);enter.disabled=false;
    }
  }
  // Vegetation belongs to the active world, not an individual desktop/XR session.
  // Existing geometry frames already supply the same simulated Date to both eyes.
  let vegetationLoad=null;
  function startVegetation() {
    if(!render.setVegetationData || vegetationLoad)return;
    const controller=new AbortController();
    vegetationLoad=controller;
    window.addEventListener('pagehide',disposeVegetation);
    loadLocalVegetation({signal:controller.signal}).then(data=>{
      if(vegetationLoad!==controller || controller.signal.aborted)return;
      render.setVegetationData(data);
      console.info('[Deadworld vegetation] Local data ready');
    }).catch(error=>{
      if(vegetationLoad===controller && !controller.signal.aborted)
        console.warn('[Deadworld vegetation] Unavailable; continuing without grass',error);
    });
  }
  function disposeVegetation(event) {
    // A back/forward cached document retains the same active world and resources.
    if(event.persisted)return;
    window.removeEventListener('pagehide',disposeVegetation);
    vegetationLoad?.abort();
    vegetationLoad=null;
    render.disposeVegetation?.();
  }
  function beginGameplay() {
    if(navigationSuspended)return;
    // Publish validated startup state first; menu and renderer initialization time never count.
    forwardSwing.reset();
    pressed.clear(); drag=null; lastTime=null; displayTick=-Infinity;
    enter.disabled = !gl;
    startVegetation();
    if(gate.isDebugEnabled()){
      earthTime.begin(performance.now(),gate.getStartSettings().epochMs);
      startDesktopPerformance();
      desktopRequest=requestAnimationFrame(desktop);
    }else{
      show(status,gl?'Game paused. Enter VR to begin.':'VR requires WebGL. Reload in a supported VR browser.');
    }
  }
  enter.addEventListener('click',begin);
  return Object.freeze({beginGameplay,debugTeleport:teleport,resetCameraCalibration,
    suspendForNavigation(){navigationSuspended=true;cancelAnimationFrame(desktopRequest);pressed.clear();
      earthTime.suspend();enter.disabled=true;session?.end().catch(()=>{});},
    ...(performanceHistory?{exportPerformance,performanceSnapshot}:{})});
}
