// Surface-only, local metric Y-up geometry. No WebGL or world state.
const families = {
  "excurrent": {
    "count": 18,
    "start": 0.24,
    "spread": 0.24,
    "rise": 0.12,
    "curve": 0.1,
    "taper": 0.88,
    "pattern": "cone",
    "socket": "needle-or-leaf"
  },
  "tiered": {
    "count": 16,
    "start": 0.28,
    "spread": 0.36,
    "rise": 0.05,
    "curve": 0.08,
    "taper": 0.8,
    "pattern": "tier",
    "socket": "needle-or-leaf"
  },
  "columnar": {
    "count": 12,
    "start": 0.18,
    "spread": 0.13,
    "rise": 0.32,
    "curve": 0.07,
    "taper": 0.85,
    "pattern": "column",
    "socket": "leaf"
  },
  "decurrent": {
    "count": 9,
    "start": 0.37,
    "spread": 0.4,
    "rise": 0.28,
    "curve": 0.16,
    "taper": 0.76,
    "pattern": "fork",
    "socket": "leaf"
  },
  "umbrella": {
    "count": 8,
    "start": 0.49,
    "spread": 0.65,
    "rise": 0.24,
    "curve": 0.14,
    "taper": 0.72,
    "pattern": "umbrella",
    "socket": "leaf"
  },
  "tortuous": {
    "count": 7,
    "start": 0.2,
    "spread": 0.42,
    "rise": 0.3,
    "curve": 0.42,
    "taper": 0.7,
    "pattern": "fork",
    "socket": "leaf"
  },
  "multi-stem": {
    "count": 6,
    "start": 0,
    "spread": 0.32,
    "rise": 0.68,
    "curve": 0.18,
    "taper": 0.7,
    "pattern": "basal",
    "socket": "leaf"
  },
  "pendulous": {
    "count": 10,
    "start": 0.4,
    "spread": 0.4,
    "rise": 0.22,
    "curve": 0.12,
    "taper": 0.75,
    "pattern": "weeping",
    "socket": "leaf"
  },
  "palm": {
    "count": 0,
    "start": 1,
    "spread": 0.2,
    "rise": 0,
    "curve": 0.14,
    "taper": 0.13,
    "pattern": "crown",
    "socket": "frond"
  },
  "candelabra": {
    "count": 5,
    "start": 0.28,
    "spread": 0.21,
    "rise": 0.5,
    "curve": 0.04,
    "taper": 0.15,
    "pattern": "arms",
    "socket": "none"
  },
  "segmented-succulent": {
    "count": 5,
    "start": 0.1,
    "spread": 0.28,
    "rise": 0.35,
    "curve": 0.05,
    "taper": 0.2,
    "pattern": "pads",
    "socket": "none"
  },
  "tropical-emergent": {
    "count": 10,
    "start": 0.65,
    "spread": 0.42,
    "rise": 0.18,
    "curve": 0.08,
    "taper": 0.85,
    "pattern": "emergent",
    "socket": "leaf"
  }
};
function freeze(value) {
  if(value && typeof value==="object" && !Object.isFrozen(value)){
    Object.values(value).forEach(freeze); Object.freeze(value);
  }
  return value;
}
freeze(families);
export const treeSkeletonFamilies = families;
export const treeLods = Object.freeze(["detailed","medium","low","impostor"]);
function seedRandom(seed) {
  let s=seed>>>0;
  return ()=>{s=(s+0x6d2b79f5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
export function treeSkeletonDefaults(family) {
  if(!Object.hasOwn(families,family))throw new RangeError("Unknown family");
  const f=families[family];
  return freeze({crownStart:f.start,trunkInclinationDegrees:0,trunkCurvature:f.curve*.35,
    branchCurvature:f.pattern==="fork"?f.curve:.08,
    branchInclinationDegrees:f.pattern==="weeping"?-30:Math.atan2(f.rise,f.spread)*180/Math.PI,
    trunkTaper:f.taper,branchTaper:f.pattern==="arms"?.32:.85,branchAsymmetry:.2});
}
export function generateTreeSkeleton(family, seed, options={}) {
  const f=Object.hasOwn(families,family)?families[family]:null;
  if(!f||!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError("Unknown family or invalid uint32 seed");
  const defaults=treeSkeletonDefaults(family);
  const limits={crownStart:[0,f.pattern==="crown"?1:.95,defaults.crownStart],trunkInclinationDegrees:[0,60,0],trunkCurvature:[0,1,defaults.trunkCurvature],branchCurvature:[0,1,defaults.branchCurvature],branchInclinationDegrees:[-90,90,defaults.branchInclinationDegrees],trunkTaper:[0,1,defaults.trunkTaper],branchTaper:[0,1,defaults.branchTaper],branchAsymmetry:[0,1,defaults.branchAsymmetry],heightMeters:[.25,120,10],diameterMeters:[.015,12,.45],spreadFactor:[.05,3,1],branchCount:[0,32,f.count],sizeVariation:[0,.45,.20],baseFlare:[0,2,f.pattern==="emergent"?1.5:0]};
  for(const k of Object.keys(options))if(!Object.hasOwn(limits,k))throw new RangeError("Unknown skeleton option "+k);
  const p={}; for(const [k,[min,max,def]] of Object.entries(limits)){
    const v=options[k]??def;if(!Number.isFinite(v)||v<min||v>max)throw new RangeError(k);p[k]=v;
  }
  if(!Number.isInteger(p.branchCount)||(f.pattern==="crown"&&p.branchCount!==0))throw new RangeError("branchCount");
  if((f.pattern==="crown"&&p.crownStart!==1)||(f.pattern==="basal"&&p.crownStart!==0))throw new RangeError("Family crownStart is fixed");
  if(p.diameterMeters>p.heightMeters)throw new RangeError("diameter exceeds height");
  const r=seedRandom(seed), phase=r()*Math.PI*2, size=1+(r()*2-1)*p.sizeVariation;
  const h=p.heightMeters*size, radius=p.diameterMeters*.5*Math.pow(size,.85);
  const paths=[], sockets=[];
  function axis(parent,order,kind,points,radii,aspect=1,azimuth=0) {
    const id=paths.length;paths.push({id,parent,order,kind,points,radii,aspect,azimuth});return id;
  }
  function socket(id,index,kind=f.socket){
    if(kind==="none")return;
    const path=paths[id], a=path.points[index-1],b=path.points[index];
    const d=b.map((v,i)=>v-a[i]),l=Math.hypot(...d);
    sockets.push({id:sockets.length,axisId:id,kind,position:b.slice(),direction:d.map(v=>v/l)});
  }
  const rad=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const attachment=Array.from({length:p.branchCount},(_,i)=>{
    if(f.pattern==="basal")return 0;
    let q=i/Math.max(1,p.branchCount-1);
    if(f.pattern==="tier"||f.pattern==="cone")q=Math.floor(i/4)/Math.max(1,Math.floor((p.branchCount-1)/4));
    if(f.pattern==="umbrella")q=(i%2)*.32;
    return p.crownStart+(1-p.crownStart)*q*.85;
  });
  const ts=[...new Set([...Array.from({length:9},(_,i)=>i/8),...attachment])].sort((a,b)=>a-b);
  const knots=ts.filter((t,i)=>i===0||t-ts[i-1]>1e-9);
  const nearest=t=>knots.reduce((best,v,i)=>Math.abs(v-t)<Math.abs(knots[best]-t)?i:best,0);
  const trunk=[],tr=[];
  for(const t of knots){
    const bend=h*p.trunkCurvature*.5*Math.sin((f.pattern==="fork"?2:1)*Math.PI*t);
    const lean=h*Math.tan(p.trunkInclinationDegrees*rad)*t;
    trunk.push([lean*Math.cos(phase)-bend*Math.sin(phase),h*t,lean*Math.sin(phase)+bend*Math.cos(phase)]);
    tr.push(radius*Math.max(.035,1-p.trunkTaper*t)*(t===0?1+p.baseFlare:1));
  }
  const root=axis(null,0,"trunk",trunk,tr),top=trunk.length-1;
  const tipRatio=Math.max(.035,1-p.branchTaper);
  const displacement=(a,len,angle,azimuth)=>{
    const width=len*Math.max(.001,Math.cos(angle*rad));
    return [width*Math.cos(azimuth),clamp(len*Math.sin(angle*rad),-a[1]+Math.min(a[1],h*.01),h-a[1]),width*Math.sin(azimuth)];
  };
  const add=(a,d,t=1)=>a.map((v,i)=>v+d[i]*t);
  function curved(a,d,t,ang){
    const b=add(a,d,t),bend=Math.hypot(...d)*p.branchCurvature*.55*Math.sin(Math.PI*t);
    b[0]-=Math.sin(ang)*bend;b[2]+=Math.cos(ang)*bend;return b;
  }
  if(f.pattern==="crown")socket(root,top);
  else if(f.pattern==="pads"){
    // Flattened photosynthetic stems, not leaves. Successive pads overlap at nodes.
    for(let i=0;i<p.branchCount;i++){
      const parent=i<3?root:Math.min(paths.length-1,1+Math.floor((i-3)/2)),pa=paths[parent];
      const j=parent===root?nearest(attachment[i]):pa.points.length-1;
      const a=pa.points[j],ang=phase+i*2.399963+(r()-.5)*p.branchAsymmetry*2,len=h*(.19+(r()-.5)*.14*p.branchAsymmetry)*p.spreadFactor;
      const d=displacement(a,len,p.branchInclinationDegrees,ang);
      const w=Math.max(radius*.12,Math.min(pa.radii[j]*1.6,len*.38));
      axis(parent,parent===root?1:pa.order+1,"pad",[a,curved(a,d,.25,ang),curved(a,d,.65,ang),add(a,d)],[w*.22,w,w*.86,w*Math.max(.10,tipRatio*.30)],.24,ang);
    }
  }else{
    for(let i=0;i<p.branchCount;i++){
      const k=nearest(attachment[i]),a=trunk[k],t=knots[k];
      const ang=phase+i*2.399963+(r()-.5)*p.branchAsymmetry*2;
      const envelope=f.pattern==="cone"?Math.max(.12,1-t):f.pattern==="column"?.8:1;
      const length=h*Math.hypot(f.spread,f.rise)*p.spreadFactor*envelope*(1+(r()-.5)*1.4*p.branchAsymmetry);
      const d=displacement(a,length,p.branchInclinationDegrees,ang);
      const br=Math.min(tr[k]*.65,radius*(f.pattern==="arms"?.64:f.pattern==="basal"?.65:.42)*(1-.4*t));
      const mid=curved(a,d,.5,ang),end=add(a,d);
      if(f.pattern==="arms"){mid[0]+=d[0]*.3;mid[2]+=d[2]*.3;mid[1]=a[1]+d[1]*.15;}
      if(f.pattern==="umbrella"){mid[0]-=d[0]*.15;mid[2]-=d[2]*.15;mid[1]=a[1]+d[1]*.88;}
      if(f.pattern==="weeping")mid[1]=clamp(a[1]+Math.min(length*.22,h*.15),0,h);
      const succulent=f.pattern==="arms";
      const id=axis(root,1,succulent?"succulent":"branch",[a,mid,end],[br,br*Math.sqrt(tipRatio),br*tipRatio]);
      socket(id,2);
      if(succulent)continue;
      // Secondary forks share their exact origin with the primary path.
      for(let j=0;j<2;j++){
        const b=mid,angle=ang+(j===0?-.75:.75),len=length*(.43+(r()-.5)*.18*p.branchAsymmetry);
        const twigAngle=f.pattern==="weeping"?Math.min(-30,p.branchInclinationDegrees):f.pattern==="umbrella"?p.branchInclinationDegrees*.25:clamp(p.branchInclinationDegrees+15,-90,90);
        const td=displacement(b,len,twigAngle,angle);
        const twig=axis(id,2,"branch",[b,curved(b,td,.5,angle),add(b,td)],[br*.34,br*.34*Math.sqrt(tipRatio),br*.34*tipRatio]);socket(twig,2);
      }
    }
    if(f.pattern==="emergent"&&p.baseFlare>0){
      for(let i=0;i<5;i++){
        const a=phase+i*Math.PI*2/5,w=radius*(2+p.baseFlare);
        axis(root,1,"root",[trunk[nearest(.125)],[w*Math.cos(a)*.65,h*.035,w*Math.sin(a)*.65],[w*Math.cos(a),0,w*Math.sin(a)]],[radius*.42,radius*.25,radius*.04],.45,a);
      }
    }
    if(f.socket!=="none"&&f.pattern!=="basal")socket(root,top);
  }
  // Conservative bounds enclose cross-sections, not future foliage.
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const a of paths)for(let i=0;i<a.points.length;i++)for(let j=0;j<3;j++){
    min[j]=Math.min(min[j],a.points[i][j]-a.radii[i]);max[j]=Math.max(max[j],a.points[i][j]+a.radii[i]);
  }
  return freeze({version:2,family,seed,heightMeters:h,diameterMeters:radius*2,parameters:p,paths,sockets,bounds:{min,max}});
}
export function buildTreeSkeletonLod(skeleton,lod) {
  const settings={detailed:[10,Infinity],medium:[6,2],low:[4,1],impostor:[0,0]};
  if(!Object.hasOwn(settings,lod))throw new RangeError("Unknown tree LOD");
  const [sides,maxOrder]=settings[lod];
  if(lod==="impostor")return {lod,kind:"impostor",bounds:skeleton.bounds,viewCount:8,geometry:null};
  const positions=[],normals=[],uvs=[],barkUVs=[],indices=[];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const n=Math.hypot(...a);return a.map(v=>v/n);};
  for(const a of skeleton.paths){
    if(a.order>maxOrder && a.kind!=="pad")continue;
    const start=positions.length/3,n=a.points.length;
    // Stable circumferential seam; V follows actual arc length in metres.
    // A nominal half-metre tile sets horizontal repeat density. Integer repeats
    // keep opposite sides of the UV seam continuous even when scale changes.
    const repeat=Math.max(1,2*Math.PI*a.radii[0]*Math.sqrt((1+a.aspect*a.aspect)/2)/.5);
    let distance=0,previousU=null;
    for(let j=0;j<n;j++){
      if(j)distance+=Math.hypot(...a.points[j].map((x,i)=>x-a.points[j-1][i]));
      const p=a.points[j],before=a.points[Math.max(0,j-1)],after=a.points[Math.min(n-1,j+1)];
      const t=unit(after.map((v,k)=>v-before[k]));
      const ref=a.kind==="pad"?[-Math.sin(a.azimuth),0,Math.cos(a.azimuth)]:Math.abs(t[1])>.92?[1,0,0]:[0,1,0];
      // Transport the frame along woody curved axes instead of flipping at the ref threshold.
      const projected=previousU?.map((x,i)=>x-t[i]*previousU.reduce((sum,y,k)=>sum+y*t[k],0));
      const u=a.kind!=="pad"&&projected&&Math.hypot(...projected)>1e-8?unit(projected):unit(cross(t,ref)),v=cross(t,u);
      previousU=u;
      for(let k=0;k<=sides;k++){
        const theta=k*2*Math.PI/sides,c=Math.cos(theta),s=Math.sin(theta);
        const normal=unit(u.map((x,i)=>x*c+v[i]*s/a.aspect));
        positions.push(...p.map((x,i)=>x+a.radii[j]*(u[i]*c+v[i]*s*a.aspect)));
        normals.push(...normal);uvs.push(k/sides,j/(n-1));barkUVs.push(k/sides,distance,repeat);
      }
    }
    for(let j=0;j<n-1;j++)for(let k=0;k<sides;k++){
      const b=start+j*(sides+1)+k,c=b+sides+1;
      indices.push(b,b+1,c,b+1,c+1,c);
    }
    for(const end of [0,n-1]){
      const center=positions.length/3,p=a.points[end],q=a.points[end===0?1:n-2];
      positions.push(...p);normals.push(...unit(p.map((x,i)=>x-q[i])));uvs.push(.5,.5);barkUVs.push(.5,end===0?0:distance,repeat);
      const ring=start+end*(sides+1);
      for(let k=0;k<sides;k++)if(end===0)indices.push(center,ring+k+1,ring+k);else indices.push(center,ring+k,ring+k+1);
    }
  }
  return {lod,kind:"mesh",bounds:skeleton.bounds,positions:new Float32Array(positions),normals:new Float32Array(normals),uvs:new Float32Array(uvs),barkUVs:new Float32Array(barkUVs),indices:new Uint32Array(indices)};
}
