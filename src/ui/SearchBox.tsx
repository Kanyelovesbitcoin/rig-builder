import { useMemo, useRef, useState } from 'react'
import { gpuByVram } from '../logic/catalog'
import { search, type Suggestion } from '../logic/search'
import { useStore } from '../store'

const EXAMPLES = ['RTX 3080', 'M4 Max 64GB', '16GB laptop', '2x 3090']

const KIND_LABEL: Record<string, string> = {
  gpu: 'Graphics card',
  'laptop-gpu': 'Laptop',
  mac: 'Mac',
  minipc: 'Mini PC',
  'server-gpu': 'Data center chip',
}

export function SearchBox() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const choosePart = useStore((s) => s.choosePart)
  const setRam = useStore((s) => s.setRam)

  const results = useMemo(() => search(q), [q])
  const nothing = q.trim().length >= 2 && results.length === 0

  const pick = (s: Suggestion) => {
    if (s.type === 'ram') setRam(s.gb)
    else choosePart(s.part, s.memoryGB, s.count)
    setQ('')
    setOpen(false)
    input.current?.blur()
  }

  const tryExample = (text: string) => {
    const top = search(text)[0]
    if (top) pick(top)
  }

  return (
    <div className="search">
      <label className="search-label" htmlFor="part-search">
        What's in your computer
      </label>
      <div className="search-field">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M13 13l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          id="part-search"
          ref={input}
          value={q}
          placeholder="Type your graphics card or Mac"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="part-results"
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
            setActive(0)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(results.length - 1, a + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(0, a - 1))
            } else if (e.key === 'Enter' && results[active]) {
              e.preventDefault()
              pick(results[active])
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
        />
      </div>

      {open && results.length > 0 && (
        <ul className="results" id="part-results" role="listbox">
          {results.map((s, i) => (
            <li key={s.type === 'ram' ? `ram-${s.gb}` : s.part.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                className={i === active ? 'result active' : 'result'}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(s)}
              >
                {s.type === 'ram' ? (
                  <>
                    <span className="result-name">{s.gb}GB of RAM</span>
                    <span className="result-meta">Set my memory</span>
                  </>
                ) : (
                  <>
                    <span className="result-name">
                      {s.count > 1 ? `${s.count}x ` : ''}
                      {s.part.name}
                      {s.memoryGB ? ` ${s.memoryGB}GB` : ''}
                    </span>
                    <span className="result-meta">
                      {KIND_LABEL[s.part.kind]}
                      {s.part.memoryOptionsGB ? '' : ` · ${s.part.memoryGB}GB`}
                    </span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && nothing && (
        <div className="results fallback">
          <p>I don't have that one yet. Pick how much memory your card has and I'll match it</p>
          <div className="chips">
            {[6, 8, 12, 16, 24].map((gb) => (
              <button
                key={gb}
                type="button"
                className="chip"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick({ type: 'part', part: gpuByVram(gb), count: 1, score: 0 })}
              >
                {gb}GB
              </button>
            ))}
          </div>
        </div>
      )}

      {!q && (
        <div className="chips examples">
          <span className="chips-lead">Try</span>
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="chip" onClick={() => tryExample(ex)}>
              {ex}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
