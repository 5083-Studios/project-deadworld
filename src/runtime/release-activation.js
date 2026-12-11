// This module is part of the immutable game inventory, not the launcher shell.
const route=/\/releases\/([a-f0-9]{64})\/index\.html$/;
const result=(ok,reason)=>Object.freeze({ok,...(reason?{reason}:{})});

export async function acknowledgeReleaseActivation({
  location=globalThis.location,serviceWorker=globalThis.navigator?.serviceWorker,
  timeoutMs=30000,attempts=2
}={}) {
  const match=route.exec(location?.pathname??'');
  if(!match) return result(true); // Raw-source development.
  const url=new URL(location.href);
  if(!url.searchParams.get('dw-pin')) return result(false,'routing');
  if(typeof MessageChannel!=='function')return result(false,'unavailable');
  const expectedWorker=new URL('../../release-storage-worker.js',url).href;
  for(let attempt=0;attempt<attempts;attempt++) {
    const worker=serviceWorker?.controller;
    if(!worker || worker.scriptURL!==expectedWorker) return result(false,'routing');
    const channel=new MessageChannel();
    let timer;
    try {
      const response=await new Promise((resolve,reject)=>{
        timer=setTimeout(()=>reject(Error('timeout')),timeoutMs);
        channel.port1.onmessage=event=>resolve(event.data);
        worker.postMessage({type:'deadworld-release-activated-v2'},[channel.port2]);
      });
      if(response?.type!=='deadworld-release-activation-result-v2') return result(false,'routing');
      if(response.ok!==true) return result(false,response.reason||'routing');
      if(response.releaseId!==match[1] || !['latest','historical','offline'].includes(response.intent) ||
        (response.intent==='latest' ? !Number.isSafeInteger(response.generation)||response.generation<=0 :
          response.generation!==null)) return result(false,'routing');
      return Object.freeze({ok:true,releaseId:response.releaseId,intent:response.intent,generation:response.generation});
    } catch {
      // A lost reply may follow a durable write. Retry the same actual client;
      // the worker decides idempotence and generation ordering.
    } finally {
      clearTimeout(timer);channel.port1.close();channel.port2.close();
    }
  }
  return result(false,'unavailable');
}
