// Versioned representative dry-surface colors, not measured WRB properties.
// Recipe weights: fine grains, clods, coarse fragments, cracks (0..1).
// Classification background: https://wrb.isric.org/system.html
const definitions = [
  ["AC","Acrisols","a8754a",0.35,0.48,0.1,0.12],
  ["AL","Alisols","987658",0.24,0.49,0.07,0.2],
  ["AN","Andosols","413731",0.4,0.46,0.06,0.04],
  ["AT","Anthrosols","756047",0.32,0.52,0.1,0.1],
  ["AR","Arenosols","d0b17b",0.72,0.15,0.04,0],
  ["CH","Chernozems","322b24",0.25,0.52,0.04,0.08],
  ["CL","Calcisols","b7a68c",0.36,0.35,0.3,0.18],
  ["CM","Cambisols","8b6848",0.34,0.47,0.19,0.1],
  ["CR","Cryosols","77726b",0.32,0.41,0.3,0.16],
  ["DU","Durisols","b39a76",0.35,0.36,0.4,0.16],
  ["FR","Ferralsols","a54f2e",0.32,0.45,0.06,0.13],
  ["FL","Fluvisols","927554",0.37,0.32,0.07,0.1],
  ["GL","Gleysols","77786d",0.19,0.37,0.06,0.16],
  ["GY","Gypsisols","d7c8ae",0.48,0.3,0.19,0.13],
  ["HS","Histosols","302622",0.28,0.66,0.01,0.03],
  ["KS","Kastanozems","735039",0.31,0.48,0.11,0.11],
  ["LP","Leptosols","8b8173",0.22,0.3,0.66,0.05],
  ["LX","Lixisols","b17d4e",0.37,0.43,0.09,0.17],
  ["LV","Luvisols","987454",0.33,0.48,0.13,0.15],
  ["NT","Nitisols","8b442c",0.23,0.53,0.08,0.1],
  ["PH","Phaeozems","4e4032",0.26,0.51,0.07,0.07],
  ["PL","Planosols","a59b86",0.35,0.29,0.05,0.26],
  ["PT","Plinthosols","9c5c3e",0.29,0.4,0.51,0.15],
  ["PZ","Podzols","827b70",0.57,0.23,0.11,0.03],
  ["RG","Regosols","a7957f",0.45,0.29,0.31,0.07],
  ["RT","Retisols","8d8172",0.28,0.43,0.1,0.16],
  ["SC","Solonchaks","d1c9b4",0.5,0.3,0.07,0.28],
  ["SN","Solonetz","9f8b72",0.24,0.43,0.08,0.45],
  ["ST","Stagnosols","96938a",0.24,0.32,0.05,0.18],
  ["TC","Technosols","77716a",0.38,0.35,0.55,0.08],
  ["UM","Umbrisols","51453b",0.28,0.55,0.08,0.05],
  ["VR","Vertisols","514943",0.16,0.38,0.02,0.78],
  ["shore-sand","Sandy beach","d6c19c",0.64,0.15,0.02,0],
  ["shore-gravel","Pebble / gravel beach","9d978c",0.29,0.19,0.92,0],
  ["shore-rocky","Rocky shore","817d76",0.19,0.6,0.7,0.25],
  ["shore-mudflat","Mudflat","777364",0.1,0.23,0.01,0.28],
  ["shore-beach-unspecified","Beach (composition unknown)","b2a38a",0.38,0.24,0.2,0.04]
];
export const SOIL_APPEARANCE_VERSION=1;
export const materials=Object.freeze([null,...definitions.map(([id,name,hex,...weights],i)=>Object.freeze({
  index:i+1,id,name,hex:'#'+hex,color:Object.freeze([0,2,4].map(j=>parseInt(hex.slice(j,j+2),16))),
  weights:Object.freeze(weights.map(w=>Math.round(w*255)/255))
}))]);
export const materialIndex=Object.freeze(Object.fromEntries(materials.slice(1).map(m=>[m.id,m.index])));
