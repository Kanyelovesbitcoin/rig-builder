import { create } from 'zustand'
import type { Cosmetics, HardwarePart } from './types'
import { applyPart, applySetup, decodeRig, encodeRig, sameMachine, START_RIG, stops, type Rig } from './logic/rig'

/** Things I had to guess because the person wasn't sure */
export type Guess = 'card' | 'ram'

/** Where the first step opens: at the start, or straight at one question */
export type StartAt = 'home' | 'ram'

interface Store {
  rig: Rig
  /** bumps every time the rig changes, so the UI can flash what was unlocked */
  rev: number
  /** the computer someone really has. Upgrades and the slider only try things out, this stays put */
  home: Rig | null
  guessed: Guess[]
  /** true while someone looks at a rig that came in through a link */
  shared: boolean
  /** the first step ("What computer do you have?") when it's open */
  start: StartAt | null
  set: (next: Rig | ((r: Rig) => Rig)) => void
  /** change a part. When it's their own computer on screen, the change sticks to it */
  edit: (fn: (r: Rig) => Rig) => void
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
  openStart: (at?: StartAt) => void
  closeStart: () => void
  /** the first step is done: this is their computer */
  finishStart: (rig: Rig, guessed: Guess[]) => void
  /** "This is my computer" for a rig they built or were sent */
  claim: () => void
  goHome: () => void
  reset: () => void
}

function rigFromHash(): Rig | null {
  if (typeof location === 'undefined') return null
  const m = location.hash.match(/rig=([^&]+)/)
  if (!m) return null
  try {
    return decodeRig(decodeURIComponent(m[1]))
  } catch {
    return null
  }
}

/** The link that opens this exact rig */
export function rigLink(rig: Rig): string {
  return `${location.origin}${location.pathname}${location.search}#rig=${encodeURIComponent(encodeRig(rig))}`
}

// ---------- Remembering the computer between visits (stays in this browser) ----------

const KEY = 'rig-builder'

interface Saved {
  home: Rig | null
  guessed: Guess[]
  /** they've been through the first step or skipped it, so it doesn't come back by itself */
  seen: boolean
}

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { home?: string; guessed?: unknown; seen?: boolean }
    const home = typeof raw.home === 'string' ? decodeRig(raw.home) : null
    const guessed = Array.isArray(raw.guessed) ? raw.guessed.filter((g): g is Guess => g === 'card' || g === 'ram') : []
    return { home, guessed, seen: raw.seen === true || !!home }
  } catch {
    return { home: null, guessed: [], seen: false }
  }
}

function save(s: Pick<Store, 'home' | 'guessed'>, seen: boolean) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ home: s.home ? encodeRig(s.home) : undefined, guessed: s.guessed, seen }))
  } catch {
    /* private window or storage is full, the link in the address bar still works */
  }
}

const saved = load()
const linked = rigFromHash()

export const useStore = create<Store>((set, get) => {
  /**
   * A pick from the search box. It's their computer when I don't know one yet or when they're
   * answering the first step, otherwise they're trying it out
   */
  const pick = (next: Rig, guessed: Guess[]) =>
    set((s) => ({ rig: next, rev: s.rev + 1, shared: false, start: null, ...(s.home && !s.start ? {} : { home: next, guessed }) }))

  return {
    rig: linked ?? saved.home ?? START_RIG,
    rev: 0,
    home: saved.home,
    guessed: saved.guessed,
    shared: !!linked && !(saved.home && sameMachine(linked, saved.home)),
    start: linked || saved.seen ? null : 'home',

    set: (next) => set((s) => ({ rig: typeof next === 'function' ? next(s.rig) : next, rev: s.rev + 1, shared: false })),
    edit: (fn) =>
      set((s) => {
        const rig = fn(s.rig)
        const mine = s.home && sameMachine(s.home, s.rig)
        return { rig, rev: s.rev + 1, shared: false, ...(mine ? { home: rig } : {}) }
      }),
    choosePart: (p, memoryGB, count) => {
      const next = applyPart(get().rig, p, memoryGB, count)
      const askedRam = p.kind === 'mac' || p.kind === 'minipc' ? memoryGB !== undefined || !p.memoryOptionsGB : false
      pick(next, askedRam ? [] : ['ram'])
    },
    setRam: (gb) => {
      get().edit((r) => {
        if (r.base === 'scale') return { ...START_RIG, cosmetics: r.cosmetics, ramGB: gb }
        if (r.base === 'desktop') return { ...r, ramGB: gb, view: 'rig' }
        return { ...r, ramGB: gb }
      })
      set((s) => (s.home && sameMachine(s.home, s.rig) ? { guessed: s.guessed.filter((g) => g !== 'ram') } : {}))
    },
    setFans: (n) => get().edit((r) => ({ ...r, fans: Math.min(7, Math.max(0, n)), view: 'rig' })),
    setRamType: (t) => get().edit((r) => ({ ...r, ramType: t })),
    setBasalt: (on) => get().edit((r) => ({ ...r, engine: on ? 'basalt' : undefined })),
    buildSetup: (setup) => pick(applySetup(get().rig, setup), setup.ramGB ? [] : ['ram']),
    goToStop: (i) => get().set((r) => ({ ...stops()[i].build(r.cosmetics), engine: r.engine })),
    removeGpu: (index) => get().edit((r) => ({ ...r, view: 'rig', gpuIds: r.gpuIds.filter((_, i) => i !== index) })),
    setCosmetics: (c) =>
      set((s) => {
        const paint = (r: Rig): Rig => ({ ...r, cosmetics: { ...r.cosmetics, ...c } })
        return { rig: paint(s.rig), home: s.home && { ...s.home, cosmetics: { ...s.rig.cosmetics, ...c } } }
      }),
    openStart: (at = 'home') => set({ start: at }),
    closeStart: () => {
      save(get(), true)
      set({ start: null })
    },
    finishStart: (rig, guessed) => set((s) => ({ rig, home: rig, guessed, start: null, shared: false, rev: s.rev + 1 })),
    claim: () => set((s) => ({ home: s.rig, guessed: [], shared: false })),
    goHome: () => set((s) => (s.home ? { rig: { ...s.home, cosmetics: s.rig.cosmetics }, rev: s.rev + 1, shared: false } : {})),
    reset: () => {
      set((s) => ({ rig: START_RIG, rev: s.rev + 1, home: null, guessed: [], shared: false, start: 'home' }))
      try {
        localStorage.removeItem(KEY)
      } catch {
        /* nothing saved to clear */
      }
    },
  }
})

useStore.subscribe((s, before) => {
  if (s.home !== before.home || s.guessed !== before.guessed) {
    if (s.home) save(s, true)
  }
  // keep the address bar in step so any rig can be shared by copying the link
  if (s.rig === before.rig) return
  const hash = s.rig === START_RIG ? '' : `#rig=${encodeURIComponent(encodeRig(s.rig))}`
  if (location.hash !== hash) history.replaceState(null, '', hash || `${location.pathname}${location.search}`)
})

// someone pasted another rig link into the same tab
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const rig = rigFromHash()
    if (!rig) return
    useStore.setState((s) => ({ rig, rev: s.rev + 1, start: null, shared: !(s.home && sameMachine(rig, s.home)) }))
  })
}
