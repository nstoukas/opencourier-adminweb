import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { WithdrawOfferDialog } from './WithdrawOfferDialog'
import { useLazyGetDeliveryQuery, useWithdrawOfferMutation } from '../../../api/deliveriesApi'
import { BackendAdminSdk } from '../../../backend-admin-sdk/src/backend-admin-sdk'
import { DeliveryAdminDtoFromJSON, type DeliveryAdminDto } from '../../../backend-admin-sdk'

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
  useLazyGetDeliveryQuery: jest.fn(),
}))

const mockUseWithdrawOfferMutation = useWithdrawOfferMutation as jest.Mock
const mockUseLazyGetDeliveryQuery = useLazyGetDeliveryQuery as jest.Mock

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
  let mockLoadDelivery: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    mockWithdrawOffer = jest.fn()
    mockLoadDelivery = jest.fn()
    mockUseWithdrawOfferMutation.mockReturnValue([mockWithdrawOffer, { isLoading: false }])
    mockUseLazyGetDeliveryQuery.mockReturnValue([mockLoadDelivery, { isFetching: false }])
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

describe('WithdrawOfferDialog component (spec 0069, AC-3, AC-4)', () => {
  let mockWithdrawOffer: jest.Mock
  let mockLoadDelivery: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    mockWithdrawOffer = jest.fn()
    mockLoadDelivery = jest.fn()
    mockUseWithdrawOfferMutation.mockReturnValue([mockWithdrawOffer, { isLoading: false }])
    mockUseLazyGetDeliveryQuery.mockReturnValue([mockLoadDelivery, { isFetching: false }])
  })

  it('explains permanent exclusion from automatic matching in English and Greek', async () => {
    const { unmount } = render(
      <WithdrawOfferDialog deliveryId={baseOfferedDelivery.id} delivery={baseOfferedDelivery} show={true} />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
    expect(
      await screen.findByText(
        'The order goes back to matching and is never offered to this rider again (you can still hand it to them).'
      )
    ).toBeInTheDocument()
    unmount()

    render(
      <I18nextProvider i18n={createI18n('el')}>
        <WithdrawOfferDialog deliveryId={baseOfferedDelivery.id} delivery={baseOfferedDelivery} show={true} />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Απόσυρση πρότασης' }))
    expect(
      await screen.findByText(
        'Η παραγγελία επιστρέφει στην αντιστοίχιση και δεν προτείνεται ποτέ ξανά σε αυτόν τον διανομέα (μπορείτε ακόμα να του τη δώσετε εσείς).'
      )
    ).toBeInTheDocument()
  })

  describe('Lazy loading and expectedCourierId guard (AC-3, review Major & Minor)', () => {
    it('loads the delivery only when opened without a delivery prop, shows loading state, and withdraws the loaded offer', async () => {
      let resolveLoad!: (d: DeliveryAdminDto) => void
      mockLoadDelivery.mockReturnValue({
        unwrap: () =>
          new Promise<DeliveryAdminDto>((resolve) => {
            resolveLoad = resolve
          }),
      })
      mockWithdrawOffer.mockReturnValue({
        unwrap: () => Promise.resolve({ ...baseOfferedDelivery, matchedCourierId: null, offeredAt: null }),
      })

      const { rerender } = render(
        <WithdrawOfferDialog deliveryId="del-board-1" expectedCourierId="c-rider-1" show={true} />
      )
      // Must not fetch before the admin clicks Withdraw offer.
      expect(mockLoadDelivery).not.toHaveBeenCalled()

      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
      expect(mockLoadDelivery).toHaveBeenCalledTimes(1)
      expect(mockLoadDelivery).toHaveBeenCalledWith({ id: 'del-board-1' })

      // While fetching, show loading text and keep Withdraw disabled.
      mockUseLazyGetDeliveryQuery.mockReturnValue([mockLoadDelivery, { isFetching: true }])
      rerender(<WithdrawOfferDialog deliveryId="del-board-1" expectedCourierId="c-rider-1" show={true} />)
      expect(screen.getByText('Loading the offer…')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled()

      // Finish loading a matching open offer.
      mockUseLazyGetDeliveryQuery.mockReturnValue([mockLoadDelivery, { isFetching: false }])
      resolveLoad({
        ...baseOfferedDelivery,
        id: 'del-board-1',
        matchedCourierId: 'c-rider-1',
        offeredAt: new Date('2026-12-10T08:00:00.000Z'),
        offeredRiderHasJob: false,
      } as unknown as DeliveryAdminDto)
      rerender(<WithdrawOfferDialog deliveryId="del-board-1" expectedCourierId="c-rider-1" show={true} />)

      const withdrawBtn = await screen.findByRole('button', { name: 'Withdraw' })
      await waitFor(() => expect(withdrawBtn).toBeEnabled())
      expect(screen.getByLabelText('Also set this rider Offline')).not.toBeChecked()

      fireEvent.click(withdrawBtn)
      await waitFor(() => {
        expect(mockWithdrawOffer).toHaveBeenCalledWith({
          deliveryId: 'del-board-1',
          courierId: 'c-rider-1',
          offeredAt: '2026-12-10T08:00:00.000Z',
        })
      })
    })

    it('does not call loadDelivery when a delivery prop is already provided', async () => {
      render(<WithdrawOfferDialog deliveryId={baseOfferedDelivery.id} delivery={baseOfferedDelivery} show={true} />)
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
      expect(await screen.findByRole('button', { name: 'Withdraw' })).toBeEnabled()
      expect(mockLoadDelivery).not.toHaveBeenCalled()
    })

    it('refuses with offerChanged and keeps Withdraw disabled when the loaded offer went to a different rider (EN and EL)', async () => {
      mockLoadDelivery.mockReturnValue({
        unwrap: () =>
          Promise.resolve({
            ...baseOfferedDelivery,
            id: 'del-board-2',
            matchedCourierId: 'c-other-rider',
            offeredAt: new Date('2026-12-10T08:05:00.000Z'),
          } as unknown as DeliveryAdminDto),
      })

      // English
      const { unmount } = render(
        <WithdrawOfferDialog deliveryId="del-board-2" expectedCourierId="c-original-rider" show={true} />
      )
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      const enAlert = await screen.findByRole('alert')
      expect(enAlert).toHaveTextContent(
        'This offer is no longer open, or it went to another rider. Look at the order again.'
      )
      expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
      expect(screen.queryByLabelText('Also set this rider Offline')).toBeNull()
      expect(mockWithdrawOffer).not.toHaveBeenCalled()
      unmount()

      // Greek
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <WithdrawOfferDialog deliveryId="del-board-2" expectedCourierId="c-original-rider" show={true} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Απόσυρση πρότασης' }))

      const elAlert = await screen.findByRole('alert')
      expect(elAlert).toHaveTextContent(
        'Η πρόταση δεν είναι πια ανοιχτή ή πήγε σε άλλον διανομέα. Δείτε ξανά την παραγγελία.'
      )
      expect(screen.getByRole('button', { name: 'Απόσυρση' })).toBeDisabled()
      expect(mockWithdrawOffer).not.toHaveBeenCalled()
    })

    it('refuses with offerChanged when the loaded delivery has no open offer (ended or already accepted)', async () => {
      // Case 1: matchedCourierId is null (offer ended)
      mockLoadDelivery.mockReturnValueOnce({
        unwrap: () =>
          Promise.resolve({
            ...baseOfferedDelivery,
            id: 'del-ended',
            matchedCourierId: null,
            offeredAt: null,
          } as unknown as DeliveryAdminDto),
      })

      const { unmount } = render(
        <WithdrawOfferDialog deliveryId="del-ended" expectedCourierId="c-rider-1" show={true} />
      )
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This offer is no longer open, or it went to another rider. Look at the order again.'
      )
      expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
      unmount()

      // Case 2: courierId is set (rider already accepted the offer)
      mockLoadDelivery.mockReturnValueOnce({
        unwrap: () =>
          Promise.resolve({
            ...baseOfferedDelivery,
            id: 'del-accepted',
            matchedCourierId: 'c-rider-1',
            courierId: 'c-rider-1',
          } as unknown as DeliveryAdminDto),
      })

      render(<WithdrawOfferDialog deliveryId="del-accepted" expectedCourierId="c-rider-1" show={true} />)
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This offer is no longer open, or it went to another rider. Look at the order again.'
      )
      expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
      expect(mockWithdrawOffer).not.toHaveBeenCalled()
    })

    it('shows the failure alert and keeps Withdraw disabled when loading the delivery fails', async () => {
      mockLoadDelivery.mockReturnValue({
        unwrap: () => Promise.reject(new Error('Network error')),
      })

      render(<WithdrawOfferDialog deliveryId="del-err" expectedCourierId="c-rider-1" show={true} />)
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Could not withdraw the offer.')
      expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
      expect(mockWithdrawOffer).not.toHaveBeenCalled()
    })
  })

  describe('Also set this rider Offline tick and server responses (AC-4)', () => {
    it('starts unchecked, omits setRiderOffline when unticked, sends true when ticked, and resets to unchecked on reopen', async () => {
      mockWithdrawOffer.mockReturnValue({
        unwrap: () =>
          Promise.resolve({
            ...baseOfferedDelivery,
            matchedCourierId: null,
            offeredAt: null,
            riderSetOffline: true,
          }),
      })

      render(<WithdrawOfferDialog deliveryId={baseOfferedDelivery.id} delivery={baseOfferedDelivery} show={true} />)

      // 1. Open -> unchecked by default; submit without ticking -> setRiderOffline omitted.
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
      const checkbox = (await screen.findByLabelText('Also set this rider Offline')) as HTMLInputElement
      expect(checkbox).toBeEnabled()
      expect(checkbox).not.toBeChecked()

      fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
      await waitFor(() => expect(mockWithdrawOffer).toHaveBeenCalledTimes(1))
      const untickedArg = mockWithdrawOffer.mock.calls[0][0]
      expect('setRiderOffline' in untickedArg).toBe(false)

      // 2. Reopen -> tick -> submit -> sends setRiderOffline: true.
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull())
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
      const secondCheckbox = (await screen.findByLabelText('Also set this rider Offline')) as HTMLInputElement
      expect(secondCheckbox).not.toBeChecked()

      fireEvent.click(secondCheckbox)
      expect(secondCheckbox).toBeChecked()

      fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
      await waitFor(() => {
        expect(mockWithdrawOffer).toHaveBeenCalledTimes(2)
        expect(mockWithdrawOffer).toHaveBeenLastCalledWith({
          deliveryId: 'del-offer-1',
          courierId: 'c-first',
          offeredAt: '2026-12-01T10:05:12.345Z',
          setRiderOffline: true,
        })
      })
      expect(mockToast).toHaveBeenLastCalledWith({ title: 'Offer withdrawn.' })

      // 3. Reopen again -> checkbox is reset to unchecked.
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull())
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
      expect(await screen.findByLabelText('Also set this rider Offline')).not.toBeChecked()
    })

    it('disables the Offline tick with the has-job note (EN and EL) and never sends setRiderOffline when offeredRiderHasJob is true', async () => {
      const hasJobDelivery = {
        ...baseOfferedDelivery,
        offeredRiderHasJob: true,
      } as unknown as DeliveryAdminDto
      mockWithdrawOffer.mockReturnValue({
        unwrap: () => Promise.resolve({ ...hasJobDelivery, matchedCourierId: null, offeredAt: null }),
      })

      // English
      const { unmount } = render(
        <WithdrawOfferDialog deliveryId={hasJobDelivery.id} delivery={hasJobDelivery} show={true} />
      )
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      const checkbox = (await screen.findByLabelText('Also set this rider Offline')) as HTMLInputElement
      expect(checkbox).toBeDisabled()
      expect(checkbox).not.toBeChecked()
      expect(checkbox).toHaveAttribute('aria-describedby', 'withdraw-has-job')
      expect(screen.getByText('The rider has a job in progress')).toHaveAttribute('id', 'withdraw-has-job')

      // Even if a change event is dispatched on the disabled input, submitting must NOT send setRiderOffline.
      fireEvent.change(checkbox, { target: { checked: true } })
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))

      await waitFor(() => expect(mockWithdrawOffer).toHaveBeenCalledTimes(1))
      expect('setRiderOffline' in mockWithdrawOffer.mock.calls[0][0]).toBe(false)
      unmount()

      // Greek + lazy load path (e.g., add-on offer opened from board)
      mockLoadDelivery.mockReturnValue({
        unwrap: () => Promise.resolve(hasJobDelivery),
      })
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <WithdrawOfferDialog deliveryId={hasJobDelivery.id} expectedCourierId="c-first" show={true} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Απόσυρση πρότασης' }))

      const elCheckbox = await screen.findByLabelText('Ορισμός διανομέα ως Εκτός σύνδεσης')
      expect(elCheckbox).toBeDisabled()
      expect(screen.getByText('Ο διανομέας έχει διανομή σε εξέλιξη')).toHaveAttribute('id', 'withdraw-has-job')
    })

    it('switches the pair note when the Offline tick is toggled (EN and EL)', async () => {
      const stackedDelivery = {
        ...baseOfferedDelivery,
        offerGroupId: 'og-pair-99',
        offeredRiderHasJob: false,
      } as unknown as DeliveryAdminDto

      // English
      const { unmount } = render(
        <WithdrawOfferDialog deliveryId={stackedDelivery.id} delivery={stackedDelivery} show={true} />
      )
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      const note = await screen.findByRole('note')
      expect(note).toHaveTextContent('The other order of this offer stays offered to the rider alone.')

      const tick = screen.getByLabelText('Also set this rider Offline')
      fireEvent.click(tick)
      expect(screen.getByRole('note')).toHaveTextContent(
        'Setting the rider Offline also ends the offer of the other order.'
      )

      // Unticking reverts the pair note.
      fireEvent.click(tick)
      expect(screen.getByRole('note')).toHaveTextContent(
        'The other order of this offer stays offered to the rider alone.'
      )
      unmount()

      // Greek
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <WithdrawOfferDialog deliveryId={stackedDelivery.id} delivery={stackedDelivery} show={true} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Απόσυρση πρότασης' }))
      expect(await screen.findByRole('note')).toHaveTextContent(
        'Η άλλη παραγγελία της πρότασης μένει στον διανομέα μόνη της.'
      )
      fireEvent.click(screen.getByLabelText('Ορισμός διανομέα ως Εκτός σύνδεσης'))
      expect(screen.getByRole('note')).toHaveTextContent(
        'Ο ορισμός εκτός σύνδεσης τερματίζει και την πρόταση της άλλης παραγγελίας.'
      )
    })

    it('shows doneNotOffline toast (EN and EL) when ticked and server answers riderSetOffline: false, but normal done when unticked', async () => {
      mockWithdrawOffer.mockReturnValue({
        unwrap: () =>
          Promise.resolve({
            ...baseOfferedDelivery,
            matchedCourierId: null,
            offeredAt: null,
            riderSetOffline: false,
          }),
      })

      // 1. Unticked with riderSetOffline: false -> normal done toast.
      const { unmount } = render(
        <WithdrawOfferDialog deliveryId={baseOfferedDelivery.id} delivery={baseOfferedDelivery} show={true} />
      )
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({ title: 'Offer withdrawn.' })
      })

      // 2. Ticked with riderSetOffline: false -> doneNotOffline toast (EN) and closes dialog.
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull())
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
      fireEvent.click(await screen.findByLabelText('Also set this rider Offline'))
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenLastCalledWith({
          title: 'Offer withdrawn, but the rider could not be set Offline.',
        })
        expect(screen.queryByRole('heading', { name: 'Withdraw this offer?' })).toBeNull()
      })
      unmount()

      // 3. Ticked with riderSetOffline: false in Greek.
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <WithdrawOfferDialog deliveryId={baseOfferedDelivery.id} delivery={baseOfferedDelivery} show={true} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Απόσυρση πρότασης' }))
      fireEvent.click(await screen.findByLabelText('Ορισμός διανομέα ως Εκτός σύνδεσης'))
      fireEvent.click(screen.getByRole('button', { name: 'Απόσυρση' }))

      await waitFor(() => {
        expect(mockToast).toHaveBeenLastCalledWith({
          title: 'Η πρόταση αποσύρθηκε, αλλά ο διανομέας δεν ορίστηκε εκτός σύνδεσης.',
        })
      })
    })

    it('shows server.error.RIDER_HAS_JOB in EN and EL on 409 refusal and keeps Withdraw enabled so admin can untick', async () => {
      const hasJobError = sdkApiError({
        code: 'RIDER_HAS_JOB',
        message: 'This rider has a job in progress, so they are not set Offline.',
        statusCode: 409,
      })
      mockWithdrawOffer.mockReturnValue({
        unwrap: () => Promise.reject(hasJobError),
      })

      // English
      const { unmount } = render(
        <WithdrawOfferDialog deliveryId={baseOfferedDelivery.id} delivery={baseOfferedDelivery} show={true} />
      )
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))
      fireEvent.click(await screen.findByLabelText('Also set this rider Offline'))
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This rider has a job in progress, so they are not set Offline.'
      )
      expect(screen.getByRole('button', { name: 'Withdraw' })).toBeEnabled()
      expect(mockToast).not.toHaveBeenCalled()
      unmount()

      // Greek
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <WithdrawOfferDialog deliveryId={baseOfferedDelivery.id} delivery={baseOfferedDelivery} show={true} />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Απόσυρση πρότασης' }))
      fireEvent.click(await screen.findByLabelText('Ορισμός διανομέα ως Εκτός σύνδεσης'))
      fireEvent.click(screen.getByRole('button', { name: 'Απόσυρση' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Ο διανομέας έχει διανομή σε εξέλιξη, οπότε δεν ορίζεται εκτός σύνδεσης.'
      )
      expect(screen.getByRole('button', { name: 'Απόσυρση' })).toBeEnabled()
    })

    it('deserializes offeredRiderHasJob and riderSetOffline in DeliveryAdminDtoFromJSON', () => {
      const minimalBase = {
        id: 'del-dto-1',
        status: 'ASSIGNING_COURIER',
        pickupAddressId: 'a1',
        dropoffAddressId: 'a2',
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
        orderItems: [],
        pickupLocation: { id: 'l1', latitude: 39.36, longitude: 22.94, addressId: 'a1', createdAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-10T10:00:00.000Z' },
        dropoffLocation: { id: 'l2', latitude: 39.37, longitude: 22.95, addressId: 'a2', createdAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-10T10:00:00.000Z' },
      }

      const withTrue = DeliveryAdminDtoFromJSON({
        ...minimalBase,
        offeredRiderHasJob: true,
        riderSetOffline: true,
      })
      expect(withTrue.offeredRiderHasJob).toBe(true)
      expect(withTrue.riderSetOffline).toBe(true)

      const withFalse = DeliveryAdminDtoFromJSON({
        ...minimalBase,
        offeredRiderHasJob: false,
        riderSetOffline: false,
      })
      expect(withFalse.offeredRiderHasJob).toBe(false)
      expect(withFalse.riderSetOffline).toBe(false)

      const withMissing = DeliveryAdminDtoFromJSON(minimalBase)
      expect(withMissing.offeredRiderHasJob).toBeNull()
      expect(withMissing.riderSetOffline).toBe(false)
    })
  })
})
