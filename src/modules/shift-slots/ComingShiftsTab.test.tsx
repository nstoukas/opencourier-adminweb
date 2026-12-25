import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import {
  ApiError,
  type ComingShiftAdminDto,
  type ComingShiftsAdminDto,
  type LaterDateChangeAdminDto,
} from '@/backend-admin-sdk'
import { useGetComingShiftsQuery } from '@/api/shiftSlotApi'
import { createI18n } from '@/i18n/createI18n'
import { makeStore } from '@/redux/store'
import { prepareAdminSdk } from '../../api'
import { ComingShiftsTab } from './ComingShiftsTab'

// Next.js 13 <Link> rejects object dynamic hrefs without a Pages Router context in jsdom; resolve [param] into a plain <a>.
jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    let resolvedHref = href
    if (typeof href === 'object' && href !== null) {
      let path = href.pathname || ''
      const query = href.query || {}
      for (const [key, value] of Object.entries(query)) {
        path = path.replace(`[${key}]`, String(value))
      }
      resolvedHref = path
    }
    return (
      <a href={resolvedHref} {...rest}>
        {children}
      </a>
    )
  }
})

// Real store + real RTK Query for ShiftDateDialog; only the SDK below is replaced.
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})

// ShiftOfflineEventsCard has its own test suite; keeping a placeholder here lets us assert its position and keeps
// ComingShiftsTab's own DOM free of unrelated controls.
jest.mock('./ShiftOfflineEventsCard', () => ({
  ShiftOfflineEventsCard: () => <section aria-label="Offline during a booked shift" />,
}))

const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

// Real backend DTO shape (from backend shift-date.admin.dto.ts).
function shift(overrides: Partial<ComingShiftAdminDto> = {}): ComingShiftAdminDto {
  return {
    shiftSlotId: 'slot-fri-eve',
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
    minRiders: null,
    placesTaken: 2,
    placesFree: 4,
    cover: null,
    changeSeen: null,
    riders: [
      { courierId: 'rider-z', name: 'Anna Dimitriou', swapOffered: false, ownTimes: null },
      { courierId: 'rider-a', name: 'Nikos Georgiou', swapOffered: false, ownTimes: null },
    ],
    ...overrides,
  }
}

function coming(overrides: Partial<ComingShiftsAdminDto> = {}): ComingShiftsAdminDto {
  return {
    serverNow: '2026-12-25T10:00:00.000Z',
    shifts: [],
    laterChanges: [],
    ...overrides,
  }
}

function queryOf(currentData: ComingShiftsAdminDto | undefined, extra: Record<string, unknown> = {}) {
  return {
    data: currentData,
    currentData,
    error: undefined,
    isFetching: false,
    refetch: jest.fn(),
    ...extra,
  }
}

// Spec 0111 (row 415): Coming shifts list, rider rows, cover marks, off-schedule shifts, later changes.
describe('ComingShiftsTab (spec 0111)', () => {
  const sdk = {
    coming: jest.fn(),
    list: jest.fn(),
    onDate: jest.fn(),
    changeDate: jest.fn(),
    undoDate: jest.fn(),
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrepareAdminSdk.mockReturnValue({ shiftSlots: () => sdk })
    sdk.coming.mockResolvedValue(coming())
    sdk.list.mockResolvedValue([])
    sdk.onDate.mockResolvedValue({
      startsAt: '2026-12-25T16:00:00.000Z',
      endsAt: '2026-12-25T21:00:00.000Z',
      usualRiderCap: 6,
      minRiders: null,
      started: false,
      reopenBlocked: false,
      riders: [],
      change: null,
    })
    sdk.changeDate.mockResolvedValue({
      shiftSlotId: 'slot-fri-eve',
      date: '2027-01-29',
      closed: true,
      riderCap: null,
      note: 'Updated holiday',
      updatedAt: '2026-12-25T12:00:00.000Z',
    })
    sdk.undoDate.mockResolvedValue(undefined)
  })

  function renderTab(
    query: ReturnType<typeof queryOf>,
    { isAdmin = true, language = 'en' as 'en' | 'el' } = {},
  ) {
    const store = makeStore()
    return render(
      <Provider store={store}>
        <I18nextProvider i18n={createI18n(language)}>
          <ComingShiftsTab query={query} isAdmin={isAdmin} />
        </I18nextProvider>
      </Provider>,
    )
  }

  describe('AC-1: grouped by date in server order', () => {
    it('shows one heading per date in the server order, with two shifts on one date sharing one heading', () => {
      // 22:30 UTC on Dec 24 is 00:30 on Dec 25 in Athens (UTC+2), so Dec 25 is today regardless of local timezone.
      const data = coming({
        serverNow: '2026-12-24T22:30:00.000Z',
        shifts: [
          shift({ shiftSlotId: 's-1', date: '2026-12-25', startTime: '12:00', endTime: '16:00', started: true }),
          shift({ shiftSlotId: 's-2', date: '2026-12-25', startTime: '18:00', endTime: '23:00', started: false }),
          shift({ shiftSlotId: 's-3', date: '2026-12-26', startTime: '19:00', endTime: '23:00', started: false }),
        ],
      })
      renderTab(queryOf(data))

      const list = screen.getByRole('list', { name: 'Coming shifts' })
      const dateHeadings = within(list).getAllByRole('heading', { level: 2 })
      expect(dateHeadings.map((h) => h.textContent)).toEqual([
        'Friday, 25 December 2026 (today)',
        'Saturday, 26 December 2026',
      ])

      // The first date holds both shifts in the exact order sent by the server.
      const firstDaySection = dateHeadings[0]?.closest('li') as HTMLElement
      const firstDayShiftHeadings = within(firstDaySection).getAllByRole('heading', { level: 3 })
      expect(firstDayShiftHeadings.map((h) => h.textContent)).toEqual(['12:00 to 16:00', '18:00 to 23:00'])

      // Running shift carries "On now"; the later one does not.
      const firstShiftRow = firstDayShiftHeadings[0]?.closest('li') as HTMLElement
      const secondShiftRow = firstDayShiftHeadings[1]?.closest('li') as HTMLElement
      expect(within(firstShiftRow).getByText('On now')).toBeInTheDocument()
      expect(within(secondShiftRow).queryByText('On now')).toBeNull()
    })

    it('shows the empty sentence when there are no shifts and the error sentence when loading fails', () => {
      const first = renderTab(queryOf(coming({ shifts: [] })))
      expect(screen.getByText('No shifts in the next 14 days.')).toBeInTheDocument()
      first.unmount()

      const refetch = jest.fn()
      renderTab(queryOf(undefined, { error: { statusCode: 500 }, refetch }))
      expect(screen.getByText('Could not load the coming shifts.')).toBeInTheDocument()
      expect(screen.queryByText('No shifts in the next 14 days.')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(refetch).toHaveBeenCalledTimes(1)
    })
  })

  describe('AC-2 & AC-16: times, counts, rider links in server order, swap badge, over-limit', () => {
    it('shows times, "2 of 6 booked", places free, links to each rider page in server order, and "Swap offered" only on the offering rider', () => {
      // Rider IDs are non-monotonic relative to names (z before a; and in the second shift m, z, a) so neither an
      // ascending nor a descending client sort by courierId could pass.
      const data = coming({
        shifts: [
          shift({
            shiftSlotId: 's-1',
            startTime: '18:00',
            endTime: '23:00',
            riderCap: 6,
            usualRiderCap: 6,
            placesTaken: 2,
            placesFree: 4,
            riders: [
              { courierId: 'z-courier-99', name: 'Anna Dimitriou', swapOffered: false, ownTimes: null },
              { courierId: 'a-courier-01', name: 'Nikos Georgiou', swapOffered: true, ownTimes: null },
            ],
          }),
          shift({
            shiftSlotId: 's-2',
            startTime: '23:00',
            endTime: '24:00',
            riderCap: 4,
            usualRiderCap: 4,
            placesTaken: 3,
            placesFree: 1,
            riders: [
              { courierId: 'm-courier-50', name: 'Anna Dimitriou', swapOffered: false, ownTimes: null },
              { courierId: 'z-courier-99', name: 'Eleni Kostaki', swapOffered: true, ownTimes: null },
              { courierId: 'a-courier-01', name: 'Nikos Georgiou', swapOffered: false, ownTimes: null },
            ],
          }),
        ],
      })
      renderTab(queryOf(data))

      expect(screen.getByRole('heading', { level: 3, name: '18:00 to 23:00' })).toBeInTheDocument()
      expect(screen.getByText('2 of 6 booked · 4 places free')).toBeInTheDocument()
      expect(screen.getByText('3 of 4 booked · 1 place free')).toBeInTheDocument()

      const firstRiders = within(screen.getByRole('list', { name: 'Riders booked, 18:00 to 23:00' })).getAllByRole('listitem')
      expect(firstRiders.map((item) => within(item).getByRole('link').textContent)).toEqual([
        'Anna Dimitriou',
        'Nikos Georgiou',
      ])
      expect(firstRiders.map((item) => within(item).getByRole('link').getAttribute('href'))).toEqual([
        '/couriers/z-courier-99',
        '/couriers/a-courier-01',
      ])
      expect(within(firstRiders[0] as HTMLElement).queryByText('Swap offered')).toBeNull()
      expect(within(firstRiders[1] as HTMLElement).getByText('Swap offered')).toBeInTheDocument()

      const secondRiders = within(screen.getByRole('list', { name: 'Riders booked, 23:00 to 24:00' })).getAllByRole('listitem')
      expect(secondRiders.map((item) => within(item).getByRole('link').textContent)).toEqual([
        'Anna Dimitriou',
        'Eleni Kostaki',
        'Nikos Georgiou',
      ])
      expect(secondRiders.map((item) => within(item).getByRole('link').getAttribute('href'))).toEqual([
        '/couriers/m-courier-50',
        '/couriers/z-courier-99',
        '/couriers/a-courier-01',
      ])
      expect(within(secondRiders[0] as HTMLElement).queryByText('Swap offered')).toBeNull()
      expect(within(secondRiders[1] as HTMLElement).getByText('Swap offered')).toBeInTheDocument()
      expect(within(secondRiders[2] as HTMLElement).queryByText('Swap offered')).toBeNull()
    })

    it('AC-16: with 4 booked and limit lowered to 2, reads "4 booked, limit 2 · Full" and names the usual limit', () => {
      const data = coming({
        shifts: [
          shift({
            riderCap: 2,
            usualRiderCap: 6,
            placesTaken: 4,
            placesFree: 0,
            changeSeen: '2026-12-24T09:00:00.000Z',
            riders: [
              { courierId: 'c-1', name: 'Anna', swapOffered: false, ownTimes: null },
              { courierId: 'c-2', name: 'Eleni', swapOffered: false, ownTimes: null },
              { courierId: 'c-3', name: 'Giorgos', swapOffered: false, ownTimes: null },
              { courierId: 'c-4', name: 'Nikos', swapOffered: false, ownTimes: null },
            ],
          }),
        ],
      })
      renderTab(queryOf(data))

      expect(screen.getByText('4 booked, limit 2 · Full')).toBeInTheDocument()
      expect(screen.getByText('2 riders this date, usually 6')).toBeInTheDocument()
    })
  })

  describe('AC-3: no per-rider count or total, and no search, filter or sort by rider', () => {
    it('shows the same rider on three shifts with no count, total, or search/filter/sort controls', () => {
      const data = coming({
        shifts: [
          shift({
            shiftSlotId: 's-1',
            date: '2026-12-25',
            startTime: '12:00',
            endTime: '16:00',
            placesTaken: 1,
            placesFree: 5,
            riders: [{ courierId: 'c-maria', name: 'Maria Papadopoulou', swapOffered: false, ownTimes: null }],
          }),
          shift({
            shiftSlotId: 's-2',
            date: '2026-12-25',
            startTime: '18:00',
            endTime: '23:00',
            placesTaken: 1,
            placesFree: 5,
            riders: [{ courierId: 'c-maria', name: 'Maria Papadopoulou', swapOffered: false, ownTimes: null }],
          }),
          shift({
            shiftSlotId: 's-3',
            date: '2026-12-26',
            startTime: '18:00',
            endTime: '23:00',
            placesTaken: 1,
            placesFree: 5,
            riders: [{ courierId: 'c-maria', name: 'Maria Papadopoulou', swapOffered: false, ownTimes: null }],
          }),
        ],
      })
      renderTab(queryOf(data), { isAdmin: false })

      const mariaLinks = screen.getAllByRole('link', { name: 'Maria Papadopoulou' })
      expect(mariaLinks).toHaveLength(3)
      // Each rider row holds only their name, never a per-rider count ("3", "3 shifts", "total").
      for (const link of mariaLinks) {
        const riderRow = link.closest('li') as HTMLElement
        expect(riderRow.textContent).toBe('Maria Papadopoulou')
      }

      // No search, filter or sort controls exist on the tab.
      expect(screen.queryByRole('searchbox')).toBeNull()
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(screen.queryByRole('combobox')).toBeNull()
      expect(screen.queryByRole('columnheader')).toBeNull()
      expect(screen.queryByRole('button', { name: /sort|filter|search/i })).toBeNull()
    })
  })

  describe('AC-4: cover marks follow server cover, never local arithmetic', () => {
    it('EMPTY without minimum shows only "Nobody booked"', () => {
      renderTab(
        queryOf(
          coming({
            shifts: [shift({ placesTaken: 0, placesFree: 6, minRiders: null, cover: 'EMPTY', riders: [] })],
          }),
        ),
      )
      expect(screen.getByText('Nobody booked')).toBeInTheDocument()
      expect(screen.queryByText(/Needs \d+ rider/)).toBeNull()
    })

    it('EMPTY with minimum shows both "Nobody booked" and "Needs 3 riders"', () => {
      renderTab(
        queryOf(
          coming({
            shifts: [shift({ placesTaken: 0, placesFree: 6, minRiders: 3, cover: 'EMPTY', riders: [] })],
          }),
        ),
      )
      expect(screen.getByText('Nobody booked')).toBeInTheDocument()
      expect(screen.getByText('Needs 3 riders')).toBeInTheDocument()
    })

    it('BELOW_MINIMUM shows the minimum itself ("Needs 3 riders", not the missing count) and not "Nobody booked"', () => {
      renderTab(
        queryOf(
          coming({
            shifts: [shift({ placesTaken: 2, placesFree: 4, minRiders: 3, cover: 'BELOW_MINIMUM' })],
          }),
        ),
      )
      expect(screen.getByText('Needs 3 riders')).toBeInTheDocument()
      expect(screen.queryByText('Nobody booked')).toBeNull()
      expect(screen.queryByText('Needs 1 rider')).toBeNull()
    })

    it('follows server cover even when local sum would disagree (BELOW_MINIMUM with placesTaken >= minRiders)', () => {
      renderTab(
        queryOf(
          coming({
            shifts: [shift({ placesTaken: 5, placesFree: 1, minRiders: 3, cover: 'BELOW_MINIMUM' })],
          }),
        ),
      )
      expect(screen.getByText('Needs 3 riders')).toBeInTheDocument()
    })

    it('cover: null shows neither mark even when placesTaken is 0 and minRiders is 3 (follows server cover)', () => {
      // Happens when Shifts is off: the server sends cover: null while placesTaken is 0 and minRiders is 3.
      renderTab(
        queryOf(
          coming({
            shifts: [shift({ placesTaken: 0, placesFree: 6, minRiders: 3, cover: null, riders: [] })],
          }),
        ),
      )
      expect(screen.queryByText('Nobody booked')).toBeNull()
      expect(screen.queryByText(/Needs \d+ rider/)).toBeNull()
    })

    it('a closed shift shows "Closed" and neither warning, with no free places', () => {
      renderTab(
        queryOf(
          coming({
            shifts: [
              shift({
                closed: true,
                riderCap: 0,
                placesTaken: 0,
                placesFree: 0,
                minRiders: null,
                cover: null,
                note: 'Christmas',
                changeSeen: '2026-12-20T10:00:00.000Z',
                riders: [],
              }),
            ],
          }),
        ),
      )
      expect(screen.getByText('Closed')).toBeInTheDocument()
      expect(screen.getByText('0 booked')).toBeInTheDocument()
      expect(screen.getByText('Christmas')).toBeInTheDocument()
      expect(screen.queryByText(/places? free|Full/)).toBeNull()
      expect(screen.queryByText('Nobody booked')).toBeNull()
      expect(screen.queryByText(/Needs \d+ rider/)).toBeNull()
    })
  })

  describe('AC-5: off-schedule shifts and own booking times', () => {
    it('marks an off-schedule shift "No longer a weekly slot", hides Change this date, and shows ownTimes only when sent', () => {
      renderTab(
        queryOf(
          coming({
            shifts: [
              shift({
                onSchedule: false,
                riderCap: 0,
                usualRiderCap: 0,
                placesTaken: 2,
                placesFree: 0,
                cover: null,
                riders: [
                  {
                    courierId: 'c-1',
                    name: 'Anna Dimitriou',
                    swapOffered: false,
                    ownTimes: { startTime: '17:00', endTime: '21:00' },
                  },
                  {
                    courierId: 'c-2',
                    name: 'Nikos Georgiou',
                    swapOffered: false,
                    ownTimes: null,
                  },
                ],
              }),
            ],
          }),
        ),
      )

      expect(screen.getByText('No longer a weekly slot')).toBeInTheDocument()
      expect(screen.getByText('2 booked')).toBeInTheDocument()
      expect(screen.queryByText(/places? free|Full/)).toBeNull()
      // Cannot change an off-schedule date.
      expect(screen.queryByRole('button', { name: /Change Friday/ })).toBeNull()

      const ridersList = screen.getByRole('list', { name: 'Riders booked, 18:00 to 23:00' })
      const [annaRow, nikosRow] = within(ridersList).getAllByRole('listitem') as [HTMLElement, HTMLElement]
      expect(within(annaRow).getByText('booked 17:00 to 21:00')).toBeInTheDocument()
      expect(within(nikosRow).queryByText(/booked /)).toBeNull()
    })
  })

  describe('AC-11 & AC-13: verbatim notes and no change button on a started shift', () => {
    it('shows the note exactly as typed without translating it, even in Greek UI', () => {
      // A note that looks like an i18n key or English text must still render verbatim in Greek UI.
      const verbatim = 'shiftSlots.coming.closed — Special event'
      renderTab(
        queryOf(
          coming({
            shifts: [shift({ note: verbatim, changeSeen: '2026-12-20T10:00:00.000Z' })],
          }),
        ),
        { language: 'el' },
      )
      expect(screen.getByText(verbatim)).toBeInTheDocument()
    })

    it('in Greek, marks a rider offering their place as «Για ανταλλαγή» and formats a limit of 1 as «έως 1 διανομέα»', () => {
      renderTab(
        queryOf(
          coming({
            shifts: [
              shift({
                riders: [
                  { courierId: 'c-1', name: 'Anna Dimitriou', swapOffered: false, ownTimes: null },
                  { courierId: 'c-2', name: 'Nikos Georgiou', swapOffered: true, ownTimes: null },
                ],
              }),
            ],
            laterChanges: [
              {
                shiftSlotId: 'slot-fri-eve',
                date: '2027-01-29',
                startTime: '18:00',
                endTime: '23:00',
                closed: false,
                riderCap: 1,
                usualRiderCap: 6,
                note: null,
                changeSeen: '2026-12-20T10:00:00.000Z',
              },
            ],
          }),
        ),
        { language: 'el' },
      )

      const ridersList = screen.getByRole('list', { name: 'Διανομείς με κράτηση, 18:00 έως 23:00' })
      const [annaRow, nikosRow] = within(ridersList).getAllByRole('listitem') as [HTMLElement, HTMLElement]
      expect(within(annaRow).queryByText('Για ανταλλαγή')).toBeNull()
      expect(within(nikosRow).getByText('Για ανταλλαγή')).toBeInTheDocument()

      const laterSection = screen.getByRole('region', { name: 'Αλλαγές σε επόμενες ημερομηνίες' })
      expect(laterSection).toHaveTextContent('Παρασκευή 29 Ιανουαρίου 2027, 18:00 έως 23:00: έως 1 διανομέα')
    })

    it('AC-13: hides Change this date on a started shift and shows it on an unstarted on-schedule shift', () => {
      renderTab(
        queryOf(
          coming({
            shifts: [
              shift({ shiftSlotId: 's-started', startTime: '12:00', endTime: '16:00', started: true }),
              shift({ shiftSlotId: 's-future', startTime: '18:00', endTime: '23:00', started: false }),
            ],
          }),
        ),
      )

      expect(screen.queryByRole('button', { name: /Change .*, 12:00 to 16:00/ })).toBeNull()
      expect(screen.getByRole('button', { name: /Change .*, 18:00 to 23:00/ })).toBeInTheDocument()
    })
  })

  describe('AC-14: later changed dates listed under coming shifts and each can be opened', () => {
    const laterChanges: LaterDateChangeAdminDto[] = [
      {
        shiftSlotId: 'slot-fri-eve',
        date: '2027-01-29',
        startTime: '18:00',
        endTime: '23:00',
        closed: true,
        riderCap: 0,
        usualRiderCap: 6,
        note: 'Town holiday',
        changeSeen: '2026-12-20T10:00:00.000Z',
      },
      {
        shiftSlotId: 'slot-sat-eve',
        date: '2027-02-06',
        startTime: '19:00',
        endTime: '23:00',
        closed: false,
        riderCap: 6,
        usualRiderCap: 6,
        note: 'Watch weather',
        changeSeen: '2026-12-20T11:00:00.000Z',
      },
    ]

    it('renders later changes below coming shifts and above Offline, and clicking opens that date dialog', async () => {
      renderTab(
        queryOf(
          coming({
            shifts: [shift()],
            laterChanges,
          }),
        ),
      )

      const comingList = screen.getByRole('list', { name: 'Coming shifts' })
      const laterSection = screen.getByRole('region', { name: 'Later changed dates' })
      const offlineSection = screen.getByRole('region', { name: 'Offline during a booked shift' })

      expect(comingList.compareDocumentPosition(laterSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(laterSection.compareDocumentPosition(offlineSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

      const rows = within(laterSection).getAllByRole('listitem')
      expect(rows).toHaveLength(2)
      expect(rows[0]).toHaveTextContent('Friday, 29 January 2027, 18:00 to 23:00: closed (Town holiday)')
      // When riderCap equals usualRiderCap, the wording is "as usual (note)", not "up to 6 riders".
      expect(rows[1]).toHaveTextContent('Saturday, 6 February 2027, 19:00 to 23:00: as usual (Watch weather)')

      // Opening the second later change reads that exact slot and date.
      fireEvent.click(within(rows[1] as HTMLElement).getByRole('button', { name: /Change Saturday, 6 February 2027, 19:00 to 23:00/ }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Saturday, 6 February 2027, 19:00 to 23:00')).toBeInTheDocument()
      await waitFor(() => expect(sdk.onDate).toHaveBeenCalledWith('slot-sat-eve', '2027-02-06'))
    })

    it('omits the Later changed dates section when there are none', () => {
      renderTab(queryOf(coming({ shifts: [shift()], laterChanges: [] })))
      expect(screen.queryByRole('region', { name: 'Later changed dates' })).toBeNull()
    })
  })

  describe('AC-13 & AC-14: keyboard focus after closing the date dialog', () => {
    // A promise whose resolve callback is exposed so each test controls when the refreshed list lands.
    function deferred<T>() {
      let resolve: (value: T) => void = () => {}
      const promise = new Promise<T>((res) => {
        resolve = res
      })
      return { promise, resolve }
    }

    // Drives ComingShiftsTab with the real RTK Query hook so undo/save invalidates ShiftSlots and asks for
    // the list again, matching the two-step timing in the browser (dialog closes before the new list lands).
    function LiveComingShiftsTab() {
      const query = useGetComingShiftsQuery()
      return <ComingShiftsTab query={query} isAdmin />
    }

    function renderLiveTab() {
      const store = makeStore()
      return render(
        <Provider store={store}>
          <I18nextProvider i18n={createI18n('en')}>
            <LiveComingShiftsTab />
          </I18nextProvider>
        </Provider>,
      )
    }

    // Both the in-window shift and the later change belong to the same weekly slot on different dates,
    // so the check must match both slot and date rather than only the slot or "any later change".
    const inWindowChangedShift = shift({
      shiftSlotId: 'slot-fri-eve',
      date: '2026-12-25',
      startTime: '18:00',
      endTime: '23:00',
      closed: true,
      riderCap: 0,
      usualRiderCap: 6,
      placesTaken: 0,
      placesFree: 0,
      note: 'Christmas',
      changeSeen: '2026-12-20T10:00:00.000Z',
      riders: [],
    })

    const laterChange: LaterDateChangeAdminDto = {
      shiftSlotId: 'slot-fri-eve',
      date: '2027-01-29',
      startTime: '18:00',
      endTime: '23:00',
      closed: true,
      riderCap: 0,
      usualRiderCap: 6,
      note: 'Town holiday',
      changeSeen: '2026-12-20T11:00:00.000Z',
    }

    const initialList = coming({
      shifts: [inWindowChangedShift],
      laterChanges: [laterChange],
    })

    const laterOnDate = {
      startsAt: '2027-01-29T16:00:00.000Z',
      endsAt: '2027-01-29T21:00:00.000Z',
      usualRiderCap: 6,
      minRiders: null,
      started: false,
      reopenBlocked: false,
      riders: [],
      change: {
        shiftSlotId: 'slot-fri-eve',
        date: '2027-01-29',
        closed: true,
        riderCap: null,
        note: 'Town holiday',
        updatedAt: '2026-12-20T11:00:00.000Z',
      },
    }

    const inWindowOnDate = {
      startsAt: '2026-12-25T16:00:00.000Z',
      endsAt: '2026-12-25T21:00:00.000Z',
      usualRiderCap: 6,
      minRiders: null,
      started: false,
      reopenBlocked: false,
      riders: [],
      change: {
        shiftSlotId: 'slot-fri-eve',
        date: '2026-12-25',
        closed: true,
        riderCap: null,
        note: 'Christmas',
        updatedAt: '2026-12-20T10:00:00.000Z',
      },
    }

    it('moves focus to Change a date when undoing a later change, both right after close and after the row leaves', async () => {
      const refreshedList = deferred<ComingShiftsAdminDto>()
      sdk.coming.mockResolvedValueOnce(initialList).mockReturnValueOnce(refreshedList.promise)
      sdk.onDate.mockResolvedValue(laterOnDate)

      renderLiveTab()

      const laterSection = await screen.findByRole('region', { name: 'Later changed dates' })
      const rowButton = within(laterSection).getByRole('button', {
        name: /Change Friday, 29 January 2027, 18:00 to 23:00/,
      })
      const changeADateButton = screen.getByRole('button', { name: 'Change a date' })

      fireEvent.click(rowButton)
      fireEvent.click(await screen.findByRole('button', { name: 'Back to normal' }))

      // Wait until the dialog closes; the refreshed list has not answered yet, so the row is still in the DOM.
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(sdk.undoDate).toHaveBeenCalledWith('slot-fri-eve', '2027-01-29', '2026-12-20T11:00:00.000Z')
      expect(sdk.coming).toHaveBeenCalledTimes(2)
      expect(rowButton.isConnected).toBe(true)

      // Focus must already be on "Change a date", never on the row about to leave or on the page body.
      expect(document.activeElement).toBe(changeADateButton)
      expect(document.activeElement).not.toBe(rowButton)
      expect(document.activeElement).not.toBe(document.body)

      // Now answer the second list read without the undone later change.
      await act(() => {
        refreshedList.resolve(coming({ shifts: [inWindowChangedShift], laterChanges: [] }))
        return Promise.resolve()
      })
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Later changed dates' })).toBeNull())
      expect(rowButton.isConnected).toBe(false)

      // Focus stays on "Change a date" after the row has left, never falling back to the page body.
      expect(document.activeElement).toBe(changeADateButton)
      expect(document.activeElement).not.toBe(document.body)
    })

    it('moves focus to Change a date when a later change is set back to usual by hand and saved', async () => {
      const refreshedList = deferred<ComingShiftsAdminDto>()
      sdk.coming.mockResolvedValueOnce(initialList).mockReturnValueOnce(refreshedList.promise)
      sdk.onDate.mockResolvedValue(laterOnDate)

      renderLiveTab()

      const laterSection = await screen.findByRole('region', { name: 'Later changed dates' })
      const rowButton = within(laterSection).getByRole('button', {
        name: /Change Friday, 29 January 2027, 18:00 to 23:00/,
      })
      const changeADateButton = screen.getByRole('button', { name: 'Change a date' })

      fireEvent.click(rowButton)
      // Set back to usual by hand: "The shift runs", usual 6 riders, spaces-only note -> Save triggers undo.
      fireEvent.click(await screen.findByLabelText('The shift runs'))
      fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: '   ' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(sdk.undoDate).toHaveBeenCalledWith('slot-fri-eve', '2027-01-29', '2026-12-20T11:00:00.000Z')
      expect(sdk.changeDate).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(changeADateButton)
      expect(document.activeElement).not.toBe(rowButton)
      expect(document.activeElement).not.toBe(document.body)

      await act(() => {
        refreshedList.resolve(coming({ shifts: [inWindowChangedShift], laterChanges: [] }))
        return Promise.resolve()
      })
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Later changed dates' })).toBeNull())
      expect(rowButton.isConnected).toBe(false)
      expect(document.activeElement).toBe(changeADateButton)
      expect(document.activeElement).not.toBe(document.body)
    })

    it('returns focus to the row button when undoing a shift inside the coming 14 days', async () => {
      const refreshedList = deferred<ComingShiftsAdminDto>()
      sdk.coming.mockResolvedValueOnce(initialList).mockReturnValueOnce(refreshedList.promise)
      sdk.onDate.mockResolvedValue(inWindowOnDate)

      renderLiveTab()

      const comingList = await screen.findByRole('list', { name: 'Coming shifts' })
      const rowButton = within(comingList).getByRole('button', {
        name: /Change Friday, 25 December 2026, 18:00 to 23:00/,
      })
      const changeADateButton = screen.getByRole('button', { name: 'Change a date' })

      fireEvent.click(rowButton)
      fireEvent.click(await screen.findByRole('button', { name: 'Back to normal' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(sdk.undoDate).toHaveBeenCalledWith('slot-fri-eve', '2026-12-25', '2026-12-20T10:00:00.000Z')

      // That shift stays in the 14-day list, so focus returns to its own button.
      expect(document.activeElement).toBe(rowButton)
      expect(document.activeElement).not.toBe(changeADateButton)

      await act(() => {
        refreshedList.resolve(
          coming({
            shifts: [shift({ shiftSlotId: 'slot-fri-eve', date: '2026-12-25', closed: false, note: null, changeSeen: null })],
            laterChanges: [laterChange],
          }),
        )
        return Promise.resolve()
      })
      await waitFor(() => expect(screen.queryByText('Christmas')).toBeNull())

      expect(rowButton.isConnected).toBe(true)
      expect(document.activeElement).toBe(rowButton)
    })

    it('returns focus to the later-change row button when Cancel is pressed', async () => {
      sdk.coming.mockResolvedValueOnce(initialList)
      sdk.onDate.mockResolvedValue(laterOnDate)

      renderLiveTab()

      const laterSection = await screen.findByRole('region', { name: 'Later changed dates' })
      const rowButton = within(laterSection).getByRole('button', {
        name: /Change Friday, 29 January 2027, 18:00 to 23:00/,
      })
      const changeADateButton = screen.getByRole('button', { name: 'Change a date' })

      fireEvent.click(rowButton)
      await screen.findByRole('button', { name: 'Back to normal' })
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(sdk.undoDate).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(rowButton)
      expect(document.activeElement).not.toBe(changeADateButton)
    })

    it('returns focus to the later-change row button when Save (not undo) succeeds', async () => {
      const refreshedList = deferred<ComingShiftsAdminDto>()
      sdk.coming.mockResolvedValueOnce(initialList).mockReturnValueOnce(refreshedList.promise)
      sdk.onDate.mockResolvedValue(laterOnDate)

      renderLiveTab()

      const laterSection = await screen.findByRole('region', { name: 'Later changed dates' })
      const rowButton = within(laterSection).getByRole('button', {
        name: /Change Friday, 29 January 2027, 18:00 to 23:00/,
      })
      const changeADateButton = screen.getByRole('button', { name: 'Change a date' })

      fireEvent.click(rowButton)
      const noteInput = await screen.findByLabelText('Note (optional)')
      fireEvent.change(noteInput, { target: { value: 'Updated holiday' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(sdk.changeDate).toHaveBeenCalledTimes(1)
      expect(sdk.undoDate).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(rowButton)
      expect(document.activeElement).not.toBe(changeADateButton)

      await act(() => {
        refreshedList.resolve(
          coming({
            shifts: [inWindowChangedShift],
            laterChanges: [{ ...laterChange, note: 'Updated holiday', changeSeen: '2026-12-25T12:00:00.000Z' }],
          }),
        )
        return Promise.resolve()
      })
      await waitFor(() => expect(screen.getByText(/Updated holiday/)).toBeInTheDocument())

      expect(rowButton.isConnected).toBe(true)
      expect(document.activeElement).toBe(rowButton)
    })

    it('keeps the dialog open when undo is refused with 409, and Cancel returns focus to the later-change row button', async () => {
      const updatedLater = { ...laterChange, note: 'Edited by another admin', changeSeen: '2026-12-25T11:30:00.000Z' }
      sdk.coming
        .mockResolvedValueOnce(initialList)
        .mockResolvedValueOnce(coming({ shifts: [inWindowChangedShift], laterChanges: [updatedLater] }))
      sdk.onDate
        .mockResolvedValueOnce(laterOnDate)
        .mockResolvedValueOnce({
          ...laterOnDate,
          change: { ...laterOnDate.change, note: 'Edited by another admin', updatedAt: '2026-12-25T11:30:00.000Z' },
        })
      sdk.undoDate.mockRejectedValueOnce(
        new ApiError('SHIFT_DATE_CHANGED' as never, 'This date just changed. Look again.', 409),
      )

      renderLiveTab()

      const laterSection = await screen.findByRole('region', { name: 'Later changed dates' })
      const rowButton = within(laterSection).getByRole('button', {
        name: /Change Friday, 29 January 2027, 18:00 to 23:00/,
      })
      const changeADateButton = screen.getByRole('button', { name: 'Change a date' })

      fireEvent.click(rowButton)
      fireEvent.click(await screen.findByRole('button', { name: 'Back to normal' }))

      // The 409 conflict leaves the dialog open and shows the server's sentence.
      expect(await screen.findByRole('alert')).toHaveTextContent('This date just changed. Look again.')
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      // Wait for the 409 refetch to finish, then cancel the dialog.
      await waitFor(() => expect(sdk.onDate).toHaveBeenCalledTimes(2))
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(rowButton.isConnected).toBe(true)
      expect(document.activeElement).toBe(rowButton)
      expect(document.activeElement).not.toBe(changeADateButton)
      expect(document.activeElement).not.toBe(document.body)
    })
  })
})
