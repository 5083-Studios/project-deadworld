// Explicit game-start loading; runtime owns cancellation and lifetime.
import {loadLocalEcosystemAtlas} from './ecosystem-local.js';
import {createGrassCatalog} from '../rendering/grass-generator.js';
const ROOT=new URL('../../assets/vegetation/grass-ecoregions.json',import.meta.url);
// Bounded local catalog read; accommodates all ECO1 recipes and future expansion.
const LIMIT=4*1024*1024;
export async function loadLocalVegetation({signal,fetcher=globalThis.fetch,subtle=globalThis.crypto?.subtle}={}){
  const atlas=await loadLocalEcosystemAtlas({signal,fetcher,subtle});
  const response=await fetcher(ROOT,{signal});
  if(!response.ok||!response.body)throw Error('Grass catalog unavailable');
  const reader=response.body.getReader(),bytes=new Uint8Array(LIMIT);let n=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;
      if(n+value.length>LIMIT)throw Error('Grass catalog too large');
      bytes.set(value,n);n+=value.length;}
  }finally{await reader.cancel();reader.releaseLock();}
  const catalog=createGrassCatalog(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n))));
  if(signal?.aborted)throw Error('Vegetation loading aborted');
  return Object.freeze({atlas,catalog});
}
