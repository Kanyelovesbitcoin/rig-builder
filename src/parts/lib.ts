// Shared geometry + material helpers for the personal rig models.
// Everything is procedural and cached so many rigs on screen share GPU buffers.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Vendor } from '../types'
import {
  brushedNormalTexture,
  brushedRoughTexture,
  edgeContactTexture,
  grainNormalTexture,
  projectUV,
  softFalloffTexture,
  withProjectedUV,
} from './surface'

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

/** Meters per UV unit for box-projected UVs (see surface.ts) */
export const UV_UNIT = 0.05

/**
 * Merge transformed copies of geometries into one buffer (one draw call). Caller owns the result.
 * By default the result gets box-projected, world-scale UVs so grain textures keep one size
 * across every part; pass uv = 'keep' to keep the parts' own UVs (decals, light bars).
 */
export function merge(parts: Part[], uv: 'project' | 'keep' = 'project'): THREE.BufferGeometry {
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
  if (!out) return new THREE.BufferGeometry()
  return uv === 'project' ? projectUV(out, UV_UNIT) : out
}

/** Cached copy of a shared geometry with world-scale UVs, for meshes that use grain textures */
export function P<T extends THREE.BufferGeometry>(g: T): THREE.BufferGeometry {
  return withProjectedUV(g, UV_UNIT)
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

/**
 * One fan blade as a thin solid: swept forward along the span, twisted (steep pitch at the
 * root, flatter at the tip), cambered across the chord and thinner at its edges.
 * Rotation is +z (counter-clockwise seen from the front); the leading edge sits at +theta.
 */
function bladeGeo(blades: number): THREE.BufferGeometry {
  const NT = 7
  const NC = 4
  const spacing = (Math.PI * 2) / blades
  type V = [number, number, number]
  const top: V[][] = []
  const bot: V[][] = []
  for (let i = 0; i <= NT; i++) {
    const t = i / NT
    const r = lerp(0.27, 0.915, t)
    const sweep = 0.42 * Math.pow(t, 1.5)
    const halfW = spacing * lerp(0.34, 0.45, t)
    const pitch = lerp(0.95, 0.48, t)
    const chord = r * 2 * halfW
    const thick = lerp(0.034, 0.02, t)
    const rowT: V[] = []
    const rowB: V[] = []
    for (let j = 0; j <= NC; j++) {
      const c = j / NC
      const th = sweep + halfW * (1 - 2 * c)
      const z = (0.5 - c) * chord * Math.sin(pitch) + 0.1 * chord * 4 * c * (1 - c)
      const h = thick * (0.3 + 0.7 * Math.sin(Math.PI * c)) * 0.5
      const x = r * Math.cos(th)
      const y = r * Math.sin(th)
      rowT.push([x, y, z + h])
      rowB.push([x, y, z - h])
    }
    top.push(rowT)
    bot.push(rowB)
  }
  const pos: number[] = []
  const idx: number[] = []
  const tri = (a: number, b: number, c: number, hint: V) => {
    const p = (k: number) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]] as V
    const A = p(a)
    const B = p(b)
    const C = p(c)
    const u: V = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]
    const v: V = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]
    const n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) idx.push(a, c, b)
    else idx.push(a, b, c)
  }
  // a surface patch from a grid of points, with its own vertices (hard edge to its neighbours)
  const patch = (grid: V[][], hint: (p: V) => V) => {
    const base = pos.length / 3
    const rows = grid.length
    const cols = grid[0].length
    for (const row of grid) for (const p of row) pos.push(p[0], p[1], p[2])
    for (let i = 0; i < rows - 1; i++)
      for (let j = 0; j < cols - 1; j++) {
        const a = base + i * cols + j
        const b = a + 1
        const c = a + cols
        const d = c + 1
        const p = grid[i][j]
        tri(a, c, b, hint(p))
        tri(b, c, d, hint(p))
      }
  }
  const radial = (p: V): V => {
    const l = Math.hypot(p[0], p[1]) || 1
    return [p[0] / l, p[1] / l, 0]
  }
  const tangent = (p: V, s: number): V => {
    const l = Math.hypot(p[0], p[1]) || 1
    return [(-p[1] / l) * s, (p[0] / l) * s, 0]
  }
  patch(top, () => [0, 0, 1])
  patch(bot, () => [0, 0, -1])
  // leading edge (c = 0), trailing edge (c = 1), tip (t = 1)
  patch(
    top.map((row, i) => [row[0], bot[i][0]]),
    (p) => tangent(p, 1),
  )
  patch(
    top.map((row, i) => [row[NC], bot[i][NC]]),
    (p) => tangent(p, -1),
  )
  patch([top[NT], bot[NT]], (p) => radial(p))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Fan rotor: hub with a domed cap and label disc, curved twisted blades. Radius 0.915, depth 0.36 */
export function fanRotorGeo(blades = 9): THREE.BufferGeometry {
  return cachedGeo(`rotor2|${blades}`, () => {
    const parts: Part[] = []
    const hub = new THREE.CylinderGeometry(0.3, 0.3, 0.31, 36)
    hub.rotateX(Math.PI / 2)
    parts.push([hub, mat(0, 0, -0.025)])
    // rounded front cap, slightly smaller than the hub, with a raised label disc
    const cap = new THREE.CylinderGeometry(0.262, 0.3, 0.05, 36)
    cap.rotateX(Math.PI / 2)
    parts.push([cap, mat(0, 0, 0.155)])
    const label = new THREE.CylinderGeometry(0.205, 0.215, 0.012, 36)
    label.rotateX(Math.PI / 2)
    parts.push([label, mat(0, 0, 0.186)])
    const blade = bladeGeo(blades)
    for (let i = 0; i < blades; i++) parts.push([blade, mat(0, 0, 0, 0, 0, (i / blades) * Math.PI * 2)])
    const g = merge(parts)
    hub.dispose()
    cap.dispose()
    label.dispose()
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

/**
 * Square case-fan frame with round opening, half width 1, depth 0.42: four stator struts and
 * the motor hub on the back face, rubber corner pads front and back.
 */
export function fanFrameGeo(): THREE.BufferGeometry {
  return cachedGeo('fanframe2', () => {
    // bevel grows the outline by 0.015 and shrinks the opening to about 0.95
    const s = roundedRectShape(-0.985, -0.985, 0.985, 0.985, 0.16)
    const hole = new THREE.Path()
    hole.absarc(0, 0, 0.965, 0, Math.PI * 2, true)
    s.holes.push(hole)
    const shell = new THREE.ExtrudeGeometry(s, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: 28,
    })
    shell.translate(0, 0, -0.18)
    const parts: Part[] = [[shell, new THREE.Matrix4()]]
    const motor = new THREE.CylinderGeometry(0.31, 0.31, 0.06, 32)
    motor.rotateX(Math.PI / 2)
    parts.push([motor, mat(0, 0, -0.18)])
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2 + 0.12
      const r = 0.64
      parts.push([box(0.68, 0.06, 0.05), mat(Math.cos(a) * r, Math.sin(a) * r, -0.18, 0, 0, a + 0.12)])
    }
    // anti-vibration pads in the corners
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      parts.push([rbox(0.2, 0.2, 0.03, 0.012), mat(sx * 0.86, sy * 0.86, sz * 0.205)])
    }
    const g = merge(parts)
    shell.dispose()
    motor.dispose()
    return g
  })
}

/**
 * Heatsink fin plate with baked ambient occlusion in vertex colors: bright at the open
 * edges, darker deep in the stack. `axis` is the plate's thin direction.
 * open: which edges face open air, as [ -a, +a, -b, +b ] weights for the two in-plane axes.
 */
export function finGeo(
  axis: 'x' | 'z',
  t: number,
  w: number,
  h: number,
  open: [number, number, number, number],
  floor = 0.22,
): THREE.BufferGeometry {
  return cachedGeo(`fin|${axis}|${k4(t)}|${k4(w)}|${k4(h)}|${open.join(',')}|${floor}`, () => {
    // plate spans a (in-plane, first axis) by b (in-plane, second axis = y)
    const g =
      axis === 'x' ? new THREE.BoxGeometry(t, h, w, 1, 4, 2) : new THREE.BoxGeometry(w, h, t, 4, 5, 1)
    const pos = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const a = (axis === 'x' ? pos.getZ(i) : pos.getX(i)) / w + 0.5
      const b = pos.getY(i) / h + 0.5
      const e = Math.max(
        open[0] * Math.pow(1 - a, 3),
        open[1] * Math.pow(a, 3),
        open[2] * Math.pow(1 - b, 3),
        open[3] * Math.pow(b, 3),
      )
      const v = floor + (1 - floor) * Math.min(1, e)
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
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

// ---------------------------------------------------------------- baked contact shadows

/**
 * Soft contact shadows and corner occlusion as flat decals: each one is a 9-slice quad with a
 * solid core and a soft border (corners round off through the falloff texture), with its own
 * strength in vertex alpha. Many decals merge into one mesh, so they cost one draw call.
 */
export class ShadowDecals {
  private pos: number[] = []
  private uv: number[] = []
  private col: number[] = []
  private idx: number[] = []

  /**
   * Decal in the plane facing `axis`, centred at c. Core w x h, soft border s, strength 0..1.
   * In-plane axes: facing z: (x, y). Facing y: (x, z). Facing x: (z, y).
   */
  add(axis: 'x' | 'y' | 'z', c: [number, number, number], w: number, h: number, s: number, strength: number) {
    if (w < 0 || h < 0 || s <= 0 || strength <= 0) return this
    const as = [-w / 2 - s, -w / 2, w / 2, w / 2 + s]
    const bs = [-h / 2 - s, -h / 2, h / 2, h / 2 + s]
    const ts = [0, 0.5, 0.5, 1]
    const base = this.pos.length / 3
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 4; i++) {
        const a = as[i]
        const b = bs[j]
        if (axis === 'z') this.pos.push(c[0] + a, c[1] + b, c[2])
        else if (axis === 'y') this.pos.push(c[0] + a, c[1], c[2] + b)
        else this.pos.push(c[0], c[1] + b, c[2] + a)
        this.uv.push(ts[i], ts[j])
        this.col.push(0, 0, 0, strength)
      }
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        const a = base + j * 4 + i
        this.idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4)
      }
    return this
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 4))
    g.setIndex(this.idx)
    return g
  }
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

// ---------------------------------------------------------------- surface finishes

/** Shared texture clone with a repeat matching a physical tile size (GPU image is shared) */
const repCache = new Map<string, THREE.Texture>()
function repeated(t: THREE.Texture, tileMeters: number): THREE.Texture {
  const key = `${t.uuid}|${tileMeters}`
  let c = repCache.get(key)
  if (!c) {
    c = t.clone()
    c.repeat.setScalar(UV_UNIT / tileMeters)
    c.needsUpdate = true
    repCache.set(key, c)
  }
  return c
}

export type Finish = 'smooth' | 'brushed' | 'grain' | 'fine'

export interface Look {
  color: string
  metal: number
  rough: number
  /** micro surface: brushed streaks, bead blast grain, very fine grain (paint), or none */
  finish?: Finish
  /** normal map strength */
  bump?: number
  /** stretched highlights along the grain (brushed metal), needs a physical material */
  aniso?: number
  /** lacquer / gloss layer on top */
  coat?: number
  coatRough?: number
  /** less environment light for parts that sit deep inside a case */
  env?: number
  vertexColors?: boolean
}

/**
 * Apply a finish to an existing material. Meshes using a finish need world-scale UVs:
 * merged geometry has them, shared geometry goes through P().
 */
export function applyFinish(m: THREE.MeshStandardMaterial, finish: Finish | undefined, bump?: number) {
  if (finish === 'brushed') {
    m.normalMap = repeated(brushedNormalTexture(), 0.06)
    m.roughnessMap = repeated(brushedRoughTexture(), 0.06)
    m.normalScale.setScalar(bump ?? 0.35)
  } else if (finish === 'grain') {
    m.normalMap = repeated(grainNormalTexture(), 0.016)
    m.normalScale.setScalar(bump ?? 0.3)
  } else if (finish === 'fine') {
    m.normalMap = repeated(grainNormalTexture(), 0.006)
    m.normalScale.setScalar(bump ?? 0.12)
  }
}

/** Build a material from a look. Physical only when it needs anisotropy or a clear coat */
export function makeMat(l: Look): THREE.MeshStandardMaterial {
  const physical = (l.aniso ?? 0) > 0 || (l.coat ?? 0) > 0
  const base = {
    color: l.color,
    metalness: l.metal,
    roughness: l.rough,
    envMapIntensity: l.env ?? 1,
    vertexColors: !!l.vertexColors,
  }
  const m = physical
    ? new THREE.MeshPhysicalMaterial({
        ...base,
        anisotropy: l.aniso ?? 0,
        clearcoat: l.coat ?? 0,
        clearcoatRoughness: l.coatRough ?? 0.08,
      })
    : new THREE.MeshStandardMaterial(base)
  applyFinish(m, l.finish, l.bump)
  return m
}

const look = (key: string, l: Look) => () => cm(key, () => makeMat(l))

/**
 * Glass that reads as glass without real transmission: the environment reflection (with Fresnel,
 * so edges and grazing angles light up) is added at full strength, and whatever is behind is only
 * dimmed by `darken`. A dark tint colour adds a faint cast. Cheap enough for phones.
 */
export function makeGlass({ tint = '#0a0f15', darken = 0.1, rough = 0.03, env = 2.2, ior = 1.5 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color: tint,
    metalness: 0,
    roughness: rough,
    ior,
    transparent: true,
    opacity: darken,
    depthWrite: false,
    envMapIntensity: env,
  })
  m.blending = THREE.CustomBlending
  m.blendEquation = THREE.AddEquation
  m.blendSrc = THREE.OneFactor
  m.blendDst = THREE.OneMinusSrcAlphaFactor
  return m
}

export const M = {
  /** solder mask: glossy, near black */
  pcb: look('pcb', { color: '#0e1012', metal: 0, rough: 0.34, finish: 'fine', bump: 0.08 }),
  board: look('board', { color: '#121417', metal: 0, rough: 0.38, finish: 'fine', bump: 0.08, env: 0.75 }),
  /** PCIe edge contacts: gold pads on solder mask (texture), needs fingerUV geometry */
  fingers: () =>
    cm('fingers', () => {
      const m = new THREE.MeshStandardMaterial({ color: '#ffffff', map: edgeContactTexture(), metalness: 0.85, roughness: 0.26 })
      return m
    }),
  gold: look('gold', { color: '#e0b25a', metal: 1, rough: 0.24 }),
  silver: look('silver', { color: '#d4d7dc', metal: 1, rough: 0.26, finish: 'brushed', bump: 0.3, env: 0.85 }),
  /** slot covers, brackets: plated steel */
  alu: look('alu', { color: '#b8bcc2', metal: 1, rough: 0.3, finish: 'brushed', bump: 0.3 }),
  /** card I/O bracket: bright nickel plating, fine brushing */
  bracket: look('bracket', { color: '#cfd3d8', metal: 1, rough: 0.24, finish: 'brushed', bump: 0.25 }),
  /** heatsink fins with baked AO in vertex colours */
  fin: look('fin', { color: '#aeb3ba', metal: 1, rough: 0.38, vertexColors: true }),
  finDim: look('finDim', { color: '#8f949b', metal: 1, rough: 0.42, vertexColors: true, env: 0.6 }),
  nickel: look('nickel', { color: '#b3b8bf', metal: 1, rough: 0.2 }),
  copper: look('copper', { color: '#c8804c', metal: 1, rough: 0.24 }),
  darkMetal: look('darkMetal', { color: '#3a3d42', metal: 1, rough: 0.42, finish: 'brushed', bump: 0.35 }),
  graphite: look('graphite', { color: '#43464c', metal: 0.9, rough: 0.42, finish: 'grain', bump: 0.22 }),
  black: look('black', { color: '#0e0f11', metal: 0, rough: 0.55, finish: 'grain', bump: 0.15 }),
  /** screw heads, small fasteners */
  screw: look('screw', { color: '#2a2c30', metal: 1, rough: 0.3 }),
  rubber: look('rubber', { color: '#0a0a0b', metal: 0, rough: 0.9 }),
  /** fan blades: satin moulded plastic */
  rotor: look('rotor', { color: '#141518', metal: 0, rough: 0.42 }),
  keys: look('keys', { color: '#16171a', metal: 0, rough: 0.52, finish: 'fine', bump: 0.25 }),
  bezel: look('bezel', { color: '#050506', metal: 0, rough: 0.1 }),
  led: () => cm('led', () => new THREE.MeshBasicMaterial({ color: '#eaf6ff' })),
  /** satin anodised heatsink: bright enough to read on a dark board under a dark sky */
  heatsink: look('heatsink', { color: '#b4b9c1', metal: 0.9, rough: 0.34, finish: 'brushed', bump: 0.35, env: 0.85 }),
  /** case fan frame: dark but not black, so the square reads against the tray */
  fanFrame: look('fanFrame', { color: '#1e2125', metal: 0, rough: 0.5, finish: 'grain', bump: 0.2 }),
  /** braided sleeve */
  sleeve: look('sleeve', { color: '#17181b', metal: 0, rough: 0.62, finish: 'grain', bump: 0.45 }),
  /** in-tower heat pipe ends: dull so they stop reading as white arcs through the glass */
  pipeDim: look('pipeDim', { color: '#5a5f66', metal: 1, rough: 0.45, env: 0.6 }),
  /** glass edge print */
  glassPrint: look('glassPrint', { color: '#0b0c0e', metal: 0, rough: 0.3 }),
  glass: () => cm('glass', () => makeGlass()),
  /** screen cover glass: no darkening, just the reflection on top of the panel */
  screenGlass: () => cm('screenGlass', () => makeGlass({ darken: 0, env: 1.2, rough: 0.02 })),
  /** baked contact shadow decals (ShadowDecals): black, alpha from vertex alpha x soft falloff */
  shadow: () =>
    cm(
      'shadow',
      () =>
        new THREE.MeshBasicMaterial({
          color: '#000000',
          vertexColors: true,
          alphaMap: softFalloffTexture(),
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          toneMapped: false,
        }),
    ),
}

// ---------------------------------------------------------------- vendor looks

export interface VendorLook {
  /** cooler shroud: anodised metal (brushed) or textured plastic (grain) */
  shroud: Look
  /** trim: frame, stripes */
  accent: Look
  /** metal backplate */
  backplate: Look
  /** null = use cosmetics.accent */
  glow: string | null
  pipes: 'nickel' | 'copper'
}

export const VENDOR_LOOK: Record<Vendor, VendorLook> = {
  nvidia: {
    // dark gunmetal anodised aluminium body, bright machined frame
    shroud: { color: '#70757d', metal: 1, rough: 0.38, finish: 'brushed', bump: 0.3 },
    accent: { color: '#d3d6db', metal: 1, rough: 0.2, finish: 'brushed', bump: 0.22 },
    backplate: { color: '#5e6269', metal: 1, rough: 0.38, finish: 'brushed', bump: 0.3 },
    glow: '#f2f5ff',
    pipes: 'nickel',
  },
  amd: {
    // matte textured black shroud, red painted stripes
    shroud: { color: '#151517', metal: 0.1, rough: 0.52, finish: 'grain', bump: 0.22 },
    accent: { color: '#b51c26', metal: 0.3, rough: 0.32, coat: 0.6, coatRough: 0.15 },
    backplate: { color: '#3e4146', metal: 1, rough: 0.44, finish: 'brushed', bump: 0.32 },
    glow: '#ff2a2a',
    pipes: 'copper',
  },
  intel: {
    shroud: { color: '#1b1d22', metal: 0.2, rough: 0.48, finish: 'grain', bump: 0.22 },
    accent: { color: '#2f7dff', metal: 0.4, rough: 0.3, coat: 0.5 },
    backplate: { color: '#3f4248', metal: 1, rough: 0.42, finish: 'brushed', bump: 0.3 },
    glow: '#3b8cff',
    pipes: 'nickel',
  },
  apple: {
    shroud: { color: '#3a3d42', metal: 1, rough: 0.34, finish: 'grain', bump: 0.15 },
    accent: { color: '#c9ccd1', metal: 1, rough: 0.25, finish: 'brushed', bump: 0.2 },
    backplate: { color: '#2c2e32', metal: 1, rough: 0.4, finish: 'brushed', bump: 0.3 },
    glow: null,
    pipes: 'nickel',
  },
  other: {
    shroud: { color: '#2f3237', metal: 0.25, rough: 0.5, finish: 'grain', bump: 0.22 },
    accent: { color: '#9399a1', metal: 1, rough: 0.28, finish: 'brushed', bump: 0.25 },
    backplate: { color: '#3f4248', metal: 1, rough: 0.42, finish: 'brushed', bump: 0.3 },
    glow: null,
    pipes: 'copper',
  },
}

export function vendorShroudMat(v: Vendor) {
  const l = VENDOR_LOOK[v] ?? VENDOR_LOOK.other
  return cm(`shroud|${v}`, () => makeMat(l.shroud))
}
export function vendorAccentMat(v: Vendor) {
  const l = VENDOR_LOOK[v] ?? VENDOR_LOOK.other
  return cm(`accent|${v}`, () => makeMat(l.accent))
}
export function vendorBackplateMat(v: Vendor) {
  const l = VENDOR_LOOK[v] ?? VENDOR_LOOK.other
  return cm(`backplate|${v}`, () => makeMat(l.backplate))
}

/** Perceived brightness 0..1 of a hex color */
export function luminance(hex: string): number {
  const c = new THREE.Color(hex)
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
}
