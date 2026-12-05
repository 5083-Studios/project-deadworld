import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {materials,materialIndex} from '../src/world-data/soil-appearance.js';
import {decodeAtlas,atlasCell} from '../src/world-data/soil-global.js';
import {buildSoilBlend,sampleSoilBlend,blendWaves} from '../src/rendering/soil-blend.js';
import {createSoilLookup,materialAt} from '../src/world-data/soil-lookup.js';

const n=8,step=125,make=(left,right)=>({
  lat:10,lon:15,sizeX:n*step,sizeY:n*step,
  pixels:Uint8Array.from({length:n*n},(_,i)=>i%n<n/2?left:right)
});
const A=materialIndex.VR,B=materialIndex.AR;
const map=make(A,B),original=map.pixels.slice();
const field=buildSoilBlend(map),out=new Float32Array(7);
assert.deepEqual(map.pixels,original,'geographic IDs unchanged');
const exact=(id,x)=>{sampleSoilBlend(field,x,0,out);assert.deepEqual(Array.from(out.slice(0,3)),materials[id].color);};
exact(A,-430);exact(B,430);
sampleSoilBlend(field,0,0,out);
assert.ok(out[0]>materials[A].color[0]&&out[0]<materials[B].color[0],'mixed center');
assert.ok(out[6]>0&&out[6]<materials[A].weights[3],'cracks fade too');
let maxStep=0,last;
for(let x=-350;x<=350;x++){
  sampleSoilBlend(field,x,0,out);
  if(last!==undefined)maxStep=Math.max(maxStep,Math.abs(last-out[0]));
  last=out[0];
}
assert.ok(maxStep<3,'no discontinuous one-metre color steps');
const solid=buildSoilBlend(make(A,A));sampleSoilBlend(solid,0,0,out);
assert.deepEqual(Array.from(out.slice(0,3)),materials[A].color);
const shore=buildSoilBlend(make(A,materialIndex['shore-sand']));
assert.equal(shore.color[(3*n+3)*4],materials[A].color[0],'shore has its own narrower filter');
assert.equal(shore.color[(3*n+4)*4],materials[33].color[0]);
const masked=buildSoilBlend(make(A,0));assert.equal(masked.color[(3*n+3)*4],materials[A].color[0]);
const waves1=blendWaves(0,179.999),waves2=blendWaves(0,-180.001);
for(let i=0;i<2;i++)assert.ok(Math.abs(Math.sin(waves1[i][0])-Math.sin(waves2[i][0]))<1e-5,'wrapped phase');
const root=new URL('../assets/soil/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('soil-global.json',root),'utf8'));
const atlas=await decodeAtlas(new Uint8Array(await readFile(new URL('soil-global.bin.gz',root))),manifest);
const locations=[[10.85,15.4,"VR","AR"],[42.05,-98.3,"AR","PH"],[-20.45,-68,"CM","SC"],[52.75,6.9,"PZ","HS"],[53.55,59.8,"CH","SC"],[15.35,74,"AR","NT"],[40.75,122.5,"SC","PH"],[-22.05,142.1,"CL","PH"],[-26.45,32.3,"PH","PL"],[-3.15,34.6,"PL","AN"]];
const lookup=createSoilLookup(undefined,undefined,atlas);
for(const [lat,lon,west,east] of locations){
  assert.equal(atlasCell(atlas,lat,lon-.0001),materialIndex[west]);
  assert.equal(atlasCell(atlas,lat,lon+.0001),materialIndex[east]);
  const region=lookup(lat,lon),f=buildSoilBlend(region.map);
  assert.equal(materialAt(region,-400,0),materialIndex[west]);
  assert.equal(materialAt(region,400,0),materialIndex[east]);
  sampleSoilBlend(f,0,0,out);
  for(let c=0;c<3;c++)assert.ok(out[c]>=Math.min(materials[materialIndex[west]].color[c],materials[materialIndex[east]].color[c])-1&&out[c]<=Math.max(materials[materialIndex[west]].color[c],materials[materialIndex[east]].color[c])+1,'blend range');
}
console.log('Soil visual blending and ten mapped atlas seams passed.');
