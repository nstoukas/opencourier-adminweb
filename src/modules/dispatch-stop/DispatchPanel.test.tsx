import React from 'react'
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { DispatchPanel } from './DispatchPanel'
import type { DispatchStopAdminDto } from '../../backend-admin-sdk'
import { athensDateTime } from './dispatchStopDisplay'

// Row 255: the admin labels hook asks the backend through RTK Query; here no admin is named, so ids show as before.
jest.mock('../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

const mockUsePageVisible = jest.fn()
jest.mock('../../hooks/usePageVisible', () => ({
  usePageVisible: () => mockUsePageVisible(),
}))

const mockUseGetDispatchStopsQuery = jest.fn()
const mockEndStopMutation = jest.fn()
const mockUseEndDispatchStopMutation = jest.fn()
jest.mock('../../api/dispatchStopApi', () => ({
  useGetDispatchStopsQuery: (arg: unknown, options: unknown) =>
    mockUseGetDispatchStopsQuery(arg, options),
  useEndDispatchStopMutation: () => mockUseEndDispatchStopMutation(),
}))

let mockDialogPropsHistory: Array<{
  open: boolean
  mode: 'now' | 'schedule'
  returnFocusTo: React.RefObject<HTMLButtonElement | null>
}> = []

jest.mock('./StopDispatchDialog', () => ({
  StopDispatchDialog: ({
    open,
    onOpenChange,
    mode,
    returnFocusTo,
  }: {
    open: boolean
    onOpenChange: (open: boolean) => void
    mode: 'now' | 'schedule'
    returnFocusTo: React.RefObject<HTMLButtonElement | null>
  }) => {
    mockDialogPropsHistory.push({ open, mode, returnFocusTo })

    // Simulate Radix dialog exit: when closing begins, content stays rendered until unmountAutoFocus
    const [isClosing, setIsClosing] = React.useState(false)

    React.useEffect(() => {
      if (!open && isClosing) {
        // Radix executes onCloseAutoFocus during the unmount animation
        returnFocusTo.current?.focus()
        setIsClosing(false)
      }
    }, [open, isClosing, returnFocusTo])

    if (!open && !isClosing) return null

    return (
      <div role="dialog" aria-modal="true" data-testid="mock-stop-dialog" data-mode={mode}>
        <h2>{mode === 'now' ? 'Stop dispatch now' : 'Schedule a stop'}</h2>
        <button
          type="button"
          onClick={() => {
            setIsClosing(true)
            onOpenChange(false)
          }}
        >
          Close dialog
        </button>
      </div>
    )
  },
}))

describe('DispatchPanel (spec 0014, AC-3, AC-8, AC-9)', () => {
  const sampleActiveStop: DispatchStopAdminDto = {
    id: 'stop-active-1',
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

  const sampleScheduledStop1: DispatchStopAdminDto = {
    id: 'stop-sched-1',
    reason: 'STORM',
    startsAt: '2026-07-16T10:00:00Z',
    endsAt: '2026-07-16T14:00:00Z',
    createdByUserId: 'usr-admin-654321',
    createdAt: '2026-07-15T10:00:00Z',
    startedAt: null,
    endedAt: null,
    endedByUserId: null,
    cancelledAt: null,
    cancelledByUserId: null,
    endWorkDoneAt: null,
  }

  const sampleScheduledStop2: DispatchStopAdminDto = {
    id: 'stop-sched-2',
    reason: 'HEAT',
    startsAt: '2026-07-17T09:00:00Z',
    endsAt: '2026-07-17T14:00:00Z',
    createdByUserId: 'usr-admin-789012',
    createdAt: '2026-07-15T10:00:00Z',
    startedAt: null,
    endedAt: null,
    endedByUserId: null,
    cancelledAt: null,
    cancelledByUserId: null,
    endWorkDoneAt: null,
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockDialogPropsHistory = []
    mockUsePageVisible.mockReturnValue(true)
    mockUseEndDispatchStopMutation.mockReturnValue([
      mockEndStopMutation,
      { isLoading: false },
    ])
    mockUseGetDispatchStopsQuery.mockReturnValue({
      data: {
        current: null,
        scheduled: [],
        history: [],
      },
      isLoading: false,
      isError: false,
    })
  })

  describe('polling behavior (AC-9, decision 61.52)', () => {
    it('polls every 30000 ms while the page is visible', () => {
      mockUsePageVisible.mockReturnValue(true)
      render(<DispatchPanel />)

      expect(mockUseGetDispatchStopsQuery).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({ pollingInterval: 30000 })
      )
    })

    it('asks again on arrival even when an answer is already held (spec 0101, AC-2)', () => {
      // Deliveries leaves its answer in the cache; without this option the board would show that old one.
      render(<DispatchPanel />)

      expect(mockUseGetDispatchStopsQuery).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({ refetchOnMountOrArgChange: true }),
      )
    })

    it('stops polling (pollingInterval: 0) while the page is hidden', () => {
      mockUsePageVisible.mockReturnValue(false)
      render(<DispatchPanel />)

      expect(mockUseGetDispatchStopsQuery).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({ pollingInterval: 0 })
      )
    })
  })

  describe('loading and error states', () => {
    it('shows loading indicator when overview query is loading', () => {
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: undefined,
        isLoading: true,
        isError: false,
      })
      render(<DispatchPanel />)
      expect(screen.getByText('Loading dispatch…')).toBeInTheDocument()
    })

    it('shows error message when overview query has an error', () => {
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: undefined,
        error: { status: 500 },
        isLoading: false,
        isError: true,
      })
      render(<DispatchPanel />)
      expect(screen.getByText('Could not load whether dispatch is stopped.')).toBeInTheDocument()
    })
  })

  describe('dispatch status display', () => {
    it('shows "Dispatch is on." and Stop now button when no stop is active', () => {
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: { current: null, scheduled: [], history: [] },
        isLoading: false,
        isError: false,
      })
      render(<DispatchPanel />)

      expect(screen.getByText('Dispatch is on.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Stop now' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Schedule a stop' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Restart now' })).not.toBeInTheDocument()
    })

    it('shows only the time when the end is today in Athens', () => {
      jest.useFakeTimers()
      jest.setSystemTime(new Date('2026-07-15T10:00:00Z'))
      try {
        mockUseGetDispatchStopsQuery.mockReturnValue({
          data: { current: sampleActiveStop, scheduled: [], history: [] },
          isLoading: false,
          isError: false,
        })
        render(<DispatchPanel />)

        // 15:00 UTC on July 15 is 18:00 Athens time today
        expect(
          screen.getByText(/Dispatch is stopped until 18:00 \(Heat\)\./i)
        ).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Restart now' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Stop now' })).not.toBeInTheDocument()
      } finally {
        jest.useRealTimers()
      }
    })

    it('shows the date and time when the end is another day in Athens', () => {
      jest.useFakeTimers()
      jest.setSystemTime(new Date('2026-07-15T10:00:00Z'))
      try {
        const tomorrowStop: DispatchStopAdminDto = {
          ...sampleActiveStop,
          endsAt: '2026-07-16T15:00:00Z',
        }
        mockUseGetDispatchStopsQuery.mockReturnValue({
          data: { current: tomorrowStop, scheduled: [], history: [] },
          isLoading: false,
          isError: false,
        })
        render(<DispatchPanel />)

        // July 16 is tomorrow in Athens
        expect(
          screen.getByText(/Dispatch is stopped until Thu 16 Jul, 18:00 \(Heat\)\./i)
        ).toBeInTheDocument()
      } finally {
        jest.useRealTimers()
      }
    })

    it('shows "Dispatch is stopped until you restart it (<Reason>)." when an indefinite stop is active', () => {
      const indefiniteStop: DispatchStopAdminDto = {
        ...sampleActiveStop,
        endsAt: null,
        reason: 'OTHER',
      }
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: { current: indefiniteStop, scheduled: [], history: [] },
        isLoading: false,
        isError: false,
      })
      render(<DispatchPanel />)

      expect(
        screen.getByText(/Dispatch is stopped until you restart it \(Other\)\./i)
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Restart now' })).toBeInTheDocument()
    })
  })

  // Row 263: Restart asks first. The panel's Restart now opens "Restart dispatch?"; only the dialog's own
  // Restart now ends the stop. The review's rulings: a failed restart keeps the dialog open with the error,
  // and after a restart focus lands on a control that stays (Schedule a stop).
  describe('Restart asks to confirm (row 263)', () => {
    const stoppedOverview = {
      data: { current: sampleActiveStop, scheduled: [], history: [] },
      isLoading: false,
      isError: false,
    }
    const onOverview = {
      data: { current: null, scheduled: [], history: [] },
      isLoading: false,
      isError: false,
    }
    const restartDialog = () => screen.getByRole('alertdialog')
    const openRestartDialog = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Restart now' }))
      return restartDialog()
    }

    beforeEach(() => {
      mockUseGetDispatchStopsQuery.mockReturnValue(stoppedOverview)
    })

    // Point 1: one click no longer restarts.
    it('the panel Restart now opens "Restart dispatch?" and ends nothing', () => {
      mockEndStopMutation.mockReturnValue({ unwrap: () => Promise.resolve(sampleActiveStop) })
      render(<DispatchPanel />)

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      const dialog = openRestartDialog()

      expect(within(dialog).getByRole('heading', { name: 'Restart dispatch?' })).toBeInTheDocument()
      expect(mockEndStopMutation).not.toHaveBeenCalled()
      expect(mockToast).not.toHaveBeenCalled()
    })

    // Point 8 (English half): the dialog's words.
    it('shows the title, what a restart does, Keep it stopped and Restart now in English', () => {
      render(<DispatchPanel />)
      const dialog = openRestartDialog()

      expect(within(dialog).getByRole('heading', { name: 'Restart dispatch?' })).toBeInTheDocument()
      expect(
        within(dialog).getByText(
          'Riders get offers again and restaurants can order delivery. Every order waiting now is offered to riders at once.'
        )
      ).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Keep it stopped' })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Restart now' })).toBeInTheDocument()
      expect(dialog).toHaveAccessibleName('Restart dispatch?')
    })

    // Point 8 (Greek half).
    it('shows the title, the description and both buttons in Greek', () => {
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DispatchPanel />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Επανέναρξη τώρα' }))
      const dialog = restartDialog()

      expect(within(dialog).getByRole('heading', { name: 'Επανέναρξη διανομών;' })).toBeInTheDocument()
      expect(
        within(dialog).getByText(
          'Οι διανομείς παίρνουν ξανά προτάσεις και τα καταστήματα μπορούν να ζητούν διανομή. Κάθε παραγγελία που περιμένει τώρα προτείνεται αμέσως σε διανομείς.'
        )
      ).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Να μείνει σε παύση' })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Επανέναρξη τώρα' })).toBeInTheDocument()
      expect(mockEndStopMutation).not.toHaveBeenCalled()
    })

    // Point 2: Keep it stopped.
    it('Keep it stopped closes the dialog, ends nothing and returns focus to the panel Restart now', async () => {
      render(<DispatchPanel />)
      const panelRestart = screen.getByRole('button', { name: 'Restart now' })
      const dialog = openRestartDialog()

      fireEvent.click(within(dialog).getByRole('button', { name: 'Keep it stopped' }))

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(mockEndStopMutation).not.toHaveBeenCalled()
      expect(mockToast).not.toHaveBeenCalled()
      expect(screen.getByText(/Dispatch is stopped until/)).toBeInTheDocument()
      expect(document.activeElement).toBe(panelRestart)
    })

    // Point 2: Escape is the same as Keep it stopped.
    it('Escape closes the dialog and ends nothing', async () => {
      render(<DispatchPanel />)
      const dialog = openRestartDialog()

      fireEvent.keyDown(dialog, { key: 'Escape' })

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(mockEndStopMutation).not.toHaveBeenCalled()
    })

    // Point 3: the dialog's Restart now restarts.
    it("the dialog's Restart now ends the current stop once, says dispatch is on again and closes", async () => {
      mockEndStopMutation.mockReturnValue({ unwrap: () => Promise.resolve(sampleActiveStop) })
      render(<DispatchPanel />)
      const dialog = openRestartDialog()

      fireEvent.click(within(dialog).getByRole('button', { name: 'Restart now' }))

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(mockEndStopMutation).toHaveBeenCalledTimes(1)
      expect(mockEndStopMutation).toHaveBeenCalledWith({ id: sampleActiveStop.id })
      expect(mockToast).toHaveBeenCalledWith({ title: 'Dispatch is on again.' })
    })

    // Point 4: no double restart, no closing mid request.
    it('while the restart is sent, both dialog buttons and the panel button are off and Escape does not close it', async () => {
      let finish: (value: DispatchStopAdminDto) => void = () => undefined
      mockEndStopMutation.mockReturnValue({
        unwrap: () =>
          new Promise<DispatchStopAdminDto>((resolve) => {
            finish = resolve
          }),
      })
      const { rerender } = render(<DispatchPanel />)
      const panelRestart = screen.getByRole('button', { name: 'Restart now' })
      const dialog = openRestartDialog()
      fireEvent.click(within(dialog).getByRole('button', { name: 'Restart now' }))
      expect(mockEndStopMutation).toHaveBeenCalledTimes(1)

      // RTK Query reports the request as running.
      mockUseEndDispatchStopMutation.mockReturnValue([mockEndStopMutation, { isLoading: true }])
      rerender(<DispatchPanel />)

      expect(within(restartDialog()).getByRole('button', { name: 'Keep it stopped' })).toBeDisabled()
      // The spinner adds "Loading" to the button's name while the request runs.
      expect(within(restartDialog()).getByRole('button', { name: /Restart now/ })).toBeDisabled()
      expect(panelRestart).toBeDisabled()

      fireEvent.keyDown(restartDialog(), { key: 'Escape' })
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()

      // The answer arrives: the dialog closes on its own.
      mockUseEndDispatchStopMutation.mockReturnValue([mockEndStopMutation, { isLoading: false }])
      await act(async () => {
        finish(sampleActiveStop)
        await Promise.resolve()
      })
      rerender(<DispatchPanel />)
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(mockEndStopMutation).toHaveBeenCalledTimes(1)
    })

    // Point 5: the stop is read when the admin confirms.
    it('a stop that ended on its own while the dialog was open is not ended again: confirm ends nothing and closes', async () => {
      mockEndStopMutation.mockReturnValue({ unwrap: () => Promise.resolve(sampleActiveStop) })
      const { rerender } = render(<DispatchPanel />)
      openRestartDialog()

      // The minute tick ended the stop; the next poll says dispatch is on.
      mockUseGetDispatchStopsQuery.mockReturnValue(onOverview)
      rerender(<DispatchPanel />)
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()

      fireEvent.click(within(restartDialog()).getByRole('button', { name: 'Restart now' }))

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(mockEndStopMutation).not.toHaveBeenCalled()
    })

    // Point 6 (ruling): a failed restart keeps the dialog open with the server's words.
    it("a refused restart keeps the dialog open with the server's sentence, and the panel still says stopped", async () => {
      mockEndStopMutation.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 409,
            message: 'This dispatch stop has already ended or been cancelled.',
          }),
      })
      render(<DispatchPanel />)
      const dialog = openRestartDialog()

      fireEvent.click(within(dialog).getByRole('button', { name: 'Restart now' }))

      const alert = await within(restartDialog()).findByRole('alert')
      expect(alert).toHaveTextContent('This dispatch stop has already ended or been cancelled.')
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()
      expect(mockToast).not.toHaveBeenCalledWith({ title: 'Dispatch is on again.' })
      expect(screen.getByText(/Dispatch is stopped until/)).toBeInTheDocument()
      // The admin can try again from the same dialog.
      expect(within(restartDialog()).getByRole('button', { name: 'Restart now' })).toBeEnabled()
    })

    // Point 6: a failure the server never answered shows our own sentence, in each language.
    it('a failure with no server answer shows "That did not work" inside the dialog, in English and Greek', async () => {
      mockEndStopMutation.mockReturnValue({
        unwrap: () => Promise.reject(new Error('Network down')),
      })
      const { unmount } = render(<DispatchPanel />)
      fireEvent.click(within(openRestartDialog()).getByRole('button', { name: 'Restart now' }))

      const enAlert = await within(restartDialog()).findByRole('alert')
      expect(enAlert).toHaveTextContent('That did not work. Please try again.')
      unmount()

      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DispatchPanel />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Επανέναρξη τώρα' }))
      fireEvent.click(within(restartDialog()).getByRole('button', { name: 'Επανέναρξη τώρα' }))

      const elAlert = await within(restartDialog()).findByRole('alert')
      expect(elAlert).toHaveTextContent('Αυτό δεν έγινε. Δοκιμάστε ξανά.')
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    })

    // Point 6: our own sentence is kept as a key, so a language switch reaches it while it is shown.
    it('the shown "That did not work" follows a language switch', async () => {
      mockEndStopMutation.mockReturnValue({
        unwrap: () => Promise.reject(new Error('Network down')),
      })
      const i18n = createI18n('en')
      render(
        <I18nextProvider i18n={i18n}>
          <DispatchPanel />
        </I18nextProvider>
      )
      fireEvent.click(within(openRestartDialog()).getByRole('button', { name: 'Restart now' }))
      expect(await within(restartDialog()).findByRole('alert')).toHaveTextContent(
        'That did not work. Please try again.'
      )

      await act(async () => {
        await i18n.changeLanguage('el')
      })

      expect(within(restartDialog()).getByRole('alert')).toHaveTextContent('Αυτό δεν έγινε. Δοκιμάστε ξανά.')
    })

    // Point 6: opening the dialog again starts it clean.
    it('an error from an earlier try is gone when the dialog is opened again', async () => {
      mockEndStopMutation.mockReturnValue({
        unwrap: () => Promise.reject({ statusCode: 409, message: 'Refused for a test.' }),
      })
      render(<DispatchPanel />)
      fireEvent.click(within(openRestartDialog()).getByRole('button', { name: 'Restart now' }))
      await within(restartDialog()).findByRole('alert')

      fireEvent.click(within(restartDialog()).getByRole('button', { name: 'Keep it stopped' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

      const reopened = openRestartDialog()
      expect(within(reopened).queryByRole('alert')).not.toBeInTheDocument()
    })

    // Point 7 (ruling): after a restart, focus lands on a control that stays once the list is read again.
    it('after a restart and the refetch that removes Restart now, focus is on Schedule a stop, not the page', async () => {
      mockEndStopMutation.mockReturnValue({ unwrap: () => Promise.resolve(sampleActiveStop) })
      const { rerender } = render(<DispatchPanel />)
      const scheduleBtn = screen.getByRole('button', { name: 'Schedule a stop' })
      const dialog = openRestartDialog()

      fireEvent.click(within(dialog).getByRole('button', { name: 'Restart now' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

      // The list is read again after the dialog closed: Stop now replaces Restart now.
      mockUseGetDispatchStopsQuery.mockReturnValue(onOverview)
      rerender(<DispatchPanel />)

      expect(screen.queryByRole('button', { name: 'Restart now' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Stop now' })).toBeInTheDocument()
      expect(document.activeElement).toBe(scheduleBtn)
      expect(document.activeElement).not.toBe(document.body)
    })
  })

  describe('scheduled stop display and Cancel it action (AC-2)', () => {
    it('lists every scheduled stop, each with its own Cancel button (aria-label "Cancel the stop on <date>")', () => {
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: {
          current: null,
          scheduled: [sampleScheduledStop1, sampleScheduledStop2],
          history: [],
        },
        isLoading: false,
        isError: false,
      })
      render(<DispatchPanel />)

      // 10:00 UTC July 16 is Thu 16 Jul, 13:00 Athens; 14:00 UTC is 17:00 Athens
      expect(
        screen.getByText(/Scheduled: Thu 16 Jul, 13:00 to 17:00 \(Storm\)\./i)
      ).toBeInTheDocument()

      // 09:00 UTC July 17 is Fri 17 Jul, 12:00 Athens; 14:00 UTC is 17:00 Athens
      expect(
        screen.getByText(/Scheduled: Fri 17 Jul, 12:00 to 17:00 \(Heat\)\./i)
      ).toBeInTheDocument()

      const stop1CancelBtn = screen.getByRole('button', {
        name: 'Cancel the stop on Thu 16 Jul, 13:00',
      })
      const stop2CancelBtn = screen.getByRole('button', {
        name: 'Cancel the stop on Fri 17 Jul, 12:00',
      })
      expect(stop1CancelBtn).toBeInTheDocument()
      expect(stop2CancelBtn).toBeInTheDocument()
    })

    it('clicking each Cancel button calls end mutation with that stop id', async () => {
      mockEndStopMutation.mockReturnValue({
        unwrap: () => Promise.resolve(sampleScheduledStop2),
      })
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: {
          current: null,
          scheduled: [sampleScheduledStop1, sampleScheduledStop2],
          history: [],
        },
        isLoading: false,
        isError: false,
      })
      render(<DispatchPanel />)

      fireEvent.click(
        screen.getByRole('button', { name: 'Cancel the stop on Fri 17 Jul, 12:00' })
      )

      // Row 402: the press only asks. Nothing is sent until the question is answered.
      expect(mockEndStopMutation).not.toHaveBeenCalled()
      const question = screen.getByRole('alertdialog', { name: 'Cancel this scheduled stop?' })
      fireEvent.click(within(question).getByRole('button', { name: 'Cancel the stop' }))

      await waitFor(() => {
        expect(mockEndStopMutation).toHaveBeenCalledWith({ id: sampleScheduledStop2.id })
      })
      expect(mockToast).toHaveBeenCalledWith({
        title: 'The scheduled stop is cancelled.',
      })
    })
  })

  // Row 402: Cancel on a planned stop asks first.
  describe('cancelling a planned stop asks first (row 402)', () => {
    const LINE = 'Scheduled: Fri 17 Jul, 12:00 to 17:00 (Heat).'
    const stops = (scheduled: DispatchStopAdminDto[]) =>
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: { current: null, scheduled, history: [] },
        isLoading: false,
        isError: false,
      })
    const pressed = () => screen.getByRole('button', { name: 'Cancel the stop on Fri 17 Jul, 12:00' })
    const question = () => screen.queryByRole('alertdialog')
    const answer = (name: string) => fireEvent.click(within(question() as HTMLElement).getByRole('button', { name }))

    beforeEach(() => {
      stops([sampleScheduledStop1, sampleScheduledStop2])
      mockEndStopMutation.mockReturnValue({ unwrap: () => Promise.resolve({}) })
    })

    it('the first press sends nothing and asks, with that stop’s own line', () => {
      render(<DispatchPanel />)
      fireEvent.click(pressed())

      expect(question()).toHaveTextContent('Cancel this scheduled stop?')
      expect(question()).toHaveTextContent(LINE)
      expect(question()).not.toHaveTextContent('Thu 16 Jul')
      expect(mockEndStopMutation).not.toHaveBeenCalled()
    })

    it('in Greek', () => {
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DispatchPanel />
        </I18nextProvider>
      )
      fireEvent.click(screen.getAllByRole('button', { name: /^Ακύρωση παύσης:/ })[0] as HTMLElement)

      expect(question()).toHaveTextContent('Ακύρωση της προγραμματισμένης παύσης;')
      expect(within(question() as HTMLElement).getByRole('button', { name: 'Να μείνει' })).toBeInTheDocument()
      expect(within(question() as HTMLElement).getByRole('button', { name: 'Ακύρωση παύσης' })).toBeInTheDocument()
    })

    it('Keep it sends nothing and gives the keyboard back to the pressed button', async () => {
      render(<DispatchPanel />)
      const button = pressed()
      button.focus()
      fireEvent.click(button)
      answer('Keep it')

      await waitFor(() => expect(question()).not.toBeInTheDocument())
      await waitFor(() => expect(button).toHaveFocus())
      expect(mockEndStopMutation).not.toHaveBeenCalled()
    })

    it('confirming sends that stop’s id once, says so and closes', async () => {
      render(<DispatchPanel />)
      fireEvent.click(pressed())
      await act(() => Promise.resolve(answer('Cancel the stop')))

      expect(mockEndStopMutation).toHaveBeenCalledTimes(1)
      expect(mockEndStopMutation).toHaveBeenCalledWith({ id: sampleScheduledStop2.id })
      expect(mockToast).toHaveBeenCalledWith({ title: 'The scheduled stop is cancelled.' })
      expect(question()).not.toBeInTheDocument()
    })

    it('a failure keeps the question open and says why', async () => {
      mockEndStopMutation.mockReturnValue({ unwrap: () => Promise.reject({ statusCode: 500, message: 'No luck' }) })
      render(<DispatchPanel />)
      fireEvent.click(pressed())
      await act(() => Promise.resolve(answer('Cancel the stop')))

      expect(question()).toBeInTheDocument()
      expect(mockToast).toHaveBeenCalledWith({ title: 'No luck', variant: 'destructive' })
    })

    it('a stop that stopped being scheduled meanwhile is not ended', async () => {
      const view = render(<DispatchPanel />)
      fireEvent.click(pressed())
      stops([sampleScheduledStop1])
      view.rerender(<DispatchPanel />)
      await act(() => Promise.resolve(answer('Cancel the stop')))

      expect(mockEndStopMutation).not.toHaveBeenCalled()
      expect(question()).not.toBeInTheDocument()
    })
  })

  describe('dialog triggers', () => {
    it('clicking Stop now opens StopDispatchDialog in now mode', () => {
      render(<DispatchPanel />)
      expect(screen.queryByTestId('mock-stop-dialog')).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Stop now' }))
      const dialog = screen.getByTestId('mock-stop-dialog')
      expect(dialog).toBeInTheDocument()
      expect(dialog).toHaveAttribute('data-mode', 'now')
    })

    it('clicking Schedule a stop opens StopDispatchDialog in schedule mode', () => {
      render(<DispatchPanel />)
      expect(screen.queryByTestId('mock-stop-dialog')).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Schedule a stop' }))
      const dialog = screen.getByTestId('mock-stop-dialog')
      expect(dialog).toBeInTheDocument()
      expect(dialog).toHaveAttribute('data-mode', 'schedule')
    })
  })

  describe('History dialog (AC-8: the record)', () => {
    it('clicking History opens dialog and lists stops with outcome including who', () => {
      const historicStop1: DispatchStopAdminDto = {
        ...sampleActiveStop,
        id: 'hist-1',
        createdByUserId: 'usr-admin-abcdef',
        startedAt: '2026-07-15T09:00:00Z',
        endedAt: '2026-07-15T12:00:00Z',
        endedByUserId: 'usr-admin-restarted',
      }
      const historicStop2: DispatchStopAdminDto = {
        ...sampleActiveStop,
        id: 'hist-2',
        reason: 'STORM',
        createdByUserId: 'usr-admin-123456',
        startedAt: '2026-07-15T09:00:00Z',
        endedAt: '2026-07-15T12:00:00Z',
        endedByUserId: null,
      }
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: { current: null, scheduled: [], history: [historicStop1, historicStop2] },
        isLoading: false,
        isError: false,
      })
      render(<DispatchPanel />)

      fireEvent.click(screen.getByRole('button', { name: 'History' }))

      expect(screen.getByRole('heading', { name: 'Dispatch stops' })).toBeInTheDocument()
      expect(screen.getByText('Heat')).toBeInTheDocument()
      expect(screen.getByText('Storm')).toBeInTheDocument()
      expect(screen.getAllByText('Wed 15 Jul, 12:00')).toHaveLength(2)
      // Shows last 6 characters of createdByUserId: 'abcdef'
      expect(screen.getByText('abcdef')).toBeInTheDocument()
      // Outcome with who: 'usr-admin-restarted'.slice(-6) -> 'tarted'
      expect(screen.getByText('Restarted Wed 15 Jul, 15:00 by tarted')).toBeInTheDocument()
      // Outcome without who when endedByUserId is null
      expect(screen.getByText('Restarted Wed 15 Jul, 15:00')).toBeInTheDocument()
    })

    it('shows "No stops yet." when history list is empty', () => {
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: { current: null, scheduled: [], history: [] },
        isLoading: false,
        isError: false,
      })
      render(<DispatchPanel />)

      fireEvent.click(screen.getByRole('button', { name: 'History' }))
      expect(screen.getByText('No stops yet.')).toBeInTheDocument()
    })

    it('returns focus to History button when History dialog closes', async () => {
      render(<DispatchPanel />)
      const historyBtn = screen.getByRole('button', { name: 'History' })
      fireEvent.click(historyBtn)

      expect(screen.getByRole('dialog')).toBeInTheDocument()

      // Close the dialog using Close button provided by DialogContent
      const closeBtn = screen.getByRole('button', { name: /close/i })
      fireEvent.click(closeBtn)

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(document.activeElement).toBe(historyBtn)
      })
    })
  })

  describe('closing dialog mode and focus preservation (spec 0014, AC-12, row 29 review)', () => {
    it('keeps dialog mode while closing: open Schedule a stop, close it, title stays "Schedule a stop" until gone and focus goes to Schedule button', () => {
      render(<DispatchPanel />)

      const scheduleBtn = screen.getByRole('button', { name: 'Schedule a stop' })
      fireEvent.click(scheduleBtn)

      // Dialog is open with Schedule title
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Schedule a stop' })).toBeInTheDocument()

      // Close the dialog
      fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }))

      // While closing (when open is false), mode must not have flipped to 'now'
      const closingRenderProps = mockDialogPropsHistory[mockDialogPropsHistory.length - 1]
      expect(closingRenderProps?.open).toBe(false)
      expect(closingRenderProps?.mode).toBe('schedule')

      // Once closed, dialog is gone and focus is returned to Schedule a stop button
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(document.activeElement).toBe(scheduleBtn)
    })

    it('after Stop now when a stop is on (Restart now shown, no Stop now button), focus goes to Schedule a stop', () => {
      const { rerender } = render(<DispatchPanel />)

      const stopNowBtn = screen.getByRole('button', { name: 'Stop now' })
      const scheduleBtn = screen.getByRole('button', { name: 'Schedule a stop' })

      // Open "Stop now" dialog
      fireEvent.click(stopNowBtn)
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      // A stop is now on (e.g. Stop now took effect, or query updated):
      // "Stop now" button is unmounted and "Restart now" is shown
      mockUseGetDispatchStopsQuery.mockReturnValue({
        data: { current: sampleActiveStop, scheduled: [], history: [] },
        isLoading: false,
        isError: false,
      })
      rerender(<DispatchPanel />)

      expect(screen.queryByRole('button', { name: 'Stop now' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Restart now' })).toBeInTheDocument()

      // Close the dialog
      fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }))

      // Focus must return to "Schedule a stop" button because "Stop now" is gone
      expect(document.activeElement).toBe(scheduleBtn)
    })
  })

  // Row 263: the stop on now, each scheduled stop and each history row show the admin's written reason
  // after the reason's word ("Other: road closed for the festival"), in both languages; the words are shown
  // as written. A stop without words reads as before (the tests above).
  describe('written reason (row 263)', () => {
    const withText = (stop: DispatchStopAdminDto, reasonText: string): DispatchStopAdminDto => ({
      ...stop,
      reason: 'OTHER',
      reasonText,
    })
    const overview = (data: { current?: DispatchStopAdminDto | null; scheduled?: DispatchStopAdminDto[]; history?: DispatchStopAdminDto[] }) => ({
      data: { current: null, scheduled: [], history: [], ...data },
      isLoading: false,
      isError: false,
    })
    const inGreek = () =>
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DispatchPanel />
        </I18nextProvider>
      )

    // Point 6a: the stop on now, with an end.
    it('the stop on now with an end reads "Dispatch is stopped until 18:00 (Other: road closed for the festival)."', () => {
      jest.useFakeTimers()
      jest.setSystemTime(new Date('2026-07-15T10:00:00Z'))
      try {
        mockUseGetDispatchStopsQuery.mockReturnValue(
          overview({ current: withText(sampleActiveStop, 'road closed for the festival') })
        )
        render(<DispatchPanel />)
        expect(
          screen.getByText('Dispatch is stopped until 18:00 (Other: road closed for the festival).')
        ).toBeInTheDocument()
      } finally {
        jest.useRealTimers()
      }
    })

    it('the stop on now with an end, in Greek', () => {
      jest.useFakeTimers()
      jest.setSystemTime(new Date('2026-07-15T10:00:00Z'))
      try {
        mockUseGetDispatchStopsQuery.mockReturnValue(
          overview({ current: withText(sampleActiveStop, 'κλειστός δρόμος για τη γιορτή') })
        )
        inGreek()
        expect(
          screen.getByText('Οι διανομές είναι σε παύση έως 18:00 (Άλλο: κλειστός δρόμος για τη γιορτή).')
        ).toBeInTheDocument()
      } finally {
        jest.useRealTimers()
      }
    })

    // Point 6b: the stop on now, until restarted.
    it('the stop on until restarted reads "... until you restart it (Other: road closed for the festival)." in English and Greek', () => {
      const current = { ...withText(sampleActiveStop, 'road closed for the festival'), endsAt: null }
      mockUseGetDispatchStopsQuery.mockReturnValue(overview({ current }))

      const { unmount } = render(<DispatchPanel />)
      expect(
        screen.getByText('Dispatch is stopped until you restart it (Other: road closed for the festival).')
      ).toBeInTheDocument()
      unmount()

      inGreek()
      expect(
        screen.getByText(
          'Οι διανομές είναι σε παύση μέχρι να τις ξεκινήσετε ξανά (Άλλο: road closed for the festival).'
        )
      ).toBeInTheDocument()
    })

    // Point 6c: a scheduled stop with an end.
    it('a scheduled stop with an end shows its written reason, in English and Greek', () => {
      const scheduled = withText(sampleScheduledStop1, 'storm warning for the coast')
      mockUseGetDispatchStopsQuery.mockReturnValue(overview({ scheduled: [scheduled] }))

      const { unmount } = render(<DispatchPanel />)
      expect(
        screen.getByText(/Scheduled: Thu 16 Jul, 13:00 to 17:00 \(Other: storm warning for the coast\)\./)
      ).toBeInTheDocument()
      unmount()

      inGreek()
      expect(
        screen.getByText(
          `Προγραμματισμένη: ${athensDateTime(scheduled.startsAt, 'el')} έως 17:00 (Άλλο: storm warning for the coast).`,
          { exact: false }
        )
      ).toBeInTheDocument()
    })

    // Point 6d: a scheduled stop with no end.
    it('a scheduled stop with no end shows its written reason, in English and Greek', () => {
      const scheduled = { ...withText(sampleScheduledStop2, 'market day'), endsAt: null }
      mockUseGetDispatchStopsQuery.mockReturnValue(overview({ scheduled: [scheduled] }))

      const { unmount } = render(<DispatchPanel />)
      expect(screen.getByText(/Scheduled: Fri 17 Jul, 12:00 \(Other: market day\)\./)).toBeInTheDocument()
      unmount()

      inGreek()
      expect(
        screen.getByText(`Προγραμματισμένη: ${athensDateTime(scheduled.startsAt, 'el')} (Άλλο: market day).`, {
          exact: false,
        })
      ).toBeInTheDocument()
    })

    // Point 6e: a history row.
    it("a history row's reason cell shows the written reason, and a stop without words its word alone, in English", () => {
      const historic = {
        ...withText(sampleActiveStop, 'road closed for the festival'),
        id: 'hist-text',
        startedAt: '2026-07-15T09:00:00Z',
        endedAt: '2026-07-15T12:00:00Z',
      }
      const plain = { ...sampleActiveStop, id: 'hist-plain', reason: 'STORM' as const, reasonText: null }
      mockUseGetDispatchStopsQuery.mockReturnValue(overview({ history: [historic, plain] }))
      render(<DispatchPanel />)

      fireEvent.click(screen.getByRole('button', { name: 'History' }))
      const rows = within(screen.getByRole('dialog')).getAllByRole('row')
      // rows[0] is the header row.
      expect(within(rows[1] as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent(
        /^Other: road closed for the festival$/
      )
      expect(within(rows[2] as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent(/^Storm$/)
    })

    it("a history row's reason cell shows the written reason in Greek", () => {
      const historic = {
        ...withText(sampleActiveStop, 'κλειστός δρόμος'),
        id: 'hist-text-el',
        startedAt: '2026-07-15T09:00:00Z',
        endedAt: '2026-07-15T12:00:00Z',
      }
      mockUseGetDispatchStopsQuery.mockReturnValue(overview({ history: [historic] }))
      inGreek()

      fireEvent.click(screen.getByRole('button', { name: 'Ιστορικό' }))
      const rows = within(screen.getByRole('dialog')).getAllByRole('row')
      expect(within(rows[1] as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent(/^Άλλο: κλειστός δρόμος$/)
    })
  })
})
