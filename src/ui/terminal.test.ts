// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Action } from '../app/app'
import { mountTerminal } from './terminal'

let root: HTMLElement
let sent: string[]
let spoken: string[]
let actions: Action[]
let typing: boolean
let terminal: ReturnType<typeof mountTerminal>

const input = () => root.querySelector('input')!
const button = (label: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === label)
const visible = (label: string) => { const b = button(label); return !!b && !b.closest('[hidden]') }
const type = (text: string) => { input().value = text; input().dispatchEvent(new Event('input', { bubbles: true })) }
const key = (name: string) => input().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
const enter = async () => { root.querySelector('form')!.requestSubmit(); await vi.advanceTimersByTimeAsync(0) }

beforeEach(() => {
  vi.useFakeTimers()
  root = document.createElement('main')
  document.body.replaceChildren(root)
  sent = []; spoken = []; typing = true
  actions = [{ label: '1 der', input: '1' }]
  terminal = mountTerminal(root, (text) => spoken.push(text))
  terminal.connect({ submit: async (raw) => { sent.push(raw) }, actions: () => actions, wantsTyping: () => typing })
})
afterEach(() => vi.useRealTimers())

test('the phone may not correct what is typed', () => {
  expect(input().getAttribute('autocorrect')).toBe('off')
  expect(input().getAttribute('autocapitalize')).toBe('none')
  expect(input().getAttribute('spellcheck')).toBe('false')
  expect(input().getAttribute('autocomplete')).toBe('off')
})
test('Enter sends the text and empties the line', async () => {
  type('Wohnung')
  await enter()
  expect(sent).toEqual(['Wohnung'])
  expect(input().value).toBe('')
})
test('typed text is shown as text, never as HTML', () => {
  terminal.print({ kind: 'echo', text: '<img src=x>' })
  expect(root.querySelector('[role=log]')!.textContent).toContain('<img src=x>')
  expect(root.querySelector('img')).toBeNull()
})
test('right and wrong are marked with a symbol, not only colour', () => {
  terminal.print({ kind: 'right', text: 'Correct' })
  terminal.print({ kind: 'wrong', text: 'Not quite' })
  expect(root.querySelector('[role=log]')!.textContent).toMatch(/\+ Correct.*x Not quite/s)
})
test('umlaut buttons insert at the cursor', () => {
  type('Mbel')
  input().setSelectionRange(1, 1)
  button('ö')!.click()
  expect(input().value).toBe('Möbel')
})
test('umlaut buttons are hidden when no typing is needed', () => {
  expect(visible('ä')).toBe(true)
  typing = false
  terminal.connect({ submit: async () => {}, actions: () => actions, wantsTyping: () => typing })
  expect(visible('ä')).toBe(false)
})
test('a double tap does not answer the next exercise', async () => {
  await vi.advanceTimersByTimeAsync(1000)
  button('1 der')!.click()
  await vi.advanceTimersByTimeAsync(100)
  button('1 der')!.click()
  await vi.advanceTimersByTimeAsync(300)
  button('1 der')!.click()
  expect(sent).toEqual(['1', '1'])
})
test('slash opens the list; arrows and Enter choose', async () => {
  type('/s')
  expect(visible('/show  Show the answer; counts as not known')).toBe(true)
  key('ArrowDown')
  await enter()
  expect(sent).toEqual(['/show'])
})
test('Up recalls earlier commands, not answers', async () => {
  type('/start'); await enter()
  type('Wohnung'); await enter()
  key('ArrowUp')
  expect(input().value).toBe('/start')
})
test('lines with audio have a play button', () => {
  terminal.print({ kind: 'right', text: 'Correct', speak: 'die Miete' })
  root.querySelector<HTMLButtonElement>('[aria-label="Play audio"]')!.click()
  expect(spoken).toEqual(['die Miete'])
})
