// Which kind of drawing this visit gets: 3D on WebGPU or WebGL 2, or the still in HTML.

export function webgl2Available() {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

/** `?stage=poster` and `?renderer=webgl` exist for comparison and testing. */
export function initialTier() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('stage') === 'poster') return { tier: 'poster', reason: 'requested' };
  if (navigator.connection?.saveData) return { tier: 'poster', reason: 'save-data' };
  const forceWebGL = params.get('renderer') === 'webgl';
  if (!forceWebGL && navigator.gpu) return { tier: '3d', forceWebGL: false };
  if (webgl2Available()) return { tier: '3d', forceWebGL: true };
  return { tier: 'poster', reason: 'unsupported' };
}
