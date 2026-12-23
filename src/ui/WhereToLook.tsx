import { useState } from 'react'
import { thisDevice } from '../logic/detect'

/*
 * The exact clicks, checked against the official help pages on 23 December 2026:
 * Windows graphics card: microsoft.com/windows/learning-center/how-to-check-gpu
 * Windows memory:        microsoft.com/windows/learning-center/how-to-check-pc-specs
 * Mac chip and memory:   support.apple.com/116943 and support.apple.com/guide/mac-help/mchlp1130/mac
 */
const GPU_PAGE = 'https://www.microsoft.com/en-us/windows/learning-center/how-to-check-gpu'
const RAM_PAGE = 'https://www.microsoft.com/en-us/windows/learning-center/how-to-check-pc-specs'
const MAC_PAGE = 'https://support.apple.com/en-us/116943'

type Os = 'windows' | 'mac'

function Steps({ title, steps, page, by }: { title: string; steps: React.ReactNode[]; page: string; by: string }) {
  return (
    <div className="look-block">
      <h3>{title}</h3>
      <ol>
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      <a href={page} target="_blank" rel="noreferrer">
        {by} help page
      </a>
    </div>
  )
}

function Windows({ about }: { about: 'card' | 'ram' | 'both' }) {
  return (
    <>
      {about !== 'ram' && (
        <Steps
          title="Find your graphics card"
          page={GPU_PAGE}
          by="Microsoft's"
          steps={[
            <>
              Right-click the <b>Start</b> button and pick <b>Task Manager</b>
            </>,
            <>
              Click <b>Performance</b>
            </>,
            <>
              Click <b>GPU</b>, near the bottom of the list. If you see two, check both
            </>,
            <>The name is in the top right corner, like NVIDIA GeForce RTX 4060</>,
            <>
              <b>Dedicated GPU memory</b> on the same page is your graphics card memory
            </>,
          ]}
        />
      )}
      {about !== 'card' && (
        <Steps
          title="Find your memory (RAM)"
          page={RAM_PAGE}
          by="Microsoft's"
          steps={[
            <>
              Click <b>Start</b>, then <b>Settings</b>
            </>,
            <>
              Click <b>System</b>, then <b>About</b>
            </>,
            <>
              Look for <b>Installed RAM</b>. It's a number like 16.0 GB
            </>,
          ]}
        />
      )}
    </>
  )
}

function Mac() {
  return (
    <Steps
      title="Find your chip and memory"
      page={MAC_PAGE}
      by="Apple's"
      steps={[
        <>Click the Apple logo in the top left corner of the screen</>,
        <>
          Click <b>About This Mac</b>
        </>,
        <>
          Look for <b>Chip</b>, like Apple M2, and <b>Memory</b>, like 16 GB
        </>,
      ]}
    />
  )
}

/** The exact clicks to find a part, for the computer the page is open on unless told otherwise */
export function WhereToLook({ os, about = 'both', open = false }: { os?: Os; about?: 'card' | 'ram' | 'both'; open?: boolean }) {
  const [tab, setTab] = useState<Os>(() => os ?? (thisDevice().mac ? 'mac' : 'windows'))
  const shown = os ?? tab
  return (
    <details className="look" open={open}>
      <summary>Show me where to look</summary>
      {!os && (
        <div className="look-tabs" role="group" aria-label="Kind of computer">
          {(['windows', 'mac'] as const).map((o) => (
            <button key={o} type="button" aria-pressed={tab === o} onClick={() => setTab(o)}>
              {o === 'windows' ? 'Windows' : 'Mac'}
            </button>
          ))}
        </div>
      )}
      {shown === 'mac' ? <Mac /> : <Windows about={about} />}
    </details>
  )
}
