// Spec 0102: the settings page as a menu and one section at a time (page level acceptance criteria).
// jsdom loads no Tailwind, so a section that is hidden is still found: what shows is read off its class.
import React from 'react'
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'
import InstanceConfigurationPage from '../../pages/instance-configuration'
import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from '../../api/configApi'
import { useGetSettingChangesQuery } from '../../api/reviewRequestApi'
import { SECTIONS } from './settingSections'
import { settings as settingsEn } from '../../i18n/resources/en/settings'
import { settings as settingsEl } from '../../i18n/resources/el/settings'

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

jest.mock('next/dynamic', () => () => () => <div data-testid="mock-map">Map</div>)

// The router only tells the page about its own moves; the test calls those handlers itself.
jest.mock('next/router', () => {
  const handlers: Record<string, () => void> = {}
  const router = {
    events: {
      on: jest.fn((name: string, handler: () => void) => {
        handlers[name] = handler
      }),
      off: jest.fn(),
    },
  }
  return { useRouter: () => router, routerHandlers: handlers }
})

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
  useGetRemovalReasonsQuery: jest.fn().mockReturnValue({ data: [], isFetching: false }),
  useCreateRemovalReasonMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
  useUpdateRemovalReasonMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
  useRemoveRemovalReasonMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
}))

jest.mock('../../api/reviewRequestApi', () => ({
  useGetSettingChangesQuery: jest.fn(),
}))

const mockOptionsQuery = useGetInstanceConfigOptionsQuery as jest.Mock
const mockConfigQuery = useGetInstanceConfigQuery as jest.Mock
const mockMutationHook = useSetInstanceConfigMutation as jest.Mock
const mockHistoryQuery = useGetSettingChangesQuery as jest.Mock
const { routerHandlers } = jest.requireMock('next/router') as { routerHandlers: Record<string, () => void> }

const options = {
  courierMatcherType: ['NEAREST_COURIER', 'COURIER_SENIORITY', 'STATIC'],
  quoteCalculationType: ['BY_DISTANCE'],
  geoCalculationType: ['HAVERSINE'],
  deliveryDurationCalculationType: ['SIMPLE'],
  courierCompensationCalculationType: ['FROM_QUOTE_FROM'],
  defaultDietaryRestrictions: ['NONE', 'VEGAN'],
  distanceUnit: ['KILOMETERS'],
  currency: ['EUR'],
}

const config = {
  courierMatcherType: 'NEAREST_COURIER',
  defaultDietaryRestrictions: ['NONE'],
  distanceUnit: 'KILOMETERS',
  currency: 'EUR',
  quoteBaseFee: 200,
  quoteRatePerDistanceUnit: 150,
  customerDetailsRetentionMonths: 24,
  restaurantHistoryDays: 90,
  chatQuickRepliesDispatch: [{ el: 'Έρχομαι', en: 'On my way' }],
  chatQuickRepliesCourier: [],
  reassignmentPayoutPolicies: { DEFAULT: 50 },
  reassignmentPayoutDefaultPolicy: 'DEFAULT',
  details: {
    name: 'Volos Co-op Courier',
    link: 'https://volos.courier.coop',
    websocketLink: 'wss://volos.courier.coop/ws',
    imageUrl: 'https://volos.courier.coop/logo.png',
    rulesContent: 'Always wear a helmet.',
    region: { type: 'FeatureCollection', features: [{ type: 'Feature' }] },
  },
}

const historyAnswer = {
  data: Array.from({ length: 20 }, (_, i) => ({
    id: `change-${i}`,
    at: '2026-11-19T10:00:00.000Z',
    key: 'quoteBaseFee',
    oldValue: 100,
    newValue: 200,
  })),
  pagination: { currentPage: 1, totalPages: 3, totalItems: 45 },
}

const save = jest.fn()
const scrollTo = jest.fn()
// The answer of each question, so a test can fail one of them.
const configAnswer = (over: Record<string, unknown> = {}) => ({
  data: config,
  isFetching: false,
  refetch: jest.fn(),
  ...over,
})
const optionsAnswer = (over: Record<string, unknown> = {}) => ({
  data: options,
  isFetching: false,
  refetch: jest.fn(),
  ...over,
})

beforeEach(() => {
  jest.clearAllMocks()
  window.history.replaceState(null, '', '/instance-configuration')
  window.scrollTo = scrollTo
  mockConfigQuery.mockReturnValue(configAnswer())
  mockOptionsQuery.mockReturnValue(optionsAnswer())
  mockMutationHook.mockReturnValue([save, { isLoading: false }])
  save.mockReturnValue({ unwrap: () => Promise.resolve({}) })
  mockHistoryQuery.mockReturnValue({ data: historyAnswer, currentData: historyAnswer, isFetching: false })
})

const renderAt = (hash = '') => {
  window.history.replaceState(null, '', `/instance-configuration${hash}`)
  return render(<InstanceConfigurationPage />)
}

const section = (id: string) => document.querySelector<HTMLElement>(`[data-section="${id}"]`) as HTMLElement
const heading = (id: string) => document.getElementById(`${id}-title`) as HTMLElement
const menu = () => screen.getByRole('navigation', { name: 'Settings sections' })
const menuLink = (id: string) => document.getElementById(`menu-${id}`) as HTMLElement
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, value: string) => fireEvent.change(box(id), { target: { value } })
const bar = () => screen.getByTestId('save-bar')

// The sections shown on a wide window: those with neither class that hides them.
const shownWide = () =>
  SECTIONS.map((s) => s.id).filter((id) => {
    const { classList } = section(id)
    return !classList.contains('hidden')
  })
// The sections shown on a phone: a section hidden below 1024 px only is not one of them.
const shownPhone = () => shownWide().filter((id) => !section(id).classList.contains('max-lg:hidden'))

// What a click on a plain link does: the address changes and the browser then tells the page.
const goToHash = async (hash: string) => {
  await act(async () => {
    window.history.replaceState(null, '', `/instance-configuration${hash}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    // Lets act also run what the change starts.
    await Promise.resolve()
  })
}

describe('AC-1: the address decides which section shows', () => {
  it('AC-1: at load the address opens its section alone, marked in the menu', () => {
    renderAt('#fairness')

    expect(shownWide()).toEqual(['fairness'])
    expect(shownPhone()).toEqual(['fairness'])
    expect(menuLink('fairness')).toHaveAttribute('aria-current', 'true')
    expect(menu().querySelectorAll('[aria-current]')).toHaveLength(1)
  })

  it('AC-1, AC-2: with no name Pricing shows beside the menu, marked by its ground only, and a phone has the menu alone', () => {
    renderAt()

    expect(shownWide()).toEqual(['pricing'])
    expect(shownPhone()).toEqual([])
    expect(menu().querySelectorAll('[aria-current]')).toHaveLength(0)
    expect(menuLink('pricing')).toHaveClass('lg:bg-accent')
    expect(menu()).not.toHaveClass('max-lg:hidden')
    expect(screen.queryByRole('link', { name: 'Back to all settings' })).toBeNull()
  })

  it.each(['#nope', '#main'])('AC-1: at load the unknown name %s counts as none', (hash) => {
    renderAt(hash)

    expect(shownWide()).toEqual(['pricing'])
    expect(shownPhone()).toEqual([])
  })

  it('AC-1: later an unknown name (#main, written by "Skip to content") changes nothing', async () => {
    renderAt('#box')

    await goToHash('#main')

    expect(shownWide()).toEqual(['box'])
    expect(shownPhone()).toEqual(['box'])
  })

  it('AC-1: a later change of the address opens its section, and an empty one closes it', async () => {
    renderAt('#box')

    await goToHash('#offers')
    expect(shownWide()).toEqual(['offers'])

    await goToHash('')
    expect(shownWide()).toEqual(['pricing'])
    expect(shownPhone()).toEqual([])
  })

  it("AC-1: a move only the router hears of (a link of the menu on the left) opens its section too", () => {
    renderAt('#box')

    act(() => {
      window.history.replaceState(null, '', '/instance-configuration#privacy')
      routerHandlers.hashChangeComplete?.()
    })
    expect(shownWide()).toEqual(['privacy'])

    act(() => {
      window.history.replaceState(null, '', '/instance-configuration#shifts')
      routerHandlers.routeChangeComplete?.()
    })
    expect(shownWide()).toEqual(['shifts'])
  })
})

describe('AC-3, AC-4: the keyboard\'s place and the way back', () => {
  it('AC-4: loading the page moves nothing', () => {
    renderAt('#box')

    expect(document.activeElement).toBe(document.body)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('AC-4: opening a section from the menu moves the focus to its heading and the page to its top', async () => {
    renderAt()

    fireEvent.click(menuLink('box'))

    await waitFor(() => expect(document.activeElement).toBe(heading('box')))
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(shownWide()).toEqual(['box'])
  })

  it('AC-3: with a section open the menu is hidden on a phone, and the way back is href="#" and opens the menu', async () => {
    renderAt('#box')
    expect(menu()).toHaveClass('max-lg:hidden')
    const back = screen.getByRole('link', { name: 'Back to all settings' })
    expect(back).toHaveAttribute('href', '#')
    expect(back).toHaveClass('lg:hidden', 'min-h-12')
    // On a phone the section behind the menu is not shown, so its heading refuses the focus.
    jest.spyOn(heading('pricing'), 'focus').mockImplementation(() => {})

    fireEvent.click(back)

    await waitFor(() => expect(menu()).not.toHaveClass('max-lg:hidden'))
    expect(shownPhone()).toEqual([])
    // The menu's link of the section you came from.
    await waitFor(() => expect(document.activeElement).toBe(menuLink('box')))
  })
})

describe('AC-5: going to another section loses nothing', () => {
  it('AC-5: a typed value is still there after another section', async () => {
    renderAt('#pricing')
    type('quoteBaseFee', '333')

    await goToHash('#box')
    await goToHash('#pricing')

    expect(box('quoteBaseFee').value).toBe('333')
  })

  it("AC-5: the rider pay policies' unsaved rows stay", async () => {
    renderAt('#rider-pay')
    const percent = () => within(section('rider-pay')).getByDisplayValue('50')
    fireEvent.change(percent(), { target: { value: '65' } })

    await goToHash('#box')
    await goToHash('#rider-pay')

    expect(within(section('rider-pay')).getByDisplayValue('65')).toBeInTheDocument()
  })

  it('AC-5: the change history is asked for only once opened, and keeps its open page', async () => {
    renderAt('#pricing')
    expect(mockHistoryQuery.mock.calls.every(([, opts]) => opts?.skip === true)).toBe(true)

    await goToHash('#change-history')
    expect(mockHistoryQuery.mock.lastCall?.[1]).toEqual({ skip: false })
    fireEvent.click(within(section('change-history')).getByRole('button', { name: /next/i }))
    expect(mockHistoryQuery.mock.lastCall?.[0]).toEqual({ page: 2, perPage: 20 })

    await goToHash('#box')

    expect(mockHistoryQuery.mock.lastCall?.[0]).toEqual({ page: 2, perPage: 20 })
    expect(mockHistoryQuery.mock.lastCall?.[1]).toEqual({ skip: false })
  })

  it('AC-5: the map is drawn only while the service area is open', async () => {
    renderAt('#pricing')
    expect(screen.queryByTestId('mock-map')).toBeNull()

    await goToHash('#service-area')
    expect(screen.getByTestId('mock-map')).toBeInTheDocument()

    await goToHash('#box')
    expect(screen.queryByTestId('mock-map')).toBeNull()
  })
})

describe('AC-6: what the menu marks', () => {
  it('AC-6: an unsaved change marks its section with "unsaved changes"', () => {
    renderAt('#pricing')
    expect(menu()).not.toHaveTextContent('unsaved changes')

    type('quoteBaseFee', '333')

    expect(menuLink('pricing')).toHaveTextContent('unsaved changes')
    expect(menu().textContent?.match(/unsaved changes/g)).toHaveLength(1)
  })

  it('AC-6: something that stops Save says "needs a correction" instead', () => {
    renderAt('#pricing')

    type('quoteBaseFee', '')

    expect(menuLink('pricing')).toHaveTextContent('needs a correction')
    expect(menuLink('pricing')).not.toHaveTextContent('unsaved changes')
    expect(menuLink('pricing').querySelector('svg.text-destructive')).not.toBeNull()
  })

  it('AC-6: the rule about order history against customer details marks both sections', () => {
    mockConfigQuery.mockReturnValue(configAnswer({ data: { ...config, customerDetailsRetentionMonths: 6 } }))
    renderAt('#instance')

    // 300 days of order history against 6 months of customer details: each alone is allowed.
    type('restaurantHistoryDays', '300')

    expect(menuLink('instance')).toHaveTextContent('needs a correction')
    expect(menuLink('privacy')).toHaveTextContent('needs a correction')
  })

  it("AC-6: the policy editor's own unsaved rows mark Rider pay, with its own Discard; the bar's Discard leaves them", () => {
    renderAt('#rider-pay')
    expect(menuLink('rider-pay')).not.toHaveTextContent('unsaved changes')
    fireEvent.change(within(section('rider-pay')).getByDisplayValue('50'), { target: { value: '65' } })

    expect(menuLink('rider-pay')).toHaveTextContent('unsaved changes')
    expect(section('rider-pay')).toHaveTextContent('Unsaved changes to the policies')

    type('quoteBaseFee', '333')
    fireEvent.click(within(bar()).getByRole('button', { name: 'Discard' }))
    expect(within(section('rider-pay')).getByDisplayValue('65')).toBeInTheDocument()
    expect(menuLink('rider-pay')).toHaveTextContent('unsaved changes')

    const discard = within(section('rider-pay')).getByRole('button', { name: 'Discard' })
    discard.focus()
    fireEvent.click(discard)
    // The button goes away, so the focus moves to its neighbour.
    expect(document.activeElement).toBe(
      within(section('rider-pay')).getByRole('button', { name: 'Save payout policies' }),
    )
    expect(within(section('rider-pay')).getByDisplayValue('50')).toBeInTheDocument()
    expect(menuLink('rider-pay')).not.toHaveTextContent('unsaved changes')
    expect(section('rider-pay')).not.toHaveTextContent('Unsaved changes to the policies')
    expect(save).not.toHaveBeenCalled()
  })
})

describe('AC-7: the save bar leads to the setting', () => {
  const barLink = (name: string) => within(bar()).getByRole('link', { name })

  it('AC-7: one bar lists the changes of every section, also over the menu', async () => {
    renderAt('#pricing')
    type('quoteBaseFee', '333')
    type('townName', 'Volos')

    await goToHash('')

    expect(bar()).toHaveTextContent('Base fee')
    expect(barLink('Base fee')).toHaveAttribute('href', '#pricing')
    expect(within(bar()).getAllByRole('link')).toHaveLength(2)
  })

  it('AC-7: a change opens its section and focuses its box, not the heading', async () => {
    renderAt('#pricing')
    type('quoteBaseFee', '333')
    await goToHash('#box')

    fireEvent.click(barLink('Base fee'))

    await waitFor(() => expect(document.activeElement).toBe(box('quoteBaseFee')))
    expect(shownWide()).toEqual(['pricing'])
  })

  it('AC-7: a link to the section already open moves to the control all the same, every time', async () => {
    renderAt('#pricing')
    type('quoteBaseFee', '333')

    for (let round = 0; round < 2; round += 1) {
      heading('pricing').focus()
      fireEvent.click(barLink('Base fee'))
      await waitFor(() => expect(document.activeElement).toBe(box('quoteBaseFee')))
    }
  })

  it("AC-7: the name's link focuses the name box", async () => {
    renderAt('#instance')
    type('instanceName', 'Another name')
    await goToHash('#box')

    fireEvent.click(within(bar()).getByRole('link', { name: /name/i }))

    await waitFor(() => expect(document.activeElement).toBe(box('instanceName')))
  })

  it('AC-7: the matcher link focuses the chosen option', async () => {
    renderAt('#matching')
    fireEvent.click(within(section('matching')).getByRole('radio', { name: /Most senior courier/ }))
    await goToHash('#box')

    fireEvent.click(within(bar()).getByRole('link'))

    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(section('matching')).getByRole('radio', { name: /Most senior courier/ }),
      ),
    )
  })

  it('AC-7: a preset list link focuses its first box', async () => {
    renderAt('#instance')
    type('chatQuickRepliesDispatch-0-el', 'Φτάνω')
    await goToHash('#box')

    fireEvent.click(within(bar()).getByRole('link'))

    await waitFor(() => expect(document.activeElement).toBe(box('chatQuickRepliesDispatch-0-el')))
  })

  it('AC-7: a preset list with no row left focuses Add', async () => {
    renderAt('#instance')
    fireEvent.click(within(section('instance')).getByRole('button', { name: /Remove.*1/ }))
    await goToHash('#box')

    fireEvent.click(within(bar()).getByRole('link'))

    await waitFor(() => expect(document.activeElement).toBe(box('chatQuickRepliesDispatch-add')))
  })

  it("AC-7: the service area link focuses the section's heading", async () => {
    // Nothing draws in the mocked map, so the change is a missing area with a changed name.
    mockConfigQuery.mockReturnValue(
      configAnswer({ data: { ...config, details: { ...config.details, region: null } } }),
    )
    renderAt('#instance')
    type('instanceName', 'Another name')

    fireEvent.click(within(bar()).getByRole('link', { name: /area/i }))

    await waitFor(() => expect(document.activeElement).toBe(heading('service-area')))
    expect(shownWide()).toEqual(['service-area'])
  })

  it.each([
    ['restaurantHistoryDays', 'instance', '300', { customerDetailsRetentionMonths: 6 }],
    ['customerDetailsRetentionMonths', 'privacy', '3', {}],
  ])('AC-7: a rule about two settings leads to the one that was changed (%s)', async (key, id, value, saved) => {
    mockConfigQuery.mockReturnValue(configAnswer({ data: { ...config, ...saved } }))
    renderAt(`#${id}`)
    type(key, value)
    await goToHash('#box')

    const reasons = document.getElementById('save-all-blockers') as HTMLElement
    const link = within(reasons).getByRole('link')
    expect(link).toHaveTextContent('Restaurants would open orders whose customer is already erased')
    expect(link).toHaveAttribute('href', `#${id}`)
    fireEvent.click(link)

    await waitFor(() => expect(document.activeElement).toBe(box(key)))
  })

  it('AC-7: the bar is not drawn while the page editor is open, and is drawn again over another section', async () => {
    renderAt('#public-pages')
    type('quoteBaseFee', '333')
    expect(bar()).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Edit Courier rules' }))
    expect(screen.queryByTestId('save-bar')).toBeNull()

    await goToHash('#pricing')
    expect(bar()).toBeInTheDocument()
  })
})

describe('AC-9: a refused save says why in the bar', () => {
  const refuse = () =>
    save.mockReturnValue({
      unwrap: () => Promise.reject({ status: 400, data: { message: 'quoteBaseFee is too high' } }),
    })

  const refusedSave = async () => {
    refuse()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    renderAt('#pricing')
    type('quoteBaseFee', '333')
    fireEvent.click(within(bar()).getByRole('button', { name: 'Save changes' }))
    return within(bar()).findByRole('alert')
  }

  afterEach(() => jest.restoreAllMocks())

  it('AC-9: in red, beside the toast, and every change stays', async () => {
    const alert = await refusedSave()

    expect(alert.textContent).not.toBe('')
    expect(alert).toHaveClass('text-destructive')
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: alert.textContent, variant: 'destructive' }),
    )
    expect(box('quoteBaseFee').value).toBe('333')
  })

  it('AC-9: it goes on the next edit', async () => {
    await refusedSave()

    type('quoteBaseFee', '334')

    expect(within(bar()).queryByRole('alert')).toBeNull()
  })

  it('AC-9: it goes on Discard, also for the next change', async () => {
    await refusedSave()

    fireEvent.click(within(bar()).getByRole('button', { name: 'Discard' }))
    type('quoteBaseFee', '335')

    expect(within(bar()).queryByRole('alert')).toBeNull()
  })

  it('AC-9: it goes on the next try', async () => {
    await refusedSave()
    // A try that never answers: only the old words could still be there.
    save.mockReturnValue({ unwrap: () => new Promise(() => {}) })

    fireEvent.click(within(bar()).getByRole('button', { name: 'Save changes' }))

    expect(within(bar()).queryByRole('alert')).toBeNull()
  })
})

describe('AC-15: loading and failing', () => {
  const failed = 'The settings could not be loaded.'
  const fields = () => document.querySelectorAll('input, select, textarea, [role="radio"], [role="switch"]')

  it.each([
    ['settings', true, false],
    ['lists of choices', false, true],
    ['both', true, true],
  ])('AC-15: a first load that failed (%s) shows the red box, no field, and Try again asks only what failed', (_name, configFails, optionsFail) => {
    const config1 = configAnswer(configFails ? { data: undefined, error: { status: 500 } } : {})
    const options1 = optionsAnswer(optionsFail ? { data: undefined, error: { status: 500 } } : {})
    mockConfigQuery.mockReturnValue(config1)
    mockOptionsQuery.mockReturnValue(options1)

    renderAt('#pricing')

    expect(screen.getByRole('alert')).toHaveTextContent(failed)
    expect(fields()).toHaveLength(0)
    expect(screen.queryByText('Loading the settings.')).toBeNull()
    expect(menu()).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(config1.refetch).toHaveBeenCalledTimes(configFails ? 1 : 0)
    expect(options1.refetch).toHaveBeenCalledTimes(optionsFail ? 1 : 0)
  })

  const failedThenArrives = (beforeArrival: () => void) => {
    mockConfigQuery.mockReturnValue(configAnswer({ data: undefined, error: { status: 500 } }))
    const view = renderAt('#box')
    const retry = screen.getByRole('button', { name: 'Try again' })
    retry.focus()
    fireEvent.click(retry)
    beforeArrival()

    mockConfigQuery.mockReturnValue(configAnswer())
    view.rerender(<InstanceConfigurationPage />)
  }

  it("AC-15: after Try again, once the settings are there, the focus lands on the section's heading", () => {
    failedThenArrives(() => {})

    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(document.activeElement).toBe(heading('box'))
  })

  it('AC-15: after Try again, a focus the reader has moved elsewhere meanwhile is not taken back', () => {
    failedThenArrives(() => menuLink('offers').focus())

    expect(document.activeElement).toBe(menuLink('offers'))
  })

  it('AC-15: a failed refresh keeps the sections and what was typed', () => {
    const view = renderAt('#pricing')
    type('quoteBaseFee', '333')

    mockConfigQuery.mockReturnValue(configAnswer({ error: { status: 500 } }))
    view.rerender(<InstanceConfigurationPage />)

    expect(box('quoteBaseFee').value).toBe('333')
    expect(screen.queryByText(failed)).toBeNull()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(shownWide()).toEqual(['pricing'])
  })

  it.each([
    ['the settings', true],
    ['the lists of choices', false],
  ])('AC-15: while %s still load, the menu and the heading stand, grey boxes are said once, and there is no field', (_name, configLoads) => {
    if (configLoads) mockConfigQuery.mockReturnValue(configAnswer({ data: undefined, isFetching: true }))
    else mockOptionsQuery.mockReturnValue(optionsAnswer({ data: undefined, isFetching: true }))

    renderAt('#box')

    expect(menu()).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Box' })).toBeInTheDocument()
    expect(screen.getAllByText('Loading the settings.')).toHaveLength(1)
    expect(fields()).toHaveLength(0)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('AC-13: the public page editor', () => {
  const openEditor = () => {
    renderAt('#public-pages')
    fireEvent.click(screen.getByRole('button', { name: 'Edit Courier rules' }))
    return screen.getByRole('textbox', { name: 'Content (Markdown)' }) as HTMLTextAreaElement
  }
  const cancel = () => fireEvent.click(within(section('public-pages')).getByRole('button', { name: 'Cancel' }))

  it('AC-13: Cancel with unchanged text closes without asking, and the focus moves to the heading', () => {
    openEditor()

    cancel()

    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Content (Markdown)' })).toBeNull()
    expect(document.activeElement).toBe(heading('public-pages'))
  })

  it('AC-13: Cancel with changed text asks first; Keep editing keeps the text and returns the focus to Cancel', async () => {
    const textarea = openEditor()
    fireEvent.change(textarea, { target: { value: 'New rules' } })

    cancel()
    const dialog = screen.getByRole('alertdialog', { name: 'Leave without saving?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(textarea.value).toBe('New rules')
    await waitFor(() =>
      expect(document.activeElement).toBe(within(section('public-pages')).getByRole('button', { name: 'Cancel' })),
    )
  })

  it('AC-13: "Leave without saving" closes the editor, drops the text, saves nothing, and focuses the heading', async () => {
    fireEvent.change(openEditor(), { target: { value: 'New rules' } })

    cancel()
    fireEvent.click(screen.getByRole('button', { name: 'Leave without saving' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.queryByRole('textbox', { name: 'Content (Markdown)' })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(heading('public-pages')))
    expect(menuLink('public-pages')).not.toHaveTextContent('unsaved changes')
    expect(save).not.toHaveBeenCalled()
  })

  it('AC-5, AC-6, AC-13: a menu link or Back keeps the draft, Public pages is marked, and the editor stands as it was', async () => {
    const textarea = openEditor()
    expect(menuLink('public-pages')).not.toHaveTextContent('unsaved changes')
    fireEvent.change(textarea, { target: { value: 'New rules' } })

    await goToHash('#box')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(menuLink('public-pages')).toHaveTextContent('unsaved changes')

    await goToHash('#public-pages')
    expect((screen.getByRole('textbox', { name: 'Content (Markdown)' }) as HTMLTextAreaElement).value).toBe('New rules')
  })

  it('AC-13: a refused save keeps the text and says why', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    save.mockReturnValue({ unwrap: () => Promise.reject({ status: 500 }) })
    const textarea = openEditor()
    fireEvent.change(textarea, { target: { value: 'New rules' } })

    fireEvent.click(within(section('public-pages')).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })),
    )
    expect(textarea.value).toBe('New rules')
    jest.restoreAllMocks()
  })
  it('AC-13: a save that finishes after another section was opened leaves the focus where it is', async () => {
    let finish: (value: unknown) => void = () => {}
    save.mockReturnValue({ unwrap: () => new Promise((resolve) => { finish = resolve }) })
    fireEvent.change(openEditor(), { target: { value: 'New rules' } })
    fireEvent.click(within(section('public-pages')).getByRole('button', { name: 'Save' }))
    await goToHash('#box')
    const elsewhere = menuLink('offers')
    elsewhere.focus()

    await act(async () => {
      finish({})
      await Promise.resolve()
    })

    // The editor closed, so the save did finish.
    expect(screen.queryByRole('textbox', { name: 'Content (Markdown)' })).toBeNull()
    expect(document.activeElement).toBe(elsewhere)
  })

  it('AC-12, AC-13: "Leave without saving?" closes when the section changes under it; the draft stays', async () => {
    const textarea = openEditor()
    fireEvent.change(textarea, { target: { value: 'New rules' } })
    cancel()
    expect(screen.getByRole('alertdialog', { name: 'Leave without saving?' })).toBeInTheDocument()

    // The browser's Back.
    await goToHash('#box')

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    // The dialog hands the focus back a tick after it has gone.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(document.activeElement).toBe(heading('box'))
    expect(menuLink('public-pages')).toHaveTextContent('unsaved changes')
    await goToHash('#public-pages')
    expect((screen.getByRole('textbox', { name: 'Content (Markdown)' }) as HTMLTextAreaElement).value).toBe('New rules')
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})

describe('AC-9: the two Saves never run at once', () => {
  // A save that never answers.
  const hang = () => save.mockReturnValue({ unwrap: () => new Promise(() => {}) })
  const barSave = () => within(bar()).getByRole('button', { name: /^Sav/ })
  const pageSave = () => within(section('public-pages')).getByRole('button', { name: /^Sav/ })
  const openEditorWithText = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Edit Courier rules' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Content (Markdown)' }), { target: { value: 'New rules' } })
  }

  it('AC-9: while the bar saves, the public page Save is disabled and sends nothing', async () => {
    hang()
    renderAt('#pricing')
    type('quoteBaseFee', '333')
    fireEvent.click(barSave())
    await goToHash('#public-pages')
    openEditorWithText()

    expect(pageSave()).toBeDisabled()
    fireEvent.click(pageSave())

    expect(save).toHaveBeenCalledTimes(1)
  })

  it('AC-9: while a public page saves, the bar Save is disabled and sends nothing', async () => {
    hang()
    renderAt('#pricing')
    type('quoteBaseFee', '333')
    await goToHash('#public-pages')
    openEditorWithText()
    fireEvent.click(pageSave())
    await goToHash('#pricing')

    expect(barSave()).toBeDisabled()
    fireEvent.click(barSave())

    expect(save).toHaveBeenCalledTimes(1)
  })

  it('AC-9: while the settings are fetched again, neither Save can be pressed', async () => {
    renderAt('#pricing')
    type('quoteBaseFee', '333')
    mockConfigQuery.mockReturnValue(configAnswer({ isFetching: true }))
    await goToHash('#public-pages')
    openEditorWithText()

    expect(pageSave()).toBeDisabled()
    fireEvent.click(pageSave())
    await goToHash('#pricing')
    expect(barSave()).toBeDisabled()
    fireEvent.click(barSave())

    expect(save).not.toHaveBeenCalled()
  })
})

describe('AC-11: no help sentence reads as the state of its switch', () => {
  // A sentence that starts with a bare "On:" or "Off:", at the start of the text or after another sentence.
  const bareState = /(^|[.!?;\u00b7\u0387]\s+)(On|Off|Ενεργό|Ανενεργό):/

  it.each([
    ['English', settingsEn],
    ['Greek', settingsEl],
  ])('AC-11: two orders, delay pay and timed offers help texts in %s', (_language, words) => {
    const texts = [
      words.twoOrders.stackingHelp,
      words.twoOrders.addOnHelp,
      words.restaurantDelays.waitPayHelp,
      words.offers.timingHelp,
    ]

    for (const text of texts) expect(text).not.toMatch(bareState)
  })
})
