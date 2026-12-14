// Level "server": one 8U, 8-GPU class AI server on a low plinth.
// Deep 19 inch chassis, honeycomb bezel over a wall of spinning fans, drive
// bays, status LEDs, and a glass lid so the accelerator cards are on show.
import { motion } from '../motion'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import {
  BOX,
  MAT,
  SERVER_D,
  SERVER_H,
  SERVER_W,
  accentMaterial,
  cachedMat,
  fanFrameGeometry,
  fanRotorGeometry,
  glowMaterial,
  mulberry32,
  tiledPlane,
} from './shared'
import { hexAlphaTexture, softRectTexture } from './textures'
import { LED, LedBuffers, LedField } from './LedField'

type V3 = [number, number, number]

const W = SERVER_W
const H = SERVER_H
const D = SERVER_D
export const STAND_H = 0.045
const y0 = STAND_H
const zF = D / 2
const zB = -D / 2

// fan wall layout
const FAN = 0.078
const FAN_COLS = 5
const FAN_ROWS = 2
const fanGeo = fanFrameGeometry(FAN, 0.026)
const rotorGeo = fanRotorGeometry(FAN * 0.46)
const bezelY = y0 + 0.1475

function hexBezelMaterial() {
  return cachedMat('hex-bezel', () => {
    const m = new THREE.MeshStandardMaterial({
      color: '#2b2f36',
      metalness: 0.85,
      roughness: 0.32,
      alphaMap: hexAlphaTexture(),
      alphaToCoverage: true,
      side: THREE.DoubleSide,
    })
    m.alphaTest = 0.01
    return m
  })
}

function underglowMaterial(accent: string) {
  return cachedMat(`underglow-${accent}`, () => {
    const m = new THREE.MeshBasicMaterial({
      color: accent,
      alphaMap: softRectTexture(),
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
    return m
  })
}

/** Small helper: a scaled shared unit box */
function B({ p, s, m }: { p: V3; s: V3; m: THREE.Material }) {
  return <mesh geometry={BOX} material={m} position={p} scale={s} />
}

/** Static instanced boxes from a list of [center, size] */
function Boxes({ items, material }: { items: { p: V3; s: V3 }[]; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    items.forEach((it, i) => {
      m.compose(new THREE.Vector3(...it.p), q, new THREE.Vector3(...it.s))
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingBox()
    mesh.computeBoundingSphere()
  }, [items])
  if (items.length === 0) return null
  return <instancedMesh key={items.length} ref={ref} args={[BOX, material, items.length]} />
}

export interface GpuServerProps {
  gpus: number
  accent: string
  rgb: boolean
  /** draw the plinth under the chassis (default true) */
  stand?: boolean
}

export function GpuServer({ gpus, accent, rgb, stand = true }: GpuServerProps) {
  const n = Math.max(1, Math.min(12, Math.round(gpus)))
  const accentMat = accentMaterial(accent, rgb)

  // ---------- GPU cards and other finned heatsinks ----------
  const parts = useMemo(() => {
    const fins: { p: V3; s: V3 }[] = []
    const plates: { p: V3; s: V3 }[] = []
    const copper: { p: V3; s: V3 }[] = []
    const caps: { p: V3; s: V3 }[] = []
    const bars: { p: V3; s: V3 }[] = []
    const L = 0.34
    const zc = 0.195
    const pitch = 0.41 / n
    const t = Math.min(0.042, pitch * 0.84)
    const cardH = 0.23
    const yb = y0 + 0.014
    const cardX: number[] = []
    for (let i = 0; i < n; i++) {
      const x = -0.205 + pitch * (i + 0.5)
      cardX.push(x)
      copper.push({ p: [x, yb + 0.006, zc], s: [t, 0.012, L] })
      plates.push({ p: [x - t / 2 + 0.00075, yb + 0.012 + cardH / 2, zc], s: [0.0015, cardH, L] })
      plates.push({ p: [x + t / 2 - 0.00075, yb + 0.012 + cardH / 2, zc], s: [0.0015, cardH, L] })
      const nf = Math.max(4, Math.floor((t - 0.004) / 0.0032))
      for (let k = 0; k < nf; k++) {
        const fx = x - t / 2 + 0.002 + ((k + 0.5) * (t - 0.004)) / nf
        fins.push({ p: [fx, yb + 0.012 + cardH * 0.47, zc], s: [0.0007, cardH * 0.9, L * 0.97] })
      }
      caps.push({ p: [x, yb + 0.012 + cardH / 2, zc + L / 2 + 0.003], s: [t, cardH, 0.006] })
      caps.push({ p: [x, yb + 0.012 + cardH / 2, zc - L / 2 - 0.003], s: [t, cardH, 0.006] })
      bars.push({ p: [x, yb + 0.012 + cardH + 0.002, zc], s: [t * 0.42, 0.004, L * 0.9] })
    }
    // NVSwitch style heatsinks
    for (let i = 0; i < 4; i++) {
      const x = -0.15 + i * 0.1
      const z = -0.055
      copper.push({ p: [x, y0 + 0.016, z], s: [0.07, 0.008, 0.07] })
      for (let k = 0; k < 14; k++) fins.push({ p: [x - 0.033 + k * 0.0051, y0 + 0.05, z], s: [0.0007, 0.06, 0.068] })
    }
    // two CPU heatsinks
    const dimms: { p: V3; s: V3 }[] = []
    for (const cx of [-0.1, 0.1]) {
      const z = -0.22
      copper.push({ p: [cx, y0 + 0.016, z], s: [0.09, 0.01, 0.1] })
      for (let k = 0; k < 22; k++) fins.push({ p: [cx - 0.043 + k * 0.0041, y0 + 0.06, z], s: [0.0007, 0.075, 0.098] })
      for (let j = 0; j < 6; j++) {
        for (const side of [-1, 1]) {
          dimms.push({ p: [cx + side * (0.056 + j * 0.0075), y0 + 0.029, z], s: [0.0018, 0.036, 0.13] })
        }
      }
    }
    return { fins, plates, copper, caps, bars, dimms, cardX, cardTop: yb + 0.012 + cardH, capZ: zc + L / 2 + 0.006 }
  }, [n])

  // ---------- drive bays, PSUs, ports ----------
  const statics = useMemo(() => {
    const caddies: { p: V3; s: V3 }[] = []
    const latches: { p: V3; s: V3 }[] = []
    const bayY = y0 + H - 0.05
    for (let i = 0; i < 10; i++) {
      const x = -0.1845 + i * 0.041
      caddies.push({ p: [x, bayY, zF - 0.016], s: [0.038, 0.072, 0.03] })
      latches.push({ p: [x, bayY - 0.03, zF + 0.002], s: [0.03, 0.006, 0.008] })
    }
    const psus: { p: V3; s: V3 }[] = []
    for (let i = 0; i < 6; i++) psus.push({ p: [-0.1825 + i * 0.073, y0 + 0.049, zB + 0.12], s: [0.066, 0.085, 0.24] })
    const ports: { p: V3; s: V3 }[] = []
    for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) ports.push({ p: [-0.16 + i * 0.046, y0 + 0.13 + r * 0.024, zB - 0.006], s: [0.026, 0.016, 0.03] })
    return { caddies, latches, psus, ports, bayY }
  }, [])

  // ---------- LEDs ----------
  const leds = useMemo(() => {
    const b = new LedBuffers(128)
    const r = mulberry32(42 + n)
    const fz = zF + 0.004
    b.add(-0.19, y0 + 0.018, fz, LED.green, 0, 0, 0)
    b.add(-0.177, y0 + 0.018, fz, LED.blue, 3, 0.6, r())
    b.add(-0.164, y0 + 0.018, fz, LED.green, 1, 0.5, r())
    for (let i = 0; i < n; i++) b.add(0.02 + i * (0.16 / Math.max(1, n - 1)), y0 + 0.018, fz, LED.green, 3, 0.35, r())
    for (let i = 0; i < 10; i++) {
      const x = -0.1845 + i * 0.041
      b.add(x - 0.01, statics.bayY + 0.03, zF + 0.002, LED.green, 2, 6 + r() * 10, r() * 10)
      b.add(x + 0.01, statics.bayY + 0.03, zF + 0.002, i === 3 ? LED.amber : LED.blue, i === 3 ? 1 : 0, 1.2, r())
    }
    for (const x of parts.cardX) b.add(x, parts.cardTop - 0.02, parts.capZ, LED.green, 3, 0.5, r())
    for (const p of statics.ports) b.add(p.p[0] + 0.009, p.p[1] + 0.011, zB - 0.022, r() < 0.15 ? LED.amber : LED.green, 2, 4 + r() * 8, r() * 10)
    for (const p of statics.psus) b.add(p.p[0] + 0.022, y0 + 0.07, zB - 0.002, LED.green, 0, 0, 0)
    return b
  }, [n, parts, statics])

  // ---------- spinning fans ----------
  const rotorRef = useRef<THREE.InstancedMesh>(null)
  const fanState = useMemo(() => {
    const r = mulberry32(7)
    const pos: THREE.Vector3[] = []
    const speed: number[] = []
    for (let row = 0; row < FAN_ROWS; row++)
      for (let c = 0; c < FAN_COLS; c++) {
        pos.push(new THREE.Vector3(-0.164 + c * 0.082, bezelY + (row - 0.5) * 0.084, zF - 0.04))
        speed.push(7 + r() * 2.5)
      }
    return { pos, speed, angle: new Float32Array(pos.length), m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1), axis: new THREE.Vector3(0, 0, 1) }
  }, [])
  const frameRef = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = frameRef.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    fanState.pos.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [fanState])
  useFrame((_, dt) => {
    const mesh = rotorRef.current
    if (!mesh) return
    const st = fanState
    if (motion.still) return
    const step = Math.min(dt, 0.05)
    for (let i = 0; i < st.pos.length; i++) {
      st.angle[i] += st.speed[i] * step
      st.q.setFromAxisAngle(st.axis, st.angle[i])
      st.m.compose(st.pos[i], st.q, st.s)
      mesh.setMatrixAt(i, st.m)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (!mesh.boundingSphere) mesh.computeBoundingSphere()
  })

  const glassGeo = useMemo(() => new THREE.PlaneGeometry(W - 0.024, D - 0.07), [])
  const bezelGeo = tiledPlane(0.41, 0.205, 0.012, 0.0103)

  return (
    <group>
      {stand && (
        <group>
          <RoundedBox args={[W + 0.18, STAND_H, D + 0.18]} radius={0.012} smoothness={3} position={[0, STAND_H / 2, 0]} material={MAT.satin} />
          <B p={[0, STAND_H - 0.004, zF + 0.09]} s={[W + 0.14, 0.003, 0.003]} m={accentMat} />
          {rgb && (
            <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, 0]} material={underglowMaterial(accent)} renderOrder={2}>
              <planeGeometry args={[W + 0.9, D + 0.9]} />
            </mesh>
          )}
        </group>
      )}

      {/* chassis shell */}
      <B p={[0, y0 + 0.003, 0]} s={[W, 0.006, D]} m={MAT.chassis} />
      <B p={[-W / 2 + 0.003, y0 + H / 2, 0]} s={[0.006, H, D]} m={MAT.chassis} />
      <B p={[W / 2 - 0.003, y0 + H / 2, 0]} s={[0.006, H, D]} m={MAT.chassis} />
      <B p={[0, y0 + 0.09 + (H - 0.09) / 2, zB + 0.003]} s={[W - 0.012, H - 0.09, 0.006]} m={MAT.chassis} />
      <B p={[0, y0 + 0.006, -0.2]} s={[0.43, 0.006, 0.3]} m={MAT.pcb} />
      <B p={[0, y0 + 0.01, 0.195]} s={[0.43, 0.008, 0.37]} m={MAT.pcb} />
      <B p={[0, y0 + 0.04, -0.12]} s={[0.42, 0.06, 0.004]} m={MAT.pcb} />

      {/* glass lid with frame */}
      <B p={[-W / 2 + 0.006, y0 + H - 0.006, 0]} s={[0.012, 0.012, D]} m={MAT.graphite} />
      <B p={[W / 2 - 0.006, y0 + H - 0.006, 0]} s={[0.012, 0.012, D]} m={MAT.graphite} />
      <B p={[0, y0 + H - 0.006, zF - 0.012]} s={[W, 0.012, 0.024]} m={MAT.graphite} />
      <B p={[0, y0 + H - 0.006, zB + 0.02]} s={[W, 0.012, 0.04]} m={MAT.graphite} />
      <B p={[-W / 2 + 0.0125, y0 + H - 0.0105, 0]} s={[0.001, 0.001, D - 0.06]} m={accentMat} />
      <B p={[W / 2 - 0.0125, y0 + H - 0.0105, 0]} s={[0.001, 0.001, D - 0.06]} m={accentMat} />
      <mesh geometry={glassGeo} material={MAT.glass} rotation-x={-Math.PI / 2} position={[0, y0 + H - 0.002, -0.003]} renderOrder={3} />

      {/* front: ears and handles */}
      {[-1, 1].map((sd) => (
        <group key={sd}>
          <B p={[sd * (W / 2 + 0.0095), y0 + H / 2, zF - 0.002]} s={[0.019, H, 0.004]} m={MAT.graphite} />
          <B p={[sd * (W / 2 + 0.0095), y0 + H * 0.45, zF + 0.016]} s={[0.011, 0.13, 0.01]} m={MAT.aluminum} />
          <B p={[sd * (W / 2 + 0.0095), y0 + H * 0.45 + 0.06, zF + 0.007]} s={[0.009, 0.01, 0.014]} m={MAT.aluminum} />
          <B p={[sd * (W / 2 + 0.0095), y0 + H * 0.45 - 0.06, zF + 0.007]} s={[0.009, 0.01, 0.014]} m={MAT.aluminum} />
        </group>
      ))}

      {/* front: bottom status strip */}
      <B p={[0, y0 + 0.0175, zF - 0.006]} s={[W, 0.035, 0.012]} m={MAT.graphite} />
      <B p={[-0.1, y0 + 0.0175, zF + 0.0005]} s={[0.07, 0.013, 0.002]} m={rgb ? glowMaterial(accent, 0.35) : MAT.black} />

      {/* front: honeycomb bezel and frame */}
      <B p={[0, y0 + 0.255, zF - 0.008]} s={[W, 0.01, 0.016]} m={MAT.graphite} />
      <B p={[0, y0 + 0.04, zF - 0.008]} s={[W, 0.01, 0.016]} m={MAT.graphite} />
      <B p={[-0.2105, bezelY, zF - 0.008]} s={[0.012, 0.215, 0.016]} m={MAT.graphite} />
      <B p={[0.2105, bezelY, zF - 0.008]} s={[0.012, 0.215, 0.016]} m={MAT.graphite} />
      <mesh geometry={bezelGeo} material={hexBezelMaterial()} position={[0, bezelY, zF - 0.004]} />
      <B p={[0, y0 + 0.2495, zF + 0.0005]} s={[0.4, 0.0025, 0.002]} m={accentMat} />
      <B p={[0, y0 + 0.0455, zF + 0.0005]} s={[0.4, 0.0025, 0.002]} m={accentMat} />

      {/* fan wall behind the bezel */}
      <B p={[0, bezelY, zF - 0.056]} s={[0.43, 0.215, 0.004]} m={MAT.black} />
      <instancedMesh ref={frameRef} args={[fanGeo, MAT.black, FAN_COLS * FAN_ROWS]} />
      <instancedMesh ref={rotorRef} args={[rotorGeo, MAT.satin, FAN_COLS * FAN_ROWS]} frustumCulled={false} />

      {/* front: drive bays */}
      <B p={[0, statics.bayY, zF - 0.034]} s={[W - 0.012, 0.09, 0.006]} m={MAT.black} />
      <Boxes items={statics.caddies} material={MAT.graphite} />
      <Boxes items={statics.latches} material={MAT.aluminum} />

      {/* interior */}
      <Boxes items={parts.copper} material={MAT.copper} />
      <Boxes items={parts.plates} material={MAT.graphite} />
      <Boxes items={parts.fins} material={MAT.fin} />
      <Boxes items={parts.caps} material={MAT.black} />
      <Boxes items={parts.bars} material={accentMat} />
      <Boxes items={parts.dimms} material={MAT.dimm} />

      {/* rear: PSUs and network cages */}
      <Boxes items={statics.psus} material={MAT.graphite} />
      <Boxes items={statics.ports} material={MAT.port} />

      <LedField leds={leds} size={0.0042} minPx={1.6} />
    </group>
  )
}

/** Bounds of the server model (with plinth) for camera framing */
export const SERVER_BOUNDS = new THREE.Box3(new THREE.Vector3(-W / 2 - 0.09, 0, -D / 2 - 0.09), new THREE.Vector3(W / 2 + 0.09, STAND_H + H, D / 2 + 0.09))
