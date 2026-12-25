import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Spinner,
  useToast,
} from '@/admin-web-components'
import type { CancellationCorrectionChoiceDto, CancellationCorrectionDto, CancelledByWho } from '@/backend-admin-sdk'
import { useCorrectCancellationMutation, useGetCancellationCorrectionQuery } from '@/api/partnerChargeApi'
import { ChoiceRows } from '@/components/ChoiceRows'
import { ReasonField, reasonProblem } from '@/components/forms/ReasonField'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { ChargeBillLink } from '@/modules/charges/ChargeBillLink'
import { cancelledByText } from '../utils/cancellationDisplay'

// Spec 0110 (AC-1, AC-4, AC-5): the button an admin corrects who cancelled with, on the cancellation card. An order
// cancelled by a rider's removal can't be corrected: one line says why instead.
export function CorrectCancellationDialog({ deliveryId }: { deliveryId: string }) {
  const { t } = useTranslation()
  const { sentenceText } = useServerText()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const { currentData, isLoading } = useGetCancellationCorrectionQuery({ deliveryId })

  // Until the first answer there is nothing to show; a failed one still shows the button, and the dialog says it.
  // An open dialog always stays: isLoading is true again while a failed first read is retried.
  if (isLoading && !open) return null
  if (currentData?.blocked && !open) {
    return <p className="text-muted-foreground">{sentenceText('error', currentData.blocked, null, '')}</p>
  }
  return (
    <>
      <Button ref={buttonRef} type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t('deliveries.correctionDialog.button')}
      </Button>
      {open ? (
        <OpenDialog
          deliveryId={deliveryId}
          onClose={() => setOpen(false)}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            buttonRef.current?.focus()
          }}
        />
      ) : null}
    </>
  )
}

// Drawn only while it is open, so each opening starts empty and asks the server anew what each choice would do.
function OpenDialog({
  deliveryId,
  onClose,
  onCloseAutoFocus,
}: {
  deliveryId: string
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}) {
  const { t } = useTranslation()
  const { errorText, sentenceText } = useServerText()
  const { toast } = useToast()
  const query = useGetCancellationCorrectionQuery({ deliveryId }, { refetchOnMountOrArgChange: true })
  const [correct, { isLoading: isSaving }] = useCorrectCancellationMutation()
  const [who, setWho] = useState<CancelledByWho | ''>('')
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)

  const preview = query.currentData
  // What was chosen, as the server describes it now. A choice it now refuses, or no longer offers, is no choice.
  const choice = preview?.choices.find((option) => option.cancelledBy === who && !option.refusal)
  // While the choices are read again, what the page shows may be old: nothing can be sent.
  const isBusy = isSaving || query.isFetching

  // Moves focus to the first choice that can be made, and says whether there was one.
  const focusFirstChoice = () => {
    const first = preview?.choices.find((option) => !option.refusal)
    const row = first ? document.getElementById(`correct-who-${first.cancelledBy}`) : null
    row?.focus()
    return row !== null
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isBusy || !preview) return
    setFailure(null)
    setChecked(true)
    if (!choice) {
      focusFirstChoice()
      return
    }
    if (reasonProblem(reason)) {
      document.getElementById('correct-reason')?.focus()
      return
    }
    try {
      // The effect goes back as it was shown. If something else would happen now, the server writes nothing (AC-5).
      await correct({
        deliveryId,
        from: preview.cancelledBy,
        to: choice.cancelledBy,
        chargeEffect: choice.chargeEffect,
        reason: reason.trim(),
      }).unwrap()
      toast({ title: t('deliveries.correctionDialog.done') })
      onClose()
    } catch (error: unknown) {
      // The choices are read again by themselves after a refusal (partnerChargeApi.ts). What was typed stays.
      setFailure({ error })
      // The choice made may be gone from the new list: nothing is marked as missing until the next Correct.
      setChecked(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent
        className="max-h-[90svh] overflow-y-auto max-md:[&_button:not([role])]:min-h-12 sm:max-w-md"
        // Radix would start on the reason, past the question that comes before it.
        onOpenAutoFocus={(event) => {
          if (focusFirstChoice()) event.preventDefault()
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{t('deliveries.correctionDialog.title')}</DialogTitle>
            <DialogDescription>
              {preview
                ? `${t('deliveries.correctionDialog.today', {
                    who: preview.cancelledBy
                      ? cancelledByText(preview.cancelledBy, t)
                      : t('deliveries.correctionDialog.notRecorded'),
                  })} `
                : null}
              {t('deliveries.correctionDialog.riderPay')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {preview?.blocked ? (
              <p className="text-sm">{sentenceText('error', preview.blocked, null, '')}</p>
            ) : preview ? (
              <>
                <Choices
                  preview={preview}
                  value={choice ? choice.cancelledBy : ''}
                  onChange={setWho}
                  problem={checked && !choice ? t('deliveries.correctionDialog.chooseProblem') : null}
                  // Not while they are only read again: a disabled choice can't take the first focus.
                  disabled={isSaving}
                />
                <ReasonField
                  id="correct-reason"
                  value={reason}
                  onChange={setReason}
                  checked={checked}
                  readOnly={isSaving}
                />
              </>
            ) : query.error !== undefined ? (
              <Alert variant="destructive">
                <AlertDescription>
                  {errorText(query.error, t('deliveries.correctionDialog.loadFailed'))}{' '}
                  {/* aria-disabled, not disabled: the pressed button keeps the keyboard's place while it reads again. */}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-disabled={query.isFetching}
                    className="aria-disabled:cursor-default aria-disabled:opacity-50"
                    onClick={() => !query.isFetching && query.refetch()}
                  >
                    {t('common.retry')}
                  </Button>
                </AlertDescription>
              </Alert>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <Spinner className="h-4 w-4" />
                {t('deliveries.correctionDialog.loading')}
              </p>
            )}
            {failure ? (
              <Alert variant="destructive">
                <AlertDescription>{errorText(failure.error, t('deliveries.correctionDialog.failed'))}</AlertDescription>
              </Alert>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSaving} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            {preview && !preview.blocked ? (
              <Button type="submit" disabled={isBusy}>
                {isSaving ? <Spinner className="mr-2 h-4 w-4" /> : null}
                {t('deliveries.correctionDialog.confirm')}
              </Button>
            ) : null}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// The other answers to who cancelled, each with what it does to the restaurant's charge, or why it is refused.
function Choices({
  preview,
  value,
  onChange,
  problem,
  disabled,
}: {
  preview: CancellationCorrectionDto
  value: CancelledByWho | ''
  onChange: (who: CancelledByWho) => void
  problem: string | null
  disabled: boolean
}) {
  const { t } = useTranslation()
  const f = useFormat()
  const { sentenceText } = useServerText()
  const noteOf = (option: CancellationCorrectionChoiceDto) =>
    option.refusal
      ? sentenceText('error', option.refusal, null, '')
      : t(`deliveries.correctionDialog.effect.${option.chargeEffect}`, {
          amount: option.currencyCode ? f.money(option.amount, option.currencyCode) : '',
        })
  const onBill = preview.choices.some((option) => option.refusal === 'CHARGE_ON_BILL')
  return (
    <>
      <ChoiceRows
        id="correct-who"
        label={t('deliveries.correctionDialog.choose')}
        options={preview.choices.map((option) => ({
          value: option.cancelledBy,
          label: cancelledByText(option.cancelledBy, t),
          note: noteOf(option),
          disabled: !!option.refusal,
        }))}
        value={value}
        onChange={onChange}
        problem={problem}
        disabled={disabled}
      />
      {onBill && preview.bill ? (
        <p className="text-sm">
          <ChargeBillLink bill={preview.bill} partnerId={preview.bill.partnerId} />
        </p>
      ) : null}
    </>
  )
}
