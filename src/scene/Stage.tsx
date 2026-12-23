// The showroom every rig sits in: canvas, procedural studio lighting, ground
// disc, contact shadow, orbit controls and a camera that flies to frame the
// model whenever `frameKey` changes (0.3 m laptop up to a 300 m data hall).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react'
import { Canvas, createPortal, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { backdropTexture } from './textures'
import { useSharedUniforms } from './LedField'
import { easeInOutCubic } from './shared'
import type { FrameView } from './ScaleRig'
import { motion, useSpin } from '../motion'
import { softFalloffTexture } from '../parts/surface'
import { registerSnapshot } from '../share/snapshot'
import { Boundary } from '../ui/Boundary'
import { No3D } from '../ui/FlatRig'
import { canDraw3D } from './webgl'

// phones: 1.5x is visually the same at arm's length and draws ~45% fewer pixels than 2x
const MAX_DPR = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 1.5 : 2

// Neutral tone mapping keeps product colours (anodised greys, painted reds) true and rolls
// highlights off gently, like a studio photograph; ACES would push darks to black and tint them.
const GL_PROPS = {
  antialias: true,
  powerPreference: 'high-performance' as const,
  alpha: false,
  toneMapping: THREE.NeutralToneMapping,
  toneMappingExposure: 1.05,
}

export interface StageProps {
  children: ReactNode
  /** change this to re-frame the camera on the current children */
  frameKey: string
  /** tints the rim light and one studio light panel */
  accent?: string
  /** CSS px of the canvas covered by interface along the top and bottom; the model is fitted into the space between */
  safeArea?: SafeArea
}

export interface SafeArea {
  top: number
  bottom: number
}

const NO_INSETS: SafeArea = { top: 0, bottom: 0 }

const FOG_COLOR = '#0a0b0f'
const DEFAULT_AZ = 0.62
const DEFAULT_EL = 0.3

type OrbitImpl = ComponentRef<typeof OrbitControls>

interface FrameInfo {
  key: string
  center: THREE.Vector3
  size: THREE.Vector3
  radius: number
  fitDistance: number
}

/** The showroom, or a flat drawing with a plain reason when the 3D can't start or stops working */
export function Stage(props: StageProps) {
  if (!canDraw3D()) return <No3D />
  return (
    <Boundary fallback={<No3D broke />}>
      <Showroom {...props} />
    </Boundary>
  )
}

/** How long a lost graphics connection gets to come back by itself, which it usually does */
const RECOVER_MS = 4000

function Showroom({ children, frameKey, accent = '#4cc9ff', safeArea = NO_INSETS }: StageProps) {
  const [onScreen, setOnScreen] = useState(true)
  const [lost, setLost] = useState(false)
  const io = useRef<IntersectionObserver | null>(null)
  const lostTimer = useRef<number | undefined>(undefined)
  useEffect(
    () => () => {
      io.current?.disconnect()
      window.clearTimeout(lostTimer.current)
    },
    [],
  )
  if (lost) return <No3D broke />
  return (
    <Canvas
      onCreated={({ gl }) => {
        // the soft shadow under the rig is drawn on a see-through picture. Without this its empty
        // parts come out solid black, and the rig stands on a dark square
        gl.setClearAlpha(0)
        gl.domElement.addEventListener('webglcontextlost', () => {
          window.clearTimeout(lostTimer.current)
          lostTimer.current = window.setTimeout(() => setLost(true), RECOVER_MS)
        })
        gl.domElement.addEventListener('webglcontextrestored', () => window.clearTimeout(lostTimer.current))
        // stop drawing while the stage is scrolled out of view (saves battery while reading the list)
        if (typeof IntersectionObserver === 'undefined') return
        io.current?.disconnect()
        io.current = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.02 })
        io.current.observe(gl.domElement)
      }}
      frameloop={onScreen ? 'always' : 'never'}
      dpr={[1, MAX_DPR]}
      gl={GL_PROPS}
      camera={{ fov: 35, near: 0.01, far: 200, position: [2.5, 1.6, 3.5] }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <StageScene frameKey={frameKey} accent={accent} safeArea={safeArea}>
        {children}
      </StageScene>
    </Canvas>
  )
}

/**
 * Lets the share card grab a sharp square of the rig: render one frame at a higher pixel ratio and
 * copy it out in the same tick, so the drawing buffer never has to be kept between frames
 */
function SnapshotHook({ safeArea }: { safeArea: SafeArea }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const area = useRef(safeArea)
  useEffect(() => {
    area.current = safeArea
  }, [safeArea])
  useEffect(
    () =>
      registerSnapshot((minSide) => {
        const before = gl.getPixelRatio()
        const { top, bottom } = area.current
        const usable = Math.max(1, size.height - top - bottom)
        // the model is framed between the interface bars, so crop a square around that middle band
        const side = Math.min(size.width, size.height, usable * 1.2)
        const ratio = Math.min(4, Math.max(before, minSide / side))
        gl.setPixelRatio(ratio)
        gl.render(scene, camera)
        const px = Math.round(side * ratio)
        const out = document.createElement('canvas')
        out.width = px
        out.height = px
        const cx = size.width / 2
        const cy = Math.min(size.height - side / 2, Math.max(side / 2, top + usable / 2))
        out.getContext('2d')?.drawImage(gl.domElement, (cx - side / 2) * ratio, (cy - side / 2) * ratio, px, px, 0, 0, px, px)
        gl.setPixelRatio(before)
        gl.render(scene, camera)
        return out
      }),
    [gl, scene, camera, size],
  )
  return null
}

function StageScene({ children, frameKey, accent, safeArea }: { children: ReactNode; frameKey: string; accent: string; safeArea: SafeArea }) {
  useSharedUniforms()
  const modelRef = useRef<THREE.Group>(null)
  const controlsRef = useRef<OrbitImpl>(null)
  const fogRef = useRef<THREE.Fog>(null)
  const [frame, setFrame] = useState<FrameInfo | null>(null)
  const spin = useSpin()
  const rimColor = useMemo(() => '#' + new THREE.Color('#ffffff').lerp(new THREE.Color(accent), 0.4).getHexString(), [accent])

  return (
    <>
      <SnapshotHook safeArea={safeArea} />
      <primitive attach="background" object={backdropTexture()} />
      <fog ref={fogRef} attach="fog" args={[FOG_COLOR, 20, 200]} />

      {/* studio: soft key high front-left, accent rim behind right, cool fill from the camera side */}
      <hemisphereLight args={['#66717f', '#060607', 0.32]} />
      <directionalLight position={[-3.5, 6.5, 4.5]} intensity={2.3} color="#fff3e4" />
      <directionalLight position={[4.5, 3.5, -6]} intensity={2.6} color={rimColor} />
      <directionalLight position={[5.5, 1.4, 4.5]} intensity={0.45} color="#b8cdf2" />

      {/* reflections: a dim graded studio with soft boxes and strip lights, rendered once */}
      <Studio key={accent}>
        <StudioDome />
        {/* overhead softbox, key softbox front left, two strip lights behind for edge rims */}
        <Softbox intensity={2.6} position={[0, 7, 0.5]} scale={[9, 6]} />
        <Softbox intensity={2.4} color="#fff3e6" position={[-5, 3.6, 4.5]} scale={[4.5, 5.5]} target={[0, 0.6, 0]} />
        <Softbox intensity={5.5} color="#f2f6ff" position={[-6, 2.6, -3.5]} scale={[1.2, 8]} target={[0, 1, 0]} />
        <Softbox intensity={4.2} position={[6.2, 2.6, -2.5]} scale={[1.2, 8]} target={[0, 1, 0]} />
        {/* big low front fill: what flat faces turned to the camera reflect */}
        <Softbox intensity={1.6} color="#fff8f0" position={[-2.5, -1.8, 6.5]} scale={[10, 6]} />
        <Softbox intensity={1.1} position={[5.5, -0.6, 5.5]} scale={[7, 5]} />
        <Softbox intensity={0.9} position={[0, 0.3, 8]} scale={[14, 2.4]} target={[0, 0.3, 0]} />
        {/* dim fill behind, so backplates and rear panels are not a void when the model turns */}
        <Softbox intensity={0.8} position={[-1.5, -1.5, -7]} scale={[12, 6]} />
        <RingLight intensity={1.8} color={accent} position={[-4, 3, -6]} scale={3} />
        <Softbox intensity={2} color={accent} position={[6, 0.6, -6]} scale={[10, 0.5]} />
      </Studio>

      <group ref={modelRef}>{children}</group>

      {frame && <Ground frame={frame} accent={accent} />}
      {frame && frame.radius < 8 && (
        <ContactShadows
          key={frame.key}
          position={[frame.center.x, 0.0004, frame.center.z]}
          scale={Math.max(frame.size.x, frame.size.z) * 1.9 + 0.2}
          far={Math.max(0.25, frame.size.y * 1.1)}
          blur={2.4}
          opacity={0.72}
          resolution={frame.radius < 2 ? 512 : 1024}
          frames={240}
          color="#000000"
        />
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.7}
        zoomSpeed={0.9}
        panSpeed={0.8}
        minPolarAngle={0.05}
        maxPolarAngle={Math.PI / 2 - 0.04}
        autoRotate={spin}
        autoRotateSpeed={0.45}
      />
      <CameraRig frameKey={frameKey} safeArea={safeArea} modelRef={modelRef} controlsRef={controlsRef} fogRef={fogRef} onFrame={setFrame} frame={frame} />
    </>
  )
}

// ---------------- measuring ----------------
const _box = new THREE.Box3()
function measure(root: THREE.Object3D, out: THREE.Box3): FrameView | null {
  out.makeEmpty()
  root.updateWorldMatrix(true, true)
  let view: FrameView | null = null
  const visit = (o: THREE.Object3D) => {
    if (!o.visible || o.userData.noFrame) return
    const fb = o.userData.frameBounds as THREE.Box3 | undefined
    if (fb && fb.isBox3) {
      _box.copy(fb).applyMatrix4(o.matrixWorld)
      out.union(_box)
      if (!view && o.userData.frameView) view = o.userData.frameView as FrameView
      return
    }
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined
    if (g && ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints)) {
      if (o instanceof THREE.InstancedMesh) {
        if (o.count > 0) {
          o.computeBoundingBox()
          if (o.boundingBox) out.union(_box.copy(o.boundingBox).applyMatrix4(o.matrixWorld))
        }
      } else {
        if (!g.boundingBox) g.computeBoundingBox()
        if (g.boundingBox && !g.boundingBox.isEmpty()) out.union(_box.copy(g.boundingBox).applyMatrix4(o.matrixWorld))
      }
    }
    for (const c of o.children) visit(c)
  }
  for (const c of root.children) visit(c)
  if (!view) {
    root.traverse((o) => {
      if (!view && o.userData.frameView) view = o.userData.frameView as FrameView
    })
  }
  return view
}

const _v = new THREE.Vector3()
function dirFrom(az: number, el: number, out: THREE.Vector3) {
  return out.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az))
}

/** Smallest camera distance along (az, el) that keeps all 8 box corners on screen */
function fitDistance(box: THREE.Box3, center: THREE.Vector3, az: number, el: number, fovDeg: number, aspect: number, vFrac = 1) {
  const back = dirFrom(az, el, new THREE.Vector3())
  const fwd = back.clone().negate()
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize()
  const up = new THREE.Vector3().crossVectors(right, fwd).normalize()
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2)
  // the interface around the free band already gives breathing room, so fill more of it
  const tanV = tanHalf * vFrac * (vFrac < 1 ? 0.94 : 0.84)
  const tanH = tanHalf * aspect * 0.84
  let d = 0
  for (let i = 0; i < 8; i++) {
    _v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(center)
    const px = _v.dot(right)
    const py = _v.dot(up)
    const pz = _v.dot(back)
    d = Math.max(d, pz + Math.abs(px) / tanH, pz + Math.abs(py) / tanV)
  }
  return Math.max(d, 0.05)
}

// ---------------- camera rig ----------------
interface Pose {
  target: THREE.Vector3
  dist: number
  az: number
  el: number
}

interface CameraRigProps {
  frameKey: string
  safeArea: SafeArea
  modelRef: RefObject<THREE.Group | null>
  controlsRef: RefObject<OrbitImpl | null>
  fogRef: RefObject<THREE.Fog | null>
  frame: FrameInfo | null
  onFrame: (f: FrameInfo) => void
}

function CameraRig({ frameKey, safeArea, modelRef, controlsRef, fogRef, frame, onFrame }: CameraRigProps) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const safe = useRef(safeArea)
  safe.current = safeArea
  const applied = useRef({ w: 0, h: 0, shift: NaN })
  const pending = useRef<{ wait: number; tries: number } | null>({ wait: 2, tries: 0 })
  const flight = useRef<{ t: number; dur: number; from: Pose; to: Pose; grow: boolean; minD: number; maxD: number } | null>(null)
  const current = useRef<FrameInfo | null>(null)
  const first = useRef(true)
  const resumeTimer = useRef<number | undefined>(undefined)
  const scratch = useMemo(() => ({ box: new THREE.Box3(), off: new THREE.Vector3(), dir: new THREE.Vector3() }), [])
  current.current = frame

  const insetKey = `${Math.round(safeArea.top / 12)}:${Math.round(safeArea.bottom / 12)}`
  useEffect(() => {
    pending.current = { wait: 2, tries: 0 }
  }, [frameKey, insetKey])

  // pause auto-rotate while the user is touching, resume a few seconds after
  useEffect(() => {
    const c = controlsRef.current
    if (!c) return
    const start = () => {
      window.clearTimeout(resumeTimer.current)
      c.autoRotate = false
    }
    const end = () => {
      window.clearTimeout(resumeTimer.current)
      resumeTimer.current = window.setTimeout(() => {
        c.autoRotate = motion.spin
      }, 3500)
    }
    c.addEventListener('start', start)
    c.addEventListener('end', end)
    return () => {
      c.removeEventListener('start', start)
      c.removeEventListener('end', end)
      window.clearTimeout(resumeTimer.current)
    }
  }, [controlsRef])

  useFrame((_, dt) => {
    const controls = controlsRef.current
    const model = modelRef.current
    if (!controls || !model) return

    // 0. centre the picture in the space the interface leaves free
    const sa = safe.current
    const shift = Math.round((sa.top - sa.bottom) / 2)
    const a = applied.current
    if (a.shift !== shift || a.w !== size.width || a.h !== size.height) {
      a.shift = shift
      a.w = size.width
      a.h = size.height
      if (shift === 0) camera.clearViewOffset()
      else camera.setViewOffset(size.width, size.height, 0, -shift, size.width, size.height)
    }

    // 1. measure after the new children have mounted
    const p = pending.current
    if (p) {
      if (p.wait > 0) {
        p.wait--
      } else {
        const box = scratch.box
        const view = measure(model, box)
        if (box.isEmpty()) {
          p.tries++
          if (p.tries > 120) pending.current = null
        } else {
          pending.current = null
          startFlight(box, view)
        }
      }
    }

    // 2. fly
    const f = flight.current
    if (f) {
      // generous cap so a slow phone still lands on time, small enough to skip a hidden-tab jump
      f.t += Math.min(dt, 0.12)
      const k = Math.min(1, f.t / f.dur)
      const e = easeInOutCubic(k)
      const target = scratch.off.copy(f.from.target).lerp(f.to.target, e)
      const dist = Math.exp(THREE.MathUtils.lerp(Math.log(f.from.dist), Math.log(f.to.dist), e))
      let dAz = f.to.az - f.from.az
      dAz = Math.atan2(Math.sin(dAz), Math.cos(dAz))
      const az = f.from.az + dAz * e
      const el = THREE.MathUtils.lerp(f.from.el, f.to.el, e) + (f.grow ? Math.sin(Math.PI * k) * 0.14 : 0)
      controls.target.copy(target)
      camera.position.copy(target).add(dirFrom(az, el, scratch.dir).multiplyScalar(dist))
      camera.lookAt(target)
      if (k >= 1) {
        flight.current = null
        controls.minDistance = f.minD
        controls.maxDistance = f.maxD
        controls.enabled = true
        controls.update()
      }
    }

    // 3. keep clip planes and fog matched to the current zoom
    const fr = current.current
    if (fr) {
      const d = camera.position.distanceTo(controls.target)
      const r = fr.radius
      const near = THREE.MathUtils.clamp(d * 0.015, 0.002, Math.max(0.01, d * 0.5))
      const far = d + r * 6 + 2
      if (Math.abs(camera.near - near) > near * 0.02 || Math.abs(camera.far - far) > far * 0.02) {
        camera.near = near
        camera.far = far
        camera.updateProjectionMatrix()
      }
      const fog = fogRef.current
      if (fog) {
        const hall = THREE.MathUtils.smoothstep(Math.log10(Math.max(r, 0.01)), 0.8, 2.0)
        fog.near = Math.max(0, d + r * THREE.MathUtils.lerp(0.8, -0.25, hall))
        fog.far = d + r * THREE.MathUtils.lerp(5.5, 2.4, hall)
      }
    }
  })

  function startFlight(box: THREE.Box3, view: FrameView | null) {
    const controls = controlsRef.current
    if (!controls) return
    const center = box.getCenter(new THREE.Vector3())
    const sz = box.getSize(new THREE.Vector3())
    const radius = Math.max(sz.length() / 2, 0.05)
    const hall = THREE.MathUtils.smoothstep(Math.log10(radius), 0.5, 2.0)
    const az = view?.azimuth ?? DEFAULT_AZ
    const el = view?.elevation ?? THREE.MathUtils.lerp(DEFAULT_EL, 0.6, hall)
    const aspect = Math.max(0.3, size.width / Math.max(1, size.height))
    const sa = safe.current
    const vFrac = THREE.MathUtils.clamp((size.height - sa.top - sa.bottom) / Math.max(1, size.height), 0.35, 1)
    const dist = fitDistance(box, center, az, el, camera.fov, aspect, vFrac)
    const target = center.clone()
    target.y = THREE.MathUtils.lerp(center.y, box.min.y + sz.y * 0.4, 0.5)

    const to: Pose = { target, dist, az, el }
    const off = camera.position.clone().sub(controls.target)
    const curDist = Math.max(off.length(), 1e-3)
    let from: Pose = {
      target: controls.target.clone(),
      dist: curDist,
      az: Math.atan2(off.x, off.z),
      el: Math.asin(THREE.MathUtils.clamp(off.y / curDist, -1, 1)),
    }
    const prev = current.current
    let dur = 1.0
    let grow = false
    if (first.current) {
      first.current = false
      from = { target: target.clone(), dist: dist * 2.4, az: az - 0.8, el: Math.min(1.2, el + 0.3) }
      dur = 1.6
    } else if (prev && radius > prev.radius * 2) {
      dur = 1.5
      grow = true
    } else if (prev && radius < prev.radius / 2) {
      dur = 1.15
    }
    const minD = view?.minDistance ?? Math.max(0.05, dist * 0.12)
    const maxD = dist * 3
    controls.enabled = false
    controls.minDistance = 0
    controls.maxDistance = Infinity
    flight.current = { t: 0, dur, from, to, grow, minD: Math.min(minD, dist * 0.9), maxD }
    // make room immediately so nothing is clipped during the move
    camera.far = Math.max(camera.far, Math.max(from.dist, dist) + radius * 6 + 2)
    camera.near = Math.min(camera.near, dist * 0.015)
    camera.updateProjectionMatrix()
    onFrame({ key: frameKey, center, size: sz, radius, fitDistance: dist })
  }

  return null
}

// ---------------- studio reflections ----------------
/**
 * Photographs its children once from the middle of the room and lights the scene with the result.
 * Same as drei's <Environment frames={1}>, minus the photo file loaders this site never uses
 */
function Studio({ children }: { children: ReactNode }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const [room] = useState(() => new THREE.Scene())
  const target = useMemo(() => new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), [])
  const camera = useRef<THREE.CubeCamera>(null)
  useEffect(() => () => target.dispose(), [target])
  useLayoutEffect(() => {
    const autoClear = gl.autoClear
    gl.autoClear = true
    camera.current?.update(gl, room)
    gl.autoClear = autoClear
    const before = scene.environment
    scene.environment = target.texture
    return () => {
      scene.environment = before
    }
  }, [gl, scene, room, target])
  return createPortal(
    <>
      {children}
      <cubeCamera ref={camera} args={[0.1, 1000, target]} />
    </>,
    room,
  )
}

/** A glowing ring aimed at the middle of the room */
function RingLight({ color, intensity, position, scale }: { color: string; intensity: number; position: [number, number, number]; scale: number }) {
  const ref = useRef<THREE.Mesh>(null)
  const tint = useMemo(() => new THREE.Color(color).multiplyScalar(intensity), [color, intensity])
  useLayoutEffect(() => ref.current?.lookAt(0, 0, 0), [])
  return (
    <mesh ref={ref} position={position} scale={scale}>
      <ringGeometry args={[0.25, 0.5, 64]} />
      <meshBasicMaterial color={tint} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  )
}

// ---------------- studio dome (environment only) ----------------
/**
 * The dim room around the soft boxes: a little light from above, a darker horizon and an
 * almost black floor, so metal and glass reflect a graded studio instead of a void.
 */
let domeGeo: THREE.SphereGeometry | null = null
function studioDomeGeometry() {
  if (domeGeo) return domeGeo
  const g = new THREE.SphereGeometry(40, 32, 16)
  const pos = g.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const top = new THREE.Color(0.07, 0.074, 0.082)
  const mid = new THREE.Color(0.028, 0.029, 0.032)
  const low = new THREE.Color(0.012, 0.012, 0.013)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 40
    if (y >= 0) c.copy(mid).lerp(top, Math.pow(y, 0.7))
    else c.copy(mid).lerp(low, Math.min(1, -y * 3))
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  domeGeo = g
  return g
}

let planeGeo: THREE.PlaneGeometry | null = null

/**
 * Soft-edged light panel for the environment: a plane with a falloff map, added on top of the
 * dome (additive), so its dark border never shows as a hard rectangle in reflections.
 */
function Softbox({
  color = '#ffffff',
  intensity = 1,
  position,
  scale,
  target = [0, 0, 0],
}: {
  color?: string
  intensity?: number
  position: [number, number, number]
  scale: [number, number]
  target?: [number, number, number]
}) {
  const ref = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        map: softFalloffTexture(),
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [color, intensity],
  )
  useEffect(() => () => material.dispose(), [material])
  const [tx, ty, tz] = target
  useLayoutEffect(() => {
    ref.current?.lookAt(tx, ty, tz)
  }, [tx, ty, tz])
  planeGeo ??= new THREE.PlaneGeometry(1, 1)
  return <mesh ref={ref} geometry={planeGeo} material={material} position={position} scale={[scale[0], scale[1], 1]} />
}

function StudioDome() {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false, depthWrite: false }), [])
  useEffect(() => () => material.dispose(), [material])
  return <mesh geometry={studioDomeGeometry()} material={material} renderOrder={-10} />
}

// ---------------- ground disc ----------------
const groundVertex = /* glsl */ `
varying vec2 vXZ;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vXZ = wp.xz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`
const groundFragment = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uLine;
uniform vec3 uAccent;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uGrid;
varying vec2 vXZ;
float gridLine(vec2 p, float step) {
  vec2 q = p / step;
  vec2 g = abs(fract(q - 0.5) - 0.5) / max(fwidth(q), vec2(1e-5));
  return 1.0 - min(min(g.x, g.y), 1.0);
}
void main() {
  vec2 p = vXZ - uCenter;
  float r = length(p) / uRadius;
  if (r > 1.0) discard;
  float fade = 1.0 - smoothstep(0.25, 1.0, r);
  float minor = gridLine(vXZ, uGrid);
  float major = gridLine(vXZ, uGrid * 5.0);
  float ring = exp(-pow((r - 0.56) * 70.0, 2.0));
  vec3 col = uColor * (0.55 + 0.9 * (1.0 - r));
  col += uLine * (minor * 0.22 + major * 0.5) * (1.0 - r);
  col += uAccent * ring * 0.3;
  gl_FragColor = vec4(col, fade);
  #include <colorspace_fragment>
}
`

function niceStep(x: number) {
  const p = Math.pow(10, Math.floor(Math.log10(x)))
  const n = x / p
  return (n < 2 ? 1 : n < 5 ? 2 : 5) * p
}

function Ground({ frame, accent }: { frame: FrameInfo; accent: string }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color('#14171c') },
          uLine: { value: new THREE.Color('#3a4250') },
          uAccent: { value: new THREE.Color(accent) },
          uCenter: { value: new THREE.Vector2() },
          uRadius: { value: 1 },
          uGrid: { value: 0.1 },
        },
        vertexShader: groundVertex,
        fragmentShader: groundFragment,
        transparent: true,
        depthWrite: false,
      }),
    [accent],
  )
  useEffect(() => () => material.dispose(), [material])
  const footprint = Math.max(frame.size.x, frame.size.z)
  const radius = footprint * 0.85 + frame.radius * 0.9
  material.uniforms.uCenter.value.set(frame.center.x, frame.center.z)
  material.uniforms.uRadius.value = radius
  material.uniforms.uGrid.value = niceStep(Math.max(frame.radius, 0.05) / 4)
  return (
    <mesh material={material} rotation-x={-Math.PI / 2} position={[frame.center.x, -Math.max(0.0004, frame.radius * 0.0012), frame.center.z]} scale={radius} renderOrder={-1}>
      <circleGeometry args={[1, 96]} />
    </mesh>
  )
}
