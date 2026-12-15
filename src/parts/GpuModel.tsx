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
  P,
  VENDOR_LOOK,
  bar,
  blowerRotorGeo,
  box,
  clamp,
  cylZ,
  fanRotorGeo,
  finGeo,
  mat,
  merge,
  rbox,
  ringGeo,
  roundedRectShape,
  vendorAccentMat,
  vendorBackplateMat,
  vendorShroudMat,
  type Part,
} from './lib'
import { lightBarTexture } from './surface'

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

/** Power cables the card takes (one per connector) */
export function powerPlugCount(gpu: GpuVisual): number {
  return powerPlugXs(gpu).length
}

/** Cards from the 12V-2x6 era use one 16-pin connector; older ones use 8-pins */
export function usesSixteenPin(gpu: GpuVisual): boolean {
  if (gpu.vendor !== 'nvidia' || gpu.watts < 120) return false
  return /rtx-(40|50)\d\d|ada|blackwell|rtx-pro|3090-ti/.test(gpu.id)
}

/**
 * Connector centres along the card's top edge (card x). 8-pins: the first one 30 mm from the
 * far end, 24 mm apart. A 16-pin sits further in, near the middle of the board.
 */
export function powerPlugXs(gpu: GpuVisual): number[] {
  if (gpu.watts < 120) return []
  const L = gpuMetrics(gpu).L
  if (usesSixteenPin(gpu)) return [L * 0.12]
  const n = gpu.watts < 230 ? 1 : gpu.watts < 330 ? 2 : 3
  return Array.from({ length: n }, (_, i) => L / 2 - 0.03 - i * 0.024)
}

const PLATE_D = 0.0025
const BEV = 0.001
const PLATE_T = PLATE_D + 2 * BEV

// ---------------------------------------------------------------- shared card parts

/** Rounded slot outline as a hole path (centre, size), clockwise */
function slotHole(cx: number, cy: number, w: number, h: number, r: number): THREE.Path {
  const p = new THREE.Path()
  const x0 = cx - w / 2
  const x1 = cx + w / 2
  const y0 = cy - h / 2
  const y1 = cy + h / 2
  const rr = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5)
  p.moveTo(x0 + rr, y0)
  p.absarc(x0 + rr, y0 + rr, rr, -Math.PI / 2, -Math.PI, true)
  p.lineTo(x0, y1 - rr)
  p.absarc(x0 + rr, y1 - rr, rr, Math.PI, Math.PI / 2, true)
  p.lineTo(x1 - rr, y1)
  p.absarc(x1 - rr, y1 - rr, rr, Math.PI / 2, 0, true)
  p.lineTo(x1, y0 + rr)
  p.absarc(x1 - rr, y0 + rr, rr, 0, -Math.PI / 2, true)
  return p
}

/**
 * PCIe x16 edge: a short key segment by the bracket, the notch, then the long segment. UVs put one
 * texture repeat per 1 mm pad along x and the finger height along v.
 */
function fingerGeo(): THREE.BufferGeometry {
  const make = (x0: number, x1: number) => {
    const g = new THREE.BoxGeometry(x1 - x0, FINGER_H, 0.0016)
    g.translate((x0 + x1) / 2, -FINGER_H / 2, 0)
    return g
  }
  const a = make(0.0395, 0.0512)
  const b = make(0.0531, 0.1255)
  const parts: Part[] = [
    [a, new THREE.Matrix4()],
    [b, new THREE.Matrix4()],
  ]
  const g = merge(parts, 'keep')
  a.dispose()
  b.dispose()
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - 0.0395) / 0.001, (pos.getY(i) + FINGER_H) / FINGER_H)
  uv.needsUpdate = true
  return g
}
let fingerCache: THREE.BufferGeometry | null = null
function fingers() {
  return (fingerCache ??= fingerGeo())
}

/** 2 x 4 PCIe 8-pin receptacle (or 2 x 6 for the 16-pin), open pin wells on top, base at y = 0 */
function receptacleParts(kind: '16pin' | '8pin', x: number, y: number, z: number): Part[] {
  const cols = kind === '16pin' ? 6 : 4
  const pitch = kind === '16pin' ? 0.003 : 0.0042
  const hole = kind === '16pin' ? 0.0022 : 0.0033
  const W = cols * pitch + 0.0022
  const D = 2 * pitch + 0.0022
  const H = kind === '16pin' ? 0.0068 : 0.0075
  const shape = roundedRectShape(-W / 2, -D / 2, W / 2, D / 2, 0.0006)
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < 2; r++) {
      shape.holes.push(slotHole((c - (cols - 1) / 2) * pitch, (r - 0.5) * pitch, hole, hole, 0.0005))
    }
  const housing = new THREE.ExtrudeGeometry(shape, { depth: H - 0.0012, bevelEnabled: false, curveSegments: 3 })
  // shape plane is xz, extrusion goes up (+y)
  housing.rotateX(-Math.PI / 2)
  const parts: Part[] = [
    [housing, mat(x, y + 0.0012, z)],
    // well floor and base
    [box(W, 0.0012, D), mat(x, y + 0.0006, z)],
    // latch ridge on the side
    [box(0.0042, 0.0034, 0.0012), mat(x, y + H - 0.0024, z + D / 2 + 0.0006)],
  ]
  if (kind === '16pin') {
    // four small sense pins in their own block beside the main pins
    parts.push([box(W * 0.55, H * 0.55, 0.0022), mat(x, y + H * 0.275, z - D / 2 - 0.0011)])
  }
  return parts
}

export interface CardParts {
  card: GpuVisual
  cosmetics: Cosmetics
  inTower?: boolean
}

/**
 * The card in its own frame (see top of file). Exported for the tower.
 * `inTower` tones the fins and heat-pipe ends down so they don't read as bright arcs through the glass.
 */
export function GpuCard({ gpu, cosmetics, inTower = false }: { gpu: GpuVisual; cosmetics: Cosmetics; inTower?: boolean }) {
  const g = useMemo(() => gpuMetrics(gpu), [gpu])
  const { L, Hs, s, zBack, zFront, x0, kind } = g
  const look = VENDOR_LOOK[gpu.vendor] ?? VENDOR_LOOK.other
  const fans = kind === 'fans' ? gpu.fans : kind === 'blower' ? 1 : 0
  // big open-air cards vent straight through the far end (no PCB or backplate there)
  const flow = kind === 'fans' && s > 0.3 && gpu.fans >= 2 ? Math.min(0.095, L * 0.3) : 0
  const pcbEnd = L / 2 - flow - 0.006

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
      bevelSegments: 3,
      curveSegments: 40,
    })
    const zc = (finBack + zFront - PLATE_T) / 2
    const dz = zFront - PLATE_T - finBack + 0.001
    const parts: Part[] = [[plate, mat(0, 0, zFront - PLATE_D - BEV)]]
    // rolled lip around each fan opening
    for (const x of fanLayout.xs) {
      parts.push([ringGeo(0, 0.028), mat(x, fanLayout.cy, zFront - 0.0008, 0, 0, 0, fanLayout.r + 0.0008)])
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
    const rail = (y: number, w = 0.0022) => parts.push([rbox(railLen, w, 0.0012, 0.0004), mat(0.004, y, zf)])
    if (gpu.vendor === 'nvidia') {
      rail(Hs - 0.0055)
      rail(0.0075)
      if (kind === 'fans') {
        for (const x of xs) parts.push([ringGeo(0, 0.05), mat(x, cy, zf, 0, 0, 0, r + 0.0032)])
        // X struts between neighbouring fans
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

  // ---- black plastic + small hardware: I/O ports, power receptacles, fan stators, screws
  const plugXs = useMemo(() => powerPlugXs(gpu), [gpu])
  const sixteen = usesSixteenPin(gpu)
  const darkGeo = useOwnedGeo(() => {
    const parts: Part[] = []
    const zp = zBack + 0.0095
    // port bodies (DisplayPort / HDMI), recessed behind the bracket openings
    for (let i = 0; i < 4; i++) parts.push([rbox(0.0034, 0.0118, 0.0046, 0.0006), mat(x0 - 0.0008, 0.012 + i * 0.022, zp)])
    // dark chamber behind the bracket vents
    if (g.slotSpan > 1) parts.push([box(0.0012, 0.1, g.slotSpan * SLOT_PITCH - 0.022), mat(x0 + 0.0035, 0.054, zBack + 0.0195 + (g.slotSpan * SLOT_PITCH - 0.022) / 2)])
    // power receptacles on the top edge
    for (const x of plugXs) parts.push(...receptacleParts(sixteen ? '16pin' : '8pin', x, Hs - 0.0008, 0.0062))
    // fan stators: motor seat and three struts behind each rotor
    if (kind === 'fans') {
      const zs = finFront + 0.0007
      for (const x of fanLayout.xs) {
        const r = fanLayout.r
        parts.push([cylZ(r * 0.31, 0.0012, 28), mat(x, fanLayout.cy, zs)])
        for (let k = 0; k < 3; k++) {
          const a = Math.PI / 2 + (k * Math.PI * 2) / 3
          const rm = r * 0.65
          parts.push([box(r * 0.72, 0.0016, 0.001), mat(x + Math.cos(a) * rm, fanLayout.cy + Math.sin(a) * rm, zs, 0, 0, a)])
        }
      }
    }
    // backplate screws (black oxide)
    if (g.s > 0.1 || gpu.memoryGB >= 12) {
      const bx0 = x0 + 0.012
      const bx1 = pcbEnd - 0.008
      const yTop = Math.min(Hs, 0.112) - 0.004
      const screws: [number, number][] = [
        [bx0, 0.008],
        [bx0, yTop],
        [bx1, 0.008],
        [bx1, yTop],
        [x0 + L * 0.3, 0.05],
        [x0 + L * 0.3 + 0.024, 0.05],
        [x0 + L * 0.3, 0.074],
        [x0 + L * 0.3 + 0.024, 0.074],
      ]
      for (const [sx, sy] of screws) parts.push([cylZ(0.0012, 0.0006, 12), mat(sx, sy, zBack + 0.0005)])
    }
    return merge(parts)
  }, [x0, zBack, L, Hs, plugXs, sixteen, g.slotSpan, g.s, gpu.memoryGB, kind, finFront, fanLayout, pcbEnd])

  // ---- I/O bracket: plated steel with port cut-outs, vent slots and the screw tab
  const bracketGeo = useOwnedGeo(() => {
    const bw = g.slotSpan * SLOT_PITCH - 0.002
    // shape in (bracket width = card z from zBack, height = card y)
    const shape = new THREE.Shape()
    shape.moveTo(0, -0.0085)
    shape.lineTo(bw, -0.0085)
    shape.lineTo(bw, 0.1155)
    shape.lineTo(0, 0.1155)
    shape.lineTo(0, -0.0085)
    for (let i = 0; i < 4; i++) shape.holes.push(slotHole(0.0095, 0.012 + i * 0.022, 0.0062, 0.0142, 0.0009))
    // vents over the second slot and above the ports
    const vents: [number, number, number, number][] = []
    if (g.slotSpan > 1) {
      const s0 = 0.02
      const s1 = bw - 0.0025
      const cols = Math.max(2, Math.floor((s1 - s0) / 0.0036))
      const pitch = (s1 - s0) / cols
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < 8; r++) vents.push([s0 + pitch * (c + 0.5), 0.008 + r * 0.0122, pitch * 0.55, 0.0094])
    }
    for (let c = 0; c < 3; c++) vents.push([0.0042 + c * 0.0036, 0.1, 0.002, 0.012])
    for (const [cx, cy, w, h] of vents) shape.holes.push(slotHole(cx, cy, w, h, w * 0.49))
    const plate = new THREE.ExtrudeGeometry(shape, { depth: 0.0012, bevelEnabled: false, curveSegments: 3 })
    // shape x -> card z, extrusion -> card -x
    plate.rotateY(-Math.PI / 2)
    const parts: Part[] = [
      [plate, mat(x0, 0, zBack)],
      [rbox(0.011, 0.0012, bw, 0.0004), mat(x0 - 0.0055, 0.1155, zBack + bw / 2)],
    ]
    // metal shells around each port, standing proud of the bracket
    for (let i = 0; i < 4; i++) {
      const y = 0.012 + i * 0.022
      const zc = zBack + 0.0095
      const sx = x0 - 0.0019
      parts.push([box(0.0015, 0.0006, 0.0058), mat(sx, y + 0.0068, zc)])
      parts.push([box(0.0015, 0.0006, 0.0058), mat(sx, y - 0.0068, zc)])
      parts.push([box(0.0015, 0.0136, 0.0006), mat(sx, y, zc + 0.0029)])
      parts.push([box(0.0015, 0.0136, 0.0006), mat(sx, y, zc - 0.0029)])
    }
    const out = merge(parts)
    plate.dispose()
    return out
  }, [x0, zBack, g.slotSpan])

  // ---- backplate: stops short of the flow-through window on big cards
  const hasBackplate = s > 0.1 || gpu.memoryGB >= 12
  const backGeo = useOwnedGeo(() => {
    if (!hasBackplate) return new THREE.BufferGeometry()
    const bh = Math.min(Hs, 0.112)
    const len = pcbEnd - (x0 + 0.001)
    const parts: Part[] = [[rbox(len, bh, 0.0022, 0.001, 3), mat(x0 + 0.001 + len / 2, bh / 2 + 0.002, zBack + 0.0019)]]
    // a raised plate over the GPU core area
    parts.push([rbox(0.06, 0.048, 0.0009, 0.0004, 2), mat(x0 + L * 0.3 + 0.012, 0.062, zBack + 0.00045)])
    return merge(parts)
  }, [hasBackplate, Hs, pcbEnd, x0, zBack, L])

  // ---- heatsink fins (instanced, one plate scaled per instance): denser and thicker on big cards
  const finT = 0.0004 + s * 0.0003
  const finUnit = useMemo(() => finGeo('x', finT, 1, 1, [0.5, 0.7, 0.5, 0.95]), [finT])
  const finMats = useMemo(() => {
    const pitch = 0.0034 - s * 0.0013
    const a = x0 + 0.011
    const b = kind === 'blower' ? fanLayout.xs[0] - fanLayout.r - 0.004 : L / 2 - 0.007
    const n = Math.max(8, Math.floor((b - a) / pitch))
    const fh = Hs - 0.009
    const zc = (finBack + finFront) / 2
    // flow-through fins run the full card thickness
    const fz0 = zBack + 0.0006
    const fzc = (fz0 + finFront) / 2
    const fd = finFront - fz0
    return Array.from({ length: n }, (_, i) => {
      const x = a + ((i + 0.5) * (b - a)) / n
      const through = flow > 0 && x > pcbEnd + 0.002
      return through ? mat(x, Hs / 2 + 0.0005, fzc, 0, 0, 0, 1, fh, fd) : mat(x, Hs / 2 + 0.0005, zc, 0, 0, 0, 1, fh, finDepth)
    })
  }, [s, x0, L, Hs, finFront, finDepth, kind, fanLayout, flow, pcbEnd, zBack])

  // ---- heat pipes bending over the top edge (board-partner style coolers, not the reference look)
  const showPipes = kind === 'fans' && gpu.vendor !== 'nvidia'
  const pipeGeo = useOwnedGeo(
    () =>
      // half torus in the xy plane
      new THREE.TorusGeometry(inTower ? 0.0075 : 0.009, (0.0026 + s * 0.0006) * (inTower ? 0.8 : 1), 8, 14, Math.PI),
    [s, inTower],
  )
  const pipeMats = useMemo(() => {
    if (!showPipes) return []
    const n = 2 + Math.round(s * 6)
    const spacing = 0.019
    const zA = finBack + finDepth * 0.32
    const zB = finBack + finDepth * 0.68
    return Array.from({ length: n }, (_, i) =>
      mat((i - (n - 1) / 2) * spacing - L * 0.08, Hs - (inTower ? 0.0112 : 0.0098), i % 2 ? zA : zB),
    )
  }, [s, Hs, L, finDepth, showPipes, inTower])

  // ---- frosted light bar on the top edge, wider for flagship cards; a vertical one at the end
  const glowColor = look.glow ?? cosmetics.accent
  const glowMat = useGlow(glowColor, cosmetics.rgb, 2.2, 1.2, lightBarTexture())
  const ringMat = useGlow(cosmetics.accent, cosmetics.rgb, 1.6, 1.2)
  const glowGeo = useOwnedGeo(() => {
    const gl = L * (0.18 + 0.5 * s)
    const parts: Part[] = [[rbox(gl, 0.0018, 0.0034, 0.0008), mat(L / 2 - 0.02 - gl / 2, Hs + 0.0006, zFront - 0.0032)]]
    // long axis turned to y so the texture fades along its length
    if (s > 0.55) parts.push([rbox(Hs * 0.7, 0.0018, 0.0034, 0.0008), mat(L / 2 + 0.0006, Hs / 2, zFront - 0.0032, 0, 0, Math.PI / 2)])
    return merge(parts, 'keep')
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
      s: fanLayout.r * 1.04,
      sz: 0.0075 / 0.36,
      dir: i % 2 ? (-1 as const) : (1 as const),
    }))
  }, [fanLayout, zFront, kind])

  const pcbLen = pcbEnd - x0
  const pipesMat = inTower ? M.pipeDim() : look.pipes === 'copper' ? M.copper() : M.nickel()

  return (
    <group>
      {/* PCB + PCIe edge contacts */}
      <mesh geometry={P(rbox(pcbLen, PCB_H, 0.0016, 0.0006))} material={M.pcb()} position={[x0 + pcbLen / 2, PCB_H / 2, 0]} />
      <mesh geometry={fingers()} material={M.fingers()} position={[x0, 0, 0]} />
      {hasBackplate && <mesh geometry={backGeo} material={vendorBackplateMat(gpu.vendor)} />}
      <mesh geometry={bracketGeo} material={M.bracket()} />
      <mesh geometry={darkGeo} material={M.black()} />
      <StaticInstances geo={finUnit} material={inTower ? M.finDim() : M.fin()} matrices={finMats} />
      <StaticInstances geo={pipeGeo} material={pipesMat} matrices={pipeMats} />
      <mesh geometry={shroudGeo} material={vendorShroudMat(gpu.vendor)} />
      <mesh geometry={accentGeo} material={vendorAccentMat(gpu.vendor)} />
      <mesh geometry={glowGeo} material={glowMat} />
      {fanSpots.length > 0 && (
        <FanArray
          spots={fanSpots}
          rotorGeo={kind === 'blower' ? blowerRotorGeo() : fanRotorGeo(gpu.vendor === 'amd' ? 11 : 9)}
          rotorMat={M.rotor()}
          ringGeo={kind === 'fans' ? ringGeo(0.17, 0.022, 0.93) : undefined}
          ringMat={ringMat}
          speed={kind === 'blower' ? 11 : 6 + s * 2}
        />
      )}
      {/* blower intake hub cap reads better with a dark well behind it */}
      {kind === 'blower' && (
        <mesh
          geometry={P(cylZ(fanLayout.r * 1.02, 0.002, 28))}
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
