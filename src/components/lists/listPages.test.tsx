// Spec 0099: the twelve lists through their real pages, a real store and the real RTK Query.
// listPages goes first: its fakes must be in place before the pages load.
import { fail, resetListPages, server, showPage, pass, held } from '../../test-utils/listPages'
import { AROUND, LISTS, courier, delivery, paged, partner, sos, timeRow, split } from '../../test-utils/listFixtures'
import { fireEvent, screen, within, act } from '@testing-library/react'
import { createI18n } from '../../i18n/createI18n'

beforeEach(() => {
  resetListPages()
  server.answers = { ...AROUND }
})
afterEach(() => {
  jest.useRealTimers()
})

const byName = (name: string) => LISTS.find((list) => list.name === name)!

async function open(name: string, language: 'en' | 'el' = 'en', answer?: () => unknown) {
  const list = byName(name)
  server.answers[list.call] = answer ?? list.full
  return showPage(list.Page, language)
}

// The list's own table: SOS has two, the open one first.
const tableOf = (name: string) =>
  (name.startsWith('SOS')
    ? screen.getByRole('table', { name: name === 'SOS closed' ? 'Closed' : 'Open now' })
    : screen.getByRole('table')) as HTMLTableElement
const headsOf = (table: HTMLElement) => within(table).getAllByRole('columnheader').map((head) => head.textContent)
// What each cell of the first row says, without the words a phone puts before it.
const valuesOf = (table: HTMLElement) =>
  Array.from(table.querySelectorAll('tbody tr:first-child td')).map((cell) =>
    (cell.querySelector(':scope > div') ?? cell).textContent,
  )

// Every column, second line and action of the lists as they were before this change (from
// `git show fix/accepted-event-courier-id:<page>`), with what one full row says under each.
const COLUMNS: [string, string[], (string | RegExp)[]][] = [
  [
    'Deliveries',
    ['Order', 'Status', 'Restaurant', 'Courier', 'Requested', 'Action'],
    [/^ORD-1Leg 1 of 2111111$/, 'Assigning Courier', 'Souvlaki BarIasonos Grill', 'Ana P., 2 min', /^18:00.*23/, 'Assign courierOpen'],
  ],
  [
    'Couriers',
    ['Courier', 'Status', 'Offers', 'Member since', 'Action'],
    [/^Ana Papadopoulou\+306912345678$/, 'Online', /./, 'March 2026', 'Open'],
  ],
  [
    'Restaurants',
    ['Restaurant', 'Phone', 'Sign-in email', 'Member since', 'Action'],
    [/^Souvlaki Bar.*Iasonos 1/, '+302421012345', 'bar@example.test', 'April 2026', 'Open'],
  ],
  [
    'SOS closed',
    ['Rider', 'State', 'Started', 'Safe or false alarm', 'Closed', 'Outcome', 'Note', 'Action'],
    [/^Dimitra/, 'Closed', /08:00$/, /08:10$/, /08:15.*admin_petros/, /False alarm/i, 'Phone pressed in a pocket', 'Open'],
  ],
  [
    'Reviews',
    ['Due', 'Rider', 'About', 'Delivery', 'Request', 'Answer'],
    [/Sent/, 'Nikos Arvanitis', /pay/i, /^Souvlaki Bar, /, 'I was underpaid for the wait.', /./],
  ],
  [
    'Complaints',
    // Row 395: the delivery's link stands under the complaint's words, so there is no Delivery column.
    ['Made', 'From', 'About', 'What', 'Status', 'Open'],
    [/12:45$/, 'Rider: Manolis Rider', /^Souvlaki Bar \(restaurant\)$/, /^Long waitWaited 40 minutes\.Delivery: Souvlaki Bar, \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/, 'Open, to decide', 'Open'],
  ],
  [
    'Split requests',
    ['Restaurant', 'Rider', 'Proposed', 'Waiting', 'Answer'],
    [/^Volos Test Kitchen123456.*1.*2/, 'Nikos Rider', /2 boxes: Large and Small.*Large/, /^6 min.*20:30/, 'ConfirmChange boxesIt fits'],
  ],
  [
    'Data requests',
    ['Due', 'Asks to', 'About', 'Arrived'],
    [/days? left.*30/, /./, /Maria Papa/, /^\d{2}\/\d{2}\/\d{4}$/],
  ],
  [
    'Time worked',
    ['Day', 'Riders who worked', 'Time worked', 'Jobs', 'Paid waiting', 'Unpaid', 'Unpaid share', 'Money', 'Not in a recorded shift', 'Per hour'],
    [/19/, '5', /5/, /3/, /30/, /1/, '30%', '€65.00', '€5.00', '€12.00'],
  ],
  [
    'Charges',
    ['Restaurant', 'Charges', 'Charged', 'Billed', 'Unbilled'],
    // Two currencies side by side, never summed (AC-18).
    ['Global Bistro', '3', /€35\.00.*(US)?\$50\.00/, /€15\.00.*\$20\.00/, /€20\.00.*\$30\.00/],
  ],
]

describe('every column and second line is still there', () => {
  it.each(COLUMNS)('%s', async (name, heads, values) => {
    await open(name)
    const table = tableOf(name)
    const shown = headsOf(table)
    expect(shown).toHaveLength(heads.length)
    // The wording of a head is the page's; before this change it was the same translation key.
    expect(shown).toEqual(heads)
    const cells = valuesOf(table)
    expect(cells).toHaveLength(values.length)
    values.forEach((value, i) => expect([heads[i], cells[i]]).toEqual([heads[i], typeof value === 'string' ? value : expect.stringMatching(value)]))
  })

  it('Deliveries: "More columns" adds the size (assumed), who it goes to and the price', async () => {
    await open('Deliveries')
    fireEvent.click(screen.getByRole('button', { name: 'More columns' }))
    const table = tableOf('Deliveries')
    expect(headsOf(table)).toEqual(['Order', 'Status', 'Restaurant', 'Size', 'Deliver to', 'Courier', 'Requested', 'Price', 'Action'])
    const cells = valuesOf(table)
    expect(cells[3]).toMatch(/Medium.*50.*assumed/i)
    expect(cells[4]).toBe('Giannis S.')
    expect(cells[7]).toBe('€15.50')
  })

  it('Restaurants: one with no address says so, and the full address is in the tooltip of a cut one', async () => {
    await open('Restaurants', 'en', () => paged([partner(), partner({ id: 'p2', name: 'Bare', pickupAddress: null })]))
    expect(screen.getByText('No pickup address')).toHaveClass('text-warning-foreground')
    expect(screen.getByTitle(/Iasonos 1/)).toHaveClass('truncate')
  })

  it('Couriers: a deactivated rider is labelled', async () => {
    await open('Couriers', 'en', () => paged([courier({ deactivatedAt: new Date('2026-12-01T10:00:00Z') })]))
    expect(within(tableOf('Couriers')).getByText('Deactivated')).toBeInTheDocument()
  })

  it('SOS open: the same columns as the closed list', async () => {
    await open('SOS open')
    expect(headsOf(tableOf('SOS open'))).toEqual(COLUMNS.find(([name]) => name === 'SOS closed')![1])
  })

  it('Time worked keeps the footnote and has no totals row', async () => {
    await open('Time worked')
    expect(screen.getByText(createI18n('en').t('timeWorked.page.footnote'))).toBeInTheDocument()
    expect(tableOf('Time worked').querySelector('tfoot')).toBeNull()
  })

  it('Charges keeps the delivery fee note', async () => {
    await open('Charges')
    const t = createI18n('en').t
    expect(screen.getByText(t('charges.deliveryFeeNote'))).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: t('charges.overview.monthNav') })).toBeInTheDocument()
  })

  it('Product reports and Address notes stay lists of cards, with their actions', async () => {
    const reports = await open('Product reports')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByText(/Burger/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeInTheDocument()
    reports.unmount()
    await open('Address notes (flagged)')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dismiss flags' })).toBeInTheDocument()
  })
})

describe('every filter and page action is still there (AC-6, AC-8)', () => {
  const pressed = (group: string) =>
    within(screen.getByRole('group', { name: group })).getAllByRole('button').map((button) => [button.textContent, button.getAttribute('aria-pressed')])

  it.each([
    ['Deliveries', 'Show deliveries', ['All', 'Active', 'Dropped off', 'Canceled'], 'Search deliveries'],
    ['Couriers', 'Show couriers', ['All', 'Working now', 'Offline', 'Deactivated'], 'Search couriers'],
    ['Product reports', 'Show reports', ['Open', 'Resolved', 'All'], null],
  ])('%s: state buttons with aria-pressed', async (name, group, labels, search) => {
    await open(name as string)
    expect(pressed(group as string)).toEqual((labels as string[]).map((label, i) => [label, String(i === 0)]))
    if (search) expect(screen.getByRole('searchbox', { name: search as string })).toBeInTheDocument()
  })

  it('Deliveries has the restaurant select, Restaurants a search, Couriers its Add link and Restaurants their Add link', async () => {
    const deliveries = await open('Deliveries')
    expect(screen.getByRole('combobox', { name: 'Restaurant' })).toBeInTheDocument()
    deliveries.unmount()
    const couriers = await open('Couriers')
    // Spec 0104 (AC-13): adding a rider is a page, so this is a link to it.
    expect(screen.getByRole('link', { name: 'Add courier' })).toHaveAttribute('href', '/couriers/new')
    couriers.unmount()
    await open('Restaurants')
    expect(screen.getByRole('searchbox', { name: 'Search restaurants' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add Restaurant' })).toHaveAttribute('href', '/partners/new')
  })

  it.each([
    ['Reviews', 3],
    ['Data requests', 2],
    ['Complaints', 5],
    ['Time worked', 2],
  ])('%s keeps its tabs', async (name, count) => {
    await open(name)
    expect(screen.getAllByRole('tab')).toHaveLength(count)
  })

  it('Complaints has its two selects, Data requests its New Request, Charges its CSV button', async () => {
    const complaints = await open('Complaints')
    expect(screen.getByRole('combobox', { name: 'About' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Finding' })).toBeInTheDocument()
    complaints.unmount()
    const requests = await open('Data requests')
    expect(screen.getByRole('button', { name: 'New Request' })).toBeInTheDocument()
    requests.unmount()
    await open('Charges')
    expect(screen.getByRole('button', { name: /CSV/i })).toBeInTheDocument()
  })

  it('no list is ever asked with a rider’s id (value 5)', async () => {
    for (const list of LISTS) {
      const shown = await open(list.name)
      shown.unmount()
    }
    const asked = JSON.stringify(server.calls.map((call) => call.args))
    expect(asked).not.toMatch(/courierId/i)
    expect(asked).not.toMatch(/c-101|c-3|rider-1/)
    expect(new Set(server.calls.map((call) => call.name)).size).toBeGreaterThanOrEqual(LISTS.length - 1)
  })
})

describe.each(['en', 'el'] as const)('the states, in %s (AC-11 to AC-13)', (language) => {
  const i18n = createI18n(language)
  const t = i18n.t

  it.each(LISTS.map((list) => [list.name, list] as const))(
    '%s: loading, failed (never "none"), Try again, then a failed refresh keeps the rows and says from when',
    async (_name, list) => {
      const wait = held()
      const shown = await open(list.name, language, wait.answer)
      const none = t(list.none, list.noneValues)
      const failed = t(list.failed)
      const loading = () => screen.queryAllByText(t('common.loading'))
      expect(loading().length).toBeGreaterThan(0)
      expect(screen.queryByText(none)).toBeNull()
      expect(screen.queryByText(failed, { exact: false })).toBeNull()

      act(() => wait.refuse({ statusCode: 500 }))
      await pass()
      const alert = screen.getByText(failed, { exact: false }).closest('[role="alert"]') as HTMLElement
      expect(alert).not.toBeNull()
      expect(screen.queryByText(none)).toBeNull()
      expect(loading()).toHaveLength(0)
      expect(screen.queryByText(t('components.list.clearFilters'))).toBeNull()

      // Try again, while it runs: the message stays, the same box, and the focus goes to the list.
      const again = held()
      server.answers[list.call] = again.answer
      const button = within(alert).getByRole('button', { name: t('common.tryAgain') })
      button.focus()
      fireEvent.click(button)
      await pass()
      expect(alert).toBeInTheDocument()
      expect(button).toHaveAttribute('aria-disabled', 'true')
      expect(document.activeElement).toHaveAttribute('tabindex', '-1')
      expect(document.activeElement).toContainElement(alert)
      const asked = server.asked(list.call).length
      fireEvent.click(button)
      await pass()
      expect(server.asked(list.call)).toHaveLength(asked)

      act(() => again.send(list.full()))
      await pass()
      expect(alert).not.toBeInTheDocument()
      const answered = server.asked(list.call).length

      // A refresh fails half a minute later.
      await pass(30_000)
      server.answers[list.call] = fail(500)
      await shown.askAgain()
      expect(server.asked(list.call).length).toBeGreaterThan(answered)
      const urgent = list.name === 'SOS open'
      const line = screen
        .getByText(urgent ? failed : t('components.list.refreshFailed'), { exact: false })
        .closest(urgent ? '[role="alert"]' : '[role="status"]') as HTMLElement
      expect(line).not.toBeNull()
      // The time of the last answer (Athens), not of the failure.
      expect(line.textContent).toMatch(/20:1[45]/)
      expect(screen.queryByText(none)).toBeNull()
      expect(screen.queryByText(failed, { exact: false }) === null).toBe(!urgent)
      const box = line.parentElement!
      expect(box).toHaveAttribute('tabindex', '-1')
      // With the rows in it, a table's name is said once: by the table.
      if (box.querySelector('table')) expect(box).not.toHaveAttribute('aria-label')
      // The rows are still there.
      expect(line.parentElement!.querySelector('tbody tr, [data-testid$="-row"]')).not.toBeNull()
    },
  )

  it.each(LISTS.map((list) => [list.name, list] as const))('%s: nothing yet says the page’s own sentence', async (_name, list) => {
    await open(list.name, language, list.empty)
    // Charges names the month, in the reader's language; only the start of its sentence is compared.
    const none = list.noneValues ? t(list.none, { month: '' }).replace(/[\s.]+$/, '') : t(list.none)
    expect(screen.getByText(none, { exact: !list.noneValues })).toBeInTheDocument()
    expect(screen.queryByText(t('components.list.clearFilters'))).toBeNull()
    expect(screen.queryByText(t(list.failed))).toBeNull()
    expect(screen.queryByRole('navigation', { name: t('components.pagination.label') })).toBeNull()
  })
})

describe('a phone leaves out the lines that hold only a dash (AC-2)', () => {
  const dashes = (table: HTMLElement) =>
    Array.from(table.querySelectorAll('tbody tr:first-child td'))
      .map((cell, i) => ({
        head: headsOf(table)[i],
        value: cell.querySelector(':scope > div')?.textContent,
        left: cell.classList.contains('max-md:sr-only'),
        first: i === 0,
      }))
      .filter((cell) => !cell.first && cell.value === '—')

  const bare: [string, () => unknown, boolean][] = [
    ['Restaurants', () => paged([partner({ phoneNumber: null, email: null })]), false],
    ['SOS closed', () => paged([sos({ falseAlarmAt: null, closedAt: null, closedBy: null, outcome: null, note: null })]), false],
    ['Split requests', () => [split({ courierName: null })], false],
    [
      'Deliveries',
      () => paged([delivery({ status: 'CANCELED', totalCost: null, dropoffName: '', pickupBusinessName: null, partnerId: null, matchedCourierId: null })]),
      true,
    ],
    ['Time worked', () => ({ currencyCode: 'EUR', rows: [timeRow({ workSeconds: 0, unpaidSeconds: 0, moneyCents: null, unlinkedMoneyCents: null, centsPerHour: null })] }), false],
  ]

  it.each(bare)('%s', async (name, answer, more) => {
    await open(name, 'en', answer)
    if (more) fireEvent.click(screen.getByRole('button', { name: 'More columns' }))
    const found = dashes(tableOf(name))
    expect(found.length).toBeGreaterThan(0)
    expect(found.filter((cell) => !cell.left).map((cell) => cell.head)).toEqual([])
  })
})
