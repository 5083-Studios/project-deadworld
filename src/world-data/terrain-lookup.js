import {decodeTerrainPack,createTerrainField,terrainView,FORMAT_VERSION,GENERATOR_VERSION} from './terrain.js';
const manifestUrl=new URL('../../assets/terrain/manifest-v2.json',import.meta.url);
const MAX_PACKS=32, MAX_MANIFEST_BYTES=128*1024, MAX_PACK_BYTES=65536*4;
async function checkedBytes(url,limit){
  const response=await fetch(url,{cache:'no-store'});
  if(!response.ok)throw Error('Terrain data unavailable: '+response.status);
  const length=Number(response.headers.get('content-length'));
  if(length>limit)throw Error('Terrain response exceeds size limit');
  // Bound actual bytes even when Content-Length is missing or inaccurate.
  const reader=response.body.getReader();let total=0;const chunks=[];
  try{
    while(true){const {done,value}=await reader.read();if(done)break;
      total+=value.byteLength;if(total>limit)throw Error('Terrain response exceeds size limit');
      chunks.push(value);}
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  const bytes=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return bytes;
}
export async function loadTerrainPacks(){
  const manifest=JSON.parse(new TextDecoder().decode(await checkedBytes(manifestUrl,MAX_MANIFEST_BYTES)));
  if(manifest.formatVersion!==FORMAT_VERSION||manifest.generatorVersion!==GENERATOR_VERSION||!Array.isArray(manifest.packs)||manifest.packs.length>MAX_PACKS)
    throw Error('Unsupported terrain manifest');
  if(manifest.status==='unavailable'&&manifest.packs.length===0){
    console.warn('Terrain pilot: no real source packs installed');return [];
  }
  if(manifest.status!=='ready'||!manifest.packs.length)throw Error('Invalid terrain manifest status');
  if(!globalThis.crypto?.subtle)throw Error('Terrain integrity checks need HTTPS or localhost');
  const ids=new Set();
  const results=await Promise.allSettled(manifest.packs.map(async meta=>{
    if(!/^[a-z0-9-]+$/.test(meta.id)||meta.file!==meta.id+'-v2.bin'||ids.has(meta.id)||
        !/^[0-9a-f]{64}$/.test(meta.sha256)||!Number.isInteger(meta.byteLength)||meta.byteLength<=0||meta.byteLength>MAX_PACK_BYTES)
      throw Error('Invalid terrain pack manifest entry');
    ids.add(meta.id);
    const url=new URL(meta.file,manifestUrl);
    const bytes=await checkedBytes(url,meta.byteLength);
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(hash!==meta.sha256)throw Error('Terrain pack hash mismatch: '+meta.id);
    return decodeTerrainPack(meta,bytes);
  }));
  const packs=[];
  for(let i=0;i<results.length;i++){
    const result=results[i];
    if(result.status==='fulfilled')packs.push(result.value);
    else console.error('Terrain pack unavailable: '+manifest.packs[i]?.id,result.reason);
  }
  console.info('Terrain v2: '+packs.length+'/'+manifest.packs.length+' regions loaded');
  return packs;
}
// Pilot: at most 32 tiny regional packs loaded, one derived field retained.
export function createTerrainLookup(){
  let packs=[],field=null;
  loadTerrainPacks().then(p=>packs=p).catch(e=>console.error('Terrain pilot disabled:',e));
  return (lat,lon)=>{
    const pack=packs.find(p=>p.position(lat,lon));
    if(!pack){field=null;return null;}
    if(field?.pack!==pack)field=createTerrainField(pack);
    return terrainView(field,lat,lon);
  };
}
