import { Button, Input } from '@/admin-web-components'
import type { PayoutPolicyName } from '@/backend-admin-sdk'
import { useFormat } from '@/i18n/useFormat'
import { buildPayoutPolicyInput, policiesToRows } from '@/utils/payoutPolicyForm'
import type { PayoutPolicyFormState, PayoutPolicyRow } from '@/utils/payoutPolicyForm'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { showMessage, type ShownMessage } from '@/i18n/shownMessage'

export interface ReassignmentPayoutPolicyEditorProps {
  policies: Record<string, number> | null | undefined
  // The saved names by policy code, removed policies' included (row 390).
  names?: Record<string, PayoutPolicyName>
  defaultPolicy: string | null | undefined
  isSaving: boolean
  // Another save of the page is running, or the settings are being read again: these buttons wait (row 399).
  waiting?: boolean
  onSave: (
    policies: Record<string, number>,
    defaultPolicy: string,
    names: Record<string, PayoutPolicyName>,
  ) => void
  // Told whenever the rows start or stop differing from the saved ones, so the menu can mark the section.
  onDirtyChange?: (dirty: boolean) => void
}

export function ReassignmentPayoutPolicyEditor({
  policies,
  names,
  defaultPolicy,
  isSaving,
  waiting = false,
  onSave,
  onDirtyChange,
}: ReassignmentPayoutPolicyEditorProps) {
  const buttonsOff = isSaving || waiting
  // `useState(() => …)` works the first value out once, so the first draw already holds the saved rows.
  const [rows, setRows] = useState<PayoutPolicyRow[]>(() => policiesToRows(policies, defaultPolicy, names).rows)
  const [defaultRowId, setDefaultRowId] = useState(() => policiesToRows(policies, defaultPolicy, names).defaultRowId)
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  // Keys with their values, worded when drawn, so a language switch reaches them (shownMessage.ts).
  const [errors, setErrors] = useState<ShownMessage[]>([])
  // A useRef value survives re-renders without causing one.
  const nextRowNumber = useRef(0)

  // The saved policies as rows: at the start, after a save, and on Discard.
  const reset = useCallback(() => {
    const formState = policiesToRows(policies, defaultPolicy, names)
    setRows(formState.rows)
    setDefaultRowId(formState.defaultRowId)
    setErrors([])
  }, [policies, defaultPolicy, names])
  useEffect(reset, [reset])
  const saveRef = useRef<HTMLButtonElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)

  // Each row as it would be saved, with a star on the default one. Two equal texts are the same policies.
  const asText = (state: PayoutPolicyFormState) =>
    JSON.stringify(
      state.rows.map((row) => [
        row.code,
        row.el.trim(),
        row.en.trim(),
        row.percent.trim(),
        row.id === state.defaultRowId,
      ]),
    )
  const dirty = asText({ rows, defaultRowId }) !== asText(policiesToRows(policies, defaultPolicy, names))
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  const handleAddRow = () => {
    const newId = `policy-new-${nextRowNumber.current}`
    nextRowNumber.current += 1
    const newRow: PayoutPolicyRow = { id: newId, code: null, el: '', en: '', percent: '' }
    const nextRows = [...rows, newRow]
    setRows(nextRows)
    if (rows.length === 0) {
      setDefaultRowId(newId)
    }
  }

  const handleRemoveRow = (id: string) => {
    const nextRows = rows.filter((row) => row.id !== id)
    setRows(nextRows)
    if (id === defaultRowId) {
      const firstRemaining = nextRows[0]
      setDefaultRowId(firstRemaining ? firstRemaining.id : '')
    }
    // The pressed button goes with its row, so the keyboard moves to Add policy. Never to the next row's Remove: a held
    // Enter would remove row after row.
    addRef.current?.focus()
  }

  const handleNameChange = (id: string, name: Partial<PayoutPolicyName>) => {
    setRows(rows.map((row) => (row.id === id ? { ...row, ...name } : row)))
  }

  const handlePercentChange = (id: string, value: string) => {
    setRows(rows.map((row) => (row.id === id ? { ...row, percent: value } : row)))
  }

  const handleSave = () => {
    // Codes a new policy may not take: those on the menu, and those of removed policies that past deliveries still name.
    const takenCodes = [...Object.keys(policies ?? {}), ...Object.keys(names ?? {})]
    const built = buildPayoutPolicyInput({ rows, defaultRowId }, takenCodes)
    if (!built.ok) {
      setErrors(built.errors)
      return
    }
    setErrors([])
    onSave(built.policies, built.defaultPolicy, built.names)
  }

  return (
    <div className="space-y-4 border-b pb-6">
      <h3 className="text-lg font-semibold">{t('settings.payoutPolicies.title')}</h3>
      <p className="text-sm text-muted-foreground">{t('settings.payoutPolicies.intro')}</p>
      <p className="text-sm text-muted-foreground">{t('settings.payoutPolicies.pastUnchanged')}</p>
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.id} className="flex flex-wrap items-center gap-3">
            <Input
              value={row.el}
              onChange={(e) => handleNameChange(row.id, { el: e.target.value })}
              aria-label={t('settings.payoutPolicies.nameEl')}
              placeholder={t('settings.payoutPolicies.nameEl')}
              maxLength={60}
              className="max-sm:basis-full sm:w-auto sm:min-w-40 sm:flex-1"
            />
            <Input
              value={row.en}
              onChange={(e) => handleNameChange(row.id, { en: e.target.value })}
              aria-label={t('settings.payoutPolicies.nameEn')}
              placeholder={t('settings.payoutPolicies.nameEn')}
              maxLength={60}
              className="max-sm:basis-full sm:w-auto sm:min-w-40 sm:flex-1"
            />
            <div className="flex items-center gap-1">
              <Input
                type="number"
                min={0}
                max={100}
                value={row.percent}
                onChange={(e) => handlePercentChange(row.id, e.target.value)}
                placeholder="0"
                className="w-20"
              />
              <span className="text-sm text-muted-foreground">{'%'}</span>
            </div>
            <label className="flex items-center gap-1 text-sm text-foreground cursor-pointer max-md:min-h-12">
              <input
                type="radio"
                className="size-4 accent-foreground"
                name="payout-default-policy"
                checked={row.id === defaultRowId}
                onChange={() => setDefaultRowId(row.id)}
                aria-label={t('settings.payoutPolicies.makeDefault', {
                  name: row[language].trim() || t('settings.payoutPolicies.thisPolicy'),
                })}
              />
              {t('settings.payoutPolicies.default')}
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleRemoveRow(row.id)}
            >
              {t('common.remove')}
            </Button>
          </div>
        ))}
      </div>
      <div>
        <Button ref={addRef} type="button" variant="outline" size="sm" onClick={handleAddRow}>
          {t('settings.payoutPolicies.add')}
        </Button>
      </div>
      {errors.length > 0 && (
        <ul className="space-y-1">
          {errors.map((error) => {
            const words = showMessage(error, t)
            return (
              <li key={words} className="text-destructive text-sm">
                {words}
              </li>
            )
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          ref={saveRef}
          type="button"
          disabled={buttonsOff}
          onClick={handleSave}
        >
          {isSaving ? t('common.saving') : t('settings.payoutPolicies.save')}
        </Button>
        {dirty ? (
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={buttonsOff}
              onClick={() => {
                reset()
                // This button goes away with the changes, so the keyboard moves to its neighbour.
                saveRef.current?.focus()
              }}
            >
              {t('settings.bar.discard')}
            </Button>
            <span className="text-sm text-muted-foreground">{t('settings.payoutPolicies.unsaved')}</span>
          </>
        ) : null}
      </div>
    </div>
  )
}
