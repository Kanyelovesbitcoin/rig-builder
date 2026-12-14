// Shared geometry + material helpers for the personal rig models.
// Everything is procedural and cached so many rigs on screen share GPU buffers.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Vendor } from '../types'

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// ---------------------------------------------------------------- geometry cache

const geoCache = new Map<string, THREE.BufferGeometry>()

export function cachedGeo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key) as T | undefined
  if (!g) {
    g = make()
    geoCache.set(key, g)
  }
  return g
}

const k4 = (n: number) => n.toFixed(4)

/** Bevelled box, cached by size. Radius is clamped so thin boxes stay valid */
export function rbox(w: number, h: number, d: number, r = 0.003, seg = 2): THREE.BufferGeometry {
  const rr = Math.max(0.00005, Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5, d / 2 - 1e-5))
  return cachedGeo(`rb|${k4(w)}|${k4(h)}|${k4(d)}|${k4(rr)}|${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, rr))
}

export function box(w: number, h: number, d: number): THREE.BufferGeometry {
  return cachedGeo(`bx|${k4(w)}|${k4(h)}|${k4(d)}`, () => new THREE.BoxGeometry(w, h, d))
}

/** Cylinder along +z */
export function cylZ(r: number, depth: number, seg = 20): THREE.BufferGeometry {
  return cachedGeo(`cz|${k4(r)}|${k4(depth)}|${seg}`, () => {
    const g = new THREE.CylinderGeometry(r, r, depth, seg)
    g.rotateX(Math.PI / 2)
    return g
  })
}

/** Cylinder along +y */
export function cylY(r: number, h: number, seg = 20): THREE.BufferGeometry {
  return cachedGeo(`cy|${k4(r)}|${k4(h)}|${seg}`, () => new THREE.CylinderGeometry(r, r, h, seg))
}

const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _s = new THREE.Vector3()

/** Allocates a Matrix4: only call at build time (useMemo), never per frame */
export function mat(
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = sx,
  sz = sx,
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz))
}

export type Part = [THREE.BufferGeometry, THREE.Matrix4]

/** Merge transformed copies of geometries into one buffer (one draw call). Caller owns the result */
export function merge(parts: Part[]): THREE.BufferGeometry {
  if (!parts.length) return new THREE.BufferGeometry()
  const list = parts.map(([g, m]) => {
    const c = g.index ? g.toNonIndexed() : g.clone()
    c.clearGroups()
    for (const name of Object.keys(c.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') c.deleteAttribute(name)
    }
    if (!c.attributes.normal) c.computeVertexNormals()
    if (!c.attributes.uv) {
      c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2))
    }
    c.applyMatrix4(m)
    return c
  })
  const out = mergeGeometries(list, false)
  list.forEach((c) => c.dispose())
  return out ?? new THREE.BufferGeometry()
}

/** A thin bar between two points in the xy plane, at depth z */
export function bar(ax: number, ay: number, bx: number, by: number, z: number, w: number, t: number): Part {
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  return [box(len, w, t), mat((ax + bx) / 2, (ay + by) / 2, z, 0, 0, Math.atan2(dy, dx))]
}

export function roundedRectShape(x0: number, y0: number, x1: number, y1: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  const rr = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2)
  s.moveTo(x0 + rr, y0)
  s.lineTo(x1 - rr, y0)
  s.absarc(x1 - rr, y0 + rr, rr, -Math.PI / 2, 0, false)
  s.lineTo(x1, y1 - rr)
  s.absarc(x1 - rr, y1 - rr, rr, 0, Math.PI / 2, false)
  s.lineTo(x0 + rr, y1)
  s.absarc(x0 + rr, y1 - rr, rr, Math.PI / 2, Math.PI, false)
  s.lineTo(x0, y0 + rr)
  s.absarc(x0 + rr, y0 + rr, rr, Math.PI, Math.PI * 1.5, false)
  return s
}

// ---------------------------------------------------------------- fan parts (unit size, axis +z)

/** Swept fan rotor, outer radius 0.9, hub depth 0.36, centered on z = 0 */
export function fanRotorGeo(blades = 9): THREE.BufferGeometry {
  return cachedGeo(`rotor|${blades}`, () => {
    const parts: Part[] = []
    const hub = new THREE.CylinderGeometry(0.3, 0.3, 0.36, 24)
    hub.rotateX(Math.PI / 2)
    parts.push([hub, new THREE.Matrix4()])
    const cap = new THREE.CylinderGeometry(0.22, 0.27, 0.04, 24)
    cap.rotateX(Math.PI / 2)
    parts.push([cap, mat(0, 0, 0.19)])

    // one curved, pitched blade
    const shape = new THREE.Shape()
    const P = (r: number, a: number) => [r * Math.cos(a), r * Math.sin(a)] as const
    const steps = 8
    let [x, y] = P(0.27, -0.32)
    shape.moveTo(x, y)
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      ;[x, y] = P(lerp(0.27, 0.9, t), lerp(-0.32, 0.12, t) + Math.sin(t * Math.PI) * 0.12)
      shape.lineTo(x, y)
    }
    for (let i = 1; i <= 4; i++) {
      ;[x, y] = P(0.9, lerp(0.12, 0.62, i / 4))
      shape.lineTo(x, y)
    }
    for (let i = 1; i <= steps; i++) {
      const t = 1 - i / steps
      ;[x, y] = P(lerp(0.27, 0.9, t), lerp(0.22, 0.62, t) + Math.sin(t * Math.PI) * 0.08)
      shape.lineTo(x, y)
    }
    const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false, curveSegments: 4 })
    blade.translate(0, 0, -0.0175)
    const axis = new THREE.Vector3(Math.cos(0.15), Math.sin(0.15), 0).normalize()
    blade.applyMatrix4(new THREE.Matrix4().makeRotationAxis(axis, 0.42))
    for (let i = 0; i < blades; i++) parts.push([blade, mat(0, 0, 0, 0, 0, (i / blades) * Math.PI * 2)])
    const g = merge(parts)
    hub.dispose()
    cap.dispose()
    blade.dispose()
    return g
  })
}

/** Squirrel cage blower wheel, outer radius about 0.95 */
export function blowerRotorGeo(): THREE.BufferGeometry {
  return cachedGeo('blower', () => {
    const parts: Part[] = []
    const hub = new THREE.CylinderGeometry(0.42, 0.42, 0.5, 24)
    hub.rotateX(Math.PI / 2)
    parts.push([hub, new THREE.Matrix4()])
    const vane = new THREE.BoxGeometry(0.34, 0.05, 0.7)
    const n = 26
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      parts.push([vane, mat(Math.cos(a) * 0.76, Math.sin(a) * 0.76, 0, 0, 0, a + 0.55)])
    }
    const g = merge(parts)
    hub.dispose()
    vane.dispose()
    return g
  })
}

/** Square case-fan frame with round opening, half width 1, depth 0.42 */
export function fanFrameGeo(): THREE.BufferGeometry {
  return cachedGeo('fanframe', () => {
    // bevel grows the outline by 0.015 and shrinks the opening to about 0.95
    const s = roundedRectShape(-0.985, -0.985, 0.985, 0.985, 0.16)
    const hole = new THREE.Path()
    hole.absarc(0, 0, 0.965, 0, Math.PI * 2, true)
    s.holes.push(hole)
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: 28,
    })
    g.translate(0, 0, -0.18)
    return g
  })
}

/** Thin light ring (torus) of the given radius. zOffset in unit space */
export function ringGeo(zOffset = 0, tube = 0.035, radius = 1): THREE.BufferGeometry {
  return cachedGeo(`ring|${zOffset}|${tube}|${radius}`, () => {
    const g = new THREE.TorusGeometry(radius, tube, 6, 40)
    g.translate(0, 0, zOffset)
    return g
  })
}

/** Flat plate facing +z with UVs in world tiles, so a repeating texture keeps its scale */
export function tiledPlane(w: number, h: number, tile: number): THREE.BufferGeometry {
  return cachedGeo(`tp|${k4(w)}|${k4(h)}|${k4(tile)}`, () => {
    const g = new THREE.PlaneGeometry(w, h)
    const uv = g.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile)
    uv.needsUpdate = true
    return g
  })
}

/**
 * Perforated dust-filter mesh as an alpha map (green channel): staggered round holes,
 * one hole pair per tile. Mipmapped so it fades to an even see-through tint at a distance.
 */
let meshTex: THREE.DataTexture | null = null
export function meshAlphaTexture(): THREE.DataTexture {
  if (meshTex) return meshTex
  const N = 32
  const data = new Uint8Array(N * N * 4)
  const holes = [
    [0, 0],
    [0.5, 0.5],
    [1, 0],
    [0, 1],
    [1, 1],
  ]
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N
      const v = (y + 0.5) / N
      let d = 9
      for (const [hx, hy] of holes) d = Math.min(d, Math.hypot(u - hx, v - hy))
      // hole radius 0.27 tile with a soft 0.04 edge (about 45% open)
      const a = Math.min(1, Math.max(0, (d - 0.25) / 0.04))
      const o = (y * N + x) * 4
      data[o] = data[o + 1] = data[o + 2] = Math.round(a * 255)
      data[o + 3] = 255
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  meshTex = t
  return t
}

/** Polyline with rounded right-angle corners, for tidy sleeved cables */
export function cablePath(pts: [number, number, number][], radius = 0.006): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>()
  const P = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
  let cur = P[0].clone()
  for (let i = 1; i < P.length; i++) {
    const c = P[i]
    if (i === P.length - 1) {
      if (cur.distanceToSquared(c) > 1e-12) path.add(new THREE.LineCurve3(cur.clone(), c.clone()))
      break
    }
    const inDir = c.clone().sub(P[i - 1])
    const outDir = P[i + 1].clone().sub(c)
    const r = Math.min(radius, inDir.length() * 0.45, outDir.length() * 0.45)
    inDir.normalize()
    outDir.normalize()
    const a = c.clone().addScaledVector(inDir, -r)
    const b = c.clone().addScaledVector(outDir, r)
    if (cur.distanceToSquared(a) > 1e-12) path.add(new THREE.LineCurve3(cur.clone(), a))
    path.add(new THREE.QuadraticBezierCurve3(a.clone(), c.clone(), b))
    cur = b.clone()
  }
  return path
}

/** Sleeved cable strand along a cable path. Not cached: merge it, then dispose */
export function strandGeo(pts: [number, number, number][], r: number, radius = 0.006): THREE.BufferGeometry {
  const path = cablePath(pts, radius)
  const len = path.getLength()
  return new THREE.TubeGeometry(path, Math.max(8, Math.min(64, Math.round(len / 0.006))), r, 6, false)
}

/** Mix two hex colors, t = 0 gives a */
export function mixHex(a: string, b: string, t: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()
}

// ---------------------------------------------------------------- static materials

const matCache = new Map<string, THREE.Material>()
function cm<T extends THREE.Material>(key: string, make: () => T): T {
  let m = matCache.get(key) as T | undefined
  if (!m) {
    m = make()
    matCache.set(key, m)
  }
  return m
}

const std = (color: string, metalness: number, roughness: number) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness })

export const M = {
  pcb: () => cm('pcb', () => std('#121417', 0.25, 0.55)),
  board: () => cm('board', () => std('#17191d', 0.35, 0.5)),
  gold: () => cm('gold', () => std('#d9ad45', 1, 0.28)),
  silver: () => cm('silver', () => std('#d2d5da', 1, 0.22)),
  alu: () => cm('alu', () => std('#aeb3ba', 0.95, 0.32)),
  nickel: () => cm('nickel', () => std('#a4a9b0', 1, 0.3)),
  copper: () => cm('copper', () => std('#c27a46', 1, 0.28)),
  darkMetal: () => cm('darkMetal', () => std('#1c1e22', 0.7, 0.42)),
  graphite: () => cm('graphite', () => std('#2a2d32', 0.72, 0.38)),
  black: () => cm('black', () => std('#0c0d0f', 0.1, 0.55)),
  rubber: () => cm('rubber', () => std('#09090a', 0, 0.9)),
  rotor: () => cm('rotor', () => std('#141518', 0.15, 0.42)),
  keys: () => cm('keys', () => std('#111214', 0.05, 0.5)),
  bezel: () => cm('bezel', () => std('#050506', 0.2, 0.12)),
  led: () => cm('led', () => new THREE.MeshBasicMaterial({ color: '#eaf6ff' })),
  /** satin anodised heatsink: bright enough to read on a dark board under a dark sky */
  heatsink: () => cm('heatsink', () => std('#b7bcc4', 0.6, 0.36)),
  /** case fan frame: dark but not black, so the square reads against the tray */
  fanFrame: () => cm('fanFrame', () => std('#24272c', 0.25, 0.48)),
  /** braided sleeve */
  sleeve: () => cm('sleeve', () => std('#16171a', 0.15, 0.62)),
  /** in-tower heat pipe ends: dull so they stop reading as white arcs through the glass */
  pipeDim: () => cm('pipeDim', () => std('#3f434a', 0.7, 0.5)),
  /** glass edge print */
  glassPrint: () => cm('glassPrint', () => std('#0d0e10', 0.1, 0.3)),
  glass: () =>
    cm(
      'glass',
      () =>
        new THREE.MeshPhysicalMaterial({
          color: '#d6e6ff',
          metalness: 0,
          roughness: 0.04,
          transparent: true,
          opacity: 0.16,
          clearcoat: 1,
          clearcoatRoughness: 0.04,
          depthWrite: false,
        }),
    ),
}

// ---------------------------------------------------------------- vendor looks

export interface VendorLook {
  shroud: string
  shroudMetal: number
  shroudRough: number
  accent: string
  accentMetal: number
  accentRough: number
  /** null = use cosmetics.accent */
  glow: string | null
  pipes: 'nickel' | 'copper'
}

export const VENDOR_LOOK: Record<Vendor, VendorLook> = {
  nvidia: {
    shroud: '#2c2f34',
    shroudMetal: 0.8,
    shroudRough: 0.34,
    accent: '#d4d7dc',
    accentMetal: 1,
    accentRough: 0.2,
    glow: '#6dff3c',
    pipes: 'nickel',
  },
  amd: {
    shroud: '#121214',
    shroudMetal: 0.45,
    shroudRough: 0.48,
    accent: '#d3202b',
    accentMetal: 0.4,
    accentRough: 0.35,
    glow: '#ff2a2a',
    pipes: 'copper',
  },
  intel: {
    shroud: '#1b1e25',
    shroudMetal: 0.6,
    shroudRough: 0.4,
    accent: '#2f7dff',
    accentMetal: 0.5,
    accentRough: 0.3,
    glow: '#3b8cff',
    pipes: 'nickel',
  },
  apple: {
    shroud: '#3a3d42',
    shroudMetal: 0.85,
    shroudRough: 0.3,
    accent: '#c9ccd1',
    accentMetal: 1,
    accentRough: 0.25,
    glow: null,
    pipes: 'nickel',
  },
  other: {
    shroud: '#383b41',
    shroudMetal: 0.7,
    shroudRough: 0.4,
    accent: '#8f959d',
    accentMetal: 0.9,
    accentRough: 0.3,
    glow: null,
    pipes: 'copper',
  },
}

export function vendorShroudMat(v: Vendor) {
  const l = VENDOR_LOOK[v] ?? VENDOR_LOOK.other
  return cm(`shroud|${v}`, () => std(l.shroud, l.shroudMetal, l.shroudRough))
}
export function vendorAccentMat(v: Vendor) {
  const l = VENDOR_LOOK[v] ?? VENDOR_LOOK.other
  return cm(`accent|${v}`, () => std(l.accent, l.accentMetal, l.accentRough))
}

/** Perceived brightness 0..1 of a hex color */
export function luminance(hex: string): number {
  const c = new THREE.Color(hex)
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
}
