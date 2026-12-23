import './style.css'
import { createApp } from './app/app'
import { loadVoices, pickGermanVoice, speak as speakWith } from './audio/speak'
import { releasedWords } from './content/validate'
import words from './content/words.json'
import { openReviewStore } from './store/review-store'
import type { Word } from './types'
import { mountTerminal } from './ui/terminal'

const hasSpeech = 'speechSynthesis' in window
const voice = hasSpeech ? pickGermanVoice(await loadVoices(speechSynthesis)) : null
const speak = voice ? (text: string) => speakWith(text, voice) : null

const root = document.querySelector<HTMLElement>('#terminal')!
const terminal = mountTerminal(root, speak)

/** iPhones stay silent until something is spoken directly in a tap or key press. */
let speechUnlocked = false
function unlockSpeech() {
  if (speechUnlocked || !speak) return
  speechUnlocked = true
  speechSynthesis.speak(new SpeechSynthesisUtterance(''))
}

try {
  const app = await createApp({
    words: releasedWords(words as Word[]),
    store: await openReviewStore(),
    speak,
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
    print: terminal.print,
  })
  terminal.connect({
    ...app,
    submit(raw) {
      unlockSpeech()
      return app.submit(raw)
    },
  })
  // Asks the browser not to delete progress when space runs low. Practice works either way.
  navigator.storage?.persist?.().catch(() => {})
} catch (error) {
  console.error(error)
  terminal.print({ kind: 'error', text: 'Progress cannot be saved in this browser, so practice is off.' })
}

if (matchMedia('(pointer: fine)').matches) root.querySelector('input')?.focus()
