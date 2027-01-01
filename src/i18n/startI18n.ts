import i18next, { type i18n as I18n, type Resource } from 'i18next'
import type { Language } from './language'

/**
 * Makes a ready to use i18next instance out of the texts it is given. It imports no texts itself, so a page that
 * uses it loads only the language the caller hands in (row 442).
 *
 * One instance per page load (spec 0054, cross check 2). On the server many admins' pages render at once, so a single
 * shared instance would let one request's language leak into another's page. The same as request-web's.
 */
export function startI18n(language: Language, resources: Resource): I18n {
  const instance = i18next.createInstance()
  // init returns a promise, but with the texts handed in and initAsync false the instance is ready when
  // init returns, so the server can render with it straight away. `void` says we ignore the promise.
  void instance.init({
    resources,
    lng: language,
    // A safety net only: TypeScript already refuses a key missing in Greek (see resources/el), and a Greek
    // reader has the English texts only after pressing EN.
    fallbackLng: 'en',
    initAsync: false,
    // React already escapes text it renders, so i18next must not escape it a second time.
    interpolation: { escapeValue: false },
    // No Suspense: the texts are already here, there is nothing to wait for.
    react: { useSuspense: false },
  })
  return instance
}
