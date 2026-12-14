// Big-iron levels: "server", "rack", "datacenter". Units are meters, y = 0 is
// the floor, the model is centered on x = 0, z = 0.
import { useMemo } from 'react'
import type { ScaleRigProps } from '../types'
import { GpuServer, SERVER_BOUNDS } from './GpuServer'
import { RackRow, rackRowBounds } from './Rack'
import { DataHall, dataHallBounds } from './DataHall'

/**
 * Optional camera hint read by <Stage>: put it on any object's userData as
 * `frameView`, next to `frameBounds` (a THREE.Box3 in that object's local
 * space). Stage uses the bounds instead of measuring meshes (handy while parts
 * are mid-animation) and the angles for the three-quarter view.
 */
export interface FrameView {
  /** radians around y, 0 = looking at the front (+z) */
  azimuth?: number
  /** radians above the horizon */
  elevation?: number
  /** closest the user may zoom, meters */
  minDistance?: number
}

const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(v) ? v : lo)))

export function ScaleRig({ level, gpusPerServer, servers, serversPerRack, cosmetics }: ScaleRigProps) {
  const gpus = clampInt(gpusPerServer, 4, 10)
  const spr = clampInt(serversPerRack, 1, 10)
  const total = clampInt(servers, 1, 10000 * spr)
  const { accent, rgb } = cosmetics

  const userData = useMemo(() => {
    if (level === 'server') {
      return { frameBounds: SERVER_BOUNDS, frameView: { azimuth: 0.62, elevation: 0.4 } satisfies FrameView }
    }
    if (level === 'rack') {
      const { box, rows } = rackRowBounds(total, spr)
      const view: FrameView = rows > 1 ? { azimuth: 1.1, elevation: 0.42 } : { azimuth: 0.6, elevation: 0.28 }
      return { frameBounds: box, frameView: view }
    }
    const { box } = dataHallBounds(total, spr)
    return { frameBounds: box, frameView: { azimuth: 0.6, elevation: 0.6, minDistance: 3 } satisfies FrameView }
  }, [level, total, spr])

  return (
    <group userData={userData}>
      {level === 'server' && <GpuServer gpus={gpus} accent={accent} rgb={rgb} />}
      {level === 'rack' && <RackRow servers={total} serversPerRack={spr} gpus={gpus} accent={accent} rgb={rgb} />}
      {level === 'datacenter' && <DataHall servers={total} serversPerRack={spr} accent={accent} rgb={rgb} />}
    </group>
  )
}
