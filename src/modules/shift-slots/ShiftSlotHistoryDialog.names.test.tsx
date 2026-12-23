import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { makeStore } from '@/redux/store'
import { prepareAdminSdk } from '../../api'
import type { ShiftSlotAdminDto, ShiftSlotChangeAdminDto } from '@/backend-admin-sdk'
import { ShiftSlotHistoryDialog } from './ShiftSlotHistoryDialog'

// Row 255 (Done when: "people named"): a slot's history says which admin made each change by their label,
// not the end of their user id; the end of the id stays while the labels load or for an id the backend does
// not name. The labels come through the real hook and store; only the SDK under them is replaced.
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockUseChanges = jest.fn()
jest.mock('../../api/shiftSlotApi', () => ({
  useGetShiftSlotChangesQuery: (arg: unknown) => mockUseChanges(arg),
}))
const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

const slot: ShiftSlotAdminDto = {
  id: 'slot-fri',
  weekday: 5,
  startMinute: 1140,
  endMinute: 1380,
  riderCap: 8,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
  removedAt: null,
} as ShiftSlotAdminDto

const KNOWN = 'cmadminuser00000abc123'
const UNKNOWN = 'cmotheradmin0000zyx987'
const changes: ShiftSlotChangeAdminDto[] = [
  {
    id: 'c2',
    action: 'UPDATED',
    changedByUserId: UNKNOWN,
    before: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6 },
    after: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 8 },
    createdAt: '2026-11-02T10:00:00.000Z',
  },
  {
    id: 'c1',
    action: 'CREATED',
    changedByUserId: KNOWN,
    before: null,
    after: { weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6 },
    createdAt: '2026-11-01T10:00:00.000Z',
  },
]

describe('ShiftSlotHistoryDialog names the admin (row 255)', () => {
  const getAdminLabels = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrepareAdminSdk.mockReturnValue({ adminLabels: () => ({ getAdminLabels }) })
    getAdminLabels.mockResolvedValue([{ id: KNOWN, label: 'maria@coop.gr' }])
    mockUseChanges.mockReturnValue({ data: changes, currentData: changes, error: undefined, isFetching: false, refetch: jest.fn() })
  })

  function renderIn(language: 'en' | 'el') {
    return render(
      <Provider store={makeStore()}>
        <I18nextProvider i18n={createI18n(language)}>
          <ShiftSlotHistoryDialog slot={slot} onClose={jest.fn()} onCloseAutoFocus={jest.fn()} />
        </I18nextProvider>
      </Provider>,
    )
  }

  it('in English: "by maria@coop.gr", not in code type; an unknown admin keeps the end of the id', async () => {
    renderIn('en')
    const items = within(screen.getByRole('list')).getAllByRole('listitem') as [HTMLElement, HTMLElement]
    const known = within(items[1]).getByTitle(KNOWN)
    await screen.findByText('maria@coop.gr')
    expect(known).toHaveTextContent(/^maria@coop\.gr$/)
    expect(known).not.toHaveClass('font-mono')
    expect(items[1]).toHaveTextContent(/by maria@coop\.gr/)
    const unknown = within(items[0]).getByTitle(UNKNOWN)
    expect(unknown).toHaveTextContent(/^zyx987$/)
    expect(unknown).toHaveClass('font-mono')
    expect(getAdminLabels).toHaveBeenCalledWith([KNOWN, UNKNOWN].sort())
  })

  it('in Greek: "από maria@coop.gr"', async () => {
    renderIn('el')
    await screen.findByText('maria@coop.gr')
    const items = within(screen.getByRole('list')).getAllByRole('listitem') as [HTMLElement, HTMLElement]
    expect(items[1]).toHaveTextContent(/από maria@coop\.gr/)
  })

  it('while the labels load, the end of the id in code type, as before', () => {
    getAdminLabels.mockReturnValue(new Promise(() => undefined))
    renderIn('en')
    const known = screen.getByTitle(KNOWN)
    expect(known).toHaveTextContent(/^abc123$/)
    expect(known).toHaveClass('font-mono')
  })
})
