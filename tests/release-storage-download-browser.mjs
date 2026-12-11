// Disposable loopback browser fixture. Run: node tests/release-storage-download-browser.mjs
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const html='<!doctype html><html><head></head><body>fixture game</body></html>';
const originFiles=new Map();
const hash=value=>createHash('sha256').update(value).digest('hex');
const manifests=['A','B','C'].map(value=>{
  const data={'data.txt':value,'index.html':html};
  const files=Object.keys(data).sort().map(path=>({path,bytes:Buffer.byteLength(data[path]),sha256:hash(data[path])}));
  const releaseId=hash(JSON.stringify(files));
  for(const [path,body] of Object.entries(data))originFiles.set('/release-content/'+releaseId+'/'+path,body);
  return {schemaVersion:1,releaseId,sourceCommit:'a'.repeat(40),entryPath:'index.html',files};
});
const shell='<!doctype html><html><head><meta charset="utf-8"><title>RUNNING</title></head><body><pre id="result">RUNNING</pre><script type="module" src="/fixture.js"></script></body></html>';
const fixture="import {createReleaseStorage} from '/src/persistence/release-storage.js';\nconst assert=(ok,msg)=>{if(!ok)throw Error(msg);};\nconst baseUrl=location.origin+'/',publicEntryUrl=baseUrl+'releases/latest/index.html';\nconst storage=createReleaseStorage({baseUrl});\nconst header='X-Deadworld-Release-Download',permit='X-Deadworld-Release-Install';\nconst urlOf=(m,path)=>baseUrl+'release-content/'+m.releaseId+'/'+path;\nlet frame,calls=[];\nasync function run(){\n  assert(location.hostname==='127.0.0.1'&&location.search==='?isolated-test','Disposable fixture only');\n  const [a,b,c]=await (await fetch('/fixture-manifests.json')).json();\n  assert(!await storage.getInstalled(a.releaseId),'Restart fixture server for fresh origin');\n  await navigator.serviceWorker.register('/release-storage-worker.js',{type:'module',scope:baseUrl,updateViaCache:'none'});\n  await navigator.serviceWorker.ready;\n  if(!navigator.serviceWorker.controller)await new Promise((resolve,reject)=>{\n    const timer=setTimeout(()=>reject(Error('No controller')),10000);\n    const check=()=>{if(navigator.serviceWorker.controller){clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',check);resolve();}};\n    navigator.serviceWorker.addEventListener('controllerchange',check);check();\n  });\n  async function install(m,{spoof=false,cancel=false}={}){\n    calls=[];const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),10000);\n    try{return await storage.install(m,{signal:abort.signal,fetchFile:async(file,{url,signal,headers})=>{\n      assert(navigator.serviceWorker.controller,'Not worker controlled');\n      assert(headers[header]==='1'&&headers[permit],'Missing permit');\n      calls.push(file.path);\n      if(spoof)assert((await frame.contentWindow.fetch(url,{headers,signal,cache:'no-store'})).status===503,'Game used download permit');\n      const response=await fetch(url,{headers,signal,redirect:'error',cache:'no-store'});\n      assert(response.status===200,'Origin download failed: '+response.status);\n      if(cancel)abort.abort();\n      return response;\n    }});}finally{clearTimeout(timer);}\n  }\n  const ha=await install(a);\n  assert(calls.join(',')==='data.txt,index.html','First install');\n  const pin=await storage.pin(ha,{publicEntryUrl});\n  frame=document.createElement('iframe');\n  await new Promise((resolve,reject)=>{\n    const timer=setTimeout(()=>reject(Error('Activation timeout')),10000);\n    frame.onload=()=>{clearTimeout(timer);resolve();};\n    frame.src=pin.entryUrl;document.body.append(frame);\n  });\n  assert(frame.contentWindow.location.href===publicEntryUrl,'Wrong public URL');\n  assert(await (await frame.contentWindow.fetch(urlOf(a,'data.txt'))).text()==='A','Game A unavailable');\n  await install(b,{spoof:true});\n  assert(calls.join(',')==='data.txt','Changed release did not reuse');\n  assert(await (await frame.contentWindow.fetch(urlOf(a,'data.txt'))).text()==='A','Active game changed');\n  assert((await frame.contentWindow.fetch(urlOf(b,'data.txt'))).status===503,'Cross release access');\n  await install(b);assert(!calls.length,'Unchanged redownloaded');\n  assert((await fetch(urlOf(b,'data.txt'),{headers:{[header]:'1'}})).status===503,'Missing permit bypass');\n  let cancelled=false;\n  try{await install(c,{cancel:true});}catch(error){cancelled=error.code==='cancelled';}\n  assert(cancelled&&!(await storage.getInstalled(c.releaseId)),'Cancelled commit');\n  assert((await storage.getLastVerified()).releaseId===b.releaseId,'Previous lost');\n  await install(c);assert((await storage.getInstalled(c.releaseId)).releaseId===c.releaseId,'Retry failed');\n  frame.remove();document.querySelector('#result').textContent='PASS: native worker and Web Locks, first/update/reuse, live pin, spoof, cancel/retry';document.title='PASS';\n}\nrun().catch(error=>{document.querySelector('#result').textContent='FAIL: '+error.stack;document.title='FAIL';});\n";
const allowed=new Set(['/release-storage-worker.js','/src/persistence/release-storage.js','/src/persistence/sha256.js']);
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  const send=(status,type,body)=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body);};
  try{
    if(path==='/releases/latest/index.html')return send(200,'text/html; charset=utf-8',shell);
    if(path==='/fixture.js')return send(200,'text/javascript; charset=utf-8',fixture);
    if(path==='/fixture-manifests.json')return send(200,'application/json',JSON.stringify(manifests));
    if(allowed.has(path))return send(200,'text/javascript; charset=utf-8',await readFile(resolve(root,'.'+path)));
    if(originFiles.has(path)){
      if(req.headers['x-deadworld-release-download']!=='1'||!req.headers['x-deadworld-release-install'])return send(403,'text/plain','Download headers required');
      return send(200,'text/plain',originFiles.get(path));
    }
    return send(404,'text/plain','Not found');
  }catch(error){return send(500,'text/plain',error.message);}
});
server.listen(0,'127.0.0.1',()=>console.log('Open http://127.0.0.1:'+server.address().port+'/releases/latest/index.html?isolated-test'));
