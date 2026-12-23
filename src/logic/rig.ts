import type { Cosmetics, GpuVisual, HardwarePart, LevelId, PersonalForm } from '../types'
import {
  defaultServerGpu,
  fitsInDesktop,
  gpuByVram,
  HARDWARE,
  part,
  serverGpus,
  tier,
  topServerGpu,
  vramSteps,
} from './catalog'

export type Base = 'laptop' | 'desktop' | 'mac' | 'minipc' | 'scale'

export interface Rig {
  base: Base
  /** laptop GPU, Mac or mini PC part id */
  machineId: string | null
  /** desktop graphics cards, 0 to 4 */
  gpuIds: string[]
  /** system RAM, or unified memory on Macs / mini PCs */
  ramGB: number
  /** big iron */
  serverGpuId: string | null
  servers: number
  /** case fans in a desktop, 0 to 7 */
  fans: number
  /** "part" shows the lone graphics card, "rig" shows the whole machine */
  view: 'part' | 'rig'
  cosmetics: Cosmetics
  /** desktop system RAM type; leave out to guess from the graphics card's age */
  ramType?: 'ddr4' | 'ddr5'
  /** the program that runs the models: llama.cpp / LM Studio unless Basalt is switched on */
  engine?: 'basalt'
}

export const GPUS_PER_SERVER = 8
export const MAX_DESKTOP_GPUS = 4
export const MAX_RACKS_IN_ROOM = 12
export const MAX_RACKS = 100_000
export const MAX_RACKS_DRAWN = 10_000

export const DEFAULT_COSMETICS: Cosmetics = { caseColor: '#8d929b', accent: '#3d8bff', rgb: true }

export const START_RIG: Rig = {
  base: 'laptop',
  machineId: null,
  gpuIds: [],
  ramGB: 8,
  serverGpuId: null,
  servers: 0,
  fans: 3,
  view: 'rig',
  cosmetics: DEFAULT_COSMETICS,
}

export function serversPerRack(): number {
  return Math.max(1, tier('rack').nodesPerRack ?? 4)
}

export interface Derived {
  level: LevelId
  levelIndex: number
  /** GPU memory one model can spread across (one machine) */
  fastGB: number
  /** biggest single device, for models that cannot split across cards */
  singleGB: number
  /** extra system RAM a model can spill into (slow) */
  slowGB: number
  /** all AI memory in the whole setup */
  totalGB: number
  /** true when GPU and system share one pool */
  unified: boolean
  /** what the system RAM is, for how fast spilled models run */
  ramType: 'ddr4' | 'ddr5' | 'laptop'
  /** an RTX 50 card (or DGX Spark) is in the rig, so Basalt can run */
  basaltReady: boolean
  /** Basalt is switched on and can run here */
  basalt: boolean
  watts: number
  racks: number
  title: string
  form: PersonalForm
  gpuVisuals: GpuVisual[]
  parts: HardwarePart[]
}

function toVisual(p: HardwarePart, i: number): GpuVisual {
  return {
    id: `${p.id}`,
    name: p.name,
    vendor: p.vendor,
    memoryGB: p.memoryGB,
    lengthMm: p.lengthMm ?? 260 + Math.min(100, p.memoryGB * 3),
    fans: p.fans ?? (i >= 0 ? 2 : 2),
    slots: p.slots ?? 2,
    watts: p.watts,
  }
}

const LEVELS: LevelId[] = ['laptop', 'desktop', 'multi-gpu', 'server', 'rack', 'datacenter']

export function derive(rig: Rig): Derived {
  let level: LevelId = 'laptop'
  let fastGB = 0
  let singleGB = 0
  let slowGB = 0
  let totalGB = 0
  let unified = false
  let ramType: Derived['ramType'] = 'ddr5'
  let basaltReady = false
  let watts = 0
  let racks = 0
  let title = ''
  let form: PersonalForm = 'laptop'
  let gpuVisuals: GpuVisual[] = []
  let parts: HardwarePart[] = []

  if (rig.base === 'scale') {
    const g = part(rig.serverGpuId) ?? defaultServerGpu()
    const servers = Math.max(1, rig.servers)
    const perServer = GPUS_PER_SERVER * g.memoryGB
    racks = Math.ceil(servers / serversPerRack())
    level = servers === 1 ? 'server' : racks <= MAX_RACKS_IN_ROOM ? 'rack' : 'datacenter'
    fastGB = perServer
    singleGB = g.memoryGB
    slowGB = 0
    totalGB = perServer * servers
    // GPUs plus roughly 30% for CPUs, fans, networking and cooling
    watts = servers * GPUS_PER_SERVER * g.watts * 1.3
    title =
      level === 'server'
        ? `8x ${g.name} server`
        : level === 'rack'
          ? `${racks} ${racks === 1 ? 'rack' : 'racks'} of ${g.name}`
          : `${racks.toLocaleString()} rack data center`
    parts = [g]
  } else if (rig.base === 'mac' || rig.base === 'minipc') {
    const m = part(rig.machineId)
    unified = m?.unified ?? true
    const usable = rig.base === 'mac' ? 0.75 : 0.9
    form = rig.base === 'minipc' ? 'minipc' : m?.form === 'laptop' ? 'mac-laptop' : 'mac-desktop'
    level = form === 'mac-laptop' ? 'laptop' : 'desktop'
    fastGB = unified ? rig.ramGB * usable : (m?.memoryGB ?? 0)
    singleGB = fastGB
    slowGB = unified ? 0 : rig.ramGB
    totalGB = unified ? rig.ramGB : fastGB + rig.ramGB
    watts = m?.watts ?? 60
    // some names carry a memory size already, and the person may have a different one
    title = m ? `${m.name.replace(/\s*\b\d+GB\b/, '')} ${rig.ramGB}GB` : 'Mac'
    parts = m ? [m] : []
    basaltReady = !!m?.basaltReady
  } else if (rig.base === 'laptop') {
    const m = part(rig.machineId)
    form = 'laptop'
    level = 'laptop'
    fastGB = m?.memoryGB ?? 0
    singleGB = fastGB
    slowGB = rig.ramGB
    totalGB = fastGB + rig.ramGB
    // before the RTX 30s laptops used the same card names as desktops, running on less power
    watts = (m ? (m.kind === 'laptop-gpu' ? m.watts : Math.min(m.watts, 115)) : 0) + 45
    title = m ? `${m.name.replace(' Laptop', '')} laptop` : `${rig.ramGB}GB laptop`
    parts = m ? [m] : []
    ramType = 'laptop'
    basaltReady = !!m?.basaltReady
  } else {
    parts = rig.gpuIds.map((id) => part(id)).filter((p): p is HardwarePart => !!p)
    gpuVisuals = parts.map(toVisual)
    form = 'desktop'
    level = parts.length >= 2 ? 'multi-gpu' : 'desktop'
    fastGB = parts.reduce((s, p) => s + p.memoryGB, 0)
    singleGB = parts.reduce((s, p) => Math.max(s, p.memoryGB), 0)
    slowGB = rig.ramGB
    totalGB = fastGB + rig.ramGB
    // DDR5 boards arrived in late 2021, so a card from 2022 on usually sits next to DDR5
    const newest = parts.reduce((y, p) => Math.max(y, p.year), 0)
    ramType = rig.ramType ?? (newest >= 2022 || newest === 0 ? 'ddr5' : 'ddr4')
    basaltReady = parts.some((p) => p.basaltReady)
    watts = parts.reduce((s, p) => s + p.watts, 0) + 150
    title =
      parts.length === 0
        ? 'Desktop, no graphics card'
        : parts.every((p) => p.id === parts[0].id)
          ? `${parts.length > 1 ? `${parts.length}x ` : ''}${parts[0].name}`
          : parts.map((p) => p.name).join(' + ')
  }

  return {
    level,
    levelIndex: LEVELS.indexOf(level),
    fastGB,
    singleGB,
    slowGB,
    totalGB,
    unified,
    ramType,
    basaltReady,
    basalt: basaltReady && rig.engine === 'basalt',
    watts,
    racks,
    title,
    form,
    gpuVisuals,
    parts,
  }
}

// ---------- Applying a part someone searched for ----------

export function applyPart(rig: Rig, p: HardwarePart, memoryGB?: number, count = 1): Rig {
  const keep = { cosmetics: rig.cosmetics, engine: rig.engine }
  if (p.kind === 'mac' || p.kind === 'minipc') {
    return {
      ...START_RIG,
      ...keep,
      base: p.kind,
      machineId: p.id,
      ramGB: memoryGB ?? p.memoryGB,
    }
  }
  if (p.kind === 'laptop-gpu') {
    return { ...START_RIG, ...keep, base: 'laptop', machineId: p.id, ramGB: Math.max(16, rig.base === 'laptop' ? rig.ramGB : 16) }
  }
  if (fitsInDesktop(p)) {
    const n = Math.min(MAX_DESKTOP_GPUS, Math.max(1, count))
    const ram = rig.base === 'desktop' ? rig.ramGB : 16
    return {
      ...START_RIG,
      ...keep,
      base: 'desktop',
      gpuIds: Array(n).fill(p.id),
      ramGB: Math.max(ram, n > 1 ? 64 : 16),
      // one card on its own first: the "piece" before the rig is built around it
      view: n === 1 ? 'part' : 'rig',
    }
  }
  return { ...START_RIG, ...keep, base: 'scale', serverGpuId: p.id, servers: 1 }
}

/** The computer someone described in the first step: a laptop or a desktop, its card (if any) and its RAM */
export function computerRig(cosmetics: Cosmetics, form: 'laptop' | 'desktop', card: HardwarePart | null, ramGB: number): Rig {
  if (form === 'laptop') return { ...START_RIG, cosmetics, base: 'laptop', machineId: card?.id ?? null, ramGB }
  return { ...START_RIG, cosmetics, base: 'desktop', gpuIds: card ? [card.id] : [], ramGB }
}

/** A Mac or a small box with shared memory */
export function sharedRig(cosmetics: Cosmetics, machine: HardwarePart, memoryGB: number): Rig {
  return { ...START_RIG, cosmetics, base: machine.kind === 'minipc' ? 'minipc' : 'mac', machineId: machine.id, ramGB: memoryGB }
}

/** Memory sizes a Mac or small box is sold with */
export function memorySizes(machine: HardwarePart): number[] {
  return [...new Set([machine.memoryGB, ...(machine.memoryOptionsGB ?? [])])].sort((a, b) => a - b)
}

/** True when two rigs are the same hardware. Colors, fans and the camera view don't count */
export function sameMachine(a: Rig, b: Rig): boolean {
  const id = (r: Rig) =>
    [r.base, r.machineId, r.gpuIds.join(','), r.ramGB, r.serverGpuId, r.servers, r.ramType, r.engine].map((x) => x ?? '').join('~')
  return id(a) === id(b)
}

/** Build a rig from a whole typed setup: cards, RAM and fans together */
export function applySetup(
  rig: Rig,
  setup: {
    parts: { part: HardwarePart; memoryGB?: number; count: number }[]
    ramGB?: number
    ramType?: 'ddr4' | 'ddr5'
    basalt?: boolean
    fans?: number
  },
): Rig {
  const cards = setup.parts.filter((s) => fitsInDesktop(s.part))
  let next = rig
  if (cards.length) {
    const ids = cards.flatMap((s) => Array(Math.max(1, s.count)).fill(s.part.id) as string[]).slice(0, MAX_DESKTOP_GPUS)
    next = {
      ...START_RIG,
      cosmetics: rig.cosmetics,
      engine: rig.engine,
      base: 'desktop',
      gpuIds: ids,
      ramGB: Math.max(rig.base === 'desktop' ? rig.ramGB : 16, ids.length > 1 ? 64 : 16),
      fans: rig.fans,
      view: 'rig',
    }
  } else if (setup.parts.length) {
    const first = setup.parts[0]
    next = applyPart(rig, first.part, first.memoryGB, first.count)
  }
  if (setup.ramGB && (next.base === 'desktop' || next.base === 'laptop')) next = { ...next, ramGB: setup.ramGB }
  if (setup.ramType && next.base === 'desktop') next = { ...next, ramType: setup.ramType }
  if (setup.basalt) next = { ...next, engine: 'basalt' }
  if (setup.fans !== undefined && next.base === 'desktop') next = { ...next, fans: setup.fans, view: 'rig' }
  return next
}

// ---------- The level ladder (slider) ----------

export interface Stop {
  label: string
  build: (c: Cosmetics) => Rig
}

function desk(vrams: number[], ram: number) {
  return (cosmetics: Cosmetics): Rig => ({
    ...START_RIG,
    cosmetics,
    base: 'desktop',
    gpuIds: vrams.map((v) => gpuByVram(v).id),
    ramGB: ram,
  })
}

function scale(servers: number, big: boolean) {
  return (cosmetics: Cosmetics): Rig => {
    const g = big ? topServerGpu() : defaultServerGpu()
    return { ...START_RIG, cosmetics, base: 'scale', serverGpuId: g?.id ?? null, servers }
  }
}

let stopsCache: Stop[] | null = null

export function stops(): Stop[] {
  if (stopsCache) return stopsCache
  const spr = serversPerRack()
  const lap = (ram: number) => (cosmetics: Cosmetics): Rig => ({ ...START_RIG, cosmetics, ramGB: ram })
  const top = Math.max(...vramSteps())
  const list: Stop[] = [
    { label: '8GB laptop', build: lap(8) },
    { label: '16GB laptop', build: lap(16) },
    { label: '32GB laptop', build: lap(32) },
    { label: '8GB card', build: desk([8], 16) },
    { label: '12GB card', build: desk([12], 32) },
    { label: '16GB card', build: desk([16], 32) },
    { label: '24GB card', build: desk([24], 64) },
    { label: `${top}GB card`, build: desk([top], 64) },
    { label: '2 cards', build: desk([24, 24], 64) },
    { label: '2 big cards', build: desk([top, top], 128) },
    { label: '3 cards', build: desk([top, top, top], 128) },
    { label: '4 cards', build: desk([top, top, top, top], 256) },
    { label: 'Server', build: scale(1, false) },
    { label: 'Top server', build: scale(1, true) },
    { label: '1 rack', build: scale(spr, true) },
    { label: '4 racks', build: scale(spr * 4, true) },
    { label: '12 racks', build: scale(spr * 12, true) },
    { label: '50 racks', build: scale(spr * 50, true) },
    { label: '500 racks', build: scale(spr * 500, true) },
    { label: '2,000 racks', build: scale(spr * 2000, true) },
    { label: '10,000 racks', build: scale(spr * 10_000, true) },
    { label: '100,000 racks', build: scale(spr * MAX_RACKS, true) },
  ]
  stopsCache = list
  return list
}

let stopTotals: number[] | null = null

/** Which ladder stop is closest to this rig, by total AI memory on a log scale */
export function nearestStop(rig: Rig): number {
  const list = stops()
  if (!stopTotals) stopTotals = list.map((s) => Math.log(derive(s.build(DEFAULT_COSMETICS)).totalGB))
  const d = derive(rig)
  const target = Math.log(Math.max(1, d.totalGB))
  let best = 0
  let bestDiff = Infinity
  list.forEach((s, i) => {
    const sd = derive(s.build(DEFAULT_COSMETICS))
    // stay inside the same level when possible so the thumb matches the badge
    const penalty = sd.level === d.level ? 0 : 3
    const diff = Math.abs(stopTotals![i] - target) + penalty
    if (diff < bestDiff) {
      bestDiff = diff
      best = i
    }
  })
  return best
}

// ---------- Upgrade cards ----------

export interface Upgrade {
  id: string
  title: string
  sub: string
  /** kept out of the main cards and offered under "Change the parts" instead */
  tucked?: boolean
  apply: (rig: Rig) => Rig
}

const ORD = ['', '', 'second', 'third', 'fourth']

export function upgradesFor(rig: Rig): Upgrade[] {
  const d = derive(rig)
  const out: Upgrade[] = []
  const toServer: Upgrade = {
    id: 'go-server',
    title: 'Try a server',
    sub: 'One big computer with 8 AI chips, the kind companies use',
    apply: (r) => scale(1, false)(r.cosmetics),
  }
  const basaltCard: Upgrade = {
    id: 'basalt',
    title: 'Add Basalt',
    sub: 'Free engine for RTX 50 cards, runs big models from RAM',
    tucked: true,
    apply: (r) => ({ ...r, engine: 'basalt' }),
  }

  if (rig.base === 'desktop') {
    const main = d.parts[0]
    if (rig.view === 'part' && main) {
      out.push({
        id: 'build-pc',
        title: 'Put it in a PC',
        sub: 'See the whole computer around this card',
        apply: (r) => ({ ...r, view: 'rig' }),
      })
    }
    if (d.basaltReady && !d.basalt) out.push(basaltCard)
    if (!main) {
      const g = gpuByVram(12)
      out.push({
        id: 'first-card',
        title: 'Add a graphics card',
        sub: `The ${g.name} is a common first one`,
        apply: (r) => ({ ...r, gpuIds: [g.id], view: 'rig' }),
      })
    } else {
      const next = [8, 12, 16, 24, 32].filter((v) => vramSteps().includes(v)).find((v) => v > d.singleGB)
      if (next) {
        const g = gpuByVram(next)
        out.push({
          id: 'bigger-card',
          title: 'Get a bigger graphics card',
          sub: `Swap to the ${g.name}`,
          apply: (r) => ({ ...r, view: 'rig', gpuIds: r.gpuIds.map(() => g.id) }),
        })
      }
      if (rig.gpuIds.length < MAX_DESKTOP_GPUS) {
        const n = rig.gpuIds.length + 1
        out.push({
          id: 'add-card',
          title: `Add a ${ORD[n]} graphics card`,
          sub: `One more ${main.name}, if your PC has the space and power`,
          apply: (r) => ({
            ...r,
            view: 'rig',
            gpuIds: [...r.gpuIds, main.id],
            ramGB: Math.max(r.ramGB, 32),
          }),
        })
      }
    }
    if (rig.ramGB < 256) {
      out.push({
        id: 'more-ram',
        title: 'Add regular memory (RAM)',
        sub: `From ${rig.ramGB}GB to ${rig.ramGB * 2}GB`,
        apply: (r) => ({ ...r, view: 'rig', ramGB: r.ramGB * 2 }),
      })
    }
    if (main && rig.view === 'rig' && rig.fans < 7) {
      const to = rig.fans < 3 ? 3 : rig.fans < 6 ? 6 : 7
      out.push({
        id: 'more-fans',
        title: 'More fans',
        tucked: true,
        sub: to === 7 ? 'A top fan to push the heat out' : to === 6 ? '3 more along the bottom' : '3 on the side to pull air in',
        apply: (r) => ({ ...r, fans: to }),
      })
    }
    out.push(toServer)
  } else if (rig.base === 'laptop') {
    if (d.basaltReady && !d.basalt) out.push(basaltCard)
    if (rig.ramGB < 64) {
      out.push({
        id: 'more-ram',
        title: 'Add regular memory (RAM)',
        sub: `From ${rig.ramGB}GB to ${rig.ramGB * 2}GB. Not every laptop lets you`,
        apply: (r) => ({ ...r, ramGB: r.ramGB * 2 }),
      })
    }
    const g = gpuByVram(Math.max(12, d.fastGB + 4))
    out.push({
      id: 'to-desktop',
      title: 'Switch to a desktop PC',
      sub: `One with an ${g.name} inside`,
      apply: (r) => ({ ...START_RIG, cosmetics: r.cosmetics, base: 'desktop', gpuIds: [g.id], ramGB: 32 }),
    })
    const mac = HARDWARE.filter((p) => p.kind === 'mac' && p.form === 'laptop').sort(
      (a, b) => b.year - a.year || b.memoryGB - a.memoryGB,
    )[0]
    if (mac) {
      out.push({
        id: 'to-mac',
        title: 'Switch to a Mac',
        sub: `${mac.name} ${mac.memoryGB}GB`,
        apply: (r) => applyPart(r, mac),
      })
    }
  } else if (rig.base === 'mac' || rig.base === 'minipc') {
    if (d.basaltReady && !d.basalt) out.push(basaltCard)
    const m = part(rig.machineId)
    const more = (m?.memoryOptionsGB ?? []).filter((x) => x > rig.ramGB).sort((a, b) => a - b)[0]
    if (more) {
      out.push({
        id: 'more-mem',
        title: 'Get one with more memory',
        sub: `${more}GB instead of ${rig.ramGB}GB. You choose this when you buy it`,
        apply: (r) => ({ ...r, ramGB: more }),
      })
    }
    const maxOf = (p: HardwarePart) => Math.max(p.memoryGB, ...(p.memoryOptionsGB ?? []))
    const bigger = HARDWARE.filter((p) => p.kind === rig.base && maxOf(p) > (m ? maxOf(m) : 0)).sort(
      (a, b) => b.year - a.year || maxOf(a) - maxOf(b),
    )[0]
    if (bigger) {
      const mem = [bigger.memoryGB, ...(bigger.memoryOptionsGB ?? [])].filter((x) => x > rig.ramGB).sort((a, b) => a - b)[0]
      out.push({
        id: 'bigger-machine',
        title: rig.base === 'mac' ? 'Get a bigger Mac' : 'Get a bigger box',
        sub: `${bigger.name} ${mem ?? bigger.memoryGB}GB`,
        apply: (r) => applyPart(r, bigger, mem ?? bigger.memoryGB),
      })
    }
    const g = gpuByVram(24)
    out.push({
      id: 'to-desktop',
      title: 'Build a desktop PC instead',
      sub: `One with an ${g.name} inside`,
      apply: (r) => ({ ...START_RIG, cosmetics: r.cosmetics, base: 'desktop', gpuIds: [g.id], ramGB: 64 }),
    })
    out.push(toServer)
  } else {
    const spr = serversPerRack()
    const all = serverGpus()
    const cur = part(rig.serverGpuId) ?? defaultServerGpu()
    const next = all.find((p) => p.memoryGB > cur.memoryGB)
    if (next) {
      out.push({
        id: 'newer-chips',
        title: 'Get bigger AI chips',
        sub: `Swap them all for ${next.name}`,
        apply: (r) => ({ ...r, serverGpuId: next.id }),
      })
    }
    if (d.level === 'server') {
      out.push({
        id: 'fill-rack',
        title: 'Fill a rack',
        sub: `A rack is a tall cabinet. This one holds ${spr} servers`,
        apply: (r) => ({ ...r, servers: spr }),
      })
    } else if (d.level === 'rack') {
      const to = Math.min(MAX_RACKS_IN_ROOM, d.racks * 2)
      if (to > d.racks) {
        out.push({
          id: 'add-racks',
          title: d.racks === 1 ? 'Add a second rack' : 'Double the racks',
          sub: `From ${d.racks} to ${to} racks`,
          apply: (r) => ({ ...r, servers: to * spr }),
        })
      }
      out.push({
        id: 'build-dc',
        title: 'Build a data center',
        sub: 'A building full of computers, starting with 50 racks',
        apply: (r) => ({ ...r, servers: 50 * spr }),
      })
    } else if (d.racks < MAX_RACKS) {
      const to = Math.min(MAX_RACKS, d.racks * 10)
      out.push({
        id: 'grow-dc',
        title: 'Make it 10 times bigger',
        sub: `From ${d.racks.toLocaleString()} to ${to.toLocaleString()} racks`,
        apply: (r) => ({ ...r, servers: to * spr }),
      })
    }
  }
  return out
}

// ---------- Share link ----------

export function encodeRig(rig: Rig): string {
  const c = rig.cosmetics
  const parts = [
    rig.base,
    rig.machineId ?? '',
    rig.gpuIds.join(','),
    String(rig.ramGB),
    rig.serverGpuId ?? '',
    String(rig.servers),
    rig.view === 'part' ? 'p' : 'r',
    c.caseColor.replace('#', ''),
    c.accent.replace('#', ''),
    c.rgb ? '1' : '0',
    String(rig.fans),
    rig.ramType === 'ddr4' ? '4' : rig.ramType === 'ddr5' ? '5' : '',
    rig.engine === 'basalt' ? 'b' : '',
  ]
  // trailing empty fields are dropped so links stay short
  while (parts.length > 11 && parts[parts.length - 1] === '') parts.pop()
  return parts.join('~')
}

export function decodeRig(s: string): Rig | null {
  const f = s.split('~')
  if (f.length < 10) return null
  const base = f[0] as Base
  if (!['laptop', 'desktop', 'mac', 'minipc', 'scale'].includes(base)) return null
  const hex = (x: string, fallback: string) => (/^[0-9a-fA-F]{6}$/.test(x) ? `#${x}` : fallback)
  const machineId = part(f[1])?.id ?? null
  const gpuIds = f[2]
    .split(',')
    .filter((id) => part(id))
    .slice(0, MAX_DESKTOP_GPUS)
  const ramGB = Math.min(2048, Math.max(4, Number(f[3]) || 8))
  const serverGpuId = part(f[4])?.id ?? null
  const servers = Math.min(MAX_RACKS * serversPerRack(), Math.max(0, Math.floor(Number(f[5]) || 0)))
  if ((base === 'mac' || base === 'minipc') && !machineId) return null
  return {
    base,
    machineId,
    gpuIds,
    ramGB,
    serverGpuId,
    servers,
    fans: f[10] === undefined ? 3 : Math.min(7, Math.max(0, Math.floor(Number(f[10]) || 0))),
    view: f[6] === 'p' && gpuIds.length === 1 ? 'part' : 'rig',
    ...(f[11] === '4' ? { ramType: 'ddr4' as const } : f[11] === '5' ? { ramType: 'ddr5' as const } : {}),
    ...(f[12] === 'b' ? { engine: 'basalt' as const } : {}),
    cosmetics: {
      caseColor: hex(f[7], DEFAULT_COSMETICS.caseColor),
      accent: hex(f[8], DEFAULT_COSMETICS.accent),
      rgb: f[9] !== '0',
    },
  }
}

// ---------- Formatting ----------

export function fmtGB(gb: number): string {
  if (gb >= 1_000_000) return `${(gb / 1_000_000).toFixed(gb >= 10_000_000 ? 0 : 1)} PB`
  if (gb >= 1000) return `${(gb / 1000).toFixed(gb >= 10_000 ? 0 : 1)} TB`
  return `${Math.round(gb)} GB`
}

export function fmtWatts(w: number): string {
  if (w >= 1e9) return `${(w / 1e9).toFixed(1)} GW`
  if (w >= 1e6) return `${(w / 1e6).toFixed(w >= 1e7 ? 0 : 1)} MW`
  if (w >= 1000) return `${(w / 1000).toFixed(w >= 10_000 ? 0 : 1)} kW`
  return `${Math.round(w)} W`
}
