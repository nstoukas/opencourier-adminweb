import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { DataRequestAdminDto } from '@/backend-admin-sdk'
import { DataRequestsPage } from './DataRequestsPage'

// A plain anchor, with the route's [requestId] filled in from the query, as Next.js does.
jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    let resolvedHref = href
    if (typeof href === 'object' && href !== null) {
      let path = href.pathname || ''
      for (const [key, value] of Object.entries(href.query || {})) {
        path = path.replace(`[${key}]`, String(value))
      }
      resolvedHref = path
    }
    return (
      <a href={resolvedHref} {...rest}>
        {children}
      </a>
    )
  }
})

const mockUseGetDataRequestsQuery = jest.fn()
jest.mock('../../../api/dataRequestApi', () => ({
  // listQuery fills in what else the page reads of an answer.
  useGetDataRequestsQuery: (arg: unknown, opts: unknown) => require('../../../test-utils/listQuery').listQuery(mockUseGetDataRequestsQuery(arg, opts)),
  useOpenDataRequestMutation: () => [jest.fn(), { isLoading: false }],
}))

let mockPageVisible = true
jest.mock('../../../hooks/usePageVisible', () => ({
  usePageVisible: () => mockPageVisible,
}))

// Spec 0078 (AC-13, AC-20): the list of requests. Open ones say how long is left from their due day; closed ones say
// how they ended; a customer's phone shows only while the request is open.
describe('DataRequestsPage (spec 0078, AC-13)', () => {
  const NOW = new Date('2026-12-17T10:00:00.000Z')
  const endOfAthensDay = (day: string) => `${day}T21:59:59.999Z`

  const request = (overrides: Partial<DataRequestAdminDto> = {}): DataRequestAdminDto => ({
    id: 'dr-1',
    kind: 'ACCESS',
    subjectKind: 'CUSTOMER',
    phone: '+306912345678',
    courierId: null,
    partnerId: null,
    subjectName: null,
    receivedAt: '2026-12-01T08:00:00.000Z',
    dueAt: endOfAthensDay('2026-12-20'),
    identityConfirmedAt: null,
    status: 'OPEN',
    outcome: null,
    refusalReason: null,
    closedAt: null,
    closedBy: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  })

  const page = (rows: DataRequestAdminDto[], total = rows.length, pageNo = 1) => ({
    currentData: { data: rows, total, page: pageNo, perPage: 20 },
    isError: false,
    isFetching: false,
  })

  const openRows = [
    request({ id: 'dr-late', kind: 'ERASURE', dueAt: endOfAthensDay('2026-12-16') }),
    request({ id: 'dr-today', kind: 'ACCESS', dueAt: endOfAthensDay('2026-12-17'), phone: null, subjectKind: 'RIDER', courierId: 'c-1', subjectName: 'Maria Papa' }),
    request({
      id: 'dr-later',
      kind: 'CORRECTION',
      dueAt: endOfAthensDay('2026-12-20'),
      phone: null,
      subjectKind: 'RESTAURANT',
      partnerId: 'p-1',
      subjectName: 'Volos Kitchen',
    }),
  ]

  const closedRows = [
    request({
      id: 'dr-closed',
      status: 'CLOSED',
      phone: null,
      outcome: 'PARTLY_DONE',
      closedAt: '2026-12-10T10:00:00.000Z',
      closedBy: 'Admin One',
      dueAt: endOfAthensDay('2026-12-01'),
    }),
  ]

  // The arguments the list was last asked with.
  const lastArgs = () => mockUseGetDataRequestsQuery.mock.calls[mockUseGetDataRequestsQuery.mock.calls.length - 1][0]

  function renderPage(language: 'en' | 'el' = 'en') {
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <DataRequestsPage />
      </I18nextProvider>
    )
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockPageVisible = true
    jest.useFakeTimers({ now: NOW })
    mockUseGetDataRequestsQuery.mockImplementation((arg: { status: string }) =>
      arg.status === 'OPEN' ? page(openRows) : page(closedRows)
    )
  })
  afterEach(() => jest.useRealTimers())

  const rowOf = (id: string) => {
    const link = screen.getAllByRole('link').find((a) => a.getAttribute('href') === `/data-requests/${id}`)
    if (!link) throw new Error(`no row links to ${id}`)
    return link.closest('tr') as HTMLElement
  }

  it('has Open and Closed tabs and asks for the open ones first, page 1', () => {
    renderPage()
    expect(screen.getByRole('tab', { name: 'Open' })).toHaveAttribute('data-state', 'active')
    expect(screen.getByRole('tab', { name: 'Closed' })).toHaveAttribute('data-state', 'inactive')
    expect(lastArgs()).toEqual({ status: 'OPEN', page: 1, perPage: 20 })
  })

  it('open rows say "Overdue" in red and in words, "Due today", or the days left, from dueAt against now', () => {
    renderPage()
    const late = within(rowOf('dr-late')).getByText('Overdue')
    expect(late).toHaveClass('text-destructive')
    const today = within(rowOf('dr-today')).getByText('Due today')
    expect(today).not.toHaveClass('text-destructive')
    expect(within(rowOf('dr-later')).getByText('3 days left')).not.toHaveClass('text-destructive')
    expect(screen.getAllByText('Overdue')).toHaveLength(1)
  })

  it('in Greek the same words are Greek', () => {
    renderPage('el')
    expect(within(rowOf('dr-late')).getByText('Εκπρόθεσμο')).toHaveClass('text-destructive')
    expect(within(rowOf('dr-today')).getByText('Λήγει σήμερα')).toBeInTheDocument()
    expect(within(rowOf('dr-later')).getByText('Απομένουν 3 ημέρες')).toBeInTheDocument()
  })

  it('names who each open request is about: a customer by phone, a rider or restaurant by name', () => {
    renderPage()
    expect(within(rowOf('dr-late')).getByText('Customer +306912345678')).toBeInTheDocument()
    expect(within(rowOf('dr-today')).getByText('Maria Papa')).toBeInTheDocument()
    expect(within(rowOf('dr-later')).getByText('Volos Kitchen')).toBeInTheDocument()
  })

  it('each row links to its own request page', () => {
    renderPage()
    expect(screen.getByRole('link', { name: 'Erase their data' })).toHaveAttribute('href', '/data-requests/dr-late')
    expect(screen.getByRole('link', { name: 'See their data' })).toHaveAttribute('href', '/data-requests/dr-today')
    expect(screen.getByRole('link', { name: 'Correct their data' })).toHaveAttribute('href', '/data-requests/dr-later')
  })

  it('the Closed tab asks for closed requests and shows the outcome, with a customer only as "A customer"', () => {
    renderPage()
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Closed' }), { button: 0 })
    expect(lastArgs()).toEqual({ status: 'CLOSED', page: 1, perPage: 20 })
    const row = rowOf('dr-closed')
    expect(within(row).getByText('Partly done')).toBeInTheDocument()
    expect(within(row).getByText('A customer')).toBeInTheDocument()
    expect(row).not.toHaveTextContent('+306912345678')
    expect(row).not.toHaveTextContent('Overdue')
    expect(screen.getByRole('columnheader', { name: 'State' })).toBeInTheDocument()
  })

  it.each([
    ['OPEN', 'No open requests.'],
    ['CLOSED', 'No closed requests.'],
  ])('an empty %s list says so', (status, words) => {
    mockUseGetDataRequestsQuery.mockReturnValue(page([]))
    renderPage()
    if (status === 'CLOSED') fireEvent.mouseDown(screen.getByRole('tab', { name: 'Closed' }), { button: 0 })
    expect(screen.getByText(words)).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('a list that failed to load says so, and never "No open requests."', () => {
    mockUseGetDataRequestsQuery.mockReturnValue({ currentData: undefined, isError: true, isFetching: false })
    renderPage()
    expect(screen.getByRole('alert')).toHaveTextContent('The requests could not be loaded. Try again in a moment.')
    expect(screen.queryByRole('table')).toBeNull()
    // Review of slice 3: no empty line under the error.
    expect(screen.queryByText('No open requests.')).toBeNull()
    expect(screen.queryByText('Loading…')).toBeNull()
  })

  it('a failed refresh of a list that has rows keeps the rows and says it could not refresh', () => {
    // The day of listQuery's last answer, so the line has the time alone.
    jest.useFakeTimers({ now: new Date('2026-12-23T19:00:00Z') })
    mockUseGetDataRequestsQuery.mockReturnValue({ ...page(openRows), isError: true })
    renderPage()
    // Spec 0099 (AC-11): a line above the rows, not the failed load's alert.
    expect(screen.getByRole('status')).toHaveTextContent('Could not refresh. Shown as of 20:14.')
    jest.useRealTimers()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('pages through the list, and a tab change goes back to page 1', () => {
    mockUseGetDataRequestsQuery.mockImplementation((arg: { page: number }) => page(openRows, 45, arg.page))
    renderPage()
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to previous page' })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))
    expect(lastArgs()).toEqual({ status: 'OPEN', page: 2, perPage: 20 })
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))
    expect(screen.getByRole('button', { name: 'Go to next page' })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Go to previous page' }))
    expect(lastArgs()).toEqual({ status: 'OPEN', page: 2, perPage: 20 })
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Closed' }), { button: 0 })
    expect(lastArgs()).toEqual({ status: 'CLOSED', page: 1, perPage: 20 })
  })

  it('no paging controls when everything fits on one page', () => {
    renderPage()
    expect(screen.queryByRole('button', { name: 'Go to next page' })).toBeNull()
  })

  it('polls every minute only while the page is visible', () => {
    renderPage()
    expect(mockUseGetDataRequestsQuery).toHaveBeenLastCalledWith(expect.anything(), { refetchOnFocus: true, pollingInterval: 60_000 })
    jest.clearAllMocks()
    mockPageVisible = false
    renderPage()
    expect(mockUseGetDataRequestsQuery).toHaveBeenLastCalledWith(expect.anything(), { refetchOnFocus: true, pollingInterval: 0 })
  })

  it('offers a New Request button', () => {
    renderPage()
    expect(screen.getByRole('button', { name: 'New Request' })).toBeInTheDocument()
  })
})
