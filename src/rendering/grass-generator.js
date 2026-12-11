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
// All intervals are recurring UTC calendar days. A cycle runs from drying/death
// onset through complete regrowth; its occupied arc may cross New Year.
// Validate the circular order once, never in the per-frame season lookup.
function circularIntervals(arcs){
  const sorted=arcs.slice().sort((a,b)=>a[0]-b[0]);
  for(let i=0;i<sorted.length;i++){
    const current=sorted[i],next=sorted[(i+1)%sorted.length];
    const gap=sorted.length===1?YEAR:mod(next[0]-current[0],YEAR);
    if(gap<=0||current[current.length-1]>=gap)throw Error('Overlapping grass calendar intervals');
  }
  return Object.freeze(sorted.map(a=>Object.freeze(a)));
}
function cycleDates(c){
  const a=day(c.deathStart),b=mod(day(c.deathEnd)-a,YEAR),
    d=mod(day(c.growStart)-a,YEAR),e=mod(day(c.growEnd)-a,YEAR);
  if(!(0<b&&b<d&&d<e&&e<YEAR))throw Error('Invalid grass transition order');
  return [a,b,d,e];
}
function seedDates(period){
  const a=day(period.start),length=mod(day(period.end)-a,YEAR);
  if(!length)throw Error('Invalid grass seed period');
  return [a,length];
}
function validate(p,version){
  // Zero geometry is valid only for an explicitly empty version 2 recipe.
  const empty=version===2&&p?.heightMeters===0&&p.bladeWidthMeters===0&&p.clumpWidthMeters===0&&
    p.bladesPerClump===0&&p.clumpsPerSquareMeter===0&&p.groundCoverage===0&&
    p.seedHeads?.enabled===false&&p.seedHeads.fraction===0;
  if(!p||!Number.isSafeInteger(p.ecosystemId)||p.ecosystemId<(empty?0:1)||
    typeof p.name!=='string'||!p.name||!['perennial','flatten','remove'].includes(p.behavior)||
    !number(p.heightMeters,empty?0:.01,3)||!number(p.bladeWidthMeters,empty?0:.0001,.05)||
    !number(p.curvature,0,1)||!number(p.clumpsPerSquareMeter,0,256)||
    !number(p.groundCoverage,0,1)||!number(p.clumpWidthMeters,empty?0:.03,2)||
    !Number.isInteger(p.bladesPerClump)||!number(p.bladesPerClump,empty?0:1,96)||
    !hex(p.naturalColor)||!hex(p.dryColor)||!number(p.summerDryness,0,1)||
    !number(p.winterDryness,0,1)||!number(p.winterHeightFactor,0,1)||
    (p.behavior==='flatten'&&!(p.winterHeightFactor>0&&p.winterHeightFactor<1))||
    !number(p.variation?.size,0,.25)||!number(p.variation?.color,0,.25)||
    typeof p.seedHeads?.enabled!=='boolean'||!number(p.seedHeads.fraction,0,1)||
    !number(p.seedHeads.heightFactor,1,2.5))throw Error('Invalid grass profile');
  const legacyKeys=['autumnStart','autumnEnd','springStart','springEnd'];
  const multi=Object.hasOwn(p,'seasonCycles');
  if(multi&&(version!==2||!Array.isArray(p.seasonCycles)||p.seasonCycles.length<1||
    p.seasonCycles.length>12||legacyKeys.some(k=>Object.hasOwn(p,k))))
    throw Error('Invalid grass season cycles');
  const cycles=multi?p.seasonCycles:[{deathStart:p.autumnStart,deathEnd:p.autumnEnd,
    growStart:p.springStart,growEnd:p.springEnd}];
  const seasonDates=circularIntervals(cycles.map(cycleDates));
  const multiSeed=Object.hasOwn(p.seedHeads,'periods');
  if(multiSeed&&(version!==2||!Array.isArray(p.seedHeads.periods)||p.seedHeads.periods.length<1||
    p.seedHeads.periods.length>12||Object.hasOwn(p.seedHeads,'start')||Object.hasOwn(p.seedHeads,'end')))
    throw Error('Invalid grass seed periods');
  const periods=multiSeed?p.seedHeads.periods:[p.seedHeads];
  const seedCalendar=circularIntervals(periods.map(seedDates));
  return Object.freeze({...p,variation:Object.freeze({...p.variation}),
    ...(multi?{seasonCycles:Object.freeze(cycles.map(c=>Object.freeze({...c})))}:{}),
    seedHeads:Object.freeze({...p.seedHeads,...(multiSeed?{periods:Object.freeze(periods.map(c=>Object.freeze({...c})))}:{})}),
    sources:Object.freeze([...(p.sources??[])]),
    ...(multi?{}:{dates:seasonDates[0]}),seasonDates,seedCalendar});
}
export function createGrassCatalog(data){
  if(![1,2].includes(data?.version)||!Array.isArray(data.ecosystems)||data.ecosystems.length>2048)
    throw Error('Invalid grass catalog');
  const profiles=new Map();
  for(const raw of data.ecosystems){const p=validate(raw,data.version);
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
  const n=calendar(date);
  if(p.heightMeters===0)return Object.freeze({winter:0,heightFactor:0,presence:0,dryness:0,
    color:Object.freeze(rgb(p.naturalColor)),heightMeters:0,clumpsPerSquareMeter:0,groundCoverage:0,seedFactor:0});
  let winter=0;
  for(const [a,b,c,d] of p.seasonDates){
    const x=mod(n-a,YEAR);
    if(x<d){winter=x<b?smooth(x/b):x<c?1:1-smooth((x-c)/(d-c));break;}
  }
  const minimum=p.behavior==='perennial'?1:p.behavior==='remove'?0:p.winterHeightFactor;
  const heightFactor=mix(1,minimum,winter),presence=p.behavior==='remove'?1-winter:1;
  const dryness=mix(p.summerDryness,p.winterDryness,winter);
  let seedFactor=0;
  if(p.seedHeads.enabled)for(const [start,length] of p.seedCalendar){
    const elapsed=mod(n-start,YEAR),fade=Math.min(14,length/2);
    if(elapsed<length){seedFactor=smooth(elapsed/fade)*smooth((length-elapsed)/fade)*(1-winter);break;}
  }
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
  if(p.heightMeters===0){ctx.clearRect(0,0,tile*GRASS_VARIANTS,tile);return {tile,scale:1,widthMeters:0,heightMeters:0};}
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
