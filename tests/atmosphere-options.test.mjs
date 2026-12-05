import assert from 'node:assert/strict';
import { atmosphereLighting, atmosphereOptionGroup } from '../src/simulation/atmosphere-options.js';

const defaults=Object.freeze(Object.fromEntries(atmosphereOptionGroup.options.map(o=>[o.id,o.default])));
const dawn=[.8,-.1,.59], dusk=[-.8,-.1,.59], transit=[0,-.1,.99];
const unchanged={horizon:1,zenith:1,illumination:1,moon:3};
assert.equal(atmosphereOptionGroup.label,'Atmosphere and Weather');
assert.equal(atmosphereOptionGroup.options.length,7);
for(const sun of [dawn,dusk,transit]) {
  assert.deepEqual(atmosphereLighting(null,sun),unchanged);
  assert.deepEqual(atmosphereLighting(defaults,sun),unchanged);
}
assert.equal(defaults['atmosphere.moon-illumination'],300);
assert.equal(atmosphereLighting({...defaults,'atmosphere.moon-illumination':100},dawn).moon,1);
let configuration=defaults;
const getConfiguration=()=>configuration;
const sample=sun=>atmosphereLighting(getConfiguration(),sun);
const before=sample(dawn);
configuration=Object.freeze({...defaults,
  'atmosphere.dawn-horizon':0,'atmosphere.dawn-zenith':200,
  'atmosphere.dawn-illumination':50,'atmosphere.dusk-horizon':200,
  'atmosphere.moon-illumination':0});
assert.deepEqual(sample(dawn),{horizon:0,zenith:2,illumination:.5,moon:0});
assert.deepEqual(sample(dusk),{horizon:2,zenith:1,illumination:1,moon:0});
assert.deepEqual(sample(transit),{horizon:1,zenith:1.5,illumination:.75,moon:0});
assert.deepEqual(before,unchanged);
configuration=defaults;
assert.deepEqual(sample(dawn),unchanged);
console.log('Atmosphere options: defaults, independent dawn/dusk, live replacement, moon and transit passed.');
