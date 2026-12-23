// Spec 0078 (AC-7): the note an admin wrote when closing an SOS is erased after the co-op's period. The SOS page and the
// closed list say so, and keep the rider, the times, the outcome and who closed it.
import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { SosIncidentDetailAdminDto } from '@/backend-admin-sdk'
import SosPage from '@/pages/sos'
import { SosIncidentDetails } from './SosIncidentDetails'

jest.mock('next/dynamic', () => () => () => <div data-testid="map" />)
jest.mock('next/router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
const mockIncident = jest.fn()
const mockClosed = jest.fn()
jest.mock('../../api/sosApi', () => ({
  useGetSosIncidentQuery: () => mockIncident(),
  useGetCurrentSosQuery: () => require('../../test-utils/listQuery').listQuery({ data: [] }),
  useGetClosedSosQuery: () => require('../../test-utils/listQuery').listQuery(mockClosed()),
  useCloseSosMutation: () => [jest.fn(), { isLoading: false }],
}))

// Spec 0100: the page also reads the rider's record (for Call), only while the SOS is open.
jest.mock('../../api/couriersApi', () => ({
  useGetCourierQuery: () => ({ currentData: undefined, isFetching: false }),
}))

type Language = 'en' | 'el'
const ERASED = { en: '(text erased)', el: '(το κείμενο διαγράφηκε)' }

const erased = (overrides: Partial<SosIncidentDetailAdminDto> = {}): SosIncidentDetailAdminDto => ({
  id: 'sos-1',
  state: 'CLOSED',
  courier: { id: 'c-3', firstName: 'Dimitra', lastName: 'Kosta' },
  deliveryId: null,
  startedAt: '2024-11-03T06:00:00.000Z',
  createdAt: '2024-11-03T06:00:00.000Z',
  safeAt: null,
  falseAlarmAt: null,
  closedAt: '2024-11-03T06:15:00.000Z',
  closedBy: { id: 'u-1', username: 'petros', email: 'petros@coop.gr' },
  outcome: 'FALSE_ALARM',
  note: null,
  pointsDeletedAt: '2024-11-10T02:00:00.000Z',
  textErasedAt: '2026-12-16T02:40:00.000Z',
  points: [],
  ...overrides,
})

const show = (what: 'page' | 'list', incident: SosIncidentDetailAdminDto, language: Language = 'en') => {
  mockIncident.mockReturnValue({ data: incident, currentData: incident, isLoading: false, isError: false })
  mockClosed.mockReturnValue({
    data: { data: [incident], pagination: { page: 1, limit: 10, totalItems: 1, totalPages: 1 } },
    isLoading: false,
  })
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      {what === 'page' ? <SosIncidentDetails incidentId="sos-1" /> : <SosPage />}
    </I18nextProvider>
  )
}

describe('an SOS whose note was erased (spec 0078, AC-7)', () => {
  it.each([
    ['page', 'en'],
    ['page', 'el'],
    ['list', 'en'],
    ['list', 'el'],
  ] as const)('the %s (%s) says so once, and keeps the rider, the outcome and who closed it', (what, language) => {
    show(what, erased(), language)
    expect(screen.getAllByText(ERASED[language])).toHaveLength(1)
    const t = createI18n(language).t
    expect(document.body).toHaveTextContent('Dimitra')
    expect(document.body).toHaveTextContent(t('sos.outcome.FALSE_ALARM'))
    expect(document.body).toHaveTextContent('petros')
    // 06:00 UTC is 08:00 in Athens in winter.
    expect(document.body).toHaveTextContent(/08:00/)
  })

  it('the page offers nothing to write or close', () => {
    show('page', erased())
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each(['page', 'list'] as const)('the %s claims nothing for an SOS closed with no note', (what) => {
    show(what, erased({ textErasedAt: null }))
    expect(document.body).not.toHaveTextContent('(text erased)')
  })

  it.each(['page', 'list'] as const)('the %s shows the note as before from an older server', (what) => {
    const held = erased({ note: 'Phone pressed in a pocket' })
    delete held.textErasedAt
    show(what, held)
    expect(screen.getByText('Phone pressed in a pocket')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('(text erased)')
  })
})
