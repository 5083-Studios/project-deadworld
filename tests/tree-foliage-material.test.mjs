import {treeSkeletonFamilies,generateTreeSkeleton} from "../src/rendering/trees/skeleton.js";
import {foliageFamilies,compatibleFoliage,generateTreeFoliage,buildTreeFoliageLod,MAX_FOLIAGE_TRIANGLES_PER_SPECIMEN} from "../src/rendering/trees/foliage.js";
import {buildOptimizedTreeFoliageLod,bakeFoliageCluster} from "../src/rendering/trees/foliage-clusters.js";
import {foliageMaterials,sampleFoliageMaterial} from "../src/rendering/trees/foliage-material.js";
import {previewPhenologyProfiles,sampleFoliagePhenology} from "../src/rendering/trees/phenology.js";
const check=(ok,message)=>{if(!ok)throw Error(message);};
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const totals={detailed:[0,0],medium:[0,0],low:[0,0]},peaks={detailed:[0,0],medium:[0,0],low:[0,0]};
const atlases=new Set();let cases=0;
for(const [family,spec] of Object.entries(treeSkeletonFamilies)){
 const skeleton=generateTreeSkeleton(family,42);
 for(const f of Object.keys(foliageFamilies).filter(f=>compatibleFoliage(family,spec.socket,f))){
  if(!skeleton.sockets.length)continue;
  const foliage=generateTreeFoliage(skeleton,f),variants=new Map();cases++;
  for(const lod of Object.keys(totals)){
   const result=buildOptimizedTreeFoliageLod(foliage,lod),old=buildTreeFoliageLod(foliage,lod);
   const n=old.geometry.indices.length/3*old.instanceCount;
   check(result.legacyTriangles===n&&result.triangles<=n,"triangle counts "+family+"/"+f+"/"+lod);
   const ids=result.batches.flatMap(b=>b.instanceIds);
   check(ids.length===new Set(ids).size&&same(ids.slice().sort((a,b)=>a-b),old.instanceIds.slice().sort((a,b)=>a-b)),"instance identity");
   for(const b of result.batches){
    check(!b.textured||b.geometry.indices.length===12,"crossed cards");
    check(b.matrices.every(Number.isFinite),"finite transforms");
    b.instanceIds.forEach((id,i)=>{
     const j=old.instanceIds.indexOf(id);
     check(same(b.matrices.subarray(i*16,i*16+16),old.matrices.subarray(j*16,j*16+16)),"same transform");
     if(variants.has(id))check(variants.get(id)===b.variations[i],"stable tint");
     variants.set(id,b.variations[i]);
    });
   }
   totals[lod][0]+=n;totals[lod][1]+=result.triangles;peaks[lod][0]=Math.max(peaks[lod][0],n);peaks[lod][1]=Math.max(peaks[lod][1],result.triangles);
   if(result.clusterSource&&!atlases.has(f)){
    const t=bakeFoliageCluster(result.clusterSource),t2=bakeFoliageCluster(result.clusterSource);
    check(t.width===256&&t.height===128&&same(t.pixels,t2.pixels),"deterministic atlas");
    const counts=[0,0];
    for(let y=0;y<t.height;y++)for(let x=0;x<t.width;x++){
     if(!t.pixels[(y*t.width+x)*4+3])continue;
     counts[x>=128?1:0]++;
     check(x%128>=4&&x%128<124&&y>=4&&y<124,"transparent gutter");
    }
    check(counts.every(x=>x>0),"nonempty projections "+f);atlases.add(f);
   }
  }
  const imp=buildOptimizedTreeFoliageLod(foliage,"impostor");
  check(imp.kind==="impostor"&&imp.viewCount===8&&imp.bounds===foliage.bounds,"impostor contract");
  const legacy=buildOptimizedTreeFoliageLod(foliage,"detailed",{legacy:true});
  check(legacy.triangles===legacy.legacyTriangles&&legacy.batches.every(b=>!b.textured),"legacy switch");
 }
 const none=buildOptimizedTreeFoliageLod(generateTreeFoliage(skeleton,"none"),"low");
 check(none.batches.length===0&&none.triangles===0,"bare trees");
}
check(atlases.size===14&&cases===91,"default coverage sweep");
for(const [id,p] of Object.entries(foliageMaterials)){
 for(const [growth,senescence,key] of [[0,0,"young"],[1,0,"mature"],[1,1,"senescent"]])
  check(same(sampleFoliageMaterial(id,{growth,senescence}).color,p[key]),"phenology endpoint "+id);
}
const skeleton=generateTreeSkeleton("decurrent",42);
const summer=generateTreeFoliage(skeleton,"simple-broadleaf");
const season=sampleFoliagePhenology(previewPhenologyProfiles["temperate-deciduous"],.78);
const fall=generateTreeFoliage(skeleton,"simple-broadleaf",{coverage:season.coverage,growth:season.growth});
check(buildOptimizedTreeFoliageLod(summer,"medium").clusterKey===buildOptimizedTreeFoliageLod(fall,"medium").clusterKey,"season-neutral atlas");
const winter=generateTreeFoliage(skeleton,"simple-broadleaf",{coverage:0,growth:0});
check(buildOptimizedTreeFoliageLod(winter,"medium").triangles===0,"no winter leaves");
console.log(JSON.stringify({cases,atlases:atlases.size,totals,peaks}));
