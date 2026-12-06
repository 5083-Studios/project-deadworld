import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeGeometrySources,anchorHeightError,inverseAxes,createTerrainMeshRenderer,MAX_VERTICES,MAX_INDICES} from '../src/rendering/terrain-mesh-renderer.js';
const legacy=readFileSync(new URL('../src/rendering/webgl.js',import.meta.url),'utf8').split('const landFrag = `')[1].split('`;')[0];
const sources=makeGeometrySources(legacy);
assert.ok(!/terrainDistance|uTerrain|texture2D/.test(sources.background));
assert.ok(!/terrainDistance|uTerrain/.test(sources.fragment));
assert.ok(sources.background.includes('sky=mix(sky'));
assert.ok(sources.fragment.includes('texture2D(uBlendColor'));
assert.deepEqual(inverseAxes([0,1,-1,0]).map(x=>x||0),[0,-1,1,0]);
const field={size:257,pack:{width:32000,height:32000},sample:(x,y)=>100+.02*x-.03*y};
const view={field,x:16042,y:16071,axes:[0,1,-1,0]};
view.ground=field.sample(view.x,view.y);
assert.ok(anchorHeightError(view)<.002);
const saddle={...field,sample:(x,y)=>x*y*.001};
const sv={...view,field:saddle,ground:saddle.sample(view.x,view.y)};
assert.ok(anchorHeightError(sv)>.2);
let n=0,uploads=0,draws=0,deletions=0;
const gl={ARRAY_BUFFER:1,ELEMENT_ARRAY_BUFFER:2,STATIC_DRAW:3,NO_ERROR:0,TRIANGLES:4,UNSIGNED_SHORT:5,FLOAT:6,DEPTH_TEST:7,LESS:8,BLEND:9,CULL_FACE:10,
  createBuffer:()=>++n,deleteBuffer:()=>deletions++,bindBuffer(){},bufferData(){},bufferSubData(){uploads++;},getError:()=>0,
  useProgram(){},uniform2f(){},uniformMatrix2fv(){},uniform1f(){},uniform3f(){},uniformMatrix3fv(){},uniformMatrix4fv(){},uniform3fv(){},uniform1i(){},
  disable(){},enable(){},depthFunc(){},depthMask(){},enableVertexAttribArray(){},vertexAttribPointer(){},disableVertexAttribArray(){},drawElements(mode,count,type,offset){assert.equal(mode,4);assert.ok(count>0&&count<=MAX_INDICES);assert.equal(type,5);assert.equal(offset,0);draws++;}};
const mesh=createTerrainMeshRenderer(gl,()=>({p:1,aField:0,aGradient:1}),sources);
for(let i=0;i<63;i++)assert.equal(mesh.prepare(view).ready,false);
const result=mesh.prepare(view);
assert.equal(result.ready,true);assert.equal(uploads,128);
assert.ok(result.layout.vertices<=MAX_VERTICES);
const snapshot={terrain:view,mesh:result,region:{dx:0,dy:0,map:{sizeX:32000,sizeY:32000}},sky:{sun:[0,1,0],moon:{moonlight:0}},lighting:{moon:1,horizon:1,zenith:1,illumination:1},blendField:{waves:[[0,0,0],[0,0,0]]}};
const eye={transform:[1,0,0,0,0,1,0,0,0,0,1,0,-.032,1.65,0,1],projection:[1,0,0,0,0,1,0,0,.1,0,-1,-1,0,0,-.1,0]};
mesh.draw(snapshot,eye);mesh.draw(snapshot,{...eye,transform:eye.transform.map((v,i)=>i===12?.032:v)});
assert.equal(draws,2);assert.equal(uploads,128);
assert.equal(mesh.prepare(view).ready,true);assert.equal(uploads,128);
assert.equal(mesh.prepare({...view,x:20042,ground:field.sample(20042,view.y)}).ready,true);
assert.equal(uploads,130);
assert.equal(mesh.prepare(sv).ready,false);
assert.ok(deletions>=4);
mesh.reset();
