import {materials,materialIndex} from '../src/world-data/soil-appearance.js';
import {pilotZones,shoreZones} from '../src/world-data/soil-pilot-data.js';
import {createSoilLookup,materialAt} from '../src/world-data/soil-lookup.js';
import {buildSoilPattern,buildPatternMips,soilShade} from '../src/rendering/soil-pattern.js';

const assert=(ok,label)=>{if(!ok)throw new Error(label)};
const expected=['CM','FL','FR','FL','FL','VR','PZ','LX','GL','PZ'];
assert(materials.length===38,'32 soils + 5 shores + empty');
assert(new Set(materials.slice(1).map(m=>m.id)).size===37,'unique IDs');
for(const m of materials.slice(1)){
 assert(m.color.length===3&&m.color.every(x=>Number.isInteger(x)&&x>=0&&x<=255),'color '+m.id);
 assert(m.weights.length===4&&m.weights.every(x=>x>=0&&x<=1),'recipe '+m.id);
}
const lookup=createSoilLookup(pilotZones,shoreZones,null);
for(const [i,z] of pilotZones.entries()){
 const region=lookup(z.lat,z.lon);
 assert(materialAt(region,0,0)===materialIndex[expected[i]],z.city);
 assert(materialAt(region,region.map.sizeX,0)===0,'outside '+z.city);
 assert(materialAt(region,0,-region.map.sizeY)===0,'south '+z.city);
 assert(z.estimated===(i===3||i===5),'urban estimate '+z.city);
}
assert(lookup(0,0)===null,'unmapped world');
assert(materialAt(null,0,0)===0,'no map');
const cairo=pilotZones[4],cr=lookup(cairo.lat,cairo.lon);
assert(materialAt(cr,-.49*cr.map.sizeX,-.25*cr.map.sizeY)===0,'Cairo clipped edge');
const z=pilotZones[0],shore={soilId:'shore-sand',ring:z.ring};
assert(materialAt(createSoilLookup([z],[shore],null)(z.lat,z.lon),0,0)===materialIndex['shore-sand'],'shore priority');
assert(materialAt(createSoilLookup([z],[shore,{...shore,soilId:'shore-rocky'}],null)(z.lat,z.lon),0,0)===0,'ambiguous shore');
assert(shoreZones.length===0,'no fabricated shores');
const mips=buildPatternMips(),b=buildSoilPattern();
assert(mips.length===9&&mips.at(-1).length===4,'mip chain');
assert(mips[0].every((x,i)=>x===b[i]),'deterministic pixels');
for(const m of materials.slice(1)){
 const shade=soilShade(mips,.43,.61,1,m.weights);
 assert(Number.isFinite(shade)&&shade>=.35&&shade<=1.65,'shade range');
 assert(Math.abs(shade-soilShade(mips,2.43,2.61,1,m.weights))<1e-12,'tile period');
}

console.log('Soil visual pilot checks passed.');
