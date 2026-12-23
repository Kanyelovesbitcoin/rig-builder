import type { HardwarePart, Vendor } from '../types'
import { fitsInDesktop, HARDWARE } from './catalog'

/**
 * Works out what computer this is from the two hints a browser gives: the graphics card name
 * (WebGL) and a rounded memory number. It all happens on the page, nothing is sent anywhere.
 *
 * A wrong confident answer is worse than "I'm not sure", so a card only counts as found when every
 * word in its name matches a part on my list. One extra word ("Super", "Ti", "6600M") and it's
 * not the same card.
 */
export type Found =
  /** a card on my list. More than one option means it was sold with different memory sizes */
  | { kind: 'card'; name: string; options: HardwarePart[]; form: Form }
  /** a Mac chip on my list, with every Mac that has it */
  | { kind: 'mac'; chip: string; options: HardwarePart[] }
  /** surely a Mac, but the browser won't say which chip */
  | { kind: 'mac-hidden' }
  /** a Mac chip I don't have */
  | { kind: 'mac-unlisted'; chip: string }
  /** an AMD chip with big shared memory (Ryzen AI Max) */
  | { kind: 'box'; name: string; part: HardwarePart }
  /** graphics built into the processor, so there's no separate card (or the browser is using the weaker of two) */
  | { kind: 'builtin'; name: string; vendor: Vendor; intelMac: boolean }
  /** a real card that isn't on my list */
  | { kind: 'unlisted'; name: string; vendor: Vendor; memoryGB?: number; form: Form }
  /** the browser swaps the real name for a stand-in (Firefox) */
  | { kind: 'masked'; vendor: Vendor }
  /** no useful name at all: WebGL is off, a virtual machine, or a software renderer */
  | { kind: 'nothing' }

/** "ask" when the same name is used for laptop and desktop cards */
export type Form = 'laptop' | 'desktop' | 'ask'

/** Words that say who made it, not which one it is */
const FILLER = new Set(['nvidia', 'geforce', 'amd', 'ati', 'radeon', 'intel', 'corporation', 'graphics', 'gpu', 'series', 'mesa', 'dri', 'generation', 'workstation', 'edition'])

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/(\d)\s+gb\b/g, '$1gb')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)

/** "NVIDIA GeForce RTX 4060 Ti 16GB" becomes "rtx 4060 ti" plus 16 */
function essence(name: string): { key: string; memoryGB?: number } {
  let memoryGB: number | undefined
  const rest = words(name).filter((w) => {
    const mem = w.match(/^(\d{1,3})gb$/)
    if (mem) memoryGB = Number(mem[1])
    return !mem && !FILLER.has(w)
  })
  return { key: rest.join(' '), memoryGB }
}

const CARDS = HARDWARE.filter((p) => p.kind === 'gpu' || p.kind === 'laptop-gpu' || (p.kind === 'server-gpu' && fitsInDesktop(p))).map((p) => ({
  part: p,
  key: essence(p.name.replace(/\blaptop\b/i, '')).key,
}))

/** Take the plain card name out of the wrapping browsers put around it */
export function cardName(raw: string): string {
  let s = raw.trim()
  const angle = s.match(/^ANGLE \((.*)\)/i)
  if (angle) {
    s = angle[1]
    const metal = s.match(/ANGLE Metal Renderer:\s*([^,]+)/i)
    const vulkan = s.match(/Vulkan [\d.]+ \((.*)/i)
    if (metal) s = metal[1]
    else if (vulkan) s = vulkan[1]
    else s = s.replace(/^[^,(]*(?:\([^)]*\)[^,(]*)?, /, '')
  }
  return s
    .replace(/\((?:tm|r|c)\)/gi, ' ')
    .replace(/\s+Direct3D.*$/i, '')
    .replace(/\/PCIe?\b.*$/i, '')
    .replace(/\/SSE2.*$/i, '')
    .replace(/\s+OpenGL Engine.*$/i, '')
    .replace(/,.*$/, '')
    .replace(/\(.*$/, '')
    .replace(/^NVIDIA NVIDIA /i, 'NVIDIA ')
    .replace(/\s+/g, ' ')
    .trim()
}

function vendorOf(s: string): Vendor {
  if (/apple/i.test(s)) return 'apple'
  if (/nvidia|geforce|quadro|titan|tesla/i.test(s)) return 'nvidia'
  if (/\bamd\b|radeon|\bati\b|firepro/i.test(s)) return 'amd'
  if (/intel/i.test(s)) return 'intel'
  return 'other'
}

const NO_REAL_CARD =
  /swiftshader|llvmpipe|softpipe|swrast|basic render|software|vmware|svga3d|virtualbox|parallels|hyper-v|paravirtual|virgl|virtio|remote desktop/i

/** Chips where the graphics sit inside the processor */
function isBuiltIn(name: string, vendor: Vendor): boolean {
  const n = name.toLowerCase()
  if (vendor === 'intel') {
    // real Arc cards are A or B plus three digits. The B370 and B390 are the exception, they live in laptop processors
    const arcCard = /\barc (pro )?[ab]\d{2,3}m?\b/.test(n) && !/\bb3[79]0\b/.test(n)
    return !arcCard && /graphics|\barc\b|iris|\buhd\b|\bhd\b|\bxe\b|gma/.test(n)
  }
  if (vendor === 'amd') {
    // "Radeon Graphics", "Radeon 780M", "Vega 8", "R5 Graphics", or just the processor's code name
    if (/^(amd |ati )*radeon( graphics)?$/.test(n)) return true
    if (/\bradeon \d{3}m\b/.test(n)) return true
    if (/\bvega (3|6|7|8|9|10|11)\b/.test(n)) return true
    if (/\bradeon r[2-7] graphics$/.test(n)) return true
    if (/\bcustom gpu\b/.test(n)) return true
    return /renoir|cezanne|rembrandt|phoenix|raphael|barcelo|lucienne|picasso|\braven|hawk|strix|krackan|vangogh|mendocino/.test(n)
  }
  return /adreno|mali|powervr|videocore|tegra/.test(n)
}

function formOf(name: string, vendor: Vendor): Form {
  if (/laptop|mobile|notebook|with max-?q/i.test(name)) return 'laptop'
  if (vendor === 'nvidia') {
    if (/\bmx ?\d{3}\b/i.test(name)) return 'laptop'
    // RTX 30 and newer say "Laptop GPU" when they're in a laptop. Older ones don't tell
    if (/\bgtx\b|\bgt\b|\brtx 20\d\d\b|quadro/i.test(name)) return 'ask'
    return /\brtx\b|titan/i.test(name) ? 'desktop' : 'ask'
  }
  // RX 6600M, RX 7600S, Arc A770M
  if (/\b(?:rx |arc |pro )?[aw]?\d{3,4}[ms]\b/i.test(name)) return 'laptop'
  return 'desktop'
}

/** Read one WebGL renderer string */
export function readRenderer(raw: string | null | undefined, onMac = false): Found {
  const s = (raw ?? '').trim()
  if (!s || NO_REAL_CARD.test(s)) return { kind: 'nothing' }

  // Firefox says "GeForce GTX 980, or similar" for every newer NVIDIA card, "Apple M1, or similar" for every Mac chip
  if (/or similar/i.test(s)) {
    const vendor = vendorOf(s)
    if (vendor === 'apple') return { kind: 'mac-hidden' }
    if (vendor === 'intel' && /hd graphics/i.test(s)) return { kind: 'builtin', name: 'Intel graphics', vendor, intelMac: onMac }
    return vendor === 'other' ? { kind: 'nothing' } : { kind: 'masked', vendor }
  }

  const name = cardName(s)
  const vendor = vendorOf(name)

  if (vendor === 'apple') {
    const chip = name.match(/^apple (m\d+)(?: (pro|max|ultra))?(?: gpu)?$/i)
    if (!chip) {
      const other = name.match(/^apple ([am]\d+.*?)(?: gpu)?$/i)
      return other ? { kind: 'mac-unlisted', chip: other[1] } : { kind: 'mac-hidden' }
    }
    const label = [chip[1].toUpperCase(), chip[2] && chip[2][0].toUpperCase() + chip[2].slice(1).toLowerCase()].filter(Boolean).join(' ')
    const options = macsWith(label)
    return options.length ? { kind: 'mac', chip: label, options } : { kind: 'mac-unlisted', chip: label }
  }
  if (vendor === 'other' && !isBuiltIn(name, vendor)) return { kind: 'nothing' }

  // Ryzen AI Max: built in, but with enough shared memory to act like a big card
  const max = vendor === 'amd' && name.match(/\b80([65])0S\b/i)
  if (max) {
    const part = HARDWARE.find((p) => p.id === (max[1] === '6' ? 'amd-ryzen-ai-max-395-128gb' : 'amd-ryzen-ai-max-385-32gb'))
    if (part) return { kind: 'box', name, part }
  }
  if (isBuiltIn(name, vendor)) return { kind: 'builtin', name, vendor, intelMac: onMac }

  const form = formOf(name, vendor)
  const { key, memoryGB } = essence(name.replace(/\b(laptop|mobile|notebook)\b/gi, ' ').replace(/with max-?q(?: design)?/i, ' '))
  const oldNvidia = vendor === 'nvidia' && /^(gtx|rtx 20\d\d)\b/.test(key)
  const options = CARDS.filter((c) => {
    if (c.key !== key || c.part.vendor !== vendor) return false
    if (memoryGB !== undefined && c.part.memoryGB !== memoryGB) return false
    // laptop and desktop cards share a number but not their speed or memory. Before the RTX 30s they were the same chip
    if (form === 'laptop') return c.part.kind === 'laptop-gpu' || (oldNvidia && c.part.kind === 'gpu')
    return c.part.kind !== 'laptop-gpu'
  })
    .map((c) => c.part)
    .sort((a, b) => a.memoryGB - b.memoryGB)

  // an Intel Mac can have an AMD card, but none I list
  if (!options.length || onMac) return { kind: 'unlisted', name, vendor, memoryGB, form: onMac ? 'laptop' : form }
  return { kind: 'card', name, options, form }
}

/** Every Mac on my list with this exact chip, "M4" doesn't include "M4 Pro" */
export function macsWith(chip: string): HardwarePart[] {
  return HARDWARE.filter((p) => p.kind === 'mac' && p.name.toLowerCase().endsWith(` ${chip.toLowerCase()}`))
}

/** Mac chips on my list, newest family first: M5, M5 Pro, M5 Max ... */
export function macChips(): string[] {
  const chips = new Set(HARDWARE.filter((p) => p.kind === 'mac').map((p) => p.name.match(/M\d+(?: (?:Pro|Max|Ultra))?$/)?.[0] ?? ''))
  const size = (c: string) => ['', 'Pro', 'Max', 'Ultra'].indexOf(c.split(' ')[1] ?? '')
  return [...chips].filter(Boolean).sort((a, b) => Number(b.match(/\d+/)![0]) - Number(a.match(/\d+/)![0]) || size(a) - size(b))
}

// ---------- Regular memory ----------

export interface MemoryHint {
  gb: number
  /** browsers stop counting at some size, so this can mean "this much or more" */
  orMore: boolean
}

/**
 * navigator.deviceMemory is rounded to 2, 4, 8, 16 or 32 on purpose. Older versions of Chrome stop
 * at 8 and newer ones at 32, so both of those really mean "at least". Firefox and Safari don't offer it
 */
export function memoryHint(value: unknown): MemoryHint | null {
  if (typeof value !== 'number' || !(value >= 1)) return null
  return { gb: Math.max(4, value), orMore: value === 8 || value >= 32 }
}

// ---------- Asking the browser ----------

export interface Device {
  /** phones and tablets can only describe themselves, not the computer someone means */
  phone: boolean
  mac: boolean
  firefox: boolean
}

export function thisDevice(): Device {
  const ua = navigator.userAgent
  const mac = /Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad|iPod/.test(ua)
  // an iPad says it's a Mac, but no Mac has a touch screen
  const ipad = mac && navigator.maxTouchPoints > 1
  return {
    phone: /Android|iPhone|iPad|iPod|Mobile/.test(ua) || ipad,
    mac: mac && !ipad,
    firefox: /Firefox\//.test(ua),
  }
}

/** The raw graphics card name, asking for the strong card when a laptop has two */
export function askRenderer(): string | null {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl', { powerPreference: 'high-performance' })
    if (!gl) return null
    // Firefox gives the name in RENDERER and warns when the old extension is used
    const plain = String(gl.getParameter(gl.RENDERER) ?? '')
    const ext = /^(webkit webgl|webkit|)$/i.test(plain) ? gl.getExtension('WEBGL_debug_renderer_info') : null
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '') : plain
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return name || null
  } catch {
    return null
  }
}

export function checkThisComputer(): { found: Found; memory: MemoryHint | null } {
  const device = thisDevice()
  return {
    found: readRenderer(askRenderer(), device.mac),
    memory: memoryHint((navigator as Navigator & { deviceMemory?: number }).deviceMemory),
  }
}
