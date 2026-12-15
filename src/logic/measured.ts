import bench from '../data/benchmarks.json'
import type { BenchmarkPoint, ModelEntry, ModelVariant } from '../types'
import type { Derived } from './rig'
import type { Plan } from './speed'

const POINTS = (bench as { points: BenchmarkPoint[] }).points

/** old points carry the model's name, newer ones the catalog id */
const idOf = (p: BenchmarkPoint) => p.modelId ?? p.model.toLowerCase().replace(/[^a-z0-9.]+/g, '-')

const offloadOf = (p: BenchmarkPoint) => p.offload ?? (/PARTIAL OFFLOAD/i.test(p.note ?? '') ? 'experts' : 'none')

/**
 * A real run of this exact model on this exact set of cards with the same engine, the way this
 * site would set it up (short chat, no forced CPU tricks). Measured beats my estimate when it exists
 */
export function measuredFor(m: ModelEntry, v: ModelVariant, d: Derived, plan: Plan): BenchmarkPoint | null {
  if (!d.parts.length || plan.mode === 'server') return null
  const engine = plan.engine === 'basalt' ? 'basalt' : null
  const hits = POINTS.filter((p) => {
    if (idOf(p) !== m.id) return false
    if (p.gpus !== d.parts.length || d.parts.some((x) => x.id !== p.hardwareId)) return false
    if ((p.engineId === 'basalt' ? 'basalt' : null) !== engine) return false
    if (p.engineId === 'ollama' || p.cpuMoe) return false
    // a run far off every other setup like it usually had something broken (RAM nearly full, an old build)
    if (plan.tps && (p.tokensPerSec < plan.tps * 0.4 || p.tokensPerSec > plan.tps * 2.5)) return false
    // Macs and unified boxes change bandwidth with the memory size, so a stated size has to match
    if (plan.mode === 'unified' && p.ramGB && p.ramGB !== d.totalGB) return false
    // drafting is part of Basalt by default, but llama.cpp runs with it are a different setup
    if (!engine && p.speculative) return false
    if ((p.contextK ?? 4) > 8) return false
    // same version of the file, give or take
    if (Math.abs(p.sizeGB - v.sizeGB) > v.sizeGB * 0.15) return false
    const off = offloadOf(p)
    if (plan.mode === 'card' || plan.mode === 'unified') return off === 'none'
    // from RAM the RAM decides the speed (up to 3x), so only a run with the same kind of RAM counts
    if (!p.ramType || p.ramType !== d.ramType) return false
    if (plan.mode === 'experts') return off === 'experts'
    return off === plan.mode
  })
  if (!hits.length) return null
  // the middle run, so one lucky or unlucky report doesn't decide it
  return hits.sort((a, b) => a.tokensPerSec - b.tokensPerSec)[Math.floor((hits.length - 1) / 2)]
}
