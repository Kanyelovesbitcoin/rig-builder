import hardwareJson from '../data/hardware.json'
import modelsJson from '../data/models.json'
import frontierJson from '../data/frontier.json'
import tiersJson from '../data/tiers.json'
import type { FrontierEntry, HardwarePart, LevelId, ModelEntry, TierInfo } from '../types'

export const HARDWARE = hardwareJson as HardwarePart[]
export const MODELS = modelsJson as ModelEntry[]
export const TIERS = tiersJson as TierInfo[]
export const FRONTIER = frontierJson as FrontierEntry[]

export const LEVEL_ORDER: LevelId[] = ['laptop', 'desktop', 'multi-gpu', 'server', 'rack', 'datacenter']

const byId = new Map(HARDWARE.map((p) => [p.id, p]))

export function part(id: string | null | undefined): HardwarePart | undefined {
  return id ? byId.get(id) : undefined
}

export function tier(id: LevelId): TierInfo {
  return TIERS.find((t) => t.id === id) ?? TIERS[0]
}

/** Workstation cards (RTX A6000, RTX 6000 Ada ...) have a fan and plug into a normal PC */
export function fitsInDesktop(p: HardwarePart): boolean {
  if (p.kind === 'gpu') return true
  return p.kind === 'server-gpu' && ((p.fans ?? 0) > 0 || /^(rtx-|amd-radeon-pro|intel-arc-pro)/.test(p.id))
}

/** Newest mainstream desktop card with exactly (or the closest) this much VRAM */
export function gpuByVram(vram: number): HardwarePart {
  const cards = HARDWARE.filter((p) => p.kind === 'gpu')
  const rank = (p: HardwarePart) =>
    Math.abs(p.memoryGB - vram) * 1000 - p.year * 2 - (p.vendor === 'nvidia' ? 5 : 0)
  return [...cards].sort((a, b) => rank(a) - rank(b))[0]
}

/** Data center accelerators (no fan, lives in a server), smallest memory first */
export function serverGpus(): HardwarePart[] {
  return HARDWARE.filter((p) => p.kind === 'server-gpu' && p.vendor === 'nvidia' && !fitsInDesktop(p)).sort(
    (a, b) => a.memoryGB - b.memoryGB || a.year - b.year,
  )
}

export function defaultServerGpu(): HardwarePart {
  const all = serverGpus()
  return all.find((p) => p.id.includes('h100')) ?? all.find((p) => p.memoryGB >= 80) ?? all[all.length - 1]
}

/** The current flagship chip the biggest real halls are built from */
export function topServerGpu(): HardwarePart {
  const all = serverGpus()
  return all.find((p) => p.id.includes('b300')) ?? all[all.length - 1]
}

/** Distinct VRAM steps available on desktop cards, ascending */
export function vramSteps(): number[] {
  const set = new Set(HARDWARE.filter((p) => p.kind === 'gpu').map((p) => p.memoryGB))
  return [...set].sort((a, b) => a - b)
}
