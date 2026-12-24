// Spec 0100 (AC-22): one data request in the new design: its badge, its head line and the order of its cards.
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { DataRequestDetailsAdminDto } from '@/backend-admin-sdk'
import { athensDay, athensDayTime } from '@/utils/athensMonth'
import { DataRequestDetails } from './DataRequestDetails'

const mockDetails = jest.fn()
jest.mock('../../../api/dataRequestApi', () => {
  const mutation = () => [jest.fn(), { isLoading: false }]
  return {
    useGetDataRequestQuery: () => mockDetails(),
    useCloseDataRequestMutation: mutation,
    useConfirmDataRequestIdentityMutation: mutation,
    useEraseDataRequestMutation: mutation,
    downloadDataCopy: jest.fn(),
    refreshDataRequests: jest.fn(),
  }
})
jest.mock('react-redux', () => ({ useDispatch: () => jest.fn() }))
jest.mock('../../../hooks/useAppSelector', () => ({ __esModule: true, default: () => 'token' }))

const FAR = '2099-01-01T21:59:59.999Z'
const PAST = '2020-01-01T21:59:59.999Z'
const RECEIVED = '2026-12-01T08:00:00.000Z'

type Request = DataRequestDetailsAdminDto['request']

// A confirmed, open erasure of a customer: every card of the page is there.
const details = (over: Partial<Request> = {}): DataRequestDetailsAdminDto =>
  ({
    request: {
      id: 'dr-1',
      kind: 'ERASURE',
      subjectKind: 'CUSTOMER',
      phone: '+306912345678',
      courierId: null,
      partnerId: null,
      subjectName: null,
      receivedAt: RECEIVED,
      dueAt: FAR,
      identityConfirmedAt: '2026-12-02T09:00:00.000Z',
      status: 'OPEN',
      outcome: null,
      refusalReason: null,
      closedAt: null,
      closedBy: null,
      createdAt: RECEIVED,
      ...over,
    },
    actions: [{ action: 'OPENED', admin: 'Admin One', counts: null, createdAt: RECEIVED }],
    matches: { deliveries: 3, quotes: 1, savedCustomers: 0, complaintsAboutThem: 0 },
    blocked: [{ reason: 'UNDER_WAY', count: 1 }],
    records: { erased: 0, waiting: 0 },
  }) as unknown as DataRequestDetailsAdminDto

function show(record: DataRequestDetailsAdminDto, language: 'en' | 'el' = 'en') {
  mockDetails.mockReturnValue({ currentData: record, isFetching: false, refetch: jest.fn() })
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <DataRequestDetails requestId="dr-1" />
    </I18nextProvider>,
  )
}

const head = () => screen.getByRole('heading', { level: 1 }).closest('header') as HTMLElement
const headings = () => screen.getAllByRole('heading', { level: 2 })

const CLOSED = { status: 'CLOSED', outcome: 'DONE', closedAt: '2026-12-03T10:00:00.000Z', closedBy: 'Admin Two' } as const

describe('the badge (AC-22, AC-23)', () => {
  it.each([
    ['en', 'Open', {}],
    ['en', 'Overdue', { dueAt: PAST }],
    ['en', 'Closed', CLOSED],
    // A closed request is never overdue, however old its due date.
    ['en', 'Closed', { ...CLOSED, dueAt: PAST }],
    ['el', 'Ανοιχτό', {}],
    ['el', 'Εκπρόθεσμο', { dueAt: PAST }],
    ['el', 'Κλειστό', CLOSED],
  ] as const)('%s: %s', (language, word, over) => {
    show(details(over as Partial<Request>), language)

    expect(within(head()).getByText(word, { exact: true })).toBeInTheDocument()
  })

  it('the head has the person, and the due date while it is open', () => {
    show(details())

    expect(head()).toHaveTextContent('+306912345678')
    expect(head()).toHaveTextContent(athensDayTime(FAR))
  })
})

describe('the cards (AC-22)', () => {
  it('open: identity, what is held, copy, erase, close, then the facts and the history', () => {
    show(details())

    const names = headings().map((h) => h.textContent)
    expect(names).toHaveLength(7)
    expect(names[6]).toBe('Record')
    const cards = headings().map((h) => h.closest('.rounded-xl') as HTMLElement)
    const [identity, holds, copy, erase, close, facts] = cards as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ]
    expect(identity).toHaveTextContent(athensDayTime('2026-12-02T09:00:00.000Z'))
    expect(holds).toHaveTextContent('Deliveries3')
    expect(within(copy).getByRole('button', { name: 'Download' })).toBeInTheDocument()
    expect(within(erase).getByRole('button', { name: /erase/i })).toBeInTheDocument()
    expect(within(close).getByRole('button', { name: /close/i })).toBeInTheDocument()
    // Row 402: the day it arrived, and no hour (nobody entered one).
    expect(facts).toHaveTextContent(`${athensDay(RECEIVED)}`)
    expect(facts).not.toHaveTextContent(athensDayTime(RECEIVED))
  })

  it('what blocks an erase stands before the Erase button, so a phone shows it first', () => {
    show(details())

    const blocked = screen.getByText('1 delivery is still under way.')
    const erase = screen.getByRole('button', { name: /erase/i })
    expect(blocked.compareDocumentPosition(erase) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('closed: the facts with the outcome and the history, and nothing left to press', () => {
    show(details(CLOSED as Partial<Request>))

    expect(headings()).toHaveLength(2)
    const record = screen.getByRole('heading', { level: 2, name: 'Record' }).closest('.rounded-xl') as HTMLElement
    expect(within(record).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText(/Admin Two/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
