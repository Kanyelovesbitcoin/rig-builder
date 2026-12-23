import { lazy, Suspense, useEffect, useMemo, useRef } from 'react'
import { fitAll } from './logic/fit'
import { derive } from './logic/rig'
import { useStore } from './store'
import { ModelList } from './ui/ModelList'
import { ChangeComputer, Facts, Ladder, Looks, RigTitle, StageButtons, Upgrades, ViewSwitch, WhoseRig } from './ui/Panels'
import { SearchBox } from './ui/SearchBox'
import { Start } from './ui/Start'
import './ui/start.css'

const loadScene = () => import('./ui/RigScene')
const RigScene = lazy(loadScene)

/**
 * The page scrolls when the wheel is over the 3D view. Zooming with the wheel starts once
 * someone has clicked the rig, and stops when the pointer leaves it
 */
function useCalmWheel() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    let armed = false
    const arm = () => void (armed = true)
    const rest = () => void (armed = false)
    const wheel = (e: WheelEvent) => {
      if (!armed && !e.ctrlKey) e.stopPropagation()
    }
    el.addEventListener('pointerdown', arm)
    el.addEventListener('pointerleave', rest)
    el.addEventListener('wheel', wheel, { capture: true, passive: true })
    return () => {
      el.removeEventListener('pointerdown', arm)
      el.removeEventListener('pointerleave', rest)
      el.removeEventListener('wheel', wheel, { capture: true })
    }
  }, [])
  return box
}

export default function App() {
  const rig = useStore((s) => s.rig)
  const rev = useStore((s) => s.rev)
  const start = useStore((s) => s.start)
  const d = useMemo(() => derive(rig), [rig])
  const fits = useMemo(() => fitAll(d), [d])
  const canvas = useCalmWheel()

  // the whole interface picks up the rig's glow color
  useEffect(() => {
    document.documentElement.style.setProperty('--accent', rig.cosmetics.rgb ? rig.cosmetics.accent : '#9aa3b2')
  }, [rig.cosmetics.accent, rig.cosmetics.rgb])

  // the first step just closed: land on the name of the computer
  const was = useRef(start)
  useEffect(() => {
    if (was.current && !start) {
      window.scrollTo({ top: 0 })
      document.getElementById('rig-title')?.focus({ preventScroll: true })
    }
    was.current = start
  }, [start])

  return (
    <div className="app easy">
      <header className="bar">
        <div className="logo">
          <span aria-hidden="true" />
          Rig Builder
        </div>
        <SearchBox />
        <ChangeComputer />
      </header>

      <WhoseRig rig={rig} d={d} fits={fits} />

      <main className="me">
        <div className="stage">
          <div ref={canvas} className="stage-canvas" role="img" aria-label={`3D model of ${d.title}. Drag to spin it`}>
            <Suspense fallback={<div className="stage-loading">Building your rig</div>}>
              <RigScene rig={rig} d={d} />
            </Suspense>
          </div>
          <div className="hud">
            <RigTitle rig={rig} d={d} fits={fits} />
            <ViewSwitch rig={rig} d={d} />
          </div>
          <StageButtons />
        </div>
        <Facts rig={rig} d={d} />
      </main>

      <aside className="side">
        <ModelList fits={fits} d={d} rev={rev} />
      </aside>

      <div className="more">
        <Upgrades rig={rig} d={d} />
        <Ladder rig={rig} d={d} />
        <Looks rig={rig} />
      </div>

      <Start />
    </div>
  )
}
