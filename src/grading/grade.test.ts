import { expect, test } from 'vitest'
import { word } from '../test-helpers'
import { gradeTyped, parseArticle } from './grade'

const flat = word()
const road = word({ id: 'strasse', german: 'Straße' })
const nice = word({ id: 'schoen', type: 'adjective', article: undefined, german: 'schön' })
const phone = word({ id: 'handy', article: 'das', german: 'Handy', accepted: ['Mobiltelefon'] })
const how = word({ id: 'wie-gehts', type: 'phrase', article: undefined, german: "Wie geht's?" })

test.each([
  [flat, 'Wohnung'], [flat, '  Wohnung. '], [flat, 'die  Wohnung'],
  [road, 'Strasse'], [nice, 'schoen'], [nice, 'Schön'],
  [nice, 'scho\u0308n'], // decomposed umlaut
  [how, 'wie geht\u2019s'], // iPhone smart apostrophe
])('accepts %o typed as "%s"', (w, input) => {
  expect(gradeTyped(w, input, 'meaning')?.correct).toBe(true)
})
test('a missing umlaut is wrong', () => {
  expect(gradeTyped(nice, 'schon', 'meaning')?.correct).toBe(false)
})
test('lower-case noun is correct, with a capital reminder', () => {
  expect(gradeTyped(flat, 'wohnung', 'meaning')).toEqual(
    { correct: true, article: 'missing', capitalReminder: true })
})
test('a wrong article is reported but does not fail the answer', () => {
  expect(gradeTyped(flat, 'der Wohnung', 'meaning')).toEqual(
    { correct: true, article: 'wrong', capitalReminder: false })
})
test('synonyms count for meaning, not for listening', () => {
  expect(gradeTyped(phone, 'Mobiltelefon', 'meaning')?.correct).toBe(true)
  expect(gradeTyped(phone, 'Mobiltelefon', 'listening')?.correct).toBe(false)
})
test('a blank answer is not graded', () => {
  expect(gradeTyped(flat, '   ', 'meaning')).toBeNull()
})
test('article input: number, word, or not an answer', () => {
  expect(['1', '2', '3', ' Die '].map(parseArticle)).toEqual(['der', 'die', 'das', 'die'])
  expect(['4', '', 'dei'].map(parseArticle)).toEqual([null, null, null])
})
