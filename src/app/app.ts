import { gradeTyped, parseArticle } from '../grading/grade'
import { planDay } from '../scheduler/plan-day'
import { replay } from '../scheduler/replay'
import { nextExercise, startSession, type Exercise, type Session } from '../session/session'
import type { ReviewStore } from '../store/review-store'
import type { Grade, Review, Word } from '../types'
import { COMMANDS, parseInput, type CommandName } from './commands'

export type LineKind = 'echo' | 'info' | 'prompt' | 'right' | 'wrong' | 'error'

export interface Line {
  kind: LineKind
  text: string
  speak?: string // offer a play button
}

export interface Action {
  label: string
  input: string
}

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

const SAVE_FAILED = 'Could not save. Please try again.'
const ARTICLE_ACTIONS: readonly Action[] = [
  { label: '1 der', input: '1' },
  { label: '2 die', input: '2' },
  { label: '3 das', input: '3' },
]

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`
const commandAction = (name: CommandName): Action => ({ label: name, input: name })

const withArticle = (word: Word) => (word.article ? `${word.article} ${word.german}` : word.german)

function fullForm(word: Word): string {
  if (word.type !== 'noun') return word.german
  return word.plural ? `${withArticle(word)}, die ${word.plural}` : `${withArticle(word)} (no plural)`
}

function wordAndExample(word: Word): string {
  const spoken = withArticle(word)
  return `${spoken}${/[.!?]$/.test(spoken) ? '' : '.'} ${word.example}`
}

export async function createApp(deps: AppDeps): Promise<App> {
  const { words, store, speak, now, newId } = deps
  const canListen = speak !== null
  const log = await store.all()

  let session: Session | null = null
  let current: Exercise | null = null
  let answers = 0 // in this session
  let lastShown: Exercise | null = null // the last exercise answered
  let lastCorrect: Review | null = null // what /hard and /easy change

  const print = (kind: LineKind, text: string, audio?: string) =>
    deps.print({ kind, text, ...(canListen && audio ? { speak: audio } : {}) })
  const plan = () => planDay(words, log, now(), undefined, canListen)

  async function save(review: Review): Promise<boolean> {
    try {
      await store.add(review)
    } catch {
      print('error', SAVE_FAILED)
      return false
    }
    log.push(review)
    return true
  }

  function printStatus() {
    const { reviews, waiting, newWords } = plan()
    const states = replay(log)
    const learned = words.filter((w) => states.get(`${w.id}:meaning`)?.firstCorrect).length
    const due = count(reviews.length + waiting, 'review')
    print('info', `${due}, ${count(newWords.length, 'new word')}, ${learned}/${words.length} learned`)
  }

  /** What another /start would offer today, or null. */
  function remaining(): string | null {
    const { reviews, waiting, newWords } = plan()
    const due = reviews.length + waiting
    if (due > 0) return `${count(due, 'review')} still waiting. Type /start to go on.`
    if (newWords.length > 0) return `${count(newWords.length, 'new word')} ready. Type /start to go on.`
    return null
  }

  function start() {
    if (current) return ask()
    session = startSession(words, log, now(), canListen)
    answers = 0
    if (session.cards.size === 0) {
      session = null
      return print('info', 'Nothing left for today. Come back tomorrow.')
    }
    advance()
  }

  function advance() {
    if (!session) return
    current = nextExercise(session, words, log, now(), lastShown?.cardId)
    if (!current) {
      session = null
      return print('info', `Session done: ${count(answers, 'answer')}.\n${remaining() ?? 'Come back tomorrow.'}`)
    }
    if (current.isNew) introduce(current.word)
    ask()
  }

  function introduce(word: Word) {
    const text = ['New word', fullForm(word), word.english, word.example, word.exampleEnglish].join('\n')
    print('info', text, wordAndExample(word))
  }

  function ask() {
    if (!current) return
    const { kind, word, left } = current
    const heading = `[${left} left] ${kind}`
    if (kind === 'meaning') print('prompt', `${heading}\n${word.english}`)
    if (kind === 'article') print('prompt', `${heading}\n___ ${word.german}   1 der   2 die   3 das`)
    if (kind === 'listening') {
      print('prompt', `${heading}\nType what you hear.`, withArticle(word))
      speak?.(withArticle(word))
    }
  }

  async function answer(text: string) {
    if (!current) return print('info', 'Type /start to begin.')
    const { kind, word } = current
    if (kind === 'article') {
      const article = parseArticle(text)
      if (!article) return print('info', 'Type 1, 2 or 3.')
      const correct = article === word.article
      return record(current, correct ? 'Good' : 'Again', article, correct ? 'Correct' : 'It is')
    }
    const result = gradeTyped(word, text, kind)
    if (!result) return ask() // only punctuation
    const notes: string[] = []
    if (result.capitalReminder) notes.push('Nouns start with a capital letter.')
    if (result.article === 'wrong') notes.push(`The article is ${word.article}.`)
    return record(current, result.correct ? 'Good' : 'Again', text, result.correct ? 'Correct' : 'Not quite', notes)
  }

  /** Saves first, so that a shown result is never lost. */
  async function record(exercise: Exercise, grade: Grade, given: string, verdict: string, notes: string[] = []) {
    const { cardId, word } = exercise
    const review: Review = {
      id: newId(),
      cardId,
      time: now().toISOString(),
      grade,
      answer: given,
      practice: false,
    }
    if (!(await save(review))) return ask()

    answers++
    lastShown = exercise
    const correct = grade !== 'Again'
    lastCorrect = correct ? review : null
    const text = [`${verdict}: ${fullForm(word)}`, ...notes, word.example].join('\n')
    print(correct ? 'right' : 'wrong', text, wordAndExample(word))
    advance()
  }

  async function changeGrade(grade: 'Hard' | 'Easy') {
    if (!lastCorrect) return print('info', 'There is no correct answer to change.')
    const correction: Review = { ...lastCorrect, id: newId(), grade, replaces: lastCorrect.id }
    if (!(await save(correction))) return
    lastCorrect = correction
    print('info', `Marked as ${grade.toLowerCase()}.`)
    if (!session) {
      const more = remaining()
      if (more) print('info', more)
    } else if (current?.cardId === correction.cardId) {
      advance()
    }
  }

  /** The audio /play may use now. It never gives away the answer to the current question. */
  function playable(): string | null {
    if (current?.kind === 'listening') return withArticle(current.word)
    if (!lastShown || lastShown.word.id === current?.word.id) return null
    return wordAndExample(lastShown.word)
  }

  function play() {
    if (!speak) return print('info', 'No German voice on this device.')
    const audio = playable()
    if (!audio) return print('info', 'Nothing to play yet.')
    speak(audio)
  }

  function stop() {
    if (!session) return print('info', 'No session is running.')
    session = null
    current = null
    print('info', 'Stopped. Your answers are saved.')
  }

  const commands: Record<CommandName, () => void | Promise<void>> = {
    '/start': start,
    '/play': play,
    '/show': () => (current ? record(current, 'Again', '', 'Answer') : print('info', 'Type /start to begin.')),
    '/hard': () => changeGrade('Hard'),
    '/easy': () => changeGrade('Easy'),
    '/stop': stop,
    '/help': () => print('info', COMMANDS.map((c) => `${c.name}  ${c.help}`).join('\n')),
  }

  async function handle(raw: string) {
    const input = parseInput(raw)
    if (input.type === 'blank') return
    print('echo', raw.trim())
    if (input.type === 'answer') return answer(input.text)
    if (input.type === 'unknown') return print('info', `Unknown command: ${input.text}. Type /help.`)
    return commands[input.name]()
  }

  let queue = Promise.resolve()
  printStatus()

  return {
    submit(raw) {
      const done = queue.then(() => handle(raw))
      queue = done.catch(() => {}) // one failure must not block later inputs
      return done
    },
    actions() {
      const afterAnswer = [
        ...(speak && playable() ? [commandAction('/play')] : []),
        ...(lastCorrect ? [commandAction('/hard'), commandAction('/easy')] : []),
      ]
      if (!current) return [commandAction('/start'), ...afterAnswer, commandAction('/help')]
      const ways = current.kind === 'article' ? ARTICLE_ACTIONS : [commandAction('/show')]
      return [...ways, ...afterAnswer, commandAction('/stop')]
    },
    wantsTyping: () => current !== null && current.kind !== 'article',
  }
}
