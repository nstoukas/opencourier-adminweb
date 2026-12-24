import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, Breadcrumb, Button, Spinner } from '@/admin-web-components'
import { useCreateDashboardLoginMutation } from '@/api/dashboardLoginApi'
import type { DashboardRole } from '@/backend-admin-sdk'
import { ChoiceRows } from '@/components/ChoiceRows'
import { FormBox } from '@/components/forms/FormBox'
import { NewLogin } from '@/components/forms/NewLogin'
import { EMPTY_PAIR, NewPasswordBoxes, wrongBox } from '@/components/forms/NewPasswordBoxes'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useServerText } from '@/i18n/useServerText'
import { isValidEmail } from '@/modules/couriers/courierAccountRules'

// The backend's limit for the name in records (ADMIN_DISPLAY_NAME_MAX).
const NAME_MAX = 60
const ROLES: DashboardRole[] = ['DISPATCHER', 'ADMIN']

// What the admin sees once, after the login is made.
type Created = { name: string; email: string; password: string }

// Spec 0108 (AC-13): an admin makes a login for a dispatcher or another admin, and sees it once to pass on. What was typed,
// the password too, lives only in this component, so leaving the page forgets it.
export function AddLoginPage() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [created, setCreated] = useState<Created | null>(null)
  return (
    <>
      <Breadcrumb steps={[{ label: t('logins.title'), href: EAdminRoutes.LOGINS }, { label: t('logins.add.title') }]} />
      <PageHeader title={t('logins.add.title')} />
      <div className="max-w-2xl">
        {created ? (
          <NewLogin
            done={t('logins.add.created', { name: created.name })}
            email={created.email}
            password={created.password}
          >
            <Button asChild>
              <Link href={EAdminRoutes.LOGINS}>{t('couriers.add.done')}</Link>
            </Button>
          </NewLogin>
        ) : (
          <LoginForm onCreated={setCreated} />
        )}
      </div>
    </>
  )
}

function LoginForm({ onCreated }: { onCreated: (created: Created) => void }) {
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const [createLogin, { isLoading }] = useCreateDashboardLoginMutation()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<DashboardRole | ''>('')
  const [pair, setPair] = useState(EMPTY_PAIR)
  const [checked, setChecked] = useState(false)
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const failureBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (failure) failureBox.current?.focus()
  }, [failure])

  const needed = t('couriers.add.needed')
  const nameProblem = name.trim() === '' ? needed : null
  const emailProblem = email.trim() === '' ? needed : isValidEmail(email) ? null : t('couriers.add.emailProblem')

  // The id of the first box with something wrong, from the top.
  const firstWrong = (): string | null => {
    if (nameProblem) return 'login-name'
    if (emailProblem) return 'login-email'
    if (role === '') return `login-role-${ROLES[0]}`
    const box = wrongBox(pair)
    return box ? `login-${box}` : null
  }

  const submit = async (event: React.FormEvent) => {
    // Stop the browser's own form post (a full page reload); we send the request ourselves.
    event.preventDefault()
    if (isLoading) return
    setFailure(null)
    setChecked(true)
    const wrong = firstWrong()
    if (wrong !== null || role === '') {
      if (wrong) document.getElementById(wrong)?.focus()
      return
    }
    const input = { displayName: name.trim(), email: email.trim().toLowerCase(), password: pair.password }
    try {
      await createLogin({ ...input, role }).unwrap()
      // The password comes from the form, never from the answer: the backend never sends it back.
      onCreated({ name: input.displayName, email: input.email, password: input.password })
    } catch (error: unknown) {
      setFailure({ error })
    }
  }

  return (
    // noValidate: our own words under each box, not the browser's bubble.
    <form onSubmit={submit} noValidate className="space-y-5">
      {failure ? (
        <Alert ref={failureBox} tabIndex={-1} variant="destructive" className="focus:outline-none">
          <AlertDescription>{errorText(failure.error, t('logins.add.failed'))}</AlertDescription>
        </Alert>
      ) : null}
      <FormBox
        id="login-name"
        label={t('logins.name')}
        hint={t('logins.add.nameHint')}
        value={name}
        maxLength={NAME_MAX}
        autoComplete="off"
        readOnly={isLoading}
        problem={checked ? nameProblem : null}
        onChange={setName}
      />
      <FormBox
        id="login-email"
        label={t('logins.email')}
        hint={t('logins.add.emailHint')}
        value={email}
        type="email"
        maxLength={255}
        autoComplete="off"
        readOnly={isLoading}
        problem={checked ? emailProblem : null}
        onChange={setEmail}
      />
      <ChoiceRows
        id="login-role"
        label={t('logins.role')}
        options={ROLES.map((value) => ({ value, label: t(`logins.add.roles.${value}`) }))}
        value={role}
        disabled={isLoading}
        problem={checked && role === '' ? needed : null}
        onChange={setRole}
      />
      <NewPasswordBoxes id="login" pair={pair} onChange={setPair} checked={checked} readOnly={isLoading} />
      <div className="flex flex-wrap items-center gap-2 pt-2 max-md:[&_:is(a,button)]:min-h-12">
        {/* aria-disabled, not disabled: the pressed button keeps the keyboard's place while the login is made. */}
        <Button
          type="submit"
          aria-disabled={isLoading}
          className="aria-disabled:cursor-default aria-disabled:opacity-50"
        >
          {isLoading ? <Spinner className="mr-2" /> : null}
          {t('logins.add.submit')}
        </Button>
        {isLoading ? null : (
          <Button asChild variant="outline">
            <Link href={EAdminRoutes.LOGINS}>{t('common.cancel')}</Link>
          </Button>
        )}
      </div>
    </form>
  )
}
