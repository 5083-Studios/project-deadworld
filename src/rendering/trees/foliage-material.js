// Reusable artistic foliage optical presets; no geometry or calendar ownership.
// RGB values are display-space artist targets, not measured reflectance.
const rows={
"temperate-deciduous":["93af46","426b30","c99828",.25,.35,.18],
"red-deciduous":["8aa84c","3c7339","af3825",.25,.35,.18],
"tropical-glossy":["80ac48","205b32","8f7938",.75,.25,.12],
"dry-deciduous":["9fb255","657b39","af8643",.2,.3,.2],
"sclerophyll":["829c65","53683c","9a854e",.5,.15,.15],
"glaucous":["a2b8a3","668d81","b5ab80",.12,.15,.14],
"dark-needles":["719448","284e35","846c36",.35,.12,.15],
"blue-needles":["88ac9a","476f69","8c8058",.15,.12,.12],
"deciduous-needles":["a2c65b","548039","dbb12c",.25,.25,.18],
"scale-foliage":["91ab58","3c6641","957147",.3,.1,.15],
"palm":["a2bf56","557c31","ad8641",.55,.3,.15],
"fern":["abc85a","397b39","a18b42",.2,.45,.15],
"succulent":["a6bd94","688e73","a78a59",.45,.08,.1],
"silver-pubescent":["c3cbb2","8b9c83","aca183",.05,.15,.12]
};
const rgb=h=>Object.freeze([0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255));
export const foliageMaterials=Object.freeze(Object.fromEntries(Object.entries(rows).map(([id,[young,mature,senescent,gloss,transmission,variation]])=>[id,Object.freeze({young:rgb(young),mature:rgb(mature),senescent:rgb(senescent),gloss,transmission,variation})])));
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
export function sampleFoliageMaterial(id,phenology={growth:1,senescence:0},options={}){
 if(!Object.hasOwn(foliageMaterials,id))throw RangeError("Unknown foliage material");
 const p={...foliageMaterials[id]};
 for(const [k,v] of Object.entries(options)){
  if(["young","mature","senescent"].includes(k)){if(!Array.isArray(v)||v.length!==3||!v.every(unit))throw RangeError("Invalid color");}
  else if(!["gloss","transmission","variation"].includes(k)||!unit(v))throw RangeError("Invalid material option");
  p[k]=v;
 }
 const {growth,senescence}=phenology;
 if(!unit(growth)||!unit(senescence))throw RangeError("Invalid phenology");
 const color=p.mature.map((v,i)=>(p.young[i]*(1-growth)+v*growth)*(1-senescence)+p.senescent[i]*senescence);
 return Object.freeze({color:Object.freeze(color),gloss:p.gloss,transmission:p.transmission,variation:p.variation});
}
