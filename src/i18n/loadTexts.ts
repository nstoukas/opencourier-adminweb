import type { Language } from './language'
import type { Translations } from './resources/en'

// A file slower than this counts as not fetched, so a sign in never waits on it for minutes.
const TIME_LIMIT_MS = 8_000

/**
 * The texts of one language. `import()` is an import that runs when called: it fetches that file from the server the
 * first time and answers at once after that. It rejects when the file could not be fetched in time.
 */
export async function loadTexts(language: Language): Promise<Translations> {
  const file = language === 'el' ? import('./GreekTexts') : import('./EnglishTexts')
  let timer: ReturnType<typeof setTimeout> | undefined
  // `never`: this promise can only fail, it never answers with a value.
  const tooSlow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The texts took too long')), TIME_LIMIT_MS)
  })
  try {
    // `Promise.race` answers with whichever ends first.
    return (await Promise.race([file, tooSlow])).texts
  } finally {
    clearTimeout(timer)
  }
}
