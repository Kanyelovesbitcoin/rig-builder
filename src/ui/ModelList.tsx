import { useEffect, useMemo, useRef, useState } from 'react'
import { bestPicks, fixFor, isNew, type Fit } from '../logic/fit'
import type { Derived } from '../logic/rig'
import { formatTps } from '../logic/speed'
import { FRONTIER, MODELS } from '../logic/catalog'
import { size, waysToRun } from '../logic/getit'
import { jobWords, pickWords, wordsForUse } from '../logic/jobs'
import { paceWords, VERDICT_WORDS, wordsPerSec } from '../logic/words'
import { motion } from '../motion'
import type { FrontierEntry, ModelUse } from '../types'
import { GetIt } from './GetIt'
import { Word, type WordId } from './Word'
import './models.css'

const TABS: { id: ModelUse | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'chat', label: 'Chat' },
  { id: 'code', label: 'Code' },
  { id: 'image', label: 'Pictures' },
  { id: 'video', label: 'Video' },
  { id: 'voice', label: 'Voice' },
]

const RAM_NAME = { ddr4: 'regular memory (DDR4 RAM)', ddr5: 'regular memory (DDR5 RAM)', laptop: 'regular memory (RAM)' } as const

const isBig = (d: Derived) => d.level === 'server' || d.level === 'rack' || d.level === 'datacenter'
const thisComputer = (d: Derived) => (isBig(d) ? 'This setup' : 'This computer')

/** "0.42GB", "1.9GB", "23GB" for the speed breakdown */
function gbs(n: number) {
  return n >= 10 ? `${Math.round(n)}GB` : n >= 1 ? `${n.toFixed(1)}GB` : `${n.toFixed(2)}GB`
}

/** rows in the breakdown whose name is a hard word */
const ROW_WORD: Record<string, WordId> = { 'Each token': 'token', Version: 'version', 'Model size': 'parameters' }

/** Makes "regular memory (RAM)" in a sentence tappable */
function explainRam(text: string) {
  const [before, after] = text.split('regular memory (RAM)')
  if (after === undefined) return text
  return (
    <>
      {before}
      <Word id="ram">regular memory (RAM)</Word>
      {after}
    </>
  )
}

/** All the numbers, for people who want them */
function Workings({ fit, d }: { fit: Fit; d: Derived }) {
  const { model, variant, plan: p, tps } = fit
  const ramName = RAM_NAME[d.ramType]
  const rows: [string, React.ReactNode][] = []

  if (tps !== null) {
    rows.push(['Exact speed', `${formatTps(tps)} tokens a second. A token is a piece of a word, and about 4 of them make 3 words`])
    rows.push([
      'Measured',
      fit.measured ? (
        <>
          {formatTps(fit.measured.tokensPerSec)} tokens a second on a real {fit.measured.gpus > 1 ? `${fit.measured.gpus}x ` : ''}
          {fit.measured.hardwareName}.{' '}
          <a href={fit.measured.source} target="_blank" rel="noreferrer">
            See the run
          </a>
        </>
      ) : (
        "Nobody has posted a run of this exact setup yet, so this one's my estimate"
      ),
    ])
  }
  if (p && fit.longTps !== null) {
    rows.push(['Long chats', `About ${formatTps(fit.longTps)} tokens a second once a chat gets very long (32K tokens)`])
  }
  if (p && tps !== null) {
    const where =
      p.mode === 'unified'
        ? `${gbs(p.cardGB)} of the memory your computer shares`
        : p.mode === 'cpu'
          ? `${gbs(p.ramGB)} of ${ramName}, there's no graphics card`
          : p.mode === 'server'
            ? `${gbs(p.cardGB)} spread over the server's graphics cards`
            : p.ramGB > 0.05
              ? `${gbs(p.cardGB)} of graphics card memory and ${gbs(p.ramGB)} of ${ramName}`
              : `${gbs(p.cardGB)} of graphics card memory`
    const reads =
      p.mode === 'cpu'
        ? `all of it from ${ramName} at ${p.ramGBs} GB/s`
        : p.readRamGB > 0.005
          ? `${gbs(p.readCardGB)} from the card at ${p.cardGBs} GB/s, ${gbs(p.readRamGB)} from ${ramName} at ${p.ramGBs} GB/s`
          : `all of it from ${p.mode === 'unified' ? 'shared memory' : 'the card'} at ${p.cardGBs} GB/s`
    rows.push(['Memory it uses', where])
    rows.push(['Each token', `Reads ${gbs(p.readCardGB + p.readRamGB)}: ${reads}`])
    rows.push([
      'App',
      fit.pack
        ? `Basalt with the ${fit.pack.name} file. It keeps the parts a chat uses most on the card, and it writes more than one token at a time`
        : p.mode === 'experts'
          ? 'llama.cpp or LM Studio. This model is made of many small parts called experts. The app keeps the busy parts on the card and moves the rest to regular memory'
          : 'llama.cpp, LM Studio or Ollama',
    ])
  } else {
    rows.push(['Memory it needs', `About ${Math.ceil(fit.needGB)}GB for the ${fit.verdict === 'no' ? 'smallest version' : 'version I picked'}`])
  }
  rows.push(['Version', `${variant.quant}, ${size(variant.sizeGB)}. A version is the same model squeezed to a different size`])
  if (model.params) rows.push(['Model size', `${model.params}. The B means billions of numbers inside it. More is usually smarter and slower`])
  rows.push(['Made by', `${model.mine ? `Me (${model.maker} on Hugging Face)` : model.maker}${model.licence ? `, licence ${model.licence}` : ''}`])

  return (
    <details className="workings">
      <summary>How I worked this out</summary>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{ROW_WORD[k] ? <Word id={ROW_WORD[k]}>{k}</Word> : k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

// What the model "types" in the speed test, by main use
const SAMPLES: Partial<Record<ModelUse, string>> = {
  chat: "Sure, here's a simple plan for your week. Monday, film three short videos in one sitting so you're not starting cold every day. Tuesday, edit the best two and write the captions. Wednesday, post the strongest one in the morning and reply to every comment in the first hour, because that's when the app decides who else sees it. Thursday and Friday, repeat with the second clip and note which hook kept people watching.",
  code: `Here's a function that checks whether a model fits in memory:

function fits(modelGB, vramGB, ramGB) {
  const need = modelGB * 1.1 + 1.5
  if (need <= vramGB) return "runs great"
  if (need <= vramGB + ramGB * 0.75) return "runs slow"
  return "won't fit"
}

It adds about ten percent for working room plus a bit for the chat history.`,
  reasoning: "Let me work through this. The card has 24GB of memory. The model at the usual compression is about 20GB, and the chat history needs another 1 to 2GB on top. That's roughly 21 to 22GB, so it fits, but with only a little room to spare. If you want long chats or bigger documents, the next step up would be a second card or the smaller version of the model. So the answer is yes, it runs, just keep the chats short.",
  vision: "In this photo I can see a desk with two monitors, a mechanical keyboard with white keycaps, and a tall gray PC case with glass on the side. Inside the case there's one large graphics card with three fans and a white light strip. The cables are tidy and there's a small plant on the left. It looks like a setup for editing videos and running AI models at home.",
}

/** Rough tokens: short words are one, long words get split into chunks */
function toTokens(text: string): string[] {
  const out: string[] = []
  for (const w of text.match(/\s*\S+/g) ?? []) {
    if (w.trim().length <= 6) out.push(w)
    else for (let i = 0; i < w.length; i += 4) out.push(w.slice(i, i + 4))
  }
  return out
}

/** A little window where sample text appears at the model's real speed */
function TypingTest({ tps, use, measured }: { tps: number; use: ModelUse; measured: boolean }) {
  const tokens = useMemo(() => toTokens(SAMPLES[use] ?? SAMPLES.chat!), [use])
  const [shown, setShown] = useState(motion.still ? tokens.length : 0)
  const [run, setRun] = useState(0)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (motion.still) {
      setShown(tokens.length)
      return
    }
    setShown(0)
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const n = Math.min(tokens.length, Math.floor(((now - start) / 1000) * tps))
      setShown(n)
      if (n < tokens.length) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [tps, tokens, run])

  // keep the newest line in view, like a chat does
  useEffect(() => {
    if (box.current && !motion.still) box.current.scrollTop = box.current.scrollHeight
  }, [shown])

  const done = shown >= tokens.length
  return (
    <div className="typing">
      <p className="typing-label">
        <strong>{paceWords(tps)}</strong>
        <span>It types {wordsPerSec(tps)}</span>
      </p>
      <div ref={box} className={`typing-window${use === 'code' ? ' code' : ''}${motion.still ? ' still' : ''}`} aria-hidden="true">
        {tokens.slice(0, shown).join('')}
        {!done && <span className="caret" />}
      </div>
      <div className="typing-foot">
        <span>{measured ? 'Real speed, measured on this setup' : 'The speed is my estimate'}. The text is made up</span>
        {!motion.still && (
          <button type="button" className="replay" onClick={() => setRun((r) => r + 1)}>
            {done ? 'Watch again' : 'Start over'}
          </button>
        )}
      </div>
    </div>
  )
}

/** One plain sentence on why it got its verdict */
function why(fit: Fit, d: Derived): string {
  const { verdict, plan } = fit
  if (verdict === 'great') {
    if (isBig(d)) return fit.copies >= 50 ? `It fits. This setup could run ${fit.copies.toLocaleString('en-US')} copies at the same time` : 'It fits on this setup'
    if (d.unified) return plan?.tight ? 'It fits, but it fills most of your memory. Close your other apps first' : "It fits in your computer's memory"
    if (d.fastGB === 0) return "It's small enough to run without a graphics card"
    return 'All of it fits on your graphics card'
  }
  if (verdict === 'ram') return "It's too big for your graphics card alone, so it uses some of your regular memory (RAM) too. It still types at a good speed"
  if (verdict === 'slow') {
    if (d.unified) return 'It fills nearly all of your memory. It works, but everything else on your computer gets slow'
    if (d.fastGB === 0) return "You don't have a graphics card, so your main chip does all the work. It runs, just be patient"
    return "It's too big for your graphics card alone, so part of it sits in your regular memory (RAM). It works, just slower"
  }
  // too big: say exactly what is missing and what would fix it
  const fix = fixFor(fit.model, d)
  const short = `${thisComputer(d)} is about ${fit.shortGB}GB of memory short`
  if (!fix) return `${short}. Pick a smaller model for now`
  const speed = fix.fit.tps !== null ? `, at ${wordsPerSec(fix.fit.tps)}` : ''
  return d.unified
    ? `${short}. It would run on ${d.parts[0]?.vendor === 'apple' ? 'a Mac' : 'one'} like this with ${fix.gb}GB${speed}`
    : `${short}. With ${fix.gb}GB of regular memory (RAM) instead of ${d.slowGB}GB it would run${speed}`
}

function Chevron() {
  return (
    <svg className="chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Row({
  fit,
  fresh,
  d,
  lead,
  job,
  open,
  onToggle,
}: {
  fit: Fit
  fresh: boolean
  d: Derived
  /** the job this one was picked for, shown above the name */
  lead?: string
  /** what it's for, shown next to the speed */
  job?: string
  open: boolean
  onToggle: () => void
}) {
  const { model, verdict, tps } = fit
  const ways = useMemo(() => (open && verdict !== 'no' ? waysToRun(fit, d) : []), [open, fit, d, verdict])
  const notes = model.mineNotes
  const speed = verdict === 'no' ? `Needs ${fit.shortGB}GB more memory` : tps !== null ? wordsPerSec(tps) : null
  const bits = [job, speed].filter(Boolean)
  const bodyId = `about-${model.id}`

  return (
    <li id={`model-${model.id}`} className={`model ${verdict}${fresh ? ' fresh' : ''}${open ? ' open' : ''}`}>
      <button type="button" className="model-head" onClick={onToggle} aria-expanded={open} aria-controls={open ? bodyId : undefined}>
        <span className="model-main">
          {lead && <span className="model-lead">{lead}</span>}
          <span className="model-name">
            {model.name}
            {fresh ? <em>Unlocked</em> : isNew(model) && <em className="new">New</em>}
          </span>
          {model.mine && <span className="model-ask">{model.blurb}</span>}
          {bits.length > 0 && <span className="model-meta">{bits.join(' · ')}</span>}
        </span>
        <span className={`verdict ${verdict}`}>{VERDICT_WORDS[verdict]}</span>
        <Chevron />
      </button>
      {open && (
        <div className="model-body" id={bodyId}>
          {!notes && <p>{model.blurb}</p>}
          {notes && (
            <dl className="mine-notes">
              <div>
                <dt>Good at</dt>
                <dd>{notes.goodAt}</dd>
              </div>
              <div>
                <dt>Watch out</dt>
                <dd>{notes.watchOut}</dd>
              </div>
            </dl>
          )}
          <p className={`why ${verdict}`}>{explainRam(why(fit, d))}</p>
          {verdict !== 'no' && tps !== null && <TypingTest tps={tps} use={model.use[0]} measured={!!fit.measured} />}
          <GetIt ways={ways} />
          {notes && (
            <details className="more">
              <summary>How I tested it</summary>
              <p className="note">{notes.test}</p>
              <a className="step-link" href={`https://huggingface.co/${model.huggingface}`} target="_blank" rel="noreferrer">
                See all the scores
              </a>
            </details>
          )}
          <Workings fit={fit} d={d} />
        </div>
      )}
    </li>
  )
}

const FRONTIER_COPY = {
  rack: {
    lead: "You can't download these. They run on giant machines like this one, and you use them online",
    pill: 'Runs on this',
  },
  datacenter: {
    lead: "You can't download these. Giant halls like this one are where they get made",
    pill: 'Made here',
  },
} as const

function FrontierRow({ f, pill, locked }: { f: FrontierEntry; pill: string; locked: boolean }) {
  const [open, setOpen] = useState(false)
  const rival = MODELS.find((m) => m.id === f.openRival)
  return (
    <li className={`model frontier${locked ? ' no' : ''}${open ? ' open' : ''}`}>
      <button type="button" className="model-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="model-main">
          <span className="model-name">{f.name}</span>
          <span className="model-meta">You can only use it online</span>
        </span>
        <span className={`verdict ${locked ? 'no' : 'frontier'}`}>{pill}</span>
        <Chevron />
      </button>
      {open && (
        <div className="model-body">
          <p>{f.blurb}</p>
          {f.home && <p className="note">{f.home}</p>}
          <p className="note">Nobody outside {f.maker} knows its real size, so I can't tell you how much memory it needs</p>
          {rival && <p className="note">Closest one you can download: {rival.name}</p>}
        </div>
      )}
    </li>
  )
}

export function ModelList({ fits, d, rev }: { fits: Fit[]; d: Derived; rev: number }) {
  // two views: a short one with my models and my picks, and the whole list with search and filters
  const [all, setAll] = useState(false)
  const [tab, setTab] = useState<ModelUse | 'all'>('all')
  const [showLocked, setShowLocked] = useState(false)
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const panel = useRef<HTMLElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const showAll = useRef<HTMLButtonElement>(null)
  const picks = useMemo(() => bestPicks(fits), [fits])
  const mine = useMemo(() => fits.filter((f) => f.model.mine), [fits])
  const needle = q.trim().toLowerCase()
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const prev = useRef<Set<string> | null>(null)

  // flash the models an upgrade just unlocked
  useEffect(() => {
    const now = new Set(fits.filter((f) => f.verdict !== 'no').map((f) => f.model.id))
    if (prev.current) {
      const gained = [...now].filter((id) => !prev.current!.has(id))
      setFresh(new Set(gained))
      if (gained.length) {
        const t = setTimeout(() => setFresh(new Set()), 4000)
        prev.current = now
        return () => clearTimeout(t)
      }
    }
    prev.current = now
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev])

  const hit = (text: string) => needle.split(/\s+/).every((w) => text.toLowerCase().includes(w))
  const found = fits.filter(
    (f) =>
      (tab === 'all' || f.model.use.includes(tab)) &&
      (!needle || hit(`${f.model.name} ${f.model.maker} ${f.model.huggingface ?? ''} ${f.model.params} ${jobWords(f.model)} ${f.model.use.join(' ')} ${f.model.mine ? 'luke' : ''}`)),
  )
  const mineFound = found.filter((f) => f.model.mine)
  const runnable = found.filter((f) => !f.model.mine && f.verdict !== 'no')
  const locked = found.filter((f) => !f.model.mine && f.verdict === 'no')
  const frontier = FRONTIER.filter((f) => (tab === 'all' || f.use.includes(tab)) && (!needle || hit(`${f.name} ${f.maker}`)))
  const frontierCopy = d.level === 'rack' || d.level === 'datacenter' ? FRONTIER_COPY[d.level] : null
  const lockedCount = locked.length + (frontierCopy ? 0 : frontier.length)
  const lockedOpen = showLocked || needle.length > 0

  const count = { great: 0, ram: 0, slow: 0, no: 0 }
  for (const f of fits) count[f.verdict]++
  const canRun = fits.length - count.no

  /** top edge of the part of the list you can see: the panel itself, or below the pinned 3D view on phones */
  const visibleTop = () => {
    const stage = document.querySelector<HTMLElement>('.stage')
    if (stage && getComputedStyle(stage).position === 'sticky') return { phone: true, y: stage.getBoundingClientRect().height }
    return { phone: false, y: panel.current?.getBoundingClientRect().top ?? 0 }
  }
  const scrollBy = (top: number, smooth: boolean) => {
    const opts: ScrollToOptions = { top, behavior: smooth && !motion.still ? 'smooth' : 'auto' }
    if (visibleTop().phone) window.scrollBy(opts)
    else panel.current?.scrollBy(opts)
  }

  const toggle = (id: string) => setOpenId((o) => (o === id ? null : id))
  // opening one closes the last one, which can push the new one off the top. Bring it back
  useEffect(() => {
    const el = openId ? document.getElementById(`model-${openId}`) : null
    if (!el) return
    const off = el.getBoundingClientRect().top - visibleTop().y
    if (off < 0) scrollBy(off - 10, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])

  const swap = (next: boolean) => {
    setAll(next)
    setOpenId(null)
    if (!next) {
      setQ('')
      setTab('all')
      setShowLocked(false)
    }
  }
  // after swapping views, start at the top of the list with the keyboard in the right place
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    ;(all ? back : showAll).current?.focus({ preventScroll: true })
    if (panel.current) {
      const { phone, y } = visibleTop()
      if (phone) scrollBy(panel.current.getBoundingClientRect().top - y, false)
      else panel.current.scrollTop = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all])

  const row = (f: Fit, lead?: string) => (
    <Row
      key={f.model.id}
      fit={f}
      d={d}
      lead={lead}
      job={f.model.mine || lead ? undefined : wordsForUse(tab === 'all' ? f.model.use[0] : tab, f.model)}
      fresh={fresh.has(f.model.id)}
      open={openId === f.model.id}
      onToggle={() => toggle(f.model.id)}
    />
  )

  const mineGroup = (rows: Fit[]) => (
    <div className="mine">
      <h3>Models I made</h3>
      <p>I trained these two myself, and they're free</p>
      <ul className="model-list">{rows.map((f) => row(f))}</ul>
    </div>
  )

  const frontierGroup = frontierCopy && frontier.length > 0 && (
    <div className="frontier-group">
      <h3>Famous ones you can't download</h3>
      <p>{frontierCopy.lead}</p>
      <ul className="model-list">
        {frontier.map((f) => (
          <FrontierRow key={f.id} f={f} pill={frontierCopy.pill} locked={false} />
        ))}
      </ul>
    </div>
  )

  return (
    <section className="models" aria-label="What you can run" ref={panel}>
      <header className="models-head">
        <h2>What you can run</h2>
        <p className="models-sum">
          {thisComputer(d)} can run <strong>{canRun}</strong> of {fits.length} <Word id="ai-model">AI models</Word>
        </p>
        <ul className="tally" aria-label="How they run">
          {(['great', 'ram', 'slow', 'no'] as const)
            .filter((v) => count[v] > 0)
            .map((v) => (
              <li key={v} className={v}>
                {count[v]} {VERDICT_WORDS[v].replace(/^Runs /, '').toLowerCase()}
              </li>
            ))}
        </ul>
        <div aria-live="polite">{fresh.size > 0 && <div className="unlock-toast">+{fresh.size} unlocked</div>}</div>
      </header>

      {!all && (
        <>
          <p className="tap-hint">Tap a model to see how fast it is and how to get it</p>
          {mineGroup(mine)}
          {picks.length > 0 && (
            <div className="best">
              <h3>My pick for each job</h3>
              <ul className="model-list">{picks.map((p) => row(p.fit, pickWords(p)))}</ul>
            </div>
          )}
          {frontierGroup}
          <button type="button" ref={showAll} className="show-all" onClick={() => swap(true)}>
            Show all {fits.length} models
          </button>
        </>
      )}

      {all && (
        <>
          <button type="button" ref={back} className="back" onClick={() => swap(false)}>
            Back to the short list
          </button>
          <div className="model-search">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Type a model's name"
              aria-label="Search models by name"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="tabs" role="group" aria-label="What do you want it for">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tab === t.id}
                className={tab === t.id ? 'tab on' : 'tab'}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {mineFound.length > 0 && mineGroup(mineFound)}
          {frontierGroup}

          <ul className="model-list">
            {runnable.map((f) => row(f))}
            {runnable.length === 0 && mineFound.length === 0 && !(frontierGroup && needle) && (
              <li className="empty">
                {needle
                  ? locked.length > 0
                    ? "I found it, but this computer can't run it. Tap it to see why"
                    : frontier.length > 0
                      ? "You can't download that one. It only works online"
                      : "I don't have a model with that name. Check the spelling or try a shorter word"
                  : 'Nothing here fits yet. Add a part under the 3D view and watch this list grow'}
              </li>
            )}
          </ul>

          {lockedCount > 0 && (
            <>
              {!needle && (
                <button type="button" className="locked-toggle" onClick={() => setShowLocked((s) => !s)} aria-expanded={lockedOpen}>
                  {lockedOpen ? 'Hide' : 'Show'} the {lockedCount} it can't run
                </button>
              )}
              {lockedOpen && (
                <ul className="model-list locked">
                  {locked.map((f) => row(f))}
                  {!frontierCopy && frontier.map((f) => <FrontierRow key={f.id} f={f} pill="Online only" locked />)}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
