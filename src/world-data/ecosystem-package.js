// ECO1 compact surface package reader. No fetching or lifecycle side effects.
import { createEcosystemAtlas } from './ecosystems.js';

const SCALE = 100000, MAX_BYTES = 96 * 1024 * 1024;
const MAX_REGIONS = 2048, MAX_PARTS = 100000, MAX_RINGS = 200000, MAX_VERTICES = 4000000;

function fail(message) { throw new Error('ECO1: ' + message); }

export function decodeEcosystemPackage(geometry, catalog) {
  if (!(geometry instanceof Uint8Array) || geometry.length < 5 || geometry.length > MAX_BYTES ||
      geometry[0] !== 69 || geometry[1] !== 67 || geometry[2] !== 79 || geometry[3] !== 49) fail('invalid geometry header');
  if (!Array.isArray(catalog) || !catalog.length || catalog.length > MAX_REGIONS) fail('invalid catalog');
  const byId = new Map();
  for (const m of catalog) {
    if (!m || !Number.isSafeInteger(m.id) || m.id < 0 || m.id > 0xffffffff ||
        byId.has(m.id) || !Number.isInteger(m.biomeId) || m.biomeId < 0 || m.biomeId > 255 ||
        ![m.name,m.biome,m.realm].every(v=>typeof v==='string' && v.length>0 && v.length<=512)) fail('invalid metadata');
    byId.set(m.id, m);
  }
  let offset=4, parts=0, rings=0, vertices=0, previous=-1;
  function uint() {
    let v=0;
    for(let i=0;i<5;i++) {
      if(offset>=geometry.length) fail('truncated varint');
      const b=geometry[offset++];
      v+=(b&127)*2**(7*i);
      if(!(b&128)) {
        if(v>0xffffffff || (i && b===0)) fail('noncanonical or overflowing varint');
        return v;
      }
    }
    fail('overflowing varint');
  }
  const signed=()=>{const v=uint();return v%2?-(v+1)/2:v/2;};
  const count=uint();
  if(count!==byId.size) fail('catalog/geometry count mismatch');
  const regions=[];
  for(let i=0;i<count;i++){
    const id=uint(), n=uint(), meta=byId.get(id);
    if(!meta || id<=previous || !n || (parts+=n)>MAX_PARTS) fail('invalid region or part count');
    previous=id;
    const polygons=[];
    for(let p=0;p<n;p++){
      const nr=uint();
      if(!nr || (rings+=nr)>MAX_RINGS) fail('invalid ring count');
      const polygon=[];
      for(let j=0;j<nr;j++){
        const nv=uint();
        if(nv<4 || (vertices+=nv)>MAX_VERTICES || nv>(geometry.length-offset)/2) fail('invalid vertex count');
        let x=0,y=0,area=0,originX=0,originY=0;
        const ring=[];
        for(let k=0;k<nv;k++){
          const ax=x,ay=y;
          x+=signed();y+=signed();
          if(Math.abs(x)>180*SCALE || Math.abs(y)>90*SCALE) fail('coordinate out of range');
          if(k && Math.abs(x-ax)>180*SCALE && !(y===ay && Math.abs(y)===90*SCALE)) fail('uncut longitude edge');
          if(k && x===ax && y===ay) fail('duplicate adjacent vertex');
          if(k) area+=(ax-originX)*(y-originY)-(x-originX)*(ay-originY);
          else {originX=x;originY=y;}
          ring.push([x/SCALE,y/SCALE]);
        }
        if(ring[0][0]!==ring.at(-1)[0] || ring[0][1]!==ring.at(-1)[1] || area===0) fail('open or degenerate ring');
        polygon.push(ring);
      }
      polygons.push(polygon);
    }
    regions.push({id,name:meta.name,biomeId:meta.biomeId,biome:meta.biome,realm:meta.realm,polygons});
  }
  if(offset!==geometry.length) fail('trailing geometry data');
  return { data:{format:'ecoregions-polygon-v1',regions}, counts:{regions:count,parts,rings,vertices} };
}

// Accept a validated package with an explicit validation profile; never load experimental ZIPs.
// Caller supplies raw uncompressed payloads and manifest from the same package.
// Digest verification precedes JSON parsing and geometry allocation.
export async function openEcosystemPackage(manifest, geometry, dictionary, subtle=globalThis.crypto?.subtle) {
  manifest={...manifest};
  const independent=manifest.validation==='independent-polygons-v1' &&
    manifest.coverage_valid===false && manifest.sample_total===20000 &&
    Number.isInteger(manifest.sample_equal) && manifest.sample_equal>=19960 &&
    manifest.sample_equal<=manifest.sample_total;
  if(manifest?.format!=='ECO1' || manifest.status!=='validated' ||
     manifest.coordinate_scale!==SCALE ||
     (manifest.coverage_valid!==true && !independent) ||
     !subtle) fail('unvalidated package or unavailable SHA-256');
  async function verify(bytes,length,hash,limit){
    if(!(bytes instanceof Uint8Array) || bytes.length!==length || length<1 || length>limit ||
       typeof hash!=='string' || !/^[0-9a-f]{64}$/.test(hash)) fail('invalid payload metadata');
    const actual=Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(actual!==hash) fail('payload checksum mismatch');
  }
  // Snapshot both buffers before asynchronous verification to prevent mutation between hash and decode.
  if(!(geometry instanceof Uint8Array) || geometry.length>MAX_BYTES ||
     !(dictionary instanceof Uint8Array) || dictionary.length>2*1024*1024) fail('payload size limit');
  geometry=Uint8Array.from(geometry);dictionary=Uint8Array.from(dictionary);
  await verify(geometry,manifest.geometry_bytes,manifest.geometry_sha256,MAX_BYTES);
  await verify(dictionary,manifest.dictionary_bytes,manifest.dictionary_sha256,2*1024*1024);
  const catalog=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(dictionary));
  const {data,counts}=decodeEcosystemPackage(geometry,catalog);
  if(counts.regions!==manifest.ids_retained || counts.parts!==manifest.parts ||
     counts.rings!==manifest.rings || counts.vertices!==manifest.vertices) fail('manifest count mismatch');
  return createEcosystemAtlas(data);
}
