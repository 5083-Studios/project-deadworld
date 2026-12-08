import assert from 'node:assert/strict';
import { createSchema } from '../src/ui/sandbox-schema.js';
import { sandboxSchema } from '../src/ui/sandbox-options.js';
import { encodePreset, decodePreset } from '../src/ui/sandbox-presets.js';
import { createStartupGate } from '../src/startup.js';

const group={id:'sample',label:'Sample',options:[
  {id:'sample.enabled',label:'Enabled',description:'',type:'boolean',default:false},
  {id:'sample.number',label:'Number',description:'',type:'number',default:2,min:0,max:10,step:2},
  {id:'sample.text',label:'Text',description:'',type:'text',default:'abc',maxLength:5},
  {id:'sample.select',label:'Select',description:'',type:'select',default:'a',choices:[{value:'a',label:'A'},{value:'b',label:'B'}]},
  {id:'sample.integer',label:'Integer slider',description:'',type:'slider',min:0,max:10,step:2,default:4}
],subgroups:[{id:'difficulty',label:'Difficulty',options:[
  {id:'sample.multiplier',label:'Multiplier',description:'',type:'slider',min:0.5,max:3,step:0.1,default:1}
]}]};
const schema=createSchema([...sandboxSchema.definitions,group]);
const draft=schema.defaults(),snapshot=schema.finalize(draft);
assert.equal(snapshot['debug.enabled'],false);
assert.ok(Object.isFrozen(snapshot));
assert.equal(schema.validateFinalizedConfiguration(draft),false);
assert.equal(schema.validateFinalizedConfiguration(snapshot),true);
assert.deepEqual(decodePreset(schema,encodePreset(schema,draft)),snapshot);
for(const [key,value] of [['sample.enabled','false'],['sample.number',3],['sample.number',Infinity],['sample.text','123456'],['sample.select','c']]) {
  assert.throws(()=>schema.finalize({...draft,[key]:value}));
}
assert.equal(snapshot['sample.integer'],4);
assert.equal(snapshot['sample.multiplier'],1);
assert.equal(schema.finalize({...draft,'sample.multiplier':2.3})['sample.multiplier'],2.3);
assert.equal(schema.finalize({...draft,'sample.multiplier':3})['sample.multiplier'],3);
for(const value of [0.4,3.1,1.05,'1',NaN,Infinity])assert.throws(()=>schema.finalize({...draft,'sample.multiplier':value}));
assert.throws(()=>schema.finalize({...draft,'sample.integer':3}));
const slider=group.subgroups[0].options[0];
for(const patch of [{min:undefined},{max:undefined},{step:undefined},{min:4},{step:0},{step:-1},{default:1.05},{max:Infinity}]) {
  assert.throws(()=>createSchema([{...group,subgroups:[{...group.subgroups[0],options:[{...slider,...patch}]}]}]));
}
assert.throws(()=>createSchema([{...group,subgroups:[{...group.subgroups[0],subgroups:[]}]}]));
assert.throws(()=>createSchema([{...group,subgroups:[group.subgroups[0],group.subgroups[0]]}]));
assert.throws(()=>createSchema([{...group,options:[...group.options,slider]}]));
assert.throws(()=>createSchema([{...group,subgroups:null}]));
const normalized=schema.definitions.find(g=>g.id==='sample');
assert.ok(Object.isFrozen(normalized.subgroups)&&Object.isFrozen(normalized.subgroups[0])&&Object.isFrozen(normalized.subgroups[0].options));
const flat=createSchema([{...group,options:[...group.options,slider],subgroups:[]}]);
const nested=createSchema([group]);
assert.deepEqual(decodePreset(nested,encodePreset(flat,flat.defaults())),nested.defaults());
assert.throws(()=>schema.finalize({...draft,extra:true}));
assert.throws(()=>schema.finalize({}));
assert.throws(()=>createSchema([group,group]));
assert.throws(()=>createSchema([{...group,options:[{...group.options[0],id:'ungrouped'}]}]));
assert.throws(()=>decodePreset(schema,'{"format":"deadworld-sandbox-preset","version":2}'));
const gate=createStartupGate({validateFinalizedConfiguration:schema.validateFinalizedConfiguration});
assert.equal(gate.startGame(draft).ok,false);
assert.equal(gate.isStarted(),false);
assert.equal(gate.startGame(snapshot).ok,true);
assert.deepEqual(gate.getConfiguration(),snapshot);
assert.equal(gate.startGame(snapshot).ok,false);
console.log('Sandbox schema, presets and startup contract passed.');
