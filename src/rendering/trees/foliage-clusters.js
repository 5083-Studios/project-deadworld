// Surface-only CPU foliage LOD and reusable, material-neutral cluster atlas.
// No GL or calendar dependencies. All geometry uses the original local metres.
import {buildTreeFoliageLod,MAX_FOLIAGE_TRIANGLES_PER_SPECIMEN} from "./foliage.js";
export const CLUSTER_TILE_SIZE=128;
const T=CLUSTER_TILE_SIZE,W=T*2,H=T,PAD=4;
const base=(foliage,lod)=>buildTreeFoliageLod({...foliage,instances:[]},lod);
function bounds(g,axis){
 let min=Infinity,max=-Infinity;
 for(let i=axis;i<g.positions.length;i+=3){min=Math.min(min,g.positions[i]);max=Math.max(max,g.positions[i]);}
 if(max-min<.0001){min-=.00005;max+=.00005;}
 return [min,max];
}
function projections(g){
 const z=bounds(g,2);
 return [0,1].map((axis,tile)=>({axis,depth:1-axis,x:bounds(g,axis),z,tile}));
}
// Atlas consists of two orthographic projections of exactly the detailed mesh.
// Rasterize double-sided triangles with a depth buffer, grayscale baked leaf
// orientation, and transparent padding. No species color or season is baked.
export function bakeFoliageCluster(geometry){
 const pixels=new Uint8Array(W*H*4);
 for(let i=0;i<pixels.length;i+=4)pixels.set([190,190,190,0],i);
 const depth=new Float32Array(W*H);depth.fill(-Infinity);
 const p=geometry.positions,n=geometry.normals,idx=geometry.indices;
 for(const view of projections(geometry)){
  const {axis,depth:d,x,z,tile}=view;
  const map=i=>[tile*T+PAD+(p[3*i+axis]-x[0])/(x[1]-x[0])*(T-2*PAD-1),PAD+(p[3*i+2]-z[0])/(z[1]-z[0])*(T-2*PAD-1),p[3*i+d]];
  for(let k=0;k<idx.length;k+=3){
   const a=map(idx[k]),b=map(idx[k+1]),c=map(idx[k+2]);
   const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
   if(Math.abs(area)<1e-8)continue;
   const shade=Math.round(150+90*Math.abs((n[idx[k]*3+d]+n[idx[k+1]*3+d]+n[idx[k+2]*3+d])/3));
   for(let y=Math.max(PAD,Math.floor(Math.min(a[1],b[1],c[1])));y<=Math.min(T-PAD-1,Math.ceil(Math.max(a[1],b[1],c[1])));y++){
    for(let x=Math.max(tile*T+PAD,Math.floor(Math.min(a[0],b[0],c[0])));x<=Math.min((tile+1)*T-PAD-1,Math.ceil(Math.max(a[0],b[0],c[0])));x++){
     const u=((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/area;
     const v=((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/area;
     if(u<-.00001||v<-.00001||u+v>1.00001)continue;
     const q=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]),i=y*W+x;
     if(q<depth[i])continue;
     depth[i]=q;pixels.set([shade,shade,shade,255],i*4);
    }
   }
  }
 }
 // A one-pixel RGB dilation avoids dark/bright alpha fringes during filtering.
 const copy=pixels.slice();
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
  const i=(y*W+x)*4;if(copy[i+3])continue;
  let sum=0,count=0;
  for(const q of [-W,-1,1,W])if(copy[i+q*4+3]){sum+=copy[i+q*4];count++;}
  if(count)pixels[i]=pixels[i+1]=pixels[i+2]=Math.round(sum/count);
 }
 return {width:W,height:H,pixels};
}
function cards(g){
 const positions=[],normals=[],uvs=[],indices=[];
 for(const {axis,depth,x,z,tile} of projections(g)){
  const start=positions.length/3;
  for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
   const p=[0,0,z[v]],n=[0,0,0];
   p[axis]=x[u];p[depth]=0;n[depth]=1;
   positions.push(...p);normals.push(...n);
   uvs.push((tile*T+PAD+.5+u*(T-2*PAD-1))/W,(PAD+.5+v*(T-2*PAD-1))/H);
  }
  indices.push(start,start+1,start+2,start+2,start+1,start+3);
 }
 return {positions:new Float32Array(positions),normals:new Float32Array(normals),uvs:new Float32Array(uvs),indices:new Uint32Array(indices)};
}
function variation(seed,id){
 let n=(seed^Math.imul(id+1,0x9e3779b1))>>>0;
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296*2-1;
}
function batch(mesh,items,textured,key,seed){
 const matrices=new Float32Array(items.length*16),variations=new Float32Array(items.length);
 items.forEach((x,i)=>{matrices.set(x.matrix,i*16);variations[i]=variation(seed,x.id);});
 return {geometry:mesh,geometryKey:key,textured,instanceCount:items.length,instanceIds:items.map(x=>x.id),matrices,variations,triangles:mesh.indices.length/3*items.length};
}
// Preserve the legacy builder and its slot subsets for an apples-to-apples
// count. Detailed retains full geometry for roughly one eighth of shoots.
export function buildOptimizedTreeFoliageLod(foliage,lod,{legacy=false}={}){
 if(!["detailed","medium","low","impostor"].includes(lod))throw RangeError("Unknown foliage LOD");
 if(lod==="impostor")return {lod,kind:"impostor",bounds:foliage.bounds,viewCount:8,batches:[],triangles:0,legacyTriangles:0};
 if(foliage.family==="none")return {lod,bounds:foliage.bounds,batches:[],triangles:0,legacyTriangles:0,clusterSource:null,clusterKey:null};
 const original=base(foliage,lod),detail=lod==="detailed"?original:base(foliage,"detailed");
 const step=lod==="detailed"?1:lod==="medium"?2:4;
 const items=foliage.instances.filter(x=>x.slot%step===0);
 const legacyTriangles=original.geometry.indices.length/3*items.length;
 const batches=[];
 const solid=legacy?items:lod==="detailed"?items.filter(x=>(x.socketId+x.slot)%8===0):[];
 const textured=legacy?[]:items.filter(x=>lod!=="detailed"||(x.socketId+x.slot)%8!==0);
 if(solid.length)batches.push(batch(original.geometry,solid,false,original.geometryKey,foliage.seed));
 const clusterKey=textured.length?"cluster-v1:"+detail.geometryKey:null;
 if(textured.length)batches.push(batch(cards(detail.geometry),textured,true,clusterKey,foliage.seed));
 const triangles=batches.reduce((sum,b)=>sum+b.triangles,0);
 if(triangles>MAX_FOLIAGE_TRIANGLES_PER_SPECIMEN)throw RangeError("Foliage triangle safety limit exceeded; reduce density or leaflet count");
 return {lod,bounds:foliage.bounds,batches,triangles,legacyTriangles,clusterSource:textured.length?detail.geometry:null,clusterKey};
}
