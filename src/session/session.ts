import { dueCards, planDay } from '../scheduler/plan-day'
import { replay } from '../scheduler/replay'
import type { CardId, CardKind, Review, Word } from '../types'

/** Which cards take part. Everything else is recalculated from the review log. */
export interface Session {
  cards: ReadonlySet<CardId>
  newWords: readonly string[]
  canListen: boolean
}

export interface Exercise {
  cardId: CardId
  kind: CardKind
  word: Word
  isNew: boolean
  left: number // cards not yet finished for today, including this one
}

const meaningCard = (wordId: string): CardId => `${wordId}:meaning`

export function startSession(words: readonly Word[], log: readonly Review[], now: Date, canListen = true): Session {
  const plan = planDay(words, log, now, undefined, canListen)
  return { cards: new Set([...plan.reviews, ...plan.newWords.map(meaningCard)]), newWords: plan.newWords, canListen }
}

/** Reviews due now come first, then new words, then cards due later today. Returns null when finished. */
export function nextExercise(
  session: Session,
  words: readonly Word[],
  log: readonly Review[],
  now: Date,
  last?: CardId,
): Exercise | null {
  const states = replay(log)
  const due = dueCards(words, log, now, session.canListen).filter((card) => session.cards.has(card.id))
  const unseen = session.newWords.map(meaningCard).filter((id) => !states.has(id))
  const queue = [
    ...due.filter((card) => card.due <= now).map((card) => card.id),
    ...unseen,
    ...due.filter((card) => card.due > now).map((card) => card.id),
  ]

  const cardId = queue.find((id) => id !== last) ?? queue[0]
  if (!cardId) return null
  const [wordId, kind] = cardId.split(':') as [string, CardKind]
  const word = words.find((w) => w.id === wordId)
  if (!word) return null
  return { cardId, kind, word, isNew: unseen.includes(cardId), left: queue.length }
}
