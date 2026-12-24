// Spec 0099: how the lists behave as answers come slowly, fail or change, through the real pages.
// listPages goes first: its fakes must be in place before the pages load.
import { fail, held, pass, resetListPages, router, server, showPage, type ShownPage } from '../../test-utils/listPages'
import {
  AROUND,
  LISTS,
  complaint,
  courier,
  dataRequest,
  delivery,
  note,
  paged,
  partner,
  report,
  review,
  sos,
  split,
  timeRow,
} from '../../test-utils/listFixtures'
import { act, fireEvent, screen, within } from '@testing-library/react'
import { createI18n } from '../../i18n/createI18n'

beforeEach(() => {
  resetListPages()
  server.answers = { ...AROUND }
})
afterEach(() => {
  jest.useRealTimers()
})

const byName = (name: string) => LISTS.find((list) => list.name === name)!
const pager = () => screen.queryByRole('navigation', { name: 'pagination' })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const next = () => button('Go to next page')
const press = async (element: HTMLElement) => {
  fireEvent.click(element)
  await pass()
}
const tab = async (name: string) => {
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0 })
  await pass()
}
const type = async (label: string, text: string) => {
  fireEvent.change(screen.getByRole('searchbox', { name: label }), { target: { value: text } })
  await pass(300)
}

// Everything the screen says at any moment while `run` goes on, so a message that only flashes is seen too.
async function watching(run: () => Promise<void>): Promise<string[]> {
  const seen: string[] = []
  const observer = new MutationObserver(() => seen.push(document.body.textContent ?? ''))
  observer.observe(document.body, { subtree: true, childList: true, characterData: true })
  await run()
  observer.disconnect()
  return seen
}

type Paged = {
  name: string
  perPage: number
  /** An answer whose one row says `words`, out of `total`. */
  answer: (words: string, total: number) => unknown
  /** The page number in the arguments of a call. */
  pageOf: (args: any[]) => number
  /** Changes a filter, tab or search; and changes it back. */
  change?: () => Promise<void>
  back?: () => Promise<void>
}

const PAGED: Paged[] = [
  {
    name: 'Deliveries',
    perPage: 10,
    answer: (words, total) => paged([delivery({ orderReference: words })], total),
    pageOf: (args) => args[0].page,
    change: () => press(button('Active')),
    back: () => press(button('All')),
  },
  {
    name: 'Couriers',
    perPage: 10,
    answer: (words, total) => paged([courier({ firstName: words })], total),
    pageOf: (args) => args[0].page,
    change: () => press(button('Offline')),
    back: () => press(button('All')),
  },
  {
    name: 'Restaurants',
    perPage: 10,
    answer: (words, total) => paged([partner({ name: words })], total),
    pageOf: (args) => args[0].page,
    change: () => type('Search restaurants', 'nosh'),
    back: () => type('Search restaurants', ''),
  },
  {
    name: 'SOS closed',
    perPage: 10,
    answer: (words, total) => paged([sos({ note: words })], total),
    pageOf: (args) => args[0],
  },
  {
    name: 'Reviews',
    perPage: 20,
    answer: (words, total) => paged([review({ courierName: words })], total),
    pageOf: (args) => args[1],
    change: () => tab('Answered'),
    back: () => tab('Open'),
  },
  {
    name: 'Complaints',
    perPage: 20,
    answer: (words, total) => paged([complaint({ text: words })], total),
    pageOf: (args) => args[0].page,
    change: () => tab('Decided'),
    back: () => tab('All'),
  },
  {
    name: 'Product reports',
    perPage: 20,
    answer: (words, total) => paged([report({ itemName: words })], total),
    pageOf: (args) => args[0].page,
    change: () => press(button('Resolved')),
    back: () => press(button('Open')),
  },
  {
    name: 'Data requests',
    perPage: 20,
    answer: (words, total) => ({ data: [dataRequest({ subjectName: words })], total }),
    pageOf: (args) => args[1],
    change: () => tab('Closed'),
    back: () => tab('Open'),
  },
]

async function openPaged(list: Paged, total = list.perPage * 3) {
  const { Page, call } = byName(list.name)
  server.answers[call] = (...args) => list.answer(`row-of-page-${list.pageOf(args)}`, total)
  const shown = await showPage(Page)
  return { call, shown }
}

describe.each(PAGED.map((list) => [list.name, list] as const))('%s: pages and slow answers (AC-8 to AC-10, AC-12)', (_name, list) => {
  it('keeps the pager, its totals and the focus while another page loads, without the old page’s rows', async () => {
    const { call } = await openPaged(list)
    const wait = held()
    server.answers[call] = wait.answer
    next().focus()
    await press(next())

    expect(pager()).toBeInTheDocument()
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    expect(document.activeElement).toBe(next())
    expect(screen.queryByText(/row-of-page-1/)).toBeNull()
    expect(screen.getByText('Loading…')).toBeInTheDocument()

    act(() => wait.send(list.answer('row-of-page-2', list.perPage * 3)))
    await pass()
    expect(screen.getByText(/row-of-page-2/)).toBeInTheDocument()
    expect(document.activeElement).toBe(next())
  })

  it('at the last page the buttons keep the focus and do nothing', async () => {
    const { call } = await openPaged(list)
    const last = button('Go to the last page, page 3')
    last.focus()
    await press(last)
    expect(document.activeElement).toBe(last)
    expect(last).toHaveAttribute('aria-disabled', 'true')
    expect(last).not.toBeDisabled()
    const asked = server.asked(call).length
    await press(last)
    await press(next())
    expect(server.asked(call)).toHaveLength(asked)
  })

  it('a page past the end goes to the last there is, with no empty message on the way', async () => {
    const { call, shown } = await openPaged(list)
    await press(button('Go to the last page, page 3'))
    // The list shrank below the open page.
    server.answers[call] = (...args) =>
      list.pageOf(args) > 2
        ? { ...(list.answer('x', list.perPage + 1) as object), data: [] }
        : list.answer(`row-of-page-${list.pageOf(args)}`, list.perPage + 1)
    const t = createI18n('en').t
    const none = t(byName(list.name).none)
    const seen = await watching(shown.askAgain)
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.getByText(/row-of-page-2/)).toBeInTheDocument()
    expect(seen.filter((words) => words.includes(none) || words.includes(t('components.list.noMatch')))).toEqual([])
  })

  if (list.change) {
    it('a filter change asks page 1 at once, hides the old rows and the old totals, and A, B, A stays on page 1', async () => {
      const { call } = await openPaged(list)
      await press(next())
      expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()

      const wait = held()
      server.answers[call] = wait.answer
      const before = server.asked(call).length
      await list.change!()

      const asked = server.asked(call).slice(before)
      expect(asked.length).toBeGreaterThan(0)
      expect(asked.map(list.pageOf)).toEqual(asked.map(() => 1))
      expect(screen.queryByText(/row-of-page/)).toBeNull()
      expect(screen.getByText('Loading…')).toBeInTheDocument()
      expect(pager()).toBeNull()

      server.answers[call] = (...args) => list.answer(`row-of-page-${list.pageOf(args)}`, list.perPage * 3)
      const beforeBack = server.asked(call).length
      await list.back!()
      expect(server.asked(call).slice(beforeBack).map(list.pageOf).filter((page) => page !== 1)).toEqual([])
      expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
      expect(screen.getByText(/row-of-page-1/)).toBeInTheDocument()
    })
  }
})

it('Address notes: a new search goes to page 1, shows no old note, and drops the old totals', async () => {
  const pages = (words: string) => (args: { page: number }) => ({ data: [note({ note: `${words}-${args.page}`, flags: [] })], total: 45 })
  server.answers['addressNotes.search'] = pages('first')
  await showPage(byName('Address notes (flagged)').Page)
  const search = async (text: string) => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Street, address or coordinates' }), { target: { value: text } })
    await press(button('Search'))
  }
  await search('Iasonos')
  await press(next())
  expect(screen.getByText('first-2')).toBeInTheDocument()

  server.answers['addressNotes.search'] = held().answer
  const before = server.asked('addressNotes.search').length
  await search('Dimitriados')
  expect(server.asked('addressNotes.search').slice(before)).toEqual([[{ search: 'Dimitriados', page: 1, perPage: 20 }]])
  expect(screen.queryByText(/first-/)).toBeNull()
  expect(pager()).toBeNull()
})

describe('what the pager counts (AC-9)', () => {
  it('says which rows of how many, in both languages, and only the count on a single page', async () => {
    server.answers['partners.getPartners'] = () => paged([partner(), partner({ id: 'p2' })], 2)
    const shown = await showPage(byName('Restaurants').Page)
    expect(screen.getByText('1 to 2 of 2')).toBeInTheDocument()
    expect(pager()).toBeNull()
    shown.unmount()

    server.answers['couriers.getManyCouriers'] = () => paged([courier()], 288)
    await showPage(byName('Couriers').Page, 'el')
    expect(screen.getByText('1 έως 10 από 288')).toBeInTheDocument()
    await press(button(createI18n('el').t('components.pagination.nextLabel')))
    expect(screen.getByText('11 έως 20 από 288')).toBeInTheDocument()
  })

  it('says nothing about a list of one', async () => {
    server.answers['partners.getPartners'] = () => paged([partner()])
    await showPage(byName('Restaurants').Page)
    expect(screen.queryByText(/ of 1$/)).toBeNull()
    expect(pager()).toBeNull()
  })

  it('SOS shows pages but never a count', async () => {
    server.answers['sos.closed'] = () => paged([sos(), sos({ id: 'sos-2' })], 57)
    const shown = await showPage(byName('SOS closed').Page)
    expect(pager()).toBeInTheDocument()
    expect(screen.queryByText(/57|to 10 of/)).toBeNull()
    shown.unmount()
    server.answers['sos.closed'] = () => paged([sos(), sos({ id: 'sos-2' })], 2)
    await showPage(byName('SOS closed').Page)
    expect(screen.queryByText(/of 2$/)).toBeNull()
    expect(pager()).toBeNull()
  })

  it.each(['SOS open', 'Split requests', 'Time worked', 'Charges', 'Address notes (flagged)'])(
    '%s has no pager and no count, however long',
    async (name) => {
      const list = byName(name)
      const many = list.full() as any
      const rows = Array.isArray(many) ? many : many.rows ?? many.restaurants
      for (let i = 0; i < 30; i++) rows.push({ ...rows[0], id: `more-${i}`, period: `2026-11-${i}`, partnerId: `more-${i}` })
      server.answers[list.call] = () => many
      await showPage(list.Page)
      expect(pager()).toBeNull()
      expect(screen.queryByText(/\d+ to \d+ of \d+/)).toBeNull()
    },
  )
})

describe('Nothing matches and Clear filters (AC-11)', () => {
  const clear = async () => {
    const control = button('Clear filters')
    control.focus()
    await press(control)
    // The list's box, rows and all.
    expect(document.activeElement).toHaveAttribute('tabindex', '-1')
    expect(document.activeElement).not.toBe(document.body)
  }
  // Answers with a row only while nothing is filtered.
  const onlyUnfiltered = (call: string, filtered: (args: any[]) => unknown, full: () => unknown, empty: () => unknown) => {
    server.answers[call] = (...args) => (filtered(args) ? empty() : full())
  }

  it('Deliveries: clears the state, the search and the restaurant in the address', async () => {
    router.query = { partnerId: 'p1', other: 'kept' }
    onlyUnfiltered('deliveries.getDeliveries', ([a]) => a.state !== 'all' || a.search || a.partnerId, () => paged([delivery()]), () => paged([]))
    await showPage(byName('Deliveries').Page)
    await press(button('Canceled'))
    await type('Search deliveries', 'zzz')
    expect(screen.getByText('Nothing matches')).toBeInTheDocument()
    expect(screen.queryByText('No deliveries yet.')).toBeNull()

    await clear()
    await pass(300)
    expect(router.query).toEqual({ other: 'kept' })
    expect(button('All')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.getByRole('combobox', { name: 'Restaurant' })).toHaveValue('')
    expect(screen.getByText('ORD-1')).toBeInTheDocument()
  })

  it.each(['restaurant in the address', 'state button'])('Deliveries: the %s alone is a filter too', async (which) => {
    if (which === 'restaurant in the address') router.query = { partnerId: 'p1' }
    server.answers['deliveries.getDeliveries'] = () => paged([])
    await showPage(byName('Deliveries').Page)
    if (which === 'state button') await press(button('Active'))
    expect(screen.getByText('Nothing matches')).toBeInTheDocument()
  })

  it('Couriers: clears the tab buttons and the search', async () => {
    onlyUnfiltered('couriers.getManyCouriers', ([a]) => (a.status && a.status !== 'all') || a.search, () => paged([courier()]), () => paged([]))
    await showPage(byName('Couriers').Page)
    await press(button('Offline'))
    await type('Search couriers', 'zzz')
    await clear()
    await pass(300)
    expect(button('All')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.getByText('+306912345678')).toBeInTheDocument()
  })

  it('Restaurants: clears the search', async () => {
    onlyUnfiltered('partners.getPartners', ([a]) => a.search, () => paged([partner()]), () => paged([]))
    await showPage(byName('Restaurants').Page)
    await type('Search restaurants', 'zzz')
    await clear()
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.getByText('Souvlaki Bar')).toBeInTheDocument()
  })

  it('Product reports: goes back to Open, and an empty Open is not a filtered list', async () => {
    server.answers['deliveries.getProductReports'] = () => paged([])
    await showPage(byName('Product reports').Page)
    expect(screen.getByText('No product reports here.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
    await press(button('All'))
    await clear()
    expect(button('Open')).toHaveAttribute('aria-pressed', 'true')
  })

  it('Complaints: clears the two selects and keeps the tab', async () => {
    window.HTMLElement.prototype.hasPointerCapture = () => false
    onlyUnfiltered('complaints.list', ([a]) => a.about || a.finding, () => paged([complaint()]), () => paged([]))
    await showPage(byName('Complaints').Page)
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Finding' }), { key: 'Enter' })
    await pass()
    fireEvent.keyDown(screen.getByRole('option', { name: 'Finding: Upheld' }), { key: 'Enter' })
    await pass()
    expect(screen.getByText('Nothing matches')).toBeInTheDocument()
    await clear()
    expect(screen.getByRole('tab', { name: 'Decided' })).toHaveAttribute('aria-selected', 'true')
    const last = server.asked('complaints.list').at(-1)![0]
    expect([last.about, last.finding]).toEqual([undefined, undefined])
    // The tab alone is not something to clear.
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
  })

  it('Address notes: goes back to "type a street" and is never asked with an empty search', async () => {
    server.answers['addressNotes.search'] = () => ({ data: [], total: 0 })
    await showPage(byName('Address notes (flagged)').Page)
    const prompt = createI18n('en').t('addressNotes.page.typePrompt')
    expect(screen.getByText(prompt)).toBeInTheDocument()
    fireEvent.click(button('Search'))
    await pass()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '   ' } })
    await press(button('Search'))
    expect(server.asked('addressNotes.search')).toEqual([])

    fireEvent.change(screen.getByRole('textbox'), { target: { value: ' Nowhere ' } })
    await press(button('Search'))
    expect(screen.getByText('Nothing matches')).toBeInTheDocument()
    button('Clear filters').focus()
    await press(button('Clear filters'))
    expect(screen.getByRole('textbox')).toHaveFocus()
    expect(screen.getByText(prompt)).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveValue('')
    expect(screen.queryByText('Nothing matches')).toBeNull()
    expect(server.asked('addressNotes.search').map(([a]) => a.search)).toEqual(['Nowhere'])
  })
})

describe('a click on a row (AC-5)', () => {
  const rows = () => screen.getAllByRole('row').slice(1)
  const goes: [string, string][] = [
    ['Deliveries', 'del-aaaaaa-111111'],
    ['Couriers', 'c1'],
    ['Restaurants', 'p1'],
    ['SOS closed', 'sos-1'],
  ]

  it.each(goes)('%s: the row opens its record, and its Open button opens it once', async (name, id) => {
    const list = byName(name)
    server.answers[list.call] = list.full
    await showPage(list.Page)
    await press(rows()[0]!.querySelector('td')!)
    expect(router.push).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(router.push.mock.calls[0])).toContain(id)
    await press(within(rows()[0]!).getByRole('button', { name: 'Open' }))
    expect(router.push).toHaveBeenCalledTimes(2)
  })

  it('Deliveries: Assign courier and anything in its dialog never open the row', async () => {
    server.answers['deliveries.getDeliveries'] = () => paged([delivery()])
    await showPage(byName('Deliveries').Page)
    await press(button('Assign courier'))
    const dialog = screen.getByRole('dialog')
    await press(within(dialog).getByText('Courier'))
    await press(within(dialog).getByRole('heading'))
    await press(dialog)
    await press(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('Reviews, Complaints and Split requests rows do not open anything', async () => {
    for (const name of ['Reviews', 'Complaints', 'Split requests']) {
      const list = byName(name)
      server.answers[list.call] = list.full
      const shown = await showPage(list.Page)
      await press(rows()[0]!.querySelector('td')!)
      shown.unmount()
    }
    expect(router.push).not.toHaveBeenCalled()
  })
})

describe('what is open or typed survives (AC-4)', () => {
  const assign = async () => {
    await press(button('Assign courier'))
    return screen.getByRole('dialog')
  }

  it('the Assign dialog stays through a poll with new data, a failed poll, late names, 30 s and a language change', async () => {
    const names = held()
    let rows = [delivery({ courierId: null })]
    server.answers['deliveries.getDeliveries'] = () => paged(rows)
    server.answers['couriers.getManyCouriers'] = (args) => (args.perPage === 500 ? names.answer() : paged([courier()]))
    const shown: ShownPage = await showPage(byName('Deliveries').Page)
    const dialog = await assign()
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' })
    cancel.focus()
    const same = () => {
      expect(screen.getByRole('dialog')).toBe(dialog)
      expect(document.activeElement).toBe(cancel)
    }

    // New data at the poll, with a newer delivery above this one.
    rows = [delivery({ id: 'del-new-222222', status: 'ACCEPTED', courierId: 'c1', orderReference: 'ORD-NEW' }), ...rows]
    const polls = server.asked('deliveries.getDeliveries').length
    await pass(30_000)
    expect(server.asked('deliveries.getDeliveries').length).toBeGreaterThan(polls)
    expect(screen.getByText('ORD-NEW')).toBeInTheDocument()
    same()
    expect(dialog).toHaveTextContent('Offers order 111111 to the rider you choose')

    server.answers['deliveries.getDeliveries'] = fail(500)
    await shown.askAgain()
    expect(screen.getByText(/Could not refresh\./)).toBeInTheDocument()
    same()

    act(() => names.send(paged([courier()])))
    await pass()
    same()

    await pass(30_000)
    same()

    await act(async () => {
      await shown.i18n.changeLanguage('el')
    })
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(dialog).toHaveTextContent(createI18n('el').t('deliveries.assign.button'))
  })

  it('a minute passing moves the offer’s minutes on without closing the dialog', async () => {
    server.answers['deliveries.getDeliveries'] = () => paged([delivery()])
    await showPage(byName('Deliveries').Page)
    expect(screen.getByText('Ana P., 2 min')).toBeInTheDocument()
    const dialog = await assign()
    await pass(60_000)
    expect(screen.getByText('Ana P., 3 min')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBe(dialog)
  })

  it('Split requests: changed boxes and a typed sentence stay with their request through polls', async () => {
    let rows = [split()]
    server.answers['splitRequests.list'] = () => rows
    const shown = await showPage(byName('Split requests').Page)
    const row = () => within(screen.getByTestId('split-request-split-1'))
    await press(row().getByRole('button', { name: 'Change boxes' }))
    await press(row().getByRole('button', { name: 'Add a box' }))
    fireEvent.change(row().getAllByRole('combobox')[2]!, { target: { value: 'MEDIUM' } })
    await press(row().getByRole('button', { name: 'It fits' }))
    const sentence = row().getByRole('textbox')
    fireEvent.change(sentence, { target: { value: 'It does fit' } })
    sentence.focus()

    const same = () => {
      expect(document.activeElement).toBe(sentence)
      expect(row().getByRole('textbox')).toBe(sentence)
      expect(sentence).toHaveValue('It does fit')
      expect(row().getAllByRole('combobox').map((box) => (box as HTMLSelectElement).value)).toEqual(['LARGE', 'SMALL', 'MEDIUM'])
    }
    // An older request arrives above this one.
    rows = [split({ id: 'split-0', restaurantName: 'Earlier Kitchen' }), split({ waitedMinutes: 7 })]
    await shown.askAgain()
    expect(screen.getByText('Earlier Kitchen')).toBeInTheDocument()
    same()
    server.answers['splitRequests.list'] = fail(500)
    await shown.askAgain()
    expect(screen.getByText(/Could not refresh\./)).toBeInTheDocument()
    same()
    server.answers['splitRequests.list'] = () => rows
    await shown.askAgain()
    expect(screen.queryByText(/Could not refresh\./)).toBeNull()
    same()
  })
})

describe('failures that have their own words (AC-13, AC-15, AC-17)', () => {
  it('SOS: a failed refresh of the open list stays red, with its own sentence and the time', async () => {
    server.answers['sos.current'] = byName('SOS open').full
    const shown = await showPage(byName('SOS open').Page)
    server.answers['sos.current'] = fail(500)
    await shown.askAgain()
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(`${createI18n('en').t('sos.list.unreachable')} Shown as of 20:14.`)
    expect(alert).toHaveClass('border-destructive', 'bg-destructive/10')
    expect(screen.getByRole('table', { name: 'Open now' })).toBeInTheDocument()
  })

  const emptyThenFailed = async (name: string) => {
    const list = byName(name)
    server.answers[list.call] = list.empty
    const shown = await showPage(list.Page)
    const none = createI18n('en').t(list.none)
    expect(screen.getByText(none)).toBeInTheDocument()
    server.answers[list.call] = fail(500)
    await shown.askAgain()
    return none
  }

  it('SOS open: an empty answer followed by a failure no longer says there is none', async () => {
    const none = await emptyThenFailed('SOS open')
    expect(screen.queryByText(none)).toBeNull()
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('Reviews: after a failed refresh the empty list still says so, under the line that says from when', async () => {
    const none = await emptyThenFailed('Reviews')
    const line = screen.getByRole('status')
    expect(line).toHaveTextContent('Could not refresh. Shown as of 20:14.')
    expect(line.compareDocumentPosition(screen.getByText(none)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('Couriers: after a failed refresh a filtered empty list still offers Clear filters', async () => {
    server.answers['couriers.getManyCouriers'] = () => paged([])
    const shown = await showPage(byName('Couriers').Page)
    await press(button('Offline'))
    server.answers['couriers.getManyCouriers'] = fail(500)
    await shown.askAgain()
    expect(screen.getByRole('status')).toHaveTextContent('Could not refresh.')
    expect(screen.getByText('Nothing matches')).toBeInTheDocument()
    expect(button('Clear filters')).toBeInTheDocument()
  })

  it('Time worked: a refused range says why, with no Try again', async () => {
    server.answers['timeWorked.totals'] = fail(400, 'These days are no longer kept.')
    await showPage(byName('Time worked').Page)
    expect(screen.getByRole('alert')).toHaveTextContent('These days are no longer kept.')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('Time worked: any other failure has Try again, and a wrong date is still said', async () => {
    router.query = { from: 'nonsense', to: '2026-12-01' }
    server.answers['timeWorked.totals'] = fail(500)
    await showPage(byName('Time worked').Page)
    expect(button('Try again')).toBeInTheDocument()
    expect(screen.getAllByRole('alert')).toHaveLength(2)
    server.answers['timeWorked.totals'] = () => ({ currencyCode: 'EUR', rows: [timeRow()] })
    await press(button('Try again'))
    expect(screen.getByRole('table')).toBeInTheDocument()
  })
})

describe('Product reports: Resolve has a Cancel (AC-19)', () => {
  it.each(['en', 'el'] as const)('(%s) closes, drops the text and gives the focus back to Resolve', async (language) => {
    const t = createI18n(language).t
    server.answers['deliveries.getProductReports'] = () => paged([report()])
    await showPage(byName('Product reports').Page, language)
    const resolve = () => button(t('productReports.row.resolve'))
    // The focus is not taken before anyone cancelled.
    expect(document.activeElement).toBe(document.body)
    await press(resolve())
    fireEvent.change(screen.getByRole('textbox', { name: t('productReports.row.resolution') }), { target: { value: 'Sent again' } })
    await press(button(t('common.cancel')))
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(document.activeElement).toBe(resolve())
    await press(resolve())
    expect(screen.getByRole('textbox')).toHaveValue('')
    expect(server.calls.filter((call) => call.name.includes('resolve'))).toEqual([])
  })
})
