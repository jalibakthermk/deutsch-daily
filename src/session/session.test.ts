import { expect, test } from 'vitest'
import { review, word } from '../test-helpers'
import type { CardId, Grade, Review } from '../types'
import { nextExercise, startSession } from './session'

const start = new Date('2026-12-23T10:00:00')
const words = (n: number) => Array.from({ length: n }, (_, i) => word({ id: `w${i}` }))
const seen = (cardId: CardId, time: string) => review({ cardId, time: new Date(time).toISOString() })

/** Plays a session, 10 seconds per answer, and returns the cards in the order shown. */
function play(count: number, log: Review[], grade: (id: CardId, turn: number) => Grade = () => 'Good') {
  const list = words(count)
  const session = startSession(list, log, start)
  const shown: CardId[] = []
  for (let turn = 0; turn < 500; turn++) {
    const now = new Date(start.getTime() + turn * 10_000)
    const next = nextExercise(session, list, log, now, shown.at(-1))
    if (!next) return shown
    shown.push(next.cardId)
    log.push(review({ cardId: next.cardId, time: now.toISOString(), grade: grade(next.cardId, turn) }))
  }
  throw new Error('the session never ended')
}

test('8 new words answered correctly take 16 answers, each word shown twice', () => {
  const shown = play(20, [])
  expect(shown).toHaveLength(16)
  expect(new Set(shown.slice(0, 8))).toEqual(new Set(shown.slice(8)))
})
test('due reviews come before new words', () => {
  const log = [seen('w3:meaning', '2026-12-20T09:00:00')]
  const next = nextExercise(startSession(words(5), log, start), words(5), log, start)
  expect(next).toMatchObject({ cardId: 'w3:meaning', isNew: false })
})
test('a new word is marked as new only the first time', () => {
  const session = startSession(words(1), [], start)
  expect(nextExercise(session, words(1), [], start)).toMatchObject({ isNew: true, left: 1 })
  const log = [seen('w0:meaning', '2026-12-23T10:00:00')]
  expect(nextExercise(session, words(1), log, start)).toMatchObject({ isNew: false, left: 1 })
})
test('a wrong answer comes back in the same session, but not immediately', () => {
  const shown = play(3, [], (_, turn) => (turn === 0 ? 'Again' : 'Good'))
  expect(shown[0]).toBe('w0:meaning')
  expect(shown[1]).not.toBe('w0:meaning')
  expect(shown.filter((id) => id === 'w0:meaning').length).toBeGreaterThan(1)
})
test('reviews beyond the first 60 do not enter the session', () => {
  const log = words(30).map((w, i) => seen(`${w.id}:meaning`, `2026-12-10T09:${10 + i}:00`))
  expect(startSession(words(30), log, start).cards.size).toBe(60)
  expect(new Set(play(30, log)).size).toBe(60)
})
test('without a German voice there are no listening cards', () => {
  const log = [seen('w0:meaning', '2026-12-20T09:00:00')]
  expect([...startSession(words(1), log, start, false).cards]).toEqual(['w0:meaning', 'w0:article'])
})
