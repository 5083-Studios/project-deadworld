// Presentation only. Runtime owns checking, installation and navigation.
const messages={
  checking:'Checking for the latest game version…',
  downloading:'Downloading game files…',
  verifying:'Verifying game files…',
  'awaiting-continue':'Game files verified. Ready to play.',
  ready:'Game files verified. Opening main menu…',
  error:'Unable to load the game.',
  'offline-available':'A verified local version is available. It is not confirmed as the latest.'
};
const reasons={
  network:'Network request failed. Check your connection and retry.',
  'invalid-manifest':'The release information is invalid.',
  integrity:'Game files failed integrity verification.',
  quota:'Not enough browser storage is available.',
  cancelled:'Download cancelled.',
  unavailable:'Required browser features or game files are unavailable.',
  incompatible:'This release is incompatible.',
  routing:'The verified game could not be opened.'
};
const versions={'current':'Your game is up to date.','new-version':'New game version detected.',
  'first-install':'First installation.','repair':'Repairing local game files.'};
const valid=n=>Number.isFinite(n)&&n>=0;
function bytes(n) {
  if(!valid(n))return '—';
  const units=['B','KB','MB','GB','TB'];let i=0;
  while(n>=1000&&i<units.length-1){n/=1000;i++;}
  return n.toFixed(i?1:0)+' '+units[i];
}
function duration(n) {
  if(!Number.isFinite(n)||n<0)return 'Calculating…';
  n=Math.ceil(n);
  return n>=3600?Math.floor(n/3600)+'h '+Math.ceil(n%3600/60)+'m':
    n>=60?Math.floor(n/60)+'m '+n%60+'s':n+'s';
}
export function releasePresentation(snapshot={}) {
  const {phase,bytesDone,bytesTotal,networkBytesDone,networkBytesTotal,downloadBytesPerSecond}=snapshot;
  const active=['checking','downloading','verifying'].includes(phase);
  const known=valid(bytesDone)&&valid(bytesTotal)&&bytesTotal>0;
  const percent=known?Math.min(100,Math.floor(bytesDone/bytesTotal*100)):['ready','awaiting-continue'].includes(phase)?100:null;
  const transfer=phase==='downloading'&&valid(downloadBytesPerSecond)&&downloadBytesPerSecond>0;
  const eta=transfer&&valid(networkBytesDone)&&valid(networkBytesTotal)&&networkBytesDone<=networkBytesTotal?
    (networkBytesTotal-networkBytesDone)/downloadBytesPerSecond:null;
  const historical=snapshot.selectionMode==='historical';
  const offlineReady=['ready','awaiting-continue'].includes(phase)&&snapshot.onlineVerified===false;
  const offline=phase==='offline-available'||offlineReady;
  let status=messages[phase]||'Checking game version…';
  if(phase==='checking')status=historical?'Checking the selected historical release…':
    snapshot.selectionMode==='latest'?messages.checking:'Checking game version…';
  if(historical&&phase==='offline-available')status='The selected historical release is available locally. Online verification failed.';
  if(historical&&phase==='awaiting-continue')status='Selected historical release verified. Ready to play.';
  if(historical&&phase==='ready')status='Selected historical release verified. Opening main menu…';
  if(offlineReady)status=(historical?'Selected historical release verified locally. Offline mode.':
    'Local release verified. Offline mode; not confirmed as the latest.')+
    (phase==='ready'?' Opening main menu…':' Ready to play.');
  let version=versions[snapshot.versionStatus]||'';
  if(snapshot.versionStatus==='current')version=historical?'Selected release is installed and verified.':
    snapshot.latestConfirmed===true&&snapshot.onlineVerified===true?versions.current:'';
  if(historical&&snapshot.versionStatus==='new-version')version='';
  if(offline)version='';
  return {status,percent,active,
    requested:historical&&typeof snapshot.requestedReleaseId==='string'?snapshot.requestedReleaseId:'',
    offlineLabel:historical?'Launch selected release offline':'Launch verified local version offline',
    continueLabel:offlineReady?'CONTINUE OFFLINE':'CONTINUE',
    verified:known?bytes(Math.min(bytesDone,bytesTotal))+' / '+bytes(bytesTotal)+' verified':'',
    speed:transfer?bytes(downloadBytesPerSecond)+'/s':'—',
    eta:phase==='downloading'?duration(eta===null?NaN:eta):'—',
    version,
    release:typeof snapshot.releaseId==='string'?snapshot.releaseId:'',
    detail:typeof snapshot.message==='string'?snapshot.message:'',
    error:snapshot.reason?(reasons[snapshot.reason]||'An unexpected loading error occurred.'):'',
    retry:phase==='error'||phase==='offline-available',offline:phase==='offline-available',canContinue:phase==='awaiting-continue'};
}
// createLauncher receives the snapshot callback and returns runtime commands.
// Optional telemetry fields are proposed in issue #7; absent values remain unknown.
export function initializeReleaseLoading({root,createLauncher}) {
  const doc=root.ownerDocument;
  const make=(tag,cls,text='')=>{const e=doc.createElement(tag);e.className=cls;e.textContent=text;return e;};
  const panel=make('section','release-loading');
  const heading=make('h1','release-loading-title','Game launcher');
  const status=make('p','release-loading-status');
  status.setAttribute('role','status');
  const bar=make('progress','release-loading-progress');bar.max=100;
  bar.setAttribute('aria-label','Verified game files');
  const count=make('p','release-loading-count');
  const speed=make('p','release-loading-speed');
  const eta=make('p','release-loading-eta');
  const version=make('p','release-loading-version');
  const release=make('p','release-loading-id');
  const detail=make('p','release-loading-detail');
  const error=make('p','release-loading-error');error.setAttribute('role','alert');
  const requested=make('p','release-loading-id');
  const actions=make('div','release-loading-actions');
  const retry=make('button','','Retry'),offline=make('button','','Launch verified local version'),cancel=make('button','','Cancel');
  const proceed=make('button','release-loading-continue','CONTINUE');
  for(const button of [retry,offline,cancel,proceed])button.type='button';
  actions.append(retry,offline,cancel,proceed);
  panel.append(heading,status,bar,count,speed,eta,version,release,detail,error,requested,actions);
  root.replaceChildren(panel);
  let disposed=false,continuing=false;
  function render(snapshot) {
    if(disposed)return;
    const view=releasePresentation(snapshot);
    status.textContent=view.status;
    if(view.percent===null)bar.removeAttribute('value');else bar.value=view.percent;
    bar.hidden=!view.active&&!['ready','awaiting-continue'].includes(snapshot.phase);
    count.textContent=view.verified+(view.percent===null?'':' · '+view.percent+'%');
    count.hidden=bar.hidden;
    speed.textContent='Download speed: '+view.speed;
    eta.textContent='Estimated download time remaining: '+view.eta;
    speed.hidden=eta.hidden=snapshot.phase!=='downloading';
    version.textContent=view.version;release.textContent=view.release?'Release: '+view.release:'';
    detail.textContent=view.detail;error.textContent=view.error;
    requested.textContent=view.requested?'Selected historical release: '+view.requested:'';
    offline.textContent=view.offlineLabel;proceed.textContent=view.continueLabel;
    for(const e of [version,release,detail,error,requested])e.hidden=!e.textContent;
    retry.hidden=!view.retry;offline.hidden=!view.offline;cancel.hidden=!view.active;
    proceed.hidden=!view.canContinue;
    proceed.disabled=continuing;
  }
  render({phase:'checking'});
  const launcher=createLauncher(render);
  const invoke=command=>{try{Promise.resolve(command()).catch(()=>render({phase:'error',reason:'unavailable'}));}
    catch{render({phase:'error',reason:'unavailable'});}};
  retry.onclick=()=>invoke(()=>launcher.retry());
  offline.onclick=()=>invoke(()=>launcher.launchOffline());
  cancel.onclick=()=>launcher.cancel();
  proceed.onclick=async()=>{
    if(disposed||proceed.hidden||continuing)return;
    continuing=true;proceed.disabled=true;
    try {await launcher.continueLaunch();}
    catch {render({phase:'error',reason:'unavailable'});}
    finally {continuing=false;proceed.disabled=false;}
  };
  invoke(()=>launcher.check());
  return {dispose(){if(disposed)return;disposed=true;launcher.cancel();retry.onclick=offline.onclick=cancel.onclick=proceed.onclick=null;panel.remove();}};
}
