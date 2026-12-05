// Deterministic tile: RGBA = fine grains, clods, stones, cracks.
// CPU mip levels and GPU mip generation share the underlying bytes.
export const PATTERN_SIZE=256,PATTERN_METRES=2;
function hash(x,y,seed){
  let a=Math.imul(x+1,374761393)^Math.imul(y+1,668265263)^Math.imul(seed,1274126177);
  a=Math.imul(a^(a>>>13),1274126177);return ((a^(a>>>16))>>>0)/4294967295;
}
const mod=(x,n)=>(x%n+n)%n;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
function noise(x,y,n,seed){
  x*=n;y*=n;
  const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
  return mix(mix(hash(mod(i,n),mod(j,n),seed),hash(mod(i+1,n),mod(j,n),seed),u),
    mix(hash(mod(i,n),mod(j+1,n),seed),hash(mod(i+1,n),mod(j+1,n),seed),u),v);
}
function cells(x,y,n,seed){
  x*=n;y*=n;const i=Math.floor(x),j=Math.floor(y);
  let a=100,b=100;
  for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
    const cx=i+ox,cy=j+oy,wx=mod(cx,n),wy=mod(cy,n);
    const d=Math.hypot(cx+.15+.7*hash(wx,wy,seed)-x,cy+.15+.7*hash(wx,wy,seed+1)-y);
    if(d<a){b=a;a=d;}else if(d<b)b=d;
  }
  return [a,b-a];
}
export function buildSoilPattern(){
  const pixels=new Uint8Array(PATTERN_SIZE*PATTERN_SIZE*4);
  const byte=v=>Math.round(255*Math.max(0,Math.min(1,v)));
  for(let y=0;y<PATTERN_SIZE;y++)for(let x=0;x<PATTERN_SIZE;x++){
    const u=(x+.5)/PATTERN_SIZE,v=(y+.5)/PATTERN_SIZE,k=(y*PATTERN_SIZE+x)*4;
    const fine=.65*noise(u,v,128,1)+.35*noise(u,v,64,2);
    const clod=.55*noise(u,v,16,3)+.30*noise(u,v,32,4)+.15*noise(u,v,8,5);
    const [stone]=cells(u,v,24,6),[,edge]=cells(u,v,8,8);
    pixels[k]=byte(fine);pixels[k+1]=byte(clod);
    pixels[k+2]=byte(stone<.19?.95:stone<.26?.19:.5);
    pixels[k+3]=byte(edge<.035?.06:edge<.075?.30:.5);
  }
  return pixels;
}
export function buildPatternMips(){
  const mips=[buildSoilPattern()];
  for(let n=PATTERN_SIZE;n>1;n>>=1){
    const prev=mips.at(-1),half=n>>1,next=new Uint8Array(half*half*4);
    for(let y=0;y<half;y++)for(let x=0;x<half;x++)for(let c=0;c<4;c++){
      const a=(2*y*n+2*x)*4+c;
      next[(y*half+x)*4+c]=Math.round((prev[a]+prev[a+4]+prev[a+n*4]+prev[a+n*4+4])/4);
    }
    mips.push(next);
  }
  return mips;
}
function patternDetail(mips,x,y,footprint,weights){
  const level=Math.min(mips.length-1,Math.max(0,Math.floor(Math.log2(Math.max(1,footprint)))));
  const n=PATTERN_SIZE>>level,data=mips[level];
  const ix=mod(Math.floor(x*n/PATTERN_METRES),n),iy=mod(Math.floor(y*n/PATTERN_METRES),n);
  const k=(iy*n+ix)*4;
  let value=0;
  for(let i=0;i<4;i++)value+=2*(data[k+i]/255-.5)*weights[i];
  return value;
}
export function soilShade(mips,x,y,footprint,weights){
  const fine=patternDetail(mips,x,y,footprint,weights);
  const medium=patternDetail(mips,(.8*x+.6*y)/12+.37*2,(-.6*x+.8*y)/12+.19*2,footprint/12,weights);
  const broad=patternDetail(mips,x/96+.13*2,y/96+.71*2,footprint/96,weights);
  return Math.max(.35,Math.min(1.65,1+fine+.75*medium+.55*broad));
}
