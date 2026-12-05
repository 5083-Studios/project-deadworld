import assert from 'node:assert/strict';
import { createSchema } from '../src/ui/sandbox-schema.js';
import { initializeStartupMenu } from '../src/ui/startup-menu.js';

// Minimal DOM double for the startup menu's synchronous interaction contract.
class Element {
  constructor(tag) { this.tag=tag;this.children=[];this.listeners={};this.value='';this.checked=false; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children=children; }
  setAttribute(name,value) { this[name]=value; }
  addEventListener(name,fn) { this.listeners[name]=fn; }
  focus() {}
  get valueAsNumber() { return this.value===''?NaN:Number(this.value); }
}
const elements=new Map();
globalThis.document={
  getElementById(id) { if(!elements.has(id))elements.set(id,new Element('div'));return elements.get(id); },
  createElement(tag) { return new Element(tag); },
  body:{classList:{remove(){},toggle(){}}}
};
globalThis.Option=class { constructor(text,value){this.text=text;this.value=value;} };
globalThis.window={localStorage:{length:0}};
const schema=createSchema([
  {id:'sample',label:'Sample',options:[
    {id:'sample.enabled',label:'Enabled',description:'',type:'boolean',default:false},
    {id:'sample.number',label:'Number',description:'',type:'number',default:0},
    {id:'sample.text',label:'Text',description:'',type:'text',default:''},
    {id:'sample.select',label:'Select',description:'',type:'select',default:'a',choices:[{value:'a',label:'A'},{value:'b',label:'B'}]}
  ]},
  {id:'other',label:'Other',options:[{id:'other.enabled',label:'Enabled',description:'',type:'boolean',default:true}]}
]);
let snapshot;
initializeStartupMenu({schema,runtime:{
  startGame(values){snapshot=values;return {ok:true};},
  isStarted:()=>true,isDebugEnabled:()=>false
}});
const all=node=>[node,...node.children.flatMap(all)];
const nodes=all(elements.get('sandbox-fields'));
const samplePanel=nodes.find(node=>node.id==='sandbox-group-sample');
const otherPanel=nodes.find(node=>node.id==='sandbox-group-other');
const tab=id=>nodes.find(node=>node['aria-controls']==='sandbox-group-'+id);
assert.equal(samplePanel.hidden,false);assert.equal(otherPanel.hidden,true);
assert.equal(tab('sample')['aria-pressed'],'true');
const panels=nodes.find(node=>node.className==='sandbox-panels');
panels.scrollTop=120;
tab('other').onclick();assert.equal(samplePanel.hidden,true);assert.equal(otherPanel.hidden,false);
assert.equal(panels.scrollTop,0);
tab('sample').onclick();assert.equal(samplePanel.hidden,false);assert.equal(otherPanel.hidden,true);
const input=id=>nodes.find(node=>node.id==='sandbox-'+id);
const button=name=>nodes.find(node=>node['aria-label']===name);
const groupRow=nodes.find(node=>node.className==='sandbox-group-row' && node.children.includes(tab('sample')));
assert.deepEqual(groupRow.children,[tab('sample'),button('Reset group to defaults: Sample')]);
assert.equal(groupRow.children[1].textContent,'↺');
const checkbox=input('sample.enabled'), number=input('sample.number'), text=input('sample.text'), select=input('sample.select'), other=input('other.enabled');
const state=nodes.find(node=>node.tag==='span');
const edit=()=>{checkbox.checked=true;checkbox.listeners.change();number.value='7';text.value='changed';select.value='b';other.checked=false;};
edit();tab('other').onclick();tab('sample').onclick();
assert.equal(number.value,'7');assert.equal(other.checked,false);
elements.get('open-options').onclick();
assert.equal(elements.get('startup-home').hidden,true);assert.equal(elements.get('startup-options').hidden,false);
elements.get('back-options').onclick();
assert.equal(elements.get('startup-home').hidden,false);assert.equal(elements.get('startup-options').hidden,true);
assert.equal(number.value,'7');assert.equal(snapshot,undefined);
assert.equal(button('Reset to default: Sample / Enabled').textContent,'↺');
button('Reset to default: Sample / Enabled').onclick();
assert.equal(checkbox.checked,false);assert.equal(state.textContent,'Off');
assert.equal(number.value,'7');assert.equal(other.checked,false);
button('Reset to default: Sample / Number').onclick();assert.equal(number.value,'0');
button('Reset to default: Sample / Text').onclick();assert.equal(text.value,'');
button('Reset to default: Sample / Select').onclick();assert.equal(select.value,'a');
edit();
tab('other').onclick();
button('Reset group to defaults: Sample').onclick();
assert.equal(otherPanel.hidden,false);assert.equal(samplePanel.hidden,true);
assert.equal(checkbox.checked,false);assert.equal(state.textContent,'Off');
assert.equal(number.value,'0');assert.equal(text.value,'');assert.equal(select.value,'a');
assert.equal(other.checked,false);assert.equal(snapshot,undefined);
elements.get('start-game').onclick();
assert.deepEqual(snapshot,{...schema.defaults(),'other.enabled':false});
console.log('Sandbox reset interactions passed.');
