import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import InstanceConfigurationPage from '../../pages/instance-configuration'
import { MatchingCard } from './cards/SettingsCards'
import {
  EMPTY_FORM,
  SETTINGS,
  blockers as rawBlockers,
  formFromSettings,
  labelOf as rawLabelOf,
  pendingChanges as rawPendingChanges,
  savePayload,
  successMessage,
  type SettingsForm,
} from './settingsDiff'
import {
  InstanceConfigSettingsAdminInputFromJSON,
  InstanceConfigSettingsAdminInputToJSON,
} from '../../backend-admin-sdk/src/models/InstanceConfigSettingsAdminInput'
import {
  InstanceConfigSettingsDtoFromJSON,
  InstanceConfigSettingsDtoToJSON,
} from '../../backend-admin-sdk/src/models/InstanceConfigSettingsDto'
import { ConfigKey } from '../../shared-types/config'
import { createI18n } from '@/i18n/createI18n'
import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from '../../api/configApi'

// Mock react-markdown (ESM-only package), layout, map and toast so InstanceConfigurationPage can render in Jest.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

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

const en = createI18n('en')
const el = createI18n('el')
const tEn = en.t
const tEl = el.t

const labelOf = (key: any) => rawLabelOf(tEn, key)
const pendingChanges = (saved: SettingsForm | null, edited: SettingsForm) =>
  rawPendingChanges(tEn, 'en', saved, edited)
const blockers = (changes: any[], edited: SettingsForm) => rawBlockers(tEn, changes, edited)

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
  offerStuckMinutes: 10,
  quoteExpirationMinutes: 15,
  defaultCourierPayRate: 250,
  defaultMaxWorkingHours: 8,
  offerExpiryEnabled: false,
  offerExpirySeconds: 60,
  noCourierRetrySeconds: 30,
  details: {
    name: 'Volos Co-op Courier',
    link: 'https://volos.courier.coop',
  },
}

// Spec 0069 (row 220, AC-6): `offerStuckMinutes` is a co-op setting on Instance configuration.
// Whole minutes 0 to 1440, default 10, 0 means never mark an offer as stuck.
describe('offerStuckMinutes on Instance configuration (spec 0069, AC-6)', () => {
  const LABEL_EN = 'Stuck offer after (minutes)'
  const LABEL_EL = 'Κολλημένη πρόταση μετά από (λεπτά)'

  const savedForm: SettingsForm = {
    ...EMPTY_FORM,
    maxAssignmentDistance: '20',
    maxDriftDistance: '5',
    arrivalRadiusMetres: '50',
    positionMaxAgeMinutes: '0',
    offerStuckMinutes: '10',
    quoteExpirationMinutes: '15',
  }

  describe('MatchingCard field and help text (English and Greek)', () => {
    function renderMatchingCard(
      form: Partial<SettingsForm>,
      opts: { loaded?: boolean; set?: jest.Mock; language?: 'en' | 'el' } = {}
    ) {
      const set = opts.set ?? jest.fn()
      const i18nInstance = opts.language === 'el' ? el : en
      render(
        <I18nextProvider i18n={i18nInstance}>
          <MatchingCard
            form={{ ...savedForm, ...form }}
            set={set}
            options={mockOptions as never}
            loaded={opts.loaded ?? true}
          />
        </I18nextProvider>
      )
      return set
    }

    it('renders the number box with its label, loaded value, and bounds 0 to 1440', () => {
      renderMatchingCard({ offerStuckMinutes: '10' })

      const input = screen.getByLabelText(LABEL_EN) as HTMLInputElement
      expect(input.id).toBe('offerStuckMinutes')
      expect(input.type).toBe('number')
      expect(input.value).toBe('10')
      expect(input).toHaveAttribute('min', '0')
      expect(input).toHaveAttribute('max', '1440')
      expect(input).not.toBeDisabled()
    })

    it('shows 0 as "0" rather than an empty box', () => {
      renderMatchingCard({ offerStuckMinutes: '0' })
      expect((screen.getByLabelText(LABEL_EN) as HTMLInputElement).value).toBe('0')
    })

    it('is disabled before settings load', () => {
      renderMatchingCard({ offerStuckMinutes: '' }, { loaded: false })
      expect(screen.getByLabelText(LABEL_EN)).toBeDisabled()
    })

    it('writes a typed value under offerStuckMinutes only', () => {
      const set = renderMatchingCard({ offerStuckMinutes: '10' })

      fireEvent.change(screen.getByLabelText(LABEL_EN), { target: { value: '25' } })

      expect(set).toHaveBeenCalledTimes(1)
      expect(set).toHaveBeenCalledWith('offerStuckMinutes', '25')
    })

    it('shows the English help sentence stating what 0 means and the 1 to 1440 range', () => {
      renderMatchingCard({ offerStuckMinutes: '10' }, { language: 'en' })

      const help = screen.getByText(/The Dispatch board marks an offer nobody answered/)
      expect(help).toBeInTheDocument()
      expect(help.textContent).toContain('0 never marks one')
      expect(help.textContent).toContain('1 to 1440')
    })

    it('shows the Greek label and help sentence stating what 0 means and 1 to 1440', () => {
      renderMatchingCard({ offerStuckMinutes: '10' }, { language: 'el' })

      const input = screen.getByLabelText(LABEL_EL) as HTMLInputElement
      expect(input.id).toBe('offerStuckMinutes')
      expect(input.value).toBe('10')

      const help = screen.getByText(/Ο πίνακας διανομών σημειώνει ως κολλημένη/)
      expect(help).toBeInTheDocument()
      expect(help.textContent).toContain('Το 0 δεν σημειώνει ποτέ')
      expect(help.textContent).toContain('1 έως 1440')
    })
  })

  describe('settingsDiff, ConfigKey and SDK serialization', () => {
    it('registers offerStuckMinutes in SETTINGS and ConfigKey', () => {
      expect(ConfigKey.OFFER_STUCK_MINUTES).toBe('offerStuckMinutes')
      expect(SETTINGS.find((s) => s.key === 'offerStuckMinutes')).toMatchObject({
        key: 'offerStuckMinutes',
        labelKey: 'settings.labels.offerStuckMinutes',
        kind: 'number',
      })
      expect(labelOf('offerStuckMinutes')).toBe(LABEL_EN)
    })

    it('reads positive numbers, 0, and missing values through the SDK DTO and formFromSettings', () => {
      const dtoTen = InstanceConfigSettingsDtoFromJSON({ offerStuckMinutes: 10 })
      expect(dtoTen.offerStuckMinutes).toBe(10)
      expect(InstanceConfigSettingsDtoToJSON(dtoTen).offerStuckMinutes).toBe(10)
      expect(formFromSettings(dtoTen as never).offerStuckMinutes).toBe('10')

      const dtoZero = InstanceConfigSettingsDtoFromJSON({ offerStuckMinutes: 0 })
      expect(dtoZero.offerStuckMinutes).toBe(0)
      expect(InstanceConfigSettingsDtoToJSON(dtoZero).offerStuckMinutes).toBe(0)
      expect(formFromSettings(dtoZero as never).offerStuckMinutes).toBe('0')

      // Missing key from an older server becomes null in the DTO and '' in the form box.
      const dtoMissing = InstanceConfigSettingsDtoFromJSON({})
      expect(dtoMissing.offerStuckMinutes).toBeNull()
      expect(formFromSettings(dtoMissing as never).offerStuckMinutes).toBe('')
    })

    it('AdminInput ToJSON preserves offerStuckMinutes (including 0) and round-trips through FromJSON', () => {
      // Load-bearing guard: without this line in InstanceConfigSettingsAdminInputToJSON,
      // the SDK drops offerStuckMinutes silently before the PATCH leaves the browser.
      const editedTwenty = { ...savedForm, offerStuckMinutes: '20' }
      const payloadTwenty = savePayload(pendingChanges(savedForm, editedTwenty), editedTwenty, {})
      expect(payloadTwenty).toEqual({ offerStuckMinutes: 20 })
      expect(typeof payloadTwenty.offerStuckMinutes).toBe('number')

      const wireTwenty = InstanceConfigSettingsAdminInputToJSON(payloadTwenty as never)
      expect(wireTwenty.offerStuckMinutes).toBe(20)
      expect(JSON.parse(JSON.stringify(wireTwenty))).toEqual({ offerStuckMinutes: 20 })

      // 0 means never mark stuck and must not be dropped as falsy.
      const editedZero = { ...savedForm, offerStuckMinutes: '0' }
      const payloadZero = savePayload(pendingChanges(savedForm, editedZero), editedZero, {})
      expect(payloadZero).toEqual({ offerStuckMinutes: 0 })
      expect(typeof payloadZero.offerStuckMinutes).toBe('number')

      const wireZero = InstanceConfigSettingsAdminInputToJSON(payloadZero as never)
      expect(wireZero.offerStuckMinutes).toBe(0)
      expect(JSON.parse(JSON.stringify(wireZero))).toEqual({ offerStuckMinutes: 0 })

      // Round-trip through FromJSON -> ToJSON, plus undefined when omitted.
      const parsed = InstanceConfigSettingsAdminInputFromJSON({ offerStuckMinutes: 1440 })
      expect(parsed.offerStuckMinutes).toBe(1440)
      expect(InstanceConfigSettingsAdminInputToJSON(parsed).offerStuckMinutes).toBe(1440)

      const parsedMissing = InstanceConfigSettingsAdminInputFromJSON({})
      expect(parsedMissing.offerStuckMinutes).toBeUndefined()
      expect(InstanceConfigSettingsAdminInputToJSON(parsedMissing).offerStuckMinutes).toBeUndefined()
    })

    it('produces the offerStuck success sentence in English and Greek', () => {
      const changes = [{ key: 'offerStuckMinutes' as const, label: LABEL_EN, from: '10', to: '20' }]
      expect(successMessage(tEn, changes)).toContain(
        'The Dispatch board uses the new stuck offer time at once.'
      )
      expect(successMessage(tEl, changes)).toContain(
        'Ο πίνακας διανομών παίρνει αμέσως τον νέο χρόνο για κολλημένη πρόταση.'
      )
    })

    it('blocks Save when the box is emptied', () => {
      const edited = { ...savedForm, offerStuckMinutes: '' }
      expect(blockers(pendingChanges(savedForm, edited), edited)).toContain(`${LABEL_EN} is empty`)
    })
  })

  describe('InstanceConfigurationPage end-to-end save and refusal flows', () => {
    const mockSetInstanceConfig = jest.fn()

    beforeEach(() => {
      jest.clearAllMocks()
      mockUseGetInstanceConfigOptionsQuery.mockReturnValue({
        data: mockOptions,
        isLoading: false,
      })
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: baseConfigFromServer,
        isLoading: false,
        isFetching: false,
      })
      mockUseSetInstanceConfigMutation.mockReturnValue([
        mockSetInstanceConfig,
        { isLoading: false },
      ])
    })

    it('loads the server value into the box (both positive number and 0)', () => {
      const { unmount } = render(<InstanceConfigurationPage />)
      expect((document.getElementById('offerStuckMinutes') as HTMLInputElement).value).toBe('10')
      unmount()

      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: { ...baseConfigFromServer, offerStuckMinutes: 0 },
        isLoading: false,
        isFetching: false,
      })
      render(<InstanceConfigurationPage />)
      expect((document.getElementById('offerStuckMinutes') as HTMLInputElement).value).toBe('0')
    })

    it('shows an edit in the save bar with its label, saves only offerStuckMinutes as a number (kept by AdminInput ToJSON), and shows the success line', async () => {
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const input = document.getElementById('offerStuckMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '15' } })

      const saveBar = screen.getByTestId('save-bar')
      const item = within(saveBar).getByRole('listitem')
      expect(item).toHaveTextContent(LABEL_EN)
      expect(item).toHaveTextContent(/10.*→.*15/)

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
        const sentArg = mockSetInstanceConfig.mock.calls[0][0]
        expect(sentArg).toEqual({ offerStuckMinutes: 15 })
        expect(typeof sentArg.offerStuckMinutes).toBe('number')
        expect(JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(sentArg)))).toEqual({
          offerStuckMinutes: 15,
        })

        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Saved',
            description: expect.stringContaining(
              'The Dispatch board uses the new stuck offer time at once.'
            ),
          })
        )
      })
    })

    it('saves 0 as the number 0 when disabling stuck offer marking', async () => {
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const input = document.getElementById('offerStuckMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '0' } })
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ offerStuckMinutes: 0 })
        const sentArg = mockSetInstanceConfig.mock.calls[0][0]
        expect(JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(sentArg)))).toEqual({
          offerStuckMinutes: 0,
        })
      })
    })

    it('emptying the box disables Save, names the setting in blockers, and does not call the mutation', () => {
      render(<InstanceConfigurationPage />)

      const input = document.getElementById('offerStuckMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '' } })

      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      expect(saveButton).toHaveAttribute('aria-describedby', 'save-all-blockers')

      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain(`${LABEL_EN} is empty`)

      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    it('shows the server refusal in a destructive toast and keeps the pending change when the server rejects 1441', async () => {
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 400,
            code: 'SETTING_OUT_OF_RANGE',
            params: { setting: 'offerStuckMinutes', min: 0, max: 1440 },
            message: 'offerStuckMinutes must be between 0 and 1440',
          }),
      })

      render(<InstanceConfigurationPage />)

      const input = document.getElementById('offerStuckMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '1441' } })
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ offerStuckMinutes: 1441 })
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Not saved',
            description: expect.stringContaining('offerStuckMinutes'),
            variant: 'destructive',
          })
        )
      })

      const saveBar = screen.getByTestId('save-bar')
      expect(within(saveBar).getByText(LABEL_EN)).toBeInTheDocument()
      expect(within(saveBar).getByText(/1441/)).toBeInTheDocument()
    })
  })
})
