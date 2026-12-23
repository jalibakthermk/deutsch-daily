import type { Article, Word } from '../types'

export interface TypedResult {
  correct: boolean
  article: 'ok' | 'missing' | 'wrong' | 'n/a' // n/a: the word is not a noun
  capitalReminder: boolean
}

const ARTICLE_BY_INPUT: Readonly<Record<string, Article>> = {
  '1': 'der', '2': 'die', '3': 'das', der: 'der', die: 'die', das: 'das',
}
const LEADING_ARTICLE = /^(der|die|das) /i
const SPELLINGS: Readonly<Record<string, string>> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }

/** Removes differences that come from the keyboard, not from the learner. */
const clean = (text: string) =>
  text
    .normalize('NFC')
    .replace(/[\u2018\u2019\u02BC\u00B4`]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[\s.!?]+$/, '')
    .trimStart()

const comparable = (text: string) => clean(text).toLowerCase().replace(/[äöüß]/g, (c) => SPELLINGS[c] ?? c)

/** Returns null when nothing was typed, so that a blank line is never a wrong answer. */
export function gradeTyped(word: Word, input: string, kind: 'meaning' | 'listening'): TypedResult | null {
  const typed = clean(input)
  if (typed === '') return null

  const isNoun = word.type === 'noun'
  const typedArticle = isNoun ? LEADING_ARTICLE.exec(typed)?.[1]?.toLowerCase() : undefined
  const answer = typedArticle ? typed.replace(LEADING_ARTICLE, '') : typed

  const solutions = kind === 'meaning' ? [word.german, ...word.accepted] : [word.german]
  const correct = solutions.some((solution) => comparable(solution) === comparable(answer))
  const startsLowerCase = answer.charAt(0) !== answer.charAt(0).toUpperCase()

  return { correct, article: articleResult(word, typedArticle), capitalReminder: correct && isNoun && startsLowerCase }
}

function articleResult(word: Word, typedArticle: string | undefined): TypedResult['article'] {
  if (word.type !== 'noun') return 'n/a'
  if (!typedArticle) return 'missing'
  return typedArticle === word.article ? 'ok' : 'wrong'
}

/** Returns null when the input is not an answer, so that a slip is never a wrong answer. */
export function parseArticle(input: string): Article | null {
  const key = clean(input).toLowerCase()
  return Object.hasOwn(ARTICLE_BY_INPUT, key) ? ARTICLE_BY_INPUT[key]! : null
}
