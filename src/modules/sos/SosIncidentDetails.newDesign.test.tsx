// Spec 0100 (AC-9, AC-20): one SOS in the new design.
import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { SosIncidentDetailAdminDto } from '@/backend-admin-sdk'
import { formatTime } from '@/i18n/format'
import { SosIncidentDetails } from './SosIncidentDetails'

jest.mock('next/dynamic', () => () => () => <div data-testid="map" />)
// The contact box has its own tests; here only its place on the page matters.
jest.mock('./SosEmergencyContact', () => ({ SosEmergencyContact: () => <div data-testid="contact" /> }))
const mockIncident = jest.fn()
jest.mock('../../api/sosApi', () => ({
  useGetSosIncidentQuery: () => mockIncident(),
  useCloseSosMutation: () => [jest.fn(), { isLoading: false }],
}))
const mockRider = jest.fn()
jest.mock('../../api/couriersApi', () => ({
  useGetCourierQuery: (arg: unknown, options: { skip: boolean; pollingInterval?: number }) => mockRider(arg, options),
}))

const incident = (over: Partial<SosIncidentDetailAdminDto> = {}): SosIncidentDetailAdminDto => ({
  id: 'sos-1',
  state: 'ACTIVE',
  courier: { id: 'c-1', firstName: 'Nikos', lastName: 'Kazantzakis' },
  deliveryId: 'del-9',
  startedAt: '2026-11-03T10:00:00.000Z',
  createdAt: '2026-11-03T10:00:00.000Z',
  safeAt: null,
  falseAlarmAt: null,
  closedAt: null,
  closedBy: null,
  outcome: null,
  note: null,
  pointsDeletedAt: null,
  points: [{ latitude: 39.36, longitude: 22.94, accuracyMetres: 5, recordedAt: '2026-11-03T10:00:00.000Z' }],
  ...over,
})

function show(record: SosIncidentDetailAdminDto, answer: Record<string, unknown> = {}) {
  mockIncident.mockReturnValue({ currentData: record, isFetching: false, refetch: jest.fn(), ...answer })
  return render(<SosIncidentDetails incidentId="sos-1" />)
}

beforeEach(() => {
  jest.clearAllMocks()
  // As RTK Query does: a skipped question has no answer.
  mockRider.mockImplementation((_arg: unknown, options: { skip: boolean }) => ({
    currentData: options.skip ? undefined : { phoneNumber: '+30 690 000 0001' },
  }))
})

describe('the head (AC-20)', () => {
  it('has the state badge, when it started, Call the rider and Close SOS', () => {
    show(incident())

    const head = screen.getByRole('heading', { level: 1 }).closest('header') as HTMLElement
    expect(within(head).getByRole('heading', { level: 1 })).toHaveTextContent('Nikos Kazantzakis')
    expect(within(head).getByText(/^Active$/i)).toBeInTheDocument()
    expect(head).toHaveTextContent(/Started: .*03\/11/)
    expect(within(head).getByRole('link', { name: 'Call Nikos' })).toHaveAttribute('href', 'tel:+306900000001')
    expect(within(head).getByRole('button', { name: 'Close SOS' })).toBeInTheDocument()
  })

  // One failed answer must not leave the page without Call, so the record is asked for again while the SOS is open.
  it.each(['ACTIVE', 'AWAITING_CLOSE'] as const)('asks for the rider\'s record every 10 s while the SOS is %s', (state) => {
    show(incident({ state }))

    expect(mockRider).toHaveBeenLastCalledWith({ id: 'c-1' }, { skip: false, refetchOnFocus: true, pollingInterval: 10_000 })
  })

  it('still offers Call while it waits to be closed', () => {
    show(incident({ state: 'AWAITING_CLOSE' }))

    expect(screen.getByRole('link', { name: 'Call Nikos' })).toBeInTheDocument()
  })

  it('has no Call when the rider\'s record gave no phone', () => {
    mockRider.mockReturnValue({ currentData: { phoneNumber: null } })

    show(incident())

    expect(screen.queryByRole('link', { name: /^Call/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Close SOS' })).toBeInTheDocument()
  })

  it('a closed SOS has no Call and no Close, and does not ask for the rider\'s record', () => {
    // Even an answer already held from before must not put the button back.
    mockRider.mockReturnValue({ currentData: { phoneNumber: '+30 690 000 0001' } })

    show(incident({ state: 'CLOSED', closedAt: '2026-11-03T10:10:00.000Z' }))

    expect(screen.queryByRole('link', { name: /^Call/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Close SOS' })).toBeNull()
    expect(mockRider).toHaveBeenLastCalledWith(expect.anything(), { skip: true, refetchOnFocus: true, pollingInterval: 0 })
  })
})

describe('the page order (AC-20)', () => {
  it('the emergency contact comes before the map, the trail before the record', () => {
    show(incident())

    const before = (a: Element, b: Element) =>
      expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    before(screen.getByTestId('contact'), screen.getByTestId('map'))
    const [trail, record] = screen.getAllByRole('heading', { level: 2 }) as [HTMLElement, HTMLElement]
    expect(trail.closest('.rounded-xl')).toContainElement(screen.getByTestId('map'))
    before(trail, record)
  })

  it('keeps the rider and the job as links on the record', () => {
    show(incident())

    expect(screen.getByRole('link', { name: 'Nikos Kazantzakis' })).toHaveAttribute('href', '/couriers/c-1')
    const record = screen.getByRole('link', { name: 'Nikos Kazantzakis' }).closest('.rounded-xl') as HTMLElement
    expect(within(record).getByRole('link', { name: /delivery/i })).toHaveAttribute('href', '/deliveries/del-9')
  })
})

describe('load states (AC-9)', () => {
  it('a failed refresh is red, keeps the SOS and says as of when', () => {
    const at = Date.now()
    const refetch = jest.fn()
    show(incident(), { error: { statusCode: 500 }, fulfilledTimeStamp: at, refetch })

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(`This SOS could not be loaded. Shown as of ${formatTime(new Date(at), 'en')}.`)
    expect(alert).toHaveClass('border-destructive')
    expect(screen.getByTestId('map')).toBeInTheDocument()
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('"There is no such SOS" only for a 404', () => {
    mockIncident.mockReturnValue({ error: { statusCode: 404 }, isFetching: false, refetch: jest.fn() })
    render(<SosIncidentDetails incidentId="nope" />)

    expect(screen.getByRole('alert')).toHaveTextContent('There is no such SOS.')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })
})
