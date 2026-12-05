// Compact, deterministic global-v2 index generated from the staging manifests.
// A base-36 digit per 1-degree block: 0 = one deep record; 1..30 = 30 rows x columns.
// Blocks and records run south-to-north, west-to-east.
export function buildGlobalIndex(manifests){
  const tiles=new Array(288);
  let bytes=0;
  for(const m of manifests){
    if(m.layout!=='global-block-cells-v1'||m.formatVersion!==2||m.generatorVersion!==2||!Array.isArray(m.tiles))throw Error('Bad staging manifest');
    for(const t of m.tiles){
      const row=(t.southDeg+90)/15,col=(t.westDeg+180)/15,i=row*24+col;
      if(!Number.isInteger(row)||row<0||row>=12||!Number.isInteger(col)||col<0||col>=24||tiles[i]||t.extentDeg!==15||t.blocks.length!==225||!/^[a-f0-9]{64}$/.test(t.sha256))throw Error('Bad or duplicate tile');
      const north=t.southDeg+15,west=t.westDeg;
      const id='etopo_2022_v1_15s_'+(north<0?'s':'n')+String(Math.abs(north)).padStart(2,'0')+(west<0?'w':'e')+String(Math.abs(west)).padStart(3,'0')+'_surface.bin';
      if(t.file!==id)throw Error('Unexpected tile filename');
      let offset=0,grid='';
      for(let j=0;j<225;j++){
        const b=t.blocks[j],cols=b.deep?0:b.cols;
        if(b.southDeg!==t.southDeg+Math.floor(j/15)||b.westDeg!==t.westDeg+j%15||b.offset!==offset||
           (b.deep?(b.rows!==1||b.cols!==1):(b.rows!==30||!Number.isInteger(cols)||cols<1||cols>30))||
           b.byteLength!==4*(cols?30*cols:1))throw Error('Bad block geometry');
        offset+=b.byteLength;grid+=cols.toString(36);
      }
      if(offset!==t.byteLength||offset!==4*t.recordCount)throw Error('Bad tile length');
      tiles[i]=[t.sha256,grid];bytes+=offset;
    }
  }
  if(tiles.filter(Boolean).length!==288)throw Error('Incomplete global coverage');
  return {formatVersion:2,generatorVersion:2,layout:'global-block-index-v1',source:'NOAA ETOPO 2022 v1 15s ice surface, DOI 10.25921/fd45-gt74',license:'CC0-1.0',payloadBytes:bytes,tiles};
}
