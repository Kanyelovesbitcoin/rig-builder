/**
 * The 3D view registers a function here that renders one frame and hands back the picture,
 * so the share card can grab the rig without keeping the drawing buffer around every frame
 */
type Grab = (minSide: number) => HTMLCanvasElement | null

let grab: Grab | null = null

export function registerSnapshot(fn: Grab): () => void {
  grab = fn
  return () => {
    if (grab === fn) grab = null
  }
}

/** A square-ish render of the rig at least `minSide` pixels on its short side, or null when the 3D view isn't up */
export function snapshot(minSide = 1080): HTMLCanvasElement | null {
  try {
    return grab?.(minSide) ?? null
  } catch {
    return null
  }
}
