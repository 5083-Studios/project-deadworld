// Global WRB pilot atlas. One byte per 0.1 degree cell, north to south.
// Lower 6 bits: soil material ID; bit 7: nearest-source inference.
export const WIDTH=3600,HEIGHT=1800;
const wrap=x=>((x+180)%360+360)%360-180;
export function validateAtlas(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length!==WIDTH*HEIGHT)throw Error('Invalid global soil atlas dimensions');
  for(const b of bytes)if((b&63)<1||(b&63)>32||(b&64))throw Error('Invalid global soil atlas cell');
  return bytes;
}
export function atlasCell(bytes,lat,lon){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90)throw RangeError('Invalid soil coordinates');
  const row=Math.min(HEIGHT-1,Math.floor((90-lat)*HEIGHT/180));
  const col=Math.min(WIDTH-1,Math.floor((wrap(lon)+180)*WIDTH/360));
  return bytes[row*WIDTH+col];
}
export async function decodeAtlas(packed,manifest){
  if(manifest.format!==1||manifest.width!==WIDTH||manifest.height!==HEIGHT||manifest.rawBytes!==WIDTH*HEIGHT)
    throw Error('Unsupported global soil atlas manifest');
  let bytes=packed;
  if(packed[0]===31&&packed[1]===139){
    const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    bytes=new Uint8Array(WIDTH*HEIGHT);let offset=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;
      if(offset+value.length>bytes.length)throw Error('Oversized soil atlas');
      bytes.set(value,offset);offset+=value.length;}
    }finally{await reader.cancel();}
    if(offset!==bytes.length)throw Error('Truncated soil atlas');
  }
  if(globalThis.crypto?.subtle){
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
    if(hash!==manifest.rawSha256)throw Error('Soil atlas hash mismatch');
  }else{throw Error('Soil atlas integrity verification requires a secure context');}
  return validateAtlas(bytes);
}
async function load(){
  const root=new URL('../../assets/soil/',import.meta.url);
  const [m,b]=await Promise.all([fetch(new URL('soil-global.json',root)),fetch(new URL('soil-global.bin.gz',root))]);
  if(!m.ok||!b.ok)throw Error('Global soil atlas files unavailable');
  const manifest=await m.json();
  if(manifest.packedBytes>20000000||manifest.rawBytes!==WIDTH*HEIGHT)throw Error('Invalid soil atlas size');
  return decodeAtlas(new Uint8Array(await b.arrayBuffer()),manifest);
}
// Keep the prior city pilot available if a developer checkout lacks the generated pack;
// missing data is reported explicitly and must not be considered global coverage.
let atlasPromise=null;
// Explicit activation only. Share one verified result (or reported failure) across renderers.
export function loadGlobalSoilAtlas(){
  if(!atlasPromise)atlasPromise=load().catch(e=>{
    console.error('Global soil atlas unavailable; city pilot only:',e);
    return null;
  });
  return atlasPromise;
}
