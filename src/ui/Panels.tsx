import { useEffect, useMemo, useState } from 'react'
import { LEVEL_ORDER, MODELS, tier } from '../logic/catalog'
import { countGreat, fitModel } from '../logic/fit'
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
import { buildCard } from '../share/card'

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
  const setRamType = useStore((s) => s.setRamType)
  const setBasalt = useStore((s) => s.setBasalt)
  const basaltChip = d.basalt && (
    <span className="part engine">
      Basalt on
      <button type="button" aria-label="Turn Basalt off" onClick={() => setBasalt(false)}>
        ×
      </button>
    </span>
  )
  if (rig.base !== 'desktop')
    return basaltChip ? (
      <section className="loadout" aria-label="Parts">
        {basaltChip}
      </section>
    ) : null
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
      <span className="seg" role="group" aria-label="RAM type">
        {(['ddr4', 'ddr5'] as const).map((t) => (
          <button key={t} type="button" className={d.ramType === t ? 'on' : ''} aria-pressed={d.ramType === t} onClick={() => setRamType(t)}>
            {t.toUpperCase()}
          </button>
        ))}
      </span>
      {basaltChip}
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
    return upgradesFor(rig).map((u) => {
      const next = derive(u.apply(rig))
      return { ...u, gain: countGreat(next) - base, faster: u.id === 'basalt' ? speedup(d, next) : 0 }
    })
  }, [rig, d])

  return (
    <section className="upgrades" aria-label="Upgrades">
      <h2>Upgrades</h2>
      <div className="cards">
        {cards.map((u) => (
          <button type="button" key={u.id} className="card" onClick={() => set(u.apply)}>
            <span className="card-title">{u.title}</span>
            <span className="card-sub">{u.sub}</span>
            {(u.gain > 0 || u.faster >= 1.5) && (
              <span className="card-gain">
                {[u.gain > 0 ? `+${u.gain} model${u.gain === 1 ? '' : 's'}` : '', u.faster >= 1.5 ? `up to ${Math.round(u.faster)}x faster` : ''].filter(Boolean).join(', ')}
              </span>
            )}
          </button>
        ))}
      </div>
      <UpgradePrompt rig={rig} d={d} />
    </section>
  )
}

/** Biggest speed jump among the models that run on both rigs (Basalt mostly speeds up the big MoE ones) */
function speedup(before: Derived, after: Derived): number {
  let best = 0
  for (const m of MODELS) {
    if (!m.basalt?.length) continue
    const a = fitModel(m, before)
    const b = fitModel(m, after)
    if (a.tps && b.tps && a.verdict !== 'no' && b.verdict !== 'no') best = Math.max(best, b.tps / a.tps)
  }
  return best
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

/** The link without the protocol, for printing on the card */
const shortLink = () => `${location.host}${location.pathname === '/' ? '' : location.pathname}`

export function Looks({ rig }: { rig: Rig }) {
  const setCosmetics = useStore((s) => s.setCosmetics)
  const reset = useStore((s) => s.reset)
  const [copied, setCopied] = useState(false)
  const [card, setCard] = useState<{ url: string; file: File } | null>(null)
  const [busy, setBusy] = useState(false)
  const c = rig.cosmetics
  const d = useMemo(() => derive(rig), [rig])

  // a new rig means a new card
  useEffect(() => setCard(null), [rig])
  useEffect(() => () => void (card && URL.revokeObjectURL(card.url)), [card])

  const make = async () => {
    setBusy(true)
    try {
      const blob = await buildCard(rig, d, shortLink())
      setCard({ url: URL.createObjectURL(blob), file: new File([blob], 'my-ai-rig.png', { type: 'image/png' }) })
    } finally {
      setBusy(false)
    }
  }

  const canShareFile = !!card && typeof navigator.canShare === 'function' && navigator.canShare({ files: [card.file] })

  const shareCard = async () => {
    if (!card) return
    try {
      // some apps drop the url when there's a picture, so it goes in the text too
      await navigator.share({ files: [card.file], title: 'My AI rig', text: `See what your computer can run ${location.href}`, url: location.href })
    } catch {
      /* cancelled */
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard blocked, the address bar has the same link */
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
      {card ? (
        <div className="share">
          <img src={card.url} width={1080} height={1920} alt={`Share card for ${d.title}: the rig, its memory and my top picks`} />
          <div className="actions">
            {canShareFile && (
              <button type="button" className="btn" onClick={shareCard}>
                Share
              </button>
            )}
            <a className={canShareFile ? 'btn ghost' : 'btn'} href={card.url} download="my-ai-rig.png">
              Save image
            </a>
            <button type="button" className="btn ghost" onClick={copyLink}>
              {copied ? 'Link copied' : 'Copy link'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setCard(null)}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button type="button" className="btn" onClick={make} disabled={busy}>
            {busy ? 'Making your card' : 'Share my rig'}
          </button>
          <button type="button" className="btn ghost" onClick={reset}>
            Start over
          </button>
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {card ? 'Your share card is ready' : copied ? 'Link copied' : ''}
      </span>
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
