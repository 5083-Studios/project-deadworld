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
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.attributes={};}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(k,v){this.attributes[k]=v;}
  removeAttribute(k){delete this.attributes[k];delete this[k];}
  remove(){this.removed=true;}
}
const root=new Element('main');root.ownerDocument={createElement:tag=>new Element(tag)};
let emit,checks=0,retries=0,offlines=0,cancels=0,continues=0;
const ui=initializeReleaseLoading({root,createLauncher:callback=>{
  emit=callback;return {check(){checks++;},retry(){retries++;},launchOffline(){offlines++;},cancel(){cancels++;},continueLaunch(){continues++;emit({phase:'ready',bytesDone:2,bytesTotal:2});return true;}};
}});
assert.equal(checks,1);
const panel=root.children[0], actions=panel.children.at(-1);
const [retry,offline,cancel,proceed]=actions.children;
assert.equal(proceed.hidden,true);
assert.equal(retry.hidden,true);
assert.equal(cancel.hidden,false);
emit({phase:'offline-available',reason:'network',releaseId:'abc'});
assert.equal(offline.hidden,false);
assert.equal(panel.children[7].textContent,'Build: abc');
emit({phase:'offline-available',reason:'network',buildId:'def',releaseId:'abc'});
assert.equal(panel.children[7].textContent,'Build: def');
offline.onclick();retry.onclick();
assert.equal(offlines,1);assert.equal(retries,1);
emit({phase:'downloading',bytesDone:1,bytesTotal:2,message:'<script>test</script>'});
assert.equal(panel.children[2].value,50);
assert.equal(panel.children[7].hidden,true);
assert.equal(panel.children[8].textContent,'<script>test</script>');
cancel.onclick();assert.equal(cancels,1);
emit({phase:'awaiting-continue',bytesDone:2,bytesTotal:2,versionStatus:'current'});
assert.equal(proceed.hidden,false);assert.equal(panel.children[2].value,100);
assert.equal(panel.children[6].textContent,'Your game is up to date.');
await proceed.onclick();assert.equal(continues,1);assert.equal(proceed.hidden,true);
await proceed.onclick();assert.equal(continues,1);
ui.dispose();assert.equal(cancels,2);assert.equal(panel.removed,true);
emit({phase:'checking'});assert.equal(panel.children[2].value,100);
console.log('release-loading tests passed');
