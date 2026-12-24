import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import InstanceConfigurationPage from '../../pages/instance-configuration'
import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from '../../api/configApi'
import { createI18n } from '@/i18n/createI18n'

// Mock ESM-only react-markdown, layout, dynamic map, and toast so the full settings page renders in Jest.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

// The page reads the open section from the address and listens to the router's events (spec 0102, AC-1).
jest.mock('next/router', () => {
  const router = { events: { on: jest.fn(), off: jest.fn() } }
  return { useRouter: () => router }
})

jest.mock('next/dynamic', () => () => () => <div data-testid="mock-map">Map</div>)

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

jest.mock('../../api/configApi', () => ({
  useGetInstanceConfigOptionsQuery: jest.fn(),
  useGetInstanceConfigQuery: jest.fn(),
  useSetInstanceConfigMutation: jest.fn(),
}))

jest.mock('../../api/removalRequestApi', () => ({
  useGetRemovalReasonsQuery: jest.fn().mockReturnValue({
    data: [],
    isLoading: false,
    isError: false,
  }),
  useCreateRemovalReasonMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
  useUpdateRemovalReasonMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
  useRemoveRemovalReasonMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
}))

jest.mock('../../api/reviewRequestApi', () => ({
  useGetSettingChangesQuery: jest.fn().mockReturnValue({
    data: { data: [], pagination: { currentPage: 1, totalPages: 1, totalItems: 0 } },
    isLoading: false,
    isFetching: false,
    isError: false,
  }),
}))

const mockUseGetInstanceConfigOptionsQuery = useGetInstanceConfigOptionsQuery as jest.Mock
const mockUseGetInstanceConfigQuery = useGetInstanceConfigQuery as jest.Mock
const mockUseSetInstanceConfigMutation = useSetInstanceConfigMutation as jest.Mock

const mockOptions = {
  courierMatcherType: ['NEAREST_COURIER', 'COURIER_SENIORITY', 'STATIC'],
  quoteCalculationType: ['BY_DISTANCE'],
  geoCalculationType: ['HAVERSINE'],
  deliveryDurationCalculationType: ['SIMPLE'],
  courierCompensationCalculationType: ['FROM_QUOTE_FROM'],
  defaultDietaryRestrictions: ['NONE'],
  distanceUnit: ['KILOMETERS'],
  currency: ['EUR'],
}

const baseConfigFromServer = {
  courierMatcherType: 'NEAREST_COURIER',
  quoteCalculationType: 'BY_DISTANCE',
  geoCalculationType: 'HAVERSINE',
  deliveryDurationCalculationType: 'SIMPLE',
  courierCompensationCalculationType: 'FROM_QUOTE_FROM',
  defaultDietaryRestrictions: ['NONE'],
  distanceUnit: 'KILOMETERS',
  currency: 'EUR',
  quoteBaseFee: 200,
  quoteRatePerDistanceUnit: 150,
  feePercentageAmount: 10,
  maxAssignmentDistance: 20,
  maxDriftDistance: 5,
  arrivalRadiusMetres: 50,
  positionMaxAgeMinutes: 0,
  quoteExpirationMinutes: 15,
  defaultCourierPayRate: 250,
  defaultMaxWorkingHours: 8,
  offerExpiryEnabled: true,
  offerExpirySeconds: 60,
  noCourierRetrySeconds: 30,
  reviewAnswerDays: 7,
  reviewCorrectionMaxCents: 2000,
  details: {
    name: 'Volos Co-op Courier',
    link: 'https://volos.courier.coop',
  },
}

// Row 251: Every server sentence a person reads has Greek words.
// When saving co-op settings fails with a coded SETTING_* refusal, the page must word the toast
// from the reader's language file with params filled in, never leaking the raw English message in Greek.
// Row 252: the page now refuses a value outside its own copy of the limits before sending it, so these tests
// type a value inside them (13 review days, 6 minutes) and let the mocked server refuse it, as a server whose
// limits moved since this tab loaded would. What they check is unchanged: how the server's refusal is worded.
describe('InstanceConfigurationPage coded setting refusals (row 251)', () => {
  const mockSetInstanceConfig = jest.fn()
  let consoleErrorSpy: jest.SpyInstance

  // Render the page inside a fresh i18next instance pinned to the requested language.
  function renderInLanguage(language: 'el' | 'en') {
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <InstanceConfigurationPage />
      </I18nextProvider>
    )
  }

  beforeEach(() => {
    jest.clearAllMocks()
    // Silence expected console.error logs inside handleSave's catch block.
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    mockUseGetInstanceConfigOptionsQuery.mockReturnValue({
      data: mockOptions,
      isLoading: false,
    })
    mockUseGetInstanceConfigQuery.mockReturnValue({
      data: baseConfigFromServer,
      isLoading: false,
      isFetching: false,
    })
    mockUseSetInstanceConfigMutation.mockReturnValue([mockSetInstanceConfig, { isLoading: false }])
  })

  afterEach(() => {
    consoleErrorSpy.mockRestore()
  })

  it('shows the Greek SETTING_MAX sentence with filled params and never the raw English message in Greek', async () => {
    const rawEnglishMessage = 'reviewAnswerDays must be 14 or less'
    mockSetInstanceConfig.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          statusCode: 400,
          code: 'SETTING_MAX',
          params: { setting: 'reviewAnswerDays', max: 14 },
          message: rawEnglishMessage,
        }),
    })

    renderInLanguage('el')

    const input = document.getElementById('reviewAnswerDays') as HTMLInputElement
    fireEvent.change(input, { target: { value: '13' } })
    fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

    await waitFor(() => {
      expect(mockSetInstanceConfig).toHaveBeenCalledWith({ reviewAnswerDays: 13 })
      expect(mockToast).toHaveBeenCalledWith({
        title: 'Δεν αποθηκεύτηκε',
        description: 'Η ρύθμιση «Ημέρες για απάντηση σε αίτημα επανεξέτασης» πρέπει να είναι το πολύ 14.',
        variant: 'destructive',
      })
    })

    // Confirm the raw English fallback did not leak onto a Greek screen.
    const toastArg = mockToast.mock.calls[0][0]
    expect(toastArg.description).not.toBe(rawEnglishMessage)
    expect(toastArg.description).not.toContain('{{')

    // The rejected edit stays in the save bar so the representative can adjust it.
    const saveBar = screen.getByTestId('save-bar')
    expect(within(saveBar).getByText(/13/)).toBeInTheDocument()
  })

  // Spec 0102 (AC-9): the reason also stands in the bar, until the next try, Discard or edit.
  describe('the refusal in the save bar (spec 0102, AC-9)', () => {
    const SENTENCE = 'Η ρύθμιση «Ημέρες για απάντηση σε αίτημα επανεξέτασης» πρέπει να είναι το πολύ 14.'
    const refusal = {
      statusCode: 400,
      code: 'SETTING_MAX',
      params: { setting: 'reviewAnswerDays', max: 14 },
      message: 'reviewAnswerDays must be 14 or less',
    }
    const box = () => document.getElementById('reviewAnswerDays') as HTMLInputElement
    const inBar = () => within(screen.getByTestId('save-bar')).queryByRole('alert')

    async function refused() {
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.reject(refusal) })
      renderInLanguage('el')
      fireEvent.change(box(), { target: { value: '13' } })
      fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))
      await waitFor(() => expect(inBar()).toHaveTextContent(SENTENCE))
    }

    it('says why in red beside the toast, and the change stays', async () => {
      await refused()
      expect(inBar()).toHaveClass('text-destructive')
      expect(mockToast).toHaveBeenCalled()
      expect(box().value).toBe('13')
    })

    it('is gone at the next edit', async () => {
      await refused()
      fireEvent.change(box(), { target: { value: '12' } })
      expect(inBar()).toBeNull()
    })

    it('is gone after Discard, and does not come back with a new change', async () => {
      await refused()
      fireEvent.click(screen.getByRole('button', { name: 'Απόρριψη αλλαγών' }))
      fireEvent.change(box(), { target: { value: '12' } })
      expect(inBar()).toBeNull()
    })

    it('is gone as soon as the next try starts', async () => {
      await refused()
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => new Promise(() => {}) })
      fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))
      expect(inBar()).toBeNull()
    })
  })

  it('shows the English SETTING_MAX sentence with filled params in English', async () => {
    mockSetInstanceConfig.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          statusCode: 400,
          code: 'SETTING_MAX',
          params: { setting: 'reviewAnswerDays', max: 14 },
          message: 'reviewAnswerDays must be 14 or less',
        }),
    })

    renderInLanguage('en')

    const input = document.getElementById('reviewAnswerDays') as HTMLInputElement
    fireEvent.change(input, { target: { value: '13' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mockSetInstanceConfig).toHaveBeenCalledWith({ reviewAnswerDays: 13 })
      expect(mockToast).toHaveBeenCalledWith({
        title: 'Not saved',
        description: '“Days to answer a review request” must be 14 or less',
        variant: 'destructive',
      })
    })
  })

  it('uses the en/server.ts template by code even when the raw English message differs (SETTING_MIN_OR_OFF)', async () => {
    // The backend sends a longer English phrase in `message` while en/server.ts holds the coded template.
    const rawBackendMessage =
      'positionMaxAgeMinutes must be 5 or more, or 0 to switch the position age check off'
    mockSetInstanceConfig.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          statusCode: 400,
          code: 'SETTING_MIN_OR_OFF',
          params: { setting: 'positionMaxAgeMinutes', min: 5 },
          message: rawBackendMessage,
        }),
    })

    renderInLanguage('en')

    const input = document.getElementById('positionMaxAgeMinutes') as HTMLInputElement
    fireEvent.change(input, { target: { value: '6' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith({
        title: 'Not saved',
        description: '“Position max age (minutes)” must be 5 or more, or 0 to switch it off',
        variant: 'destructive',
      })
    })
    expect(mockToast.mock.calls[0][0].description).not.toBe(rawBackendMessage)
  })

  it('shows the translated saved toast when a valid reviewAnswerDays edit succeeds in Greek', async () => {
    mockSetInstanceConfig.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseConfigFromServer, reviewAnswerDays: 10 }),
    })

    renderInLanguage('el')

    const input = document.getElementById('reviewAnswerDays') as HTMLInputElement
    fireEvent.change(input, { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

    await waitFor(() => {
      expect(mockSetInstanceConfig).toHaveBeenCalledWith({ reviewAnswerDays: 10 })
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Αποθηκεύτηκε',
        })
      )
    })
    expect(mockToast.mock.calls[0][0].variant).not.toBe('destructive')
  })

  it('falls back to error.message when the server sends an unknown code', async () => {
    mockSetInstanceConfig.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          statusCode: 400,
          code: 'SOME_FUTURE_SETTING_CODE',
          message: 'A newer server rule rejected this value.',
        }),
    })

    renderInLanguage('el')

    const input = document.getElementById('reviewAnswerDays') as HTMLInputElement
    fireEvent.change(input, { target: { value: '13' } })
    fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith({
        title: 'Δεν αποθηκεύτηκε',
        description: 'A newer server rule rejected this value.',
        variant: 'destructive',
      })
    })
  })

  it('shows the Greek page fallback instead of developer English on a network failure with no statusCode', async () => {
    mockSetInstanceConfig.mockReturnValue({
      unwrap: () => Promise.reject(new Error('Failed to fetch')),
    })

    renderInLanguage('el')

    const input = document.getElementById('reviewAnswerDays') as HTMLInputElement
    fireEvent.change(input, { target: { value: '13' } })
    fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith({
        title: 'Δεν αποθηκεύτηκε',
        description: 'Οι ρυθμίσεις δεν αποθηκεύτηκαν. Δοκιμάστε ξανά.',
        variant: 'destructive',
      })
    })
  })
})
