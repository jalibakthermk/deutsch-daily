export type CommandName = '/start' | '/play' | '/show' | '/hard' | '/easy' | '/stop' | '/help'

export interface Command {
  name: CommandName
  help: string
}

export const COMMANDS: readonly Command[] = [
  { name: '/start', help: "Start or resume today's session" },
  { name: '/play', help: 'Play the audio again' },
  { name: '/show', help: 'Show the answer; counts as not known' },
  { name: '/hard', help: 'Last correct answer was hard' },
  { name: '/easy', help: 'Last correct answer was easy' },
  { name: '/stop', help: 'End the session; answers are kept' },
  { name: '/help', help: 'List all commands' },
]

export type Input =
  | { type: 'blank' }
  | { type: 'answer'; text: string }
  | { type: 'command'; name: CommandName }
  | { type: 'unknown'; text: string }

export function parseInput(raw: string): Input {
  const text = raw.trim()
  if (text === '') return { type: 'blank' }
  if (!text.startsWith('/')) return { type: 'answer', text }
  const command = COMMANDS.find((c) => c.name === text.toLowerCase())
  return command ? { type: 'command', name: command.name } : { type: 'unknown', text }
}

/** The commands that begin with what has been typed so far. */
export function matchCommands(raw: string): Command[] {
  const text = raw.trim().toLowerCase()
  return text.startsWith('/') ? COMMANDS.filter((c) => c.name.startsWith(text)) : []
}
