import { useLoginMutation, useSetLanguageMutation } from '@/api/authApi'
import { LanguageSwitch } from '@/i18n/LanguageSwitch'
import { applyLanguage, forgetChosenBeforeSignIn, languageSettled, wasChosenBeforeSignIn } from '@/i18n/languageChoice'
import { toLanguage } from '@/i18n/language'
import { errorCode } from '@/api/utils/errorCode'
import { useAdminPageNavigator } from '@/hooks/useAdminPageNavigator'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  Input,
  Label,
  Spinner,
  toast,
} from '../../../admin-web-components'
import { useAppDispatch } from '../../../ui-shared-utils'
import { XCircle } from '@phosphor-icons/react'
import Head from 'next/head'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Turns a failed sign in into plain words. Never an HTTP code and never the server's own text,
 * which is written for developers. The same words as the restaurant portal's sign in (row 92).
 * Returns a translation key (spec 0054, decision 47.10): the component translates it when drawing,
 * so a language switch reaches a message already on screen.
 */
export function signInErrorMessage(error: unknown): string {
  // `unknown` means "could be anything": JavaScript can throw any value, so we check that it is
  // an object before reading from it. The admin SDK puts the HTTP status in `statusCode`
  // (ApiError); a reply it could not read keeps it in `response.status`.
  const failure =
    typeof error === 'object' && error !== null
      ? (error as { statusCode?: unknown; response?: { status?: unknown } })
      : undefined
  const status = failure?.statusCode ?? failure?.response?.status
  // Spec 0108 (AC-14): the password was right, but an admin closed this login.
  if (errorCode(error) === 'LOGIN_CLOSED') {
    return 'server.error.LOGIN_CLOSED'
  }
  if (status === 400 || status === 401 || status === 403 || status === 404) {
    return 'auth.wrongLogin'
  }
  if (status === 429) {
    return 'auth.tooMany'
  }
  // A 5xx, or no status at all (the network failed before the server answered).
  return 'auth.noAnswer'
}

// Grey while the box is locked; 48 px high on a phone.
const BOX = 'read-only:opacity-50 max-md:min-h-12'

/**
 * The admin sign in (spec 0104, AC-19, AC-20): a card on the muted ground with the OpenCourier mark, "Co-op Admin",
 * Email and Password, and a full width Sign In button. The red Alert appears only after a failed attempt.
 */
export function SignInScreen() {
  const [login, { isLoading }] = useLoginMutation()
  const dispatch = useAppDispatch()
  const { goHome } = useAdminPageNavigator()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // A translation key (or '' for none), translated when drawn.
  const [error, setError] = useState('')
  const { t, i18n } = useTranslation()
  const [saveLanguage] = useSetLanguageMutation()

  // `FormEvent` is the type of the event a <form> passes to onSubmit.
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    // Stop the browser's own form post (a full page reload); we send the request ourselves.
    event.preventDefault()
    if (isLoading) return
    if (!email.trim() || !password) {
      setError('auth.enterBoth')
      return
    }

    setError('')
    try {
      // `unwrap()` turns a failed request into a thrown error, so the catch below sees it.
      const userInfo = await login({ email: email.trim(), password }).unwrap()
      if (!userInfo.session?.accessToken) {
        setError(signInErrorMessage(undefined))
        return
      }
      // The old form also stored a `chatToken` here, a field the login reply does not have
      // (it was always undefined, and a type error). Messages are row 90's to design.
      dispatch(setAccessToken(userInfo.session.accessToken))
      // The language (spec 0054, cross check 2): the one stored on the account wins at sign in, unless the
      // admin picked one on this card just now, which is then saved to the account (decision 47.32).
      // A press on the switch may still be loading its texts (row 442); when they don't come, nothing was chosen.
      await languageSettled()
      if (wasChosenBeforeSignIn()) {
        // `unwrap()` makes a failed save reject, so the admin is told; the page keeps the chosen language
        // either way (it is in the cookie), only the account keeps its old one.
        saveLanguage(toLanguage(i18n.language))
          .unwrap()
          .catch(() => toast({ title: t('language.saveFailed'), variant: 'destructive' }))
      } else if (userInfo.language) {
        // `await`: the texts may have to be fetched, and Dispatch must not open in the other language first (row 442).
        const result = await applyLanguage(i18n, toLanguage(userInfo.language))
        if (result === 'failed') toast({ title: t('auth.noAnswer'), variant: 'destructive' })
      }
      forgetChosenBeforeSignIn()
      await goHome()
    } catch (err) {
      setError(signInErrorMessage(err))
    }
  }

  return (
    <>
      <Head>
        <title>{t('auth.pageTitle')}</title>
      </Head>
      <main className="flex min-h-svh items-center justify-center bg-muted px-4 py-10">
        <Card className="w-full max-w-md border-0 p-6 shadow-none sm:p-8">
          <div className="flex items-start justify-between gap-4">
            {/* The design system's mark: black ink, for white or muted grounds, 48px tall or more. */}
            {/* A plain <img>: next/image on Next 13.5 hands React 18.2 a `fetchPriority` prop it warns about. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/opencourier-sign.png" alt="OpenCourier" width={56} height={64} className="h-16 w-auto" />
            {/* The language switch, so an admin can read the sign in in English (as request-web's card). */}
            <LanguageSwitch className="max-md:[&_button]:h-12 max-md:[&_button]:min-w-12" />
          </div>
          <h1 className="mt-6 text-2xl font-bold tracking-tight">{t('auth.heading')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('auth.description')}</p>

          {error ? (
            <Alert variant="destructive" className="mt-6">
              <XCircle className="size-4" />
              <AlertTitle>{t('auth.failedTitle')}</AlertTitle>
              <AlertDescription>{t(error)}</AlertDescription>
            </Alert>
          ) : null}

          {/* noValidate: we show our own message in the Alert instead of the browser's bubble,
              which follows the computer's language and looks different in every browser. */}
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
            <div className="space-y-2">
              <Label htmlFor="admin-email">{t('auth.email')}</Label>
              {/* readOnly while it signs in, not disabled, which would take the cursor out of the box. */}
              <Input
                id="admin-email"
                type="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                readOnly={isLoading}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={BOX}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">{t('auth.password')}</Label>
              <Input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                required
                readOnly={isLoading}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={BOX}
              />
            </div>
            <Button
              type="submit"
              aria-disabled={isLoading}
              className="w-full aria-disabled:cursor-default aria-disabled:opacity-50 max-md:min-h-12"
            >
              {isLoading ? (
                <>
                  {/* The button's own words say "Signing in…", so the spinner stays silent here. */}
                  <Spinner className="mr-2" aria-hidden />
                  {t('auth.submitting')}
                </>
              ) : (
                t('auth.submit')
              )}
            </Button>
          </form>
        </Card>
      </main>
    </>
  )
}
