// The words every screen uses, so the list, the 3D view and the share card all say the same thing.
// Keep this file free of imports so anything can use it

/** The four answers to "can my computer run it?" */
export const VERDICT_WORDS = { great: 'Runs great', ram: 'Runs well', slow: 'Runs slow', no: 'Too big' } as const

/** A token is a piece of a word, about three quarters of one on average */
const WORDS_PER_TOKEN = 0.75

/** "about 15 words a second" */
export function wordsPerSec(tps: number): string {
  const words = tps * WORDS_PER_TOKEN
  if (words < 1) return 'less than 1 word a second'
  const n = Math.round(words)
  return `about ${n.toLocaleString('en-US')} ${n === 1 ? 'word' : 'words'} a second`
}

/** How that feels. People read about 4 words a second */
export function paceWords(tps: number): string {
  if (tps < 2) return 'Very slow, so be patient'
  if (tps < 6) return 'A bit slower than you read'
  if (tps < 15) return 'About as fast as you read'
  if (tps < 40) return 'Faster than you read'
  return 'Feels instant'
}
