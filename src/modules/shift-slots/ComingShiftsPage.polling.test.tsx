// Spec 0111 (AC-6, AC-25, and both-language coverage): real ShiftSlotsPage over fake server & fake timers.
import { showAs } from '../../test-utils/asRole'
import { fail, pass, resetListPages, router, server } from '../../test-utils/listPages'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { en } from '@/i18n/resources/en'
import { el } from '@/i18n/resources/el'
import ShiftSlotsRoute from '../../pages/shift-slots'

const sampleShift = {
  shiftSlotId: 'slot-fri',
  date: '2026-12-25',
  startsAt: '2026-12-25T16:00:00.000Z',
  endsAt: '2026-12-25T21:00:00.000Z',
  startTime: '18:00',
  endTime: '23:00',
  started: false,
  onSchedule: true,
  closed: false,
  note: null,
  riderCap: 6,
  usualRiderCap: 6,
  minRiders: 3,
  placesTaken: 1,
  placesFree: 5,
  cover: 'BELOW_MINIMUM',
  changeSeen: null,
  riders: [{ courierId: 'c-1', name: 'Anna Dimitriou', swapOffered: false, ownTimes: null }],
}

const sampleSlot = {
  id: 'slot-fri',
  weekday: 5,
  startMinute: 1080,
  endMinute: 1380,
  riderCap: 6,
  minRiders: 3,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  removedAt: null,
}

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

beforeEach(() => {
  resetListPages()
  setVisibility('visible')
  server.answers['shiftSlots.coming'] = () => ({
    serverNow: '2026-12-23T18:14:00.000Z',
    shifts: [sampleShift],
    laterChanges: [],
  })
  server.answers['shiftSlots.list'] = () => [sampleSlot]
  server.answers['shiftOfflineEvents.list'] = () => []
  server.answers['config.getDispatchSettings'] = () => ({ shiftsEnabled: true })
  server.answers['shiftSlots.onDate'] = () => ({
    startsAt: '2026-12-25T16:00:00.000Z',
    endsAt: '2026-12-25T21:00:00.000Z',
    usualRiderCap: 6,
    minRiders: 3,
    started: false,
    reopenBlocked: false,
    riders: [{ courierId: 'c-1', name: 'Anna Dimitriou' }],
    change: null,
  })
  server.answers['shiftSlots.changeDate'] = () => ({
    shiftSlotId: 'slot-fri',
    date: '2026-12-25',
    closed: true,
    riderCap: null,
    note: 'Christmas',
    updatedAt: '2026-12-23T18:15:00.000Z',
  })
  server.answers['shiftSlots.update'] = () => sampleSlot
})

afterEach(() => {
  setVisibility('visible')
  jest.useRealTimers()
})

describe('Coming shifts polling and refresh failure (spec 0111, AC-6)', () => {
  it('polls every 30 seconds while visible, pauses while hidden, and resumes when visible again', async () => {
    await showAs('ADMIN', ShiftSlotsRoute)
    expect(server.asked('shiftSlots.coming')).toHaveLength(1)

    // Still visible: 29.9 s is not yet a tick; at 30 s it asks again.
    await pass(29_900)
    expect(server.asked('shiftSlots.coming')).toHaveLength(1)
    await pass(100)
    expect(server.asked('shiftSlots.coming')).toHaveLength(2)

    // Tab hidden: 60 s passes with zero extra requests.
    setVisibility('hidden')
    await pass(60_000)
    expect(server.asked('shiftSlots.coming')).toHaveLength(2)

    // Tab visible again: asks once immediately on return (row 418), then resumes polling on the next 30 s interval.
    setVisibility('visible')
    await pass()
    expect(server.asked('shiftSlots.coming')).toHaveLength(3)
    await pass(30_000)
    expect(server.asked('shiftSlots.coming')).toHaveLength(4)
  })

  it('when a refresh fails, keeps the last list visible and shows a refresh notice', async () => {
    let calls = 0
    server.answers['shiftSlots.coming'] = () => {
      calls += 1
      if (calls === 1) {
        return { serverNow: '2026-12-23T18:14:00.000Z', shifts: [sampleShift], laterChanges: [] }
      }
      return fail(500, 'Server down')()
    }

    await showAs('ADMIN', ShiftSlotsRoute)
    expect(screen.getByText('Anna Dimitriou')).toBeInTheDocument()
    expect(screen.queryByText(/Could not refresh/)).toBeNull()

    // Next 30 s poll fails.
    await pass(30_000)
    expect(screen.getByText('Anna Dimitriou')).toBeInTheDocument()
    expect(screen.getByText(/Could not refresh/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('Working while Shifts is off (spec 0111, AC-25)', () => {
  beforeEach(() => {
    server.answers['config.getDispatchSettings'] = () => ({ shiftsEnabled: false })
  })

  it('coming shifts list and date changes work with the Shifts off notice', async () => {
    server.answers['shiftSlots.coming'] = () => ({
      serverNow: '2026-12-23T18:14:00.000Z',
      // When Shifts is off, server sends cover: null.
      shifts: [{ ...sampleShift, cover: null }],
      laterChanges: [],
    })

    await showAs('ADMIN', ShiftSlotsRoute)
    expect(screen.getByRole('note')).toHaveTextContent(
      'Shifts are off. Riders see none of this until you switch them on in Settings.',
    )
    expect(screen.getByText('Anna Dimitriou')).toBeInTheDocument()

    // Admin can still close a date while Shifts is off.
    fireEvent.click(screen.getByRole('button', { name: /Change Friday, 25 December 2026, 18:00 to 23:00/ }))
    await pass()
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByLabelText('Close this shift'))
    fireEvent.change(within(dialog).getByLabelText('Note (optional)'), { target: { value: 'Christmas' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await pass()

    await waitFor(() => expect(server.asked('shiftSlots.changeDate')).toHaveLength(1))
    expect(server.asked('shiftSlots.changeDate')[0]).toEqual([
      'slot-fri',
      '2026-12-25',
      { closed: true, riderCap: null, note: 'Christmas', seen: null },
    ])
  })

  it('editing a weekly slot minimum still works while Shifts is off, with the notice', async () => {
    router.query = { tab: 'weekly' }
    await showAs('ADMIN', ShiftSlotsRoute)
    expect(screen.getByRole('note')).toHaveTextContent(
      'Shifts are off. Riders see none of this until you switch them on in Settings.',
    )
    expect(screen.getByText('6 riders, at least 3')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Edit Friday 18:00 to 23:00' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Minimum riders (optional)'), { target: { value: '4' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save slot' }))
    await pass()

    await waitFor(() => expect(server.asked('shiftSlots.update')).toHaveLength(1))
    expect(server.asked('shiftSlots.update')[0]).toEqual([
      'slot-fri',
      { weekday: 5, startMinute: 1080, endMinute: 1380, riderCap: 6, minRiders: 4 },
    ])
  })
})

describe('Spec 0111 sentences exist in both English and Greek', () => {
  const newServerCodes = [
    'SHIFT_CLOSED',
    'SHIFT_DATE_CHANGED',
    'SHIFT_DATE_REOPEN_TOO_LATE',
    'SHIFT_DATE_OUT_OF_RANGE',
    'SHIFT_DATE_CLOSED_WITH_LIMIT',
    'SHIFT_DATE_NOTHING_CHANGED',
    'SHIFT_DATE_NOTE_TOO_LONG',
    'SHIFT_MINIMUM_ABOVE_LIMIT',
  ] as const

  it('every new server code, setting name and shiftSlots key is non-empty in both languages', () => {
    for (const code of newServerCodes) {
      expect(en.server.error[code].trim()).not.toBe('')
      expect(el.server.error[code].trim()).not.toBe('')
    }

    expect(en.settings.changeHistory.names.shiftDate).toBe('Shift on one date')
    expect(el.settings.changeHistory.names.shiftDate).toBe('Βάρδια σε μία ημερομηνία')

    expect(Object.keys(el.shiftSlots.coming).sort()).toEqual(Object.keys(en.shiftSlots.coming).sort())
    expect(Object.keys(el.shiftSlots.date).sort()).toEqual(Object.keys(en.shiftSlots.date).sort())
    expect(Object.keys(el.shiftSlots.date.state).sort()).toEqual(Object.keys(en.shiftSlots.date.state).sort())
    expect(el.shiftSlots.history.DATE_CHANGED.trim()).not.toBe('')
    expect(el.shiftSlots.history.DATE_RESTORED.trim()).not.toBe('')
    expect(en.shiftSlots.history.DATE_CHANGED.trim()).not.toBe('')
    expect(en.shiftSlots.history.DATE_RESTORED.trim()).not.toBe('')
  })
})
