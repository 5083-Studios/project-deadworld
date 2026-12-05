import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeAtlas,atlasCell,WIDTH,HEIGHT} from '../src/world-data/soil-global.js';
import {createSoilLookup,globalMaterialAt,materialAt,soilDestination} from '../src/world-data/soil-lookup.js';
import {pilotZones} from '../src/world-data/soil-pilot-data.js';
import {materialIndex} from '../src/world-data/soil-appearance.js';
const root=new URL('../assets/soil/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('soil-global.json',root),'utf8'));
const atlas=await decodeAtlas(new Uint8Array(await readFile(new URL('soil-global.bin.gz',root))),manifest);
let inferred=0;
for(const b of atlas){assert.ok((b&63)>=1&&(b&63)<=32);if(b&128)inferred++;}
assert.equal(inferred,manifest.inferredCells);
assert.equal(atlas.length,WIDTH*HEIGHT);
assert.equal(manifest.unassignedCells,0);
const [eastLat,eastLon]=soilDestination(60,0,1000,0);
assert.ok(Math.abs(eastLat-60)<.00001);
assert.ok(Math.abs(eastLon-.0179864)<.00001);
const [polarLat,polarLon]=soilDestination(90,0,1000,0);
assert.ok(Math.abs(polarLat-89.9910068)<.00001);
assert.ok(Math.abs(polarLon-90)<.00001);
const lookup=createSoilLookup(undefined,undefined,atlas);
for(const [lat,lon] of [[0,0],[0,180],[0,-180],[90,0],[-90,0],[89.999,179.999],[-89.999,-179.999],...pilotZones.map(z=>[z.lat,z.lon])]){
  assert.equal(atlasCell(atlas,lat,lon),atlasCell(atlas,lat,lon+360));
  const region=lookup(lat,lon);
  assert.ok(region.map.pixels.every(x=>x>0));
  for(const x of [-5000,0,5000])for(const y of [-5000,0,5000])assert.ok(materialAt(region,x,y)>0);
}
for(const z of pilotZones)assert.equal(globalMaterialAt(atlas,z.lat,z.lon),materialIndex[z.soilId]);
const shore={soilId:'shore-sand',ring:[[179,-1],[-179,-1],[-179,1],[179,1]]};
assert.equal(globalMaterialAt(atlas,0,180,[],[shore]),materialIndex['shore-sand']);
assert.equal(globalMaterialAt(atlas,0,0,[],[shore]),atlasCell(atlas,0,0)&63);
assert.equal(globalMaterialAt(atlas,0,180,[],[shore,{...shore,soilId:'shore-rocky'}]),atlasCell(atlas,0,180)&63);
console.log('Global soil coverage and shore precedence passed.');
