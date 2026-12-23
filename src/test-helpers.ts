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
