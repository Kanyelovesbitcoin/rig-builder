// Procedural canvas textures. Nothing is loaded from the network: every
// texture here is painted once into a <canvas> and cached.
import * as THREE from 'three'
import { serverUnits, U, RACK_U0, RACK_H, RACK_W, mulberry32 } from './shared'

const cache = new Map<string, THREE.Texture>()
function cached<T extends THREE.Texture>(key: string, make: () => T): T {
  let t = cache.get(key)
  if (!t) {
    t = make()
    cache.set(key, t)
  }
  return t as T
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('2d canvas unavailable')
  return { c, ctx }
}

function finish(c: HTMLCanvasElement, opts: { srgb?: boolean; repeat?: boolean } = {}) {
  const t = new THREE.CanvasTexture(c)
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

function hexPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6
    const px = x + r * Math.cos(a)
    const py = y + r * Math.sin(a)
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/** Draw a honeycomb of hex holes into a rect (not tiling, for baked faces) */
function drawHoneycomb(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cell: number, hole: string, web: string) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = web
  ctx.fillRect(x, y, w, h)
  const dx = cell
  const dy = cell * 0.866
  ctx.fillStyle = hole
  let row = 0
  for (let yy = y; yy < y + h + dy; yy += dy, row++) {
    for (let xx = x + (row % 2 ? dx / 2 : 0); xx < x + w + dx; xx += dx) {
      hexPath(ctx, xx, yy, cell * 0.43)
      ctx.fill()
    }
  }
  ctx.restore()
}

/**
 * Seamless honeycomb perforation, white web / black holes. Use as alphaMap.
 * One texture repeat = 2 hex cells across, 2 rows down.
 */
export function hexAlphaTexture() {
  return cached('hex-alpha', () => {
    const W = 64
    const H = 55 // ~ 64 * sqrt(3) / 2, two rows
    const { c, ctx } = canvas(W, H)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#000'
    const r = 13.2
    const pts: [number, number][] = [
      [0, 0],
      [32, 0],
      [16, 27.5],
      [48, 27.5],
    ]
    for (const [px, py] of pts) {
      for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
        hexPath(ctx, px + ox, py + oy, r)
        ctx.fill()
      }
    }
    return finish(c, { srgb: false, repeat: true })
  })
}

// ---------- server front face ----------
// Normalized layout shared with the LED placement code (u across, v up).
export const FACE = {
  earU: 0.036,
  bayV0: 0.78,
  bayV1: 0.965,
  bays: 10,
  hexV0: 0.13,
  hexV1: 0.74,
  stripV: 0.065,
}

export function serverFaceTexture() {
  return cached('server-face', () => {
    const W = 512
    const H = 384
    const { c, ctx } = canvas(W, H)
    const X = (u: number) => u * W
    const Y = (v: number) => (1 - v) * H
    // body
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#2a2e35')
    g.addColorStop(1, '#1a1d22')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    // ears
    ctx.fillStyle = '#101215'
    ctx.fillRect(0, 0, X(FACE.earU), H)
    ctx.fillRect(X(1 - FACE.earU), 0, X(FACE.earU), H)
    ctx.fillStyle = '#3a3f47'
    ctx.fillRect(X(FACE.earU) - 2, 0, 2, H)
    ctx.fillRect(X(1 - FACE.earU), 0, 2, H)
    // drive bays
    const bx0 = X(0.06)
    const bx1 = X(0.94)
    const bw = (bx1 - bx0) / FACE.bays
    for (let i = 0; i < FACE.bays; i++) {
      const x = bx0 + i * bw
      ctx.fillStyle = '#0c0d10'
      ctx.fillRect(x + 1, Y(FACE.bayV1), bw - 2, Y(FACE.bayV0) - Y(FACE.bayV1))
      ctx.fillStyle = '#30353d'
      ctx.fillRect(x + 3, Y(FACE.bayV1) + 3, bw - 6, Y(FACE.bayV0) - Y(FACE.bayV1) - 6)
      // little vent slots on each caddy
      ctx.fillStyle = '#121418'
      for (let s = 0; s < 5; s++) ctx.fillRect(x + 6, Y(FACE.bayV1) + 8 + s * 6, bw - 12, 2)
      // release latch
      ctx.fillStyle = '#5b626c'
      ctx.fillRect(x + 4, Y(FACE.bayV0) - 9, bw - 8, 4)
    }
    // honeycomb grille with a frame
    const hx = X(0.06)
    const hw = X(0.94) - hx
    const hy = Y(FACE.hexV1)
    const hh = Y(FACE.hexV0) - hy
    ctx.fillStyle = '#3b4048'
    ctx.fillRect(hx - 4, hy - 4, hw + 8, hh + 8)
    drawHoneycomb(ctx, hx, hy, hw, hh, 13, '#050607', '#2c3037')
    // inner shading to suggest depth
    const sh = ctx.createLinearGradient(0, hy, 0, hy + hh)
    sh.addColorStop(0, 'rgba(255,255,255,0.06)')
    sh.addColorStop(1, 'rgba(0,0,0,0.25)')
    ctx.fillStyle = sh
    ctx.fillRect(hx, hy, hw, hh)
    // bottom status strip
    ctx.fillStyle = '#121418'
    ctx.fillRect(X(0.06), Y(0.11), X(0.88), Y(0.02) - Y(0.11))
    // edge highlight
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(0, 0, W, 2)
    ctx.fillStyle = 'rgba(0,0,0,0.6)'
    ctx.fillRect(0, H - 3, W, 3)
    return finish(c)
  })
}

export function switchFaceTexture() {
  return cached('switch-face', () => {
    const W = 512
    const H = 48
    const { c, ctx } = canvas(W, H)
    ctx.fillStyle = '#1c1f24'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#0f1013'
    ctx.fillRect(0, 0, 18, H)
    ctx.fillRect(W - 18, 0, 18, H)
    // 2 rows x 16 OSFP style cages
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 16; i++) {
        const x = 40 + i * 27
        const y = 6 + r * 20
        ctx.fillStyle = '#8f969f'
        ctx.fillRect(x, y, 22, 15)
        ctx.fillStyle = '#060708'
        ctx.fillRect(x + 2, y + 2, 18, 11)
      }
    }
    ctx.fillStyle = '#2d3138'
    ctx.fillRect(W - 50, 10, 24, 28)
    return finish(c)
  })
}

/** Rack PDU outlet strip, seen through the rear door */
export function pduTexture() {
  return cached('pdu', () => {
    const W = 32
    const H = 512
    const { c, ctx } = canvas(W, H)
    ctx.fillStyle = '#16181c'
    ctx.fillRect(0, 0, W, H)
    for (let i = 0; i < 24; i++) {
      const y = 30 + i * 19.5
      ctx.fillStyle = i % 6 === 0 ? '#5a1a1a' : '#050506'
      ctx.fillRect(7, y, 18, 13)
    }
    return finish(c)
  })
}

/** CRAH cooling unit front: louvers and a small screen */
export function crahTexture() {
  return cached('crah', () => {
    const W = 128
    const H = 256
    const { c, ctx } = canvas(W, H)
    ctx.fillStyle = '#20242a'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#0c0d10'
    for (let y = 70; y < H - 12; y += 7) ctx.fillRect(10, y, W - 20, 4)
    ctx.fillStyle = '#3c424b'
    ctx.fillRect(0, 0, W, 3)
    ctx.fillRect(W / 2 - 1, 60, 2, H - 70)
    ctx.fillStyle = '#0a0b0d'
    ctx.fillRect(20, 16, 50, 30)
    return finish(c)
  })
}

/** Raised floor: 2 x 2 tiles of 0.6 m (one repeat = 1.2 m) */
export function floorTileTexture(perforated: boolean) {
  return cached(`floor-${perforated}`, () => {
    const W = 256
    const { c, ctx } = canvas(W, W)
    const half = W / 2
    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) {
        const x = tx * half
        const y = ty * half
        const shade = perforated ? 34 : 26 + ((tx + ty) % 2) * 3
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`
        ctx.fillRect(x, y, half, half)
        if (perforated) {
          ctx.fillStyle = '#0b0c0f'
          for (let py = 10; py < half - 6; py += 7) for (let px = 10; px < half - 6; px += 7) ctx.fillRect(x + px, y + py, 3, 3)
        }
        ctx.strokeStyle = '#0a0b0d'
        ctx.lineWidth = 3
        ctx.strokeRect(x + 1.5, y + 1.5, half - 3, half - 3)
        ctx.strokeStyle = 'rgba(255,255,255,0.05)'
        ctx.lineWidth = 1
        ctx.strokeRect(x + 4, y + 4, half - 8, half - 8)
      }
    }
    return finish(c, { repeat: true })
  })
}

/** Soft rounded-rectangle falloff (white center, black edge) for underglow decals */
export function softRectTexture() {
  return cached('soft-rect', () => {
    const W = 128
    const { c, ctx } = canvas(W, W)
    const img = ctx.createImageData(W, W)
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const dx = Math.max(0, Math.abs(x + 0.5 - W / 2) - W * 0.22) / (W * 0.28)
        const dy = Math.max(0, Math.abs(y + 0.5 - W / 2) - W * 0.22) / (W * 0.28)
        const d = Math.min(1, Math.hypot(dx, dy))
        const v = Math.round(255 * Math.pow(1 - d, 2.2))
        const i = (y * W + x) * 4
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v
        img.data[i + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    return finish(c, { srgb: false })
  })
}

/** Near-black radial gradient used as the scene background */
export function backdropTexture() {
  return cached('backdrop', () => {
    const W = 512
    const { c, ctx } = canvas(W, W)
    const g = ctx.createRadialGradient(W / 2, W * 0.42, 0, W / 2, W * 0.5, W * 0.75)
    g.addColorStop(0, '#171a21')
    g.addColorStop(0.55, '#0b0c10')
    g.addColorStop(1, '#030304')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, W)
    return finish(c)
  })
}

// ---------- data hall rack atlas ----------
// One texture per servers-per-rack value, mapped onto a single box so a whole
// rack is one instance. Regions (u): front 0..0.5, back 0.52..0.86,
// side 0.88..0.93, top 0.95..1.0
export const ATLAS = {
  front: [0.0, 0.5],
  back: [0.52, 0.86],
  side: [0.88, 0.93],
  top: [0.95, 1.0],
} as const

export function rackAtlas(spr: number) {
  const key = `atlas-${spr}`
  const map = cached(key + '-map', () => paintAtlas(spr, false))
  const emissive = cached(key + '-emi', () => paintAtlas(spr, true))
  return { map, emissive }
}

function paintAtlas(spr: number, emissive: boolean) {
  const W = 512
  const H = 1024
  const { c, ctx } = canvas(W, H)
  ctx.fillStyle = emissive ? '#000' : '#101215'
  ctx.fillRect(0, 0, W, H)
  const fx0 = ATLAS.front[0] * W
  const fw = (ATLAS.front[1] - ATLAS.front[0]) * W
  // meters -> pixels inside the front region
  const mx = (m: number) => fx0 + ((m + RACK_W / 2) / RACK_W) * fw
  const my = (m: number) => H - (m / RACK_H) * H
  const rnd = mulberry32(spr * 977)
  const su = serverUnits(spr)
  const panelHalf = 0.241
  if (!emissive) {
    // door frame + interior
    ctx.fillStyle = '#1b1e23'
    ctx.fillRect(fx0, 0, fw, H)
    ctx.fillStyle = '#07080a'
    ctx.fillRect(mx(-0.27), my(1.96), mx(0.27) - mx(-0.27), my(RACK_U0) - my(1.96))
  }
  // servers
  for (let k = 0; k < spr; k++) {
    const y0 = RACK_U0 + k * su * U
    const y1 = y0 + su * U - 0.003
    const x0 = mx(-panelHalf)
    const x1 = mx(panelHalf)
    const top = my(y1)
    const bot = my(y0)
    const h = bot - top
    if (!emissive) {
      ctx.fillStyle = '#262a31'
      ctx.fillRect(x0, top, x1 - x0, h)
      drawHoneycomb(ctx, x0 + 10, top + h * 0.26, x1 - x0 - 20, h * 0.6, 6, '#07080a', '#30353c')
      ctx.fillStyle = '#121418'
      for (let b = 0; b < 10; b++) ctx.fillRect(x0 + 10 + b * ((x1 - x0 - 20) / 10), top + 3, (x1 - x0 - 20) / 10 - 2, h * 0.18)
      ctx.fillStyle = 'rgba(255,255,255,0.10)'
      ctx.fillRect(x0, top, x1 - x0, 1)
    } else {
      // faint status bar + scattered LED pixels
      ctx.fillStyle = 'rgba(60,140,255,0.22)'
      ctx.fillRect(x0 + 10, bot - 4, x1 - x0 - 20, 1)
      for (let b = 0; b < 10; b++) {
        const r = rnd()
        ctx.fillStyle = r < 0.08 ? '#ffb02e' : r < 0.2 ? '#3aa0ff' : '#3dff7a'
        ctx.fillRect(x0 + 14 + b * ((x1 - x0 - 20) / 10), top + h * 0.2, 2, 2)
      }
    }
  }
  // empty U above servers: blanking panels
  const usedTop = RACK_U0 + spr * su * U
  const swY0 = RACK_U0 + 41 * U
  if (!emissive) {
    ctx.fillStyle = '#0c0d10'
    ctx.fillRect(mx(-panelHalf), my(swY0), mx(panelHalf) - mx(-panelHalf), my(usedTop) - my(swY0))
    ctx.fillStyle = '#15171b'
    for (let y = usedTop; y < swY0; y += U) ctx.fillRect(mx(-panelHalf), my(y), mx(panelHalf) - mx(-panelHalf), 1)
    // top of rack switch
    ctx.fillStyle = '#20242a'
    ctx.fillRect(mx(-panelHalf), my(swY0 + U), mx(panelHalf) - mx(-panelHalf), my(swY0) - my(swY0 + U))
    ctx.fillStyle = '#8a9099'
    for (let i = 0; i < 16; i++) ctx.fillRect(mx(-0.2) + i * 7, my(swY0 + U * 0.8), 5, 6)
    // door frame rails & handle
    ctx.fillStyle = '#2b2f36'
    ctx.fillRect(fx0, 0, 8, H)
    ctx.fillRect(fx0 + fw - 8, 0, 8, H)
    ctx.fillRect(fx0, 0, fw, 10)
    ctx.fillStyle = '#4a5059'
    ctx.fillRect(mx(0.265), my(1.15), 3, my(0.85) - my(1.15))
  } else {
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = rnd() < 0.15 ? '#ffb02e' : '#3dff7a'
      ctx.fillRect(mx(-0.2) + i * 7 + 1, my(swY0 + U * 0.25), 2, 2)
    }
  }
  // back region: rear perforated door
  const bx0 = ATLAS.back[0] * W
  const bw = (ATLAS.back[1] - ATLAS.back[0]) * W
  if (!emissive) {
    ctx.fillStyle = '#16181c'
    ctx.fillRect(bx0, 0, bw, H)
    drawHoneycomb(ctx, bx0 + 10, 14, bw - 20, H - 40, 7, '#08090b', '#1d2025')
    ctx.fillStyle = '#3a3f47'
    ctx.fillRect(bx0 + 12, H * 0.45, 3, H * 0.12)
  } else {
    // a few PSU leds on the back
    for (let k = 0; k < spr; k++) {
      ctx.fillStyle = '#3dff7a'
      ctx.fillRect(bx0 + bw * 0.3, my(RACK_U0 + (k + 0.5) * su * U), 2, 2)
    }
  }
  // side and top
  if (!emissive) {
    const sx0 = ATLAS.side[0] * W
    const sw = (ATLAS.side[1] - ATLAS.side[0]) * W
    const sg = ctx.createLinearGradient(0, 0, 0, H)
    sg.addColorStop(0, '#1a1d22')
    sg.addColorStop(1, '#0c0d10')
    ctx.fillStyle = sg
    ctx.fillRect(sx0, 0, sw, H)
    const tx0 = ATLAS.top[0] * W
    ctx.fillStyle = '#121418'
    ctx.fillRect(tx0, 0, W - tx0, H)
    ctx.fillStyle = '#1e2228'
    for (let y = 0; y < H; y += 16) ctx.fillRect(tx0 + 4, y, W - tx0 - 8, 6)
  }
  return finish(c)
}
