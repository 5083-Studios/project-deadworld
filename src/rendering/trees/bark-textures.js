import {barkTextureBytes,barkTextureDimensions,barkMaterials} from "./bark-material.js";

// One resident pair and at most one in-flight pair, independent of specimen seed.
// No remote requests, no synthetic bark and no silent wrong-material fallback.
export function createBarkTextureSlot(gl,onChange=()=>{}){
 const albedo=gl.createTexture(),normal=gl.createTexture();
 let wanted=null,loaded=null,loading=false,disposed=false,state="not requested";
 function bind(){
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,albedo);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,normal);
  gl.activeTexture(gl.TEXTURE0);
 }
 function upload(texture,internal,image,pixel){
  gl.bindTexture(gl.TEXTURE_2D,texture);
  if(image)gl.texImage2D(gl.TEXTURE_2D,0,internal,gl.RGBA,gl.UNSIGNED_BYTE,image);
  else gl.texImage2D(gl.TEXTURE_2D,0,internal,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(pixel));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.generateMipmap(gl.TEXTURE_2D);
 }
 function replace(a,n){
  gl.activeTexture(gl.TEXTURE1);
  const flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),conversion=gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL);
  try{
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
   gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
   upload(albedo,gl.SRGB8_ALPHA8,a,[255,255,255,255]);
   upload(normal,gl.RGBA8,n,[128,128,255,255]);
  }finally{
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,conversion);bind();
  }
 }
 replace(null,null);
 function loadImage(id,kind){
  return new Promise((resolve,reject)=>{
   const image=new Image();
   image.onload=()=>{const [w,h]=barkTextureDimensions[kind];if(image.naturalWidth!==w||image.naturalHeight!==h)reject(Error(kind+" must be "+w+"×"+h));else resolve(image);};
   image.onerror=()=>reject(Error("missing local "+kind+" map"));
   image.src=new URL("../../../assets/trees/bark/"+id+"/"+kind+".png",import.meta.url).href;
  });
 }
 async function pump(){
  if(loading||disposed||wanted===null||wanted===loaded)return;
  const id=wanted;loading=true;state="loading "+id;
  let results;
  try{
   results=await Promise.allSettled([loadImage(id,"albedo"),loadImage(id,"normal")]);
   if(disposed||wanted!==id)return;
   const failure=results.find(r=>r.status==="rejected");
   if(failure)throw failure.reason;
   replace(results[0].value,results[1].value);loaded=id;state="ready";
  }catch(e){
   if(!disposed&&wanted===id){replace(null,null);loaded=null;state="unavailable: "+id+" ("+e.message+")";}
  }finally{
   loading=false;
   if(!disposed){if(wanted!==id)void pump();else onChange();}
  }
 }
 return {
  select(id){if(disposed)throw Error("Bark texture slot disposed");if(!Object.hasOwn(barkMaterials,id))throw RangeError("bark ID");
   if(wanted===id)return;
   wanted=id;
   if(loaded!==id){loaded=null;replace(null,null);state="loading "+id;void pump();}
   else state="ready";
  },
  bind,
  get ready(){return loaded!==null&&loaded===wanted;},
  get status(){return state;},
  get bytes(){return loaded?barkTextureBytes(512,512)+barkTextureBytes(256,512):8;},
  dispose(){disposed=true;wanted=null;gl.deleteTexture(albedo);gl.deleteTexture(normal);}
 };
}
