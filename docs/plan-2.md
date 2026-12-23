# German Trainer: Terminal Interface Implementation Plan

> **For agentic workers:** If the superpowers plugin is installed, use superpowers:executing-plans to implement this plan task by task. Otherwise work through the tasks in order, ticking each checkbox. Stop at every **STOP** line.

**Goal:** A version Jalib can practise with every day: the terminal interface, saved progress, offline use and home screen installation.

**Architecture:** `src/session` picks the next exercise from the review log each time, so nothing can get out of step with it. `src/app` turns input into printed lines and saved reviews, with no browser code. `src/ui` shows the lines and sends the input. Storage, clock, voice and ids are passed into the app, so tests can replace them.

**Tech Stack:** Existing stack, plus `vite-plugin-pwa` 2, and `fake-indexeddb` and `jsdom` for tests.

**Spec:** `docs/design.md`, build step 3. Not in this plan: `/stats`, `/tricky`, `/settings`, `/sync`, export and import.

## Global Constraints

- Everything in Plan 1 still applies: Node 24, `ts-fsrs` 6.0.1, no UI framework, no third-party page scripts, no change to word ids.
- The interface is in English, with its own name, colours and symbols.
- Monospace font of at least 16 px. Buttons at least 44 px high. Dark and light themes follow the device.
- Right and wrong are marked with symbols and words, not colour alone.
- A full session must be possible on the phone without typing a slash, and on a laptop without a mouse.
- The log is append-only. Save an answer before showing its result or the next exercise.

## Decisions the spec left open

- **`/show`** is a new command for "I don't know". It shows the answer and counts as wrong. A blank line is ignored, so without this command the only way out is to type nonsense.
- **`[8 left]`** replaces `[1/32]`. The total changes when wrong answers come back, so a fixed total would be misleading.
- **"Learned"** means the Meaning card has been answered correctly at least once.
- **Order:** reviews due now, then new words, then cards due later today, so nobody waits 10 minutes for a repeat. The same card is not shown twice in a row unless it is the only one left.
- **More than 60 reviews:** the rest wait for the next `/start`, on the same day if he likes.
- **`/play`** never speaks the answer to the current question.
- **Updates:** a new version starts the next time the app is fully closed and opened, never during a session.

## Review Focus

Each has a test in the task named.

1. The phone's storage is full: say so, do not lose the answer silently, ask the same question again (Task 3).
2. A double tap on an article button must not answer the next question (Task 4).
3. Inputs arrive faster than they are saved: handled one after another (Task 3).
4. `/hard` followed by `/easy`: only the last one counts (Task 3).
5. No German voice on this device: practice still works, without listening (Tasks 1 and 3).

## File Structure

| File | Responsibility |
|---|---|
| `src/scheduler/plan-day.ts` | Modify: add `dueCards` and `canListen` |
| `src/session/session.ts` | Choose the next exercise |
| `src/store/review-store.ts` | Save and load reviews in IndexedDB |
| `src/app/commands.ts` | Command list and input parsing |
| `src/app/app.ts` | Session flow, messages, available buttons |
| `src/ui/terminal.ts`, `src/style.css` | Scrollback, input line, buttons |
| `src/main.ts`, `index.html` | Connect the parts; replaces the audio test page |
| `public/`, `vite.config.ts` | Icons, installation, offline use |

---

### Task 1: Choosing the next exercise

**Files:**
- Modify: `src/scheduler/plan-day.ts`
- Create: `src/session/session.ts`
- Test: `src/session/session.test.ts`

**Interfaces:**
- Consumes: `replay`, `planDay`, types and test helpers from Plan 1.
- Produces:
  - `interface ScheduledCard { id: CardId; due: Date }`, now exported
  - `dueCards(words, reviews, now: Date, canListen = true): ScheduledCard[]`: every card due before the next learning day, most overdue first
  - `planDay(words, reviews, now, newPerDay = 8, canListen = true): DayPlan`, using `dueCards`
  - `interface Session { cards: ReadonlySet<CardId>; newWords: readonly string[]; canListen: boolean }`
  - `interface Exercise { cardId: CardId; kind: CardKind; word: Word; isNew: boolean; left: number }`
  - `startSession(words, log, now, canListen = true): Session`
  - `nextExercise(session, words, log, now, last?: CardId): Exercise | null`; `null` means finished

- [x] **Step 1: Write the failing tests** in `src/session/session.test.ts`

```ts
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
```

- [x] **Step 2: Run them:** `npm test`. Expected: FAIL, `./session` cannot be found.

- [x] **Step 3: Implement**

A session fixes which cards take part: the planned reviews plus the Meaning cards of the planned new words. `nextExercise` recalculates from the log on every call and keeps only those cards. `left` counts the cards not yet finished for today, including new words not yet shown.

- [x] **Step 4: Run the tests and commit**

`npm test`. Expected: all pass, including the unchanged `plan-day` tests.

```bash
git add -A && git commit -m "Choose the next exercise in a session"
```

---

### Task 2: Saving progress

**Files:**
- Create: `src/store/review-store.ts`
- Test: `src/store/review-store.test.ts`

**Interfaces:**
- Produces: `interface ReviewStore { all(): Promise<Review[]>; add(review: Review): Promise<void> }` and `openReviewStore(name = 'deutsch-daily'): Promise<ReviewStore>`.

- [x] **Step 1: Install** `npm install -D fake-indexeddb`

- [x] **Step 2: Write the failing tests** in `src/store/review-store.test.ts`

```ts
import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { review } from '../test-helpers'
import { openReviewStore } from './review-store'

test('reviews are still there after reopening', async () => {
  const saved = review()
  await (await openReviewStore('reopen')).add(saved)
  expect(await (await openReviewStore('reopen')).all()).toEqual([saved])
})
test('an existing review is never overwritten', async () => {
  const store = await openReviewStore('append-only')
  const original = review({ grade: 'Good' })
  await store.add(original)
  await expect(store.add({ ...original, grade: 'Again' })).rejects.toBeTruthy()
  expect(await store.all()).toEqual([original])
})
```

- [x] **Step 3: Run them:** `npm test`. Expected: FAIL, `./review-store` cannot be found.

- [x] **Step 4: Implement `src/store/review-store.ts`**

Database version 1 with one object store, `reviews`, and key path `id`. Use IndexedDB's `add`, not `put`, so nothing is overwritten. `add` resolves on the transaction's `complete` event and rejects on its `abort` event with `transaction.error`; at the `error` event that value is still empty.

- [x] **Step 5: Run the tests and commit**

```bash
git add -A && git commit -m "Save reviews on the device"
```

---

### Task 3: Commands and session flow

**Files:**
- Create: `src/app/commands.ts`, `src/app/app.ts`
- Test: `src/app/commands.test.ts`, `src/app/app.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2; `gradeTyped` and `parseArticle` from Plan 1.
- Produces:

```ts
// commands.ts
export const COMMANDS: readonly { name: CommandName; help: string }[]
export type Input =
  | { type: 'blank' }
  | { type: 'answer'; text: string }
  | { type: 'command'; name: CommandName }
  | { type: 'unknown'; text: string }
export function parseInput(raw: string): Input
export function matchCommands(raw: string): { name: CommandName; help: string }[]

// app.ts
export type LineKind = 'echo' | 'info' | 'prompt' | 'right' | 'wrong' | 'error'
export interface Line { kind: LineKind; text: string; speak?: string } // speak: offer a play button
export interface Action { label: string; input: string }
export interface AppDeps {
  words: readonly Word[] // released words only
  store: ReviewStore
  speak: ((text: string) => void) | null // null: no German voice
  now: () => Date
  newId: () => string
  print: (line: Line) => void
}
export interface App {
  submit(raw: string): Promise<void>
  actions(): Action[] // the buttons to show now
  wantsTyping(): boolean // true for Meaning and Listening
}
export function createApp(deps: AppDeps): Promise<App>
```

Commands, in this order:

| Name | Help text |
|---|---|
| `/start` | Start or resume today's session |
| `/play` | Play the audio again |
| `/show` | Show the answer; counts as not known |
| `/hard` | Last correct answer was hard |
| `/easy` | Last correct answer was easy |
| `/stop` | End the session; answers are kept |
| `/help` | List all commands |

- [x] **Step 1: Write the failing tests**

`src/app/commands.test.ts`:

```ts
import { expect, test } from 'vitest'
import { matchCommands, parseInput } from './commands'

test('tells answers, commands and blank lines apart', () => {
  expect(parseInput(' Wohnung ')).toEqual({ type: 'answer', text: 'Wohnung' })
  expect(parseInput('/Start ')).toEqual({ type: 'command', name: '/start' })
  expect(parseInput('/strat')).toEqual({ type: 'unknown', text: '/strat' })
  expect(parseInput('  ')).toEqual({ type: 'blank' })
})
test('typing a slash lists commands, filtered as you type', () => {
  expect(matchCommands('/')).toHaveLength(7)
  expect(matchCommands('/s').map((c) => c.name)).toEqual(['/start', '/show', '/stop'])
  expect(matchCommands('Wohnung')).toEqual([])
})
```

`src/app/app.test.ts`:

```ts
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
```

- [x] **Step 2: Run them:** `npm test`. Expected: FAIL, `./commands` and `./app` cannot be found.

- [x] **Step 3: Implement both files**

- `submit` puts each input in a queue and handles one at a time.
- Every non-blank input is printed first as an `echo` line.
- `/hard` and `/easy` add a copy of the last correct review with a new `id`, the new grade, and `replaces` set to the review it corrects. A second correction replaces the first correction. If the current exercise is that same card, move on to the next one.
- Texts the tests do not fix: `Marked as hard.`, `Marked as easy.`, `There is no correct answer to change.`, `Type /start to begin.`, `Type 1, 2 or 3.`, `Stopped. Your answers are saved.`, `No session is running.`, `Nothing to play yet.`, `Unknown command: <text>. Type /help.`, `The article is <article>.`
- If reviews remain after a session, the last line is `<n> reviews still waiting. Type /start to go on.`

- [x] **Step 4: Run the tests and commit**

```bash
git add -A && git commit -m "Add commands and session flow"
```

---

### Task 4: The terminal screen

**Files:**
- Create: `src/ui/terminal.ts`, `src/style.css`, `src/main.ts`
- Modify: `index.html`
- Delete: `src/audio-test.ts`
- Test: `src/ui/terminal.test.ts`

**Interfaces:**
- Consumes: `App`, `Action`, `Line`, `matchCommands`; `loadVoices`, `pickGermanVoice`, `speak`; `releasedWords`.
- Produces: `mountTerminal(root: HTMLElement, speak: ((text: string) => void) | null): Terminal`, where `interface Terminal { print(line: Line): void; connect(app: App): void }`.

- [x] **Step 1: Install** `npm install -D jsdom`

- [x] **Step 2: Write the failing tests** in `src/ui/terminal.test.ts`

```ts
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
```

- [x] **Step 3: Run them:** `npm test`. Expected: FAIL, `./terminal` cannot be found.

- [x] **Step 4: Implement `src/ui/terminal.ts` and `src/style.css`**

- Layout from top to bottom: scrollback, command list, action buttons, umlaut buttons, input line. The scrollback has `role="log"` and `aria-live="polite"`.
- Ignore taps on action buttons within 300 ms of the buttons changing.
- Pressing any button must not close the phone keyboard: cancel the default action of `pointerdown`.
- **After the buttons change, scroll to the end again.** Changing buttons changes the height of the scrollback and can hide the newest question.
- On iPhone the keyboard covers the page instead of resizing it. Set the height of the main area from `visualViewport.height` and update it on the `resize` event.
- Focus the input at the start on a laptop (`matchMedia('(pointer: fine)')`), not on a phone.

- [x] **Step 5: Implement `src/main.ts` and replace `index.html`**

Find the voice, open the store, call `navigator.storage.persist()` where it exists, create the app with released words and `crypto.randomUUID()`, and connect it. On the first submit, call `speechSynthesis.speak` with an empty text directly in the event handler, because iPhones allow speech only after a tap or key press. If the store cannot be opened, print the error line `Progress cannot be saved in this browser, so practice is off.`

- [x] **Step 6: Check**

Run `npm test && npm run build`. Then run `npm run dev`, set the browser to 390 x 760, and confirm: a session works; the newest question stays fully visible; nothing scrolls sideways; dark and light are both readable; on a laptop everything works by keyboard; a reload keeps the progress.

- [x] **Step 7: Commit**

```bash
git add -A && git commit -m "Add terminal interface"
```

---

### Task 5: Offline use and installation

**Files:**
- Create: `public/icon.svg` and the PNG icons made from it
- Modify: `vite.config.ts`, `index.html`

- [x] **Step 1: Make the icons**

Draw a simple square `public/icon.svg`: a prompt sign `>_` in one colour on a dark background, not resembling another product's logo. Keep it inside the middle 80%. Then run once, without adding it to the project:

```bash
npx @vite-pwa/assets-generator@2 --preset minimal-2023 public/icon.svg
```

- [x] **Step 2: Set up `vite-plugin-pwa`**

`npm install -D vite-plugin-pwa`. Options: `registerType: 'prompt'` with no prompt code, so that an update waits until the app is closed; `injectRegister: 'script-defer'`; `includeAssets` with the favicon and Apple icon. Manifest: `id` `/deutsch-daily/`, `name` and `short_name` `deutsch-daily`, `display` `standalone`, colours matching the dark theme, and the 192, 512 and maskable 512 icons. Link the Apple icon in `index.html`.

On 2026-12-23, `npm audit` reported moderate warnings in this plugin's build tools. They are not part of the published app. Do not run `npm audit fix --force`, which installs an old plugin version.

- [x] **Step 3: Check offline use**

Run `npm run build && npx vite preview` and open the page. Answer one question, switch the browser's network to offline, and reload. Expected: the app opens and the answer is still counted.

- [x] **Step 4: Run everything and commit**

`npm test && npm run build`. Expected: 80 tests pass and the build succeeds.

```bash
git add -A && git commit -m "Work offline and install on the home screen"
```

- [ ] **Step 5: STOP. Jalib tries it on his phone**

Open a pull request. After it is merged and published, Jalib:

1. Opens the page and adds it to the home screen **before** practising. On an iPhone, the installed app does not share progress with Safari.
2. Does a full session from the home screen icon without typing a slash.
3. Closes the app in the middle of a session, opens it again, and checks that nothing is lost.
4. Repeats in flight mode.
5. From the second day, checks that listening exercises speak by themselves.

Until export or sync exists, progress lives only on this phone. The next plan should add export first.
