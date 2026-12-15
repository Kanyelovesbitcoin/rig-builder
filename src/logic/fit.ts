import type { ModelEntry, ModelUse, ModelVariant } from '../types'
import { MODELS } from './catalog'
import type { Derived } from './rig'
import { tokensPerSec } from './speed'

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
  /** tokens a second for one chat, text models only (null when it won't run or can't be estimated) */
  tps: number | null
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
    // prefer the standard middle version over the giant uncompressed one unless there is lots of room.
    // Text models stop at 8-bit: it reads the same as 16-bit and types about twice as fast
    const full = (v: ModelVariant) => splits && /^(fp|bf|f)(16|32)$/i.test(v.quant)
    const roomy = great.filter((v) => (needGB(model, v) <= fastCap * 0.6 || cpuOnly) && !(full(v) && great.some((w) => !full(w))))
    const pick = (roomy.length ? roomy : [great[0]]).at(-1)!
    const n = needGB(model, pick)
    return {
      model,
      verdict: 'great',
      variant: pick,
      needGB: n,
      shortGB: 0,
      copies: Math.max(1, Math.floor(d.totalGB / n)),
      tps: tokensPerSec(model, pick, d, n),
    }
  }
  if (fitsSlow(smallest)) {
    const n = needGB(model, smallest)
    return { model, verdict: 'slow', variant: smallest, needGB: n, shortGB: 0, copies: 1, tps: tokensPerSec(model, smallest, d, n) }
  }
  const n = needGB(model, smallest)
  const have = d.unified ? d.totalGB * 0.92 : cpuOnly ? d.slowGB * 0.75 : fastCap + d.slowGB * (splits ? 0.75 : 0.5)
  return { model, verdict: 'no', variant: smallest, needGB: n, shortGB: Math.max(1, Math.ceil(n - have)), copies: 0, tps: null }
}

const ORDER: Record<Verdict, number> = { great: 0, slow: 1, no: 2 }

export function fitAll(d: Derived): Fit[] {
  return MODELS.map((m) => fitModel(m, d)).sort((a, b) => {
    if (a.verdict !== b.verdict) return ORDER[a.verdict] - ORDER[b.verdict]
    // locked models: closest to unlocking first
    if (a.verdict === 'no') return a.shortGB - b.shortGB
    // runnable: the most talked about, most capable models first. Quality is only comparable
    // within one job, so it nudges the order rather than mixing voice and chat models up
    const score = (f: Fit) => f.model.popularity * 2 + Math.log2(1 + f.variant.sizeGB) + quality(f.model) * 0.3
    return score(b) - score(a)
  })
}

/** 1 to 10, falling back on popularity for models not scored yet */
export function quality(m: ModelEntry): number {
  return m.quality ?? m.popularity * 1.6
}

// ---------- My picks: the best model this rig runs for each job ----------

export interface Pick {
  use: ModelUse
  label: string
  fit: Fit
}

const PICK_USES: { use: ModelUse; label: string }[] = [
  { use: 'chat', label: 'Chat' },
  { use: 'code', label: 'Code' },
  { use: 'reasoning', label: 'Thinking' },
  { use: 'image', label: 'Images' },
  { use: 'video', label: 'Video' },
  { use: 'voice', label: 'Voice' },
]

/** Quality first, but a model that types slower than you read loses to a slightly worse fast one */
function pickScore(f: Fit): number {
  let s = quality(f.model) + f.model.popularity * 0.2
  if (f.tps !== null) s += f.tps >= 15 ? 1 : f.tps >= 8 ? 0 : f.tps >= 4 ? -2.5 : -6
  else if (f.verdict === 'slow') s -= 10 // an image or video model spilling into RAM takes ages, so one that runs smoothly always wins
  return s
}

export function bestPicks(fits: Fit[]): Pick[] {
  const runnable = fits.filter((f) => f.verdict !== 'no')
  const used = new Set<string>()
  const out: Pick[] = []
  for (const { use, label } of PICK_USES) {
    // the model's main job first, then anything that also does it
    let pool = runnable.filter((f) => f.model.use[0] === use && !used.has(f.model.id))
    if (!pool.length && use !== 'reasoning') pool = runnable.filter((f) => f.model.use.includes(use) && !used.has(f.model.id))
    if (!pool.length) continue
    const best = pool.reduce((a, b) => (pickScore(b) > pickScore(a) ? b : a))
    used.add(best.model.id)
    out.push({ use, label, fit: best })
  }
  return out
}

export function countGreat(d: Derived): number {
  return MODELS.reduce((n, m) => n + (fitModel(m, d).verdict === 'great' ? 1 : 0), 0)
}

export function countRunnable(d: Derived): number {
  return MODELS.reduce((n, m) => n + (fitModel(m, d).verdict !== 'no' ? 1 : 0), 0)
}
