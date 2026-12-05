import { skyAt } from '../simulation/sky.js';
import { atmosphereLighting } from '../simulation/atmosphere-options.js';
import { starCatalog } from './assets.js';
import { buildSoilBlend, sampleSoilBlend } from './soil-blend.js';
import { createSoilLookup, materialAt } from '../world-data/soil-lookup.js';
import { buildPatternMips, soilShade, PATTERN_SIZE, PATTERN_METRES } from './soil-pattern.js';
import { createTerrainLookup } from '../world-data/terrain-lookup.js';
import { intersectTerrain } from '../world-data/terrain.js';

const clamp = value => Math.min(1,Math.max(0,value));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = (a,b,x) => { const t=clamp((x-a)/(b-a)); return t*t*(3-2*t); };
const mixColor = (a,b,t) => a.map((v,i)=>mix(v,b[i],t));
const rgb = c => 'rgb('+c.map(Math.round).join(',')+')';
export function createFallback(canvas,getConfiguration=()=>null){
  const ctx = canvas.getContext('2d',{alpha:false});
  const buffer=document.createElement('canvas'), raster=buffer.getContext('2d');
  let pixels, lastFrame=-Infinity, stars;
  const lookup=createSoilLookup(),terrainLookup=createTerrainLookup(),mips=buildPatternMips();
  let blendedMap=null,blendField=null;
  const appearance=new Float32Array(7),recipe=appearance.subarray(3);
  fetch(starCatalog).then(r=>r.arrayBuffer()).then(b=>stars=new Float32Array(b)).catch(console.error);
  return function render({projection,transform:m,lat,lon,date,east,north,height}){
    const now=performance.now();
    if(now-lastFrame<36) return;
    lastFrame=now;
    const width=canvas.width,heightPx=canvas.height;
    if(!width||!heightPx) return;
    const terrain=terrainLookup(lat,lon),axes=terrain?.axes??[1,0,0,1];
    // The ray-heightfield preview is more expensive than the legacy sphere.
    const scale=terrain?Math.min(1,320/width,220/heightPx):Math.min(1,850/width,540/heightPx);
    const w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(heightPx*scale));
    if(buffer.width!==w||buffer.height!==h||!pixels){
      buffer.width=w; buffer.height=h; pixels=raster.createImageData(w,h);
    }
    const sky=skyAt(lat,lon,date), sun=sky.sun;
    const region=lookup(lat,lon);
    if(region&&region.map!==blendedMap){blendField=buildSoilBlend(region.map);blendedMap=region.map;}
    const lighting=atmosphereLighting(getConfiguration(),sun);
    const e=sun[1],day=smooth(-.13,.16,e),twilight=(.03*smooth(-.309,-.105,e)+.97*smooth(-.105,-.012,e))*(1-smooth(.01,.30,e));
    const zen=mixColor([2,4,9],[27,88,153],day).map((v,i)=>v+twilight*[22,10,19][i]*lighting.zenith);
    const horizon=mixColor(mixColor([11,15,22],[188,209,216],day),[237,146,91],clamp(twilight*.57*lighting.horizon));
    const sunlight=smooth(-.09,.26,e), light=[.108,.133,.17].map((v,i)=>mix(v,[1.04,1.03,1][i],sunlight)+twilight*[.27,.085,.015][i]*lighting.illumination);
    const moon=sky.moon, md=moon.apparent, ml=moon.light;
    const up=[-md[0]*md[1],1-md[1]*md[1],-md[2]*md[1]];
    const up2=Math.max(1e-8,up.reduce((s,x)=>s+x*x,0));
    const moonCos=Math.cos(moon.angularRadius);
    for(let i=0;i<3;i++) light[i]+=[.025,.029,.036][i]*moon.moonlight*lighting.moon*(1-day);
    const dst=pixels.data, fx=projection[0],fy=projection[5],dh=height*(12742000+height);
    let idx=0;
    for(let y=0;y<h;y++){
      const ry=(1-(y+.5)*2/h+projection[9])/fy;
      let rx=(-1+1/w+projection[8])/fx, step=2/(w*fx);
      for(let x=0;x<w;x++,rx+=step,idx+=4){
        const dx=m[0]*rx+m[4]*ry-m[8],dy=m[1]*rx+m[5]*ry-m[9],dz=m[2]*rx+m[6]*ry-m[10];
        const length2=rx*rx+ry*ry+1;
        const b=(6371000+height)*dy, discriminant=b*b-length2*dh;
        let t=dy<0&&discriminant>=0?dh/(-b+Math.sqrt(discriminant)):-1,terrainHit=false;
        if(terrain){
          const length=Math.sqrt(length2),hit=intersectTerrain(terrain,dx/length,dy/length,dz/length,Math.max(.01,height));
          if(hit!==null){t=hit/length;terrainHit=true;}
          else if(t>=0&&terrain.field.sample(terrain.x+(axes[0]*dx-axes[2]*dz)*t,terrain.y+(axes[1]*dx-axes[3]*dz)*t)!==null)t=-1;
        }
        if(t>=0){
          const dxGround=t*dx,dyGround=-t*dz;
          if(!materialAt(region,dxGround,dyGround)){
            dst[idx]=dst[idx+1]=dst[idx+2]=0;dst[idx+3]=255;continue;
          }
          const footprint=PATTERN_SIZE/PATTERN_METRES*t*2/(w*fx)*Math.sqrt(1+t/(Math.max(.01,height)*4));
          const x=region.dx+dxGround,y=region.dy+dyGround;
          sampleSoilBlend(blendField,x,y,appearance);
          let shade=soilShade(mips,x,y,footprint,recipe);
          if(terrainHit){
            const f=terrain.field,px=terrain.x+axes[0]*dxGround+axes[2]*dyGround,py=terrain.y+axes[1]*dxGround+axes[3]*dyGround;
            const sx=f.pack.width/(f.size-1),sy=f.pack.height/(f.size-1);
            const at=(a,b)=>f.sample(Math.max(0,Math.min(f.pack.width,a)),Math.max(0,Math.min(f.pack.height,b)));
            const gx=(at(px+sx,py)-at(px-sx,py))/(2*sx),gy=(at(px,py+sy)-at(px,py-sy))/(2*sy);
            const ge=axes[0]*gx+axes[1]*gy,gn=axes[2]*gx+axes[3]*gy;
            const incidence=(-ge*sun[0]+sun[1]+gn*sun[2])/Math.hypot(ge,1,gn);
            shade*=Math.max(.45,Math.min(1.55,1+.55*sunlight*(Math.max(0,incidence)-Math.max(0,sun[1]))));
          }
          const haze=.81*(1-Math.exp(-t*Math.sqrt(length2)*.00017));
          for(let i=0;i<3;i++)dst[idx+i]=mix(appearance[i]*shade*light[i],horizon[i],haze);
        }else{
          const invLength=1/Math.sqrt(length2),air=Math.exp(-Math.max(0,dy*invLength)*3.5);
          const cosine=(sun[0]*dx+sun[1]*dy+sun[2]*dz)*invLength;
          const halo=cosine>.78?Math.pow(cosine,24)*smooth(-.13,.03,e):0;
          let disk=0;
          if(cosine>.999){
            const sx=dx*invLength-sky.apparentSun[0], sz=dz*invLength-sky.apparentSun[2];
            const sy=(dy*invLength-sky.apparentSun[1])*sky.verticalScale;
            disk=1-smooth(.00415,.00515,Math.sqrt(sx*sx+sy*sy+sz*sz));
          }
          let edge=0,lit=0;
          const mc=(md[0]*dx+md[1]*dy+md[2]*dz)*invLength;
          if(mc>.9998 && disk<.01){
            const tx=dx*invLength-md[0]*mc,ty=dy*invLength-md[1]*mc,tz=dz*invLength-md[2]*mc;
            const k=(moon.verticalScale-1)*(tx*up[0]+ty*up[1]+tz*up[2])/up2;
            const ox=(tx+k*up[0])/moon.angularRadius,oy=(ty+k*up[1])/moon.angularRadius,oz=(tz+k*up[2])/moon.angularRadius;
            const r=Math.hypot(ox,oy,oz);
            if(r<1.15){
              const mu=Math.sqrt(Math.max(0,1-r*r));
              const nx=ox-md[0]*mu,ny=oy-md[1]*mu,nz=oz-md[2]*mu;
              const incidence=Math.max(0,(nx*ml[0]+ny*ml[1]+nz*ml[2])/Math.max(.001,Math.hypot(nx,ny,nz)));
              lit=clamp(2*incidence/Math.max(.001,incidence+mu));
              edge=1-smooth(.86,1.12,r);
            }
          }
          for(let i=0;i<3;i++){
            const base=mix(mix(zen[i],horizon[i],air)+halo*[77,51,25][i], [255,238,191][i],disk);
            dst[idx+i]=base*(1-edge*(1-day))+255*moon.color[i]*edge*lit;
          }
        }
        dst[idx+3]=255;
      }
    }
    raster.putImageData(pixels,0,0);
    ctx.drawImage(buffer,0,0,width,heightPx);
    if(stars&&e<0){
      const t=sky.stars,f=clamp(-e/.23);
      ctx.fillStyle=rgb([208,222,250]);
      for(let i=0;i<stars.length;i+=5){
        const a=stars[i],b=stars[i+1],c=stars[i+2];
        const x=t[0]*a+t[3]*b+t[6]*c,y=t[1]*a+t[4]*b+t[7]*c,z=t[2]*a+t[5]*b+t[8]*c;
        if(y<0||x*md[0]+y*md[1]+z*md[2]>moonCos)continue;
        const depth=-(m[8]*x+m[9]*y+m[10]*z);
        if(depth<=0)continue;
        const px=((m[0]*x+m[1]*y+m[2]*z)*fx/depth-projection[8]+1)*width/2;
        const py=(1-(m[4]*x+m[5]*y+m[6]*z)*fy/depth+projection[9])*heightPx/2;
        if(px<0||px>width||py<0||py>heightPx)continue;
        const mag=stars[i+3],size=Math.max(1,2.3-.24*mag)*Math.max(1,heightPx/900);
        ctx.globalAlpha=clamp(1.1-.145*mag)*smooth(0,.15,y)*f;
        ctx.fillRect(px-size/2,py-size/2,size,size);
      }
      ctx.globalAlpha=1;
    }
  };
};
