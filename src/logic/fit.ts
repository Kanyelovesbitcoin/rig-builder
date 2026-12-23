import type { BasaltPack, BenchmarkPoint, ModelEntry, ModelUse, ModelVariant } from '../types'
import { MODELS } from './catalog'
import type { Derived } from './rig'
import { measuredFor } from './measured'
import { isText, planBasalt, planText, type Plan } from './speed'

/**
 * great: all on the graphics card (or shared memory) and quick
 * ram: too big for the card, but the parts it reads less sit in system RAM and it still types 10+ tokens a second
 * slow: it runs, just slowly
 * no: it doesn't fit
 */
export type Verdict = 'great' | 'ram' | 'slow' | 'no'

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
  /** the same in a long chat (about 32K tokens of history) */
  longTps: number | null
  /** text models: where it sits and what it reads per token */
  plan: Plan | null
  /** set when Basalt runs it */
  pack?: BasaltPack
  /** a real run of this model on these cards, when someone has measured one */
  measured?: BenchmarkPoint
}

/** File size plus working room (context window, text encoders, and so on) */
export function needGB(model: ModelEntry, v: ModelVariant): number {
  const main = model.use[0]
  const room = main === 'voice' ? 0.5 : main === 'image' || main === 'video' ? 4 : 1.5
  return v.sizeGB * 1.1 + room
}

/** Below this a model types slower than people like to read along */
export const FAST_TPS = 10

/** Bits per weight, so offloaded models can stop at a 4-bit version */
function bits(m: ModelEntry, v: ModelVariant): number {
  return m.totalB ? ((v.sizeGB - (v.tableGB ?? 0)) * 8) / m.totalB : 4
}

const full = (v: ModelVariant) => /^(fp|bf|f)(16|32)$/i.test(v.quant)

function verdictOf(p: Plan): Verdict {
  if (p.mode === 'card' || p.mode === 'server') return 'great'
  const fast = p.tps !== null && p.tps >= FAST_TPS
  // shared memory that's nearly full still runs at full speed, the row says to close other apps
  if (p.mode === 'unified') return p.tight && !fast ? 'slow' : 'great'
  if (p.mode === 'cpu') return fast ? 'great' : 'slow'
  return fast ? 'ram' : 'slow'
}

/** Under about 3.6 bits a model starts to lose noticeable quality */
const LOW_BITS = 3.6
/** Stop at a normal 4-bit version (Q4_K_M is about 4.8 bits, UD-Q4_K_XL about 5) */
const Q4_BITS = 5.2
/** Fast enough that nobody would trade quality for more speed */
const PLENTY_TPS = 30

const RANK: Record<Verdict, number> = { great: 0, ram: 1, slow: 2, no: 3 }

/** Swap my estimate for a real measured run when there is one */
function withMeasured(f: Fit, d: Derived): Fit {
  if (!f.plan || f.tps === null) return f
  const run = measuredFor(f.model, f.variant, d, f.plan)
  if (!run) return f
  const tps = run.tokensPerSec
  const longTps = f.longTps !== null ? (f.longTps / f.tps) * tps : null
  const plan = { ...f.plan, tps, longTps }
  return { ...f, tps, longTps, measured: run, verdict: verdictOf(plan) }
}

function textFit(model: ModelEntry, d: Derived): Fit {
  const variants = [...model.variants].sort((a, b) => a.sizeGB - b.sizeGB)
  const runs = variants.map((v) => ({ v, p: planText(model, v, d) })).filter((x) => x.p.fits)
  const fastCap = d.fastGB

  let pick: { v: ModelVariant; p: Plan; verdict: Verdict } | null = null
  if (runs.length) {
    const rated = runs.map((x) => ({ ...x, verdict: verdictOf(x.p) }))
    const best = Math.min(...rated.map((x) => RANK[x.verdict]))
    const top = rated.filter((x) => RANK[x.verdict] === best)
    const q4 = (xs: typeof rated) => xs.filter((x) => bits(model, x.v) <= Q4_BITS)
    if (top[0].verdict === 'great' && top[0].p.mode !== 'cpu') {
      // lots of room: the biggest version up to 8-bit (it reads the same as 16-bit and types about twice as fast).
      // Otherwise the normal 4-bit version, and only the squeezed 3-bit one when nothing else fits
      const roomy = top.filter((x) => x.p.needGB <= fastCap * 0.6 && !(full(x.v) && top.some((y) => !full(y.v))))
      pick = roomy.length ? roomy.at(-1)! : (q4(top).at(-1) ?? top[0])
      // a 3-bit squeeze on the card loses to the 4-bit version from RAM when that still flies
      if (bits(model, pick.v) < LOW_BITS) {
        const fromRam = q4(rated.filter((x) => x.verdict === 'ram' && bits(model, x.v) >= LOW_BITS && (x.p.tps ?? 0) >= PLENTY_TPS)).at(-1)
        if (fromRam) pick = fromRam
      }
    } else if (top[0].verdict === 'slow') {
      pick = top[0]
    } else {
      // from RAM every extra bit costs speed, so stop at a normal 4-bit version
      pick = q4(top).at(-1) ?? top[0]
    }
  }

  // Basalt packs, when it's switched on: the first pack in the list that fits is the one its docs suggest for that card
  if (d.basalt && model.basalt?.length) {
    for (const pack of model.basalt) {
      const p = planBasalt(model, pack, d)
      if (!p.fits) continue
      const verdict = verdictOf(p)
      if (!pick || RANK[verdict] < RANK[pick.verdict] || (RANK[verdict] === RANK[pick.verdict] && (p.tps ?? 0) > (pick.p.tps ?? 0))) {
        const v: ModelVariant = { quant: pack.name, sizeGB: pack.sizeGB }
        return withMeasured({ model, verdict, variant: v, needGB: p.needGB, shortGB: 0, copies: 1, tps: p.tps, longTps: p.longTps, plan: p, pack }, d)
      }
      break
    }
  }

  if (pick) {
    const { v, p, verdict } = pick
    return withMeasured({
      model,
      verdict,
      variant: v,
      needGB: p.needGB,
      shortGB: 0,
      copies: verdict === 'great' ? Math.max(1, Math.floor(d.totalGB / p.needGB)) : 1,
      tps: p.tps,
      longTps: p.longTps,
      plan: p,
    }, d)
  }

  const smallest = variants[0]
  const p = planText(model, smallest, d)
  const have = d.unified ? d.totalGB * 0.92 : d.fastGB === 0 ? d.slowGB * 0.8 : d.fastGB + d.slowGB * 0.8
  return {
    model,
    verdict: 'no',
    variant: smallest,
    needGB: p.needGB,
    shortGB: Math.max(1, Math.ceil(p.needGB - have)),
    copies: 0,
    tps: null,
    longTps: null,
    plan: null,
  }
}

/** Image, video and voice models: they need one device, and spilling into RAM is painful */
function mediaFit(model: ModelEntry, d: Derived): Fit {
  const variants = [...model.variants].sort((a, b) => a.sizeGB - b.sizeGB)
  const smallest = variants[0]
  const fastCap = d.singleGB
  const cpuOnly = d.fastGB === 0
  const base = { model, tps: null, longTps: null, plan: null }

  const fitsSlow = (v: ModelVariant) => {
    const n = needGB(model, v)
    if (d.unified) return n <= d.totalGB * 0.92
    if (cpuOnly) return n <= d.slowGB * 0.75
    return n <= fastCap + d.slowGB * 0.5
  }

  const great = cpuOnly ? [] : variants.filter((v) => needGB(model, v) <= fastCap)
  if (great.length) {
    const roomy = great.filter((v) => needGB(model, v) <= fastCap * 0.6)
    const pick = (roomy.length ? roomy : [great[0]]).at(-1)!
    const n = needGB(model, pick)
    return { ...base, verdict: 'great', variant: pick, needGB: n, shortGB: 0, copies: Math.max(1, Math.floor(d.totalGB / n)) }
  }
  const n = needGB(model, smallest)
  if (fitsSlow(smallest)) return { ...base, verdict: 'slow', variant: smallest, needGB: n, shortGB: 0, copies: 1 }
  const have = d.unified ? d.totalGB * 0.92 : cpuOnly ? d.slowGB * 0.75 : fastCap + d.slowGB * 0.5
  return { ...base, verdict: 'no', variant: smallest, needGB: n, shortGB: Math.max(1, Math.ceil(n - have)), copies: 0 }
}

export function fitModel(model: ModelEntry, d: Derived): Fit {
  return isText(model) ? textFit(model, d) : mediaFit(model, d)
}

/** Sizes people can really buy: memory sticks for PCs, built-in memory for Macs and small boxes */
const RAM_KITS = [16, 32, 48, 64, 96, 128, 192, 256]
const SHARED_SIZES = [16, 24, 32, 48, 64, 96, 128, 192, 256, 512]

export interface Fix {
  /** how much memory the computer would need in total, GB */
  gb: number
  /** the same model on that computer */
  fit: Fit
}

/** A model that doesn't fit: the smallest amount of memory that would make it run on this kind of computer */
export function fixFor(model: ModelEntry, d: Derived): Fix | null {
  if (d.level === 'server' || d.level === 'rack' || d.level === 'datacenter') return null
  const most = d.form === 'laptop' ? 96 : Infinity
  for (const gb of d.unified ? SHARED_SIZES : RAM_KITS) {
    if (gb <= (d.unified ? d.totalGB : d.slowGB) || gb > most) continue
    const fast = d.unified ? (d.fastGB / d.totalGB) * gb : d.fastGB
    const next: Derived = d.unified
      ? { ...d, totalGB: gb, fastGB: fast, singleGB: fast }
      : { ...d, slowGB: gb, totalGB: d.fastGB + gb }
    const fit = fitModel(model, next)
    if (fit.verdict !== 'no') return { gb, fit }
  }
  return null
}

/** Months since a "YYYY-MM" release, 0 for this month */
export function monthsAgo(released: string | undefined, now = new Date()): number {
  const m = released?.match(/^(\d{4})-(\d{2})/)
  if (!m) return 99
  return now.getFullYear() * 12 + now.getMonth() - (Number(m[1]) * 12 + Number(m[2]) - 1)
}

/** Released in the last couple of months */
export function isNew(m: ModelEntry): boolean {
  return monthsAgo(m.released) <= 2
}

/** Runs well: great on the card or great with RAM */
export const runsWell = (f: Fit) => f.verdict === 'great' || f.verdict === 'ram'

export function fitAll(d: Derived): Fit[] {
  // great and great-with-RAM share a group, so a big model that offloads well isn't buried under tiny ones
  const group = (f: Fit) => (runsWell(f) ? 0 : f.verdict === 'slow' ? 1 : 2)
  return MODELS.map((m) => fitModel(m, d)).sort((a, b) => {
    // the ones I trained come first on every rig, in catalog order, even when they don't fit
    if (a.model.mine || b.model.mine) return Number(!!b.model.mine) - Number(!!a.model.mine)
    if (group(a) !== group(b)) return group(a) - group(b)
    // locked models: closest to unlocking first
    if (a.verdict === 'no') return a.shortGB - b.shortGB
    // runnable: the newest, most talked about, most capable models first. Quality is only comparable
    // within one job, so it nudges the order rather than mixing voice and chat models up
    const fresh = (f: Fit) => Math.max(0, 3 - monthsAgo(f.model.released) / 2)
    const score = (f: Fit) => f.model.popularity * 2 + Math.log2(1 + f.variant.sizeGB) + quality(f.model) * 0.3 + fresh(f)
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

const PICK_USES: { use: ModelUse; label: string; job?: 'stt' | 'tts' }[] = [
  { use: 'chat', label: 'Chat' },
  { use: 'code', label: 'Code' },
  { use: 'reasoning', label: 'Thinking' },
  { use: 'image', label: 'Images' },
  { use: 'video', label: 'Video' },
  { use: 'voice', label: 'Speech to text', job: 'stt' },
  { use: 'voice', label: 'Read aloud', job: 'tts' },
]

/** Speech to text or read aloud, guessed from the name for entries not tagged yet */
export function voiceJob(m: ModelEntry): 'stt' | 'tts' {
  return m.voiceJob ?? (/whisper|transcri|parakeet|canary|moonshine|asr|voxtral/i.test(`${m.id} ${m.name}`) ? 'stt' : 'tts')
}

/** Quality first, then speed (one that types slower than you read loses to a slightly worse fast one), then how new it is */
function pickScore(f: Fit): number {
  let s = quality(f.model) + f.model.popularity * 0.2
  if (f.tps !== null) s += f.tps >= 15 ? 1 : f.tps >= 8 ? 0 : f.tps >= 4 ? -2.5 : -6
  else if (f.verdict === 'slow') s -= 10 // an image or video model spilling into RAM takes ages, so one that runs smoothly always wins
  if (isNew(f.model)) s += 0.5
  return s
}

export function bestPicks(fits: Fit[]): Pick[] {
  // my own models have no public score, so they get their own group instead of a made up win here
  const runnable = fits.filter((f) => f.verdict !== 'no' && !f.model.mine)
  const used = new Set<string>()
  const out: Pick[] = []
  for (const { use, label, job } of PICK_USES) {
    const ok = (f: Fit) => !used.has(f.model.id) && (!job || voiceJob(f.model) === job)
    // the model's main job first, then anything that also does it
    let pool = runnable.filter((f) => f.model.use[0] === use && ok(f))
    if (!pool.length && use !== 'reasoning' && !job) pool = runnable.filter((f) => f.model.use.includes(use) && ok(f))
    if (!pool.length) continue
    const best = pool.reduce((a, b) => (pickScore(b) > pickScore(a) ? b : a))
    used.add(best.model.id)
    out.push({ use, label, fit: best })
  }
  return out
}

/** Models that run well: great on the card, or great with RAM */
export function countGreat(d: Derived): number {
  return MODELS.reduce((n, m) => n + (runsWell(fitModel(m, d)) ? 1 : 0), 0)
}

export function countRunnable(d: Derived): number {
  return MODELS.reduce((n, m) => n + (fitModel(m, d).verdict !== 'no' ? 1 : 0), 0)
}
