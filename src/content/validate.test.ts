import { expect, test } from 'vitest'
import { word } from '../test-helpers'
import { releasedWords, validateWords } from './validate'

test('accepts a valid noun', () => {
  expect(validateWords([word()])).toEqual([])
})
test.each([
  [{ article: undefined }, 'wohnung: noun needs an article'],
  [{ plural: undefined }, 'wohnung: noun needs a plural or null'],
  [{ type: 'verb' }, 'wohnung: only nouns have an article'],
  [{ example: ' ' }, 'wohnung: missing example'],
  [{ topic: 'cars' }, 'wohnung: invalid topic'],
  [{ checked: 'yes' }, 'wohnung: checked must be true or false'],
  [{ id: 'a:b' }, 'a:b: invalid id'],
])('rejects %o', (change, message) => {
  expect(validateWords([{ ...word(), ...change }])).toContain(message)
})
test('rejects duplicate ids', () => {
  expect(validateWords([word(), word()])).toEqual(['wohnung: duplicate id'])
})
test('releases only checked words', () => {
  const words = [word({ id: 'a', checked: true }), word({ id: 'b', checked: false })]
  expect(releasedWords(words).map((w) => w.id)).toEqual(['a'])
})
