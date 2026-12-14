import { useEffect, useMemo, useRef, useState } from 'react'
import type { Fit } from '../logic/fit'
import type { Derived } from '../logic/rig'
import { FRONTIER, MODELS } from '../logic/catalog'
import type { FrontierEntry, ModelUse } from '../types'

const TABS: { id: ModelUse | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'chat', label: 'Chat' },
  { id: 'code', label: 'Code' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Video' },
  { id: 'voice', label: 'Voice' },
]

const VERDICT_LABEL = { great: 'Runs great', slow: 'Runs slow', no: "Won't fit" } as const

function size(gb: number) {
  return gb >= 100 ? `${Math.round(gb)}GB` : gb >= 10 ? `${gb.toFixed(0)}GB` : `${gb.toFixed(1)}GB`
}

function Row({ fit, fresh, d }: { fit: Fit; fresh: boolean; d: Derived }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const { model, verdict, variant } = fit
  const command = model.ollama ? `ollama pull ${model.ollama}` : null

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
    <li className={`model ${verdict}${fresh ? ' fresh' : ''}${open ? ' open' : ''}`}>
      <button type="button" className="model-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="model-main">
          <span className="model-name">
            {model.name}
            {fresh && <em>Unlocked</em>}
          </span>
          <span className="model-meta">
            {model.maker}
            {model.params ? ` · ${model.params}` : ''} · {size(variant.sizeGB)}
          </span>
        </span>
        <span className={`verdict ${verdict}`}>
          {verdict === 'no' ? `Needs ${fit.shortGB}GB more` : VERDICT_LABEL[verdict]}
        </span>
      </button>
      {open && (
        <div className="model-body">
          <p>{model.blurb}</p>
          {verdict === 'slow' && (
            <p className="note">
              {d.fastGB === 0
                ? 'No graphics card here, so it runs on your processor. It works, just be patient'
                : 'Too big for your graphics memory alone, so part of it runs on regular RAM. It works, just slower'}
            </p>
          )}
          {verdict === 'no' && <p className="note">The smallest version needs about {Math.ceil(fit.needGB)}GB</p>}
          {verdict !== 'no' && fit.copies >= 50 && (
            <p className="note">This setup could run {fit.copies.toLocaleString()} copies at the same time</p>
          )}
          {verdict !== 'no' && (
            <div className="get">
              {command ? (
                <>
                  <code>{command}</code>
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
  const slow = fits.filter((f) => f.verdict === 'slow').length

  return (
    <section className="models" aria-label="What you can run">
      <header className="models-head">
        <h2>What you can run</h2>
        <p className="models-count">
          <strong>{great}</strong> run great
          {slow > 0 && (
            <>
              , <strong>{slow}</strong> run slow
            </>
          )}
          <span> of {fits.length}</span>
        </p>
        <div aria-live="polite">{fresh.size > 0 && <div className="unlock-toast">+{fresh.size} unlocked</div>}</div>
      </header>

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
          <Row key={f.model.id} fit={f} d={d} fresh={fresh.has(f.model.id)} />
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
                <Row key={f.model.id} fit={f} d={d} fresh={false} />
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
