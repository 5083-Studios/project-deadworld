// Portable presets are initialization settings, not world saves.
export function encodePreset(schema,values) {
  return JSON.stringify({format:'deadworld-sandbox-preset',version:1,values:schema.finalize(values)},null,2);
}
export function decodePreset(schema,source) {
  if(typeof source !== 'string' || source.length>262144) throw Error('Preset exceeds the 256 KiB text limit.');
  const data = JSON.parse(source);
  if(!data || data.format !== 'deadworld-sandbox-preset' || data.version !== 1) throw Error('Unsupported sandbox preset format or version.');
  return schema.finalize(data.values);
}
