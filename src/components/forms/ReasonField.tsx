import React from 'react'
import { useTranslation } from 'react-i18next'
import { Label, Textarea } from '@/admin-web-components'

// The backend's limit on these reasons (ChargeReasonAdminInput, spec 0110).
const REASON_MAX = 500

type ReasonProblem = 'missing' | 'tooLong' | null

// What is wrong with a reason, counted after trimming, as the server does.
export function reasonProblem(reason: string): ReasonProblem {
  const { length } = reason.trim()
  if (length === 0) return 'missing'
  return length > REASON_MAX ? 'tooLong' : null
}

// A required written reason, 1 to 500 characters. The button is never grey for a missing reason: pressing it sets
// `checked`, and the box then says what is wrong. A text that is too long says so while it is typed.
export function ReasonField({
  id,
  value,
  onChange,
  checked,
  readOnly,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  checked: boolean
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  const problem = reasonProblem(value)
  const words =
    problem === 'tooLong'
      ? t('charges.atMostCharacters', { max: REASON_MAX })
      : problem === 'missing' && checked
        ? t('common.reason.required')
        : null
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{t('common.reason.label')}</Label>
      <Textarea
        id={id}
        value={value}
        rows={3}
        required
        readOnly={readOnly}
        aria-invalid={words ? true : undefined}
        aria-describedby={words ? `${id}-problem ${id}-hint` : `${id}-hint`}
        onChange={(event) => onChange(event.target.value)}
      />
      {words ? (
        <p id={`${id}-problem`} className="text-sm text-destructive">
          {words}
        </p>
      ) : null}
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t('common.reason.hint', { max: REASON_MAX })}
      </p>
    </div>
  )
}
