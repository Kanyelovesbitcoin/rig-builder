import { useEffect, useMemo, useRef, useState } from 'react'
import { bestPicks, isNew, type Fit } from '../logic/fit'
import type { Derived } from '../logic/rig'
import { formatTps, speedWord } from '../logic/speed'
import { FRONTIER, MODELS } from '../logic/catalog'
import { motion } from '../motion'
import type { FrontierEntry, ModelUse } from '../types'

const TABS: { id: ModelUse | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'chat', label: 'Chat' },
  { id: 'code', label: 'Code' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Video' },
  { id: 'voice', label: 'Voice' },
]

const VERDICT_LABEL = { great: 'Runs great', ram: 'Runs great with RAM', slow: 'Runs slow', no: "Won't fit" } as const

const RAM_NAME = { ddr4: 'DDR4', ddr5: 'DDR5', laptop: 'laptop RAM' } as const
const BASALT_URL = 'https://github.com/jesdga95/basalt'

/** "0.42GB", "1.9GB", "23GB" for the speed breakdown */
function gbs(n: number) {
  return n >= 10 ? `${Math.round(n)}GB` : n >= 1 ? `${n.toFixed(1)}GB` : `${n.toFixed(2)}GB`
}

/** The commands to get it running: Basalt packs, llama.cpp when it leans on RAM, Ollama otherwise */
function commandFor(fit: Fit): { lines: string[]; note?: string; link?: { href: string; text: string } } | null {
  const { model, variant, plan, pack } = fit
  if (pack?.file) {
    return {
      lines: [`hf download ${pack.repo} ${pack.file} --local-dir models`, `bin/basalt serve models/${pack.file}`],
      note: 'Basalt runs on Windows and Linux with an RTX 50 card',
      link: { href: BASALT_URL, text: 'Get Basalt' },
    }
  }
  const gguf = model.huggingface && /gguf/i.test(model.huggingface)
  const leans = plan && (plan.mode === 'experts' || plan.mode === 'layers' || plan.ramGB > 0)
  if (leans && gguf) {
    const table = variant.tableGB && plan.ramGB > 0 ? ' -ot per_layer_token_embd=CPU' : ''
    return {
      lines: [`llama-server -hf ${model.huggingface}:${variant.quant}${table}`],
      note: "llama.cpp works out what stays on the card and what goes to RAM by itself. Plain Ollama is often about half as fast here",
    }
  }
  if (model.ollama) return { lines: [`ollama pull ${model.ollama}`] }
  return null
}

function Workings({ fit, d }: { fit: Fit; d: Derived }) {
  const p = fit.plan
  if (!p || fit.tps === null) return null
  const ramName = RAM_NAME[d.ramType]
  const per = p.readCardGB + p.readRamGB
  const where =
    p.mode === 'unified'
      ? `${gbs(p.cardGB)} of shared memory`
      : p.mode === 'cpu'
        ? `${gbs(p.ramGB)} in ${ramName}, there's no graphics card`
        : p.mode === 'server'
          ? `${gbs(p.cardGB)} spread over the server's GPUs`
          : p.ramGB > 0.05
            ? `${gbs(p.cardGB)} on the card, ${gbs(p.ramGB)} in ${ramName}`
            : `${gbs(p.cardGB)} on the card`
  const reads =
    p.mode === 'cpu'
      ? `all of it from ${ramName} at ${p.ramGBs} GB/s`
      : p.readRamGB > 0.005
        ? `${gbs(p.readCardGB)} from the card at ${p.cardGBs} GB/s, ${gbs(p.readRamGB)} from ${ramName} at ${p.ramGBs} GB/s`
        : `all of it from ${p.mode === 'unified' ? 'shared memory' : 'the card'} at ${p.cardGBs} GB/s`
  const engine = fit.pack
    ? `Basalt with the ${fit.pack.name} pack. It keeps the experts a chat uses most on the card, and drafting is on, so it writes more than one token per pass`
    : p.mode === 'experts'
      ? "llama.cpp or LM Studio. They keep attention on the card and only move experts to RAM, and each token only touches a few experts"
      : 'llama.cpp, LM Studio or Ollama'
  return (
    <details className="workings">
      <summary>How I worked this out</summary>
      <dl>
        <div>
          <dt>Memory</dt>
          <dd>{where}</dd>
        </div>
        <div>
          <dt>Each token</dt>
          <dd>
            Reads {gbs(per)}: {reads}
          </dd>
        </div>
        <div>
          <dt>Engine</dt>
          <dd>{engine}</dd>
        </div>
        {fit.longTps !== null && (
          <div>
            <dt>Long chats</dt>
            <dd>About {formatTps(fit.longTps)} tokens a second once a chat reaches 32K tokens</dd>
          </div>
        )}
        <div>
          <dt>Measured</dt>
          <dd>
            {fit.measured ? (
              <>
                {formatTps(fit.measured.tokensPerSec)} tokens a second on a real {fit.measured.gpus > 1 ? `${fit.measured.gpus}x ` : ''}
                {fit.measured.hardwareName}.{' '}
                <a href={fit.measured.source} target="_blank" rel="noreferrer">
                  See the run
                </a>
              </>
            ) : (
              "Nobody has posted a run of this exact setup yet, so this one's my estimate"
            )}
          </dd>
        </div>
      </dl>
    </details>
  )
}

function size(gb: number) {
  return gb >= 100 ? `${Math.round(gb)}GB` : gb >= 10 ? `${gb.toFixed(0)}GB` : `${gb.toFixed(1)}GB`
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

function TypingTest({ tps, use, measured }: { tps: number; use: ModelUse; measured: boolean }) {
  const tokens = useMemo(() => toTokens(SAMPLES[use] ?? SAMPLES.chat!), [use])
  const [shown, setShown] = useState(motion.still ? tokens.length : 0)
  const [run, setRun] = useState(0)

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

  const done = shown >= tokens.length
  return (
    <div className="typing">
      <p className="typing-label">
        <strong>{formatTps(tps)} tokens a second</strong> {measured ? 'measured' : ''} on this rig · {speedWord(tps)}
      </p>
      <div className={`typing-box${use === 'code' ? ' code' : ''}`} aria-hidden="true">
        <span className="ghost">{tokens.join('')}</span>
        <span className="live">
          {tokens.slice(0, shown).join('')}
          {!done && <span className="caret" />}
        </span>
      </div>
      {!motion.still && (
        <button type="button" className="replay" onClick={() => setRun((r) => r + 1)}>
          {done ? 'Watch it again' : 'Restart'}
        </button>
      )}
    </div>
  )
}

function Row({
  fit,
  fresh,
  d,
  open,
  onToggle,
}: {
  fit: Fit
  fresh: boolean
  d: Derived
  open: boolean
  onToggle: () => void
}) {
  const [copied, setCopied] = useState(false)
  const { model, verdict, variant } = fit
  const cmd = commandFor(fit)
  const command = cmd?.lines.join('\n') ?? null

  const copy = async () => {
    if (!command) return
    try {
      await navigator.clipboard.writeText(command)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard blocked, the command is still on screen to select */
    }
  }

  return (
    <li id={`model-${model.id}`} className={`model ${verdict}${fresh ? ' fresh' : ''}${open ? ' open' : ''}`}>
      <button type="button" className="model-head" onClick={onToggle} aria-expanded={open}>
        <span className="model-main">
          <span className="model-name">
            {model.name}
            {fresh && <em>Unlocked</em>}
            {!fresh && isNew(model) && <em className="new">New</em>}
          </span>
          <span className="model-meta">
            {model.maker}
            {model.params ? ` · ${model.params}` : ''} · {size(variant.sizeGB)}
            {fit.pack ? ' · with Basalt' : ''}
          </span>
        </span>
        <span className={`verdict ${verdict}`}>
          {verdict === 'no' ? (
            `Needs ${fit.shortGB}GB more`
          ) : fit.tps !== null ? (
            <>
              {formatTps(fit.tps)} <small>tok/s</small>
              <span className="sr-only">, {VERDICT_LABEL[verdict]}</span>
            </>
          ) : (
            VERDICT_LABEL[verdict]
          )}
        </span>
      </button>
      {open && (
        <div className="model-body">
          <p>{model.blurb}</p>
          {verdict !== 'no' && fit.tps !== null && <TypingTest tps={fit.tps} use={model.use[0]} measured={!!fit.measured} />}
          {verdict === 'ram' && (
            <p className="note">
              {fit.plan?.mode === 'layers'
                ? 'Too big for the card alone, so a few of its layers run from your RAM. It still types faster than you read'
                : 'Too big for the card alone, so the parts it reads for every token stay on the card and the rest sit in your RAM. It still types fast'}
            </p>
          )}
          {verdict === 'great' && fit.plan?.mode === 'unified' && fit.plan.tight && (
            <p className="note">It fills most of your memory, so close other apps before you load it</p>
          )}
          {verdict === 'slow' && (
            <p className="note">
              {fit.plan?.mode === 'unified'
                ? 'It fills nearly all your memory, so it works but everything else gets squeezed'
                : d.fastGB === 0
                  ? 'No graphics card here, so it runs on your processor. It works, just be patient'
                  : 'Too big for your graphics memory alone, so part of it runs on regular RAM. It works, just slower'}
            </p>
          )}
          {verdict === 'no' && <p className="note">The smallest version needs about {Math.ceil(fit.needGB)}GB</p>}
          {verdict !== 'no' && fit.copies >= 50 && (
            <p className="note">This setup could run {fit.copies.toLocaleString()} copies at the same time</p>
          )}
          {verdict !== 'no' && <Workings fit={fit} d={d} />}
          {verdict !== 'no' && (
            <div className="get">
              {cmd ? (
                <>
                  <code>
                    {cmd.lines.map((l) => (
                      <span key={l}>{l}</span>
                    ))}
                  </code>
                  <button type="button" className="copy" onClick={copy}>
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </>
              ) : model.huggingface ? (
                <a href={`https://huggingface.co/${model.huggingface}`} target="_blank" rel="noreferrer">
                  Get it on Hugging Face
                </a>
              ) : null}
            </div>
          )}
          {verdict !== 'no' && cmd?.note && (
            <p className="fine">
              {cmd.note}
              {cmd.link && (
                <>
                  {'. '}
                  <a href={cmd.link.href} target="_blank" rel="noreferrer">
                    {cmd.link.text}
                  </a>
                </>
              )}
            </p>
          )}
          <p className="fine">
            Version I'd pick: {variant.quant}, {size(variant.sizeGB)} download
          </p>
        </div>
      )}
    </li>
  )
}

const FRONTIER_COPY = {
  rack: {
    lead: "You can't download these. They live on racks like this one",
    pill: 'Runs on this',
  },
  datacenter: {
    lead: "You can't download these. Halls like this are where they get trained",
    pill: 'Built here',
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
          <span className="model-meta">{f.maker} · closed model</span>
        </span>
        <span className={`verdict ${locked ? 'no' : 'frontier'}`}>{pill}</span>
      </button>
      {open && (
        <div className="model-body">
          <p>{f.blurb}</p>
          {f.home && <p className="note">{f.home}</p>}
          <p className="note">Nobody outside {f.maker} knows its real size, so I can't tell you the exact memory it needs</p>
          {rival && <p className="fine">Closest one you can download: {rival.name}</p>}
        </div>
      )}
    </li>
  )
}

export function ModelList({ fits, d, rev }: { fits: Fit[]; d: Derived; rev: number }) {
  const [tab, setTab] = useState<ModelUse | 'all'>('all')
  const [showLocked, setShowLocked] = useState(false)
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const scrollTo = useRef<string | null>(null)
  const toggle = (id: string) => setOpenId((o) => (o === id ? null : id))
  const picks = useMemo(() => bestPicks(fits), [fits])
  const needle = q.trim().toLowerCase()
  const hit = (text: string) => needle.split(/\s+/).every((w) => text.toLowerCase().includes(w))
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

  const shown = useMemo(
    () =>
      fits.filter(
        (f) =>
          (tab === 'all' || f.model.use.includes(tab)) &&
          (!needle || hit(`${f.model.name} ${f.model.maker} ${f.model.params} ${f.model.use.join(' ')}`)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fits, tab, needle],
  )
  const runnable = shown.filter((f) => f.verdict !== 'no')
  const locked = shown.filter((f) => f.verdict === 'no')
  const frontier = FRONTIER.filter(
    (f) => (tab === 'all' || f.use.includes(tab)) && (!needle || hit(`${f.name} ${f.maker}`)),
  )
  const frontierShown = frontier.length
  const lockedOpen = showLocked || needle.length > 0
  const lockedCount = locked.length + (d.level === 'rack' || d.level === 'datacenter' ? 0 : frontierShown)
  const frontierCopy = d.level === 'rack' || d.level === 'datacenter' ? FRONTIER_COPY[d.level] : null
  const great = fits.filter((f) => f.verdict === 'great').length
  const withRam = fits.filter((f) => f.verdict === 'ram').length
  const slow = fits.filter((f) => f.verdict === 'slow').length

  // a pick was tapped: show the full list, open that model and bring it into view
  const openPick = (id: string) => {
    setTab('all')
    setQ('')
    setOpenId(id)
    scrollTo.current = id
  }
  useEffect(() => {
    if (!scrollTo.current || scrollTo.current !== openId) return
    const el = document.getElementById(`model-${scrollTo.current}`)
    scrollTo.current = null
    if (!el) return
    const behavior: ScrollBehavior = motion.still ? 'auto' : 'smooth'
    // on phones the 3D view is pinned to the top of the page, so land just below it
    const stage = document.querySelector<HTMLElement>('.stage')
    if (stage && getComputedStyle(stage).position === 'sticky') {
      const top = el.getBoundingClientRect().top + window.scrollY - stage.getBoundingClientRect().height - 12
      window.scrollTo({ top, behavior })
    } else {
      el.scrollIntoView({ behavior, block: 'nearest' })
    }
  }, [openId, tab, needle])

  return (
    <section className="models" aria-label="What you can run">
      <header className="models-head">
        <h2>What you can run</h2>
        <p className="models-count">
          <strong>{great}</strong> run great
          {withRam > 0 && (
            <>
              , <strong>{withRam}</strong> with RAM
            </>
          )}
          {slow > 0 && (
            <>
              , <strong>{slow}</strong> run slow
            </>
          )}
          <span> of {fits.length}</span>
        </p>
        <div aria-live="polite">{fresh.size > 0 && <div className="unlock-toast">+{fresh.size} unlocked</div>}</div>
      </header>

      {picks.length > 0 && (
        <div className="picks">
          <h3>My picks for this rig</h3>
          <ul>
            {picks.map((p) => (
              <li key={p.label}>
                <button type="button" onClick={() => openPick(p.fit.model.id)} aria-label={`${p.label}: ${p.fit.model.name}. Open it`}>
                  <span className="pick-use">{p.label}</span>
                  <span className="pick-name">{p.fit.model.name}</span>
                  <span className={`pick-speed ${p.fit.verdict}`}>
                    {p.fit.tps !== null ? (
                      <>
                        {formatTps(p.fit.tps)} <small>tok/s</small>
                      </>
                    ) : (
                      VERDICT_LABEL[p.fit.verdict]
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="picks-hint">Tap any model to watch how fast it types on this rig</p>
        </div>
      )}

      <div className="model-search">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search models"
          aria-label="Search models"
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      <div className="tabs" role="group" aria-label="Filter by type">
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

      {frontierCopy && frontier.length > 0 && (
        <div className="frontier-group">
          <h3>Frontier models</h3>
          <p>{frontierCopy.lead}</p>
          <ul className="model-list">
            {frontier.map((f) => (
              <FrontierRow key={f.id} f={f} pill={frontierCopy.pill} locked={false} />
            ))}
          </ul>
        </div>
      )}

      <ul className="model-list">
        {runnable.map((f) => (
          <Row
            key={f.model.id}
            fit={f}
            d={d}
            fresh={fresh.has(f.model.id)}
            open={openId === f.model.id}
            onToggle={() => toggle(f.model.id)}
          />
        ))}
        {runnable.length === 0 && (
          <li className="empty">
            {needle
              ? lockedCount > 0
                ? 'Found it, but this rig can\'t run it yet'
                : 'I don\'t have a model by that name yet'
              : 'Nothing in this group fits yet. Try an upgrade and watch this list fill up'}
          </li>
        )}
      </ul>

      {lockedCount > 0 && (
        <>
          <button type="button" className="locked-toggle" onClick={() => setShowLocked((s) => !s)} aria-expanded={lockedOpen}>
            {lockedOpen ? 'Hide' : 'Show'} {lockedCount} you can't run yet
          </button>
          {lockedOpen && (
            <ul className="model-list locked">
              {locked.map((f) => (
                <Row key={f.model.id} fit={f} d={d} fresh={false} open={openId === f.model.id} onToggle={() => toggle(f.model.id)} />
              ))}
              {!frontierCopy &&
                frontier.map((f) => <FrontierRow key={f.id} f={f} pill="Needs a rack" locked />)}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
