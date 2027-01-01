// For tests: an i18next instance that holds both languages at once. The app never imports this file, because that
// would put both languages back on every page (row 442); there, AppLanguage loads the reader's language alone.
import type { i18n as I18n } from 'i18next'
import { en } from './resources/en'
import { el } from './resources/el'
import { DEFAULT_LANGUAGE, type Language } from './language'
import { startI18n } from './startI18n'

// The texts, one set per language, under i18next's default namespace "translation".
export const RESOURCES = {
  el: { translation: el },
  en: { translation: en },
}

/** A ready to use i18next instance in `language`, with both languages in it. */
export function createI18n(language: Language = DEFAULT_LANGUAGE): I18n {
  return startI18n(language, RESOURCES)
}
