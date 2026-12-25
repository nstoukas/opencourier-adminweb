// Spec 0108 (AC-8, AC-23): Shift slots for a dispatcher, who reads slots and their history and changes none.
import { askedFor, showAs } from '../../test-utils/asRole'
import { pass, resetListPages, router, server } from '../../test-utils/listPages'
import { screen } from '@testing-library/react'
import ShiftSlotsRoute from '../../pages/shift-slots'

const slot = {
  id: 'fri-eve',
  weekday: 5,
  startMinute: 1140,
  endMinute: 1380,
  riderCap: 6,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  removedAt: null,
}

beforeEach(() => {
  resetListPages()
  // Spec 0111: the weekly slots are the page's second tab.
  router.query = { tab: 'weekly' }
  server.answers['shiftSlots.coming'] = () => ({ serverNow: '2026-11-01T10:00:00.000Z', shifts: [], laterChanges: [] })
  server.answers['shiftSlots.list'] = () => [slot]
  server.answers['shiftOfflineEvents.list'] = () => []
  server.answers['config.getDispatchSettings'] = () => ({ shiftsEnabled: false })
  server.answers['config.getInstanceConfig'] = () => ({ shiftsEnabled: false })
})
afterEach(() => jest.useRealTimers())

const named = (name: RegExp) => screen.queryAllByRole('button', { name })

describe('Shift slots (AC-23)', () => {
  it('for a dispatcher: History only, no Add, no link to Settings, and the full settings are not read', async () => {
    await showAs('DISPATCHER', ShiftSlotsRoute)
    await pass()
    expect(named(/history/i)).toHaveLength(1)
    expect(named(/add slot|^edit|^remove/i)).toHaveLength(0)
    expect(
      screen.getByText('Shifts are off. Riders see none of this until an admin switches them on.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()
    expect(askedFor()).toContain('config.getDispatchSettings')
    expect(askedFor()).not.toContain('config.getInstanceConfig')
  })

  it('for an admin: Add, Edit, Remove and the link to Settings', async () => {
    await showAs('ADMIN', ShiftSlotsRoute)
    await pass()
    expect(named(/add slot/i)).toHaveLength(1)
    expect(named(/^edit/i)).toHaveLength(1)
    expect(named(/^remove/i)).toHaveLength(1)
    expect(named(/history/i)).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument()
  })
})

// Spec 0111 (AC-12): a dispatcher sees every changed date and its note, and NO button to make, edit or undo one, on both lists.
describe('Coming shifts and later changes by role (spec 0111, AC-12)', () => {
  const comingWithChanges = {
    serverNow: '2026-12-23T18:14:00.000Z',
    shifts: [
      {
        shiftSlotId: 'fri-eve',
        date: '2026-12-25',
        startsAt: '2026-12-25T17:00:00.000Z',
        endsAt: '2026-12-25T21:00:00.000Z',
        startTime: '19:00',
        endTime: '23:00',
        started: false,
        onSchedule: true,
        closed: true,
        note: 'Christmas holiday',
        riderCap: 0,
        usualRiderCap: 6,
        minRiders: null,
        placesTaken: 1,
        placesFree: 0,
        cover: null,
        changeSeen: '2026-12-20T10:00:00.000Z',
        riders: [{ courierId: 'c-1', name: 'Eleni K.', swapOffered: false, ownTimes: null }],
      },
      {
        shiftSlotId: 'sat-eve',
        date: '2026-12-26',
        startsAt: '2026-12-26T17:00:00.000Z',
        endsAt: '2026-12-26T21:00:00.000Z',
        startTime: '19:00',
        endTime: '23:00',
        started: false,
        onSchedule: true,
        closed: false,
        note: 'Quiet Boxing Day',
        riderCap: 3,
        usualRiderCap: 6,
        minRiders: null,
        placesTaken: 0,
        placesFree: 3,
        cover: 'EMPTY',
        changeSeen: '2026-12-20T11:00:00.000Z',
        riders: [],
      },
    ],
    laterChanges: [
      {
        shiftSlotId: 'fri-eve',
        date: '2027-01-29',
        startTime: '19:00',
        endTime: '23:00',
        closed: true,
        riderCap: 0,
        usualRiderCap: 6,
        note: 'Town festival',
        changeSeen: '2026-12-20T12:00:00.000Z',
      },
    ],
  }

  beforeEach(() => {
    router.query = {}
    server.answers['shiftSlots.coming'] = () => comingWithChanges
  })

  it('a dispatcher sees every changed date and its note, and no button to make, edit or undo one on either list', async () => {
    await showAs('DISPATCHER', ShiftSlotsRoute)
    await pass()

    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.getByText('Christmas holiday')).toBeInTheDocument()
    expect(screen.getByText('3 riders this date, usually 6')).toBeInTheDocument()
    expect(screen.getByText('Quiet Boxing Day')).toBeInTheDocument()
    expect(screen.getByText(/Town festival/)).toBeInTheDocument()

    expect(named(/change a date|change this date|change .*19:00|back to normal/i)).toHaveLength(0)
  })

  it('an admin sees Change a date and Change this date on both the coming shifts and the later changes', async () => {
    await showAs('ADMIN', ShiftSlotsRoute)
    await pass()

    expect(named(/^change a date$/i)).toHaveLength(1)
    // Two coming shifts + one later change = three per-shift change buttons.
    expect(named(/^change .*, 19:00 to 23:00$/i)).toHaveLength(3)
  })
})
