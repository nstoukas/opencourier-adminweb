import type { Language } from './language'
import type { Translations } from './resources/en'

/**
 * The texts of one language. `import()` is an import that runs when called: it fetches that file from the server the
 * first time and answers at once after that. It rejects when the file could not be fetched.
 */
export async function loadTexts(language: Language): Promise<Translations> {
  const file = language === 'el' ? await import('./GreekTexts') : await import('./EnglishTexts')
  return file.texts
}
