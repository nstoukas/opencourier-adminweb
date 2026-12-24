import { Button, Input } from '@/admin-web-components'
import { buildPayoutPolicyInput, normalizePolicyKey, policiesToRows } from '@/utils/payoutPolicyForm'
import type { PayoutPolicyFormState, PayoutPolicyRow } from '@/utils/payoutPolicyForm'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { showMessage, type ShownMessage } from '@/i18n/shownMessage'

export interface ReassignmentPayoutPolicyEditorProps {
  policies: Record<string, number> | null | undefined
  defaultPolicy: string | null | undefined
  isSaving: boolean
  // Another save of the page is running, or the settings are being read again: these buttons wait (row 399).
  waiting?: boolean
  onSave: (policies: Record<string, number>, defaultPolicy: string) => void
  // Told whenever the rows start or stop differing from the saved ones, so the menu can mark the section.
  onDirtyChange?: (dirty: boolean) => void
}

export function ReassignmentPayoutPolicyEditor({
  policies,
  defaultPolicy,
  isSaving,
  waiting = false,
  onSave,
  onDirtyChange,
}: ReassignmentPayoutPolicyEditorProps) {
  const buttonsOff = isSaving || waiting
  // `useState(() => …)` works the first value out once, so the first draw already holds the saved rows.
  const [rows, setRows] = useState<PayoutPolicyRow[]>(() => policiesToRows(policies, defaultPolicy).rows)
  const [defaultRowId, setDefaultRowId] = useState(() => policiesToRows(policies, defaultPolicy).defaultRowId)
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // Keys with their values, worded when drawn, so a language switch reaches them (shownMessage.ts).
  const [errors, setErrors] = useState<ShownMessage[]>([])
  // A useRef value survives re-renders without causing one.
  const nextRowNumber = useRef(0)

  // The saved policies as rows: at the start, after a save, and on Discard.
  const reset = useCallback(() => {
    const formState = policiesToRows(policies, defaultPolicy)
    setRows(formState.rows)
    setDefaultRowId(formState.defaultRowId)
    setErrors([])
  }, [policies, defaultPolicy])
  useEffect(reset, [reset])
  const saveRef = useRef<HTMLButtonElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)

  // Each row as it would be saved, with a star on the default one. Two equal texts are the same policies.
  const asText = (state: PayoutPolicyFormState) =>
    JSON.stringify(
      state.rows.map((row) => [normalizePolicyKey(row.key), row.percent.trim(), row.id === state.defaultRowId]),
    )
  const dirty = asText({ rows, defaultRowId }) !== asText(policiesToRows(policies, defaultPolicy))
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  const handleAddRow = () => {
    const newId = `policy-new-${nextRowNumber.current}`
    nextRowNumber.current += 1
    const newRow: PayoutPolicyRow = { id: newId, key: '', percent: '' }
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

  const handleKeyChange = (id: string, value: string) => {
    setRows(rows.map((row) => (row.id === id ? { ...row, key: value } : row)))
  }

  const handlePercentChange = (id: string, value: string) => {
    setRows(rows.map((row) => (row.id === id ? { ...row, percent: value } : row)))
  }

  const handleSave = () => {
    const built = buildPayoutPolicyInput({ rows, defaultRowId })
    if (!built.ok) {
      setErrors(built.errors)
      return
    }
    setErrors([])
    onSave(built.policies, built.defaultPolicy)
  }

  return (
    <div className="space-y-4 border-b pb-6">
      <h3 className="text-lg font-semibold">{t('settings.payoutPolicies.title')}</h3>
      <p className="text-sm text-muted-foreground">{t('settings.payoutPolicies.intro')}</p>
      <p className="text-sm text-muted-foreground">
        {/* Trans fills the <c>…</c> marks in the sentence with the element given for `c`, here <code>. */}
        <Trans i18nKey="settings.payoutPolicies.pastUnchanged" components={{ c: <code /> }} />
      </p>
      <div className="space-y-3">
        {rows.map((row) => {
          // Save sends each name through normalizePolicyKey (upper cased, spaces become
          // underscores), so show that stored name whenever it differs from what was typed.
          const storedKey = normalizePolicyKey(row.key)
          const showStoredKey = storedKey !== '' && storedKey !== row.key
          return (
            <div key={row.id} className="space-y-1">
              <div className="flex flex-wrap items-center gap-3">
                <Input
                  value={row.key}
                  onChange={(e) => handleKeyChange(row.id, e.target.value)}
                  placeholder={t('settings.payoutPolicies.namePlaceholder')}
                  className="max-sm:basis-full sm:w-auto sm:flex-1"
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
                      name: row.key || t('settings.payoutPolicies.thisPolicy'),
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
              {showStoredKey && (
                <p className="text-sm text-muted-foreground">
                  {t('settings.payoutPolicies.savedAs')} <code>{storedKey}</code>
                </p>
              )}
            </div>
          )
        })}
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
