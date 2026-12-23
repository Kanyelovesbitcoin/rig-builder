import type { HardwarePart } from '../types'
import { fitsInDesktop, HARDWARE } from './catalog'

export type Suggestion =
  | { type: 'part'; part: HardwarePart; memoryGB?: number; count: number; score: number }
  | { type: 'ram'; gb: number; score: number }
  /** "16GB laptop" or just "laptop": a computer with no graphics card of its own */
  | { type: 'plain'; form: 'laptop' | 'desktop'; gb: number; score: number }

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9.+ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const squash = (s: string) => s.replace(/ /g, '')

const NUMBER_WORDS: Record<string, number> = { dual: 2, two: 2, double: 2, triple: 3, three: 3, quad: 4, four: 4 }
/** Words people use for a computer without naming any part */
const LAPTOP_WORDS = /\b(laptop|notebook|chromebook|thinkpad|ideapad|vivobook|zenbook|inspiron|surface|pavilion|aspire)\b/
const DESKTOP_WORDS = /\b(desktop|pc|computer|tower)\b/
const NOISE = new Set(['nvidia', 'geforce', 'amd', 'radeon', 'intel', 'apple', 'gpu', 'graphics', 'card', 'a', 'an', 'my', 'i', 'have', 'with', 'and', 'the'])

interface Indexed {
  part: HardwarePart
  keys: string[] // normalized aliases + name
  squashed: string[]
  blob: string
}

const INDEX: Indexed[] = HARDWARE.map((part) => {
  const keys = [...new Set([part.name, ...part.aliases].map(norm))]
  return { part, keys, squashed: keys.map(squash), blob: keys.join(' | ') }
})

function scorePart(ix: Indexed, q: string, tokens: string[]): number {
  if (!q) return 0
  const qs = squash(q)
  let best = 0
  for (let i = 0; i < ix.keys.length; i++) {
    const k = ix.keys[i]
    const ks = ix.squashed[i]
    if (k === q || ks === qs) best = Math.max(best, 100)
    else if (k.startsWith(q) || ks.startsWith(qs)) best = Math.max(best, 82 - Math.min(20, ks.length - qs.length))
    else if (qs.length >= 3 && ks.includes(qs)) best = Math.max(best, 60 - Math.min(20, ks.length - qs.length))
  }
  if (best === 0 && tokens.length) {
    const has = (t: string) => (/^\d+$/.test(t) ? new RegExp(`(?<!\\d)${t}(?!\\d)`).test(ix.blob) : ix.blob.includes(t))
    const hit = tokens.filter(has).length
    // a model number I don't have ("gtx 970") must not turn into some other card
    const wrongNumber = tokens.some((t) => /\d/.test(t) && !has(t))
    if (hit === tokens.length) best = 48
    else if (wrongNumber) return 0
    else if (hit > 0 && tokens.length > 1) best = 20 + (hit / tokens.length) * 20
  }
  if (best === 0) return 0
  // newer and roomier parts float up among equal matches, data center chips sink
  return best + (ix.part.year - 2015) * 0.15 + Math.min(2, ix.part.memoryGB / 64) - (ix.part.kind === 'server-gpu' ? 8 : 0)
}

export function search(raw: string, limit = 7): Suggestion[] {
  let q = norm(raw).replace(/(\d)\s*gigs?\b/g, '$1gb')
  if (!q) return []

  // "2x 3090", "dual 4090"
  let count = 1
  const mult = q.match(/^(\d)\s*x\s+|\s+x\s*(\d)$|^(\d)\s+(?=\D)/)
  if (mult) {
    const n = Number(mult[1] ?? mult[2] ?? mult[3])
    if (n >= 1 && n <= 4) {
      count = n
      q = norm(q.replace(mult[0], ' '))
    }
  }
  for (const [word, n] of Object.entries(NUMBER_WORDS)) {
    if (q.startsWith(word + ' ')) {
      count = n
      q = q.slice(word.length + 1)
    }
  }

  const out: Suggestion[] = []

  // "gaming pc" on its own could be anything, so ask about the card instead of guessing one
  if (/\bgaming (pc|computer|desktop|rig)$/.test(q) && !/\d/.test(q)) return out

  // "16gb laptop", "my dell laptop", "pc": no part named, so it's a plain computer with that much RAM
  const machine = LAPTOP_WORDS.test(q) ? 'laptop' : DESKTOP_WORDS.test(q) ? 'desktop' : null
  if (machine && !/\b(gaming|rtx|gtx|rx|arc|mac|macbook|mini)\b|\d{3,}/.test(q.replace(/\d+\s*gb/g, ' '))) {
    const gb = Number(q.match(/(\d{1,3})\s*gb/)?.[1] ?? (machine === 'laptop' ? 8 : 16))
    if (gb >= 4 && gb <= 256) out.push({ type: 'plain', form: machine, gb, score: 130 })
  }

  // "16gb ram", "32 gb of memory", or just "16gb"
  const ram = q.match(/(\d{1,4})\s*gb?\s*(?:of\s*)?(ram|memory|ddr\d?)/) ?? q.match(/^(\d{1,4})\s*gb?$/)
  if (ram) {
    const gb = Number(ram[1])
    if (gb >= 4 && gb <= 2048) out.push({ type: 'ram', gb, score: ram[2] ? 120 : 70 })
    if (ram[2]) q = norm(q.replace(ram[0], ' '))
  }

  // a memory amount typed next to the part name, e.g. "m4 max 64gb" or "3080 12gb"
  const memMatch = q.match(/(\d{1,4})\s*gb/)
  const mem = memMatch ? Number(memMatch[1]) : undefined
  const qNoMem = memMatch ? norm(q.replace(memMatch[0], ' ')) : q

  const run = (query: string, useMem: boolean) => {
    const tokens = query.split(' ').filter((t) => t && !NOISE.has(t))
    const cleaned = tokens.join(' ')
    for (const ix of INDEX) {
      let s = Math.max(scorePart(ix, query, tokens), cleaned !== query ? scorePart(ix, cleaned, tokens) : 0)
      if (s <= 0) continue
      if (count > 1 && !fitsInDesktop(ix.part)) s -= 20
      let memoryGB: number | undefined
      if (useMem && mem !== undefined) {
        const options = [ix.part.memoryGB, ...(ix.part.memoryOptionsGB ?? [])]
        if (options.includes(mem)) {
          s += 15
          if (ix.part.memoryOptionsGB) memoryGB = mem
        } else s -= 10
      }
      const existing = out.find((o) => o.type === 'part' && o.part.id === ix.part.id)
      if (existing) {
        if (s > existing.score) {
          existing.score = s
          if (existing.type === 'part') existing.memoryGB = memoryGB
        }
      } else out.push({ type: 'part', part: ix.part, memoryGB, count, score: s })
    }
  }

  if (q) run(q, false)
  if (memMatch && qNoMem) run(qNoMem, true)

  return out.sort((a, b) => b.score - a.score).slice(0, limit)
}

/** Closest desktop cards by VRAM, for the "I can't find it" fallback */
export function closestByMemory(gb: number, n = 3): HardwarePart[] {
  return HARDWARE.filter((p) => p.kind === 'gpu')
    .sort((a, b) => Math.abs(a.memoryGB - gb) - Math.abs(b.memoryGB - gb) || b.year - a.year)
    .slice(0, n)
}

// ---------- A whole setup in one go ----------

export interface SetupPart {
  part: HardwarePart
  memoryGB?: number
  count: number
}

export interface Setup {
  parts: SetupPart[]
  ramGB?: number
  ramType?: 'ddr4' | 'ddr5'
  basalt?: boolean
  fans?: number
  /** plain words for what was understood, for the suggestion row */
  label: string
}

/**
 * "2x rtx 3090, 64gb ram, 6 fans" or "rtx 3080 + 4070 with 32gb ram".
 * Returns null unless the text names at least two things (or a fan count),
 * so a plain "rtx 3080" still goes through the normal part search.
 */
export function parseSetup(raw: string): Setup | null {
  let text = ` ${raw.toLowerCase()} `
  let ramGB: number | undefined
  let fans: number | undefined
  const ddr = text.match(/\bddr([45])\b/)
  const ramType = ddr ? (ddr[1] === '4' ? 'ddr4' : 'ddr5') : undefined
  const basalt = /\bbasalt\b/.test(text)
  text = text.replace(/\bbasalt\b/g, ' , ')

  text = text.replace(/(\d{1,4})\s*(?:gb|gigs?|g)\s*(?:of\s+)?(?:system\s+)?(?:ram|memory|ddr\d?)/, (_, n) => {
    ramGB = Math.min(2048, Math.max(4, Number(n)))
    return ' , '
  })
  text = text.replace(/(\d)\s*(?:case\s+)?fans?/, (_, n) => {
    fans = Math.min(7, Number(n))
    return ' , '
  })

  const parts: SetupPart[] = []
  for (const piece of text.split(/,|\+|&|\n|;|\band\b|\bwith\b|\bplus\b/)) {
    const p = piece.trim()
    if (p.length < 2) continue
    const top = search(p, 1)[0]
    if (top && top.type === 'part' && top.score >= 40) {
      parts.push({ part: top.part, memoryGB: top.memoryGB, count: top.count })
    }
  }

  const things = parts.length + (ramGB ? 1 : 0) + (fans !== undefined ? 1 : 0) + (basalt ? 1 : 0)
  if (things < 2 && fans === undefined) return null

  const bits = parts.map((s) => `${s.count > 1 ? `${s.count}x ` : ''}${s.part.name}${s.memoryGB ? ` ${s.memoryGB}GB` : ''}`)
  if (ramGB) bits.push(`${ramGB}GB${ramType ? ` ${ramType.toUpperCase()}` : ''} RAM`)
  else if (ramType) bits.push(ramType.toUpperCase())
  if (basalt) bits.push('Basalt')
  if (fans !== undefined) bits.push(`${fans} fans`)
  return { parts, ramGB, ramType, basalt, fans, label: bits.join(' · ') }
}
