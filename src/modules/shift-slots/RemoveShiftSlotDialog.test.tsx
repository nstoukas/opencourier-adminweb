import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'
import type { ComingShiftsAdminDto, ShiftSlotAdminDto } from '@/backend-admin-sdk'
import { RemoveShiftSlotDialog } from './RemoveShiftSlotDialog'

const mockRemoveSlot = jest.fn()
const mockUseRemove = jest.fn()

jest.mock('../../api/shiftSlotApi', () => {
  const actual = jest.requireActual('../../api/shiftSlotApi')
  return {
    isShiftSlotConflict: actual.isShiftSlotConflict,
    refreshShiftSlots: actual.refreshShiftSlots,
    useRemoveShiftSlotMutation: () => mockUseRemove(),
  }
})

let store: ReturnType<typeof makeStore>
let dispatchSpy: jest.SpyInstance
function StoreWrapper({ children }: { children: React.ReactNode }) {
  return <Provider store={store}>{children}</Provider>
}
const renderWithStore = (ui: React.ReactElement) => render(ui, { wrapper: StoreWrapper })
const refreshDispatched = () =>
  dispatchSpy.mock.calls.some(
    ([action]) => action?.type === 'api/invalidateTags' && JSON.stringify(action.payload) === JSON.stringify(['ShiftSlots'])
  )

const slot: ShiftSlotAdminDto = {
  id: 'slot-fri',
  weekday: 5,
  startMinute: 1140,
  endMinute: 1380,
  riderCap: 6,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  removedAt: null,
}

// Spec 0026 (row 77, AC-6): Remove asks first, naming the slot.
describe('RemoveShiftSlotDialog (spec 0026, AC-6)', () => {
  const onClose = jest.fn()
  const onCloseAutoFocus = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    store = makeStore()
    dispatchSpy = jest.spyOn(store, 'dispatch')
    mockUseRemove.mockReturnValue([mockRemoveSlot, { isLoading: false }])
  })

  it('asks first, naming the slot in words, and removes nothing until confirmed', () => {
    renderWithStore(<RemoveShiftSlotDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Remove this slot?' })).toBeInTheDocument()
    expect(screen.getByText(/Friday 19:00 to 23:00, 6 riders\./)).toBeInTheDocument()
    expect(mockRemoveSlot).not.toHaveBeenCalled()
  })

  it('confirm calls remove with the slot id, then closes', async () => {
    mockRemoveSlot.mockReturnValue({ unwrap: () => Promise.resolve({ ...slot, removedAt: '2026-11-03T08:00:00.000Z' }) })
    renderWithStore(<RemoveShiftSlotDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(mockRemoveSlot).toHaveBeenCalledWith({ id: 'slot-fri' })
  })

  it('Cancel closes without removing', () => {
    renderWithStore(<RemoveShiftSlotDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
    expect(mockRemoveSlot).not.toHaveBeenCalled()
  })

  it('shows the backend sentence when the removal fails, and stays open', async () => {
    mockRemoveSlot.mockReturnValue({ unwrap: () => Promise.reject({ statusCode: 400, message: 'This slot just changed. Look again.' }) })
    renderWithStore(<RemoveShiftSlotDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This slot just changed. Look again.')
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  it('on a 409 shows the sentence and reads the slots again', async () => {
    mockRemoveSlot.mockReturnValue({
      unwrap: () => Promise.reject({ statusCode: 409, message: 'This slot just changed. Look again.' }),
    })
    renderWithStore(<RemoveShiftSlotDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This slot just changed. Look again.')
    expect(refreshDispatched()).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
  })

  it.each([400, 404, 500])('does not read the slots again for a non-409 error (status %p)', async (statusCode) => {
    mockRemoveSlot.mockReturnValue({ unwrap: () => Promise.reject({ statusCode, message: 'Something else went wrong.' }) })
    renderWithStore(<RemoveShiftSlotDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Something else went wrong.')
    expect(refreshDispatched()).toBe(false)
  })

  it('does not read the slots again and shows caller sentence when error has no statusCode', async () => {
    mockRemoveSlot.mockReturnValue({ unwrap: () => Promise.reject({ message: 'Something else went wrong.' }) })
    renderWithStore(<RemoveShiftSlotDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The slot could not be removed. Try again in a moment.')
    expect(refreshDispatched()).toBe(false)
  })

  it('falls back to a plain sentence when the failure carries none', async () => {
    mockRemoveSlot.mockReturnValue({ unwrap: () => Promise.reject(new Error('')) })
    renderWithStore(<RemoveShiftSlotDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The slot could not be removed. Try again in a moment.')
  })

  it('disables both buttons while removing', () => {
    mockUseRemove.mockReturnValue([mockRemoveSlot, { isLoading: true }])
    renderWithStore(<RemoveShiftSlotDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)
    expect(screen.getByRole('button', { name: /Remove/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })

  it('passes onCloseAutoFocus to the dialog, so focus can go back to the row', async () => {
    function Harness() {
      const [open, setOpen] = React.useState(true)
      const opener = React.useRef<HTMLButtonElement>(null)
      return (
        <div>
          <button ref={opener} type="button">
            Remove Friday 19:00
          </button>
          {open ? (
            <RemoveShiftSlotDialog
              slot={slot}
              onClose={() => setOpen(false)}
              onCloseAutoFocus={(event) => {
                event.preventDefault()
                opener.current?.focus()
              }}
            />
          ) : null}
        </div>
      )
    }
    renderWithStore(<Harness />)
    const opener = screen.getByRole('button', { name: 'Remove Friday 19:00', hidden: true })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull()
      expect(document.activeElement).toBe(opener)
    })
  })

  // Spec 0111 (AC-24): removing a slot names its coming changed dates, from both coming shifts and later changes.
  describe('changed dates notice (spec 0111, AC-24)', () => {
    const comingWithChanges: ComingShiftsAdminDto = {
      serverNow: '2026-12-23T10:00:00.000Z',
      shifts: [
        {
          shiftSlotId: 'slot-fri',
          date: '2026-12-25',
          startsAt: '2026-12-25T17:00:00.000Z',
          endsAt: '2026-12-25T21:00:00.000Z',
          startTime: '19:00',
          endTime: '23:00',
          started: false,
          onSchedule: true,
          closed: true,
          note: 'Christmas',
          riderCap: 0,
          usualRiderCap: 6,
          minRiders: null,
          placesTaken: 0,
          placesFree: 0,
          cover: null,
          changeSeen: '2026-12-20T10:00:00.000Z',
          riders: [],
        },
        // Same slot, unchanged: must not be named.
        {
          shiftSlotId: 'slot-fri',
          date: '2027-01-01',
          startsAt: '2027-01-01T17:00:00.000Z',
          endsAt: '2027-01-01T21:00:00.000Z',
          startTime: '19:00',
          endTime: '23:00',
          started: false,
          onSchedule: true,
          closed: false,
          note: null,
          riderCap: 6,
          usualRiderCap: 6,
          minRiders: null,
          placesTaken: 0,
          placesFree: 6,
          cover: 'EMPTY',
          changeSeen: null,
          riders: [],
        },
        // Another slot's changed date: must not be named.
        {
          shiftSlotId: 'slot-sat',
          date: '2026-12-26',
          startsAt: '2026-12-26T17:00:00.000Z',
          endsAt: '2026-12-26T21:00:00.000Z',
          startTime: '19:00',
          endTime: '23:00',
          started: false,
          onSchedule: true,
          closed: true,
          note: null,
          riderCap: 0,
          usualRiderCap: 6,
          minRiders: null,
          placesTaken: 0,
          placesFree: 0,
          cover: null,
          changeSeen: '2026-12-20T10:00:00.000Z',
          riders: [],
        },
      ],
      laterChanges: [
        {
          shiftSlotId: 'slot-fri',
          date: '2027-01-29',
          startTime: '19:00',
          endTime: '23:00',
          closed: true,
          riderCap: 0,
          usualRiderCap: 6,
          note: 'Local holiday',
          changeSeen: '2026-12-20T11:00:00.000Z',
        },
        {
          shiftSlotId: 'slot-sat',
          date: '2027-01-30',
          startTime: '19:00',
          endTime: '23:00',
          closed: true,
          riderCap: 0,
          usualRiderCap: 6,
          note: null,
          changeSeen: '2026-12-20T11:00:00.000Z',
        },
      ],
    }

    it('names the slot changed dates from both the coming shifts and the later changes', () => {
      renderWithStore(
        <RemoveShiftSlotDialog
          slot={slot}
          coming={comingWithChanges}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
        />,
      )
      const note = screen.getByRole('note')
      expect(note).toHaveTextContent('These changed dates stop applying:')
      expect(note).toHaveTextContent('Friday, 25 December 2026')
      expect(note).toHaveTextContent('Friday, 29 January 2027')
      // Unchanged dates and other slots' dates are left out.
      expect(note).not.toHaveTextContent('1 January 2027')
      expect(note).not.toHaveTextContent('26 December 2026')
      expect(note).not.toHaveTextContent('30 January 2027')
    })

    it('shows no notice when this slot has no changed dates', () => {
      renderWithStore(
        <RemoveShiftSlotDialog
          slot={slot}
          coming={{ serverNow: '2026-12-23T10:00:00.000Z', shifts: [], laterChanges: [] }}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
        />,
      )
      expect(screen.queryByRole('note')).toBeNull()
    })

    it('says the list could not be loaded when coming shifts are missing', () => {
      renderWithStore(
        <RemoveShiftSlotDialog slot={slot} coming={undefined} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />,
      )
      expect(screen.getByRole('note')).toHaveTextContent(
        'Dates changed on this slot will stop applying. The list of them could not be loaded.',
      )
    })
  })
})
