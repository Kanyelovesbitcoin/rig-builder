import { useMemo } from 'react'
import { Box3, Vector3 } from 'three'
import { GpuModel, gpuSize, PersonalRig, personalRigSize } from '../parts'
import { ScaleRig, Stage } from '../scene'
import { GPUS_PER_SERVER, MAX_RACKS_DRAWN, serversPerRack, type Derived, type Rig } from '../logic/rig'

/** Roughly how big the scene is, so the camera only re-frames when the size class changes */
function sizeBucket(racks: number): string {
  if (racks <= 12) return String(racks)
  return String(Math.round(Math.log10(racks) * 4))
}

/** A floor-standing box the Stage frames, so the camera ignores parts that are still animating in */
function boxOf([x, y, z]: [number, number, number]): Box3 {
  return new Box3(new Vector3(-x / 2, 0, -z / 2), new Vector3(x / 2, y, z / 2))
}

export default function RigScene({ rig, d }: { rig: Rig; d: Derived }) {
  const c = rig.cosmetics
  const spr = serversPerRack()
  const isScale = rig.base === 'scale'
  const isPart = rig.base === 'desktop' && rig.view === 'part' && d.gpuVisuals.length === 1

  const size = useMemo<[number, number, number] | null>(() => {
    if (isScale) return null
    if (isPart) return gpuSize(d.gpuVisuals[0]).map((n) => n * 1.25) as [number, number, number]
    return personalRigSize({ form: d.form, gpus: d.gpuVisuals, ramGB: rig.ramGB })
  }, [isScale, isPart, d.form, d.gpuVisuals, rig.ramGB])
  const bounds = useMemo(() => (size ? boxOf(size) : null), [size])

  let body: React.ReactNode
  let frameKey: string

  if (isScale) {
    const level = d.level === 'server' ? 'server' : d.level === 'rack' ? 'rack' : 'datacenter'
    const servers = Math.min(Math.max(1, rig.servers), MAX_RACKS_DRAWN * spr)
    frameKey = `${level}-${sizeBucket(Math.min(d.racks, MAX_RACKS_DRAWN))}`
    body = (
      <ScaleRig level={level} gpusPerServer={GPUS_PER_SERVER} servers={servers} serversPerRack={spr} cosmetics={c} />
    )
  } else {
    const dims = size!.map((n) => n.toFixed(2)).join('x')
    frameKey = `${isPart ? 'part' : d.form}-${dims}`
    body = (
      <group userData={{ frameBounds: bounds }}>
        {isPart ? (
          <GpuModel gpu={d.gpuVisuals[0]} cosmetics={c} />
        ) : (
          <PersonalRig form={d.form} gpus={d.gpuVisuals} ramGB={rig.ramGB} cosmetics={c} caseFans={rig.fans} />
        )}
      </group>
    )
  }

  return (
    <Stage frameKey={frameKey} accent={c.rgb ? c.accent : undefined}>
      {body}
    </Stage>
  )
}
