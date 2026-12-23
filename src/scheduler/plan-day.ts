import type { CardId, Review, Word } from '../types'
import { nextLearningDay, startOfLearningDay } from './day'
import { replay, type CardState } from './replay'

const MAX_REVIEWS = 60

export interface DayPlan {
  reviews: CardId[] // most overdue first
  waiting: number // due reviews beyond the session limit
  newWords: string[]
}

export interface ScheduledCard {
  id: CardId
  due: Date
}

/** Every card due before the next learning day, most overdue first. `words` must contain only released words. */
export function dueCards(
  words: readonly Word[],
  reviews: readonly Review[],
  now: Date,
  canListen = true,
): ScheduledCard[] {
  const states = replay(reviews)
  const tomorrow = nextLearningDay(now)
  return words
    .flatMap((word) => scheduledCards(word, states, canListen))
    .filter((card) => card.due < tomorrow)
    .sort((a, b) => a.due.getTime() - b.due.getTime() || (a.id < b.id ? -1 : 1))
}

export function planDay(
  words: readonly Word[],
  reviews: readonly Review[],
  now: Date,
  newPerDay = 8,
  canListen = true,
): DayPlan {
  const states = replay(reviews)
  const today = startOfLearningDay(now)
  const due = dueCards(words, reviews, now, canListen)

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
function scheduledCards(word: Word, states: ReadonlyMap<CardId, CardState>, canListen: boolean): ScheduledCard[] {
  const meaning = states.get(`${word.id}:meaning`)
  const unlocks = meaning?.firstCorrect ? nextLearningDay(meaning.firstCorrect) : undefined
  const candidates: { id: CardId; due: Date | undefined }[] = [{ id: `${word.id}:meaning`, due: meaning?.due }]
  const addUnlockable = (id: CardId) => candidates.push({ id, due: states.get(id)?.due ?? unlocks })
  if (word.type === 'noun') addUnlockable(`${word.id}:article`)
  if (canListen) addUnlockable(`${word.id}:listening`)
  return candidates.filter((card): card is ScheduledCard => card.due !== undefined)
}
