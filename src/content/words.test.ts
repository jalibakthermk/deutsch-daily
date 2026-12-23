import { expect, test } from 'vitest'
import words from './words.json'
import { validateWords } from './validate'

test('words.json has 30 valid words, 20 of them nouns', () => {
  expect(validateWords(words)).toEqual([])
  expect(words).toHaveLength(30)
  expect(words.filter((w) => w.type === 'noun')).toHaveLength(20)
})
