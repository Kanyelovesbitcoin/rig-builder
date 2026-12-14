// Level "datacenter": an AI data hall. Rows of racks in hot / cold aisle
// pairs with glass cold-aisle containment, overhead cable trays and cooling
// pipes, a raised floor and cooling units along the walls.
//
// Draw calls stay flat no matter the size: every repeated thing is one
// InstancedMesh, every LED in the hall is one THREE.Points with a blink shader.
// Level of detail: all racks are one textured instanced box (the texture shows
// the servers, LEDs and doors). Only the ~48 racks nearest the camera get
// real server faces, re-picked a few times per second.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  MAT,
  RACK_D,
  RACK_H,
  RACK_PANEL_W,
  RACK_W,
  U,
  cachedMat,
  frontFacedBox,
  glowMaterial,
  merge,
  boxAt,
  mulberry32,
  rectFrameGeometry,
  serverUnits,
  withRise,
} from './shared'
import { ATLAS, crahTexture, floorTileTexture, rackAtlas } from './textures'
import { LED, LedBuffers, LedField } from './LedField'
import { COLD_AISLE, HALL_MARGIN_X, type HallLayout, hallLayout } from './layout'
import { serverFaceMaterials, slotCenterY } from './Rack'

const RISE = 0.9
const DETAIL_POOL = 48
const DETAIL_RADIUS = 14
const MAX_LEDS = 60000

// ---------- geometry ----------
/** Rack box (bottom at y = 0) with UVs remapped into the rack atlas */
function rackAtlasGeometry() {
  const g = new THREE.BoxGeometry(RACK_W, RACK_H, RACK_D)
  g.translate(0, RACK_H / 2, 0)
  const uv = g.attributes.uv as THREE.BufferAttribute
  // face order: px, nx, py, ny, pz, nz (4 verts each)
  const regions: (readonly [number, number])[] = [ATLAS.side, ATLAS.side, ATLAS.top, ATLAS.top, ATLAS.front, ATLAS.back]
  const inset = 0.002
  for (let f = 0; f < 6; f++) {
    const [u0, u1] = regions[f]
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v
      uv.setX(i, u0 + inset + uv.getX(i) * (u1 - u0 - inset * 2))
      uv.setY(i, 0.002 + uv.getY(i) * 0.996)
    }
  }
  return g
}

function rackBodyMaterial(spr: number) {
  return cachedMat(`hall-rack-${spr}`, () => {
    const { map, emissive } = rackAtlas(spr)
    return withRise(
      new THREE.MeshStandardMaterial({
        map,
        emissiveMap: emissive,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 1.4,
        metalness: 0.55,
        roughness: 0.48,
      }),
      RISE,
    )
  })
}

function stripMaterial(accent: string) {
  return cachedMat(`hall-strip-${accent}`, () => {
    const m = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })
    m.color.multiplyScalar(1.7)
    return withRise(m, RISE)
  })
}

const shallowFaceCache = new Map<number, THREE.BufferGeometry>()
function shallowServerGeometry(spr: number) {
  let g = shallowFaceCache.get(spr)
  if (!g) {
    g = frontFacedBox(RACK_PANEL_W, serverUnits(spr) * U - 0.003, 0.016)
    shallowFaceCache.set(spr, g)
  }
  return g
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], mats: THREE.Matrix4[], colors?: THREE.Color[]) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length))
  mats.forEach((m, i) => mesh.setMatrixAt(i, m))
  if (colors) colors.forEach((c, i) => mesh.setColorAt(i, c))
  mesh.count = mats.length
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
  return mesh
}

const mtx = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rotY = 0) => {
  const m = new THREE.Matrix4().makeRotationY(rotY)
  m.scale(new THREE.Vector3(sx, sy, sz))
  m.setPosition(x, y, z)
  return m
}

// ---------- static hall structure (depends only on the layout) ----------
function buildStructure(L: HallLayout) {
  const group = new THREE.Group()
  const disposables: { dispose: () => void }[] = []
  const unitBox = new THREE.BoxGeometry(1, 1, 1)
  disposables.push(unitBox)

  // raised floor
  const floorTex = floorTileTexture(false).clone()
  floorTex.repeat.set(L.hallWidth / 1.2, L.hallDepth / 1.2)
  floorTex.needsUpdate = true
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, metalness: 0.35, roughness: 0.6 })
  const floorGeo = new THREE.PlaneGeometry(L.hallWidth, L.hallDepth)
  floorGeo.rotateX(-Math.PI / 2)
  const floor = new THREE.Mesh(floorGeo, floorMat)
  group.add(floor)
  disposables.push(floorTex, floorMat, floorGeo)

  // perforated tiles down every cold aisle segment
  const segLen = L.segment * RACK_W
  const perfGeo = new THREE.PlaneGeometry(segLen, COLD_AISLE)
  perfGeo.rotateX(-Math.PI / 2)
  const puv = perfGeo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < puv.count; i++) puv.setXY(i, (puv.getX(i) * segLen) / 1.2, puv.getY(i))
  const perfMat = cachedMat('perf-floor', () => new THREE.MeshStandardMaterial({ map: floorTileTexture(true), metalness: 0.4, roughness: 0.55 }))
  const perf: THREE.Matrix4[] = []
  const roofs: THREE.Matrix4[] = []
  const beams: THREE.Matrix4[] = []
  const lights: THREE.Matrix4[] = []
  const doors: THREE.Matrix4[] = []
  for (const pz of L.pairZ) {
    for (const [x0, x1] of L.segX) {
      const cx = (x0 + x1) / 2
      perf.push(mtx(cx, 0.004, pz))
      roofs.push(mtx(cx, RACK_H + 0.03, pz, segLen, 0.012, COLD_AISLE + 0.04))
      beams.push(mtx(cx, RACK_H + 0.02, pz - COLD_AISLE / 2 - 0.02, segLen, 0.05, 0.05))
      beams.push(mtx(cx, RACK_H + 0.02, pz + COLD_AISLE / 2 + 0.02, segLen, 0.05, 0.05))
      lights.push(mtx(cx, RACK_H + 0.012, pz, segLen * 0.9, 0.012, 0.06))
      doors.push(mtx(x0 - 0.02, 0, pz, 1, 1, 1, Math.PI / 2))
      doors.push(mtx(x1 + 0.02, 0, pz, 1, 1, 1, Math.PI / 2))
    }
  }
  group.add(instanced(perfGeo, perfMat, perf))
  disposables.push(perfGeo)

  // containment roof (glass) + frame beams + aisle lights
  const roofMesh = instanced(unitBox, MAT.containment, roofs)
  roofMesh.renderOrder = 3
  group.add(roofMesh)
  group.add(instanced(unitBox, MAT.graphite, beams))
  group.add(instanced(unitBox, glowMaterial('#cfe4ff', 0.9), lights))

  // aisle end doors (frame + glass)
  const doorFrameGeo = rectFrameGeometry(COLD_AISLE, RACK_H, 0.04, 0.05)
  doorFrameGeo.translate(0, RACK_H / 2, 0)
  const doorGlassGeo = new THREE.PlaneGeometry(COLD_AISLE - 0.08, RACK_H - 0.08)
  doorGlassGeo.translate(0, RACK_H / 2, 0)
  const splitGeo = new THREE.BoxGeometry(0.02, RACK_H - 0.08, 0.03)
  splitGeo.translate(0, RACK_H / 2, 0)
  disposables.push(doorFrameGeo, doorGlassGeo, splitGeo)
  group.add(instanced(doorFrameGeo, MAT.graphite, doors))
  group.add(instanced(splitGeo, MAT.graphite, doors))
  const glass = instanced(doorGlassGeo, MAT.containment, doors)
  glass.renderOrder = 3
  group.add(glass)

  // overhead cable trays over each row, cross trays at each cross aisle
  const trays: THREE.Matrix4[] = []
  const cables: THREE.Matrix4[] = []
  const cableColors: THREE.Color[] = []
  const blue = new THREE.Color('#1f5fc4')
  const yellow = new THREE.Color('#c99a1c')
  const rowZs: number[] = []
  for (const pz of L.pairZ) rowZs.push(pz - (COLD_AISLE / 2 + RACK_D / 2), pz + (COLD_AISLE / 2 + RACK_D / 2))
  rowZs.forEach((z, i) => {
    trays.push(mtx(0, 2.55, z - 0.15, L.rowLength, 0.05, 0.32))
    cables.push(mtx(0, 2.585, z - 0.15, L.rowLength, 0.03, 0.24))
    cableColors.push(i % 2 ? yellow : blue)
  })
  const zMin = rowZs[0] - 0.4
  const zMax = rowZs[rowZs.length - 1] + 0.4
  const crossXs = [-L.rowLength / 2 - 0.6, ...L.segX.slice(1).map(([x0]) => x0 - L.crossAisle / 2), L.rowLength / 2 + 0.6]
  for (const x of crossXs) {
    trays.push(mtx(x, 2.75, (zMin + zMax) / 2, 0.4, 0.05, zMax - zMin))
    cables.push(mtx(x, 2.785, (zMin + zMax) / 2, 0.3, 0.03, zMax - zMin))
    cableColors.push(blue)
  }
  group.add(instanced(unitBox, MAT.tray, trays))
  const cableMat = cachedMat('hall-cables', () => new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.1, roughness: 0.55 }))
  group.add(instanced(unitBox, cableMat, cables, cableColors))

  // liquid cooling pipes over the hot aisles (supply blue, return copper)
  const pipeGeo = new THREE.CylinderGeometry(1, 1, 1, 14)
  pipeGeo.rotateZ(Math.PI / 2)
  disposables.push(pipeGeo)
  const pipes: THREE.Matrix4[] = []
  const pipeColors: THREE.Color[] = []
  const supply = new THREE.Color('#2f78c8')
  const ret = new THREE.Color('#b8693c')
  const hotZs: number[] = [L.pairZ[0] - 2.4, ...L.pairZ.map((z) => z + 2.4)]
  const pipeLen = L.rowLength + 2.4
  for (const z of hotZs) {
    pipes.push(mtx(0, 3.05, z - 0.16, pipeLen, 0.09, 0.09))
    pipeColors.push(supply)
    pipes.push(mtx(0, 3.05, z + 0.16, pipeLen, 0.09, 0.09))
    pipeColors.push(ret)
  }
  // headers running along z at both ends
  const hz0 = hotZs[0]
  const hz1 = hotZs[hotZs.length - 1]
  for (const sx of [-1, 1]) {
    const x = sx * (pipeLen / 2)
    const m1 = new THREE.Matrix4().makeRotationY(Math.PI / 2).scale(new THREE.Vector3(hz1 - hz0 + 0.5, 0.14, 0.14))
    m1.setPosition(x, 3.05, (hz0 + hz1) / 2 - 0.16)
    pipes.push(m1)
    pipeColors.push(supply)
    const m2 = m1.clone()
    m2.setPosition(x + sx * 0.35, 3.05, (hz0 + hz1) / 2 + 0.16)
    pipes.push(m2)
    pipeColors.push(ret)
  }
  const pipeMat = cachedMat('hall-pipes', () => new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.55, roughness: 0.35 }))
  group.add(instanced(pipeGeo, pipeMat, pipes, pipeColors))

  // CRAH cooling units along both ends of the hall
  const crahGeo = frontFacedBox(2.0, 2.2, 0.9)
  crahGeo.translate(0, 1.1, 0)
  disposables.push(crahGeo)
  const crahFace = cachedMat('crah', () => new THREE.MeshStandardMaterial({ map: crahTexture(), metalness: 0.5, roughness: 0.5 }))
  const crah: THREE.Matrix4[] = []
  const screens: THREE.Matrix4[] = []
  const unitsPerSide = Math.max(2, Math.floor(L.hallDepth / 2.6) - 1)
  const span = (unitsPerSide - 1) * 2.6
  const crahX = L.rowLength / 2 + HALL_MARGIN_X - 0.8
  for (const sx of [-1, 1]) {
    for (let i = 0; i < unitsPerSide; i++) {
      const z = -span / 2 + i * 2.6
      // local +z faces into the hall
      crah.push(mtx(sx * crahX, 0, z, 1, 1, 1, -sx * Math.PI / 2))
      screens.push(mtx(sx * (crahX - 0.452), 1.94, z + 0.45, 0.003, 0.12, 0.2, 0))
    }
  }
  group.add(instanced(crahGeo, [MAT.graphite, crahFace], crah))
  group.add(instanced(unitBox, glowMaterial('#3aa0ff', 0.9), screens))

  // perimeter kerb so the hall reads as a clean platform
  const hw = L.hallWidth / 2
  const hd = L.hallDepth / 2
  const kerbGeo = merge([
    boxAt([L.hallWidth + 0.5, 0.14, 0.25], [0, 0.07, hd + 0.125]),
    boxAt([L.hallWidth + 0.5, 0.14, 0.25], [0, 0.07, -hd - 0.125]),
    boxAt([0.25, 0.14, L.hallDepth], [hw + 0.125, 0.07, 0]),
    boxAt([0.25, 0.14, L.hallDepth], [-hw - 0.125, 0.07, 0]),
  ])
  disposables.push(kerbGeo)
  group.add(new THREE.Mesh(kerbGeo, MAT.graphite))

  return {
    group,
    dispose: () => {
      disposables.forEach((d) => d.dispose())
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose()
      })
    },
  }
}

// ---------- racks, strips, LEDs (depend on count + births) ----------
function buildRacks(L: HallLayout, births: Float32Array, spr: number, accent: string, rgb: boolean) {
  const n = L.count
  const geo = rackAtlasGeometry()
  geo.setAttribute('aBirth', new THREE.InstancedBufferAttribute(births, 1))
  const bodies = new THREE.InstancedMesh(geo, rackBodyMaterial(spr), n)
  const m = new THREE.Matrix4()
  const off = new THREE.Matrix4()
  const s = L.slots
  for (let i = 0; i < n; i++) {
    m.makeRotationY(s[i * 3 + 2])
    m.setPosition(s[i * 3], 0, s[i * 3 + 1])
    bodies.setMatrixAt(i, m)
  }
  bodies.computeBoundingBox()
  bodies.computeBoundingSphere()

  let strips: THREE.InstancedMesh | null = null
  let stripGeo: THREE.BufferGeometry | null = null
  if (rgb) {
    stripGeo = new THREE.BoxGeometry(1, 1, 1)
    const b2 = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) b2[i * 2] = b2[i * 2 + 1] = births[i]
    stripGeo.setAttribute('aBirth', new THREE.InstancedBufferAttribute(b2, 1))
    strips = new THREE.InstancedMesh(stripGeo, stripMaterial(accent), n * 2)
    const top = new THREE.Matrix4().makeScale(0.54, 0.008, 0.012).setPosition(0, RACK_H + 0.004, RACK_D / 2 - 0.012)
    const side = new THREE.Matrix4().makeScale(0.008, 1.8, 0.008).setPosition(-RACK_W / 2 + 0.03, 1.0, RACK_D / 2 + 0.004)
    for (let i = 0; i < n; i++) {
      bodies.getMatrixAt(i, m)
      strips.setMatrixAt(i * 2, off.multiplyMatrices(m, top))
      strips.setMatrixAt(i * 2 + 1, off.multiplyMatrices(m, side))
    }
    strips.computeBoundingSphere()
  }

  // LEDs: a random sample of status lights on each rack front, capped for the whole hall
  const perRack = Math.max(4, Math.min(40, Math.floor(MAX_LEDS / n)))
  const leds = new LedBuffers(n * perRack)
  const r = mulberry32(1234)
  const su = serverUnits(spr)
  const h = su * U
  for (let i = 0; i < n; i++) {
    const x0 = s[i * 3]
    const z0 = s[i * 3 + 1]
    const flip = s[i * 3 + 2] > 1 ? -1 : 1
    const birth = births[i] + RISE * 0.8
    for (let j = 0; j < perRack; j++) {
      const k = j % spr
      const lx = (r() - 0.5) * 0.42
      const ly = slotCenterY(k, spr) + (r() - 0.5) * h * 0.8
      const lz = RACK_D / 2 + 0.02 // just proud of the near-camera detail faces
      const roll = r()
      const color = roll < 0.06 ? LED.amber : roll < 0.16 ? LED.blue : LED.green
      const mode = roll < 0.06 ? 1 : roll < 0.16 ? 3 : roll < 0.3 ? 0 : 2
      leds.add(x0 + lx * flip, ly, z0 + lz * flip, color, mode, mode === 2 ? 2 + r() * 9 : 0.3 + r() * 0.8, r() * 20, birth)
    }
  }
  return {
    bodies,
    strips,
    leds,
    dispose: () => {
      geo.dispose()
      bodies.dispose()
      stripGeo?.dispose()
      strips?.dispose()
    },
  }
}

// ---------- component ----------
export interface DataHallProps {
  servers: number
  serversPerRack: number
  accent: string
  rgb: boolean
}

export function DataHall({ servers, serversPerRack, accent, rgb }: DataHallProps) {
  const spr = Math.max(1, Math.min(10, Math.round(serversPerRack)))
  const count = Math.ceil(Math.max(1, servers) / spr)
  const layout = useMemo(() => hallLayout(count), [count])
  const clock = useThree((s) => s.clock)

  // birth time per rack: only racks that are new rise, unless the layout reshuffled
  const birthState = useRef<{ key: string; arr: Float32Array } | null>(null)
  const births = useMemo(() => {
    const now = clock.elapsedTime
    const key = `${layout.racksPerRow}-${layout.pairs}`
    const prev = birthState.current
    const arr = new Float32Array(layout.count)
    const r = mulberry32(99)
    if (prev && prev.key === key) {
      const keep = Math.min(prev.arr.length, layout.count)
      arr.set(prev.arr.subarray(0, keep))
      const added = layout.count - keep
      const spread = Math.min(1.6, 0.3 + added * 0.01)
      for (let i = keep; i < layout.count; i++) arr[i] = now + 0.05 + ((i - keep) / Math.max(1, added)) * spread
    } else {
      // a wave from the middle of the hall outward
      const maxD = Math.hypot(layout.width / 2, layout.depth / 2) || 1
      for (let i = 0; i < layout.count; i++) {
        const d = Math.hypot(layout.slots[i * 3], layout.slots[i * 3 + 1]) / maxD
        arr[i] = now + 0.2 + d * 1.7 + r() * 0.15
      }
    }
    birthState.current = { key, arr }
    return arr
  }, [layout, clock])

  const structure = useMemo(() => buildStructure(layout), [layout])
  useEffect(() => () => structure.dispose(), [structure])
  const racks = useMemo(() => buildRacks(layout, births, spr, accent, rgb), [layout, births, spr, accent, rgb])
  useEffect(() => () => racks.dispose(), [racks])

  // ---------- near-camera detail: real server faces on the closest racks ----------
  const detail = useMemo(() => {
    const mesh = new THREE.InstancedMesh(shallowServerGeometry(spr), serverFaceMaterials(), DETAIL_POOL * spr)
    mesh.count = 0
    mesh.frustumCulled = false
    return {
      mesh,
      bestI: new Int32Array(DETAIL_POOL),
      bestD: new Float32Array(DETAIL_POOL),
      cam: new THREE.Vector3(),
      last: new THREE.Vector3(1e9, 0, 0),
      lastT: -1,
      m: new THREE.Matrix4(),
      o: new THREE.Matrix4(),
    }
  }, [spr])
  useEffect(() => () => detail.mesh.dispose(), [detail])
  const groupRef = useRef<THREE.Group>(null)

  useFrame((state) => {
    const g = groupRef.current
    if (!g) return
    const t = state.clock.elapsedTime
    const D = detail
    D.cam.copy(state.camera.position)
    g.worldToLocal(D.cam)
    if (t - D.lastT < 0.25 && D.cam.distanceToSquared(D.last) < 0.25) return
    if (t - D.lastT < 0.1) return
    D.lastT = t
    D.last.copy(D.cam)
    let found = 0
    const R2 = DETAIL_RADIUS * DETAIL_RADIUS
    const s = layout.slots
    if (D.cam.y < 40) {
      for (let i = 0; i < layout.count; i++) {
        if (births[i] + RISE > t) continue
        const dx = s[i * 3] - D.cam.x
        const dz = s[i * 3 + 1] - D.cam.z
        const dy = 1 - D.cam.y
        const d = dx * dx + dy * dy + dz * dz
        if (d > R2) continue
        if (found < DETAIL_POOL) {
          D.bestI[found] = i
          D.bestD[found] = d
          found++
        } else {
          // replace the farthest kept one
          let w = 0
          for (let k = 1; k < DETAIL_POOL; k++) if (D.bestD[k] > D.bestD[w]) w = k
          if (d < D.bestD[w]) {
            D.bestI[w] = i
            D.bestD[w] = d
          }
        }
      }
    }
    let c = 0
    for (let k = 0; k < found; k++) {
      const i = D.bestI[k]
      D.m.makeRotationY(s[i * 3 + 2])
      D.m.setPosition(s[i * 3], 0, s[i * 3 + 1])
      for (let j = 0; j < spr; j++) {
        D.o.makeTranslation(0, slotCenterY(j, spr), RACK_D / 2 + 0.009)
        D.o.premultiply(D.m)
        D.mesh.setMatrixAt(c++, D.o)
      }
    }
    D.mesh.count = c
    D.mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <group ref={groupRef}>
      <primitive object={structure.group} />
      <primitive object={racks.bodies} />
      {racks.strips && <primitive object={racks.strips} />}
      <primitive object={detail.mesh} />
      <LedField leds={racks.leds} size={0.006} minPx={1.7} intensity={2.6} />
    </group>
  )
}

export function dataHallBounds(servers: number, serversPerRack: number) {
  const spr = Math.max(1, Math.min(10, Math.round(serversPerRack)))
  const L = hallLayout(Math.ceil(Math.max(1, servers) / spr))
  return {
    layout: L,
    box: new THREE.Box3(new THREE.Vector3(-L.hallWidth / 2 - 0.25, 0, -L.hallDepth / 2 - 0.25), new THREE.Vector3(L.hallWidth / 2 + 0.25, 3.2, L.hallDepth / 2 + 0.25)),
  }
}
