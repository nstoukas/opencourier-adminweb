import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { formatDateTime } from '@/i18n/format'
import { CancellationCard } from './CancellationCard'
import { useRecordFoodOutcomeMutation } from '../../../api/deliveriesApi'
import { useCorrectCancellationMutation, useGetCancellationCorrectionQuery } from '../../../api/partnerChargeApi'
import type { DeliveryAdminDto, DeliveryEventAdminDto, DeliveryPaymentAdmin } from '../../../backend-admin-sdk'

// Spec 0081: CancellationCard mounts RecordFoodOutcomeDialog for post-pickup cancellations, which uses this mutation.
jest.mock('../../../api/deliveriesApi', () => ({
  useRecordFoodOutcomeMutation: jest.fn(),
}))
// Spec 0110: CancellationCard mounts CorrectCancellationDialog for admins, which reads correction choices here.
jest.mock('../../../api/partnerChargeApi', () => ({
  useGetCancellationCorrectionQuery: jest.fn(),
  useCorrectCancellationMutation: jest.fn(),
}))

const mockUseRecordFoodOutcomeMutation = useRecordFoodOutcomeMutation as jest.Mock
const mockUseGetCancellationCorrectionQuery = useGetCancellationCorrectionQuery as jest.Mock
const mockUseCorrectCancellationMutation = useCorrectCancellationMutation as jest.Mock

const baseDelivery= {
  id: 'del-1',
  status: 'CANCELED',
  currencyCode: 'EUR',
} as DeliveryAdminDto

describe('CancellationCard component (spec 0015, AC-13)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseRecordFoodOutcomeMutation.mockReturnValue([jest.fn(), { isLoading: false }])
    mockUseGetCancellationCorrectionQuery.mockReturnValue({
      currentData: { cancelledBy: 'COOP', blocked: null, choices: [], bill: null },
      isLoading: false,
    })
    mockUseCorrectCancellationMutation.mockReturnValue([jest.fn(), { isLoading: false }])
  })
  it('renders nothing when order is not cancelled and cancelledAt is null or undefined', () => {
    const active = { ...baseDelivery, status: 'DISPATCHED' } as DeliveryAdminDto
    const { container: containerNull } = render(
      <CancellationCard delivery={{ ...active, cancelledAt: null }} />
    )
    expect(containerNull.firstChild).toBeNull()

    const { container: containerUndef } = render(
      <CancellationCard delivery={{ ...active, cancelledAt: undefined }} />
    )
    expect(containerUndef.firstChild).toBeNull()
  })

  it('shows who cancelled only when status is CANCELED with no cancelledAt (spec 0110, AC-1)', () => {
    const { rerender } = render(
      <CancellationCard delivery={{ ...baseDelivery, cancelledAt: null, cancelledBy: null }} />
    )
    expect(screen.getByRole('heading', { name: 'Cancellation' })).toBeInTheDocument()
    expect(screen.getByText('Who asked').nextElementSibling?.textContent).toBe('—')
    expect(screen.queryByText('Cancelled')).toBeNull()
    expect(screen.queryByText('Cancelled from')).toBeNull()
    expect(screen.queryByText('Restaurant charge')).toBeNull()
    expect(screen.queryByText('Food')).toBeNull()

    rerender(
      <CancellationCard delivery={{ ...baseDelivery, cancelledAt: undefined, cancelledBy: 'COOP' }} />
    )
    expect(screen.getByText('Who asked').nextElementSibling?.textContent).toBe('The co-op')
    expect(screen.queryByText('Cancelled')).toBeNull()
  })

  it('renders the Cancellation card heading and details when cancelledAt is present', () => {
    const delivery= {
      ...baseDelivery,
      cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
      cancelledBy: 'COOP',
      cancelledFromStatus: 'ASSIGNING_COURIER',
    } as DeliveryAdminDto

    render(<CancellationCard delivery={delivery} />)
    expect(screen.getByRole('heading', { name: 'Cancellation' })).toBeInTheDocument()
    expect(screen.getByText('Who asked')).toBeInTheDocument()
    expect(screen.getByText('The co-op')).toBeInTheDocument()
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
    expect(screen.getByText('Cancelled from')).toBeInTheDocument()
    expect(screen.getByText('Assigning Courier')).toBeInTheDocument()
  })

  it('renders who asked in words for COOP, RESTAURANT, CUSTOMER, and em dash when missing', () => {
    const { rerender } = render(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledFromStatus: 'ASSIGNING_COURIER',
          cancelledBy: 'RESTAURANT',
        }}
      />
    )
    expect(screen.getByText('Who asked').nextElementSibling?.textContent).toBe('The restaurant')

    rerender(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledFromStatus: 'ASSIGNING_COURIER',
          cancelledBy: 'CUSTOMER',
        }}
      />
    )
    expect(screen.getByText('Who asked').nextElementSibling?.textContent).toBe('The customer')

    rerender(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledFromStatus: 'ASSIGNING_COURIER',
          cancelledBy: null,
        }}
      />
    )
    expect(screen.getByText('Who asked').nextElementSibling?.textContent).toBe('—')
  })

  it('renders restaurant charge formatted as money when present, and "None" when null', () => {
    const { rerender } = render(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          partnerCharge: {
            amount: 500, // €5.00
            currencyCode: 'EUR',
            createdAt: '2026-11-01T10:00:00.000Z',
          },
        }}
      />
    )
    expect(screen.getByText('€5.00')).toBeInTheDocument()

    rerender(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          partnerCharge: null,
        }}
      />
    )
    expect(screen.getByText('None')).toBeInTheDocument()
  })

  it('displays rider’s pay line differing for accepted vs not accepted', () => {
    // When cancelled from ongoing/accepted status (e.g. DISPATCHED)
    const { rerender } = render(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledFromStatus: 'DISPATCHED',
        }}
      />
    )
    expect(
      screen.getByText(
        'Paid under the co-op’s cancelled job pay: see “Courier paid for cancellation” in the events'
      )
    ).toBeInTheDocument()

    // When cancelled before any rider accepted (e.g. ASSIGNING_COURIER)
    rerender(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledFromStatus: 'ASSIGNING_COURIER',
        }}
      />
    )
    expect(screen.getByText('None: no rider had accepted it')).toBeInTheDocument()
  })

  it('displays food line correctly across all outcomes: before pickup, returned, not returned, not recorded', () => {
    // 1. Before pickup
    const { rerender } = render(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledFromStatus: 'ACCEPTED',
          foodOutcome: null,
        }}
      />
    )
    expect(screen.getByText('No food to return (cancelled before pickup)')).toBeInTheDocument()

    // 2. After pickup, food returned
    rerender(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledFromStatus: 'PICKED_UP',
          foodOutcome: 'RETURNED',
        }}
      />
    )
    expect(screen.getByText('Returned to the restaurant')).toBeInTheDocument()

    // 3. After pickup, food not returned
    rerender(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledFromStatus: 'ON_THE_WAY',
          foodOutcome: 'NOT_RETURNED',
        }}
      />
    )
    expect(screen.getByText('Not returned (see the note in the events)')).toBeInTheDocument()

    // 4. After pickup, not recorded yet
    rerender(
      <CancellationCard
        delivery={{
          ...baseDelivery,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledFromStatus: 'COURIER_ARRIVED_AT_DROPOFF_LOCATION',
          foodOutcome: null,
        }}
      />
    )
    expect(screen.getByText('Not recorded yet')).toBeInTheDocument()
  })

  describe('food outcome recording button and details (spec 0081, AC-11, AC-12)', () => {
    const recordedAt = new Date('2026-12-22T12:15:00.000Z')
    const afterPickupDelivery: DeliveryAdminDto = {
      ...baseDelivery,
      courierId: 'c-1',
      cancelledAt: new Date('2026-12-22T10:00:00.000Z'),
      cancelledFromStatus: 'PICKED_UP',
    } as DeliveryAdminDto

    const foodEvent = (type: 'FOOD_RETURNED' | 'FOOD_NOT_RETURNED', actor: string): DeliveryEventAdminDto => ({
      id: `ev-${type}-${actor}`,
      type,
      actor,
      eventSource: 'OPENCOURIER',
      oldStatus: 'CANCELED',
      newStatus: 'CANCELED',
      transitionSuccessful: true,
      message: null,
      createdAt: recordedAt,
    })

    it('shows "Record what happened" with nothing recorded, "Correct to returned" with Not returned, none with Returned, and none before pickup', () => {
      const { rerender } = render(<CancellationCard delivery={{ ...afterPickupDelivery, foodOutcome: null }} />)
      expect(screen.getByRole('button', { name: 'Record what happened' })).toBeInTheDocument()

      rerender(<CancellationCard delivery={{ ...afterPickupDelivery, foodOutcome: 'NOT_RETURNED' }} />)
      expect(screen.getByRole('button', { name: 'Correct to returned' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Record what happened' })).toBeNull()

      rerender(<CancellationCard delivery={{ ...afterPickupDelivery, foodOutcome: 'RETURNED' }} />)
      expect(screen.queryByRole('button', { name: 'Record what happened' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Correct to returned' })).toBeNull()

      rerender(
        <CancellationCard
          delivery={{
            ...afterPickupDelivery,
            cancelledFromStatus: 'ACCEPTED',
            foodOutcome: null,
          }}
        />
      )
      expect(screen.queryByRole('button', { name: 'Record what happened' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Correct to returned' })).toBeNull()
    })

    it('still shows the button on an erased customer delivery and when a cancelled delivery later became FAILED', () => {
      const { rerender } = render(
        <CancellationCard
          delivery={{
            ...afterPickupDelivery,
            customerErasedAt: new Date('2026-12-20T00:00:00.000Z'),
            foodOutcome: null,
          }}
        />
      )
      expect(screen.getByRole('button', { name: 'Record what happened' })).toBeInTheDocument()

      rerender(
        <CancellationCard
          delivery={{
            ...afterPickupDelivery,
            status: 'FAILED',
            foodOutcome: 'NOT_RETURNED',
          }}
        />
      )
      expect(screen.getByRole('button', { name: 'Correct to returned' })).toBeInTheDocument()
    })

    it('shows who recorded it (rider, dispatch, or only the time when events are missing, empty, or about another answer)', () => {
      const timeEn = formatDateTime(recordedAt, 'en')
      const { rerender } = render(
        <CancellationCard
          delivery={{ ...afterPickupDelivery, foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt }}
          events={[foodEvent('FOOD_RETURNED', 'COURIER')]}
        />
      )
      expect(screen.getByText(`Recorded by the rider, ${timeEn}`)).toBeInTheDocument()

      rerender(
        <CancellationCard
          delivery={{ ...afterPickupDelivery, foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt }}
          events={[foodEvent('FOOD_RETURNED', 'ADMIN')]}
        />
      )
      expect(screen.getByText(`Recorded by dispatch, ${timeEn}`)).toBeInTheDocument()

      // Events failed to load (undefined) -> only time
      rerender(
        <CancellationCard
          delivery={{ ...afterPickupDelivery, foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt }}
          events={undefined}
        />
      )
      expect(screen.getByText(`Recorded ${timeEn}`)).toBeInTheDocument()

      // Events hold no food event -> only time
      rerender(
        <CancellationCard
          delivery={{ ...afterPickupDelivery, foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt }}
          events={[]}
        />
      )
      expect(screen.getByText(`Recorded ${timeEn}`)).toBeInTheDocument()

      // Events hold only another answer (NOT_RETURNED while card shows RETURNED) -> only time
      rerender(
        <CancellationCard
          delivery={{ ...afterPickupDelivery, foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt }}
          events={[foodEvent('FOOD_NOT_RETURNED', 'COURIER')]}
        />
      )
      expect(screen.getByText(`Recorded ${timeEn}`)).toBeInTheDocument()
    })

    it('shows "No pay recorded for the trip back" only for Returned with a payments list that has no RETURN_TRIP', () => {
      const returnTripPayment: DeliveryPaymentAdmin = {
        reason: 'RETURN_TRIP',
        amount: 200,
        currencyCode: 'EUR',
        courierId: 'c-1',
        courierName: 'Nikos K.',
        settledAt: null,
        createdAt: '2026-12-22T12:15:00.000Z',
      }

      // Returned + payments without RETURN_TRIP -> shown
      const { rerender } = render(
        <CancellationCard
          delivery={{ ...afterPickupDelivery, foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt, payments: [], charges: [] }}
          events={[foodEvent('FOOD_RETURNED', 'ADMIN')]}
        />
      )
      expect(screen.getByText('No pay recorded for the trip back')).toBeInTheDocument()

      // Returned + payments WITH RETURN_TRIP -> not shown
      rerender(
        <CancellationCard
          delivery={{
            ...afterPickupDelivery,
            foodOutcome: 'RETURNED',
            foodOutcomeAt: recordedAt,
            payments: [returnTripPayment],
            charges: [],
          }}
          events={[foodEvent('FOOD_RETURNED', 'ADMIN')]}
        />
      )
      expect(screen.queryByText('No pay recorded for the trip back')).toBeNull()

      // Returned + payments not sent (undefined) -> not shown
      rerender(
        <CancellationCard
          delivery={{ ...afterPickupDelivery, foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt, payments: undefined }}
          events={[foodEvent('FOOD_RETURNED', 'ADMIN')]}
        />
      )
      expect(screen.queryByText('No pay recorded for the trip back')).toBeNull()

      // Not returned + payments empty -> not shown
      rerender(
        <CancellationCard
          delivery={{ ...afterPickupDelivery, foodOutcome: 'NOT_RETURNED', foodOutcomeAt: recordedAt, payments: [], charges: [] }}
          events={[foodEvent('FOOD_NOT_RETURNED', 'ADMIN')]}
        />
      )
      expect(screen.queryByText('No pay recorded for the trip back')).toBeNull()
    })

    it('shows the Greek card wording for buttons, who recorded it, and missing return trip pay', () => {
      const timeEl = formatDateTime(recordedAt, 'el')
      const { rerender } = render(
        <I18nextProvider i18n={createI18n('el')}>
          <CancellationCard
            delivery={{ ...afterPickupDelivery, foodOutcome: null }}
          />
        </I18nextProvider>
      )
      expect(screen.getByText('Δεν έχει καταγραφεί ακόμη')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Καταγράψτε τι έγινε' })).toBeInTheDocument()

      rerender(
        <I18nextProvider i18n={createI18n('el')}>
          <CancellationCard
            delivery={{ ...afterPickupDelivery, foodOutcome: 'NOT_RETURNED', foodOutcomeAt: recordedAt }}
            events={[foodEvent('FOOD_NOT_RETURNED', 'COURIER')]}
          />
        </I18nextProvider>
      )
      expect(screen.getByText('Δεν επιστράφηκε (δείτε τη σημείωση στο ιστορικό)')).toBeInTheDocument()
      expect(screen.getByText(`Κατέγραψε ο διανομέας, ${timeEl}`)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Διόρθωση: επιστράφηκε' })).toBeInTheDocument()

      rerender(
        <I18nextProvider i18n={createI18n('el')}>
          <CancellationCard
            delivery={{
              ...afterPickupDelivery,
              foodOutcome: 'RETURNED',
              foodOutcomeAt: recordedAt,
              payments: [],
              charges: [],
            }}
            events={[foodEvent('FOOD_RETURNED', 'ADMIN')]}
          />
        </I18nextProvider>
      )
      expect(screen.getByText(`Κατέγραψε ο συντονισμός, ${timeEl}`)).toBeInTheDocument()
      expect(screen.getByText('Δεν έχει καταγραφεί αμοιβή επιστροφής')).toBeInTheDocument()
    })

    it('puts the food button and the correction button in one CardActions row without extra top margin (spec 0110)', () => {
      render(<CancellationCard delivery={{ ...afterPickupDelivery, foodOutcome: null }} isAdmin />)

      const foodBtn = screen.getByRole('button', { name: 'Record what happened' })
      const correctBtn = screen.getByRole('button', { name: 'Correct who cancelled' })
      const row = foodBtn.parentElement

      expect(row).toBe(correctBtn.parentElement)
      expect(row).toHaveClass('flex', 'flex-wrap', 'gap-2')
      expect(row?.querySelector('dl')).toBeNull()
      expect(foodBtn).not.toHaveClass('mt-4')
    })

    it('shows the correction button for an admin on an erased customer delivery and on a FAILED delivery with cancelledAt set (spec 0110, AC-1)', () => {
      const { rerender } = render(
        <CancellationCard
          delivery={{
            ...afterPickupDelivery,
            customerErasedAt: new Date('2026-12-20T00:00:00.000Z'),
          }}
          isAdmin
        />
      )
      expect(screen.getByRole('button', { name: 'Correct who cancelled' })).toBeInTheDocument()

      rerender(
        <CancellationCard
          delivery={{
            ...afterPickupDelivery,
            status: 'FAILED',
          }}
          isAdmin
        />
      )
      expect(screen.getByRole('button', { name: 'Correct who cancelled' })).toBeInTheDocument()

      // Dispatcher (isAdmin false) still sees no correction button on either.
      rerender(
        <CancellationCard
          delivery={{
            ...afterPickupDelivery,
            status: 'FAILED',
            customerErasedAt: new Date('2026-12-20T00:00:00.000Z'),
          }}
          isAdmin={false}
        />
      )
      expect(screen.queryByRole('button', { name: 'Correct who cancelled' })).toBeNull()
    })
  })
})
