// PC tower with tempered glass on both sides.
// Case front faces +x, rear (I/O, card brackets) faces -x. The motherboard sits on a light
// tray near the -z side; between the tray and the -z glass is a cable chamber, and under the
// main chamber is a PSU basement whose top is a three-fan tray.
// Up to 7 case fans: 3 front intakes (top to bottom), 3 floor intakes (front to rear), 1 top exhaust.
// Grows into a taller, wider workstation tower for 3+ cards or 256 GB+ of RAM.
import { motion } from '../motion'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Cosmetics, GpuVisual } from '../types'
import {
  FanArray,
  FanSlots,
  MountIn,
  SmoothGroup,
  StaticInstances,
  useGlow,
  useMeshMat,
  useOwnedGeo,
  usePaint,
  type FanSlot,
  type FanSpot,
} from './anim'
import { GpuCard, SLOT_PITCH, gpuMetrics, powerPlugCount, powerPlugXs, usesSixteenPin } from './GpuModel'
import {
  M,
  P,
  ShadowDecals,
  box,
  cachedGeo,
  clamp,
  cylY,
  cylZ,
  fanFrameGeo,
  fanRotorGeo,
  finGeo,
  luminance,
  mat,
  merge,
  meshAlphaTexture,
  mixHex,
  rbox,
  ringGeo,
  strandGeo,
  tiledPlane,
  type Part,
} from './lib'

type V3 = [number, number, number]

/** Case fans installed when the prop is missing */
export const DEFAULT_CASE_FANS = 3
const MAX_CASE_FANS = 7

const FOOT = 0.022 // feet lift the body this far off the floor
const PANEL = 0.008 // top / bottom slab
const FRONT = 0.014 // front fascia depth
const PILLAR = 0.012
const GLASS_IN = 0.006 // glass inner face, in from the outer side
const REAR_CH = 0.03 // cable chamber, outer side to tray centre
const PSU_L = 0.15
const PSU_H = 0.086
const PSU_D = 0.14
const MESH_TILE = 0.0042
const STRAND_R = 0.0021

interface Layout {
  ws: boolean
  W: number
  D: number
  H: number
  floorY: number
  shroudTop: number
  slot0Y: number
  slotCount: number
  slotIdx: number[]
  /** case slots each card blocks */
  spans: number[]
  zt: number // tray centre z
  zb: number // motherboard front surface z
  zIn: number // +z glass inner face
  zc: number // main chamber centre z
  xf: number // front of the body, behind the fascia
  xr: number // board rear edge x
  Bw: number
  bb: number // board bottom y
  bt: number // board top y
  cx: number
  cy: number
  x0: number // card bracket x
  sMax: number // biggest fan (radius scale) this case takes
  sF: number // front fans
  sB: number // floor fans
  bx0: number // floor fan tray, x range
  bx1: number
  xShEnd: number // basement front end
  xLane: number // GPU power cables turn back to the tray here
  xPsu: number // PSU front face
  psuTop: number
  ram: { count: number; tall: boolean; both: boolean }
}

function ramConfig(ramGB: number) {
  if (ramGB >= 256) return { count: 8, tall: true, both: true }
  if (ramGB >= 128) return { count: 4, tall: true, both: false }
  if (ramGB > 48) return { count: 4, tall: false, both: false }
  if (ramGB > 8) return { count: 2, tall: false, both: false }
  return { count: 1, tall: false, both: false }
}

export function towerLayout(gpus: GpuVisual[], ramGB: number): Layout {
  const ram = ramConfig(ramGB)
  const ws = gpus.length >= 3 || ram.both
  const slotIdx: number[] = []
  const spans: number[] = []
  let idx = 0
  let lowestRel = 0
  let maxLen = 0
  for (const g of gpus) {
    const m = gpuMetrics(g)
    slotIdx.push(idx)
    spans.push(m.slotSpan)
    lowestRel = Math.max(lowestRel, idx * SLOT_PITCH + m.zFront)
    maxLen = Math.max(maxLen, m.L)
    idx += m.slotSpan
  }
  const slotCount = Math.max(7, idx)
  const W = ws ? 0.265 : 0.235
  const D = Math.max(ws ? 0.54 : 0.47, maxLen + (ws ? 0.17 : 0.145))
  const floorY = FOOT
  const sMax = ws ? 0.07 : 0.06
  const xf = D / 2 - FRONT
  const frontFanBack = xf - 0.003 - 0.42 * sMax
  const xShEnd = frontFanBack - 0.006
  const bx0 = -D / 2 + PILLAR + 0.004
  const bx1 = xShEnd - 0.004
  const sB = Math.min(sMax, (bx1 - bx0) / 6 - 0.003)
  const psuTop = floorY + PANEL + 0.004 + PSU_H
  const shroudTop = psuTop + 0.004 + 0.42 * sB + 0.003
  const slot0Y = shroudTop + Math.max(ws ? 0.165 : 0.15, lowestRel + 0.016)
  const bt = slot0Y + (ws ? 0.17 : 0.15)
  const H = bt + (ws ? 0.058 : 0.048)
  const sF = Math.min(sMax, (H - floorY - 2 * PANEL - 0.016) / 6.15)
  const bb = Math.max(shroudTop + 0.004, Math.min(slot0Y - 0.13, slot0Y - (slotCount - 1) * SLOT_PITCH - 0.025))
  const zt = -W / 2 + REAR_CH
  const zIn = W / 2 - GLASS_IN
  const xr = -D / 2 + 0.025
  return {
    ws,
    W,
    D,
    H,
    floorY,
    shroudTop,
    slot0Y,
    slotCount,
    slotIdx,
    spans,
    zt,
    zb: zt + 0.0081,
    zIn,
    zc: (zt + 0.0015 + zIn) / 2,
    xf,
    xr,
    Bw: ws ? 0.305 : 0.244,
    bb,
    bt,
    cx: xr + (ws ? 0.15 : 0.12),
    cy: bt - 0.085,
    x0: -D / 2 + 0.013,
    sMax,
    sF,
    sB,
    bx0,
    bx1,
    xShEnd,
    xLane: frontFanBack - 0.022,
    xPsu: -D / 2 + PILLAR + 0.002 + PSU_L,
    psuTop,
    ram,
  }
}

/** Outer bounding box [width x, height y, depth z] of the tower */
export function towerSize(gpus: GpuVisual[], ramGB: number): V3 {
  const l = towerLayout(gpus, ramGB)
  // front I/O buttons stand 2 mm proud of the top
  return [l.D, l.H + 0.002, l.W]
}

/** Box between two corners, as a merge part */
function slab(geoR: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Part {
  return [rbox(x1 - x0, y1 - y0, z1 - z0, geoR), mat((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)]
}

/** A frame of four slabs around a rectangular window in one plane (axis = the thin axis) */
function frameAround(
  axis: 'x' | 'y',
  t0: number,
  t1: number,
  outer: [number, number, number, number],
  win: [number, number, number, number],
  r = 0.0015,
): Part[] {
  // outer / win: [a0, a1, b0, b1]; for axis y: a = x, b = z. For axis x: a = y, b = z.
  const [a0, a1, b0, b1] = outer
  const [wa0, wa1, wb0, wb1] = win
  const rects: [number, number, number, number][] = [
    [a0, wa0, b0, b1],
    [wa1, a1, b0, b1],
    [wa0, wa1, b0, wb0],
    [wa0, wa1, wb1, b1],
  ]
  return rects
    .filter(([p0, p1, q0, q1]) => p1 - p0 > 1e-4 && q1 - q0 > 1e-4)
    .map(([p0, p1, q0, q1]) =>
      axis === 'y' ? slab(r, p0, p1, t0, t1, q0, q1) : slab(r, t0, t1, p0, p1, q0, q1),
    )
}

// ---------------------------------------------------------------- case fans

/** The 7 fan slots in fill order: 3 front (top down), 3 floor (front to rear), 1 top exhaust */
function caseFanSlots(l: Layout): FanSlot[] {
  const { xf, H, sF, sB, sMax, zc, shroudTop, bx0, bx1, zt, zIn } = l
  const out: FanSlot[] = []
  const pitchF = 2 * sF + 0.006
  const yTop = H - PANEL - 0.004 - sF
  for (let i = 0; i < 3; i++) {
    out.push({ p: [xf - 0.003 - 0.21 * sF, yTop - i * pitchF, zc], r: [0, Math.PI / 2, 0], s: sF, from: [0.07, 0.012, 0] })
  }
  const seg = (bx1 - bx0) / 3
  const zB = (zt + 0.002 + zIn - 0.008) / 2
  for (let i = 2; i >= 0; i--) {
    out.push({ p: [bx0 + seg * (i + 0.5), shroudTop - 0.003 - 0.21 * sB, zB], r: [-Math.PI / 2, 0, 0], s: sB, from: [0, 0.09, 0] })
  }
  out.push({ p: [l.cx + 0.012, H - PANEL - 0.002 - 0.21 * sMax, zc], r: [-Math.PI / 2, 0, 0], s: sMax, dir: -1, from: [0, 0.08, 0] })
  return out
}

/** Light rings on both faces of a case fan */
function caseRingGeo() {
  return cachedGeo('caseFanRings', () =>
    merge([
      [ringGeo(0, 0.028, 0.93), mat(0, 0, 0.2)],
      [ringGeo(0, 0.028, 0.93), mat(0, 0, -0.2)],
    ]),
  )
}

// ---------------------------------------------------------------- case shell

function useCaseLook(caseColor: string) {
  const lum = luminance(caseColor)
  const dark = lum < 0.2
  return {
    // powder-coated steel body: fine orange-peel grain under a thin satin sheen
    paint: usePaint(caseColor, dark ? 0.25 : 0.3, dark ? 0.46 : 0.4, { finish: 'fine', bump: 0.2 }),
    // brushed aluminium edge trim: keeps the silhouette visible even for a black case
    trim: usePaint(mixHex(caseColor, '#ffffff', dark ? 0.3 : 0.2), 0.85, dark ? 0.3 : 0.28, { finish: 'brushed', bump: 0.25 }),
    // matte powder-coated interior tray, a little lighter than the parts on it
    tray: usePaint(mixHex(caseColor, dark ? '#c4c8ce' : '#2a2d33', dark ? 0.3 : 0.16), 0.1, 0.58, { finish: 'fine', bump: 0.16, env: 0.75 }),
    meshColor: mixHex(caseColor, '#000000', dark ? 0.2 : 0.42),
  }
}

function useLightBarMat(color: string) {
  const m = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#000000', emissive: new THREE.Color(color), emissiveIntensity: 2.2 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useEffect(() => () => m.dispose(), [m])
  useEffect(() => {
    m.emissive.set(color)
  }, [m, color])
  return m
}

function Shell({ l, cosmetics, fans }: { l: Layout; cosmetics: Cosmetics; fans: number }) {
  const { W, D, H, floorY, shroudTop, xf, zt, zIn, bx0, bx1, xShEnd } = l
  const look = useCaseLook(cosmetics.caseColor)
  const glow = useGlow(cosmetics.accent, cosmetics.rgb, 2.4)
  const ringMat = useGlow(cosmetics.accent, cosmetics.rgb, 2.6, 1.2)
  const meshMat = useMeshMat(look.meshColor, meshAlphaTexture())
  const barColor = cosmetics.rgb ? mixHex('#f4f7ff', cosmetics.accent, 0.22) : '#f4f7ff'
  const barMat = useLightBarMat(barColor)

  // windows: top exhaust mesh, front intake mesh, floor fan tray
  const topWin: [number, number, number, number] = [-D / 2 + 0.03, xf - 0.07, zt + 0.006, zIn - 0.012]
  const frontWin: [number, number, number, number] = [floorY + 0.022, H - 0.03, -W / 2 + 0.016, W / 2 - 0.03]
  const trayWin: [number, number, number, number] = [bx0, bx1, zt + 0.002, zIn - 0.008]
  const ventY = l.cy
  const ventZ = (l.zb + 0.06 + zIn - 0.01) / 2
  const ventS = Math.min(0.11, zIn - 0.01 - (l.zb + 0.06))

  const paintGeo = useOwnedGeo(() => {
    const parts: Part[] = []
    // top slab with exhaust window
    parts.push(...frameAround('y', H - PANEL, H, [-D / 2 + 0.0005, xf - 0.001, -W / 2 + 0.0005, W / 2 - 0.0005], topWin))
    // bottom slab
    parts.push(slab(0.002, -D / 2 + 0.0005, xf - 0.001, floorY, floorY + PANEL, -W / 2 + 0.0005, W / 2 - 0.0005))
    // rear panel
    parts.push(slab(0.002, -D / 2 + 0.0008, -D / 2 + 0.0085, floorY + PANEL, H - PANEL, -W / 2 + 0.001, W / 2 - 0.001))
    // front fascia around the mesh
    parts.push(
      ...frameAround('x', xf - 0.002, D / 2 - 0.001, [floorY + 0.0005, H - 0.0005, -W / 2 + 0.0005, W / 2 - 0.0005], frontWin, 0.002),
    )
    // basement: fan tray rim, glass-side face, front end, cable-chamber floor
    const zLo = -W / 2 + GLASS_IN
    parts.push(
      ...frameAround('y', shroudTop - 0.003, shroudTop, [-D / 2 + 0.0085, xShEnd, zLo, zIn - 0.003], trayWin, 0.001),
    )
    parts.push(slab(0.0012, -D / 2 + 0.0085, xShEnd, floorY + PANEL, shroudTop, zIn - 0.006, zIn - 0.003))
    parts.push(slab(0.0012, xShEnd - 0.003, xShEnd, floorY + PANEL, shroudTop, zLo, zIn - 0.003))
    return merge(parts)
  }, [W, D, H, floorY, shroudTop, xf, zt, zIn, bx0, bx1, xShEnd])

  const trimGeo = useOwnedGeo(() => {
    const parts: Part[] = []
    const yc = (floorY + H) / 2
    const ph = H - floorY - 0.001
    for (const sz of [-1, 1]) {
      const z = sz * (W / 2 - PILLAR / 2)
      parts.push([rbox(PILLAR, ph, PILLAR, 0.003), mat(-D / 2 + PILLAR / 2, yc, z)])
      parts.push([rbox(PILLAR, ph, PILLAR, 0.003), mat(xf - PILLAR / 2, yc, z)])
      const zr = sz * (W / 2 - 0.003)
      parts.push(slab(0.0025, -D / 2, xf, H - PANEL - 0.001, H - 0.0005, zr - 0.003, zr + 0.003))
      parts.push(slab(0.0025, -D / 2, xf, floorY + 0.0005, floorY + PANEL + 0.001, zr - 0.003, zr + 0.003))
    }
    // feet: two rails across the width
    for (const sx of [-1, 1]) parts.push(slab(0.006, sx * (D / 2 - 0.07) - 0.025, sx * (D / 2 - 0.07) + 0.025, 0.003, floorY + 0.002, -W / 2 + 0.012, W / 2 - 0.012))
    // chamfered lip on the basement edge behind the glass
    parts.push(slab(0.0012, -D / 2 + 0.009, xShEnd, shroudTop - 0.0045, shroudTop - 0.0005, zIn - 0.0063, zIn - 0.0027))
    // power button cap
    parts.push([cylY(0.0062, 0.003, 24), mat(xf - 0.032, H + 0.0005, W / 2 - 0.04)])
    return merge(parts)
  }, [W, D, H, floorY, xf, shroudTop, zIn, xShEnd])

  const trayGeo = useOwnedGeo(
    () => merge([slab(0.001, -D / 2 + 0.0085, xf - 0.001, shroudTop, H - PANEL, zt - 0.0015, zt + 0.0015)]),
    [D, xf, shroudTop, H, zt],
  )

  const darkGeo = useOwnedGeo(() => {
    const parts: Part[] = []
    // printed border on the inside of both glass panes
    const gx0 = -D / 2 + PILLAR - 0.001
    const gx1 = xf - PILLAR + 0.001
    const gy0 = floorY + PANEL
    const gy1 = H - PANEL
    const b = 0.007
    for (const sz of [-1, 1]) {
      const z = sz * (W / 2 - 0.006)
      parts.push(slab(0.0003, gx0, gx1, gy1 - b, gy1, z - 0.0004, z + 0.0004))
      parts.push(slab(0.0003, gx0, gx1, gy0, gy0 + b, z - 0.0004, z + 0.0004))
      parts.push(slab(0.0003, gx0, gx0 + b, gy0 + b, gy1 - b, z - 0.0004, z + 0.0004))
      parts.push(slab(0.0003, gx1 - b, gx1, gy0 + b, gy1 - b, z - 0.0004, z + 0.0004))
    }
    // rubber pads under the feet
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      parts.push(slab(0.0012, sx * (D / 2 - 0.07) - 0.022, sx * (D / 2 - 0.07) + 0.022, 0, 0.0035, sz * (W / 2 - 0.035) - 0.02, sz * (W / 2 - 0.035) + 0.02))
    }
    // rear exhaust vent backing (the mesh sits on it)
    parts.push(slab(0.0003, -D / 2 + 0.0002, -D / 2 + 0.001, ventY - ventS / 2, ventY + ventS / 2, ventZ - ventS / 2, ventZ + ventS / 2))
    // front I/O: USB-C, two USB-A, audio
    const ix = xf - 0.032
    parts.push(slab(0.0008, ix - 0.0022, ix + 0.0022, H - 0.001, H + 0.0008, W / 2 - 0.068, W / 2 - 0.059))
    parts.push(slab(0.0008, ix - 0.003, ix + 0.003, H - 0.001, H + 0.0008, W / 2 - 0.09, W / 2 - 0.077))
    parts.push(slab(0.0008, ix - 0.003, ix + 0.003, H - 0.001, H + 0.0008, W / 2 - 0.108, W / 2 - 0.095))
    parts.push([cylY(0.0022, 0.002, 12), mat(ix, H, W / 2 - 0.122)])
    // PSU in the basement, near the -z glass
    const pz0 = -W / 2 + GLASS_IN + 0.004
    parts.push(slab(0.004, l.xPsu - PSU_L, l.xPsu, floorY + PANEL + 0.004, l.psuTop, pz0, pz0 + PSU_D))
    return merge(parts)
  }, [W, D, H, floorY, xf, shroudTop, l.cy, l.zb, l.slot0Y, l.slotCount, l.xPsu, l.psuTop, ventY, ventZ, ventS])

  // rear panel: I/O plate, expansion slot area, PSU opening (graphite, not a black hole)
  const slotTop = l.slot0Y + 0.012
  const slotBot = Math.max(shroudTop + 0.004, l.slot0Y - l.slotCount * SLOT_PITCH)
  const psuY0 = floorY + PANEL + 0.006
  const psuZ0 = -W / 2 + GLASS_IN + 0.01
  const rearGeo = useOwnedGeo(() => {
    const rx0 = -D / 2 + 0.0002
    const rx1 = -D / 2 + 0.001
    return merge([
      slab(0.0004, rx0, rx1, l.cy - 0.09, l.cy + 0.08, l.zb + 0.006, l.zb + 0.054),
      slab(0.0004, rx0, rx1, slotBot, slotTop, l.zb + 0.012, l.zb + 0.128),
      slab(0.0004, rx0, rx1, psuY0, l.psuTop - 0.004, psuZ0, psuZ0 + PSU_D - 0.014),
    ])
  }, [D, l.cy, l.zb, slotBot, slotTop, psuY0, l.psuTop, psuZ0])

  const silverGeo = useOwnedGeo(() => {
    const pz0 = -W / 2 + GLASS_IN + 0.004
    const yc = (floorY + PANEL + 0.004 + l.psuTop) / 2
    const parts: Part[] = [
      // PSU label plate facing the cable-side glass, and its modular panel on the +x face
      slab(0.002, l.xPsu - PSU_L + 0.03, l.xPsu - 0.03, yc - 0.026, yc + 0.026, pz0 - 0.0008, pz0 + 0.001),
      slab(0.001, l.xPsu - 0.001, l.xPsu + 0.0008, yc - 0.03, yc + 0.03, pz0 + 0.03, pz0 + PSU_D - 0.03),
    ]
    // slot cover lips across the rear slot area
    for (let y = slotTop - 0.004; y > slotBot + 0.002; y -= SLOT_PITCH) {
      parts.push(slab(0.0003, -D / 2 - 0.0001, -D / 2 + 0.0011, y - 0.0009, y, l.zb + 0.016, l.zb + 0.124))
    }
    // PSU fan grille
    const gy = (psuY0 + l.psuTop - 0.004) / 2
    const gz = psuZ0 + (PSU_D - 0.014) / 2
    const gr = Math.min(0.034, (l.psuTop - 0.004 - psuY0) / 2 - 0.004)
    for (const k of [1, 0.66, 0.33]) parts.push([ringGeo(0, 0.04, 1), mat(-D / 2 + 0.0007, gy, gz, 0, Math.PI / 2, 0, gr * k)])
    parts.push([box(0.0012, gr * 2, 0.0014), mat(-D / 2 + 0.0007, gy, gz)])
    parts.push([box(0.0012, 0.0014, gr * 2), mat(-D / 2 + 0.0007, gy, gz)])
    return merge(parts)
  }, [W, D, floorY, l.xPsu, l.psuTop, l.zb, slotTop, slotBot, psuY0, psuZ0])

  const glowGeo = useOwnedGeo(() => {
    const parts: Part[] = [
      // vertical light bar on the front fascia, glass side
      slab(0.0006, D / 2 - 0.0018, D / 2 - 0.0002, floorY + 0.03, H - 0.03, W / 2 - 0.016, W / 2 - 0.011),
      // strip along the basement face behind the glass
      slab(0.0006, -D / 2 + 0.03, xShEnd - 0.02, shroudTop - 0.016, shroudTop - 0.013, zIn - 0.0032, zIn - 0.0022),
    ]
    // power button ring
    const ring = ringGeo(0, 0.09, 1)
    parts.push([ring, mat(xf - 0.032, H + 0.0012, W / 2 - 0.04, Math.PI / 2, 0, 0, 0.0068)])
    return merge(parts)
  }, [D, H, W, floorY, xf, shroudTop, zIn, xShEnd])

  const barGeo = useOwnedGeo(
    () => merge([slab(0.0008, -D / 2 + 0.03, xf - 0.03, H - PANEL - 0.0026, H - PANEL - 0.0004, zIn - 0.016, zIn - 0.008)]),
    [D, xf, H, zIn],
  )

  const slots = useMemo(() => caseFanSlots(l), [l])

  // baked occlusion: soft dark bands in the inside corners where the tray meets the case
  const shadowGeo = useOwnedGeo(() => {
    const d = new ShadowDecals()
    const zT = zt + 0.0015 + 0.0004
    const x0 = -D / 2 + 0.0085
    const x1 = xf - 0.001
    const xm = (x0 + x1) / 2
    const len = x1 - x0
    const yTop = H - PANEL
    const ym = (shroudTop + yTop) / 2
    const zm = (zT + zIn) / 2
    const zLen = zIn - zT
    // on the tray, along the top panel, the basement top and the rear panel
    d.add('z', [xm, yTop, zT], len, 0, 0.03, 0.5)
    d.add('z', [xm, shroudTop, zT], len, 0, 0.026, 0.45)
    d.add('z', [x0, ym, zT], 0, yTop - shroudTop, 0.026, 0.45)
    // on the basement top, the top panel and the rear panel, along the tray
    d.add('y', [xm, shroudTop + 0.0004, zT], len, 0, 0.03, 0.45)
    d.add('y', [xm, yTop - 0.0004, zT], len, 0, 0.03, 0.4)
    d.add('x', [x0 + 0.0004, ym, zT], 0, yTop - shroudTop, 0.03, 0.4)
    // where the rear panel meets the basement and the top
    d.add('x', [x0 + 0.0004, shroudTop, zm], zLen, 0, 0.022, 0.32)
    d.add('x', [x0 + 0.0004, yTop, zm], zLen, 0, 0.022, 0.3)
    d.add('y', [x0, shroudTop + 0.0004, zm], 0, zLen, 0.026, 0.32)
    d.add('y', [x0, yTop - 0.0004, zm], 0, zLen, 0.026, 0.28)
    // the PSU sitting on the basement floor (seen through the cable-side glass)
    const pz0 = -W / 2 + GLASS_IN + 0.004
    d.add('y', [l.xPsu - PSU_L / 2, floorY + PANEL + 0.0004, pz0 + PSU_D / 2], PSU_L, PSU_D, 0.012, 0.6)
    return d.build()
  }, [W, D, H, xf, zt, zIn, shroudTop, floorY, l.xPsu])

  const accLight = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const a = accLight.current
    if (a) a.intensity = cosmetics.rgb ? 0.035 * (motion.still ? 0.9 : 0.75 + 0.25 * Math.sin(clock.elapsedTime * 1.2)) : 0
  })

  const ih = H - floorY
  const glassH = H - PANEL - (floorY + PANEL)
  const glassL = xf - PILLAR + 0.001 - (-D / 2 + PILLAR - 0.001)
  const glassX = (xf - PILLAR + 0.001 + (-D / 2 + PILLAR - 0.001)) / 2
  const glassY = floorY + PANEL + glassH / 2
  const glassGeo = rbox(glassL, glassH, 0.004, 0.0015)

  return (
    <group>
      <mesh geometry={paintGeo} material={look.paint} />
      <mesh geometry={trimGeo} material={look.trim} />
      <mesh geometry={trayGeo} material={look.tray} />
      <mesh geometry={darkGeo} material={M.glassPrint()} />
      <mesh geometry={silverGeo} material={M.heatsink()} />
      <mesh geometry={rearGeo} material={M.graphite()} />
      <mesh geometry={glowGeo} material={glow} />
      <mesh geometry={barGeo} material={barMat} />
      <mesh geometry={shadowGeo} material={M.shadow()} renderOrder={1} />
      <FanSlots
        slots={slots}
        count={fans}
        rotorGeo={fanRotorGeo(9)}
        rotorMat={M.rotor()}
        frameGeo={fanFrameGeo()}
        frameMat={M.fanFrame()}
        ringGeo={caseRingGeo()}
        ringMat={ringMat}
        speed={5}
        delay={0.35}
      />
      {/* see-through perforated mesh: front intake, top exhaust, floor fan tray, rear vent */}
      <mesh
        geometry={tiledPlane(frontWin[3] - frontWin[2], frontWin[1] - frontWin[0], MESH_TILE)}
        material={meshMat}
        position={[D / 2 - 0.004, (frontWin[0] + frontWin[1]) / 2, (frontWin[2] + frontWin[3]) / 2]}
        rotation={[0, Math.PI / 2, 0]}
      />
      <mesh
        geometry={tiledPlane(topWin[1] - topWin[0], topWin[3] - topWin[2], MESH_TILE)}
        material={meshMat}
        position={[(topWin[0] + topWin[1]) / 2, H - 0.003, (topWin[2] + topWin[3]) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={tiledPlane(trayWin[1] - trayWin[0], trayWin[3] - trayWin[2], MESH_TILE)}
        material={meshMat}
        position={[(trayWin[0] + trayWin[1]) / 2, shroudTop - 0.0015, (trayWin[2] + trayWin[3]) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={tiledPlane(ventS, ventS, MESH_TILE)}
        material={meshMat}
        position={[-D / 2 + 0.0001, ventY, ventZ]}
        rotation={[0, -Math.PI / 2, 0]}
      />
      {/* tempered glass, both sides; positioned meshes so they sort against the mesh panels */}
      <mesh geometry={glassGeo} material={M.glass()} position={[glassX, glassY, W / 2 - 0.0035]} renderOrder={2} />
      <mesh geometry={glassGeo} material={M.glass()} position={[glassX, glassY, -W / 2 + 0.0035]} renderOrder={2} />
      {/* interior light bar under the top + RGB fill from the intake side (2 lights max) */}
      <pointLight
        color={barColor}
        intensity={0.05}
        distance={0.8}
        decay={2}
        position={[(-D / 2 + xf) / 2, H - 0.035, zIn - 0.035]}
      />
      <pointLight
        ref={accLight}
        color={cosmetics.accent}
        intensity={0}
        distance={0.6}
        decay={2}
        position={[xf - 0.07, floorY + ih * 0.45, l.zc + 0.04]}
      />
    </group>
  )
}

// ---------------------------------------------------------------- motherboard

function Board({ l, cosmetics, cards }: { l: Layout; cosmetics: Cosmetics; cards: GpuVisual[] }) {
  const { xr, Bw, bb, bt, zb, cx, cy, x0, slot0Y, slotCount, slotIdx, shroudTop } = l
  const glow = useGlow(cosmetics.accent, cosmetics.rgb, 2.2)

  // baked contact shadows: the board on its standoffs, cooler, RAM, and each card over the board
  const cardSig = cards.map((g, i) => `${g.id}:${g.lengthMm}:${g.slots}:${slotIdx[i]}`).join('|')
  const shadowGeo = useOwnedGeo(() => {
    const d = new ShadowDecals()
    const zT = l.zt + 0.0015 + 0.0005
    const zB = zb + 0.0004
    const Bh = bt - bb
    d.add('z', [xr + Bw / 2, bb + Bh / 2, zT], Bw - 0.012, Bh - 0.012, 0.014, 0.6)
    d.add('z', [cx, cy, zB], 0.05, 0.11, 0.024, 0.42)
    const rx = l.ram.both ? cx : cx + 0.062 + 1.5 * 0.0095
    const rw = l.ram.both ? 2 * (0.062 + 3 * 0.0095) : 3 * 0.0095
    d.add('z', [rx, cy, zB], rw, 0.13, 0.01, 0.35)
    const xbEnd = xr + Bw
    cards.forEach((gpu, i) => {
      const m = gpuMetrics(gpu)
      const y = slot0Y - slotIdx[i] * SLOT_PITCH
      const yLo = y - m.zFront - 0.012
      const yHi = y - m.zBack
      const xa = x0 + 0.01
      const xb = Math.min(x0 + m.L, xbEnd - 0.006)
      d.add('z', [(xa + xb) / 2, (yLo + yHi) / 2, zB], xb - xa, yHi - yLo, 0.012, 0.6)
      // past the board's edge the card's shade falls on the tray
      if (x0 + m.L > xbEnd + 0.01) d.add('z', [(xbEnd + x0 + m.L) / 2, (yLo + yHi) / 2 - 0.003, zT], x0 + m.L - xbEnd, yHi - yLo, 0.018, 0.45)
      // the basement top under a card that hangs low over it
      const gap = y - m.zFront - shroudTop
      if (gap < 0.12) {
        const zc = zb + 0.011 + m.Hs / 2
        d.add('y', [x0 + m.L / 2, shroudTop + 0.0006, zc], m.L - 0.02, m.Hs - 0.02, 0.03, clamp(0.5 - gap * 3.5, 0.1, 0.45))
      }
    })
    return d.build()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [xr, Bw, bb, bt, zb, cx, cy, x0, slot0Y, shroudTop, l.zt, l.ram.both, cardSig])

  // graphite bodies: VRM blocks, rear I/O shroud, chipset base
  const bodyGeo = useOwnedGeo(() => {
    const parts: Part[] = [
      [rbox(0.1, 0.02, 0.02, 0.004), mat(cx - 0.02, bt - 0.013, zb + 0.01)],
      [rbox(0.034, bt - cy + 0.055, 0.032, 0.005), mat(xr + 0.017, (bt - 0.006 + cy - 0.06) / 2, zb + 0.016)],
      [rbox(0.058, 0.052, 0.006, 0.002), mat(xr + Bw - 0.05, slot0Y - 0.09, zb + 0.003)],
    ]
    if (!l.ram.both) parts.push([rbox(0.02, 0.092, 0.02, 0.004), mat(cx - 0.063, cy, zb + 0.01)])
    return merge(parts)
  }, [xr, Bw, bt, zb, cx, cy, slot0Y, l.ram.both])

  // satin silver: heatsink faces, M.2 covers, socket plate, chipset cover
  const silverGeo = useOwnedGeo(() => {
    const parts: Part[] = [
      [rbox(0.096, 0.015, 0.003, 0.0012), mat(cx - 0.02, bt - 0.013, zb + 0.0205)],
      [rbox(0.028, bt - cy + 0.045, 0.003, 0.0012), mat(xr + 0.019, (bt - 0.006 + cy - 0.06) / 2, zb + 0.0325)],
      [rbox(0.09, 0.016, 0.004, 0.0015), mat(xr + 0.14, slot0Y + 0.0125, zb + 0.002)],
      [rbox(0.064, 0.064, 0.004, 0.002), mat(cx, cy, zb + 0.002)],
      [rbox(0.05, 0.044, 0.003, 0.0012), mat(xr + Bw - 0.05, slot0Y - 0.09, zb + 0.0072)],
    ]
    // second and third M.2 covers lower down, where the cards leave a gap
    const m2y = slot0Y - 0.05
    if (m2y > bb + 0.012) parts.push([rbox(0.085, 0.017, 0.004, 0.0015), mat(xr + 0.145, m2y, zb + 0.002)])
    const m3y = slot0Y - 0.13
    if (m3y > bb + 0.012) parts.push([rbox(0.085, 0.017, 0.004, 0.0015), mat(xr + 0.145, m3y, zb + 0.002)])
    if (!l.ram.both) parts.push([rbox(0.003, 0.088, 0.016, 0.0012), mat(cx - 0.0525, cy, zb + 0.01)])
    return merge(parts)
  }, [xr, Bw, bb, bt, zb, cx, cy, slot0Y, l.ram.both])

  const darkGeo = useOwnedGeo(() => {
    const parts: Part[] = [
      [rbox(0.008, 0.052, 0.016, 0.0015), mat(xr + Bw - 0.007, cy - 0.01, zb + 0.008)], // 24 pin
      [rbox(0.022, 0.008, 0.014, 0.0015), mat(xr + 0.045, bt - 0.006, zb + 0.007)], // 8 pin
    ]
    // fin grooves across the VRM faces
    for (let i = 0; i < 4; i++) parts.push([box(0.094, 0.0009, 0.0008), mat(cx - 0.02, bt - 0.0185 + i * 0.0037, zb + 0.0222)])
    return merge(parts)
  }, [xr, Bw, cy, bt, zb, cx])

  const glowGeo = useOwnedGeo(
    () =>
      merge([
        [rbox(0.002, bt - cy + 0.03, 0.002, 0.0008), mat(xr + 0.034, (bt + cy - 0.04) / 2, zb + 0.032)],
        [rbox(0.044, 0.0016, 0.0016, 0.0006), mat(xr + Bw - 0.05, slot0Y - 0.09 - 0.024, zb + 0.008)],
      ]),
    [xr, Bw, bt, cy, zb, slot0Y],
  )

  // PCIe slots: every other slot plus wherever a card sits, so 0 cards = visibly empty slots
  const slotYs = useMemo(() => {
    const set = new Set<number>()
    for (let i = 0; i < Math.min(7, slotCount); i += 2) set.add(i)
    slotIdx.forEach((i) => set.add(i))
    return [...set].map((i) => slot0Y - i * SLOT_PITCH).filter((y) => y > bb + 0.006)
  }, [slotCount, slotIdx, slot0Y, bb])
  const slotX = x0 + 0.0825
  const slotMats = useMemo(() => slotYs.map((y) => mat(slotX, y, zb + 0.0055)), [slotYs, slotX, zb])
  const armorMats = useMemo(() => slotYs.map((y) => mat(slotX, y, zb + 0.0095)), [slotYs, slotX, zb])

  // rear slot covers where no card bracket is
  const coverMats = useMemo(() => {
    const used = new Set<number>()
    slotIdx.forEach((s, k) => {
      for (let j = 0; j < (l.spans[k] ?? 1); j++) used.add(s + j)
    })
    const out = []
    for (let i = 0; i < slotCount; i++) {
      if (used.has(i)) continue
      const y = slot0Y - i * SLOT_PITCH + 0.0045 - SLOT_PITCH / 2
      if (y - SLOT_PITCH / 2 < shroudTop + 0.002) continue
      out.push(mat(x0 - 0.0006, y, zb + 0.07))
    }
    return out
  }, [slotIdx, slotCount, slot0Y, x0, zb, l.spans, shroudTop])

  const Bh = bt - bb
  return (
    <group>
      <mesh geometry={P(rbox(Bw, Bh, 0.0016, 0.0006))} material={M.board()} position={[xr + Bw / 2, bb + Bh / 2, zb - 0.0008]} />
      <mesh geometry={bodyGeo} material={M.graphite()} />
      <mesh geometry={silverGeo} material={M.heatsink()} />
      <mesh geometry={darkGeo} material={M.black()} />
      <mesh geometry={glowGeo} material={glow} />
      <StaticInstances geo={P(box(0.09, 0.0065, 0.011))} material={M.black()} matrices={slotMats} />
      <StaticInstances geo={P(box(0.0915, 0.0074, 0.0034))} material={M.silver()} matrices={armorMats} />
      <StaticInstances geo={P(box(0.0012, SLOT_PITCH - 0.0008, 0.118))} material={M.alu()} matrices={coverMats} />
      <mesh geometry={shadowGeo} material={M.shadow()} renderOrder={1} />
    </group>
  )
}

// ---------------------------------------------------------------- CPU tower cooler

function Cooler({ l, cosmetics }: { l: Layout; cosmetics: Cosmetics }) {
  const { cx, cy, zb, zIn } = l
  const glow = useGlow(cosmetics.accent, cosmetics.rgb, 2.6)
  const z0 = zb + 0.046
  const z1 = zb + Math.min(0.155, zIn - zb - 0.03)
  const finMats = useMemo(() => {
    const n = Math.floor((z1 - z0) / 0.0024)
    return Array.from({ length: n }, (_, i) => mat(cx, cy, z0 + (i + 0.5) * ((z1 - z0) / n)))
  }, [cx, cy, z0, z1])
  const pipeMats = useMemo(() => {
    const n = l.ws ? 6 : 4
    return Array.from({ length: n }, (_, i) => mat(cx + (i % 2 ? 0.012 : -0.012), cy + (Math.floor(i / 2) - (n / 2 - 1) / 2) * 0.026, (zb + 0.01 + z1 + 0.006) / 2))
  }, [cx, cy, zb, z1, l.ws])
  const pipeLen = z1 + 0.006 - (zb + 0.01)
  const capGeo = useOwnedGeo(
    () =>
      merge([
        [rbox(0.058, 0.13, 0.008, 0.0028), mat(cx, cy, z1 + 0.004)],
        [rbox(0.046, 0.046, 0.012, 0.003), mat(cx, cy, zb + 0.008)],
      ]),
    [cx, cy, z1, zb],
  )
  const glowGeo = useOwnedGeo(() => merge([[rbox(0.004, 0.118, 0.002, 0.0009), mat(cx + 0.022, cy, z1 + 0.0082)]]), [cx, cy, z1])
  const fanSpots = useMemo<FanSpot[]>(() => {
    const zc = (z0 + z1) / 2
    const out: FanSpot[] = [{ p: [cx + 0.026 + 0.0128, cy, zc], r: [0, Math.PI / 2, 0], s: 0.06 }]
    if (l.ws) out.push({ p: [cx - 0.026 - 0.0128, cy, zc], r: [0, Math.PI / 2, 0], s: 0.06 })
    return out
  }, [cx, cy, z0, z1, l.ws])
  const ringMat = useGlow(cosmetics.accent, cosmetics.rgb, 2.6, 1.2)
  return (
    <group>
      <StaticInstances geo={finGeo('z', 0.0005, 0.052, 0.124, [0.75, 0.9, 0.6, 0.6], 0.3)} material={M.fin()} matrices={finMats} />
      <StaticInstances geo={cylZ(0.003, pipeLen, 10)} material={M.nickel()} matrices={pipeMats} />
      <mesh geometry={capGeo} material={M.graphite()} />
      <mesh geometry={glowGeo} material={glow} />
      <FanArray
        spots={fanSpots}
        rotorGeo={fanRotorGeo(9)}
        rotorMat={M.rotor()}
        frameGeo={fanFrameGeo()}
        frameMat={M.fanFrame()}
        ringGeo={ringGeo(0, 0.02, 0.925)}
        ringMat={ringMat}
        speed={6}
      />
    </group>
  )
}

// ---------------------------------------------------------------- RAM

function Ram({ l, cosmetics }: { l: Layout; cosmetics: Cosmetics }) {
  const { cx, cy, zb, ram } = l
  const glow = useGlow(cosmetics.accent, cosmetics.rgb, 2.4, 1.5)
  const h = ram.tall ? 0.044 : 0.032
  const t = ram.tall ? 0.0068 : 0.0052
  const slotXs = useMemo(() => {
    const right = [0, 1, 2, 3].map((k) => cx + 0.062 + k * 0.0095)
    const left = [0, 1, 2, 3].map((k) => cx - 0.062 - k * 0.0095)
    return ram.both ? [...left, ...right] : right
  }, [cx, ram.both])
  const used = useMemo(() => {
    if (ram.count >= slotXs.length) return slotXs
    if (ram.count === 4) return slotXs.slice(-4)
    if (ram.count === 2) return [slotXs[1], slotXs[3]]
    return [slotXs[1]]
  }, [ram.count, slotXs])
  const slotMats = useMemo(() => slotXs.map((x) => mat(x, cy, zb + 0.0035)), [slotXs, cy, zb])
  const stickMats = useMemo(() => used.map((x) => mat(x, cy, zb + 0.006 + h / 2)), [used, cy, zb, h])
  const barMats = useMemo(() => used.map((x) => mat(x, cy, zb + 0.006 + h + 0.0016)), [used, cy, zb, h])
  return (
    <group>
      <StaticInstances geo={P(box(0.0062, 0.142, 0.007))} material={M.black()} matrices={slotMats} />
      <StaticInstances
        geo={P(rbox(t, 0.133, h, 0.0015))}
        material={ram.tall ? M.silver() : M.heatsink()}
        matrices={stickMats}
      />
      <StaticInstances geo={rbox(t * 0.8, 0.128, ram.tall ? 0.0045 : 0.0032, 0.0012)} material={glow} matrices={barMats} />
    </group>
  )
}

// ---------------------------------------------------------------- cables

/**
 * Offset a right-angled polyline (xy plane) sideways by d. Works for straight runs and 90 degree turns.
 */
function offsetPolyline(pts: [number, number][], d: number): [number, number][] {
  const n = pts.length
  const normal = (a: [number, number], b: [number, number]): [number, number] => {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    return [-dy / len, dx / len]
  }
  return pts.map((p, i) => {
    const nIn = i > 0 ? normal(pts[i - 1], p) : null
    const nOut = i < n - 1 ? normal(p, pts[i + 1]) : null
    if (nIn && nOut && Math.abs(nIn[0] - nOut[0]) + Math.abs(nIn[1] - nOut[1]) > 1e-6) {
      return [p[0] + d * (nIn[0] + nOut[0]), p[1] + d * (nIn[1] + nOut[1])]
    }
    const nn = (nIn ?? nOut)!
    return [p[0] + d * nn[0], p[1] + d * nn[1]]
  })
}

/**
 * A flat sleeved bundle: an optional run in the main chamber (strands spread along `spread`),
 * then a run down the cable chamber at depth z (strands spread sideways in the xy plane).
 */
function ribbon(
  front: V3[] | null,
  spread: V3,
  rear: [number, number][],
  z: number,
  n: number,
  gap: number,
  out: THREE.BufferGeometry[],
) {
  for (let k = 0; k < n; k++) {
    const d = (k - (n - 1) / 2) * gap
    const pts: V3[] = front ? front.map((p) => [p[0] + spread[0] * d, p[1] + spread[1] * d, p[2] + spread[2] * d]) : []
    for (const [x, y] of offsetPolyline(rear, d)) pts.push([x, y, z])
    out.push(strandGeo(pts, STRAND_R, 0.007))
  }
}

/** Owned merge of freshly built strand tubes */
function mergeStrands(strands: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = merge(strands.map((s) => [s, new THREE.Matrix4()] as Part))
  strands.forEach((s) => s.dispose())
  return g
}

/** Board power, GPU power runs in the cable chamber, grommets, straps and SSDs */
function Cables({ l, cards }: { l: Layout; cards: GpuVisual[] }) {
  const { xr, Bw, bt, cy, zb, zt, shroudTop, xLane, xPsu, psuTop, W } = l
  const plugs = cards.map(powerPlugCount)
  const maxPlugs = Math.max(0, ...plugs)
  const cardYs = cards.map((_, i) => l.slot0Y - l.slotIdx[i] * SLOT_PITCH - 0.0062)
  const sigY = cardYs.map((y) => y.toFixed(4)).join(',')

  const xG = xr + Bw + 0.016
  const x8 = xr + 0.045
  const yB = shroudTop - 0.016
  const zr8 = zt - 0.0065
  const zr24 = zt - 0.012
  const zrG = zt - 0.0175
  const zBack = zt + 0.0015

  const sleeveGeo = useOwnedGeo(() => {
    const strands: THREE.BufferGeometry[] = []
    // run along the basement at yRun, drop beside the PSU and plug into its front face
    const into = (yRun: number, yConn: number): [number, number][] => [
      [xPsu + 0.014, yRun],
      [xPsu + 0.014, yConn],
      [xPsu, yConn],
    ]
    // 24 pin: out of the connector edge, back through the grommet, down to the PSU
    const y24 = cy - 0.01
    ribbon(
      [
        [xr + Bw - 0.003, y24, zb + 0.008],
        [xG, y24, zb + 0.008],
        [xG, y24, zBack - 0.004],
      ],
      [0, 1, 0],
      [[xG, y24], [xG, yB], ...into(yB, psuTop - 0.04)],
      zr24,
      6,
      0.0045,
      strands,
    )
    // CPU 8 pin: up out of the connector, through the top grommet, down the chamber
    ribbon(
      [
        [x8, bt - 0.002, zb + 0.007],
        [x8, bt + 0.013, zb + 0.007],
        [x8, bt + 0.013, zBack - 0.004],
      ],
      [1, 0, 0],
      [[x8, bt + 0.013], [x8, yB + 0.004], ...into(yB + 0.004, psuTop - 0.016)],
      zr8,
      4,
      0.0045,
      strands,
    )
    // GPU power trunk: from the highest card down to the PSU
    if (maxPlugs > 0 && cardYs.length) {
      const top = Math.max(...cardYs) + 0.004
      const xc = xLane + ((maxPlugs - 1) / 2) * 0.0052
      ribbon(null, [0, 0, 0], [[xc, top], [xc, yB - 0.006], ...into(yB - 0.006, psuTop - 0.064)], zrG, maxPlugs, 0.0052, strands)
    }
    return mergeStrands(strands)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [xr, Bw, bt, cy, zb, zt, shroudTop, xLane, xPsu, psuTop, maxPlugs, sigY])

  const darkGeo = useOwnedGeo(() => {
    const parts: Part[] = []
    const zf = zt + 0.0015 + 0.0008
    // rubber grommets on the tray
    parts.push(slab(0.002, xG - 0.007, xG + 0.007, cy - 0.045, cy + 0.025, zf - 0.0012, zf + 0.0012))
    parts.push(slab(0.002, x8 - 0.016, x8 + 0.016, bt + 0.007, bt + 0.019, zf - 0.0012, zf + 0.0012))
    if (maxPlugs > 0 && cardYs.length) {
      const lo = Math.min(...cardYs) - 0.012
      const hi = Math.max(...cardYs) + 0.012
      parts.push(slab(0.002, xLane - 0.006, xLane + 0.006 + (maxPlugs - 1) * 0.0052, lo, hi, zf - 0.0012, zf + 0.0012))
      // velcro strap on the trunk
      const ym = (Math.max(...cardYs) + yB) / 2
      parts.push(slab(0.001, xLane - 0.006, xLane + 0.006 + (maxPlugs - 1) * 0.0052, ym - 0.005, ym + 0.005, zrG - 0.004, zrG + 0.004))
    }
    // straps on the 24 pin and CPU runs
    const y24m = (cy - 0.01 + yB) / 2
    parts.push(slab(0.001, xG - 0.016, xG + 0.016, y24m - 0.005, y24m + 0.005, zr24 - 0.004, zr24 + 0.004))
    const y8m = (bt + yB) / 2
    parts.push(slab(0.001, x8 - 0.012, x8 + 0.012, y8m - 0.005, y8m + 0.005, zr8 - 0.004, zr8 + 0.004))
    // CPU cut-out on the back of the tray
    parts.push(slab(0.002, l.cx - 0.055, l.cx + 0.055, cy - 0.055, cy + 0.055, zt - 0.0024, zt - 0.0014))
    return merge(parts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [xG, x8, cy, bt, zt, xLane, maxPlugs, sigY, yB, zr24, zr8, zrG, l.cx])

  // two SSD sleds on the back of the tray, between the 24 pin and the GPU trunk
  const ssdGeo = useOwnedGeo(() => {
    const w = Math.min(0.07, xLane - xG - 0.04)
    if (w < 0.03) return new THREE.BufferGeometry()
    const xc = (xG + xLane) / 2
    const z0 = zt - 0.0058
    return merge([
      slab(0.0015, xc - w / 2, xc + w / 2, bt - 0.075, bt - 0.028, z0, z0 + 0.004),
      slab(0.0015, xc - w / 2, xc + w / 2, bt - 0.135, bt - 0.088, z0, z0 + 0.004),
    ])
  }, [xG, xLane, bt, zt, W])

  return (
    <group>
      <mesh geometry={sleeveGeo} material={M.sleeve()} />
      <mesh geometry={darkGeo} material={M.black()} />
      <mesh geometry={ssdGeo} material={M.graphite()} />
    </group>
  )
}

/**
 * GPU power cable(s) in the card's seat frame (world axes, origin at the seat): up out of the
 * plugs on the glass-facing edge, along the edge to the lane past the card end, back to the tray.
 */
function CardCable({ l, gpu, seat }: { l: Layout; gpu: GpuVisual; seat: V3 }) {
  const m = gpuMetrics(gpu)
  const xs = powerPlugXs(gpu)
  const n = xs.length
  const fat = usesSixteenPin(gpu)
  const sx = seat[0]
  const sz = seat[2]
  const geo = useOwnedGeo(() => {
    if (!n) return new THREE.BufferGeometry()
    const strands: THREE.BufferGeometry[] = []
    const y = -0.0062
    const plugTop = m.Hs + 0.0075
    const trayZ = l.zt - 0.0175 - sz
    for (let i = 0; i < n; i++) {
      const px = xs[i]
      const rise = plugTop + 0.006 + i * 0.0052
      const lane = l.xLane + i * 0.0052 - sx
      strands.push(
        strandGeo(
          [
            [px, y, plugTop - 0.002],
            [px, y, rise],
            [lane, y, rise],
            [lane, y, trayZ],
          ],
          STRAND_R * (fat ? 1.5 : 1.1),
          0.008,
        ),
      )
    }
    return mergeStrands(strands)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [xs.join(), fat, m.L, m.Hs, l.zt, l.xLane, sx, sz])
  return <mesh geometry={geo} material={M.sleeve()} />
}

// ---------------------------------------------------------------- GPUs

function seatTransform(l: Layout, gpu: GpuVisual, slotIndex: number): V3 {
  const m = gpuMetrics(gpu)
  return [l.x0 + m.L / 2, l.slot0Y - slotIndex * SLOT_PITCH, l.zb + 0.011]
}

// ---------------------------------------------------------------- whole tower

export function Desktop({
  gpus,
  ramGB,
  cosmetics,
  caseFans,
}: {
  gpus: GpuVisual[]
  ramGB: number
  cosmetics: Cosmetics
  caseFans?: number
}) {
  const cards = gpus.slice(0, 4)
  const sig = cards.map((g) => `${g.id}:${g.lengthMm}:${g.slots}:${g.watts}`).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const l = useMemo(() => towerLayout(cards, ramGB), [sig, ramGB])
  const fans = Number.isFinite(caseFans) ? clamp(Math.round(caseFans as number), 0, MAX_CASE_FANS) : DEFAULT_CASE_FANS
  const caseKey = `${l.ws ? 'ws' : 'mid'}|${l.H.toFixed(3)}|${l.D.toFixed(3)}`
  const ramKey = `${l.ram.count}|${l.ram.tall}`

  return (
    <group>
      <MountIn key={caseKey} from={[0, 0.12, 0]} duration={0.55}>
        <Shell l={l} cosmetics={cosmetics} fans={fans} />
      </MountIn>
      <MountIn key={caseKey + 'b'} from={[0, 0.08, 0.04]} delay={0.1}>
        <Board l={l} cosmetics={cosmetics} cards={cards} />
      </MountIn>
      <MountIn key={caseKey + 'c'} from={[0, 0.07, 0.08]} delay={0.18}>
        <Cooler l={l} cosmetics={cosmetics} />
      </MountIn>
      <MountIn key={caseKey + ramKey} from={[0, 0.05, 0.06]} delay={0.24}>
        <Ram l={l} cosmetics={cosmetics} />
      </MountIn>
      <MountIn key={caseKey + sig + 'w'} from={[0, 0, -0.05]} delay={0.3}>
        <Cables l={l} cards={cards} />
      </MountIn>
      {cards.map((gpu, i) => {
        const seat = seatTransform(l, gpu, l.slotIdx[i])
        return (
          <SmoothGroup key={`${i}-${gpu.id}`} target={seat}>
            <MountIn from={[0, 0.03, 0.09]} delay={0.28 + i * 0.07}>
              <group rotation={[Math.PI / 2, 0, 0]}>
                <GpuCard gpu={gpu} cosmetics={cosmetics} inTower />
              </group>
              <CardCable l={l} gpu={gpu} seat={seat} />
            </MountIn>
          </SmoothGroup>
        )
      })}
    </group>
  )
}
