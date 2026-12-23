import { useId, useMemo, useRef, useState } from 'react'
import { gpuByVram } from '../logic/catalog'
import { computerRig } from '../logic/rig'
import { parseSetup, search, type Suggestion } from '../logic/search'
import { useStore } from '../store'

const EXAMPLES = ['16GB laptop', 'RTX 3080', 'M4 Max 64GB', '2x 3090, 64GB RAM, 6 fans']

const KIND_LABEL: Record<string, string> = {
  gpu: 'Graphics card',
  'laptop-gpu': 'Laptop',
  mac: 'Mac',
  minipc: 'Mini PC',
  'server-gpu': 'Data center chip',
}

function nameOf(s: Suggestion): { name: string; meta: string } {
  if (s.type === 'ram') return { name: `${s.gb}GB of memory (RAM)`, meta: 'Set my memory' }
  if (s.type === 'plain') return { name: `${s.form === 'laptop' ? 'Laptop' : 'Desktop PC'}, ${s.gb}GB of memory`, meta: 'No graphics card' }
  return {
    name: `${s.count > 1 ? `${s.count}x ` : ''}${s.part.name}${s.memoryGB ? ` ${s.memoryGB}GB` : ''}`,
    meta: `${KIND_LABEL[s.part.kind]}${s.part.memoryOptionsGB ? '' : ` · ${s.part.memoryGB}GB`}`,
  }
}

const keyOf = (s: Suggestion) => (s.type === 'part' ? s.part.id : `${s.type}-${s.gb}`)

/** `big` is the version inside the first step, where the matches push the page down instead of covering it */
export function SearchBox({ big = false }: { big?: boolean }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  // with a computer set up already, the header search only tries things out
  const trying = useStore((s) => !!s.home && !s.start)
  const rig = useStore((s) => s.rig)
  const choosePart = useStore((s) => s.choosePart)
  const setRam = useStore((s) => s.setRam)
  const finish = useStore((s) => s.finishStart)
  const set = useStore((s) => s.set)
  const buildSetup = useStore((s) => s.buildSetup)

  const setup = useMemo(() => parseSetup(q), [q])
  const results = useMemo(() => (setup ? [] : search(q)), [q, setup])
  const nothing = q.trim().length >= 2 && results.length === 0 && !setup

  const close = () => {
    setQ('')
    setOpen(false)
    input.current?.blur()
  }
  const build = () => {
    if (!setup) return
    buildSetup(setup)
    close()
  }

  const pick = (s: Suggestion) => {
    if (s.type === 'part') choosePart(s.part, s.memoryGB, s.count)
    else if (s.type === 'ram' && trying) setRam(s.gb)
    else {
      // only a memory size, or a plain computer: no graphics card that I know of
      const next = computerRig(rig.cosmetics, s.type === 'plain' ? s.form : 'laptop', null, s.gb)
      if (trying) set(next)
      else finish(next, ['card'])
    }
    close()
  }

  const tryExample = (text: string) => {
    const whole = parseSetup(text)
    if (whole) {
      buildSetup(whole)
      return close()
    }
    const top = search(text)[0]
    if (top) pick(top)
  }

  const count = setup ? 1 : results.length
  const examples = open && !q

  return (
    <div
      className={big ? 'finder big' : 'finder'}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <label className={big ? 'finder-label' : 'sr-only'} htmlFor={`${id}-input`}>
        What's in your computer
      </label>
      <div className="finder-field">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M13 13l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          id={`${id}-input`}
          ref={input}
          value={q}
          placeholder="Type a part, like RTX 3080"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          role="combobox"
          aria-expanded={open && count > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && count > 0 ? `${id}-opt-${setup ? 0 : active}` : undefined}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
            setActive(0)
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && results.length) {
              e.preventDefault()
              setActive((a) => Math.min(results.length - 1, a + 1))
            } else if (e.key === 'ArrowUp' && results.length) {
              e.preventDefault()
              setActive((a) => Math.max(0, a - 1))
            } else if (e.key === 'Enter' && setup) {
              e.preventDefault()
              build()
            } else if (e.key === 'Enter' && results[active]) {
              e.preventDefault()
              pick(results[active])
            } else if (e.key === 'Escape' && open && q) {
              // first Escape clears the matches, it shouldn't also close the first step
              e.preventDefault()
              e.stopPropagation()
              setQ('')
            } else if (e.key === 'Escape') setOpen(false)
          }}
        />
      </div>

      {open && count > 0 && (
        <ul className="finder-list" id={`${id}-list`} role="listbox" aria-label={setup ? 'Your setup' : 'Matching parts'}>
          {setup && (
            <li id={`${id}-opt-0`} role="option" aria-selected className="on" onMouseDown={(e) => e.preventDefault()} onClick={build}>
              <b>{setup.label}</b>
              <small>Build this setup</small>
            </li>
          )}
          {results.map((s, i) => (
            <li
              key={keyOf(s)}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'on' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(s)}
            >
              <b>{nameOf(s).name}</b>
              <small>{nameOf(s).meta}</small>
            </li>
          ))}
        </ul>
      )}

      {open && nothing && (
        <div className="finder-list none">
          <p role="status">I don't have that one yet. How much memory is on your graphics card? I'll use the closest one I have</p>
          <div className="pills">
            {[4, 6, 8, 12, 16, 24].map((gb) => (
              <button key={gb} type="button" className="pill" onClick={() => pick({ type: 'part', part: gpuByVram(gb), count: 1, score: 0 })}>
                {gb} GB
              </button>
            ))}
          </div>
        </div>
      )}

      {(examples || (big && !q)) && (
        <div className={big ? 'finder-examples' : 'finder-list none'}>
          <p>Try one of these</p>
          <div className="pills">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="pill" onClick={() => tryExample(ex)}>
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
