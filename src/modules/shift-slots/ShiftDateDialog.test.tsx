import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { ApiError, type ShiftOnDateAdminDto, type ShiftSlotAdminDto } from '@/backend-admin-sdk'
import { makeStore } from '@/redux/store'
import { prepareAdminSdk } from '../../api'
import type { ShiftDateTarget } from './ComingShiftRow'
import { ShiftDateDialog } from './ShiftDateDialog'

// Real store + real RTK Query (shiftSlotApi); only the SDK underneath is replaced, so 409 refetches and tag
// invalidations run the exact same path as in the browser.
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})

const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

const TODAY = '2026-12-23'

const fridayTarget: ShiftDateTarget = {
  shiftSlotId: 'slot-fri',
  date: '2026-12-25',
  startTime: '18:00',
  endTime: '23:00',
}

const weeklySlots: ShiftSlotAdminDto[] = [
  {
    id: 'slot-fri',
    weekday: 5,
    startMinute: 1080,
    endMinute: 1380,
    riderCap: 6,
    minRiders: 2,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    removedAt: null,
  },
  {
    id: 'slot-fri-late',
    weekday: 5,
    startMinute: 1380,
    endMinute: 1440,
    riderCap: 3,
    minRiders: null,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    removedAt: null,
  },
]

// Matches backend src/rest-api/shift-date/admin/dtos/shift-date.admin.dto.ts.
function onDateAnswer(overrides: Partial<ShiftOnDateAdminDto> = {}): ShiftOnDateAdminDto {
  return {
    startsAt: '2026-12-25T16:00:00.000Z',
    endsAt: '2026-12-25T21:00:00.000Z',
    usualRiderCap: 6,
    minRiders: 2,
    started: false,
    reopenBlocked: false,
    riders: [],
    change: null,
    ...overrides,
  }
}

// Spec 0111 (row 415): AC-10, AC-11, AC-13, AC-15 and AC-18 in ShiftDateDialog and ShiftDateForm.
describe('ShiftDateDialog (spec 0111)', () => {
  const sdk = {
    list: jest.fn(),
    onDate: jest.fn(),
    changeDate: jest.fn(),
    undoDate: jest.fn(),
  }
  const onOpenChange = jest.fn()
  const onUndone = jest.fn()
  const onCloseAutoFocus = jest.fn()
  let store: ReturnType<typeof makeStore>
  let dispatchSpy: jest.SpyInstance

  beforeEach(() => {
    jest.clearAllMocks()
    store = makeStore()
    dispatchSpy = jest.spyOn(store, 'dispatch')
    mockPrepareAdminSdk.mockReturnValue({ shiftSlots: () => sdk })
    sdk.list.mockResolvedValue(weeklySlots)
    sdk.onDate.mockResolvedValue(onDateAnswer())
    sdk.changeDate.mockResolvedValue({
      shiftSlotId: 'slot-fri',
      date: '2026-12-25',
      closed: true,
      riderCap: null,
      note: 'Christmas',
      updatedAt: '2026-12-24T12:00:00.000Z',
    })
    sdk.undoDate.mockResolvedValue(undefined)
  })

  function renderDialog(target: ShiftDateTarget | null = fridayTarget, open = true) {
    return render(
      <Provider store={store}>
        <ShiftDateDialog
          open={open}
          target={target}
          today={TODAY}
          onOpenChange={onOpenChange}
          onUndone={onUndone}
          onCloseAutoFocus={onCloseAutoFocus}
        />
      </Provider>,
    )
  }

  describe('AC-10: picking a date and slot ("Change a date")', () => {
    it('enforces the today..+365 range, checks weekday slots, and moves to the date form on Next', async () => {
      renderDialog(null)
      const dateInput = screen.getByLabelText('Date') as HTMLInputElement
      expect(dateInput).toHaveAttribute('min', '2026-12-23')
      expect(dateInput).toHaveAttribute('max', '2027-12-23')

      const next = screen.getByRole('button', { name: 'Next' })
      expect(next).toBeDisabled()

      // Before today: refused.
      fireEvent.change(dateInput, { target: { value: '2026-12-22' } })
      expect(screen.getByText('Pick a date from today to a year ahead.')).toBeInTheDocument()
      expect(next).toBeDisabled()

      // More than 365 days ahead: refused.
      fireEvent.change(dateInput, { target: { value: '2027-12-24' } })
      expect(screen.getByText('Pick a date from today to a year ahead.')).toBeInTheDocument()
      expect(next).toBeDisabled()

      // Valid date in range, Thursday (weekday 4) with no weekly slot.
      fireEvent.change(dateInput, { target: { value: '2026-12-24' } })
      expect(await screen.findByText('There is no weekly slot on that day.')).toBeInTheDocument()
      expect(next).toBeDisabled()

      // Valid Friday (weekday 5) lists both Friday slots; picking the second and clicking Next loads that slot.
      fireEvent.change(dateInput, { target: { value: '2026-12-25' } })
      const select = (await screen.findByLabelText('Shift')) as HTMLSelectElement
      expect(Array.from(select.options).map((o) => o.textContent)).toEqual(['18:00 to 23:00', '23:00 to 24:00'])
      fireEvent.change(select, { target: { value: 'slot-fri-late' } })
      expect(next).toBeEnabled()

      fireEvent.click(next)
      await waitFor(() => expect(sdk.onDate).toHaveBeenCalledWith('slot-fri-late', '2026-12-25'))
      expect(screen.getByText('Friday, 25 December 2026, 23:00 to 24:00')).toBeInTheDocument()
    })
  })

  describe('AC-10 & AC-11: exact PUT body, closed sends no limit, rider refusals, 100-char verbatim note', () => {
    it('sends { closed: false, riderCap, note, seen: null } when resizing an open shift with a note', async () => {
      renderDialog()
      const ridersBox = (await screen.findByLabelText('Riders this date')) as HTMLInputElement
      expect(ridersBox.value).toBe('6')

      const noteBox = screen.getByLabelText('Note (optional)') as HTMLInputElement
      expect(noteBox).toHaveAttribute('maxlength', '100')
      expect(screen.getByText("Riders see this and it stays on the record. Please don't name anyone.")).toBeInTheDocument()

      fireEvent.change(ridersBox, { target: { value: '3' } })
      fireEvent.change(noteBox, { target: { value: '  Rain expected  ' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(sdk.changeDate).toHaveBeenCalledTimes(1)
      expect(sdk.changeDate).toHaveBeenCalledWith('slot-fri', '2026-12-25', {
        closed: false,
        riderCap: 3,
        note: 'Rain expected',
        seen: null,
      })
    })

    it('when closed, hides the riders box and sends riderCap: null even if a limit was typed first', async () => {
      renderDialog()
      const ridersBox = await screen.findByLabelText('Riders this date')
      // Type an invalid limit first, then choose Close: closed ignores the rider limit and sends null.
      fireEvent.change(ridersBox, { target: { value: '0' } })
      fireEvent.click(screen.getByLabelText('Close this shift'))

      expect(screen.queryByLabelText('Riders this date')).toBeNull()
      fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: 'Christmas' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(sdk.changeDate).toHaveBeenCalledWith('slot-fri', '2026-12-25', {
        closed: true,
        riderCap: null,
        note: 'Christmas',
        seen: null,
      })
    })

    it('sends note: null when the note is empty or spaces only, and sends seen from an existing change', async () => {
      sdk.onDate.mockResolvedValue(
        onDateAnswer({
          change: {
            shiftSlotId: 'slot-fri',
            date: '2026-12-25',
            closed: false,
            riderCap: 4,
            note: 'shiftSlots.date.state.closed — verbatim',
            updatedAt: '2026-12-23T15:00:00.000Z',
          },
        }),
      )
      renderDialog()

      // Existing note is shown verbatim in both the "On record now" line and the input box.
      expect(
        await screen.findByText('On record now: up to 4 riders (shiftSlots.date.state.closed — verbatim)'),
      ).toBeInTheDocument()
      const noteBox = screen.getByLabelText('Note (optional)') as HTMLInputElement
      expect(noteBox.value).toBe('shiftSlots.date.state.closed — verbatim')

      fireEvent.change(noteBox, { target: { value: '   ' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(sdk.changeDate).toHaveBeenCalledWith('slot-fri', '2026-12-25', {
        closed: false,
        riderCap: 4,
        note: null,
        seen: '2026-12-23T15:00:00.000Z',
      })
    })

    it.each(['0', '51', '-1', '2.5', '', 'abc'])('refuses riders "%s" with the sentence and sends nothing', async (bad) => {
      renderDialog()
      const ridersBox = await screen.findByLabelText('Riders this date')
      fireEvent.change(ridersBox, { target: { value: bad } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(screen.getByText('The number of riders must be a whole number from 1 to 50.')).toBeInTheDocument()
      expect(ridersBox).toHaveAttribute('aria-invalid', 'true')
      expect(document.activeElement).toBe(ridersBox)
      expect(sdk.changeDate).not.toHaveBeenCalled()
      expect(onOpenChange).not.toHaveBeenCalled()
    })

    it('shows the server refusal sentence when saving fails (e.g. nothing changed) and stays open', async () => {
      sdk.changeDate.mockRejectedValue(
        new ApiError('SHIFT_DATE_NOTHING_CHANGED' as never, 'Close the shift, change its riders or add a note.', 400),
      )
      renderDialog()
      await screen.findByLabelText('Riders this date')
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Close the shift, change its riders or add a note.')
      expect(onOpenChange).not.toHaveBeenCalled()
    })

    it('shows a load failure with Try again when reading the date fails', async () => {
      sdk.onDate.mockRejectedValueOnce(new ApiError('INTERNAL_SERVER_ERROR' as never, 'boom', 500))
      sdk.onDate.mockResolvedValueOnce(onDateAnswer())
      renderDialog()

      expect(await screen.findByText('Could not load this date.')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await screen.findByLabelText('Riders this date')).toBeInTheDocument()
      expect(sdk.onDate).toHaveBeenCalledTimes(2)
    })
  })

  describe('AC-13: Back to normal, reopenBlocked, and started shift', () => {
    it('hides Back to normal when there is no existing change', async () => {
      sdk.onDate.mockResolvedValue(onDateAnswer({ change: null }))
      renderDialog()
      await screen.findByLabelText('Riders this date')
      expect(screen.queryByRole('button', { name: 'Back to normal' })).toBeNull()
    })

    it('shows Back to normal when a change exists, sends seen on undo, and closes', async () => {
      sdk.onDate.mockResolvedValue(
        onDateAnswer({
          change: {
            shiftSlotId: 'slot-fri',
            date: '2026-12-25',
            closed: true,
            riderCap: null,
            note: 'Christmas',
            updatedAt: '2026-12-24T08:00:00.000Z',
          },
        }),
      )
      renderDialog()
      const backBtn = await screen.findByRole('button', { name: 'Back to normal' })
      fireEvent.click(backBtn)

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(sdk.undoDate).toHaveBeenCalledTimes(1)
      expect(sdk.undoDate).toHaveBeenCalledWith('slot-fri', '2026-12-25', '2026-12-24T08:00:00.000Z')
    })

    it('calls onUndone only after undoDate succeeds and before closing, never on failure, Save or Cancel', async () => {
      const existingChange = {
        shiftSlotId: 'slot-fri',
        date: '2026-12-25',
        closed: true,
        riderCap: null,
        note: 'Christmas',
        updatedAt: '2026-12-24T08:00:00.000Z',
      }
      sdk.onDate.mockResolvedValue(onDateAnswer({ change: existingChange }))

      // Hold the undo promise so we can assert onUndone does not fire before the server answers.
      let resolveUndo: () => void = () => {}
      sdk.undoDate.mockReturnValueOnce(
        new Promise<void>((res) => {
          resolveUndo = res
        }),
      )

      const first = renderDialog()
      fireEvent.click(await screen.findByRole('button', { name: 'Back to normal' }))
      await waitFor(() => expect(sdk.undoDate).toHaveBeenCalledTimes(1))
      expect(onUndone).not.toHaveBeenCalled()
      expect(onOpenChange).not.toHaveBeenCalled()

      await act(() => {
        resolveUndo()
        return Promise.resolve()
      })
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(onUndone).toHaveBeenCalledTimes(1)
      // onUndone must run before the dialog closes so the parent can clear its opener ref before onCloseAutoFocus.
      const undoneOrder = onUndone.mock.invocationCallOrder[0] as number
      const closeOrder = onOpenChange.mock.invocationCallOrder[0] as number
      expect(undoneOrder).toBeLessThan(closeOrder)
      first.unmount()

      // Save (not undo) closes without calling onUndone.
      onUndone.mockClear()
      onOpenChange.mockClear()
      const second = renderDialog()
      await screen.findByRole('button', { name: 'Back to normal' })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(onUndone).not.toHaveBeenCalled()
      second.unmount()

      // Cancel closes without calling onUndone.
      onUndone.mockClear()
      onOpenChange.mockClear()
      const third = renderDialog()
      await screen.findByRole('button', { name: 'Back to normal' })
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(onUndone).not.toHaveBeenCalled()
      third.unmount()

      // A refused undo (409) does not call onUndone.
      onUndone.mockClear()
      onOpenChange.mockClear()
      sdk.undoDate.mockRejectedValueOnce(
        new ApiError('SHIFT_DATE_CHANGED' as never, 'This date just changed. Look again.', 409),
      )
      renderDialog()
      fireEvent.click(await screen.findByRole('button', { name: 'Back to normal' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('This date just changed. Look again.')
      expect(onUndone).not.toHaveBeenCalled()
      expect(onOpenChange).not.toHaveBeenCalled()
    })

    it('when reopenBlocked is true, hides Back to normal, disables reopening, and shows the reason', async () => {
      sdk.onDate.mockResolvedValue(
        onDateAnswer({
          reopenBlocked: true,
          riders: [{ courierId: 'c-1', name: 'Eleni Kostaki' }],
          change: {
            shiftSlotId: 'slot-fri',
            date: '2026-12-25',
            closed: true,
            riderCap: null,
            note: 'Christmas',
            updatedAt: '2026-12-24T08:00:00.000Z',
          },
        }),
      )
      renderDialog()

      expect(
        await screen.findByText(
          'A rider is still booked and was told they can drop until the start, so this date stays closed.',
        ),
      ).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Back to normal' })).toBeNull()
      expect(screen.getByLabelText(/The shift runs/)).toBeDisabled()

      // Admin can still update the note while staying closed.
      fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: 'Christmas — call dispatch' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() =>
        expect(sdk.changeDate).toHaveBeenCalledWith('slot-fri', '2026-12-25', {
          closed: true,
          riderCap: null,
          note: 'Christmas — call dispatch',
          seen: '2026-12-24T08:00:00.000Z',
        }),
      )
    })

    it('when the shift has already started, says so, disables Save, and hides Back to normal', async () => {
      sdk.onDate.mockResolvedValue(
        onDateAnswer({
          started: true,
          change: {
            shiftSlotId: 'slot-fri',
            date: '2026-12-25',
            closed: false,
            riderCap: 4,
            note: 'Busy',
            updatedAt: '2026-12-24T08:00:00.000Z',
          },
        }),
      )
      renderDialog()

      expect(await screen.findByText('This shift has already started.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Back to normal' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
      expect(screen.getByLabelText('Riders this date')).toBeDisabled()
      expect(screen.getByLabelText('Note (optional)')).toBeDisabled()
    })
  })

  describe('AC-15: names already booked riders and says they keep their place', () => {
    it('lists the booked riders before saving', async () => {
      sdk.onDate.mockResolvedValue(
        onDateAnswer({
          riders: [
            { courierId: 'c-1', name: 'Anna Dimitriou' },
            { courierId: 'c-2', name: 'Nikos Georgiou' },
          ],
        }),
      )
      renderDialog()

      const bookedList = await screen.findByRole('list', { name: 'Already booked. They keep their place:' })
      expect(within(bookedList).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
        'Anna Dimitriou',
        'Nikos Georgiou',
      ])
    })

    it('does not show the booked riders section when nobody is booked', async () => {
      sdk.onDate.mockResolvedValue(onDateAnswer({ riders: [] }))
      renderDialog()
      await screen.findByLabelText('Riders this date')
      expect(screen.queryByText('Already booked. They keep their place:')).toBeNull()
    })
  })

  describe('AC-18: 409 conflict keeps typed text, reads again, and sends the new seen', () => {
    it('on 409 shows the server sentence, refetches the date, preserves typed inputs, and sends the new seen on retry', async () => {
      sdk.onDate
        .mockResolvedValueOnce(
          onDateAnswer({
            change: {
              shiftSlotId: 'slot-fri',
              date: '2026-12-25',
              closed: false,
              riderCap: 5,
              note: 'Original',
              updatedAt: '2026-12-24T08:00:00.000Z',
            },
          }),
        )
        .mockResolvedValueOnce(
          onDateAnswer({
            change: {
              shiftSlotId: 'slot-fri',
              date: '2026-12-25',
              closed: false,
              riderCap: 4,
              note: 'Other admin edit',
              updatedAt: '2026-12-24T09:30:00.000Z',
            },
          }),
        )

      sdk.changeDate
        .mockRejectedValueOnce(new ApiError('SHIFT_DATE_CHANGED' as never, 'This date just changed. Look again.', 409))
        .mockResolvedValueOnce({
          shiftSlotId: 'slot-fri',
          date: '2026-12-25',
          closed: false,
          riderCap: 2,
          note: 'My typed note',
          updatedAt: '2026-12-24T09:31:00.000Z',
        })

      renderDialog()
      const ridersBox = (await screen.findByLabelText('Riders this date')) as HTMLInputElement
      const noteBox = screen.getByLabelText('Note (optional)') as HTMLInputElement

      // Admin types their changes before saving.
      fireEvent.change(ridersBox, { target: { value: '2' } })
      fireEvent.change(noteBox, { target: { value: 'My typed note' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      // 1. Server sentence is shown and the dialog stays open.
      expect(await screen.findByRole('alert')).toHaveTextContent('This date just changed. Look again.')
      expect(onOpenChange).not.toHaveBeenCalled()

      // 2. Date is read again and ShiftSlots tag is invalidated.
      await waitFor(() => expect(sdk.onDate).toHaveBeenCalledTimes(2))
      expect(
        dispatchSpy.mock.calls.some(
          ([action]) => action?.type === 'api/invalidateTags' && JSON.stringify(action.payload) === JSON.stringify(['ShiftSlots']),
        ),
      ).toBe(true)

      // 3. The "On record now" summary updates, while what the admin typed STAYS untouched.
      expect(await screen.findByText('On record now: up to 4 riders (Other admin edit)')).toBeInTheDocument()
      expect((screen.getByLabelText('Riders this date') as HTMLInputElement).value).toBe('2')
      expect((screen.getByLabelText('Note (optional)') as HTMLInputElement).value).toBe('My typed note')

      // 4. First attempt sent the old seen; second attempt sends the NEW seen with the still-typed values.
      expect(sdk.changeDate).toHaveBeenNthCalledWith(1, 'slot-fri', '2026-12-25', {
        closed: false,
        riderCap: 2,
        note: 'My typed note',
        seen: '2026-12-24T08:00:00.000Z',
      })

      const saveBtn = screen.getByRole('button', { name: 'Save' })
      await waitFor(() => expect(saveBtn).toBeEnabled())
      fireEvent.click(saveBtn)

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(sdk.changeDate).toHaveBeenNthCalledWith(2, 'slot-fri', '2026-12-25', {
        closed: false,
        riderCap: 2,
        note: 'My typed note',
        seen: '2026-12-24T09:30:00.000Z',
      })
    })

    it('on 409 from Back to normal shows the server sentence, reads the date again, and retries with the new seen', async () => {
      sdk.onDate
        .mockResolvedValueOnce(
          onDateAnswer({
            change: {
              shiftSlotId: 'slot-fri',
              date: '2026-12-25',
              closed: true,
              riderCap: null,
              note: 'Old note',
              updatedAt: '2026-12-24T08:00:00.000Z',
            },
          }),
        )
        .mockResolvedValueOnce(
          onDateAnswer({
            change: {
              shiftSlotId: 'slot-fri',
              date: '2026-12-25',
              closed: true,
              riderCap: null,
              note: 'Updated note',
              updatedAt: '2026-12-24T09:45:00.000Z',
            },
          }),
        )

      sdk.undoDate
        .mockRejectedValueOnce(new ApiError('SHIFT_DATE_CHANGED' as never, 'This date just changed. Look again.', 409))
        .mockResolvedValueOnce(undefined)

      renderDialog()
      fireEvent.click(await screen.findByRole('button', { name: 'Back to normal' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('This date just changed. Look again.')
      await waitFor(() => expect(sdk.onDate).toHaveBeenCalledTimes(2))
      expect(await screen.findByText('On record now: closed (Updated note)')).toBeInTheDocument()

      const backBtn = screen.getByRole('button', { name: 'Back to normal' })
      await waitFor(() => expect(backBtn).toBeEnabled())
      fireEvent.click(backBtn)

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
      expect(sdk.undoDate).toHaveBeenNthCalledWith(1, 'slot-fri', '2026-12-25', '2026-12-24T08:00:00.000Z')
      expect(sdk.undoDate).toHaveBeenNthCalledWith(2, 'slot-fri', '2026-12-25', '2026-12-24T09:45:00.000Z')
    })
  })
})
