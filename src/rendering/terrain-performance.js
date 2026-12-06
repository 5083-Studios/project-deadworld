// Temporary, page-local diagnostic for issue #15. Never changes terrain data or gameplay.
// Exact opt-in only; duplicate or invalid flags leave normal rendering enabled.
export function readTerrainPerformanceOptions(params){
  const exact=(key,value)=>{
    const values=params.getAll(key);
    return values.length===1&&values[0]===value;
  };
  const diagnostic=exact('xrPerf','1');
  return {diagnostic,raymarch:!(diagnostic&&exact('terrain','off'))};
}
