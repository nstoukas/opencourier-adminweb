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

/**
 * Shows the page in `language`. At once when its texts are here; otherwise it fetches them first and the page stays as
 * it is meanwhile (row 442). Answers false when they could not be fetched, and then the page has not changed.
 */
export async function showLanguage(i18n: I18n, language: Language): Promise<boolean> {
  if (!i18n.hasResourceBundle(language, 'translation')) {
    try {
      i18n.addResourceBundle(language, 'translation', await loadTexts(language))
    } catch {
      return false
    }
  }
  if (i18n.language !== language) void i18n.changeLanguage(language)
  // Screen readers and the browser's own spell check read the page's language from <html lang>, so it
  // changes together with the words.
  document.documentElement.lang = language
  return true
}

/** Remembers `language` in this browser (the cookie) and shows the page in it. Answers as showLanguage does. */
export function applyLanguage(i18n: I18n, language: Language): Promise<boolean> {
  saveLanguageCookie(language)
  return showLanguage(i18n, language)
}
