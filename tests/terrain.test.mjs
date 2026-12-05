import assert from 'node:assert/strict';
import {decodeTerrainPack,createTerrainField,terrainView,geographicNoise,intersectTerrain} from '../src/world-data/terrain.js';
// Synthetic test only; never installed as geographic data.
const meta={id:'synthetic-test-only',formatVersion:1,generatorVersion:1,rows:3,cols:3,
  southDeg:10,westDeg:179.98,stepLatDeg:.025,stepLonDeg:.025,byteLength:27};
const bytes=new Uint8Array(27),dv=new DataView(bytes.buffer);
for(let i=0;i<9;i++){dv.setInt16(i*3,100+i*10,true);bytes[i*3+2]=0;}
const pack=decodeTerrainPack(meta,bytes);
assert.ok(Math.abs(pack.sample(10.0125,179.9925).baseMetres-120)<1e-7);
assert.ok(Math.abs(pack.sample(10.025,-179.995).heightMetres-140)<1e-7);
assert.equal(pack.sample(11,179.99),null);
assert.equal(geographicNoise(10,179.99),geographicNoise(10,179.99-360));
assert.ok(Math.abs(geographicNoise(10,179.99)-geographicNoise(10.01,179.99))>1e-5);
assert.equal(geographicNoise(11.1,5.2),geographicNoise(11.1,5.2));
assert.throws(()=>decodeTerrainPack(meta,bytes.slice(1)));
const field=createTerrainField(pack,33),view=terrainView(field,10.025,-179.995);
assert.ok(Math.abs(view.ground-140)<1e-7);
assert.ok(Math.abs(intersectTerrain(view,0,-1,0,1.65)-1.65)<.003);
assert.equal(intersectTerrain(view,0,1,0,1.65),null);
assert.deepEqual(field.pixels,createTerrainField(pack,33).pixels);
const b=new Uint8Array(bytes);new DataView(b.buffer).setInt16(0,-430,true);
assert.equal(decodeTerrainPack(meta,b).sample(10,179.98).baseMetres,-430);
// Adjacent packs with identical shared edge data produce identical edge heights.
const a={...meta,westDeg:20},z={...meta,westDeg:20.05};
const ar=new Uint8Array(27),zr=new Uint8Array(27);
for(let i=0;i<9;i++){
  new DataView(ar.buffer).setInt16(i*3,100,true);ar[i*3+2]=100;
  new DataView(zr.buffer).setInt16(i*3,100,true);zr[i*3+2]=100;
}
const ap=decodeTerrainPack(a,ar),zp=decodeTerrainPack(z,zr);
assert.ok(Math.abs(ap.sample(10.017,20.05).heightMetres-zp.sample(10.017,20.05).heightMetres)<1e-8);
console.log('13 terrain assertions passed (synthetic only)');
