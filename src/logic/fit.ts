import type { ModelEntry, ModelUse, ModelVariant } from '../types'
import { MODELS } from './catalog'
import type { Derived } from './rig'

export type Verdict = 'great' | 'slow' | 'no'

export interface Fit {
  model: ModelEntry
  verdict: Verdict
  /** the version I would download on this rig (or the smallest one when it won't fit) */
  variant: ModelVariant
  /** memory that version needs to run, GB */
  needGB: number
  /** how far off the smallest version is, GB (0 when it runs) */
  shortGB: number
  /** how many copies the whole setup could run at once (big iron flex) */
  copies: number
}

const SPLITTABLE: ModelUse[] = ['chat', 'code', 'vision', 'reasoning']

/** File size plus working room (context window, text encoders, and so on) */
export function needGB(model: ModelEntry, v: ModelVariant): number {
  const main = model.use[0]
  const room = main === 'voice' ? 0.5 : main === 'image' || main === 'video' ? 4 : 1.5
  return v.sizeGB * 1.1 + room
}

export function fitModel(model: ModelEntry, d: Derived): Fit {
  const variants = [...model.variants].sort((a, b) => a.sizeGB - b.sizeGB)
  const smallest = variants[0]
  const splits = SPLITTABLE.includes(model.use[0])
  // chat style models spread over every card, image and video models need one device
  const fastCap = splits ? d.fastGB : d.singleGB
  const cpuOnly = d.fastGB === 0

  const fitsFast = (v: ModelVariant) => {
    const n = needGB(model, v)
    if (cpuOnly) return splits && n <= Math.min(d.slowGB * 0.5, 5) // small models are fine without a GPU
    return n <= fastCap
  }
  const fitsSlow = (v: ModelVariant) => {
    const n = needGB(model, v)
    if (d.unified) return n <= d.totalGB * 0.92
    if (cpuOnly) return n <= d.slowGB * 0.75
    return n <= fastCap + d.slowGB * (splits ? 0.75 : 0.5)
  }

  const great = variants.filter(fitsFast)
  if (great.length) {
    // prefer the standard middle version over the giant uncompressed one unless there is lots of room
    const roomy = great.filter((v) => needGB(model, v) <= fastCap * 0.6 || cpuOnly)
    const pick = (roomy.length ? roomy : [great[0]]).at(-1)!
    const n = needGB(model, pick)
    return { model, verdict: 'great', variant: pick, needGB: n, shortGB: 0, copies: Math.max(1, Math.floor(d.totalGB / n)) }
  }
  if (fitsSlow(smallest)) {
    return { model, verdict: 'slow', variant: smallest, needGB: needGB(model, smallest), shortGB: 0, copies: 1 }
  }
  const n = needGB(model, smallest)
  const have = d.unified ? d.totalGB * 0.92 : cpuOnly ? d.slowGB * 0.75 : fastCap + d.slowGB * (splits ? 0.75 : 0.5)
  return { model, verdict: 'no', variant: smallest, needGB: n, shortGB: Math.max(1, Math.ceil(n - have)), copies: 0 }
}

const ORDER: Record<Verdict, number> = { great: 0, slow: 1, no: 2 }

export function fitAll(d: Derived): Fit[] {
  return MODELS.map((m) => fitModel(m, d)).sort((a, b) => {
    if (a.verdict !== b.verdict) return ORDER[a.verdict] - ORDER[b.verdict]
    // locked models: closest to unlocking first
    if (a.verdict === 'no') return a.shortGB - b.shortGB
    // runnable: the most capable (biggest) popular models first
    const score = (f: Fit) => f.model.popularity * 2 + Math.log2(1 + f.variant.sizeGB)
    return score(b) - score(a)
  })
}

export function countGreat(d: Derived): number {
  return MODELS.reduce((n, m) => n + (fitModel(m, d).verdict === 'great' ? 1 : 0), 0)
}

export function countRunnable(d: Derived): number {
  return MODELS.reduce((n, m) => n + (fitModel(m, d).verdict !== 'no' ? 1 : 0), 0)
}
