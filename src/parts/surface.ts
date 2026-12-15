// Procedural surface detail: small generated textures (brushed metal, bead-blast grain,
// soft AO falloff, light bar diffuser, PCIe edge contacts) plus helpers that give merged
// geometry world-scale UVs so one texture keeps the same grain size on every part.
// Every texture is built once on first use and cached. Total GPU memory is about 230 KB.
import * as THREE from 'three'

const texCache = new Map<string, THREE.Texture>()
function cachedTex<T extends THREE.Texture>(key: string, make: () => T): T {
  let t = texCache.get(key) as T | undefined
  if (!t) {
    t = make()
    texCache.set(key, t)
  }
  return t
}

/** Small deterministic PRNG so the textures look the same on every load */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function dataTex(data: Uint8Array, w: number, h: number, opts: { srgb?: boolean; clampV?: boolean } = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = opts.clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  if (opts.srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

/** Tangent-space normal map from a wrapping height field */
function heightToNormal(hgt: Float32Array, w: number, h: number, strength: number): Uint8Array {
  const out = new Uint8Array(w * h * 4)
  const at = (x: number, y: number) => hgt[((y + h) % h) * w + ((x + w) % w)]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const nx = -dx
      const ny = -dy
      const nz = 1
      const l = Math.hypot(nx, ny, nz)
      const o = (y * w + x) * 4
      out[o] = Math.round((nx / l) * 127.5 + 127.5)
      out[o + 1] = Math.round((ny / l) * 127.5 + 127.5)
      out[o + 2] = Math.round((nz / l) * 127.5 + 127.5)
      out[o + 3] = 255
    }
  }
  return out
}

// ---------------------------------------------------------------- brushed metal

const BW = 128
const BH = 128
let brushedHeight: Float32Array | null = null

/** Streaks run along u: each row (v) gets its own depth that drifts slowly along u */
function brushedField(): Float32Array {
  if (brushedHeight) return brushedHeight
  const r = rng(7)
  const hgt = new Float32Array(BW * BH)
  for (let y = 0; y < BH; y++) {
    const base = r() * 2 - 1
    const a1 = r() * 0.5
    const a2 = r() * 0.3
    const p1 = r() * Math.PI * 2
    const p2 = r() * Math.PI * 2
    const f1 = 1 + Math.floor(r() * 2)
    const f2 = 3 + Math.floor(r() * 3)
    for (let x = 0; x < BW; x++) {
      const u = x / BW
      hgt[y * BW + x] = base + a1 * Math.sin(u * Math.PI * 2 * f1 + p1) + a2 * Math.sin(u * Math.PI * 2 * f2 + p2)
    }
  }
  // a few longer, deeper scratches
  for (let k = 0; k < 14; k++) {
    const y = Math.floor(r() * BH)
    const x0 = Math.floor(r() * BW)
    const len = 20 + Math.floor(r() * 60)
    const d = 0.8 + r() * 0.8
    for (let i = 0; i < len; i++) {
      const x = (x0 + i) % BW
      const fade = Math.sin((i / len) * Math.PI)
      hgt[y * BW + x] -= d * fade
    }
  }
  // soften across rows a touch so the streaks are not pixel noise
  const soft = new Float32Array(BW * BH)
  for (let y = 0; y < BH; y++) {
    for (let x = 0; x < BW; x++) {
      const up = hgt[((y + BH - 1) % BH) * BW + x]
      const dn = hgt[((y + 1) % BH) * BW + x]
      soft[y * BW + x] = hgt[y * BW + x] * 0.6 + (up + dn) * 0.2
    }
  }
  brushedHeight = soft
  return soft
}

/** Brushed metal normal map, grain along u (box-projected UVs put u along the part's length) */
export function brushedNormalTexture(): THREE.DataTexture {
  return cachedTex('brushedN', () => dataTex(heightToNormal(brushedField(), BW, BH, 0.22), BW, BH))
}

/** Brushed metal roughness multiplier (green channel), about 0.78 to 1.18 */
export function brushedRoughTexture(): THREE.DataTexture {
  return cachedTex('brushedR', () => {
    const hgt = brushedField()
    const out = new Uint8Array(BW * BH * 4)
    for (let i = 0; i < BW * BH; i++) {
      const v = THREE.MathUtils.clamp(0.82 + hgt[i] * 0.16, 0.55, 1)
      const b = Math.round(v * 255)
      out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = b
      out[i * 4 + 3] = 255
    }
    return dataTex(out, BW, BH)
  })
}

// ---------------------------------------------------------------- bead blast / powder coat grain

/** Fine isotropic grain (bead-blasted aluminium, powder coat, textured plastic) */
export function grainNormalTexture(): THREE.DataTexture {
  return cachedTex('grainN', () => {
    const N = 64
    const r = rng(11)
    const raw = new Float32Array(N * N)
    for (let i = 0; i < N * N; i++) raw[i] = r()
    // two box blur passes give soft, rounded bumps
    const blur = (src: Float32Array) => {
      const dst = new Float32Array(N * N)
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          let s = 0
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += src[((y + j + N) % N) * N + ((x + i + N) % N)]
          dst[y * N + x] = s / 9
        }
      return dst
    }
    const hgt = blur(blur(raw))
    return dataTex(heightToNormal(hgt, N, N, 6), N, N)
  })
}

// ---------------------------------------------------------------- soft falloff (AO decals, softboxes)

/**
 * Rounded-rectangle falloff: opaque plateau in the middle, smooth fade to 0 at the border.
 * Used as an alphaMap (green channel) for baked contact shadow decals, and as a softbox map.
 * Sampling u from 0.5 to 0 gives a 1D fade for edge strips.
 */
export function softFalloffTexture(): THREE.DataTexture {
  return cachedTex('softFalloff', () => {
    const N = 64
    const out = new Uint8Array(N * N * 4)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const dx = Math.max(0, Math.abs((x + 0.5) / N - 0.5) * 2 - 0.25) / 0.75
        const dy = Math.max(0, Math.abs((y + 0.5) / N - 0.5) * 2 - 0.25) / 0.75
        const d = Math.min(1, Math.hypot(dx, dy))
        const a = Math.pow(1 - d, 2) * (1 - d * 0.15)
        const o = (y * N + x) * 4
        out[o] = out[o + 1] = out[o + 2] = Math.round(a * 255)
        out[o + 3] = 255
      }
    const t = dataTex(out, N, N)
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    return t
  })
}

// ---------------------------------------------------------------- light bar diffuser

/** Emissive map for a frosted light bar: even in the middle, soft at both ends and long edges */
export function lightBarTexture(): THREE.DataTexture {
  return cachedTex('lightBar', () => {
    const W = 128
    const H = 8
    const out = new Uint8Array(W * H * 4)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W
        const v = (y + 0.5) / H
        const ends = THREE.MathUtils.smoothstep(u, 0, 0.06) * THREE.MathUtils.smoothstep(1 - u, 0, 0.06)
        const across = 0.55 + 0.45 * Math.sin(v * Math.PI)
        const a = ends * across
        const o = (y * W + x) * 4
        out[o] = out[o + 1] = out[o + 2] = Math.round(a * 255)
        out[o + 3] = 255
      }
    const t = dataTex(out, W, H)
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    return t
  })
}

// ---------------------------------------------------------------- PCIe edge contacts

/** One contact pad per u repeat (1 mm), v spans the finger height: pad on solder mask */
export function edgeContactTexture(): THREE.DataTexture {
  return cachedTex('edgeContacts', () => {
    const W = 8
    const H = 32
    const out = new Uint8Array(W * H * 4)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = (y + 0.5) / H
        const pad = x >= 1 && x <= 6 && v > 0.1 && v < 0.82
        const o = (y * W + x) * 4
        // pad: gold. gap: near-black solder mask (sRGB values)
        out[o] = pad ? 232 : 24
        out[o + 1] = pad ? 182 : 26
        out[o + 2] = pad ? 84 : 28
        out[o + 3] = 255
      }
    return dataTex(out, W, H, { srgb: true, clampV: true })
  })
}

// ---------------------------------------------------------------- UVs

/**
 * Box-projected UVs in object space, chosen per triangle from its facing axis, so a repeating
 * texture keeps the same physical size on every merged part. u runs along x on faces that look
 * along y or z, and along z on faces that look along x. Works on non-indexed geometry in place.
 */
export function projectUV(g: THREE.BufferGeometry, tile: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g
  const pos = geo.attributes.position as THREE.BufferAttribute
  const n = pos.count
  const uv = new Float32Array(n * 2)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let i = 0; i + 2 < n; i += 3) {
    a.fromBufferAttribute(pos, i)
    b.fromBufferAttribute(pos, i + 1)
    c.fromBufferAttribute(pos, i + 2)
    const nx = Math.abs((b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y))
    const ny = Math.abs((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z))
    const nz = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
    for (let k = 0; k < 3; k++) {
      const x = pos.getX(i + k)
      const y = pos.getY(i + k)
      const z = pos.getZ(i + k)
      let u: number
      let v: number
      if (nz >= nx && nz >= ny) {
        u = x
        v = y
      } else if (ny >= nx) {
        u = x
        v = z
      } else {
        u = z
        v = y
      }
      uv[(i + k) * 2] = u / tile
      uv[(i + k) * 2 + 1] = v / tile
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geo
}

const uvCache = new Map<string, THREE.BufferGeometry>()
/** Cached box-projected copy of a shared (cached) geometry */
export function withProjectedUV(g: THREE.BufferGeometry, tile: number): THREE.BufferGeometry {
  const key = `${g.uuid}|${tile}`
  let out = uvCache.get(key)
  if (!out) {
    out = projectUV(g.index ? g.toNonIndexed() : g.clone(), tile)
    uvCache.set(key, out)
  }
  return out
}

/** World-scale tile sizes, meters per texture repeat */
export const TILE = {
  brushed: 0.07,
  grain: 0.018,
}
