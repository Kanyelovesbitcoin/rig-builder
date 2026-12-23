let answer: boolean | null = null

/** Can this browser draw the 3D rig? Asked once, before the 3D code is downloaded. three.js needs WebGL 2 */
export function canDraw3D(): boolean {
  if (answer !== null) return answer
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    answer = !!gl
    // browsers only allow a handful of these at once, so hand it straight back
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    answer = false
  }
  return answer
}
