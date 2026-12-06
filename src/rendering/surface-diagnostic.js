// Branch-only diagnostic. Require an unambiguous opt-in to Runtime profiling.
export function readSurfaceDiagnostic(search) {
  const params = new URLSearchParams(search);
  const perf = params.getAll('xrPerf'), variant = params.getAll('surfaceTest');
  if (perf.length !== 1 || perf[0] !== '1' || variant.length !== 1) return 'normal';
  return ['constant', 'terrain-off', 'terrain-free'].includes(variant[0]) ? variant[0] : 'normal';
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
