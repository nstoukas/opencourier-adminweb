// Row 399: settings never lose or overwrite a change silently. Each save sends the stamp of the settings the page
// started from, a refused one keeps the edits, one save runs at a time, and leaving with something unsaved asks first.
// Row 389: the payout policy and public page saves name a refused setting as the page does.
import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import InstanceConfigurationPage from '../../pages/instance-configuration'
import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from '../../api/configApi'
import { createI18n } from '@/i18n/createI18n'
import { InstanceConfigSettingsAdminInputToJSON } from '@/backend-admin-sdk/src/models/InstanceConfigSettingsAdminInput'

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))
jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

// The router's events, so a test can say "the reader is leaving" as Next does, with routeChangeStart.
const mockHandlers = new Set<(url: string) => void>()
const mockPush = jest.fn()
jest.mock('next/router', () => {
  const router = {
    push: (...args: unknown[]) => mockPush(...args),
    events: {
      on: (name: string, handler: (url: string) => void) => {
        if (name === 'routeChangeStart') mockHandlers.add(handler)
      },
      off: (name: string, handler: (url: string) => void) => {
        if (name === 'routeChangeStart') mockHandlers.delete(handler)
      },
    },
  }
  return { useRouter: () => router }
})
jest.mock('next/dynamic', () => () => () => <div>Map</div>)

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => ({
  ...jest.requireActual('../../admin-web-components'),
  useToast: () => ({ toast: mockToast }),
}))
jest.mock('../../api/configApi', () => ({
  useGetInstanceConfigOptionsQuery: jest.fn(),
  useGetInstanceConfigQuery: jest.fn(),
  useSetInstanceConfigMutation: jest.fn(),
}))
jest.mock('../../api/removalRequestApi', () => ({
  useGetRemovalReasonsQuery: () => ({ data: [], isLoading: false, isError: false }),
  useCreateRemovalReasonMutation: () => [jest.fn(), { isLoading: false }],
  useUpdateRemovalReasonMutation: () => [jest.fn(), { isLoading: false }],
  useRemoveRemovalReasonMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../../api/reviewRequestApi', () => ({
  useGetSettingChangesQuery: () => ({
    currentData: { data: [], pagination: { currentPage: 1, totalPages: 1, totalItems: 0 } },
    isFetching: false,
    refetch: jest.fn(),
  }),
}))

const SETTINGS_PATH = '/instance-configuration'
const STAMP = '2026-12-01T10:00:00.000Z'
const NEWER = '2026-12-02T11:00:00.000Z'

const options = {
  courierMatcherType: ['NEAREST_COURIER'],
  quoteCalculationType: ['BY_DISTANCE'],
  geoCalculationType: ['HAVERSINE'],
  deliveryDurationCalculationType: ['SIMPLE'],
  courierCompensationCalculationType: ['FROM_QUOTE_FROM'],
  defaultDietaryRestrictions: ['NONE'],
  distanceUnit: ['KILOMETERS'],
  currency: ['EUR'],
}

const config = {
  updatedAt: STAMP,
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
  reassignmentPayoutPolicies: { FULL_COMPENSATION: 100 },
  reassignmentPayoutDefaultPolicy: 'FULL_COMPENSATION',
  details: { name: 'Volos Co-op', link: 'https://volos.courier.coop' },
}

// What the settings question answers; `serve` changes it and `redraw` shows it, as a refetch would.
let answer: { data: typeof config; isFetching: boolean }
const save = jest.fn()
const accept = () => save.mockReturnValue({ unwrap: () => Promise.resolve({}) })
const refuse = (body: Record<string, unknown>) =>
  save.mockReturnValue({ unwrap: () => Promise.reject({ statusCode: 409, message: 'raw server English', ...body }) })
const hold = () => save.mockReturnValue({ unwrap: () => new Promise(() => {}) })

let language: 'en' | 'el'
let i18n: ReturnType<typeof createI18n>
let redraw: () => void
let unmount: () => void

function show(lang: 'en' | 'el' = 'en', section = '') {
  window.history.replaceState(null, '', `${SETTINGS_PATH}${section}`)
  language = lang
  i18n = createI18n(language)
  const page = () => (
    <I18nextProvider i18n={i18n}>
      <InstanceConfigurationPage />
    </I18nextProvider>
  )
  const view = render(page())
  redraw = () => view.rerender(page())
  unmount = view.unmount
}

const serve = (over: Partial<typeof config>, isFetching = false) => {
  answer = { data: { ...answer.data, ...over }, isFetching }
  redraw()
}

const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, value: string) => fireEvent.change(box(id), { target: { value } })
const bar = () => screen.queryByTestId('save-bar') as HTMLElement
const barSave = () => within(bar()).getByRole('button', { name: i18n.t('common.saveChanges') })
const policySave = () => screen.getByRole('button', { name: i18n.t('settings.payoutPolicies.save'), hidden: true })
const changePolicy = () =>
  fireEvent.change(screen.getByDisplayValue('100'), { target: { value: '80' } })
const openRules = () => fireEvent.click(document.getElementById('edit-page-rules') as HTMLElement)
const draft = (value: string) => fireEvent.change(box('public-page-content'), { target: { value } })
const pageSave = () =>
  within(box('public-page-content').closest('.grid')!.parentElement!).getByRole('button', {
    name: i18n.t('common.save'),
    hidden: true,
  })

beforeEach(() => {
  jest.clearAllMocks()
  mockHandlers.clear()
  jest.spyOn(console, 'error').mockImplementation(() => {})
  answer = { data: config, isFetching: false }
  ;(useGetInstanceConfigOptionsQuery as jest.Mock).mockReturnValue({ data: options })
  ;(useGetInstanceConfigQuery as jest.Mock).mockImplementation(() => answer)
  ;(useSetInstanceConfigMutation as jest.Mock).mockReturnValue([save, {}])
  accept()
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('the SDK carries the stamp (row 399)', () => {
  it.each([STAMP, null])('ToJSON keeps %s', (basedOnUpdatedAt) => {
    expect(InstanceConfigSettingsAdminInputToJSON({ basedOnUpdatedAt } as never)).toMatchObject({ basedOnUpdatedAt })
  })

  it('leaves it out of the request when there is none', () => {
    expect(JSON.stringify(InstanceConfigSettingsAdminInputToJSON({} as never))).not.toContain('basedOnUpdatedAt')
  })
})

describe('every save says which settings it started from (row 399)', () => {
  const saves: [string, () => void][] = [
    ['the save bar', () => (type('reviewAnswerDays', '9'), fireEvent.click(barSave()))],
    ['the payout policies', () => (changePolicy(), void fireEvent.click(policySave()))],
    ['a public page', () => (openRules(), draft('Ride safe.'), void fireEvent.click(pageSave()))],
  ]

  it.each(saves)('%s sends the stamp last received, and the newer one after a refetch', async (_name, act_) => {
    show()
    act_()
    await act(() => Promise.resolve())
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ basedOnUpdatedAt: STAMP }))
    unmount()

    save.mockClear()
    show()
    serve({ updatedAt: NEWER })
    act_()
    await act(() => Promise.resolve())
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ basedOnUpdatedAt: NEWER }))
  })
})

describe('a save over newer settings is refused and nothing is lost (row 399)', () => {
  it.each(['en', 'el'] as const)('%s', async (lang) => {
    show(lang)
    const sentence = i18n.t('server.error.SETTINGS_CHANGED')
    expect(sentence).not.toContain('server.error')
    if (lang === 'el') expect(sentence).toMatch(/[Α-Ωα-ω]/)
    refuse({ code: 'SETTINGS_CHANGED' })
    type('reviewAnswerDays', '9')
    await act(() => Promise.resolve(void fireEvent.click(barSave())))

    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ description: sentence, variant: 'destructive' }))
    expect(within(bar()).getByRole('alert')).toHaveTextContent(sentence)

    // A colleague's value arrives with the refetch: the edit stays, and only the old value moves.
    serve({ reviewAnswerDays: 8, updatedAt: NEWER })
    expect(box('reviewAnswerDays').value).toBe('9')
    expect(within(bar()).getByRole('listitem')).toHaveTextContent(/8.*9/)

    accept()
    await act(() => Promise.resolve(void fireEvent.click(barSave())))
    expect(save).toHaveBeenLastCalledWith({ reviewAnswerDays: 9, basedOnUpdatedAt: NEWER })
  })

  it('Discard then shows the colleague’s value', async () => {
    show()
    refuse({ code: 'SETTINGS_CHANGED' })
    type('reviewAnswerDays', '9')
    await act(() => Promise.resolve(void fireEvent.click(barSave())))
    serve({ reviewAnswerDays: 8, updatedAt: NEWER })
    fireEvent.click(within(bar()).getByRole('button', { name: i18n.t('settings.bar.discard') }))

    expect(box('reviewAnswerDays').value).toBe('8')
  })
})

describe('one save at a time (row 399)', () => {
  const ready = () => {
    show()
    type('reviewAnswerDays', '9')
    changePolicy()
    openRules()
    draft('Ride safe.')
  }

  // The three buttons, found before any of them changes its own words to "Saving…".
  const buttons = () => ({ bar: barSave(), policies: policySave(), page: pageSave() })

  it.each(['bar', 'policies', 'page'] as const)('while %s saves, the other two cannot be sent', async (pressed) => {
    ready()
    hold()
    const all = buttons()
    await act(() => Promise.resolve(void fireEvent.click(all[pressed])))
    expect(save).toHaveBeenCalledTimes(1)

    for (const button of Object.values(all)) expect(button).toBeDisabled()
  })

  it('while the settings are read again, none of the three can be sent', () => {
    ready()
    const all = buttons()
    for (const button of Object.values(all)) expect(button).toBeEnabled()
    serve({}, true)

    for (const button of Object.values(all)) expect(button).toBeDisabled()
    expect(save).not.toHaveBeenCalled()
  })
})

// What Next does before a page change: every listener is asked, and a throw refuses the change.
function leaveFor(url: string): 'stopped' | 'left' {
  let result: 'stopped' | 'left' = 'left'
  act(() => {
    try {
      mockHandlers.forEach((handler) => handler(url))
    } catch {
      result = 'stopped'
    }
  })
  return result
}

const question = () => screen.queryByRole('alertdialog')
const unload = () => {
  const event = new Event('beforeunload', { cancelable: true })
  // The call itself is watched: on a plain Event jsdom also cancels on `returnValue = ''`, which a browser does not.
  const prevent = jest.spyOn(event, 'preventDefault')
  window.dispatchEvent(event)
  return prevent.mock.calls.length > 0
}

describe('leaving with something unsaved asks first (row 399)', () => {
  const dirty: [string, () => void][] = [
    ['the save bar', () => type('reviewAnswerDays', '9')],
    ['the payout policies', changePolicy],
    ['a public page draft', () => (openRules(), draft('Ride safe.'))],
  ]

  it.each(dirty)('a change in %s stops the page change and a reload', (_name, change) => {
    show()
    change()

    expect(leaveFor('/couriers')).toBe('stopped')
    expect(question()).toBeInTheDocument()
    expect(unload()).toBe(true)
  })

  it('with nothing changed there is no question, and nothing is stopped', () => {
    show()

    expect(leaveFor('/couriers')).toBe('left')
    expect(question()).not.toBeInTheDocument()
    expect(unload()).toBe(false)
  })

  it.each([SETTINGS_PATH, `${SETTINGS_PATH}#offers`, `${SETTINGS_PATH}?x=1#offers`])(
    'moving to %s stays on the page and never asks',
    (url) => {
      show()
      type('reviewAnswerDays', '9')

      expect(leaveFor(url)).toBe('left')
      expect(question()).not.toBeInTheDocument()
    },
  )

  it.each([
    ['en', 'Leave without saving?', 'Your unsaved changes will be lost.'],
    ['el', 'Έξοδος χωρίς αποθήκευση;', 'Όσες αλλαγές δεν αποθηκεύσατε θα χαθούν.'],
  ] as const)('the question in %s', (lang, title, text) => {
    show(lang)
    type('reviewAnswerDays', '9')
    leaveFor('/couriers')

    expect(question()).toHaveTextContent(title)
    expect(question()).toHaveTextContent(text)
  })

  it('Keep editing closes the question and keeps the change', () => {
    show()
    type('reviewAnswerDays', '9')
    leaveFor('/couriers')
    fireEvent.click(within(question()!).getByRole('button', { name: 'Keep editing' }))

    expect(question()).not.toBeInTheDocument()
    expect(box('reviewAnswerDays').value).toBe('9')
    expect(mockPush).not.toHaveBeenCalled()
    expect(leaveFor('/couriers')).toBe('stopped')
  })

  it('Leave without saving goes where the reader asked, and asks nothing twice', () => {
    show()
    type('reviewAnswerDays', '9')
    leaveFor('/deliveries?status=ALL')
    fireEvent.click(within(question()!).getByRole('button', { name: 'Leave without saving' }))

    expect(mockPush).toHaveBeenCalledWith('/deliveries?status=ALL')
    expect(leaveFor('/deliveries?status=ALL')).toBe('left')
    expect(unload()).toBe(false)
  })

  // What Next's own router writes for one entry, caught from its changeState, so the two shapes cannot drift apart.
  function nextEntry(as: string) {
    const Router = jest.requireActual('next/dist/shared/lib/router/router').default
    const write = jest.spyOn(window.history, 'pushState').mockImplementation(() => {})
    Router.prototype.changeState.call({}, 'pushState', SETTINGS_PATH, as, { shallow: true, scroll: false })
    const state = write.mock.calls[0]![0]
    write.mockRestore()
    return state as { key: string }
  }

  it.each([
    ['with its section', '#offers'],
    ['with no section', ''],
  ])('after Back, which has already changed the address, a new entry puts the settings address back %s', (_name, section) => {
    const as = `${SETTINGS_PATH}${section}`
    const expected = nextEntry(as)
    show('en', section)
    type('reviewAnswerDays', '9')
    const write = jest.spyOn(window.history, 'pushState')

    const keys: string[] = []
    // Twice: each Back gets its own new entry, also for the address the router already holds.
    for (const times of [1, 2]) {
      window.history.replaceState(null, '', '/couriers')
      const length = window.history.length

      expect(leaveFor('/couriers')).toBe('stopped')
      expect(write).toHaveBeenCalledTimes(times)
      expect(window.history.length).toBe(length + 1)
      expect(window.location.pathname + window.location.hash).toBe(as)
      expect(window.history.state).toEqual({ ...expected, key: expect.any(String) })
      keys.push(window.history.state.key)
    }
    expect(keys[0]).not.toBe('')
    expect(keys[1]).not.toBe(keys[0])
    // router.push would write over the entry Back landed on.
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('by a link, with the address unchanged, nothing is pushed', () => {
    show()
    type('reviewAnswerDays', '9')
    const write = jest.spyOn(window.history, 'pushState')

    expect(leaveFor('/couriers')).toBe('stopped')
    expect(write).not.toHaveBeenCalled()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it.each([
    ['Discard', () => Promise.resolve(void fireEvent.click(within(bar()).getByRole('button', { name: i18n.t('settings.bar.discard') })))],
    [
      'a save',
      async () => {
        await act(() => Promise.resolve(void fireEvent.click(barSave())))
        serve({ reviewAnswerDays: 9, updatedAt: NEWER })
      },
    ],
    ['the page going away', () => Promise.resolve(unmount())],
  ])('after %s nothing asks any more', async (_name, done) => {
    show()
    type('reviewAnswerDays', '9')
    await done()

    expect(mockHandlers.size).toBe(0)
    expect(unload()).toBe(false)
  })
})

describe('between a saved change and the reread, leaving does not ask (row 399)', () => {
  const pressSave = () => act(() => Promise.resolve(void fireEvent.click(barSave())))
  // Saved, and the saved values not read again yet: the bar still lists the change.
  async function saved() {
    show()
    type('reviewAnswerDays', '9')
    await pressSave()
    expect(within(bar()).getByRole('listitem')).toHaveTextContent(/7.*9/)
  }

  it('neither a page change nor a reload asks', async () => {
    await saved()

    expect(leaveFor('/couriers')).toBe('left')
    expect(question()).not.toBeInTheDocument()
    expect(unload()).toBe(false)
  })

  it('a new edit asks again', async () => {
    await saved()
    type('reviewAnswerDays', '10')

    expect(leaveFor('/couriers')).toBe('stopped')
    expect(unload()).toBe(true)
  })

  it.each([
    ['the payout policies', changePolicy],
    ['a public page draft', () => (openRules(), draft('Ride safe.'))],
  ])('an unsaved change in %s still asks', async (_name, change) => {
    await saved()
    change()

    expect(leaveFor('/couriers')).toBe('stopped')
  })

  it('a refused save still asks', async () => {
    show()
    refuse({ code: 'SETTINGS_CHANGED' })
    type('reviewAnswerDays', '9')
    await pressSave()

    expect(leaveFor('/couriers')).toBe('stopped')
    expect(unload()).toBe(true)
  })

  // The boxes stay open while a save is on its way, and what is typed then was not sent.
  it('an edit made while the save was on its way still asks once it succeeds', async () => {
    show()
    let succeed = () => {}
    save.mockReturnValue({ unwrap: () => new Promise<void>((resolve) => (succeed = () => resolve())) })
    type('reviewAnswerDays', '9')
    await pressSave()
    type('quoteBaseFee', '3')
    await act(() => Promise.resolve(succeed()))

    expect(leaveFor('/couriers')).toBe('stopped')
  })
})

describe('a refused policy or public page save names the setting (row 389)', () => {
  it('the payout policies, in Greek', async () => {
    show('el')
    refuse({ code: 'SETTING_MAX', params: { setting: 'reassignmentPayoutPolicies', max: 100 } })
    changePolicy()
    await act(() => Promise.resolve(void fireEvent.click(policySave())))

    await waitFor(() => expect(mockToast).toHaveBeenCalled())
    const { description } = mockToast.mock.calls[0][0]
    expect(description).toContain('«Πολιτικές αμοιβής σε ανάθεση σε άλλον»')
    expect(description).not.toContain('reassignmentPayoutPolicies')
  })

  it('a public page', async () => {
    show('en')
    refuse({ code: 'PRIVACY_DETAIL_IN_USE', params: { setting: 'privacyPhone' } })
    openRules()
    draft('Ride safe.')
    await act(() => Promise.resolve(void fireEvent.click(pageSave())))

    await waitFor(() => expect(mockToast).toHaveBeenCalled())
    const { description } = mockToast.mock.calls[0][0]
    expect(description).toContain('“Phone for data requests”')
    expect(description).not.toContain('privacyPhone')
  })
})

// Row 402: an error is said once, at its box, and a screen reader reads it with the box.
describe('number and address boxes (row 402)', () => {
  const describedBy = (id: string) => box(id).getAttribute('aria-describedby')

  it('an unreadable base fee is said once under its box', () => {
    show()
    type('quoteBaseFee', 'abc')

    const error = document.getElementById('quoteBaseFee-error') as HTMLElement
    const sentence = i18n.t('settings.blockers.cents', { label: i18n.t('settings.labels.quoteBaseFee') })
    expect(error).toHaveTextContent(sentence)
    const field = box('quoteBaseFee').parentElement as HTMLElement
    expect(field.textContent?.split(sentence)).toHaveLength(2)
    // The amount hint would repeat it.
    expect(field.querySelectorAll('[data-slot="field-description"]')).toHaveLength(0)
  })

  it('an emptied fee percentage is marked at its box; another emptied number only in the bar', () => {
    show()
    type('feePercentageAmount', '')
    type('maxAssignmentDistance', '')

    expect(box('feePercentageAmount')).toHaveAttribute('aria-invalid', 'true')
    expect(describedBy('feePercentageAmount')).toBe('feePercentageAmount-error')
    expect(document.getElementById('feePercentageAmount-error')).toBeInTheDocument()
    expect(box('maxAssignmentDistance')).not.toHaveAttribute('aria-invalid')
  })

  it.each(['link', 'websocketLink', 'imageUrl'])('%s: the box names its error only while there is one', (id) => {
    answer = { data: { ...config, details: { name: 'Volos Co-op' } as typeof config.details }, isFetching: false }
    show()
    expect(describedBy(id)).toBeNull()

    type(id, 'not an address')

    expect(describedBy(id)).toBe(`${id}-error`)
    expect(document.getElementById(`${id}-error`)).toBeInTheDocument()
  })

  it('a number box names its error only while there is one', () => {
    show()
    expect(describedBy('quoteBaseFee')).toBeNull()
    type('quoteBaseFee', '-1')

    expect(document.getElementById(describedBy('quoteBaseFee') as string)).toBeInTheDocument()
  })
})
