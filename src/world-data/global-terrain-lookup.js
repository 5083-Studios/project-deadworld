import {decodeGlobalIndex,decodeGlobalTile,createGlobalSampler,createFieldFrame,
  requiredTerrainTiles,buildGlobalField,globalTerrainView,needsTerrainField,MAX_CACHED_TILES,MAX_INDEX_BYTES} from './global-terrain.js';

const indexUrl=new URL('../../assets/terrain/global-v2/index-v1.json',import.meta.url);
export function createGlobalTerrainLookup(checkedBytes){
  let index=null,field=null,job=null,latest=null,retryAt=0;
  const cache=new Map();
  async function verifiedTile(id){
    const meta=index[id],bytes=await checkedBytes(new URL(meta.file,indexUrl),meta.byteLength);
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(digest!==meta.sha256)throw Error('Terrain tile SHA-256 mismatch: '+meta.file);
    return decodeGlobalTile(meta,bytes);
  }
  async function loadIndex(){
    if(!globalThis.crypto?.subtle)throw Error('Terrain integrity checks need HTTPS or localhost');
    index=decodeGlobalIndex(JSON.parse(new TextDecoder().decode(await checkedBytes(indexUrl,MAX_INDEX_BYTES))));
    console.info('Global terrain index ready: '+index.length+' tiles');
  }
  const current=frame=>latest&&!needsTerrainField(frame,latest.lat,latest.lon);
  async function build(frame){
    if(!index)await loadIndex();
    if(!current(frame))return;
    const ids=requiredTerrainTiles(frame.lat,frame.lon),keep=new Set(ids);
    // Evict outside the required neighborhood before loading; at most 32 tile buffers.
    for(const id of cache.keys())if(!keep.has(id))cache.delete(id);
    if(ids.length>MAX_CACHED_TILES)throw Error('Terrain cache limit exceeded');
    const missing=ids.filter(id=>!cache.has(id));
    for(let i=0;i<missing.length;i+=4){
      if(!current(frame))return;
      const group=missing.slice(i,i+4);
      // All requests settle before another job can start, including failures.
      const results=await Promise.allSettled(group.map(verifiedTile));
      for(let j=0;j<group.length;j++)if(results[j].status==='fulfilled')cache.set(group[j],results[j].value);
      const failure=results.find(r=>r.status==='rejected');if(failure)throw failure.reason;
    }
    if(!current(frame))return;
    const next=await buildGlobalField(frame,createGlobalSampler(cache),()=>current(frame));
    if(next&&current(frame)){field=next;console.info('Global terrain field ready:',frame.lat,frame.lon);}
  }
  return (lat,lon)=>{
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat< -90||lat>90)return null;
    latest={lat,lon};
    if(!job&&Date.now()>=retryAt&&needsTerrainField(field?.frame,lat,lon)){
      const frame=createFieldFrame(lat,lon);
      // Defer index parsing, decoding and field generation out of the render callback.
      job=Promise.resolve().then(()=>build(frame)).catch(e=>{
        retryAt=Date.now()+5000;console.error('Global terrain unavailable:',e);
      }).finally(()=>{job=null;});
    }
    // Pending/missing fields retain the old analytic sphere preview, not a fabricated geographic record.
    return globalTerrainView(field,lat,lon);
  };
}
