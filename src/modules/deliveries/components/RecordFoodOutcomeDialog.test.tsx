import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { formatDateTime } from '@/i18n/format'
import { RecordFoodOutcomeDialog } from './RecordFoodOutcomeDialog'
import { useRecordFoodOutcomeMutation } from '../../../api/deliveriesApi'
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
  useRecordFoodOutcomeMutation: jest.fn(),
}))

const mockUseRecordFoodOutcomeMutation = useRecordFoodOutcomeMutation as jest.Mock

// Winter cancellation: 2026-01-15T10:00:00.000Z is 12:00 in Athens (UTC+2).
const winterCancel = new Date('2026-01-15T10:00:00.000Z')
// Summer cancellation: 2026-07-15T10:00:00.000Z is 13:00 in Athens (UTC+3).
const summerCancel = new Date('2026-07-15T10:00:00.000Z')

const baseDelivery = {
  id: 'del-food-1',
  status: 'CANCELED',
  courierId: 'c1',
  currencyCode: 'EUR',
  cancelledAt: winterCancel,
  cancelledFromStatus: 'PICKED_UP',
  foodOutcome: null,
} as unknown as DeliveryAdminDto

// Build a real ApiError through BackendAdminSdk's convertApiError, as the app receives from HTTP responses.
function sdkApiError(body: Record<string, unknown>) {
  const sdk = new BackendAdminSdk({ accessToken: 'test-token' })
  return (sdk as any).convertApiError(body)
}

// Freeze only Date so RTL waitFor and Radix timers continue working normally.
function freezeDate(iso: string) {
  jest.useFakeTimers({
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
    ],
  })
  jest.setSystemTime(new Date(iso))
}

describe('RecordFoodOutcomeDialog component (spec 0081, AC-11)', () => {
  let mockRecordFoodOutcome: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    mockRecordFoodOutcome = jest.fn()
    mockUseRecordFoodOutcomeMutation.mockReturnValue([mockRecordFoodOutcome, { isLoading: false }])
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('shows "Record what happened" with nothing recorded, "Correct to returned" with Not returned, and nothing with Returned', () => {
    const { rerender } = render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
    expect(screen.getByRole('button', { name: 'Record what happened' })).toBeInTheDocument()

    rerender(
      <RecordFoodOutcomeDialog
        delivery={{ ...baseDelivery, foodOutcome: 'NOT_RETURNED' }}
        riderName="Maria P."
      />
    )
    expect(screen.getByRole('button', { name: 'Correct to returned' })).toBeInTheDocument()

    rerender(
      <RecordFoodOutcomeDialog
        delivery={{ ...baseDelivery, foodOutcome: 'RETURNED' }}
        riderName="Maria P."
      />
    )
    expect(screen.queryByRole('button', { name: 'Record what happened' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Correct to returned' })).toBeNull()
  })

  it('starts with no outcome chosen, an empty time field once Returned is selected, and validates outcome, note, and time without sending', async () => {
    freezeDate('2026-01-17T10:00:00.000Z')
    render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)

    fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))
    expect(await screen.findByRole('heading', { name: 'What happened to the food?' })).toBeInTheDocument()
    expect(screen.getByText('You record it for Maria P..')).toBeInTheDocument()
    expect(screen.getByText('No customer details.')).toBeInTheDocument()

    // Time field is not shown until Returned is chosen
    expect(screen.queryByLabelText('Returned at (Athens time)')).toBeNull()

    // 1. Submit with no outcome selected
    fireEvent.click(screen.getByRole('button', { name: 'Record' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose what happened.')
    expect(mockRecordFoodOutcome).not.toHaveBeenCalled()

    // 2. Choose Returned: time field appears and starts empty
    fireEvent.click(screen.getByLabelText('Returned to the restaurant'))
    const timeInput = screen.getByLabelText('Returned at (Athens time)') as HTMLInputElement
    expect(timeInput.value).toBe('')
    expect(screen.getByText(`Cancelled: ${formatDateTime(winterCancel, 'en')}`)).toBeInTheDocument()

    // Submit with blank (whitespace-only) note
    fireEvent.change(screen.getByLabelText('Note (required)'), { target: { value: '   \n\t  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Record' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Write what happened.')
    expect(mockRecordFoodOutcome).not.toHaveBeenCalled()

    // 3. Fill note, leave time empty
    fireEvent.change(screen.getByLabelText('Note (required)'), { target: { value: 'Rider phone died' } })
    fireEvent.click(screen.getByRole('button', { name: 'Record' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter when it was returned.')
    expect(mockRecordFoodOutcome).not.toHaveBeenCalled()
  })

  it('sends first Returned with winter Athens time (UTC+2) converted to UTC, trimmed note, and no replaces', async () => {
    freezeDate('2026-01-17T10:00:00.000Z')
    mockRecordFoodOutcome.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseDelivery, foodOutcome: 'RETURNED' }),
    })

    render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
    fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))

    fireEvent.click(await screen.findByLabelText('Returned to the restaurant'))
    // 12:30 Athens in winter (UTC+2) -> 10:30:00.000Z (30 min after 10:00Z cancellation)
    fireEvent.change(screen.getByLabelText('Returned at (Athens time)'), {
      target: { value: '2026-01-15T12:30' },
    })
    fireEvent.change(screen.getByLabelText('Note (required)'), {
      target: { value: '  Rider phoned from the shop  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Record' }))

    await waitFor(() => {
      expect(mockRecordFoodOutcome).toHaveBeenCalledTimes(1)
      const sent = mockRecordFoodOutcome.mock.calls[0][0]
      expect(sent).toEqual({
        deliveryId: 'del-food-1',
        outcome: 'RETURNED',
        note: 'Rider phoned from the shop',
        happenedAt: '2026-01-15T10:30:00.000Z',
      })
      expect('replaces' in sent).toBe(false)
      expect(mockToast).toHaveBeenCalledWith({ title: 'Recorded.' })
    })

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'What happened to the food?' })).toBeNull()
    })
  })

  it('sends first Returned with summer Athens time (UTC+3) converted to UTC', async () => {
    freezeDate('2026-07-17T10:00:00.000Z')
    mockRecordFoodOutcome.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseDelivery, cancelledAt: summerCancel, foodOutcome: 'RETURNED' }),
    })

    render(
      <RecordFoodOutcomeDialog
        delivery={{ ...baseDelivery, cancelledAt: summerCancel }}
        riderName="Maria P."
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))

    fireEvent.click(await screen.findByLabelText('Returned to the restaurant'))
    // 13:25 Athens in summer (UTC+3) -> 10:25:00.000Z (25 min after 10:00Z cancellation)
    fireEvent.change(screen.getByLabelText('Returned at (Athens time)'), {
      target: { value: '2026-07-15T13:25' },
    })
    fireEvent.change(screen.getByLabelText('Note (required)'), {
      target: { value: 'Returned to store' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Record' }))

    await waitFor(() => {
      expect(mockRecordFoodOutcome).toHaveBeenCalledTimes(1)
      const sent = mockRecordFoodOutcome.mock.calls[0][0]
      expect(sent).toEqual({
        deliveryId: 'del-food-1',
        outcome: 'RETURNED',
        note: 'Returned to store',
        happenedAt: '2026-07-15T10:25:00.000Z',
      })
      expect('replaces' in sent).toBe(false)
    })
  })

  it('sends Not returned with trimmed note and neither happenedAt nor replaces (even after typing a time first)', async () => {
    freezeDate('2026-01-17T10:00:00.000Z')
    mockRecordFoodOutcome.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseDelivery, foodOutcome: 'NOT_RETURNED' }),
    })

    render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
    fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))

    // Select Returned and type a time, then switch to Not returned
    fireEvent.click(await screen.findByLabelText('Returned to the restaurant'))
    fireEvent.change(screen.getByLabelText('Returned at (Athens time)'), {
      target: { value: '2026-01-15T12:30' },
    })
    fireEvent.click(screen.getByLabelText('Not returned'))
    expect(screen.queryByLabelText('Returned at (Athens time)')).toBeNull()

    fireEvent.change(screen.getByLabelText('Note (required)'), {
      target: { value: '  Restaurant had closed  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Record' }))

    await waitFor(() => {
      expect(mockRecordFoodOutcome).toHaveBeenCalledTimes(1)
      const sent = mockRecordFoodOutcome.mock.calls[0][0]
      expect(sent).toEqual({
        deliveryId: 'del-food-1',
        outcome: 'NOT_RETURNED',
        note: 'Restaurant had closed',
      })
      expect('happenedAt' in sent).toBe(false)
      expect('replaces' in sent).toBe(false)
    })
  })

  it('sends a correction with replaces: NOT_RETURNED, trimmed note, and no happenedAt (and hides radios and time input)', async () => {
    freezeDate('2026-01-17T10:00:00.000Z')
    mockRecordFoodOutcome.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseDelivery, foodOutcome: 'RETURNED' }),
    })

    render(
      <RecordFoodOutcomeDialog
        delivery={{ ...baseDelivery, foodOutcome: 'NOT_RETURNED' }}
        riderName="Maria P."
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Correct to returned' }))

    expect(await screen.findByRole('heading', { name: 'Correct to returned?' })).toBeInTheDocument()
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.queryByLabelText('Returned at (Athens time)')).toBeNull()

    // Empty note refuses locally without sending
    fireEvent.click(screen.getByRole('button', { name: 'Record' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Write what happened.')
    expect(mockRecordFoodOutcome).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Note (required)'), {
      target: { value: '  Shop confirmed rider brought it back  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Record' }))

    await waitFor(() => {
      expect(mockRecordFoodOutcome).toHaveBeenCalledTimes(1)
      const sent = mockRecordFoodOutcome.mock.calls[0][0]
      expect(sent).toEqual({
        deliveryId: 'del-food-1',
        outcome: 'RETURNED',
        note: 'Shop confirmed rider brought it back',
        replaces: 'NOT_RETURNED',
      })
      expect('happenedAt' in sent).toBe(false)
    })
  })

  describe('more than 3 hours warning and double-click guard', () => {
    it('asks for a second press when time is more than 3 hours after cancellation, ignores double-click (detail 2), and asks again if time changes', async () => {
      freezeDate('2026-01-17T10:00:00.000Z')
      mockRecordFoodOutcome.mockReturnValue({
        unwrap: () => Promise.resolve({ ...baseDelivery, foodOutcome: 'RETURNED' }),
      })

      render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
      fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))

      fireEvent.click(await screen.findByLabelText('Returned to the restaurant'))
      // Cancelled at 12:00 Athens -> 15:01 Athens is 3h 1m after cancellation (> 3h)
      fireEvent.change(screen.getByLabelText('Returned at (Athens time)'), {
        target: { value: '2026-01-15T15:01' },
      })
      fireEvent.change(screen.getByLabelText('Note (required)'), {
        target: { value: 'Late return' },
      })

      const confirmBtn = screen.getByRole('button', { name: 'Record' })

      // First press shows the warning and sends nothing
      fireEvent.click(confirmBtn, { detail: 1 })
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'More than 3 hours after the cancellation. Press again if it is right.'
      )
      expect(mockRecordFoodOutcome).not.toHaveBeenCalled()

      // The second half of a double click (event.detail === 2) must send nothing
      fireEvent.click(confirmBtn, { detail: 2 })
      expect(mockRecordFoodOutcome).not.toHaveBeenCalled()

      // Changing the time to another > 3h time clears the warning and asks again on the next press
      fireEvent.change(screen.getByLabelText('Returned at (Athens time)'), {
        target: { value: '2026-01-15T16:10' },
      })
      expect(screen.queryByRole('alert')).toBeNull()

      fireEvent.click(confirmBtn, { detail: 1 })
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'More than 3 hours after the cancellation. Press again if it is right.'
      )
      expect(mockRecordFoodOutcome).not.toHaveBeenCalled()

      // A deliberate second press (detail 1) with the same time sends the request
      fireEvent.click(confirmBtn, { detail: 1 })
      await waitFor(() => {
        expect(mockRecordFoodOutcome).toHaveBeenCalledTimes(1)
        expect(mockRecordFoodOutcome).toHaveBeenCalledWith({
          deliveryId: 'del-food-1',
          outcome: 'RETURNED',
          note: 'Late return',
          happenedAt: '2026-01-15T14:10:00.000Z',
        })
      })
    })

    it('sends on the first press without warning when time is exactly 3 hours after cancellation', async () => {
      freezeDate('2026-01-17T10:00:00.000Z')
      mockRecordFoodOutcome.mockReturnValue({
        unwrap: () => Promise.resolve({ ...baseDelivery, foodOutcome: 'RETURNED' }),
      })

      render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
      fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))

      fireEvent.click(await screen.findByLabelText('Returned to the restaurant'))
      // Cancelled at 12:00 Athens -> 15:00 Athens is exactly 3 hours after cancellation
      fireEvent.change(screen.getByLabelText('Returned at (Athens time)'), {
        target: { value: '2026-01-15T15:00' },
      })
      fireEvent.change(screen.getByLabelText('Note (required)'), {
        target: { value: 'Exactly 3 hours later' },
      })

      fireEvent.click(screen.getByRole('button', { name: 'Record' }), { detail: 1 })

      await waitFor(() => {
        expect(mockRecordFoodOutcome).toHaveBeenCalledTimes(1)
        expect(mockRecordFoodOutcome).toHaveBeenCalledWith({
          deliveryId: 'del-food-1',
          outcome: 'RETURNED',
          note: 'Exactly 3 hours later',
          happenedAt: '2026-01-15T13:00:00.000Z',
        })
      })
      expect(screen.queryByText(/More than 3 hours/)).toBeNull()
    })

    it('does not block a time over 24 hours locally; after the 3-hour confirm it sends and shows the server refusal', async () => {
      freezeDate('2026-01-20T10:00:00.000Z')
      mockRecordFoodOutcome.mockReturnValue({
        unwrap: () =>
          Promise.reject(
            sdkApiError({
              code: 'FOOD_TIME_OUT_OF_RANGE',
              message: 'The time must be from the cancellation to 24 hours after it, and not in the future.',
              statusCode: 400,
            })
          ),
      })

      render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
      fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))

      fireEvent.click(await screen.findByLabelText('Returned to the restaurant'))
      // 30 hours after cancellation
      fireEvent.change(screen.getByLabelText('Returned at (Athens time)'), {
        target: { value: '2026-01-16T18:00' },
      })
      fireEvent.change(screen.getByLabelText('Note (required)'), {
        target: { value: 'Next day' },
      })

      const confirmBtn = screen.getByRole('button', { name: 'Record' })
      // First press: 3-hour warning
      fireEvent.click(confirmBtn, { detail: 1 })
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'More than 3 hours after the cancellation. Press again if it is right.'
      )
      expect(mockRecordFoodOutcome).not.toHaveBeenCalled()
      // Second press: sent to server, which refuses with 400 FOOD_TIME_OUT_OF_RANGE
      fireEvent.click(confirmBtn, { detail: 1 })

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(
          'The time must be from the cancellation to 24 hours after it, and not in the future.'
        )
      })
      expect(mockRecordFoodOutcome).toHaveBeenCalledTimes(1)
      expect(confirmBtn).toBeEnabled()
    })
  })

  describe('first 24 hours rider-can-still-answer line', () => {
    it('shows the line when nothing is recorded and now is within 24 hours of the cancellation', async () => {
      // 23 hours 59 minutes after 2026-01-15T10:00:00Z
      freezeDate('2026-01-16T09:59:00.000Z')
      render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)

      fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))
      expect(await screen.findByText('The rider can still answer on their phone.')).toBeInTheDocument()
    })

    it('hides the line at or after 24 hours from the cancellation', async () => {
      // Exactly 24 hours after 2026-01-15T10:00:00Z
      freezeDate('2026-01-16T10:00:00.000Z')
      render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)

      fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))
      expect(await screen.findByRole('heading', { name: 'What happened to the food?' })).toBeInTheDocument()
      expect(screen.queryByText('The rider can still answer on their phone.')).toBeNull()
    })

    it('hides the line on a correction even within 24 hours of the cancellation', async () => {
      // Only 1 hour after cancellation, but opening a correction
      freezeDate('2026-01-15T11:00:00.000Z')
      render(
        <RecordFoodOutcomeDialog
          delivery={{ ...baseDelivery, foodOutcome: 'NOT_RETURNED' }}
          riderName="Maria P."
        />
      )

      fireEvent.click(screen.getByRole('button', { name: 'Correct to returned' }))
      expect(await screen.findByRole('heading', { name: 'Correct to returned?' })).toBeInTheDocument()
      expect(screen.queryByText('The rider can still answer on their phone.')).toBeNull()
    })
  })

  describe('server refusals (409, 400, and uncoded failures)', () => {
    it.each([
      [
        'FOOD_ALREADY_RECORDED',
        'What happened to the food is already recorded.',
        'Έχει ήδη καταγραφεί τι έγινε το φαγητό.',
      ],
      [
        'FOOD_NOT_AFTER_PICKUP',
        'This delivery was not cancelled after pickup.',
        'Η παραγγελία δεν ακυρώθηκε μετά την παραλαβή.',
      ],
      [
        'FOOD_NO_RIDER',
        'This delivery has no rider.',
        'Η παραγγελία δεν έχει διανομέα.',
      ],
      [
        'FOOD_NOTHING_TO_CORRECT',
        'Nothing is recorded yet to correct.',
        'Δεν υπάρχει ακόμη καταγραφή για διόρθωση.',
      ],
    ])('on 409 %s stays open, shows refusal in English and Greek, and disables confirm', async (code, enText, elText) => {
      freezeDate('2026-01-17T10:00:00.000Z')
      mockRecordFoodOutcome.mockReturnValue({
        unwrap: () => Promise.reject(sdkApiError({ code, message: enText, statusCode: 409 })),
      })

      // 1. English
      const { unmount } = render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
      fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))
      fireEvent.click(await screen.findByLabelText('Not returned'))
      fireEvent.change(screen.getByLabelText('Note (required)'), { target: { value: 'Shop closed' } })
      fireEvent.click(screen.getByRole('button', { name: 'Record' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(enText)
      expect(screen.getByRole('heading', { name: 'What happened to the food?' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Record' })).toBeDisabled()
      unmount()

      // 2. Greek
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Καταγράψτε τι έγινε' }))
      fireEvent.click(await screen.findByLabelText('Δεν επιστράφηκε'))
      fireEvent.change(screen.getByLabelText('Σημείωση (υποχρεωτική)'), { target: { value: 'Κλειστό κατάστημα' } })
      fireEvent.click(screen.getByRole('button', { name: 'Καταγραφή' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(elText)
      expect(screen.getByRole('heading', { name: 'Τι έγινε το φαγητό;' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Καταγραφή' })).toBeDisabled()
    })

    it('on 400 FOOD_TIME_OUT_OF_RANGE keeps the dialog open with confirm button enabled (English and Greek)', async () => {
      freezeDate('2026-01-17T10:00:00.000Z')
      const outOfRange = sdkApiError({
        code: 'FOOD_TIME_OUT_OF_RANGE',
        message: 'The time must be from the cancellation to 24 hours after it, and not in the future.',
        statusCode: 400,
      })
      mockRecordFoodOutcome.mockReturnValue({ unwrap: () => Promise.reject(outOfRange) })

      // English
      const { unmount } = render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
      fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))
      fireEvent.click(await screen.findByLabelText('Returned to the restaurant'))
      fireEvent.change(screen.getByLabelText('Returned at (Athens time)'), { target: { value: '2026-01-15T11:30' } })
      fireEvent.change(screen.getByLabelText('Note (required)'), { target: { value: 'Wrong hour' } })
      fireEvent.click(screen.getByRole('button', { name: 'Record' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The time must be from the cancellation to 24 hours after it, and not in the future.'
      )
      expect(screen.getByRole('button', { name: 'Record' })).toBeEnabled()
      unmount()

      // Greek
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Καταγράψτε τι έγινε' }))
      fireEvent.click(await screen.findByLabelText('Επιστράφηκε στο κατάστημα'))
      fireEvent.change(screen.getByLabelText('Ώρα επιστροφής (ώρα Ελλάδας)'), { target: { value: '2026-01-15T11:30' } })
      fireEvent.change(screen.getByLabelText('Σημείωση (υποχρεωτική)'), { target: { value: 'Λάθος ώρα' } })
      fireEvent.click(screen.getByRole('button', { name: 'Καταγραφή' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Η ώρα πρέπει να είναι από την ακύρωση έως 24 ώρες μετά, και όχι στο μέλλον.'
      )
      expect(screen.getByRole('button', { name: 'Καταγραφή' })).toBeEnabled()
    })

    it('shows "It could not be recorded. Try again." and never the server English when a refusal has no known code', async () => {
      freezeDate('2026-01-17T10:00:00.000Z')
      const uncodedBackendError = sdkApiError({
        message: 'Raw server English validation sentence that must never leak',
        statusCode: 400,
      })
      mockRecordFoodOutcome.mockReturnValue({ unwrap: () => Promise.reject(uncodedBackendError) })

      // English
      const { unmount } = render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
      fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))
      fireEvent.click(await screen.findByLabelText('Not returned'))
      fireEvent.change(screen.getByLabelText('Note (required)'), { target: { value: 'Note' } })
      fireEvent.click(screen.getByRole('button', { name: 'Record' }))

      const enAlert = await screen.findByRole('alert')
      expect(enAlert).toHaveTextContent('It could not be recorded. Try again.')
      expect(enAlert).not.toHaveTextContent('Raw server English validation sentence')
      expect(screen.getByRole('button', { name: 'Record' })).toBeEnabled()
      unmount()

      // Greek
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />
        </I18nextProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Καταγράψτε τι έγινε' }))
      fireEvent.click(await screen.findByLabelText('Δεν επιστράφηκε'))
      fireEvent.change(screen.getByLabelText('Σημείωση (υποχρεωτική)'), { target: { value: 'Σημείωση' } })
      fireEvent.click(screen.getByRole('button', { name: 'Καταγραφή' }))

      const elAlert = await screen.findByRole('alert')
      expect(elAlert).toHaveTextContent('Δεν καταγράφηκε. Δοκιμάστε ξανά.')
      expect(elAlert).not.toHaveTextContent('Raw server English validation sentence')
    })

    it('stays open after a 409 even if the page refetch updates foodOutcome to RETURNED, and remembers its opening mode during polls', async () => {
      freezeDate('2026-01-17T10:00:00.000Z')
      mockRecordFoodOutcome.mockReturnValue({
        unwrap: () =>
          Promise.reject(
            sdkApiError({
              code: 'FOOD_ALREADY_RECORDED',
              message: 'What happened to the food is already recorded.',
              statusCode: 409,
            })
          ),
      })

      const { rerender } = render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
      fireEvent.click(screen.getByRole('button', { name: 'Record what happened' }))
      expect(await screen.findByRole('heading', { name: 'What happened to the food?' })).toBeInTheDocument()

      // Simulate a 30s background poll changing foodOutcome to NOT_RETURNED while admin is typing:
      // dialog keeps its first-answer mode instead of switching to a correction under their hands.
      rerender(
        <RecordFoodOutcomeDialog
          delivery={{ ...baseDelivery, foodOutcome: 'NOT_RETURNED' }}
          riderName="Maria P."
        />
      )
      expect(screen.getByRole('heading', { name: 'What happened to the food?' })).toBeInTheDocument()
      expect(screen.getByLabelText('Not returned')).toBeInTheDocument()

      fireEvent.click(screen.getByLabelText('Not returned'))
      fireEvent.change(screen.getByLabelText('Note (required)'), { target: { value: 'Shop closed' } })
      fireEvent.click(screen.getByRole('button', { name: 'Record' }))

      // Refetch after 409 sets foodOutcome to RETURNED: dialog stays open with the refusal until closed.
      rerender(
        <RecordFoodOutcomeDialog
          delivery={{ ...baseDelivery, foodOutcome: 'RETURNED' }}
          riderName="Maria P."
        />
      )
      expect(await screen.findByRole('alert')).toHaveTextContent('What happened to the food is already recorded.')
      expect(screen.getByRole('button', { name: 'Record' })).toBeDisabled()

      fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'What happened to the food?' })).toBeNull()
        expect(screen.queryByRole('button', { name: 'Record what happened' })).toBeNull()
      })
    })
  })

  it('shows Greek dialog wording end to end (first recording, validation, >3h warning, correction, and loading)', async () => {
    // Within 24h so the rider-can-still-answer line is visible too
    freezeDate('2026-01-15T12:00:00.000Z')
    const { rerender } = render(
      <I18nextProvider i18n={createI18n('el')}>
        <RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Μαρία Π." />
      </I18nextProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Καταγράψτε τι έγινε' }))
    expect(await screen.findByRole('heading', { name: 'Τι έγινε το φαγητό;' })).toBeInTheDocument()
    expect(screen.getByText('Το καταγράφετε για: Μαρία Π..')).toBeInTheDocument()
    expect(screen.getByText('Ο διανομέας μπορεί ακόμη να απαντήσει από το κινητό του.')).toBeInTheDocument()
    expect(screen.getByText('Χωρίς στοιχεία πελάτη.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Όχι τώρα' })).toBeInTheDocument()

    // Validation messages in Greek
    fireEvent.click(screen.getByRole('button', { name: 'Καταγραφή' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Επιλέξτε τι έγινε.')

    fireEvent.click(screen.getByLabelText('Επιστράφηκε στο κατάστημα'))
    expect(screen.getByText(`Ακυρώθηκε: ${formatDateTime(winterCancel, 'el')}`)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Καταγραφή' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Γράψτε τι έγινε.')

    fireEvent.change(screen.getByLabelText('Σημείωση (υποχρεωτική)'), { target: { value: 'Επιστράφηκε' } })
    fireEvent.click(screen.getByRole('button', { name: 'Καταγραφή' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Συμπληρώστε πότε επιστράφηκε.')

    // > 3 hours warning in Greek
    fireEvent.change(screen.getByLabelText('Ώρα επιστροφής (ώρα Ελλάδας)'), { target: { value: '2026-01-15T16:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Καταγραφή' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Πάνω από 3 ώρες μετά την ακύρωση. Πατήστε ξανά αν είναι σωστό.'
    )

    // Loading state shows "Γίνεται καταγραφή…" and disables buttons
    mockUseRecordFoodOutcomeMutation.mockReturnValue([mockRecordFoodOutcome, { isLoading: true }])
    rerender(
      <I18nextProvider i18n={createI18n('el')}>
        <RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Μαρία Π." />
      </I18nextProvider>
    )
    expect(screen.getByRole('button', { name: 'Γίνεται καταγραφή…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Όχι τώρα' })).toBeDisabled()
  })

  it('shows the Greek correction title "Διόρθωση σε «επιστράφηκε»;" when correcting Not returned', async () => {
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <RecordFoodOutcomeDialog
          delivery={{ ...baseDelivery, foodOutcome: 'NOT_RETURNED' }}
          riderName="Μαρία Π."
        />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Διόρθωση: επιστράφηκε' }))
    expect(await screen.findByRole('heading', { name: 'Διόρθωση σε «επιστράφηκε»;' })).toBeInTheDocument()
  })

  it('returns focus to the opening button when closed via Not now', async () => {
    render(<RecordFoodOutcomeDialog delivery={baseDelivery} riderName="Maria P." />)
    const trigger = screen.getByRole('button', { name: 'Record what happened' })

    fireEvent.click(trigger)
    expect(await screen.findByRole('heading', { name: 'What happened to the food?' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'What happened to the food?' })).toBeNull()
      expect(document.activeElement).toBe(trigger)
    })
  })
})
