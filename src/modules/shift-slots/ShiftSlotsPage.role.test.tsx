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
