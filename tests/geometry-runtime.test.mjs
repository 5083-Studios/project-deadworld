import assert from 'node:assert/strict';
import {geometryProjection,geometryDepthRange,geometryEye,clearGeometryDepth,createXrLayer} from '../src/runtime/xr-performance.js';
for(const [z,expected] of [[-geometryDepthRange.depthNear,-1],[-geometryDepthRange.depthFar,1]])assert.ok(Math.abs((p[10]*z+p[14])/-z-expected)<1e-6);
const center=[1,0,0,0,0,1,0,0,0,0,1,0,3,1.6,4,1];
const eye=center.slice();eye[12]+=0.032;eye[14]-=0.01;eye[13]=1.55;
const asymmetric=p.slice();asymmetric[8]=.2;
const v={x:100,y:0,width:100,height:200};
const out=geometryEye(eye,center,asymmetric,v);
assert.ok(Math.abs(out.transform[12]-.032)<1e-6);
assert.ok(Math.abs(out.transform[14]+.01)<1e-6);
assert.ok(Math.abs(out.transform[13]-1.55)<1e-6);
assert.equal(out.projection,asymmetric);assert.deepEqual(out.viewport,v);
const calls=[];const gl={SCISSOR_TEST:1,SCISSOR_BOX:2,LESS:3,DEPTH_BUFFER_BIT:4,isEnabled:()=>false,getParameter:()=>[0,0,200,200]};
for(const name of ['enable','disable','scissor','depthMask','clearDepth','depthFunc','clear'])gl[name]=(...args)=>calls.push([name,...args]);
clearGeometryDepth(gl,v);
assert.deepEqual(calls,[['enable',1],['scissor',100,0,100,200],['depthMask',true],['clearDepth',1],['depthFunc',3],['clear',4],['scissor',0,0,200,200],['disable',1]]);
class Layer{constructor(s,g,init){this.init=init;}}
assert.equal(createXrLayer({},gl,{},Layer).layer.init.depth,true);
console.log('Geometry runtime contract fixtures passed');
