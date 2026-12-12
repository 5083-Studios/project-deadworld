import {treeSkeletonFamilies as families,generateTreeSkeleton,buildTreeSkeletonLod} from "../src/rendering/trees/skeleton.js";
function runTests(){
  let cases=0;
  const check=(v,m)=>{if(!v)throw Error(m);};
  for(const family of Object.keys(families))for(const seed of [0,1,42,4294967295]){
    const s=generateTreeSkeleton(family,seed);
    check(JSON.stringify(s)===JSON.stringify(generateTreeSkeleton(family,seed)),"determinism");
    check(Object.isFrozen(s.paths[0].points),"immutable");
    for(const a of s.paths)if(a.parent!==null)check(s.paths[a.parent].points.some(p=>p.every((v,i)=>v===a.points[0][i])),"connection");
    for(const socket of s.sockets)check(Math.abs(Math.hypot(...socket.direction)-1)<1e-8,"socket direction");
    let prev=Infinity;
    for(const lod of ["detailed","medium","low"]){
      const m=buildTreeSkeletonLod(s,lod);
      check(m.positions.every(Number.isFinite)&&m.normals.every(Number.isFinite),"finite mesh");
      check(m.indices.every(i=>i<m.positions.length/3),"index range");
      check(m.indices.length<prev,"lod decreases");prev=m.indices.length;
    }
    check(buildTreeSkeletonLod(s,"impostor").bounds===s.bounds,"shared bounds");cases++;
  }
  return cases;
}
console.log("Tree skeleton cases passed:",runTests());

function runParameterTests(){
  const check=(v,m)=>{if(!v)throw Error(m);};
  const near=(a,b)=>Math.abs(a-b)<1e-7;
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const make=options=>generateTreeSkeleton("decurrent",42,{sizeVariation:0,...options});
  const a=make({heightMeters:10,diameterMeters:.5}),b=make({heightMeters:20,diameterMeters:.5}),c=make({heightMeters:10,diameterMeters:1});
  check(a.heightMeters===10&&b.heightMeters===20&&c.heightMeters===10,"height independently controlled");
  check(a.diameterMeters===.5&&b.diameterMeters===.5&&c.diameterMeters===1,"diameter independently controlled");
  for(const crownStart of [0,.17,.6,.95]){
    const s=make({crownStart});
    const primary=s.paths.filter(a=>a.order===1&&a.kind==="branch");
    check(near(Math.min(...primary.map(a=>a.points[0][1])),s.heightMeters*crownStart),"exact crown start");
  }
  const straight=make({trunkCurvature:0,trunkInclinationDegrees:0}),lean=make({trunkCurvature:0,trunkInclinationDegrees:60}),curved=make({trunkCurvature:1,trunkInclinationDegrees:0});
  const tip=s=>s.paths[0].points.at(-1);
  check(near(Math.hypot(tip(lean)[0],tip(lean)[2]),10*Math.tan(Math.PI/3)),"trunk lean");
  check(near(Math.hypot(tip(curved)[0],tip(curved)[2]),0)&&curved.paths[0].points.some(p=>Math.hypot(p[0],p[2])>3),"strong curvature without tip lean");
  const flat=make({branchCurvature:0,branchInclinationDegrees:0}),bent=make({branchCurvature:1,branchInclinationDegrees:0});
  check(equal(flat.paths[0],bent.paths[0]),"branch curve does not change trunk");
  check(equal(flat.paths[1].points.at(-1),bent.paths[1].points.at(-1))&&!equal(flat.paths[1].points[1],bent.paths[1].points[1]),"branch bend changes middle not tip");
  const thick=make({trunkTaper:0,branchTaper:0}),thin=make({trunkTaper:1,branchTaper:1});
  check(near(thick.paths[0].radii.at(-1),thick.paths[0].radii[0])&&thin.paths[0].radii.at(-1)<thick.paths[0].radii.at(-1),"trunk taper");
  check(near(thick.paths[1].radii.at(-1),thick.paths[1].radii[0])&&thin.paths[1].radii.at(-1)<thin.paths[1].radii[0],"branch taper");
  check(!equal(make({branchAsymmetry:0}).paths[1],make({branchAsymmetry:1}).paths[1]),"asymmetry changes branches");
  let count=0;
  for(const name of Object.keys(families))for(const seed of [0,1,42,4294967295])for(const v of [0,.5,1])for(const angle of [-90,0,90]){
    const p={branchCount:name==="palm"?0:32,crownStart:name==="palm"?1:name==="multi-stem"?0:.95*v,trunkInclinationDegrees:60*v,trunkCurvature:v,branchCurvature:v,branchInclinationDegrees:angle,trunkTaper:v,branchTaper:v,branchAsymmetry:v};
    const s=generateTreeSkeleton(name,seed,p);
    for(const a of s.paths)if(a.parent!==null)check(s.paths[a.parent].points.some(b=>b.every((x,i)=>x===a.points[0][i])),"connected extreme");
    for(const lod of ["detailed","medium","low"]){
      const m=buildTreeSkeletonLod(s,lod);
      check(m.positions.every(Number.isFinite)&&m.normals.every(Number.isFinite)&&m.indices.every(i=>i<m.positions.length/3),"finite extreme mesh");
    }
    check(s.sockets.every(a=>a.direction.every(Number.isFinite)),"finite extreme sockets");count++;
  }
  return count;
}
console.log("Structural stress combinations passed:",runParameterTests());
