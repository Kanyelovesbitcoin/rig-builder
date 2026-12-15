import { MODELS, tier } from '../logic/catalog'
import { bestPicks, countGreat, fitAll } from '../logic/fit'
import { fmtGB, type Derived, type Rig } from '../logic/rig'
import { formatTps } from '../logic/speed'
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
const RAM_NAME = { ddr4: 'DDR4', ddr5: 'DDR5', laptop: 'laptop RAM' } as const
const VERDICT = { great: 'Runs great', ram: 'Runs great with RAM', slow: 'Runs slow', no: "Won't fit" } as const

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

function chip(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, border: string): number {
  ctx.font = `600 34px ${BODY}`
  const w = ctx.measureText(text).width + 48
  ctx.beginPath()
  ctx.roundRect(x, y, w, 68, 14)
  ctx.fillStyle = `${border}22`
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = border
  ctx.stroke()
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + 24, y + 35)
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

  // what it is
  let y = 1010
  ctx.fillStyle = TEXT
  fitFont(ctx, d.title, 700, 92, DISPLAY, inner, 48)
  ctx.fillText(d.title, pad, y)
  y += 64
  ctx.fillStyle = DIM
  ctx.font = `500 40px ${BODY}`
  ctx.fillText(tier(d.level).label, pad, y)

  // memory chips
  y += 44
  const chips: [string, string, string][] = []
  if (rig.base === 'scale') chips.push([`${fmtGB(d.totalGB)} of AI memory`, TEXT, LINE])
  else if (d.unified) chips.push([`${fmtGB(d.totalGB)} shared memory`, TEXT, LINE])
  else {
    if (d.fastGB > 0) chips.push([`${fmtGB(d.fastGB)} graphics memory`, TEXT, LINE])
    chips.push([`${rig.ramGB} GB ${RAM_NAME[d.ramType]}`, TEXT, LINE])
  }
  if (d.basalt) chips.push(['Basalt on', accent, accent])
  let x = pad
  for (const [t, c, b] of chips) {
    ctx.font = `600 34px ${BODY}`
    const w = ctx.measureText(t).width + 48
    if (x + w > CARD_W - pad) {
      x = pad
      y += 84
    }
    x += chip(ctx, x, y, t, c, b) + 16
  }
  y += 68 + 118

  // how much it runs
  const fits = fitAll(d)
  const great = countGreat(d)
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = TEXT
  ctx.font = `700 120px ${DISPLAY}`
  const n = String(great)
  ctx.fillText(n, pad, y)
  const nw = ctx.measureText(n).width
  ctx.fillStyle = DIM
  ctx.font = `500 40px ${BODY}`
  ctx.fillText(`of ${MODELS.length} local AI models run great`, pad + nw + 24, y - 10)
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
    const right =
      p.fit.tps !== null ? `${formatTps(p.fit.tps)} tok/s` : VERDICT[p.fit.verdict]
    const col = p.fit.verdict === 'ram' ? RAM : p.fit.verdict === 'slow' ? SLOW : GREAT
    ctx.font = `600 40px ${BODY}`
    const rw = ctx.measureText(right).width
    ctx.fillStyle = FAINT
    ctx.font = `600 28px ${DISPLAY}`
    ctx.letterSpacing = '3px'
    ctx.fillText(p.label.toUpperCase(), pad, y + 50)
    ctx.letterSpacing = '0px'
    ctx.fillStyle = TEXT
    fitFont(ctx, p.fit.model.name, 600, 46, BODY, inner - rw - 40, 30)
    ctx.fillText(p.fit.model.name, pad, y + 104)
    ctx.fillStyle = col
    ctx.font = `600 40px ${BODY}`
    ctx.fillText(right, CARD_W - pad - rw, y + 102)
    y += 132
  }

  // where to see yours
  ctx.fillStyle = DIM
  ctx.font = `500 36px ${BODY}`
  ctx.fillText('See what your computer can run', pad, CARD_H - 120)
  ctx.fillStyle = accent
  ctx.font = `600 36px ${BODY}`
  fitFont(ctx, link, 600, 36, BODY, inner, 24)
  ctx.fillText(link, pad, CARD_H - 70)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
}
