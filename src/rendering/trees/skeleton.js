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
export function generateTreeSkeleton(family, seed, options={}) {
  const f=Object.hasOwn(families,family)?families[family]:null;
  if(!f||!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError("Unknown family or invalid uint32 seed");
  const limits={heightMeters:[.25,120,10],diameterMeters:[.015,12,.45],spreadFactor:[.05,3,1],curvatureFactor:[0,2,1],branchCount:[0,32,f.count],sizeVariation:[0,.45,.20],baseFlare:[0,2,f.pattern==="emergent"?1.5:0]};
  for(const k of Object.keys(options))if(!Object.hasOwn(limits,k))throw new RangeError("Unknown skeleton option "+k);
  const p={}; for(const [k,[min,max,def]] of Object.entries(limits)){
    const v=options[k]??def;if(!Number.isFinite(v)||v<min||v>max)throw new RangeError(k);p[k]=v;
  }
  if(!Number.isInteger(p.branchCount)||(f.pattern==="crown"&&p.branchCount!==0))throw new RangeError("branchCount");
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
  const trunk=[];const tr=[];
  for(let i=0;i<=8;i++){
    const t=i/8, bend=h*f.curve*p.curvatureFactor;
    const swing=f.pattern==="fork"?Math.sin(t*7+phase)*t:t*t;
    trunk.push([bend*swing*Math.cos(phase)*.35,h*t,bend*swing*Math.sin(phase)*.35]);
    tr.push(radius*Math.max(.035,1-f.taper*t)*(i===0?1+p.baseFlare:1));
  }
  const root=axis(null,0,"trunk",trunk,tr);
  if(f.pattern==="crown")socket(root,8);
  else if(f.pattern==="pads"){
    // Flattened photosynthetic stems, not leaves. Successive pads overlap at nodes.
    for(let i=0;i<p.branchCount;i++){
      const parent=i<3?root:Math.min(paths.length-1,1+Math.floor((i-3)/2)),pa=paths[parent];
      const j=parent===root?Math.min(5,1+i):pa.points.length-1;
      const a=pa.points[j],ang=phase+i*2.399963, len=h*(.16+.07*r());
      const dx=Math.cos(ang)*len*.65,dz=Math.sin(ang)*len*.65,dy=Math.min(h-a[1],len*.7);
      if(dy<=0)continue;
      const w=Math.min(pa.radii[j]*1.6,len*.38);
      axis(parent,parent===root?1:pa.order+1,"pad",[a,[a[0]+dx*.25,a[1]+dy*.25,a[2]+dz*.25],[a[0]+dx*.65,a[1]+dy*.65,a[2]+dz*.65],[a[0]+dx,a[1]+dy,a[2]+dz]],[w*.22,w,w*.86,w*.10],.24,ang);
    }
  }else{
    for(let i=0;i<p.branchCount;i++){
      const fraction=(i+.5)/Math.max(1,p.branchCount);
      let k=Math.min(7,Math.max(1,Math.round(8*(f.start+(1-f.start)*fraction*.86))));
      if(f.pattern==="tier"||f.pattern==="cone")k=Math.min(7,2+Math.floor(i/4));
      if(f.pattern==="basal")k=0;
      if(f.pattern==="umbrella")k=4+i%2;
      const a=trunk[k], t=k/8, ang=phase+i*2.399963+(r()-.5)*.25;
      const x=Math.cos(ang),z=Math.sin(ang);
      const envelope=f.pattern==="cone"?Math.max(.12,1-t):f.pattern==="column"?.8:1;
      const width=h*f.spread*p.spreadFactor*envelope*(.8+.4*r());
      const rise=Math.min(h-a[1],h*f.rise*(.8+.4*r()));
      const br=Math.min(tr[k]*.65,radius*(f.pattern==="arms"?.64:f.pattern==="basal"?.65:.42)*(1-.4*t));
      let mid=[a[0]+x*width*.48,a[1]+rise*.52,a[2]+z*width*.48];
      let end=[a[0]+x*width,a[1]+rise,a[2]+z*width];
      if(f.pattern==="arms"){mid=[end[0],a[1]+rise*.15,end[2]];}
      if(f.pattern==="umbrella"){mid=[a[0]+x*width*.35,a[1]+rise*.88,a[2]+z*width*.35];}
      if(f.pattern==="weeping"){end[1]=Math.max(.05*h,a[1]-h*.20);mid[1]=a[1]+rise*.7;}
      if(f.pattern==="fork"){mid[0]+=z*width*f.curve*p.curvatureFactor*.5;mid[2]-=x*width*f.curve*p.curvatureFactor*.5;}
      const succulent=f.pattern==="arms";
      const id=axis(root,1,succulent?"succulent":"branch",[a,mid,end],[br,br*(succulent?.95:.65),br*(succulent?.68:.15)]);
      socket(id,2);
      if(succulent)continue;
      // Secondary forks share their exact origin with the primary path.
      for(let j=0;j<2;j++){
        const b=mid,angle=ang+(j===0?-.75:.75),len=width*(.34+.18*r());
        const dy=f.pattern==="weeping"?-Math.min(b[1]*.72,h*.19):Math.min(h-b[1],h*(f.pattern==="umbrella"?.04:.12));
        const e=[b[0]+Math.cos(angle)*len,b[1]+dy,b[2]+Math.sin(angle)*len];
        const twig=axis(id,2,"branch",[b,e],[br*.34,br*.055]);socket(twig,1);
      }
    }
    if(f.pattern==="emergent"&&p.baseFlare>0){
      for(let i=0;i<5;i++){
        const a=phase+i*Math.PI*2/5,w=radius*(2+p.baseFlare);
        axis(root,1,"root",[trunk[1],[w*Math.cos(a)*.65,h*.035,w*Math.sin(a)*.65],[w*Math.cos(a),0,w*Math.sin(a)]],[radius*.42,radius*.25,radius*.04],.45,a);
      }
    }
    if(f.socket!=="none"&&f.pattern!=="basal")socket(root,8);
  }
  // Conservative bounds enclose cross-sections, not future foliage.
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const a of paths)for(let i=0;i<a.points.length;i++)for(let j=0;j<3;j++){
    min[j]=Math.min(min[j],a.points[i][j]-a.radii[i]);max[j]=Math.max(max[j],a.points[i][j]+a.radii[i]);
  }
  return freeze({version:1,family,seed,heightMeters:h,diameterMeters:radius*2,paths,sockets,bounds:{min,max}});
}
export function buildTreeSkeletonLod(skeleton,lod) {
  const settings={detailed:[10,Infinity],medium:[6,2],low:[4,1],impostor:[0,0]};
  if(!Object.hasOwn(settings,lod))throw new RangeError("Unknown tree LOD");
  const [sides,maxOrder]=settings[lod];
  if(lod==="impostor")return {lod,kind:"impostor",bounds:skeleton.bounds,viewCount:8,geometry:null};
  const positions=[],normals=[],uvs=[],indices=[];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const n=Math.hypot(...a);return a.map(v=>v/n);};
  for(const a of skeleton.paths){
    if(a.order>maxOrder && a.kind!=="pad")continue;
    const start=positions.length/3,n=a.points.length;
    for(let j=0;j<n;j++){
      const p=a.points[j],before=a.points[Math.max(0,j-1)],after=a.points[Math.min(n-1,j+1)];
      const t=unit(after.map((v,k)=>v-before[k]));
      const ref=a.kind==="pad"?[-Math.sin(a.azimuth),0,Math.cos(a.azimuth)]:Math.abs(t[1])>.92?[1,0,0]:[0,1,0];
      const u=unit(cross(t,ref)),v=cross(t,u);
      for(let k=0;k<=sides;k++){
        const theta=k*2*Math.PI/sides,c=Math.cos(theta),s=Math.sin(theta);
        const normal=unit(u.map((x,i)=>x*c+v[i]*s/a.aspect));
        positions.push(...p.map((x,i)=>x+a.radii[j]*(u[i]*c+v[i]*s*a.aspect)));
        normals.push(...normal);uvs.push(k/sides,j/(n-1));
      }
    }
    for(let j=0;j<n-1;j++)for(let k=0;k<sides;k++){
      const b=start+j*(sides+1)+k,c=b+sides+1;
      indices.push(b,b+1,c,b+1,c+1,c);
    }
    for(const end of [0,n-1]){
      const center=positions.length/3,p=a.points[end],q=a.points[end===0?1:n-2];
      positions.push(...p);normals.push(...unit(p.map((x,i)=>x-q[i])));uvs.push(.5,.5);
      const ring=start+end*(sides+1);
      for(let k=0;k<sides;k++)if(end===0)indices.push(center,ring+k+1,ring+k);else indices.push(center,ring+k,ring+k+1);
    }
  }
  return {lod,kind:"mesh",bounds:skeleton.bounds,positions:new Float32Array(positions),normals:new Float32Array(normals),uvs:new Float32Array(uvs),indices:new Uint32Array(indices)};
}
