import { expect, test } from 'vitest'
import { review, word } from '../test-helpers'
import type { Review, Word } from '../types'
import { createApp, type Line } from './app'

const rent = word({ id: 'miete', german: 'Miete', plural: 'Mieten', english: 'rent', example: 'Die Miete ist hoch.' })
const weather = word({ id: 'wetter', article: 'das', german: 'Wetter', plural: null, english: 'weather' })
const old = (cardId: Review['cardId'], time = '2026-12-20T09:00:00') =>
  review({ cardId, time: new Date(time).toISOString() })

async function setup(words: Word[], log: Review[] = [], voice = true) {
  const lines: Line[] = []
  const spoken: string[] = []
  const saved = [...log]
  const clock = { now: new Date('2026-12-23T10:00:00') }
  const disk = { full: false }
  let n = 0
  const app = await createApp({
    words,
    store: {
      all: async () => [...log],
      add: async (r) => { if (disk.full) throw new Error('full'); saved.push(r) },
    },
    speak: voice ? (text) => { spoken.push(text) } : null,
    now: () => clock.now,
    newId: () => `new${++n}`,
    print: (line) => { lines.push(line) },
  })
  const send = async (...inputs: string[]) => { for (const i of inputs) await app.submit(i) }
  const last = (kind: Line['kind']) => lines.filter((l) => l.kind === kind).at(-1)?.text
  return { app, send, last, lines, spoken, saved, clock, disk }
}

test('shows what is due when the app opens', async () => {
  expect((await setup([rent, weather])).last('info')).toBe('0 reviews, 2 new words, 0/2 learned')
})
test('a new word is introduced, then asked', async () => {
  const t = await setup([rent])
  await t.send('/start')
  expect(t.last('info')).toBe('New word\ndie Miete, die Mieten\nrent\nDie Miete ist hoch.\nThe flat is small.')
  expect(t.last('prompt')).toBe('[1 left] meaning\nrent')
})
test('a correct answer is saved before the next exercise', async () => {
  const t = await setup([rent, weather])
  await t.send('/start', 'miete')
  expect(t.saved).toMatchObject([{ cardId: 'miete:meaning', grade: 'Good', answer: 'miete', practice: false }])
  expect(t.last('right')).toBe('Correct: die Miete, die Mieten\nNouns start with a capital letter.\nDie Miete ist hoch.')
  expect(t.last('prompt')).toBe('[2 left] meaning\nweather')
})
test('wrong answers and /show count as not known', async () => {
  const t = await setup([rent, weather])
  await t.send('/start', 'Mitte', '/show')
  expect(t.saved.map((r) => r.grade)).toEqual(['Again', 'Again'])
  expect(t.lines.filter((l) => l.kind === 'wrong').map((l) => l.text.split('\n')[0]))
    .toEqual(['Not quite: die Miete, die Mieten', 'Answer: das Wetter (no plural)'])
})
test('article: a number answers, other text is not graded', async () => {
  const t = await setup([rent], [old('miete:meaning'), old('miete:article', '2026-12-19T09:00:00')])
  await t.send('/start')
  expect(t.last('prompt')).toBe('[3 left] article\n___ Miete   1 der   2 die   3 das')
  await t.send('4')
  expect(t.saved).toHaveLength(2)
  await t.send('1')
  expect(t.saved.at(-1)).toMatchObject({ cardId: 'miete:article', grade: 'Again', answer: 'der' })
  expect(t.last('wrong')).toContain('It is: die Miete')
})
test('listening speaks the word by itself and on /play', async () => {
  const t = await setup([rent], [old('miete:meaning'), old('miete:listening', '2026-12-19T09:00:00')])
  await t.send('/start', '/play')
  expect(t.last('prompt')).toBe('[3 left] listening\nType what you hear.')
  expect(t.spoken).toEqual(['die Miete', 'die Miete'])
})
test('/play never gives away the current answer', async () => {
  const t = await setup([rent, weather])
  await t.send('/start', '/play')
  expect(t.spoken).toEqual([])
  await t.send('Miete', '/play')
  expect(t.spoken).toEqual(['die Miete. Die Miete ist hoch.'])
})
test('/hard then /easy: each correction replaces the one before', async () => {
  const t = await setup([rent, weather])
  await t.send('/start', 'Miete', '/hard', '/easy')
  const [first, hard, easy] = t.saved
  expect(hard).toMatchObject({ grade: 'Hard', replaces: first!.id, time: first!.time, cardId: first!.cardId })
  expect(easy).toMatchObject({ grade: 'Easy', replaces: hard!.id, time: first!.time })
})
test('/easy on the only card left finishes the session', async () => {
  const t = await setup([rent])
  await t.send('/start', 'Miete', '/easy')
  expect(t.last('info')).toBe('Session done: 1 answer.\nCome back tomorrow.')
})
test('/easy after a wrong answer changes nothing', async () => {
  const t = await setup([rent, weather])
  await t.send('/start', 'Mitte', '/easy')
  expect(t.saved).toHaveLength(1)
})
test('if saving fails, say so and ask the same thing again', async () => {
  const t = await setup([rent, weather])
  await t.send('/start')
  t.disk.full = true
  await t.send('Miete')
  expect(t.last('error')).toBe('Could not save. Please try again.')
  expect(t.last('right')).toBeUndefined()
  t.disk.full = false
  await t.send('Miete')
  expect(t.saved).toHaveLength(1)
})
test('/stop keeps answers and /start resumes with the rest', async () => {
  const t = await setup([rent, weather])
  await t.send('/start', 'Miete', '/stop', '/start')
  expect(t.saved).toHaveLength(1)
  expect(t.last('prompt')).toBe('[2 left] meaning\nweather')
})
test('finishing the session', async () => {
  const t = await setup([rent])
  await t.send('/start', 'Miete', 'Miete')
  expect(t.last('info')).toBe('Session done: 2 answers.\nCome back tomorrow.')
  await t.send('/start')
  expect(t.last('info')).toBe('Nothing left for today. Come back tomorrow.')
})
test('without a voice: no listening, and /play explains why', async () => {
  const t = await setup([rent], [old('miete:meaning')], false)
  expect(t.last('info')).toBe('2 reviews, 0 new words, 1/1 learned')
  await t.send('/play')
  expect(t.last('info')).toBe('No German voice on this device.')
})
test('buttons cover everything needed at that moment', async () => {
  const t = await setup([rent, weather])
  const labels = () => t.app.actions().map((a) => a.label)
  expect(labels()).toEqual(['/start', '/help'])
  await t.send('/start')
  expect(labels()).toEqual(['/show', '/stop'])
  await t.send('Miete')
  expect(labels()).toEqual(['/show', '/play', '/hard', '/easy', '/stop'])
  const a = await setup([rent], [old('miete:meaning'), old('miete:article', '2026-12-19T09:00:00')])
  await a.send('/start')
  expect(a.app.actions().map((x) => x.input)).toEqual(['1', '2', '3', '/stop'])
  expect(a.app.wantsTyping()).toBe(false)
})
test('inputs sent quickly are handled one after another', async () => {
  const t = await setup([rent, weather])
  await Promise.all(['/start', 'Miete', 'Wetter'].map((i) => t.app.submit(i)))
  expect(t.saved.map((r) => r.cardId)).toEqual(['miete:meaning', 'wetter:meaning'])
})
test('/play stays silent when the next question is about the same word', async () => {
  const t = await setup([rent])
  await t.send('/start', 'Miete', '/play')
  expect(t.spoken).toEqual([])
  expect(t.app.actions().map((a) => a.label)).not.toContain('/play')
})
test('after the first 60 reviews, says how many still wait', async () => {
  const many = Array.from({ length: 21 }, (_, i) => word({ id: `w${i}` }))
  const t = await setup(many, many.map((w) => old(`${w.id}:meaning`)))
  expect(t.last('info')).toBe('63 reviews, 0 new words, 21/21 learned')
  await t.send('/start')
  for (let i = 0; i < 500 && t.app.actions()[0]?.input !== '/start'; i++) {
    await t.send(t.app.wantsTyping() ? 'Wohnung' : '2')
  }
  expect(t.last('info')).toMatch(/^Session done: \d+ answers\.\n3 reviews still waiting\. Type \/start to go on\.$/)
})
