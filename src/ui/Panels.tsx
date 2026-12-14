import { useMemo, useState } from 'react'
import { LEVEL_ORDER, MODELS, tier } from '../logic/catalog'
import { countGreat } from '../logic/fit'
import {
  derive,
  fmtGB,
  fmtWatts,
  MAX_RACKS_DRAWN,
  nearestStop,
  stops,
  upgradesFor,
  type Derived,
  type Rig,
} from '../logic/rig'
import { useStore } from '../store'

// ---------- Level badge + ladder slider ----------

export function LevelBar({ rig, d }: { rig: Rig; d: Derived }) {
  const goToStop = useStore((s) => s.goToStop)
  const list = stops()
  const at = useMemo(() => nearestStop(rig), [rig])
  const info = tier(d.level)

  return (
    <section className="level" aria-label="Level">
      <div className="level-top">
        <span className="level-num">
          Level {d.levelIndex + 1}
          <i> of 6</i>
        </span>
        <span className="level-name">{info.label}</span>
      </div>
      <ol className="pips" aria-hidden="true">
        {LEVEL_ORDER.map((id, i) => (
          <li key={id} className={i < d.levelIndex ? 'done' : i === d.levelIndex ? 'on' : ''}>
            <span>{tier(id).label}</span>
          </li>
        ))}
      </ol>
      <label className="ladder">
        <span className="ladder-label">Drag to level up</span>
        <input
          type="range"
          min={0}
          max={list.length - 1}
          step={1}
          value={at}
          onChange={(e) => goToStop(Number(e.target.value))}
          aria-valuetext={list[at].label}
          style={{ '--fill': `${(at / (list.length - 1)) * 100}%` } as React.CSSProperties}
        />
        <span className="ladder-ends">
          <span>8GB laptop</span>
          <span>AI data center</span>
        </span>
      </label>
    </section>
  )
}

// ---------- Stats ----------

export function Stats({ d }: { d: Derived }) {
  const great = useMemo(() => countGreat(d), [d])
  const info = tier(d.level)
  const fact = info.facts[Math.floor(d.totalGB) % info.facts.length]
  const memLabel = d.unified ? 'Shared memory' : d.fastGB > 0 ? 'Graphics memory' : 'Memory'
  const memValue = d.level === 'rack' || d.level === 'datacenter' ? d.totalGB : d.fastGB > 0 && !d.unified ? d.fastGB : d.totalGB

  return (
    <section className="stats" aria-label="Stats">
      <h1 className="rig-title">{d.title}</h1>
      <dl>
        <div>
          <dt>{memLabel}</dt>
          <dd>{fmtGB(memValue)}</dd>
        </div>
        <div>
          <dt>Power draw</dt>
          <dd>{fmtWatts(d.watts)}</dd>
        </div>
        <div>
          <dt>Runs great</dt>
          <dd>
            {great}
            <i>/{MODELS.length}</i>
          </dd>
        </div>
      </dl>
      {d.racks > MAX_RACKS_DRAWN && (
        <p className="fact">Showing {MAX_RACKS_DRAWN.toLocaleString()} of {d.racks.toLocaleString()} racks</p>
      )}
      <p className="fact">{fact}</p>
    </section>
  )
}

// ---------- What's installed ----------

export function Loadout({ rig, d }: { rig: Rig; d: Derived }) {
  const removeGpu = useStore((s) => s.removeGpu)
  const set = useStore((s) => s.set)
  if (rig.base !== 'desktop') return null
  return (
    <section className="loadout" aria-label="Parts">
      {d.parts.map((p, i) => (
        <span className="part" key={`${p.id}-${i}`}>
          {p.name}
          <button type="button" aria-label={`Remove ${p.name}`} onClick={() => removeGpu(i)}>
            ×
          </button>
        </span>
      ))}
      <span className="part plain">{rig.ramGB}GB RAM</span>
      {rig.view === 'rig' && <span className="part plain">{rig.fans} fans</span>}
      {d.parts.length === 1 && (
        <span className="seg" role="group" aria-label="View">
          <button type="button" className={rig.view === 'part' ? 'on' : ''} onClick={() => set((r) => ({ ...r, view: 'part' }))}>
            Card
          </button>
          <button type="button" className={rig.view === 'rig' ? 'on' : ''} onClick={() => set((r) => ({ ...r, view: 'rig' }))}>
            Rig
          </button>
        </span>
      )}
    </section>
  )
}

// ---------- Upgrade cards ----------

export function Upgrades({ rig, d }: { rig: Rig; d: Derived }) {
  const set = useStore((s) => s.set)
  const cards = useMemo(() => {
    const base = countGreat(d)
    return upgradesFor(rig).map((u) => ({ ...u, gain: countGreat(derive(u.apply(rig))) - base }))
  }, [rig, d])

  return (
    <section className="upgrades" aria-label="Upgrades">
      <h2>Upgrades</h2>
      <div className="cards">
        {cards.map((u) => (
          <button type="button" key={u.id} className="card" onClick={() => set(u.apply)}>
            <span className="card-title">{u.title}</span>
            <span className="card-sub">{u.sub}</span>
            {u.gain > 0 && <span className="card-gain">+{u.gain} models</span>}
          </button>
        ))}
      </div>
    </section>
  )
}

// ---------- Looks + share ----------

const CASES = ['#8d929b', '#17181c', '#e9eaee', '#5b1f2a', '#1d3a5f', '#4a4f3a']
const GLOWS = ['#3d8bff', '#37e08b', '#ff3d6e', '#b56bff', '#ffb547', '#ffffff']

export function Looks({ rig }: { rig: Rig }) {
  const setCosmetics = useStore((s) => s.setCosmetics)
  const reset = useStore((s) => s.reset)
  const [copied, setCopied] = useState(false)
  const c = rig.cosmetics

  const share = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'My AI rig', url: location.href })
      } else {
        await navigator.clipboard.writeText(location.href)
        setCopied(true)
        setTimeout(() => setCopied(false), 1800)
      }
    } catch {
      /* cancelled */
    }
  }

  return (
    <section className="looks" aria-label="Customize">
      <div className="swatches" role="group" aria-label="Case color">
        <span>Case</span>
        {CASES.map((hex) => (
          <button
            key={hex}
            type="button"
            className={c.caseColor === hex ? 'sw on' : 'sw'}
            style={{ background: hex }}
            aria-label={`Case color ${hex}`}
            onClick={() => setCosmetics({ caseColor: hex })}
          />
        ))}
      </div>
      <div className="swatches" role="group" aria-label="Glow color">
        <span>Glow</span>
        {GLOWS.map((hex) => (
          <button
            key={hex}
            type="button"
            className={c.rgb && c.accent === hex ? 'sw on' : 'sw'}
            style={{ background: hex }}
            aria-label={`Glow color ${hex}`}
            onClick={() => setCosmetics({ accent: hex, rgb: true })}
          />
        ))}
        <button type="button" className={c.rgb ? 'sw off' : 'sw off on'} aria-label="Glow off" onClick={() => setCosmetics({ rgb: false })}>
          Off
        </button>
      </div>
      <div className="actions">
        <button type="button" className="btn" onClick={share}>
          {copied ? 'Link copied' : 'Share my rig'}
        </button>
        <button type="button" className="btn ghost" onClick={reset}>
          Start over
        </button>
      </div>
    </section>
  )
}
