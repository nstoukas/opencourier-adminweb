import React from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { makeStore } from '../../redux/store'
import { prepareAdminSdk } from '../../api'
import type { DispatchStopAdminDto } from '../../backend-admin-sdk'
import { DispatchPanel } from './DispatchPanel'
import { athensDateTime, stopOutcome } from './dispatchStopDisplay'

// Row 255 (Done when: "people named"): the dispatch stop history names the admin who started, restarted or
// cancelled a stop by their label (email, else username), and keeps the end of the id while it loads or when the
// backend does not name it. The labels come through the real hook and store; only the SDK is replaced.
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))
const mockUseGetDispatchStopsQuery = jest.fn()
jest.mock('../../api/dispatchStopApi', () => ({
  useGetDispatchStopsQuery: () => mockUseGetDispatchStopsQuery(),
  useEndDispatchStopMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('./StopDispatchDialog', () => ({ StopDispatchDialog: () => null }))

const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

const base: DispatchStopAdminDto = {
  id: 'stop',
  reason: 'HEAT',
  startsAt: '2026-07-15T09:00:00Z',
  endsAt: '2026-07-15T15:00:00Z',
  createdByUserId: 'usr-admin-maria1',
  createdAt: '2026-07-15T08:50:00Z',
  startedAt: '2026-07-15T09:00:00Z',
  endedAt: null,
  endedByUserId: null,
  cancelledAt: null,
  cancelledByUserId: null,
  endWorkDoneAt: null,
}
const restarted: DispatchStopAdminDto = {
  ...base,
  id: 'stop-1',
  endedAt: '2026-07-15T12:00:00Z',
  endedByUserId: 'usr-admin-nikos2',
}
const cancelled: DispatchStopAdminDto = {
  ...base,
  id: 'stop-2',
  reason: 'STORM',
  createdByUserId: 'usr-admin-unknown',
  startedAt: null,
  cancelledAt: '2026-07-15T08:55:00Z',
  cancelledByUserId: 'usr-admin-maria1',
}

describe('DispatchPanel history names admins (row 255)', () => {
  const getAdminLabels = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrepareAdminSdk.mockReturnValue({ adminLabels: () => ({ getAdminLabels }) })
    getAdminLabels.mockResolvedValue([
      { id: 'usr-admin-maria1', label: 'maria@coop.gr' },
      { id: 'usr-admin-nikos2', label: 'nikos' },
    ])
    mockUseGetDispatchStopsQuery.mockReturnValue({
      data: { current: null, scheduled: [], history: [restarted, cancelled] },
      isLoading: false,
      isError: false,
    })
  })

  function openHistory(language: 'en' | 'el') {
    render(
      <Provider store={makeStore()}>
        <I18nextProvider i18n={createI18n(language)}>
          <DispatchPanel />
        </I18nextProvider>
      </Provider>,
    )
    fireEvent.click(screen.getByRole('button', { name: language === 'en' ? 'History' : /Ιστορικό/ }))
    return screen.getByRole('dialog')
  }

  it('in English: who started, restarted and cancelled, by label; an unknown admin by the end of the id', async () => {
    const dialog = openHistory('en')
    const restartTime = athensDateTime(restarted.endedAt as string, 'en')
    const cancelTime = athensDateTime(cancelled.cancelledAt as string, 'en')
    expect(await within(dialog).findByText(`Restarted ${restartTime} by nikos`)).toBeInTheDocument()
    expect(within(dialog).getByText(`Cancelled ${cancelTime} by maria@coop.gr`)).toBeInTheDocument()
    expect(within(dialog).getByText('maria@coop.gr')).toBeInTheDocument()
    expect(within(dialog).getByText('nknown')).toBeInTheDocument()
    expect(within(dialog).queryByText('maria1')).toBeNull()
    expect(getAdminLabels).toHaveBeenCalledTimes(1)
    expect(getAdminLabels).toHaveBeenCalledWith(['usr-admin-maria1', 'usr-admin-nikos2', 'usr-admin-unknown'])
  })

  it('in Greek: the same names inside the Greek sentences', async () => {
    const dialog = openHistory('el')
    const restartTime = athensDateTime(restarted.endedAt as string, 'el')
    const cancelTime = athensDateTime(cancelled.cancelledAt as string, 'el')
    expect(await within(dialog).findByText(`Ξεκίνησε ξανά ${restartTime} από nikos`)).toBeInTheDocument()
    expect(within(dialog).getByText(`Ακυρώθηκε ${cancelTime} από maria@coop.gr`)).toBeInTheDocument()
  })

  it('while the labels load the end of each id is shown, as before', () => {
    getAdminLabels.mockReturnValue(new Promise(() => undefined))
    const dialog = openHistory('en')
    const restartTime = athensDateTime(restarted.endedAt as string, 'en')
    expect(within(dialog).getByText(`Restarted ${restartTime} by nikos2`)).toBeInTheDocument()
    expect(within(dialog).getByText('maria1')).toBeInTheDocument()
  })
})

describe('stopOutcome with an admin lookup (row 255)', () => {
  const en = createI18n('en').t
  const lookup = (id: string) => (id === 'usr-admin-nikos2' ? 'nikos' : null)

  it('names the admin who restarted when the lookup knows them, else the end of the id', () => {
    const time = athensDateTime(restarted.endedAt as string, 'en')
    expect(stopOutcome(en, 'en', restarted, lookup)).toBe(`Restarted ${time} by nikos`)
    expect(stopOutcome(en, 'en', restarted)).toBe(`Restarted ${time} by nikos2`)
  })

  it('names the admin who cancelled the same way', () => {
    const time = athensDateTime(cancelled.cancelledAt as string, 'en')
    expect(stopOutcome(en, 'en', cancelled, (id) => (id === 'usr-admin-maria1' ? 'maria@coop.gr' : null))).toBe(
      `Cancelled ${time} by maria@coop.gr`,
    )
    expect(stopOutcome(en, 'en', cancelled, () => null)).toBe(`Cancelled ${time} by maria1`)
  })
})
