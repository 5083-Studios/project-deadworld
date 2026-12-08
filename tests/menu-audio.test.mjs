import assert from 'node:assert/strict';
import { initializeMenuAudio } from '../src/ui/menu-audio.js';

function fixture({source=null,blocked=false,saved=null}={}) {
  let time=0,tick=null,revoke=[],plays=0,stored=saved;
  const handlers=new Map();
  const audio={src:'',paused:true,volume:1,
    play(){plays++;if(blocked){blocked=false;return Promise.reject({name:'NotAllowedError'});}
      this.paused=false;return Promise.resolve();},
    pause(){this.paused=true;},removeAttribute(){this.src='';},load(){},
    addEventListener(){},removeEventListener(){}};
  const choose={},file={files:[],click(){}},mute={setAttribute(){}},volume={},status={};
  const controller=initializeMenuAudio({audio,choose,file,mute,volume,status,source,
    gestures:{addEventListener(k,f){handlers.set(k,f);},removeEventListener(k){handlers.delete(k);}},
    storage:()=>({getItem:()=>stored,setItem:(k,v)=>{stored=v;}}),
    urls:{createObjectURL:()=> 'blob:local',revokeObjectURL:u=>revoke.push(u)},
    now:()=>time,schedule:f=>{tick=f;return 1;},cancel:()=>{tick=null;}});
  return {audio,choose,file,mute,volume,status,controller,handlers,revoke,
    advance(ms){time+=ms;tick?.();},plays:()=>plays,saved:()=>stored};
}
const flush=()=>Promise.resolve();
const local=fixture();
assert.equal(local.audio.loop,true);
assert.equal(local.audio.volume,.5);
assert.equal(local.plays(),0);
local.file.files=[{}];local.file.onchange();await flush();
assert.equal(local.audio.src,'blob:local');assert.equal(local.audio.paused,false);
local.mute.onclick();assert.equal(local.audio.paused,true);
assert.equal(JSON.parse(local.saved()).muted,true);
local.mute.onclick();await flush();assert.equal(local.audio.paused,false);
local.volume.value='80';local.volume.oninput();assert.equal(local.audio.volume,.8);
local.controller.stop();assert.equal(local.handlers.size,0);
local.advance(1000);assert.equal(local.audio.volume,.4);
local.advance(1000);assert.equal(local.audio.paused,true);
assert.equal(local.audio.src,'');assert.deepEqual(local.revoke,['blob:local']);
local.controller.stop();assert.equal(local.revoke.length,1);
const retry=fixture({source:'cleared.mp3',blocked:true});await flush();
assert.match(retry.status.textContent,/Interact/);
retry.handlers.get('click')();await flush();assert.equal(retry.audio.paused,false);
retry.controller.stop();retry.advance(2000);assert.equal(retry.audio.paused,true);
const muted=fixture({source:'cleared.mp3',saved:'{"volume":0.2,"muted":true}'});
assert.equal(muted.plays(),0);assert.equal(muted.audio.volume,.2);
muted.controller.stop();assert.equal(muted.audio.src,'');
console.log('Menu audio regression passed.');
