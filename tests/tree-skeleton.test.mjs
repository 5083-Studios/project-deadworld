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
