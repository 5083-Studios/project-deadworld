import assert from 'node:assert/strict';
import {createEcosystemAtlas} from '../src/world-data/ecosystems.js';
const rect=(w,s,e,n)=>[[w,s],[e,s],[e,n],[w,n],[w,s]];
const reg=(id,polygons)=>({id,name:'Region '+id,biomeId:1,biome:'Forest',realm:'Test',polygons});
const data={format:'ecoregions-polygon-v1',regions:[
  reg(1,[[rect(0,0,10,10),rect(2,2,4,4)],[rect(170,0,180,10)]]),
  reg(2,[[rect(10,0,20,10)],[rect(-180,0,-170,10)]])
]};
const a=createEcosystemAtlas(data);
assert.equal(a.lookup(1,1).region.id,1);
assert.equal(a.lookup(3,3).status,'unmapped');
assert.equal(a.lookup(2,3).region.id,1);
assert.equal(a.lookup(5,10).status,'ambiguous');
assert.deepEqual(a.lookup(5,10).matches.map(x=>x.id),[1,2]);
assert.equal(a.lookup(5,180).status,'ambiguous');
assert.deepEqual(a.lookup(5,-180),a.lookup(5,180));
assert.equal(a.lookup(5,190).region.id,2);
assert.equal(a.lookup(90,0).status,'unresolved-pole');
assert.equal(a.lookup(-10,0).status,'unmapped');
assert.ok(Object.isFrozen(a.regionById(1)));
assert.equal(a.regionById(999),null);
assert.throws(()=>a.lookup(91,0),RangeError);
assert.throws(()=>createEcosystemAtlas({...data,regions:[data.regions[0],data.regions[0]]}));
assert.throws(()=>createEcosystemAtlas({format:data.format,regions:[reg(3,[[[[170,0],[-170,0],[-170,5],[170,0]]]])]}));
data.regions[0].polygons[0][0][0][0]=100;
assert.equal(a.lookup(1,1).region.id,1);
console.log('16 ecosystem lookup checks passed');
