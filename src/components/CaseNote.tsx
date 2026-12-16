import { useTranslation } from 'react-i18next'
import { caseText } from '@/utils/caseText'

// Someone's own words on a case, under its first lines on a delivery's page; nothing when nobody wrote any.
// Spec 0078 (AC-7): "(text erased)" once they were erased. Where a case can hold two texts, this one line stands for
// both, because the server does not say which of them there was.
export function CaseNote({ note, textErasedAt }: { note: string | null; textErasedAt?: Date | string | null }) {
  const { t } = useTranslation()
  const words = caseText(note, textErasedAt, t)
  return words ? <p className="text-xs whitespace-pre-wrap break-words">{words}</p> : null
}
