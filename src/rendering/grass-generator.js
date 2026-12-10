// Surface-owned, stateless procedural grass appearance. No fetch or GPU work on import.
const DAY=86400000, YEAR=365, ORIGIN=Date.UTC(2001,0,1);
const mod=(n,m)=>((n%m)+m)%m;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
const number=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const hex=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
function day(s){
  if(typeof s!=='string'||!/^\d{2}-\d{2}$/.test(s))throw Error('Invalid grass calendar date');
  const [m,d]=s.split('-').map(Number),t=new Date(Date.UTC(2001,m-1,d));
  if(t.getUTCMonth()!==m-1||t.getUTCDate()!==d)throw Error('Invalid grass calendar date');
  return (+t-ORIGIN)/DAY;
}
function calendar(date){
  if(!(date instanceof Date)||!Number.isFinite(+date))throw Error('Invalid simulated grass date');
  // UTC calendar; leap day lies halfway between Feb 28 and Mar 1.
  const m=date.getUTCMonth(),d=date.getUTCDate();
  if(m===1&&d===29)return 58.5;
  return (Date.UTC(2001,m,d)-ORIGIN)/DAY;
}
function validate(p){
  if(!p||!Number.isSafeInteger(p.ecosystemId)||p.ecosystemId<1||
    typeof p.name!=='string'||!p.name||!['perennial','flatten','remove'].includes(p.behavior)||
    !number(p.heightMeters,.01,3)||!number(p.bladeWidthMeters,.0001,.05)||
    !number(p.curvature,0,1)||!number(p.clumpsPerSquareMeter,0,256)||
    !number(p.groundCoverage,0,1)||!number(p.clumpWidthMeters,.03,2)||
    !Number.isInteger(p.bladesPerClump)||!number(p.bladesPerClump,1,96)||
    !hex(p.naturalColor)||!hex(p.dryColor)||!number(p.summerDryness,0,1)||
    !number(p.winterDryness,0,1)||!number(p.winterHeightFactor,0,1)||
    (p.behavior==='flatten'&&!(p.winterHeightFactor>0&&p.winterHeightFactor<1))||
    !number(p.variation?.size,0,.25)||!number(p.variation?.color,0,.25)||
    typeof p.seedHeads?.enabled!=='boolean'||!number(p.seedHeads.fraction,0,1)||
    !number(p.seedHeads.heightFactor,1,2.5))throw Error('Invalid grass profile');
  const a=day(p.autumnStart),b=mod(day(p.autumnEnd)-a,YEAR),
    c=mod(day(p.springStart)-a,YEAR),d=mod(day(p.springEnd)-a,YEAR);
  if(!(0<b&&b<c&&c<d&&d<YEAR)||day(p.seedHeads.start)===day(p.seedHeads.end))
    throw Error('Invalid grass transition order');
  return Object.freeze({...p,variation:Object.freeze({...p.variation}),
    seedHeads:Object.freeze({...p.seedHeads}),sources:Object.freeze([...(p.sources??[])]),
    dates:Object.freeze([a,b,c,d])});
}
export function createGrassCatalog(data){
  if(data?.version!==1||!Array.isArray(data.ecosystems)||data.ecosystems.length>2048)
    throw Error('Invalid grass catalog');
  const profiles=new Map();
  for(const raw of data.ecosystems){const p=validate(raw);
    if(profiles.has(p.ecosystemId))throw Error('Duplicate grass ecosystem');
    profiles.set(p.ecosystemId,p);}
  return Object.freeze({profileFor:id=>profiles.get(id)??null});
}
// Requires explicit independent land/habitat eligibility. No fallback to other ecosystems.
export function grassAt(atlas,catalog,latitudeDegrees,longitudeDegrees,eligibleLand){
  if(eligibleLand!==true)return {status:'ineligible',profile:null};
  const hit=atlas.lookupLand(latitudeDegrees,longitudeDegrees);
  const profile=hit.region?catalog.profileFor(hit.region.id):null;
  return {status:profile?'configured':hit.region?'unconfigured':hit.status,profile,region:hit.region};
}
function rgb(h){return [1,3,5].map(i=>parseInt(h.slice(i,i+2),16));}
const tint=(a,b,t)=>rgb(a).map((v,i)=>Math.round(mix(v,rgb(b)[i],t)));
export function grassSeason(p,date){
  const n=calendar(date),[a,b,c,d]=p.dates,x=mod(n-a,YEAR);
  const winter=x<b?smooth(x/b):x<c?1:x<d?1-smooth((x-c)/(d-c)):0;
  const minimum=p.behavior==='perennial'?1:p.behavior==='remove'?0:p.winterHeightFactor;
  const heightFactor=mix(1,minimum,winter),presence=p.behavior==='remove'?1-winter:1;
  const dryness=mix(p.summerDryness,p.winterDryness,winter);
  const start=day(p.seedHeads.start),length=mod(day(p.seedHeads.end)-start,YEAR),elapsed=mod(n-start,YEAR);
  const fade=Math.min(14,length/2);
  const seedFactor=p.seedHeads.enabled&&elapsed<length?
    smooth(elapsed/fade)*smooth((length-elapsed)/fade)*(1-winter):0;
  return Object.freeze({winter,heightFactor,presence,dryness,
    color:Object.freeze(tint(p.naturalColor,p.dryColor,dryness)),
    heightMeters:p.heightMeters*heightFactor,
    clumpsPerSquareMeter:p.clumpsPerSquareMeter*presence,
    groundCoverage:p.groundCoverage*presence,seedFactor});
}
function random(seed){
  let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
}
// Four bounded visual variants of the same ecosystem recipe. Stable across seasons.
export const GRASS_VARIANTS=4;
export function grassClump(p,season,variant=0){
  if(!Number.isInteger(variant)||variant<0||variant>=GRASS_VARIANTS)throw RangeError('Invalid grass variant');
  const r=random(Math.imul(p.ecosystemId,2654435761)+variant*1013904223);
  const size=1+(2*r()-1)*p.variation.size,shade=1+(2*r()-1)*p.variation.color;
  const blades=[];
  for(let i=0;i<p.bladesPerClump;i++){
    const base=(r()-.5)*p.clumpWidthMeters*.65*size,
      height=p.heightMeters*size*(.55+.45*r())*season.heightFactor,
      width=p.bladeWidthMeters*size*(.7+.6*r()),
      bend=(r()*2-1)*p.heightMeters*p.curvature*.65*size,
      tone=.82+.27*r(),seed=r()<p.seedHeads.fraction;
    blades.push({base,height,width,bend,color:season.color.map(v=>Math.max(0,Math.min(255,Math.round(v*shade*tone)))),
      seed:seed&&p.seedHeads.enabled?season.seedFactor:0});
  }
  return {blades,presence:season.presence};
}
// Rasterize one reusable transparent clump atlas into caller-owned Canvas 2D.
// One power-of-two cell per variant; fixed dimensions in metres across seasons.
export function paintGrassAtlas(ctx,p,season,tile=128){
  if(![64,128,256].includes(tile))throw RangeError('Invalid grass texture size');
  const extentX=p.clumpWidthMeters*1.5+p.heightMeters*1.6,
    extentY=p.heightMeters*p.seedHeads.heightFactor*1.4,
    scale=Math.min((tile-8)/extentX,(tile-8)/extentY);
  ctx.clearRect(0,0,tile*GRASS_VARIANTS,tile);
  if(season.presence===0)return {tile,scale,widthMeters:tile/scale,heightMeters:tile/scale};
  for(let v=0;v<GRASS_VARIANTS;v++){
    const center=v*tile+tile/2,ground=tile-4;
    ctx.save();ctx.beginPath();ctx.rect(v*tile,0,tile,tile);ctx.clip();
    for(const b of grassClump(p,season,v).blades){
      const x=center+b.base*scale,y=ground,h=b.height*scale,w=b.width*scale,bend=b.bend*scale;
      ctx.fillStyle='rgb('+b.color.join(',')+')';ctx.beginPath();ctx.moveTo(x-w/2,y);
      ctx.quadraticCurveTo(x-bend*.15-w/2,y-h*.65,x+bend,y-h);
      ctx.quadraticCurveTo(x+bend*.4+w/2,y-h*.55,x+w/2,y);ctx.closePath();ctx.fill();
      if(b.seed>0&&h>0){
        const top=y-h*p.seedHeads.heightFactor,sx=x+bend*.6;
        ctx.globalAlpha=b.seed;ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=Math.max(.65,w*.32);
        ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x,top+h*.35,sx,top);ctx.stroke();
        ctx.fillStyle='#b8a16b';
        for(let j=0;j<5;j++){ctx.beginPath();ctx.ellipse(sx+(j%2?1:-1)*w,top+j*1.6,Math.max(.75,w*.7),1.8,j%2?.5:-.5,0,Math.PI*2);ctx.fill();}
        ctx.globalAlpha=1;
      }
    }
    ctx.restore();
  }
  return {tile,scale,widthMeters:tile/scale,heightMeters:tile/scale};
}
// Preview only: bounded, deterministic clump placement over a square in local metres.
// Coverage is a probability mask on 0.5m habitat cells, not exact measured canopy area.
// Density is clumps per m² inside eligible cells; winter removal thins stable candidates.
export function grassPatch(p,season,sizeMeters=2,seed=1){
  if(!number(sizeMeters,.5,8)||!Number.isSafeInteger(seed))throw RangeError('Invalid grass patch');
  const count=Math.ceil(sizeMeters*Math.sqrt(p.clumpsPerSquareMeter)),out=[];
  if(!count||season.presence===0)return out;
  const r=random(seed),cell=sizeMeters/count,coverage=new Map();
  for(let z=0;z<count;z++)for(let x=0;x<count;x++){
    const east=(x+r())*cell,north=(z+r())*cell,keep=r(),variant=Math.floor(r()*GRASS_VARIANTS);
    const key=Math.floor(east*2)+','+Math.floor(north*2);
    if(!coverage.has(key))coverage.set(key,r()<p.groundCoverage);
    if(coverage.get(key)&&keep<season.presence*p.clumpsPerSquareMeter*cell*cell)
      out.push({east,north,variant});
  }
  return out;
}
