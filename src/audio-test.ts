// Temporary page: is the phone's German voice good enough?
import { loadVoices, pickGermanVoice, speak } from './audio/speak'

const WORDS = ['die Wohnung', 'das Brötchen', 'die Straße', 'zwölf', 'das Gespräch']
const NO_VOICE = "No German voice found. Add German in your phone's text-to-speech settings, then reload."

const status = document.querySelector<HTMLElement>('#status')!
const controls = document.querySelector<HTMLElement>('#controls')!
const slow = document.querySelector<HTMLInputElement>('#slow')!
const wordList = document.querySelector<HTMLElement>('#words')!

const voices = 'speechSynthesis' in window ? await loadVoices(speechSynthesis) : []
const voice = pickGermanVoice(voices)

if (voice) {
  status.textContent = `Voice: ${voice.name} (${voice.lang})`
  for (const text of WORDS) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = text
    button.addEventListener('click', () => speak(text, voice, slow.checked ? 0.7 : 1))
    wordList.append(button)
  }
  controls.hidden = false
} else {
  status.textContent = NO_VOICE
}
