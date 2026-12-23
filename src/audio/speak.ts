const POLL_MS = 100

/** Android reports `de_DE`, other browsers `de-DE`. */
const normalLang = (lang: string) => lang.replace('_', '-').toLowerCase()

export function pickGermanVoice<T extends { lang: string; name: string }>(voices: readonly T[]): T | null {
  const german = voices.filter((v) => normalLang(v.lang).split('-')[0] === 'de')
  return german.find((v) => normalLang(v.lang) === 'de-de') ?? german[0] ?? null
}

/**
 * Polls instead of waiting for `voiceschanged`, which some browsers never send.
 * Resolves with an empty list if no voices appear in time.
 */
export async function loadVoices(synth: SpeechSynthesis, timeoutMs = 2000): Promise<SpeechSynthesisVoice[]> {
  for (let waited = 0; ; waited += POLL_MS) {
    const voices = synth.getVoices()
    if (voices.length > 0 || waited >= timeoutMs) return voices
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
}

export function speak(text: string, voice: SpeechSynthesisVoice, rate = 1): void {
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'de-DE'
  utterance.voice = voice
  utterance.rate = rate
  speechSynthesis.speak(utterance)
}
