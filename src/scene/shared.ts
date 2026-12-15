// Shared geometry, materials and uniforms for the big-iron models.
// Everything repeated is created once here and reused, so a scene with
// hundreds of racks still only holds a handful of GPU resources.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Global clock uniform (seconds), written every frame by the animated parts */
export const sharedTime = { value: 0 }
/** Pixels per world unit at distance 1, used by point-sprite LEDs */
export const sharedPxScale = { value: 800 }

/** 1 x 1 x 1 box centered on the origin. Scale it per mesh */
export const BOX = new THREE.BoxGeometry(1, 1, 1)

/** 1U in meters */
export const U = 0.04445

// ---------- rack dimensions (meters) ----------
export const RACK_W = 0.6
export const RACK_H = 2.0
export const RACK_D = 1.2
export const RACK_U0 = 0.07 // bottom of U1 (top of plinth)
export const RACK_PANEL_W = 0.482 // 19 inch panel incl. ears

// ---------- server dimensions ----------
export const SERVER_W = 0.447
export const SERVER_H = 0.35
export const SERVER_D = 0.9

/** U height a server gets inside a rack holding `spr` of them (8U when it fits) */
export function serverUnits(spr: number) {
  return Math.max(1, Math.min(8, Math.floor(40 / Math.max(1, spr))))
}

// ---------- material cache ----------
const matCache = new Map<string, THREE.Material>()
export function cachedMat<T extends THREE.Material>(key: string, make: () => T): T {
  let m = matCache.get(key)
  if (!m) {
    m = make()
    matCache.set(key, m)
  }
  return m as T
}

const std = (color: string, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra })

/**
 * Glass without real transmission: the environment reflection (with Fresnel) is added at full
 * strength and whatever is behind is only dimmed by `darken`, so it reads as glass on phones too.
 */
function studioGlass(tint: string, darken: number, env: number) {
  const m = new THREE.MeshPhysicalMaterial({
    color: tint,
    metalness: 0,
    roughness: 0.04,
    ior: 1.5,
    transparent: true,
    opacity: darken,
    envMapIntensity: env,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  m.blending = THREE.CustomBlending
  m.blendEquation = THREE.AddEquation
  m.blendSrc = THREE.OneFactor
  m.blendDst = THREE.OneMinusSrcAlphaFactor
  return m
}

// Dark parts are powder-coated or painted steel: dielectric, so they keep a soft white sheen
// from the studio softboxes instead of turning into flat navy (dark metal reflects almost nothing).
export const MAT = {
  chassis: std('#1b1d22', 0.35, 0.4),
  graphite: std('#2b2f36', 0.55, 0.42),
  black: std('#0c0d0f', 0.1, 0.6),
  satin: std('#15171a', 0.25, 0.46),
  rack: std('#17191d', 0.15, 0.46),
  blank: std('#0a0b0d', 0.3, 0.8),
  fin: std('#8d949d', 1, 0.3),
  aluminum: std('#b9bfc7', 1, 0.24),
  copper: std('#b87a4b', 1, 0.3),
  pcb: std('#0d1912', 0.25, 0.65),
  dimm: std('#1b1e24', 0.65, 0.4),
  port: std('#9ca3ab', 1, 0.35),
  cableBlue: std('#1f5fc4', 0.1, 0.55),
  cableYellow: std('#c99a1c', 0.1, 0.55),
  cableBlack: std('#121316', 0.1, 0.7),
  pipeSupply: std('#2b6fb8', 0.35, 0.45),
  tray: std('#5a5f67', 0.9, 0.34),
  glass: studioGlass('#0b1118', 0.16, 1.3),
  containment: studioGlass('#0d141c', 0.1, 1.1),
}

/** Glowing accent material (RGB on) or a dark trim (RGB off). Cached by color */
export function accentMaterial(accent: string, rgb: boolean): THREE.Material {
  if (!rgb) return cachedMat('accent-off', () => std('#1d2026', 0.7, 0.4))
  return cachedMat(`accent-${accent}`, () => {
    const m = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })
    m.color.multiplyScalar(1.6)
    return m
  })
}

/** Emissive status color material (screens, small displays) */
export function glowMaterial(color: string, boost = 1.4): THREE.Material {
  return cachedMat(`glow-${color}-${boost}`, () => {
    const m = new THREE.MeshBasicMaterial({ color, toneMapped: false })
    m.color.multiplyScalar(boost)
    return m
  })
}

// ---------- geometry helpers ----------
type V3 = [number, number, number]

/** Box geometry placed at a center with a size (baked, for merging) */
export function boxAt(size: V3, center: V3, rotY = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(size[0], size[1], size[2])
  if (rotY) g.rotateY(rotY)
  g.translate(center[0], center[1], center[2])
  return g
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false)
  parts.forEach((p) => p.dispose())
  if (!g) throw new Error('merge failed')
  return g
}

/** Plane whose UVs repeat every `cellW` x `cellH` meters (for tiling perforation textures) */
const planeCache = new Map<string, THREE.PlaneGeometry>()
export function tiledPlane(w: number, h: number, cellW: number, cellH: number) {
  const key = `${w.toFixed(4)}-${h.toFixed(4)}-${cellW}-${cellH}`
  let g = planeCache.get(key)
  if (!g) {
    g = new THREE.PlaneGeometry(w, h)
    const uv = g.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / cellW, (uv.getY(i) * h) / cellH)
    planeCache.set(key, g)
  }
  return g
}

/** Square fan frame: 4 bars making a hollow square of side s, depth d */
export function fanFrameGeometry(s: number, d: number) {
  const t = s * 0.08
  return merge([
    boxAt([s, t, d], [0, s / 2 - t / 2, 0]),
    boxAt([s, t, d], [0, -s / 2 + t / 2, 0]),
    boxAt([t, s - 2 * t, d], [s / 2 - t / 2, 0, 0]),
    boxAt([t, s - 2 * t, d], [-s / 2 + t / 2, 0, 0]),
  ])
}

/** Fan rotor: hub + pitched blades, spinning about Z */
export function fanRotorGeometry(radius: number, blades = 7) {
  const parts: THREE.BufferGeometry[] = []
  const hub = new THREE.CylinderGeometry(radius * 0.36, radius * 0.36, radius * 0.22, 20)
  hub.rotateX(Math.PI / 2)
  parts.push(hub)
  for (let i = 0; i < blades; i++) {
    const b = new THREE.BoxGeometry(radius * 0.62, radius * 0.3, radius * 0.03)
    b.rotateX(0.45) // blade pitch
    b.translate(radius * 0.64, 0, 0)
    b.rotateZ((i / blades) * Math.PI * 2)
    parts.push(b)
  }
  return merge(parts)
}

/**
 * Box with only two material groups: 0 = body (5 faces), 1 = front (+z face).
 * A plain BoxGeometry has 6 groups, which costs 6 draw calls per mesh.
 */
export function frontFacedBox(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d)
  const idx = g.index!.array as ArrayLike<number>
  // BoxGeometry face order: px, nx, py, ny, pz, nz (6 indices each)
  const order = [0, 1, 2, 3, 5, 4]
  const out: number[] = []
  for (const f of order) for (let i = 0; i < 6; i++) out.push(idx[f * 6 + i])
  g.setIndex(out)
  g.clearGroups()
  g.addGroup(0, 30, 0)
  g.addGroup(30, 6, 1)
  return g
}

/** Hollow rectangular frame in the XY plane (door frames) */
export function rectFrameGeometry(w: number, h: number, bar: number, depth: number) {
  return merge([
    boxAt([w, bar, depth], [0, h / 2 - bar / 2, 0]),
    boxAt([w, bar, depth], [0, -h / 2 + bar / 2, 0]),
    boxAt([bar, h - 2 * bar, depth], [w / 2 - bar / 2, 0, 0]),
    boxAt([bar, h - 2 * bar, depth], [-w / 2 + bar / 2, 0, 0]),
  ])
}

// ---------- tiny deterministic random ----------
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOutBack = (t: number) => {
  const c1 = 1.4
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

/**
 * Patch a material so instances grow up out of the floor ("rise in").
 * Needs an InstancedBufferAttribute `aBirth` (seconds, on sharedTime's clock)
 * on the geometry. Works for Standard / Basic / Physical materials.
 */
export function withRise<T extends THREE.Material>(m: T, duration = 0.9): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedTime
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aBirth;
uniform float uTime;`,
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
mvPosition = instanceMatrix * mvPosition;
#endif
float riseK = clamp( ( uTime - aBirth ) / ${duration.toFixed(3)}, 0.0, 1.0 );
riseK = riseK * riseK * ( 3.0 - 2.0 * riseK );
mvPosition.y *= max( riseK, 0.0005 );
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,
      )
  }
  m.customProgramCacheKey = () => `rise-${duration}`
  return m
}
