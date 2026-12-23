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
