import assert from 'node:assert/strict';
import {planTerrainChunks,buildTerrainChunk,createTerrainMeshBuild} from '../src/rendering/terrain-mesh.js';
const field={size:257,pack:{width:32000,height:32000},sample:(x,y)=>100+x*.02-y*.03+10*Math.sin(x/125)*Math.cos(y/125)};
const view={field,x:16000,y:16000};
const plan=planTerrainChunks(view);
assert.equal(plan.length,64);
assert.deepEqual([...new Set(plan.map(c=>c.step))].sort((a,b)=>a-b),[1,2,4]);
const edgeView={field,x:0,y:0};
assert.deepEqual([...new Set(planTerrainChunks(edgeView).map(c=>c.step))].sort((a,b)=>a-b),[1,2,4,8]);
assert.throws(()=>planTerrainChunks({field,x:-1,y:0}));
assert.throws(()=>planTerrainChunks({field:{...field,size:129},x:0,y:0}));
assert.throws(()=>buildTerrainChunk(field,{x:0,y:0,step:1,north:true}));
const job=createTerrainMeshBuild(view);
for(let i=0;i<63;i++){assert.equal(job.step(),null);assert.equal(job.pending,true);}
const built=job.step();
assert.equal(built.meshes.length,64);
assert.equal(job.pending,false);
assert.equal(job.step(),built);
const cancelled=createTerrainMeshBuild(view);
cancelled.step();cancelled.cancel();
assert.equal(cancelled.step(),null);
assert.equal(cancelled.pending,false);
function edge(mesh,axis,coordinate){
  const {vertices:v,indices}=mesh, segments=[];
  // Each exterior boundary edge is encountered once in a correctly wound chunk.
  for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){
    const a=indices[i+k]*5,b=indices[i+(k+1)%3]*5;
    if(v[a+axis]===coordinate&&v[b+axis]===coordinate){
      const p=Array.from(v.subarray(a,a+5)),q=Array.from(v.subarray(b,b+5));
      segments.push(JSON.stringify(p[1-axis]<q[1-axis]?[p,q]:[q,p]));
    }
  }
  return segments.sort();
}
function verify(layout){
  let triangles=0,bytes=0;
  for(let n=0;n<64;n++){
    const m=layout[n],v=m.vertices,t=m.indices,c=m.chunk;
    assert.ok(v.length/5<=1089);
    assert.ok(t.length%3===0);
    for(let i=0;i<v.length;i+=5){
      assert.ok(Math.abs(v[i+2]-field.sample(v[i],v[i+1]))<.001);
      assert.ok(Number.isFinite(v[i+3])&&Number.isFinite(v[i+4]));
    }
    for(let i=0;i<t.length;i+=3){
      const a=t[i]*5,b=t[i+1]*5,d=t[i+2]*5;
      assert.ok(a<v.length&&b<v.length&&d<v.length);
      assert.ok((v[b]-v[a])*(v[d+1]-v[a+1])-(v[b+1]-v[a+1])*(v[d]-v[a])>0);
    }
    if(c.x<7)assert.deepEqual(edge(m,0,(c.x+1)*4000),edge(layout[n+1],0,(c.x+1)*4000));
    if(c.y<7)assert.deepEqual(edge(m,1,(c.y+1)*4000),edge(layout[n+8],1,(c.y+1)*4000));
    triangles+=t.length/3;bytes+=v.byteLength+t.byteLength;
  }
  assert.ok(triangles<2*256*256);
  assert.ok(bytes<3*1024*1024);
  return {triangles,bytes};
}
const center=verify(built.meshes);
const corner=verify(planTerrainChunks(edgeView).map(c=>buildTerrainChunk(field,c)));
assert.throws(()=>buildTerrainChunk({...field,sample:()=>null},plan[0]));
console.log('Terrain mesh fixtures passed', {center,corner});
