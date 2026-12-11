import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEcosystemAtlas} from '../src/world-data/ecosystems.js';
import {createGrassCatalog,grassSeason} from '../src/rendering/grass-generator.js';
import {GRASS_PILOT_ECOSYSTEM_ID,grassPilotEligible,grassCell,grassLod,grassDensityRetention,createGrassTransition,grassCandidates,buildGrassCards,createGrassRenderer} from '../src/rendering/grass-renderer.js';
import {grassGraphicsOptions,grassGraphicsPresets,getGrassGraphicsSettings,setGrassGraphicsSettings,applyGrassGraphicsPreset,resetGrassGraphicsSettings,validateGrassGraphicsSettings} from '../src/rendering/grass-graphics.js';
assert.equal(grassGraphicsOptions.length,6);
assert.deepEqual(getGrassGraphicsSettings(),grassGraphicsPresets.balanced);
assert.ok(Object.isFrozen(getGrassGraphicsSettings()));
const before=getGrassGraphicsSettings();
assert.throws(()=>setGrassGraphicsSettings({distanceMeters:101}));
assert.throws(()=>setGrassGraphicsSettings({densityPercent:'75'}));
assert.throws(()=>setGrassGraphicsSettings({thinningPercent:100}));
assert.throws(()=>setGrassGraphicsSettings({thinningPercent:3}));
assert.throws(()=>setGrassGraphicsSettings({transitionWidthMeters:10100}));
assert.throws(()=>setGrassGraphicsSettings({transitionWidthMeters:150}));
assert.equal(before.transitionWidthMeters,1000);
assert.equal(before.thinningPercent,95);
assert.equal(before.densityPercent,40);
assert.equal(before.quality,'low');
for(const option of grassGraphicsOptions)assert.equal(option.defaultValue,before[option.id]);
assert.throws(()=>setGrassGraphicsSettings({unknown:1}));
assert.throws(()=>applyGrassGraphicsPreset('toString'));
assert.throws(()=>validateGrassGraphicsSettings({quality:'high'}));
assert.equal(getGrassGraphicsSettings(),before);
assert.equal(setGrassGraphicsSettings({distanceMeters:40}),before);
for(const name of Object.keys(grassGraphicsPresets))assert.deepEqual(applyGrassGraphicsPreset(name),grassGraphicsPresets[name]);
assert.equal(resetGrassGraphicsSettings().thinningPercent,95);
const catalog=createGrassCatalog(JSON.parse(await readFile(new URL('../assets/vegetation/grass-ecoregions.json',import.meta.url))));
const p=catalog.profileFor(334);
const date=new Date('2026-07-15T00:00:00Z'),season=grassSeason(p,date),lat=45.56492,lon=-73.56165;
const R=6371000,rad=Math.PI/180;
const rectangle=(w,s,e,n)=>[[w,s],[e,s],[e,n],[w,n],[w,s]];
const meta=(id,polygons)=>({id,name:'fixture '+id,biomeId:1,biome:'forest',realm:'Nearctic',polygons});
const edge=45.6;
const atlas=createEcosystemAtlas({format:'ecoregions-polygon-v1',regions:[
  meta(334,[[rectangle(-74,45,-73,edge),rectangle(-73.8,45.2,-73.7,45.3)]]),
  meta(335,[[rectangle(-73.4,45.4,-73.3,45.5)],[rectangle(-74,edge,-73,46)]])
]});
const mask=atlas.regionMask(334,-73.45,45.35,-73.25,45.55);
for(const a of [45.35,45.4,45.45,45.5,45.55])for(const b of [-73.45,-73.4,-73.35,-73.3,-73.25])
  assert.equal(mask(a,b),atlas.lookup(a,b).region?.id===334);
const hole=atlas.regionMask(334,-73.81,45.19,-73.69,45.31);
assert.equal(hole(45.25,-73.75),false);
assert.equal(hole(45.195,-73.805),true);
assert.equal(atlas.regionMask(334,-1,-1,-.1,0),null);
assert.equal(grassPilotEligible(atlas,lat,lon),true);
assert.equal(grassPilotEligible(atlas,0,0),false);
assert.equal(grassPilotEligible(atlas,lat+.01,lon),true);
assert.equal(grassPilotEligible(atlas,45.25,-73.75),false);
assert.equal(GRASS_PILOT_ECOSYSTEM_ID,334);
const candidates=(p,season,lat,lon,settings=grassGraphicsPresets.balanced)=>grassCandidates(p,season,lat,lon,settings,atlas);
const points=candidates(p,season,lat,lon);
assert.ok(points.length>0);
assert.deepEqual(points,candidates(p,season,lat,lon));
assert.ok(points.every(c=>c.d<=42&&grassPilotEligible(atlas,c.lat,c.lon)&&[1,2].includes(c.cards)));
assert.equal(candidates(p,season,0,0).length,0);
assert.ok(points.some(c=>c.d>25));
const short=candidates(p,season,lat,lon,{...grassGraphicsPresets.balanced,distanceMeters:10});
assert.ok(short.length>0&&short.every(c=>c.d<=12));
const sparse=candidates(p,season,lat,lon,{...grassGraphicsPresets.balanced,densityPercent:25});
assert.ok(sparse.length<points.length);
assert.equal(candidates(p,season,lat,lon,{...grassGraphicsPresets.balanced,quality:'off'}).length,0);
const low=candidates(p,season,lat,lon,grassGraphicsPresets.performance);
assert.ok(low.length>0&&low.every(c=>c.cards===1));
const ultra=candidates(p,season,lat,lon,grassGraphicsPresets.ultra);
assert.ok(ultra.length>0&&ultra.some(c=>c.d>25));
const downtown={lat:45.50170,lon:-73.56730};
const northOf=(m)=>edge+m/(R*rad);
assert.equal(grassPilotEligible(atlas,northOf(-10),downtown.lon),true);
assert.equal(grassPilotEligible(atlas,northOf(10),downtown.lon),false);
assert.ok(candidates(p,season,45.4,-73.6).length>0);
const downtownPoints=candidates(p,season,downtown.lat,downtown.lon,grassGraphicsPresets.ultra);
assert.ok(downtownPoints.length>0);
assert.ok(downtownPoints.some(c=>c.d>80&&c.d<100));
assert.ok(downtownPoints.every(c=>c.d<=102&&c.lat<edge));
assert.ok(downtownPoints.length>1600);
// Uniform density and exact owner-specified LOD boundaries.
const key=c=>[c.e,c.n,c.variant,c.angle].join('/');
const keys=ps=>ps.map(key).sort();
const baseSettings={...grassGraphicsPresets.balanced,densityPercent:75,thinningPercent:0,quality:'medium'};
const from=settings=>candidates(p,season,downtown.lat,downtown.lon,settings);
const baseline=from(baseSettings),moreDetail=from({...baseSettings,detailMeters:20});
assert.deepEqual(keys(baseline),keys(moreDetail));
assert.ok(moreDetail.filter(c=>c.quality==='medium').length>baseline.filter(c=>c.quality==='medium').length);
for(const quality of ['low','medium','high']){
  assert.deepEqual(keys(from({...baseSettings,quality})),keys(baseline));
}
for(const d of [10,20,40]){
  const short=from({...baseSettings,distanceMeters:d});
  assert.deepEqual(keys(short),keys(baseline.filter(c=>c.d<=d+2)));
}
const highSettings={...baseSettings,quality:'high'};
assert.deepEqual([0,6,6.01,23,23.01,40].map(d=>grassLod(highSettings,d)),['high','high','medium','medium','low','low']);
assert.deepEqual([0,20,20.01,30,30.01,40].map(d=>grassLod({...highSettings,detailMeters:20},d)),['high','high','medium','medium','low','low']);
assert.deepEqual([0,6,6.01,40].map(d=>grassLod(baseSettings,d)),['medium','medium','low','low']);
assert.equal(grassLod({...baseSettings,quality:'low'},39),'low');
assert.equal(grassLod({...highSettings,distanceMeters:10,detailMeters:20},10),'high');
assert.ok(baseline.every(c=>c.quality===grassLod(baseSettings,c.d)&&c.cards===(c.quality==='low'?1:2)));
assert.ok(moreDetail.every(c=>c.quality===grassLod({...baseSettings,detailMeters:20},c.d)));
const highDensity=from({...baseSettings,densityPercent:100}),lowDensity=from({...baseSettings,densityPercent:25});
const highKeys=new Set(keys(highDensity));
assert.equal(p.clumpsPerSquareMeter,32);
assert.equal(p.groundCoverage,.95);
assert.equal(p.bladesPerClump,80);
assert.ok(Math.abs(highDensity.length/(Math.PI*42**2)-32*.95)<1);
assert.ok(points.every(c=>c.cards===1));
assert.ok(lowDensity.length<highDensity.length&&lowDensity.every(c=>highKeys.has(key(c))));
// Equal-area annuli, fully inside the range, have the same statistical density.
const inner=baseline.filter(c=>c.d<10).length,outer=baseline.filter(c=>c.d>=30&&c.d<Math.sqrt(1000)).length;
assert.ok(Math.abs(inner-outer)/inner<.18);
assert.ok(downtownPoints.length>baseline.length);
// Optional thinning: preserve exact near candidates and stable nested subsets.
const thinSettings={...baseSettings,thinningPercent:90};
assert.equal(grassDensityRetention(thinSettings,0),1);
assert.equal(grassDensityRetention(thinSettings,6),1);
assert.ok(Math.abs(grassDensityRetention(thinSettings,23)-.55)<1e-12);
assert.ok(Math.abs(grassDensityRetention(thinSettings,40)-.1)<1e-12);
assert.ok(Math.abs(grassDensityRetention({...thinSettings,thinningPercent:95},40)-.05)<1e-12);
assert.equal(grassDensityRetention({...thinSettings,distanceMeters:10,detailMeters:20},10),1);
const thin=from(thinSettings),maxThin=from({...thinSettings,thinningPercent:95});
assert.deepEqual(keys(thin.filter(c=>c.d<=6)),keys(baseline.filter(c=>c.d<=6)));
assert.ok(thin.length<baseline.length&&maxThin.length<thin.length);
const thinKeys=new Set(keys(thin)),baseKeys=new Set(keys(baseline));
assert.ok(thin.every(c=>baseKeys.has(key(c)))&&maxThin.every(c=>thinKeys.has(key(c))));
assert.deepEqual(keys(from({...thinSettings,quality:'high'})),keys(thin));
assert.deepEqual(keys(from({...thinSettings,thinningPercent:0})),keys(baseline));
assert.deepEqual(keys(from({...thinSettings,distanceMeters:10,detailMeters:20})),keys(from({...baseSettings,distanceMeters:10,detailMeters:20})));
const fraction=(a,b)=>thin.filter(c=>c.d>=a&&c.d<b).length/baseline.filter(c=>c.d>=a&&c.d<b).length;
assert.ok(fraction(7,12)>fraction(20,25)&&fraction(20,25)>fraction(35,40));
const edgePoints=candidates(p,season,northOf(-10),downtown.lon,grassGraphicsPresets.balanced);
assert.ok(edgePoints.length>0&&edgePoints.length<baseline.length);
assert.ok(edgePoints.every(c=>c.lat<edge));
const fromOutside=candidates(p,season,northOf(10),downtown.lon);
assert.ok(fromOutside.length>0&&fromOutside.every(c=>c.lat<edge));
assert.equal(candidates(p,season,northOf(100),downtown.lon).length,0);
const moved=candidates(p,season,downtown.lat+.00004,downtown.lon,baseSettings);
const movedKeys=new Set(keys(moved));
assert.ok(baseline.filter(c=>c.d<30).every(c=>movedKeys.has(key(c))));
const field={pack:{width:32000,height:32000},sample:(x,y)=>100+(x-16000)*.02+(y-16000)*.03,
 frame:{position:(a,b)=>({x:16000+(b-lon)*rad*R*Math.cos(lat*rad),y:16000+(a-lat)*rad*R,axes:[1,0,0,1]})}};
const terrain={field,x:16000,y:16000,ground:100,axes:[1,0,0,1]},frame={lat,lon,date};
const region={map:{sizeX:32000,sizeY:32000,pixels:new Uint8Array(256*256).fill(1)},dx:0,dy:0};
const downtownField={...field,frame:{position:(a,b)=>({x:16000+(b-downtown.lon)*rad*R*Math.cos(downtown.lat*rad),y:16000+(a-downtown.lat)*rad*R,axes:[1,0,0,1]})}};
const downtownTerrain={...terrain,field:downtownField};
const downtownFrame={...frame,lat:downtown.lat,lon:downtown.lon};
const downtownCards=buildGrassCards(p,season,downtownTerrain,region,downtownFrame,grassGraphicsPresets.ultra,atlas);
assert.equal(downtownCards.clumps,downtownPoints.length);
for(const b of Object.values(downtownCards.batches)){assert.equal(b.instances.length,b.count*6);assert.ok(b.instances.every(Number.isFinite));}
assert.equal(Object.values(downtownCards.batches).reduce((n,b)=>n+b.clumps,0),downtownCards.clumps);
const h=grassCell(field,16001,16002);
assert.ok(Math.abs(h.height-100.08)<1e-8);
assert.equal(grassCell(field,-1,0),null);
const defaultCards=buildGrassCards(p,season,terrain,region,frame,grassGraphicsPresets.balanced,atlas);
assert.equal(defaultCards.batches.medium.count,0);
assert.equal(defaultCards.batches.high.count,0);
assert.equal(defaultCards.batches.low.count,points.length);
const cards=buildGrassCards(p,season,terrain,region,frame,{...grassGraphicsPresets.balanced,quality:'medium'},atlas);
assert.equal(cards.clumps,points.length);
for(const b of Object.values(cards.batches)){assert.equal(b.instances.length,b.count*6);assert.ok(b.instances.every(Number.isFinite));}
assert.equal(buildGrassCards(p,season,terrain,{...region,map:{...region.map,pixels:new Uint8Array(256*256).fill(33)}},frame,grassGraphicsPresets.balanced,atlas).clumps,0);
const calls=[];
const extension={vertexAttribDivisorANGLE:(...a)=>calls.push(['divisor',...a]),drawArraysInstancedANGLE:(...a)=>calls.push(['instancedDraw',...a])};
const gl=new Proxy({NO_ERROR:0,getError:()=>0,isContextLost:()=>false,createBuffer:()=>({}),createTexture:()=>({}),getExtension:name=>name==='ANGLE_instanced_arrays'?extension:null},{
 get(obj,key){if(key in obj)return obj[key];if(key===key.toUpperCase())return key;return (...args)=>calls.push([key,...args]);}
});
const ctx=new Proxy({}, {get:()=>()=>{}});
const program=()=>({p:{},aBase:0,aAxis:1,aVariant:2,aCorner:3});
const renderer=createGrassRenderer(gl,program,()=>({getContext:()=>ctx}));
const snapshot={ready:true,frame,terrain,region,sky:{sun:[0,1,0],moon:{moonlight:0}},lighting:{moon:1,illumination:1}};
const n=name=>calls.filter(c=>c[0]===name).length;
renderer.prepare(snapshot);assert.equal(calls.length,0);
renderer.setData({atlas,catalog:{profileFor:()=>p}});
setGrassGraphicsSettings({quality:'medium'});
renderer.prepare(snapshot);
assert.equal(n('bufferData'),3); // shared corners, low and medium
assert.equal(n('texImage2D'),2);
renderer.prepare({...snapshot,frame:{...frame}});
assert.equal(n('bufferData'),3);
const eye={transform:[1,0,0,0,0,1,0,0,0,0,1,0,0,1.65,0,1],projection:new Float32Array(16)};
renderer.draw(snapshot,eye);renderer.draw(snapshot,eye);
assert.equal(n('instancedDraw'),4);assert.equal(n('bufferData'),3);
assert.deepEqual(calls.filter(c=>c[0]==='instancedDraw').slice(0,2).map(c=>c[4]),['low','medium'].map(q=>cards.batches[q].count));
assert.deepEqual(calls.filter(c=>c[0]==='divisor').slice(-3).map(c=>c.slice(1)),[[0,0],[1,0],[2,0]]);
renderer.prepare({...snapshot,frame:{...frame,date:new Date('2026-01-15T00:00:00Z')}});
assert.equal(n('texImage2D'),4);
renderer.prepare({...snapshot,frame:{...frame,lat:0,lon:0}});
renderer.draw(snapshot,eye);assert.equal(n('instancedDraw'),4);
setGrassGraphicsSettings({distanceMeters:20});
renderer.prepare(snapshot);assert.equal(n('bufferData'),7);
setGrassGraphicsSettings({quality:'high'});
renderer.prepare(snapshot);
assert.equal(n('texImage2D'),7);
renderer.draw(snapshot,eye);assert.equal(n('instancedDraw'),7);
setGrassGraphicsSettings({quality:'off'});
renderer.prepare(snapshot);renderer.draw(snapshot,eye);assert.equal(n('instancedDraw'),7);
resetGrassGraphicsSettings();renderer.dispose();
assert.equal(n('deleteBuffer'),4);assert.equal(n('deleteTexture'),3);assert.equal(n('deleteProgram'),1);

// Two distinct local profiles at one shared-frame boundary; each exact mask
// excludes the other, and both textures are uploaded/drawn in the same frame.
const mixedSettings={...grassGraphicsPresets.balanced,distanceMeters:10,densityPercent:25,thinningPercent:0};
const p2=catalog.profileFor(335),s2=grassSeason(p2,date);
assert.deepEqual(atlas.regionIdsInWindow(-73.58,edge-.001,-73.56,edge+.001),[334,335]);
const left=grassCandidates(p,season,edge,downtown.lon,mixedSettings,atlas);
const right=grassCandidates(p2,s2,edge,downtown.lon,mixedSettings,atlas);
assert.ok(left.length>0&&right.length>0);
assert.ok(left.every(c=>c.lat<edge)&&right.every(c=>c.lat>edge));
const mixedRenderer=createGrassRenderer(gl,program,()=>({getContext:()=>ctx}),()=>mixedSettings);
mixedRenderer.setData({atlas,catalog});
const mixedSnapshot={...snapshot,frame:{...frame,lat:edge,lon:downtown.lon},terrain:downtownTerrain};
// Center the mock terrain at the boundary so its local soil lookup is valid.
const mixedField={...field,frame:{position:(a,b)=>({x:16000+(b-downtown.lon)*rad*R*Math.cos(edge*rad),y:16000+(a-edge)*rad*R,axes:[1,0,0,1]})}};
mixedSnapshot.terrain={...terrain,field:mixedField};
const texturesBefore=n('texImage2D'),drawsBefore=n('instancedDraw');
mixedRenderer.prepare(mixedSnapshot);mixedRenderer.draw(mixedSnapshot,eye);
assert.equal(n('texImage2D')-texturesBefore,2);
assert.equal(n('instancedDraw')-drawsBefore,2);
mixedRenderer.prepare(mixedSnapshot);
assert.equal(n('texImage2D')-texturesBefore,2);
mixedRenderer.dispose();
// Arctic and date-line windows must work without the old Montréal limits.
const polarAtlas=createEcosystemAtlas({format:'ecoregions-polygon-v1',regions:[
  meta(418,[[rectangle(-40.1,81.9,-39.9,82.1)]]),
  meta(406,[[rectangle(179.9,52,180,53)],[rectangle(-180,52,-179.9,53)]])
]});
const polar=catalog.profileFor(418),aleut=catalog.profileFor(406);
const polarPoints=grassCandidates(polar,grassSeason(polar,date),82,-40,{...mixedSettings,distanceMeters:40,densityPercent:100},polarAtlas);
assert.ok(polarPoints.length>0&&polarPoints.every(c=>polarAtlas.lookup(c.lat,c.lon).region?.id===418));
const dateline=grassCandidates(aleut,grassSeason(aleut,date),52.5,179.99999,mixedSettings,polarAtlas);
assert.ok(dateline.some(c=>c.lon>179)&&dateline.some(c=>c.lon< -179));
assert.ok(dateline.every(c=>polarAtlas.lookup(c.lat,c.lon).region?.id===406));

// Live ecotone path: approximate 1km blend, exact habitat, exclusive slots.
const blend=createGrassTransition(atlas,catalog);
const w=m=>blend.weightsAt(northOf(m),downtown.lon).get(335)??0;
assert.equal(w(-700),0);assert.equal(w(700),1);
assert.ok(w(-250)>.1&&w(-250)<.4);
assert.ok(w(0)>.35&&w(0)<.65);
assert.ok(w(250)>.6&&w(250)<.9);
assert.ok(w(-250)<w(0)&&w(0)<w(250));
for(const m of [-700,-250,0,250,700]){
  const weights=blend.weightsAt(northOf(m),downtown.lon);
  assert.ok(Math.abs([...weights.values()].reduce((a,b)=>a+b,0)-1)<1e-10);
}
const blendPoints=(profile,when,m,settings=mixedSettings)=>grassCandidates(profile,when,northOf(m),downtown.lon,settings,atlas,catalog);
const ba=blendPoints(p,season,0),bb=blendPoints(p2,s2,0);
assert.ok(ba.some(c=>c.lat>edge)&&bb.some(c=>c.lat<edge));
const positions=ps=>new Set(ps.map(c=>c.e+'/'+c.n));
const ak=positions(ba);
assert.ok(bb.every(c=>!ak.has(c.e+'/'+c.n)));
assert.deepEqual(keys(ba),keys(blendPoints(p,season,0)));
assert.deepEqual(keys(bb),keys(blendPoints(p2,s2,0,{...mixedSettings,quality:'high'})));
const movedBlend=positions(blendPoints(p,season,2));
assert.ok(ba.filter(c=>c.d<7).every(c=>movedBlend.has(c.e+'/'+c.n)));
assert.deepEqual(keys(blendPoints(p,season,-700)),keys(candidates(p,season,northOf(-700),downtown.lon,mixedSettings)));
assert.equal(blendPoints(p2,s2,-700).length,0);
const wide={...mixedSettings,transitionWidthMeters:10000};
const disabled={...mixedSettings,transitionWidthMeters:0};
assert.ok(blendPoints(p2,s2,-2000,wide).length>0);
assert.equal(blendPoints(p2,s2,-5500,wide).length,0);
assert.deepEqual(keys(blendPoints(p,season,0,disabled)),keys(candidates(p,season,northOf(0),downtown.lon,disabled)));
assert.ok(blendPoints(p2,s2,0,disabled).every(c=>c.lat>edge));
const neighborOnly=blendPoints(p2,s2,-200);
assert.ok(neighborOnly.length>0&&neighborOnly.every(c=>c.lat<edge));
const unknownAtlas=createEcosystemAtlas({format:'ecoregions-polygon-v1',regions:[
  meta(334,[[rectangle(-74,45,-73,edge)]]),meta(999,[[rectangle(-74,edge,-73,46)]])
]});
assert.ok(grassCandidates(p,season,edge,downtown.lon,mixedSettings,unknownAtlas,catalog).every(c=>c.lat<edge));
const nearDistances=atlas.regionDistances(northOf(-250),downtown.lon);
assert.equal(nearDistances[0].id,334);assert.equal(nearDistances[0].distanceMeters,0);
assert.ok(Math.abs(nearDistances.find(r=>r.id===335).distanceMeters-250)<.1);
assert.equal(atlas.regionDistances(northOf(-700),downtown.lon).some(r=>r.id===335),false);
const dateLineBlend=createGrassTransition(polarAtlas,catalog);
assert.equal(dateLineBlend.weightsAt(52.5,179.99999).get(406),1);
assert.equal(dateLineBlend.weightsAt(52.5,-179.99999).get(406),1);

// South American IDs use the same ecotone/lattice path, without a regional whitelist.
const southLat=-35,southLon=-61,southDate=new Date('2026-01-15T00:00:00Z');
const southAtlas=createEcosystemAtlas({format:'ecoregions-polygon-v1',regions:[
  meta(575,[[rectangle(-62,-36,-60,southLat)]]),
  meta(576,[[rectangle(-62,southLat,-60,-34)]])
]});
const southMix=createGrassTransition(southAtlas,catalog);
const southernNorth=m=>southLat+m/(R*rad);
assert.equal(southMix.weightsAt(southernNorth(-800),southLon).get(575),1);
assert.equal(southMix.weightsAt(southernNorth(800),southLon).get(576),1);
const southWeights=southMix.weightsAt(southLat,southLon);
assert.ok(southWeights.get(575)>.3&&southWeights.get(576)>.3);
assert.ok(Math.abs([...southWeights.values()].reduce((a,b)=>a+b,0)-1)<1e-10);
const southSettings={...mixedSettings,densityPercent:100};
const southCandidates=(id,m=0)=>grassCandidates(catalog.profileFor(id),grassSeason(catalog.profileFor(id),southDate),southernNorth(m),southLon,southSettings,southAtlas,catalog);
const espinal=southCandidates(575),pampas=southCandidates(576);
assert.ok(espinal.some(c=>c.lat>southLat)&&pampas.some(c=>c.lat<southLat));
const espinalSlots=positions(espinal);
assert.ok(pampas.every(c=>!espinalSlots.has(c.e+'/'+c.n)));
assert.equal(southCandidates(575,800).length,0);
assert.equal(southCandidates(576,-800).length,0);
assert.ok(southCandidates(576,800).length>southCandidates(575,-800).length);
const rockyAtlas=createEcosystemAtlas({format:'ecoregions-polygon-v1',regions:[meta(609,[[rectangle(-30,0,-29,1)]])]});
const rocky=catalog.profileFor(609);
assert.equal(grassCandidates(rocky,grassSeason(rocky,southDate),.5,-29.5,southSettings,rockyAtlas,catalog).length,0);

// Rock and Ice is an explicit zero-density identity, not an absent profile.
const barrenEdge=45.6,barrenLon=-73.5;
const barrenAtlas=createEcosystemAtlas({format:'ecoregions-polygon-v1',regions:[
  meta(334,[[rectangle(-74,45,-73,barrenEdge)]]),
  meta(0,[[rectangle(-74,barrenEdge,-73,46)]])
]});
const barrenNorth=m=>barrenEdge+m/(R*rad);
const barrenMix=createGrassTransition(barrenAtlas,catalog);
const emptyProfile=catalog.profileFor(0),emptySeason=grassSeason(emptyProfile,date);
assert.equal(barrenMix.weightsAt(barrenNorth(800),barrenLon).get(0),1);
assert.equal(barrenMix.weightsAt(barrenNorth(-800),barrenLon).get(334),1);
const barrenWeights=barrenMix.weightsAt(barrenEdge,barrenLon);
assert.ok(barrenWeights.get(0)>.3&&barrenWeights.get(334)>.3);
assert.ok(Math.abs([...barrenWeights.values()].reduce((a,b)=>a+b,0)-1)<1e-10);
assert.equal(grassCandidates(emptyProfile,emptySeason,barrenEdge,barrenLon,mixedSettings,barrenAtlas,catalog).length,0);
assert.equal(grassCandidates(p,season,barrenNorth(800),barrenLon,mixedSettings,barrenAtlas,catalog).length,0);
assert.ok(grassCandidates(p,season,barrenEdge,barrenLon,mixedSettings,barrenAtlas,catalog).some(c=>c.lat>barrenEdge));
assert.equal(grassCandidates(p,season,barrenNorth(100),barrenLon,{...mixedSettings,transitionWidthMeters:0},barrenAtlas,catalog).length,0);

// East African IDs discover the same ecotone and two seasonal regrowth peaks.
const africaLat=-2,africaLon=35;
const africaAtlas=createEcosystemAtlas({format:'ecoregions-polygon-v1',regions:[
  meta(54,[[rectangle(34,-3,36,africaLat)]]),
  meta(50,[[rectangle(34,africaLat,36,-1)]])
]});
const africaMix=createGrassTransition(africaAtlas,catalog);
const africaNorth=m=>africaLat+m/(R*rad);
assert.equal(africaMix.weightsAt(africaNorth(-800),africaLon).get(54),1);
assert.equal(africaMix.weightsAt(africaNorth(800),africaLon).get(50),1);
const africaWeights=africaMix.weightsAt(africaLat,africaLon);
assert.ok(africaWeights.get(54)>.3&&africaWeights.get(50)>.3);
const africaCandidates=(id,m,date)=>grassCandidates(catalog.profileFor(id),grassSeason(catalog.profileFor(id),date),africaNorth(m),africaLon,southSettings,africaAtlas,catalog);
const may=new Date('2026-05-15T00:00:00Z'),dec=new Date('2026-12-01T00:00:00Z');
const a54=africaCandidates(54,0,may),a50=africaCandidates(50,0,may);
assert.ok(a54.some(c=>c.lat>africaLat)&&a50.some(c=>c.lat<africaLat));
const a54slots=positions(a54);
assert.ok(a50.every(c=>!a54slots.has(c.e+'/'+c.n)));
assert.deepEqual(keys(africaCandidates(54,-800,may)),keys(africaCandidates(54,-800,dec)));
console.log('Grass renderer checks passed: '+cards.clumps+' clumps.');
