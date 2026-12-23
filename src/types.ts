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
