// Procedural graphics card, driven entirely by GpuVisual specs.
//
// Card frame (used inside the tower):
//   x: length, I/O bracket at x = -L/2, card runs to +L/2
//   y: card height, PCB bottom edge (gold fingers top) at y = 0, shroud top at y = Hs
//   z: thickness, PCB plane at z = 0, cooler + fans face +z, backplate at -z
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Cosmetics, GpuVisual } from '../types'
import { FanArray, MountIn, StaticInstances, useGlow, useOwnedGeo, type FanSpot } from './anim'
import {
  M,
  VENDOR_LOOK,
  bar,
  blowerRotorGeo,
  box,
  clamp,
  cylZ,
  fanRotorGeo,
  mat,
  merge,
  rbox,
  ringGeo,
  roundedRectShape,
  vendorAccentMat,
  vendorShroudMat,
  type Part,
} from './lib'

export const SLOT_PITCH = 0.0203
const PCB_H = 0.1
const FINGER_H = 0.0085

export interface GpuMetrics {
  L: number
  slots: number
  /** slots rounded up: how many case slots the card blocks */
  slotSpan: number
  /** 0 (modest) .. 1 (monster) detail level from memory + power */
  s: number
  Hs: number
  zBack: number
  zFront: number
  x0: number
  kind: 'fans' | 'blower' | 'passive'
}

export function gpuMetrics(gpu: GpuVisual): GpuMetrics {
  const L = clamp(gpu.lengthMm || 260, 150, 380) / 1000
  const slots = clamp(gpu.slots || 2, 1, 4)
  const s = clamp(Math.max((gpu.memoryGB - 8) / 24, (gpu.watts - 150) / 350), 0, 1)
  const kind = gpu.fans > 0 ? 'fans' : gpu.memoryGB >= 40 ? 'passive' : 'blower'
  const Hs = kind === 'fans' ? 0.104 + s * 0.03 : 0.106
  return {
    L,
    slots,
    slotSpan: Math.max(1, Math.ceil(slots - 0.01)),
    s,
    Hs,
    zBack: -0.0045,
    zFront: slots * SLOT_PITCH - 0.0065,
    x0: -L / 2,
    kind,
  }
}

/** Power connectors on the card's top edge, the first one 30 mm from the far end, 24 mm apart */
export function powerPlugCount(gpu: GpuVisual): number {
  return gpu.watts < 120 ? 0 : gpu.watts < 230 ? 1 : gpu.watts < 330 ? 2 : 3
}

const PLATE_D = 0.0025
const BEV = 0.001
const PLATE_T = PLATE_D + 2 * BEV

/**
 * The card in its own frame (see top of file). Exported for the tower.
 * `inTower` tones the heat-pipe ends down so they don't read as bright arcs through the glass.
 */
export function GpuCard({ gpu, cosmetics, inTower = false }: { gpu: GpuVisual; cosmetics: Cosmetics; inTower?: boolean }) {
  const g = useMemo(() => gpuMetrics(gpu), [gpu])
  const { L, Hs, s, zBack, zFront, x0, kind } = g
  const look = VENDOR_LOOK[gpu.vendor] ?? VENDOR_LOOK.other
  const fans = kind === 'fans' ? gpu.fans : kind === 'blower' ? 1 : 0

  // fan placement
  const fanLayout = useMemo(() => {
    const cy = Hs / 2 + 0.001
    if (kind === 'blower') {
      const r = Hs * 0.3
      return { cy, r, xs: [L / 2 - 0.014 - r] }
    }
    if (kind === 'passive') return { cy, r: 0, xs: [] as number[] }
    const fx0 = x0 + 0.012
    const fx1 = L / 2 - 0.008
    const seg = (fx1 - fx0) / fans
    const r = Math.min(Hs * 0.44, seg * 0.47)
    return { cy, r, xs: Array.from({ length: fans }, (_, i) => fx0 + seg * (i + 0.5)) }
  }, [kind, fans, Hs, L, x0])

  const finFront = Math.max(0.0055, zFront - PLATE_T - (kind === 'passive' ? 0.0005 : 0.0055))
  const finBack = 0.0022
  const finDepth = finFront - finBack

  // ---- shroud: bevelled front plate with fan openings, end caps, bottom rail
  const shroudGeo = useOwnedGeo(() => {
    const shape = roundedRectShape(x0 + 0.004 + BEV, 0.001 + BEV, L / 2 - BEV, Hs - BEV, 0.009)
    for (const x of fanLayout.xs) {
      const h = new THREE.Path()
      h.absarc(x, fanLayout.cy, fanLayout.r, 0, Math.PI * 2, true)
      shape.holes.push(h)
    }
    const plate = new THREE.ExtrudeGeometry(shape, {
      depth: PLATE_D,
      bevelEnabled: true,
      bevelThickness: BEV,
      bevelSize: BEV,
      bevelSegments: 2,
      curveSegments: 28,
    })
    const zc = (finBack + zFront - PLATE_T) / 2
    const dz = zFront - PLATE_T - finBack + 0.001
    const parts: Part[] = [[plate, mat(0, 0, zFront - PLATE_D - BEV)]]
    // raised lip around each fan opening
    for (const x of fanLayout.xs) {
      parts.push([ringGeo(0, 0.05), mat(x, fanLayout.cy, zFront - 0.0006, 0, 0, 0, fanLayout.r + 0.0012)])
    }
    if (kind !== 'passive') {
      parts.push([rbox(0.006, Hs - 0.002, dz, 0.0015), mat(L / 2 - 0.003, Hs / 2 + 0.0005, zc)])
      parts.push([rbox(0.006, Hs - 0.002, dz, 0.0015), mat(x0 + 0.007, Hs / 2 + 0.0005, zc)])
    }
    parts.push([rbox(L - 0.012, 0.005, dz, 0.0015), mat(0.002, 0.0035, zc)])
    if (kind !== 'fans') {
      // closed blower / server shroud also covers the top edge
      parts.push([rbox(L - 0.012, 0.004, dz, 0.0015), mat(0.002, Hs - 0.002, zc)])
    }
    const out = merge(parts)
    plate.dispose()
    return out
  }, [L, Hs, zFront, x0, kind, fanLayout])

  // ---- vendor accents (silver X-frame, red / blue pinstripes)
  const accentGeo = useOwnedGeo(() => {
    const parts: Part[] = []
    const zf = zFront + 0.0004
    const { xs, r, cy } = fanLayout
    const railLen = L - 0.03
    const rail = (y: number, w = 0.0022) => parts.push([box(railLen, w, 0.0012), mat(0.004, y, zf)])
    if (gpu.vendor === 'nvidia') {
      rail(Hs - 0.0055)
      rail(0.0075)
      if (kind === 'fans') {
        for (const x of xs) parts.push([ringGeo(0, 0.05), mat(x, cy, zf, 0, 0, 0, r + 0.0032)])
        // X struts between neighbouring fans and half X at both ends
        const pts = [x0 + 0.012, ...xs.slice(1).map((x, i) => (x + xs[i]) / 2), L / 2 - 0.008]
        pts.forEach((mx, i) => {
          const g2 = i === 0 || i === pts.length - 1 ? 0.0 : r * 0.28
          const top = cy + r * 0.86
          const bot = cy - r * 0.86
          if (g2 > 0) {
            parts.push(bar(mx - g2, top, mx + g2, bot, zf, 0.0026, 0.0012))
            parts.push(bar(mx - g2, bot, mx + g2, top, zf, 0.0026, 0.0012))
          }
        })
      } else {
        // closed card: one long X across the plate
        parts.push(bar(x0 + 0.02, Hs - 0.01, L / 2 - 0.02, 0.01, zf, 0.003, 0.0012))
        parts.push(bar(x0 + 0.02, 0.01, L / 2 - 0.02, Hs - 0.01, zf, 0.003, 0.0012))
      }
    } else if (gpu.vendor === 'amd') {
      rail(Hs - 0.0045, 0.0016)
      rail(0.0065, 0.0016)
      // three angled stripes near the far end
      for (let i = 0; i < 3; i++) {
        const x = L / 2 - 0.006 - i * 0.0045
        parts.push(bar(x, Hs - 0.012, x - 0.01, 0.012, zf, 0.0018, 0.0012))
      }
    } else {
      rail(Hs - 0.005, 0.002)
      rail(0.007, 0.002)
    }
    if (kind === 'passive') {
      // server card: raised ribs across the closed plate
      for (let i = 0; i < 7; i++) {
        const y = 0.02 + (i * (Hs - 0.04)) / 6
        parts.push([rbox(L * 0.62, 0.003, 0.0016, 0.0006), mat(0.03, y, zf)])
      }
    }
    return merge(parts)
  }, [gpu.vendor, L, Hs, zFront, x0, kind, fanLayout])

  // ---- black bits: I/O ports on the bracket, power connectors on the top edge
  const powerPlugs = powerPlugCount(gpu)
  const darkGeo = useOwnedGeo(() => {
    const parts: Part[] = []
    const zp = zBack + 0.0095
    for (let i = 0; i < 4; i++) parts.push([rbox(0.003, 0.0135, 0.0058, 0.0008), mat(x0 - 0.0016, 0.012 + i * 0.022, zp)])
    // exhaust grille on the second slot of the bracket
    if (g.slotSpan > 1) parts.push([rbox(0.0026, 0.09, 0.012, 0.002), mat(x0 - 0.0014, 0.052, zBack + 0.03)])
    for (let i = 0; i < powerPlugs; i++) {
      parts.push([rbox(0.021, 0.008, 0.0078, 0.0012), mat(L / 2 - 0.03 - i * 0.024, Hs + 0.0035, 0.0062)])
    }
    return merge(parts)
  }, [x0, zBack, L, Hs, powerPlugs, g.slotSpan])

  // ---- metal bracket
  const bracketGeo = useOwnedGeo(() => {
    const bw = g.slotSpan * SLOT_PITCH - 0.002
    const zc = zBack + bw / 2
    return merge([
      [box(0.0012, 0.124, bw), mat(x0 - 0.0006, 0.0535, zc)],
      [box(0.011, 0.0012, bw), mat(x0 - 0.0055, 0.1155, zc)],
    ])
  }, [x0, zBack, g.slotSpan])

  // ---- heatsink fins (instanced): denser and thicker on big cards
  const finGeo = useMemo(() => box(0.0004 + s * 0.0003, Hs - 0.009, finDepth), [s, Hs, finDepth])
  const finMats = useMemo(() => {
    const pitch = 0.0034 - s * 0.0013
    const a = x0 + 0.011
    const b = kind === 'blower' ? fanLayout.xs[0] - fanLayout.r - 0.004 : L / 2 - 0.007
    const n = Math.max(8, Math.floor((b - a) / pitch))
    const zc = (finBack + finFront) / 2
    return Array.from({ length: n }, (_, i) => mat(a + ((i + 0.5) * (b - a)) / n, Hs / 2 + 0.0005, zc))
  }, [s, x0, L, Hs, finFront, kind, fanLayout])

  // ---- heat pipes bending over the top edge
  const pipeGeo = useOwnedGeo(
    () =>
      // half torus in the xy plane
      new THREE.TorusGeometry(inTower ? 0.0075 : 0.009, (0.0026 + s * 0.0006) * (inTower ? 0.8 : 1), 6, 12, Math.PI),
    [s, inTower],
  )
  const pipeMats = useMemo(() => {
    if (kind !== 'fans') return []
    const n = 2 + Math.round(s * 6)
    const spacing = 0.019
    const zA = finBack + finDepth * 0.32
    const zB = finBack + finDepth * 0.68
    return Array.from({ length: n }, (_, i) =>
      mat((i - (n - 1) / 2) * spacing - L * 0.08, Hs - (inTower ? 0.0112 : 0.0098), i % 2 ? zA : zB),
    )
  }, [s, Hs, L, finDepth, kind, inTower])

  // ---- glow strip on the top edge, wider for flagship cards
  const glowColor = look.glow ?? cosmetics.accent
  const glowMat = useGlow(glowColor, cosmetics.rgb, 2.4)
  const ringMat = useGlow(cosmetics.accent, cosmetics.rgb, 2.0, 1.2)
  const glowGeo = useOwnedGeo(() => {
    const gl = L * (0.18 + 0.5 * s)
    const parts: Part[] = [[rbox(gl, 0.0018, 0.0034, 0.0008), mat(L / 2 - 0.02 - gl / 2, Hs + 0.0006, zFront - 0.0032)]]
    if (s > 0.55) parts.push([rbox(0.0018, Hs * 0.7, 0.0034, 0.0008), mat(L / 2 + 0.0006, Hs / 2, zFront - 0.0032)])
    return merge(parts)
  }, [L, s, Hs, zFront])

  const fanSpots = useMemo<FanSpot[]>(() => {
    if (kind === 'blower') {
      const depth = zFront - PLATE_T - finBack
      return fanLayout.xs.map((x) => ({
        p: [x, fanLayout.cy, finBack + depth / 2] as [number, number, number],
        s: fanLayout.r * 0.96,
        sz: (depth * 0.9) / 0.7,
      }))
    }
    const zr = zFront - PLATE_T - 0.0006
    return fanLayout.xs.map((x, i) => ({
      p: [x, fanLayout.cy, zr] as [number, number, number],
      s: fanLayout.r * 1.06,
      sz: 0.0075 / 0.36,
      dir: i % 2 ? (-1 as const) : (1 as const),
    }))
  }, [fanLayout, zFront, kind])

  const hasBackplate = s > 0.1 || gpu.memoryGB >= 12
  const Lp = L - 0.012
  const pipesMat = inTower ? M.pipeDim() : look.pipes === 'copper' ? M.copper() : M.nickel()

  return (
    <group>
      {/* PCB + gold edge */}
      <mesh geometry={rbox(Lp, PCB_H, 0.0016, 0.0006)} material={M.pcb()} position={[x0 + Lp / 2, PCB_H / 2, 0]} />
      <mesh geometry={box(0.085, FINGER_H, 0.0018)} material={M.gold()} position={[x0 + 0.0825, -FINGER_H / 2, 0]} />
      {hasBackplate && (
        <mesh
          geometry={rbox(Lp - 0.002, Math.min(Hs, 0.112), 0.0022, 0.001)}
          material={gpu.vendor === 'nvidia' ? M.graphite() : M.darkMetal()}
          position={[x0 + 0.001 + Lp / 2, Math.min(Hs, 0.112) / 2 + 0.002, zBack + 0.0011]}
        />
      )}
      <mesh geometry={bracketGeo} material={M.alu()} />
      <mesh geometry={darkGeo} material={M.black()} />
      <StaticInstances geo={finGeo} material={M.alu()} matrices={finMats} />
      <StaticInstances geo={pipeGeo} material={pipesMat} matrices={pipeMats} />
      <mesh geometry={shroudGeo} material={vendorShroudMat(gpu.vendor)} />
      <mesh geometry={accentGeo} material={vendorAccentMat(gpu.vendor)} />
      <mesh geometry={glowGeo} material={glowMat} />
      {fanSpots.length > 0 && (
        <FanArray
          spots={fanSpots}
          rotorGeo={kind === 'blower' ? blowerRotorGeo() : fanRotorGeo(gpu.vendor === 'amd' ? 11 : 9)}
          rotorMat={M.rotor()}
          ringGeo={kind === 'fans' ? ringGeo(0.17, 0.03, 0.925) : undefined}
          ringMat={ringMat}
          speed={kind === 'blower' ? 11 : 6 + s * 2}
        />
      )}
      {/* blower intake hub cap reads better with a dark well behind it */}
      {kind === 'blower' && (
        <mesh
          geometry={cylZ(fanLayout.r * 1.02, 0.002, 28)}
          material={M.black()}
          position={[fanLayout.xs[0], fanLayout.cy, finBack + 0.001]}
        />
      )}
    </group>
  )
}

/** Card outer size in its own frame, meters: [length, height, thickness] */
export function gpuSize(gpu: GpuVisual): [number, number, number] {
  const g = gpuMetrics(gpu)
  return [g.L + 0.011, g.Hs + FINGER_H + (gpu.watts >= 120 ? 0.0075 : 0.002), g.zFront - g.zBack]
}

/**
 * A standalone graphics card "piece": standing upright on the floor (y = 0),
 * fans facing +z (the camera), centered on x and z. Drops in when it mounts.
 */
export function GpuModel({ gpu, cosmetics }: { gpu: GpuVisual; cosmetics: Cosmetics }) {
  const g = gpuMetrics(gpu)
  const zMid = (g.zFront + g.zBack) / 2
  return (
    <MountIn key={gpu.id} from={[0, 0.06, 0]} duration={0.55}>
      <group position={[0.0055, FINGER_H, -zMid]}>
        <GpuCard gpu={gpu} cosmetics={cosmetics} />
      </group>
    </MountIn>
  )
}
