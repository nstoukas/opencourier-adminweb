import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { WithdrawOfferDialog } from './WithdrawOfferDialog'
import { useWithdrawOfferMutation } from '../../../api/deliveriesApi'
import { BackendAdminSdk } from '../../../backend-admin-sdk/src/backend-admin-sdk'
import type { DeliveryAdminDto } from '../../../backend-admin-sdk'

const mockToast = jest.fn()
jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  }
})

jest.mock('../../../api/deliveriesApi', () => ({
  useWithdrawOfferMutation: jest.fn(),
}))

const mockUseWithdrawOfferMutation = useWithdrawOfferMutation as jest.Mock

const baseOfferedDelivery = {
  id: 'del-offer-1',
  status: 'ASSIGNING_COURIER',
  courierId: null,
  matchedCourierId: 'c-first',
  offeredAt: new Date('2026-12-01T10:05:12.345Z'),
  offerGroupId: null,
  currencyCode: 'EUR',
} as unknown as DeliveryAdminDto

// Helper: build a real ApiError through BackendAdminSdk's convertApiError (never a plain mock object).
function sdkApiError(body: Record<string, unknown>) {
  const sdk = new BackendAdminSdk({ accessToken: 'test-token' })
  return (sdk as any).convertApiError(body)
}

describe('WithdrawOfferDialog component (spec 0058, AC-9)', () => {
  let mockWithdrawOffer: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    mockWithdrawOffer = jest.fn()
    mockUseWithdrawOfferMutation.mockReturnValue([mockWithdrawOffer, { isLoading: false }])
  })

  it('shows the trigger button only when show is true', () => {
    const { rerender } = render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={false} />)
    expect(screen.queryByRole('button', { name: 'Withdraw offer' })).toBeNull()

    rerender(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)
    expect(screen.getByRole('button', { name: 'Withdraw offer' })).toBeInTheDocument()
  })

  it('stays mounted while open when show turns false, and unmounts once closed', async () => {
    const { rerender } = render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    expect(await screen.findByRole('heading', { name: 'Withdraw this offer?' })).toBeInTheDocument()

    // Simulate a poll clearing the open offer while the admin still has the dialog open
    rerender(
      <WithdrawOfferDialog
        deliveryId={baseOfferedDelivery.id}
        delivery={{ ...baseOfferedDelivery, matchedCourierId: null, offeredAt: null } as unknown as DeliveryAdminDto}
        show={false}
      />
    )
    expect(screen.getByRole('heading', { name: 'Withdraw this offer?' })).toBeInTheDocument()

    // Closing the dialog unmounts both the dialog and the trigger button cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Withdraw offer' })).toBeNull()
    })
  })

  it('captures matchedCourierId and offeredAt at open and sends those even after delivery prop changes', async () => {
    mockWithdrawOffer.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseOfferedDelivery, matchedCourierId: null, offeredAt: null }),
    })

    const { rerender } = render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    expect(await screen.findByRole('heading', { name: 'Withdraw this offer?' })).toBeInTheDocument()

    // Simulate a 30 s poll bringing a newer offer to a different rider before the admin clicks Withdraw
    const polledDelivery = {
      ...baseOfferedDelivery,
      matchedCourierId: 'c-second-from-poll',
      offeredAt: new Date('2026-12-01T10:07:00.000Z'),
    } as unknown as DeliveryAdminDto
    rerender(<WithdrawOfferDialog deliveryId={(polledDelivery).id} delivery={polledDelivery} show={true} />)

    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))

    await waitFor(() => {
      expect(mockWithdrawOffer).toHaveBeenCalledTimes(1)
      expect(mockWithdrawOffer).toHaveBeenCalledWith({
        deliveryId: 'del-offer-1',
        courierId: 'c-first',
        offeredAt: '2026-12-01T10:05:12.345Z',
      })
    })
  })

  it('captures offeredAt as null when the delivery has none and keeps it null after a poll', async () => {
    mockWithdrawOffer.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseOfferedDelivery, matchedCourierId: null, offeredAt: null }),
    })

    const untimedDelivery = {
      ...baseOfferedDelivery,
      matchedCourierId: 'c-untimed',
      offeredAt: null,
    } as unknown as DeliveryAdminDto

    const { rerender } = render(<WithdrawOfferDialog deliveryId={(untimedDelivery).id} delivery={untimedDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    expect(await screen.findByRole('heading', { name: 'Withdraw this offer?' })).toBeInTheDocument()

    // Even if a poll brings an offer with a timestamp, the captured null offeredAt is sent
    rerender(
      <WithdrawOfferDialog
        deliveryId={baseOfferedDelivery.id}
        delivery={{
          ...untimedDelivery,
          matchedCourierId: 'c-newer',
          offeredAt: new Date('2026-12-01T10:09:00.000Z'),
        } as unknown as DeliveryAdminDto}
        show={true}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))

    await waitFor(() => {
      expect(mockWithdrawOffer).toHaveBeenCalledWith({
        deliveryId: 'del-offer-1',
        courierId: 'c-untimed',
        offeredAt: null,
      })
    })
  })

  it('treats reason as optional, trims it, omits it when empty or spaces only, and caps input at 300 chars', async () => {
    mockWithdrawOffer.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseOfferedDelivery, matchedCourierId: null }),
    })

    render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)

    // 1. Open and check maxLength=300; submit with whitespace-only reason -> omitted
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    const reasonInput = await screen.findByLabelText('Reason (optional)')
    expect(reasonInput).toHaveAttribute('maxLength', '300')

    fireEvent.change(reasonInput, { target: { value: '   \n\t  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))

    await waitFor(() => {
      expect(mockWithdrawOffer).toHaveBeenCalledTimes(1)
    })
    const firstArg = mockWithdrawOffer.mock.calls[0][0]
    expect(firstArg).toEqual({
      deliveryId: 'del-offer-1',
      courierId: 'c-first',
      offeredAt: '2026-12-01T10:05:12.345Z',
    })
    expect('reason' in firstArg).toBe(false)

    // Dialog closed after success; reopen and submit with padded reason -> trimmed
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    const secondReasonInput = await screen.findByLabelText('Reason (optional)')
    // Previous reason is cleared on reopen
    expect((secondReasonInput as HTMLTextAreaElement).value).toBe('')

    fireEvent.change(secondReasonInput, { target: { value: '  Rider phone died  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))

    await waitFor(() => {
      expect(mockWithdrawOffer).toHaveBeenCalledTimes(2)
      expect(mockWithdrawOffer).toHaveBeenLastCalledWith({
        deliveryId: 'del-offer-1',
        courierId: 'c-first',
        offeredAt: '2026-12-01T10:05:12.345Z',
        reason: 'Rider phone died',
      })
    })
  })

  it('shows the stack note only when offerGroupId is set at open', async () => {
    // 1. Single offer: no stack note
    const { rerender } = render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    expect(await screen.findByRole('heading', { name: 'Withdraw this offer?' })).toBeInTheDocument()
    expect(screen.queryByRole('note')).toBeNull()
    expect(
      screen.queryByText('The other order of this offer stays offered to the rider alone.')
    ).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull()
    })

    // 2. Stacked offer (offerGroupId set): shows stack note
    const stackedDelivery = {
      ...baseOfferedDelivery,
      offerGroupId: 'og-stack-42',
    } as unknown as DeliveryAdminDto
    rerender(<WithdrawOfferDialog deliveryId={(stackedDelivery).id} delivery={stackedDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent(
      'The other order of this offer stays offered to the rider alone.'
    )
  })

  it('shows server.error.OFFER_NOT_OPEN in English and Greek and disables Withdraw afterwards', async () => {
    const staleError = sdkApiError({
      code: 'OFFER_NOT_OPEN',
      message: 'This offer has already ended or changed.',
      statusCode: 409,
    })
    mockWithdrawOffer.mockReturnValue({
      unwrap: () => Promise.reject(staleError),
    })

    // 1. English reader
    const { rerender, unmount } = render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }))

    const enAlert = await screen.findByRole('alert')
    expect(enAlert).toHaveTextContent('This offer has already ended or changed.')
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
    expect(mockToast).not.toHaveBeenCalled()

    // Closing and reopening with a newer offer clears the failure and re-enables Withdraw
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull()
    })
    rerender(
      <WithdrawOfferDialog
        deliveryId={baseOfferedDelivery.id}
        delivery={{ ...baseOfferedDelivery, matchedCourierId: 'c-new' } as unknown as DeliveryAdminDto}
        show={true}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    expect(await screen.findByRole('button', { name: 'Withdraw' })).toBeEnabled()
    expect(screen.queryByRole('alert')).toBeNull()
    unmount()

    // 2. Greek reader
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Απόσυρση πρότασης' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Απόσυρση' }))

    const elAlert = await screen.findByRole('alert')
    expect(elAlert).toHaveTextContent('Αυτή η πρόταση έχει ήδη λήξει ή αλλάξει.')
    expect(screen.getByRole('button', { name: 'Απόσυρση' })).toBeDisabled()
  })

  it('falls back to the generic failure message when rejection has no server code or message and keeps Withdraw enabled', async () => {
    mockWithdrawOffer.mockReturnValue({
      unwrap: () => Promise.reject(new Error()),
    })

    render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not withdraw the offer.')
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeEnabled()
  })

  it('shows the success toast and closes the dialog when withdraw succeeds', async () => {
    mockWithdrawOffer.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseOfferedDelivery, matchedCourierId: null, offeredAt: null }),
    })

    render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }))

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith({ title: 'Offer withdrawn.' })
      expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull()
    })
  })

  it('returns focus to the Withdraw offer button when closed with Not now', async () => {
    render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)
    const trigger = screen.getByRole('button', { name: 'Withdraw offer' })

    fireEvent.click(trigger)
    expect(await screen.findByRole('heading', { name: 'Withdraw this offer?' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull()
      expect(document.activeElement).toBe(trigger)
    })
  })

  it('disables buttons and ignores close while the request is loading', async () => {
    const { rerender } = render(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    expect(await screen.findByRole('heading', { name: 'Withdraw this offer?' })).toBeInTheDocument()

    mockUseWithdrawOfferMutation.mockReturnValue([mockWithdrawOffer, { isLoading: true }])
    rerender(<WithdrawOfferDialog deliveryId={(baseOfferedDelivery).id} delivery={baseOfferedDelivery} show={true} />)

    expect(screen.getByRole('button', { name: 'Withdrawing…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Not now' })).toBeDisabled()
  })
})
