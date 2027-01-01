import type { ReactNode } from 'react'
import { el } from './resources/el'
import type { Translations } from './resources/en'

export const texts = el

// Hands the Greek texts to whatever it is asked to draw. Next loads components on demand, not plain objects, so
// the texts travel as a component whose child is a function (see AppLanguage).
export default function GreekTexts({ children }: { children: (texts: Translations) => ReactNode }) {
  return <>{children(texts)}</>
}
