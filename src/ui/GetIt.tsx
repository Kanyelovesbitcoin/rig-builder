import { useEffect, useRef, useState } from 'react'
import type { Step, Way } from '../logic/getit'

/** Something to paste, with a big copy button. If the browser blocks copying, it selects the text and says what to press */
function CopyLine({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'blocked'>('idle')
  const code = useRef<HTMLElement>(null)

  useEffect(() => {
    if (state !== 'copied') return
    const t = setTimeout(() => setState('idle'), 2000)
    return () => clearTimeout(t)
  }, [state])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      if (code.current) getSelection()?.selectAllChildren(code.current)
      setState('blocked')
    }
  }

  return (
    <>
      <span className="copyline">
        <code ref={code}>{text}</code>
        <button type="button" className="copy" onClick={copy}>
          {state === 'copied' ? 'Copied' : 'Copy'}
        </button>
      </span>
      <span role="status" className={state === 'blocked' ? 'copy-help' : 'sr-only'}>
        {state === 'blocked' ? "Your browser wouldn't let me copy. The text is selected, so press Ctrl + C or Cmd + C" : state === 'copied' ? 'Copied' : ''}
      </span>
    </>
  )
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="steps">
      {steps.map((s) => (
        <li key={s.text}>
          <span className="step-body">
            <span>{s.text}</span>
            {s.copy && <CopyLine text={s.copy} />}
            {s.link && (
              <a className="step-link" href={s.link.href} target="_blank" rel="noreferrer">
                {s.link.label}
              </a>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** The easiest way in full, the others one tap away */
export function GetIt({ ways }: { ways: Way[] }) {
  if (!ways.length) return null
  const [first, ...rest] = ways
  return (
    <section className="getit">
      <h4>How to get it</h4>
      <Steps steps={first.steps} />
      {first.note && <p className="note">{first.note}</p>}
      {rest.map((w) => (
        <details key={w.id} className="more">
          <summary>Use {w.title} instead</summary>
          <Steps steps={w.steps} />
          {w.note && <p className="note">{w.note}</p>}
        </details>
      ))}
    </section>
  )
}
