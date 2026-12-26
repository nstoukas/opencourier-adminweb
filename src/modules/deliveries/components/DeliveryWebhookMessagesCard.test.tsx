import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { formatDateTime } from '@/i18n/format'
import { DeliveryWebhookMessagesCard } from './DeliveryWebhookMessagesCard'
import type { PartnerWebhookMessageAdminDto } from '@/backend-admin-sdk'
import { PartnerWebhookMessageAdminDtoFromJSON } from '@/backend-admin-sdk/src/models/PartnerWebhookMessageAdminDto'

// Spec 0079, AC-12: an order's page lists that order's messages to its restaurant's own system, in sequence:
// event, status (Waiting to send, Received, Given up; row 291 review: "Delivered" read as the order's status), tries, last answer, delivered or given up time; nothing for an
// order whose restaurant has no system.

const mockUseQuery = jest.fn()
jest.mock('../../../api/deliveriesApi', () => ({
  useGetDeliveryWebhookMessagesQuery: (args: unknown, options: unknown) => mockUseQuery(args, options),
}))

let mockPageVisible = true
jest.mock('../../../hooks/usePageVisible', () => ({ usePageVisible: () => mockPageVisible }))

const en = (date: Date) => formatDateTime(date, 'en')

const message = (overrides: Partial<PartnerWebhookMessageAdminDto>): PartnerWebhookMessageAdminDto => ({
  id: 'm',
  deliveryId: 'delivery-1',
  sequence: 1,
  eventType: 'ACCEPTED',
  oldStatus: 'ASSIGNING_COURIER',
  newStatus: 'ACCEPTED',
  status: 'DELIVERED',
  tries: 1,
  lastAnswer: null,
  occurredAt: new Date('2026-12-17T10:00:00.000Z'),
  deliveredAt: null,
  givenUpAt: null,
  resentAt: null,
  ...overrides,
})

// One order's three messages, as the server answers them: by sequence.
const delivered = message({
  id: 'm1',
  sequence: 1,
  eventType: 'ACCEPTED',
  status: 'DELIVERED',
  tries: 2,
  lastAnswer: 'HTTP 500',
  deliveredAt: new Date('2026-12-17T10:00:31.000Z'),
})
const givenUp = message({
  id: 'm2',
  sequence: 2,
  eventType: 'PICKED_UP',
  status: 'GIVEN_UP',
  tries: 5,
  lastAnswer: 'no answer in 5 s',
  givenUpAt: new Date('2026-12-17T10:20:00.000Z'),
})
const waiting = message({
  id: 'm3',
  sequence: 3,
  eventType: 'DROPPED_OFF',
  status: 'WAITING',
  tries: 0,
  lastAnswer: null,
})

function given(data: PartnerWebhookMessageAdminDto[] | undefined, isError = false) {
  mockUseQuery.mockReturnValue({ currentData: data, data, isLoading: !data && !isError, isError })
}

function renderCard(language: 'en' | 'el' = 'en') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <DeliveryWebhookMessagesCard deliveryId="delivery-1" />
    </I18nextProvider>
  )
}

const rows = () => within(screen.getByTestId('delivery-webhook-messages')).getAllByRole('listitem') as HTMLElement[]

beforeEach(() => {
  jest.clearAllMocks()
  mockPageVisible = true
  given([delivered, givenUp, waiting])
})

describe('DeliveryWebhookMessagesCard (spec 0079, AC-12)', () => {
  it('asks for this order\'s messages and polls every 30 s while the page is visible, not while hidden', () => {
    const { unmount } = renderCard()
    expect(mockUseQuery).toHaveBeenCalledWith({ deliveryId: 'delivery-1' }, { refetchOnFocus: true, pollingInterval: 30_000 })
    unmount()

    mockPageVisible = false
    renderCard()
    expect(mockUseQuery).toHaveBeenLastCalledWith({ deliveryId: 'delivery-1' }, { refetchOnFocus: true, pollingInterval: 0 })
  })

  it('lists the messages in sequence, each with its event and status', () => {
    renderCard()
    expect(screen.getByRole('heading', { name: "Messages to the restaurant's system" })).toBeInTheDocument()
    const items = rows()
    expect(items).toHaveLength(3)
    expect(items.map((item) => item.textContent?.match(/#\d+/)?.[0])).toEqual(['#1', '#2', '#3'])
    expect(items[0]).toHaveTextContent('#1 Accepted · Received')
    expect(items[1]).toHaveTextContent('#2 Picked up · Given up')
    expect(items[2]).toHaveTextContent('#3 Dropped off · Waiting to send')
  })

  it('shows the delivered time on a delivered message and the given up time on a given up one', () => {
    renderCard()
    const [first, second, third] = rows()
    expect(first).toHaveTextContent(`Received ${en(new Date('2026-12-17T10:00:31.000Z'))}`)
    expect(second).toHaveTextContent(`Given up ${en(new Date('2026-12-17T10:20:00.000Z'))}`)
    // A waiting message has neither time.
    expect(third?.querySelector('p')?.textContent).toBe('#3 Dropped off · Waiting to send')
  })

  // Row 291 review: "#9 Delivered · Delivered" read as the order's status, so a message is Received by the
  // restaurant's system, or Waiting to send.
  it('words the statuses Waiting to send, Received and Given up, in both languages', () => {
    const statusOf = (item: HTMLElement) => item.querySelector('p span:not(.tabular-nums)')?.textContent
    const { unmount } = renderCard()
    expect(rows().map(statusOf)).toEqual(['Received', 'Given up', 'Waiting to send'])
    unmount()

    renderCard('el')
    expect(rows().map(statusOf)).toEqual(['Ελήφθη', 'Εγκαταλείφθηκε', 'Περιμένει αποστολή'])
    // The event Dropped off is "Παραδόθηκε" in Greek, so only the status words are checked here.
  })

  it('shows the tries and the last answer of each', () => {
    renderCard()
    const [first, second, third] = rows()
    expect(first).toHaveTextContent('2 tries · last answer HTTP 500')
    expect(second).toHaveTextContent('5 tries · last answer no answer in 5 s')
    expect(third).toHaveTextContent('0 tries')
    expect(third).not.toHaveTextContent('last answer')
  })

  it('says one try in the singular', () => {
    given([message({ id: 'one', tries: 1, deliveredAt: new Date('2026-12-17T10:00:01Z') })])
    renderCard()
    expect(rows()[0]).toHaveTextContent('1 try')
    expect(rows()[0]).not.toHaveTextContent('1 tries')
  })

  it('says when a given up message was sent again', () => {
    const resentAt = new Date('2026-12-17T11:00:00.000Z')
    given([message({ id: 'r', status: 'WAITING', tries: 0, resentAt })])
    renderCard()
    expect(rows()[0]).toHaveTextContent(`sent again ${en(resentAt)}`)
  })

  it('shows nothing for an order whose restaurant has no system (no messages)', () => {
    given([])
    const { container } = renderCard()
    expect(container).toBeEmptyDOMElement()
  })

  it('shows nothing while loading', () => {
    given(undefined)
    const { container } = renderCard()
    expect(container).toBeEmptyDOMElement()
  })

  it('says the messages could not load on an error', () => {
    given(undefined, true)
    renderCard()
    expect(screen.getByText('Could not load the messages.')).toBeInTheDocument()
  })

  it('says it all in Greek', () => {
    renderCard('el')
    expect(screen.getByRole('heading', { name: 'Μηνύματα στο σύστημα του καταστήματος' })).toBeInTheDocument()
    const [first, second, third] = rows()
    expect(first).toHaveTextContent('#1 Έγινε αποδοχή · Ελήφθη')
    expect(first).toHaveTextContent('2 προσπάθειες · τελευταία απάντηση HTTP 500')
    expect(second).toHaveTextContent('Εγκαταλείφθηκε')
    expect(third).toHaveTextContent('Περιμένει αποστολή')
    expect(third).toHaveTextContent('0 προσπάθειες')
  })
})

// Row 387: the order page words the same reasons by their code.
describe('DeliveryWebhookMessagesCard: the last answer in the reader\'s language (row 387)', () => {
  // Through the SDK's own reader, which would drop a field it does not know.
  const fromServer = (over: Record<string, unknown>) =>
    PartnerWebhookMessageAdminDtoFromJSON({ ...message({ id: 'x' }), occurredAt: '2026-12-17T10:00:00Z', ...over })

  it.each([
    ['WEBHOOK_NO_ADDRESS', null, 'no address'],
    ['WEBHOOK_NO_ANSWER', { seconds: 8 }, 'no answer in 8 s'],
  ] as const)('%s reads in Greek', (code, params, stored) => {
    const sentence = createI18n('el').t(`server.notice.${code}`, params ?? {})
    expect(sentence).toMatch(/[Α-Ωα-ω]/)
    if (params) expect(sentence).toContain('8')
    given([fromServer({ lastAnswer: stored, lastAnswerCode: code, lastAnswerParams: params })])
    renderCard('el')
    expect(rows()[0]).toHaveTextContent(sentence)
    expect(rows()[0]).not.toHaveTextContent(stored)
  })

  // Row 412: a message refused because its address leads into the server's own network.
  it.each([
    ['en', 'last answer address not public'],
    ['el', 'η διεύθυνση δεν είναι δημόσια'],
  ] as const)('%s: WEBHOOK_NOT_PUBLIC is said in the reader\'s language', (language, words) => {
    // A stored text unlike the words, so that only the code can produce them.
    given([fromServer({ lastAnswer: 'stored raw reason', lastAnswerCode: 'WEBHOOK_NOT_PUBLIC', lastAnswerParams: {} })])
    renderCard(language)
    expect(rows()[0]).toHaveTextContent(words)
    expect(rows()[0]).not.toHaveTextContent('stored raw reason')
  })

  it('HTTP 500 and an older server\'s answer stay as stored', () => {
    given([
      fromServer({ id: 'a', lastAnswer: 'HTTP 500', lastAnswerCode: null }),
      fromServer({ id: 'b', sequence: 2, lastAnswer: 'no answer in 5 s' }),
    ])
    renderCard('el')
    expect(rows()[0]).toHaveTextContent('HTTP 500')
    expect(rows()[1]).toHaveTextContent('no answer in 5 s')
  })
})
