// Dev-only preview of the big-iron levels inside the Stage. Not wired into the app.
import { useState, type CSSProperties } from 'react'
import type { ScaleRigProps } from '../types'
import { Stage } from './Stage'
import { ScaleRig } from './ScaleRig'

type Preset = { id: string; label: string; props: Omit<ScaleRigProps, 'cosmetics'> }

const PRESETS: Preset[] = [
  { id: 'server', label: 'Server', props: { level: 'server', gpusPerServer: 8, servers: 1, serversPerRack: 4 } },
  { id: 'rack-1', label: '1 rack', props: { level: 'rack', gpusPerServer: 8, servers: 4, serversPerRack: 4 } },
  { id: 'rack-6', label: '6 racks', props: { level: 'rack', gpusPerServer: 8, servers: 22, serversPerRack: 4 } },
  { id: 'dc-200', label: 'Data center 200 racks', props: { level: 'datacenter', gpusPerServer: 8, servers: 800, serversPerRack: 4 } },
  { id: 'dc-10k', label: 'Data center 10,000 racks', props: { level: 'datacenter', gpusPerServer: 8, servers: 40000, serversPerRack: 4 } },
]

const ACCENTS = ['#4cc9ff', '#a855f7', '#22e58b', '#ff5a36']

export default function Preview() {
  const [id, setId] = useState(PRESETS[0].id)
  const [accent, setAccent] = useState(ACCENTS[0])
  const [rgb, setRgb] = useState(true)
  const [extra, setExtra] = useState(0)
  const preset = PRESETS.find((p) => p.id === id) ?? PRESETS[0]
  const props: ScaleRigProps = {
    ...preset.props,
    servers: preset.props.servers + extra,
    cosmetics: { caseColor: '#15171b', accent, rgb },
  }
  const btn = (active: boolean): CSSProperties => ({
    padding: '8px 12px',
    borderRadius: 8,
    border: '1px solid #2a2f38',
    background: active ? '#e8edf5' : '#14171c',
    color: active ? '#0b0c0f' : '#cfd6e0',
    font: '500 13px system-ui, sans-serif',
    cursor: 'pointer',
  })
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#05060a' }}>
      <Stage frameKey={`${id}`} accent={accent}>
        <ScaleRig {...props} />
      </Stage>
      <div style={{ position: 'absolute', left: 12, top: 12, display: 'flex', flexWrap: 'wrap', gap: 8, maxWidth: 'calc(100% - 24px)' }}>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            style={btn(p.id === id)}
            onClick={() => {
              setId(p.id)
              setExtra(0)
            }}
          >
            {p.label}
          </button>
        ))}
        <button style={btn(false)} onClick={() => setExtra((e) => e + (preset.props.level === 'datacenter' ? 40 : 1))}>
          Add servers
        </button>
        <button style={btn(rgb)} onClick={() => setRgb((v) => !v)}>
          RGB {rgb ? 'on' : 'off'}
        </button>
        {ACCENTS.map((a) => (
          <button key={a} aria-label={`accent ${a}`} style={{ ...btn(a === accent), width: 34, background: a }} onClick={() => setAccent(a)} />
        ))}
      </div>
    </div>
  )
}
