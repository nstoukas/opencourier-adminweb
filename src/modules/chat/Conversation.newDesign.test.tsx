import React from 'react'
import { render, screen, fireEvent, act, within } from '@testing-library/react'
import type { ChatMessageAdminDto, ChatThreadAdminDto } from '../../backend-admin-sdk'
import { Conversation } from './Conversation'
import { PartyIcon } from './PartyIcon'

// Spec 0101, AC-14 to AC-17: the open conversation in the new design.

const mockThreadQuery = jest.fn()
const mockMessagesQuery = jest.fn()
const mockLoadOlder = jest.fn()
const mockSend = jest.fn()
const mockMarkRead = jest.fn()

jest.mock('../../api/chatApi', () => ({
  useGetChatThreadQuery: () => mockThreadQuery(),
  useGetChatMessagesQuery: () => mockMessagesQuery(),
  useLazyGetChatMessagesQuery: () => [mockLoadOlder, { isFetching: false }],
  useMarkChatThreadReadMutation: () => [mockMarkRead],
  useSendChatMessageMutation: () => [mockSend],
}))
jest.mock('./ChatLive', () => ({ useChatLive: () => true }))
jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))

const thread: ChatThreadAdminDto = {
  id: 't-1',
  kind: 'COURIER',
  courierId: 'courier-1',
  partnerId: null,
  name: 'Kostas Karas',
  phoneNumber: '+306912345678',
  courierStatus: 'ONLINE',
  activeDeliveries: [{ id: 'del-1', orderReference: 'ORD-101', status: 'DISPATCHED' as never }],
  moreActiveDeliveries: 0,
  quickReplies: [],
  dispatchLastReadAt: null,
}

function message(id: string, extra: Partial<ChatMessageAdminDto> = {}): ChatMessageAdminDto {
  return {
    id,
    threadId: 't-1',
    senderKind: 'COURIER',
    senderName: 'Kostas Karas',
    body: `Line ${id}`,
    deliveryId: null,
    orderReference: null,
    createdAt: '2026-11-17T14:10:00.000Z',
    ...extra,
  }
}

// What RTK Query's hook answers, for one question.
const threadRefetch = jest.fn()
const messagesRefetch = jest.fn()
function answer(refetch: jest.Mock, extra: Record<string, unknown>) {
  return {
    data: undefined,
    currentData: undefined,
    error: undefined,
    isError: false,
    isSuccess: false,
    isFetching: false,
    isLoading: false,
    fulfilledTimeStamp: undefined,
    refetch,
    ...extra,
  }
}
const loaded = (refetch: jest.Mock, value: unknown) =>
  answer(refetch, { data: value, currentData: value, isSuccess: true })
const failure = (refetch: jest.Mock, statusCode: number, held?: unknown) =>
  answer(refetch, { data: held, currentData: held, error: { statusCode }, isError: true })

const threadIs = (value: ChatThreadAdminDto) => mockThreadQuery.mockReturnValue(loaded(threadRefetch, value))
const messagesAre = (value: ChatMessageAdminDto[]) =>
  mockMessagesQuery.mockReturnValue(loaded(messagesRefetch, value))

const show = () => render(<Conversation threadId="t-1" />)
const answerBox = () => screen.getByLabelText('Message to Kostas Karas')

beforeEach(() => {
  jest.clearAllMocks()
  mockMarkRead.mockResolvedValue({ data: {} })
  threadIs(thread)
  messagesAre([message('1')])
})

describe('AC-14: the head', () => {
  it('links a rider’s name to the rider’s page', () => {
    show()
    const heading = screen.getByRole('heading', { level: 2 })
    expect(within(heading).getByRole('link', { name: 'Kostas Karas' })).toHaveAttribute('href', '/couriers/courier-1')
  })

  it('links a restaurant’s name to the restaurant’s page', () => {
    threadIs({ ...thread, kind: 'PARTNER', courierId: null, partnerId: 'p-9', name: 'Pizza Mia', courierStatus: null })
    show()
    expect(screen.getByRole('link', { name: 'Pizza Mia' })).toHaveAttribute('href', '/partners/p-9')
  })

  it('shows the same icon as the list, not initials', () => {
    const icon = render(<PartyIcon kind="COURIER" />)
    const markup = icon.container.innerHTML
    icon.unmount()

    const { container } = show()
    expect(container.innerHTML).toContain(markup)
    expect(screen.queryByText('KK')).toBeNull()
  })

  it('keeps the Call words for a screen reader, on a button 48 px on a phone', () => {
    show()
    const call = screen.getByRole('link', { name: 'Call Kostas' })
    expect(call).toHaveAttribute('href', 'tel:+306912345678')
    expect(call).toHaveClass('max-md:size-12')
    // Out of sight on a phone, never display: none, which would take the name from a screen reader.
    expect(within(call).getByText('Call Kostas')).toHaveClass('max-md:sr-only')
    expect(within(call).getByText('Call Kostas')).not.toHaveClass('max-md:hidden')
  })

  it('does not cut the name', () => {
    show()
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveClass('truncate')
  })

  it('lists the active orders in one box, a line each with order, status in words and Open, then "and N more"', () => {
    const five = [1, 2, 3, 4, 5].map((n) => ({ id: `del-${n}`, orderReference: `ORD-${n}`, status: 'DISPATCHED' as never }))
    threadIs({ ...thread, activeDeliveries: five, moreActiveDeliveries: 3 })
    show()

    const box = screen.getByRole('list', { name: 'Active deliveries' })
    const lines = within(box).getAllByRole('listitem')
    expect(lines).toHaveLength(6)
    five.forEach((delivery, index) => {
      const line = lines[index] as HTMLElement
      // Words beside the order, in one run of text, not a badge of their own.
      expect(within(line).getByText(delivery.orderReference, { selector: 'span.font-medium', exact: false }).parentElement)
        .toHaveTextContent(`#${delivery.orderReference} · Dispatched`)
      const open = within(line).getByRole('link', { name: `Open #${delivery.orderReference}` })
      expect(open).toHaveAttribute('href', `/deliveries/${delivery.id}`)
    })
    expect(lines[5]).toHaveTextContent('and 3 more')
    // On a phone the box has a ceiling and scrolls inside; its links are how Tab reaches into it.
    expect(box).toHaveClass('max-md:max-h-28', 'max-md:overflow-y-auto')
  })
})

describe('AC-15: the messages', () => {
  it('puts dispatch dark at the right with "Sent", the other side grey at the left, and never says read', () => {
    messagesAre([
      message('1', { body: 'At the door' }),
      message('2', {
        body: 'Thank you',
        senderKind: 'DISPATCH',
        senderName: 'Elena',
        deliveryId: 'del-1',
        orderReference: 'ORD-101',
      }),
    ])
    const { container } = show()

    const theirs = screen.getByText('At the door')
    const ours = screen.getByText('Thank you')
    expect(theirs).toHaveClass('bg-muted')
    expect(theirs.closest('li')).toHaveClass('items-start')
    expect(ours).toHaveClass('bg-primary')
    expect(ours.closest('li')).toHaveClass('items-end')
    expect(ours.closest('li')).toHaveTextContent(/Elena · .*\d{2}:\d{2} · #ORD-101 · Sent/)
    expect(theirs.closest('li')).not.toHaveTextContent('Sent')
    expect(container.textContent).not.toMatch(/\bread\b/i)
  })

  it('draws a system line centred and muted on a neutral ground', () => {
    messagesAre([message('1', { senderKind: 'SYSTEM', senderName: null, body: 'Reported: flat tire' })])
    show()

    const line = screen.getByText(/Reported: flat tire/)
    expect(line.closest('li')).toHaveClass('justify-center')
    expect(line).toHaveClass('bg-muted', 'text-muted-foreground', 'text-center')
    expect(line.className).not.toMatch(/destructive|warning/)
  })

  it('keeps "Show earlier messages" after a failure, and drops it only when the server has no more', async () => {
    const fifty = Array.from({ length: 50 }, (_, index) => message(`m-${index}`))
    messagesAre(fifty)
    mockLoadOlder
      .mockResolvedValueOnce({ error: { statusCode: 500 } })
      .mockResolvedValueOnce({ data: [message('old', { body: 'From last week' })] })
      .mockResolvedValueOnce({ data: [] })
    show()
    const button = () => screen.queryByRole('button', { name: 'Show earlier messages' })
    // Pressing, then letting the mocked answer arrive.
    const press = () =>
      act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Show earlier messages' }))
        await Promise.resolve()
      })

    await press()
    expect(screen.getByRole('alert')).toHaveTextContent('The earlier messages could not be loaded.')
    expect(button()).toBeEnabled()

    // It works on the next try: the words go, and there may be still more.
    await press()
    expect(screen.getByText('From last week')).toBeInTheDocument()
    expect(screen.queryByText('The earlier messages could not be loaded.')).toBeNull()
    expect(button()).toBeInTheDocument()

    await press()
    expect(button()).toBeNull()
  })
})

describe('AC-16: the thread itself', () => {
  const wayBack = () => screen.getByRole('link', { name: 'Back to Messages' })

  it('says it is loading, with the way back', () => {
    mockThreadQuery.mockReturnValue(answer(threadRefetch, { isFetching: true, isLoading: true }))
    show()
    expect(screen.getByRole('status')).toHaveTextContent('Loading the conversation…')
    expect(wayBack()).toHaveAttribute('href', '/chat')
  })

  it('says there is no such conversation on a 404, with the way back', () => {
    mockThreadQuery.mockReturnValue(failure(threadRefetch, 404))
    show()
    expect(screen.getByRole('alert')).toHaveTextContent('There is no such conversation.')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(wayBack()).toHaveAttribute('href', '/chat')
  })

  it('does not claim there is no such conversation on a 500, and offers Try again', () => {
    mockThreadQuery.mockReturnValue(failure(threadRefetch, 500))
    show()
    expect(screen.getByRole('alert')).toHaveTextContent('The conversation could not be loaded.')
    expect(screen.queryByText('There is no such conversation.')).toBeNull()
    expect(wayBack()).toHaveAttribute('href', '/chat')

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(threadRefetch).toHaveBeenCalledTimes(1)
  })

  const messagesGroup = () => screen.getByRole('group', { name: /Kostas Karas/ })

  it('gives the keyboard’s place to the messages when Try again worked', () => {
    mockThreadQuery.mockReturnValue(failure(threadRefetch, 500))
    const view = show()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    threadIs(thread)
    view.rerender(<Conversation threadId="t-1" />)

    expect(messagesGroup()).toHaveFocus()
  })

  it('does not take the focus when the thread loads without a retry', () => {
    mockThreadQuery.mockReturnValue(failure(threadRefetch, 500))
    const view = show()

    // A poll, not the button, brought the answer.
    threadIs(thread)
    view.rerender(<Conversation threadId="t-1" />)

    expect(messagesGroup()).not.toHaveFocus()
    expect(document.body).toHaveFocus()
  })

  it('does not mark the thread read while the thread itself has failed, only once it is on screen', () => {
    mockThreadQuery.mockReturnValue(failure(threadRefetch, 500))
    const view = show()
    expect(mockMarkRead).not.toHaveBeenCalled()

    threadIs(thread)
    view.rerender(<Conversation threadId="t-1" />)

    expect(mockMarkRead).toHaveBeenCalledTimes(1)
    expect(mockMarkRead).toHaveBeenCalledWith('t-1')
  })

  it('keeps the head and says nothing when only a refresh failed', () => {
    mockThreadQuery.mockReturnValue(failure(threadRefetch, 500, thread))
    show()
    expect(screen.getByRole('heading', { level: 2, name: 'Kostas Karas' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(/could not/i)).toBeNull()
  })
})

describe('AC-16 and AC-17: the messages of an open thread', () => {
  const head = () => screen.getByRole('heading', { level: 2, name: 'Kostas Karas' })

  it('greys the messages while they load, under the head and over the answer box', () => {
    mockMessagesQuery.mockReturnValue(answer(messagesRefetch, { isFetching: true, isLoading: true }))
    show()
    expect(screen.getByText('Loading…').closest('[role="status"]')).not.toBeNull()
    expect(head()).toBeInTheDocument()
    expect(answerBox()).toBeInTheDocument()
    expect(screen.queryByText(/No messages yet/)).toBeNull()
  })

  it('shows a failed first load in a red box with Try again, keeping head, answer box and typed text', () => {
    mockMessagesQuery.mockReturnValue(answer(messagesRefetch, { isFetching: true, isLoading: true }))
    const view = show()
    fireEvent.change(answerBox(), { target: { value: 'Half a sentence' } })

    mockMessagesQuery.mockReturnValue(failure(messagesRefetch, 500))
    view.rerender(<Conversation threadId="t-1" />)

    expect(screen.getByRole('alert')).toHaveTextContent('The messages could not be loaded.')
    expect(screen.queryByText('Loading…')).toBeNull()
    expect(screen.queryByText(/No messages yet/)).toBeNull()
    expect(head()).toBeInTheDocument()
    expect(answerBox()).toHaveValue('Half a sentence')

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(messagesRefetch).toHaveBeenCalledTimes(1)
    expect(document.body).not.toHaveFocus()
    expect(answerBox()).toHaveValue('Half a sentence')
  })

  it('puts a yellow line over the messages when a refresh failed', () => {
    mockMessagesQuery.mockReturnValue(failure(messagesRefetch, 500, [message('1')]))
    show()

    expect(screen.queryByRole('alert')).toBeNull()
    const line = screen.getByText('Could not refresh.').closest('[role="status"]') as HTMLElement
    expect(line).toHaveClass('bg-warning-soft')
    const first = screen.getByText('Line 1')
    expect(line.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(answerBox()).toBeInTheDocument()
  })

  it('says when there are no messages yet', () => {
    messagesAre([])
    show()
    expect(screen.getByText('No messages yet. Write the first one below.')).toBeInTheDocument()
  })

  it('says a message is sending, then offers to retry it on a button 48 px on a phone', async () => {
    let finish: (result: unknown) => void = () => {}
    mockSend.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    show()

    fireEvent.change(answerBox(), { target: { value: 'On my way' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(screen.getByText('Sending…')).toBeInTheDocument()

    await act(async () => {
      finish({ error: { statusCode: 500 } })
      await Promise.resolve()
    })
    expect(screen.getByRole('button', { name: 'Not sent, click to retry' })).toHaveClass('max-md:min-h-12')
  })

  it('AC-17: has a 48 px Send on a phone', () => {
    show()
    expect(screen.getByRole('button', { name: 'Send' })).toHaveClass('max-md:min-h-12')
  })
})
