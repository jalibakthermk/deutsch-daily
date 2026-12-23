import { afterEach, expect, test, vi } from 'vitest'
import { loadVoices, pickGermanVoice } from './speak'

const v = (lang: string, name = lang) => ({ lang, name })
afterEach(() => vi.useRealTimers())

test('prefers de-DE over other German voices', () => {
  expect(pickGermanVoice([v('en-US'), v('de-AT'), v('de-DE')])?.lang).toBe('de-DE')
})
test('accepts the Android spelling de_DE', () => {
  expect(pickGermanVoice([v('de_DE')])?.lang).toBe('de_DE')
})
test('falls back to another German voice, else null', () => {
  expect(pickGermanVoice([v('en-US'), v('de-CH')])?.lang).toBe('de-CH')
  expect(pickGermanVoice([v('en-US'), v('den-CA')])).toBeNull()
})
test('waits for voices that arrive late', async () => {
  vi.useFakeTimers()
  let voices: unknown[] = []
  const result = loadVoices({ getVoices: () => voices } as never)
  await vi.advanceTimersByTimeAsync(500)
  voices = [v('de-DE')]
  await vi.advanceTimersByTimeAsync(200)
  expect(await result).toHaveLength(1)
})
test('gives up after 2 seconds with an empty list', async () => {
  vi.useFakeTimers()
  const result = loadVoices({ getVoices: () => [] } as never)
  await vi.advanceTimersByTimeAsync(2000)
  expect(await result).toEqual([])
})
