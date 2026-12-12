import {treeSkeletonFamilies,generateTreeSkeleton,buildTreeSkeletonLod} from "../src/rendering/trees/skeleton.js";
import {barkMaterials,suggestedBarkMaterial,sampleBarkMaterial,barkTextureBytes,barkTextureDimensions} from "../src/rendering/trees/bark-material.js";
const check=(v,m)=>{if(!v)throw Error(m);};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const reject=f=>{try{f();}catch(e){check(e instanceof RangeError,"range validation");return;}throw Error("expected rejection");};
check(Object.keys(barkMaterials).length===18,"family count");
for(const id of Object.keys(barkMaterials)){
 const p=barkMaterials[id],a=sampleBarkMaterial(id,42),b=sampleBarkMaterial(id,43);
 check(Object.isFrozen(p)&&Object.isFrozen(p.baseTint),"immutable defaults");
 check(equal(a,sampleBarkMaterial(id,42)),"deterministic material");
 check(!equal(a.offset,b.offset)&&!equal(a.tint,b.tint),"seeded tint and offset");
 const still=sampleBarkMaterial(id,42,{variation:0,deterministicOffset:false});
 check(equal(still.tint,p.baseTint)&&equal(still.offset,[0,0]),"disabled variation");
 const young=sampleBarkMaterial(id,42,{variation:0,maturity:0});
 check(equal(young.tint,p.youngTint)&&young.normalIntensity===p.normalIntensity*.25,"young appearance");
 check(sampleBarkMaterial(id,42,{normalIntensity:0}).normalIntensity===0,"normal disabled");
 reject(()=>sampleBarkMaterial(id,-1));
 reject(()=>sampleBarkMaterial(id,42,{roughness:1.1}));
 reject(()=>sampleBarkMaterial(id,42,{horizontalScale:0}));
 reject(()=>sampleBarkMaterial(id,42,{baseTint:[1,0,NaN]}));
 reject(()=>sampleBarkMaterial(id,42,{deterministicOffset:"false"}));
 reject(()=>sampleBarkMaterial(id,42,{unknown:0}));
}
reject(()=>sampleBarkMaterial("unknown",42));
check(equal(barkTextureDimensions.albedo,[512,512])&&equal(barkTextureDimensions.normal,[256,512]),"texture sizes");
check(barkTextureBytes(512,512)+barkTextureBytes(256,512)===2097152,"full mip allocation");
let meshes=0;
for(const family of Object.keys(treeSkeletonFamilies)){
 check(Object.hasOwn(barkMaterials,suggestedBarkMaterial(family)),"auto bark family");
 for(const seed of [0,42,4294967295]){
  const s=generateTreeSkeleton(family,seed,{trunkCurvature:.65,trunkInclinationDegrees:30,branchCurvature:.65});
  for(const [lod,sides,maxOrder] of [["detailed",10,Infinity],["medium",6,2],["low",4,1]]){
   const m=buildTreeSkeletonLod(s,lod);
   check(m.barkUVs.length===m.positions.length&&m.barkUVs.every(Number.isFinite),"UV buffer");
   check(equal(m.barkUVs,buildTreeSkeletonLod(s,lod).barkUVs),"deterministic UVs");
   let vertex=0,triangles=0;
   for(const path of s.paths){
    if(path.order>maxOrder&&path.kind!=="pad")continue;
    const count=path.points.length;
    let distance=0;
    for(let j=0;j<count;j++){
     if(j)distance+=Math.hypot(...path.points[j].map((v,k)=>v-path.points[j-1][k]));
     const start=(vertex+j*(sides+1))*3,end=start+sides*3;
     check(m.barkUVs[start]===0&&m.barkUVs[end]===1,"seam U");
     check(Math.abs(m.barkUVs[start+1]-distance)<1e-4&&m.barkUVs[start+1]===m.barkUVs[end+1],"metric V");
     check(m.barkUVs[start+2]===m.barkUVs[end+2]&&m.barkUVs[start+2]>=1,"axis repeat");
     check(Math.hypot(...[0,1,2].map(k=>m.positions[start+k]-m.positions[end+k]))<1e-5,"closed seam");
    }
    triangles+=2*sides*count;vertex+=(sides+1)*count+2;
   }
   check(m.indices.length/3===triangles&&vertex===m.positions.length/3,"no additional triangles or vertices");
   meshes++;
  }
 }
}
console.log("Bark presets:",Object.keys(barkMaterials).length,"UV meshes:",meshes,"determinism, ranges, memory and triangle counts passed");
