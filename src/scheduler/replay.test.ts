import { expect, test } from 'vitest'
import { review } from '../test-helpers'
import { replay } from './replay'

const id = 'wohnung:meaning'
const due = (...r: Parameters<typeof replay>[0]) => replay(r).get(id)?.due.toISOString()
const first = review({ time: '2026-12-23T04:30:00Z' })
const second = review({ time: '2026-12-23T04:40:00Z' })

test('first correct answer returns in 10 minutes, the second in 2 days', () => {
  expect(due(first)).toBe('2026-12-23T04:40:00.000Z')
  expect(due(first, second)).toBe('2026-12-25T04:40:00.000Z')
})
test('a wrong first answer returns in 1 minute and is not a first correct', () => {
  const state = replay([review({ grade: 'Again' })]).get(id)
  expect(state?.due.toISOString()).toBe('2026-12-23T04:31:00.000Z')
  expect(state?.firstCorrect).toBeNull()
})
test('order and duplicates in the log do not matter', () => {
  expect(due(second, first, second)).toBe(due(first, second))
})
test('extra practice does not change the schedule', () => {
  expect(due(first, review({ time: '2026-12-23T05:00:00Z', grade: 'Again', practice: true }))).toBe(due(first))
})
test('a correction replaces the original grade', () => {
  const easy = review({ time: first.time, grade: 'Easy', replaces: first.id })
  expect(due(first, easy)).toBe('2026-12-31T04:30:00.000Z')
})
test('two corrections of one review count as one review', () => {
  const hard = review({ time: first.time, grade: 'Hard', replaces: first.id })
  const easy = review({ time: first.time, grade: 'Easy', replaces: first.id })
  expect(due(first, hard, easy)).toBe(due(first, easy))
  expect(due(easy, hard, first)).toBe(due(first, easy))
})
