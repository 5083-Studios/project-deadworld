import { grassGraphicsOptions, grassGraphicsPresets, getGrassGraphicsSettings,
  validateGrassGraphicsSettings, setGrassGraphicsSettings } from '../rendering/grass-graphics.js';

import { initializePurgeSettings } from './purge-settings.js';

const capitalize=value=>value[0].toUpperCase()+value.slice(1);

export function initializeGraphicsSettings({home,report,canOpen,releaseManagement}) {
  const button=document.createElement('button');
  button.type='button';button.id='open-settings';button.textContent='Settings';
  home.querySelector('#start-game').after(button);
  const panel=document.createElement('div');
  panel.id='startup-settings';panel.hidden=true;
  home.after(panel);
  const heading=document.createElement('div');
  heading.className='character-heading';
  const title=document.createElement('h2');title.textContent='Settings';
  const actions=document.createElement('div');actions.className='startup-actions';
  const makeButton=label=>{
    const b=document.createElement('button');b.type='button';b.textContent=label;return b;
  };
  const cancel=makeButton('Cancel'), confirm=makeButton('Confirm');
  cancel.id='cancel-settings';confirm.id='confirm-settings';
  actions.append(cancel,confirm);heading.append(title,actions);panel.append(heading);
  const group=document.createElement('fieldset');group.className='character-properties';
  const legend=document.createElement('legend');legend.textContent='Rendering';group.append(legend);
  const controls=[];
  for(const option of grassGraphicsOptions) {
    const label=document.createElement('label'), input=document.createElement('input');
    const output=document.createElement('output');
    input.type='range';input.id='graphics-'+option.id;label.htmlFor=input.id;label.textContent=option.label;
    output.setAttribute('for',input.id);
    const discrete=option.type==='select';
    input.min=String(discrete?0:option.min);
    input.max=String(discrete?option.choices.length-1:option.max);
    input.step=String(discrete?1:option.step);
    const read=()=>discrete?option.choices[input.valueAsNumber]:input.valueAsNumber;
    const update=()=>{
      const value=read(), text=discrete?capitalize(value):String(value)+option.unit;
      output.textContent=text;input.setAttribute('aria-valuetext',text);
    };
    const write=value=>{input.value=String(discrete?option.choices.indexOf(value):value);update();};
    input.addEventListener('input',update);
    const row=document.createElement('div');row.className='height-fields';
    row.append(input,output);group.append(label,row);
    controls.push({id:option.id,read,write});
  }
  const load=snapshot=>controls.forEach(control=>control.write(snapshot[control.id]));
  const presetLabel=document.createElement('label');presetLabel.htmlFor='graphics-preset';presetLabel.textContent='Graphics preset';
  const preset=document.createElement('select');preset.id='graphics-preset';
  preset.append(new Option('Select preset',''));
  for(const name of Object.keys(grassGraphicsPresets))preset.append(new Option(capitalize(name),name));
  preset.onchange=()=>{if(Object.hasOwn(grassGraphicsPresets,preset.value))load(grassGraphicsPresets[preset.value]);};
  group.addEventListener('input',event=>{if(event.target!==preset)preset.value='';});
  const reset=makeButton('Reset to defaults');
  reset.onclick=()=>{load(Object.fromEntries(grassGraphicsOptions.map(o=>[o.id,o.defaultValue])));preset.value='';};
  group.append(presetLabel,preset,reset);panel.append(group);
  const purge=initializePurgeSettings({panel,releaseManagement,onBusy:busy=>{cancel.disabled=confirm.disabled=busy;}});
  const close=()=>{if(purge.busy())return;purge.close();panel.hidden=true;home.hidden=false;report('');button.focus();};
  button.onclick=()=>{
    if(!canOpen())return;
    load(getGrassGraphicsSettings());preset.value='';home.hidden=true;panel.hidden=false;report('');controls.length&&group.querySelector('input').focus();
    void purge.refresh();
  };
  cancel.onclick=close;
  confirm.onclick=()=>{
    if(purge.busy())return;
    try {
      const draft=Object.fromEntries(controls.map(control=>[control.id,control.read()]));
      const accepted=setGrassGraphicsSettings(validateGrassGraphicsSettings(draft));
      load(accepted);close();
    } catch(error){report(error.message||'Invalid graphics settings.');}
  };
}
