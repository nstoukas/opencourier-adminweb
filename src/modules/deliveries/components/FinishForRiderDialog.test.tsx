import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { FinishForRiderDialog } from './FinishForRiderDialog'
import { useFinishForRiderMutation } from '../../../api/deliveriesApi'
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
  useFinishForRiderMutation: jest.fn(),
}))

const mockUseFinishForRiderMutation = useFinishForRiderMutation as jest.Mock

const baseDelivery = {
  id: 'del-picked-1',
  status: 'PICKED_UP',
  courierId: 'c1',
  currencyCode: 'EUR',
  dropoffVerification: null,
} as unknown as DeliveryAdminDto

// Helper: build a real ApiError through BackendAdminSdk's convertApiError (never a plain mock object).
function sdkApiError(body: Record<string, unknown>) {
  const sdk = new BackendAdminSdk({ accessToken: 'test-token' })
  return (sdk as any).convertApiError(body)
}

// Helper: freeze only Date so RTL waitFor and Radix timers continue working normally.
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

describe('FinishForRiderDialog component (spec 0055, AC-7, AC-9)', () => {
  let mockFinishForRider: jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    mockFinishForRider = jest.fn()
    mockUseFinishForRiderMutation.mockReturnValue([mockFinishForRider, { isLoading: false }])
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('renders the trigger button only when show is true', () => {
    const { rerender } = render(<FinishForRiderDialog delivery={baseDelivery} show={false} />)
    expect(screen.queryByRole('button', { name: 'Mark delivered for the rider' })).toBeNull()

    rerender(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    expect(screen.getByRole('button', { name: 'Mark delivered for the rider' })).toBeInTheDocument()
  })

  it('fills the time input with Athens now on open, ticks Offline by default, and disables confirm while reason is blank', async () => {
    // 2026-07-15T11:30:45.678Z is 14:30 in Athens summer time (UTC+3)
    freezeDate('2026-07-15T11:30:45.678Z')

    render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))

    expect(await screen.findByRole('heading', { name: 'Mark delivered for the rider' })).toBeInTheDocument()

    const timeInput = screen.getByLabelText('Delivered at (Athens time)') as HTMLInputElement
    expect(timeInput.value).toBe('2026-07-15T14:30')

    const offlineCheckbox = screen.getByRole('checkbox', { name: 'Also set the rider Offline' })
    expect(offlineCheckbox).toBeChecked()

    const confirmBtn = screen.getByRole('button', { name: 'Mark delivered' })
    expect(confirmBtn).toBeDisabled()

    // Whitespace-only reason keeps the confirm button disabled
    const reasonInput = screen.getByLabelText('Reason (required)')
    fireEvent.change(reasonInput, { target: { value: '   \n\t  ' } })
    expect(confirmBtn).toBeDisabled()

    fireEvent.change(reasonInput, { target: { value: 'Phone died after drop off' } })
    expect(confirmBtn).toBeEnabled()
  })

  it('sends the trimmed reason, exact opened moment when time is untouched (not minute floor), and setRiderOffline true by default', async () => {
    // Includes seconds and milliseconds so we prove the exact opened moment is sent, not 11:30:00.000Z
    const exactOpenedIso = '2026-07-15T11:30:45.678Z'
    freezeDate(exactOpenedIso)
    mockFinishForRider.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseDelivery, status: 'DROPPED_OFF' }),
    })

    render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))

    fireEvent.change(await screen.findByLabelText('Reason (required)'), {
      target: { value: '  Rider phone battery died  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered' }))

    await waitFor(() => {
      expect(mockFinishForRider).toHaveBeenCalledTimes(1)
      expect(mockFinishForRider).toHaveBeenCalledWith({
        deliveryId: 'del-picked-1',
        reason: 'Rider phone battery died',
        deliveredAt: exactOpenedIso,
        setRiderOffline: true,
      })
      expect(mockToast).toHaveBeenCalledWith({ title: 'Marked delivered for the rider.' })
    })

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Mark delivered for the rider' })).toBeNull()
    })
  })

  it('sends setRiderOffline false when the Offline checkbox is unticked and converts an edited Athens time to UTC ISO', async () => {
    freezeDate('2026-01-15T12:45:30.000Z')
    mockFinishForRider.mockReturnValue({
      unwrap: () => Promise.resolve({ ...baseDelivery, status: 'DROPPED_OFF' }),
    })

    render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))

    fireEvent.change(await screen.findByLabelText('Reason (required)'), {
      target: { value: 'Rider switched to backup phone' },
    })
    // Edit Athens winter time (UTC+2): 14:20 Athens -> 12:20:00.000Z
    fireEvent.change(screen.getByLabelText('Delivered at (Athens time)'), {
      target: { value: '2026-01-15T14:20' },
    })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Also set the rider Offline' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered' }))

    await waitFor(() => {
      expect(mockFinishForRider).toHaveBeenCalledWith({
        deliveryId: 'del-picked-1',
        reason: 'Rider switched to backup phone',
        deliveredAt: '2026-01-15T12:20:00.000Z',
        setRiderOffline: false,
      })
    })
  })

  it('refuses submission locally when the time field is cleared and shows the time-required alert', async () => {
    render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))

    fireEvent.change(await screen.findByLabelText('Reason (required)'), {
      target: { value: 'Phone died' },
    })
    fireEvent.change(screen.getByLabelText('Delivered at (Athens time)'), {
      target: { value: '' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered' }))

    expect(mockFinishForRider).not.toHaveBeenCalled()
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter when it was delivered.')
  })

  it('shows server.error.FINISH_TIME_OUT_OF_RANGE in English and in Greek', async () => {
    const outOfRangeError = sdkApiError({
      code: 'FINISH_TIME_OUT_OF_RANGE',
      message: "The delivery time must be after the rider's last step and not in the future.",
      statusCode: 400,
    })
    mockFinishForRider.mockReturnValue({
      unwrap: () => Promise.reject(outOfRangeError),
    })

    // 1. English reader
    const { unmount } = render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))
    fireEvent.change(await screen.findByLabelText('Reason (required)'), {
      target: { value: 'Phone died' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered' }))

    const enAlert = await screen.findByRole('alert')
    expect(enAlert).toHaveTextContent(
      "The delivery time must be after the rider's last step and not in the future."
    )
    expect(enAlert).not.toHaveTextContent('The rider was set Offline.')
    unmount()

    // 2. Greek reader (I18nextProvider with createI18n('el'))
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <FinishForRiderDialog delivery={baseDelivery} show={true} />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Σήμανση παράδοσης για τον διανομέα' }))
    fireEvent.change(await screen.findByLabelText('Αιτία (υποχρεωτική)'), {
      target: { value: 'Έκλεισε το κινητό' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Σήμανση ως παραδομένη' }))

    const elAlert = await screen.findByRole('alert')
    expect(elAlert).toHaveTextContent(
      'Η ώρα παράδοσης πρέπει να είναι μετά το τελευταίο βήμα του διανομέα και όχι στο μέλλον.'
    )
  })

  it.each([
    [
      'FINISH_NOT_AFTER_PICKUP',
      409,
      'Only a picked up delivery can be marked delivered for the rider.',
      'Μόνο μια παραγγελία που έχει παραληφθεί μπορεί να σημειωθεί παραδομένη για τον διανομέα.',
    ],
    [
      'FINISH_NO_RIDER',
      409,
      'This delivery has no rider to finish it for.',
      'Η παραγγελία δεν έχει διανομέα για να την ολοκληρώσετε.',
    ],
    [
      'FINISH_ALREADY_MOVED',
      409,
      'This delivery has already moved on.',
      'Η παραγγελία έχει ήδη προχωρήσει.',
    ],
  ])('translates refusal %s into English and Greek', async (code, statusCode, enText, elText) => {
    const refusalError = sdkApiError({ code, message: enText, statusCode })
    mockFinishForRider.mockReturnValue({
      unwrap: () => Promise.reject(refusalError),
    })

    const { unmount } = render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))
    fireEvent.change(await screen.findByLabelText('Reason (required)'), { target: { value: 'Phone died' } })
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(enText)
    unmount()

    render(
      <I18nextProvider i18n={createI18n('el')}>
        <FinishForRiderDialog delivery={baseDelivery} show={true} />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Σήμανση παράδοσης για τον διανομέα' }))
    fireEvent.change(await screen.findByLabelText('Αιτία (υποχρεωτική)'), { target: { value: 'Έκλεισε το κινητό' } })
    fireEvent.click(screen.getByRole('button', { name: 'Σήμανση ως παραδομένη' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(elText)
  })

  it('shows FINISH_ALREADY_MOVED and "The rider was set Offline." when SDK error carries riderSetOffline: true', async () => {
    const raceError = sdkApiError({
      code: 'FINISH_ALREADY_MOVED',
      message: 'This delivery has already moved on.',
      statusCode: 409,
      riderSetOffline: true,
    })
    mockFinishForRider.mockReturnValue({
      unwrap: () => Promise.reject(raceError),
    })

    render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))
    fireEvent.change(await screen.findByLabelText('Reason (required)'), {
      target: { value: 'Phone died' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('This delivery has already moved on.')
    expect(alert).toHaveTextContent('The rider was set Offline.')
  })

  it('does not show the Offline note when FINISH_ALREADY_MOVED has riderSetOffline false', async () => {
    const raceError = sdkApiError({
      code: 'FINISH_ALREADY_MOVED',
      message: 'This delivery has already moved on.',
      statusCode: 409,
      riderSetOffline: false,
    })
    mockFinishForRider.mockReturnValue({
      unwrap: () => Promise.reject(raceError),
    })

    render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))
    fireEvent.change(await screen.findByLabelText('Reason (required)'), {
      target: { value: 'Phone died' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('This delivery has already moved on.')
    expect(alert).not.toHaveTextContent('The rider was set Offline.')
  })

  it('stays open and keeps showing the refusal when show turns false while the dialog is open (review Major 2)', async () => {
    const raceError = sdkApiError({
      code: 'FINISH_ALREADY_MOVED',
      message: 'This delivery has already moved on.',
      statusCode: 409,
      riderSetOffline: true,
    })
    mockFinishForRider.mockReturnValue({
      unwrap: () => Promise.reject(raceError),
    })

    const { rerender } = render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))
    fireEvent.change(await screen.findByLabelText('Reason (required)'), {
      target: { value: 'Phone died' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered' }))

    // Simulate RTK Query refetch moving delivery to DROPPED_OFF, flipping show to false
    rerender(<FinishForRiderDialog delivery={{ ...baseDelivery, status: 'DROPPED_OFF' as any }} show={false} />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('This delivery has already moved on.')
    expect(alert).toHaveTextContent('The rider was set Offline.')
    expect(screen.getByRole('heading', { name: 'Mark delivered for the rider' })).toBeInTheDocument()

    // Closing the dialog removes it cleanly since show is false
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Mark delivered for the rider' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Mark delivered for the rider' })).toBeNull()
    })
  })

  it('falls back to the generic failure message when rejection has no server code or message', async () => {
    mockFinishForRider.mockReturnValue({
      unwrap: () => Promise.reject(new Error()),
    })

    render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))
    fireEvent.change(await screen.findByLabelText('Reason (required)'), {
      target: { value: 'Phone died' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Mark delivered' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'It could not be marked delivered. Try again.'
    )
  })

  it('returns focus to the trigger button when closed by Not now', async () => {
    render(<FinishForRiderDialog delivery={baseDelivery} show={true} />)
    const trigger = screen.getByRole('button', { name: 'Mark delivered for the rider' })

    fireEvent.click(trigger)
    expect(await screen.findByRole('heading', { name: 'Mark delivered for the rider' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Mark delivered for the rider' })).toBeNull()
      expect(document.activeElement).toBe(trigger)
    })
  })

  describe('proof rules reminder', () => {
    it('lists one line per active proof rule and does not block confirmation', async () => {
      const deliveryWithRules = {
        ...baseDelivery,
        dropoffVerification: {
          signature: true,
          identification: { minAge: 18 },
          picture: true,
          pincode: { enabled: true },
          barcodes: [{ value: '1234', type: 'EAN13' }],
        },
      } as unknown as DeliveryAdminDto

      render(<FinishForRiderDialog delivery={deliveryWithRules} show={true} />)
      fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))

      const note = await screen.findByRole('note')
      expect(note).toHaveTextContent('This delivery asks for:')
      const items = within(note).getAllByRole('listitem').map((li) => li.textContent)
      expect(items).toEqual([
        'A signature',
        'An age check',
        'A photo',
        'A PIN code',
        'A barcode scan',
      ])

      // Proof rules are a reminder only (no extra checkbox; typing a reason enables confirm)
      expect(within(note).queryByRole('checkbox')).toBeNull()
      fireEvent.change(screen.getByLabelText('Reason (required)'), { target: { value: 'Confirmed by phone' } })
      expect(screen.getByRole('button', { name: 'Mark delivered' })).toBeEnabled()
    })

    it('renders no reminder when the delivery has no proof rules', async () => {
      const deliveryNoRules = {
        ...baseDelivery,
        dropoffVerification: {
          signature: false,
          identification: { minAge: 0 },
          picture: false,
          pincode: { enabled: false },
          barcodes: [],
        },
      } as unknown as DeliveryAdminDto

      render(<FinishForRiderDialog delivery={deliveryNoRules} show={true} />)
      fireEvent.click(screen.getByRole('button', { name: 'Mark delivered for the rider' }))

      expect(await screen.findByRole('heading', { name: 'Mark delivered for the rider' })).toBeInTheDocument()
      expect(screen.queryByRole('note')).toBeNull()
    })
  })
})
