import { fmtGB, fmtWatts, GPUS_PER_SERVER, type Derived, type Rig } from './rig'

/** An LED light bulb as bright as an old 60 watt one uses 6 to 10.5 watts (energy.gov, Purchasing Energy-Efficient Light Bulbs) */
const BULB_W = 9
/** An average US home uses 10,791 kWh a year (eia.gov FAQ 97), which is about 1,230 watts around the clock */
const HOME_W = 1230

const round = (n: number) => {
  if (n < 20) return Math.round(n)
  const step = 10 ** (Math.floor(Math.log10(n)) - 1)
  return Math.round(n / step) * step
}

const big = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '')} million` : round(n).toLocaleString('en-US')

/** "about 5 LED light bulbs", "about 13 homes" */
export function powerMeans(watts: number): string {
  if (watts < HOME_W * 1.5) return `about ${big(watts / BULB_W)} LED light bulbs`
  return `about ${big(watts / HOME_W)} average US homes`
}

export interface PlainFact {
  id: 'fast' | 'ram' | 'power' | 'count'
  label: string
  value: string
  means: string
}

/** The numbers that decide what a rig can run, each with what it means in everyday words */
export function plainFacts(rig: Rig, d: Derived): PlainFact[] {
  const power: PlainFact = {
    id: 'power',
    label: 'Power',
    value: fmtWatts(d.watts),
    means: `Working hard, it uses as much as ${powerMeans(d.watts)}`,
  }

  if (rig.base === 'scale') {
    const servers = Math.max(1, rig.servers)
    return [
      { id: 'fast', label: 'Memory for AI', value: fmtGB(d.totalGB), means: `${fmtGB(d.fastGB)} in each server, and one model can use all of a server` },
      { id: 'count', label: servers === 1 ? 'AI chips' : 'Servers', value: (servers === 1 ? GPUS_PER_SERVER : servers).toLocaleString('en-US'), means: servers === 1 ? 'All in one big computer' : `Big computers with ${GPUS_PER_SERVER} AI chips each` },
      power,
    ]
  }

  if (d.unified) {
    return [
      { id: 'ram', label: 'Memory', value: fmtGB(rig.ramGB), means: `Your apps and the AI share it. About ${fmtGB(d.fastGB)} is free for a model` },
      power,
    ]
  }

  const cards = rig.base === 'desktop' ? d.parts.length : 1
  return [
    d.fastGB > 0
      ? { id: 'fast', label: 'Graphics card memory', value: fmtGB(d.fastGB), means: cards > 1 ? `The fast kind, spread over ${cards} cards. It matters most for AI` : 'The fast kind. It matters most for AI' }
      : { id: 'fast', label: 'Graphics card memory', value: 'None', means: 'No separate card, so models run in regular memory. That works, just slower' },
    { id: 'ram', label: 'Regular memory (RAM)', value: fmtGB(rig.ramGB), means: d.fastGB > 0 ? 'Slower, but it helps when a model is too big for the card' : 'Models share this with the apps you have open' },
    power,
  ]
}
