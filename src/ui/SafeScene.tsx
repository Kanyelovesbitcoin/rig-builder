import { lazy, Suspense } from 'react'
import type { Derived, Rig } from '../logic/rig'
import { canDraw3D } from '../scene/webgl'
import { Boundary } from './Boundary'
import { FlatRig, No3D } from './FlatRig'

const RigScene = lazy(() => import('./RigScene'))

/**
 * The 3D rig, with something to look at when it can't be there: a flat drawing while it loads, and
 * the same drawing with a plain reason when this browser has no 3D, the download fails or it crashes.
 * A browser without 3D never downloads the 3D code
 */
export function SafeScene({ rig, d }: { rig: Rig; d: Derived }) {
  if (!canDraw3D()) {
    return (
      <div className="stage-canvas">
        <No3D />
      </div>
    )
  }
  return (
    <Boundary
      fallback={
        <div className="stage-canvas">
          <No3D broke />
        </div>
      }
    >
      <div className="stage-canvas" role="img" aria-label={`3D model of ${d.title}. Drag to spin it`}>
        <Suspense fallback={<FlatRig busy>Building your rig</FlatRig>}>
          <RigScene rig={rig} d={d} />
        </Suspense>
      </div>
    </Boundary>
  )
}
