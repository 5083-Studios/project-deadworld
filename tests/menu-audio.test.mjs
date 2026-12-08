import assert from 'node:assert/strict';
import { initializeMenuAudio } from '../src/ui/menu-audio.js';

function fixture({source,blocked=false,saved=null,missing=false}={}) {
  let time=0,tick=null,plays=0,stored=saved;
  const handlers=new Map();
  const audio={src:'',paused:true,volume:1,
    play(){plays++;if(missing)return Promise.reject({name:'NotSupportedError'});if(blocked){blocked=false;return Promise.reject({name:'NotAllowedError'});}
      this.paused=false;return Promise.resolve();},
    pause(){this.paused=true;},removeAttribute(){this.src='';},load(){},
    addEventListener(){},removeEventListener(){}};
  const attributes={};const mute={setAttribute(k,v){attributes[k]=v;}},volume={},status={};
  const controller=initializeMenuAudio({audio,mute,volume,status,source,
    gestures:{addEventListener(k,f){handlers.set(k,f);},removeEventListener(k){handlers.delete(k);}},
    storage:()=>({getItem:()=>stored,setItem:(k,v)=>{stored=v;}}),
    now:()=>time,schedule:f=>{tick=f;return 1;},cancel:()=>{tick=null;}});
  return {audio,mute,volume,status,controller,handlers,attributes,
    advance(ms){time+=ms;tick?.();},plays:()=>plays,saved:()=>stored};
}
const flush=()=>Promise.resolve();
const local=fixture();
assert.equal(local.audio.loop,true);
assert.equal(local.audio.volume,.5);
assert.equal(local.plays(),1);await flush();
assert.match(local.audio.src,/\/assets\/audio\/menu-theme\.mp3$/);assert.equal(local.audio.paused,false);
assert.equal(local.attributes['aria-pressed'],'false');
local.mute.onclick();assert.equal(local.audio.paused,true);
assert.equal(JSON.parse(local.saved()).muted,true);
assert.equal(local.attributes['aria-pressed'],'true');assert.equal(local.attributes['aria-label'],'Unmute music');
local.mute.onclick();await flush();assert.equal(local.audio.paused,false);
local.volume.value='80';local.volume.oninput();assert.equal(local.audio.volume,.8);
local.controller.stop();assert.equal(local.handlers.size,0);
local.advance(1000);assert.equal(local.audio.volume,.4);
local.advance(1000);assert.equal(local.audio.paused,true);
assert.equal(local.audio.src,'');
local.controller.stop();assert.equal(local.audio.src,'');
const retry=fixture({source:'cleared.mp3',blocked:true});await flush();
assert.match(retry.status.textContent,/Click or press/);
retry.handlers.get('click')();await flush();assert.equal(retry.audio.paused,false);
retry.controller.stop();retry.advance(2000);assert.equal(retry.audio.paused,true);
const muted=fixture({source:'cleared.mp3',saved:'{"volume":0.2,"muted":true}'});
assert.equal(muted.plays(),0);assert.equal(muted.audio.volume,.2);
muted.controller.stop();assert.equal(muted.audio.src,'');
const missing=fixture({missing:true});await flush();assert.match(missing.status.textContent,/unavailable/);
missing.handlers.get('click')();assert.equal(missing.plays(),1);missing.controller.stop();
console.log('Menu audio regression passed.');
