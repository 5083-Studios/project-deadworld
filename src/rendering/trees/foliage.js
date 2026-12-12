// Surface pilot: original reusable shoot/frond geometry, local metres, +Z forward.
// No material, calendar, DOM, GL or game-state dependencies.
const specs={
  "simple-broadleaf": ["blade",.22,.13,.75,10,8,.15],
  "lobed-broadleaf": ["lobed",.24,.20,.75,10,7,.12],
  "narrow-lanceolate": ["blade",.27,.045,.9,14,10,.25],
  "leathery-broadleaf": ["blade",.30,.17,.8,8,7,.08],
  "pinnate-compound": ["pinnate",.45,.23,.9,4,5,.18],
  "bipinnate-compound": ["bipinnate",.45,.30,.85,4,4,.12],
  "palmate-compound": ["palmate",.32,.35,.8,5,6,.16],
  "needle-clusters": ["bundle",.15,.008,.75,10,5,.12],
  "needle-sprays": ["needle",.07,.006,.70,8,16,.06],
  "scale-sprays": ["scale",.045,.019,.65,8,16,.05],
  "pinnate-fronds": ["frond",2.8,.75,1,12,20,.4],
  "fan-fronds": ["fan",1.8,1.5,1,10,12,.25],
  "fern-fronds": ["fern",1.9,.65,1,12,14,.45],
  "succulent-rosettes": ["rosette",.95,.13,1,18,1,.15]
};
const freeze=o=>Object.freeze(o);
export const foliageFamilies=freeze(Object.fromEntries(Object.entries(specs).map(([k,[shape,length,width,cluster,density,leaflets,curvature]])=>[k,freeze({shape,lengthMeters:length,widthMeters:width,clusterMeters:cluster,density,leafletCount:leaflets,curvature})])));
const terminal=new Set(["pinnate-fronds","fan-fronds","fern-fronds","succulent-rosettes"]);
const conifer=new Set(["needle-clusters","needle-sprays","scale-sprays"]);
export function compatibleFoliage(skeletonFamily, socketKind, family){
  if(family==="none")return true;
  if(!Object.hasOwn(specs,family))return false;
  if(socketKind==="frond")return terminal.has(family);
  if(socketKind!=="leaf"&&socketKind!=="needle-or-leaf")return false;
  if(family==="succulent-rosettes")return ["multi-stem","tortuous","decurrent"].includes(skeletonFamily);
  if(terminal.has(family))return false;
  if(conifer.has(family))return socketKind==="needle-or-leaf"||["columnar","umbrella","multi-stem","tortuous","pendulous"].includes(skeletonFamily);
  return true;
}
export function foliageDefaults(family){
  const f=foliageFamilies[family];
  if(!Object.hasOwn(specs,family))throw RangeError("Unknown foliage family");
  const {shape,...p}=f;
  return freeze({...p,coverage:1,growth:1,droop:terminal.has(family)?20:10,orientation:terminal.has(family)?25:12,distribution:.8,sizeVariation:.25,angularVariation:.35});
}
const limits={lengthMeters:[.01,8],widthMeters:[.002,5],clusterMeters:[.02,5],density:[0,32],leafletCount:[1,32],curvature:[0,1],coverage:[0,1],growth:[0,1],droop:[0,90],orientation:[-90,90],distribution:[0,1],sizeVariation:[0,.75],angularVariation:[0,1]};
function parameters(family,options){
  const p={...foliageDefaults(family)};
  for(const [k,v] of Object.entries(options)){
    if(!Object.hasOwn(limits,k)||!Number.isFinite(v)||v<limits[k][0]||v>limits[k][1]||(["density","leafletCount"].includes(k)&&!Number.isInteger(v)))throw RangeError("Invalid foliage option: "+k);
    p[k]=v;
  }
  return p;
}
const add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,s)=>a.map(v=>v*s);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>mul(a,1/Math.hypot(...a));
const rad=Math.PI/180;
function basis(d){
  const z=unit(d),x=unit(cross(Math.abs(z[1])>.95?[0,0,1]:[0,1,0],z)),y=cross(z,x);
  return [x,y,z];
}
function mix(seed,id,channel){
  let n=(seed^Math.imul(id+1,0x9e3779b1)^Math.imul(channel+1,0x85ebca6b))>>>0;
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function geometry(family,p,lod){
  const shape=specs[family][0], detail=lod==="detailed", medium=lod==="medium";
  const positions=[],normals=[],uvs=[],indices=[];
  // A folded, tapered blade with a raised centre vein, rooted at origin.
  function blade(origin,d,L,W,curve=p.curvature,profile="blade"){
    const [x,y,z]=basis(d),steps=detail?(profile==="lobed"?8:profile==="needle"||profile==="scale"||L<.06?3:4):medium?2:2;
    const base=positions.length/3;
    for(let j=0;j<=steps;j++){
      const t=j/steps;
      let w=Math.sin(Math.PI*t)**(profile==="scale"?.45:profile==="needle"?.18:profile==="leathery"?.48:.8);
      if(profile==="lobed")w*=j%2===0?.52:1;
      for(const side of [-1,0,1]){
        const h=-curve*L*t*t+(side===0?W*.12*w:0);
        const v=add(origin,add(mul(z,L*t),add(mul(x,side*W*.5*w),mul(y,h))));
        positions.push(...v);normals.push(...unit(add(y,mul(x,side*.18))));uvs.push((side+1)/2,t);
      }
    }
    for(let j=0;j<steps;j++)for(let k=0;k<2;k++){
      const a=base+j*3+k,b=a+3;if(j>0)indices.push(a,b,a+1);if(j<steps-1)indices.push(a+1,b,b+1);
    }
  }
  const L=p.lengthMeters,W=p.widthMeters,C=p.clusterMeters;
  const reduced=n=>Math.max(1,Math.ceil(n*(detail?1:medium?.58:.30)));
  const direction=(a,rise=.2)=>[Math.sin(a),rise,Math.cos(a)];
  // A very narrow green rachis, included in the foliage mesh, not the woody skeleton.
  function rachis(o,d,l,w){blade(o,d,l,Math.max(.001,w),0,"needle");}
  function compound(o,d,l,w,mode){
    const [x,y,z]=basis(d),n=reduced(p.leafletCount);
    rachis(o,z,l,w*.035);
    if(mode==="palmate"){
      const count=Math.max(3,n);
      for(let i=0;i<count;i++){
        const a=-1.18+2.36*i/(count-1);
        blade(add(o,mul(z,l*.18)),add(mul(z,Math.cos(a)),mul(x,Math.sin(a))),l*.8,w/count*1.6,p.curvature);
      }
      return;
    }
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,root=add(o,mul(z,l*t*.9)),len=w*.55*Math.sin(Math.PI*(.12+.82*t));
      for(const s of [-1,1]){
        const a=unit(add(mul(x,s),mul(z,.6)));
        if(mode==="bipinnate"||mode==="fern"){
          rachis(root,a,len,w*.014);
          const m=reduced(Math.max(2,Math.min(4,Math.ceil(p.leafletCount/3))));
          for(let j=0;j<m;j++)for(const side of [-1,1]){
            const v=add(root,mul(a,len*(j+.5)/m));
            const lateral=unit(cross(y,a));
            blade(v,add(mul(a,.6),mul(lateral,side)),len*.42,w*.10,p.curvature*.6);
          }
        }else blade(root,a,len,w/Math.max(3,n)*1.4,p.curvature);
      }
    }
    blade(add(o,mul(z,l*.88)),z,l*.14,w*.12,p.curvature);
  }
  if(shape==="frond"||shape==="fern"){
    // Long curved rachis and tapered paired pinnae along the arc.
    const n=reduced(p.leafletCount);
    const root=t=>[0,-p.curvature*L*t*t,L*t];
    for(let i=0;i<n;i++){
      const a=root(i/n),b=root((i+1)/n),d=b.map((v,j)=>v-a[j]);
      rachis(a,d,Math.hypot(...d),W*.035);
      const t=(i+.5)/n,o=root(t),len=W*.55*Math.sin(Math.PI*(.13+.85*t));
      for(const s of [-1,1]){
        const dir=[s,-.15-p.curvature*t,.5];
        if(shape==="fern")compound(o,dir,len,W*.22,"pinnate");
        else blade(o,dir,len,W/Math.max(4,n)*1.25,p.curvature*.7);
      }
    }
    blade(root(.92),[0,-p.curvature,1],L*.09,W*.08,p.curvature);
  }else if(shape==="fan"){
    const n=Math.max(3,reduced(p.leafletCount));
    rachis([0,0,0],[0,0,1],L*.35,W*.025);
    for(let i=0;i<n;i++){
      const a=-1.45+2.9*i/(n-1),d=direction(a,0);
      blade([0,0,L*.35],d,L*.65*(.75+.25*Math.cos(a)),W/n*2.2,p.curvature);
    }
  }else if(shape==="rosette"){
    blade([0,0,0],[0,.5,1],L,W,p.curvature,"needle");
  }else{
    rachis([0,0,0],[0,0,1],C,Math.min(W*.12,.018));
    const n=reduced(shape==="bundle"?6:shape==="needle"||shape==="scale"?p.leafletCount:["pinnate","bipinnate","palmate"].includes(shape)?4:8);
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,o=[0,0,C*t],a=i*2.399963;
      if(shape==="bundle"){
        const count=Math.min(12,p.leafletCount);
        for(let j=0;j<reduced(count);j++)blade(o,direction(a+(j-(count-1)/2)*.22,.35),L,W,p.curvature,"needle");
      }else if(shape==="needle"||shape==="scale"){
        for(const s of [-1,1])blade(o,[s,shape==="scale"?0:.25,shape==="scale"?1:.25],L,W,p.curvature,shape);
      }else if(["pinnate","bipinnate","palmate"].includes(shape)){
        compound(o,direction(a,.3),L,W,shape);
      }else blade(o,direction(a,.3),L,W,p.curvature,family==="leathery-broadleaf"?"leathery":shape);
    }
  }
  return {positions:new Float32Array(positions),normals:new Float32Array(normals),uvs:new Float32Array(uvs),indices:new Uint32Array(indices)};
}
// One reusable mesh per geometry parameter combination and LOD; transforms are
// column-major mat4, uniform scale, rooted on exact canonical socket coordinates.
export function generateTreeFoliage(skeleton,family,options={}){
  if(!skeleton||!Array.isArray(skeleton.sockets)||!skeleton.bounds)throw TypeError("Canonical skeleton required");
  if(family==="none"){
    if(Object.keys(options).length)throw RangeError("No options for foliage-free tree");
    return freeze({family,seed:skeleton.seed,parameters:freeze({}),instances:freeze([]),bounds:skeleton.bounds});
  }
  const p=parameters(family,options);
  if(!skeleton.sockets.length||!skeleton.sockets.every(s=>compatibleFoliage(skeleton.family,s.kind,family)))throw RangeError("Incompatible foliage and skeleton sockets");
  const instances=[],min=skeleton.bounds.min.slice(),max=skeleton.bounds.max.slice();
  // Conservative geometry radius across all geometric LODs, independent of
  // coverage/growth, and of which instances a distance tier retains.
  let radius=0;
  for(const lod of ["detailed","medium","low"]){
    const g=geometry(family,p,lod);
    for(let i=0;i<g.positions.length;i+=3)radius=Math.max(radius,Math.hypot(g.positions[i],g.positions[i+1],g.positions[i+2]));
  }
  radius*=1+p.sizeVariation;
  for(const socket of skeleton.sockets){
    for(let k=0;k<3;k++){min[k]=Math.min(min[k],socket.position[k]-radius);max[k]=Math.max(max[k],socket.position[k]+radius);}
    if(mix(skeleton.seed,socket.id,0)>=p.coverage||p.growth===0)continue;
    const [x,y,z]=basis(socket.direction);
    for(let slot=0;slot<p.density;slot++){
      const id=socket.id*32+slot,az=slot*2.399963+(mix(skeleton.seed,id,1)-.5)*p.angularVariation*Math.PI;
      const incline=(p.orientation-p.droop+(mix(skeleton.seed,id,2)-.5)*p.angularVariation*60)*rad;
      const outward=[Math.cos(az)*Math.cos(incline),Math.sin(incline),Math.sin(az)*Math.cos(incline)];
      // Palm axes fan out horizontally even when the terminal socket is vertical.
      const radial=add(mul(x,Math.cos(az)),mul(y,Math.sin(az)));
      const d=terminal.has(family)?add(mul(radial,Math.cos(incline)),mul(z,Math.sin(incline))):
        add(mul(z,1-p.distribution),mul(outward,p.distribution));
      const [a,b,c]=basis(Math.hypot(...d)<1e-8?z:d);
      const size=p.growth*(1+(mix(skeleton.seed,id,3)*2-1)*p.sizeVariation);
      const matrix=[...mul(a,size),0,...mul(b,size),0,...mul(c,size),0,...socket.position,1];
      instances.push(freeze({id,socketId:socket.id,slot,matrix:freeze(matrix)}));
    }
  }
  return freeze({family,seed:skeleton.seed,parameters:freeze(p),instances:freeze(instances),bounds:freeze({min:freeze(min),max:freeze(max)})});
}
export const MAX_FOLIAGE_TRIANGLES_PER_SPECIMEN=1000000;
export function buildTreeFoliageLod(foliage,lod){
  if(!["detailed","medium","low","impostor"].includes(lod))throw RangeError("Unknown foliage LOD");
  if(lod==="impostor")return {lod,kind:"impostor",bounds:foliage.bounds,viewCount:8,geometry:null};
  if(foliage.family==="none")return {lod,kind:"mesh",bounds:foliage.bounds,geometry:null,instanceIds:[],matrices:new Float32Array(0),instanceCount:0};
  const geometryData=geometry(foliage.family,foliage.parameters,lod);
  const p=foliage.parameters;
  const geometryKey=JSON.stringify([1,foliage.family,lod,p.lengthMeters,p.widthMeters,p.clusterMeters,p.leafletCount,p.curvature]);
  const step=lod==="detailed"?1:lod==="medium"?2:4;
  const items=foliage.instances.filter(x=>x.slot%step===0);
  if(geometryData.indices.length/3*items.length>MAX_FOLIAGE_TRIANGLES_PER_SPECIMEN)throw RangeError("Foliage triangle safety limit exceeded; reduce density or leaflet count");
  const matrices=new Float32Array(items.length*16);
  items.forEach((x,i)=>matrices.set(x.matrix,i*16));
  return {lod,kind:"mesh",bounds:foliage.bounds,geometry:geometryData,geometryKey,instanceIds:items.map(x=>x.id),matrices,instanceCount:items.length};
}
