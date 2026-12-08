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
  addEventListener(){},removeEventListener(){},
  body:{classList:{remove(){},toggle(){}}}
};
globalThis.Option=class { constructor(text,value){this.text=text;this.value=value;} };
globalThis.window={localStorage:{length:0}};
let audioCreated=0,audioPlays=0,audioStopped=0;
globalThis.Audio=class {
  constructor(){audioCreated++;this.paused=true;this.currentTime=0;this.duration=60;}
  play(){audioPlays++;this.paused=false;return Promise.resolve();}
  pause(){audioStopped++;this.paused=true;}
  removeAttribute(){this.src='';}load(){}addEventListener(){}removeEventListener(){}
};
const schema=createSchema([
  {id:'sample',label:'Sample',options:[
    {id:'sample.enabled',label:'Enabled',description:'',type:'boolean',default:false},
    {id:'sample.number',label:'Number',description:'',type:'number',default:0},
    {id:'sample.text',label:'Text',description:'',type:'text',default:''},
    {id:'sample.select',label:'Select',description:'',type:'select',default:'a',choices:[{value:'a',label:'A'},{value:'b',label:'B'}]}
  ],subgroups:[{id:'difficulty',label:'Difficulty',options:[
    {id:'sample.multiplier',label:'Multiplier',description:'Scale',type:'slider',default:1,min:0.5,max:3,step:0.1}
  ]}]},
  {id:'other',label:'Other',options:[{id:'other.enabled',label:'Enabled',description:'',type:'boolean',default:true}]}
]);
let snapshot, properties, scenario, started=false, calls=0, reject=false, vrClicks=0;
elements.set('enter',new Element('button'));
elements.get('enter').click=()=>{assert.equal(started,true);vrClicks++;};
initializeStartupMenu({schema,runtime:{
  startGame(values,character,settings){calls++;if(reject)return {ok:false,reason:'test-rejection'};snapshot=values;properties=character;scenario=settings;started=true;return {ok:true};},
  isStarted:()=>started,isDebugEnabled:()=>false
}});
assert.equal(elements.get('startup-menu').hidden,true);
assert.equal(elements.get('startup-menu').inert,true);
assert.equal(elements.get('startup-ready').hidden,false);
assert.equal(audioCreated,0);assert.equal(audioPlays,0);
elements.get('start-game').onclick();elements.get('play-game').onclick();
assert.equal(calls,0);
const continueClick=elements.get('continue-menu').onclick;
continueClick();
assert.equal(audioCreated,1);assert.equal(audioPlays,1);
assert.equal(elements.get('startup-ready').hidden,true);
assert.equal(elements.get('startup-menu').hidden,false);
assert.equal(elements.get('startup-menu').inert,false);
assert.equal(elements.get('continue-menu').disabled,true);
assert.equal(elements.get('continue-menu').onclick,null);
continueClick();assert.equal(audioCreated,1);assert.equal(audioPlays,1);assert.equal(calls,0);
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
const slider=input('sample.multiplier'), sliderValue=nodes.find(node=>node.className==='sandbox-slider-value');
const subgroup=nodes.find(node=>node.id==='sandbox-subgroup-sample.difficulty');
assert.equal(subgroup.tag,'fieldset');assert.ok(all(subgroup).includes(slider));
assert.equal(slider.type,'range');assert.equal(slider.min,'0.5');assert.equal(slider.max,'3');assert.equal(slider.step,'0.1');
assert.equal(slider.title,'Scale');assert.equal(sliderValue.textContent,'1');
slider.value='2.3';slider.listeners.input();assert.equal(sliderValue.textContent,'2.3');
number.value='7';
button('Reset subgroup to defaults: Sample / Difficulty').onclick();
assert.equal(slider.value,'1');assert.equal(sliderValue.textContent,'1');assert.equal(number.value,'7');
slider.value='2';slider.listeners.input();
button('Reset to default: Sample / Difficulty / Multiplier').onclick();
assert.equal(slider.value,'1');assert.equal(sliderValue.textContent,'1');
const edit=()=>{checkbox.checked=true;checkbox.listeners.change();number.value='7';text.value='changed';select.value='b';other.checked=false;};
edit();tab('other').onclick();tab('sample').onclick();
assert.equal(number.value,'7');assert.equal(other.checked,false);
elements.get('start-game').onclick();
assert.equal(elements.get('startup-home').hidden,true);assert.equal(elements.get('startup-scenario').hidden,false);
const date=elements.get('start-date'), time=elements.get('start-time');
assert.equal(date.value,'1991-08-17');assert.equal(time.value,'09:00');
assert.equal(time.children.length,96);
date.value='1992-01-01';elements.get('next-scenario').onclick();assert.equal(elements.get('startup-scenario').hidden,false);
date.value='1991-02-29';elements.get('next-scenario').onclick();assert.equal(elements.get('startup-scenario').hidden,false);
const random=Math.random;
try {Math.random=()=>0;elements.get('random-date').onclick();elements.get('random-time').onclick();assert.equal(date.value,'1991-01-01');assert.equal(time.value,'00:00');
Math.random=()=>0.999999;elements.get('random-date').onclick();elements.get('random-time').onclick();assert.equal(date.value,'1991-12-31');assert.equal(time.value,'23:45');} finally {Math.random=random;}
date.value='1991-08-17';time.value='09:01';elements.get('next-scenario').onclick();assert.equal(elements.get('startup-scenario').hidden,false);
time.value='09:00';elements.get('next-scenario').onclick();assert.equal(elements.get('startup-options').hidden,false);
elements.get('back-options').onclick();
assert.equal(elements.get('startup-scenario').hidden,false);elements.get('back-scenario').onclick();
assert.equal(elements.get('startup-home').hidden,false);assert.equal(elements.get('startup-options').hidden,true);
assert.equal(number.value,'7');assert.equal(snapshot,undefined);
assert.equal(button('Reset to default: Sample / Enabled').textContent,'↺');
button('Reset to default: Sample / Enabled').onclick();
assert.equal(checkbox.checked,false);assert.equal(state.textContent,'Off');
assert.equal(number.value,'7');assert.equal(other.checked,false);
button('Reset to default: Sample / Number').onclick();assert.equal(number.value,'0');
button('Reset to default: Sample / Text').onclick();assert.equal(text.value,'');
button('Reset to default: Sample / Select').onclick();assert.equal(select.value,'a');
edit();slider.value='2.3';slider.listeners.input();
tab('other').onclick();
button('Reset group to defaults: Sample').onclick();
assert.equal(otherPanel.hidden,false);assert.equal(samplePanel.hidden,true);
assert.equal(checkbox.checked,false);assert.equal(state.textContent,'Off');
assert.equal(number.value,'0');assert.equal(text.value,'');assert.equal(select.value,'a');assert.equal(slider.value,'1');assert.equal(sliderValue.textContent,'1');
assert.equal(other.checked,false);assert.equal(snapshot,undefined);
const click=id=>elements.get(id).onclick();
click('start-game');click('next-scenario');
number.value='';click('next-options');
assert.equal(elements.get('startup-options').hidden,false);
assert.equal(calls,0);
number.value='0';click('next-options');
assert.equal(elements.get('startup-character').hidden,false);
assert.equal(elements.get('play-game').textContent,'Enter VR');
assert.equal(elements.get('startup-options').hidden,true);
assert.equal(calls,0);
const unit=elements.get('height-unit'), cm=elements.get('height-cm'), ft=elements.get('height-ft'), inch=elements.get('height-in');
assert.equal(cm.value,'175');
cm.value='180';unit.value='imperial';unit.onchange();
assert.equal(elements.get('height-imperial').hidden,false);
assert.ok(Math.abs((Number(ft.value)*12+Number(inch.value))*0.0254-1.8)<1e-12);
unit.value='metric';unit.onchange();assert.equal(cm.value,'180');
click('back-character');assert.equal(elements.get('startup-options').hidden,false);
assert.equal(other.checked,false);click('back-options');assert.equal(date.value,'1991-08-17');assert.equal(time.value,'09:00');click('back-scenario');click('start-game');click('next-scenario');click('next-options');
assert.equal(cm.value,'180');assert.equal(calls,0);
cm.value='';click('play-game');assert.equal(calls,0);
cm.value='-5';click('play-game');assert.equal(calls,0);
const originalRandom=Math.random;
try {Math.random=()=>0;click('random-height');assert.equal(cm.value,'150');
  Math.random=()=>0.999999;click('random-height');assert.equal(cm.value,'200');}
finally {Math.random=originalRandom;}
unit.value='imperial';unit.onchange();ft.value='5';inch.value='12';
click('play-game');assert.equal(calls,0);
inch.value='9';reject=true;click('play-game');assert.equal(calls,1);
assert.equal(elements.get('startup-character').hidden,false);
assert.match(elements.get('startup-feedback').textContent,/test-rejection/);
assert.equal(audioStopped,0);assert.equal(vrClicks,0);
slider.value='2.3';slider.listeners.input();
reject=false;click('play-game');
assert.equal(calls,2);
assert.deepEqual(snapshot,{...schema.defaults(),'other.enabled':false,'sample.multiplier':2.3});
assert.ok(Math.abs(properties.heightMeters-1.7526)<1e-12);
assert.deepEqual(Object.keys(properties),['heightMeters']);
assert.deepEqual(scenario,{date:'1991-08-17',time:'09:00'});
assert.equal(elements.get('startup-menu').hidden,true);
click('play-game');assert.equal(calls,2);assert.equal(audioStopped,1);assert.equal(vrClicks,1);
console.log('Sandbox reset interactions passed.');

// A packaged release already showed Continue on the launcher; no second prompt.
elements.clear();
Object.defineProperty(globalThis,'location',{value:{pathname:'/releases/'+'a'.repeat(64)+'/index.html'},configurable:true});
try {
  let releaseStarted=false;
  elements.set('enter',new Element('button'));elements.get('enter').click=()=>{};
  initializeStartupMenu({schema,runtime:{startGame(){releaseStarted=true;return {ok:true};},isStarted:()=>releaseStarted,isDebugEnabled:()=>false}});
  assert.equal(elements.get('startup-ready').hidden,true);
  assert.equal(elements.get('startup-menu').hidden,false);
  assert.equal(elements.get('startup-menu').inert,false);
  assert.equal(audioCreated,2);assert.equal(audioPlays,2);
  for(const id of ['start-game','next-scenario','next-options','play-game'])elements.get(id).onclick();
  assert.equal(releaseStarted,true);assert.equal(audioStopped,2);
} finally {delete globalThis.location;}
