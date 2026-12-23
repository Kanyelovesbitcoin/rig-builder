import type { ModelEntry, ModelUse } from '../types'
import { voiceJob, type Pick } from './fit'

const JOBS: Record<Exclude<ModelUse, 'voice'>, string> = {
  chat: 'Chatting',
  code: 'Writing code',
  reasoning: 'Hard questions',
  vision: 'Looking at pictures',
  image: 'Making pictures',
  video: 'Making videos',
}

const VOICE_JOBS = { stt: 'Turning talking into text', tts: 'Reading text out loud' } as const

/** One of a model's jobs, in a few plain words */
export const wordsForUse = (use: ModelUse, m: ModelEntry) => (use === 'voice' ? VOICE_JOBS[voiceJob(m)] : JOBS[use])

/** What a model is mainly for, in a few plain words */
export const jobWords = (m: ModelEntry) => wordsForUse(m.use[0], m)

/** The same for one of my picks, which goes by the job it was picked for */
export const pickWords = (p: Pick) => wordsForUse(p.use, p.fit.model)
