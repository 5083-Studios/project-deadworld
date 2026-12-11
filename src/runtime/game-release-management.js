// Runtime-owned, menu-only release management. Persistence remains the state owner.
const HEX=/^[a-f0-9]{64}$/;
const failure=(code)=>Object.assign(new Error('Release management unavailable'),{code});
const reason=error=>typeof error?.code==='string'?error.code:'unavailable';

// The stable entry uses a trusted immutable document base, not the public URL.
export function gameReleaseBase(documentBaseUrl,locationUrl) {
  if(!documentBaseUrl||!locationUrl)return null;
  const base=new URL(documentBaseUrl),page=new URL(locationUrl);
  if(base.origin!==page.origin)return null;
  const stable=/^(.*\/)release-content\/([a-f0-9]{64})\/$/.exec(base.pathname);
  if(stable) {
    const [,prefix,id]=stable;
    if(page.pathname!==prefix+'releases/latest/index.html'&&
      page.pathname!==prefix+'releases/'+id+'/index.html')return null;
    return new URL(prefix,page.origin).href;
  }
  return null;
}

export function createGameReleaseManagement({documentBaseUrl,locationUrl,createStorage,
  canManage=()=>true}={}) {
  const baseUrl=gameReleaseBase(documentBaseUrl,locationUrl);
  if(!baseUrl)return null; // Raw-source development: no installed release to manage.
  let storage=null,removing=false;
  function getStorage() {
    if(!canManage())throw failure('routing');
    storage??=createStorage({baseUrl});
    if(typeof storage?.listRetainedReleases!=='function'||typeof storage?.removeHistorical!=='function')
      throw failure('incompatible');
    return storage;
  }
  return Object.freeze({
    // Presence is a UI hint only. The detailed listing and removal still
    // use authoritative storage operations; do not infer verified bytes.
    async hasHistoricalRetention() {
      try {
        const adapter=getStorage();
        if(typeof adapter.hasHistoricalRetention==='function'){
          const present=await adapter.hasHistoricalRetention();
          if(typeof present!=='boolean')throw failure('integrity');
          return present;
        }
        // Transitional fallback until the fast metadata query is integrated.
        const records=await adapter.listRetainedReleases();
        if(!Array.isArray(records)||records.some(record=>typeof record?.historical!=='boolean'))
          throw failure('integrity');
        return records.some(record=>record.historical);
      } catch(error){throw failure(reason(error));}
    },
    async listRetainedReleases() {
      try {
        const records=await getStorage().listRetainedReleases();
        if(!Array.isArray(records))throw failure('integrity');
        const ids=new Set(),historical=[];
        for(const record of records) {
          if(typeof record?.releaseId!=='string'||!HEX.test(record.releaseId)||
            typeof record.historical!=='boolean'||typeof record.latest!=='boolean'||
            typeof record.installed!=='boolean'||ids.has(record.releaseId)||
            (record.bytesTotal!==null&&(!Number.isSafeInteger(record.bytesTotal)||record.bytesTotal<0)))
            throw failure('integrity');
          ids.add(record.releaseId);
          if(record.historical)historical.push(Object.freeze({
            releaseId:record.releaseId,historical:true,latest:record.latest,
            installed:record.installed,bytesTotal:record.bytesTotal
          }));
        }
        return Object.freeze(historical);
      } catch(error) {
        // Never turn a failed query into an empty list: UI must report it.
        throw failure(reason(error));
      }
    },
    async removeHistorical(releaseId) {
      if(typeof releaseId!=='string'||!HEX.test(releaseId))
        return Object.freeze({ok:false,reason:'invalid-manifest'});
      if(removing)return Object.freeze({ok:false,reason:'routing'});
      removing=true;
      try {
        // Confirmation is a UI precondition; storage rechecks protection under
        // its deployment lock. No launcher readiness or navigation is touched.
        const result=await getStorage().removeHistorical(releaseId);
        if(result?.releaseId!==releaseId||!['removed','eligible','retained'].includes(result.status))
          throw failure('integrity');
        return Object.freeze({ok:true,releaseId,status:result.status});
      } catch(error) {
        return Object.freeze({ok:false,reason:reason(error)});
      } finally {removing=false;}
    }
  });
}
