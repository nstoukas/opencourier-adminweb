import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { useGetAllCouriersQuery } from '@/api/couriersApi'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { formatDateTimeSeconds, formatTimeSeconds } from '@/i18n/format'
import { RiderCard } from './RiderCard'

// Spec 0100 (AC-11): the Rider card in every state of a delivery, one row of the spec's table at a time.

// Row 369: the Assign and Reassign dialogs ask whether dispatch is stopped. No stop here.
jest.mock('../../../api/dispatchStopApi', () => ({ useGetDispatchStopsQuery: () => ({ data: undefined }) }))

jest.mock('../../../api/couriersApi', () => ({ useGetAllCouriersQuery: jest.fn() }))
// One object for every render, as RTK Query gives it: the Reassign dialog starts afresh when the config changes.
jest.mock('../../../api/configApi', () => {
  const answer = { data: {} }
  return { useGetDispatchSettingsQuery: () => answer }
})
jest.mock('../../../api/deliveriesApi', () => {
  const mutation = () => [jest.fn(), { isLoading: false }]
  return {
    useAssignDeliveryToCourierMutation: mutation,
    useReassignDeliveryMutation: mutation,
    useFinishForRiderMutation: mutation,
    useWithdrawOfferMutation: mutation,
    useLazyGetDeliveryQuery: () => [jest.fn(), { isFetching: false }],
  }
})

const couriersQuery = useGetAllCouriersQuery as jest.Mock

const RIDER = {
  id: 'courier-abc123',
  firstName: 'Eleni',
  lastName: 'Dimitriou',
  phoneNumber: '+30 690 000 0000',
  status: 'ONLINE',
}

const NOW = new Date('2026-10-26T12:00:00.000Z')
const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000)

const delivery = (overrides: Record<string, unknown>) =>
  ({
    id: 'delivery-1',
    status: 'ACCEPTED',
    courierId: RIDER.id,
    matchedCourierId: null,
    matchedCourierName: null,
    offeredAt: null,
    offerExpiresAt: null,
    waitingForCourierSince: null,
    currencyCode: 'EUR',
    totalCompensation: 350,
    ...overrides,
  }) as unknown as DeliveryAdminDto

const looking = (overrides: Record<string, unknown> = {}) =>
  delivery({ status: 'ASSIGNING_COURIER', courierId: null, ...overrides })

const card = () => within(screen.getByTestId('rider-card'))
const buttons = () => card().queryAllByRole('button').map((button) => button.textContent)
const valueOf = (label: string) => card().getByText(label).nextElementSibling?.textContent

beforeEach(() => {
  couriersQuery.mockReturnValue({ data: [RIDER], isLoading: false, isFetching: false })
})

it('looking, offered: who, since when, until when, with Assign and Withdraw', () => {
  const offered = looking({
    matchedCourierId: RIDER.id,
    matchedCourierName: 'Eleni Dimitriou',
    offeredAt: ago(120),
    offerExpiresAt: new Date(NOW.getTime() + 40_000),
  })
  render(<RiderCard delivery={offered} now={NOW} />)

  expect(valueOf('Offered to')).toBe('Eleni Dimitriou')
  expect(valueOf('Offered at')).toBe(`${formatTimeSeconds(ago(120), 'en')} (2 min ago)`)
  expect(valueOf('Offer ends')).toBe(formatTimeSeconds(new Date(NOW.getTime() + 40_000), 'en'))
  expect(buttons()).toEqual(['Assign courier', 'Withdraw offer'])
})

it('looking, offered and past its time: says overdue', () => {
  const late = looking({ matchedCourierId: RIDER.id, offeredAt: ago(300), offerExpiresAt: ago(100) })
  render(<RiderCard delivery={late} now={NOW} />)

  expect(valueOf('Overdue since')).toBe(formatTimeSeconds(ago(100), 'en'))
  expect(card().queryByText('Offer ends')).toBeNull()
})

it('looking, nobody free: since when and how long, with Assign only', () => {
  render(<RiderCard delivery={looking({ waitingForCourierSince: ago(26 * 3600) })} now={NOW} />)

  expect(valueOf('No rider free since')).toBe(formatDateTimeSeconds(ago(26 * 3600), 'en'))
  expect(valueOf('Waiting')).toBe('1 d 2 h')
  expect(buttons()).toEqual(['Assign courier'])
})

it('looking, nothing said yet: "Looking for a rider", with Assign only', () => {
  render(<RiderCard delivery={looking()} now={NOW} />)

  expect(card().getByText('Looking for a rider')).toBeInTheDocument()
  expect(buttons()).toEqual(['Assign courier'])
})

it('a rider holds it: the name links to their page and the phone can be dialled', () => {
  render(<RiderCard delivery={delivery({})} now={NOW} />)

  expect(card().getByRole('link', { name: 'Eleni Dimitriou' })).toHaveAttribute('href', `/couriers/${RIDER.id}`)
  expect(card().getByRole('link', { name: RIDER.phoneNumber })).toHaveAttribute('href', 'tel:+306900000000')
  // Accepted: the food is not picked up yet, so no Mark delivered.
  expect(buttons()).toEqual(['Reassign Rider'])
})

it('a rider holds it with the food: Reassign and Mark delivered', () => {
  render(<RiderCard delivery={delivery({ status: 'PICKED_UP' })} now={NOW} />)

  expect(buttons()).toEqual(['Reassign Rider', 'Mark delivered for the rider'])
})

it.each(['ACCEPTED', 'DISPATCHED', 'PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION'])(
  'shows the phone while under way (%s)',
  (status) => {
    render(<RiderCard delivery={delivery({ status })} now={NOW} />)
    expect(card().getByRole('link', { name: RIDER.phoneNumber })).toBeInTheDocument()
  }
)

it.each(['DROPPED_OFF', 'CANCELED', 'FAILED'])('ended (%s): the name and its link, no phone, no buttons', (status) => {
  render(<RiderCard delivery={delivery({ status })} now={NOW} />)

  expect(card().getByRole('link', { name: 'Eleni Dimitriou' })).toBeInTheDocument()
  expect(card().queryByText(RIDER.phoneNumber)).toBeNull()
  expect(card().queryByText('Phone')).toBeNull()
  expect(buttons()).toEqual([])
})

it.each(['CANCELED', 'CREATED'])('nobody holds or held it (%s): "No rider"', (status) => {
  render(<RiderCard delivery={delivery({ status, courierId: null })} now={NOW} />)

  expect(card().getByText('No rider')).toBeInTheDocument()
  expect(card().queryByRole('link')).toBeNull()
})

it('while the courier list loads, neither a name nor an id stands there', () => {
  couriersQuery.mockReturnValue({ data: undefined, isLoading: true })
  render(<RiderCard delivery={delivery({})} now={NOW} />)

  expect(card().queryByRole('link')).toBeNull()
  expect(card().queryByText('abc123')).toBeNull()
  expect(card().queryByText('No rider')).toBeNull()
})

it.each([
  ['the courier list failed', { data: undefined, isLoading: false, isError: true }],
  ['the list does not know the rider', { data: [{ ...RIDER, id: 'someone-else' }], isLoading: false }],
])('when %s, the end of the id links to the rider', (_what, answer) => {
  couriersQuery.mockReturnValue(answer)
  render(<RiderCard delivery={delivery({})} now={NOW} />)

  expect(card().getByRole('link', { name: 'abc123' })).toHaveAttribute('href', `/couriers/${RIDER.id}`)
  expect(card().queryByText(RIDER.phoneNumber)).toBeNull()
})

it('an erased rider keeps their link and shows no phone', () => {
  couriersQuery.mockReturnValue({ data: [{ ...RIDER, personalErasedAt: new Date() }], isLoading: false })
  render(<RiderCard delivery={delivery({})} now={NOW} />)

  expect(card().getByRole('link', { name: 'Eleni Dimitriou' })).toBeInTheDocument()
  expect(card().queryByText(RIDER.phoneNumber)).toBeNull()
})

it('an erased delivery has no rider action', () => {
  // A status that would offer Reassign and Mark delivered, so only the erasing hides them.
  render(<RiderCard delivery={delivery({ status: 'PICKED_UP', customerErasedAt: new Date() })} now={NOW} />)

  expect(buttons()).toEqual([])
})

// A refresh can take the action away while its dialog is open. The dialog, and what was typed in it, must stay.
describe('an open dialog survives the refresh that takes its action away', () => {
  const offered = looking({ matchedCourierId: RIDER.id, offeredAt: ago(20) })

  it.each([
    ['Reassign Rider', delivery({}), delivery({ status: 'DROPPED_OFF' })],
    ['Mark delivered for the rider', delivery({ status: 'PICKED_UP' }), delivery({ status: 'DROPPED_OFF' })],
    // The rider accepted meanwhile: the card also swaps from the offer to the rider.
    ['Withdraw offer', offered, delivery({})],
  ])('%s keeps what was typed', (button, before, after) => {
    const { rerender } = render(<RiderCard delivery={before} now={NOW} />)
    fireEvent.click(card().getByRole('button', { name: button }))
    const box = within(screen.getByRole('dialog')).getAllByRole('textbox')[0] as HTMLElement
    fireEvent.change(box, { target: { value: 'her phone died' } })

    rerender(<RiderCard delivery={after} now={NOW} />)

    expect(within(screen.getByRole('dialog')).getAllByRole('textbox')[0]).toHaveValue('her phone died')
  })

  it('Assign courier stays open once a rider has it', () => {
    const { rerender } = render(<RiderCard delivery={looking()} now={NOW} />)
    fireEvent.click(card().getByRole('button', { name: 'Assign courier' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    rerender(<RiderCard delivery={delivery({})} now={NOW} />)

    expect(screen.getByRole('dialog')).toHaveTextContent('Offers order very-1 to the rider you choose')
  })
})
