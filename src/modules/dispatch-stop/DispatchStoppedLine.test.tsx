import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import type { DispatchStopAdminDto } from '../../backend-admin-sdk'
import { DispatchStoppedLine } from './DispatchStoppedLine'

// Spec 0101, AC-3: the one line on Deliveries while dispatch is stopped.
const mockUsePageVisible = jest.fn()
jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => mockUsePageVisible() }))
const mockUseGetDispatchStopsQuery = jest.fn()
jest.mock('../../api/dispatchStopApi', () => ({
  useGetDispatchStopsQuery: (arg: unknown, options: unknown) => mockUseGetDispatchStopsQuery(arg, options),
}))

// 13:00 in Athens; the stop ends at 18:00 the same day.
const stop: DispatchStopAdminDto = {
  id: 'stop-1',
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

// An answer as RTK Query gives it. `held` is the last good answer, undefined before the first one.
function answer(held: { current: DispatchStopAdminDto | null } | undefined, error?: unknown) {
  const data = held ? { ...held, scheduled: [], history: [] } : undefined
  return {
    data,
    currentData: data,
    error,
    isError: error !== undefined,
    isFetching: false,
    isLoading: data === undefined && error === undefined,
    fulfilledTimeStamp: data ? Date.now() : undefined,
    refetch: jest.fn(),
  }
}

describe('DispatchStoppedLine (spec 0101, AC-3)', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date('2026-07-15T10:00:00Z'))
    jest.clearAllMocks()
    mockUsePageVisible.mockReturnValue(true)
    mockUseGetDispatchStopsQuery.mockReturnValue(answer({ current: stop }))
  })
  afterEach(() => jest.useRealTimers())

  it("shows the panel's sentence and a link to Dispatch while dispatch is stopped, and no buttons", () => {
    render(<DispatchStoppedLine />)
    expect(screen.getByRole('status')).toHaveTextContent('Dispatch is stopped until 18:00 (Heat).')
    expect(screen.getByRole('link', { name: 'Open Dispatch' })).toHaveAttribute('href', '/')
    // Stopping and restarting are done on Dispatch only (AC-2).
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('says "until you restart it" for a stop with no end, with the written reason', () => {
    mockUseGetDispatchStopsQuery.mockReturnValue(
      answer({ current: { ...stop, endsAt: null, reason: 'OTHER', reasonText: 'road closed' } }),
    )
    render(<DispatchStoppedLine />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dispatch is stopped until you restart it (Other: road closed).',
    )
  })

  it('says it in Greek', () => {
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <DispatchStoppedLine />
      </I18nextProvider>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Οι διανομές είναι σε παύση έως 18:00 (Καύσωνας).')
    expect(screen.getByRole('link')).toHaveAttribute('href', '/')
    expect(screen.getByRole('link')).toHaveTextContent('Άνοιγμα συντονισμού')
  })

  it('shows nothing while dispatch runs, and the line appears when a stop starts', () => {
    mockUseGetDispatchStopsQuery.mockReturnValue(answer({ current: null }))
    const { rerender } = render(<DispatchStoppedLine />)
    // The live region stands empty, so the line is read out when it arrives.
    const region = screen.getByRole('status')
    expect(region).toBeEmptyDOMElement()

    mockUseGetDispatchStopsQuery.mockReturnValue(answer({ current: stop }))
    rerender(<DispatchStoppedLine />)
    expect(region).toHaveTextContent('Dispatch is stopped until 18:00 (Heat).')

    mockUseGetDispatchStopsQuery.mockReturnValue(answer({ current: null }))
    rerender(<DispatchStoppedLine />)
    expect(region).toBeEmptyDOMElement()
  })

  it('keeps the last line when a refresh fails', () => {
    mockUseGetDispatchStopsQuery.mockReturnValue(answer({ current: stop }, { status: 500 }))
    render(<DispatchStoppedLine />)
    expect(screen.getByRole('status')).toHaveTextContent('Dispatch is stopped until 18:00 (Heat).')
    expect(screen.getByRole('link', { name: 'Open Dispatch' })).toBeInTheDocument()
  })

  it('shows nothing when the first load failed, or before it has answered', () => {
    mockUseGetDispatchStopsQuery.mockReturnValue(answer(undefined, { status: 500 }))
    const { rerender } = render(<DispatchStoppedLine />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()

    mockUseGetDispatchStopsQuery.mockReturnValue(answer(undefined))
    rerender(<DispatchStoppedLine />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('asks every 30 s while the page is visible, and not while it is hidden', () => {
    const { rerender } = render(<DispatchStoppedLine />)
    expect(mockUseGetDispatchStopsQuery).toHaveBeenLastCalledWith(undefined, { refetchOnFocus: true, pollingInterval: 30_000 })

    mockUsePageVisible.mockReturnValue(false)
    rerender(<DispatchStoppedLine />)
    expect(mockUseGetDispatchStopsQuery).toHaveBeenLastCalledWith(undefined, { refetchOnFocus: true, pollingInterval: 0 })
  })
})
