import type { i18n as I18n } from 'i18next'
import { saveLanguageCookie, type Language } from './language'
import { loadTexts } from './loadTexts'

// Whether the admin picked a language on this page load before signing in (the switch on the sign in
// card). Then that choice is what they want, and sign in saves it to their account; otherwise their
// stored language wins at sign in (spec 0054, cross check 2; decision 47.32). Module state: it only has
// to last until the sign in finishes, and a reload starts over from the cookie anyway.
let chosenBeforeSignIn = false

export function markChosenBeforeSignIn(): void {
  chosenBeforeSignIn = true
}

export function wasChosenBeforeSignIn(): boolean {
  return chosenBeforeSignIn
}

// Forgets the choice once a sign in has used it, and on sign out: signing out does not reload the page, so
// without this the next admin to sign in on the same tab would have their stored language overwritten.
export function forgetChosenBeforeSignIn(): void {
  chosenBeforeSignIn = false
}

// What came of asking for a language. `|` lists the only words this value can hold. 'replaced': another one was asked for
// while this one's texts were still on their way.
export type LanguageResult = 'shown' | 'failed' | 'replaced'

// The language whose texts are on their way, or null; and the last request, so sign in can wait for it. Module state, like
// the flag above: there is one page, and one language on it.
let loading: Language | null = null
let lastRequest: Promise<LanguageResult> = Promise.resolve('shown')
let requests = 0

/** The language a press is still waiting for, or null. */
export function loadingLanguage(): Language | null {
  return loading
}

/** Ends when the last language asked for is on the page, or could not be fetched. */
export function languageSettled(): Promise<LanguageResult> {
  return lastRequest
}

async function show(i18n: I18n, language: Language, remember: boolean): Promise<LanguageResult> {
  const request = ++requests
  if (!i18n.hasResourceBundle(language, 'translation')) {
    loading = language
    try {
      i18n.addResourceBundle(language, 'translation', await loadTexts(language))
    } catch {
      if (request !== requests) return 'replaced'
      loading = null
      // Sign in must not save a language that never came.
      if (remember) forgetChosenBeforeSignIn()
      return 'failed'
    }
    if (request !== requests) return 'replaced'
  }
  loading = null
  if (remember) saveLanguageCookie(language)
  if (i18n.language !== language) void i18n.changeLanguage(language)
  // Screen readers and the browser's own spell check read the page's language from <html lang>, so it
  // changes together with the words.
  document.documentElement.lang = language
  return 'shown'
}

/**
 * Shows the page in `language`. At once when its texts are here; otherwise it fetches them first and the page stays as
 * it is meanwhile (row 442).
 */
export function showLanguage(i18n: I18n, language: Language): Promise<LanguageResult> {
  lastRequest = show(i18n, language, false)
  return lastRequest
}

/**
 * Shows the page in `language` and remembers it in this browser (the cookie), only once its words are on the page: a
 * language that could not be fetched is never the one the next page opens in.
 */
export function applyLanguage(i18n: I18n, language: Language): Promise<LanguageResult> {
  lastRequest = show(i18n, language, true)
  return lastRequest
}
