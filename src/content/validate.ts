import type { Word } from '../types'

const TYPES = ['noun', 'verb', 'adjective', 'phrase', 'other']
const ARTICLES = ['der', 'die', 'das']
const LEVELS = ['A1', 'A2']
const TOPICS = ['daily-life', 'work', 'housing', 'offices', 'health', 'travel', 'small-talk']
const REQUIRED_TEXT = ['german', 'english', 'example', 'exampleEnglish'] as const

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const isOneOf = (allowed: readonly string[], value: unknown) => typeof value === 'string' && allowed.includes(value)

/** Lists every problem as `<id>: <problem>`. An empty list means the words are valid. */
export function validateWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['words: must be a list']
  const seen = new Set<string>()
  return raw.flatMap((entry: unknown, index) => {
    if (typeof entry !== 'object' || entry === null) return [`entry ${index + 1}: must be an object`]
    const w = entry as Record<string, unknown>
    const label = isText(w.id) ? w.id : `entry ${index + 1}`
    const problems = wordProblems(w)
    if (isText(w.id)) {
      if (seen.has(w.id)) problems.push('duplicate id')
      seen.add(w.id)
    }
    return problems.map((problem) => `${label}: ${problem}`)
  })
}

function wordProblems(w: Record<string, unknown>): string[] {
  const problems: string[] = []
  const check = (ok: boolean, problem: string) => {
    if (!ok) problems.push(problem)
  }

  check(typeof w.id === 'string' && /^[a-z0-9-]+$/.test(w.id), 'invalid id')
  check(isOneOf(TYPES, w.type), 'invalid type')
  if (w.type === 'noun') {
    check(isOneOf(ARTICLES, w.article), 'noun needs an article')
    check(w.plural === null || isText(w.plural), 'noun needs a plural or null')
  } else {
    check(w.article === undefined, 'only nouns have an article')
    check(w.plural === undefined, 'only nouns have a plural')
  }
  for (const field of REQUIRED_TEXT) check(isText(w[field]), `missing ${field}`)
  check(Array.isArray(w.accepted) && w.accepted.every(isText), 'accepted must be a list of texts')
  check(isOneOf(LEVELS, w.level), 'invalid level')
  check(isOneOf(TOPICS, w.topic), 'invalid topic')
  check(typeof w.checked === 'boolean', 'checked must be true or false')
  return problems
}

export function releasedWords(words: readonly Word[]): Word[] {
  return words.filter((w) => w.checked)
}
