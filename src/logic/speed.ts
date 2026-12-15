import type { BasaltPack, HardwarePart, ModelEntry, ModelUse, ModelVariant } from '../types'
import { GPUS_PER_SERVER, type Derived } from './rig'

/**
 * Where a model sits on a rig and how fast it types, in tokens a second, for one person chatting.
 *
 * Writing each token means reading every active weight from memory once, so speed is
 * roughly GB read per token / memory bandwidth, times the share of that bandwidth real
 * software gets, plus a few fixed costs. Calibrated against measured llama.cpp, LM Studio
 * and Basalt runs in src/data/benchmarks.json (see research/speed-sources.md).
 *
 * Mixture-of-experts (MoE) models are the big change from older versions of this file:
 * when they don't fit on the card, llama.cpp keeps attention and the shared weights on the
 * card and moves only the routed experts to system RAM. Each token touches a small slice
 * of those experts, so they stay quick even when most of the file sits in RAM.
 */

export const TEXT_USES: ModelUse[] = ['chat', 'code', 'vision', 'reasoning']

/** Measured (not peak) dual channel system RAM bandwidth, GB/s */
export const RAM_GBS = { ddr4: 34, ddr5: 70, laptop: 60 }

/** Share of peak bandwidth people actually get while generating one answer */
export const EFF = {
  nvidia: 0.75,
  amd: 0.7,
  intel: 0.55,
  apple: 0.65,
  /** Ultra chips are two chips glued together and get less of their headline number */
  appleUltra: 0.5,
  /** M5 and newer: llama.cpp runs on an M5 Max read about 80% of peak (llamaperf reports, Dec 2026) */
  appleNew: 0.8,
  other: 0.6,
  /** the processor running the whole model, or whole layers, out of system RAM */
  cpu: 0.65,
  /** the processor working through the experts left in RAM next to a graphics card (llama.cpp --n-cpu-moe) */
  offload: 0.85,
  /** one data center card running llama.cpp */
  server: 0.5,
  /** one model split across several data center cards */
  cluster: 0.45,
}

/**
 * Fixed costs per token in seconds. Mixture-of-experts models read little per token but
 * pay for routing and attention every time, which a fixed cost fits better than a lower
 * efficiency does. `spill` is the hand-off between the card and the processor
 */
export const FLOOR = { single: 0.0005, moe: 0.002, perExtraGpu: 0.0006, spill: 0.003, offload: 0.001, cluster: 0.008, clusterMoe: 0.006 }

/**
 * Basalt (RTX 50 only): it caches the experts a chat keeps using on the card. A few experts do
 * most of the work, so holding a share f of them serves about f^hit of the reads. Drafting
 * (MTP) is on by default and writes several tokens per pass (`draft`)
 */
export const BASALT = { hit: 0.5, floor: 0.0017, draft: 1.4 }

/** Graphics memory and RAM kits are sold in binary gigabytes, pack sizes are decimal */
const GIB = 1.074

/** Share of the speed left in a long chat (about 32K tokens of history), from measured drops */
export const LONG = { card: 0.7, offload: 0.85, basalt: 0.9 }

/** Working room on the card for the chat history and buffers, GB */
const ROOM = 1.5
/** Files grow a little once loaded */
const OVER = 1.1
/** Share of system RAM a model can use, the rest is for the system and apps */
export const RAM_USABLE = 0.8

export type Engine = 'llama.cpp' | 'basalt'

/** How a model sits on a rig */
export interface Plan {
  engine: Engine
  pack?: BasaltPack
  /**
   * card: all on the graphics card (a lookup table may sit in RAM)
   * experts: MoE experts partly in system RAM
   * layers: some layers of a dense model in system RAM
   * cpu: no graphics card, all in RAM
   * unified: one shared pool (Macs, mini PCs)
   * server: spread over a data center server
   */
  mode: 'card' | 'experts' | 'layers' | 'cpu' | 'unified' | 'server'
  /** it fits in this rig's memory at all */
  fits: boolean
  /** unified memory only: it fits, but squeezes the system */
  tight: boolean
  /** memory used on the card (or unified pool) and in system RAM, GB */
  cardGB: number
  ramGB: number
  /** total memory it needs, GB */
  needGB: number
  /** GB read from each per token */
  readCardGB: number
  readRamGB: number
  /** peak bandwidth of the card part (slowest card when split) and of system RAM, GB/s */
  cardGBs: number
  ramGBs: number
  /** tokens a second for one chat, null when it can't be estimated */
  tps: number | null
  /** the same in a long chat */
  longTps: number | null
}

function eff(p: HardwarePart): number {
  if (p.kind === 'server-gpu') return EFF.server
  if (p.vendor === 'apple' && /ultra/i.test(p.name)) return EFF.appleUltra
  if (p.vendor === 'apple' && /\bM([5-9]|\d\d)\b/.test(p.name)) return EFF.appleNew
  return EFF[p.vendor]
}

export function isText(m: ModelEntry): boolean {
  return TEXT_USES.includes(m.use[0])
}

export function isMoe(m: ModelEntry): boolean {
  return !!(m.totalB && m.activeB && m.activeB < m.totalB * 0.5)
}

/**
 * One file split by how it is used: `shared` is read for every token and stays on the card,
 * `experts` is the routed pool, `activeExperts` the slice of it one token reads
 */
export function split(m: ModelEntry, coreGB: number) {
  const t = m.totalB
  const a = m.activeB
  if (!t || !a || !isMoe(m)) return { shared: coreGB, experts: 0, activeExperts: 0, perToken: t && a && a < t ? coreGB * (a / t) : coreGB }
  const s = Math.min(m.sharedB ?? a * 0.4, a)
  const shared = (coreGB * s) / t
  const experts = coreGB - shared
  const activeExperts = (experts * (a - s)) / (t - s)
  return { shared, experts, activeExperts, perToken: shared + activeExperts }
}

/** GB read from memory for each token: the whole file for dense models, the active slice for MoE */
export function gbPerToken(m: ModelEntry, v: ModelVariant): number {
  return split(m, v.sizeGB - (v.tableGB ?? 0)).perToken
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

export function ramGBs(d: Derived): number {
  return RAM_GBS[d.ramType]
}

/** Time to read `gb` from the cards: llama.cpp splits layers by memory size and runs the cards one after another */
function cardTime(d: Derived, gb: number): number {
  let t = 0
  for (const p of d.parts) t += ((p.memoryGB / d.fastGB) * gb) / (p.bandwidthGBs! * eff(p))
  return t
}

function slowestCard(d: Derived): number {
  return d.parts.reduce((m, p) => Math.min(m, p.bandwidthGBs ?? Infinity), Infinity)
}

const empty = (engine: Engine): Omit<Plan, 'mode' | 'fits' | 'needGB'> => ({
  engine,
  tight: false,
  cardGB: 0,
  ramGB: 0,
  readCardGB: 0,
  readRamGB: 0,
  cardGBs: 0,
  ramGBs: 0,
  tps: null,
  longTps: null,
})

/** Where a text model version sits on this rig with llama.cpp / LM Studio, and how fast it types */
export function planText(m: ModelEntry, v: ModelVariant, d: Derived): Plan {
  const table = v.tableGB ?? 0
  const core = v.sizeGB - table
  const sp = split(m, core)
  const moe = isMoe(m) ? FLOOR.moe : 0
  const needGB = v.sizeGB * OVER + ROOM

  // Server, rack, data center: one copy of the model spread over the GPUs of one server
  if (d.level === 'server' || d.level === 'rack' || d.level === 'datacenter') {
    const g = d.parts[0]
    const plan: Plan = { ...empty('llama.cpp'), mode: 'server', fits: needGB <= d.fastGB, needGB, cardGB: needGB, readCardGB: sp.perToken }
    if (!g?.bandwidthGBs || !plan.fits) return plan
    // only as many GPUs as the model needs, since splitting further mostly adds chatter
    const gpus = Math.min(GPUS_PER_SERVER, Math.max(1, Math.ceil(needGB / (g.memoryGB * 0.9))))
    const e = gpus === 1 ? eff(g) : EFF.cluster
    // experts spread over many cards also pass every token between them (no measured runs for this yet)
    const fixed = gpus === 1 ? FLOOR.single + moe : FLOOR.cluster + (moe ? FLOOR.clusterMoe : 0)
    plan.cardGBs = g.bandwidthGBs
    plan.tps = 1 / (sp.perToken / (g.bandwidthGBs * gpus * e) + fixed)
    plan.longTps = plan.tps * LONG.card
    return plan
  }

  // Macs and unified mini PCs: one shared pool
  if (d.unified) {
    const p = d.parts[0]
    const plan: Plan = {
      ...empty('llama.cpp'),
      mode: 'unified',
      fits: needGB <= d.totalGB * 0.92,
      tight: needGB > d.fastGB,
      needGB,
      cardGB: needGB,
      readCardGB: sp.perToken,
    }
    if (!p?.bandwidthGBs || !plan.fits) return plan
    plan.cardGBs = unifiedGBs(p, d.totalGB)
    plan.tps = 1 / (sp.perToken / (plan.cardGBs * eff(p)) + FLOOR.single + moe)
    plan.longTps = plan.tps * LONG.card
    return plan
  }

  const ram = ramGBs(d)
  const usableRam = d.slowGB * RAM_USABLE

  // No graphics card: everything runs on the processor from RAM
  if (d.fastGB === 0 || d.parts.length === 0) {
    const plan: Plan = {
      ...empty('llama.cpp'),
      mode: 'cpu',
      fits: needGB <= usableRam,
      needGB,
      ramGB: needGB,
      readRamGB: sp.perToken,
      ramGBs: ram,
    }
    if (!plan.fits) return plan
    plan.tps = 1 / (sp.perToken / (ram * EFF.cpu) + FLOOR.spill + moe)
    plan.longTps = plan.tps * LONG.offload
    return plan
  }

  const C = d.fastGB
  const plan: Plan = { ...empty('llama.cpp'), mode: 'card', fits: true, needGB, cardGBs: slowestCard(d), ramGBs: ram }
  if (core * OVER + ROOM + table * OVER <= C) {
    plan.cardGB = needGB
  } else if (core * OVER + ROOM <= C) {
    // the lookup table waits in RAM, the model itself is on the card
    plan.cardGB = core * OVER + ROOM
    plan.ramGB = table * OVER
  } else if (sp.experts > 0 && sp.shared * OVER + ROOM < C) {
    // attention and shared weights on the card, as many experts as fit next to them, the rest in RAM
    const free = C - sp.shared * OVER - ROOM
    const onCard = Math.min(1, free / (sp.experts * OVER))
    plan.mode = 'experts'
    plan.cardGB = C
    plan.ramGB = sp.experts * OVER * (1 - onCard) + table * OVER
    plan.readCardGB = sp.shared + sp.activeExperts * onCard
    plan.readRamGB = sp.activeExperts * (1 - onCard)
  } else {
    // dense model: whole layers move to RAM
    const onCard = Math.max(0, Math.min(1, (C - ROOM) / (core * OVER)))
    plan.mode = 'layers'
    plan.cardGB = C
    plan.ramGB = core * OVER * (1 - onCard) + table * OVER
    plan.readCardGB = sp.perToken * onCard
    plan.readRamGB = sp.perToken * (1 - onCard)
  }
  if (plan.mode === 'card') plan.readCardGB = sp.perToken
  // a lookup table is read a few rows per token and the system only keeps the rows in use, so it
  // doesn't need all of its size free in RAM. Half is a safe middle (llama.cpp maps the file, it doesn't copy it)
  plan.fits = plan.ramGB - table * OVER * 0.5 <= usableRam
  if (!plan.fits) return plan
  if (d.parts.some((p) => !p.bandwidthGBs)) return plan

  const spill = plan.readRamGB > 0
  const experts = plan.mode === 'experts'
  const t =
    cardTime(d, plan.readCardGB) +
    plan.readRamGB / (ram * (experts ? EFF.offload : EFF.cpu)) +
    FLOOR.single +
    moe +
    FLOOR.perExtraGpu * (d.parts.length - 1) +
    (spill ? (experts ? FLOOR.offload : FLOOR.spill) : 0)
  plan.tps = 1 / t
  plan.longTps = plan.tps * (spill ? LONG.offload : LONG.card)
  return plan
}

/**
 * Where a Basalt pack sits on this rig and how fast it types. Basalt runs on the
 * RTX 50 card (other cards can join as helpers) and keeps the experts that don't fit in RAM
 */
export function planBasalt(m: ModelEntry, pack: BasaltPack, d: Derived): Plan {
  const tableShare = (() => {
    const v = m.variants.find((x) => x.tableGB)
    return v ? v.tableGB! / v.sizeGB : 0
  })()
  const loaded = pack.loadedGB
  const core = loaded * (1 - tableShare)
  const sp = split(m, core)
  const plan: Plan = { ...empty('basalt'), pack, mode: 'card', fits: false, needGB: loaded + ROOM }
  if (!d.basalt) return plan

  if (d.unified) {
    // DGX Spark: one shared pool
    const p = d.parts[0]
    plan.mode = 'unified'
    plan.fits = loaded + ROOM <= d.totalGB * 0.9
    plan.cardGB = loaded + ROOM
    plan.readCardGB = sp.perToken
    if (!plan.fits || !p?.bandwidthGBs) return plan
    plan.cardGBs = p.bandwidthGBs
    plan.tps = BASALT.draft / (sp.perToken / (p.bandwidthGBs * eff(p)) + BASALT.floor)
    plan.longTps = plan.tps * LONG.basalt
    return plan
  }

  const C = d.fastGB
  const ram = ramGBs(d)
  plan.cardGBs = slowestCard(d)
  plan.ramGBs = ram
  // the pack pages tell you the card and RAM they need, so trust those over my own rule of thumb
  plan.fits = pack.minVramGB <= d.singleGB * GIB + 0.5 && pack.minRamGB <= d.slowGB * GIB + 1
  if (loaded + ROOM <= C) {
    plan.cardGB = loaded + ROOM
    plan.readCardGB = sp.perToken
  } else {
    const free = Math.max(0, C - sp.shared - ROOM)
    const onCard = sp.experts > 0 ? Math.min(1, free / sp.experts) : Math.min(1, free / core)
    plan.mode = sp.experts > 0 ? 'experts' : 'layers'
    plan.cardGB = C
    plan.ramGB = loaded + ROOM - C
    // the experts a chat keeps using get cached on the card, so most expert reads stay there
    plan.readRamGB = sp.experts > 0 ? sp.activeExperts * (1 - onCard ** BASALT.hit) : sp.perToken * (1 - onCard)
    plan.readCardGB = sp.perToken - plan.readRamGB
  }
  if (!plan.fits || d.parts.some((p) => !p.bandwidthGBs)) return plan
  const t =
    cardTime(d, plan.readCardGB) + plan.readRamGB / (ram * EFF.offload) + BASALT.floor + FLOOR.perExtraGpu * (d.parts.length - 1)
  plan.tps = BASALT.draft / t
  plan.longTps = plan.tps * LONG.basalt
  return plan
}

/** Old entry point kept for callers that only want the number */
export function tokensPerSec(m: ModelEntry, v: ModelVariant, d: Derived): number | null {
  if (!isText(m)) return null
  return planText(m, v, d).tps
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
