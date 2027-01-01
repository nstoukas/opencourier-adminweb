import type { ReactNode } from 'react'
import { en, type Translations } from './resources/en'

export const texts = en

// The English twin of GreekTexts.
export default function EnglishTexts({ children }: { children: (texts: Translations) => ReactNode }) {
  return <>{children(texts)}</>
}
