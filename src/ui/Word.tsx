import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import words from '../data/words.json'
import './word.css'

export type WordId = keyof typeof words

/** Space kept between the explanation and the word, and between it and the edge of the screen */
const GAP = 8
const EDGE = 12

/**
 * A hard word with its plain meaning one tap away: <Word id="ram">regular memory (RAM)</Word>
 *
 * It is a real button, so don't put it inside another button or a link. The explanation is drawn on
 * top of the whole page, so a scrolling panel can't cut it off, and it is kept inside the screen
 */
export function Word({ id, children }: { id: WordId; children?: ReactNode }) {
  const { title, say } = words[id]
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)

  const place = useCallback(() => {
    const b = box.current
    const a = button.current?.getBoundingClientRect()
    if (!b || !a) return
    const w = document.documentElement.clientWidth
    const h = window.innerHeight
    // the word was scrolled away, so the explanation goes with it
    if (a.bottom < 0 || a.top > h) return setOpen(false)
    const left = a.left + a.width / 2 - b.offsetWidth / 2
    const below = a.bottom + GAP
    const above = a.top - GAP - b.offsetHeight
    const top = below + b.offsetHeight <= h - EDGE || above < EDGE ? below : above
    b.style.left = `${Math.max(EDGE, Math.min(left, w - b.offsetWidth - EDGE))}px`
    b.style.top = `${Math.max(EDGE, Math.min(top, h - b.offsetHeight - EDGE))}px`
  }, [])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place])

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      const t = e.target as Node
      if (!button.current?.contains(t) && !box.current?.contains(t)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // only close this, not a menu or panel behind it
      e.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', key, true)
    window.addEventListener('scroll', place, { capture: true, passive: true })
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, place])

  return (
    <span className="word-wrap">
      <button
        ref={button}
        type="button"
        className="word"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((o) => !o)
        }}
        // tabbing on to the next thing closes it, tapping the explanation itself doesn't
        onBlur={(e) => e.relatedTarget && setOpen(false)}
      >
        {children ?? title}
        <span className="sr-only">, what does this mean?</span>
      </button>
      {/* read out by screen readers when it opens, right after the word */}
      <span className="sr-only" role="status">
        {open ? say : ''}
      </span>
      {open &&
        createPortal(
          <div ref={box} className="word-box" aria-hidden="true" onClick={(e) => e.stopPropagation()}>
            <strong>{title}</strong>
            <p>{say}</p>
          </div>,
          document.body,
        )}
    </span>
  )
}
