// Row 442 review fixes (scenarios A through E): one language loaded at the start via startI18n,
// with loadTexts controlled by a deferred promise. LanguageSwitch, SignInScreen, languageChoice,
// and i18next all run for real.
import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider, useTranslation } from 'react-i18next'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { SignInScreen } from '@/modules/auth/components/SignInScreen'
import { LanguageSwitch } from './LanguageSwitch'
import { LANGUAGE_NAMES, type Language } from './language'
import { forgetChosenBeforeSignIn, languageSettled, wasChosenBeforeSignIn } from './languageChoice'
import { el } from './resources/el'
import { en, type Translations } from './resources/en'
import { startI18n } from './startI18n'

// Controls when the other language's texts arrive (resolve or reject on demand).
const mockLoadTexts = jest.fn<Promise<Translations>, [Language]>()
jest.mock('./loadTexts', () => ({
  loadTexts: (language: Language) => mockLoadTexts(language),
}))

const mockToast = jest.fn()
jest.mock('../admin-web-components', () => {
  const actual = jest.requireActual('../admin-web-components')
  return {
    ...actual,
    toast: (...args: unknown[]) => mockToast(...args),
  }
})

const mockLogin = jest.fn()
const mockSaveLanguage = jest.fn()
jest.mock('../api/authApi', () => ({
  useLoginMutation: () => [mockLogin, { isLoading: false }],
  useSetLanguageMutation: () => [mockSaveLanguage, { isLoading: false }],
}))

const mockGoHome = jest.fn()
jest.mock('../hooks/useAdminPageNavigator', () => ({
  useAdminPageNavigator: () => ({ goHome: mockGoHome }),
}))

// A promise whose resolve/reject callbacks the test triggers at the exact moment needed.
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function SamplePageText() {
  const { t } = useTranslation()
  return <p data-testid="page-word">{t('auth.submit')}</p>
}

describe('One-language switching and sign-in waiting (row 442, scenarios A-E)', () => {
  let cookieStore: string
  let cookieWrites: string[]
  let originalCookie: PropertyDescriptor | undefined

  let pendingRejectors: Array<(err: Error) => void> = []

  // Creates a deferred promise that afterEach cleans up if a test fails mid-flight.
  function pendingTexts() {
    const d = deferred<Translations>()
    pendingRejectors.push(d.reject)
    return d
  }

  beforeEach(() => {
    jest.clearAllMocks()
    pendingRejectors = []
    forgetChosenBeforeSignIn()
    document.documentElement.lang = 'el'
    mockSaveLanguage.mockReturnValue({ unwrap: () => Promise.resolve() })
    mockGoHome.mockResolvedValue(undefined)

    // Replace document.cookie with an in-memory jar so every cookie write is observable.
    cookieStore = 'oc_lang=el'
    cookieWrites = []
    originalCookie = Object.getOwnPropertyDescriptor(document, 'cookie')
    Object.defineProperty(document, 'cookie', {
      get: () => cookieStore,
      set: (value: string) => {
        cookieWrites.push(value)
        cookieStore = value
      },
      configurable: true,
    })
  })

  afterEach(async () => {
    for (const reject of pendingRejectors) reject(new Error('test cleanup'))
    pendingRejectors = []
    await languageSettled()
    forgetChosenBeforeSignIn()
    if (originalCookie) {
      Object.defineProperty(document, 'cookie', originalCookie)
    }
  })

  // Starts with ONLY Greek loaded so switching to English must fetch via loadTexts.
  function createGreekOnlyI18n() {
    const i18n = startI18n('el', { el: { translation: el } })
    expect(i18n.hasResourceBundle('el', 'translation')).toBe(true)
    expect(i18n.hasResourceBundle('en', 'translation')).toBe(false)
    return i18n
  }

  function renderSignedInSwitch() {
    const store = makeStore()
    store.dispatch(setAccessToken('admin-token'))
    const i18n = createGreekOnlyI18n()
    return {
      store,
      i18n,
      ...render(
        <Provider store={store}>
          <I18nextProvider i18n={i18n}>
            <LanguageSwitch />
            <SamplePageText />
          </I18nextProvider>
        </Provider>
      ),
    }
  }

  function renderSignInCard() {
    const store = makeStore()
    const i18n = createGreekOnlyI18n()
    return {
      store,
      i18n,
      ...render(
        <Provider store={store}>
          <I18nextProvider i18n={i18n}>
            <SignInScreen />
          </I18nextProvider>
        </Provider>
      ),
    }
  }

  // Scenario A: nothing changes until texts arrive; then words, <html lang>, cookie, and one account save.
  it('A: holds cookie, words, <html lang>, and account save while loading; updates all once texts arrive', async () => {
    const pendingEn = pendingTexts()
    mockLoadTexts.mockReturnValueOnce(pendingEn.promise)

    const { i18n } = renderSignedInSwitch()

    fireEvent.click(screen.getByRole('button', { name: LANGUAGE_NAMES.en }))

    // Flush microtasks while loadTexts('en') is still pending.
    await act(async () => {
      await Promise.resolve()
    })

    expect(mockLoadTexts).toHaveBeenCalledWith('en')
    expect(cookieWrites).toEqual([])
    expect(document.cookie).not.toContain('oc_lang=en')
    expect(document.documentElement.lang).toBe('el')
    expect(i18n.language).toBe('el')
    expect(screen.getByTestId('page-word')).toHaveTextContent(el.auth.submit)
    expect(mockSaveLanguage).not.toHaveBeenCalled()

    await act(async () => {
      pendingEn.resolve(en)
      await pendingEn.promise
    })

    await waitFor(() => {
      expect(screen.getByTestId('page-word')).toHaveTextContent(en.auth.submit)
    })
    expect(document.documentElement.lang).toBe('en')
    expect(document.cookie).toContain('oc_lang=en')
    expect(mockSaveLanguage).toHaveBeenCalledTimes(1)
    expect(mockSaveLanguage).toHaveBeenCalledWith('en')
    expect(mockToast).not.toHaveBeenCalled()
  })

  // Scenario B (signed in): failed fetch keeps page, <html lang>, and cookie unchanged, shows one toast, saves nothing.
  it('B (signed in): failed texts load leaves page, <html lang>, and cookie intact, shows one toast, and does not save', async () => {
    const pendingEn = pendingTexts()
    mockLoadTexts.mockReturnValueOnce(pendingEn.promise)

    const { i18n } = renderSignedInSwitch()

    fireEvent.click(screen.getByRole('button', { name: LANGUAGE_NAMES.en }))

    await act(async () => {
      pendingEn.reject(new Error('Chunk load failed'))
      await languageSettled()
    })

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledTimes(1)
    })
    expect(mockToast).toHaveBeenCalledWith({
      title: el.auth.noAnswer,
      variant: 'destructive',
    })
    expect(screen.getByTestId('page-word')).toHaveTextContent(el.auth.submit)
    expect(i18n.language).toBe('el')
    expect(document.documentElement.lang).toBe('el')
    expect(cookieWrites).toEqual([])
    expect(document.cookie).toBe('oc_lang=el')
    expect(mockSaveLanguage).not.toHaveBeenCalled()
  })

  // Scenario B (sign-in card): after a failed switch, signing in follows the account's language and saves nothing.
  it('B (sign-in card): after a failed switch, signing in follows the account language and saves nothing', async () => {
    const failedEn = pendingTexts()
    mockLoadTexts.mockReturnValueOnce(failedEn.promise)

    const { i18n } = renderSignInCard()

    fireEvent.click(screen.getByRole('button', { name: LANGUAGE_NAMES.en }))

    await act(async () => {
      failedEn.reject(new Error('Chunk load failed'))
      await languageSettled()
    })

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledTimes(1)
    })
    expect(mockToast).toHaveBeenCalledWith({
      title: el.auth.noAnswer,
      variant: 'destructive',
    })
    expect(wasChosenBeforeSignIn()).toBe(false)
    expect(document.documentElement.lang).toBe('el')
    expect(document.cookie).toBe('oc_lang=el')

    // Now sign in with an account whose stored language is English (this load succeeds).
    mockLoadTexts.mockResolvedValueOnce(en)
    mockLogin.mockReturnValueOnce({
      unwrap: () => Promise.resolve({ session: { accessToken: 'tok-b' }, language: 'en' }),
    })

    fireEvent.change(screen.getByLabelText(el.auth.email), { target: { value: 'admin@coop.gr' } })
    fireEvent.change(screen.getByLabelText(el.auth.password), { target: { value: 'secret123' } })
    fireEvent.click(screen.getByRole('button', { name: el.auth.submit }))

    await waitFor(() => {
      expect(mockGoHome).toHaveBeenCalledTimes(1)
    })

    // Followed the account's language ('en') and did NOT overwrite it with a saveLanguage call.
    expect(i18n.language).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(document.cookie).toContain('oc_lang=en')
    expect(mockSaveLanguage).not.toHaveBeenCalled()
  })

  // Scenario C: EN pressed, still loading, then EL pressed -> when EN arrives (or fails), nothing switches to EN.
  it('C: pressing the old language while EN is loading cancels EN so its arrival changes nothing and writes no "en" cookie', async () => {
    const pendingEn = pendingTexts()
    mockLoadTexts.mockReturnValueOnce(pendingEn.promise)

    const { i18n } = renderSignedInSwitch()

    fireEvent.click(screen.getByRole('button', { name: LANGUAGE_NAMES.en }))
    fireEvent.click(screen.getByRole('button', { name: LANGUAGE_NAMES.el }))

    await act(async () => {
      pendingEn.resolve(en)
      await pendingEn.promise
    })

    // Flush any chained .then() handlers.
    await act(async () => {
      await Promise.resolve()
    })

    expect(i18n.language).toBe('el')
    expect(screen.getByTestId('page-word')).toHaveTextContent(el.auth.submit)
    expect(document.documentElement.lang).toBe('el')
    expect(document.cookie).not.toContain('oc_lang=en')
    expect(cookieWrites.some((entry) => entry.includes('oc_lang=en'))).toBe(false)
    expect(mockSaveLanguage).not.toHaveBeenCalledWith('en')
    expect(mockToast).not.toHaveBeenCalled()
  })

  it('C (failure race): pressing the old language while EN is loading suppresses any toast when EN later fails', async () => {
    const pendingEn = pendingTexts()
    mockLoadTexts.mockReturnValueOnce(pendingEn.promise)

    const { i18n } = renderSignedInSwitch()

    fireEvent.click(screen.getByRole('button', { name: LANGUAGE_NAMES.en }))
    fireEvent.click(screen.getByRole('button', { name: LANGUAGE_NAMES.el }))

    await act(async () => {
      pendingEn.reject(new Error('Late network error'))
      await Promise.resolve()
    })
    await act(async () => {
      await Promise.resolve()
    })

    expect(i18n.language).toBe('el')
    expect(document.documentElement.lang).toBe('el')
    expect(document.cookie).not.toContain('oc_lang=en')
    expect(mockToast).not.toHaveBeenCalled()
  })

  // Scenario D: Sign in pressed while EN is still loading waits for EN, saves EN, and opens home in English.
  it('D: sign in waits while EN is still loading, then saves EN to the account and opens home in English', async () => {
    const pendingEn = pendingTexts()
    mockLoadTexts.mockReturnValueOnce(pendingEn.promise)
    mockLogin.mockReturnValueOnce({
      unwrap: () => Promise.resolve({ session: { accessToken: 'tok-d' }, language: 'el' }),
    })

    const { i18n } = renderSignInCard()

    fireEvent.change(screen.getByLabelText(el.auth.email), { target: { value: 'admin@coop.gr' } })
    fireEvent.change(screen.getByLabelText(el.auth.password), { target: { value: 'secret123' } })

    // Press EN (starts loading), then immediately press Sign In while EN is still on its way.
    fireEvent.click(screen.getByRole('button', { name: LANGUAGE_NAMES.en }))
    fireEvent.click(screen.getByRole('button', { name: el.auth.submit }))

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledTimes(1)
    })

    // Flush microtasks: sign in must wait for EN to settle before saving or navigating.
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(mockSaveLanguage).not.toHaveBeenCalled()
    expect(mockGoHome).not.toHaveBeenCalled()

    // Record the language active at the moment goHome runs.
    let languageAtGoHome: string | undefined
    mockGoHome.mockImplementationOnce(() => {
      languageAtGoHome = i18n.language
      return Promise.resolve()
    })

    await act(async () => {
      pendingEn.resolve(en)
      await pendingEn.promise
    })

    await waitFor(() => {
      expect(mockGoHome).toHaveBeenCalledTimes(1)
    })

    expect(mockSaveLanguage).toHaveBeenCalledTimes(1)
    expect(mockSaveLanguage).toHaveBeenCalledWith('en')
    expect(languageAtGoHome).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(document.cookie).toContain('oc_lang=en')
    expect(wasChosenBeforeSignIn()).toBe(false)
  })

  // Scenario E: account's language cannot be fetched at sign in -> sign in still finishes in page's language with a toast.
  it('E: finishes sign in in the page language with a toast when the account language cannot be fetched', async () => {
    mockLoadTexts.mockRejectedValueOnce(new Error('Offline'))
    mockLogin.mockReturnValueOnce({
      unwrap: () => Promise.resolve({ session: { accessToken: 'tok-e' }, language: 'en' }),
    })

    const { i18n } = renderSignInCard()

    fireEvent.change(screen.getByLabelText(el.auth.email), { target: { value: 'admin@coop.gr' } })
    fireEvent.change(screen.getByLabelText(el.auth.password), { target: { value: 'secret123' } })
    fireEvent.click(screen.getByRole('button', { name: el.auth.submit }))

    await waitFor(() => {
      expect(mockGoHome).toHaveBeenCalledTimes(1)
    })

    expect(i18n.language).toBe('el')
    expect(document.documentElement.lang).toBe('el')
    expect(document.cookie).toBe('oc_lang=el')
    expect(mockToast).toHaveBeenCalledTimes(1)
    expect(mockToast).toHaveBeenCalledWith({
      title: el.auth.noAnswer,
      variant: 'destructive',
    })
    expect(mockSaveLanguage).not.toHaveBeenCalled()
  })
})
