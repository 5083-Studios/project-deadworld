import { debugOptionDefinition } from '../startup.js';
import { createSchema } from './sandbox-schema.js';
import { atmosphereOptionGroup } from '../simulation/atmosphere-options.js';
import { inputOptionGroup } from '../input/forward-swing.js';

// Register module-owned definitions inside a group. IDs are group.option.
// Modules should export their own definitions; import them here for registration.
// Values are read through the runtime's finalized configuration snapshot.
// The following examples are intentionally inactive; they do not define gameplay.
/*
{
  id:'example', label:'Example group',
  options:[
    {id:'example.enabled', label:'Enabled', type:'boolean', default:true,
      description:'Checkbox returns true or false.'},
    {id:'example.quantity', label:'Quantity', type:'number', default:10,
      min:0, max:100, step:1, units:'items', description:'Numeric value.'},
    {id:'example.name', label:'Name', type:'text', default:'Example',
      minLength:1, maxLength:40, description:'Text value.'},
    {id:'example.mode', label:'Mode', type:'select', default:'standard',
      choices:[{value:'standard',label:'Standard'},{value:'custom',label:'Custom'}],
      description:'Returns the selected string value.'}
  ],
  // Optional, one level only. IDs remain group.option, even inside subgroups.
  subgroups:[
    {id:'difficulty',label:'Difficulty',options:[
      {id:'example.multiplier',label:'Multiplier',type:'slider',default:1,
        min:0.5,max:3,step:0.1,description:'Difficulty multiplier.'}
    ]}
  ]
}
*/
export const sandboxSchema = createSchema([
  {id:'debug',label:'Debug',options:[{...debugOptionDefinition,label:'Debug mode'}]},
  atmosphereOptionGroup,
  inputOptionGroup
]);
