import { MODELS, tier } from '../logic/catalog'
import { bestPicks, fitAll } from '../logic/fit'
import { fmtGB, type Derived, type Rig } from '../logic/rig'
import { FLAT, FLAT_W, flatKind } from './flat'
import { snapshot } from './snapshot'

/** A tall loadout card for Stories, Reels and TikTok: the rig, what it is, and what it runs */
export const CARD_W = 1080
export const CARD_H = 1920

const BG = '#07080b'
const TEXT = '#eef0f4'
const DIM = '#98a0ae'
const FAINT = '#868e9d'
const LINE = '#323845'
const GREAT = '#37e08b'
const RAM = '#b4e35a'
const SLOW = '#ffb547'
const DISPLAY = '"Chakra Petch", "Segoe UI", system-ui, sans-serif'
const BODY = '"Schibsted Grotesk", "Segoe UI", system-ui, sans-serif'
const VERDICT = { great: 'Runs great', ram: 'Runs well', slow: 'Runs slow', no: 'Too big' } as const

/** Speed in words, because nobody outside AI counts tokens. A token is about three quarters of a word */
function wordsASecond(tps: number): string {
  const n = tps * 0.75
  if (n < 1) return 'Under 1 word a second'
  return `About ${Math.round(n)} ${Math.round(n) === 1 ? 'word' : 'words'} a second`
}

/** An address only this computer can open is no use on a picture that gets shared */
const isPrivate = (link: string) => /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/.test(link)

/** The flat drawing of the rig, for a card made without the 3D picture */
function drawFlat(ctx: CanvasRenderingContext2D, rig: Rig, d: Derived, accent: string) {
  const art = FLAT[flatKind(d)]
  const scale = 3.6
  ctx.save()
  ctx.translate((CARD_W - FLAT_W * scale) / 2, 215)
  ctx.scale(scale, scale)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const body = new Path2D(art.body)
  ctx.globalAlpha = 0.35
  ctx.fillStyle = rig.cosmetics.caseColor
  ctx.fill(body)
  ctx.globalAlpha = 1
  ctx.lineWidth = 2.5
  ctx.strokeStyle = TEXT
  ctx.stroke(body)
  ctx.lineWidth = 2
  ctx.strokeStyle = DIM
  ctx.stroke(new Path2D(art.lines))
  ctx.lineWidth = 3.5
  ctx.strokeStyle = accent
  ctx.stroke(new Path2D(art.glow))
  ctx.restore()
}

async function fontsReady() {
  if (typeof document === 'undefined' || !document.fonts) return
  await Promise.all([
    document.fonts.load(`700 84px ${DISPLAY}`),
    document.fonts.load(`600 34px ${DISPLAY}`),
    document.fonts.load(`500 40px ${BODY}`),
    document.fonts.load(`600 40px ${BODY}`),
  ]).catch(() => undefined)
}

/** Shrink the font until the text fits the width */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, maxW: number, min = 28) {
  let s = size
  ctx.font = `${weight} ${s}px ${family}`
  while (s > min && ctx.measureText(text).width > maxW) {
    s -= 2
    ctx.font = `${weight} ${s}px ${family}`
  }
  return s
}

const CHIP_H = 60
const CHIP_GAP = 14

function chipWidth(ctx: CanvasRenderingContext2D, text: string): number {
  ctx.font = `600 30px ${BODY}`
  return ctx.measureText(text).width + 40
}

function chip(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, border: string): number {
  const w = chipWidth(ctx, text)
  ctx.beginPath()
  ctx.roundRect(x, y, w, CHIP_H, 13)
  ctx.fillStyle = `${border}22`
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = border
  ctx.stroke()
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + 20, y + CHIP_H / 2 + 1)
  return w
}

export async function buildCard(rig: Rig, d: Derived, link: string): Promise<Blob> {
  await fontsReady()
  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')!
  const accent = rig.cosmetics.rgb ? rig.cosmetics.accent : '#3d8bff'
  const pad = 72
  const inner = CARD_W - pad * 2

  ctx.fillStyle = BG
  ctx.fillRect(0, 0, CARD_W, CARD_H)

  // the rig's glow colour behind it, the way it lights the room
  const glow = ctx.createRadialGradient(CARD_W / 2, 700, 40, CARD_W / 2, 700, 720)
  glow.addColorStop(0, `${accent}40`)
  glow.addColorStop(1, `${accent}00`)
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, CARD_W, 1400)

  // the 3D render, faded into the card at the bottom
  const shot = snapshot(CARD_W)
  const top = 120
  if (shot) {
    ctx.drawImage(shot, 0, top, CARD_W, CARD_W)
    // the lower part of the frame is mostly floor, so the text sits over it
    const fade = ctx.createLinearGradient(0, top + CARD_W - 440, 0, top + CARD_W - 60)
    fade.addColorStop(0, `${BG}00`)
    fade.addColorStop(1, BG)
    ctx.fillStyle = fade
    ctx.fillRect(0, top + CARD_W - 440, CARD_W, CARD_H)
    const fadeTop = ctx.createLinearGradient(0, top, 0, top + 120)
    fadeTop.addColorStop(0, BG)
    fadeTop.addColorStop(1, `${BG}00`)
    ctx.fillStyle = fadeTop
    ctx.fillRect(0, top - 1, CARD_W, 121)
  } else {
    drawFlat(ctx, rig, d, accent)
  }

  // header
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = accent
  ctx.font = `700 38px ${DISPLAY}`
  ctx.letterSpacing = '6px'
  ctx.fillText('RIG BUILDER', pad, 112)
  ctx.letterSpacing = '0px'
  ctx.fillStyle = DIM
  ctx.font = `600 34px ${DISPLAY}`
  const lvl = `Level ${d.levelIndex + 1} of 6`
  ctx.fillText(lvl, CARD_W - pad - ctx.measureText(lvl).width, 110)

  // memory chips, worked out first: a second row moves everything up so the bottom still fits
  const chips: [string, string, string][] = []
  if (rig.base === 'scale') chips.push([`${fmtGB(d.totalGB)} of memory for AI`, TEXT, LINE])
  else if (d.unified) chips.push([`${fmtGB(d.totalGB)} shared memory`, TEXT, LINE])
  else {
    if (d.fastGB > 0) chips.push([`${fmtGB(d.fastGB)} graphics card memory`, TEXT, LINE])
    chips.push([`${rig.ramGB} GB regular memory`, TEXT, LINE])
  }
  if (d.basalt) chips.push(['Basalt on', accent, accent])
  const rows: (typeof chips)[] = [[]]
  let used = 0
  for (const c of chips) {
    const w = chipWidth(ctx, c[0]) + CHIP_GAP
    if (used && used + w - CHIP_GAP > inner) {
      rows.push([])
      used = 0
    }
    rows[rows.length - 1].push(c)
    used += w
  }

  // what it is
  let y = 1010 - (rows.length - 1) * 60
  ctx.fillStyle = TEXT
  fitFont(ctx, d.title, 700, 92, DISPLAY, inner, 48)
  ctx.fillText(d.title, pad, y)
  y += 64
  ctx.fillStyle = DIM
  ctx.font = `500 40px ${BODY}`
  ctx.fillText(tier(d.level).label, pad, y)
  y += 44
  for (const row of rows) {
    let x = pad
    for (const [t, c, b] of row) x += chip(ctx, x, y, t, c, b) + CHIP_GAP
    y += CHIP_H + CHIP_GAP
  }
  y += 112

  // how much it runs
  const fits = fitAll(d)
  const great = fits.filter((f) => f.verdict === 'great').length
  const well = fits.filter((f) => f.verdict === 'ram').length
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = TEXT
  ctx.font = `700 120px ${DISPLAY}`
  const n = String(great + well)
  ctx.fillText(n, pad, y)
  const nw = ctx.measureText(n).width
  ctx.fillStyle = DIM
  ctx.font = `500 40px ${BODY}`
  ctx.fillText(`of ${MODELS.length} AI models run ${well ? 'great or well' : 'great'}`, pad + nw + 24, y - 10)
  y += 52

  // my picks
  const picks = bestPicks(fits).slice(0, 3)
  for (const p of picks) {
    ctx.strokeStyle = LINE
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(pad, y)
    ctx.lineTo(CARD_W - pad, y)
    ctx.stroke()
    // the job and the speed share the top line, so a long model name gets the whole width
    ctx.fillStyle = FAINT
    ctx.font = `600 32px ${DISPLAY}`
    ctx.fillText(p.label, pad, y + 48)
    const right = p.fit.tps !== null ? wordsASecond(p.fit.tps) : VERDICT[p.fit.verdict]
    ctx.fillStyle = p.fit.verdict === 'ram' ? RAM : p.fit.verdict === 'slow' ? SLOW : GREAT
    ctx.font = `600 34px ${BODY}`
    ctx.fillText(right, CARD_W - pad - ctx.measureText(right).width, y + 48)
    ctx.fillStyle = TEXT
    fitFont(ctx, p.fit.model.name, 600, 48, BODY, inner, 30)
    ctx.fillText(p.fit.model.name, pad, y + 104)
    y += 132
  }

  // where to see yours
  ctx.fillStyle = DIM
  ctx.font = `500 36px ${BODY}`
  ctx.fillText('What can your computer run?', pad, CARD_H - 120)
  ctx.fillStyle = accent
  const from = isPrivate(link) ? 'Made with Rig Builder' : link
  fitFont(ctx, from, 600, 36, BODY, inner, 24)
  ctx.fillText(from, pad, CARD_H - 70)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
}
