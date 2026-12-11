// Surface-owned immutable terrestrial ecoregion lookup. Coordinates are degrees.
const STEP = 5, COLS = 72, ROWS = 36;
const MAX_VERTICES = 4_000_000, MAX_POLYGONS = 100_000, MAX_REFERENCES = 1_000_000;
const col = x => Math.min(COLS - 1, Math.floor((x + 180) / STEP));
const row = y => Math.min(ROWS - 1, Math.floor((y + 90) / STEP));

function ringHit(ring, x, y, edges) {
  let inside = false;
  for (let k=0;k<(edges?edges.length:ring.length-1);k++) {
    const i=edges?edges[k]:k+1;
    const [ax, ay] = ring[i - 1], [bx, by] = ring[i];
    const dx = bx - ax, dy = by - ay;
    if (x >= Math.min(ax,bx) && x <= Math.max(ax,bx) &&
        y >= Math.min(ay,by) && y <= Math.max(ay,by) &&
        Math.abs(dx*(y-ay)-dy*(x-ax)) <= 1e-12 * Math.max(1,Math.abs(dx),Math.abs(dy))) return 2;
    if ((ay > y) !== (by > y) && x < ax + (y-ay)*dx/dy) inside = !inside;
  }
  return inside ? 1 : 0;
}

function polygonHit(rings, x, y, edges) {
  const outer = ringHit(rings[0], x, y, edges?.[0]);
  if (outer !== 1) return outer;
  for (let i=1;i<rings.length;i++) {
    const hit = ringHit(rings[i],x,y,edges?.[i]);
    if (hit === 2) return 2;
    if (hit === 1) return 0;
  }
  return 1;
}

// Caller provides decoded, verified package bytes as data; no network or startup work.
// Returns all matching identities at shared edges/overlaps; null primary on ambiguity.
// No match is not proof of water. Exact poles intentionally unresolved.
export function createEcosystemAtlas(data) {
  if (data?.format !== 'ecoregions-polygon-v1' || !Array.isArray(data.regions) ||
      !data.regions.length || data.regions.length > 2048) throw new Error('Invalid ecosystem atlas');
  const regions = new Map(), bins = Array.from({length:COLS*ROWS},()=>[]);
  let vertices=0, polygons=0, references=0;
  for (const region of data.regions) {
    const {id, name, biomeId, biome, realm, polygons: parts} = region;
    if (!Number.isSafeInteger(id) || id < 0 || regions.has(id) ||
        !Number.isSafeInteger(biomeId) || biomeId < 0 || biomeId > 255 ||
        ![name,biome,realm].every(v=>typeof v==='string' && v.length>0 && v.length<=512) ||
        !Array.isArray(parts) || !parts.length) throw new Error('Invalid ecosystem region');
    const meta = Object.freeze({id,name,biomeId,biome,realm});
    regions.set(id,meta);
    for (const part of parts) {
      if (++polygons>MAX_POLYGONS || !Array.isArray(part) || !part.length) throw new Error('Invalid polygon count');
      let west=180,east=-180,south=90,north=-90;
      const rings=part.map(ring=>{
        if (!Array.isArray(ring) || ring.length<4 || (vertices+=ring.length)>MAX_VERTICES) throw new Error('Invalid ring size');
        const copy=ring.map((p,i)=>{
          if (!Array.isArray(p) || p.length!==2 || !p.every(Number.isFinite) ||
              p[0]<-180 || p[0]>180 || p[1]<-90 || p[1]>90) throw new Error('Invalid coordinate');
          if (i && Math.abs(p[0]-ring[i-1][0])>180 &&
              !(p[1]===ring[i-1][1] && Math.abs(p[1])===90)) throw new Error('Uncut antimeridian edge');
          west=Math.min(west,p[0]); east=Math.max(east,p[0]);
          south=Math.min(south,p[1]); north=Math.max(north,p[1]);
          return [p[0],p[1]];
        });
        if (copy[0][0]!==copy.at(-1)[0] || copy[0][1]!==copy.at(-1)[1]) throw new Error('Open ring');
        return copy;
      });
      const p={meta,rings,west,east,south,north};
      for(let y=row(south);y<=row(north);y++) for(let x=col(west);x<=col(east);x++){
        if (++references>MAX_REFERENCES) throw new Error('Ecosystem index limit');
        bins[y*COLS+x].push(p);
      }
    }
  }
  function lookup(latitudeDegrees,longitudeDegrees) {
    if (!Number.isFinite(latitudeDegrees)||!Number.isFinite(longitudeDegrees)||Math.abs(latitudeDegrees)>90) throw new RangeError('Invalid geographic coordinate');
    const y=latitudeDegrees;
    if (Math.abs(y)===90) return Object.freeze({status:'unresolved-pole',region:null,matches:Object.freeze([])});
    const x=((longitudeDegrees%360+540)%360)-180;
    const found=new Map();
    for(const lon of x===-180?[-180,180]:[x]){
      for(const p of bins[row(y)*COLS+col(lon)]){
        if(lon<p.west||lon>p.east||y<p.south||y>p.north) continue;
        const hit=polygonHit(p.rings,lon,y);
        if(hit) found.set(p.meta.id,{meta:p.meta,hit:Math.max(hit,found.get(p.meta.id)?.hit??0)});
      }
    }
    const matches=Object.freeze([...found.values()].map(p=>p.meta).sort((a,b)=>a.id-b.id));
    return Object.freeze({status:matches.length===0?'unmapped':matches.length>1?'ambiguous':'mapped',
      region:matches.length===1?matches[0]:null,matches});
  }
  // Only call for locations independently confirmed to be land. A small
  // bounded angular search repairs simplification gaps; never classify water.
  function lookupLand(latitudeDegrees, longitudeDegrees) {
    const exact = lookup(latitudeDegrees, longitudeDegrees);
    if (exact.status === 'mapped' || exact.status === 'unresolved-pole') return exact;
    const prefer = (a,b) => (a.id===0)-(b.id===0) || a.id-b.id;
    if (exact.matches.length) {
      return Object.freeze({status:'resolved-overlap',
        region:[...exact.matches].sort(prefer)[0],matches:exact.matches});
    }
    const y=latitudeDegrees, x=((longitudeDegrees%360+540)%360)-180;
    const radius=.02, limit=radius*radius;
    let best=null, bestDistance=limit;
    // Include adjacent bins and wrap the antimeridian; only scan nearby parts.
    for (const lon of [x-360,x,x+360]) {
      if (lon+radius < -180 || lon-radius > 180) continue;
      const candidates=new Set();
      for(let by=row(Math.max(-90,y-radius));by<=row(Math.min(90,y+radius));by++) {
        for(let bx=col(Math.max(-180,lon-radius));bx<=col(Math.min(180,lon+radius));bx++) {
          for(const p of bins[by*COLS+bx]) candidates.add(p);
        }
      }
      for(const p of candidates) {
        if(lon+radius<p.west || lon-radius>p.east ||
           y+radius<p.south || y-radius>p.north) continue;
        for(const ring of p.rings) for(let i=1;i<ring.length;i++) {
          const [ax,ay]=ring[i-1], [bx,by]=ring[i];
          const dx=bx-ax, dy=by-ay, length=dx*dx+dy*dy;
          const t=length?Math.max(0,Math.min(1,((lon-ax)*dx+(y-ay)*dy)/length)):0;
          const distance=(lon-ax-t*dx)**2+(y-ay-t*dy)**2;
          if(distance<bestDistance ||
             (distance===bestDistance && (!best || prefer(p.meta,best)<0))) {
            best=p.meta; bestDistance=distance;
          }
        }
      }
    }
    return best ? Object.freeze({status:'inferred',region:best,matches:exact.matches}) : exact;
  }
  // Metric distances to nearby footprints, for coarse visual samples only.
  // The exact lookup and land classification are unchanged.
  function regionDistances(latitudeDegrees,longitudeDegrees,radiusMeters=500){
    if(!Number.isFinite(latitudeDegrees)||!Number.isFinite(longitudeDegrees)||
       Math.abs(latitudeDegrees)>=89.5||!Number.isFinite(radiusMeters)||radiusMeters<=0||radiusMeters>5000)
      throw new RangeError('Invalid ecosystem distance sample');
    const y=latitudeDegrees,x=((longitudeDegrees%360+540)%360)-180;
    const sy=6371000*Math.PI/180,sx=sy*Math.cos(y*Math.PI/180);
    const dy=radiusMeters/sy,dx=radiusMeters/sx,limit=radiusMeters**2;
    const best=new Map(lookup(y,x).matches.map(m=>[m.id,0]));
    for(const lon of [x-360,x,x+360]){
      const west=Math.max(-180,lon-dx),east=Math.min(180,lon+dx);
      if(west>east)continue;
      const south=y-dy,north=y+dy,candidates=new Set();
      for(let by=row(south);by<=row(north);by++)for(let bx=col(west);bx<=col(east);bx++)
        for(const p of bins[by*COLS+bx])candidates.add(p);
      for(const p of candidates){
        const id=p.meta.id;
        if(best.get(id)===0||p.east<west||p.west>east||p.north<south||p.south>north)continue;
        let d2=best.get(id)??limit;
        for(const ring of p.rings)for(let i=1;i<ring.length;i++){
          const [a,b]=ring[i-1],[c,d]=ring[i];
          if(Math.max(a,c)<west||Math.min(a,c)>east||Math.max(b,d)<south||Math.min(b,d)>north)continue;
          const ax=(a-lon)*sx,ay=(b-y)*sy,ex=(c-a)*sx,ey=(d-b)*sy;
          const l=ex*ex+ey*ey,t=l?Math.max(0,Math.min(1,-(ax*ex+ay*ey)/l)):0;
          d2=Math.min(d2,(ax+t*ex)**2+(ay+t*ey)**2);
        }
        if(d2<limit)best.set(id,d2);
      }
    }
    return [...best].map(([id,d2])=>({id,distanceMeters:Math.sqrt(d2)}))
      .sort((a,b)=>a.distanceMeters-b.distanceMeters||a.id-b.id);
  }
  // Bounding-box candidates for a local render window; exact regionMask still
  // decides membership. No new global scan or inferred land.
  function regionIdsInWindow(west,south,east,north){
    if (![west,south,east,north].every(Number.isFinite) ||
        west< -180 || east>180 || south<=-90 || north>=90 ||
        west>=east || south>=north || east-west>1 || north-south>1)
      throw new RangeError('Invalid local ecosystem window');
    const ids=new Set();
    for(let y=row(south);y<=row(north);y++) for(let x=col(west);x<=col(east);x++)
      for(const p of bins[y*COLS+x])
        if(p.east>=west&&p.west<=east&&p.north>=south&&p.south<=north)ids.add(p.meta.id);
    return [...ids].sort((a,b)=>a-b);
  }
  // Exact, bounded non-wrapping window for dense procedural placement.
  // Null means no target coverage; no inferred land or resolved overlaps.
  // Filter ray-crossing edges once, not once per candidate.
  function regionMask(id, west, south, east, north) {
    if (![west,south,east,north].every(Number.isFinite) ||
        west< -180 || east>180 || south<=-90 || north>=90 ||
        west>=east || south>=north || east-west>1 || north-south>1)
      throw new RangeError('Invalid local ecosystem mask window');
    const candidates=new Set();
    for(let y=row(south);y<=row(north);y++) for(let x=col(west);x<=col(east);x++)
      for(const p of bins[y*COLS+x])
        if(p.east>=west && p.west<=east && p.north>=south && p.south<=north) candidates.add(p);
    if(![...candidates].some(p=>p.meta.id===id)) return null;
    let boundary=false;
    const parts=[];
    for(const p of candidates){
      const edges=p.rings.map(ring=>{
        const indices=[];
        for(let i=1;i<ring.length;i++){
          const [ax,ay]=ring[i-1],[bx,by]=ring[i];
          if(Math.max(ax,bx)<west || Math.max(ay,by)<south || Math.min(ay,by)>north)continue;
          indices.push(i);
          if(Math.min(ax,bx)<=east)boundary=true;
        }
        return indices;
      });
      parts.push({p,edges});
    }
    const inWindow=(lat,lon)=>lat>=south&&lat<=north&&lon>=west&&lon<=east;
    if(!boundary)return lookup((south+north)/2,(west+east)/2).region?.id===id?inWindow:null;
    return (lat,lon)=>{
      if(!inWindow(lat,lon))return false;
      let found=false;
      for(const {p,edges} of parts){
        if(lon<p.west||lon>p.east||lat<p.south||lat>p.north)continue;
        if(!polygonHit(p.rings,lon,lat,edges))continue;
        if(p.meta.id!==id)return false;
        found=true;
      }
      return found;
    };
  }
  return Object.freeze({lookup,lookupLand,regionMask,regionIdsInWindow,regionDistances,regionById:id=>regions.get(id)??null,regionCount:regions.size});
}
