// Procedural laptop screen content drawn on a canvas once (no network textures).
import * as THREE from 'three'

const cache = new Map<string, THREE.Texture>()

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.fillStyle = fill
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
  c.fill()
}

/** A generic local-AI chat app on a dark desktop. kind 'mac' uses a softer wallpaper */
export function screenTexture(kind: 'pc' | 'mac', accent: string): THREE.Texture {
  const key = `${kind}|${accent}`
  const hit = cache.get(key)
  if (hit) return hit
  if (typeof document === 'undefined') return new THREE.Texture()
  const W = 640
  const H = 400
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')
  if (!c) return new THREE.Texture()

  const bg = c.createLinearGradient(0, 0, W, H)
  if (kind === 'mac') {
    bg.addColorStop(0, '#24345e')
    bg.addColorStop(0.55, '#4a3a78')
    bg.addColorStop(1, '#d0806a')
  } else {
    bg.addColorStop(0, '#070a14')
    bg.addColorStop(1, '#141c33')
  }
  c.fillStyle = bg
  c.fillRect(0, 0, W, H)

  // app window
  const wx = kind === 'mac' ? 60 : 24
  const wy = kind === 'mac' ? 46 : 22
  const ww = W - wx * 2
  const wh = H - wy - 30
  rr(c, wx, wy, ww, wh, 14, '#10141c')
  rr(c, wx, wy, 150, wh, 14, '#0b0e14')
  c.fillStyle = '#0b0e14'
  c.fillRect(wx + 136, wy, 14, wh)
  // window controls
  ;['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
    c.fillStyle = col
    c.beginPath()
    c.arc(wx + 18 + i * 16, wy + 16, 5, 0, Math.PI * 2)
    c.fill()
  })
  // sidebar items
  for (let i = 0; i < 7; i++) rr(c, wx + 14, wy + 40 + i * 26, 110 - (i % 3) * 18, 10, 5, i === 0 ? '#2a3346' : '#1a2030')
  // chat bubbles
  let y = wy + 30
  const lines = [
    [0, 0.42, '#1e2533'],
    [1, 0.6, accent],
    [0, 0.7, '#1e2533'],
    [0, 0.5, '#1e2533'],
    [1, 0.38, accent],
    [0, 0.64, '#1e2533'],
  ] as const
  for (const [mine, frac, col] of lines) {
    const bw = (ww - 200) * frac
    const bx = mine ? wx + ww - 24 - bw : wx + 172
    rr(c, bx, y, bw, 34, 10, col)
    c.globalAlpha = 0.55
    rr(c, bx + 12, y + 10, bw * 0.7, 5, 2, mine ? '#ffffff' : '#7d8799')
    rr(c, bx + 12, y + 20, bw * 0.45, 5, 2, mine ? '#ffffff' : '#7d8799')
    c.globalAlpha = 1
    y += 46
  }
  // input box
  rr(c, wx + 172, wy + wh - 46, ww - 196, 30, 10, '#1a2030')
  rr(c, wx + ww - 58, wy + wh - 42, 22, 22, 6, accent)

  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cache.set(key, tex)
  return tex
}
