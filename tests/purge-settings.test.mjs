import assert from 'node:assert/strict';
import { initializePurgeSettings } from '../src/ui/purge-settings.js';

const doc={activeElement:null,createElement:tag=>new Element(tag)};
class Element {
  constructor(tag){this.tag=tag;this.ownerDocument=doc;this.children=[];this.hidden=false;this.disabled=false;this.textContent='';}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  contains(node){return this===node||this.children.some(child=>child.contains(node));}
  querySelector(tag){return this.children.find(child=>child.tag===tag)||null;}
  setAttribute(){}
  focus(){doc.activeElement=this;}
}
const idA='a'.repeat(64),idB='b'.repeat(64),idC='c'.repeat(64);
const record=(releaseId,latest=false)=>({releaseId,historical:true,latest,installed:true,bytesTotal:100});
let rows=[],calls=[],accept=true,failRead=false,failPresence=false,failId=null,hold=null,detailHold=null,presenceCalls=0,detailCalls=0;
const capability={
  async hasHistoricalRetention(){presenceCalls++;if(failPresence)throw {code:'integrity'};return rows.some(row=>row.historical);},
  async listRetainedReleases(){detailCalls++;if(detailHold)await detailHold;if(failRead)throw {code:'integrity'};return rows;},
  async removeHistorical(id){
    calls.push(id);if(hold)await hold;
    if(id===failId)return {ok:false,reason:'routing'};
    rows=rows.filter(row=>row.releaseId!==id);
    return {ok:true,releaseId:id,status:id===idB?'retained':'eligible'};
  }
};
const panel=new Element('div'),input=new Element('input');panel.append(input);
const busy=[];
const ui=initializePurgeSettings({panel,releaseManagement:capability,onBusy:value=>busy.push(value),confirmPurge:()=>accept});
const [,group]=panel.children;
const [,,list,all,loading,status]=group.children;
const individual=()=>list.children[0].children[1];
const text=()=>status.children.map(child=>child.textContent).join(' ');
assert.equal(group.hidden,true);
await ui.prefetch;assert.equal(presenceCalls,1);assert.equal(detailCalls,0);
await ui.refresh();assert.equal(group.hidden,true);assert.equal(detailCalls,0);
rows=[record(idA),record(idB,true),{...record(idC),historical:false}];
let finishDetails;detailHold=new Promise(resolve=>{finishDetails=resolve;});
const entering=ui.refresh();await Promise.resolve();assert.equal(group.hidden,false);assert.match(loading.textContent,/Loading/);assert.equal(ui.busy(),false);assert.equal(all.disabled,true);finishDetails();await entering;detailHold=null;
assert.equal(group.hidden,false);
assert.equal(list.children.length,2);
assert.match(list.children[1].children[0].textContent,/also latest/);
accept=false;await individual().onclick();await all.onclick();assert.deepEqual(calls,[]);
accept=true;await individual().onclick();
assert.deepEqual(calls,[idA]);assert.equal(list.children.length,1);assert.match(text(),/eligible/);
rows=[record(idA),record(idB,true)];
await ui.refresh();failId=idA;
await all.onclick();assert.deepEqual(calls,[idA,idA,idB]);
assert.equal(list.children.length,1);assert.match(text(),/Purge failed/);assert.match(text(),/protected files/);
failRead=true;await ui.refresh();assert.equal(group.hidden,false);
assert.equal(all.disabled,true);assert.match(text(),/Unable to refresh/);
await all.onclick();assert.equal(calls.length,3);
failRead=false;failId=null;await ui.refresh();
let resolve;hold=new Promise(done=>{resolve=done;});
const pending=all.onclick();assert.equal(ui.busy(),true);assert.equal(all.disabled,true);
await all.onclick();assert.equal(calls.length,4);resolve();await pending;
assert.equal(group.hidden,false);assert.equal(ui.busy(),false);assert.match(text(),/eligible/);assert.equal(all.disabled,true);assert.match(loading.textContent,/No retained/);
ui.close();assert.equal(text(),'');await ui.refresh();assert.equal(group.hidden,true);
failPresence=true;await ui.refresh();assert.equal(group.hidden,false);assert.match(text(),/Unable to check/);assert.equal(all.disabled,true);
failPresence=false;rows=[record(idA)];let finishLate;detailHold=new Promise(resolve=>{finishLate=resolve;});const late=ui.refresh();await Promise.resolve();ui.close();rows=[];await ui.refresh();finishLate();await late;detailHold=null;assert.equal(group.hidden,true);assert.equal(list.children.length,0);
assert.equal(busy.at(-1),false);
const raw=new Element('div');const unavailable=initializePurgeSettings({panel:raw,releaseManagement:null});
await unavailable.refresh();assert.equal(raw.children.length,0);
console.log('Purge settings regression checks passed.');
