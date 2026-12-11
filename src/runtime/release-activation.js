import { gameReleaseBase } from './game-release-management.js';
const result=(ok,reason)=>Object.freeze({ok,...(reason?{reason}:{})});

// The worker binds activation to the actual controlled window client, not a token.
export async function acknowledgeReleaseActivation({
  documentBaseUrl=globalThis.document?.baseURI,location=globalThis.location,
  serviceWorker=globalThis.navigator?.serviceWorker,timeoutMs=30000,attempts=2
}={}) {
  const baseUrl=gameReleaseBase(documentBaseUrl,location?.href);
  if(!baseUrl)return result(true); // Raw source.
  const releaseId=/\/release-content\/([a-f0-9]{64})\/$/.exec(new URL(documentBaseUrl).pathname)[1];
  const historical=new URL(location.href).pathname===new URL('releases/'+releaseId+'/index.html',baseUrl).pathname;
  if(typeof MessageChannel!=='function')return result(false,'unavailable');
  const expectedWorker=new URL('release-storage-worker.js',baseUrl).href;
  for(let attempt=0;attempt<attempts;attempt++){
    const worker=serviceWorker?.controller;
    if(!worker||worker.scriptURL!==expectedWorker)return result(false,'routing');
    const channel=new MessageChannel();
    let timer;
    try {
      const response=await new Promise((resolve,reject)=>{
        timer=setTimeout(()=>reject(Error('timeout')),timeoutMs);
        channel.port1.onmessage=event=>resolve(event.data);
        worker.postMessage({type:'deadworld-release-activated-v3'},[channel.port2]);
      });
      if(serviceWorker.controller!==worker)continue;
      if(response?.type!=='deadworld-release-activation-result-v3')return result(false,'routing');
      if(response.ok!==true)return result(false,response.reason||'routing');
      if(response.releaseId!==releaseId ||
        !(historical?response.intent==='historical':['latest','offline'].includes(response.intent)) ||
        (response.intent==='latest'?(!Number.isSafeInteger(response.generation)||response.generation<=0):response.generation!==null))
        return result(false,'routing');
      return Object.freeze({ok:true,releaseId,intent:response.intent,generation:response.generation});
    } catch {
      // Retry a lost response; durable binding makes the request idempotent.
    } finally {clearTimeout(timer);channel.port1.close();channel.port2.close();}
  }
  return result(false,'unavailable');
}
