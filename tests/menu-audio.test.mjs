import assert from 'node:assert/strict';
import { initializeMenuAudio } from '../src/ui/menu-audio.js';
function fixture({source,blocked=false,saved=null,missing=false}={}) {
  let time=0,tick=null,plays=0,stored=saved;
  const handlers=new Map(),media=new Map(),attributes={};
  const audio={src:'',paused:true,ended:false,volume:1,currentTime:0,duration:60,
    play(){plays++;if(missing)return Promise.reject({name:'NotSupportedError'});
      if(blocked){blocked=false;return Promise.reject({name:'NotAllowedError'});}
      this.paused=false;this.ended=false;return Promise.resolve();},
    pause(){this.paused=true;},removeAttribute(){this.src='';},load(){},
    addEventListener(k,f){media.set(k,f);},removeEventListener(k){media.delete(k);}};
  const mute={setAttribute(k,v){attributes[k]=v;}},volume={},status={};
  const controller=initializeMenuAudio({audio,mute,volume,status,source,
    gestures:{addEventListener(k,f){handlers.set(k,f);},removeEventListener(k){handlers.delete(k);}},
    storage:()=>({getItem:()=>stored,setItem:(k,v)=>{stored=v;}}),
    now:()=>time,schedule:f=>{tick=f;return 1;},cancel:()=>{tick=null;}});
  return {audio,mute,volume,status,controller,handlers,attributes,media,
    advance(ms){time+=ms;tick?.();},position(s){audio.currentTime=s;tick?.();},
    end(){audio.currentTime=audio.duration;audio.paused=true;audio.ended=true;media.get('ended')?.();},
    plays:()=>plays,saved:()=>stored};
}
const flush=()=>Promise.resolve();
const local=fixture();await flush();
assert.equal(local.audio.loop,false);assert.equal(local.plays(),1);
assert.match(local.audio.src,/\/assets\/audio\/menu-theme\.mp3$/);
assert.equal(local.audio.volume,0);
local.position(2);assert.equal(local.audio.volume,.25);
local.position(4);assert.equal(local.audio.volume,.5);
local.position(57);assert.equal(local.audio.volume,.25);
local.end();local.handlers.get('click')();local.advance(3999);
assert.equal(local.plays(),1);assert.equal(local.audio.volume,0);
local.advance(1);await flush();assert.equal(local.plays(),2);
assert.equal(local.audio.currentTime,0);assert.equal(local.audio.volume,0);
local.position(10);
local.mute.onclick();assert.equal(local.audio.paused,true);
assert.equal(JSON.parse(local.saved()).muted,true);assert.equal(local.attributes['aria-pressed'],'true');
local.mute.onclick();await flush();assert.equal(local.audio.paused,false);
local.volume.value='80';local.volume.oninput();assert.equal(local.audio.volume,.8);
local.controller.stop();assert.equal(local.handlers.size,0);assert.equal(local.media.size,0);
local.advance(3000);assert.equal(local.audio.volume,.4);
local.advance(3000);assert.equal(local.audio.paused,true);assert.equal(local.audio.src,'');
local.controller.stop();
const gap=fixture();await flush();gap.end();gap.controller.stop();gap.advance(5000);
assert.equal(gap.plays(),1);assert.equal(gap.audio.src,'');
const retry=fixture({source:'cleared.mp3',blocked:true});await flush();
assert.match(retry.status.textContent,/Click or press/);
retry.handlers.get('click')();await flush();assert.equal(retry.audio.paused,false);
retry.controller.stop();assert.equal(retry.audio.src,'');
const muted=fixture({saved:'{"volume":0.2,"muted":true}'});assert.equal(muted.plays(),0);
assert.equal(muted.volume.value,'20');muted.controller.stop();
const missing=fixture({missing:true});await flush();assert.match(missing.status.textContent,/unavailable/);
missing.handlers.get('click')();assert.equal(missing.plays(),1);missing.controller.stop();
console.log('Menu audio regression passed.');
