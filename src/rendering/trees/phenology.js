// Visual phenology projection for the isolated tree pilot.
// Species/ecoregion data will supply annual keyframes; no calendar ownership,
// climate inference, mutable state, material colors or gameplay clock here.
const fields=["coverage","growth","senescence"];
const frame=(phase,coverage,growth,senescence)=>Object.freeze({phase,coverage,growth,senescence});
export const previewPhenologyProfiles=Object.freeze({
  evergreen:Object.freeze([frame(0,1,1,0)]),
  "temperate-deciduous":Object.freeze([frame(0,0,0,0),frame(.24,0,0,0),frame(.34,1,1,0),frame(.70,1,1,0),frame(.78,1,1,1),frame(.90,0,0,0)]),
  "dry-deciduous":Object.freeze([frame(0,.1,1,1),frame(.18,0,0,0),frame(.32,1,1,0),frame(.72,1,1,0),frame(.90,.4,1,1)])
});
// A phase is a caller-provided fraction of the local simulated year.
// Offset allows different regional timing (e.g. .5 for a shifted demo).
// Profiles are illustrative, not calibrated species records.
export function sampleFoliagePhenology(keyframes,phase,offset=0){
  if(!Array.isArray(keyframes)||!keyframes.length||keyframes.length>366||!Number.isFinite(phase)||phase<0||phase>1||!Number.isFinite(offset)||offset<0||offset>1)throw RangeError("Invalid phenology profile or phase");
  for(let i=0;i<keyframes.length;i++){
    const k=keyframes[i];
    if(!k||!Number.isFinite(k.phase)||k.phase<0||k.phase>=1||(i&&k.phase<=keyframes[i-1].phase)||fields.some(f=>!Number.isFinite(k[f])||k[f]<0||k[f]>1))throw RangeError("Invalid phenology keyframe");
  }
  const q=((phase-offset)%1+1)%1;
  if(keyframes.length===1)return Object.freeze(Object.fromEntries(fields.map(f=>[f,keyframes[0][f]])));
  const n=keyframes.length;
  let right=keyframes.findIndex(k=>k.phase>q);
  if(right<0)right=0;
  const a=keyframes[(right+n-1)%n],b=keyframes[right];
  const end=b.phase<=a.phase?b.phase+1:b.phase;
  const t=((q<a.phase?q+1:q)-a.phase)/(end-a.phase);
  return Object.freeze(Object.fromEntries(fields.map(f=>[f,a[f]+(b[f]-a[f])*t])));
}
