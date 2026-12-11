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
  if(!releaseManagement)return {refresh:async()=>{},busy:()=>false};
  const doc=panel.ownerDocument;
  const make=(tag,text='')=>{const el=doc.createElement(tag);el.textContent=text;return el;};
  const group=make('fieldset');group.className='character-properties';group.hidden=true;
  group.append(make('legend','Purge old versions'),
    make('p','Remove deliberately retained historical versions. Saved games, presets and settings are preserved. Files still in use or needed by other releases may remain.'));
  const list=make('div');list.className='purge-release-list';
  const all=make('button','Purge all');all.type='button';
  group.append(list,all);
  // Keep feedback visible even when the final removal hides the group.
  const status=make('div');status.className='purge-release-status';status.setAttribute('role','status');
  panel.append(group,status);
  let records=[],working=false,known=false,stale=true,buttons=[];
  function setBusy(value) {
    working=value;
    for(const button of [...buttons,all])button.disabled=value||stale;
    onBusy(value);
  }
  function render() {
    const restoreFocus=list.contains(doc.activeElement)||doc.activeElement===all;
    list.replaceChildren();buttons=[];
    group.hidden=!known||records.length===0;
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
    all.disabled=working||stale;
    if(restoreFocus) {
      // When the final historical record disappears, move focus to the
      // remaining Settings group rather than a hidden or removed control.
      const next=group.hidden?panel.querySelector('input'):buttons[0]||all;
      next?.focus();
    }
  }
  async function read() {
    try {
      const result=await releaseManagement.listRetainedReleases();
      records=result.filter(record=>record.historical);
      known=true;stale=false;render();return true;
    } catch(error) {
      stale=true;render();status.append(make('p','Unable to refresh historical versions. '+reasonText(error?.code)));return false;
    }
  }
  async function refresh() {
    if(working)return;
    status.replaceChildren();setBusy(true);
    try {await read();}finally{setBusy(false);}
  }
  async function purge(ids) {
    if(working||stale||group.hidden||!ids.length)return;
    const selection=ids.filter(id=>records.some(record=>record.releaseId===id));
    if(!selection.length)return;
    if(!confirmPurge('Purge '+(selection.length===1?'this historical version?':selection.length+' historical versions?')+
      ' Saved games, presets and settings are preserved. Protected files may remain.'))return;
    setBusy(true);status.replaceChildren();
    try {
      for(const id of selection) {
        let result;
        try {result=await releaseManagement.removeHistorical(id);}
        catch(error){result={ok:false,reason:error?.code};}
        const message=result?.ok&&outcomes[result.status]?outcomes[result.status]:
          'Purge failed. '+reasonText(result?.reason);
        status.append(make('p',id+': '+message));
      }
      await read();
    }finally{setBusy(false);}
  }
  all.onclick=()=>purge(records.map(record=>record.releaseId));
  return {refresh,busy:()=>working};
}
