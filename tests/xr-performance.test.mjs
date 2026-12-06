import assert from 'node:assert/strict';
import { readXrPerformanceOptions,createXrLayer,summarizeMilliseconds,createXrPerformanceMonitor,createPerformanceReport } from '../src/runtime/xr-performance.js';
import { forwardDebugStartupQuery } from '../src/runtime/release-launcher.js';

assert.deepEqual(readXrPerformanceOptions(''),{enabled:false,scale:undefined,foveation:undefined});
assert.deepEqual(readXrPerformanceOptions('?xrPerf=1&xrScale=.8&xrFoveation=.5'),{enabled:true,scale:.8,foveation:.5});
assert.deepEqual(readXrPerformanceOptions('?xrPerf=1&xrPerf=1&xrScale=.8&xrScale=.9&xrFoveation=2'),{enabled:false,scale:undefined,foveation:undefined});
assert.equal(readXrPerformanceOptions('?xrScale=0.49').scale,undefined);
assert.equal(readXrPerformanceOptions('?xrScale=1e0').scale,undefined);
assert.equal(readXrPerformanceOptions('?xrFoveation=0').foveation,0);
class Layer {constructor(session,gl,init){this.init=init;this.fixedFoveation=.2;this.framebufferWidth=100;this.framebufferHeight=200;}}
const defaults=createXrLayer({}, {},readXrPerformanceOptions(''),Layer);
assert.deepEqual(defaults.layer.init,{alpha:false,antialias:false,depth:false,stencil:false});
assert.equal(defaults.layer.fixedFoveation,.2);
const scaled=createXrLayer({}, {},readXrPerformanceOptions('?xrScale=.8&xrFoveation=.5'),Layer);
assert.equal(scaled.layer.init.framebufferScaleFactor,.8);
assert.equal(scaled.details.appliedFoveation,.5);
class Unsupported {constructor(){this.fixedFoveation=null;}}
assert.equal(createXrLayer({}, {},readXrPerformanceOptions('?xrFoveation=1'),Unsupported).details.foveationSupported,false);
const url=new URL(forwardDebugStartupQuery('https://example.test/releases/id/index.html?dw-pin=abc','?debug=1&xrPerf=1&xrScale=.8&xrFoveation=.5&other=1'));
assert.equal(url.searchParams.get('dw-pin'),'abc');
assert.equal(url.searchParams.get('debug'),'1');
assert.equal(url.searchParams.get('xrPerf'),'1');
assert.equal(url.searchParams.get('xrScale'),'.8');
assert.equal(url.searchParams.get('xrFoveation'),'.5');
assert.equal(url.searchParams.has('other'),false);
assert.equal(summarizeMilliseconds([]),null);
assert.deepEqual(summarizeMilliseconds([3,1,2]),{samples:3,mean:2,p95:3,max:3});
let tick=0,reports=[];
const mon=createXrPerformanceMonitor({gl:{getExtension:()=>null},now:()=>tick,report:r=>reports.push(r),refreshRate:()=>100});
for(let t=0;t<=2000;t+=10){tick=t;const start=mon.begin();tick+=3;mon.end(t,start,true);}
assert.equal(reports.length,1);
assert.equal(reports[0].callbackFps,100);
assert.equal(reports[0].cpuMs.mean,3);
assert.equal(reports[0].longIntervals,0);
assert.equal(reports[0].gpuMs,null);
mon.reset();tick=3000;mon.end(3000,3000,false);
tick=9000;mon.end(9000,9000,true);
assert.equal(reports.length,1);
mon.dispose();
let created=0,deleted=0,ends=0,available=false,disjoint=false;
const ext={TIME_ELAPSED_EXT:1,QUERY_RESULT_AVAILABLE_EXT:2,QUERY_RESULT_EXT:3,GPU_DISJOINT_EXT:4,
  createQueryEXT:()=>({id:++created}),beginQueryEXT(){},endQueryEXT(){ends++;},
  getQueryObjectEXT:(q,p)=>p===2?available:2500000,deleteQueryEXT(){deleted++;}};
const gpuReports=[];
const gpuMon=createXrPerformanceMonitor({gl:{getExtension:()=>ext,getParameter:()=>disjoint},now:()=>tick,report:r=>gpuReports.push(r)});
tick=0;gpuMon.end(0,gpuMon.begin(),true);
tick=10;gpuMon.end(10,gpuMon.begin(),true);
assert.equal(created,1);
available=true;tick=2000;gpuMon.end(2000,gpuMon.begin(),true);
assert.equal(gpuReports[0].gpuMs.mean,2.5);
assert.equal(created,2);
disjoint=true;tick=4000;gpuMon.end(4000,gpuMon.begin(),true);
assert.equal(gpuReports[1].gpuMs,null);
gpuMon.dispose();
assert.equal(created,deleted);
assert.equal(ends,created);
// Phase 2: Canvas/desktop has no GPU timer or authoritative refresh rate.
const desktopReports=[];
const desktopMon=createXrPerformanceMonitor({gl:null,now:()=>tick,report:r=>desktopReports.push(r)});
assert.equal(desktopMon.gpuTimerSupported,false);
for(let t=0;t<=2000;t+=10){
  tick=t;const start=desktopMon.begin();tick+=4;
  desktopMon.end(t,start,true,{prepareMs:1,sceneMs:2,debugMs:.5});
}
assert.equal(desktopReports.length,1);
assert.equal(desktopReports[0].frameCount,201);
assert.equal(desktopReports[0].callbackFps,100);
assert.equal(desktopReports[0].gpuMs,null);
assert.equal(desktopReports[0].refreshRateHz,null);
assert.equal(desktopReports[0].longIntervals,null);
assert.equal(desktopReports[0].stages.prepareMs.mean,1);
assert.equal(desktopReports[0].stages.sceneMs.mean,2);
assert.equal(desktopReports[0].stages.debugMs.mean,.5);
assert.equal(desktopReports[0].intervalSamplesMs.length,200);
tick=2010;desktopMon.end(2010,desktopMon.begin(),true,{sceneMs:3});
assert.equal(desktopMon.flush(),true);
assert.equal(desktopReports[1].frameCount,1);
assert.equal(desktopReports[1].stages.prepareMs,null);
assert.equal(desktopReports[1].stages.sceneMs.mean,3);
assert.equal(desktopMon.flush(),false);
desktopMon.reset();
tick=9000;desktopMon.end(9000,desktopMon.begin(),true);
tick=9010;desktopMon.end(9010,desktopMon.begin(),false);
assert.equal(desktopReports[2].frameCount,1);
assert.equal(desktopReports[2].intervalMs,null);
desktopMon.dispose();
const history=createPerformanceReport({releaseId:'test'},{limit:2});
history.record({mode:'desktop'});history.record({mode:'xr'});history.record({event:'session-end'});
const snapshot=history.snapshot();
assert.equal(snapshot.schemaVersion,1);
assert.equal(snapshot.releaseId,'test');
assert.equal(snapshot.omittedRecords,1);
assert.deepEqual(snapshot.records,[{mode:'xr'},{event:'session-end'}]);
assert.equal(history.snapshot().records.length,2);
assert.throws(()=>createPerformanceReport({}, {limit:0}),RangeError);
assert.throws(()=>createPerformanceReport({}, {limit:301}),RangeError);
console.log('XR and desktop performance tests passed');
