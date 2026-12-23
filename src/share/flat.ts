import type { Derived } from '../logic/rig'

/**
 * A flat line drawing of the rig, for the moments there is no 3D picture: while it loads, on a
 * device that can't draw 3D, and on a share card made without it. Plain paths, so the page (as SVG)
 * and the share card (on a canvas) draw the same thing
 */
export type FlatKind = 'laptop' | 'tower' | 'box' | 'rack'

export const FLAT_W = 240
export const FLAT_H = 180

/** Rounded rectangle path */
function rr(x: number, y: number, w: number, h: number, r: number): string {
  return `M${x + r} ${y}h${w - r * 2}a${r} ${r} 0 0 1 ${r} ${r}v${h - r * 2}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - r * 2)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - r * 2)}a${r} ${r} 0 0 1 ${r} ${-r}Z`
}

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`
const DRAWERS = [22, 46, 70, 94, 118, 142]

/** body: filled shape, lines: thin detail, glow: drawn in the rig's glow color */
export const FLAT: Record<FlatKind, { body: string; lines: string; glow: string }> = {
  laptop: {
    body: `${rr(58, 30, 124, 86, 8)}M40 124H200L210 140a5 5 0 0 1 -5 6H35a5 5 0 0 1 -5 -6Z`,
    lines: `${rr(68, 40, 104, 66, 4)}M58 133H182`,
    glow: 'M100 146H140',
  },
  tower: {
    body: rr(74, 14, 92, 152, 9),
    lines: `${rr(84, 26, 72, 104, 5)}${circle(120, 54, 9)}${circle(120, 102, 9)}`,
    glow: `${circle(120, 54, 18)}${circle(120, 102, 18)}M92 148H124`,
  },
  box: {
    body: rr(58, 66, 124, 62, 14),
    lines: 'M76 112H142',
    glow: circle(162, 112, 3),
  },
  rack: {
    body: rr(74, 12, 92, 156, 6),
    lines: DRAWERS.map((y) => `${rr(82, y, 76, 18, 3)}M104 ${y + 9}H150`).join(''),
    glow: DRAWERS.map((y) => `M88 ${y + 9}H96`).join(''),
  },
}

export function flatKind(d: Derived): FlatKind {
  if (d.level === 'server' || d.level === 'rack' || d.level === 'datacenter') return 'rack'
  if (d.form === 'laptop' || d.form === 'mac-laptop') return 'laptop'
  return d.form === 'desktop' ? 'tower' : 'box'
}
