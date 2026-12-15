// Small animation + instancing building blocks. No per-frame allocations.
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { motion } from '../motion'
import { applyFinish, type Finish } from './lib'

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

type V3 = [number, number, number]

/**
 * Plays a one-shot "mount" animation: the content starts offset by `from`
 * and slightly scaled down, then eases into place over `duration` seconds.
 * Remount (change the React key) to replay.
 */
export function MountIn({
  children,
  from = [0, 0.08, 0],
  delay = 0,
  duration = 0.5,
  position,
  rotation,
}: {
  children: ReactNode
  from?: V3
  delay?: number
  duration?: number
  position?: V3
  rotation?: V3
}) {
  const inner = useRef<THREE.Group>(null)
  const t = useRef(-delay)
  const done = useRef(false)
  const fromRef = useRef(from)
  fromRef.current = from

  // initial pose is set imperatively so re-renders never reset the animation
  useLayoutEffect(() => {
    const g = inner.current
    if (!g) return
    const f = fromRef.current
    g.position.set(f[0], f[1], f[2])
    g.scale.setScalar(0.0001)
  }, [])

  useFrame((_, dt) => {
    const g = inner.current
    if (!g || done.current) return
    t.current += Math.min(dt, 1 / 20)
    const e = mountEase(t.current, duration)
    const f = fromRef.current
    g.position.set(f[0] * (1 - e), f[1] * (1 - e), f[2] * (1 - e))
    g.scale.setScalar(Math.max(0.0001, mountScale(t.current, e)))
    if (t.current >= duration) {
      g.position.set(0, 0, 0)
      g.scale.setScalar(1)
      done.current = true
    }
  })

  return (
    <group position={position} rotation={rotation}>
      <group ref={inner}>
        {children}
      </group>
    </group>
  )
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Shared mount curve: eased 0..1 progress for time t (negative t = still waiting) */
export function mountEase(t: number, duration: number): number {
  if (motion.still) return t > 0 ? 1 : 0
  return easeOutCubic(clamp01(t / duration))
}
/** Shared mount scale: hidden while waiting, then grows from 82% to full size */
export function mountScale(t: number, e: number): number {
  return t <= 0 ? 0 : 0.82 + 0.18 * e
}

/** Group that glides to a target position instead of jumping (used when the case grows) */
export function SmoothGroup({ target, rotation, children }: { target: V3; rotation?: V3; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const goal = useRef(new THREE.Vector3(...target))
  goal.current.set(target[0], target[1], target[2])
  const placed = useRef(false)
  useLayoutEffect(() => {
    if (!placed.current && ref.current) {
      ref.current.position.copy(goal.current)
      placed.current = true
    }
  }, [])
  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    if (g.position.distanceToSquared(goal.current) < 1e-10) return
    g.position.lerp(goal.current, 1 - Math.exp(-Math.min(dt, 0.1) * 7))
  })
  return (
    <group ref={ref} rotation={rotation}>
      {children}
    </group>
  )
}

/** One InstancedMesh with fixed matrices */
export function StaticInstances({
  geo,
  material,
  matrices,
}: {
  geo: THREE.BufferGeometry
  material: THREE.Material
  matrices: THREE.Matrix4[]
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    for (let i = 0; i < matrices.length; i++) m.setMatrixAt(i, matrices[i])
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [matrices])
  if (!matrices.length) return null
  return <instancedMesh key={matrices.length} ref={ref} args={[geo, material, matrices.length]} />
}

export interface FanSpot {
  p: V3
  r?: V3
  /** radius scale */
  s: number
  /** optional depth scale (defaults to s) */
  sz?: number
  dir?: 1 | -1
}

const Z = new THREE.Vector3(0, 0, 1)
const _spin = new THREE.Quaternion()
const _q = new THREE.Quaternion()
const _m = new THREE.Matrix4()

/** A set of spinning fans in one draw call (plus optional instanced frames and light rings) */
export function FanArray({
  spots,
  rotorGeo,
  rotorMat,
  frameGeo,
  frameMat,
  ringGeo,
  ringMat,
  speed = 7,
}: {
  spots: FanSpot[]
  rotorGeo: THREE.BufferGeometry
  rotorMat: THREE.Material
  frameGeo?: THREE.BufferGeometry
  frameMat?: THREE.Material
  ringGeo?: THREE.BufferGeometry
  ringMat?: THREE.Material
  speed?: number
}) {
  const rotor = useRef<THREE.InstancedMesh>(null)
  const angle = useRef(Math.random() * 6)
  const bases = useMemo(
    () =>
      spots.map((s) => ({
        pos: new THREE.Vector3(...s.p),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(...(s.r ?? [0, 0, 0]))),
        scl: new THREE.Vector3(s.s, s.s, s.sz ?? s.s),
        dir: s.dir ?? 1,
      })),
    [spots],
  )
  const fixed = useMemo(
    () => bases.map((b) => new THREE.Matrix4().compose(b.pos, b.q, b.scl)),
    [bases],
  )

  const write = () => {
    const m = rotor.current
    if (!m) return
    const a = angle.current
    for (let i = 0; i < bases.length; i++) {
      const b = bases[i]
      _spin.setFromAxisAngle(Z, a * b.dir)
      _q.copy(b.q).multiply(_spin)
      _m.compose(b.pos, _q, b.scl)
      m.setMatrixAt(i, _m)
    }
    m.instanceMatrix.needsUpdate = true
  }

  useLayoutEffect(write)
  useFrame((_, dt) => {
    if (!motion.still) angle.current += Math.min(dt, 0.1) * speed
    write()
  })

  if (!spots.length) return null
  return (
    <>
      <instancedMesh
        key={spots.length}
        ref={rotor}
        args={[rotorGeo, rotorMat, spots.length]}
        frustumCulled={false}
      />
      {frameGeo && frameMat && <StaticInstances geo={frameGeo} material={frameMat} matrices={fixed} />}
      {ringGeo && ringMat && <StaticInstances geo={ringGeo} material={ringMat} matrices={fixed} />}
    </>
  )
}

export interface FanSlot extends FanSpot {
  /** where the fan starts its mount animation, relative to its seat */
  from: V3
}

const _pos = new THREE.Vector3()
const _scl = new THREE.Vector3()

/**
 * A fixed set of fan slots in three instanced draws (rotor, frame, light ring).
 * The first `count` slots are installed. Each slot plays the shared mount curve on its
 * own when it is switched on and shrinks away when switched off, so raising the count
 * drops only the new fans in and never replays the ones already there.
 */
export function FanSlots({
  slots,
  count,
  rotorGeo,
  rotorMat,
  frameGeo,
  frameMat,
  ringGeo,
  ringMat,
  speed = 5,
  delay = 0,
  stagger = 0.09,
  duration = 0.5,
}: {
  slots: FanSlot[]
  count: number
  rotorGeo: THREE.BufferGeometry
  rotorMat: THREE.Material
  frameGeo: THREE.BufferGeometry
  frameMat: THREE.Material
  ringGeo: THREE.BufferGeometry
  ringMat: THREE.Material
  speed?: number
  /** wait before the first batch, on first mount only */
  delay?: number
  stagger?: number
  duration?: number
}) {
  const n = slots.length
  const rotor = useRef<THREE.InstancedMesh>(null)
  const frame = useRef<THREE.InstancedMesh>(null)
  const ring = useRef<THREE.InstancedMesh>(null)
  const angle = useRef(Math.random() * 6)
  const st = useMemo(() => ({ t: new Float32Array(n), on: new Uint8Array(n), mounted: false }), [n])
  const bases = useMemo(
    () =>
      slots.map((s) => ({
        pos: new THREE.Vector3(...s.p),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(...(s.r ?? [0, 0, 0]))),
        scl: new THREE.Vector3(s.s, s.s, s.sz ?? s.s),
        dir: s.dir ?? 1,
        from: new THREE.Vector3(...s.from),
      })),
    [slots],
  )

  // switch slots on / off; new ones queue up one after another
  useLayoutEffect(() => {
    let j = 0
    const wait = st.mounted ? 0 : delay
    for (let i = 0; i < n; i++) {
      const want = i < count
      if (want && !st.on[i]) {
        st.on[i] = 1
        st.t[i] = -wait - stagger * j++
      } else if (!want && st.on[i]) {
        st.on[i] = 0
        st.t[i] = Math.min(st.t[i], duration)
      }
    }
    st.mounted = true
  }, [count, n, st, delay, stagger, duration])

  const write = (dt: number) => {
    const r = rotor.current
    const f = frame.current
    const g = ring.current
    if (!r || !f || !g) return
    const a = angle.current
    for (let i = 0; i < bases.length; i++) {
      const b = bases[i]
      if (st.on[i]) st.t[i] += dt
      else st.t[i] = Math.max(0, st.t[i] - dt * 1.6)
      const e = mountEase(st.t[i], duration)
      const sc = st.on[i] ? mountScale(st.t[i], e) : e
      _pos.copy(b.pos).addScaledVector(b.from, 1 - e)
      _scl.copy(b.scl).multiplyScalar(sc)
      _m.compose(_pos, b.q, _scl)
      f.setMatrixAt(i, _m)
      g.setMatrixAt(i, _m)
      _spin.setFromAxisAngle(Z, a * b.dir)
      _q.copy(b.q).multiply(_spin)
      _m.compose(_pos, _q, _scl)
      r.setMatrixAt(i, _m)
    }
    r.instanceMatrix.needsUpdate = true
    f.instanceMatrix.needsUpdate = true
    g.instanceMatrix.needsUpdate = true
  }

  useLayoutEffect(() => write(0))
  useFrame((_, dt) => {
    if (!motion.still) angle.current += Math.min(dt, 0.1) * speed
    write(Math.min(dt, 1 / 20))
  })

  if (!n) return null
  return (
    <>
      <instancedMesh key={`r${n}`} ref={rotor} args={[rotorGeo, rotorMat, n]} frustumCulled={false} />
      <instancedMesh key={`f${n}`} ref={frame} args={[frameGeo, frameMat, n]} frustumCulled={false} />
      <instancedMesh key={`g${n}`} ref={ring} args={[ringGeo, ringMat, n]} frustumCulled={false} />
    </>
  )
}

/** See-through perforated metal (dust filter / mesh front) following a hex color */
export function useMeshMat(color: string, alphaMap: THREE.Texture): THREE.MeshStandardMaterial {
  const m = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color,
        metalness: 0.45,
        roughness: 0.5,
        alphaMap,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useEffect(() => () => m.dispose(), [m])
  useEffect(() => {
    m.color.set(color)
  }, [m, color])
  return m
}

/**
 * Emissive RGB material. Breathes slowly while `on`; fully dark when off.
 * One material per call site, disposed on unmount.
 */
export function useGlow(
  color: string,
  on: boolean,
  base = 2.2,
  speed = 1.2,
  /** optional emissive falloff (frosted diffuser look); the geometry keeps its own UVs */
  map?: THREE.Texture,
): THREE.MeshStandardMaterial {
  const m = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1a1b1e',
        metalness: 0,
        roughness: 0.35,
        emissive: new THREE.Color(color),
        emissiveIntensity: 0,
        emissiveMap: map ?? null,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useEffect(() => () => m.dispose(), [m])
  useEffect(() => {
    m.emissive.set(color)
    // lit diffuser when on, smoked dark plastic when off
    if (on) m.color.set(color).multiplyScalar(map ? 0.55 : 0.35)
    else m.color.set('#1a1b1e')
    m.emissiveIntensity = on ? base : 0
  }, [m, color, on, base, map])
  useFrame(({ clock }) => {
    if (!on) return
    if (motion.still) {
      m.emissiveIntensity = base * 0.85
      return
    }
    m.emissiveIntensity = base * (0.7 + 0.3 * Math.sin(clock.elapsedTime * speed))
  })
  return m
}

/**
 * Painted / anodised body material following a hex color. `finish` adds micro surface detail
 * (the mesh needs world-scale UVs: merged geometry or P()); `coat` adds a clear lacquer layer.
 */
export function usePaint(
  color: string,
  metalness = 0.55,
  roughness = 0.38,
  finish?: { finish?: Finish; bump?: number; coat?: number; coatRough?: number; aniso?: number; env?: number },
): THREE.MeshStandardMaterial {
  const m = useMemo(
    () => {
      const physical = (finish?.coat ?? 0) > 0 || (finish?.aniso ?? 0) > 0
      const p = { color, metalness, roughness, envMapIntensity: finish?.env ?? 1 }
      const out = physical
        ? new THREE.MeshPhysicalMaterial({
            ...p,
            clearcoat: finish?.coat ?? 0,
            clearcoatRoughness: finish?.coatRough ?? 0.1,
            anisotropy: finish?.aniso ?? 0,
          })
        : new THREE.MeshStandardMaterial(p)
      applyFinish(out, finish?.finish, finish?.bump)
      return out
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useEffect(() => () => m.dispose(), [m])
  useEffect(() => {
    m.color.set(color)
    m.metalness = metalness
    m.roughness = roughness
  }, [m, color, metalness, roughness])
  return m
}

/** Dispose a geometry made with useMemo when it is replaced or unmounted */
export function useOwnedGeo<T extends THREE.BufferGeometry>(make: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const g = useMemo(make, deps)
  useEffect(() => () => g.dispose(), [g])
  return g
}
