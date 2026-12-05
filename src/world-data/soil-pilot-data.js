// ISRIC WRB2014 update 2015 derived local clips, ODbL 1.0.
// SHA-256 of original archive: 500b9329051ba06c890f83008862ec6ddc3995d8afd9ead219e544aac66cdbe2
// WGS84 longitude/latitude degrees, implicit closed rings.
// Urban estimates inside UR polygons only: London FL (13.26 km), Nairobi VR (2.29 km).
// See soil-pilot-LICENSE.md for attribution.
const data=[
  {"city":"Montréal","lat":45.5017,"lon":-73.5673,"soilId":"CM","sourceId":"CM","layer":"CM.shp","featureId":5802,"estimated":false,"ring":[[-73.5723,45.4967],[-73.5723,45.5067],[-73.5623,45.5067],[-73.5623,45.4967]]},
  {"city":"Los Angeles","lat":34.0522,"lon":-118.2437,"soilId":"FL","sourceId":"FL","layer":"FL_LP_RG_Rocks.shp","featureId":29832,"estimated":false,"ring":[[-118.2487,34.0472],[-118.2487,34.0572],[-118.2387,34.0572],[-118.2387,34.0472]]},
  {"city":"São Paulo","lat":-23.5505,"lon":-46.6333,"soilId":"FR","sourceId":"FR","layer":"FR_NT_PT.shp","featureId":3954,"estimated":false,"ring":[[-46.6383,-23.5555],[-46.6383,-23.5455],[-46.6283,-23.5455],[-46.6283,-23.5555]]},
  {"city":"London","lat":51.5074,"lon":-0.1278,"soilId":"FL","sourceId":"UR","layer":"UR.shp","featureId":300,"estimated":true,"ring":[[-0.1328,51.5024],[-0.1328,51.5124],[-0.1228,51.5124],[-0.1228,51.5024]]},
  {"city":"Cairo","lat":30.0444,"lon":31.2357,"soilId":"FL","sourceId":"FL","layer":"FL_LP_RG_Rocks.shp","featureId":39738,"estimated":false,"ring":[[31.2312174474,30.0419799803],[31.2307,30.0438356181],[31.2307,30.0494],[31.2407,30.0494],[31.2407,30.0394],[31.2307,30.0394],[31.2307,30.0398732783]]},
  {"city":"Nairobi","lat":-1.2921,"lon":36.8219,"soilId":"VR","sourceId":"UR","layer":"UR.shp","featureId":535,"estimated":true,"ring":[[36.8169,-1.2971],[36.8169,-1.2871],[36.8269,-1.2871],[36.8269,-1.2971]]},
  {"city":"Cape Town","lat":-33.9249,"lon":18.4241,"soilId":"PZ","sourceId":"PZ","layer":"PZ_HR.shp","featureId":15625,"estimated":false,"ring":[[18.4191,-33.9299],[18.4191,-33.9199],[18.4291,-33.9199],[18.4291,-33.9299]]},
  {"city":"Delhi","lat":28.6139,"lon":77.209,"soilId":"LX","sourceId":"LX","layer":"LX_AC.shp","featureId":5153,"estimated":false,"ring":[[77.204,28.6089],[77.204,28.6189],[77.214,28.6189],[77.214,28.6089]]},
  {"city":"Tokyo","lat":35.6762,"lon":139.6503,"soilId":"GL","sourceId":"GL","layer":"GL_PL_Stagnosol.shp","featureId":6416,"estimated":false,"ring":[[139.6453,35.6712],[139.6453,35.6812],[139.6553,35.6812],[139.6553,35.6712]]},
  {"city":"Sydney","lat":-33.8688,"lon":151.2093,"soilId":"PZ","sourceId":"PZ","layer":"PZ_HR.shp","featureId":15619,"estimated":false,"ring":[[151.2043,-33.8738],[151.2043,-33.8638],[151.2143,-33.8638],[151.2143,-33.8738]]}
];
export const pilotZones=Object.freeze(data.map(z=>Object.freeze({...z,ring:Object.freeze(z.ring.map(p=>Object.freeze(p)))})));
// No verified OSM shore polygons installed.
export const shoreZones=Object.freeze([]);
