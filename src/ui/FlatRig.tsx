import { useMemo, type ReactNode } from 'react'
import { derive } from '../logic/rig'
import { FLAT, FLAT_H, FLAT_W, flatKind } from '../share/flat'
import { useStore } from '../store'
import './flat.css'

/** The flat drawing that stands in for the 3D rig, with a line saying what's going on */
export function FlatRig({ children, busy = false }: { children: ReactNode; busy?: boolean }) {
  const rig = useStore((s) => s.rig)
  const art = useMemo(() => FLAT[flatKind(derive(rig))], [rig])
  return (
    <div className={busy ? 'flat-rig busy' : 'flat-rig'}>
      <svg viewBox={`0 0 ${FLAT_W} ${FLAT_H}`} aria-hidden="true">
        <path className="flat-body" d={art.body} style={{ fill: rig.cosmetics.caseColor }} />
        <path className="flat-lines" d={art.lines} />
        <path className="flat-glow" d={art.glow} />
      </svg>
      <div className="flat-say">{children}</div>
    </div>
  )
}

/** Shown when this device can't draw 3D, or the 3D stopped working */
export function No3D({ broke = false }: { broke?: boolean }) {
  return (
    <FlatRig>
      <p role="status">
        {broke ? 'The 3D picture stopped working. ' : "This browser can't show the 3D picture. "}
        Everything else still works
      </p>
      {broke && (
        // the rig is saved in the address, so it is still there after a reload
        <button type="button" onClick={() => location.reload()}>
          Load it again
        </button>
      )}
    </FlatRig>
  )
}
