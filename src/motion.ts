// One place that decides how much the 3D scene moves.
// `still` follows the system "reduce motion" setting; `spin` is the user's play / pause.
import { useSyncExternalStore } from 'react'

const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null

export const motion = {
  /** system asks for less motion: no drop-ins, no spinning fans, no breathing lights */
  still: query?.matches ?? false,
  /** the showroom turntable */
  spin: !(query?.matches ?? false),
}

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

query?.addEventListener('change', (e) => {
  motion.still = e.matches
  if (e.matches) motion.spin = false
  emit()
})

export function setSpin(on: boolean) {
  motion.spin = on
  emit()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useSpin(): boolean {
  return useSyncExternalStore(subscribe, () => motion.spin)
}
