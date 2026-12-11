import assert from 'node:assert/strict';
import {releasePresentation,initializeReleaseLoading} from '../src/ui/release-loading.js';
assert.equal(releasePresentation({phase:'checking'}).percent,null);
let view=releasePresentation({phase:'downloading',bytesDone:64,bytesTotal:100});
assert.equal(view.percent,64);
assert.equal(view.speed,'—');
assert.equal(view.eta,'Calculating…');
view=releasePresentation({phase:'downloading',bytesDone:64,bytesTotal:100,networkBytesDone:20,networkBytesTotal:40,downloadBytesPerSecond:2,versionStatus:'new-version'});
assert.equal(view.eta,'10s');
assert.equal(view.speed,'2 B/s');
assert.equal(view.version,'New game version detected.');
assert.equal(releasePresentation({phase:'downloading',downloadBytesPerSecond:0,networkBytesDone:0,networkBytesTotal:100}).eta,'Calculating…');
view=releasePresentation({phase:'verifying',bytesDone:100,bytesTotal:100});
assert.equal(view.percent,100);
assert.equal(view.active,true);
assert.equal(view.eta,'—');
assert.equal(releasePresentation({phase:'ready'}).active,false);
assert.match(releasePresentation({phase:'ready'}).status,/main menu/);
assert.equal(releasePresentation({phase:'awaiting-continue'}).canContinue,true);
assert.equal(releasePresentation({phase:'awaiting-continue'}).percent,100);
view=releasePresentation({phase:'offline-available',reason:'network'});
assert.equal(view.offline,true);
assert.equal(view.retry,true);
assert.match(view.status,/not confirmed/);
assert.match(view.error,/Network/);
assert.equal(releasePresentation({phase:'error',reason:'quota'}).offline,false);
assert.match(releasePresentation({phase:'error',reason:'unknown'}).error,/unexpected/);
const historical={selectionMode:'historical',requestedReleaseId:'a'.repeat(64)};
assert.match(releasePresentation({...historical,phase:'checking'}).status,/selected historical/);
for(const phase of ['awaiting-continue','ready']){
  const online=releasePresentation({...historical,phase,onlineVerified:true,latestConfirmed:false,versionStatus:'current'});
  assert.match(online.status,/historical/);
  assert.doesNotMatch(online.version,/up to date/);
  const local=releasePresentation({...historical,phase,onlineVerified:false,latestConfirmed:false});
  assert.match(local.status,/Offline mode/);
  assert.equal(local.continueLabel,'CONTINUE OFFLINE');
  assert.equal(local.release,historical.requestedReleaseId);
  assert.match(releasePresentation({selectionMode:'latest',phase,onlineVerified:false}).status,/not confirmed as the latest/);
}
assert.match(releasePresentation({...historical,phase:'offline-available',reason:'network'}).offlineLabel,/selected release offline/);
assert.equal(releasePresentation({phase:'ready',versionStatus:'current'}).version,'');
assert.equal(releasePresentation({...historical,phase:'checking',latestUrl:'https://example.test/releases/latest/index.html'}).historical,true);
assert.match(releasePresentation({phase:'awaiting-continue',recovery:true,onlineVerified:false}).detail,/unconfirmed/);
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.attributes={};}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(k,v){this.attributes[k]=v;}
  removeAttribute(k){delete this.attributes[k];delete this[k];}
  querySelectorAll(tag){return this.children.flatMap(child=>[...(child.tag===tag?[child]:[]),...child.querySelectorAll(tag)]);}
  remove(){this.removed=true;}
}
const root=new Element('main');root.ownerDocument={createElement:tag=>new Element(tag),defaultView:{confirm:()=>accept}};
let accept=false,records=[{releaseId:historical.requestedReleaseId,historical:true,installed:true,latest:false}],removals=0;
let emit,checks=0,retries=0,offlines=0,cancels=0,continues=0;
const ui=initializeReleaseLoading({root,createLauncher:callback=>{
  emit=callback;return {check(){checks++;},listRetainedReleases(){return records;},removeHistorical(id){removals++;records=records.filter(r=>r.releaseId!==id);emit({phase:'error',reason:'cancelled',...historical});return {ok:true,status:'eligible',releaseId:id};},retry(){retries++;},launchOffline(){offlines++;},cancel(){cancels++;},continueLaunch(){continues++;emit({phase:'ready',bytesDone:2,bytesTotal:2});return true;}};
}});
assert.equal(checks,1);
const panel=root.children[0], actions=panel.children.at(-1);
const [retry,offline,cancel,proceed]=actions.children;
assert.equal(proceed.hidden,true);
assert.equal(retry.hidden,true);
assert.equal(cancel.hidden,false);
emit({phase:'offline-available',reason:'network',releaseId:'abc'});
assert.equal(offline.hidden,false);
await Promise.resolve();await offline.onclick();await retry.onclick();
assert.equal(offlines,1);assert.equal(retries,1);
emit({phase:'downloading',bytesDone:1,bytesTotal:2,message:'<script>test</script>'});
assert.equal(panel.children[4].value,50);
assert.equal(panel.children[10].textContent,'<script>test</script>');
cancel.onclick();assert.equal(cancels,1);
emit({phase:'awaiting-continue',bytesDone:2,bytesTotal:2,versionStatus:'current',selectionMode:'latest',onlineVerified:true,latestConfirmed:true});
assert.equal(proceed.hidden,false);assert.equal(panel.children[4].value,100);
assert.equal(panel.children[8].textContent,'Your game is up to date.');
emit({...historical,phase:'awaiting-continue',latestUrl:'https://example.test/releases/latest/index.html',onlineVerified:true});
assert.equal(panel.children[1].hidden,false);assert.equal(panel.children[2].href,'https://example.test/releases/latest/index.html');
assert.equal(panel.children.filter(e=>e.className==='release-loading-id').length,1);
assert.equal(panel.children[9].textContent,'Release: '+historical.requestedReleaseId);
assert.equal(panel.children.some(e=>e.className==='release-loading-management'),false);
emit({...historical,phase:'offline-available',latestUrl:'https://example.test/releases/latest/index.html',onlineVerified:false});assert.equal(panel.children[2].hidden,true);
emit({...historical,phase:'awaiting-continue',latestUrl:'https://example.test/releases/latest/index.html',onlineVerified:false});assert.equal(panel.children[2].hidden,true);assert.equal(proceed.textContent,'CONTINUE OFFLINE');
emit({...historical,releaseId:'b'.repeat(64),phase:'awaiting-continue',latestUrl:'https://example.test/releases/latest/index.html',onlineVerified:true});assert.equal(panel.children[9].textContent,'Release: '+'b'.repeat(64));assert.equal(panel.children[2].hidden,false);
emit({phase:'awaiting-continue',bytesDone:2,bytesTotal:2,selectionMode:'latest',onlineVerified:true,latestConfirmed:true});
await proceed.onclick();assert.equal(continues,1);assert.equal(proceed.hidden,true);
await proceed.onclick();assert.equal(continues,1);
ui.dispose();assert.equal(cancels,2);assert.equal(panel.removed,true);
emit({phase:'checking'});assert.equal(panel.children[4].value,100);
console.log('release-loading tests passed');
