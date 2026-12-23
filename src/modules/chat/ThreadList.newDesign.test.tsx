import React from 'react'
import { render, screen, fireEvent, act, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { ChatThreadRowAdminDto } from '../../backend-admin-sdk'
import { PartyIcon } from './PartyIcon'
import { ThreadList } from './ThreadList'

// Spec 0101, AC-11, AC-12 and AC-13: the inbox in the new design.

const mockThreadsQuery = jest.fn()
let mockUnreadCount = 0

jest.mock('../../api/chatApi', () => ({
  useGetChatThreadsQuery: (args: unknown, options: unknown) => mockThreadsQuery(args, options),
  useGetChatUnreadCountQuery: () => ({ data: { count: mockUnreadCount } }),
}))
jest.mock('./ChatLive', () => ({ useChatLive: () => false }))
jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))

type Args = { tab: string; search?: string; page: number }

function row(id: string, name: string, extra: Partial<ChatThreadRowAdminDto> = {}): ChatThreadRowAdminDto {
  return {
    id,
    kind: 'COURIER',
    courierId: `c-${id}`,
    partnerId: null,
    name,
    lastMessageAt: '2026-11-17T14:30:00.000Z',
    lastMessage: {
      id: `m-${id}`,
      threadId: id,
      senderKind: 'COURIER',
      senderName: name,
      body: 'At the door',
      deliveryId: null,
      orderReference: null,
      createdAt: '2026-11-17T14:30:00.000Z',
    },
    linkedDeliveryId: null,
    linkedOrderReference: null,
    unread: false,
    ...extra,
  }
}

function page(rows: ChatThreadRowAdminDto[], currentPage = 1, totalPages = 1) {
  return {
    data: rows,
    pagination: {
      currentPage,
      totalPages,
      totalItems: rows.length,
      prevPage: currentPage > 1 ? currentPage - 1 : null,
      nextPage: currentPage < totalPages ? currentPage + 1 : null,
    },
  }
}

// What RTK Query's hook answers. `currentData` is this very question's answer; `data` may be another question's.
const refetch = jest.fn()
function answer(extra: Record<string, unknown>) {
  return {
    data: undefined,
    currentData: undefined,
    error: undefined,
    isError: false,
    isFetching: false,
    isLoading: false,
    fulfilledTimeStamp: undefined,
    refetch,
    ...extra,
  }
}
const loaded = (value: ReturnType<typeof page>) => answer({ data: value, currentData: value })
// A new question on its way: RTK Query still holds the previous answer in `data`, and `currentData` is empty.
const loadingAfter = (previous: ReturnType<typeof page>) => answer({ data: previous, isFetching: true })

const nikos = row('1', 'Nikos Pappas')
const mia = row('2', 'Pizza Mia', { kind: 'PARTNER', courierId: null, partnerId: 'p-1' })

// The ALL tab's first page is answered; every other question is still on its way.
function onlyFirstPageAnswered(first: ReturnType<typeof page>) {
  mockThreadsQuery.mockImplementation((args: Args) =>
    args.tab === 'ALL' && !args.search && args.page === 1 ? loaded(first) : loadingAfter(first)
  )
}

const openTab = (name: RegExp) => fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0 })
function typeSearch(words: string) {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: words } })
  act(() => {
    jest.advanceTimersByTime(300)
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.useFakeTimers()
  mockUnreadCount = 0
})
afterEach(() => jest.useRealTimers())

describe('AC-11: the tabs', () => {
  it('names the Unread tab "Αδιάβαστα" in Greek', () => {
    mockThreadsQuery.mockReturnValue(loaded(page([])))
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <ThreadList activeThreadId={null} />
      </I18nextProvider>
    )
    expect(screen.getByRole('tab', { name: 'Αδιάβαστα' })).toBeInTheDocument()
  })

  it('shows the unread count on its tab dark, not red', () => {
    mockUnreadCount = 4
    mockThreadsQuery.mockReturnValue(loaded(page([])))
    render(<ThreadList activeThreadId={null} />)

    const count = within(screen.getByRole('tab', { name: /Unread/ })).getByText('4')
    expect(count).toHaveClass('bg-foreground')
    expect(count).not.toHaveClass('bg-destructive')
  })
})

describe('AC-12: a list row', () => {
  it('shows the icon of a rider or of a restaurant, not initials', () => {
    mockThreadsQuery.mockReturnValue(loaded(page([nikos, mia])))
    render(<ThreadList activeThreadId={null} />)

    const riderIcon = render(<PartyIcon kind="COURIER" />).container.innerHTML
    const restaurantIcon = render(<PartyIcon kind="PARTNER" />).container.innerHTML
    expect(riderIcon).not.toBe(restaurantIcon)

    const riderRow = screen.getByRole('link', { name: /Nikos Pappas/ })
    const restaurantRow = screen.getByRole('link', { name: /Pizza Mia/ })
    expect(riderRow.innerHTML).toContain(riderIcon)
    expect(restaurantRow.innerHTML).toContain(restaurantIcon)
    expect(within(riderRow).queryByText('NP')).toBeNull()
  })

  it('marks an unread row with the visible word "New" and a bolder message, and leaves a read one plain', () => {
    mockThreadsQuery.mockReturnValue(loaded(page([{ ...nikos, unread: true }, mia])))
    render(<ThreadList activeThreadId={null} />)

    const unread = screen.getByRole('link', { name: /Nikos Pappas/ })
    const read = screen.getByRole('link', { name: /Pizza Mia/ })
    expect(within(unread).getByText('New')).not.toHaveClass('sr-only')
    expect(within(unread).getByText('At the door')).toHaveClass('font-semibold')
    expect(within(read).queryByText('New')).toBeNull()
    expect(within(read).getByText('At the door')).not.toHaveClass('font-semibold')
  })

  it('says "Νέο" in Greek', () => {
    mockThreadsQuery.mockReturnValue(loaded(page([{ ...nikos, unread: true }])))
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <ThreadList activeThreadId={null} />
      </I18nextProvider>
    )
    expect(within(screen.getByRole('link', { name: /Nikos Pappas/ })).getByText('Νέο')).toBeInTheDocument()
  })

  it('never counts one person’s messages, whatever the total of unread ones', () => {
    mockUnreadCount = 7
    mockThreadsQuery.mockReturnValue(loaded(page([{ ...nikos, unread: true }])))
    render(<ThreadList activeThreadId={null} />)

    const unread = screen.getByRole('link', { name: /Nikos Pappas/ })
    // Besides the row's time, no figure stands anywhere in it.
    expect((unread.textContent ?? '').replace(/\d{1,2} \w{3}|\d{2}:\d{2}/, '')).not.toMatch(/\d/)
  })
})

describe('AC-13: the states of the list', () => {
  it('shows grey rows, said once as loading, on the first load', () => {
    mockThreadsQuery.mockReturnValue(answer({ isFetching: true, isLoading: true }))
    render(<ThreadList activeThreadId={null} />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading conversations…')
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByText(/No conversations/)).toBeNull()
  })

  it.each([
    ['another tab', () => openTab(/Couriers/)],
    ['a search', () => typeSearch('Mia')],
    ['another page', () => fireEvent.click(screen.getByRole('button', { name: 'Older' }))],
  ])('never shows the previous rows while %s loads', (_what, change) => {
    onlyFirstPageAnswered(page([nikos, mia], 1, 3))
    render(<ThreadList activeThreadId={null} />)
    expect(screen.getByRole('link', { name: /Nikos Pappas/ })).toBeInTheDocument()

    change()

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('Loading conversations…')).toBeInTheDocument()
    expect(screen.queryByText(/No conversation/)).toBeNull()
  })

  it('keeps the pager while another page of the same tab and search loads', () => {
    onlyFirstPageAnswered(page([nikos], 1, 3))
    render(<ThreadList activeThreadId={null} />)
    const older = screen.getByRole('button', { name: 'Older' })
    older.focus()

    fireEvent.click(older)

    expect(screen.getByText('Loading conversations…')).toBeInTheDocument()
    // The asked page's own number: the way back open, the way on closed.
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Newer' })).toBeEnabled()
    // The same button, so the keyboard's place stays on it.
    expect(screen.getByRole('button', { name: 'Older' })).toBe(older)
    expect(older).toHaveAttribute('aria-disabled', 'true')
    expect(older).toBeEnabled()
    expect(older).toHaveFocus()

    fireEvent.click(older)
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    expect(mockThreadsQuery).not.toHaveBeenCalledWith(expect.objectContaining({ page: 3 }), expect.anything())
  })

  it('lets you go back to page 1 when page 2 failed to load', () => {
    const first = page([nikos], 1, 3)
    mockThreadsQuery.mockImplementation((args: Args) =>
      args.page === 1 ? loaded(first) : answer({ data: first, error: { statusCode: 500 }, isError: true })
    )
    render(<ThreadList activeThreadId={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Older' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The conversations could not be loaded.')
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Newer' }))

    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Nikos Pappas/ })).toBeInTheDocument()
  })

  it.each([
    ['another tab', () => openTab(/Couriers/)],
    ['a search', () => typeSearch('Mia')],
  ])('drops the pager while %s loads, since it counted the other list', (_what, change) => {
    onlyFirstPageAnswered(page([nikos], 1, 3))
    render(<ThreadList activeThreadId={null} />)
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()

    change()

    expect(screen.queryByText(/Page \d of \d/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Older' })).toBeNull()
  })

  it('does not grey the rows while a poll or a live refresh asks again', () => {
    const value = page([nikos, mia])
    mockThreadsQuery.mockReturnValue(answer({ data: value, currentData: value, isFetching: true }))
    render(<ThreadList activeThreadId={null} />)

    expect(screen.getAllByRole('link')).toHaveLength(2)
    expect(screen.queryByText('Loading conversations…')).toBeNull()
  })

  it('shows a failed first load in a red box, and Try again asks once more', () => {
    mockThreadsQuery.mockReturnValue(answer({ error: { statusCode: 500 }, isError: true }))
    render(<ThreadList activeThreadId={null} />)

    const box = screen.getByRole('alert')
    expect(box).toHaveTextContent('The conversations could not be loaded.')
    expect(screen.queryByText('Loading conversations…')).toBeNull()
    // Nothing is known, so the list does not claim to be empty.
    expect(screen.queryByText(/No conversations/)).toBeNull()

    fireEvent.click(within(box).getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
    // The button is about to go away: the keyboard's place is not lost to the page.
    expect(document.body).not.toHaveFocus()
  })

  it('keeps the rows under a yellow line when a refresh failed', () => {
    const value = page([nikos])
    mockThreadsQuery.mockReturnValue(
      answer({ data: value, currentData: value, error: { statusCode: 500 }, isError: true })
    )
    render(<ThreadList activeThreadId={null} />)

    expect(screen.queryByRole('alert')).toBeNull()
    const line = screen.getByRole('status')
    expect(line).toHaveTextContent('Could not refresh.')
    expect(line).toHaveClass('bg-warning-soft')
    const rowLink = screen.getByRole('link', { name: /Nikos Pappas/ })
    // Over the rows, not under them.
    expect(line.compareDocumentPosition(rowLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(within(line).getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('tells nothing yet apart from nothing matching', () => {
    mockThreadsQuery.mockReturnValue(loaded(page([])))
    render(<ThreadList activeThreadId={null} />)
    expect(screen.getByText(/No conversations yet/)).toBeInTheDocument()

    typeSearch('zzz')
    expect(screen.getByText('No conversation matches “zzz”.')).toBeInTheDocument()
    expect(screen.queryByText(/No conversations yet/)).toBeNull()
  })

  // Row 115: the open thread, read and so dropped by the server, stays on the Unread tab.
  it('keeps the open thread on the Unread tab through a poll and a failed refresh', () => {
    let unreadAnswer = loaded(page([{ ...nikos, unread: true }]))
    mockThreadsQuery.mockImplementation((args: Args) => (args.tab === 'UNREAD' ? unreadAnswer : loaded(page([]))))
    const view = render(<ThreadList activeThreadId="1" />)
    openTab(/Unread/)

    const emptied = page([])
    for (const next of [
      loaded(emptied),
      answer({ data: emptied, currentData: emptied, isFetching: true }),
      answer({ data: emptied, currentData: emptied, error: { statusCode: 500 }, isError: true }),
    ]) {
      unreadAnswer = next
      view.rerender(<ThreadList activeThreadId="1" />)
      expect(screen.getByRole('link', { name: /Nikos Pappas/ })).toHaveAttribute('data-unread', 'false')
      expect(screen.queryByText(/Nothing waiting/)).toBeNull()
    }
  })
})
