import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { CheckCircle, Copy, Warning } from '@phosphor-icons/react'
import { Alert, AlertDescription, Breadcrumb, Button, Input, Label, Spinner } from '@/admin-web-components'
import { useCreateCourierMutation } from '@/api/couriersApi'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes, useAdminPageNavigator } from '@/hooks/useAdminPageNavigator'
import { useServerText } from '@/i18n/useServerText'
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  isValidEmail,
  isValidRiderPhone,
  passwordProblem,
  phoneWithoutSpaces,
} from './courierAccountRules'

// The form's boxes in the order they stand, each with its id on the page.
const BOXES = {
  firstName: 'courier-first-name',
  lastName: 'courier-last-name',
  phone: 'courier-phone',
  email: 'courier-email',
  password: 'courier-password',
  confirm: 'courier-password-confirm',
} as const
// `keyof typeof BOXES`: the names of that object's fields, 'firstName' | 'lastName' and so on.
type Box = keyof typeof BOXES
type Values = Record<Box, string>

const EMPTY: Values = { firstName: '', lastName: '', phone: '', email: '', password: '', confirm: '' }

// What is wrong with one box, in words, or null.
function problemOf(box: Box, values: Values, t: TFunction): string | null {
  // Spaces are a password like any other, but no name.
  const isPassword = box === 'password' || box === 'confirm'
  if ((isPassword ? values[box] : values[box].trim()) === '') return t('couriers.add.needed')
  switch (box) {
    case 'phone':
      return isValidRiderPhone(values.phone) ? null : t('couriers.add.phoneProblem')
    case 'email':
      return isValidEmail(values.email) ? null : t('couriers.add.emailProblem')
    case 'password':
      // Its own length only: that the two differ is said under the second one.
      return passwordProblem(values.password, '', t)
    case 'confirm':
      return values.password === values.confirm ? null : t('couriers.password.mismatch')
    default:
      return null
  }
}

// What the admin sees once, after the rider is created (spec 0013, AC-2).
type Created = { courierId: string; name: string; email: string; password: string }

// The co-op issues every rider's login (spec 0013, AC-1 to AC-3; the page is spec 0104, AC-13 to AC-18): an admin types
// the rider's details and a password, and sees the login once to pass on. There is no public sign up. Everything typed,
// the password too, lives only in this component, so leaving the page forgets it.
export function AddCourierPage() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [created, setCreated] = useState<Created | null>(null)
  return (
    <>
      <Breadcrumb
        steps={[{ label: t('couriers.list.title'), href: EAdminRoutes.COURIERS }, { label: t('couriers.add.title') }]}
      />
      <PageHeader title={t('couriers.add.title')} description={created ? undefined : t('couriers.add.description')} />
      <div className="max-w-2xl">
        {created ? <CreatedCourier created={created} /> : <CourierForm onCreated={setCreated} />}
      </div>
    </>
  )
}

function CourierForm({ onCreated }: { onCreated: (created: Created) => void }) {
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const [createCourier, { isLoading }] = useCreateCourierMutation()
  const [values, setValues] = useState(EMPTY)
  // The boxes whose problem shows: all of them when Create is pressed, less each one typed in since.
  const [checked, setChecked] = useState<Box[]>([])
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const failureBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (failure) failureBox.current?.focus()
  }, [failure])

  const submit = async (event: React.FormEvent) => {
    // Stop the browser's own form post (a full page reload); we send the request ourselves.
    event.preventDefault()
    if (isLoading) return
    setFailure(null)
    const boxes = Object.keys(BOXES) as Box[]
    setChecked(boxes)
    const wrong = boxes.find((box) => problemOf(box, values, t) !== null)
    if (wrong) {
      document.getElementById(BOXES[wrong])?.focus()
      return
    }
    const email = values.email.trim().toLowerCase()
    try {
      const courier = await createCourier({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        phoneNumber: phoneWithoutSpaces(values.phone),
        email,
        password: values.password,
      }).unwrap()
      // The password comes from the form, never from the response: the backend never sends it back.
      onCreated({
        courierId: courier.id,
        name: `${courier.firstName} ${courier.lastName}`.trim(),
        email,
        password: values.password,
      })
    } catch (err: unknown) {
      setFailure({ error: err })
    }
  }

  const type = (box: Box, value: string) => {
    setValues((current) => ({ ...current, [box]: value }))
    // Typing in the first password also takes away that the two differ, which stands under the second.
    const differs = box === 'password' && values.confirm !== ''
    setChecked((current) => current.filter((one) => one !== box && !(differs && one === 'confirm')))
  }

  // One box with its name and, once checked, its problem. A plain function, not a component, so a box keeps the
  // cursor while the form draws itself again.
  const field = (box: Box, label: string, input: React.ComponentProps<typeof Input> = {}, hint?: string) => {
    const id = BOXES[box]
    const problem = checked.includes(box) ? problemOf(box, values, t) : null
    return (
      <div className="space-y-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          value={values[box]}
          maxLength={255}
          autoComplete="off"
          readOnly={isLoading}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : hint ? `${id}-hint` : undefined}
          className="max-md:min-h-12"
          onChange={(event) => type(box, event.target.value)}
          {...input}
        />
        {problem ? (
          <p id={`${id}-problem`} className="text-sm text-destructive">
            {problem}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    // noValidate: our own words under each box, not the browser's bubble.
    <form onSubmit={submit} noValidate className="space-y-5">
      {failure ? (
        <Alert ref={failureBox} tabIndex={-1} variant="destructive" className="focus:outline-none">
          {/* The backend names which value is taken ("That phone is already used by another rider."). */}
          <AlertDescription>{errorText(failure.error, t('couriers.add.saveFailed'))}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {field('firstName', t('couriers.field.firstName'))}
        {field('lastName', t('couriers.field.lastName'))}
      </div>
      {field('phone', t('couriers.field.phoneNumber'), {
        type: 'tel',
        inputMode: 'tel',
        placeholder: '+30 690 000 0000',
      })}
      {field('email', t('couriers.add.emailLogin'), { type: 'email' })}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {field(
          'password',
          t('couriers.add.password'),
          { type: 'password', autoComplete: 'new-password', maxLength: undefined },
          t('couriers.password.placeholder', { min: PASSWORD_MIN, max: PASSWORD_MAX }),
        )}
        {field('confirm', t('couriers.add.passwordAgain'), {
          type: 'password',
          autoComplete: 'new-password',
          maxLength: undefined,
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-2 max-md:[&_:is(a,button)]:min-h-12">
        {/* aria-disabled, not disabled: the pressed button keeps the keyboard's place while the rider is created. */}
        <Button
          type="submit"
          aria-disabled={isLoading}
          className="aria-disabled:cursor-default aria-disabled:opacity-50"
        >
          {isLoading ? <Spinner className="mr-2" /> : null}
          {t('couriers.add.submit')}
        </Button>
        {isLoading ? null : (
          <Button asChild variant="outline">
            <Link href={EAdminRoutes.COURIERS}>{t('common.cancel')}</Link>
          </Button>
        )}
      </div>
    </form>
  )
}

// The login, shown this once (AC-17).
function CreatedCourier({ created }: { created: Created }) {
  const { t } = useTranslation()
  const { goToCourierDetails } = useAdminPageNavigator()
  // The form that had the keyboard's place is gone, so it moves to the line that says it worked.
  const done = useRef<HTMLDivElement>(null)
  useEffect(() => done.current?.focus(), [])
  return (
    <div className="space-y-5">
      <Alert ref={done} tabIndex={-1} role="status" variant="success" className="focus:outline-none">
        <CheckCircle aria-hidden="true" className="size-4" />
        <AlertDescription>{t('couriers.add.createdTitle', { name: created.name })}</AlertDescription>
      </Alert>
      <dl className="divide-y border-y">
        <CopyLine label={t('couriers.add.email')} value={created.email} />
        <CopyLine label={t('couriers.add.password')} value={created.password} />
      </dl>
      <Alert variant="warning" role="note">
        <Warning aria-hidden="true" className="size-4" />
        <AlertDescription>{t('couriers.add.keepPassword')}</AlertDescription>
      </Alert>
      <div className="flex flex-wrap items-center gap-2 max-md:[&_:is(a,button)]:min-h-12">
        <Button asChild>
          <Link href={EAdminRoutes.COURIERS}>{t('couriers.add.done')}</Link>
        </Button>
        <Button type="button" variant="outline" onClick={() => goToCourierDetails(created.courierId)}>
          {t('couriers.add.open', { name: created.name })}
        </Button>
      </div>
    </div>
  )
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation()
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copy = async () => {
    // Emptied first, so a second press is read out too.
    setState('idle')
    try {
      // The types say the clipboard always exists, but browsers leave it out on insecure pages: then this line throws,
      // and the catch below asks the admin to select the text.
      await navigator.clipboard.writeText(value)
      setState('copied')
    } catch {
      setState('failed')
    }
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="col-start-1 break-all font-mono text-base">{value}</dd>
      <dd className="col-start-2 row-span-2 row-start-1">
        <Button
          type="button"
          variant="outline"
          className="max-md:min-h-12"
          aria-label={t('couriers.add.copyLabel', { what: label })}
          onClick={() => void copy()}
        >
          <Copy aria-hidden="true" className="mr-2 size-4" />
          {t('couriers.add.copy')}
        </Button>
      </dd>
      {/* Always on the page, so a screen reader hears its words change. */}
      <dd role="status" className={`col-span-2 ${state === 'failed' ? 'text-destructive' : ''}`}>
        {state === 'copied' ? t('couriers.add.copied') : state === 'failed' ? t('couriers.add.copyFailed') : null}
      </dd>
    </div>
  )
}
