import { useLayoutEffect, useMemo, useState } from 'react'
import { Box3, Vector3 } from 'three'
import { GpuModel, gpuSize, PersonalRig, personalRigSize } from '../parts'
import { ScaleRig, Stage, type SafeArea } from '../scene'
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

/**
 * How much of the stage the title (top) and the view switch (bottom) cover, in CSS px,
 * counting only what crosses the middle of the canvas where the model stands
 */
function useHudInsets(rig: Rig): SafeArea {
  const [insets, setInsets] = useState<SafeArea>({ top: 0, bottom: 0 })
  useLayoutEffect(() => {
    const stage = document.querySelector<HTMLElement>('.stage')
    if (!stage) return
    const measure = () => {
      const s = stage.getBoundingClientRect()
      if (!s.height) return
      const box = (stage.querySelector('.stage-canvas') ?? stage).getBoundingClientRect()
      const lo = box.left + box.width * 0.42
      const hi = box.left + box.width * 0.58
      let top = 0
      let bottom = 0
      stage.querySelectorAll<HTMLElement>('.stats, .loadout').forEach((el) => {
        const r = el.getBoundingClientRect()
        if (!r.height || r.right < lo || r.left > hi) return
        if ((r.top + r.bottom) / 2 - s.top < s.height / 2) top = Math.max(top, r.bottom - s.top + 8)
        else bottom = Math.max(bottom, s.bottom - r.top + 8)
      })
      top = Math.round(top)
      bottom = Math.round(bottom)
      setInsets((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(stage)
    stage.querySelectorAll('.stats, .loadout').forEach((el) => ro.observe(el))
    return () => ro.disconnect()
  }, [rig])
  return insets
}

export default function RigScene({ rig, d }: { rig: Rig; d: Derived }) {
  const safeArea = useHudInsets(rig)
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
    <Stage frameKey={frameKey} accent={c.rgb ? c.accent : undefined} safeArea={safeArea}>
      {body}
    </Stage>
  )
}
