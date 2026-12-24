// Spec 0101, AC-7: a dialog opened from a board row stays open, with what was chosen or typed, when the board's next
// answer changes or drops the row. The dialogs here are the real ones; only the server and Radix's Select are stood in for.
import React from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { DispatchAttentionRowDto } from '@/backend-admin-sdk'
import { DeliveryAdminDtoStatusEnum } from '@/backend-admin-sdk'
import { AttentionList } from './AttentionList'

// Radix's Select cannot be driven in jsdom: plain options that report the chosen value.
jest.mock('@radix-ui/react-select', () => {
  const MockReact = require('react') as typeof import('react')
  const Choose = MockReact.createContext<(value: string) => void>(() => {})
  const Box = ({ children }: any) => <div>{children}</div>
  return {
    Root: ({ children, onValueChange }: any) => <Choose.Provider value={onValueChange}>{children}</Choose.Provider>,
    Trigger: ({ children }: any) => <button type="button">{children}</button>,
    Value: ({ placeholder }: any) => <span>{placeholder}</span>,
    Item: ({ children, value }: any) => {
      const choose = MockReact.useContext(Choose)
      return (
        <div role="option" aria-selected="false" onClick={() => choose(value)}>
          {children}
        </div>
      )
    },
    Icon: Box,
    Portal: Box,
    Content: Box,
    Viewport: Box,
    ItemText: Box,
    ItemIndicator: Box,
    Group: Box,
    Label: Box,
    Separator: () => <hr />,
    ScrollUpButton: Box,
    ScrollDownButton: Box,
  }
})

const mockAssign = jest.fn()
const mockWithdraw = jest.fn()
const mockDecline = jest.fn()
const mockLoadDelivery = jest.fn()
// Each mutation answers like RTK Query's: a call that returns an object with `unwrap`.
// A spy that returns a promise of its own decides when the server answers.
const mockAnswer = (spy: jest.Mock) => (arg: unknown) => {
  const later = spy(arg)
  return { unwrap: () => later ?? Promise.resolve({ riderSetOffline: true }) }
}

// Row 369: the Assign and Reassign dialogs ask whether dispatch is stopped. No stop here.
jest.mock('../../api/dispatchStopApi', () => ({ useGetDispatchStopsQuery: () => ({ data: undefined }) }))

jest.mock('../../api/deliveriesApi', () => ({
  useMarkDeliveryIssueHandledMutation: () => [jest.fn(), { isLoading: false }],
  useAssignDeliveryToCourierMutation: () => [mockAnswer(mockAssign), { isLoading: false }],
  useWithdrawOfferMutation: () => [mockAnswer(mockWithdraw), { isLoading: false }],
  useLazyGetDeliveryQuery: () => [mockLoadDelivery, { isFetching: false }],
}))
jest.mock('../../api/couriersApi', () => ({
  useGetAllCouriersQuery: () => ({
    data: [{ id: 'c-1', firstName: 'Alice', lastName: 'Rider', status: 'ONLINE' }],
    isFetching: false,
  }),
}))
jest.mock('../../api/removalRequestApi', () => ({
  useApproveRemovalRequestMutation: () => [jest.fn(), { isLoading: false }],
  useDeclineRemovalRequestMutation: () => [mockAnswer(mockDecline), { isLoading: false }],
}))

const nowMs = new Date('2026-11-09T14:30:00.000Z').getTime()

function row(id: string, over: Partial<DispatchAttentionRowDto> = {}): DispatchAttentionRowDto {
  return {
    id,
    kind: 'RESTAURANT_LATE',
    since: '2026-11-09T14:20:00.000Z',
    deliveryId: `del-${id}`,
    sosId: null,
    issueId: null,
    threadId: null,
    status: DeliveryAdminDtoStatusEnum.AssigningCourier,
    courierId: null,
    orderReference: id,
    restaurantName: 'Grill',
    riderName: 'Nikos',
    customerLabel: 'Maria',
    detail: `Words of ${id}`,
    held: false,
    ...over,
  }
}

const first = row('first')
const last = row('last')
const waiting = row('mid', { kind: 'WAITING_FOR_RIDER' })
const offer = row('mid', { kind: 'OFFER_UNANSWERED', offeredCourierId: 'c-9' })
const removal = row('mid', { kind: 'REMOVAL_REQUEST', removalRequestId: 'rr-1', courierId: 'c-9' })
// The same delivery under another kind, which the server sends as another id.
const changed = row('mid-late', { deliveryId: 'del-mid', orderReference: 'mid', detail: 'Now late' })

// The sentence of every row on screen, top to bottom. A test id still finds rows behind an open dialog.
const rowsOnScreen = () =>
  screen.getAllByTestId('attention-row').map((li) => /Words of \w+|Now late|Newer words/.exec(li.textContent ?? '')?.[0])

const title = () => screen.getByText(/^Needs attention/)
// Radix moves focus on a timer after a dialog opens or closes.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)))
const press = async (name: string | RegExp) => {
  const button = screen.getByRole('button', { name })
  button.focus()
  fireEvent.click(button)
  await settle()
}

// Each dialog a row can open: how to choose or type in it, how to see that it is still there, and how to send it.
const dialogs = [
  {
    name: 'Assign',
    row: waiting,
    fill: async () => {
      await press(/^Assign courier$/i)
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /Alice Rider/ }))
    },
    send: () => press(/^Assign courier$/i),
    sent: () => expect(mockAssign).toHaveBeenCalledWith(expect.objectContaining({ deliveryId: 'del-mid', courierId: 'c-1' })),
    close: () => press('Cancel'),
  },
  {
    name: 'Withdraw',
    row: offer,
    fill: async () => {
      await press('Withdraw offer')
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'phone is dead' } })
    },
    send: () => press('Withdraw'),
    sent: () =>
      expect(mockWithdraw).toHaveBeenCalledWith(
        expect.objectContaining({ deliveryId: 'del-mid', courierId: 'c-9', reason: 'phone is dead' })
      ),
    close: () => press('Not now'),
  },
  {
    name: 'Decline',
    row: removal,
    fill: async () => {
      await press('Decline')
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'nearly there' } })
    },
    send: () => press('Decline'),
    sent: () => expect(mockDecline).toHaveBeenCalledWith({ id: 'rr-1', note: 'nearly there' }),
    close: () => press('Keep it open'),
  },
]

beforeEach(() => {
  jest.clearAllMocks()
  mockLoadDelivery.mockReturnValue({
    unwrap: () => Promise.resolve({ matchedCourierId: 'c-9', courierId: null, offeredAt: '2026-11-09T14:19:00.000Z' }),
  })
})

describe.each(dialogs)('the $name dialog of a board row (spec 0101, AC-7)', (dialog) => {
  const open = async () => {
    const view = render(<AttentionList rows={[first, dialog.row, last]} more={2} nowMs={nowMs} />)
    await dialog.fill()
    const show = async (rows: DispatchAttentionRowDto[]) => {
      view.rerender(<AttentionList rows={rows} more={2} nowMs={nowMs} />)
      await settle()
    }
    return show
  }

  it('stays with its content when the row changes kind and id; the old row keeps its place and is not counted', async () => {
    const show = await open()
    await show([first, changed, last])
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(rowsOnScreen()).toEqual(['Words of first', 'Words of mid', 'Now late', 'Words of last'])
    // 3 rows sent and 2 more; the kept one is not counted.
    expect(title()).toHaveTextContent('Needs attention · 5')
    await dialog.send()
    dialog.sent()
  })

  it('stays when the row leaves the board, and the row goes when the dialog closes, the focus going to the heading', async () => {
    const show = await open()
    await show([first, last])
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(rowsOnScreen()).toEqual(['Words of first', 'Words of mid', 'Words of last'])
    expect(title()).toHaveTextContent('Needs attention · 4')

    await dialog.close()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(rowsOnScreen()).toEqual(['Words of first', 'Words of last'])
    expect(document.activeElement).toBe(title())
  })

  it('stays when the server sends the row again, which takes its place, newest words and all', async () => {
    const show = await open()
    const again = { ...dialog.row, detail: 'Newer words' }
    await show([again, first, last])
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(rowsOnScreen()).toEqual(['Newer words', 'Words of first', 'Words of last'])
    expect(title()).toHaveTextContent('Needs attention · 5')

    // Dropped after that: kept as last sent, at the last place it had.
    await show([first, last])
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(rowsOnScreen()).toEqual(['Newer words', 'Words of first', 'Words of last'])
    await dialog.send()
    dialog.sent()
  })

  it('once closed, a row still on the board leaves at once like any other', async () => {
    const show = await open()
    await dialog.close()
    await show([first, last])
    expect(rowsOnScreen()).toEqual(['Words of first', 'Words of last'])
  })
})

describe('a slow Assign from one row (spec 0101, AC-7)', () => {
  it('closing after another row’s dialog has opened does not drop that row when it leaves', async () => {
    const other = row('other', { kind: 'WAITING_FOR_RIDER' })
    let answer: (value: unknown) => void = () => {}
    mockAssign.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const view = render(<AttentionList rows={[waiting, other]} more={0} nowMs={nowMs} />)
    const openOn = async (index: number) => {
      const li = screen.getAllByTestId('attention-row')[index] as HTMLElement
      fireEvent.click(within(li).getByRole('button', { name: /^Assign courier$/i }))
      await settle()
    }

    await openOn(0)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /Alice Rider/ }))
    await press(/^Assign courier$/i)
    // Not answered yet: the admin gives up on this dialog and opens the other row's.
    await press('Cancel')
    await openOn(1)
    answer({})
    await settle()

    view.rerender(<AttentionList rows={[waiting]} more={0} nowMs={nowMs} />)
    await settle()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(rowsOnScreen()).toEqual(['Words of mid', 'Words of other'])
  })
})

describe('the keyboard place when a row leaves (spec 0101, AC-7)', () => {
  const list = (rows: DispatchAttentionRowDto[]) => (
    <>
      <button type="button">Outside the list</button>
      <AttentionList rows={rows} more={0} nowMs={nowMs} />
    </>
  )
  const linkOf = (words: string) => screen.getByRole('link', { name: new RegExp(words) })

  it('goes to the list heading when the row that leaves had it', () => {
    const view = render(list([first, last]))
    linkOf('Words of last').focus()
    view.rerender(list([first]))
    expect(document.activeElement).toBe(title())
  })

  it('is not fetched to the heading once the admin has left the row for nothing, as by a click elsewhere', async () => {
    const view = render(list([first, last]))
    const link = linkOf('Words of last')
    link.focus()
    link.blur()
    expect(document.activeElement).toBe(document.body)
    // The list looks a moment after the blur.
    await settle()
    view.rerender(list([first]))
    expect(document.activeElement).toBe(document.body)
  })

  it('still goes to the heading when the row had it for a while before leaving', async () => {
    const view = render(list([first, last]))
    const link = linkOf('Words of last')
    link.focus()
    // Away and straight back, as some browsers do around a window switch: that is not leaving.
    link.blur()
    link.focus()
    await settle()
    view.rerender(list([first]))
    expect(document.activeElement).toBe(title())
  })

  it('stays put when another row leaves', () => {
    const view = render(list([first, last]))
    const link = linkOf('Words of first')
    link.focus()
    view.rerender(list([first]))
    expect(document.activeElement).toBe(link)
  })

  it('is not taken from outside the list, even after it has been on the row that leaves', () => {
    const view = render(list([first, last]))
    linkOf('Words of last').focus()
    const outside = screen.getByRole('button', { name: 'Outside the list' })
    outside.focus()
    view.rerender(list([first]))
    expect(document.activeElement).toBe(outside)
  })

  it('is left alone when the keyboard was never in the list', () => {
    const view = render(list([first, last]))
    view.rerender(list([first]))
    expect(document.activeElement).toBe(document.body)
  })
})
