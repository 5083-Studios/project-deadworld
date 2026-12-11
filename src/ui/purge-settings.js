// UI-only presentation; Runtime owns commands and Persistence owns release state.
const removalReasons={
  network:'Network unavailable.',integrity:'Release data failed verification.',
  quota:'Browser storage is full.',unavailable:'Release storage unavailable.',
  incompatible:'Release storage is incompatible.',routing:'Release management is not available now.',
  cancelled:'Operation cancelled.','invalid-manifest':'Invalid release identity.'
};
const reasonText=reason=>removalReasons[reason]||'Unexpected release storage error.';
const outcomes={
  removed:'Historical retention removed; no committed installation remains.',
  eligible:'Historical retention removed; unused files are eligible for cleanup.',
  retained:'Historical retention removed; protected files are still needed.'
};

export function initializePurgeSettings({panel,releaseManagement,onBusy=()=>{},confirmPurge=message=>window.confirm(message)}) {
  if(!releaseManagement)return {refresh:async()=>{},close:()=>{},busy:()=>false};
  const doc=panel.ownerDocument;
  const make=(tag,text='')=>{const el=doc.createElement(tag);el.textContent=text;return el;};
  const group=make('fieldset');group.className='character-properties';group.hidden=true;
  group.append(make('legend','Purge old versions'),
    make('p','Remove deliberately retained historical versions. Saved games, presets and settings are preserved. Files still in use or needed by other releases may remain.'));
  const list=make('div');list.className='purge-release-list';
  const all=make('button','Purge all');all.type='button';all.disabled=true;
  const loading=make('p');loading.setAttribute('role','status');loading.hidden=true;
  const status=make('div');status.className='purge-release-status';status.setAttribute('role','status');
  group.append(list,all,loading,status);panel.append(group);
  let records=[],working=false,stale=true,buttons=[],presence=null,visit=0,opened=false,shown=false;
  // Presence is an advisory hint only; destructive controls require a fresh detailed list.
  const prefetch=Promise.resolve().then(()=>releaseManagement.hasHistoricalRetention()).then(value=>{
    if(visit===0)presence=value;
  },()=>{});
  function render() {
    const restoreFocus=list.contains(doc.activeElement)||doc.activeElement===all;
    list.replaceChildren();buttons=[];
    group.hidden=!shown;
    for(const record of records) {
      const row=make('div');row.className='purge-release-row';
      const label=make('span',record.releaseId+(record.latest?' (also latest)':'')+
        (record.installed?'':' (files unavailable)'));
      const button=make('button','Purge');button.type='button';
      button.setAttribute('aria-label','Purge historical version '+record.releaseId);
      button.onclick=()=>purge([record.releaseId]);
      button.disabled=working||stale;
      buttons.push(button);row.append(label,button);list.append(row);
    }
    all.disabled=working||stale||!records.length;
    if(restoreFocus)(buttons.find(button=>!button.disabled)||panel.querySelector('input'))?.focus();
  }
  function setBusy(value) {
    working=value;
    for(const button of buttons)button.disabled=value||stale;
    all.disabled=value||stale||!records.length;
    onBusy(value);
  }
  function loadingText(message) {
    loading.textContent=message;loading.hidden=!message;
  }
  async function read(session) {
    loadingText('Loading historical versions…');
    try {
      const result=await releaseManagement.listRetainedReleases();
      if(!opened||session!==visit)return;
      records=result.filter(record=>record.historical);
      presence=records.length>0;stale=false;
      if(records.length)shown=true;
      render();
      loadingText(records.length?'':'No retained historical versions.');
    } catch(error) {
      if(!opened||session!==visit)return;
      stale=true;shown=true;render();loadingText('');
      status.append(make('p','Unable to refresh historical versions. '+reasonText(error?.code)));
    }
  }
  async function refresh() {
    if(working)return;
    const session=++visit;opened=true;
    status.replaceChildren();records=[];stale=true;shown=presence!==false;
    render();loadingText('Checking for historical versions…');
    try {
      const exists=await releaseManagement.hasHistoricalRetention();
      if(!opened||session!==visit)return;
      presence=exists;
      if(!exists){shown=false;render();loadingText('');return;}
      shown=true;render();await read(session);
    } catch(error) {
      if(!opened||session!==visit)return;
      presence=null;shown=true;render();loadingText('');
      status.append(make('p','Unable to check historical versions. '+reasonText(error?.code)));
    }
  }
  function close() {
    opened=false;++visit;
    status.replaceChildren();loadingText('');
  }
  async function purge(ids) {
    if(!opened||working||stale||group.hidden||!ids.length)return;
    const selection=ids.filter(id=>records.some(record=>record.releaseId===id));
    if(!selection.length)return;
    if(!confirmPurge('Purge '+(selection.length===1?'this historical version?':selection.length+' historical versions?')+
      ' Saved games, presets and settings are preserved. Protected files may remain.'))return;
    setBusy(true);const session=visit;
    try {
      for(const id of selection) {
        let result;
        try {result=await releaseManagement.removeHistorical(id);}
        catch(error){result={ok:false,reason:error?.code};}
        const message=result?.ok&&outcomes[result.status]?outcomes[result.status]:
          'Purge failed. '+reasonText(result?.reason);
        status.append(make('p',id+': '+message));
      }
      await read(session);
    }finally{setBusy(false);}
  }
  all.onclick=()=>purge(records.map(record=>record.releaseId));
  return {refresh,close,busy:()=>working,prefetch};
}
