import assert from 'node:assert/strict';
import { createSchema } from '../src/ui/sandbox-schema.js';
import { sandboxSchema } from '../src/ui/sandbox-options.js';
import { encodePreset, decodePreset } from '../src/ui/sandbox-presets.js';
import { createStartupGate } from '../src/startup.js';

const group={id:'sample',label:'Sample',options:[
  {id:'sample.enabled',label:'Enabled',description:'',type:'boolean',default:false},
  {id:'sample.number',label:'Number',description:'',type:'number',default:2,min:0,max:10,step:2},
  {id:'sample.text',label:'Text',description:'',type:'text',default:'abc',maxLength:5},
  {id:'sample.select',label:'Select',description:'',type:'select',default:'a',choices:[{value:'a',label:'A'},{value:'b',label:'B'}]}
]};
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
