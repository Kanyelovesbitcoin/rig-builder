import type { HardwarePart, ModelEntry, ModelUse, ModelVariant } from '../types'
import { GPUS_PER_SERVER, type Derived } from './rig'

/**
 * How fast a text model types on a rig, in tokens a second, for one person chatting.
 *
 * Writing each token means reading every active weight from memory once, so speed is
 * roughly memory bandwidth / GB read per token, times the share of that bandwidth real
 * software gets. Calibrated against measured llama.cpp and vLLM numbers in
 * src/data/benchmarks.json (see research/speed-sources.md).
 */

export const TEXT_USES: ModelUse[] = ['chat', 'code', 'vision', 'reasoning']

/** Measured (not peak) system RAM bandwidth, GB/s, used when a model spills out of graphics memory */
export const RAM_GBS = { ddr4: 40, ddr5: 70, laptop: 60 }

/**
 * Share of peak bandwidth people actually get while generating one answer.
 * Fitted to 30 measured llama.cpp runs: dense models land within about 20%
 */
export const EFF = {
  nvidia: 0.75,
  amd: 0.7,
  intel: 0.55,
  apple: 0.65,
  /** Ultra chips are two chips glued together and get less of their headline number */
  appleUltra: 0.5,
  other: 0.6,
  cpu: 0.65,
  /** one data center card running llama.cpp */
  server: 0.5,
  /** one model split across several data center cards */
  cluster: 0.45,
}

/**
 * Fixed costs per token in seconds. Mixture-of-experts models read little per token
 * but pay for routing and attention every time, which a fixed cost fits far better
 * than a lower efficiency does
 */
export const FLOOR = { single: 0.0005, moe: 0.002, perExtraGpu: 0.0006, spill: 0.003, cluster: 0.008, clusterMoe: 0.006 }

function eff(p: HardwarePart): number {
  if (p.kind === 'server-gpu') return EFF.server
  if (p.vendor === 'apple' && /ultra/i.test(p.name)) return EFF.appleUltra
  return EFF[p.vendor]
}

export function isText(m: ModelEntry): boolean {
  return TEXT_USES.includes(m.use[0])
}

function isMoe(m: ModelEntry): boolean {
  return !!(m.totalB && m.activeB && m.activeB < m.totalB * 0.5)
}

/** GB read from memory for each token: the whole file for dense models, the active slice for mixture-of-experts */
export function gbPerToken(m: ModelEntry, v: ModelVariant): number {
  const { totalB: t, activeB: a } = m
  return t && a && a < t ? v.sizeGB * (a / t) : v.sizeGB
}

/**
 * Apple sells each Max chip in two bins. The bigger one (48GB and up) has more memory
 * channels, so the memory someone picks changes the speed. hardware.json holds the smaller bin
 */
const MAX_BINS: [RegExp, number][] = [
  [/\bM3 Max\b/i, 400],
  [/\bM4 Max\b/i, 546],
  [/\bM5 Max\b/i, 614],
]

function unifiedGBs(p: HardwarePart, memoryGB: number): number {
  if (memoryGB >= 48) for (const [re, gbs] of MAX_BINS) if (re.test(p.name)) return gbs
  return p.bandwidthGBs!
}

function ramGBs(d: Derived): number {
  if (d.form === 'laptop') return RAM_GBS.laptop
  const newest = d.parts.reduce((y, p) => Math.max(y, p.year), 0)
  return newest >= 2022 || newest === 0 ? RAM_GBS.ddr5 : RAM_GBS.ddr4
}

/**
 * Tokens a second for one chat, or null when it can't be estimated:
 * not a text model, or a part with no bandwidth on file.
 * `needGB` is the memory the chosen version needs (from fit.ts)
 */
export function tokensPerSec(m: ModelEntry, v: ModelVariant, d: Derived, needGB: number): number | null {
  if (!isText(m)) return null
  const gb = gbPerToken(m, v)
  const moe = isMoe(m) ? FLOOR.moe : 0

  // Server, rack, data center: one copy of the model spread over the 8 GPUs of a server
  if (d.level === 'server' || d.level === 'rack' || d.level === 'datacenter') {
    const g = d.parts[0]
    if (!g?.bandwidthGBs) return null
    // only as many GPUs as the model needs, since splitting further mostly adds chatter
    const gpus = Math.min(GPUS_PER_SERVER, Math.max(1, Math.ceil(needGB / (g.memoryGB * 0.9))))
    const e = gpus === 1 ? eff(g) : EFF.cluster
    // experts spread over many cards also pass every token between them (no measured runs for this yet)
    const fixed = gpus === 1 ? FLOOR.single + moe : FLOOR.cluster + (moe ? FLOOR.clusterMoe : 0)
    return 1 / (gb / (g.bandwidthGBs * gpus * e) + fixed)
  }

  // Macs and unified mini PCs: one shared pool
  if (d.unified) {
    const p = d.parts[0]
    if (!p?.bandwidthGBs) return null
    return 1 / (gb / (unifiedGBs(p, d.totalGB) * eff(p)) + FLOOR.single + moe)
  }

  // Graphics cards first, the rest in system RAM
  const cards = d.parts
  const ram = ramGBs(d)
  if (cards.length === 0 || d.fastGB === 0) {
    return 1 / (gb / (ram * EFF.cpu) + FLOOR.spill + moe)
  }
  if (cards.some((p) => !p.bandwidthGBs)) return null

  const onCards = Math.min(1, d.fastGB / needGB)
  // llama.cpp splits layers by memory size and runs the cards one after another
  let t = 0
  for (const p of cards) t += ((p.memoryGB / d.fastGB) * onCards * gb) / (p.bandwidthGBs! * eff(p))
  t += ((1 - onCards) * gb) / (ram * EFF.cpu)
  t += FLOOR.single + moe + FLOOR.perExtraGpu * (cards.length - 1) + (onCards < 1 ? FLOOR.spill : 0)
  return 1 / t
}

/** "85", "12", "4.5", "0.6" */
export function formatTps(tps: number): string {
  if (tps >= 10) return String(Math.round(tps))
  if (tps >= 1) return tps.toFixed(1).replace(/\.0$/, '')
  return tps.toFixed(1)
}

/** People read about 5 tokens a second */
export function speedWord(tps: number): string {
  if (tps < 2) return 'Crawls, about a word every second'
  if (tps < 6) return 'A bit slower than you read'
  if (tps < 15) return 'About as fast as you read'
  if (tps < 40) return 'Faster than you can read'
  return 'Basically instant'
}
