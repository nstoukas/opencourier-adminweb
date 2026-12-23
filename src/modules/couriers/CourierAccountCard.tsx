import { CardActions, DetailCard } from '@/components/details/DetailCard'
import { PhoneLink } from '@/components/details/PhoneLink'
import { Timeline } from '@/components/details/Timeline'
import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  Button,
  DetailList,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Spinner,
  useToast,
} from '@/admin-web-components'
import type { CourierAccountChangeAdminDto, CourierAdminDto, CourierUpdateAdminInput } from '@/backend-admin-sdk'
import {
  useDeactivateCourierMutation,
  useEditCourierDetailsMutation,
  useGetCourierAccountChangesQuery,
  useGetCourierAccountQuery,
  useReactivateCourierMutation,
} from '@/api/courierAccountApi'
import { errorCode, isBadInput } from '@/api/utils/errorCode'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { compactEmergencyPhone, isValidEmail, isValidRiderPhone, phoneWithoutSpaces } from './courierAccountRules'
import { isErasedRider, isRiderLoginErased } from './courierDisplay'
import { adminLabel } from '@/utils/adminLabel'

// Spec 0051 (row 108, AC-6): a rider's account. The login email and the emergency contact, Deactivate or
// Reactivate, an edit of every detail, and the record of every account action, newest first. A person
// decides each of these; the record is what the rider sees too (as "the co-op").

export const REASON_MAX = 300

// The details the history names in words (couriers.field.* in the language files); any other field
// shows as the server named it.
const NAMED_FIELDS = new Set([
  'firstName',
  'lastName',
  'phoneNumber',
  'email',
  'emergencyContactName',
  'emergencyContactPhone',
  'deliverySetting',
])

// "Phone: old → new", or only which detail changed once its values are erased.
function fieldEditedText({ field, oldValue, newValue }: CourierAccountChangeAdminDto, t: TFunction): string {
  const name = field
    ? NAMED_FIELDS.has(field)
      ? t(`couriers.field.${field}`)
      : field
    : t('couriers.account.change.aDetail')
  // Spec 0078 (AC-11): an edit always had a value before or after it, so when both are gone they were erased.
  if (oldValue === null && newValue === null) return t('couriers.account.change.fieldEditedErased', { field: name })
  const empty = t('couriers.account.change.empty')
  return t('couriers.account.change.fieldEdited', { field: name, before: oldValue ?? empty, after: newValue ?? empty })
}

// One history line in words, in the reader's language (`t` comes from the component's useTranslation).
// The reason and the values are the rider's or admin's own words, shown as written.
export function accountChangeText(change: CourierAccountChangeAdminDto, t: TFunction): string {
  switch (change.kind) {
    case 'DEACTIVATED':
      return change.reason
        ? t('couriers.account.change.deactivatedReason', { reason: change.reason })
        : t('couriers.account.change.deactivated')
    case 'REACTIVATED':
      return change.reason
        ? t('couriers.account.change.reactivatedReason', { reason: change.reason })
        : t('couriers.account.change.reactivated')
    case 'PASSWORD_CHANGED':
      return t('couriers.account.change.passwordChanged')
    // Spec 0050 (cross check 14): an admin downloaded the rider's statement ("2026-10 PDF").
    case 'STATEMENT_DOWNLOADED':
      return change.newValue
        ? t('couriers.account.change.statementDownloaded', { what: change.newValue })
        : t('couriers.account.change.statementDownloadedErased')
    case 'FIELD_EDITED':
      return fieldEditedText(change, t)
    default:
      return change.kind
  }
}

function actorText(change: CourierAccountChangeAdminDto, t: TFunction): string {
  if (change.actorIsRider) return t('couriers.account.byRider')
  // Row 268: "Name (login email)" when the admin set a name, else the login email alone.
  const who = adminLabel(change.actorName, change.actorEmail)
  return who ? t('couriers.account.byWho', { who }) : t('couriers.account.byAdmin')
}

// `passwordButton`: the page's Change password button, beside this card's own (spec 0100).
type Props = { courier: CourierAdminDto; name: string; passwordButton?: React.ReactNode }

export function CourierAccountCard({ courier, name, passwordButton }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat formats dates in it.
  const { t } = useTranslation()
  const f = useFormat()
  const accountQuery = useGetCourierAccountQuery({ id: courier.id })
  const [dialog, setDialog] = useState<'deactivate' | 'reactivate' | 'edit' | null>(null)
  const actionRef = useRef<HTMLButtonElement>(null)
  const editRef = useRef<HTMLButtonElement>(null)
  const account = accountQuery.data
  const deactivated = Boolean(courier.deactivatedAt ?? account?.deactivatedAt)
  const erased = isErasedRider(courier)
  const loginErased = isRiderLoginErased(courier, account)
  const emergencyContact = [account?.emergencyContactName, account?.emergencyContactPhone].filter(Boolean).join(', ')

  // From the rider's own record, so it stays when the account below cannot be read.
  const phoneRow = erased
    ? []
    : [
        {
          label: t('couriers.field.phoneNumber'),
          value: courier.phoneNumber ? <PhoneLink phone={courier.phoneNumber} /> : t('couriers.details.noPhone'),
        },
      ]

  return (
    <DetailCard title={t('couriers.account.title')}>
      {accountQuery.isError ? (
        <>
          <DetailList items={phoneRow} />
          <p className="text-destructive">{t('couriers.account.loadFailed')}</p>
        </>
      ) : (
        <DetailList
          items={[
            {
              label: t('couriers.account.title'),
              value: deactivated
                ? account?.deactivatedAt
                  ? t('couriers.account.deactivatedOn', { date: f.dateTime(account.deactivatedAt) })
                  : t('couriers.account.deactivated')
                : t('couriers.account.active'),
            },
            ...phoneRow,
            ...(erased ? [] : [{ label: t('couriers.field.email'), value: account?.email ?? t('common.dash') }]),
            // Spec 0078 (AC-11): the contact is erased when a rider leaves, so "None given" would not be true of them.
            ...(emergencyContact || !deactivated
              ? [
                  {
                    label: t('couriers.account.emergencyContact'),
                    value: emergencyContact || t('couriers.account.noneGiven'),
                  },
                ]
              : []),
          ]}
        />
      )}
      <ErasedNote erased={erased} loginErased={loginErased} />
      {/* Once the name was erased there is nobody to bring back, and an edit would write a name where one was erased. */}
      {erased ? null : (
        <CardActions>
          <Button ref={editRef} type="button" variant="outline" disabled={!account} onClick={() => setDialog('edit')}>
            {t('couriers.account.editDetails')}
          </Button>
          {passwordButton}
          <Button
            ref={actionRef}
            type="button"
            variant="outline"
            onClick={() => setDialog(deactivated ? 'reactivate' : 'deactivate')}
          >
            {deactivated ? t('couriers.account.reactivate') : t('couriers.account.deactivate')}
          </Button>
        </CardActions>
      )}

      <DeactivationDialog
        mode={dialog === 'deactivate' || dialog === 'reactivate' ? dialog : null}
        onClose={() => setDialog(null)}
        courierId={courier.id}
        name={name}
        loginErased={loginErased}
        returnFocusTo={actionRef}
      />
      {dialog === 'edit' && account ? (
        <EditDetailsDialog
          courier={courier}
          email={account.email ?? ''}
          emergencyContactName={account.emergencyContactName ?? ''}
          emergencyContactPhone={account.emergencyContactPhone ?? ''}
          loginErased={loginErased}
          onClose={() => setDialog(null)}
          returnFocusTo={editRef}
        />
      ) : null}
    </DetailCard>
  )
}

// Spec 0051 (AC-6): who changed what on this rider's account, newest first as the server sends it.
export function CourierAccountHistoryCard({ courierId }: { courierId: string }) {
  const { t } = useTranslation()
  const query = useGetCourierAccountChangesQuery({ id: courierId })
  const changes = query.currentData
  return (
    <DetailCard title={t('couriers.account.history')}>
      {changes === undefined ? (
        query.isError ? (
          <p className="text-destructive">{t('couriers.account.historyFailed')}</p>
        ) : (
          <p className="text-muted-foreground">{t('common.loading')}</p>
        )
      ) : changes.length === 0 ? (
        <p className="text-muted-foreground">{t('couriers.account.noChanges')}</p>
      ) : (
        <Timeline
          spread="days"
          items={changes.map((change) => ({
            id: change.id,
            at: change.createdAt,
            title: accountChangeText(change, t),
            by: actorText(change, t),
          }))}
        />
      )}
    </DetailCard>
  )
}

// What was erased of a rider who left: everything (spec 0078, AC-11), or only their login (row 300). Nothing otherwise.
function ErasedNote({ erased, loginErased }: { erased: boolean; loginErased: boolean }) {
  const { t } = useTranslation()
  if (erased) return <p>{t('couriers.account.erased')}</p>
  return loginErased ? <p>{t('couriers.account.loginErased')}</p> : null
}

// Whether a refused Reactivate is about the address typed: another login has it, or the server's own check of an address,
// stricter than ours, refused it.
function isAboutTheEmail(error: unknown): boolean {
  return errorCode(error) === 'COURIER_EMAIL_TAKEN' || isBadInput(error)
}

// AC-1, AC-3: the confirm names the effects. A deactivation needs a reason (cross check 1).
function DeactivationDialog({
  mode,
  onClose,
  courierId,
  name,
  loginErased,
  returnFocusTo,
}: {
  mode: 'deactivate' | 'reactivate' | null
  onClose: () => void
  courierId: string
  name: string
  // Spec 0078 (AC-18), row 297: their login was erased at their request, so they come back only with a new email.
  loginErased: boolean
  returnFocusTo: React.RefObject<HTMLElement>
}) {
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const { toast } = useToast()
  const [deactivate, deactivateState] = useDeactivateCourierMutation()
  const [reactivate, reactivateState] = useReactivateCourierMutation()
  const [reason, setReason] = useState('')
  const [email, setEmail] = useState('')
  // Why the address in the box can't be used, or null. `error` is what the server threw, kept as it came like `failure`
  // below; undefined when it is only not an address.
  const [emailProblem, setEmailProblem] = useState<{ error?: unknown } | null>(null)
  // The server asked for an email though the account here had one, or had not loaded: then the box shows too.
  const [serverAsked, setServerAsked] = useState(false)
  const needsEmail = mode === 'reactivate' && (loginErased || serverAsked)
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  useEffect(() => {
    if (mode) {
      setReason('')
      setEmail('')
      setEmailProblem(null)
      setServerAsked(false)
      setFailure(null)
    }
  }, [mode])
  const busy = deactivateState.isLoading || reactivateState.isLoading
  const trimmed = reason.trim()
  const canSubmit = mode === 'reactivate' || (trimmed.length > 0 && trimmed.length <= REASON_MAX)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!mode || !canSubmit || busy) return
    setFailure(null)
    const notAnAddress = needsEmail && !isValidEmail(email)
    setEmailProblem(notAnAddress ? {} : null)
    if (notAnAddress) return
    try {
      if (mode === 'deactivate') {
        await deactivate({ id: courierId, reason: trimmed }).unwrap()
        toast({ title: t('couriers.account.toastDeactivated', { name }) })
      } else {
        await reactivate({
          id: courierId,
          reason: trimmed || undefined,
          email: needsEmail ? email.trim() : undefined,
        }).unwrap()
        toast({ title: t('couriers.account.toastReactivated', { name }) })
      }
      onClose()
    } catch (err: unknown) {
      if (errorCode(err) === 'ACCOUNT_NEEDS_EMAIL') setServerAsked(true)
      // Said at the box, not above the form.
      else if (needsEmail && isAboutTheEmail(err)) {
        setEmailProblem({ error: err })
        return
      }
      setFailure({ error: err })
    }
  }

  return (
    <Dialog open={mode !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusTo.current?.focus()
        }}
      >
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>
              {mode === 'reactivate'
                ? t('couriers.account.reactivateTitle', { name })
                : t('couriers.account.deactivateTitle', { name })}
            </DialogTitle>
            <DialogDescription>
              {mode === 'reactivate'
                ? t(
                    needsEmail
                      ? 'couriers.account.reactivateNewLoginDescription'
                      : 'couriers.account.reactivateDescription',
                  )
                : t('couriers.account.deactivateDescription')}
            </DialogDescription>
          </DialogHeader>
          {failure ? (
            <p role="alert" className="mt-3 text-sm font-medium text-destructive">
              {errorText(failure.error, t('couriers.account.saveFailed'))}
            </p>
          ) : null}
          {needsEmail ? (
            <div className="space-y-1 pt-4">
              <Label htmlFor="account-new-email">{t('couriers.account.newEmail')}</Label>
              <Input
                id="account-new-email"
                type="email"
                autoComplete="off"
                maxLength={255}
                value={email}
                aria-invalid={emailProblem !== null}
                aria-describedby="account-new-email-help"
                onChange={(e) => setEmail(e.target.value)}
              />
              {emailProblem ? (
                <p id="account-new-email-help" role="alert" className="text-xs text-destructive">
                  {errorText(emailProblem.error, t('partners.availability.newEmailProblem'))}
                </p>
              ) : (
                <p id="account-new-email-help" className="text-xs text-muted-foreground">
                  {t('couriers.account.newEmailHelp')}
                </p>
              )}
            </div>
          ) : null}
          <div className="space-y-1 py-4">
            <Label htmlFor="account-reason">
              {mode === 'reactivate' ? t('couriers.account.reasonOptional') : t('couriers.account.reason')}
            </Label>
            <Input
              id="account-reason"
              value={reason}
              maxLength={REASON_MAX}
              aria-describedby="account-reason-help"
              onChange={(e) => setReason(e.target.value)}
            />
            <p id="account-reason-help" className="text-xs text-muted-foreground">
              {t('couriers.account.reasonHelp', { max: REASON_MAX })}
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant={mode === 'reactivate' ? 'default' : 'destructive'}
              disabled={!canSubmit || busy}
            >
              {busy ? <Spinner className="mr-2" /> : null}
              {mode === 'reactivate' ? t('couriers.account.reactivate') : t('couriers.account.deactivate')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// AC-4: every detail an admin may edit. A changed login email signs the rider out; the dialog says so.
function EditDetailsDialog({
  courier,
  email,
  emergencyContactName,
  emergencyContactPhone,
  loginErased,
  onClose,
  returnFocusTo,
}: {
  courier: CourierAdminDto
  email: string
  emergencyContactName: string
  emergencyContactPhone: string
  // Row 301: their login was erased at their request, so a new email comes only from Reactivate and has no box here.
  loginErased: boolean
  onClose: () => void
  returnFocusTo: React.RefObject<HTMLElement>
}) {
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const { toast } = useToast()
  const [save, { isLoading }] = useEditCourierDetailsMutation()
  // What the dialog opened with, kept apart from the boxes (useState's first value is read once, on the first render).
  const [opened] = useState({
    firstName: courier.firstName,
    lastName: courier.lastName,
    phoneNumber: courier.phoneNumber ?? '',
    email,
    emergencyContactName,
    emergencyContactPhone,
  })
  const [form, setForm] = useState(opened)
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: e.target.value }))
  // Row 264 review: only a box the admin changed is checked, compacted and sent. A saved value nobody touched
  // (an emergency phone kept from before the stricter rule, a phone saved with spaces) is never refused, never
  // rewritten and never recorded in the rider's history as an admin's edit, and it never locks Save.
  // Row 301: with the login erased the email box is not there, even if it went while the dialog was open, so whatever
  // was typed in it is neither sent nor allowed to lock Save.
  const changed = (key: keyof typeof form) => form[key] !== opened[key] && !(key === 'email' && loginErased)
  // For the sign out note: the admin changed the box, and to another address than the one saved now (capitals aside).
  const emailChanged = changed('email') && form.email.trim().toLowerCase() !== email.trim().toLowerCase()
  const emergencyPhone = compactEmergencyPhone(form.emergencyContactPhone)
  // The same checks as Add rider, so an edit cannot save what an add would refuse. The phone may be emptied (the
  // backend clears it); the emergency phone follows the rule the rider's own screen has (row 227).
  const problems: Partial<Record<keyof typeof form, string>> = {
    phoneNumber:
      changed('phoneNumber') && form.phoneNumber.trim() !== '' && !isValidRiderPhone(form.phoneNumber)
        ? t('couriers.add.phoneProblem')
        : undefined,
    email:
      changed('email') && form.email.trim() !== '' && !isValidEmail(form.email)
        ? t('couriers.add.emailProblem')
        : undefined,
    emergencyContactPhone:
      changed('emergencyContactPhone') && emergencyPhone === null
        ? t('couriers.account.emergencyPhoneProblem')
        : undefined,
  }
  // A name or email the admin emptied cannot be saved; one left as it opened never blocks Save.
  const emptied = (['firstName', 'lastName', 'email'] as const).some((key) => changed(key) && form[key].trim() === '')
  const canSubmit = !emptied && !Object.values(problems).some(Boolean)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSubmit || isLoading) return
    setFailure(null)
    // Both names are required by the backend, so they always go (an untouched one exactly as it was saved).
    // Every other field goes only when changed: one left out is kept by the backend as it is.
    const input: CourierUpdateAdminInput = { firstName: form.firstName, lastName: form.lastName }
    // Saved without spaces (and the emergency phone without dashes or brackets), so it dials as kept.
    if (changed('phoneNumber')) input.phoneNumber = phoneWithoutSpaces(form.phoneNumber)
    if (changed('email')) input.email = form.email
    if (changed('emergencyContactName')) input.emergencyContactName = form.emergencyContactName
    // '' clears the contact's phone; canSubmit already refused a number that is not one (null).
    if (changed('emergencyContactPhone') && emergencyPhone !== null) input.emergencyContactPhone = emergencyPhone
    try {
      await save({ id: courier.id, input }).unwrap()
      toast({ title: t('couriers.account.editSaved') })
      onClose()
    } catch (err: unknown) {
      setFailure({ error: err })
    }
  }

  const field = (key: keyof typeof form, label: string, type = 'text') => {
    const problem = problems[key]
    return (
      <div className="space-y-1">
        <Label htmlFor={`edit-${key}`}>{label}</Label>
        <Input
          id={`edit-${key}`}
          type={type}
          value={form[key]}
          onChange={set(key)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `edit-${key}-problem` : undefined}
        />
        {problem ? (
          <p id={`edit-${key}-problem`} className="text-xs text-destructive">
            {problem}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusTo.current?.focus()
        }}
      >
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{t('couriers.account.editDetails')}</DialogTitle>
            <DialogDescription>{t('couriers.account.editDescription')}</DialogDescription>
          </DialogHeader>
          {failure ? (
            <p role="alert" className="mt-3 text-sm font-medium text-destructive">
              {errorText(failure.error, t('couriers.account.editFailed'))}
            </p>
          ) : null}
          <div className="space-y-3 py-4">
            {field('firstName', t('couriers.field.firstName'))}
            {field('lastName', t('couriers.field.lastName'))}
            {field('phoneNumber', t('couriers.field.phoneNumber'), 'tel')}
            {loginErased ? (
              <p role="note" className="rounded-md border border-border bg-muted p-3 text-xs">
                {t('couriers.account.loginErased')}
              </p>
            ) : (
              field('email', t('couriers.field.email'), 'email')
            )}
            {emailChanged ? (
              <p role="note" className="rounded-md border border-border bg-muted p-3 text-xs">
                {t('couriers.account.emailNote')}
              </p>
            ) : null}
            {field('emergencyContactName', t('couriers.field.emergencyContactName'))}
            {field('emergencyContactPhone', t('couriers.field.emergencyContactPhone'), 'tel')}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={!canSubmit || isLoading}>
              {isLoading ? <Spinner className="mr-2" /> : null}
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
