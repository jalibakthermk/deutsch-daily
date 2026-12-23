import type { Action, App, Line, LineKind } from '../app/app'
import { matchCommands } from '../app/commands'

export interface Terminal {
  print(line: Line): void
  connect(app: App): void
}

const SYMBOLS: Readonly<Record<LineKind, string>> = {
  echo: '> ',
  right: '+ ',
  wrong: 'x ',
  error: '! ',
  info: '  ',
  prompt: '  ',
}
const UMLAUTS = ['ä', 'ö', 'ü', 'ß']
const DOUBLE_TAP_MS = 300

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

function button(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', className, label)
  node.type = 'button'
  node.addEventListener('click', onClick)
  return node
}

export function mountTerminal(root: HTMLElement, speak: ((text: string) => void) | null): Terminal {
  const log = element('div', 'log')
  log.setAttribute('role', 'log')
  log.setAttribute('aria-live', 'polite')
  log.tabIndex = 0 // so the keyboard can scroll it

  const commandList = element('div', 'commands')
  commandList.id = 'commands'
  commandList.setAttribute('role', 'listbox')
  commandList.setAttribute('aria-label', 'Commands')
  commandList.hidden = true

  const actionBar = element('div', 'bar')
  const umlautBar = element('div', 'bar umlauts')
  umlautBar.hidden = true

  const form = element('form', 'line')
  const input = element('input', '')
  const attributes = {
    type: 'text',
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
    enterkeyhint: 'send',
    role: 'combobox',
    'aria-label': 'Answer or command',
    'aria-controls': commandList.id,
    'aria-expanded': 'false',
  }
  for (const [name, value] of Object.entries(attributes)) input.setAttribute(name, value)
  form.append(element('span', 'sign', '>'), input)
  root.replaceChildren(log, commandList, actionBar, umlautBar, form)

  let app: App | null = null
  let pending = 0 // inputs the app is still handling
  let buttonsChangedAt = 0
  let selected = 0 // in the command list
  const history: string[] = [] // typed commands, never answers
  let historyIndex = 0

  const scrollToEnd = () => {
    log.scrollTop = log.scrollHeight
  }

  // --- Sending input ---

  /** Calls the app directly in the event handler: iPhones allow speech only from there. */
  async function send(raw: string) {
    if (!app) return
    pending++
    try {
      await app.submit(raw)
    } finally {
      pending--
      refresh()
    }
  }

  function tapAction(action: Action) {
    if (pending > 0 || Date.now() - buttonsChangedAt < DOUBLE_TAP_MS) return
    void send(action.input)
  }

  function sendTyped(raw: string) {
    if (raw.trim().startsWith('/') && history.at(-1) !== raw) history.push(raw)
    historyIndex = history.length
    setInput('')
    void send(raw)
  }

  function refresh() {
    if (!app) return
    const hadFocus = actionBar.contains(document.activeElement)
    actionBar.replaceChildren(...app.actions().map((a) => button('', a.label, () => tapAction(a))))
    if (hadFocus) input.focus()
    umlautBar.hidden = !app.wantsTyping()
    buttonsChangedAt = Date.now()
    scrollToEnd() // the buttons may have changed the height of the scrollback
  }

  // --- Input line and command list ---

  function setInput(value: string) {
    input.value = value
    closeCommands()
  }

  function closeCommands() {
    commandList.hidden = true
    input.setAttribute('aria-expanded', 'false')
    input.removeAttribute('aria-activedescendant')
  }

  function showCommands() {
    const matches = matchCommands(input.value)
    if (matches.length === 0) return closeCommands()
    selected = Math.min(selected, matches.length - 1)
    commandList.replaceChildren(
      ...matches.map((command, index) => {
        const option = button('', `${command.name}  ${command.help}`, () => sendTyped(command.name))
        option.id = `command-${index}`
        option.tabIndex = -1
        option.setAttribute('role', 'option')
        option.setAttribute('aria-selected', String(index === selected))
        return option
      }),
    )
    commandList.hidden = false
    input.setAttribute('aria-expanded', 'true')
    input.setAttribute('aria-activedescendant', `command-${selected}`)
    scrollToEnd()
  }

  function recall(step: 1 | -1) {
    historyIndex = Math.max(0, Math.min(history.length, historyIndex + step))
    setInput(history[historyIndex] ?? '')
  }

  input.addEventListener('input', () => {
    selected = 0
    showCommands()
  })

  input.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : null
    if (step) {
      event.preventDefault()
      if (commandList.hidden) return recall(step)
      const total = commandList.childElementCount
      selected = (selected + step + total) % total
      showCommands()
    } else if (event.key === 'Escape') {
      closeCommands()
    }
  })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const chosen = commandList.hidden ? undefined : matchCommands(input.value)[selected]
    sendTyped(chosen?.name ?? input.value)
  })

  umlautBar.append(
    ...UMLAUTS.map((letter) =>
      button('', letter, () => {
        const end = input.value.length
        input.setRangeText(letter, input.selectionStart ?? end, input.selectionEnd ?? end, 'end')
        input.focus()
      }),
    ),
  )

  // --- Phone keyboard ---

  // Pressing a button must not take the focus from the input, which would close the keyboard.
  for (const type of ['pointerdown', 'mousedown']) {
    root.addEventListener(type, (event) => {
      if ((event.target as Element).closest('button')) event.preventDefault()
    })
  }

  // The iPhone keyboard covers the page instead of resizing it.
  const viewport = window.visualViewport
  if (viewport) {
    const fit = () => {
      root.style.height = `${viewport.height * viewport.scale}px`
      window.scrollTo(0, 0)
      scrollToEnd()
    }
    viewport.addEventListener('resize', fit)
    fit()
  }

  return {
    print(line) {
      const row = element('div', `row ${line.kind}`)
      const [first = '', ...rest] = line.text.split('\n')
      const text = element('span', 'text')
      text.append(element('span', 'first', first), rest.map((r) => `\n${r}`).join(''))
      row.append(element('span', 'symbol', SYMBOLS[line.kind]), text)
      const audio = line.speak
      if (speak && audio) {
        const play = button('play', '\u25B6\uFE0E', () => speak(audio))
        play.setAttribute('aria-label', 'Play audio')
        row.append(play)
      }
      log.append(row)
      scrollToEnd()
    },
    connect(connected) {
      app = connected
      refresh()
    },
  }
}
