// Pure shared schema validation; no browser APIs.
export function createSchema(groups) {
  const plain = value => value !== null && typeof value === 'object' && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
  const idPattern = /^[a-z][a-z0-9_-]*$/;
  const fields = new Map(), groupIds = new Set();
  function valid(field,value) {
    switch(field.type) {
      case 'boolean': return typeof value === 'boolean';
      case 'slider':
      case 'number': {
        if(typeof value !== 'number' || !Number.isFinite(value) || value < (field.min ?? -Infinity) || value > (field.max ?? Infinity)) return false;
        if(field.step === undefined) return true;
        const steps = (value - (field.min ?? 0))/field.step;
        return Number.isFinite(steps) && Math.abs(steps-Math.round(steps)) <= 1e-8;
      }
      case 'text': return typeof value === 'string' && value.length >= (field.minLength ?? 0) && value.length <= (field.maxLength ?? Infinity);
      case 'select': return field.choices.some(choice => choice.value === value);
      default: return false;
    }
  }
  if(!Array.isArray(groups)) throw Error('Expected an array of groups.');
  const definitions = Object.freeze(groups.map(group => {
    if(!plain(group) || !idPattern.test(group.id) || typeof group.id !== 'string' || groupIds.has(group.id) || typeof group.label !== 'string' || !Array.isArray(group.options)) throw Error('Invalid or duplicate group.');
    groupIds.add(group.id);
    const defineField=option => {
      if(!plain(option) || typeof option.id !== 'string' || !option.id.startsWith(group.id+'.') || !idPattern.test(option.id.slice(group.id.length+1)) || fields.has(option.id) || typeof option.label !== 'string' || typeof option.description !== 'string') throw Error('Invalid, ungrouped or duplicate option.');
      const field = {...option};
      if(field.type === 'number' || field.type === 'slider') {
        if(field.type === 'slider' && ['min','max','step'].some(key=>!Number.isFinite(field[key]))) throw Error('Slider requires finite min, max and step: '+field.id);
        for(const key of ['min','max','step']) if(field[key] !== undefined && !Number.isFinite(field[key])) throw Error('Invalid numeric constraint: '+field.id);
        if((field.min ?? -Infinity) > (field.max ?? Infinity) || (field.step !== undefined && field.step <= 0)) throw Error('Invalid numeric bounds: '+field.id);
      }
      if(field.type === 'text') {
        for(const key of ['minLength','maxLength']) if(field[key] !== undefined && (!Number.isSafeInteger(field[key]) || field[key]<0)) throw Error('Invalid text constraint: '+field.id);
        if((field.minLength ?? 0) > (field.maxLength ?? Infinity)) throw Error('Invalid text bounds: '+field.id);
      }
      if(field.type === 'select') {
        if(!Array.isArray(field.choices) || !field.choices.length || field.choices.some(c=>!plain(c) || typeof c.value !== 'string' || typeof c.label !== 'string') || new Set(field.choices.map(c=>c.value)).size !== field.choices.length) throw Error('Invalid select choices: '+field.id);
        field.choices = Object.freeze(field.choices.map(c=>Object.freeze({value:c.value,label:c.label})));
      }
      if(!valid(field,field.default)) throw Error('Invalid default: '+field.id);
      const definition = Object.freeze(field);
      fields.set(field.id,definition);
      return definition;
    };
    const options=Object.freeze(group.options.map(defineField));
    const subgroupIds=new Set();
    if(group.subgroups!==undefined && !Array.isArray(group.subgroups)) throw Error('Invalid subgroups: '+group.id);
    const subgroups=Object.freeze((group.subgroups??[]).map(subgroup=>{
      if(!plain(subgroup) || typeof subgroup.id!=='string' || !idPattern.test(subgroup.id) || subgroupIds.has(subgroup.id) || typeof subgroup.label!=='string' || !Array.isArray(subgroup.options) || Object.hasOwn(subgroup,'subgroups')) throw Error('Invalid, duplicate or nested subgroup: '+group.id);
      subgroupIds.add(subgroup.id);
      return Object.freeze({id:subgroup.id,label:subgroup.label,options:Object.freeze(subgroup.options.map(defineField))});
    }));
    return Object.freeze({id:group.id,label:group.label,options,subgroups});
  }));
  function finalize(values) {
    if(!plain(values) || Reflect.ownKeys(values).length !== fields.size) throw Error('Configuration does not match the registered options.');
    const entries = [];
    for(const [id,field] of fields) {
      const descriptor = Object.getOwnPropertyDescriptor(values,id);
      if(!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor,'value') || !valid(field,descriptor.value)) throw Error('Invalid value: '+field.label);
      entries.push([id,descriptor.value]);
    }
    return Object.freeze(Object.fromEntries(entries));
  }
  function validateFinalizedConfiguration(values) {
    try { if(!Object.isFrozen(values)) return false; finalize(values); return true; } catch { return false; }
  }
  return Object.freeze({definitions,defaults:()=>Object.fromEntries([...fields].map(([id,field])=>[id,field.default])),finalize,validateFinalizedConfiguration});
}
