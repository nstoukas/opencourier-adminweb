import React from 'react'
import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { makeStore } from '@/redux/store'
import { prepareAdminSdk } from '../../api'
import type { ShiftOfflineEventAdminDto } from '@/backend-admin-sdk'
import { ShiftOfflineEventsCard } from './ShiftOfflineEventsCard'

// Row 268 (adminweb half, review ruling): a followed up Offline names the admin as "Name (login email)" when they set
// a display name (`followedUpByName`), by the login email alone when not. The real store and RTK slice; only the SDK
// under them is replaced.

jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock

const item = (overrides: Partial<ShiftOfflineEventAdminDto>): ShiftOfflineEventAdminDto => ({
  id: 'event-1',
  courierId: 'rider-1',
  courierName: 'Maria Papadopoulou',
  offlineAt: '2026-11-20T19:10:00.000Z',
  offlineTime: '21:10',
  shiftDate: '2026-11-20',
  shiftText: 'Fri 20 Nov, 20:00 to 24:00',
  cause: 'RIDER',
  causeText: 'The rider switched to Offline',
  followedUpAt: '2026-11-21T08:00:00.000Z',
  followedUpByEmail: 'rep@coop.example',
  ...overrides,
})

function renderIn(language: 'en' | 'el', rows: ShiftOfflineEventAdminDto[]) {
  mockPrepareAdminSdk.mockReturnValue({ shiftOfflineEvents: () => ({ list: jest.fn().mockResolvedValue(rows), followUp: jest.fn() }) })
  return render(
    <Provider store={makeStore()}>
      <I18nextProvider i18n={createI18n(language)}>
        <ShiftOfflineEventsCard />
      </I18nextProvider>
    </Provider>
  )
}

describe('ShiftOfflineEventsCard: who followed up (row 268)', () => {
  beforeEach(() => jest.clearAllMocks())

  it.each([
    ['en' as const, 'Followed up by Eleni Rep (rep@coop.example)'],
    ['el' as const, 'Έγινε επικοινωνία από Eleni Rep (rep@coop.example)'],
  ])('(%s) an admin with a display name reads "Name (login email)"', async (language, expected) => {
    renderIn(language, [item({ followedUpByName: 'Eleni Rep' })])

    expect(await screen.findByText(expected)).toBeInTheDocument()
  })

  it.each([
    ['en' as const, 'Followed up by rep@coop.example'],
    ['el' as const, 'Έγινε επικοινωνία από rep@coop.example'],
  ])('(%s) no display name: the login email alone', async (language, expected) => {
    renderIn(language, [item({ followedUpByName: null })])

    expect(await screen.findByText(expected)).toBeInTheDocument()
  })

  it('an older backend that sends no followedUpByName still shows the login email', async () => {
    renderIn('en', [item({})])

    expect(await screen.findByText('Followed up by rep@coop.example')).toBeInTheDocument()
  })

  it('a name with no email still says who', async () => {
    renderIn('en', [item({ followedUpByName: 'Eleni Rep', followedUpByEmail: null })])

    expect(await screen.findByText('Followed up by Eleni Rep')).toBeInTheDocument()
  })

  it.each([
    ['en' as const, 'Followed up'],
    ['el' as const, 'Έγινε επικοινωνία'],
  ])('(%s) neither a name nor an email: "Followed up" with no one named', async (language, expected) => {
    renderIn(language, [item({ followedUpByName: null, followedUpByEmail: null })])

    expect(await screen.findByText(expected)).toBeInTheDocument()
  })
})
