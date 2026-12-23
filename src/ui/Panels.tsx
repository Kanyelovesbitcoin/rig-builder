import { useEffect, useMemo, useState } from 'react'
import { MODELS, tier } from '../logic/catalog'
import { countGreat, countRunnable, fitModel, type Fit } from '../logic/fit'
import {
  derive,
  MAX_RACKS_DRAWN,
  memorySizes,
  nearestStop,
  sameMachine,
  START_RIG,
  stops,
  upgradesFor,
  type Derived,
  type Rig,
} from '../logic/rig'
import { plainFacts, type PlainFact } from '../logic/plain'
import { BUDGETS, upgradePrompt } from '../logic/prompt'
import { rigLink, useStore } from '../store'
import { motion, setSpin, useSpin } from '../motion'
import { buildCard, isPrivate } from '../share/card'
import { Word, type WordId } from './Word'

// ---------- Whose computer is on screen ----------

type Mode = 'mine' | 'trying' | 'shared' | 'example'

function useMode(rig: Rig): Mode {
  const home = useStore((s) => s.home)
  const shared = useStore((s) => s.shared)
  if (home && sameMachine(home, rig)) return 'mine'
  if (shared) return 'shared'
  return home || !sameMachine(rig, START_RIG) ? 'trying' : 'example'
}

const MODE_LABEL: Record<Mode, string> = {
  mine: 'Your computer',
  trying: 'Trying out',
  shared: 'Someone shared this',
  example: 'Example computer',
}

/**
 * One line that says whose computer this is, with the way back to your own. It stays at the top
 * while you scroll, so trying an upgrade further down shows what it did right away
 */
export function WhoseRig({ rig, d, fits }: { rig: Rig; d: Derived; fits: Fit[] }) {
  const mode = useMode(rig)
  const home = useStore((s) => s.home)
  const goHome = useStore((s) => s.goHome)
  const claim = useStore((s) => s.claim)
  const openStart = useStore((s) => s.openStart)
  if (mode === 'mine') return null
  const canClaim = mode !== 'example' && rig.base !== 'scale'
  const runs = fits.filter((f) => f.verdict !== 'no').length
  return (
    <div className={`whose ${mode}`}>
      <p role="status">
        {mode === 'example' ? (
          'This is only an example'
        ) : (
          <>
            {mode === 'shared' ? 'Shared with you: ' : 'Trying out '}
            <b>{d.title}</b>
            <span>
              {' '}
              Runs {runs} of {fits.length}
            </span>
          </>
        )}
      </p>
      <div>
        {home ? (
          <button type="button" className="go small" onClick={goHome}>
            Back to my computer
          </button>
        ) : (
          <button type="button" className="go small" onClick={() => openStart()}>
            Set up my computer
          </button>
        )}
        {canClaim && (
          <button type="button" className="quiet" onClick={claim}>
            This is mine
          </button>
        )}
      </div>
    </div>
  )
}

/** The way back into the first step. Until there's a computer, the line under the header has that button */
export function ChangeComputer() {
  const home = useStore((s) => s.home)
  const openStart = useStore((s) => s.openStart)
  if (!home) return null
  return (
    <button type="button" className="ghost" onClick={() => openStart()}>
      Change my computer
    </button>
  )
}

// ---------- Name and answer, over the 3D view ----------

export function RigTitle({ rig, d, fits }: { rig: Rig; d: Derived; fits: Fit[] }) {
  const mode = useMode(rig)
  const count = (v: Fit['verdict']) => fits.filter((f) => f.verdict === v).length
  const runs = fits.length - count('no')
  return (
    <div className="stats">
      <p className="stats-who">{MODE_LABEL[mode]}</p>
      <h1 className="rig-title" id="rig-title" tabIndex={-1}>
        {d.title}
      </h1>
      <p className="stats-answer">
        Runs <b>{runs}</b> of the {fits.length} AI models on my list
      </p>
      {d.racks > MAX_RACKS_DRAWN && (
        <p className="stats-note">
          Showing {MAX_RACKS_DRAWN.toLocaleString('en-US')} of {d.racks.toLocaleString('en-US')} racks
        </p>
      )}
    </div>
  )
}

/** One card on its own, or the whole PC around it */
export function ViewSwitch({ rig, d }: { rig: Rig; d: Derived }) {
  const set = useStore((s) => s.edit)
  if (rig.base !== 'desktop' || d.parts.length !== 1) return null
  return (
    <div className="switch loadout" role="group" aria-label="What to show">
      {(['part', 'rig'] as const).map((v) => (
        <button key={v} type="button" aria-pressed={rig.view === v} onClick={() => set((r) => ({ ...r, view: v }))}>
          {v === 'part' ? 'Just the card' : 'Whole PC'}
        </button>
      ))}
    </div>
  )
}

// ---------- The numbers, with what they mean ----------

/** the hard word behind each number's name */
const factWord = (id: PlainFact['id'], d: Derived): WordId | null =>
  id === 'fast' ? (d.unified || d.level === 'server' || d.level === 'rack' || d.level === 'datacenter' ? null : 'vram') : id === 'ram' ? (d.unified ? 'shared-memory' : 'ram') : id === 'power' ? 'watts' : 'server'

export function Facts({ rig, d }: { rig: Rig; d: Derived }) {
  const mode = useMode(rig)
  const guessed = useStore((s) => s.guessed)
  const openStart = useStore((s) => s.openStart)
  const facts = plainFacts(rig, d)
  const mine = mode === 'mine'
  return (
    <section className="facts" aria-label="What's inside">
      <dl>
        {facts.map((f) => {
          const isGuess = mine && ((f.id === 'ram' && guessed.includes('ram')) || (guessed.includes('card') && (f.id === 'fast' || (d.unified && f.id === 'ram'))))
          const word = factWord(f.id, d)
          return (
            <div key={f.id}>
              <dt>{word ? <Word id={word}>{f.label}</Word> : f.label}</dt>
              <dd>
                <b>{f.value}</b>
                {(f.id === 'ram' || isGuess) && (
                  <button type="button" className={isGuess ? 'quiet guess' : 'quiet'} onClick={() => openStart(f.id === 'ram' ? 'ram' : 'home')}>
                    {isGuess ? 'My guess, fix it' : 'Change'}
                    <span className="sr-only"> ({f.label})</span>
                  </button>
                )}
                <span>{f.means}</span>
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}

// ---------- Upgrades ----------

export function Upgrades({ rig, d }: { rig: Rig; d: Derived }) {
  const set = useStore((s) => s.set)
  const [all, setAll] = useState(false)
  const cards = useMemo(() => {
    const well = countGreat(d)
    const any = countRunnable(d)
    return upgradesFor(rig)
      .filter((u) => !u.tucked)
      .map((u) => {
        const next = derive(u.apply(rig))
        return { ...u, well: countGreat(next) - well, any: countRunnable(next) - any }
      })
  }, [rig, d])
  const shown = all ? cards : cards.slice(0, 3)

  return (
    <section className="ups" aria-labelledby="ups-title">
      <h2 id="ups-title">Ways to make it stronger</h2>
      <p className="sub">
        {cards.length ? 'Tap one to try it. Nothing gets bought, and you can always go back' : "This is as big as it gets. There's nothing left to add"}
      </p>
      <div className="up-cards">
        {shown.map((u) => (
          <button type="button" key={u.id} className="up" onClick={() => set(u.apply)}>
            <b>{u.title}</b>
            <span>{u.sub}</span>
            <GainLine well={u.well} any={u.any} view={u.id === 'build-pc'} />
          </button>
        ))}
      </div>
      {cards.length > 3 && (
        <button type="button" className="quiet" aria-expanded={all} onClick={() => setAll((a) => !a)}>
          {all ? 'Show fewer' : `Show ${cards.length - 3} more`}
        </button>
      )}
      <ChangeParts rig={rig} d={d} />
      <BuyingHelp rig={rig} d={d} />
    </section>
  )
}

function GainLine({ well, any, view }: { well: number; any: number; view: boolean }) {
  if (view) return null
  if (well > 0)
    return (
      <em>
        {well} more {well === 1 ? 'model runs' : 'models run'} great or well
      </em>
    )
  if (any > 0)
    return (
      <em className="slow">
        {any} more {any === 1 ? 'model runs' : 'models run'}, but slow
      </em>
    )
  return <em className="none">No new models from this alone</em>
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

// ---------- Every knob, for people who know their parts ----------

function ChangeParts({ rig, d }: { rig: Rig; d: Derived }) {
  const removeGpu = useStore((s) => s.removeGpu)
  const setRam = useStore((s) => s.setRam)
  const setFans = useStore((s) => s.setFans)
  const setRamType = useStore((s) => s.setRamType)
  const setBasalt = useStore((s) => s.setBasalt)
  const [open, setOpen] = useState(false)
  const faster = useMemo(
    () => (open && d.basaltReady && !d.basalt ? speedup(d, derive({ ...rig, engine: 'basalt' })) : 0),
    [open, rig, d],
  )
  if (rig.base === 'scale') return null

  const machine = d.unified ? d.parts[0] : undefined
  const rams = machine ? memorySizes(machine) : [...new Set([4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 512])]
  if (!rams.includes(rig.ramGB)) rams.push(rig.ramGB)
  rams.sort((a, b) => a - b)

  return (
    <details className="fold" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Change the parts
        <small>For when you know what's inside</small>
      </summary>
      <div className="knobs">
        {rig.base === 'desktop' && d.parts.length > 0 && (
          <div className="knob">
            <h3>{d.parts.length > 1 ? 'Graphics cards' : 'Graphics card'}</h3>
            <ul>
              {d.parts.map((p, i) => (
                <li key={`${p.id}-${i}`}>
                  {p.name}
                  <button type="button" className="quiet" aria-label={`Remove ${p.name}`} onClick={() => removeGpu(i)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <label className="knob">
          <h3>{machine ? 'Memory' : 'Regular memory (RAM)'}</h3>
          <select value={rig.ramGB} onChange={(e) => setRam(Number(e.target.value))}>
            {rams.map((gb) => (
              <option key={gb} value={gb}>
                {gb} GB
              </option>
            ))}
          </select>
        </label>
        {rig.base === 'desktop' && (
          <>
            <div className="knob">
              <h3>
                <Word id="ram-type">Kind of memory</Word>
              </h3>
              <p>DDR5 is newer and faster. Not sure? Leave it, I guess it from the age of your card</p>
              <div className="switch" role="group" aria-label="Kind of memory">
                {(['ddr4', 'ddr5'] as const).map((t) => (
                  <button key={t} type="button" aria-pressed={d.ramType === t} onClick={() => setRamType(t)}>
                    {t.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <label className="knob">
              <h3>Fans in the case</h3>
              <p>These only change how the 3D PC looks</p>
              <select value={rig.fans} onChange={(e) => setFans(Number(e.target.value))}>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'fan' : 'fans'}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {d.basaltReady && (
          <div className="knob">
            <h3>
              <Word id="basalt">Basalt</Word>
            </h3>
            <p>
              A free program that runs some big models faster on newer NVIDIA cards. It takes more setup, so leave it off if you're new
              {faster >= 1.5 ? `. On this rig it can be up to ${Math.round(faster)} times faster, by my estimate` : ''}
            </p>
            <div className="switch" role="group" aria-label="Basalt">
              {[false, true].map((on) => (
                <button key={String(on)} type="button" aria-pressed={d.basalt === on} onClick={() => setBasalt(on)}>
                  {on ? 'On' : 'Off'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </details>
  )
}

// ---------- A message to paste into any AI ----------

function BuyingHelp({ rig, d }: { rig: Rig; d: Derived }) {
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
    <details className="fold">
      <summary>
        Help me choose what to buy
        <small>A message to paste into any AI chat</small>
      </summary>
      <div className="buying">
        <p>How much do you want to spend?</p>
        <div className="pills" role="group" aria-label="Budget">
          {BUDGETS.map((b) => (
            <button key={b} type="button" className={b === budget ? 'pill on' : 'pill'} aria-pressed={b === budget} onClick={() => setBudget(b)}>
              {b}
            </button>
          ))}
        </div>
        <p>I wrote a message about this computer. Copy it, paste it into any AI chat, and it helps you plan what to buy</p>
        <button type="button" className="go small" onClick={copy}>
          {copied ? 'Copied, now paste it' : 'Copy the message'}
        </button>
        <details className="peek">
          <summary>Read it first</summary>
          <pre tabIndex={0}>{text}</pre>
        </details>
        <span className="sr-only" aria-live="polite">
          {copied ? 'Message copied' : ''}
        </span>
      </div>
    </details>
  )
}

// ---------- The ladder: from a small laptop to a giant data center ----------

const LEVEL_WORD: Partial<Record<Derived['level'], WordId>> = { server: 'server', rack: 'rack', datacenter: 'data-center' }

export function Ladder({ rig, d }: { rig: Rig; d: Derived }) {
  const goToStop = useStore((s) => s.goToStop)
  const list = stops()
  const at = useMemo(() => nearestStop(rig), [rig])
  const info = tier(d.level)
  const fact = info.facts[Math.floor(d.totalGB) % info.facts.length]

  return (
    <section className="climb" aria-labelledby="climb-title">
      <h2 id="climb-title">What if it was way bigger?</h2>
      <p className="sub">Slide to go from a small laptop to a building full of AI computers</p>
      <input
        type="range"
        min={0}
        max={list.length - 1}
        step={1}
        value={at}
        onChange={(e) => goToStop(Number(e.target.value))}
        aria-label="Size of the computer"
        aria-valuetext={list[at].label}
        style={{ '--fill': `${(at / (list.length - 1)) * 100}%` } as React.CSSProperties}
      />
      <p className="climb-now">
        <b>
          Level {d.levelIndex + 1} of 6: {LEVEL_WORD[d.level] ? <Word id={LEVEL_WORD[d.level]!}>{info.label}</Word> : info.label}
        </b>
        <span>Closest stop: {list[at].label}</span>
      </p>
      <p className="climb-fact">
        <b>For example</b> {info.example}
      </p>
      <p className="climb-fact">
        <b>Fun fact</b> {fact}
      </p>
    </section>
  )
}

// ---------- Looks + share ----------

const CASES: [string, string][] = [
  ['#8d929b', 'Gray'],
  ['#17181c', 'Black'],
  ['#e9eaee', 'White'],
  ['#5b1f2a', 'Dark red'],
  ['#1d3a5f', 'Navy blue'],
  ['#4a4f3a', 'Olive green'],
]
const GLOWS: [string, string][] = [
  ['#3d8bff', 'Blue'],
  ['#37e08b', 'Green'],
  ['#ff3d6e', 'Pink'],
  ['#b56bff', 'Purple'],
  ['#ffb547', 'Orange'],
  ['#ffffff', 'White'],
]

/** The link without the protocol, for printing on the card */
const shortLink = () => `${location.host}${location.pathname === '/' ? '' : location.pathname}`

export function Looks({ rig }: { rig: Rig }) {
  const setCosmetics = useStore((s) => s.setCosmetics)
  const reset = useStore((s) => s.reset)
  const [copied, setCopied] = useState(false)
  const [card, setCard] = useState<{ url: string; file: File } | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const c = rig.cosmetics
  const d = useMemo(() => derive(rig), [rig])

  // a new rig means a new card
  useEffect(() => {
    setCard(null)
    setFailed(false)
  }, [rig])
  useEffect(() => () => void (card && URL.revokeObjectURL(card.url)), [card])

  const make = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const blob = await buildCard(rig, d, shortLink())
      setCard({ url: URL.createObjectURL(blob), file: new File([blob], 'my-ai-rig.png', { type: 'image/png' }) })
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  // a link to a copy running on this computer opens for nobody else
  const local = isPrivate(location.host) || location.protocol === 'file:'
  const canShareFile = !!card && typeof navigator.canShare === 'function' && navigator.canShare({ files: [card.file] })

  const shareCard = async () => {
    if (!card) return
    const url = rigLink(rig)
    try {
      // some apps drop the url when there's a picture, so it goes in the text too
      await navigator.share(
        local ? { files: [card.file], title: 'My AI rig' } : { files: [card.file], title: 'My AI rig', text: `See what your computer can run ${url}`, url },
      )
    } catch {
      /* cancelled */
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(rigLink(rig))
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard blocked, the address bar has the same link */
    }
  }

  return (
    <section className="style" id="looks" aria-labelledby="looks-title">
      <h2 id="looks-title">Make it yours</h2>
      <div className="paint" role="group" aria-label="Color of the computer">
        <span>Color</span>
        <div>
          {CASES.map(([hex, name]) => (
            <button key={hex} type="button" className="dot" aria-pressed={c.caseColor === hex} aria-label={name} title={name} onClick={() => setCosmetics({ caseColor: hex })}>
              <i style={{ background: hex }} />
            </button>
          ))}
        </div>
      </div>
      <div className="paint" role="group" aria-label="Color of the lights">
        <span>Lights</span>
        <div>
          {GLOWS.map(([hex, name]) => (
            <button key={hex} type="button" className="dot" aria-pressed={c.rgb && c.accent === hex} aria-label={name} title={name} onClick={() => setCosmetics({ accent: hex, rgb: true })}>
              <i style={{ background: hex }} />
            </button>
          ))}
          <button type="button" className="dot off" aria-pressed={!c.rgb} aria-label="Lights off" onClick={() => setCosmetics({ rgb: false })}>
            Off
          </button>
        </div>
      </div>
      {card ? (
        <div className="shared-card">
          <img src={card.url} width={1080} height={1920} alt={`Share card for ${d.title}: the rig, its memory and my top picks`} />
          <div className="row">
            {canShareFile && (
              <button type="button" className="go small" onClick={shareCard}>
                Share
              </button>
            )}
            <a className={canShareFile ? 'ghost' : 'go small'} href={card.url} download="my-ai-rig.png">
              Save the picture
            </a>
            {!local && (
              <button type="button" className="ghost" onClick={copyLink}>
                {copied ? 'Link copied' : 'Copy the link'}
              </button>
            )}
            <button type="button" className="quiet" onClick={() => setCard(null)}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <div className="row">
          <button type="button" className="go small" onClick={make} disabled={busy}>
            {busy ? 'Making your picture' : 'Share my rig'}
          </button>
          <button type="button" className="quiet" onClick={reset}>
            Start over
          </button>
        </div>
      )}
      {failed && <p className="sub">The picture didn't come out. Wait for the 3D rig to show up, then tap Share my rig again</p>}
      <span className="sr-only" aria-live="polite">
        {card ? 'Your picture is ready' : copied ? 'Link copied' : ''}
      </span>
    </section>
  )
}

// ---------- Buttons on the 3D view ----------

export function StageButtons() {
  const spin = useSpin()
  const toLooks = () => {
    const el = document.getElementById('looks')
    el?.scrollIntoView({ behavior: motion.still ? 'auto' : 'smooth', block: 'center' })
    el?.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true })
  }
  return (
    <div className="stage-buttons">
      <button type="button" aria-label={spin ? 'Pause the spinning' : 'Spin it'} title={spin ? 'Pause' : 'Spin'} onClick={() => setSpin(!spin)}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d={spin ? 'M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z' : 'M5 2.8v10.4L13.2 8z'} fill="currentColor" />
        </svg>
        <span>{spin ? 'Pause' : 'Spin'}</span>
      </button>
      <button type="button" aria-label="Share this rig" title="Share" onClick={toLooks}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1.8 4.7 5.1l1.1 1.1 1.4-1.4v5.7h1.6V4.8l1.4 1.4 1.1-1.1zM3 8.5v5.2h10V8.5h-1.6v3.6H4.6V8.5z" fill="currentColor" />
        </svg>
        <span>Share</span>
      </button>
    </div>
  )
}
