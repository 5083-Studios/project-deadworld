// Input-local, bounded trace for the diagnostic branch. No shared profiler,
// no absolute world coordinates, no persistence/network, no collection without opt-in.
export function createSwingTrace({releaseId=null,userAgent=null,limit=9000,download=downloadSwingTrace}={}) {
  if(!Number.isInteger(limit)||limit<1||limit>9000)throw new RangeError('Invalid trace limit');
  let active=null, rows=[], omitted=0, sessionNumber=0, priorTime=null, ended=false;
  function snapshot(){
    return sessionNumber?{schemaVersion:2,kind:'deadworld-locomotion',iteration:'controller-pointing-5',releaseId,userAgent,
      exportedAt:new Date().toISOString(),session:sessionNumber,ended,limit,omitted,
      thresholds:{neutral:.12,noiseSpeedMps:.04,maxSpeedMps:5,maxGapMs:100,lateralScale:1.5,aimMinHorizontal:.45,aimConfidencePower:2,lateralEnergyTimeSeconds:.25,aimMinAgreement:.25,sprintEnterMps:6,sprintExitMps:5.3,sprintStrokeM:.60,sprintTurnHoldMs:380,sprintAgreementDeg:25,sprintCandidateToleranceDeg:12},frames:rows.slice()}:null;
  }
  function exportTrace(){
    const report=snapshot();
    if(!report)return false;
    try{download(report);return true;}
    catch(error){console.warn('[Deadworld locomotion] Download blocked; use locomotionSnapshot()',error);return false;}
  }
  function beginFrame(session,time){
    if(active!==session){
      if(active)return null;
      active=session;rows=[];omitted=0;priorTime=null;ended=false;sessionNumber++;
      const end=()=>{
        session.removeEventListener('end',end);
        if(active!==session)return;
        active=null;ended=true;
        exportTrace();
      };
      session.addEventListener('end',end,{once:true});
    }
    const intervalMs=priorTime===null?null:time-priorTime;priorTime=time;
    if(rows.length===limit){omitted++;return null;}
    const row={timeMs:time,intervalMs,visibility:session.visibilityState,status:'callback'};
    rows.push(row);
    return row;
  }
  return {beginFrame,snapshot,exportTrace};
}

function downloadSwingTrace(report){
  const blob=new Blob([JSON.stringify(report)],{type:'application/json'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  try{
    link.href=url;link.download='deadworld-locomotion-'+report.exportedAt.replace(/[:.]/g,'-')+'.json';
    document.body.appendChild(link);link.click();
  }finally{
    link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
}
