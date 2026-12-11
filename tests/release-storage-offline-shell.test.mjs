import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const base='https://example.test/game/';
const shellNamespace='deadworld-release-shell-v3:'+base;
const internal=new URL('__deadworld_release_shell_v3__/',base).href;
const latest=new URL('releases/latest/index.html',base).href;
const historical=new URL('releases/'+'a'.repeat(64)+'/index.html',base).href;
const headers={'Cache-Control':'no-store'};
const cachesByName=new Map();
globalThis.caches={open:async name=>{
  if(!cachesByName.has(name)){
    const values=new Map();
    cachesByName.set(name,{values,match:async key=>values.get(key)?.clone(),
      put:async(key,response)=>values.set(key,new Response(await response.arrayBuffer(),{headers:response.headers})),
      delete:async key=>values.delete(typeof key==='string'?key:key.url),keys:async()=>[...values.keys()].map(url=>({url}))});
  }
  return cachesByName.get(name);
}};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:async(_name,_options,fn)=>fn()}}});
const handlers=new Map(),clients=new Map();
globalThis.self={registration:{scope:base},clients:{matchAll:async()=>[...clients.values()],get:async id=>clients.get(id),claim:async()=>{}},
  skipWaiting:async()=>{},addEventListener:(name,fn)=>handlers.set(name,fn)};
const html='<!doctype html><html><head><link href="./styles/release-loading.css"><script type="module" src="./src/runtime/release-entry.js"></script></head><body><main id="loading">shell</main></body></html>';
const paths={
 'index.html':[html,'text/html'],
 'styles/release-loading.css':['@import "./brand.css";','text/css'],
 'styles/brand.css':['body{color:red}','text/css'],
 'assets/fonts/Anton-Regular.ttf':['font bytes','font/ttf'],
 'src/runtime/release-entry.js':['// canonicalReleaseEntry','text/javascript'],
 'src/runtime/release-launcher.js':['// deadworld-release-probe-v3','text/javascript'],
 'src/ui/branding.js':['// brand A','text/javascript'],
 'src/ui/release-loading.js':['// loading A','text/javascript'],
 'src/persistence/release-storage.js':['// deadworld-release-probe-v3 X-Deadworld-Release-Install','text/javascript'],
 'src/persistence/sha256.js':['// hash','text/javascript']
};
let online=true,failPath=null,forceHttpError=false,network=[];
globalThis.fetch=async(input,options)=>{
 const url=typeof input==='string'?input:input.url;
 network.push(url);
 if(!online)throw new TypeError('offline');
 const path=new URL(url).pathname.slice(new URL(base).pathname.length);
 if(path===failPath)throw new TypeError('interrupted refresh');
 const file=paths[path]||(path.startsWith('releases/')?[html,'text/html']:null);
 const status=forceHttpError?503:file?200:404;
 const response=new Response(file?.[0]??'missing',{status,headers:{'Content-Type':file?.[1]??'text/plain'}});
 Object.defineProperty(response,'url',{value:url});
 assert.equal(options?.cache,'no-store');
 return response;
};
async function boot(suffix){
 handlers.clear();
 await import('../release-storage-worker.js?'+suffix);
}
async function event(name){
 let work;
 handlers.get(name)({waitUntil:p=>{work=p;}});
 await work;
}
function request(url,{mode='navigate',clientId='',resultingClientId=''}={}){
 let result;const jobs=[];
 handlers.get('fetch')({request:{url,mode,method:'GET',headers:new Headers(headers)},clientId,resultingClientId,
   respondWith:p=>{result=p;},waitUntil:p=>jobs.push(p)});
 return {response:result,done:async()=>{await result;await Promise.all(jobs);}};
}
async function nav(url,id){
 const req=request(url,{resultingClientId:id});
 const response=await req.response;await req.done();
 if(id)clients.set(id,{id,url});
 return response;
}
const dependency=new URL('src/ui/branding.js',base).href;
async function resource(id){return (await request(dependency,{mode:'cors',clientId:id}).response).text();}
const oldShell=await caches.open('deadworld-release-shell-v2:'+base);
await oldShell.put('old-sentinel',new Response('preserve old shell'));
const oldGame=await caches.open('deadworld-release-v2:'+base);
await oldGame.put('old-sentinel',new Response('preserve old game'));
await boot('initial');
await event('install');
const cache=await caches.open(shellNamespace);
assert.ok(await cache.match(internal+'current'),'Complete shell not committed');
online=false;
assert.equal((await nav(base+'?debug=1','root')).headers.get('Location'),latest+'?debug=1');
assert.equal((await nav(base+'releases/','directory')).headers.get('Location'),latest);
assert.equal((await nav(base+'releases','no-slash')).headers.get('Location'),latest);
assert.equal((await nav(base+'releases/not-a-hash/','invalid')).headers.get('Location'),latest);
assert.equal((await nav(historical.replace('index.html','')+'?xrPerf=1','historical-directory')).headers.get('Location'),historical+'?xrPerf=1');
assert.equal((await nav(historical+'?dw-pin=old&debug=1','legacy')).headers.get('Location'),latest+'?debug=1');
const first=await nav(latest,'offline-A');
assert.equal(first.status,200);
assert.match(await first.text(),/<base href="https:\/\/example.test\/game\/">/);
const exact=await nav(historical,'historical-A');
assert.equal(exact.status,200);
assert.match(await exact.text(),/id="loading"/);
assert.equal(await resource('offline-A'),'// brand A');
assert.equal(await resource('historical-A'),'// brand A');
assert.equal(request(base+'release-manifest.json',{mode:'cors',clientId:'offline-A'}).response,undefined);
assert.equal(request(base+'release-manifests/'+'a'.repeat(64)+'.json',{mode:'cors',clientId:'historical-A'}).response,undefined);
assert.equal((await nav(base+'release-content/'+'a'.repeat(64)+'/index.html','direct')).status,503);
assert.equal((await nav(latest+'?dw-activate=invalid','invalid-token')).status,503);
// Reconnect: online navigation and ordinary online modules are never cache-served.
online=true;paths['src/ui/branding.js'][0]='// brand B';
assert.equal((await nav(latest,'online-B')).status,200);
assert.equal(await resource('online-B'),'// brand B');
assert.equal(await resource('offline-A'),'// brand A','Existing offline closure changed');
online=false;
assert.equal((await nav(latest,'offline-B')).status,200);
assert.equal(await resource('offline-B'),'// brand B');
await boot('restart');
assert.equal(await resource('offline-A'),'// brand A','Offline binding lost on worker restart');
assert.equal(await resource('offline-B'),'// brand B');
// Interrupted refresh must preserve previous complete closure.
online=true;paths['src/ui/branding.js'][0]='// brand C';failPath='src/ui/release-loading.js';
await nav(latest,'online-C');failPath=null;
online=false;
assert.equal((await nav(latest,'offline-after-failure')).status,200);
assert.equal(await resource('offline-after-failure'),'// brand B');
// A v2 launcher cannot overwrite the compatible v3 offline closure.
online=true;
paths['src/runtime/release-launcher.js'][0]='// deadworld-release-probe-v2';
await nav(latest,'incompatible-online');
online=false;
assert.equal((await nav(latest,'offline-after-incompatible')).status,200);
assert.equal(await resource('offline-after-incompatible'),'// brand B');
paths['src/runtime/release-launcher.js'][0]='// deadworld-release-probe-v3';
// HTTP status is not a network exception and must not select offline shell.
online=true;forceHttpError=true;
assert.equal((await nav(latest,'http-error')).status,503);forceHttpError=false;
// Corruption/missing shell fails closed, preserving game and unrelated caches.
online=false;
await cache.put(internal+'current',new Response('{"schema":1,"files":{},"digest":"bad"}'));
assert.equal((await nav(latest,'corrupt')).status,503);
await cache.delete(internal+'current');
assert.equal((await nav(historical,'missing')).status,503);
assert.equal(await resource('offline-A'),'// brand A','Current corruption damaged active snapshot');
assert.ok(![...cachesByName.keys()].some(name=>name.startsWith('deadworld-release-v1:')||name.startsWith('deadworld-release-v3:')),'Shell touched game cache');
assert.equal(await (await oldShell.match('old-sentinel')).text(),'preserve old shell');
assert.equal(await (await oldGame.match('old-sentinel')).text(),'preserve old game');
console.log('PASS: offline launcher closure, root/latest/historical, fresh network, retained client, restart, interrupted refresh, no manifest/game fallback');
