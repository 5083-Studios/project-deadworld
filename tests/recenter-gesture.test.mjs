import assert from 'node:assert/strict';
import { createRecenterGesture, confirmRecenter } from '../src/input/recenter-gesture.js';
let checks=0;
function equal(a,b){assert.equal(a,b);checks++;}
const g=createRecenterGesture(),space={},pose={transform:{matrix:Array(16).fill(0)},emulatedPosition:false};
let pulses=0;
function controller(hand){return {handedness:hand,gripSpace:{},gamepad:{mapping:'xr-standard',
  buttons:[{},{},{},{pressed:false,touched:true}],axes:[0,0,0,0],
  hapticActuators:[{pulse:()=>{pulses++;return Promise.resolve(true);}}]}};}
let left=controller('left'),right=controller('right');
let tracked=true;
const session={visibilityState:'visible',inputSources:[left,right]};
const frame={session,getPose:()=>tracked?{transform:{position:{x:0,y:0,z:0}}}:null};
function buttons(l,r){left.gamepad.buttons[3].pressed=l;right.gamepad.buttons[3].pressed=r;}
function sample(t,enabled=true){return g.sample(frame,space,pose,t,enabled);}
function hold(start,end){let result;for(let t=start;t<=end;t+=100)result=sample(t);return result;}
equal(sample(0).active,false);buttons(true,false);equal(sample(100).active,false);
buttons(true,true);equal(hold(200,2100).request,null);
const request=sample(2200).request;equal(request.length,2);confirmRecenter(request);equal(pulses,2);
equal(hold(2300,4500).request,null);buttons(true,false);equal(sample(4600).active,true);
buttons(false,false);equal(sample(4700).active,false);
buttons(true,true);equal(hold(4800,6800).request.length,2);
buttons(false,false);sample(6900);buttons(true,true);hold(7000,7500);
tracked=false;equal(sample(7600).request,null);tracked=true;equal(hold(7700,10000).request,null);
buttons(false,false);sample(10100);buttons(true,true);sample(10200);
equal(hold(10500,12600).request,null);
buttons(false,false);sample(12700);buttons(true,true);hold(12800,13500);
equal(sample(13600,false).request,null);equal(hold(13700,16000).request,null);
buttons(false,false);sample(16100);buttons(true,true);left.gamepad.axes[2]=.5;
equal(sample(16200).request,null);left.gamepad.axes[2]=0;equal(hold(16300,18500).request,null);
buttons(false,false);sample(18600);buttons(true,true);hold(18700,19100);
session.inputSources=[left];equal(sample(19200).request,null);session.inputSources=[left,right];
equal(hold(19300,21500).request,null);g.reset();equal(hold(21600,24000).request,null);
buttons(false,false);sample(24100);buttons(true,true);hold(24200,24800);
pose.emulatedPosition=true;equal(sample(24900).request,null);pose.emulatedPosition=false;
equal(hold(25000,27200).request,null);
buttons(false,false);sample(27300);buttons(true,true);hold(27400,28000);
session.visibilityState='hidden';equal(sample(28100).request,null);session.visibilityState='visible';
equal(hold(28200,30400).request,null);
confirmRecenter([{}, {gamepad:{hapticActuators:[{pulse(){throw Error('unsupported');}}]}}]);
console.log('Recenter gesture: '+checks+' assertions passed');
