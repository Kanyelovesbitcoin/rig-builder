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
import { BUDGETS, upgradePrompt } from '../logic/prompt'
import { useStore } from '../store'
import { setSpin, useSpin } from '../motion'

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
  const setRam = useStore((s) => s.setRam)
  const setFans = useStore((s) => s.setFans)
  if (rig.base !== 'desktop') return null
  const rams = [...new Set([8, 16, 32, 64, 128, 256, 512, rig.ramGB])].sort((a, b) => a - b)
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
      <select className="part pick" aria-label="System RAM" value={rig.ramGB} onChange={(e) => setRam(Number(e.target.value))}>
        {rams.map((gb) => (
          <option key={gb} value={gb}>
            {gb}GB RAM
          </option>
        ))}
      </select>
      <select className="part pick" aria-label="Case fans" value={rig.fans} onChange={(e) => setFans(Number(e.target.value))}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
          <option key={n} value={n}>
            {n} {n === 1 ? 'fan' : 'fans'}
          </option>
        ))}
      </select>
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
      <UpgradePrompt rig={rig} d={d} />
    </section>
  )
}

function UpgradePrompt({ rig, d }: { rig: Rig; d: Derived }) {
  const [budget, setBudget] = useState<string>(BUDGETS[1])
  const [copied, setCopied] = useState(false)
  const text = useMemo(() => upgradePrompt(rig, d, budget), [rig, d, budget])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="prompt">
      <div className="prompt-head">
        <h3>Upgrade prompt</h3>
        <p>Built from this rig. Paste it into any AI and get a buying plan</p>
      </div>
      <div className="prompt-row">
        <div className="seg" role="group" aria-label="Budget">
          {BUDGETS.map((b) => (
            <button key={b} type="button" className={b === budget ? 'on' : ''} aria-pressed={b === budget} onClick={() => setBudget(b)}>
              {b}
            </button>
          ))}
        </div>
        <button type="button" className="btn" onClick={copy}>
          {copied ? 'Copied' : 'Copy prompt'}
        </button>
      </div>
      <details>
        <summary>Read it first</summary>
        <pre>{text}</pre>
      </details>
      <span className="sr-only" aria-live="polite">
        {copied ? 'Prompt copied' : ''}
      </span>
    </div>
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

// ---------- Turntable play / pause ----------

export function SpinToggle() {
  const spin = useSpin()
  return (
    <button
      type="button"
      className="spin-toggle"
      aria-pressed={!spin}
      aria-label={spin ? 'Pause the spinning rig' : 'Spin the rig'}
      onClick={() => setSpin(!spin)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        {spin ? (
          <path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z" fill="currentColor" />
        ) : (
          <path d="M5 2.8v10.4L13.2 8z" fill="currentColor" />
        )}
      </svg>
      {spin ? 'Pause' : 'Spin'}
    </button>
  )
}
