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

const en = createI18n('en')
const el = createI18n('el')
const tEn = en.t
const tEl = el.t

const labelOf = (key: any) => rawLabelOf(tEn, key)
const pendingChanges = (saved: SettingsForm | null, edited: SettingsForm) =>
  rawPendingChanges(tEn, 'en', saved, edited)
const blockers = (changes: any[], edited: SettingsForm) => rawBlockers(tEn, changes, edited).map((blocker) => blocker.text)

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
  details: {
    name: 'Volos Co-op Courier',
    link: 'https://volos.courier.coop',
  },
}

// Spec 0066 (row 209, AC-2): `positionMaxAgeMinutes` is a co-op setting on Instance configuration.
// 0 switches it off, otherwise 5 to 60 minutes.
describe('positionMaxAgeMinutes on Instance configuration (spec 0066, AC-2)', () => {
  const LABEL_EN = 'Position max age (minutes)'
  const LABEL_EL = 'Μέγιστη ηλικία θέσης (λεπτά)'

  const savedForm: SettingsForm = {
    ...EMPTY_FORM,
    maxAssignmentDistance: '20',
    maxDriftDistance: '5',
    arrivalRadiusMetres: '50',
    positionMaxAgeMinutes: '0',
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

    it('renders the number box with its label, loaded value, and bounds 0 to 60', () => {
      renderMatchingCard({ positionMaxAgeMinutes: '10' })

      const input = screen.getByLabelText(LABEL_EN) as HTMLInputElement
      expect(input.id).toBe('positionMaxAgeMinutes')
      expect(input.type).toBe('number')
      expect(input.value).toBe('10')
      expect(input).toHaveAttribute('min', '0')
      expect(input).toHaveAttribute('max', '60')
      expect(input).not.toBeDisabled()
    })

    it('shows 0 as "0" rather than an empty box', () => {
      renderMatchingCard({ positionMaxAgeMinutes: '0' })
      expect((screen.getByLabelText(LABEL_EN) as HTMLInputElement).value).toBe('0')
    })

    it('is disabled before settings load', () => {
      renderMatchingCard({ positionMaxAgeMinutes: '' }, { loaded: false })
      expect(screen.getByLabelText(LABEL_EN)).toBeDisabled()
    })

    it('writes a typed value under positionMaxAgeMinutes only', () => {
      const set = renderMatchingCard({ positionMaxAgeMinutes: '0' })

      fireEvent.change(screen.getByLabelText(LABEL_EN), { target: { value: '15' } })

      expect(set).toHaveBeenCalledTimes(1)
      expect(set).toHaveBeenCalledWith('positionMaxAgeMinutes', '15')
    })

    // Spec 0078 (decision 46.55, M2): with the check off, an erased position still keeps the rider out of automatic offers.
    it.each([
      ['en' as const, 'that rider gets no automatic offers until the phone reports again'],
      ['el' as const, 'ο διανομέας δεν παίρνει αυτόματες προτάσεις ώσπου το κινητό να στείλει ξανά θέση'],
    ])('%s: says what 0 does not change', (language, words) => {
      renderMatchingCard({ positionMaxAgeMinutes: '0' }, { language })
      const help = screen.getByText(/Offers skip a rider whose phone|Οι προτάσεις παραλείπουν διανομέα/)
      expect(help.textContent).toContain(words)
    })

    it('shows the English help sentence stating what 0 means, the 5 to 60 range, and suggested 10', () => {
      renderMatchingCard({ positionMaxAgeMinutes: '0' }, { language: 'en' })

      const help = screen.getByText(/Offers skip a rider whose phone has sent no position for this many minutes\./)
      expect(help).toBeInTheDocument()
      expect(help.textContent).toContain('0 switches this off')
      expect(help.textContent).toContain('5 to 60')
      expect(help.textContent).toContain('Suggested: 10')
    })

    it('shows the Greek label and help sentence stating what 0 means, 5 to 60, and suggested 10', () => {
      renderMatchingCard({ positionMaxAgeMinutes: '10' }, { language: 'el' })

      const input = screen.getByLabelText(LABEL_EL) as HTMLInputElement
      expect(input.id).toBe('positionMaxAgeMinutes')
      expect(input.value).toBe('10')

      const help = screen.getByText(/Οι προτάσεις παραλείπουν διανομέα/)
      expect(help).toBeInTheDocument()
      expect(help.textContent).toContain('Το 0 το κλείνει')
      expect(help.textContent).toContain('5 έως 60')
      expect(help.textContent).toContain('Προτείνεται: 10')
    })
  })

  describe('settingsDiff, ConfigKey and SDK serialization', () => {
    it('registers positionMaxAgeMinutes in SETTINGS and ConfigKey', () => {
      expect(ConfigKey.POSITION_MAX_AGE_MINUTES).toBe('positionMaxAgeMinutes')
      expect(SETTINGS.find((s) => s.key === 'positionMaxAgeMinutes')).toMatchObject({
        key: 'positionMaxAgeMinutes',
        labelKey: 'settings.labels.positionMaxAgeMinutes',
        kind: 'number',
      })
      expect(labelOf('positionMaxAgeMinutes')).toBe(LABEL_EN)
    })

    it('reads positive numbers, 0, and missing values through the SDK DTO and formFromSettings', () => {
      const dtoTen = InstanceConfigSettingsDtoFromJSON({ positionMaxAgeMinutes: 10 })
      expect(dtoTen.positionMaxAgeMinutes).toBe(10)
      expect(InstanceConfigSettingsDtoToJSON(dtoTen).positionMaxAgeMinutes).toBe(10)
      expect(formFromSettings(dtoTen as never).positionMaxAgeMinutes).toBe('10')

      const dtoZero = InstanceConfigSettingsDtoFromJSON({ positionMaxAgeMinutes: 0 })
      expect(dtoZero.positionMaxAgeMinutes).toBe(0)
      expect(InstanceConfigSettingsDtoToJSON(dtoZero).positionMaxAgeMinutes).toBe(0)
      expect(formFromSettings(dtoZero as never).positionMaxAgeMinutes).toBe('0')

      // Missing key from an older server becomes null in the DTO and '' in the form box.
      const dtoMissing = InstanceConfigSettingsDtoFromJSON({})
      expect(dtoMissing.positionMaxAgeMinutes).toBeNull()
      expect(formFromSettings(dtoMissing as never).positionMaxAgeMinutes).toBe('')
    })

    it('AdminInput ToJSON preserves positionMaxAgeMinutes (including 0) and round-trips through FromJSON', () => {
      // Load-bearing guard: without this line in InstanceConfigSettingsAdminInputToJSON,
      // the SDK drops positionMaxAgeMinutes silently before the PATCH leaves the browser.
      const editedTen = { ...savedForm, positionMaxAgeMinutes: '10' }
      const payloadTen = savePayload(pendingChanges(savedForm, editedTen), editedTen, {})
      expect(payloadTen).toEqual({ positionMaxAgeMinutes: 10 })
      expect(typeof payloadTen.positionMaxAgeMinutes).toBe('number')

      const wireTen = InstanceConfigSettingsAdminInputToJSON(payloadTen as never)
      expect(wireTen.positionMaxAgeMinutes).toBe(10)
      expect(JSON.parse(JSON.stringify(wireTen))).toEqual({ positionMaxAgeMinutes: 10 })

      // 0 switches the check off and must not be dropped as falsy.
      const fromTen = { ...savedForm, positionMaxAgeMinutes: '10' }
      const editedZero = { ...savedForm, positionMaxAgeMinutes: '0' }
      const payloadZero = savePayload(pendingChanges(fromTen, editedZero), editedZero, {})
      expect(payloadZero).toEqual({ positionMaxAgeMinutes: 0 })
      expect(typeof payloadZero.positionMaxAgeMinutes).toBe('number')

      const wireZero = InstanceConfigSettingsAdminInputToJSON(payloadZero as never)
      expect(wireZero.positionMaxAgeMinutes).toBe(0)
      expect(JSON.parse(JSON.stringify(wireZero))).toEqual({ positionMaxAgeMinutes: 0 })

      // Round-trip through FromJSON -> ToJSON, plus undefined when omitted.
      const parsed = InstanceConfigSettingsAdminInputFromJSON({ positionMaxAgeMinutes: 60 })
      expect(parsed.positionMaxAgeMinutes).toBe(60)
      expect(InstanceConfigSettingsAdminInputToJSON(parsed).positionMaxAgeMinutes).toBe(60)

      const parsedMissing = InstanceConfigSettingsAdminInputFromJSON({})
      expect(parsedMissing.positionMaxAgeMinutes).toBeUndefined()
      expect(InstanceConfigSettingsAdminInputToJSON(parsedMissing).positionMaxAgeMinutes).toBeUndefined()
    })

    it('produces the positionMaxAge success sentence in English and Greek', () => {
      const changes = [{ key: 'positionMaxAgeMinutes' as const, label: LABEL_EN, from: '0', to: '10' }]
      expect(successMessage(tEn, changes)).toContain(
        'Offers and quotes use the new position age at once.'
      )
      expect(successMessage(tEl, changes)).toContain(
        'Οι προτάσεις και οι τιμές παίρνουν αμέσως τη νέα ηλικία θέσης.'
      )
    })

    it('blocks Save when the box is emptied', () => {
      const edited = { ...savedForm, positionMaxAgeMinutes: '' }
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

    it('loads the server value into the box (both 0 and a positive number)', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: { ...baseConfigFromServer, positionMaxAgeMinutes: 12 },
        isLoading: false,
        isFetching: false,
      })

      const { unmount } = render(<InstanceConfigurationPage />)
      expect((document.getElementById('positionMaxAgeMinutes') as HTMLInputElement).value).toBe('12')
      unmount()

      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: { ...baseConfigFromServer, positionMaxAgeMinutes: 0 },
        isLoading: false,
        isFetching: false,
      })
      render(<InstanceConfigurationPage />)
      expect((document.getElementById('positionMaxAgeMinutes') as HTMLInputElement).value).toBe('0')
    })

    it('shows an edit in the save bar with its label, saves only positionMaxAgeMinutes as a number (kept by AdminInput ToJSON), and shows the success line', async () => {
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const input = document.getElementById('positionMaxAgeMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '10' } })

      // Pending change appears in the save bar with its label and old -> new values.
      const saveBar = screen.getByTestId('save-bar')
      const item = within(saveBar).getByRole('listitem')
      expect(item).toHaveTextContent(LABEL_EN)
      expect(item).toHaveTextContent(/0.*→.*10/)

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
        const sentArg = mockSetInstanceConfig.mock.calls[0][0]
        // Sends ONLY positionMaxAgeMinutes as a number.
        expect(sentArg).toEqual({ positionMaxAgeMinutes: 10 })
        expect(typeof sentArg.positionMaxAgeMinutes).toBe('number')
        // Verify the SDK serializer does not strip it on the wire.
        expect(JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(sentArg)))).toEqual({
          positionMaxAgeMinutes: 10,
        })

        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Saved',
            description: expect.stringContaining(
              'Offers and quotes use the new position age at once.'
            ),
          })
        )
      })
    })

    it('saves 0 as the number 0 when switching the check off', async () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: { ...baseConfigFromServer, positionMaxAgeMinutes: 10 },
        isLoading: false,
        isFetching: false,
      })
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })

      render(<InstanceConfigurationPage />)

      const input = document.getElementById('positionMaxAgeMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '0' } })
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ positionMaxAgeMinutes: 0 })
        const sentArg = mockSetInstanceConfig.mock.calls[0][0]
        expect(JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(sentArg)))).toEqual({
          positionMaxAgeMinutes: 0,
        })
      })
    })

    it('emptying the box disables Save, names the setting in blockers, and does not call the mutation', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: { ...baseConfigFromServer, positionMaxAgeMinutes: 10 },
        isLoading: false,
        isFetching: false,
      })

      render(<InstanceConfigurationPage />)

      const input = document.getElementById('positionMaxAgeMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '' } })

      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      expect(saveButton).toHaveAttribute('aria-describedby', 'save-all-blockers')

      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain(`${LABEL_EN} is empty`)

      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    it('refuses 1 to 4 before saving, naming the off switch (row 252)', () => {
      render(<InstanceConfigurationPage />)

      const input = document.getElementById('positionMaxAgeMinutes') as HTMLInputElement
      fireEvent.change(input, { target: { value: '3' } })

      // Row 252: the page refuses it before saving, under the box and in the bar.
      const sentence = `${LABEL_EN} must be 5 or more, or 0 to switch the position age check off`
      const blockersContainer = document.getElementById('save-all-blockers')
      expect(blockersContainer?.textContent).toContain(sentence)
      const field = input.closest('[data-slot="field"]') as HTMLElement
      expect(field.querySelector('[data-slot="field-error"]')?.textContent).toBe(sentence)
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      expect(saveButton).toBeDisabled()
      fireEvent.click(saveButton)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })
  })
})
