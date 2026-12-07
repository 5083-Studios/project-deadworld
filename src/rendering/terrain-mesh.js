// Experimental Surface-owned CPU geometry for ADR-008. No renderer or simulation integration.
// Field coordinates are metres east/north in the field frame; elevation is absolute metres.
// One immutable published field supplies all chunks, including their shared boundaries.
export const CHUNK_CELLS=32, FIELD_CELLS=256, CHUNKS_PER_AXIS=8;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function checkField(field){
  if(field?.size!==FIELD_CELLS+1||!Number.isFinite(field.pack?.width)||field.pack.width<=0||
     !Number.isFinite(field.pack?.height)||field.pack.height<=0||typeof field.sample!=='function')
    throw new Error('Unsupported terrain mesh field');
}
export function planTerrainChunks(view){
  const field=view?.field;
  checkField(field);
  if(!Number.isFinite(view.x)||!Number.isFinite(view.y)||view.x<0||view.y<0||
     view.x>field.pack.width||view.y>field.pack.height)throw new Error('Invalid terrain mesh anchor');
  const cx=clamp(Math.floor(view.x/field.pack.width*CHUNKS_PER_AXIS),0,CHUNKS_PER_AXIS-1);
  const cy=clamp(Math.floor(view.y/field.pack.height*CHUNKS_PER_AXIS),0,CHUNKS_PER_AXIS-1);
  const step=(x,y)=>{
    const d=Math.max(Math.abs(x-cx),Math.abs(y-cy));
    return d<=1?1:d<=2?2:d<=4?4:8;
  };
  const chunks=[];
  for(let y=0;y<CHUNKS_PER_AXIS;y++)for(let x=0;x<CHUNKS_PER_AXIS;x++){
    const s=step(x,y);
    // Coarse edges receive the finer neighbor's midpoint vertices, not skirts.
    chunks.push(Object.freeze({x,y,step:s,
      south:y>0&&step(x,y-1)<s,east:x<CHUNKS_PER_AXIS-1&&step(x+1,y)<s,
      north:y<CHUNKS_PER_AXIS-1&&step(x,y+1)<s,west:x>0&&step(x-1,y)<s}));
  }
  return Object.freeze(chunks);
}
// Vertices: field x, field y, absolute elevation, dHeight/dFieldX, dHeight/dFieldY.
// Indices: CCW in field XY, hence upward in the east/up/-north rendering convention.
// Arrays are owned by the caller and must be treated as read-only after publication.
export function buildTerrainChunk(field,chunk){
  checkField(field);
  const {x,y,step,south,east,north,west}=chunk;
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=CHUNKS_PER_AXIS||y>=CHUNKS_PER_AXIS||
     ![1,2,4,8].includes(step)||(step===1&&(south||east||north||west)))throw new Error('Invalid terrain chunk');
  const x0=x*CHUNK_CELLS,y0=y*CHUNK_CELLS,x1=x0+CHUNK_CELLS,y1=y0+CHUNK_CELLS;
  const dx=field.pack.width/FIELD_CELLS,dy=field.pack.height/FIELD_CELLS;
  const vertices=[],indices=[],byGrid=new Map();
  const sample=(i,j)=>{
    const h=field.sample(i/FIELD_CELLS*field.pack.width,j/FIELD_CELLS*field.pack.height);
    if(!Number.isFinite(h))throw new Error('Missing terrain mesh elevation');
    return h;
  };
  const vertex=(i,j)=>{
    const key=j*(FIELD_CELLS+1)+i;
    if(byGrid.has(key))return byGrid.get(key);
    const a=Math.max(0,i-1),b=Math.min(FIELD_CELLS,i+1),c=Math.max(0,j-1),d=Math.min(FIELD_CELLS,j+1);
    const index=vertices.length/5;
    vertices.push(i/FIELD_CELLS*field.pack.width,j/FIELD_CELLS*field.pack.height,sample(i,j),
      (sample(b,j)-sample(a,j))/((b-a)*dx),(sample(i,d)-sample(i,c))/((d-c)*dy));
    byGrid.set(key,index);
    return index;
  };
  for(let j=y0;j<y1;j+=step)for(let i=x0;i<x1;i+=step){
    const a=vertex(i,j),b=vertex(i+step,j),c=vertex(i+step,j+step),d=vertex(i,j+step);
    const S=south&&j===y0,E=east&&i+step===x1,N=north&&j+step===y1,W=west&&i===x0;
    if(!S&&!E&&!N&&!W){indices.push(a,b,c,a,c,d);continue;}
    const h=step/2,ring=[a];
    if(S)ring.push(vertex(i+h,j));
    ring.push(b);
    if(E)ring.push(vertex(i+step,j+h));
    ring.push(c);
    if(N)ring.push(vertex(i+h,j+step));
    ring.push(d);
    if(W)ring.push(vertex(i,j+h));
    const center=vertex(i+h,j+h);
    for(let k=0;k<ring.length;k++)indices.push(center,ring[k],ring[(k+1)%ring.length]);
  }
  if(vertices.length/5>65535)throw new Error('Terrain chunk index overflow');
  return Object.freeze({chunk,vertices:new Float32Array(vertices),indices:new Uint16Array(indices)});
}
// At most one chunk built per step. Caller owns scheduling and cancellation; no timers,
// promises, uploads, global cache or gameplay changes here. Never publish partial layouts.
export function createTerrainMeshBuild(view){
  const field=view.field,plan=planTerrainChunks(view);
  let next=0,meshes=[],cancelled=false,result=null;
  return Object.freeze({
    step(){
      if(cancelled||result)return result;
      meshes.push(buildTerrainChunk(field,plan[next++]));
      if(next===plan.length){result=Object.freeze({field,meshes:Object.freeze(meshes)});meshes=[];}
      return result;
    },
    cancel(){cancelled=true;meshes=[];result=null;},
    get pending(){return !cancelled&&!result;}
  });
}
