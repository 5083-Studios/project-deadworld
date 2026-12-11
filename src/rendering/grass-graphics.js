// Surface-owned device graphics preferences, not sandbox/world state.
// No storage, DOM, fetching, renderer initialization or subscriptions on import.
const range=(id,label,min,max,step,defaultValue,unit)=>Object.freeze({id,label,type:'range',min,max,step,defaultValue,unit});
export const grassGraphicsOptions=Object.freeze([
  range('distanceMeters','Grass rendering distance',10,100,5,40,'m'),
  range('densityPercent','Grass density',25,100,5,40,'%'),
  range('thinningPercent','Grass distance thinning',0,95,5,95,'%'),
  range('transitionWidthMeters','Grass ecoregion transition width',0,10000,100,1000,'m'),
  range('detailMeters','Grass high-detail distance',2,20,1,6,'m'),
  Object.freeze({id:'quality',label:'Grass rendering quality',type:'select',defaultValue:'low',
    choices:Object.freeze(['off','low','medium','high'])})
]);
const freeze=o=>Object.freeze(o);
export const grassGraphicsPresets=freeze({
  performance:freeze({distanceMeters:20,densityPercent:25,thinningPercent:0,detailMeters:3,transitionWidthMeters:1000,quality:'low'}),
  balanced:freeze({distanceMeters:40,densityPercent:40,thinningPercent:95,detailMeters:6,transitionWidthMeters:1000,quality:'low'}),
  high:freeze({distanceMeters:60,densityPercent:90,thinningPercent:0,detailMeters:10,transitionWidthMeters:1000,quality:'high'}),
  ultra:freeze({distanceMeters:100,densityPercent:100,thinningPercent:0,detailMeters:20,transitionWidthMeters:1000,quality:'high'})
});
export const DEFAULT_GRASS_GRAPHICS=grassGraphicsPresets.balanced;
let snapshot=DEFAULT_GRASS_GRAPHICS;
export function getGrassGraphicsSettings(){return snapshot;}
export function validateGrassGraphicsSettings(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw TypeError('Invalid grass graphics settings');
  const keys=Object.keys(value);
  if(keys.length!==grassGraphicsOptions.length||keys.some(k=>!grassGraphicsOptions.some(o=>o.id===k)))throw TypeError('Unknown or missing grass graphics setting');
  const result={};
  for(const option of grassGraphicsOptions){
    const v=value[option.id];
    if(option.type==='range'){
      if(!Number.isInteger(v)||v<option.min||v>option.max||(v-option.min)%option.step!==0)throw RangeError('Invalid '+option.id);
    }else if(!option.choices.includes(v))throw RangeError('Invalid '+option.id);
    result[option.id]=v;
  }
  return freeze(result);
}
// Atomic full snapshot or partial patch. Invalid inputs leave prior settings unchanged.
// UI may call before Play or when paused; renderer observes next shared frame.
export function setGrassGraphicsSettings(patch){
  if(!patch||typeof patch!=='object'||Array.isArray(patch))throw TypeError('Invalid grass graphics patch');
  const next=validateGrassGraphicsSettings({...snapshot,...patch});
  if(grassGraphicsOptions.some(o=>next[o.id]!==snapshot[o.id]))snapshot=next;
  return snapshot;
}
export function applyGrassGraphicsPreset(name){
  if(!Object.hasOwn(grassGraphicsPresets,name))throw RangeError('Unknown grass graphics preset');
  return setGrassGraphicsSettings(grassGraphicsPresets[name]);
}
export function resetGrassGraphicsSettings(){return setGrassGraphicsSettings(DEFAULT_GRASS_GRAPHICS);}
export const grassQuality=freeze({
  off:freeze({tile:64,seedHeads:false,crossed:false}),
  low:freeze({tile:64,seedHeads:false,crossed:false}),
  medium:freeze({tile:128,seedHeads:true,crossed:true}),
  high:freeze({tile:256,seedHeads:true,crossed:true})
});
