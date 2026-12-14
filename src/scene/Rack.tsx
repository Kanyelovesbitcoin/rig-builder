// Level "rack": one or more 42U racks. Each rack has a frame, a perforated
// smoked front door you can see the server faces through, a top-of-rack
// switch with cable bundles, PDUs at the back, accent glow strips and
// blinking status LEDs. New racks rise out of the floor, new servers slide in.
import { useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  BOX,
  MAT,
  RACK_D,
  RACK_H,
  RACK_PANEL_W,
  RACK_U0,
  RACK_W,
  U,
  accentMaterial,
  boxAt,
  cachedMat,
  frontFacedBox,
  glowMaterial,
  merge,
  mulberry32,
  rectFrameGeometry,
  serverUnits,
  tiledPlane,
} from './shared'
import { FACE, hexAlphaTexture, pduTexture, serverFaceTexture, switchFaceTexture } from './textures'
import { LED, LedBuffers, LedField } from './LedField'
import { rackRowLayout } from './layout'

// ---------- shared rack geometry (built once) ----------
const SERVER_DEPTH = 0.86
const FACE_Z = 0.5 // server front plane, rack local
const DOOR_Z = 0.605
const SWITCH_Y = RACK_U0 + 41 * U + U / 2

let rackGeos: ReturnType<typeof buildRackGeos> | null = null
function buildRackGeos() {
  const hw = RACK_W / 2
  const hd = RACK_D / 2
  const frame = merge([
    boxAt([0.035, RACK_H, 0.035], [-hw + 0.0175, RACK_H / 2, -hd + 0.0175]),
    boxAt([0.035, RACK_H, 0.035], [hw - 0.0175, RACK_H / 2, -hd + 0.0175]),
    boxAt([0.035, RACK_H, 0.035], [-hw + 0.0175, RACK_H / 2, hd - 0.0175]),
    boxAt([0.035, RACK_H, 0.035], [hw - 0.0175, RACK_H / 2, hd - 0.0175]),
    boxAt([RACK_W, 0.03, RACK_D], [0, RACK_H - 0.015, 0]),
    boxAt([RACK_W - 0.01, 0.065, RACK_D - 0.01], [0, 0.0325, 0]),
    boxAt([0.012, RACK_H - 0.1, RACK_D - 0.07], [-hw + 0.006, RACK_H / 2, 0]),
    boxAt([0.012, RACK_H - 0.1, RACK_D - 0.07], [hw - 0.006, RACK_H / 2, 0]),
    // mounting rails, front and back
    boxAt([0.016, 1.88, 0.02], [-0.249, RACK_U0 + 0.94, FACE_Z - 0.03]),
    boxAt([0.016, 1.88, 0.02], [0.249, RACK_U0 + 0.94, FACE_Z - 0.03]),
    boxAt([0.016, 1.88, 0.02], [-0.249, RACK_U0 + 0.94, -FACE_Z + 0.03]),
    boxAt([0.016, 1.88, 0.02], [0.249, RACK_U0 + 0.94, -FACE_Z + 0.03]),
    // roof cable entry brush strip
    boxAt([0.4, 0.012, 0.1], [0, RACK_H + 0.006, -0.35]),
  ])
  const doorW = RACK_W - 0.01
  const doorH = RACK_H - 0.08
  const doorFrame = rectFrameGeometry(doorW, doorH, 0.035, 0.02)
  doorFrame.translate(0, RACK_H / 2, 0)
  const handle = merge([boxAt([0.014, 0.24, 0.016], [doorW / 2 - 0.04, 1.05, 0.02]), boxAt([0.02, 0.05, 0.01], [doorW / 2 - 0.04, 1.18, 0.012])])
  const glow = merge([
    boxAt([0.005, doorH - 0.09, 0.005], [-doorW / 2 + 0.04, RACK_H / 2, 0.012]),
    boxAt([0.005, doorH - 0.09, 0.005], [doorW / 2 - 0.04, RACK_H / 2, 0.012]),
    boxAt([doorW - 0.08, 0.005, 0.005], [0, RACK_H / 2 + doorH / 2 - 0.045, 0.012]),
  ])
  const pdu = merge([boxAt([0.05, 1.7, 0.05], [-0.262, 1.0, -0.545]), boxAt([0.05, 1.7, 0.05], [0.262, 1.0, -0.545])])
  // cable bundles: from the switch ports, out to the sides and down the vertical managers
  const tubes = (side: number, count: number, r: number) =>
    merge(
      Array.from({ length: count }, (_, i) => {
        const o = (i - (count - 1) / 2) * r * 2.1
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * (0.05 + i * 0.03), SWITCH_Y, FACE_Z + 0.02),
          new THREE.Vector3(side * 0.17, SWITCH_Y - 0.03, FACE_Z + 0.055 + o),
          new THREE.Vector3(side * 0.256, SWITCH_Y - 0.16, FACE_Z + 0.06 + o),
          new THREE.Vector3(side * (0.257 + o * 0.3), 1.1, FACE_Z + 0.06 + o),
          new THREE.Vector3(side * (0.257 + o * 0.3), 0.14, FACE_Z + 0.06 + o),
        ])
        return new THREE.TubeGeometry(curve, 48, r, 6, false)
      }),
    )
  return {
    frame,
    doorFrame,
    handle,
    glow,
    pdu,
    cablesA: tubes(-1, 3, 0.0075),
    cablesB: tubes(1, 2, 0.0075),
    doorPanel: tiledPlane(doorW - 0.07, doorH - 0.07, 0.016, 0.0137),
  }
}
function geos() {
  if (!rackGeos) rackGeos = buildRackGeos()
  return rackGeos
}

const FRONT_BOX = frontFacedBox(1, 1, 1)
const serverGeoCache = new Map<number, THREE.BufferGeometry>()
function serverGeometry(spr: number) {
  let g = serverGeoCache.get(spr)
  if (!g) {
    g = frontFacedBox(RACK_PANEL_W, serverUnits(spr) * U - 0.003, SERVER_DEPTH)
    serverGeoCache.set(spr, g)
  }
  return g
}

export function serverFaceMaterials(): THREE.Material[] {
  const face = cachedMat('server-face', () => new THREE.MeshStandardMaterial({ map: serverFaceTexture(), metalness: 0.65, roughness: 0.42 }))
  return [MAT.rack, face]
}
function switchMaterials(): THREE.Material[] {
  const face = cachedMat('switch-face', () => new THREE.MeshStandardMaterial({ map: switchFaceTexture(), metalness: 0.6, roughness: 0.45 }))
  return [MAT.satin, face]
}
function doorMaterial() {
  return cachedMat('rack-door', () => {
    return new THREE.MeshStandardMaterial({
      color: '#1d2026',
      metalness: 0.8,
      roughness: 0.36,
      alphaMap: hexAlphaTexture(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  })
}
function pduMaterial() {
  return cachedMat('pdu', () => new THREE.MeshStandardMaterial({ map: pduTexture(), metalness: 0.5, roughness: 0.5 }))
}

/** Y center of server slot k */
export function slotCenterY(k: number, spr: number) {
  const su = serverUnits(spr)
  return RACK_U0 + (k + 0.5) * su * U
}

/** Add the LEDs on one server face (rack local coords, face plane at faceZ) */
export function addServerFaceLeds(b: LedBuffers, k: number, spr: number, gpus: number, faceZ: number, r: () => number, birth = -1e4) {
  const h = serverUnits(spr) * U - 0.003
  const yc = slotCenterY(k, spr)
  const X = (u: number) => -RACK_PANEL_W / 2 + u * RACK_PANEL_W
  const Y = (v: number) => yc - h / 2 + v * h
  b.add(X(FACE.earU / 2), Y(0.5), faceZ, LED.green, 0, 0, 0, birth)
  b.add(X(1 - FACE.earU / 2), Y(0.5), faceZ, LED.blue, 3, 0.4 + r() * 0.3, r(), birth)
  const bayW = 0.88 / FACE.bays
  for (let i = 0; i < FACE.bays; i++) {
    b.add(X(0.06 + (i + 0.25) * bayW), Y(FACE.bayV0 + 0.04), faceZ, LED.green, 2, 5 + r() * 12, r() * 10, birth)
  }
  const n = Math.max(1, gpus)
  for (let i = 0; i < n; i++) b.add(X(0.56 + (0.36 * i) / Math.max(1, n - 1)), Y(FACE.stripV), faceZ, LED.green, 3, 0.3 + r() * 0.2, r(), birth)
  if (r() < 0.18) b.add(X(0.1), Y(FACE.stripV), faceZ, LED.amber, 1, 0.8, r(), birth)
}

// ---------- one rack ----------
interface RackUnitProps {
  index: number
  filled: number
  spr: number
  gpus: number
  accent: string
  rgb: boolean
  position: [number, number, number]
  rotY: number
  delay: number
}

function RackUnit({ index, filled, spr, gpus, accent, rgb, position, rotY, delay }: RackUnitProps) {
  const g = geos()
  const clock = useThree((s) => s.clock)
  const [riseStart] = useState(() => clock.elapsedTime + delay)
  const groupRef = useRef<THREE.Group>(null)
  const riseDone = useRef(false)

  // insertion times per slot, for the slide-in of newly added servers
  const insert = useRef<{ filled: number; start: Float32Array } | null>(null)
  const now = clock.elapsedTime
  if (!insert.current) {
    insert.current = { filled, start: new Float32Array(spr).fill(-1e4) }
  } else if (insert.current.start.length !== spr) {
    insert.current = { filled, start: new Float32Array(spr).fill(-1e4) }
  } else if (filled > insert.current.filled) {
    for (let k = insert.current.filled; k < filled; k++) insert.current.start[k] = now + (k - insert.current.filled) * 0.12
    insert.current.filled = filled
  } else {
    insert.current.filled = filled
  }
  const starts = insert.current.start

  const serverRef = useRef<THREE.InstancedMesh>(null)
  const sliding = useRef(true)
  const tmp = useMemo(() => ({ m: new THREE.Matrix4() }), [])

  const blanks = useMemo(() => {
    const su = serverUnits(spr)
    const out: { y: number; h: number }[] = []
    for (let k = filled; k < spr; k++) out.push({ y: slotCenterY(k, spr), h: su * U - 0.003 })
    const usedTop = RACK_U0 + spr * su * U
    const freeTop = RACK_U0 + 40 * U
    if (freeTop - usedTop > 0.01) out.push({ y: (usedTop + freeTop) / 2, h: freeTop - usedTop - 0.002 })
    return out
  }, [filled, spr])

  const leds = useMemo(() => {
    const b = new LedBuffers(filled * 32 + 64)
    const r = mulberry32(1000 + index * 31)
    const birthBase = riseStart + 0.55
    for (let k = 0; k < filled; k++) addServerFaceLeds(b, k, spr, gpus, FACE_Z + 0.004, r, Math.max(birthBase, starts[k] + 0.6))
    for (let i = 0; i < 16; i++) {
      for (let row = 0; row < 2; row++) {
        const x = -RACK_PANEL_W / 2 + (40 + i * 27 + 18) * (RACK_PANEL_W / 512)
        b.add(x, SWITCH_Y + (row ? -0.004 : 0.012), FACE_Z + 0.004, r() < 0.12 ? LED.amber : LED.green, 2, 3 + r() * 9, r() * 10, birthBase)
      }
    }
    for (const sx of [-0.262, 0.262]) {
      for (let i = 0; i < 3; i++) b.add(sx + (i - 1) * 0.008, 1.8, -0.572, i === 1 ? LED.blue : LED.green, i === 2 ? 2 : 0, 2, r() * 5, birthBase)
    }
    return b
    // starts is a stable ref array mutated above; filled captures its changes
  }, [filled, spr, gpus, index, riseStart, starts])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const grp = groupRef.current
    if (grp && !riseDone.current) {
      const k = THREE.MathUtils.clamp((t - riseStart) / 0.75, 0, 1)
      const e = 1 - Math.pow(1 - k, 3)
      grp.scale.y = Math.max(0.001, e)
      grp.visible = t >= riseStart - 0.01
      if (k >= 1) riseDone.current = true
    }
    const mesh = serverRef.current
    if (!mesh) return
    let any = false
    for (let k = 0; k < filled; k++) {
      const p = THREE.MathUtils.clamp((t - starts[k]) / 0.55, 0, 1)
      if (p < 1) any = true
      const e = 1 - Math.pow(1 - p, 3)
      const z = FACE_Z - SERVER_DEPTH / 2 + (1 - e) * 0.9
      tmp.m.makeTranslation(0, slotCenterY(k, spr), z)
      mesh.setMatrixAt(k, tmp.m)
    }
    if (any || sliding.current || !mesh.userData.init) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
      mesh.userData.init = true
    }
    sliding.current = any
  })

  const blankRef = useRef<THREE.InstancedMesh>(null)
  useFrame(() => {
    const mesh = blankRef.current
    if (!mesh || mesh.userData.done === blanks) return
    const m = new THREE.Matrix4()
    blanks.forEach((b, i) => {
      m.makeScale(RACK_PANEL_W, b.h, 0.02)
      m.setPosition(0, b.y, FACE_Z - 0.03)
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    mesh.userData.done = blanks
  })

  const accentMat = accentMaterial(accent, rgb)
  return (
    <group position={position} rotation-y={rotY}>
      <group ref={groupRef} scale-y={0.001} visible={false}>
        <mesh geometry={g.frame} material={MAT.rack} />
        {filled > 0 && <instancedMesh key={`s${filled}-${spr}`} ref={serverRef} args={[serverGeometry(spr), serverFaceMaterials(), filled]} />}
        {blanks.length > 0 && <instancedMesh key={`b${blanks.length}`} ref={blankRef} args={[BOX, MAT.blank, blanks.length]} />}
        {/* top of rack switch + brush panel */}
        <mesh geometry={FRONT_BOX} material={switchMaterials()} position={[0, SWITCH_Y, FACE_Z - 0.25]} scale={[RACK_PANEL_W, U - 0.003, 0.5]} />
        <mesh geometry={BOX} material={MAT.black} position={[0, RACK_U0 + 40.5 * U, FACE_Z - 0.02]} scale={[RACK_PANEL_W, U - 0.004, 0.04]} />
        <mesh geometry={g.cablesA} material={MAT.cableBlue} />
        <mesh geometry={g.cablesB} material={MAT.cableYellow} />
        {/* PDUs and their displays */}
        <mesh geometry={g.pdu} material={pduMaterial()} />
        <mesh geometry={BOX} material={glowMaterial('#2f8fff', 0.9)} position={[-0.262, 1.82, -0.571]} scale={[0.03, 0.014, 0.002]} />
        <mesh geometry={BOX} material={glowMaterial('#2f8fff', 0.9)} position={[0.262, 1.82, -0.571]} scale={[0.03, 0.014, 0.002]} />
        {/* front door */}
        <group position={[0, 0, DOOR_Z]}>
          <mesh geometry={g.doorFrame} material={MAT.graphite} />
          <mesh geometry={g.handle} material={MAT.aluminum} />
          <mesh geometry={g.glow} material={accentMat} />
          <mesh geometry={g.doorPanel} material={doorMaterial()} position={[0, RACK_H / 2, 0]} renderOrder={2} />
        </group>
        {/* rear door */}
        <group position={[0, 0, -DOOR_Z]} rotation-y={Math.PI}>
          <mesh geometry={g.doorFrame} material={MAT.graphite} />
          <mesh geometry={g.handle} material={MAT.aluminum} />
          <mesh geometry={g.doorPanel} material={doorMaterial()} position={[0, RACK_H / 2, 0]} renderOrder={2} />
        </group>
        <LedField leds={leds} size={0.0042} minPx={1.5} />
      </group>
    </group>
  )
}

// ---------- the row(s) ----------
export interface RackRowProps {
  servers: number
  serversPerRack: number
  gpus: number
  accent: string
  rgb: boolean
}

export function RackRow({ servers, serversPerRack, gpus, accent, rgb }: RackRowProps) {
  const spr = Math.max(1, Math.min(10, Math.round(serversPerRack)))
  const total = Math.max(1, Math.round(servers))
  const nRacks = Math.ceil(total / spr)
  const layout = useMemo(() => rackRowLayout(nRacks), [nRacks])
  return (
    <group>
      {layout.racks.map((r, i) => {
        const filled = Math.min(spr, total - i * spr)
        return (
          <RackUnit
            key={i}
            index={i}
            filled={filled}
            spr={spr}
            gpus={gpus}
            accent={accent}
            rgb={rgb}
            position={[r.x, 0, r.z]}
            rotY={r.rotY}
            delay={0.08 + i * 0.07}
          />
        )
      })}
    </group>
  )
}

export function rackRowBounds(servers: number, serversPerRack: number) {
  const spr = Math.max(1, Math.min(10, Math.round(serversPerRack)))
  const layout = rackRowLayout(Math.ceil(Math.max(1, servers) / spr))
  const hx = layout.width / 2
  const hz = layout.depth / 2 + 0.04
  return { box: new THREE.Box3(new THREE.Vector3(-hx, 0, -hz), new THREE.Vector3(hx, RACK_H + 0.02, hz)), rows: layout.rows }
}
