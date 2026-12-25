import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ShiftSlotAdminDto, ShiftSlotChangeAdminDto } from '@/backend-admin-sdk'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { formatDate, formatTime } from '@/i18n/format'
import { ShiftSlotHistoryDialog } from './ShiftSlotHistoryDialog'

// Row 255: the admin labels hook asks the backend through RTK Query; here no admin is named, so ids show as before.
jest.mock('../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))

const mockUseChanges = jest.fn()

// The shape of an RTK Query result: `currentData` is the answer to this very question.
function answer(data: unknown, extra: Record<string, unknown> = {}) {
  return { data, currentData: data, error: undefined, isFetching: false, refetch: jest.fn(), ...extra }
}

jest.mock('../../api/shiftSlotApi', () => ({
  useGetShiftSlotChangesQuery: (arg: unknown) => mockUseChanges(arg),
}))

const slot: ShiftSlotAdminDto = {
  id: 'slot-fri',
  weekday: 5,
  startMinute: 1140,
  endMinute: 1380,
  riderCap: 8,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
  removedAt: '2026-11-03T08:00:00.000Z',
}

const ADMIN_ID = 'cmadminuser00000abc123'

// Newest first, as the backend sends them.
const changes: ShiftSlotChangeAdminDto[] = [
  {
    id: 'c3',
    action: 'REMOVED',
    changedByUserId: ADMIN_ID,
    before: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 8 },
    after: null,
    createdAt: '2026-11-03T08:00:00.000Z',
  },
  {
    id: 'c2',
    action: 'UPDATED',
    changedByUserId: 'cmotheradmin0000zyx987',
    before: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6 },
    after: { weekday: 5, startMinute: 1140, endMinute: 1440, riderCap: 8 },
    createdAt: '2026-11-02T10:00:00.000Z',
  },
  {
    id: 'c1',
    action: 'CREATED',
    changedByUserId: ADMIN_ID,
    before: null,
    after: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6 },
    createdAt: '2026-11-01T10:00:00.000Z',
  },
]

// Spec 0026 (row 77, AC-3 and the precisions): a slot's record in words.
describe('ShiftSlotHistoryDialog (spec 0026, AC-3)', () => {
  const onClose = jest.fn()
  const onCloseAutoFocus = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseChanges.mockReturnValue(answer(changes))
  })

  const renderIt = () =>
    render(<ShiftSlotHistoryDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />)

  it('asks for this slot changes by id', () => {
    renderIt()
    expect(mockUseChanges).toHaveBeenCalledWith({ id: 'slot-fri' })
    expect(screen.getByRole('heading', { name: 'Slot history' })).toBeInTheDocument()
  })

  it('lists the changes newest first, in the order given', () => {
    renderIt()
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Removed')
    expect(items[1]).toHaveTextContent('Changed')
    expect(items[2]).toHaveTextContent('Added')
  })

  // Spec 0103 (AC-7): the shared timeline writes the day and the time at each event, then what happened.
  it('says each action in words, when in Athens time, and the slot as times and cap', () => {
    renderIt()
    const items = within(screen.getByRole('list')).getAllByRole('listitem') as [HTMLElement, HTMLElement, HTMLElement]
    const expected = [
      { word: 'Removed', iso: '2026-11-03T08:00:00.000Z', change: 'Friday 19:00 to 23:00, 8 riders' },
      {
        word: 'Changed',
        iso: '2026-11-02T10:00:00.000Z',
        change: 'Friday 19:00 to 23:00, 6 riders → Friday 19:00 to 24:00, 8 riders',
      },
      { word: 'Added', iso: '2026-11-01T10:00:00.000Z', change: 'Friday 19:00 to 23:00, 6 riders' },
    ]
    expected.forEach(({ word, iso, change }, index) => {
      const item = items[index] as HTMLElement
      expect(within(item).getByText(word)).toBeInTheDocument()
      const time = item.querySelector('time') as HTMLTimeElement
      expect(time).toHaveAttribute('dateTime', iso)
      expect(time).toHaveTextContent(`${formatDate(iso, 'en')} ${formatTime(iso, 'en')}`)
      expect(within(item).getByText(change)).toBeInTheDocument()
      expect(item).toHaveTextContent(/by (abc123|zyx987)/)
    })
    expect(items[2]).not.toHaveTextContent('→')
  })

  it('in Greek says what happened, when, who and the change', () => {
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <ShiftSlotHistoryDialog slot={slot} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />
      </I18nextProvider>,
    )
    const items = within(screen.getByRole('list')).getAllByRole('listitem') as [HTMLElement, HTMLElement, HTMLElement]
    expect(within(items[0] as HTMLElement).getByText('Αφαιρέθηκε')).toBeInTheDocument()
    expect(within(items[1] as HTMLElement).getByText('Άλλαξε')).toBeInTheDocument()
    expect(within(items[2] as HTMLElement).getByText('Προστέθηκε')).toBeInTheDocument()
    expect(items[0]).toHaveTextContent('από abc123')
    expect(items[0].querySelector('time')).toHaveTextContent(formatDate('2026-11-03T08:00:00.000Z', 'el'))
    expect(items[0]).toHaveTextContent('Παρασκευή 19:00 έως 23:00, 8 διανομείς')
  })

  it('a failed load has Try again, which reads again and leaves the keyboard on the dialog', () => {
    const refetch = jest.fn()
    mockUseChanges.mockReturnValue(answer(undefined, { error: { statusCode: 500 }, refetch }))
    renderIt()
    expect(screen.queryByText('Loading…')).toBeNull()
    const again = screen.getByRole('button', { name: 'Try again' })
    again.focus()
    fireEvent.click(again)
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(screen.getByRole('dialog'))
  })

  it('a failed refresh keeps the changes under the failure line', () => {
    mockUseChanges.mockReturnValue(answer(changes, { error: { statusCode: 500 } }))
    renderIt()
    expect(screen.getByText(/Could not refresh/)).toBeInTheDocument()
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('shows the admin as the last 6 characters in mono, with the full id in title', () => {
    renderIt()
    const items = within(screen.getByRole('list')).getAllByRole('listitem') as [HTMLElement, HTMLElement, HTMLElement]

    const first = within(items[0] as HTMLElement).getByTitle(ADMIN_ID)
    expect(first).toHaveTextContent(/^abc123$/)
    expect(first).toHaveClass('font-mono')

    const second = within(items[1] as HTMLElement).getByTitle('cmotheradmin0000zyx987')
    expect(second).toHaveTextContent(/^zyx987$/)
  })

  it('says it is loading, and says so in words when the history cannot load', () => {
    mockUseChanges.mockReturnValue(answer(undefined, { isFetching: true }))
    const { unmount } = renderIt()
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    unmount()

    mockUseChanges.mockReturnValue(answer(undefined, { error: { statusCode: 500, message: 'boom' } }))
    renderIt()
    expect(screen.getByText('Could not load the history.')).toBeInTheDocument()
  })

  it('says "No changes recorded." for an empty record, and lists nothing', () => {
    mockUseChanges.mockReturnValue(answer([]))
    renderIt()
    expect(screen.getByText('No changes recorded.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('does not say "No changes recorded." while loading, on an error, or with changes', () => {
    mockUseChanges.mockReturnValue(answer(undefined, { isFetching: true }))
    const first = renderIt()
    expect(screen.queryByText('No changes recorded.')).toBeNull()
    first.unmount()

    mockUseChanges.mockReturnValue(answer(undefined, { error: { statusCode: 500, message: 'boom' } }))
    const second = renderIt()
    expect(screen.queryByText('No changes recorded.')).toBeNull()
    second.unmount()

    renderIt()
    expect(screen.queryByText('No changes recorded.')).toBeNull()
  })

  // Spec 0111 (AC-7, AC-17): minimum riders on slot entries, plus DATE_CHANGED and DATE_RESTORED in English and Greek.
  describe('date changes and minimum (spec 0111, AC-7, AC-17)', () => {
    const dateChanges: ShiftSlotChangeAdminDto[] = [
      {
        id: 'd3',
        action: 'DATE_RESTORED',
        changedByUserId: ADMIN_ID,
        before: {
          date: '2026-12-25',
          startMinute: 1080,
          endMinute: 1380,
          closed: false,
          riderCap: 2,
          note: 'Short crew',
        },
        after: null,
        createdAt: '2026-12-24T12:00:00.000Z',
      },
      {
        id: 'd2',
        action: 'DATE_CHANGED',
        changedByUserId: 'cmotheradmin0000zyx987',
        before: {
          date: '2026-12-25',
          startMinute: 1080,
          endMinute: 1380,
          closed: true,
          riderCap: null,
          note: 'Christmas',
        },
        after: {
          date: '2026-12-25',
          startMinute: 1080,
          endMinute: 1380,
          closed: false,
          riderCap: 2,
          note: 'Short crew',
        },
        createdAt: '2026-12-24T10:00:00.000Z',
      },
      {
        id: 'd1',
        action: 'DATE_CHANGED',
        changedByUserId: ADMIN_ID,
        before: null,
        after: {
          date: '2026-12-25',
          startMinute: 1080,
          endMinute: 1380,
          closed: true,
          riderCap: null,
          note: 'Christmas',
        },
        createdAt: '2026-12-23T09:00:00.000Z',
      },
      {
        id: 's1',
        action: 'UPDATED',
        changedByUserId: ADMIN_ID,
        before: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 8, minRiders: null },
        after: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 8, minRiders: 3 },
        createdAt: '2026-12-22T09:00:00.000Z',
      },
    ]

    it('words DATE_CHANGED (new and edited), DATE_RESTORED and minRiders in English', () => {
      mockUseChanges.mockReturnValue(answer(dateChanges))
      renderIt()
      const items = within(screen.getByRole('list')).getAllByRole('listitem') as HTMLElement[]
      expect(items).toHaveLength(4)

      expect(within(items[0] as HTMLElement).getByText('One date back to normal')).toBeInTheDocument()
      expect(items[0]).toHaveTextContent(
        'Friday, 25 December 2026, 18:00 to 23:00: up to 2 riders (Short crew) → as usual',
      )

      expect(within(items[1] as HTMLElement).getByText('One date changed')).toBeInTheDocument()
      expect(items[1]).toHaveTextContent(
        'Friday, 25 December 2026, 18:00 to 23:00: closed (Christmas) → Friday, 25 December 2026, 18:00 to 23:00: up to 2 riders (Short crew)',
      )

      expect(within(items[2] as HTMLElement).getByText('One date changed')).toBeInTheDocument()
      expect(items[2]).toHaveTextContent('Friday, 25 December 2026, 18:00 to 23:00: closed (Christmas)')
      expect(items[2]).not.toHaveTextContent('→')

      expect(items[3]).toHaveTextContent('Friday 19:00 to 23:00, 8 riders → Friday 19:00 to 23:00, 8 riders, at least 3')
    })

    it('words DATE_CHANGED, DATE_RESTORED and minRiders in Greek, keeping the note as typed', () => {
      mockUseChanges.mockReturnValue(answer(dateChanges))
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <ShiftSlotHistoryDialog slot={{ ...slot, minRiders: 3 }} onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} />
        </I18nextProvider>,
      )
      const items = within(screen.getByRole('list')).getAllByRole('listitem') as HTMLElement[]
      expect(within(items[0] as HTMLElement).getByText('Επαναφορά μίας ημερομηνίας')).toBeInTheDocument()
      expect(items[0]).toHaveTextContent(
        'Παρασκευή 25 Δεκεμβρίου 2026, 18:00 έως 23:00: έως 2 διανομείς (Short crew) → όπως συνήθως',
      )

      expect(within(items[2] as HTMLElement).getByText('Άλλαξε μία ημερομηνία')).toBeInTheDocument()
      expect(items[2]).toHaveTextContent('Παρασκευή 25 Δεκεμβρίου 2026, 18:00 έως 23:00: κλειστή (Christmas)')
      expect(items[2]).not.toHaveTextContent('→')

      expect(items[3]).toHaveTextContent(
        'Παρασκευή 19:00 έως 23:00, 8 διανομείς → Παρασκευή 19:00 έως 23:00, 8 διανομείς, τουλάχιστον 3',
      )
    })
  })
})
