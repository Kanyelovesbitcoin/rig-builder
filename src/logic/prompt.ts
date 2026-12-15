import { tier } from './catalog'
import { fitAll } from './fit'
import { formatTps } from './speed'
import { fmtGB, fmtWatts, type Derived, type Rig } from './rig'

export const BUDGETS = ['$300', '$700', '$1,500', '$3,000', 'No limit'] as const

/** Plain description of the rig, one fact per line */
function describe(rig: Rig, d: Derived): string[] {
  const lines: string[] = []
  if (rig.base === 'desktop') {
    const counts = new Map<string, number>()
    for (const p of d.parts) counts.set(p.name, (counts.get(p.name) ?? 0) + 1)
    const cards = [...counts].map(([name, n]) => (n > 1 ? `${n}x ${name}` : name)).join(' + ')
    lines.push(`Graphics: ${cards || 'none'} (${fmtGB(d.fastGB)} of graphics memory in total)`)
    lines.push(`System RAM: ${rig.ramGB}GB ${d.ramType.toUpperCase()}`)
    lines.push(`Case fans: ${rig.fans}`)
  } else if (rig.base === 'scale') {
    lines.push(`Setup: ${d.title}`)
    lines.push(`AI memory in total: ${fmtGB(d.totalGB)}`)
  } else {
    lines.push(`Machine: ${d.title}`)
    lines.push(d.unified ? `Memory: ${fmtGB(d.fastGB)}, shared between graphics and system` : `Graphics memory: ${fmtGB(d.fastGB)}, system RAM: ${rig.ramGB}GB`)
  }
  if (d.basalt) lines.push('Engine: Basalt (RTX 50 MoE engine that keeps hot experts on the card)')
  else lines.push('Engine: llama.cpp / LM Studio')
  lines.push(`Power draw: about ${fmtWatts(d.watts)}`)
  lines.push(`Size class: ${tier(d.level).label}`)
  return lines
}

/** A ready-to-paste prompt asking any AI for an upgrade plan for this exact rig */
export function upgradePrompt(rig: Rig, d: Derived, budget: string): string {
  const fits = fitAll(d)
  const great = fits.filter((f) => f.verdict === 'great').sort((a, b) => b.needGB - a.needGB)
  const withRam = fits.filter((f) => f.verdict === 'ram').sort((a, b) => b.needGB - a.needGB)
  const slow = fits.filter((f) => f.verdict === 'slow').sort((a, b) => b.needGB - a.needGB)
  const locked = fits.filter((f) => f.verdict === 'no').sort((a, b) => a.shortGB - b.shortGB)
  const name = (f: (typeof fits)[number]) =>
    `${f.model.name} (${Math.round(f.needGB)}GB${f.tps !== null ? `, about ${formatTps(f.tps)} tokens a second` : ''})`

  const out: string[] = []
  out.push('You are my PC upgrade advisor for running AI models on my own computer.')
  out.push('')
  out.push('MY SETUP')
  out.push(...describe(rig, d).map((l) => `- ${l}`))
  out.push('')
  out.push('WHAT IT RUNS TODAY')
  out.push(`- Runs great: ${great.length} models. Biggest: ${great.slice(0, 4).map(name).join(', ') || 'none'}`)
  if (withRam.length) out.push(`- Runs great with part of it in system RAM: ${withRam.slice(0, 4).map(name).join(', ')}`)
  if (slow.length) out.push(`- Runs but slow: ${slow.slice(0, 4).map(name).join(', ')}`)
  if (locked.length) {
    out.push(`- Just out of reach: ${locked.slice(0, 5).map((f) => `${f.model.name} (needs ${Math.ceil(f.shortGB)}GB more)`).join(', ')}`)
  }
  out.push('')
  out.push(`MY BUDGET: ${budget === 'No limit' ? 'no hard limit, but do not waste my money' : budget}`)
  out.push('')
  out.push('WHAT I WANT FROM YOU')
  out.push('1. The single best upgrade for my budget, with the exact part name, a new price and a typical used price')
  out.push('2. Which of the "just out of reach" models that upgrade unlocks, and how fast they would run')
  out.push('3. Whether it fits my current rig: power supply size, case space, motherboard slots, cooling. Tell me what to check and how')
  out.push('4. A cheaper option and a stretch option, each in one line')
  out.push('5. The order to buy things in if I upgrade again in 6 months')
  out.push('6. Anything in my setup that is holding the rest back')
  out.push('')
  out.push('Rules: use current prices and say where you got them. If you are not sure a part fits, say so and tell me how to check. Plain spoken English, no jargon without a quick explanation. Ask me up to 3 questions first if you need my power supply, motherboard or case model.')
  return out.join('\n')
}
