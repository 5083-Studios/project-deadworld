// Opt-in runtime diagnostics; no simulation or gameplay changes.
export function readXrPerformanceOptions(search) {
  const params=new URLSearchParams(search);
  const one=key=>{const v=params.getAll(key);return v.length===1?v[0]:null;};
  const number=(key,min,max)=>{
    const v=one(key);
    if(v===null||!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(v))return undefined;
    const n=Number(v);return n>=min&&n<=max?n:undefined;
  };
  return Object.freeze({enabled:one('xrPerf')==='1',scale:number('xrScale',.5,1),
    foveation:number('xrFoveation',0,1)});
}

export function createXrLayer(session,gl,options,Layer=globalThis.XRWebGLLayer,geometry=false) {
  const init={alpha:false,antialias:false,depth:geometry,stencil:false};
  if(options.scale!==undefined)init.framebufferScaleFactor=options.scale;
  const layer=new Layer(session,gl,init);
  let foveationSupported=false,appliedFoveation=null;
  try{
    if(typeof layer.fixedFoveation==='number'){
      foveationSupported=true;
      if(options.foveation!==undefined)layer.fixedFoveation=options.foveation;
      appliedFoveation=layer.fixedFoveation;
    }
  }catch{foveationSupported=false;appliedFoveation=null;}
  return {layer,details:{requestedScale:options.scale??null,framebufferWidth:layer.framebufferWidth,
    framebufferHeight:layer.framebufferHeight,requestedFoveation:options.foveation??null,
    foveationSupported,appliedFoveation,...(geometry?{depthRequested:true}:{})}};
}

export function summarizeMilliseconds(values) {
  if(!values.length)return null;
  const sorted=[...values].sort((a,b)=>a-b),round=n=>Math.round(n*100)/100;
  return {samples:sorted.length,mean:round(sorted.reduce((a,b)=>a+b,0)/sorted.length),
    p95:round(sorted[Math.ceil(sorted.length*.95)-1]),max:round(sorted[sorted.length-1])};
}

// Optional WebGL1 timer: one outstanding query; never block for results.
function createGpuTimer(gl) {
  let ext=null,pending=null,active=false;
  try{ext=gl?.getExtension('EXT_disjoint_timer_query')??null;}catch{}
  function discard(){
    if(active){try{ext.endQueryEXT(ext.TIME_ELAPSED_EXT);}catch{}active=false;}
    if(pending){try{ext.deleteQueryEXT(pending);}catch{}pending=null;}
  }
  return {
    supported:!!ext,
    poll(){
      if(!ext||!pending||active)return null;
      try{
        if(!ext.getQueryObjectEXT(pending,ext.QUERY_RESULT_AVAILABLE_EXT))return null;
        const ns=gl.getParameter(ext.GPU_DISJOINT_EXT)?null:ext.getQueryObjectEXT(pending,ext.QUERY_RESULT_EXT);
        discard();return Number.isFinite(ns)&&ns>=0?ns/1e6:null;
      }catch{discard();ext=null;return null;}
    },
    begin(){
      if(!ext||pending)return;
      try{pending=ext.createQueryEXT();if(pending){ext.beginQueryEXT(ext.TIME_ELAPSED_EXT,pending);active=true;}}
      catch{discard();ext=null;}
    },
    end(rendered){
      if(!active)return;
      try{ext.endQueryEXT(ext.TIME_ELAPSED_EXT);active=false;if(!rendered)discard();}
      catch{discard();ext=null;}
    },
    dispose:discard
  };
}

// Callback cadence is not compositor FPS; CPU time is synchronous submission work.
// This monitor is used by the mutually exclusive desktop and XR runtime loops.
export function createXrPerformanceMonitor({gl,report,now=()=>performance.now(),refreshRate=()=>null}) {
  const timer=createGpuTimer(gl);
  let last=null,windowStart=null,intervals=[],cpu=[],gpu=[];
  const stages={prepareMs:[],sceneMs:[],debugMs:[]};
  function clearWindow(){
    intervals=[];cpu=[];gpu=[];
    for(const samples of Object.values(stages))samples.length=0;
  }
  function reset(){timer.dispose();last=null;windowStart=null;clearWindow();}
  function flush(){
    if(!cpu.length)return false;
    const rate=refreshRate(),budget=Number.isFinite(rate)&&rate>0?1000/rate:null;
    const cadence=summarizeMilliseconds(intervals);
    report({event:'window',startTimeMs:windowStart,endTimeMs:last,frameCount:cpu.length,
      refreshRateHz:budget===null?null:rate,
      callbackFps:cadence?Math.round(10000*intervals.length/intervals.reduce((a,b)=>a+b,0))/10:null,
      intervalMs:cadence,cpuMs:summarizeMilliseconds(cpu),gpuMs:summarizeMilliseconds(gpu),
      stages:Object.fromEntries(Object.entries(stages).map(([key,values])=>[key,summarizeMilliseconds(values)])),
      intervalSamplesMs:intervals.map(ms=>Math.round(ms*1000)/1000),
      cpuSamplesMs:cpu.map(ms=>Math.round(ms*1000)/1000),gpuSamplesMs:gpu.map(ms=>Math.round(ms*1000)/1000),
      longIntervals:budget===null?null:intervals.filter(ms=>ms>budget*1.5).length});
    windowStart=last;clearWindow();return true;
  }
  return {
    gpuTimerSupported:timer.supported,
    begin(){
      const start=now(),sample=timer.poll();
      if(sample!==null)gpu.push(sample);
      timer.begin();return start;
    },
    end(time,start,rendered,stageTimes){
      timer.end(rendered);
      const duration=now()-start;
      if(!rendered||!Number.isFinite(time)){flush();reset();return;}
      if(last!==null&&time<=last){flush();reset();}
      if(windowStart===null)windowStart=time;
      if(last!==null)intervals.push(time-last);
      last=time;cpu.push(duration);
      if(stageTimes)for(const key of Object.keys(stages)){
        const value=stageTimes[key];
        if(Number.isFinite(value)&&value>=0)stages[key].push(value);
      }
      if(time-windowStart>=2000||cpu.length>=240)flush();
    },
    flush,reset,dispose:reset
  };
}

// Runtime-local report history; retain only the latest bounded window/event records.
// Metadata must be limited to explicit diagnostic fields, not URLs, poses or save data.
export function createPerformanceReport(metadata,{limit=300}={}) {
  if(!Number.isInteger(limit)||limit<1||limit>300)throw new RangeError('Invalid report limit');
  const records=[];let omittedRecords=0;
  return {
    record(entry){
      if(records.length===limit){records.shift();omittedRecords++;}
      records.push(entry);
    },
    snapshot(){
      return {schemaVersion:1,exportedAt:new Date().toISOString(),...metadata,
        omittedRecords,records:records.slice()};
    }
  };
}

// Explicit diagnostic download, outside the frame callback; no network or storage backend.
export function downloadPerformanceReport(snapshot) {
  const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  try{
    link.href=url;link.download='deadworld-performance-'+snapshot.exportedAt.replace(/[:.]/g,'-')+'.json';
    document.body.appendChild(link);link.click();
  }finally{
    link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
}

// Experimental ADR-008 runtime contract; legacy rendering remains the fallback.
export const geometryDepthRange=Object.freeze({depthNear:.05,depthFar:40000});
export function geometryCandidate(search){
  const p=new URLSearchParams(search);
  return p.getAll('xrPerf').length===1&&p.get('xrPerf')==='1'&&p.getAll('geometry').length===1&&p.get('geometry')==='1';
}
export function geometryProjection(x,y){
  const n=geometryDepthRange.depthNear,f=geometryDepthRange.depthFar;
  return new Float32Array([x,0,0,0,0,y,0,0,0,0,-(f+n)/(f-n),-1,0,0,-2*f*n/(f-n),0]);
}
export function geometryEye(transform,center,projection,viewport){
  const relative=new Float32Array(transform);
  relative[12]-=center[12];relative[14]-=center[14];
  return {transform:relative,projection,viewport:{x:viewport.x,y:viewport.y,width:viewport.width,height:viewport.height}};
}
export function clearGeometryDepth(gl,v){
  const enabled=gl.isEnabled(gl.SCISSOR_TEST),box=gl.getParameter(gl.SCISSOR_BOX);
  gl.enable(gl.SCISSOR_TEST);gl.scissor(v.x,v.y,v.width,v.height);
  gl.depthMask(true);gl.clearDepth(1);gl.depthFunc(gl.LESS);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.scissor(...box);if(!enabled)gl.disable(gl.SCISSOR_TEST);
}
