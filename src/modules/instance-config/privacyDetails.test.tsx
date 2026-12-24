// Spec 0078, slice 4 (AC-23): the co-op's four details on Instance configuration, and the old privacy policy page gone.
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
import { createI18n } from '@/i18n/createI18n'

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
  reviewAnswerDays: 7,
  details: { name: 'Volos Co-op Courier', link: 'https://volos.courier.coop' },
  privacyControllerName: 'Volos Couriers Co-op',
  privacyControllerAddress: 'Ermou 1, Volos',
  privacyEmail: 'privacy@volos.courier.coop',
  privacyPhone: '+30 24210 12345',
}

// Spec 0078, slice 4 (AC-23): the four co-op details the privacy notices print, on the Instance configuration page.
describe('the co-op details for the privacy notices (spec 0078, AC-23)', () => {
  const mockSetInstanceConfig = jest.fn()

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
  const type = (key: string, value: string) => fireEvent.change(box(key), { target: { value } })
  const saveButton = (language: 'en' | 'el' = 'en') =>
    screen.getByRole('button', { name: language === 'en' ? 'Save changes' : 'Αποθήκευση αλλαγών' })
  const blockerText = () => document.getElementById('save-all-blockers')?.textContent ?? ''
  // What would travel: the page's payload through the SDK's serializer.
  const onTheWire = () => JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(mockSetInstanceConfig.mock.calls[0][0])))

  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    mockUseGetInstanceConfigOptionsQuery.mockReturnValue({ data: mockOptions, isLoading: false })
    mockUseSetInstanceConfigMutation.mockReturnValue([mockSetInstanceConfig, { isLoading: false }])
    mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
    givenServer(serverConfig)
  })
  afterEach(() => jest.restoreAllMocks())

  it('shows the four details, filled from the saved settings, under "Who people contact about their data"', () => {
    renderPage()
    expect(screen.getByText('Who people contact about their data')).toBeInTheDocument()
    expect(box('privacyControllerName').value).toBe('Volos Couriers Co-op')
    expect(box('privacyControllerAddress').value).toBe('Ermou 1, Volos')
    expect(box('privacyEmail').value).toBe('privacy@volos.courier.coop')
    expect(box('privacyPhone').value).toBe('+30 24210 12345')
    expect(screen.getByLabelText("Co-op's name")).toBe(box('privacyControllerName'))
    expect(screen.getByLabelText('Email for data requests')).toBe(box('privacyEmail'))
  })

  it('shows empty boxes when the co-op has not filled them in', () => {
    givenServer({ ...serverConfig, privacyControllerName: '', privacyControllerAddress: '', privacyEmail: '', privacyPhone: '' })
    renderPage()
    for (const key of ['privacyControllerName', 'privacyControllerAddress', 'privacyEmail', 'privacyPhone']) {
      expect(box(key).value).toBe('')
    }
  })

  it('sends only the changed detail, trimmed, and says the notices show it now', async () => {
    renderPage()
    type('privacyEmail', '  new@volos.courier.coop ')
    fireEvent.click(saveButton())
    await waitFor(() => expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1))
    expect(mockSetInstanceConfig).toHaveBeenCalledWith({ privacyEmail: 'new@volos.courier.coop' })
    expect(onTheWire()).toEqual({ privacyEmail: 'new@volos.courier.coop' })
    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ description: expect.stringContaining('The privacy notices show the new details now.') })
      )
    )
  })

  it('refuses a detail over 200 characters before sending, naming it', () => {
    renderPage()
    type('privacyControllerAddress', 'x'.repeat(201))
    expect(blockerText()).toContain("Co-op's address: at most 200 characters")
    expect(saveButton()).toBeDisabled()
  })

  describe('emptying one while a notice is approved (PRIVACY_DETAIL_IN_USE)', () => {
    const refuse = () =>
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 400,
            code: 'PRIVACY_DETAIL_IN_USE',
            params: { setting: 'privacyPhone' },
            message: 'privacyPhone cannot be emptied (server English)',
          }),
      })

    it('sends the empty value and shows the sentence naming the setting, in English', async () => {
      refuse()
      renderPage()
      type('privacyPhone', '')
      fireEvent.click(saveButton())
      await waitFor(() => expect(mockSetInstanceConfig).toHaveBeenCalledWith({ privacyPhone: '' }))
      await waitFor(() =>
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Not saved',
          description: "“Phone for data requests” can't be emptied while a privacy notice is approved: the notices print it.",
          variant: 'destructive',
        })
      )
    })

    it('shows it in Greek, never the server’s English', async () => {
      refuse()
      renderPage('el')
      type('privacyPhone', '')
      fireEvent.click(saveButton('el'))
      await waitFor(() => expect(mockToast).toHaveBeenCalled())
      const toast = mockToast.mock.calls[0][0]
      expect(toast.description).toBe(
        'Η ρύθμιση «Τηλέφωνο για αιτήματα δεδομένων» δεν μπορεί να αδειάσει όσο υπάρχει εγκεκριμένη ενημέρωση απορρήτου: οι ενημερώσεις την τυπώνουν.'
      )
      expect(toast.description).not.toContain('server English')
    })

    it('keeps the emptied value in the save bar so the representative can put it back', async () => {
      refuse()
      renderPage()
      type('privacyPhone', '')
      fireEvent.click(saveButton())
      await waitFor(() => expect(mockToast).toHaveBeenCalled())
      expect(within(screen.getByTestId('save-bar')).getByText('Phone for data requests', { exact: true })).toBeInTheDocument()
    })
  })

  it('has no Privacy policy page among the public pages any more', () => {
    renderPage()
    expect(screen.queryByText('Privacy policy')).toBeNull()
    expect(screen.getAllByText('Terms of service').length).toBeGreaterThan(0)
  })

  it('reads and writes the four details through the SDK’s own models', () => {
    const dto = InstanceConfigSettingsDtoFromJSON(serverConfig)
    expect(dto.privacyEmail).toBe('privacy@volos.courier.coop')
    expect(InstanceConfigSettingsAdminInputToJSON({ privacyPhone: '' } as never)).toEqual(
      expect.objectContaining({ privacyPhone: '' })
    )
  })
})
