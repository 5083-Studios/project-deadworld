import {treeSkeletonFamilies,generateTreeSkeleton} from "../src/rendering/trees/skeleton.js";
import {foliageFamilies,foliageDefaults,compatibleFoliage,generateTreeFoliage,buildTreeFoliageLod,MAX_FOLIAGE_TRIANGLES_PER_SPECIMEN} from "../src/rendering/trees/foliage.js";
import {sampleFoliagePhenology,previewPhenologyProfiles} from "../src/rendering/trees/phenology.js";
const check=(v,m)=>{if(!v)throw Error(m);};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const rejects=(f,m)=>{let rejected=false;try{f();}catch(e){rejected=e instanceof RangeError;}check(rejected,m);};
let combinations=0,maxTriangles=0;
for(const [name,spec] of Object.entries(treeSkeletonFamilies)){
  for(const seed of [0,42,4294967295]){
    const s=generateTreeSkeleton(name,seed),bare=generateTreeFoliage(s,"none");
    check(bare.bounds===s.bounds&&buildTreeFoliageLod(bare,"low").instanceCount===0,"bare");
    for(const family of Object.keys(foliageFamilies)){
      if(!compatibleFoliage(name,spec.socket,family)){
        rejects(()=>generateTreeFoliage(s,family),"incompatible");continue;
      }
      const f=generateTreeFoliage(s,family);
      check(equal(f,generateTreeFoliage(s,family)),"deterministic");
      check(Object.isFrozen(f.instances)&&Object.isFrozen(f.parameters),"immutable");
      const byId=new Map(f.instances.map(x=>[x.id,x]));
      check(byId.size===f.instances.length,"unique instance IDs");
      for(const x of f.instances){
        check(equal(x.matrix.slice(12,15),s.sockets[x.socketId].position),"exact socket origin");
        check(x.matrix.every(Number.isFinite),"finite transform");
      }
      let count=Infinity,triangles=Infinity,previous=null;
      for(const lod of ["detailed","medium","low"]){
        const m=buildTreeFoliageLod(f,lod),g=m.geometry;
        check(m.bounds===f.bounds,"stable bounds");
        check(g.positions.every(Number.isFinite)&&g.normals.every(Number.isFinite)&&g.uvs.every(Number.isFinite),"finite geometry");
        check(g.positions.length===g.normals.length&&g.uvs.length===g.positions.length/3*2,"attribute sizes");
        check(g.indices.every(i=>i<g.positions.length/3),"indices");
        const t=g.indices.length/3*m.instanceCount;
        check(t<=triangles&&m.instanceCount<=count,"nonincreasing LOD cost");
        if(previous)check(m.instanceIds.every(id=>previous.has(id)),"nested LOD instance IDs");
        m.instanceIds.forEach((id,i)=>check(equal(Array.from(m.matrices.slice(i*16,i*16+16)),byId.get(id).matrix.map(Math.fround)),"same transform at each LOD"));
        // Verify conservative bounds for a representative transformed blade.
        for(let i=0;i<m.instanceCount;i+=Math.max(1,Math.floor(m.instanceCount/5))){
          const a=m.matrices.subarray(i*16,i*16+16);
          for(let j=0;j<g.positions.length;j+=3){
            const x=g.positions[j],y=g.positions[j+1],z=g.positions[j+2];
            for(let k=0;k<3;k++){const p=a[k]*x+a[k+4]*y+a[k+8]*z+a[k+12];check(p>=f.bounds.min[k]-1e-4&&p<=f.bounds.max[k]+1e-4,"combined bounds");}
          }
        }
        previous=new Set(m.instanceIds);count=m.instanceCount;triangles=t;maxTriangles=Math.max(t,maxTriangles);
      }
      const imp=buildTreeFoliageLod(f,"impostor");
      check(imp.bounds===f.bounds&&imp.viewCount===8&&imp.geometry===null,"impostor contract");
      for(const options of [{coverage:0},{growth:0},{density:0}])check(generateTreeFoliage(s,family,options).instances.length===0,"leafless");
      const half=generateTreeFoliage(s,family,{coverage:.5});
      check(half.instances.every(x=>equal(x,byId.get(x.id))),"coverage doesn't reroll retained shoots");
      combinations++;
    }
  }
}
const s=generateTreeSkeleton("decurrent",42,{branchCount:32});
rejects(()=>generateTreeFoliage(s,"simple-broadleaf",{density:33}),"density range");
rejects(()=>generateTreeFoliage(s,"simple-broadleaf",{leafletCount:1.5}),"integer leaflets");
rejects(()=>generateTreeFoliage(s,"simple-broadleaf",{unknown:1}),"unknown option");
rejects(()=>generateTreeFoliage(s,"simple-broadleaf",{coverage:NaN}),"nonfinite");
const huge=generateTreeFoliage(s,"bipinnate-compound",{density:32,leafletCount:32});
rejects(()=>buildTreeFoliageLod(huge,"detailed"),"over-budget detailed mesh");
check(buildTreeFoliageLod(huge,"low").geometry.indices.length/3*buildTreeFoliageLod(huge,"low").instanceCount<=MAX_FOLIAGE_TRIANGLES_PER_SPECIMEN,"bounded low tier");
const temperate=previewPhenologyProfiles["temperate-deciduous"];
check(sampleFoliagePhenology(temperate,0).coverage===0,"winter");
check(sampleFoliagePhenology(temperate,.5).coverage===1,"summer");
check(sampleFoliagePhenology(temperate,.78).senescence>.99,"senescence");
check(equal(sampleFoliagePhenology(temperate,0),sampleFoliagePhenology(temperate,1)),"year wrap");
check(equal(sampleFoliagePhenology(temperate,0),sampleFoliagePhenology(temperate,.5,.5)),"hemisphere offset");
const multi=[{phase:.1,coverage:0,growth:0,senescence:0},{phase:.25,coverage:1,growth:1,senescence:0},{phase:.5,coverage:0,growth:0,senescence:1},{phase:.75,coverage:1,growth:1,senescence:0}];
check(sampleFoliagePhenology(multi,.25).coverage===1&&sampleFoliagePhenology(multi,.5).coverage===0&&sampleFoliagePhenology(multi,.75).coverage===1,"multiple cycles");
check(Math.abs(sampleFoliagePhenology(multi,.925).coverage-.5)<1e-9,"wrap interpolation");
rejects(()=>sampleFoliagePhenology([],0),"empty profile");
rejects(()=>sampleFoliagePhenology([multi[1],multi[0]],0),"unordered profile");
console.log("Compatible foliage combinations passed:",combinations,"Maximum default foliage triangles:",maxTriangles,"Phenology and validation checks passed");
