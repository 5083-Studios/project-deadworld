// Branch-only diagnostic. Require an unambiguous opt-in to Runtime profiling.
export function useConstantSurfaceShader(search) {
  const params = new URLSearchParams(search);
  const perf = params.getAll('xrPerf'), variant = params.getAll('surfaceTest');
  return perf.length === 1 && perf[0] === '1' &&
    variant.length === 1 && variant[0] === 'constant';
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
