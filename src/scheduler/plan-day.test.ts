import { afterEach, beforeEach, expect, test } from 'vitest'
import { review, word } from '../test-helpers'
import { nextLearningDay, startOfLearningDay } from './day'
import { planDay } from './plan-day'

const originalTZ = process.env.TZ
beforeEach(() => { process.env.TZ = 'Asia/Kolkata' })
afterEach(() => { process.env.TZ = originalTZ })

const words = (n: number) => Array.from({ length: n }, (_, i) => word({ id: `w${i}` }))
const at = (local: string) => new Date(`${local}+05:30`)
const learn = (id: string, local: string) =>
  review({ cardId: `${id}:meaning`, time: at(local).toISOString() })

test('the learning day changes at 04:00 local time', () => {
  expect(startOfLearningDay(at('2026-12-23T03:59:00'))).toEqual(at('2026-12-22T04:00:00'))
  expect(startOfLearningDay(at('2026-12-23T04:00:00'))).toEqual(at('2026-12-23T04:00:00'))
})
test('the day is still 04:00 to 04:00 when German clocks change', () => {
  process.env.TZ = 'Europe/Berlin'
  expect(nextLearningDay(new Date('2027-03-27T12:00:00Z')).toISOString()).toBe('2027-03-28T02:00:00.000Z')
})
test('a first day offers 8 new words and no reviews', () => {
  const plan = planDay(words(20), [], at('2026-12-23T10:00:00'))
  expect(plan.reviews).toEqual([])
  expect(plan.waiting).toBe(0)
  expect(plan.newWords).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7'])
})
test('words already started today count towards the limit', () => {
  const plan = planDay(words(20), [learn('w0', '2026-12-23T09:00:00')], at('2026-12-23T10:00:00'))
  expect(plan.newWords).toHaveLength(7)
  expect(plan.reviews).toEqual(['w0:meaning'])
})
test('article and listening unlock the next learning day', () => {
  const log = [learn('w0', '2026-12-23T09:00:00'), learn('w0', '2026-12-23T09:10:00')]
  expect(planDay(words(1), log, at('2026-12-23T10:00:00')).reviews).toEqual([])
  expect(planDay(words(1), log, at('2026-12-24T10:00:00')).reviews).toEqual(['w0:article', 'w0:listening'])
})
test('a word that is not a noun has no article card', () => {
  const verb = word({ id: 'w0', type: 'verb', article: undefined })
  expect(planDay([verb], [learn('w0', '2026-12-20T09:00:00')], at('2026-12-23T10:00:00')).reviews)
    .toEqual(['w0:meaning', 'w0:listening'])
})
test('after a missed week: 60 reviews, the rest wait, no new words', () => {
  const log = Array.from({ length: 30 }, (_, i) => learn(`w${i}`, `2026-12-10T09:${10 + i}:00`))
  const plan = planDay(words(40), log, at('2026-12-23T10:00:00'))
  expect(plan.reviews).toHaveLength(60)
  expect(plan.reviews[0]).toBe('w0:meaning')
  expect(plan.waiting).toBe(30)
  expect(plan.newWords).toEqual([])
})
test('reviews of a word no longer in the word list are ignored', () => {
  expect(planDay(words(1), [learn('gone', '2026-12-20T09:00:00')], at('2026-12-23T10:00:00')))
    .toEqual({ reviews: [], waiting: 0, newWords: ['w0'] })
})
