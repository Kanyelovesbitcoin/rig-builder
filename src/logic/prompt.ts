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
    lines.push(cards ? `Graphics card: ${cards} (${fmtGB(d.fastGB)} of graphics card memory (VRAM) in total)` : 'Graphics card: no separate one')
    lines.push(`Regular memory (RAM): ${rig.ramGB}GB ${d.ramType.toUpperCase()}`)
    lines.push(`Case fans: ${rig.fans}`)
  } else if (rig.base === 'scale') {
    lines.push(`Setup: ${d.title}`)
    lines.push(`Memory for AI in total: ${fmtGB(d.totalGB)}`)
  } else {
    lines.push(`Machine: ${d.title}`)
    if (d.unified) {
      lines.push(`Memory: ${rig.ramGB}GB, shared by the whole computer. About ${fmtGB(d.fastGB)} of it can be used for AI`)
    } else {
      lines.push(d.fastGB > 0 ? `Graphics card memory (VRAM): ${fmtGB(d.fastGB)}` : 'Graphics card: no separate one')
      lines.push(`Regular memory (RAM): ${rig.ramGB}GB`)
    }
  }
  if (d.basalt) lines.push('Program that runs the AI: Basalt (made for RTX 50 cards, it keeps the most used experts of a mixture-of-experts model on the card)')
  else lines.push('Program that runs the AI: llama.cpp or LM Studio')
  lines.push(`Power it uses: about ${fmtWatts(d.watts)}`)
  lines.push(`Kind of computer: ${tier(d.level).label}`)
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
  out.push('Help me pick the best upgrade for my computer, so it can run bigger and better AI models at home.')
  out.push("I'm new to this. Use short sentences and everyday words, and explain any hard word right where you use it.")
  out.push('')
  out.push('MY COMPUTER')
  out.push(...describe(rig, d).map((l) => `- ${l}`))
  out.push('')
  out.push('WHAT IT CAN RUN TODAY (most speeds are estimates, and 100 tokens is about 75 words)')
  out.push(`- Runs great: ${great.length} models.${great.length ? ` The biggest ones: ${great.slice(0, 4).map(name).join(', ')}` : ''}`)
  if (withRam.length) out.push(`- Runs well, using some regular memory (RAM) too: ${withRam.slice(0, 4).map(name).join(', ')}`)
  if (slow.length) out.push(`- Runs slow: ${slow.slice(0, 4).map(name).join(', ')}`)
  if (locked.length) {
    out.push(`- Too big, but close: ${locked.slice(0, 5).map((f) => `${f.model.name} (needs ${Math.ceil(f.shortGB)}GB more memory)`).join(', ')}`)
  }
  out.push('')
  out.push(`MY BUDGET: ${budget === 'No limit' ? "no hard limit, but don't waste my money" : budget}`)
  out.push('')
  out.push('PLEASE TELL ME')
  out.push('1. The one best upgrade for my budget. Give the exact part name, the price new and the usual price used')
  out.push('2. Which of the "too big, but close" models I could run after that, and about how fast')
  out.push('3. If it will fit my computer. Check the power supply, the space in the case, the slots on the motherboard and the cooling, and show me how to check each one myself')
  out.push('4. One cheaper choice and one bigger choice, one line each')
  out.push('5. What to buy next if I upgrade again in 6 months')
  out.push('6. Anything in my computer that is slowing the rest down')
  out.push('')
  out.push("Use today's prices and say where you found them. If you're not sure a part fits, say so. If you need to know my power supply, motherboard or case first, ask me up to 3 questions and tell me how to find the answers.")
  return out.join('\n')
}
