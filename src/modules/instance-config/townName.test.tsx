import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import InstanceConfigurationPage from '../../pages/instance-configuration'
import { InstanceCard } from './cards/SettingsCards'
import {
  EMPTY_FORM,
  SETTINGS,
  TOWN_NAME_MAX_LENGTH,
  blockers as rawBlockers,
  formFromSettings,
  pendingChanges as rawPendingChanges,
  savePayload,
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
import { serverEn } from '@/i18n/resources/en/server'
import { serverEl } from '@/i18n/resources/el/server'
import { createI18n } from '@/i18n/createI18n'
import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from '../../api/configApi'

// What the bar says for each thing that stops Save (spec 0102: a blocker also names its settings).
const blockerTexts = (...args: Parameters<typeof rawBlockers>) => rawBlockers(...args).map((blocker) => blocker.text)

// Mock react-markdown (ESM only), the layout, the map and the toast so the whole settings page renders in Jest.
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

const en = createI18n('en')
const el = createI18n('el')
const tEn = en.t
const tEl = el.t

const LABEL_EN = 'Town name'
const LABEL_EL = 'Όνομα πόλης'
const BLOCKER_EN = 'Town name: at most 60 characters'
const BLOCKER_EL = 'Όνομα πόλης: το πολύ 60 χαρακτήρες'
// The backend's sentences for TOWN_NAME_TOO_LONG (backend src/localization/en.ts and el.ts), word for word.
const REFUSAL_EN = 'The town name can be at most 60 characters.'
const REFUSAL_EL = 'Το όνομα της πόλης μπορεί να έχει έως 60 χαρακτήρες.'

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
  townName: 'Βόλος',
  details: {
    name: 'Volos Co-op Courier',
    link: 'https://volos.courier.coop',
    websocketLink: 'wss://volos.courier.coop/ws',
    imageUrl: 'https://volos.courier.coop/logo.png',
    region: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [22.88, 39.33],
                [23.02, 39.33],
                [23.02, 39.41],
                [22.88, 39.41],
                [22.88, 39.33],
              ],
            ],
          },
          properties: {},
        },
      ],
    },
  },
}

const savedForm: SettingsForm = { ...EMPTY_FORM, name: 'Volos Co-op Courier', townName: 'Βόλος' }

const pendingEn = (saved: SettingsForm | null, edited: SettingsForm) => rawPendingChanges(tEn, 'en', saved, edited)
const pendingEl = (saved: SettingsForm | null, edited: SettingsForm) => rawPendingChanges(tEl, 'el', saved, edited)

// Spec 0072 (AC-6), scope row 236, adminweb half: the "Town name" / «Όνομα πόλης» setting.
describe('townName on Instance configuration (spec 0072, AC-6, row 236)', () => {
  // ---------------------------------------------------------------------------------------------
  // Point 1: the hand edited SDK reads townName from the answer and keeps it when saving.
  // ---------------------------------------------------------------------------------------------
  describe('hand edited SDK (point 1)', () => {
    it('AdminInput ToJSON keeps townName, including the empty text that clears it', () => {
      // Load-bearing: this SDK copies only the fields it lists, so without the line a save drops the town silently.
      expect(InstanceConfigSettingsAdminInputToJSON({ townName: 'Βόλος' } as never)).toEqual(
        expect.objectContaining({ townName: 'Βόλος' })
      )
      const cleared = InstanceConfigSettingsAdminInputToJSON({ townName: '' } as never)
      expect(cleared).toHaveProperty('townName', '')
      expect(JSON.parse(JSON.stringify(cleared))).toEqual({ townName: '' })
    })

    it('AdminInput FromJSON reads townName and round-trips it', () => {
      const parsed = InstanceConfigSettingsAdminInputFromJSON({ townName: 'Βόλος' })
      expect(parsed.townName).toBe('Βόλος')
      expect(InstanceConfigSettingsAdminInputToJSON(parsed).townName).toBe('Βόλος')
      expect(InstanceConfigSettingsAdminInputFromJSON({}).townName).toBeUndefined()
    })

    it('Dto FromJSON reads townName from the answer (null when absent) and ToJSON keeps it', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({ townName: 'Βόλος' })
      expect(dto.townName).toBe('Βόλος')
      expect(InstanceConfigSettingsDtoToJSON(dto).townName).toBe('Βόλος')

      const emptyDto = InstanceConfigSettingsDtoFromJSON({ townName: '' })
      expect(emptyDto.townName).toBe('')

      expect(InstanceConfigSettingsDtoFromJSON({}).townName).toBeNull()
    })
  })

  // ---------------------------------------------------------------------------------------------
  // Point 2: the setting is registered (SETTINGS, ConfigKey) and the answer fills the box.
  // ---------------------------------------------------------------------------------------------
  describe('registration and loading (point 2)', () => {
    it('is a top level text setting in SETTINGS, named townName in the ConfigKey copy', () => {
      expect(ConfigKey.TOWN_NAME).toBe('townName')
      const definition = SETTINGS.find((setting) => setting.key === 'townName')
      expect(definition).toMatchObject({ key: 'townName', labelKey: 'settings.labels.townName', kind: 'text' })
      // Not a detail: it is sent at the top level, never inside `details`.
      expect((definition as { details?: boolean }).details).toBeFalsy()
      expect(TOWN_NAME_MAX_LENGTH).toBe(60)
    })

    it("formFromSettings fills the box from the answer, '' when the answer has none", () => {
      expect(formFromSettings({ townName: 'Βόλος' }).townName).toBe('Βόλος')
      expect(formFromSettings({ townName: null }).townName).toBe('')
      expect(formFromSettings({}).townName).toBe('')
      expect(EMPTY_FORM.townName).toBe('')
      // Through the SDK, as the page reads it.
      expect(formFromSettings(InstanceConfigSettingsDtoFromJSON({ townName: 'Βόλος' }) as never).townName).toBe(
        'Βόλος'
      )
    })
  })

  // ---------------------------------------------------------------------------------------------
  // Point 3: the box on the Instance card, in both languages; the placeholder reads as an example.
  // ---------------------------------------------------------------------------------------------
  describe('InstanceCard box (point 3)', () => {
    function renderCard(
      form: Partial<SettingsForm>,
      opts: { loaded?: boolean; set?: jest.Mock; language?: 'en' | 'el' } = {}
    ) {
      const set = opts.set ?? jest.fn()
      render(
        <I18nextProvider i18n={opts.language === 'el' ? el : en}>
          <InstanceCard
            form={{ ...savedForm, ...form }}
            set={set}
            options={mockOptions as never}
            loaded={opts.loaded ?? true}
            linkLocked={true}
          />
        </I18nextProvider>
      )
      return set
    }

    it('shows the English label, the loaded value, Greek content marking and the English hint', () => {
      renderCard({ townName: 'Βόλος' })
      const input = screen.getByLabelText(LABEL_EN) as HTMLInputElement
      expect(input.id).toBe('townName')
      expect(input.value).toBe('Βόλος')
      expect(input).toHaveAttribute('lang', 'el')
      expect(input).not.toBeDisabled()
      expect(
        screen.getByText(
          'In Greek. Riders see it as the drop off area when no neighbourhood is known. At most 60 characters; empty shows nothing.'
        )
      ).toBeInTheDocument()
    })

    it('shows the Greek label and the Greek hint', () => {
      renderCard({ townName: 'Βόλος' }, { language: 'el' })
      const input = screen.getByLabelText(LABEL_EL) as HTMLInputElement
      expect(input.id).toBe('townName')
      expect(input.value).toBe('Βόλος')
      expect(
        screen.getByText(
          'Στα ελληνικά. Οι διανομείς το βλέπουν ως περιοχή παράδοσης όταν δεν είναι γνωστή η γειτονιά. Έως 60 χαρακτήρες· αν μείνει κενό, δεν φαίνεται τίποτα.'
        )
      ).toBeInTheDocument()
    })

    it('an empty box shows a placeholder that reads as an example («π.χ. Βόλος»), not as a saved town (review ruling)', () => {
      renderCard({ townName: '' })
      const input = screen.getByLabelText(LABEL_EN) as HTMLInputElement
      expect(input.value).toBe('')
      expect(input).toHaveAttribute('placeholder', 'π.χ. Βόλος')
    })

    it('is disabled before the settings load', () => {
      renderCard({ townName: '' }, { loaded: false })
      expect(screen.getByLabelText(LABEL_EN)).toBeDisabled()
    })

    it('writes what is typed under townName only, untrimmed (the box keeps what the person typed)', () => {
      const set = renderCard({ townName: 'Βόλος' })
      fireEvent.change(screen.getByLabelText(LABEL_EN), { target: { value: ' Λάρισα ' } })
      expect(set).toHaveBeenCalledTimes(1)
      expect(set).toHaveBeenCalledWith('townName', ' Λάρισα ')
    })
  })

  // ---------------------------------------------------------------------------------------------
  // Point 4: a changed town shows in the bar and Save sends it trimmed, at the top level only.
  // ---------------------------------------------------------------------------------------------
  describe('change and save (point 4)', () => {
    it('a changed town is one pending change, worded old → new, and spaces alone are no change', () => {
      const edited = { ...savedForm, townName: 'Λάρισα' }
      expect(pendingEn(savedForm, edited)).toEqual([
        { key: 'townName', label: LABEL_EN, from: 'Βόλος', to: 'Λάρισα' },
      ])
      expect(pendingEl(savedForm, edited)).toEqual([
        { key: 'townName', label: LABEL_EL, from: 'Βόλος', to: 'Λάρισα' },
      ])
      expect(pendingEn(savedForm, { ...savedForm, townName: '  Βόλος  ' })).toEqual([])
    })

    it('Save sends only townName, trimmed, at the top level, and the SDK keeps it on the wire', () => {
      const edited = { ...savedForm, townName: '  Λάρισα  ' }
      const payload = savePayload(pendingEn(savedForm, edited), edited, baseConfigFromServer.details)
      expect(payload).toEqual({ townName: 'Λάρισα' })
      expect(JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(payload as never)))).toEqual({
        townName: 'Λάρισα',
      })
    })

    it('a changed instance name still travels inside details, never as a top level name (review)', () => {
      const edited = { ...savedForm, name: '  Volos Riders  ', townName: 'Λάρισα' }
      const payload = savePayload(pendingEn(savedForm, edited), edited, baseConfigFromServer.details)
      expect(payload).not.toHaveProperty('name')
      expect(payload.townName).toBe('Λάρισα')
      expect(payload.details).toEqual(expect.objectContaining({ name: 'Volos Riders' }))
      expect(payload.details).not.toHaveProperty('townName')
    })
  })

  // ---------------------------------------------------------------------------------------------
  // Point 5: clearing the town is allowed, reads "(empty)" in the bar and sends ''.
  // ---------------------------------------------------------------------------------------------
  describe('clearing the town (point 5)', () => {
    it("is not blocked, reads (empty) / (κενό) in the bar and sends ''", () => {
      const edited = { ...savedForm, townName: '   ' }
      const changesEn = pendingEn(savedForm, edited)
      expect(changesEn).toEqual([{ key: 'townName', label: LABEL_EN, from: 'Βόλος', to: '(empty)' }])
      expect(pendingEl(savedForm, edited)).toEqual([
        { key: 'townName', label: LABEL_EL, from: 'Βόλος', to: '(κενό)' },
      ])
      expect(blockerTexts(tEn, changesEn, edited, savedForm)).toEqual([])
      const payload = savePayload(changesEn, edited, baseConfigFromServer.details)
      expect(payload).toEqual({ townName: '' })
      expect(JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(payload as never)))).toEqual({
        townName: '',
      })
    })
  })

  // ---------------------------------------------------------------------------------------------
  // Point 6: over 60 characters, once trimmed and counted as a person sees them, blocks Save.
  // ---------------------------------------------------------------------------------------------
  describe('the 60 character limit (point 6)', () => {
    const blockersOf = (townName: string, t = tEn, pending = pendingEn) => {
      const edited = { ...savedForm, townName }
      return blockerTexts(t, pending(savedForm, edited), edited, savedForm)
    }

    it('61 characters block Save with the sentence, in English and in Greek', () => {
      const town = 'λ'.repeat(61)
      expect(blockersOf(town)).toEqual([BLOCKER_EN])
      expect(blockersOf(town, tEl, pendingEl)).toEqual([BLOCKER_EL])
    })

    it('60 Greek letters with spaces around them pass (trimmed first)', () => {
      expect(blockersOf(`   ${'λ'.repeat(60)}   `)).toEqual([])
      expect(blockersOf('λ'.repeat(60))).toEqual([])
    })

    it('counts characters as a person sees them, as the backend does: 60 emoji (120 UTF-16 units) pass, 61 block', () => {
      expect(blockersOf('🛵'.repeat(60))).toEqual([])
      expect(blockersOf('🛵'.repeat(61))).toEqual([BLOCKER_EN])
    })

    it('an unchanged town is never blocked, whatever its length', () => {
      const long = 'λ'.repeat(61)
      const saved = { ...savedForm, townName: long }
      const edited = { ...saved }
      expect(blockerTexts(tEn, pendingEn(saved, edited), edited, saved)).toEqual([])
    })
  })

  // ---------------------------------------------------------------------------------------------
  // Point 7: the backend's TOWN_NAME_TOO_LONG, copied word for word, shown in the reader's language.
  // ---------------------------------------------------------------------------------------------
  describe('the backend refusal copied (point 7)', () => {
    it('server.ts holds TOWN_NAME_TOO_LONG word for word as the backend sends it', () => {
      expect(serverEn.server.error.TOWN_NAME_TOO_LONG).toBe(REFUSAL_EN)
      expect(serverEl.server.error.TOWN_NAME_TOO_LONG).toBe(REFUSAL_EL)
    })
  })

  // ---------------------------------------------------------------------------------------------
  // Points 2, 4, 5, 6, 7 through the page the representative uses.
  // ---------------------------------------------------------------------------------------------
  describe('InstanceConfigurationPage', () => {
    const mockSetInstanceConfig = jest.fn()
    let consoleErrorSpy: jest.SpyInstance

    function renderPage(language: 'en' | 'el' = 'en') {
      return render(
        <I18nextProvider i18n={createI18n(language)}>
          <InstanceConfigurationPage />
        </I18nextProvider>
      )
    }
    const townBox = () => document.getElementById('townName') as HTMLInputElement

    beforeEach(() => {
      jest.clearAllMocks()
      consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
      mockUseGetInstanceConfigOptionsQuery.mockReturnValue({ data: mockOptions, isLoading: false })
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

    it("loads the answer's town into the box (point 2)", () => {
      renderPage()
      expect(townBox().value).toBe('Βόλος')
    })

    it('loads an empty box when the answer has no town (point 2)', () => {
      const { townName: _omit, ...withoutTown } = baseConfigFromServer
      mockUseGetInstanceConfigQuery.mockReturnValue({ data: withoutTown, isLoading: false, isFetching: false })
      renderPage()
      expect(townBox().value).toBe('')
      expect(townBox()).toHaveAttribute('placeholder', 'π.χ. Βόλος')
    })

    it('a changed town shows in the bar, and Save sends only it, trimmed (point 4)', async () => {
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      renderPage()

      fireEvent.change(townBox(), { target: { value: '  Λάρισα  ' } })

      const item = within(screen.getByTestId('save-bar')).getByRole('listitem')
      expect(item).toHaveTextContent(LABEL_EN)
      expect(item).toHaveTextContent(/Βόλος.*→.*Λάρισα/)

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1)
      })
      const sent = mockSetInstanceConfig.mock.calls[0][0]
      expect(sent).toEqual({ townName: 'Λάρισα' })
      expect(JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(sent)))).toEqual({
        townName: 'Λάρισα',
      })
    })

    it("clearing the town shows (κενό) in the Greek bar and sends '' (point 5)", async () => {
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      renderPage('el')

      fireEvent.change(townBox(), { target: { value: '' } })

      const item = within(screen.getByTestId('save-bar')).getByRole('listitem')
      expect(item).toHaveTextContent(LABEL_EL)
      expect(item).toHaveTextContent(/Βόλος.*→.*\(κενό\)/)

      const save = screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' })
      expect(save).not.toBeDisabled()
      fireEvent.click(save)

      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ townName: '' })
      })
    })

    it('61 characters turn Save off with the English sentence and send nothing (point 6)', () => {
      renderPage()
      fireEvent.change(townBox(), { target: { value: 'λ'.repeat(61) } })

      const save = screen.getByRole('button', { name: 'Save changes' })
      expect(save).toBeDisabled()
      expect(document.getElementById('save-all-blockers')?.textContent).toContain(BLOCKER_EN)
      fireEvent.click(save)
      expect(mockSetInstanceConfig).not.toHaveBeenCalled()
    })

    it('61 characters turn Save off with the Greek sentence (point 6)', () => {
      renderPage('el')
      fireEvent.change(townBox(), { target: { value: 'λ'.repeat(61) } })

      expect(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' })).toBeDisabled()
      expect(document.getElementById('save-all-blockers')?.textContent).toContain(BLOCKER_EL)
    })

    it('60 Greek letters with spaces around them can be saved, sent trimmed (point 6)', async () => {
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      renderPage()
      fireEvent.change(townBox(), { target: { value: ` ${'λ'.repeat(60)} ` } })

      const save = screen.getByRole('button', { name: 'Save changes' })
      expect(save).not.toBeDisabled()
      fireEvent.click(save)
      await waitFor(() => {
        expect(mockSetInstanceConfig).toHaveBeenCalledWith({ townName: 'λ'.repeat(60) })
      })
    })

    // The backend has the last word: its coded refusal is said in the reader's language.
    function refuseWithTownCode() {
      mockSetInstanceConfig.mockReturnValue({
        unwrap: () =>
          Promise.reject({ statusCode: 400, code: 'TOWN_NAME_TOO_LONG', message: REFUSAL_EN }),
      })
    }

    it("shows the backend's TOWN_NAME_TOO_LONG refusal in Greek on the Greek page (point 7)", async () => {
      refuseWithTownCode()
      renderPage('el')
      fireEvent.change(townBox(), { target: { value: 'Λάρισα' } })
      fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Δεν αποθηκεύτηκε',
          description: REFUSAL_EL,
          variant: 'destructive',
        })
      })
      // The refused change stays in the bar.
      expect(within(screen.getByTestId('save-bar')).getByText(LABEL_EL)).toBeInTheDocument()
    })

    it("shows the backend's TOWN_NAME_TOO_LONG refusal in English on the English page (point 7)", async () => {
      refuseWithTownCode()
      renderPage('en')
      fireEvent.change(townBox(), { target: { value: 'Λάρισα' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: 'Not saved',
          description: REFUSAL_EN,
          variant: 'destructive',
        })
      })
    })
  })
})
