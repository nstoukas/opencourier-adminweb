import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  Spinner,
} from '@/admin-web-components'
import type { PartnerChargeBilledLineDto } from '@/backend-admin-sdk'
import { alreadyBilledIds, refreshPartnerCharges, useCreatePartnerBillMutation, waivedIds } from '@/api/partnerChargeApi'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { useAppDispatch } from '@/ui-shared-utils'
import { athensDayTime } from '@/utils/athensMonth'
import { amountsOf, formatAmounts } from './chargeTotals'
import { adminOrderLabel, reasonText } from './chargeWording'

export const REFERENCE_MAX = 60

// What went wrong, kept as facts rather than words, so the message is written in the language shown
// now. A union type (`|`): either someone else billed or waived some of the lines (with their names, which may
// be empty), or the server refused for another reason (its error, worded by errorText).
type TakenError = { kind: 'alreadyBilled' | 'waived'; names: string[] }
type BillError = TakenError | { kind: 'server'; error: unknown }

// Spec 0036, AC-5, AC-6. Every unbilled line starts ticked; untick what this invoice does not cover.
// One bill is written for the ticked lines, all or nothing. If another admin billed or waived one of them a
// moment earlier, nothing is written: the lines are read again and the dialog says which ones.
export function MarkBilledDialog({
  open,
  partnerId,
  month,
  unbilled,
  isReloading = false,
  reloadFailed = false,
  onOpenChange,
  onSaved,
  onCloseAutoFocus,
}: {
  open: boolean
  partnerId: string
  month: string
  // The month's lines still unbilled, as the page last read them.
  unbilled: PartnerChargeBilledLineDto[]
  // Whether those lines are being read again now, and whether the last reading failed.
  isReloading?: boolean
  reloadFailed?: boolean
  onOpenChange: (open: boolean) => void
  // Called once the bill is saved, before the dialog closes.
  onSaved?: () => void
  onCloseAutoFocus: (event: Event) => void
}) {
  const [createBill, { isLoading }] = useCreatePartnerBillMutation()
  const dispatch = useAppDispatch()
  // The ids the admin unticked; every other unbilled line counts as ticked, so a line that arrives
  // after a reload starts ticked too.
  const [unticked, setUnticked] = useState<Set<string>>(new Set())
  const [reference, setReference] = useState('')
  const [error, setError] = useState<BillError | null>(null)
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // useFormat gives money in the reader's language.
  const f = useFormat()
  // errorText: the server's refusal in the reader's language, else the fallback given.
  const { errorText } = useServerText()

  // A fresh start each time the dialog opens.
  useEffect(() => {
    if (open) {
      setUnticked(new Set())
      setReference('')
      setError(null)
    }
  }, [open])

  // Someone else took some of the lines. Until the new list is here the one on screen is old: nothing can be confirmed,
  // and the dialog does not call it up to date.
  const taken = error && error.kind !== 'server' ? error : null
  const listIsOld = taken !== null && (isReloading || reloadFailed)

  // It stands above the lines, which may be scrolled out of sight from the button that was pressed.
  const billedFirst = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (taken && !isReloading) billedFirst.current?.scrollIntoView({ block: 'nearest' })
  }, [taken, isReloading])

  const ticked = useMemo(() => unbilled.filter((line) => !unticked.has(line.id)), [unbilled, unticked])
  const trimmed = reference.trim()
  const referenceTooLong = trimmed.length > REFERENCE_MAX

  const toggle = (id: string, checked: boolean) =>
    setUnticked((current) => {
      const next = new Set(current)
      if (checked) next.delete(id)
      else next.add(id)
      return next
    })

  const confirm = async () => {
    setError(null)
    try {
      await createBill({
        partnerId,
        month,
        chargeIds: ticked.map((line) => line.id),
        ...(trimmed ? { reference: trimmed } : {}),
      }).unwrap()
      onSaved?.()
      onOpenChange(false)
    } catch (err) {
      const waived = waivedIds(err)
      const takenIds = waived ?? alreadyBilledIds(err)
      if (takenIds !== null) {
        // Nothing was written. Read the lines again; the billed or waived ones drop out of this list.
        dispatch(refreshPartnerCharges())
        // Time and order, since one order can carry more than one charge.
        const names = unbilled
          .filter((line) => takenIds.includes(line.id))
          .map((line) => `${adminOrderLabel(line)} (${athensDayTime(line.happenedAt)})`)
        setError({ kind: waived ? 'waived' : 'alreadyBilled', names })
        return
      }
      setError({ kind: 'server', error: err })
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isLoading && onOpenChange(next)}>
      <DialogContent className="max-h-[90svh] overflow-y-auto max-md:[&_input]:min-h-12 max-md:[&_label]:py-1 max-md:[&_[data-slot=foot]_button]:min-h-12" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t('charges.partnerMonth.markAsBilled')}</DialogTitle>
          <DialogDescription>{t('charges.markBilled.description')}</DialogDescription>
        </DialogHeader>

        {taken && !isReloading ? <TakenNotice boxRef={billedFirst} taken={taken} reloadFailed={reloadFailed} /> : null}

        {unbilled.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('charges.markBilled.noneLeft')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {unbilled.map((line) => {
              const id = `bill-line-${line.id}`
              return (
                <li key={line.id} className="flex items-start gap-3 py-2">
                  <Checkbox
                    id={id}
                    className="mt-0.5"
                    checked={!unticked.has(line.id)}
                    onCheckedChange={(checked) => toggle(line.id, checked === true)}
                  />
                  <label htmlFor={id} className="flex min-w-0 flex-1 justify-between gap-x-4 text-sm">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="tabular-nums">{athensDayTime(line.happenedAt)}</span>
                      {' · '}
                      <span className="font-medium">{adminOrderLabel(line)}</span>{' '}
                      <span className="block text-muted-foreground">{reasonText(t, line)}</span>
                    </span>
                    <span className="shrink-0 tabular-nums font-medium">{f.money(line.amount, line.currencyCode)}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        )}

        {unbilled.length > 0 ? <TickedTotal ticked={ticked} currencyCode={unbilled[0]?.currencyCode ?? 'EUR'} /> : null}

        <Field>
          <FieldLabel htmlFor="bill-reference">{t('charges.markBilled.reference')}</FieldLabel>
          <Input
            id="bill-reference"
            value={reference}
            maxLength={REFERENCE_MAX + 20}
            onChange={(event) => setReference(event.target.value)}
            aria-invalid={referenceTooLong}
          />
          <FieldDescription>
            {referenceTooLong
              ? t('charges.atMostCharacters', { max: REFERENCE_MAX })
              : t('charges.markBilled.referenceHint')}
          </FieldDescription>
        </Field>

        {error?.kind === 'server' ? (
          <Alert variant="destructive">
            <AlertDescription>{errorText(error.error, t('charges.markBilled.saveFailed'))}</AlertDescription>
          </Alert>
        ) : null}

        <DialogFooter data-slot="foot">
          <Button type="button" variant="outline" disabled={isLoading} onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={confirm} disabled={isLoading || listIsOld || ticked.length === 0 || referenceTooLong}>
            {isLoading || (taken && isReloading) ? <Spinner className="mr-2 h-4 w-4" /> : null}
            {t('charges.markBilled.confirm', { count: ticked.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Nothing was billed because someone else took some of the lines: which ones, or that the new list could not be read.
function TakenNotice({
  boxRef,
  taken,
  reloadFailed,
}: {
  boxRef: React.RefObject<HTMLDivElement>
  taken: TakenError
  reloadFailed: boolean
}) {
  const { t } = useTranslation()
  const sentence = () => {
    if (reloadFailed) return t('charges.markBilled.reloadFailed')
    const who = taken.kind === 'waived' ? 'someoneWaived' : 'someoneBilled'
    if (taken.names.length === 0) return t(`charges.markBilled.${who}Unknown`)
    return t(`charges.markBilled.${who}`, { names: taken.names.join(', ') })
  }
  return (
    <Alert ref={boxRef} variant={reloadFailed ? 'destructive' : 'warning'}>
      <AlertDescription>{sentence()}</AlertDescription>
    </Alert>
  )
}

// The sum of the ticked lines, read out whole when it changes. `currencyCode` words the zero when none is ticked.
function TickedTotal({ ticked, currencyCode }: { ticked: PartnerChargeBilledLineDto[]; currencyCode: string }) {
  const { t } = useTranslation()
  const f = useFormat()
  return (
    <p className="flex justify-between gap-4 border-t pt-3 text-sm font-semibold" aria-live="polite" aria-atomic="true">
      <span>{t('charges.markBilled.total')}</span>{' '}
      <span className="tabular-nums">
        {ticked.length > 0 ? formatAmounts(amountsOf(ticked), f.language) : f.money(0, currencyCode)}
      </span>
    </p>
  )
}
