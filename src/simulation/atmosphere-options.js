// Relative presentation strengths, not physical irradiance or atmospheric coefficients.
const defaultStrength = 100;
const defaultMoonStrength = 300;
const strength = (id, label, description, max = 300, defaultValue = defaultStrength) => Object.freeze({
  id:`atmosphere.${id}`, label, description, type:'number',
  default:defaultValue, min:0, max, step:1, units:'%'
});
export const atmosphereOptionGroup = Object.freeze({
  id:'atmosphere', label:'Atmosphere and Weather',
  options:Object.freeze([
    strength('scattering','Dawn and dusk scattering', 'Scale twilight scattering at both the horizon and zenith, at dawn and dusk.'),
    strength('environmental-illumination','Dawn and dusk environmental illumination', 'Scale twilight illumination on the ground at dawn and dusk.'),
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
  // lighting jump at polar latitudes if the internal channels diverge in future.
  const t = Math.max(0,Math.min(1,(sun[0]+.02)/.04));
  const dawn = t*t*(3-2*t);
  // Keep individual presentation channels separate while sharing their controls.
  const dawnHorizon = value('scattering'), duskHorizon = dawnHorizon;
  const dawnZenith = dawnHorizon, duskZenith = dawnHorizon;
  const dawnIllumination = value('environmental-illumination'), duskIllumination = dawnIllumination;
  const twilight = (am, pm) => pm+(am-pm)*dawn;
  return {
    horizon:twilight(dawnHorizon,duskHorizon), zenith:twilight(dawnZenith,duskZenith),
    illumination:twilight(dawnIllumination,duskIllumination), moon: value('moon-illumination')
  };
}
