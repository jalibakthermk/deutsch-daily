import { createEmptyCard, fsrs, Rating, type Card } from 'ts-fsrs'
import type { CardId, Review } from '../types'

export interface CardState {
  due: Date
  firstSeen: Date
  firstCorrect: Date | null
}

const scheduler = fsrs()

/** Calculates every card's schedule. The order of the log and duplicate entries do not matter. */
export function replay(reviews: readonly Review[]): Map<CardId, CardState> {
  const cards = new Map<CardId, Card>()
  const states = new Map<CardId, CardState>()
  for (const { cardId, time, grade } of effectiveReviews(reviews)) {
    const at = new Date(time)
    const { card } = scheduler.next(cards.get(cardId) ?? createEmptyCard(at), at, Rating[grade])
    const before = states.get(cardId)
    cards.set(cardId, card)
    states.set(cardId, {
      due: card.due,
      firstSeen: before?.firstSeen ?? at,
      firstCorrect: before?.firstCorrect ?? (grade === 'Again' ? null : at),
    })
  }
  return states
}

/** The entries that count, oldest first. ts-fsrs throws if a review is earlier than the one before it. */
function effectiveReviews(reviews: readonly Review[]): Review[] {
  const unique = [...new Map(reviews.map((r) => [r.id, r])).values()]
  const replaced = new Set(unique.map((r) => r.replaces))
  const sorted = unique
    .filter((r) => !r.practice && !replaced.has(r.id))
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time) || (a.id < b.id ? -1 : 1))
  // Two corrections of one review share its time, so only one of them may count.
  return [...new Map(sorted.map((r) => [r.replaces ?? r.id, r])).values()]
}
