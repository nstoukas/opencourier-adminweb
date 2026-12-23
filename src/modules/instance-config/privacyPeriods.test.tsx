// Spec 0078, slice 1: the six periods personal data is kept for, on the settings page, and AC-4: a restaurant's order
// history and the customer details period refuse each other, in words, whichever of the two is changed.
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import InstanceConfigurationPage from '../../pages/instance-configuration'
import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from '../../api/configApi'
import { InstanceConfigSettingsAdminInputToJSON } from '../../backend-admin-sdk/src/models/InstanceConfigSettingsAdminInput'
import { InstanceConfigSettingsDtoFromJSON } from '../../backend-admin-sdk/src/models/InstanceConfigSettingsDto'
import { ConfigKey } from '../../shared-types/config'
import { createI18n } from '@/i18n/createI18n'
import { blockers, formFromSettings, pendingChanges } from './settingsDiff'

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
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
  return { ...actual, useToast: () => ({ toast: mockToast }) }
})

jest.mock('../../api/configApi', () => ({
  useGetInstanceConfigOptionsQuery: jest.fn(),
  useGetInstanceConfigQuery: jest.fn(),
  useSetInstanceConfigMutation: jest.fn(),
}))

jest.mock('../../api/removalRequestApi', () => ({
  useGetRemovalReasonsQuery: jest.fn().mockReturnValue({ data: [], isLoading: false, isError: false }),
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
  courierMatcherType: ['NEAREST_COURIER'],
  quoteCalculationType: ['BY_DISTANCE'],
  geoCalculationType: ['HAVERSINE'],
  deliveryDurationCalculationType: ['SIMPLE'],
  courierCompensationCalculationType: ['FROM_QUOTE_FROM'],
  defaultDietaryRestrictions: ['NONE'],
  distanceUnit: ['KILOMETERS'],
  currency: ['EUR'],
}

// The spec's table: the default, and the range each criterion gives (AC-1, AC-6, AC-7, AC-8, AC-9, AC-10).
const PERIODS = [
  { key: 'customerDetailsRetentionMonths', preset: 6, min: 3, max: 36, label: 'Customer details kept for (months)', labelEl: 'Διατήρηση στοιχείων πελάτη (μήνες)' },
  { key: 'unusedQuoteRetentionDays', preset: 7, min: 1, max: 30, label: 'Unused quotes kept for (days)', labelEl: 'Διατήρηση τιμών χωρίς παραγγελία (ημέρες)' },
  { key: 'caseTextRetentionMonths', preset: 24, min: 6, max: 60, label: 'Case text kept for (months)', labelEl: 'Διατήρηση κειμένου υποθέσεων (μήνες)' },
  { key: 'offerComparisonRetentionMonths', preset: 24, min: 6, max: 60, label: 'Offer comparisons kept for (months)', labelEl: 'Διατήρηση σύγκρισης διανομέων στις προτάσεις (μήνες)' },
  { key: 'recordsRetentionYears', preset: 5, min: 1, max: 10, label: 'Work records kept for (years)', labelEl: 'Διατήρηση αρχείων εργασίας (έτη)' },
  { key: 'livePositionRetentionMinutes', preset: 60, min: 60, max: 1440, label: "Rider's live position kept for (minutes)", labelEl: 'Διατήρηση θέσης διανομέα (λεπτά)' },
] as const

const savedPeriods = Object.fromEntries(PERIODS.map(({ key, preset }) => [key, preset]))

const serverConfig: Record<string, unknown> = {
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
  restaurantHistoryDays: 84,
  reviewAnswerDays: 7,
  details: { name: 'Volos Co-op Courier', link: 'https://volos.courier.coop' },
  ...savedPeriods,
}

// AC-4's refusal, in the backend's words (its en.ts and el.ts; translations.test.ts compares the copies).
const refusalEn = (days: number, months: number, maxDays: number) =>
  `Restaurants would open orders whose customer is already erased: they see ${days} days of orders, and customer details are kept for ${months} months (counted as ${maxDays} days).`
const refusalEl = (days: number, months: number, maxDays: number) =>
  `Τα καταστήματα θα άνοιγαν παραγγελίες με διαγραμμένο πελάτη: βλέπουν παραγγελίες ${days} ημερών, ενώ τα στοιχεία του πελάτη κρατιούνται ${months} μήνες (μετρούν ως ${maxDays} ημέρες).`

describe('the six privacy periods (spec 0078, slice 1)', () => {
  const mockSetInstanceConfig = jest.fn()
  let consoleErrorSpy: jest.SpyInstance

  function givenServer(config: Record<string, unknown>) {
    // Through the hand edited SDK, as the page gets it: a field the SDK does not list would be lost here.
    mockUseGetInstanceConfigQuery.mockReturnValue({
      data: InstanceConfigSettingsDtoFromJSON(config),
      isLoading: false,
      isFetching: false,
    })
  }
  function renderPage(language: 'en' | 'el' = 'en') {
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <InstanceConfigurationPage />
      </I18nextProvider>
    )
  }
  const box = (key: string) => document.getElementById(key) as HTMLInputElement
  const type = (key: string, value: string | number) => fireEvent.change(box(key), { target: { value: String(value) } })
  const saveButton = (language: 'en' | 'el' = 'en') =>
    screen.getByRole('button', { name: language === 'en' ? 'Save changes' : 'Αποθήκευση αλλαγών' })
  const blockerText = () => document.getElementById('save-all-blockers')?.textContent ?? ''
  // What would travel: the page's payload through the SDK's serializer.
  const onTheWire = () => JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(mockSetInstanceConfig.mock.calls[0][0])))

  beforeEach(() => {
    jest.clearAllMocks()
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    mockUseGetInstanceConfigOptionsQuery.mockReturnValue({ data: mockOptions, isLoading: false })
    mockUseSetInstanceConfigMutation.mockReturnValue([mockSetInstanceConfig, { isLoading: false }])
    mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
    givenServer(serverConfig)
  })
  afterEach(() => consoleErrorSpy.mockRestore())

  describe('the boxes', () => {
    it.each(PERIODS)('$key: filled from the server, labelled in both languages, in the Privacy card', ({ key, preset, label, labelEl }) => {
      expect(Object.values(ConfigKey)).toContain(key)
      const { unmount } = renderPage()
      const card = document.querySelector('[data-section="privacy"]') as HTMLElement
      expect(within(card).getByLabelText(label)).toBe(box(key))
      expect(box(key).value).toBe(String(preset))
      unmount()
      renderPage('el')
      expect(within(document.querySelector('[data-section="privacy"]') as HTMLElement).getByLabelText(labelEl)).toBe(box(key))
    })

    it.each(PERIODS)('$key: says its range $min to $max in both languages', ({ key, min, max }) => {
      const { unmount } = renderPage()
      expect(box(key)).toHaveAttribute('min', String(min))
      expect(box(key)).toHaveAttribute('max', String(max))
      expect(box(key).parentElement).toHaveTextContent(`${min} to ${max}`)
      unmount()
      renderPage('el')
      expect(box(key).parentElement).toHaveTextContent(`${min} έως ${max}`)
    })

    it.each(PERIODS)('$key: one past each end turns Save off and is said; both ends can be saved', ({ key, min, max, label }) => {
      // History 7 days, so only the range can stop a save here.
      givenServer({ ...serverConfig, restaurantHistoryDays: 7 })
      renderPage()
      const outside = [max + 1, min - 1]
      for (const value of outside) {
        type(key, value)
        expect(saveButton()).toBeDisabled()
        expect(blockerText()).toContain(label)
        expect(box(key)).toHaveAttribute('aria-invalid', 'true')
      }
      for (const value of [min, max].filter((end) => end !== serverConfig[key])) {
        type(key, value)
        expect(saveButton()).toBeEnabled()
        expect(box(key)).not.toHaveAttribute('aria-invalid')
      }
      type(key, min + 0.5)
      expect(saveButton()).toBeDisabled()
    })

    it.each(PERIODS)('$key: a change is sent alone, as a number, and the SDK keeps it', async ({ key, preset }) => {
      renderPage()
      type(key, preset + 1)
      fireEvent.click(saveButton())
      await waitFor(() => expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1))
      expect(onTheWire()).toEqual({ [key]: preset + 1 })
    })

    it('links the card to the Privacy page, where the jobs show', () => {
      renderPage()
      const card = document.querySelector('[data-section="privacy"]') as HTMLElement
      expect(within(card).getByRole('link', { name: 'Privacy page' })).toHaveAttribute('href', '/privacy')
    })

    it('says when a new period starts to count, after a save', async () => {
      renderPage()
      type('caseTextRetentionMonths', 30)
      fireEvent.click(saveButton())
      await waitFor(() => expect(mockToast).toHaveBeenCalled())
      expect(JSON.stringify(mockToast.mock.calls[0][0])).toContain(
        'The new periods apply from the next time the erasing job runs.'
      )
    })

    it('an older server that sends no periods: empty boxes, and they never stop another setting from being saved', async () => {
      const older = Object.fromEntries(Object.entries(serverConfig).filter(([key]) => !(key in savedPeriods)))
      givenServer(older)
      renderPage()
      for (const { key } of PERIODS) expect(box(key).value).toBe('')
      type('restaurantHistoryDays', 365)
      expect(saveButton()).toBeEnabled()
      fireEvent.click(saveButton())
      await waitFor(() => expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1))
      expect(onTheWire()).toEqual({ restaurantHistoryDays: 365 })
    })
  })

  describe('the order history against the customer details period (AC-4)', () => {
    it('refuses a customer details period shorter than the history, in words, and sends nothing', () => {
      // 85 days of history, and 3 months count as 84 days.
      givenServer({ ...serverConfig, restaurantHistoryDays: 85 })
      renderPage()
      type('customerDetailsRetentionMonths', 3)
      expect(saveButton()).toBeDisabled()
      expect(blockerText()).toContain(refusalEn(85, 3, 84))
      fireEvent.click(saveButton())
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    it.each([
      ['customerDetailsRetentionMonths', 3, '#privacy'],
      ['restaurantHistoryDays', 169, '#instance'],
    ] as const)(
      'AC-6 and AC-7 (spec 0102): a %s of %s marks both sections, and its line leads to the one changed',
      (key, value, address) => {
        givenServer({ ...serverConfig, restaurantHistoryDays: 85 })
        renderPage()
        type(key, value)
        for (const id of ['menu-privacy', 'menu-instance']) {
          expect(document.getElementById(id)).toHaveTextContent('needs a correction')
        }
        const list = document.getElementById('save-all-blockers') as HTMLElement
        expect(within(list).getByRole('link')).toHaveAttribute('href', address)
      },
    )

    it('refuses a history longer than the customer details period, the other way round', () => {
      renderPage()
      type('restaurantHistoryDays', 169)
      expect(saveButton()).toBeDisabled()
      expect(blockerText()).toContain(refusalEn(169, 6, 168))
      fireEvent.click(saveButton())
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    it.each([
      ['customerDetailsRetentionMonths', 3, { restaurantHistoryDays: 85 }, refusalEl(85, 3, 84)],
      ['restaurantHistoryDays', 169, {}, refusalEl(169, 6, 168)],
    ] as const)('says it in Greek when %s becomes %s', (key, value, config, sentence) => {
      givenServer({ ...serverConfig, ...config })
      renderPage('el')
      type(key, value)
      expect(saveButton('el')).toBeDisabled()
      expect(blockerText()).toContain(sentence)
    })

    it('a month counts as 28 days: exactly months × 28 passes, both ways', () => {
      const { unmount } = renderPage()
      // 84 days is 3 × 28.
      type('customerDetailsRetentionMonths', 3)
      expect(saveButton()).toBeEnabled()
      unmount()
      renderPage()
      // 168 days is 6 × 28.
      type('restaurantHistoryDays', 168)
      expect(saveButton()).toBeEnabled()
    })

    it('judges both new values together, not one against what was saved', () => {
      renderPage()
      type('restaurantHistoryDays', 300)
      expect(saveButton()).toBeDisabled()
      // 11 months count as 308 days.
      type('customerDetailsRetentionMonths', 11)
      expect(saveButton()).toBeEnabled()
    })

    // Review of slice 1, L1: the two boxes sit in different cards, so each says it, not the save bar alone.
    it('says it under both boxes, and stops saying it once the pair is right', () => {
      renderPage()
      const boxes = ['restaurantHistoryDays', 'customerDetailsRetentionMonths'].map(box)
      type('restaurantHistoryDays', 169)
      for (const one of boxes) {
        expect(one).toHaveAttribute('aria-invalid', 'true')
        expect(one.parentElement).toHaveTextContent(refusalEn(169, 6, 168))
      }
      type('restaurantHistoryDays', 168)
      for (const one of boxes) {
        expect(one).not.toHaveAttribute('aria-invalid')
        expect(one.parentElement).not.toHaveTextContent('already erased')
      }
    })

    it('a pair that was already saved wrong does not stop an unrelated setting', () => {
      const saved = formFromSettings({ ...serverConfig, restaurantHistoryDays: 365 } as never)
      const edited = { ...saved, reviewAnswerDays: '8' }
      const t = createI18n('en').t
      expect(blockers(t, pendingChanges(t, 'en', saved, edited), edited, saved)).toEqual([])
    })

    it.each([
      ['en', 'Not saved', refusalEn(84, 4, 80)],
      ['el', 'Δεν αποθηκεύτηκε', refusalEl(84, 4, 80)],
    ] as const)('%s: the server has the last word, and its refusal is shown in the reader\'s language', async (language, title, sentence) => {
      // A server that counts differently than this tab: the page lets it through and the server says no.
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 400,
            code: 'SETTING_HISTORY_PAST_CUSTOMER_DETAILS',
            params: { days: 84, months: 4, maxDays: 80 },
            message: 'raw server message',
          }),
      })
      renderPage(language)
      type('customerDetailsRetentionMonths', 4)
      fireEvent.click(saveButton(language))
      await waitFor(() =>
        expect(mockToast).toHaveBeenCalledWith({ title, description: sentence, variant: 'destructive' })
      )
    })
  })
})
