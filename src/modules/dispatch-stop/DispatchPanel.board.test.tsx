import React from 'react'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import type { DispatchStopAdminDto } from '../../backend-admin-sdk'
import { DispatchPanel } from './DispatchPanel'

// Spec 0101, AC-2: the panel stands on the Dispatch board. Its own answer decides running or stopped when
// its last refresh worked; when that failed, the board's answer does. The real stop dialog is rendered here,
// so that what was typed in it can be read back.
jest.mock('../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))
jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))
const mockUseGetDispatchStopsQuery = jest.fn()
const mockEndStop = jest.fn()
jest.mock('../../api/dispatchStopApi', () => ({
  useGetDispatchStopsQuery: () => mockUseGetDispatchStopsQuery(),
  useEndDispatchStopMutation: () => [mockEndStop, { isLoading: false }],
  useCreateDispatchStopMutation: () => [jest.fn(), { isLoading: false }],
  useGetDispatchStopPreviewQuery: () => ({ data: { offersToEnd: 1, deliveriesToReturn: 2 }, isError: false }),
}))

// 13:00 in Athens; the stop ends at 18:00 the same day.
const stopA: DispatchStopAdminDto = {
  id: 'stop-a',
  reason: 'HEAT',
  startsAt: '2026-07-15T09:00:00Z',
  endsAt: '2026-07-15T15:00:00Z',
  createdByUserId: 'usr-admin-123456',
  createdAt: '2026-07-15T08:50:00Z',
  startedAt: '2026-07-15T09:00:00Z',
  endedAt: null,
  endedByUserId: null,
  cancelledAt: null,
  cancelledByUserId: null,
  endWorkDoneAt: null,
}
const stopB: DispatchStopAdminDto = { ...stopA, id: 'stop-b', reason: 'STORM' }
const later: DispatchStopAdminDto = {
  ...stopA,
  id: 'stop-later',
  reason: 'STORM',
  startsAt: '2026-07-16T10:00:00Z',
  endsAt: '2026-07-16T14:00:00Z',
  startedAt: null,
}

const BOARD_RUNNING = { active: false, until: null }
const BOARD_STOPPED = { active: true, until: '2026-07-15T15:00:00Z' }

const mockRefetch = jest.fn()

// An answer as RTK Query gives it. `current` undefined means no answer was ever held.
function answer(current: DispatchStopAdminDto | null | undefined, extra: { error?: unknown; isFetching?: boolean } = {}) {
  const data = current === undefined ? undefined : { current, scheduled: [later], history: [stopA] }
  return {
    data,
    currentData: data,
    error: extra.error,
    isError: extra.error !== undefined,
    isFetching: extra.isFetching ?? false,
    isLoading: data === undefined && extra.error === undefined,
    fulfilledTimeStamp: data ? Date.now() : undefined,
    refetch: mockRefetch,
  }
}
const failed = (held?: DispatchStopAdminDto | null) => answer(held, { error: { status: 500 } })

const panel = () => screen.getByRole('region', { name: 'Stopping dispatch' })
const button = (name: string) => within(panel()).queryByRole('button', { name })

function expectStrip(stopped: boolean) {
  if (stopped) {
    expect(panel()).toHaveClass('bg-destructive-soft')
    expect(panel().querySelector('svg')).not.toBeNull()
  } else {
    expect(panel()).not.toHaveClass('bg-destructive-soft')
    expect(panel().querySelector('svg')).toBeNull()
  }
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date('2026-07-15T10:00:00Z'))
  jest.clearAllMocks()
  mockEndStop.mockReturnValue({ unwrap: () => Promise.resolve(stopA) })
})
afterEach(() => jest.useRealTimers())

describe('which answer decides (spec 0101, AC-2)', () => {
  it('its own good answer says running, even when the board says stopped', () => {
    mockUseGetDispatchStopsQuery.mockReturnValue(answer(null))
    render(<DispatchPanel board={BOARD_STOPPED} />)
    expect(panel()).toHaveTextContent('Dispatch is on.')
    expectStrip(false)
    expect(button('Stop now')).toBeInTheDocument()
    expect(button('Restart now')).not.toBeInTheDocument()
    expect(button('Schedule a stop')).toBeInTheDocument()
    expect(button('History')).toBeInTheDocument()
    expect(button('Try again')).not.toBeInTheDocument()
  })

  it('its own good answer says stopped, with the reason, even when the board says running', () => {
    mockUseGetDispatchStopsQuery.mockReturnValue(answer(stopA))
    render(<DispatchPanel board={BOARD_RUNNING} />)
    expect(panel()).toHaveTextContent('Dispatch is stopped until 18:00 (Heat).')
    expectStrip(true)
    expect(button('Restart now')).toBeInTheDocument()
    expect(button('Stop now')).not.toBeInTheDocument()
    expect(button('Schedule a stop')).toBeInTheDocument()
    expect(button('History')).toBeInTheDocument()
    expect(button('Try again')).not.toBeInTheDocument()
  })

  it.each([
    ['with an end', BOARD_STOPPED, 'Until 18:00.'],
    ['without an end', { active: true, until: null }, 'Until an admin restarts it.'],
  ])("failed, board stopped %s: the strip with the board's end, and no reason, Restart or Stop now", (_, board, end) => {
    // The held answer still has a stop with a reason: it must not be read out.
    mockUseGetDispatchStopsQuery.mockReturnValue(failed(stopA))
    render(<DispatchPanel board={board} />)
    expect(panel()).toHaveTextContent(`Dispatch is stopped. ${end}`)
    expect(panel()).not.toHaveTextContent('(Heat)')
    expect(panel()).not.toHaveTextContent('Could not load')
    expectStrip(true)
    expect(button('Restart now')).not.toBeInTheDocument()
    expect(button('Stop now')).not.toBeInTheDocument()
    // An older answer is held, so these two stay.
    expect(button('Schedule a stop')).toBeInTheDocument()
    expect(button('History')).toBeInTheDocument()
    fireEvent.click(within(panel()).getByRole('button', { name: 'Try again' }))
    expect(mockRefetch).toHaveBeenCalledTimes(1)
  })

  it('failed with no older answer, board stopped: the strip and Try again only', () => {
    mockUseGetDispatchStopsQuery.mockReturnValue(failed())
    render(<DispatchPanel board={BOARD_STOPPED} />)
    expect(panel()).toHaveTextContent('Dispatch is stopped. Until 18:00.')
    expectStrip(true)
    expect(within(panel()).getAllByRole('button').map((b) => b.textContent)).toEqual(['Try again'])
  })

  it.each([
    ['the board says running', BOARD_RUNNING, null],
    ['the board says running and the held answer had a stop', BOARD_RUNNING, stopA],
    ['there is no board answer', undefined, null],
    ['there is no board answer and the held answer had a stop', undefined, stopA],
  ])('failed and %s: "Could not load", Try again, no Stop now or Restart', (_, board, held) => {
    mockUseGetDispatchStopsQuery.mockReturnValue(failed(held))
    render(<DispatchPanel board={board} />)
    expect(panel()).toHaveTextContent('Could not load whether dispatch is stopped.')
    expectStrip(false)
    expect(button('Try again')).toBeEnabled()
    expect(button('Stop now')).not.toBeInTheDocument()
    expect(button('Restart now')).not.toBeInTheDocument()
    expect(button('Schedule a stop')).toBeInTheDocument()
    expect(button('History')).toBeInTheDocument()
  })

  it('failed with no older answer and no board answer: no Schedule or History', () => {
    mockUseGetDispatchStopsQuery.mockReturnValue(failed())
    render(<DispatchPanel />)
    expect(panel()).toHaveTextContent('Could not load whether dispatch is stopped.')
    expect(within(panel()).getAllByRole('button').map((b) => b.textContent)).toEqual(['Try again'])
  })

  it('stays with the board while the next try runs, and Try again does nothing but keeps its place', () => {
    // RTK Query drops isError during a retry and keeps the error.
    mockUseGetDispatchStopsQuery.mockReturnValue({ ...failed(null), isError: false, isFetching: true })
    render(<DispatchPanel board={BOARD_STOPPED} />)
    expect(panel()).toHaveTextContent('Dispatch is stopped. Until 18:00.')
    expect(button('Stop now')).not.toBeInTheDocument()
    const tryAgain = within(panel()).getByRole('button', { name: 'Try again' })
    expect(tryAgain).toHaveAttribute('aria-disabled', 'true')
    // Never `disabled`, which would drop the keyboard's place.
    expect(tryAgain).toBeEnabled()
    fireEvent.click(tryAgain)
    expect(mockRefetch).not.toHaveBeenCalled()
  })
})

describe("asking at once when the board's word changes (spec 0101, AC-2)", () => {
  beforeEach(() => mockUseGetDispatchStopsQuery.mockReturnValue(answer(null)))

  it("does not ask on the board's first word, nor on the same word again", () => {
    const { rerender } = render(<DispatchPanel />)
    rerender(<DispatchPanel board={{ ...BOARD_RUNNING }} />)
    // A new object with the same word, as each 10 s poll of the board may give.
    rerender(<DispatchPanel board={{ ...BOARD_RUNNING }} />)
    expect(mockRefetch).not.toHaveBeenCalled()
  })

  it('does not ask when the board had answered before the panel was drawn', () => {
    render(<DispatchPanel board={BOARD_STOPPED} />)
    expect(mockRefetch).not.toHaveBeenCalled()
  })

  it('asks once for each change: a stop starting, its end moving, the stop ending', () => {
    const { rerender } = render(<DispatchPanel board={BOARD_RUNNING} />)
    rerender(<DispatchPanel board={BOARD_STOPPED} />)
    expect(mockRefetch).toHaveBeenCalledTimes(1)
    rerender(<DispatchPanel board={{ active: true, until: '2026-07-15T16:00:00Z' }} />)
    expect(mockRefetch).toHaveBeenCalledTimes(2)
    rerender(<DispatchPanel board={BOARD_RUNNING} />)
    expect(mockRefetch).toHaveBeenCalledTimes(3)
    rerender(<DispatchPanel board={{ ...BOARD_RUNNING }} />)
    expect(mockRefetch).toHaveBeenCalledTimes(3)
  })
})

describe('the dialogs stay open through every change of state (spec 0101, AC-2)', () => {
  // Every state the panel can pass through, the fallback included.
  const STATES = [
    { query: () => answer(stopA), board: BOARD_STOPPED },
    { query: () => failed(stopA), board: BOARD_STOPPED },
    { query: () => failed(stopA), board: BOARD_RUNNING },
    { query: () => failed(null), board: undefined },
    { query: () => answer(null), board: BOARD_RUNNING },
  ]

  function passThroughStates(rerender: (ui: React.ReactElement) => void, check: () => void) {
    for (const state of STATES) {
      mockUseGetDispatchStopsQuery.mockReturnValue(state.query())
      rerender(<DispatchPanel board={state.board} />)
      check()
    }
  }

  function start(current: DispatchStopAdminDto | null) {
    mockUseGetDispatchStopsQuery.mockReturnValue(answer(current))
    return render(<DispatchPanel board={current ? BOARD_STOPPED : BOARD_RUNNING} />)
  }

  it('Stop now keeps the typed reason and end time, and still says what happens to riders\' pay', () => {
    const { rerender } = start(null)
    fireEvent.click(screen.getByRole('button', { name: 'Stop now' }))
    fireEvent.change(screen.getByLabelText('In your words (optional)'), { target: { value: 'road closed' } })
    fireEvent.click(screen.getByLabelText('Set an end time (otherwise until you restart)'))
    fireEvent.change(screen.getByLabelText('At'), { target: { value: '19:30' } })

    passThroughStates(rerender, () => {
      expect(screen.getByRole('heading', { name: 'Stop dispatch now' })).toBeInTheDocument()
      expect(screen.getByLabelText('In your words (optional)')).toHaveValue('road closed')
      expect(screen.getByLabelText('At')).toHaveValue('19:30')
      expect(screen.getByRole('note')).toHaveTextContent(
        "Riders who lose a delivery are paid by the co-op's reassignment setting.",
      )
    })
  })

  it('Stop now, closed after the refresh failed under it, leaves the keyboard on Try again', () => {
    const { rerender } = start(null)
    const stopNow = screen.getByRole('button', { name: 'Stop now' })
    stopNow.focus()
    fireEvent.click(stopNow)
    mockUseGetDispatchStopsQuery.mockReturnValue(failed(null))
    rerender(<DispatchPanel board={BOARD_RUNNING} />)

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    // Radix moves focus on a timer after a dialog closes.
    act(() => {
      jest.runOnlyPendingTimers()
    })

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
  })

  it('Schedule a stop keeps what was typed', () => {
    const { rerender } = start(null)
    fireEvent.click(screen.getByRole('button', { name: 'Schedule a stop' }))
    fireEvent.change(screen.getByLabelText('In your words (optional)'), { target: { value: 'market day' } })
    fireEvent.change(screen.getByLabelText('Starts on'), { target: { value: '2026-07-20' } })

    passThroughStates(rerender, () => {
      expect(screen.getByRole('heading', { name: 'Schedule a stop' })).toBeInTheDocument()
      expect(screen.getByLabelText('In your words (optional)')).toHaveValue('market day')
      expect(screen.getByLabelText('Starts on')).toHaveValue('2026-07-20')
    })
  })

  it('History stays open', () => {
    const { rerender } = start(stopA)
    fireEvent.click(screen.getByRole('button', { name: 'History' }))
    passThroughStates(rerender, () => {
      expect(screen.getByRole('heading', { name: 'Dispatch stops' })).toBeInTheDocument()
    })
  })

  it('Restart stays open', () => {
    const { rerender } = start(stopA)
    fireEvent.click(screen.getByRole('button', { name: 'Restart now' }))
    passThroughStates(rerender, () => {
      expect(screen.getByRole('alertdialog')).toHaveTextContent('Restart dispatch?')
    })
  })

  it('Restart keeps the refusal it showed', async () => {
    mockEndStop.mockReturnValue({ unwrap: () => Promise.reject({ statusCode: 409, message: 'Already ended.' }) })
    const { rerender } = start(stopA)
    fireEvent.click(screen.getByRole('button', { name: 'Restart now' }))
    await act(async () => {
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Restart now' }))
      // Lets the mutation's answer land.
      await Promise.resolve()
    })
    passThroughStates(rerender, () => {
      expect(within(screen.getByRole('alertdialog')).getByRole('alert')).toHaveTextContent('Already ended.')
    })
  })

  it('Restart ends the stop that is on at the moment of yes, not the one on when it was opened', async () => {
    const { rerender } = start(stopA)
    fireEvent.click(screen.getByRole('button', { name: 'Restart now' }))
    mockUseGetDispatchStopsQuery.mockReturnValue(answer(stopB))
    rerender(<DispatchPanel board={BOARD_STOPPED} />)
    await act(async () => {
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Restart now' }))
      // Lets the mutation's answer land.
      await Promise.resolve()
    })
    expect(mockEndStop).toHaveBeenCalledTimes(1)
    expect(mockEndStop).toHaveBeenCalledWith({ id: 'stop-b' })
  })
})
