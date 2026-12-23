import type { CardId, Review, Word } from '../types'
import { nextLearningDay, startOfLearningDay } from './day'
import { replay, type CardState } from './replay'

const MAX_REVIEWS = 60

export interface DayPlan {
  reviews: CardId[] // most overdue first
  waiting: number // due reviews beyond the session limit
  newWords: string[]
}

interface ScheduledCard {
  id: CardId
  due: Date
}

/** `words` must contain only released words. */
export function planDay(words: readonly Word[], reviews: readonly Review[], now: Date, newPerDay = 8): DayPlan {
  const states = replay(reviews)
  const today = startOfLearningDay(now)
  const tomorrow = nextLearningDay(now)

  const due = words
    .flatMap((word) => scheduledCards(word, states))
    .filter((card) => card.due < tomorrow)
    .sort((a, b) => a.due.getTime() - b.due.getTime() || (a.id < b.id ? -1 : 1))

  const firstSeen = (word: Word) => states.get(`${word.id}:meaning`)?.firstSeen
  const startedToday = words.filter((word) => (firstSeen(word) ?? 0) >= today).length
  const newAllowed = due.length > MAX_REVIEWS ? 0 : Math.max(0, newPerDay - startedToday)

  return {
    reviews: due.slice(0, MAX_REVIEWS).map((card) => card.id),
    waiting: Math.max(0, due.length - MAX_REVIEWS),
    newWords: words.filter((word) => !firstSeen(word)).slice(0, newAllowed).map((word) => word.id),
  }
}

/** Article and Listening cards unlock the learning day after the first correct Meaning answer. */
function scheduledCards(word: Word, states: ReadonlyMap<CardId, CardState>): ScheduledCard[] {
  const meaning = states.get(`${word.id}:meaning`)
  const unlocks = meaning?.firstCorrect ? nextLearningDay(meaning.firstCorrect) : undefined
  const candidates: { id: CardId; due: Date | undefined }[] = [{ id: `${word.id}:meaning`, due: meaning?.due }]
  for (const kind of word.type === 'noun' ? (['article', 'listening'] as const) : (['listening'] as const)) {
    const id: CardId = `${word.id}:${kind}`
    candidates.push({ id, due: states.get(id)?.due ?? unlocks })
  }
  return candidates.filter((card): card is ScheduledCard => card.due !== undefined)
}
