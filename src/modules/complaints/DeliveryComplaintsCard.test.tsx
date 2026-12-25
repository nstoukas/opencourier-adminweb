// Row 413: a delivery's page lists the complaints about it. The real page, store and RTK Query; only the server, the
// router and the frame are faked.
import { askedFor, showAs } from '../../test-utils/asRole'
import { fail, held, pass, resetListPages, router, server } from '../../test-utils/listPages'
import { act, fireEvent, screen, within } from '@testing-library/react'
import React from 'react'
import { useRouter } from 'next/router'
import DeliveryRoute from '../../pages/deliveries/[deliveryId]'
import type { Language } from '../../i18n/language'
import { DeliveryComplaintsCard } from './DeliveryComplaintsCard'

jest.mock('next/dynamic', () => () => () => null)

const at = new Date('2026-12-23T17:00:00Z')
const order = {
  id: 'delivery-1',
  status: 'ACCEPTED',
  courierId: 'courier-1',
  currencyCode: 'EUR',
  orderTotalValue: 1120,
  deliveryTypes: [],
  pickupTypes: [],
  customerNotes: [],
  orderItems: [],
  createdAt: at,
  updatedAt: at,
}

const complaint = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  delivery: { id: 'delivery-1', pickupName: 'Souvlaki Bar', createdAt: '2026-12-23T17:00:00Z' },
  filedBy: 'ADMIN',
  about: 'RIDER',
  aboutCourierName: 'Kostas Moped',
  category: 'LATE',
  text: `The words of ${id}.`,
  textErasedAt: null,
  status: 'OPEN',
  finding: null,
  createdAt: '2026-12-23T17:30:00.000Z',
  ...overrides,
})

const answered = (data: unknown[], totalItems = data.length) => ({ data, pagination: { totalItems } })
const EMPTY = 'No complaint about this order.'
const FAILED = 'The complaints could not be loaded.'

const card = () => screen.getByTestId('delivery-complaints')
const inCard = () => within(card())
const rows = () => inCard().queryAllByRole('listitem')
const asked = () => server.asked('complaints.list').map(([args]) => args)

beforeEach(() => {
  resetListPages()
  router.pathname = '/deliveries/[deliveryId]'
  router.query = { deliveryId: 'delivery-1' }
  server.answers['deliveries.getDelivery'] = () => order
  server.answers['deliveries.getDeliveryEvents'] = () => []
  server.answers['deliveries.getDeliveryIssues'] = () => []
  server.answers['deliveries.getDeliveryProductReports'] = () => []
  server.answers['removalRequests.listForDelivery'] = () => []
  server.answers['couriers.getManyCouriers'] = () => ({ data: [], pagination: { totalItems: 0, totalPages: 0 } })
  server.answers['complaints.deliveryRiders'] = () => [{ id: 'courier-1', name: 'Kostas Moped' }]
  server.answers['complaints.file'] = () => ({ id: 'complaint-7' })
  server.answers['complaints.list'] = () => answered([])
})
afterEach(() => jest.useRealTimers())

async function showOrder(role: 'ADMIN' | 'DISPATCHER' = 'ADMIN', language: Language = 'en') {
  const shown = await showAs(role, DeliveryRoute, language)
  await pass()
  return shown
}

// The card alone, for the delivery in the address, so it stays mounted while the delivery changes.
function CardOfAddress() {
  const { query } = useRouter()
  return <DeliveryComplaintsCard deliveryId={query.deliveryId as string} />
}

async function goTo(deliveryId: string) {
  await act(async () => {
    await router.replace({ query: { deliveryId } })
  })
  await pass()
}

async function fileAComplaint() {
  fireEvent.click(screen.getByRole('button', { name: 'File a complaint for a caller' }))
  await pass()
  fireEvent.click(screen.getAllByRole('radio')[0] as HTMLElement)
  fireEvent.change(screen.getByLabelText('What the caller said'), { target: { value: 'Maria called: rude.' } })
  fireEvent.click(screen.getByRole('button', { name: 'File the complaint' }))
  await pass()
}

describe("the list on a delivery's page", () => {
  it('asks for this delivery alone, five to a page, with no rider in the question', async () => {
    await showOrder()
    expect(asked()).toEqual([{ deliveryId: 'delivery-1', page: 1, perPage: 5 }])
  })

  it('shows each complaint in the order sent, with its status, who it is about and a link to it', async () => {
    server.answers['complaints.list'] = () =>
      answered([
        complaint('complaint-2', { status: 'DECIDED', finding: 'UPHELD', category: 'RUDE' }),
        complaint('complaint-1', { about: 'RESTAURANT', aboutCourierName: null, status: 'AWAITING_REPLY' }),
      ])
    await showOrder()

    expect(rows()).toHaveLength(2)
    const [first, second] = rows() as [HTMLElement, HTMLElement]
    expect(first).toHaveTextContent('About: Kostas Moped')
    expect(first).toHaveTextContent('Decided · Upheld')
    expect(within(first).getByRole('link')).toHaveTextContent(/Rude.*, 23\/12\/2026 19:30/)
    expect(within(first).getByRole('link')).toHaveAttribute(
      'href',
      '/complaints/[complaintId]?complaintId=complaint-2',
    )
    expect(second).toHaveTextContent('About: Souvlaki Bar (restaurant)')
    expect(second).toHaveTextContent("Waiting for the rider's reply")
    expect(within(second).getByRole('link')).toHaveAttribute(
      'href',
      '/complaints/[complaintId]?complaintId=complaint-1',
    )
    expect(inCard().queryByText(EMPTY)).toBeNull()
  })

  it('shows no filer’s words, and an erased complaint keeps its line', async () => {
    server.answers['complaints.list'] = () =>
      answered([complaint('complaint-2'), complaint('complaint-1', { text: '', textErasedAt: '2026-12-23T18:00:00Z' })])
    await showOrder()

    expect(rows()).toHaveLength(2)
    expect(card()).not.toHaveTextContent('The words of')
  })

  it.each([
    ['en', EMPTY],
    ['el', 'Κανένα παράπονο για αυτή την παραγγελία.'],
  ] as const)('%s: says there is none when the answer is empty', async (language, sentence) => {
    await showOrder('ADMIN', language)
    expect(inCard().getByText(sentence)).toBeInTheDocument()
    expect(inCard().queryByRole('list')).toBeNull()
  })

  it('says it is loading, not that there is none, until the answer comes', async () => {
    const wait = held()
    server.answers['complaints.list'] = wait.answer
    await showOrder()

    expect(inCard().getByText(/Loading/)).toBeInTheDocument()
    expect(inCard().queryByText(EMPTY)).toBeNull()

    wait.send(answered([complaint('complaint-1')]))
    await pass()
    expect(rows()).toHaveLength(1)
    expect(inCard().queryByText(/Loading/)).toBeNull()
  })

  it('a first load that failed says so, never "none", and Try again asks once more', async () => {
    server.answers['complaints.list'] = fail()
    await showOrder()

    expect(inCard().getByRole('alert')).toHaveTextContent(FAILED)
    expect(inCard().queryByText(EMPTY)).toBeNull()
    expect(inCard().queryByText(/Loading/)).toBeNull()

    server.answers['complaints.list'] = () => answered([complaint('complaint-1')])
    const retry = inCard().getByRole('button', { name: 'Try again' })
    retry.focus()
    fireEvent.click(retry)
    await pass()

    expect(rows()).toHaveLength(1)
    expect(inCard().queryByRole('alert')).toBeNull()
    // The button is gone, and the keyboard stays in the card.
    expect(card()).toContainElement(document.activeElement as HTMLElement)
  })

  it('a refresh that fails keeps the list and says it could not refresh', async () => {
    server.answers['complaints.list'] = () => answered([complaint('complaint-1')])
    await showOrder()
    server.answers['complaints.list'] = fail()
    await pass(30_000)

    expect(asked()).toHaveLength(2)
    expect(rows()).toHaveLength(1)
    expect(inCard().getByRole('status')).toHaveTextContent('Could not refresh.')
  })

  it('picks up a complaint filed elsewhere at the next half minute', async () => {
    await showOrder()
    server.answers['complaints.list'] = () => answered([complaint('complaint-1')])
    await pass(30_000)

    expect(rows()).toHaveLength(1)
  })

  it('asks again when a complaint is filed from the same page', async () => {
    await showOrder()
    server.answers['complaints.list'] = () => answered([complaint('complaint-7')])
    await fileAComplaint()

    expect(server.asked('complaints.file')).toHaveLength(1)
    expect(asked()).toHaveLength(2)
    expect(rows()).toHaveLength(1)
  })
})

describe('more than one page of complaints', () => {
  const pageOf = (page: number) => answered([complaint(`complaint-on-page-${page}`, { aboutCourierName: `Page${page}` })], 12)

  it('reaches the next page, and shows no total', async () => {
    server.answers['complaints.list'] = (args: { page: number }) => pageOf(args.page)
    await showOrder()

    fireEvent.click(inCard().getByRole('button', { name: 'Go to next page' }))
    await pass()

    expect(asked().at(-1)).toEqual({ deliveryId: 'delivery-1', page: 2, perPage: 5 })
    expect(rows()[0]).toHaveTextContent('About: Page2')
    expect(card()).toHaveTextContent('Page 2 of 3')
    expect(card()).not.toHaveTextContent(/of 12/)
  })

  it('has no pager for five or fewer', async () => {
    server.answers['complaints.list'] = () => answered([complaint('complaint-1')], 5)
    await showOrder()
    expect(inCard().queryByRole('button', { name: 'Go to next page' })).toBeNull()
  })

  it('another delivery starts at page 1 and never shows the last one’s complaints or pages', async () => {
    const wait = held()
    server.answers['complaints.list'] = (args: { deliveryId: string; page: number }) =>
      args.deliveryId === 'delivery-1' ? pageOf(args.page) : wait.answer()
    await showAs('ADMIN', CardOfAddress)
    fireEvent.click(inCard().getByRole('button', { name: 'Go to next page' }))
    await pass()
    expect(rows()[0]).toHaveTextContent('About: Page2')

    await goTo('delivery-2')

    expect(rows()).toHaveLength(0)
    expect(inCard().queryByRole('button', { name: 'Go to next page' })).toBeNull()
    expect(inCard().getByText(/Loading/)).toBeInTheDocument()
    expect(asked().filter((args) => args.deliveryId === 'delivery-2')).toEqual([
      { deliveryId: 'delivery-2', page: 1, perPage: 5 },
    ])
  })
})

describe('a dispatcher (spec 0108, AC-9)', () => {
  it('has no list and never asks for one: not on opening, not at the polls, not after filing', async () => {
    server.answers['complaints.list'] = () => answered([complaint('complaint-1')])
    await showOrder('DISPATCHER')
    await pass(61_000)
    await fileAComplaint()
    await pass(31_000)

    expect(server.asked('complaints.file')).toHaveLength(1)
    expect(screen.queryByTestId('delivery-complaints')).toBeNull()
    expect(askedFor()).not.toContain('complaints.list')
    expect(askedFor()).not.toContain('complaints.get')
  })
})
