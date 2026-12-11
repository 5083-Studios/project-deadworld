import { encodePreset, decodePreset } from './sandbox-presets.js';
import { initializeMenuAudio } from './menu-audio.js';

const prefix='deadworld.sandbox.preset.v1:';
const el=id=>document.getElementById(id);
export function initializeStartupMenu({schema,runtime}) {
  const menu=el('startup-menu'), home=el('startup-home'), options=el('startup-options');
  const ready=el('startup-ready'), proceed=el('continue-menu');
  menu.hidden=true;menu.inert=true;ready.hidden=true;
  let menuAudio=null;
  const fields=el('sandbox-fields'), feedback=el('startup-feedback'), character=el('startup-character');
  const start=el('start-game'), name=el('preset-name'), saved=el('preset-list'), file=el('preset-file');
  const play=el('play-game'), unit=el('height-unit'), cm=el('height-cm'), ft=el('height-ft'), inch=el('height-in');
  const metric=el('height-metric'), imperial=el('height-imperial');
  const scenario=el('startup-scenario'), date=el('start-date'), time=el('start-time');
  const firstDay=Date.UTC(1991,0,1), dayMs=86400000;
  const dates=Array.from({length:365},(_,i)=>new Date(firstDay+i*dayMs).toISOString().slice(0,10));
  const times=Array.from({length:96},(_,i)=>String(Math.floor(i/4)).padStart(2,'0')+':'+String(i%4*15).padStart(2,'0'));
  for(const value of times) {
    const option=document.createElement('option');
    option.value=value;
    const hour=Number(value.slice(0,2));
    option.textContent=(hour%12||12)+value.slice(2)+(hour<12?' AM':' PM');
    time.append(option);
  }
  date.value='1991-08-17';time.value='09:00';
  function readScenario() {
    if(!dates.includes(date.value)||!times.includes(time.value))
      throw Error('Select a date in 1991 and a valid quarter-hour time (UTC).');
    return {date:date.value,time:time.value};
  }
  el('random-date').onclick=()=>{date.value=dates[Math.floor(Math.random()*dates.length)];report('');};
  el('random-time').onclick=()=>{time.value=times[Math.floor(Math.random()*times.length)];report('');};
  const inputs=new Map(), groups=[];
  const navigation=document.createElement('nav');navigation.className='sandbox-navigation';
  navigation.setAttribute('aria-label','Sandbox categories');
  const panels=document.createElement('div');panels.className='sandbox-panels';
  fields.append(navigation,panels);
  function selectGroup(selected) {
    panels.scrollTop=0;
    for(const group of groups) {
      const active=group===selected;
      group.panel.hidden=!active;
      group.button.setAttribute('aria-pressed',String(active));
    }
  }
  let importing=false, starting=false;
  const report=message=>{feedback.textContent=message;};
  // Keep delivery warnings independent of transient sandbox feedback.
  const activationWarning=document.createElement('p');
  activationWarning.setAttribute('role','alert');
  activationWarning.hidden=true;
  feedback.after(activationWarning);
  window.addEventListener('deadworld-release-activation-failed',()=>{
    activationWarning.textContent='The game opened, but release activation could not be recorded. Previous release retention is not confirmed to have changed. You can still play.';
    activationWarning.hidden=false;
  });
  // UI draft only; Runtime owns the finalized character. Preserve the canonical
  // value when switching presentation units without editing the displayed fields.
  let heightMeters=1.75, heightUnit='metric', displayed=[];
  function readHeight() {
    const values=heightUnit==='metric'?[cm.value]:[ft.value,inch.value];
    if(values.every((v,i)=>v===displayed[i]))return heightMeters;
    const feet=ft.valueAsNumber, inches=inch.valueAsNumber;
    if(heightUnit==='imperial' && (!Number.isInteger(feet)||feet<0||!Number.isFinite(inches)||inches<0||inches>=12))
      throw Error('Enter whole feet and inches from 0 to less than 12.');
    const value=heightUnit==='metric'?cm.valueAsNumber/100:(feet*12+inches)*0.0254;
    if(!Number.isFinite(value)||value<=0)throw Error('Enter a positive, finite height.');
    return value;
  }
  function renderHeight() {
    unit.value=heightUnit;
    metric.hidden=heightUnit!=='metric';imperial.hidden=heightUnit!=='imperial';
    if(heightUnit==='metric') {
      cm.value=String(heightMeters*100);displayed=[cm.value];
    } else {
      const total=heightMeters/0.0254, feet=Math.floor(total/12);
      ft.value=String(feet);inch.value=String(total-feet*12);
      displayed=[ft.value,inch.value];
    }
  }
  unit.onchange=()=>{
    try {heightMeters=readHeight();heightUnit=unit.value;renderHeight();report('');}
    catch(error){unit.value=heightUnit;report(error.message);}
  };
  el('random-height').onclick=()=>{
    // Provisional UI suggestion range, not a character validity restriction.
    heightMeters=(150+Math.floor(Math.random()*51))/100;
    renderHeight();report('');
  };
  renderHeight();
  function resetButton(label,accessibleLabel,onReset) {
    const button=document.createElement('button');
    button.type='button';button.textContent=label;button.className='sandbox-reset';button.title=accessibleLabel;
    button.setAttribute('aria-label',accessibleLabel);
    button.onclick=onReset;
    return button;
  }
  for(const group of schema.definitions) {
    // Debug is a runtime-controlled startup default, not a player-facing category.
    if(group.id==='debug')continue;
    const fieldset=document.createElement('fieldset'), legend=document.createElement('legend');
    legend.textContent=group.label;fieldset.append(legend);
    fieldset.id='sandbox-group-'+group.id;
    const tab=document.createElement('button');tab.type='button';tab.textContent=group.label;
    tab.setAttribute('aria-controls',fieldset.id);
    const entry={button:tab,panel:fieldset};groups.push(entry);
    tab.onclick=()=>selectGroup(entry);
    const groupRow=document.createElement('div');groupRow.className='sandbox-group-row';
    groupRow.append(tab,resetButton('↺','Reset group to defaults: '+group.label,()=>{
      for(const field of [...group.options,...group.subgroups.flatMap(subgroup=>subgroup.options)]) applyField(field.id,field.default);
      report('Reset '+group.label+' to defaults.');
    }));
    navigation.append(groupRow);
    function renderField(field,parent,scope) {
      const row=document.createElement('div'), label=document.createElement('label');
      row.className='sandbox-field';
      const input=document.createElement(field.type==='select'?'select':'input');
      input.id='sandbox-'+field.id;label.htmlFor=input.id;
      label.textContent=field.label+(field.units?' ('+field.units+')':'');
      const description=document.createElement('small');description.id=input.id+'-description';description.textContent=field.description;
      description.className='sandbox-description';
      label.title=field.description;input.title=field.description;
      const control=document.createElement('div');control.className='sandbox-control';
      input.setAttribute('aria-describedby',description.id);
      if(field.type==='boolean') {
        input.type='checkbox';
        const state=document.createElement('span');
        const update=()=>{state.textContent=input.checked?'On':'Off';};
        input.addEventListener('change',update);
        control.append(input,state);
        inputs.set(field.id,{field,input,update});
      } else {
        if(field.type==='select') for(const choice of field.choices) {
          const option=document.createElement('option');option.value=choice.value;option.textContent=choice.label;input.append(option);
        } else if(field.type==='number' || field.type==='slider') {
          input.type=field.type==='slider'?'range':'number';input.required=true;input.step=String(field.step??'any');
          if(field.min!==undefined)input.min=String(field.min);
          if(field.max!==undefined)input.max=String(field.max);
        } else {
          input.type='text';
          if(field.minLength!==undefined)input.minLength=field.minLength;
          if(field.maxLength!==undefined)input.maxLength=field.maxLength;
        }
        control.append(input);
        if(field.type==='slider') {
          const value=document.createElement('output');value.className='sandbox-slider-value';
          value.setAttribute('for',input.id);
          const update=()=>{value.textContent=input.value;};
          input.addEventListener('input',update);
          control.append(value);inputs.set(field.id,{field,input,update});
        } else inputs.set(field.id,{field,input});
      }
      row.append(label,control,description);
      row.append(resetButton('↺','Reset to default: '+scope+' / '+field.label,()=>{
        applyField(field.id,field.default);
        report('Reset '+scope+' / '+field.label+' to default.');
      }));
      parent.append(row);
    }
    for(const field of group.options) renderField(field,fieldset,group.label);
    for(const subgroup of group.subgroups) {
      const box=document.createElement('fieldset'), heading=document.createElement('legend');
      box.className='sandbox-subgroup';box.id='sandbox-subgroup-'+group.id+'.'+subgroup.id;
      heading.textContent=subgroup.label;box.append(heading);
      const scope=group.label+' / '+subgroup.label;
      const actions=document.createElement('div');actions.className='sandbox-subgroup-actions';
      actions.append(resetButton('↺','Reset subgroup to defaults: '+scope,()=>{
        for(const field of subgroup.options) applyField(field.id,field.default);
        report('Reset '+scope+' to defaults.');
      }));box.append(actions);
      for(const field of subgroup.options) renderField(field,box,scope);
      fieldset.append(box);
    }
    panels.append(fieldset);
  }
  selectGroup(groups[0]);
  function applyField(id,value) {
    const {field,input,update}=inputs.get(id);
    if(field.type==='boolean')input.checked=value;else input.value=String(value);
    update?.();
  }
  function apply(values) {
    for(const id of inputs.keys()) applyField(id,values[id]);
  }
  function draft() {
    return {...schema.defaults(),...Object.fromEntries([...inputs].map(([id,{field,input}])=>[id,
      field.type==='boolean'?input.checked:(field.type==='number'||field.type==='slider')?input.valueAsNumber:input.value]))};
  }
  function refreshPresets(selection='') {
    saved.replaceChildren(new Option('Select a saved preset',''));
    try {
      const storage=window.localStorage;
      const names=[];
      for(let i=0;i<storage.length;i++) {
        const key=storage.key(i);if(key?.startsWith(prefix))names.push(key.slice(prefix.length));
      }
      names.sort().forEach(value=>saved.add(new Option(value,value)));
      saved.value=selection;
    } catch {report('Browser storage is unavailable. Download and import still work.');}
  }
  function presetName() {
    const value=name.value.trim();
    if(!value || value.length>80)throw Error('Enter a preset name (1–80 characters).');
    return value;
  }
  const action=fn=>()=>{try{fn();}catch(error){report(error.message||'Preset operation failed.');}};
  apply(schema.defaults());
  start.onclick=()=>{
    if(!menuAudio)return;
    home.hidden=true;scenario.hidden=false;report('');date.focus();
  };
  el('back-scenario').onclick=()=>{
    scenario.hidden=true;home.hidden=false;report('');start.focus();
  };
  el('next-scenario').onclick=()=>{
    try {
      readScenario();scenario.hidden=true;options.hidden=false;report('');refreshPresets();
      (groups.find(group=>!group.panel.hidden)?.button??el('back-options')).focus();
    } catch(error){report(error.message);}
  };
  el('back-options').onclick=()=>{
    if(importing)return;
    options.hidden=true;scenario.hidden=false;report('');el('next-scenario').focus();
  };
  el('next-options').onclick=()=>{
    if(importing)return;
    try {
      const snapshot=schema.finalize(draft());
      play.textContent=snapshot['debug.enabled']===true?'Play':'Enter VR';
      options.hidden=true;character.hidden=false;report('');
      unit.focus();
    } catch(error){report(error.message||'Invalid sandbox options.');}
  };
  el('back-character').onclick=()=>{
    if(starting)return;
    character.hidden=true;options.hidden=false;report('');el('next-options').focus();
  };
  el('save-preset').onclick=action(()=>{
    const key=presetName(), data=encodePreset(schema,draft());
    window.localStorage.setItem(prefix+key,data);refreshPresets(key);report('Saved preset: '+key);
  });
  el('load-preset').onclick=action(()=>{
    if(!saved.value)throw Error('Select a saved preset.');
    const data=window.localStorage.getItem(prefix+saved.value);
    if(data===null)throw Error('Preset no longer exists.');
    const values=decodePreset(schema,data);apply(values);name.value=saved.value;report('Loaded preset: '+saved.value);
  });
  el('download-preset').onclick=action(()=>{
    const data=encodePreset(schema,draft()), url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;
    a.download=(name.value.trim().replace(/[^a-z0-9_-]/gi,'_').slice(0,80)||'deadworld-preset')+'.json';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    report('Preset exported.');
  });
  el('import-preset').onclick=()=>file.click();
  file.onchange=async()=>{
    const selected=file.files[0];file.value='';
    if(!selected || importing)return;
    importing=true;
    const buttons=[...options.querySelectorAll('button')];buttons.forEach(button=>button.disabled=true);
    try {
      if(selected.size>262144)throw Error('Preset exceeds 256 KiB.');
      const values=decodePreset(schema,await selected.text());
      apply(values);report('Imported preset: '+selected.name);
    } catch(error){report(error.message||'Import failed.');}
    finally{importing=false;buttons.forEach(button=>button.disabled=false);}
  };
  play.onclick=()=>{
    if(!menuAudio || starting || runtime.isStarted())return;
    starting=true;
    try {
      const snapshot=schema.finalize(draft());
      const result=runtime.startGame(snapshot,{heightMeters:readHeight()},readScenario());
      if(!result.ok || !runtime.isStarted())throw Error('Start rejected: '+result.reason);
      document.body.classList.remove('startup-pending');
      document.body.classList.toggle('debug-enabled',runtime.isDebugEnabled());
      menuAudio.stop();
      menu.hidden=true;
      const enter=el('enter');
      enter.focus();
      // Invoke the existing runtime XR handler synchronously within the trusted click.
      if(!runtime.isDebugEnabled())enter.click();
    } catch(error){report(error.message||'Unable to start.');}
    finally{starting=false;}
  };
  function openMainMenu() {
    if(menuAudio)return;
    // Try autoplay on verified release entry; the audio controller retries on a real gesture.
    menuAudio=initializeMenuAudio({audio:new Audio(),mute:el('mute-menu-music'),volume:el('menu-music-volume'),
      status:el('menu-music-status'),gestures:document,storage:()=>window.localStorage});
    proceed.disabled=true;proceed.onclick=null;
    ready.hidden=true;menu.hidden=false;menu.inert=false;start.focus();
  }
  // The release launcher already presented Continue. This path check is only
  // presentation, not a release verification or authorization decision.
  if(/\/releases\/[a-f0-9]{64}\/index\.html$/.test(globalThis.location?.pathname??'')) {
    openMainMenu();
  } else {
    ready.hidden=false;
    proceed.disabled=false;
    proceed.onclick=openMainMenu;
    proceed.focus();
  }
}
