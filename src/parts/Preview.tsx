// Dev-only preview of the desktop tower inside the real showroom Stage. Not wired into the app.
// Mount it temporarily (e.g. render <Preview /> from a scratch entry) to check the models.
// State can also come from the hash, e.g. #g=2&f=7&c=17181c&a=3d8bff&rgb=1&view=back&ram=64
import { useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Stage } from '../scene'
import type { Cosmetics, GpuVisual } from '../types'
import { GpuModel, PersonalRig, personalRigSize } from './index'

const GPUS: Record<string, GpuVisual> = {
  small: { id: 'gtx-1650', name: 'GTX 1650', vendor: 'nvidia', memoryGB: 4, lengthMm: 170, fans: 1, slots: 2, watts: 75 },
  mid: { id: 'rx-7800-xt', name: 'RX 7800 XT', vendor: 'amd', memoryGB: 16, lengthMm: 267, fans: 3, slots: 2.5, watts: 263 },
  arc: { id: 'arc-b580', name: 'Arc B580', vendor: 'intel', memoryGB: 12, lengthMm: 272, fans: 2, slots: 2, watts: 190 },
  monster: { id: 'rtx-5090', name: 'RTX 5090', vendor: 'nvidia', memoryGB: 32, lengthMm: 340, fans: 3, slots: 3.5, watts: 575 },
  r4090: { id: 'rtx-4090', name: 'RTX 4090', vendor: 'nvidia', memoryGB: 24, lengthMm: 304, fans: 3, slots: 3, watts: 450 },
  blower: { id: 'rtx-a6000', name: 'RTX A6000', vendor: 'nvidia', memoryGB: 48, lengthMm: 267, fans: 0, slots: 2, watts: 300 },
}

const POOLS: Record<string, GpuVisual[]> = {
  '5090': [GPUS.monster, GPUS.monster, GPUS.monster, GPUS.monster],
  mixed: [GPUS.r4090, GPUS.mid, GPUS.blower, GPUS.arc],
}

const CASE_COLORS = ['#8d929b', '#17181c', '#e6e7ea', '#5a1f2b']
const FAN_STEPS = [0, 3, 6, 7]

/** azimuth (from +z towards +x), elevation, distance factor */
const VIEWS: Record<string, [number, number, number]> = {
  front: [0.62, 0.3, 1],
  glass: [0.05, 0.12, 0.9],
  frontOn: [1.57, 0.1, 0.95],
  back: [Math.PI + 0.6, 0.28, 1],
  top: [0.5, 1.15, 1],
  low: [0.9, 0.02, 0.9],
}

function readHash() {
  const p = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  return {
    g: Number(p.get('g') ?? 2),
    f: Number(p.get('f') ?? 3),
    c: p.get('c') ? '#' + p.get('c') : CASE_COLORS[0],
    a: p.get('a') ? '#' + p.get('a') : '#3d8bff',
    rgb: p.get('rgb') !== '0',
    view: p.get('view') ?? 'auto',
    pool: p.get('pool') ?? '5090',
    ram: Number(p.get('ram') ?? 64),
    card: p.get('card'),
  }
}

function Stats({ out }: { out: React.RefObject<HTMLDivElement | null> }) {
  const { gl } = useThree()
  const acc = useRef(0)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.5 || !out.current) return
    acc.current = 0
    out.current.textContent = `draw calls ${gl.info.render.calls}  triangles ${gl.info.render.triangles}`
  })
  return null
}

/** Puts the camera at a named angle around the current orbit target, after the Stage's own fly-in */
function ViewCam({ view, size, nonce }: { view: string; size: [number, number, number]; nonce: number }) {
  const { camera, controls } = useThree()
  const t = useRef(0)
  useEffect(() => {
    t.current = 0
  }, [view, nonce])
  useFrame((_, dt) => {
    const c = controls as unknown as { target: THREE.Vector3; update: () => void; autoRotate: boolean } | null
    const v = VIEWS[view]
    if (!c || !v) return
    t.current += dt
    if (t.current < 2.2) return // let the Stage finish framing first
    if (t.current > 2.4) return
    c.autoRotate = false
    const r = Math.hypot(...size) * 2.3 * v[2]
    const [az, el] = v
    c.target.set(0, size[1] * 0.45, 0)
    camera.position.set(Math.cos(el) * Math.sin(az) * r, size[1] * 0.45 + Math.sin(el) * r, Math.cos(el) * Math.cos(az) * r)
    camera.lookAt(c.target)
    c.update()
  })
  return null
}

export default function Preview() {
  const init = readHash()
  const [n, setN] = useState(init.g)
  const [fans, setFans] = useState(init.f)
  const [rgb, setRgb] = useState(init.rgb)
  const [accent, setAccent] = useState(init.a)
  const [caseColor, setCaseColor] = useState(init.c)
  const [view, setView] = useState(init.view)
  const [pool, setPool] = useState(init.pool)
  const [ram, setRam] = useState(init.ram)
  const [card, setCard] = useState<string | null>(init.card)
  const [nonce, setNonce] = useState(0)
  const stats = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const on = () => {
      const h = readHash()
      setN(h.g)
      setFans(h.f)
      setRgb(h.rgb)
      setAccent(h.a)
      setCaseColor(h.c)
      setView(h.view)
      setPool(h.pool)
      setRam(h.ram)
      setCard(h.card)
      setNonce((v) => v + 1)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const cosmetics: Cosmetics = { caseColor, accent, rgb }
  const gpus = (POOLS[pool] ?? POOLS['5090']).slice(0, Math.max(0, Math.min(4, n)))
  const ramGB = ram
  const size = personalRigSize({ form: 'desktop', gpus, ramGB })
  const frameKey = card ? `card-${card}` : `desktop-${size.map((v) => v.toFixed(2)).join('x')}`

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0b0c10' }}>
      <Stage frameKey={frameKey} accent={rgb ? accent : undefined}>
        {card && GPUS[card] ? (
          <GpuModel gpu={GPUS[card]} cosmetics={cosmetics} />
        ) : (
          <PersonalRig form="desktop" gpus={gpus} ramGB={ramGB} cosmetics={cosmetics} caseFans={fans} />
        )}
        <Stats out={stats} />
        <ViewCam view={view} size={size} nonce={nonce} />
      </Stage>
      <div
        style={{
          position: 'absolute',
          top: 8,
          left: 8,
          color: '#cfd3dc',
          font: '12px system-ui',
          display: 'flex',
          gap: 6,
          alignItems: 'center',
          flexWrap: 'wrap',
          maxWidth: '96vw',
        }}
      >
        <button onClick={() => setN((v) => (v + 1) % 5)}>GPUs: {n}</button>
        <button onClick={() => setPool((p) => (p === '5090' ? 'mixed' : '5090'))}>pool: {pool}</button>
        <button onClick={() => setRam((r) => (r >= 512 ? 16 : r * 2))}>RAM {ram} GB</button>
        {FAN_STEPS.map((f) => (
          <button key={f} onClick={() => setFans(f)} style={{ fontWeight: fans === f ? 700 : 400 }}>
            {f} fans
          </button>
        ))}
        <button onClick={() => setFans((f) => Math.min(7, f + 1))}>+1 fan</button>
        {CASE_COLORS.map((c) => (
          <button key={c} onClick={() => setCaseColor(c)} style={{ background: c, width: 22, height: 18 }} title={c} />
        ))}
        <input type="color" value={caseColor} onChange={(e) => setCaseColor(e.target.value)} title="case" />
        <button onClick={() => setRgb((v) => !v)}>RGB {rgb ? 'on' : 'off'}</button>
        <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} title="accent" />
        {['auto', ...Object.keys(VIEWS)].map((v) => (
          <button
            key={v}
            onClick={() => {
              setView(v)
              setNonce((x) => x + 1)
            }}
          >
            {v}
          </button>
        ))}
        <div ref={stats} />
      </div>
    </div>
  )
}
