# German Trainer: Audio Test and Core Implementation Plan

> **For agentic workers:** If the superpowers plugin is installed, use superpowers:executing-plans to implement this plan task by task. Otherwise work through the tasks in order, ticking each checkbox. Stop at every **STOP** line.

**Goal:** Prove that the phone's German voice is good enough, then build the tested learning logic (words, grading, scheduling) that the terminal interface will use.

**Architecture:** A static Vite site on GitHub Pages. The learning logic is plain TypeScript functions with no browser code. The review log is the only saved truth; every schedule is recalculated from it.

**Tech Stack:** Node 24, TypeScript, Vite, Vitest, `ts-fsrs` 6.0.1.

**Spec:** `docs/design.md`, build steps 1 and 2. The terminal interface, saving, offline use, tricky words and sync are later plans.

## Global Constraints

- Node 24 or newer. On older versions npm quietly installs `ts-fsrs` 5 instead of 6.
- Pin `ts-fsrs` to exactly `6.0.1` and use its default settings: `fsrs()` with no arguments.
- No UI framework and no third-party scripts in the page.
- 8 new words a day by default; at most 60 reviews a session; no new words while more than 60 reviews are due.
- The learning day changes at 04:00 local time.
- Word ids never change once published.
- Only words with `"checked": true` reach the learner. Only Jalib sets `checked` to `true`.

## Decisions the spec left open

- **Changing a grade:** the log is append-only, so `/hard` and `/easy` add a new entry with the original's `cardId` and `time`, plus `replaces: <original id>`.
- **Unlocking:** Article and Listening cards become due at the start of the next learning day after the first correct Meaning answer. This keeps the first day short.
- **Same-day repeats:** with the FSRS defaults, a new word answered correctly returns after 10 minutes, then after 2 days. A card due any time before the next 04:00 counts as due today.
- **Punctuation:** a final `.`, `!` or `?` is ignored, not only a full stop.

## Review Focus

Each has a test in the task named.

1. An iPhone types a curly apostrophe or a split umlaut: the answer is still correct (Task 3).
2. Enter pressed on a blank line, or `4` typed for an article: not graded, never counted as wrong (Task 3).
3. The browser reports no voices at first, or never: wait up to 2 seconds, then say so (Task 1).
4. Two devices give out-of-order or duplicate log entries: same schedule, no crash (Task 4).
5. A reviewed word is later removed from the word list: ignored (Task 5).

## File Structure

| File | Responsibility |
|---|---|
| `index.html`, `src/audio-test.ts` | Temporary audio test page; replaced by the terminal later |
| `src/audio/speak.ts` | Find a German voice and speak |
| `src/types.ts` | Shared types |
| `src/test-helpers.ts` | Sample word and review for tests |
| `src/content/words.json`, `src/content/validate.ts` | Words and their rules |
| `src/grading/grade.ts` | Judge answers |
| `src/scheduler/day.ts` | Learning-day boundaries |
| `src/scheduler/replay.ts` | Review log to card schedules |
| `src/scheduler/plan-day.ts` | Today's reviews and new words |
| `.github/workflows/deploy.yml` | Test, build, publish |

---

### Task 1: Audio test page, live on the phone

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `index.html`, `src/audio-test.ts`, `src/audio/speak.ts`, `.github/workflows/deploy.yml`
- Test: `src/audio/speak.test.ts`

**Interfaces:**
- Produces:
  - `pickGermanVoice<T extends { lang: string; name: string }>(voices: readonly T[]): T | null`
  - `loadVoices(synth: SpeechSynthesis, timeoutMs = 2000): Promise<SpeechSynthesisVoice[]>`
  - `speak(text: string, voice: SpeechSynthesisVoice, rate = 1): void`

- [x] **Step 1: Set up the project**

Run `node -v` and confirm it is 24 or newer. Then:

```bash
npm init -y
npm install --save-exact ts-fsrs@6.0.1
npm install -D vite vitest typescript @types/node
```

Set `"type": "module"`, `"private": true`, `"engines": { "node": ">=24" }` and these scripts: `dev` = `vite`, `test` = `vitest run`, `build` = `tsc --noEmit && vite build`. In `tsconfig.json` turn on `strict`, `noUncheckedIndexedAccess`, `resolveJsonModule` and `skipLibCheck` (without it, the type files of `ts-fsrs` 6 fail to compile), with `moduleResolution: "bundler"`, `target: "es2022"`, `module: "esnext"`, the `dom` library, and `types: ["node", "vite/client"]`. In `vite.config.ts` set `base` to `/<repo name>/` (`/deutsch-daily/` unless the repo is named differently). Ignore `node_modules` and `dist`.

- [x] **Step 2: Write the failing tests** in `src/audio/speak.test.ts`

```ts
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
```

- [x] **Step 3: Run them:** `npm test`. Expected: FAIL, `./speak` cannot be found.

- [x] **Step 4: Implement `src/audio/speak.ts`**

`loadVoices` checks `getVoices()` every 100 ms instead of relying on the `voiceschanged` event, which some browsers do not send. `speak` cancels anything still playing, then sets `lang` to `de-DE`, the voice and the rate.

- [x] **Step 5: Run them again:** `npm test`. Expected: 5 passed.

- [x] **Step 6: Build the page** in `index.html` and `src/audio-test.ts`

Dark background, monospace, at least 16 px. Show the name and language of the chosen voice, a "Slow" switch (rate 0.7), and one button for each of: `die Wohnung`, `das Brötchen`, `die Straße`, `zwölf`, `das Gespräch`. Speak only on a tap, because phones block sound that starts by itself. With no German voice, show: `No German voice found. Add German in your phone's text-to-speech settings, then reload.`

- [x] **Step 7: Add the deployment workflow**

On push to `main`: `actions/checkout@v7`, `actions/setup-node@v7` with Node 24, `npm ci`, `npm test`, `npm run build`, `actions/upload-pages-artifact@v5` with `dist`, then a second job with `actions/deploy-pages@v5`. Permissions: `contents: read`, `pages: write`, `id-token: write`.

- [x] **Step 8: Check and commit**

Run `npm test && npm run build`. Expected: tests pass and `dist/index.html` exists.

```bash
git add -A && git commit -m "Add audio test page and deployment"
```

- [x] **Step 9: STOP. Jalib tests the voice**

Ask Jalib to set the repo's Settings > Pages > Source to "GitHub Actions", and to approve the push. After it deploys, he opens the page on his phone and answers:

1. Are all five words clear, including `ö`, `ß` and `ä`?
2. Does it still work in flight mode, with the page already open?

If the voice is poor, stop and revise the audio part of `docs/design.md`. Tasks 2 to 5 do not depend on the result.

---

### Task 2: Word format and the first 30 words

**Files:**
- Create: `src/types.ts`, `src/test-helpers.ts`, `src/content/validate.ts`, `src/content/words.json`
- Test: `src/content/validate.test.ts`, `src/content/words.test.ts`

**Interfaces:**
- Produces: all types in `src/types.ts`; `word(over?: Partial<Word>): Word` and `review(over?: Partial<Review>): Review` for tests; `validateWords(raw: unknown): string[]` (empty means valid); `releasedWords(words: readonly Word[]): Word[]`.

- [x] **Step 1: Create `src/types.ts`**

```ts
export type Article = 'der' | 'die' | 'das'
export interface Word {
  id: string // lower-case a-z, 0-9 and hyphens
  type: 'noun' | 'verb' | 'adjective' | 'phrase' | 'other'
  article?: Article // nouns only
  german: string
  plural?: string | null // nouns only; null means no plural
  english: string
  accepted: string[]
  example: string
  exampleEnglish: string
  level: 'A1' | 'A2'
  topic: string
  checked: boolean
}
export type CardKind = 'meaning' | 'article' | 'listening'
export type CardId = `${string}:${CardKind}`
export type Grade = 'Again' | 'Hard' | 'Good' | 'Easy'
export interface Review {
  id: string
  cardId: CardId
  time: string // ISO 8601, UTC
  grade: Grade
  answer: string
  practice: boolean
  replaces?: string // id of the review whose grade this corrects
}
```

- [x] **Step 2: Create `src/test-helpers.ts`**

```ts
import type { Review, Word } from './types'

export const word = (over: Partial<Word> = {}): Word => ({
  id: 'wohnung', type: 'noun', article: 'die', german: 'Wohnung', plural: 'Wohnungen',
  english: 'flat, apartment', accepted: [], example: 'Die Wohnung ist klein.',
  exampleEnglish: 'The flat is small.', level: 'A1', topic: 'housing', checked: true, ...over,
})

let n = 0
export const review = (over: Partial<Review> = {}): Review => ({
  id: `r${++n}`, cardId: 'wohnung:meaning', time: '2026-12-23T04:30:00Z',
  grade: 'Good', answer: 'Wohnung', practice: false, ...over,
})
```

- [x] **Step 3: Write the failing tests**

`src/content/validate.test.ts`:

```ts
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
```

`src/content/words.test.ts`:

```ts
import { expect, test } from 'vitest'
import words from './words.json'
import { validateWords } from './validate'

test('words.json has 30 valid words, 20 of them nouns', () => {
  expect(validateWords(words)).toEqual([])
  expect(words).toHaveLength(30)
  expect(words.filter((w) => w.type === 'noun')).toHaveLength(20)
})
```

- [x] **Step 4: Run them:** `npm test`. Expected: FAIL, `./validate` cannot be found.

- [x] **Step 5: Implement `src/content/validate.ts`**

Each message is `<id>: <problem>`. Allowed topics: `daily-life`, `work`, `housing`, `offices`, `health`, `travel`, `small-talk`. Report every problem, not only the first. It must not crash on input that is not a list.

- [x] **Step 6: Create `src/content/words.json` from this table**

Every entry gets `"checked": false`. `accepted` is `[]`, except `wie-gehts`, which has `["Wie geht es dir?"]`. A `-` means: leave out the field, except for the plural of `wetter`, which is `null`.

| id | type | article | german | plural | english | example | exampleEnglish | level | topic |
|---|---|---|---|---|---|---|---|---|---|
| wohnung | noun | die | Wohnung | Wohnungen | flat, apartment | Die Wohnung ist klein. | The flat is small. | A1 | housing |
| miete | noun | die | Miete | Mieten | rent | Die Miete ist hoch. | The rent is high. | A1 | housing |
| schluessel | noun | der | Schlüssel | Schlüssel | key | Wo ist der Schlüssel? | Where is the key? | A1 | housing |
| kueche | noun | die | Küche | Küchen | kitchen | Die Küche ist neu. | The kitchen is new. | A1 | housing |
| arbeit | noun | die | Arbeit | Arbeiten | work | Die Arbeit beginnt um acht Uhr. | Work starts at eight o'clock. | A1 | work |
| kollege | noun | der | Kollege | Kollegen | colleague (male) | Mein Kollege kommt aus Berlin. | My colleague comes from Berlin. | A1 | work |
| besprechung | noun | die | Besprechung | Besprechungen | meeting (at work) | Die Besprechung dauert eine Stunde. | The meeting lasts one hour. | A2 | work |
| vertrag | noun | der | Vertrag | Verträge | contract | Ich unterschreibe den Vertrag. | I am signing the contract. | A2 | work |
| termin | noun | der | Termin | Termine | appointment | Ich habe morgen einen Termin. | I have an appointment tomorrow. | A1 | offices |
| formular | noun | das | Formular | Formulare | form (to fill in) | Bitte füllen Sie das Formular aus. | Please fill in the form. | A1 | offices |
| anmeldung | noun | die | Anmeldung | Anmeldungen | registration | Für die Anmeldung brauche ich meinen Pass. | I need my passport for the registration. | A2 | offices |
| ausweis | noun | der | Ausweis | Ausweise | identity card | Haben Sie Ihren Ausweis dabei? | Do you have your identity card with you? | A1 | offices |
| arzt | noun | der | Arzt | Ärzte | doctor (male) | Ich gehe heute zum Arzt. | I am going to the doctor today. | A1 | health |
| apotheke | noun | die | Apotheke | Apotheken | pharmacy | Die Apotheke ist geschlossen. | The pharmacy is closed. | A1 | health |
| rezept | noun | das | Rezept | Rezepte | prescription; recipe | Ich brauche ein Rezept. | I need a prescription. | A1 | health |
| bahnhof | noun | der | Bahnhof | Bahnhöfe | train station | Wie komme ich zum Bahnhof? | How do I get to the train station? | A1 | travel |
| zug | noun | der | Zug | Züge | train | Der Zug hat Verspätung. | The train is delayed. | A1 | travel |
| flughafen | noun | der | Flughafen | Flughäfen | airport | Der Flughafen ist weit weg. | The airport is far away. | A1 | travel |
| wetter | noun | das | Wetter | - | weather | Das Wetter ist heute schön. | The weather is nice today. | A1 | small-talk |
| wochenende | noun | das | Wochenende | Wochenenden | weekend | Was machst du am Wochenende? | What are you doing at the weekend? | A1 | small-talk |
| arbeiten | verb | - | arbeiten | - | to work | Ich arbeite bei einer deutschen Firma. | I work for a German company. | A1 | work |
| wohnen | verb | - | wohnen | - | to live (at an address) | Ich wohne in Indien. | I live in India. | A1 | housing |
| verstehen | verb | - | verstehen | - | to understand | Ich verstehe das nicht. | I don't understand that. | A1 | small-talk |
| unterschreiben | verb | - | unterschreiben | - | to sign | Bitte unterschreiben Sie hier. | Please sign here. | A1 | offices |
| umsteigen | verb | - | umsteigen | - | to change (trains) | Sie müssen in Köln umsteigen. | You have to change in Cologne. | A2 | travel |
| einkaufen | verb | - | einkaufen | - | to go shopping | Ich gehe heute einkaufen. | I am going shopping today. | A1 | daily-life |
| kochen | verb | - | kochen | - | to cook | Wir kochen am Abend. | We cook in the evening. | A1 | daily-life |
| muede | adjective | - | müde | - | tired | Ich bin heute müde. | I am tired today. | A1 | daily-life |
| krank | adjective | - | krank | - | ill, sick | Ich bin krank. | I am ill. | A1 | health |
| wie-gehts | phrase | - | Wie geht's? | - | How are you? (informal) | Hallo Anna, wie geht's? | Hello Anna, how are you? | A1 | small-talk |

- [x] **Step 7: Run the tests and commit**

`npm test`. Expected: all pass.

```bash
git add -A && git commit -m "Add word format and first 30 words"
```

- [x] **Step 8: Hand the words to Jalib**

Ask him to check article, plural and meaning for each word in Duden or DWDS and set `"checked": true`. Do not set it for him. Continue with Task 3 meanwhile.

---

### Task 3: Grading answers

**Files:**
- Create: `src/grading/grade.ts`
- Test: `src/grading/grade.test.ts`

**Interfaces:**
- Consumes: `Word`, `Article` from `src/types.ts`; `word` from `src/test-helpers.ts`.
- Produces:
  - `gradeTyped(word: Word, input: string, kind: 'meaning' | 'listening'): TypedResult | null`; `null` means nothing was typed.
  - `interface TypedResult { correct: boolean; article: 'ok' | 'missing' | 'wrong' | 'n/a'; capitalReminder: boolean }`; `n/a` is for words that are not nouns.
  - `parseArticle(input: string): Article | null`; `null` means not an answer.

- [ ] **Step 1: Write the failing tests** in `src/grading/grade.test.ts`

```ts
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
```

- [ ] **Step 2: Run them:** `npm test`. Expected: FAIL, `./grade` cannot be found.

- [ ] **Step 3: Implement `src/grading/grade.ts`**

Clean both sides first: Unicode NFC, straight apostrophes, single spaces, no final punctuation. Then compare in lower case with `ä ö ü ß` turned into `ae oe ue ss` on both sides. Remove a leading article only for nouns.

- [ ] **Step 4: Run the tests and commit**

`npm test`. Expected: all pass.

```bash
git add -A && git commit -m "Add answer grading"
```

---

### Task 4: Schedules from the review log

**Files:**
- Create: `src/scheduler/replay.ts`
- Test: `src/scheduler/replay.test.ts`

**Interfaces:**
- Consumes: `CardId`, `Review` from `src/types.ts`; `review` from `src/test-helpers.ts`.
- Produces: `interface CardState { due: Date; firstSeen: Date; firstCorrect: Date | null }` and `replay(reviews: readonly Review[]): Map<CardId, CardState>`.

- [ ] **Step 1: Write the failing tests** in `src/scheduler/replay.test.ts`

```ts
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
```

- [ ] **Step 2: Run them:** `npm test`. Expected: FAIL, `./replay` cannot be found.

- [ ] **Step 3: Implement `src/scheduler/replay.ts`**

In this order: remove duplicate ids, drop practice entries and entries that another entry replaces, sort by time and then id, and feed each to `fsrs().next(card, time, Rating[grade])`. Sorting is essential, because `ts-fsrs` throws an error when a review is earlier than the one before it. Any grade except `Again` counts as correct.

- [ ] **Step 4: Run the tests and commit**

`npm test`. Expected: all pass.

```bash
git add -A && git commit -m "Calculate schedules from the review log"
```

---

### Task 5: Today's plan

**Files:**
- Create: `src/scheduler/day.ts`, `src/scheduler/plan-day.ts`
- Test: `src/scheduler/plan-day.test.ts`

**Interfaces:**
- Consumes: `replay` from Task 4; `Word`, `Review`, `CardId`; `word`, `review` helpers.
- Produces:
  - `startOfLearningDay(now: Date): Date` and `nextLearningDay(now: Date): Date`
  - `interface DayPlan { reviews: CardId[]; waiting: number; newWords: string[] }`
  - `planDay(words: readonly Word[], reviews: readonly Review[], now: Date, newPerDay = 8): DayPlan`; the caller passes only released words.

- [ ] **Step 1: Write the failing tests** in `src/scheduler/plan-day.test.ts`

```ts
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
```

- [ ] **Step 2: Run them:** `npm test`. Expected: FAIL, `./day` cannot be found.

- [ ] **Step 3: Implement both files**

Move between days with `setDate`, not by adding 24 hours, so that clock changes in Germany work. Reviews are ordered most overdue first, then by card id. New words keep the order of the word list.

- [ ] **Step 4: Run everything and commit**

`npm test && npm run build`. Expected: 43 tests pass and the build succeeds.

```bash
git add -A && git commit -m "Plan each day's reviews and new words"
```

- [ ] **Step 5: STOP. Report to Jalib**

Say what works, how many words are still unchecked, and what he decided about the voice. The next plan covers the terminal interface.
