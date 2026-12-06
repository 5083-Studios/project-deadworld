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

export function createXrLayer(session,gl,options,Layer=globalThis.XRWebGLLayer) {
  const init={alpha:false,antialias:false,depth:false,stencil:false};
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
    foveationSupported,appliedFoveation}};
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
  try{ext=gl.getExtension('EXT_disjoint_timer_query');}catch{}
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
export function createXrPerformanceMonitor({gl,report,now=()=>performance.now(),refreshRate=()=>null}) {
  const timer=createGpuTimer(gl);
  let last=null,windowStart=null,intervals=[],cpu=[],gpu=[];
  function reset(){timer.dispose();last=null;windowStart=null;intervals=[];cpu=[];gpu=[];}
  return {
    gpuTimerSupported:timer.supported,
    begin(){
      const start=now(),sample=timer.poll();
      if(sample!==null)gpu.push(sample);
      timer.begin();return start;
    },
    end(time,start,rendered){
      timer.end(rendered);
      const duration=now()-start;
      if(!rendered||!Number.isFinite(time)){reset();return;}
      if(last!==null&&time<=last)reset();
      if(windowStart===null)windowStart=time;
      if(last!==null)intervals.push(time-last);
      last=time;cpu.push(duration);
      if(time-windowStart<2000&&cpu.length<240)return;
      const rate=refreshRate(),budget=Number.isFinite(rate)&&rate>0?1000/rate:null;
      const cadence=summarizeMilliseconds(intervals);
      report({refreshRateHz:budget===null?null:rate,
        callbackFps:cadence?Math.round(10000*intervals.length/intervals.reduce((a,b)=>a+b,0))/10:null,
        intervalMs:cadence,cpuMs:summarizeMilliseconds(cpu),gpuMs:summarizeMilliseconds(gpu),
        longIntervals:budget===null?null:intervals.filter(ms=>ms>budget*1.5).length});
      windowStart=time;intervals=[];cpu=[];gpu=[];
    },
    reset,dispose:reset
  };
}
