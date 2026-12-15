import { create } from 'zustand'
import type { Cosmetics, HardwarePart } from './types'
import { applyPart, applySetup, decodeRig, encodeRig, START_RIG, stops, type Rig } from './logic/rig'

interface Store {
  rig: Rig
  /** bumps every time the rig changes, so the UI can flash what was unlocked */
  rev: number
  set: (next: Rig | ((r: Rig) => Rig)) => void
  choosePart: (p: HardwarePart, memoryGB?: number, count?: number) => void
  setRam: (gb: number) => void
  setFans: (n: number) => void
  setRamType: (t: 'ddr4' | 'ddr5') => void
  /** switch Basalt on or off */
  setBasalt: (on: boolean) => void
  buildSetup: (setup: Parameters<typeof applySetup>[1]) => void
  goToStop: (i: number) => void
  removeGpu: (index: number) => void
  setCosmetics: (c: Partial<Cosmetics>) => void
  reset: () => void
}

function fromHash(): Rig | null {
  if (typeof location === 'undefined') return null
  const m = location.hash.match(/rig=([^&]+)/)
  if (!m) return null
  try {
    return decodeRig(decodeURIComponent(m[1]))
  } catch {
    return null
  }
}

export const useStore = create<Store>((set, get) => ({
  rig: fromHash() ?? START_RIG,
  rev: 0,
  set: (next) =>
    set((s) => ({ rig: typeof next === 'function' ? next(s.rig) : next, rev: s.rev + 1 })),
  choosePart: (p, memoryGB, count) => get().set((r) => applyPart(r, p, memoryGB, count)),
  setRam: (gb) =>
    get().set((r) => {
      if (r.base === 'scale') return { ...START_RIG, cosmetics: r.cosmetics, ramGB: gb }
      if (r.base === 'desktop') return { ...r, ramGB: gb, view: 'rig' }
      return { ...r, ramGB: gb }
    }),
  setFans: (n) => get().set((r) => ({ ...r, fans: Math.min(7, Math.max(0, n)), view: 'rig' })),
  setRamType: (t) => get().set((r) => ({ ...r, ramType: t })),
  setBasalt: (on) => get().set((r) => ({ ...r, engine: on ? 'basalt' : undefined })),
  buildSetup: (setup) => get().set((r) => applySetup(r, setup)),
  goToStop: (i) => get().set((r) => ({ ...stops()[i].build(r.cosmetics), engine: r.engine })),
  removeGpu: (index) =>
    get().set((r) => ({ ...r, view: 'rig', gpuIds: r.gpuIds.filter((_, i) => i !== index) })),
  setCosmetics: (c) => set((s) => ({ rig: { ...s.rig, cosmetics: { ...s.rig.cosmetics, ...c } } })),
  reset: () => get().set(START_RIG),
}))

// keep the address bar in step so any rig can be shared by copying the link
useStore.subscribe((s) => {
  const hash = `#rig=${encodeURIComponent(encodeRig(s.rig))}`
  if (location.hash !== hash) history.replaceState(null, '', hash)
})
