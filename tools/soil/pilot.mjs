// Offline developer pilot; no runtime network, no authoritative real city results until source extracts are installed.
// Run: node tools/soil/pilot.mjs --self-test
// Run: node tools/soil/pilot.mjs SOIL.geojson WRB_FIELD [SHORE.geojson]
// Inputs: RFC 7946 WGS84 2D Polygon/MultiPolygon regional extracts; source field is explicit.
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';

const cities = [
  [
    "Montréal",
    45.5017,
    -73.5673
  ],
  [
    "Los Angeles",
    34.0522,
    -118.2437
  ],
  [
    "São Paulo",
    -23.5505,
    -46.6333
  ],
  [
    "London",
    51.5074,
    -0.1278
  ],
  [
    "Cairo",
    30.0444,
    31.2357
  ],
  [
    "Nairobi",
    -1.2921,
    36.8219
  ],
  [
    "Cape Town",
    -33.9249,
    18.4241
  ],
  [
    "Delhi",
    28.6139,
    77.209
  ],
  [
    "Tokyo",
    35.6762,
    139.6503
  ],
  [
    "Sydney",
    -33.8688,
    151.2093
  ]
];
const groups = [
  {
    "id": "AC",
    "name": "Acrisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "AL",
    "name": "Alisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "AN",
    "name": "Andosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "AT",
    "name": "Anthrosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "AR",
    "name": "Arenosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "CH",
    "name": "Chernozems",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "CL",
    "name": "Calcisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "CM",
    "name": "Cambisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "CR",
    "name": "Cryosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "DU",
    "name": "Durisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "FR",
    "name": "Ferralsols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "FL",
    "name": "Fluvisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "GL",
    "name": "Gleysols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "GY",
    "name": "Gypsisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "HS",
    "name": "Histosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "KS",
    "name": "Kastanozems",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "LP",
    "name": "Leptosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "LX",
    "name": "Lixisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "LV",
    "name": "Luvisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "NT",
    "name": "Nitisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "PH",
    "name": "Phaeozems",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "PL",
    "name": "Planosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "PT",
    "name": "Plinthosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "PZ",
    "name": "Podzols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "RG",
    "name": "Regosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "RT",
    "name": "Retisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "SC",
    "name": "Solonchaks",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "SN",
    "name": "Solonetz",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "ST",
    "name": "Stagnosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "TC",
    "name": "Technosols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "UM",
    "name": "Umbrisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  },
  {
    "id": "VR",
    "name": "Vertisols",
    "appearance": {
      "color": null,
      "texture": null
    },
    "composition": {
      "sandPct": null,
      "siltPct": null,
      "clayPct": null,
      "organicMatterPct": null,
      "gravelPct": null
    }
  }
];
function soilId(value) {
  const key=String(value??"").trim().toLowerCase();
  return groups.find(g=>g.id.toLowerCase()===key||g.name.toLowerCase()===key||g.name.slice(0,-1).toLowerCase()===key)?.id??null;
}

function shoreType(p) {
  if(p.natural==="wetland" && p.wetland==="tidalflat") return "mudflat";
  if(p.natural!=="beach" && p.natural!=="bare_rock" && p.natural!=="shingle") return null;
  // Bare rock away from the shore is not a shore override. The extract must
  // explicitly mark it as coastal during offline conversion.
  if(p.natural!=="beach" && p.coastal!==true) return null;
  if(p.natural==="bare_rock" || ["rock","bedrock"].includes(p.surface)) return "rocky";
  if(p.natural==="shingle" || ["gravel","pebblestone","shingle"].includes(p.surface)) return "gravel";
  if(p.surface==="sand") return "sand";
  return "beach-unspecified";
}

function ringContains(ring,x,y) {
  let inside=false;
  for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1], [c,d]=ring[i];
    const cross=(x-a)*(d-b)-(y-b)*(c-a);
    if(Math.abs(cross)<1e-12 && x>=Math.min(a,c) && x<=Math.max(a,c) && y>=Math.min(b,d) && y<=Math.max(b,d)) return 2;
    if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside;
  }
  return inside?1:0;
}

function polygons(geometry) {
  if(geometry?.type==="Polygon") return [geometry.coordinates];
  if(geometry?.type==="MultiPolygon") return geometry.coordinates;
  throw Error("Expected Polygon or MultiPolygon; clip/normalize regional extracts before import");
}

function prepare(collection,field,kind) {
  if(collection?.type!=="FeatureCollection" || !Array.isArray(collection.features) || collection.crs) throw Error("Expected RFC 7946 WGS84 GeoJSON FeatureCollection");
  let vertices=0;
  const records=[];
  for(const f of collection.features){
    const p=f.properties??{};
    const value=kind==="shore"?shoreType(p):soilId(p[field]);
    if(kind==="shore" && value===null) continue;
    const raw=kind==="soil"?String(p[field]??""):null;
    if(kind==="soil" && !Object.hasOwn(p,field)) throw Error("Missing soil field: "+field);
    for(const polygon of polygons(f.geometry)){
      let minX=180,minY=90,maxX=-180,maxY=-90;
      if(!Array.isArray(polygon)||!polygon.length) throw Error("Empty polygon");
      for(const ring of polygon){
        if(!Array.isArray(ring)||ring.length<4) throw Error("Invalid ring");
        for(let i=0;i<ring.length;i++){
          const point=ring[i];
          if(!Array.isArray(point)||point.length!==2) throw Error("Expected 2D coordinates");
          const [x,y]=point;
          if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>180||Math.abs(y)>90) throw Error("Invalid geographic coordinate");
          if(i&&Math.abs(x-ring[i-1][0])>180) throw Error("Split antimeridian geometry before import");
          minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
          if(++vertices>1000000) throw Error("Pilot vertex limit exceeded; use regional clips");
        }
        if(ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1]) throw Error("Unclosed ring");
      }
      records.push({value,raw,polygon,bounds:[minX,minY,maxX,maxY]});
    }
  }
  return records;
}

function matches(records,x,y) {
  return records.filter(({polygon,bounds:[a,b,c,d]})=>{
    if(x<a||x>c||y<b||y>d) return false;
    const outer=ringContains(polygon[0],x,y);
    if(!outer) return false;
    return !polygon.slice(1).some(r=>ringContains(r,x,y)===1);
  });
}

function query(soil,shore,lat,lon) {
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180) throw Error("Invalid latitude/longitude degrees");
  const s=matches(soil,lon,lat), h=matches(shore??[],lon,lat);
  const ids=[...new Set(s.map(v=>v.value))], overrides=[...new Set(h.map(v=>v.value))];
  return {soilId:ids.length===1?ids[0]:null,soilStatus:!s.length?"unavailable":ids.length>1?"ambiguous":ids[0]===null?"unmapped":"mapped",sourceValues:[...new Set(s.map(v=>v.raw))].sort(),shoreType:overrides.length===1?overrides[0]:null,shoreStatus:shore===null?"not-installed":!h.length?"no-mapped-override":overrides.length>1?"ambiguous":"mapped"};
}

function box(x,y,props) {
  return {type:"Feature",properties:props,geometry:{type:"Polygon",coordinates:[[[x-.01,y-.01],[x+.01,y-.01],[x+.01,y+.01],[x-.01,y+.01],[x-.01,y-.01]]]}};
}

function selfTest() {
  const assert=(condition,message)=>{if(!condition)throw Error(message)};
  const fc=features=>({type:"FeatureCollection",features});
  assert(groups.length===32&&new Set(groups.map(g=>g.id)).size===32,"catalog count/IDs");
  const soil=prepare(fc(cities.map(([,y,x],i)=>box(x,y,{WRB:groups[i].name}))),"WRB","soil");
  const shore=prepare(fc([box(cities[0][2],cities[0][1],{natural:"beach",surface:"sand"})]),null,"shore");
  const results=cities.map(([city,y,x],i)=>{
    const result=query(soil,shore,y,x);
    assert(result.soilId===groups[i].id&&result.soilStatus==="mapped",city);
    assert(result.shoreType===(i===0?"sand":null),city+" override");
    return {city,...result};
  });
  assert(query(soil,null,0,0).soilStatus==="unavailable","missing data");
  assert(query(soil,null,cities[0][1],cities[0][2]).shoreStatus==="not-installed","missing shore layer");
  const extra=prepare(fc([box(cities[0][2],cities[0][1],{WRB:"not-a-group"})]),"WRB","soil");
  assert(query(extra,null,cities[0][1],cities[0][2]).soilStatus==="unmapped","unknown classification");
  assert(query([...soil,...extra],null,cities[0][1],cities[0][2]).soilStatus==="ambiguous","overlap");
  const f=box(0,0,{WRB:"CM"}); f.geometry.coordinates.push(box(0,0,{}).geometry.coordinates[0].map(([x,y])=>[x/2,y/2]));
  assert(query(prepare(fc([f]),"WRB","soil"),null,0,0).soilStatus==="unavailable","polygon hole");
  assert(query(prepare(fc([f]),"WRB","soil"),null,0,.009).soilId==="CM","outside hole");
  return {fixture:"SYNTHETIC ONLY — no real city soil claims",passed:10,results};
}

function load(path) {
  const size=statSync(path).size;
  if(size>32*1024*1024) throw Error("Pilot input exceeds 32 MiB; clip regional extracts first");
  const bytes=readFileSync(path);
  return {collection:JSON.parse(bytes.toString('utf8')),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
}
const args=process.argv.slice(2);
if(args.length===1&&args[0]==='--self-test'){
  console.log(JSON.stringify(selfTest(),null,2));
} else if(args.length===1&&args[0]==='--catalog'){
  console.log(JSON.stringify(groups,null,2));
} else {
  if(args.length<2||args.length>3) throw Error('Usage: node tools/soil/pilot.mjs SOIL.geojson WRB_FIELD [SHORE.geojson] or --self-test or --catalog');
  const [soilPath,field,shorePath]=args;
  const s=load(soilPath), h=shorePath?load(shorePath):null;
  const soil=prepare(s.collection,field,'soil'),shore=h?prepare(h.collection,null,'shore'):null;
  const report={formatVersion:1,kind:'city-point-pilot',coordinates:'WGS84 latitude/longitude degrees',
    soilInput:{bytes:s.bytes,sha256:s.sha256,field},shoreInput:h?{bytes:h.bytes,sha256:h.sha256}:null,
    results:cities.map(([city,latitude,longitude])=>({city,latitude,longitude,...query(soil,shore,latitude,longitude)}))};
  console.log(JSON.stringify(report,null,2));
}
