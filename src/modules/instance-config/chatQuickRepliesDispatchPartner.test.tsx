// Row 260 (adminweb half): dispatch's quick replies are kept per audience. A third presets box,
// "Dispatch quick replies to restaurants", edits `chatQuickRepliesDispatchPartner` (the list the backend
// offers in a restaurant's thread); the old box is renamed "to riders". These tests pin each step a new
// setting must pass through: the SDK Dto (reading), the AdminInput serializer (saving, all the way to the
// HTTP body), SETTINGS, formFromSettings, the diff and save payload, the blockers, the toast, the card,
// the page, and the ConfigKey copy.
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import InstanceConfigurationPage from '../../pages/instance-configuration'
import { InstanceCard } from './cards/SettingsCards'
import { settingLabel } from './cards/ChangeHistoryCard'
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
import { ConfigApi } from '../../backend-admin-sdk/src/apis/ConfigApi'
import { Configuration } from '../../backend-admin-sdk/src/runtime'
import { ConfigKey } from '../../shared-types/config'
import { createI18n } from '@/i18n/createI18n'
import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from '../../api/configApi'

// What the bar says for each thing that stops Save (spec 0102: a blocker also names its settings).
const blockerTexts = (...args: Parameters<typeof rawBlockers>) => rawBlockers(...args).map((blocker) => blocker.text)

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

const KEY = 'chatQuickRepliesDispatchPartner' as const

const LABEL_PARTNER_EN = 'Dispatch quick replies to restaurants'
const LABEL_PARTNER_EL = 'Γρήγορες απαντήσεις συντονισμού σε καταστήματα'
const LABEL_RIDERS_EN = 'Dispatch quick replies to riders'
const LABEL_RIDERS_EL = 'Γρήγορες απαντήσεις συντονισμού σε διανομείς'
const PRESETS_SAVED_EN = 'The new quick replies show the next time a conversation is opened.'
const PRESETS_SAVED_EL = 'Οι νέες γρήγορες απαντήσεις εμφανίζονται την επόμενη φορά που ανοίγει μια συνομιλία.'

const riderPresets = [{ el: 'Περίμενε 5 λεπτά', en: 'Wait 5 min' }]
const partnerPresets = [
  { el: 'Ο διανομέας έρχεται', en: 'The rider is on the way' },
  { el: 'Ετοιμάστε την παραγγελία', en: 'Please get the order ready' },
]

const savedForm: SettingsForm = {
  ...EMPTY_FORM,
  chatQuickRepliesDispatch: riderPresets,
  chatQuickRepliesDispatchPartner: partnerPresets,
  chatQuickRepliesCourier: [],
}

const pendingEn = (saved: SettingsForm | null, edited: SettingsForm) => rawPendingChanges(tEn, 'en', saved, edited)
const pendingEl = (saved: SettingsForm | null, edited: SettingsForm) => rawPendingChanges(tEl, 'el', saved, edited)

function createMockResponse(body: unknown, status = 200): Response {
  return {
    status,
    headers: {
      get: (header: string) => (header.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone: function () {
      return this
    },
  } as unknown as Response
}

describe('Row 260 (adminweb): dispatch quick replies to restaurants', () => {
  // Point 1: the SDK Dto reads the new list; an older backend's answer (key missing) reads as null.
  describe('1. SDK Dto reads chatQuickRepliesDispatchPartner', () => {
    it('InstanceConfigSettingsDtoFromJSON keeps the restaurants list apart from the riders list', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        chatQuickRepliesDispatch: riderPresets,
        chatQuickRepliesDispatchPartner: partnerPresets,
      })
      expect(dto.chatQuickRepliesDispatchPartner).toEqual(partnerPresets)
      expect(dto.chatQuickRepliesDispatch).toEqual(riderPresets)
      expect(InstanceConfigSettingsDtoToJSON(dto).chatQuickRepliesDispatchPartner).toEqual(partnerPresets)
    })

    it('an older backend answer without the key reads as null', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({ chatQuickRepliesDispatch: riderPresets })
      expect(dto.chatQuickRepliesDispatchPartner).toBeNull()
    })

    it('GET through the real ConfigApi returns the restaurants list read off the wire', async () => {
      const mockFetch = jest.fn().mockResolvedValueOnce(
        createMockResponse({ chatQuickRepliesDispatch: riderPresets, chatQuickRepliesDispatchPartner: partnerPresets })
      )
      const api = new ConfigApi(new Configuration({ fetchApi: mockFetch, basePath: 'http://localhost:3000' }))
      const answer = await api.getInstanceConfig()
      expect(answer.chatQuickRepliesDispatchPartner).toEqual(partnerPresets)
      expect(formFromSettings(answer as never).chatQuickRepliesDispatchPartner).toEqual(partnerPresets)
    })
  })

  // Point 2: the AdminInput serializer sends the new list; a save really carries it in the HTTP body.
  describe('2. a save really sends chatQuickRepliesDispatchPartner', () => {
    it('InstanceConfigSettingsAdminInputToJSON keeps the list (and FromJSON reads it back)', () => {
      const wire = InstanceConfigSettingsAdminInputToJSON({ chatQuickRepliesDispatchPartner: partnerPresets })
      expect(wire.chatQuickRepliesDispatchPartner).toEqual(partnerPresets)
      expect(JSON.parse(JSON.stringify(wire))).toEqual({ chatQuickRepliesDispatchPartner: partnerPresets })

      const parsed = InstanceConfigSettingsAdminInputFromJSON({ chatQuickRepliesDispatchPartner: partnerPresets })
      expect(parsed.chatQuickRepliesDispatchPartner).toEqual(partnerPresets)
    })

    it('an edit of the third box, through savePayload and the real ConfigApi, puts the list in the POST body', async () => {
      const edited: SettingsForm = {
        ...savedForm,
        chatQuickRepliesDispatchPartner: [...partnerPresets, { el: '  Καθυστέρηση  ', en: '  Running late  ' }],
      }
      const payload = savePayload(pendingEn(savedForm, edited), edited, {})

      const mockFetch = jest.fn().mockResolvedValueOnce(createMockResponse({}))
      const api = new ConfigApi(
        new Configuration({
          fetchApi: mockFetch,
          basePath: 'http://localhost:3000',
          accessToken: () => Promise.resolve('admin-token'),
        })
      )
      await api.setInstanceConfig({ instanceConfigSettingsAdminInput: payload as never })

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, init] = mockFetch.mock.calls[0]
      expect(url).toBe('http://localhost:3000/api/admin/v1/config/instance-config')
      expect(init.method).toBe('POST')
      expect(JSON.parse(init.body)).toEqual({
        chatQuickRepliesDispatchPartner: [...partnerPresets, { el: 'Καθυστέρηση', en: 'Running late' }],
      })
    })
  })

  // Point 3: SETTINGS knows the key (diff, history, save bar), labelled in both languages; the old box is
  // renamed "to riders" in both languages.
  describe('3. SETTINGS and the labels, English and Greek', () => {
    it('declares chatQuickRepliesDispatchPartner as a presets setting with its own label key', () => {
      expect(SETTINGS.find((s) => s.key === KEY)).toEqual({
        key: KEY,
        labelKey: 'settings.labels.chatQuickRepliesDispatchPartner',
        kind: 'presets',
      })
    })

    it('labels the restaurants box and the renamed riders box in English and Greek', () => {
      expect(rawLabelOf(tEn, KEY)).toBe(LABEL_PARTNER_EN)
      expect(rawLabelOf(tEl, KEY)).toBe(LABEL_PARTNER_EL)
      expect(rawLabelOf(tEn, 'chatQuickRepliesDispatch')).toBe(LABEL_RIDERS_EN)
      expect(rawLabelOf(tEl, 'chatQuickRepliesDispatch')).toBe(LABEL_RIDERS_EL)
    })

    it('the change history names a change of the new list by its label (Greek reader gets the Greek name)', () => {
      expect(settingLabel(tEl, 'el', { key: KEY, label: KEY })).toBe(LABEL_PARTNER_EL)
      expect(settingLabel(tEn, 'en', { key: KEY, label: KEY })).toBe(LABEL_PARTNER_EN)
    })
  })

  // Point 4: formFromSettings reads the new list into its own box; an older backend (key missing) gives an
  // empty box and no pending change.
  describe('4. formFromSettings', () => {
    it('reads the restaurants list into its own box, never the riders list', () => {
      const form = formFromSettings({
        chatQuickRepliesDispatch: riderPresets,
        chatQuickRepliesDispatchPartner: partnerPresets,
      })
      expect(form.chatQuickRepliesDispatchPartner).toEqual(partnerPresets)
      expect(form.chatQuickRepliesDispatch).toEqual(riderPresets)
    })

    it('an older backend answer (key missing) gives an empty box and no pending change', () => {
      const saved = formFromSettings({ chatQuickRepliesDispatch: riderPresets })
      expect(saved.chatQuickRepliesDispatchPartner).toEqual([])
      expect(EMPTY_FORM.chatQuickRepliesDispatchPartner).toEqual([])
      expect(pendingEn(saved, { ...saved })).toEqual([])
      // And it is not sent on a save of something else.
      const edited = { ...saved, chatQuickRepliesDispatch: [...riderPresets, { el: 'Ναι', en: 'Yes' }] }
      expect(savePayload(pendingEn(saved, edited), edited, {})).not.toHaveProperty(KEY)
    })
  })

  // Point 5: editing the third box is one pending change, labelled "to restaurants", sending only that key;
  // editing the riders box never sends the restaurants list.
  describe('5. pendingChanges and savePayload keep the two dispatch lists apart', () => {
    it('editing the restaurants box shows one change with the "to restaurants" label and sends only that key', () => {
      const edited: SettingsForm = {
        ...savedForm,
        chatQuickRepliesDispatchPartner: [{ el: 'Έρχεται', en: 'Coming' }],
      }
      const changes = pendingEn(savedForm, edited)
      expect(changes).toHaveLength(1)
      expect(changes[0]?.key).toBe(KEY)
      expect(changes[0]?.label).toBe(LABEL_PARTNER_EN)
      expect(changes[0]?.from).toBe('The rider is on the way · Please get the order ready')
      expect(changes[0]?.to).toBe('Coming')

      const changesEl = pendingEl(savedForm, edited)
      expect(changesEl[0]?.label).toBe(LABEL_PARTNER_EL)
      expect(changesEl[0]?.to).toBe('Έρχεται')

      expect(savePayload(changes, edited, {})).toEqual({ [KEY]: [{ el: 'Έρχεται', en: 'Coming' }] })
    })

    it('editing the riders box sends only the riders list', () => {
      const edited: SettingsForm = {
        ...savedForm,
        chatQuickRepliesDispatch: [{ el: 'Πάρε τηλέφωνο', en: 'Call us' }],
      }
      const changes = pendingEn(savedForm, edited)
      expect(changes.map((c) => c.key)).toEqual(['chatQuickRepliesDispatch'])
      expect(savePayload(changes, edited, {})).toEqual({
        chatQuickRepliesDispatch: [{ el: 'Πάρε τηλέφωνο', en: 'Call us' }],
      })
    })
  })

  // Point 6: the restaurants list has the same limits as the other lists (8 entries, 100 characters, both
  // languages for a new or changed preset), each blocker naming it, in English and Greek.
  describe('6. blockers name the restaurants list', () => {
    const nine = Array.from({ length: 9 }, (_, i) => ({ el: `Φράση ${i + 1}`, en: `Preset ${i + 1}` }))
    const long = 'a'.repeat(101)

    it('more than 8 presets', () => {
      const edited = { ...savedForm, chatQuickRepliesDispatchPartner: nine }
      expect(blockerTexts(tEn, pendingEn(savedForm, edited), edited, savedForm)).toContain(
        `${LABEL_PARTNER_EN}: at most 8 presets`
      )
      expect(blockerTexts(tEl, pendingEl(savedForm, edited), edited, savedForm)).toContain(
        `${LABEL_PARTNER_EL}: το πολύ 8 φράσεις`
      )
    })

    it('a preset over 100 characters', () => {
      const edited = { ...savedForm, chatQuickRepliesDispatchPartner: [{ el: long, en: 'ok' }] }
      expect(blockerTexts(tEn, pendingEn(savedForm, edited), edited, savedForm)).toContain(
        `${LABEL_PARTNER_EN}: each at most 100 characters`
      )
      expect(blockerTexts(tEl, pendingEl(savedForm, edited), edited, savedForm)).toContain(
        `${LABEL_PARTNER_EL}: η καθεμία το πολύ 100 χαρακτήρες`
      )
    })

    it('a new preset with only one language', () => {
      const edited = {
        ...savedForm,
        chatQuickRepliesDispatchPartner: [...partnerPresets, { el: 'Μόνο ελληνικά', en: '' }],
      }
      expect(blockerTexts(tEn, pendingEn(savedForm, edited), edited, savedForm)).toContain(
        `${LABEL_PARTNER_EN}: fill in both the Greek and the English of each new or changed preset`
      )
      expect(blockerTexts(tEl, pendingEl(savedForm, edited), edited, savedForm)).toContain(
        `${LABEL_PARTNER_EL}: συμπληρώστε και τα ελληνικά και τα αγγλικά σε κάθε νέα ή αλλαγμένη φράση`
      )
    })

    it('exactly 8 presets of 100 characters is allowed', () => {
      const eight = Array.from({ length: 8 }, (_, i) => ({ el: 'α'.repeat(100), en: `Preset ${i}` }))
      const edited = { ...savedForm, chatQuickRepliesDispatchPartner: eight }
      expect(blockerTexts(tEn, pendingEn(savedForm, edited), edited, savedForm)).toEqual([])
    })
  })

  // Point 7: saving the restaurants list alone shows the presets sentence, English and Greek.
  describe('7. the success sentence', () => {
    it('a change of only the restaurants list says when the new quick replies show', () => {
      const changes = [{ key: KEY, label: LABEL_PARTNER_EN, from: 'a', to: 'b' }]
      expect(successMessage(tEn, changes)).toContain(PRESETS_SAVED_EN)
      expect(successMessage(tEl, changes)).toContain(PRESETS_SAVED_EL)
    })
  })

  // Point 8: the card shows a third box, labelled and explained in both languages, bound to its own key.
  describe('8. InstanceCard shows the third box', () => {
    function renderCard(
      form: SettingsForm,
      opts: { language?: 'en' | 'el'; set?: jest.Mock; loaded?: boolean } = {}
    ) {
      const set = opts.set ?? jest.fn()
      render(
        <I18nextProvider i18n={opts.language === 'el' ? el : en}>
          <InstanceCard
            form={form}
            saved={savedForm}
            set={set}
            options={{} as never}
            loaded={opts.loaded ?? true}
            linkLocked={true}
          />
        </I18nextProvider>
      )
      return set
    }

    it('English: the restaurants box with its label, help, and the saved list; the riders box renamed', () => {
      renderCard(savedForm)

      const group = screen.getByRole('group', { name: LABEL_PARTNER_EN })
      expect(within(group).getByLabelText('English, preset 1')).toHaveValue('The rider is on the way')
      expect(within(group).getByLabelText('Greek, preset 2')).toHaveValue('Ετοιμάστε την παραγγελία')
      expect(screen.getByText(/The presets dispatch sees on Messages in a restaurant.s thread\./)).toBeInTheDocument()

      const riders = screen.getByRole('group', { name: LABEL_RIDERS_EN })
      expect(within(riders).getByLabelText('English, preset 1')).toHaveValue('Wait 5 min')
      expect(screen.getByText(/The presets dispatch sees on Messages in a rider.s thread\./)).toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Dispatch quick replies' })).toBeNull()
    })

    it('Greek: the restaurants box with its Greek label and help; the riders box renamed', () => {
      renderCard(savedForm, { language: 'el' })

      const group = screen.getByRole('group', { name: LABEL_PARTNER_EL })
      expect(within(group).getAllByRole('textbox')).toHaveLength(4)
      expect(screen.getByText(/σε συνομιλία με κατάστημα\./)).toBeInTheDocument()

      expect(screen.getByRole('group', { name: LABEL_RIDERS_EL })).toBeInTheDocument()
      expect(screen.getByText(/σε συνομιλία με διανομέα\./)).toBeInTheDocument()
    })

    it('typing in the restaurants box writes under chatQuickRepliesDispatchPartner only', () => {
      const set = renderCard(savedForm)
      const group = screen.getByRole('group', { name: LABEL_PARTNER_EN })
      fireEvent.change(within(group).getByLabelText('English, preset 2'), { target: { value: 'Order ready?' } })

      expect(set).toHaveBeenCalledTimes(1)
      expect(set).toHaveBeenCalledWith(KEY, [
        partnerPresets[0],
        { el: 'Ετοιμάστε την παραγγελία', en: 'Order ready?' },
      ])
    })

    it('an empty restaurants list shows "No presets yet." and the box is disabled before settings load', () => {
      renderCard({ ...savedForm, chatQuickRepliesDispatchPartner: [] }, { loaded: false })
      const group = screen.getByRole('group', { name: LABEL_PARTNER_EN })
      expect(within(group).getByText('No presets yet.')).toBeInTheDocument()
      expect(within(group).getByRole('button', { name: 'Add preset' })).toBeDisabled()
    })
  })

  // Point 9: the page, end to end: the server's list in the box, an edit in the save bar, a save that sends
  // only the restaurants list; an older backend leaves an empty box and nothing to save.
  describe('9. InstanceConfigurationPage', () => {
    const mockSetInstanceConfig = jest.fn()
    const baseConfigFromServer = {
      details: { name: 'Volos Co-op Courier', link: 'https://volos.courier.coop' },
      chatQuickRepliesDispatch: riderPresets,
      chatQuickRepliesDispatchPartner: partnerPresets,
      chatQuickRepliesCourier: [],
      chatRetentionDays: 90,
    }

    beforeEach(() => {
      jest.clearAllMocks()
      mockUseGetInstanceConfigOptionsQuery.mockReturnValue({ data: {}, isLoading: false })
      mockUseGetInstanceConfigQuery.mockReturnValue({ data: baseConfigFromServer, isLoading: false, isFetching: false })
      mockUseSetInstanceConfigMutation.mockReturnValue([mockSetInstanceConfig, { isLoading: false }])
    })

    it('loads the restaurants list into its box, saves only that key, and shows the presets sentence', async () => {
      mockSetInstanceConfig.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      render(<InstanceConfigurationPage />)

      const group = screen.getByRole('group', { name: LABEL_PARTNER_EN })
      const second = within(group).getByLabelText('English, preset 2') as HTMLInputElement
      expect(second.value).toBe('Please get the order ready')
      fireEvent.change(second, { target: { value: 'Is the order ready?' } })

      const saveBar = screen.getByTestId('save-bar')
      const items = within(saveBar).getAllByRole('listitem')
      expect(items).toHaveLength(1)
      expect(items[0]).toHaveTextContent(LABEL_PARTNER_EN)
      expect(items[0]).toHaveTextContent('Is the order ready?')

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

      await waitFor(() => expect(mockSetInstanceConfig).toHaveBeenCalledTimes(1))
      const sent = mockSetInstanceConfig.mock.calls[0][0]
      const expected = {
        chatQuickRepliesDispatchPartner: [partnerPresets[0], { el: 'Ετοιμάστε την παραγγελία', en: 'Is the order ready?' }],
      }
      expect(sent).toEqual(expected)
      // What the SDK would put on the wire for that argument.
      expect(JSON.parse(JSON.stringify(InstanceConfigSettingsAdminInputToJSON(sent)))).toEqual(expected)
      await waitFor(() =>
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'Saved', description: expect.stringContaining(PRESETS_SAVED_EN) })
        )
      )
    })

    it('an older backend answer (no key) shows an empty restaurants box and nothing to save', () => {
      const { chatQuickRepliesDispatchPartner: _dropped, ...older } = baseConfigFromServer
      mockUseGetInstanceConfigQuery.mockReturnValue({ data: older, isLoading: false, isFetching: false })
      render(<InstanceConfigurationPage />)

      const group = screen.getByRole('group', { name: LABEL_PARTNER_EN })
      expect(within(group).getByText('No presets yet.')).toBeInTheDocument()
      expect(screen.queryByTestId('save-bar')).toBeNull()
    })
  })

  // Point 10: the ConfigKey copy names the new key (backend-types.test.ts compares the whole enum with the
  // backend's both ways).
  describe('10. ConfigKey copy', () => {
    it('CHAT_QUICK_REPLIES_DISPATCH_PARTNER is chatQuickRepliesDispatchPartner', () => {
      expect(ConfigKey.CHAT_QUICK_REPLIES_DISPATCH_PARTNER).toBe('chatQuickRepliesDispatchPartner')
    })
  })
})
