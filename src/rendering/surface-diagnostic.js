// Branch-only diagnostic. Require an unambiguous opt-in to Runtime profiling.
export function readSurfaceDiagnostic(search) {
  const params = new URLSearchParams(search);
  const perf = params.getAll('xrPerf'), variant = params.getAll('surfaceTest');
  if (perf.length !== 1 || perf[0] !== '1' || variant.length !== 1) return 'normal';
  return ['constant', 'terrain-off', 'terrain-free', 'march64', 'nearest-height', 'gradient-off', 'refine6', 'optimized', 'optimized-packed'].includes(variant[0]) ? variant[0] : 'normal';
}

// Preserve the existing test helper and keep terrain availability separate from rendering.
export function useConstantSurfaceShader(search) {
  return readSurfaceDiagnostic(search) === 'constant';
}
export function terrainRenderActive(terrain, diagnostic) {
  return terrain && diagnostic !== 'terrain-off' && diagnostic !== 'terrain-free' ? 1 : 0;
}

// A separate program guarantees that the expensive scene fragment shader is not
// executed. No dynamic uniform branch or texture access in this shader.
export const constantSurfaceVertex = `
  attribute vec2 aPos;
  void main(){gl_Position=vec4(aPos,0.,1.);}
`;
export const constantSurfaceFragment = `
  precision mediump float;
  void main(){gl_FragColor=vec4(.2,.4,.6,1.);}
`;

// Strip only the three explicitly marked elevation sections before compilation.
// A/C use the complete source; D has no terrain uniforms, functions or branches.
export function terrainFreeFragment(source) {
  let count=0;
  const result=source.replace(/\/\* SURFACE_TERRAIN_BEGIN \*\/[\s\S]*?\/\* SURFACE_TERRAIN_END \*\//g,()=>{
    count++;return '';
  });
  if(count!==3 || /SURFACE_TERRAIN_|\buTerrain\w*|\bterrain(?:Hit|Delta|Contains|Texel|Height|Difference|Distance)\b/.test(result))
    throw new Error('Terrain-free diagnostic shader markers are invalid');
  return result;
}

// Each experimental variant changes exactly one terrain operation at compile time.
// Fail explicitly if a future shader edit invalidates the expected source.
function replaceOne(source, before, after) {
  if(source.split(before).length!==2)throw new Error('Surface diagnostic shader anchor is invalid');
  return source.replace(before,after);
}

export function surfaceDiagnosticFragment(source, diagnostic) {
  switch(diagnostic) {
    case 'terrain-free': return terrainFreeFragment(source);
    case 'march64':
      return replaceOne(source,'for(int i=0;i<128;i++)','for(int i=0;i<64;i++)');
    case 'refine6':
      return replaceOne(source,'for(int j=0;j<18;j++)','for(int j=0;j<6;j++)');
    case 'nearest-height':
      return replaceOne(source,
        '    vec2 i=min(floor(f),vec2(uTerrainGrid-2.));\n'+
        '    vec2 t=f-i;\n'+
        '    return mix(mix(terrainTexel(i),terrainTexel(i+vec2(1.,0.)),t.x),\n'+
        '      mix(terrainTexel(i+vec2(0.,1.)),terrainTexel(i+vec2(1.,1.)),t.x),t.y);',
        '    return terrainTexel(floor(f+.5));');
    case 'gradient-off': {
      const pattern=/\/\* SURFACE_TERRAIN_BEGIN \*\/\s*if\(terrainHit\)\{[\s\S]*?\/\* SURFACE_TERRAIN_END \*\//g;
      const matches=source.match(pattern);
      if(matches?.length!==1)throw new Error('Surface gradient diagnostic marker is invalid');
      return source.replace(pattern,'');
    }
    default: return source;
  }
}
