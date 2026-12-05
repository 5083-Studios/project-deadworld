// Relative presentation strengths, not physical irradiance or atmospheric coefficients.
const defaultStrength = 100;
const defaultMoonStrength = 300;
const strength = (id, label, description, max = 300, defaultValue = defaultStrength) => Object.freeze({
  id:`atmosphere.${id}`, label, description, type:'number',
  default:defaultValue, min:0, max, step:1, units:'%'
});
const twilightOptions = period => {
  const name = period === 'dawn' ? 'Dawn' : 'Dusk';
  return [
    strength(`${period}-horizon`,`${name} horizon scattering`, 'Scale the warm twilight contribution near the horizon.'),
    strength(`${period}-zenith`,`${name} zenith scattering`, 'Scale the twilight color contribution overhead.'),
    strength(`${period}-illumination`,`${name} environmental illumination`, 'Scale twilight illumination on the ground.')
  ];
};
export const atmosphereOptionGroup = Object.freeze({
  id:'atmosphere', label:'Atmosphere and Weather',
  options:Object.freeze([
    ...twilightOptions('dawn'), ...twilightOptions('dusk'),
    strength('moon-illumination','Global moon illumination',
      'Scale environmental moonlight, without changing the Moon disk, phase or position.',1000,defaultMoonStrength)
  ])
});

// Read the caller's latest configuration, never mutate or retain it. Null is the
// pre-start preview; 100% preserves every existing lighting coefficient.
export function atmosphereLighting(configuration, sun) {
  const value = id => (configuration?.[`atmosphere.${id}`] ?? (id === 'moon-illumination' ? defaultMoonStrength : defaultStrength))/100;
  // East-positive solar direction distinguishes the rising and setting halves.
  // Blend close to a meridian transit so unequal settings cannot cause a hard
  // lighting jump at polar latitudes where twilight can persist through transit.
  const t = Math.max(0,Math.min(1,(sun[0]+.02)/.04));
  const dawn = t*t*(3-2*t);
  const twilight = suffix => {
    const am = value(`dawn-${suffix}`), pm = value(`dusk-${suffix}`);
    return pm+(am-pm)*dawn;
  };
  return {
    horizon:twilight('horizon'), zenith:twilight('zenith'),
    illumination:twilight('illumination'), moon: value('moon-illumination')
  };
}
