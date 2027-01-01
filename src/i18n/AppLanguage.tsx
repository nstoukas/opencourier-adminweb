import dynamic from 'next/dynamic'
import { useEffect, useState, type ReactNode } from 'react'
// I18nextProvider hands one i18next instance to every component below it (spec 0054, AC-2).
import { I18nextProvider } from 'react-i18next'
import type { Language } from './language'
import { showLanguage } from './languageChoice'
import type { Translations } from './resources/en'
import { startI18n } from './startI18n'

// `dynamic` puts each language in a file of its own, loaded only when drawn. The server draws the page too, so it
// names the reader's file in the HTML and the browser has it before React starts: no flash of the other language.
const GreekTexts = dynamic(() => import('./GreekTexts'))
const EnglishTexts = dynamic(() => import('./EnglishTexts'))

type Props = { language: Language; children: ReactNode }

/** Gives the app its words: one language's texts on a page load, the other only when asked for (row 442). */
export function AppLanguage({ language, children }: Props) {
  // Chosen once and kept: another component here after a language switch would draw the page from scratch, and
  // what was typed in it would be lost.
  const [firstLanguage] = useState(language)
  const Texts = firstLanguage === 'el' ? GreekTexts : EnglishTexts
  return (
    <Texts>
      {(texts) => (
        <WithTexts firstLanguage={firstLanguage} texts={texts} language={language}>
          {children}
        </WithTexts>
      )}
    </Texts>
  )
}

function WithTexts({ firstLanguage, texts, language, children }: Props & { firstLanguage: Language; texts: Translations }) {
  // One i18next instance for this page load (spec 0054, cross check 2). useState with a function runs it on the
  // first render only.
  const [i18n] = useState(() => startI18n(firstLanguage, { [firstLanguage]: { translation: texts } }))

  // The cookie changed under us (another tab switched language) and a page change read it again: follow
  // it, so the page and the cookie never disagree.
  useEffect(() => {
    if (i18n.language !== language) void showLanguage(i18n, language)
  }, [i18n, language])

  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}
