// Open laptop: a thin gaming / creator laptop, or a generic aluminium "mac" laptop.
// Keyboard faces +y, user sits at +z, hinge at the back (-z). Lid swings open on mount.
import { motion } from '../motion'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Cosmetics } from '../types'
import { MountIn, StaticInstances, useGlow, useOwnedGeo, usePaint } from './anim'
import { M, P, cachedGeo, cylY, luminance, mat, merge, mixHex, rbox, roundedRectShape, type Part } from './lib'
import { screenTexture } from './screen'

interface Spec {
  W: number
  Dp: number
  tb: number
  Hl: number
  tl: number
  angle: number
  kbW: number
  bezel: [number, number, number] // side, top, bottom
  mac: boolean
}

const GAMING: Spec = {
  W: 0.32,
  Dp: 0.225,
  tb: 0.019,
  Hl: 0.212,
  tl: 0.0065,
  angle: 0.32,
  kbW: 0.282,
  bezel: [0.0065, 0.009, 0.014],
  mac: false,
}
const MAC: Spec = {
  W: 0.312,
  Dp: 0.221,
  tb: 0.0105,
  Hl: 0.206,
  tl: 0.0048,
  angle: 0.3,
  kbW: 0.27,
  bezel: [0.0045, 0.0055, 0.008],
  mac: true,
}

export function laptopSize(mac: boolean): [number, number, number] {
  const s = mac ? MAC : GAMING
  return [
    s.W,
    s.tb + s.Hl * Math.cos(s.angle) + s.tl * Math.sin(s.angle),
    s.Dp + s.Hl * Math.sin(s.angle) + s.tl * Math.cos(s.angle),
  ]
}

// key rows as unit widths, back (function row) to front
const ROWS: number[][] = [
  Array(15).fill(1),
  [...Array(13).fill(1), 2],
  [1.5, ...Array(12).fill(1), 1.5],
  [1.75, ...Array(11).fill(1), 2.25],
  [2.25, ...Array(10).fill(1), 2.75],
  [1, 1, 1, 1.25, 5.5, 1.25, 1, 1, 1, 1],
]

const KEY = 0.016
const KEY_H = 0.0016

/** Keycap: flat top, softly rounded corners, a small chamfer round the top edge. Centred, KEY x KEY_H x KEY */
function keyGeo(): THREE.BufferGeometry {
  return cachedGeo('laptopKey', () => {
    const bev = 0.00035
    const h = KEY / 2 - bev
    const g = new THREE.ExtrudeGeometry(roundedRectShape(-h, -h, h, h, 0.0016), {
      depth: KEY_H - bev,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev,
      bevelOffset: 0,
      bevelSegments: 2,
      curveSegments: 4,
    })
    // the bottom bevel is hidden in the key well: shift so the base sits at -KEY_H / 2
    g.rotateX(-Math.PI / 2)
    g.translate(0, -KEY_H / 2, 0)
    return P(g)
  })
}

function keyMatrices(s: Spec, zStart: number, y: number): THREE.Matrix4[] {
  const p = s.kbW / 15
  const rowPitch = s.mac ? 0.0182 : 0.0188
  const out: THREE.Matrix4[] = []
  let z = zStart
  ROWS.forEach((row, ri) => {
    const fn = ri === 0
    const depth = fn ? 0.0085 : p - 0.0024
    const zc = z + depth / 2
    let x = -s.kbW / 2
    for (const u of row) {
      const w = u * p - 0.0024
      out.push(mat(x + (u * p) / 2, y, zc, 0, 0, 0, w / KEY, 1, depth / KEY))
      x += u * p
    }
    z += fn ? 0.0085 + 0.004 : rowPitch
  })
  return out
}

export function Laptop({ mac, cosmetics }: { mac: boolean; cosmetics: Cosmetics }) {
  const s = mac ? MAC : GAMING
  const { W, Dp, tb, Hl, tl, angle } = s
  const zc = (Hl * Math.sin(angle) + tl * Math.cos(angle)) / 2
  const zb = zc - Dp / 2 // back edge of the base
  const zf = zc + Dp / 2

  const bodyColor = mac ? (luminance(cosmetics.caseColor) < 0.004 ? '#2e3034' : '#c5c8cd') : cosmetics.caseColor
  // bead-blasted aluminium (mac) or soft-touch textured shell (gaming)
  const body = usePaint(bodyColor, mac ? 0.9 : 0.3, mac ? 0.34 : 0.46, mac ? { finish: 'fine', bump: 0.22 } : { finish: 'fine', bump: 0.3 })
  // glass trackpad: same tone as the body, smoother
  const pad = usePaint(mixHex(bodyColor, '#000000', 0.08), mac ? 0.75 : 0.2, mac ? 0.22 : 0.18)
  const glow = useGlow(cosmetics.accent, cosmetics.rgb && !mac, 1.8, 1.0)

  const kbZ = zb + (mac ? 0.016 : 0.019)
  const kbDepth = 0.0125 + 5 * (mac ? 0.0182 : 0.0188)
  const keyMats = useMemo(() => keyMatrices(s, kbZ, tb + 0.0012), [s, kbZ, tb])

  // dark keyboard well + touchpad (one merged black-ish piece)
  const wellGeo = useOwnedGeo(
    () =>
      merge([
        [rbox(s.kbW + 0.008, 0.0008, kbDepth + 0.008, 0.0035), mat(0, tb - 0.0002, kbZ + kbDepth / 2)],
        [hingeGeo(W, mac), mat(0, tb - 0.0025, zb + 0.0035, 0, 0, Math.PI / 2)],
      ]),
    [s, tb, kbZ, kbDepth, W, mac, zb],
  )
  const padW = mac ? 0.15 : 0.12
  const padD = mac ? 0.09 : 0.072
  const padGeo = rbox(padW, 0.0006, padD, 0.004)
  const glassMat = M.screenGlass()

  // gaming: under-key glow + front light bar. mac: none
  const glowGeo = useOwnedGeo(() => {
    const parts: Part[] = [[rbox(s.kbW, 0.0003, kbDepth, 0.002), mat(0, tb + 0.0002, kbZ + kbDepth / 2)]]
    parts.push([rbox(W * 0.42, 0.0022, 0.0016, 0.0007), mat(0, tb * 0.42, zf + 0.0002)])
    return merge(parts)
  }, [s, tb, kbZ, kbDepth, W, zf])

  // vents (gaming, rear face) or speaker grilles (mac, beside the keys)
  const holeGeo = mac ? cylY(0.00055, 0.0004, 6) : rbox(0.0032, tb * 0.42, 0.0012, 0.0005)
  const holeMats = useMemo(() => {
    const out: THREE.Matrix4[] = []
    if (mac) {
      const xs = [s.kbW / 2 + 0.0085, s.kbW / 2 + 0.0125, s.kbW / 2 + 0.0165]
      for (const sx of [-1, 1])
        for (const x of xs) for (let i = 0; i < 34; i++) out.push(mat(sx * x, tb + 0.0001, kbZ + 0.002 + i * 0.003))
    } else {
      for (let i = 0; i < 44; i++) out.push(mat(-0.13 + i * 0.006, tb * 0.5, zb - 0.0004))
    }
    return out
  }, [mac, s, tb, kbZ, zb])

  // lid
  const [bs, bt, bb] = s.bezel
  const dispW = W - 2 * bs
  const dispH = Hl - bt - bb
  const screenMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: screenTexture(mac ? 'mac' : 'pc', cosmetics.accent), toneMapped: false, color: '#e8e8e8' }),
    [mac, cosmetics.accent],
  )
  useEffect(() => () => screenMat.dispose(), [screenMat])

  const lid = useRef<THREE.Group>(null)
  const t = useRef(-0.45)
  useFrame((_, dt) => {
    const g = lid.current
    if (!g || t.current >= 0.8) return
    t.current = motion.still ? 0.8 : t.current + Math.min(dt, 0.05)
    const k = Math.min(1, Math.max(0, t.current / 0.8))
    const e = 1 - Math.pow(1 - k, 3)
    g.rotation.x = Math.PI / 2 + (-angle - Math.PI / 2) * e
  })

  return (
    <MountIn from={[0, 0.06, 0]}>
      <mesh geometry={P(rbox(W, tb, Dp, mac ? 0.0042 : 0.005, 3))} material={body} position={[0, tb / 2, zc]} />
      <mesh geometry={wellGeo} material={M.black()} />
      <StaticInstances geo={keyGeo()} material={M.keys()} matrices={keyMats} />
      <mesh geometry={padGeo} material={mac ? pad : M.bezel()} position={[0, tb + 0.0001, zf - 0.012 - padD / 2]} />
      {!mac && <mesh geometry={glowGeo} material={glow} />}
      <StaticInstances geo={holeGeo} material={M.rubber()} matrices={holeMats} />
      {/* rubber feet */}
      <mesh geometry={rbox(W * 0.8, 0.0016, 0.006, 0.0008)} material={M.rubber()} position={[0, 0.0008, zb + 0.02]} />
      <mesh geometry={rbox(W * 0.8, 0.0016, 0.006, 0.0008)} material={M.rubber()} position={[0, 0.0008, zf - 0.02]} />

      <group ref={lid} position={[0, tb, zb]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh geometry={P(rbox(W, Hl, tl, mac ? 0.0022 : 0.003, 3))} material={body} position={[0, Hl / 2, -tl / 2]} />
        <mesh geometry={rbox(W - 0.002, Hl - 0.002, 0.0008, 0.0025)} material={M.bezel()} position={[0, Hl / 2, 0.0002]} />
        <mesh position={[0, bb + dispH / 2, 0.00075]} material={screenMat}>
          <planeGeometry args={[dispW, dispH]} />
        </mesh>
        {mac && (
          <mesh geometry={rbox(0.032, 0.0065, 0.0004, 0.0018)} material={M.bezel()} position={[0, Hl - bt - 0.0028, 0.001]} />
        )}
        {/* cover glass over bezel and panel: adds only the studio reflection */}
        <mesh position={[0, Hl / 2, 0.0013]} material={glassMat} renderOrder={2}>
          <planeGeometry args={[W - 0.003, Hl - 0.003]} />
        </mesh>
        {!mac && (
          // lid accent line on the back cover
          <mesh geometry={rbox(W * 0.5, 0.0018, 0.0012, 0.0005)} material={glow} position={[0, Hl * 0.22, -tl - 0.0003]} />
        )}
      </group>
    </MountIn>
  )
}

function hingeGeo(W: number, mac: boolean) {
  return cylY(mac ? 0.0028 : 0.0048, W * (mac ? 0.82 : 0.72), 14)
}
