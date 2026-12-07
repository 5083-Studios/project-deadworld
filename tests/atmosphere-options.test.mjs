import assert from 'node:assert/strict';
import { atmosphereLighting, atmosphereOptionGroup } from '../src/simulation/atmosphere-options.js';

const defaults=Object.freeze(Object.fromEntries(atmosphereOptionGroup.options.map(o=>[o.id,o.default])));
const dawn=[.8,-.1,.59], dusk=[-.8,-.1,.59], transit=[0,-.1,.99];
const unchanged={horizon:1,zenith:1,illumination:1,moon:3};
assert.equal(atmosphereOptionGroup.label,'Atmosphere and Weather');
assert.equal(atmosphereOptionGroup.options.length,3);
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
  'atmosphere.scattering':200,'atmosphere.environmental-illumination':50,
  'atmosphere.moon-illumination':0});
for(const sun of [dawn,dusk,transit]) {
  assert.deepEqual(sample(sun),{horizon:2,zenith:2,illumination:.5,moon:0});
}
assert.deepEqual(Object.keys(defaults),['atmosphere.scattering','atmosphere.environmental-illumination','atmosphere.moon-illumination']);
for(const sun of [dawn,dusk,transit]) {
  assert.deepEqual(atmosphereLighting({...defaults,'atmosphere.scattering':0},sun),{horizon:0,zenith:0,illumination:1,moon:3});
  assert.deepEqual(atmosphereLighting({...defaults,'atmosphere.environmental-illumination':0},sun),{horizon:1,zenith:1,illumination:0,moon:3});
}
assert.deepEqual(before,unchanged);
configuration=defaults;
assert.deepEqual(sample(dawn),unchanged);
console.log('Atmosphere options: defaults, shared dawn/dusk, live replacement, moon and transit passed.');
