import React from 'react'
import { useTranslation } from 'react-i18next'
import { useFormat } from '@/i18n/useFormat'

// What a delivery event's record says, as `eventText` worded it. An older line has only its stored English: it is
// marked `lang="en"`, so a screen reader reads it in English, and a reader in another language is told why.
export function EventSentence({ message }: { message: { text: string | null; recordedInEnglish: boolean } }) {
  const { t } = useTranslation()
  const f = useFormat()
  if (!message.text) return null
  if (!message.recordedInEnglish) return <p className="whitespace-pre-wrap">{message.text}</p>
  return (
    <p className="whitespace-pre-wrap">
      <span lang="en">{message.text}</span>
      {/* To an English reader the note says nothing new. */}
      {f.language !== 'en' ? (
        <>
          {' '}
          <span className="text-xs text-muted-foreground">({t('common.recordedInEnglish')})</span>
        </>
      ) : null}
    </p>
  )
}
