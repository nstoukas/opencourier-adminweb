import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { makeStore } from '@/redux/store'
import type { ShiftSlotAdminDto } from '@/backend-admin-sdk'
import { ShiftSlotsPage } from './ShiftSlotsPage'

const mockUseGetShiftSlotsQuery = jest.fn()
const mockUseGetShiftSlotChangesQuery = jest.fn()
const mockCreateSlot = jest.fn()
const mockUpdateSlot = jest.fn()
const mockRemoveSlot = jest.fn()
const mockUseGetDispatchSettingsQuery = jest.fn()
const mockUseGetComingShiftsQuery = jest.fn()

// Spec 0111: the page opens on Coming shifts; these tests are about the weekly slots, one tab further.
let mockTab: string | undefined = 'weekly'
let mockRouterReady = true
const mockRouterPush = jest.fn()
jest.mock('next/router', () => ({
  ...jest.requireActual('next/router'),
  useRouter: () => ({ isReady: mockRouterReady, query: mockTab ? { tab: mockTab } : {}, push: mockRouterPush }),
}))

jest.mock('../../api/shiftSlotApi', () => ({
  isShiftSlotConflict: jest.requireActual('../../api/shiftSlotApi').isShiftSlotConflict,
  refreshShiftSlots: jest.requireActual('../../api/shiftSlotApi').refreshShiftSlots,
  useGetShiftSlotsQuery: (arg: unknown) => mockUseGetShiftSlotsQuery(arg),
  useGetShiftSlotChangesQuery: (arg: unknown) => mockUseGetShiftSlotChangesQuery(arg),
  useCreateShiftSlotMutation: () => [mockCreateSlot, { isLoading: false }],
  useUpdateShiftSlotMutation: () => [mockUpdateSlot, { isLoading: false }],
  useRemoveShiftSlotMutation: () => [mockRemoveSlot, { isLoading: false }],
  useGetComingShiftsQuery: () => mockUseGetComingShiftsQuery(),
  useGetShiftOnDateQuery: jest.fn(),
  useChangeShiftDateMutation: () => [jest.fn(), { isLoading: false }],
  useUndoShiftDateMutation: () => [jest.fn(), { isLoading: false }],
}))

// Spec 0049: the page also holds the "Offline during a booked shift" card, which has its own tests
// (ShiftOfflineEventsCard.test.tsx). Here its list is loaded and empty, so every "Loading…" and every
// list on the page is the slots'.
const mockUseGetShiftOfflineEventsQuery = jest.fn()
jest.mock('../../api/shiftOfflineEventApi', () => ({
  useGetShiftOfflineEventsQuery: (...args: unknown[]) => mockUseGetShiftOfflineEventsQuery(...args),
  useFollowUpShiftOfflineEventMutation: () => [jest.fn(), { isLoading: false }],
}))

jest.mock('../../api/configApi', () => ({
  useGetDispatchSettingsQuery: (arg: unknown) => mockUseGetDispatchSettingsQuery(arg),
}))

// The dialogs dispatch (a 409 reads the slots again), so the page renders inside a real store.
let store: ReturnType<typeof makeStore>
function StoreWrapper({ children }: { children: React.ReactNode }) {
  return <Provider store={store}>{children}</Provider>
}
const renderPage = () => render(<ShiftSlotsPage />, { wrapper: StoreWrapper })

const OFF_NOTICE = 'Shifts are off. Riders see none of this until you switch them on in Settings.'

const slot = (overrides: Partial<ShiftSlotAdminDto>): ShiftSlotAdminDto => ({
  id: 'slot',
  weekday: 5,
  startMinute: 1140,
  endMinute: 1380,
  riderCap: 6,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  removedAt: null,
  ...overrides,
})

// As the backend sends them: by weekday, then start.
const currentSlots: ShiftSlotAdminDto[] = [
  slot({ id: 'mon-am', weekday: 1, startMinute: 420, endMinute: 660, riderCap: 1 }),
  slot({ id: 'fri-eve', weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6 }),
  slot({ id: 'fri-late', weekday: 5, startMinute: 1320, endMinute: 1440, riderCap: 2 }),
  slot({ id: 'sun-noon', weekday: 7, startMinute: 720, endMinute: 900, riderCap: 3 }),
]

const removedSlot = slot({ id: 'tue-old', weekday: 2, startMinute: 600, endMinute: 720, riderCap: 4, removedAt: '2026-11-02T10:00:00.000Z' })

// The shape of an RTK Query result: `currentData` is the answer to this very question.
function answer(data: unknown, extra: Record<string, unknown> = {}) {
  return { data, currentData: data, error: undefined, isFetching: false, refetch: jest.fn(), ...extra }
}
const slotsResult = (data: ShiftSlotAdminDto[] | undefined, extra: Record<string, unknown> = {}) => answer(data, extra)

// Spec 0026 (row 77, AC-6): the Shift slots page.
describe('ShiftSlotsPage (spec 0026, AC-6)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    store = makeStore()
    mockTab = 'weekly'
    mockRouterReady = true
    mockUseGetComingShiftsQuery.mockReturnValue(
      answer({ serverNow: '2026-11-01T10:00:00.000Z', shifts: [], laterChanges: [] })
    )
    mockUseGetShiftSlotsQuery.mockImplementation(({ includeRemoved }: { includeRemoved: boolean }) =>
      slotsResult(includeRemoved ? [...currentSlots.slice(0, 1), removedSlot, ...currentSlots.slice(1)] : currentSlots)
    )
    mockUseGetShiftSlotChangesQuery.mockReturnValue(answer([]))
    mockUseGetDispatchSettingsQuery.mockReturnValue({ data: { shiftsEnabled: true } })
    mockUseGetShiftOfflineEventsQuery.mockReturnValue(answer([]))
  })

  // Spec 0103 (AC-1): the week is one list of seven days, each with its name and its own list of slots.
  const day = (name: string) => screen.getByRole('heading', { level: 2, name }).closest('li') as HTMLElement
  const weekColumns = () => Array.from(day('Monday').parentElement?.children ?? []) as HTMLElement[]
  const daysWithSlots = () =>
    weekColumns()
      .filter((column) => within(column).queryByRole('list') !== null)
      .map((column) => within(column).getByRole('heading', { level: 2 }).textContent)
  const slotsOf = (name: string) => within(within(day(name)).getByRole('list')).getAllByRole('listitem')

  // Spec 0049 (AC-6): "Adminweb's Shifts page gains 'Offline during a booked shift'".
  it('holds the "Offline during a booked shift" card, below the coming shifts', () => {
    mockTab = undefined
    mockUseGetShiftOfflineEventsQuery.mockReturnValue(
      answer([
        {
          id: 'event-1',
          courierId: 'rider-1',
          courierName: 'Maria Papadopoulou',
          offlineAt: '2026-11-20T19:10:00.000Z',
          offlineTime: '21:10',
          shiftDate: '2026-11-20',
          shiftText: 'Fri 20 Nov, 20:00 to 24:00',
          cause: 'RIDER',
          causeText: 'The rider switched to Offline',
          followedUpAt: null,
          followedUpByEmail: null,
        },
      ])
    )
    renderPage()
    const title = screen.getByText('Offline during a booked shift')
    expect(title).toBeInTheDocument()
    expect(screen.getByText('Maria Papadopoulou')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Mark followed up: Maria Papadopoulou/ })).toBeInTheDocument()
    const coming = screen.getByText('No shifts in the next 14 days.')
    expect(coming.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('has one h1, "Shift slots", and an Add slot button', () => {
    renderPage()
    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent('Shift slots')
    expect(screen.getByRole('button', { name: 'Add slot' })).toBeInTheDocument()
  })

  describe('the list', () => {
    it('asks for the current slots only, by default', () => {
      renderPage()
      expect(mockUseGetShiftSlotsQuery).toHaveBeenCalledWith({ includeRemoved: false })
      expect(mockUseGetShiftSlotsQuery).not.toHaveBeenCalledWith({ includeRemoved: true })
    })

    it('groups the slots by weekday, Monday first, showing only days that have slots', () => {
      // Given out of day order, the page still groups Monday first.
      mockUseGetShiftSlotsQuery.mockReturnValue(
        slotsResult([3, 1, 0, 2].map((index) => currentSlots[index] as ShiftSlotAdminDto))
      )
      renderPage()
      expect(daysWithSlots()).toEqual(['Monday', 'Friday', 'Sunday'])
      // Below 1280 px only those days show.
      expect(day('Tuesday')).toHaveClass('max-xl:hidden')
      expect(day('Friday')).not.toHaveClass('max-xl:hidden')
    })

    it('names the week\'s list after the page, and spaces its days with gap, never space-y', () => {
      renderPage()
      const week = screen.getByRole('list', { name: 'Shift slots' })
      expect(Array.from(week.children)).toEqual(weekColumns())
      // A day hidden by a class still counts for space-y, which leaves a stray gap when Monday is empty.
      expect(week.className).toMatch(/(^| )gap-[1-9]/)
      expect(week.className).not.toContain('space-y-')
    })

    it('shows each slot with its times on the 24 hour clock and its cap', () => {
      renderPage()
      const expected: [string, [string, string][]][] = [
        ['Monday', [['07:00 to 11:00', '1 rider']]],
        ['Friday', [['19:00 to 23:00', '6 riders'], ['22:00 to 24:00', '2 riders']]],
        ['Sunday', [['12:00 to 15:00', '3 riders']]],
      ]
      for (const [name, rows] of expected) {
        const items = slotsOf(name)
        expect(items).toHaveLength(rows.length)
        rows.forEach(([times, riders], index) => {
          expect(within(items[index] as HTMLElement).getByText(times)).toBeInTheDocument()
          expect(within(items[index] as HTMLElement).getByText(riders)).toBeInTheDocument()
        })
      }
    })

    it('gives each current slot Edit, Remove and History, named by day, start and end', () => {
      renderPage()
      expect(screen.getByRole('button', { name: 'Edit Friday 19:00 to 23:00' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Remove Friday 19:00 to 23:00' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'History of Friday 19:00 to 23:00' })).toBeInTheDocument()
    })

    it('says so when there are no slots', () => {
      mockUseGetShiftSlotsQuery.mockReturnValue(slotsResult([]))
      renderPage()
      expect(screen.getByText('No shift slots yet.')).toBeInTheDocument()
      expect(screen.queryByRole('list')).toBeNull()
    })

    it('says it is loading', () => {
      mockUseGetShiftSlotsQuery.mockReturnValue(slotsResult(undefined, { isFetching: true }))
      renderPage()
      // The Offline card below is loaded (see the mock above), so this is the slots list's own line.
      expect(screen.getByText('Loading…')).toBeInTheDocument()
      expect(screen.queryByText('No shift slots yet.')).toBeNull()
    })

    it('the coming shifts do not say they are loading just because the Offline card is', () => {
      mockTab = undefined
      mockUseGetShiftOfflineEventsQuery.mockReturnValue(answer(undefined, { isFetching: true }))
      renderPage()
      // One "Loading…", inside the Offline card; the coming shifts are answered.
      expect(screen.getAllByText('Loading…')).toHaveLength(1)
      expect(screen.getByText('No shifts in the next 14 days.')).toBeInTheDocument()
    })

    it('says so in words when the slots cannot load, never "No shift slots yet."', () => {
      mockUseGetShiftSlotsQuery.mockReturnValue(slotsResult(undefined, { error: { statusCode: 500, message: 'boom' } }))
      renderPage()
      expect(screen.getByText('Could not load the shift slots.')).toBeInTheDocument()
      expect(screen.queryByText('No shift slots yet.')).toBeNull()
    })
  })

  describe('the Shifts off notice', () => {
    it('shows on top when the config says Shifts are off, and the page still lets the admin prepare slots', () => {
      mockUseGetDispatchSettingsQuery.mockReturnValue({ data: { shiftsEnabled: false } })
      renderPage()
      expect(screen.getByRole('note')).toHaveTextContent(OFF_NOTICE)
      expect(screen.getByRole('button', { name: 'Add slot' })).not.toBeDisabled()
      expect(screen.getByRole('button', { name: 'Edit Friday 19:00 to 23:00' })).not.toBeDisabled()
    })

    it('treats a missing switch in a loaded config as off', () => {
      mockUseGetDispatchSettingsQuery.mockReturnValue({ data: {} })
      renderPage()
      expect(screen.getByRole('note')).toHaveTextContent(OFF_NOTICE)
    })

    it('does not show when Shifts are on', () => {
      mockUseGetDispatchSettingsQuery.mockReturnValue({ data: { shiftsEnabled: true } })
      renderPage()
      expect(screen.queryByRole('note')).toBeNull()
    })

    it('does not show before the config has loaded', () => {
      mockUseGetDispatchSettingsQuery.mockReturnValue({ data: undefined })
      renderPage()
      expect(screen.queryByRole('note')).toBeNull()
    })
  })

  describe('Show removed slots', () => {
    it('asks with includeRemoved: true once switched on, and back to false when off', () => {
      renderPage()
      const toggle = screen.getByLabelText('Show removed slots')
      expect(toggle).toHaveAttribute('aria-checked', 'false')

      fireEvent.click(toggle)
      expect(mockUseGetShiftSlotsQuery).toHaveBeenLastCalledWith({ includeRemoved: true })
      expect(toggle).toHaveAttribute('aria-checked', 'true')

      fireEvent.click(toggle)
      expect(mockUseGetShiftSlotsQuery).toHaveBeenLastCalledWith({ includeRemoved: false })
    })

    // Spec 0103 (AC-3) replaced the strike through: a dashed edge, muted text and the word.
    it('shows a removed slot dashed, muted and marked removed, not struck through, with only History', () => {
      renderPage()
      fireEvent.click(screen.getByLabelText('Show removed slots'))

      const [row, ...others] = slotsOf('Tuesday') as [HTMLElement]
      expect(others).toHaveLength(0)
      expect(within(row).getByText('10:00 to 12:00')).toBeInTheDocument()
      expect(within(row).getByText('4 riders')).toBeInTheDocument()
      expect(within(row).getByText('removed')).toBeInTheDocument()
      expect(row).toHaveClass('border-dashed', 'text-muted-foreground')
      expect(row.querySelector('.line-through')).toBeNull()
      expect(row).not.toHaveClass('line-through')

      const buttons = within(row).getAllByRole('button')
      expect(buttons).toHaveLength(1)
      expect(buttons[0]).toHaveAccessibleName('History of Tuesday 10:00 to 12:00')

      // A current slot has neither mark.
      const fridayRow = screen.getByRole('button', { name: 'Edit Friday 19:00 to 23:00' }).closest('li') as HTMLElement
      expect(fridayRow).not.toHaveClass('border-dashed')
      expect(within(fridayRow).queryByText('removed')).toBeNull()
    })

    it('a removed slot History opens its record', () => {
      renderPage()
      fireEvent.click(screen.getByLabelText('Show removed slots'))
      fireEvent.click(screen.getByRole('button', { name: 'History of Tuesday 10:00 to 12:00' }))
      expect(screen.getByRole('heading', { name: 'Slot history' })).toBeInTheDocument()
      expect(mockUseGetShiftSlotChangesQuery).toHaveBeenCalledWith({ id: 'tue-old' })
    })
  })

  describe('the dialogs', () => {
    it('Add slot opens the dialog in Add mode, empty', () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))
      const dialog = screen.getByRole('dialog')
      expect(within(dialog).getByRole('heading', { name: 'Add slot' })).toBeInTheDocument()
      expect((document.getElementById('shift-slot-start') as HTMLInputElement).value).toBe('')
    })

    it('Edit opens the same dialog in Edit mode, filled with that slot', () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Edit Friday 22:00 to 24:00' }))
      const dialog = screen.getByRole('dialog')
      expect(within(dialog).getByRole('heading', { name: 'Edit slot' })).toBeInTheDocument()
      expect((within(dialog).getByLabelText('Day') as HTMLSelectElement).value).toBe('5')
      expect((document.getElementById('shift-slot-start') as HTMLInputElement).value).toBe('22:00')
      expect((document.getElementById('shift-slot-end') as HTMLInputElement).value).toBe('24:00')
      expect((document.getElementById('shift-slot-cap') as HTMLInputElement).value).toBe('2')
    })

    it('Add after an Edit is back in Add mode and empty', async () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Edit Friday 19:00 to 23:00' }))
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

      fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))
      expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Add slot' })).toBeInTheDocument()
      expect((document.getElementById('shift-slot-cap') as HTMLInputElement).value).toBe('')
    })

    it('Edit saves the update for that slot id', async () => {
      mockUpdateSlot.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Edit Monday 07:00 to 11:00' }))
      fireEvent.change(document.getElementById('shift-slot-cap') as HTMLInputElement, { target: { value: '5' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save slot' }))
      await waitFor(() =>
        expect(mockUpdateSlot).toHaveBeenCalledWith({
          id: 'mon-am',
          input: { weekday: 1, startMinute: 420, endMinute: 660, riderCap: 5, minRiders: null },
        })
      )
    })

    it('Remove asks first, for that slot', async () => {
      mockRemoveSlot.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Remove Sunday 12:00 to 15:00' }))
      const ask = screen.getByRole('alertdialog')
      expect(ask).toHaveTextContent('Sunday 12:00 to 15:00, 3 riders')
      expect(mockRemoveSlot).not.toHaveBeenCalled()

      fireEvent.click(within(ask).getByRole('button', { name: 'Remove' }))
      await waitFor(() => expect(mockRemoveSlot).toHaveBeenCalledWith({ id: 'sun-noon' }))
    })

    it('History opens the record of that slot', () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'History of Friday 19:00 to 23:00' }))
      expect(screen.getByRole('heading', { name: 'Slot history' })).toBeInTheDocument()
      expect(mockUseGetShiftSlotChangesQuery).toHaveBeenCalledWith({ id: 'fri-eve' })
    })
  })

  describe('focus returns to the button that opened a dialog', () => {
    it('to Add slot after the Add dialog closes', async () => {
      renderPage()
      const add = screen.getByRole('button', { name: 'Add slot' })
      fireEvent.click(add)
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(add)
      })
    })

    it('to that row Edit after the Edit dialog closes', async () => {
      renderPage()
      const edit = screen.getByRole('button', { name: 'Edit Friday 22:00 to 24:00' })
      fireEvent.click(edit)
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(edit)
      })
    })

    it('to that row Remove after the Remove question closes', async () => {
      renderPage()
      const remove = screen.getByRole('button', { name: 'Remove Monday 07:00 to 11:00' })
      fireEvent.click(remove)
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => {
        expect(screen.queryByRole('alertdialog')).toBeNull()
        expect(document.activeElement).toBe(remove)
      })
    })
  })

  describe('focus falls back to Add slot when the opener has left the page', () => {
    // Row 392: in the app the answer arrives first and the list is read again after the dialog has closed.
    it('after a Remove whose list refreshes only after the dialog has closed', async () => {
      mockRemoveSlot.mockReturnValue({ unwrap: () => Promise.resolve({}) })
      const view = renderPage()
      const add = screen.getByRole('button', { name: 'Add slot' })
      const remove = screen.getByRole('button', { name: 'Remove Sunday 12:00 to 15:00' })
      fireEvent.click(remove)
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await waitFor(() => expect(document.activeElement).toBe(add))
      expect(remove.isConnected).toBe(true)

      mockUseGetShiftSlotsQuery.mockReturnValue(slotsResult(currentSlots.filter((s) => s.id !== 'sun-noon')))
      view.rerender(<ShiftSlotsPage />)
      expect(remove.isConnected).toBe(false)
      expect(document.activeElement).toBe(add)
    })

    it('after a Remove (the row is gone from the list)', async () => {
      mockRemoveSlot.mockImplementation(() => ({
        unwrap: () => {
          // The refetched list no longer has the removed slot.
          mockUseGetShiftSlotsQuery.mockReturnValue(slotsResult(currentSlots.filter((s) => s.id !== 'sun-noon')))
          return Promise.resolve({})
        },
      }))
      renderPage()
      const add = screen.getByRole('button', { name: 'Add slot' })
      fireEvent.click(screen.getByRole('button', { name: 'Remove Sunday 12:00 to 15:00' }))
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }))

      await waitFor(() => {
        expect(screen.queryByRole('alertdialog')).toBeNull()
        expect(screen.queryByRole('button', { name: 'Remove Sunday 12:00 to 15:00' })).toBeNull()
        expect(document.activeElement).toBe(add)
      })
    })

    it('after an Edit that moved the slot to another day (its Edit button is detached)', async () => {
      mockUpdateSlot.mockImplementation(() => ({
        unwrap: () => {
          // Friday 19:00 moved to Saturday: a new row, and the old Edit button leaves the page.
          mockUseGetShiftSlotsQuery.mockReturnValue(
            slotsResult(currentSlots.map((s) => (s.id === 'fri-eve' ? { ...s, weekday: 6 } : s)))
          )
          return Promise.resolve({})
        },
      }))
      renderPage()
      const add = screen.getByRole('button', { name: 'Add slot' })
      const oldEdit = screen.getByRole('button', { name: 'Edit Friday 19:00 to 23:00' })
      fireEvent.click(oldEdit)
      fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Day'), { target: { value: '6' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save slot' }))

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(oldEdit.isConnected).toBe(false)
        expect(screen.getByRole('button', { name: 'Edit Saturday 19:00 to 23:00' })).toBeInTheDocument()
        expect(document.activeElement).toBe(add)
      })
    })
  })

  describe('a 409 from a dialog on the page', () => {
    it('reads the slots again (an invalidateTags for ShiftSlots), and the dialog stays with the sentence', async () => {
      const dispatchSpy = jest.spyOn(store, 'dispatch')
      mockRemoveSlot.mockReturnValue({
        unwrap: () => Promise.reject({ statusCode: 409, message: 'This slot just changed. Look again.' }),
      })
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Remove Monday 07:00 to 11:00' }))
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('This slot just changed. Look again.')
      expect(dispatchSpy).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'api/invalidateTags', payload: ['ShiftSlots'] })
      )
    })
  })

  describe('closing the Edit dialog', () => {
    // JSDOM runs no animation, so Radix would unmount at once and any title would pass; report an exit
    // animation so the dialog stays mounted while it closes, as in a browser.
    let animationName = 'enter'
    let computedStyleSpy: jest.SpyInstance
    beforeEach(() => {
      animationName = 'enter'
      const original = window.getComputedStyle.bind(window)
      computedStyleSpy = jest.spyOn(window, 'getComputedStyle').mockImplementation((element: Element) => {
        const real = original(element)
        return new Proxy(real, {
          get(target, property) {
            if (property === 'animationName') return animationName
            if (property === 'display') return 'block'
            const value = Reflect.get(target, property)
            return typeof value === 'function' ? value.bind(target) : value
          },
        })
      })
    })
    afterEach(() => computedStyleSpy.mockRestore())

    it('keeps the "Edit slot" title while it animates closed', () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Edit Friday 19:00 to 23:00' }))
      expect(screen.getByRole('heading', { name: 'Edit slot' })).toBeInTheDocument()

      animationName = 'exit'
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))

      const closing = screen.getByRole('dialog', { hidden: true })
      expect(closing).toHaveAttribute('data-state', 'closed')
      expect(within(closing).getByRole('heading', { name: 'Edit slot', hidden: true })).toBeInTheDocument()
    })
  })

  // Spec 0103 (row 342): what the new look promises.
  describe('spec 0103', () => {
    const renderGreek = () =>
      render(
        <Provider store={store}>
          <I18nextProvider i18n={createI18n('el')}>
            <ShiftSlotsPage />
          </I18nextProvider>
        </Provider>
      )

    it('AC-1: seven days Monday to Sunday, in columns parted by lines from 1280 px', () => {
      renderPage()
      expect(weekColumns().map((column) => within(column).getByRole('heading', { level: 2 }).textContent)).toEqual([
        'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
      ])
      expect(day('Monday').parentElement).toHaveClass('xl:grid', 'xl:grid-cols-7', 'xl:divide-x')
    })

    it('AC-1: a day with none says "no slots" to a screen reader, and only such a day', () => {
      renderPage()
      for (const name of ['Tuesday', 'Wednesday', 'Thursday', 'Saturday']) {
        expect(within(day(name)).getByText('No slots')).toHaveClass('sr-only')
      }
      for (const name of ['Monday', 'Friday', 'Sunday']) expect(within(day(name)).queryByText('No slots')).toBeNull()
    })

    it('AC-1: in Greek an empty day says "Καμία βάρδια"', () => {
      renderGreek()
      expect(within(day('Τρίτη')).getByText('Καμία βάρδια')).toBeInTheDocument()
    })

    it.each([
      ['en', 'Friday', ['Edit Friday 19:00 to 23:00', 'Remove Friday 19:00 to 23:00', 'History of Friday 19:00 to 23:00']],
      [
        'el',
        'Παρασκευή',
        [
          'Επεξεργασία: Παρασκευή 19:00 έως 23:00',
          'Αφαίρεση: Παρασκευή 19:00 έως 23:00',
          'Ιστορικό: Παρασκευή 19:00 έως 23:00',
        ],
      ],
    ])('AC-2: three icon buttons, each named and with the same tip, 48 px on a phone (%s)', (language, name, labels) => {
      if (language === 'el') renderGreek()
      else renderPage()
      const buttons = within(slotsOf(name)[0] as HTMLElement).getAllByRole('button')
      expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(labels)
      expect(buttons.map((button) => button.getAttribute('title'))).toEqual(labels)
      for (const button of buttons) {
        expect(button).toHaveTextContent('')
        expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
        expect(button).toHaveClass('max-md:size-12')
      }
    })

    it.each([
      ['en', 'Settings'],
      ['el', 'Ρυθμίσεις'],
    ])('AC-4: the last word of the note leads to the shifts settings (%s)', (language, word) => {
      mockUseGetDispatchSettingsQuery.mockReturnValue({ data: { shiftsEnabled: false } })
      if (language === 'el') renderGreek()
      else renderPage()
      const note = screen.getByRole('note')
      const link = within(note).getByRole('link', { name: word })
      expect(link).toHaveAttribute('href', '/instance-configuration#shifts')
      expect(note.textContent?.endsWith(`${word}.`)).toBe(true)
    })

    it('AC-5: a failed load has Try again, which asks again and never drops the keyboard', () => {
      const refetch = jest.fn()
      mockUseGetShiftSlotsQuery.mockReturnValue(slotsResult(undefined, { error: { statusCode: 500 }, refetch }))
      renderPage()
      const again = screen.getByRole('button', { name: 'Try again' })
      again.focus()
      fireEvent.click(again)
      expect(refetch).toHaveBeenCalledTimes(1)
      expect(document.activeElement).toBe(screen.getByRole('group', { name: 'Shift slots' }))
    })

    it('AC-5: a failed refresh keeps the week and says it could not refresh', () => {
      mockUseGetShiftSlotsQuery.mockReturnValue(slotsResult(currentSlots, { error: { statusCode: 500 } }))
      renderPage()
      expect(screen.getByText(/Could not refresh/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
      expect(daysWithSlots()).toEqual(['Monday', 'Friday', 'Sunday'])
    })

    it('AC-5: while the other list loads, the old one never stands under the new tick', () => {
      // RTK Query keeps `data` from the last question; `currentData` is empty until this one is answered.
      mockUseGetShiftSlotsQuery.mockReturnValue({ ...answer(undefined, { isFetching: true }), data: currentSlots })
      renderPage()
      expect(screen.queryByRole('heading', { level: 2, name: 'Monday' })).toBeNull()
      expect(screen.getByText('Loading…')).toBeInTheDocument()
    })
  })

  // Spec 0111: weekly slot card minimum wording (AC-7), tab state in the URL, and Shifts off notice over both tabs (AC-25).
  describe('spec 0111 page rules', () => {
    it('AC-7: the weekly slot card shows the minimum only when set', () => {
      mockUseGetShiftSlotsQuery.mockReturnValue(
        slotsResult([
          slot({ id: 'fri-with-min', weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6, minRiders: 3 }),
          slot({ id: 'fri-no-min', weekday: 5, startMinute: 1320, endMinute: 1440, riderCap: 2, minRiders: null }),
        ]),
      )
      renderPage()
      const [withMin, withoutMin] = slotsOf('Friday') as [HTMLElement, HTMLElement]
      expect(within(withMin).getByText('6 riders, at least 3')).toBeInTheDocument()
      expect(within(withoutMin).getByText('2 riders')).toBeInTheDocument()
      expect(withoutMin).not.toHaveTextContent('at least')
    })

    it('opens Coming shifts by default, opens Weekly slots on ?tab=weekly, and writes the tab to the URL', () => {
      mockTab = undefined
      const first = renderPage()
      expect(screen.getByRole('tab', { name: 'Coming shifts' })).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByRole('tab', { name: 'Weekly slots' })).toHaveAttribute('aria-selected', 'false')
      expect(screen.getByRole('button', { name: 'Change a date' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Add slot' })).toBeNull()

      // Radix Tabs activates on mouseDown in jsdom.
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Weekly slots' }), { button: 0 })
      expect(mockRouterPush).toHaveBeenCalledWith(
        { pathname: '/shift-slots', query: { tab: 'weekly' } },
        undefined,
        { shallow: true },
      )
      first.unmount()

      mockRouterPush.mockClear()
      mockTab = 'weekly'
      renderPage()
      expect(screen.getByRole('tab', { name: 'Weekly slots' })).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByRole('button', { name: 'Add slot' })).toBeInTheDocument()

      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Coming shifts' }), { button: 0 })
      expect(mockRouterPush).toHaveBeenCalledWith({ pathname: '/shift-slots', query: {} }, undefined, { shallow: true })
    })

    it('renders neither tab panel before router.isReady', () => {
      mockRouterReady = false
      mockTab = 'weekly'
      renderPage()
      expect(screen.queryByRole('button', { name: 'Add slot' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Change a date' })).toBeNull()
    })

    it('AC-25: shows the Shifts off notice above Coming shifts too, with Change a date enabled', () => {
      mockTab = undefined
      mockUseGetDispatchSettingsQuery.mockReturnValue({ data: { shiftsEnabled: false } })
      renderPage()
      expect(screen.getByRole('note')).toHaveTextContent(OFF_NOTICE)
      expect(screen.getByRole('button', { name: 'Change a date' })).toBeEnabled()
    })
  })
})
