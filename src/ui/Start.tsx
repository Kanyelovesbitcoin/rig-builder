import { useEffect, useMemo, useRef, useState } from 'react'
import type { HardwarePart } from '../types'
import { gpuByVram, HARDWARE, part } from '../logic/catalog'
import { checkThisComputer, macChips, macsWith, thisDevice, type Found, type MemoryHint } from '../logic/detect'
import { computerRig, memorySizes, sameMachine, sharedRig, START_RIG, type Rig } from '../logic/rig'
import { useStore, type Guess } from '../store'
import { SearchBox } from './SearchBox'
import { WhereToLook } from './WhereToLook'

type Machine = 'laptop' | 'desktop'

type Step =
  | 'home'
  | 'which'
  | 'laptop-card'
  | 'laptop-list'
  | 'pc-card'
  | 'mac-chip'
  | 'mac-model'
  | 'mac-memory'
  | 'ram'
  | 'type'
  // after "Check this computer for me"
  | 'found-form'
  | 'found-second'
  | 'found-size'
  | 'found'
  | 'found-nothing'
  // only the memory, from the "Change" button
  | 'only-ram'

interface Draft {
  form: Machine
  card: HardwarePart | null
  chip: string
  mac: HardwarePart | null
  memory: MemoryHint | null
  found: Found | null
  guessed: Guess[]
}

const EMPTY: Draft = { form: 'laptop', card: null, chip: '', mac: null, memory: null, found: null, guessed: [] }

const RAM_COMMON = [4, 8, 16, 32, 64]
const RAM_REST = [12, 24, 48, 96, 128, 192, 256]

// ---------- Small pieces ----------

const ICONS = {
  laptop: 'M6 7h20v13H6zM2.5 24h27',
  desktop: 'M4 5h11v22H4zM7.5 9h4M7.5 12.5h4M19 8h10v9H19zM24 17v4M21 21h6',
  mac: 'M5 6h22v14H5zM12 26h8M16 20v6',
  help: 'M11.5 12a4.5 4.5 0 1 1 6.6 4c-1.5.8-2.1 1.5-2.1 3.2M16 23.6v.4',
}

function Tile({ icon, title, sub, onClick }: { icon?: keyof typeof ICONS; title: string; sub?: string; onClick: () => void }) {
  return (
    <button type="button" className="tile" onClick={onClick}>
      {icon && (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d={ICONS[icon]} />
        </svg>
      )}
      <span>
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
    </button>
  )
}

function Pill({ label, note, on, onClick }: { label: string; note?: string; on?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={on ? 'pill on' : 'pill'} aria-pressed={on} onClick={onClick}>
      {label}
      {note && <small>{note}</small>}
    </button>
  )
}

/** Memory sizes as big buttons, the odd ones behind "Another number" */
function RamPills({ value, onPick }: { value?: number; onPick: (gb: number) => void }) {
  const [more, setMore] = useState(value !== undefined && !RAM_COMMON.includes(value))
  const list = more ? [...RAM_COMMON, ...RAM_REST].sort((a, b) => a - b) : RAM_COMMON
  return (
    <div className="pills">
      {list.map((gb) => (
        <Pill key={gb} label={`${gb} GB`} on={value === undefined ? undefined : value === gb} onClick={() => onPick(gb)} />
      ))}
      {!more && <Pill label="Another number" onClick={() => setMore(true)} />}
    </div>
  )
}

/** "RTX 4060 Laptop 8GB" is "RTX 4060" with an 8GB note */
const shortName = (p: HardwarePart) => p.name.replace(/ Laptop\b/, '').replace(/\s*\d+GB$/, '')

interface Group {
  title: string
  cards: HardwarePart[]
}

function group(cards: HardwarePart[], rules: [string, RegExp][]): Group[] {
  const left = [...cards]
  return rules
    .map(([title, re]) => {
      const mine = left.filter((p) => re.test(p.name))
      mine.forEach((p) => left.splice(left.indexOf(p), 1))
      return { title, cards: mine }
    })
    .filter((g) => g.cards.length)
}

const DESKTOP_CARDS = HARDWARE.filter((p) => p.kind === 'gpu')
/** Older laptops use the desktop names */
const OLD_LAPTOP_IDS = ['rtx-2080', 'rtx-2070', 'rtx-2060-6gb', 'gtx-1660', 'gtx-1650', 'gtx-1070', 'gtx-1060-6gb']
const LAPTOP_CARDS = [...HARDWARE.filter((p) => p.kind === 'laptop-gpu'), ...OLD_LAPTOP_IDS.map((id) => part(id)).filter((p): p is HardwarePart => !!p)]

const NVIDIA_RULES: [string, RegExp][] = [
  ['RTX 50s', /RTX 50\d\d/],
  ['RTX 40s', /RTX 40\d\d/],
  ['RTX 30s', /RTX 30\d\d/],
  ['RTX 20s', /RTX 20\d\d/],
  ['Older', /./],
]
const AMD_RULES: [string, RegExp][] = [
  ['RX 9000s', /RX 9\d\d\d/],
  ['RX 7000s', /RX 7\d\d\d/],
  ['RX 6000s', /RX 6\d\d\d/],
  ['Older', /./],
]

function CardPicker({ groups, onPick }: { groups: Group[]; onPick: (p: HardwarePart) => void }) {
  return (
    <>
      {groups.map((g) => (
        <div className="pick-group" key={g.title}>
          <h3>{g.title}</h3>
          <div className="pills">
            {g.cards.map((p) => (
              <Pill key={p.id} label={shortName(p)} note={`${p.memoryGB}GB`} onClick={() => onPick(p)} />
            ))}
          </div>
        </div>
      ))}
    </>
  )
}

const MAKERS = [
  { id: 'nvidia', label: 'NVIDIA', hint: 'RTX or GTX' },
  { id: 'amd', label: 'AMD', hint: 'Radeon RX' },
  { id: 'intel', label: 'Intel', hint: 'Arc' },
] as const

function DesktopPicker({ start, onPick }: { start: string; onPick: (p: HardwarePart) => void }) {
  const [maker, setMaker] = useState(start)
  const groups = useMemo(() => {
    const cards = DESKTOP_CARDS.filter((p) => p.vendor === maker).reverse()
    return maker === 'nvidia' ? group(cards, NVIDIA_RULES) : maker === 'amd' ? group(cards, AMD_RULES) : group(cards, [['Intel Arc', /./]])
  }, [maker])
  return (
    <>
      <div className="makers" role="group" aria-label="Who made the card">
        {MAKERS.map((m) => (
          <button key={m.id} type="button" aria-pressed={maker === m.id} onClick={() => setMaker(m.id)}>
            <b>{m.label}</b>
            <small>{m.hint}</small>
          </button>
        ))}
      </div>
      <CardPicker groups={groups} onPick={onPick} />
    </>
  )
}

const LAPTOP_GROUPS = group([...LAPTOP_CARDS].reverse(), NVIDIA_RULES)

/** Closest card on my list for one that isn't on it. Under 4GB is too small to help */
function closestCard(form: Machine, gb: number): HardwarePart | null {
  if (gb < 4) return null
  if (form === 'desktop') return gpuByVram(gb)
  const cards = HARDWARE.filter((p) => p.kind === 'laptop-gpu')
  // the older of two equals, so an unknown card never gets a newer card's speed
  return cards.sort((a, b) => Math.abs(a.memoryGB - gb) - Math.abs(b.memoryGB - gb) || a.memoryGB - b.memoryGB || a.year - b.year)[0]
}

const MAKER_NAME: Record<string, string> = { nvidia: 'NVIDIA', amd: 'AMD', intel: 'Intel', apple: 'Apple', other: 'someone else' }

/** Same card name, but some laptops and older cards came with a different amount of memory */
const ALSO_SOLD: Record<string, string> = {
  'rtx-3080-laptop': 'Some of these laptops have 16GB. If yours does, it can run a bit more than I show',
  'rx-580-8gb': 'Some of these cards only have 4GB. If yours does, it runs less than I show',
}

// ---------- The first step ----------

export function Start() {
  const at = useStore((s) => s.start)
  return at ? <StartDialog key={at} first={at === 'ram' ? 'only-ram' : 'home'} /> : null
}

function StartDialog({ first }: { first: Step }) {
  const rig = useStore((s) => s.rig)
  const home = useStore((s) => s.home)
  const guessedBefore = useStore((s) => s.guessed)
  const close = useStore((s) => s.closeStart)
  const finish = useStore((s) => s.finishStart)
  const setRam = useStore((s) => s.setRam)
  const [trail, setTrail] = useState<Step[]>([first])
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const device = useMemo(() => thisDevice(), [])
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const step = trail[trail.length - 1]

  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
  }, [])

  // each question starts at its heading, for the eyes, the keyboard and screen readers
  useEffect(() => {
    dialog.current?.querySelector('.start-body')?.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [step])

  const go = (next: Step, change: Partial<Draft> = {}) => {
    setDraft((d) => ({ ...d, ...change }))
    setTrail((t) => [...t, next])
  }
  const back = () => setTrail((t) => t.slice(0, -1))
  const guess = (g: Guess): Guess[] => [...new Set([...draft.guessed, g])]

  /** Everything is known: build it and close */
  const done = (ramGB: number, guessed: Guess[], change: Partial<Draft> = {}) => {
    const d = { ...draft, ...change }
    const next: Rig = d.mac ? sharedRig(rig.cosmetics, d.mac, ramGB) : computerRig(rig.cosmetics, d.form, d.card, ramGB)
    finish(next, guessed)
  }

  const check = () => {
    const { found, memory } = checkThisComputer()
    const base: Partial<Draft> = { found, memory, card: null, mac: null, guessed: [] }
    switch (found.kind) {
      case 'card':
        if (found.form === 'ask') return go('found-form', base)
        return go('found', { ...base, form: found.form, card: found.options[0] })
      case 'builtin':
        if (found.intelMac) return go('found', { ...base, form: 'laptop' })
        return go('found-form', base)
      case 'unlisted':
        if (found.form === 'ask') return go('found-form', base)
        return go('found-size', { ...base, form: found.form })
      case 'box':
        return go('found', { ...base, mac: found.part })
      case 'mac':
        return found.options.length > 1
          ? go('mac-model', { ...base, chip: found.chip })
          : go('mac-memory', { ...base, chip: found.chip, mac: found.options[0] })
      case 'mac-hidden':
      case 'mac-unlisted':
        return go('mac-chip', base)
      default:
        return go('found-nothing', base)
    }
  }

  const chosenForm = (form: Machine) => {
    const f = draft.found
    if (f?.kind === 'card') return go('found', { form, card: f.options[0] })
    if (f?.kind === 'unlisted') return go('found-size', { form })
    return go('found-second', { form })
  }

  const title = (text: string) => (
    <h2 ref={heading} tabIndex={-1} id="start-title">
      {text}
    </h2>
  )

  // built-in graphics plus a card they picked: show both on one page. Otherwise memory is the last question
  const afterCard: Step = draft.found?.kind === 'builtin' ? 'found' : 'ram'
  const hint = (m: MemoryHint | null) =>
    m ? `Your browser says ${m.orMore ? `at least ${m.gb} GB. It stops counting there` : `about ${m.gb} GB, but it rounds the number`}. ` : ''

  let body: React.ReactNode

  if (step === 'home') {
    body = (
      <>
        {title('What computer do you have?')}
        <p className="lead">Tell me and I'll show you which AI models it can run</p>
        {device.phone ? (
          <p className="tip">
            I can check a computer for you, but only the one this page is open on. To do that, open this page on your computer. Or just pick it here
          </p>
        ) : (
          <>
            <button type="button" className="go" onClick={check}>
              Check this computer for me
            </button>
            <p className="fine">I look right here in your browser. Nothing is sent anywhere</p>
            <p className="or">or pick it yourself</p>
          </>
        )}
        <div className="tiles">
          <Tile icon="laptop" title="Windows laptop" sub="It folds shut" onClick={() => go('laptop-card', { ...EMPTY, form: 'laptop' })} />
          <Tile icon="desktop" title="Gaming or desktop PC" sub="A box and a separate screen" onClick={() => go('pc-card', { ...EMPTY, form: 'desktop' })} />
          <Tile icon="mac" title="Mac" sub="Made by Apple" onClick={() => go('mac-chip', EMPTY)} />
          <Tile icon="help" title="I'm not sure" sub="I'll help you work it out" onClick={() => go('which', EMPTY)} />
        </div>
        <button type="button" className="quiet" onClick={() => go('type')}>
          I know my parts, let me type them
        </button>
      </>
    )
  } else if (step === 'which') {
    body = (
      <>
        {title('Which one looks like yours?')}
        <div className="tiles one">
          <Tile icon="mac" title="It has an Apple logo on it" onClick={() => go('mac-chip')} />
          <Tile icon="laptop" title="It folds shut like a book" onClick={() => go('laptop-card', { form: 'laptop' })} />
          <Tile icon="desktop" title="It's a box with a separate screen" onClick={() => go('pc-card', { form: 'desktop' })} />
        </div>
      </>
    )
  } else if (step === 'type') {
    body = (
      <>
        {title('Type what you have')}
        <p className="lead">A part, a Mac or a whole setup. Pick the match when it shows up</p>
        <SearchBox big />
      </>
    )
  } else if (step === 'laptop-card') {
    body = (
      <>
        {title('Is there an NVIDIA or RTX sticker on it?')}
        <p className="lead">Look next to the keyboard. It means the laptop has a graphics card, the part that makes AI fast</p>
        <div className="tiles one">
          <Tile title="No sticker like that" onClick={() => go('ram', { card: null })} />
          <Tile title="Yes, it has one" onClick={() => go('laptop-list')} />
          <Tile title="I'm not sure" sub="I'll count it as no, so I don't promise too much" onClick={() => go('ram', { card: null, guessed: guess('card') })} />
        </div>
        <WhereToLook os="windows" about="card" />
      </>
    )
  } else if (step === 'laptop-list') {
    body = (
      <>
        {title('What number does it say?')}
        <WhereToLook os="windows" about="card" />
        <CardPicker groups={LAPTOP_GROUPS} onPick={(p) => go(afterCard, { card: p })} />
        <button
          type="button"
          className="quiet"
          onClick={() => go(afterCard, { card: closestCard('laptop', 4), guessed: guess('card') })}
        >
          I can't find the number, use a small one
        </button>
      </>
    )
  } else if (step === 'pc-card') {
    const masked = draft.found?.kind === 'masked' ? draft.found.vendor : 'nvidia'
    body = (
      <>
        {title('Which graphics card is inside?')}
        <p className="lead">It's the part that makes games and AI fast. The name is on the box, or your computer can tell you</p>
        <WhereToLook os="windows" about="card" />
        <DesktopPicker start={masked} onPick={(p) => go(afterCard, { card: p })} />
        <div className="quiet-row">
          <button type="button" className="quiet" onClick={() => go('ram', { card: null })}>
            It doesn't have one
          </button>
          <button type="button" className="quiet" onClick={() => go('ram', { card: null, guessed: guess('card') })}>
            I'm not sure
          </button>
        </div>
      </>
    )
  } else if (step === 'mac-chip') {
    const f = draft.found
    body = (
      <>
        {title('Which chip does your Mac have?')}
        {f?.kind === 'mac-hidden' && <p className="lead">I can tell this is a Mac, but your browser hides which chip is inside</p>}
        {f?.kind === 'mac-unlisted' && (
          <p className="lead">This Mac has the {f.chip} chip, which isn't on my list yet. Pick the closest one and treat the answers as a rough guess</p>
        )}
        <WhereToLook os="mac" open />
        <div className="pick-group">
          <div className="pills chips-mac">
            {macChips().map((c) => (
              <Pill
                key={c}
                label={c}
                onClick={() => {
                  const macs = macsWith(c)
                  const guessed = f?.kind === 'mac-unlisted' ? guess('card') : draft.guessed
                  if (macs.length > 1) go('mac-model', { chip: c, guessed })
                  else go('mac-memory', { chip: c, mac: macs[0], guessed })
                }}
              />
            ))}
          </div>
        </div>
        <div className="quiet-row">
          <button type="button" className="quiet" onClick={() => go('ram', { form: 'laptop', card: null, mac: null })}>
            It says Intel
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => {
              const small = part('macbook-air-m1')!
              done(8, ['card', 'ram'], { mac: small })
            }}
          >
            I'm not sure
          </button>
        </div>
      </>
    )
  } else if (step === 'mac-model') {
    const macs = macsWith(draft.chip)
    body = (
      <>
        {title('Which Mac is it?')}
        {draft.found?.kind === 'mac' && <p className="lead">I found an Apple {draft.chip} chip. A few Macs have that one</p>}
        <div className="tiles one">
          {macs.map((m) => (
            <Tile
              key={m.id}
              icon={m.form === 'laptop' ? 'laptop' : 'desktop'}
              title={m.name.replace(new RegExp(` ${draft.chip}$`), '')}
              sub={m.form === 'laptop' ? 'It folds shut' : m.form === 'mini' ? 'A small box' : 'A bigger box'}
              onClick={() => go('mac-memory', { mac: m })}
            />
          ))}
          <Tile title="Another kind" sub={`I'll use the ${macs[0].name}. It has the same chip`} onClick={() => go('mac-memory', { mac: macs[0], guessed: guess('card') })} />
        </div>
      </>
    )
  } else if (step === 'mac-memory' && draft.mac) {
    const sizes = memorySizes(draft.mac)
    const m = draft.memory
    body = (
      <>
        {title('How much memory does it have?')}
        <p className="lead">
          {draft.found?.kind === 'mac' ? `I found the ${draft.chip} chip. ` : ''}
          {hint(m)}It's the line that says Memory
        </p>
        <div className="pills">
          {sizes.map((gb) => (
            <Pill key={gb} label={`${gb} GB`} onClick={() => done(gb, draft.guessed)} />
          ))}
        </div>
        <button type="button" className="quiet" onClick={() => done(sizes[0], guess('ram'))}>
          I'm not sure, use {sizes[0]} GB
        </button>
        <WhereToLook os="mac" />
      </>
    )
  } else if (step === 'ram' || step === 'only-ram') {
    const only = step === 'only-ram'
    const shared = rig.base === 'mac' || rig.base === 'minipc'
    const machine = only && shared ? part(rig.machineId) : undefined
    const low = draft.form === 'desktop' ? 16 : 8
    const pick = (gb: number) => {
      if (!only) return done(gb, draft.guessed)
      setRam(gb)
      close()
    }
    body = (
      <>
        {title('How much memory (RAM) does it have?')}
        <p className="lead">{!only && hint(draft.memory)}It's a small number, like 8 or 16 GB. The big one, like 512 GB, is storage for your files</p>
        {machine ? (
          <div className="pills">
            {memorySizes(machine).map((gb) => (
              <Pill key={gb} label={`${gb} GB`} on={rig.ramGB === gb} onClick={() => pick(gb)} />
            ))}
          </div>
        ) : (
          <RamPills value={only ? rig.ramGB : undefined} onPick={pick} />
        )}
        {!only && (
          <button type="button" className="quiet" onClick={() => done(low, guess('ram'))}>
            I'm not sure, use {low} GB
          </button>
        )}
        <WhereToLook os={machine?.kind === 'mac' ? 'mac' : only ? undefined : draft.found && device.mac ? 'mac' : undefined} about="ram" open={only && guessedBefore.includes('ram')} />
      </>
    )
  } else if (step === 'found-form') {
    const f = draft.found
    body = (
      <>
        {title('Is this a laptop or a desktop?')}
        <p className="lead">
          {f?.kind === 'builtin'
            ? 'I found graphics that are built into the processor. Laptops and desktops both have those'
            : `I found ${f && 'name' in f ? f.name : 'your card'}. The same name is used in laptops and desktops`}
        </p>
        <div className="tiles">
          <Tile icon="laptop" title="Laptop" sub="It folds shut" onClick={() => chosenForm('laptop')} />
          <Tile icon="desktop" title="Desktop PC" sub="A box and a separate screen" onClick={() => chosenForm('desktop')} />
        </div>
      </>
    )
  } else if (step === 'found-second') {
    const f = draft.found
    body = (
      <>
        {title('Does it have a graphics card too?')}
        <p className="lead">
          I only see the built-in graphics ({f && 'name' in f ? f.name : 'built in'}). Some computers also have a stronger card that my check can miss.{' '}
          {draft.form === 'laptop' ? 'Look for an NVIDIA or RTX sticker next to the keyboard' : 'Gaming PCs nearly always have one'}
        </p>
        <div className="tiles one">
          <Tile title="No, or I don't see one" onClick={() => go('found', { card: null })} />
          <Tile title="Yes, it has one" onClick={() => go(draft.form === 'laptop' ? 'laptop-list' : 'pc-card')} />
        </div>
        <WhereToLook os="windows" about="card" />
      </>
    )
  } else if (step === 'found-size') {
    const f = draft.found?.kind === 'unlisted' ? draft.found : null
    const use = (gb: number) => go('found', { card: closestCard(draft.form, gb), guessed: guess('card') })
    body = (
      <>
        {title('I know your card, but not its numbers')}
        <p className="lead">
          I found {f?.name}. It isn't on my list yet, so I'll use the closest one. How much graphics card memory does yours have?
        </p>
        <div className="pills">
          {(f?.memoryGB ? [f.memoryGB] : [2, 4, 6, 8, 10, 12, 16, 24]).map((gb) => (
            <Pill key={gb} label={`${gb} GB`} onClick={() => use(gb)} />
          ))}
        </div>
        <button type="button" className="quiet" onClick={() => use(4)}>
          I'm not sure, use 4 GB
        </button>
        <WhereToLook os="windows" about="card" />
      </>
    )
  } else if (step === 'found') {
    body = (
      <FoundCard
        draft={draft}
        heading={title}
        onCard={(card) => setDraft((d) => ({ ...d, card }))}
        onYes={(ram, sure) => done(ram, sure ? draft.guessed : guess('ram'))}
        onNo={() => {
          setDraft({ ...EMPTY, memory: draft.memory })
          setTrail(['home', 'which'])
        }}
      />
    )
  } else {
    const f = draft.found
    const maker = f?.kind === 'masked' ? MAKER_NAME[f.vendor] : null
    body = (
      <>
        {title(maker ? 'Your browser hides the name of your card' : "I couldn't see your graphics card")}
        <p className="lead">
          {maker
            ? `It does that to keep you private. I can tell ${maker} made it, but not which one. Open this page in Chrome or Edge and I can look again, or pick it with me now`
            : "Your browser doesn't show it to me. That's fine, a couple of taps gets us there"}
        </p>
        <button type="button" className="go" onClick={() => go('which')}>
          Pick it with me
        </button>
        <WhereToLook />
      </>
    )
  }

  const firstTime = !home && sameMachine(rig, START_RIG)
  return (
    <dialog
      ref={dialog}
      className="start"
      aria-labelledby="start-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="start-bar">
        {trail.length > 1 ? (
          <button type="button" className="quiet" onClick={back}>
            Back
          </button>
        ) : (
          <span className="start-brand">Rig Builder</span>
        )}
        <button type="button" className="quiet" onClick={close}>
          {firstTime ? 'Skip, show me an example' : 'Close'}
        </button>
      </div>
      <div className="start-body">{body}</div>
    </dialog>
  )
}

/** "Here's what I found": every line can be fixed before saying yes */
function FoundCard({
  draft,
  heading,
  onCard,
  onYes,
  onNo,
}: {
  draft: Draft
  heading: (text: string) => React.ReactNode
  onCard: (p: HardwarePart) => void
  onYes: (ramGB: number, sure: boolean) => void
  onNo: () => void
}) {
  const f = draft.found
  const m = draft.memory
  const machine = draft.mac
  const sizes = machine ? memorySizes(machine) : null
  const low = draft.form === 'desktop' ? 16 : 8
  const first = m ? (sizes ? (sizes.find((s) => s >= m.gb) ?? sizes[0]) : m.gb) : sizes ? sizes[0] : low
  const [ram, setRam] = useState(first)
  const [touched, setTouched] = useState(false)
  const options = f?.kind === 'card' && draft.card && f.options.includes(draft.card) ? f.options : []
  const listed = f?.kind === 'card' || !draft.card
  const none =
    f?.kind === 'unlisted'
      ? `${f.name} is too small to help much, so I'll leave it out`
      : f?.kind === 'builtin'
        ? `Only the built-in graphics (${f.name})`
        : 'None'

  return (
    <>
      {heading('Is this your computer?')}
      <p className="lead">This is a guess from what your browser told me. Fix anything that looks wrong</p>
      <dl className="found">
        <div>
          <dt>{machine ? 'Chip' : 'Graphics card'}</dt>
          <dd>
            {machine ? (
              <>
                <b>AMD Ryzen AI Max</b>
                <small>I think, going by {f && 'name' in f ? f.name : 'its graphics'}. The chip and the AI share one big memory</small>
              </>
            ) : draft.card ? (
              <>
                <b>
                  {shortName(draft.card)}
                  {draft.form === 'laptop' ? ' laptop' : ''}
                </b>
                <small>
                  {options.length > 1 ? 'This one is sold with different amounts of memory. Pick yours' : `${draft.card.memoryGB} GB of graphics card memory`}
                  {!listed && f && 'name' in f && f.kind === 'unlisted' ? `. It's the closest one I have to your ${f.name}` : ''}
                </small>
                {options.length > 1 && (
                  <div className="pills">
                    {options.map((o) => (
                      <Pill key={o.id} label={`${o.memoryGB} GB`} on={o.id === draft.card!.id} onClick={() => onCard(o)} />
                    ))}
                  </div>
                )}
                {options.length > 1 && <small>Not sure? Leave it on {options[0].memoryGB} GB so I don't promise too much</small>}
                {ALSO_SOLD[draft.card.id] && f?.kind === 'card' && <small>{ALSO_SOLD[draft.card.id]}</small>}
              </>
            ) : (
              <b>{none}</b>
            )}
          </dd>
        </div>
        <div>
          <dt>{machine ? 'Memory' : 'Regular memory (RAM)'}</dt>
          <dd>
            <small>
              {m
                ? m.orMore
                  ? `Your browser says at least ${m.gb} GB. It stops counting there, so pick more if you have more`
                  : `Your browser says about ${m.gb} GB. It rounds the number`
                : `Your browser won't tell me this one. Pick it, or leave it on ${first} GB if you're not sure`}
            </small>
            {sizes ? (
              <div className="pills">
                {sizes.map((gb) => (
                  <Pill
                    key={gb}
                    label={`${gb} GB`}
                    on={gb === ram}
                    onClick={() => {
                      setRam(gb)
                      setTouched(true)
                    }}
                  />
                ))}
              </div>
            ) : (
              <RamPills
                value={ram}
                onPick={(gb) => {
                  setRam(gb)
                  setTouched(true)
                }}
              />
            )}
          </dd>
        </div>
      </dl>
      <button type="button" className="go" onClick={() => onYes(ram, touched || (!!m && !m.orMore))}>
        Yes, that's mine
      </button>
      <button type="button" className="quiet" onClick={onNo}>
        No, let me pick it
      </button>
      <WhereToLook />
      <p className="fine">I checked this in your browser. Nothing was sent anywhere</p>
    </>
  )
}
