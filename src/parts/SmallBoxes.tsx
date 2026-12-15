// Small desktop boxes: the rounded aluminium "mac" block and the mini PC.
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Cosmetics } from '../types'
import { MountIn, StaticInstances, useGlow, useOwnedGeo, usePaint } from './anim'
import { M, P, clamp, cylY, cylZ, lerp, luminance, mat, merge, rbox, ringGeo, type Part } from './lib'

// ---------------------------------------------------------------- mac desktop

export function macDesktopSize(ramGB: number): [number, number, number] {
  const t = clamp((ramGB - 32) / 32, 0, 1)
  const w = lerp(0.127, 0.197, t)
  return [w, lerp(0.05, 0.095, t), w]
}

export function MacDesktop({ ramGB, cosmetics }: { ramGB: number; cosmetics: Cosmetics }) {
  const [Wm, Hm] = macDesktopSize(ramGB)
  const studio = Hm > 0.075
  const alu = luminance(cosmetics.caseColor) < 0.004 ? '#2e3034' : '#c9ccd1'
  const body = usePaint(alu, 0.92, 0.32, { finish: 'fine', bump: 0.2 })
  const led = useGlow(cosmetics.accent, cosmetics.rgb, 2.5, 0.9)
  const foot = 0.004
  const bodyH = Hm - foot
  const yc = foot + bodyH / 2

  const portsGeo = useOwnedGeo(() => {
    const parts: Part[] = []
    const y = foot + bodyH * 0.3
    const z = Wm / 2 + 0.0001
    for (let i = 0; i < 2; i++) parts.push([rbox(0.0086, 0.0032, 0.002, 0.0015), mat(-Wm * 0.3 + i * 0.014, y, z)])
    if (studio) parts.push([rbox(0.024, 0.0017, 0.002, 0.0007), mat(Wm * 0.14, y, z)])
    // ring foot underneath
    parts.push([cylY(Wm * 0.4, foot, 48), mat(0, foot / 2, 0)])
    return merge(parts)
  }, [Wm, bodyH, studio])

  const ventMats = useMemo(() => {
    const out: THREE.Matrix4[] = []
    if (!studio) return out
    const cols = Math.floor((Wm * 0.78) / 0.0042)
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < cols; c++)
        out.push(mat(-Wm * 0.39 + c * 0.0042 + (r % 2) * 0.0021, foot + bodyH * 0.2 + r * 0.004, -Wm / 2 - 0.0002))
    return out
  }, [Wm, bodyH, studio])

  return (
    <MountIn key={studio ? 'studio' : 'mini'} from={[0, 0.06, 0]}>
      <mesh geometry={P(rbox(Wm, bodyH, Wm, Math.min(0.022, Hm * 0.24), 4))} material={body} position={[0, yc, 0]} />
      <mesh geometry={portsGeo} material={M.black()} />
      <mesh
        geometry={cylZ(0.0011, 0.0008, 12)}
        material={cosmetics.rgb ? led : M.led()}
        position={[Wm * 0.38, foot + bodyH * 0.3, Wm / 2 + 0.0002]}
      />
      <StaticInstances geo={cylZ(0.0012, 0.001, 8)} material={M.rubber()} matrices={ventMats} />
    </MountIn>
  )
}

// ---------------------------------------------------------------- mini PC

export function miniPcSize(ramGB: number): [number, number, number] {
  const t = clamp((ramGB - 32) / 96, 0, 1)
  const w = lerp(0.12, 0.17, t)
  return [w, lerp(0.042, 0.058, t) + 0.003, w]
}

export function MiniPc({ ramGB, cosmetics }: { ramGB: number; cosmetics: Cosmetics }) {
  const [W, Htot, D] = miniPcSize(ramGB)
  const foot = 0.003
  const H = Htot - foot
  const body = usePaint(cosmetics.caseColor, 0.4, 0.38, { finish: 'fine', bump: 0.2 })
  const glow = useGlow(cosmetics.accent, cosmetics.rgb, 2.4)

  const darkGeo = useOwnedGeo(() => {
    const parts: Part[] = []
    const z = D / 2 + 0.0002
    const y = foot + H * 0.45
    // 2 x USB-A, 2 x USB-C, audio jack
    parts.push([rbox(0.0132, 0.0054, 0.002, 0.0006), mat(-W * 0.36, y, z)])
    parts.push([rbox(0.0132, 0.0054, 0.002, 0.0006), mat(-W * 0.36 + 0.017, y, z)])
    parts.push([rbox(0.0088, 0.0032, 0.002, 0.0015), mat(-W * 0.36 + 0.032, y, z)])
    parts.push([rbox(0.0088, 0.0032, 0.002, 0.0015), mat(-W * 0.36 + 0.044, y, z)])
    parts.push([cylZ(0.0018, 0.002, 14), mat(-W * 0.36 + 0.056, y, z)])
    // power button
    parts.push([cylZ(0.0042, 0.0016, 24), mat(W * 0.36, y, z)])
    // feet
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push([cylY(0.006, foot, 14), mat(sx * W * 0.36, foot / 2, sz * D * 0.36)])
    return merge(parts)
  }, [W, H, D])

  const glowGeo = useOwnedGeo(
    () =>
      merge([
        [ringGeo(0, 0.12, 1), mat(W * 0.36, foot + H * 0.45, D / 2 + 0.0008, 0, 0, 0, 0.0048)],
        [rbox(W * 0.66, 0.0016, 0.0016, 0.0006), mat(0, foot + 0.0045, D / 2 + 0.0001)],
      ]),
    [W, H, D],
  )

  // round-hole vent on the lid, slot vents on both sides
  const holeMats = useMemo(() => {
    const out: THREE.Matrix4[] = []
    const R = W * 0.32
    for (let ring = 0; ring * 0.0055 <= R; ring++) {
      const r = ring * 0.0055
      const n = ring === 0 ? 1 : Math.floor((2 * Math.PI * r) / 0.0055)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        out.push(mat(Math.cos(a) * r, foot + H + 0.0005, Math.sin(a) * r))
      }
    }
    return out
  }, [W, H])
  const slotMats = useMemo(() => {
    const out: THREE.Matrix4[] = []
    const n = Math.floor((D * 0.7) / 0.006)
    for (const sx of [-1, 1]) for (let i = 0; i < n; i++) out.push(mat(sx * (W / 2 + 0.0001), foot + H * 0.5, -D * 0.35 + i * 0.006))
    return out
  }, [W, H, D])

  return (
    <MountIn from={[0, 0.06, 0]}>
      <mesh geometry={P(rbox(W, H, D, 0.009, 3))} material={body} position={[0, foot + H / 2, 0]} />
      <mesh geometry={darkGeo} material={M.black()} />
      {/* top inset panel */}
      <mesh geometry={P(rbox(W - 0.014, 0.0012, D - 0.014, 0.005))} material={M.graphite()} position={[0, foot + H, 0]} />
      <mesh geometry={glowGeo} material={glow} />
      <StaticInstances geo={cylY(0.0017, 0.0012, 8)} material={M.rubber()} matrices={holeMats} />
      <StaticInstances geo={rbox(0.0012, H * 0.5, 0.0028, 0.0005)} material={M.rubber()} matrices={slotMats} />
    </MountIn>
  )
}
