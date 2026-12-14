import { lazy, Suspense, useEffect, useMemo } from 'react'
import { fitAll } from './logic/fit'
import { derive } from './logic/rig'
import { useStore } from './store'
import { ModelList } from './ui/ModelList'
import { LevelBar, Loadout, Looks, Stats, Upgrades, SpinToggle } from './ui/Panels'
import { SearchBox } from './ui/SearchBox'

const RigScene = lazy(() => import('./ui/RigScene'))

export default function App() {
  const rig = useStore((s) => s.rig)
  const rev = useStore((s) => s.rev)
  const d = useMemo(() => derive(rig), [rig])
  const fits = useMemo(() => fitAll(d), [d])

  // the whole interface picks up the rig's glow color
  useEffect(() => {
    document.documentElement.style.setProperty('--accent', rig.cosmetics.rgb ? rig.cosmetics.accent : '#9aa3b2')
  }, [rig.cosmetics.accent, rig.cosmetics.rgb])

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">Rig Builder</span>
          <span className="brand-tag">See what your computer can run</span>
        </div>
        <SearchBox />
      </header>

      <main className="stage">
        <div className="stage-canvas" role="img" aria-label={`3D model of ${d.title}. Drag to spin it`}>
          <Suspense fallback={<div className="stage-loading">Building your rig</div>}>
            <RigScene rig={rig} d={d} />
          </Suspense>
        </div>
        <SpinToggle />
        <div className="stage-hud">
          <Stats d={d} />
          <Loadout rig={rig} d={d} />
        </div>
      </main>

      <section className="deck">
        <LevelBar rig={rig} d={d} />
        <Upgrades rig={rig} d={d} />
      </section>

      <aside className="side">
        <ModelList fits={fits} d={d} rev={rev} />
        <Looks rig={rig} />
      </aside>
    </div>
  )
}
