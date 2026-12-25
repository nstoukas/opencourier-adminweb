import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { MarkBilledDialog, REFERENCE_MAX } from './MarkBilledDialog'
import { refreshPartnerCharges } from '@/api/partnerChargeApi'
import { BackendAdminSdk, type PartnerChargeBilledLineDto } from '@/backend-admin-sdk'
import { FakeResponse } from '@/test-utils/fakeServer'

const mockCreatePartnerBill = jest.fn()

jest.mock('../../api/partnerChargeApi', () => ({
  ...jest.requireActual('../../api/partnerChargeApi'),
  useCreatePartnerBillMutation: () => [mockCreatePartnerBill, { isLoading: false }],
}))

const sampleUnbilled: PartnerChargeBilledLineDto[] = [
  {
    id: 'charge-1',
    createdAt: '2026-11-18T10:00:00Z',
    happenedAt: '2026-11-18T10:00:00Z',
    reason: 'WAITING',
    waitMinutes: 10,
    removalLabel: null,
    amount: 1000,
    currencyCode: 'EUR',
    deliveryId: 'del-111111111111',
    orderReference: 'ORD-1',
    billId: null,
    bill: null,
  },
  {
    id: 'charge-2',
    createdAt: '2026-11-18T11:00:00Z',
    happenedAt: '2026-11-18T11:00:00Z',
    reason: 'CANCELLATION',
    waitMinutes: null,
    removalLabel: null,
    amount: 1500,
    currencyCode: 'EUR',
    deliveryId: 'del-222222222222',
    orderReference: null,
    billId: null,
    bill: null,
  },
]

// The value, or a failed test that says it is missing.
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('an element or item the test needs is missing')
  return value
}

describe('MarkBilledDialog (spec 0036, AC-5, AC-6)', () => {
  let store: ReturnType<typeof makeStore>
  const mockOnOpenChange = jest.fn()
  const mockOnSaved = jest.fn()
  const mockOnCloseAutoFocus = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    store = makeStore()
  })

  function renderDialog(unbilled = sampleUnbilled, open = true) {
    return render(
      <Provider store={store}>
        <MarkBilledDialog
          open={open}
          partnerId="partner-1"
          month="2026-11"
          unbilled={unbilled}
          onOpenChange={mockOnOpenChange}
          onSaved={mockOnSaved}
          onCloseAutoFocus={mockOnCloseAutoFocus}
        />
      </Provider>
    )
  }

  it('starts with every unbilled line ticked and Confirm button enabled', () => {
    renderDialog()

    const checkboxes = screen.getAllByRole('checkbox')
    expect(checkboxes).toHaveLength(2)
    expect(checkboxes[0]).toBeChecked()
    expect(checkboxes[1]).toBeChecked()

    const confirmButton = screen.getByRole('button', { name: 'Confirm 2 lines' })
    expect(confirmButton).toBeEnabled()
  })

  it('unticking one line sends only the other ticked lines', async () => {
    mockCreatePartnerBill.mockReturnValue({
      unwrap: () => Promise.resolve({ id: 'bill-1' }),
    })

    renderDialog()

    const checkboxes = screen.getAllByRole('checkbox')
    fireEvent.click(checkboxes[0] as HTMLElement) // Untick charge-1

    expect(checkboxes[0]).not.toBeChecked()
    expect(checkboxes[1]).toBeChecked()

    const confirmButton = screen.getByRole('button', { name: 'Confirm 1 line' })
    expect(confirmButton).toBeEnabled()

    fireEvent.click(confirmButton)

    await waitFor(() => {
      expect(mockCreatePartnerBill).toHaveBeenCalledWith({
        partnerId: 'partner-1',
        month: '2026-11',
        chargeIds: ['charge-2'],
      })
    })

    expect(mockOnSaved).toHaveBeenCalledTimes(1)
    expect(mockOnOpenChange).toHaveBeenCalledWith(false)
  })

  it('disables Confirm when all lines are unticked', () => {
    renderDialog()

    const checkboxes = screen.getAllByRole('checkbox')
    fireEvent.click(checkboxes[0] as HTMLElement)
    fireEvent.click(checkboxes[1] as HTMLElement)

    const confirmButton = screen.getByRole('button', { name: 'Confirm 0 lines' })
    expect(confirmButton).toBeDisabled()
  })

  it('trims reference and includes it when non-empty, omits reference when blank', async () => {
    mockCreatePartnerBill.mockReturnValue({
      unwrap: () => Promise.resolve({ id: 'bill-1' }),
    })

    renderDialog()

    const input = screen.getByLabelText(/Invoice number/i)
    fireEvent.change(input, { target: { value: '   INV-999   ' } })

    const confirmButton = screen.getByRole('button', { name: 'Confirm 2 lines' })
    fireEvent.click(confirmButton)

    await waitFor(() => {
      expect(mockCreatePartnerBill).toHaveBeenCalledWith({
        partnerId: 'partner-1',
        month: '2026-11',
        chargeIds: ['charge-1', 'charge-2'],
        reference: 'INV-999',
      })
    })

    // Blank reference test
    jest.clearAllMocks()
    renderDialog()
    const input2 = screen.getByLabelText(/Invoice number/i)
    fireEvent.change(input2, { target: { value: '      ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 lines' }))

    await waitFor(() => {
      expect(mockCreatePartnerBill).toHaveBeenCalledWith({
        partnerId: 'partner-1',
        month: '2026-11',
        chargeIds: ['charge-1', 'charge-2'],
      })
    })
    expect(mockCreatePartnerBill.mock.calls[0][0]).not.toHaveProperty('reference')
  })

  it('disables Confirm when reference exceeds REFERENCE_MAX (60) characters after trimming', () => {
    renderDialog()

    const input = screen.getByLabelText(/Invoice number/i)
    const longRef = 'A'.repeat(REFERENCE_MAX + 1)
    fireEvent.change(input, { target: { value: longRef } })

    expect(screen.getByText(`At most ${REFERENCE_MAX} characters.`)).toBeInTheDocument()
    const confirmButton = screen.getByRole('button', { name: 'Confirm 2 lines' })
    expect(confirmButton).toBeDisabled()
  })

  it('on a 409 carrying alreadyBilled ids: stays open, dispatches refreshPartnerCharges, and names the billed lines', async () => {
    const dispatchSpy = jest.spyOn(store, 'dispatch')

    mockCreatePartnerBill.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          statusCode: 409,
          alreadyBilled: ['charge-1'],
        }),
    })

    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 lines' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })

    // Dialog stays open
    expect(mockOnOpenChange).not.toHaveBeenCalledWith(false)
    expect(mockOnSaved).not.toHaveBeenCalled()

    // Dispatches refreshPartnerCharges() to invalidate partnerCharges tag
    expect(dispatchSpy).toHaveBeenCalledWith(refreshPartnerCharges())

    // Names charge-1 by adminOrderLabel and Athens happenedAt: "ORD-1 · 111111 (18/11/2026 12:00)"
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Nothing was billed: someone else just billed ORD-1 · 111111 (18/11/2026 12:00).')
    expect(alert).toHaveTextContent('The list is up to date now; check it and confirm again.')
  })

  it('on a 409 without alreadyBilled ids: stays open, dispatches refresh, and shows generic message', async () => {
    const dispatchSpy = jest.spyOn(store, 'dispatch')

    mockCreatePartnerBill.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          statusCode: 409,
        }),
    })

    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 lines' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })

    expect(dispatchSpy).toHaveBeenCalledWith(refreshPartnerCharges())
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Nothing was billed: some of these lines were just billed by someone else. The list is up to date now.'
    )
  })

  it('on general errors (e.g. 400), shows the backend message', async () => {
    mockCreatePartnerBill.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          statusCode: 400,
          message: 'Unknown charge in request',
        }),
    })

    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 lines' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Unknown charge in request')
    })
  })

  it('clicking Cancel closes the dialog without saving', () => {
    renderDialog()

    const cancelButton = screen.getByRole('button', { name: 'Cancel' })
    fireEvent.click(cancelButton)

    expect(mockOnOpenChange).toHaveBeenCalledWith(false)
    expect(mockOnSaved).not.toHaveBeenCalled()
  })

  // Spec 0103, AC-16.
  const totalLine = (label = 'Total') => screen.getByText(label).parentElement as HTMLElement
  const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it('shows the total of the ticked lines above the invoice number, and follows the ticks', () => {
    renderDialog()

    expect(totalLine()).toHaveTextContent('€25.00')
    expect(before(totalLine(), screen.getByLabelText(/Invoice number/i))).toBe(true)

    fireEvent.click(screen.getAllByRole('checkbox')[0] as HTMLElement)
    expect(totalLine()).toHaveTextContent('€15.00')

    fireEvent.click(screen.getAllByRole('checkbox')[1] as HTMLElement)
    expect(totalLine()).toHaveTextContent('€0.00')
  })

  it('a screen reader hears the whole total line when it changes', () => {
    renderDialog()

    expect(totalLine()).toHaveAttribute('aria-live', 'polite')
    expect(totalLine()).toHaveAttribute('aria-atomic', 'true')
  })

  it('never adds two currencies together', () => {
    renderDialog([present(sampleUnbilled[0]), { ...present(sampleUnbilled[1]), currencyCode: 'USD' }])

    expect(totalLine()).toHaveTextContent('€10.00 · US$15.00')
    expect(totalLine()).not.toHaveTextContent('25.00')
  })

  it('words the total in Greek', () => {
    render(
      <Provider store={store}>
        <I18nextProvider i18n={createI18n('el')}>
          <MarkBilledDialog
            open
            partnerId="partner-1"
            month="2026-11"
            unbilled={sampleUnbilled}
            onOpenChange={mockOnOpenChange}
            onCloseAutoFocus={mockOnCloseAutoFocus}
          />
        </I18nextProvider>
      </Provider>
    )

    expect(totalLine('Σύνολο').textContent).toMatch(/25,00\s€/)
  })

  it('"someone billed one first" stands in a yellow box above the lines', async () => {
    mockCreatePartnerBill.mockReturnValue({
      unwrap: () => Promise.reject({ statusCode: 409, alreadyBilled: ['charge-1'] }),
    })
    renderDialog()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 lines' }))

    const box = await screen.findByRole('alert')
    expect(box).toHaveClass('bg-warning-soft')
    expect(box).not.toHaveClass('text-destructive')
    expect(before(box, present(screen.getAllByRole('checkbox')[0]))).toBe(true)
  })

  it('every other refusal stands in a red box above the buttons, and what was typed stays', async () => {
    mockCreatePartnerBill.mockReturnValue({
      unwrap: () => Promise.reject({ statusCode: 400, message: 'Unknown charge in request' }),
    })
    renderDialog()
    fireEvent.change(screen.getByLabelText(/Invoice number/i), { target: { value: 'INV-7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 lines' }))

    const box = await screen.findByRole('alert')
    expect(box).toHaveClass('text-destructive')
    expect(before(screen.getByLabelText(/Invoice number/i), box)).toBe(true)
    expect(before(box, screen.getByRole('button', { name: 'Cancel' }))).toBe(true)
    expect(screen.getByLabelText(/Invoice number/i)).toHaveValue('INV-7')
  })

  describe('409 CHARGES_WAIVED vs alreadyBilled parsed through BackendAdminSdk (spec 0110, AC-13)', () => {
    // Runs a real BackendAdminSdk call against the exact server error envelope JSON so the test exercises
    // the SDK's real error conversion (including `waived` and `alreadyBilled`) before MarkBilledDialog sees it.
    async function sdkErrorFromEnvelope(envelope: unknown): Promise<unknown> {
      const sdk = new BackendAdminSdk({
        basePath: 'http://localhost:3000',
        accessToken: () => 'admin-token',
        fetchApi: jest.fn().mockResolvedValueOnce(new FakeResponse(JSON.stringify(envelope), { status: 409 })),
      })
      try {
        await sdk.partnerCharges().createBill({ partnerId: 'partner-1', month: '2026-11', chargeIds: ['charge-1'] })
        throw new Error('Expected createBill to reject with 409')
      } catch (err) {
        return err
      }
    }

    it('on 409 CHARGES_WAIVED: says "waived" (not "billed"), names the line, stays open, and reloads lines', async () => {
      const realSdkError = await sdkErrorFromEnvelope({
        error: true,
        result: [{ code: 'CHARGES_WAIVED', message: 'Some of these charges are waived.', statusCode: 409, waived: ['charge-1'] }],
      })
      const dispatchSpy = jest.spyOn(store, 'dispatch')
      mockCreatePartnerBill.mockReturnValue({ unwrap: () => Promise.reject(realSdkError) })

      renderDialog()
      fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 lines' }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Nothing was billed: someone else just waived ORD-1 · 111111 (18/11/2026 12:00).')
      expect(alert).not.toHaveTextContent('just billed')
      expect(mockOnOpenChange).not.toHaveBeenCalledWith(false)
      expect(mockOnSaved).not.toHaveBeenCalled()
      expect(dispatchSpy).toHaveBeenCalledWith(refreshPartnerCharges())
    })

    it('on 409 CHARGES_WAIVED with empty/unknown ids: shows generic waived message in Greek too', async () => {
      const realSdkError = await sdkErrorFromEnvelope({
        error: true,
        result: [{ code: 'CHARGES_WAIVED', message: 'Some of these charges are waived.', statusCode: 409, waived: ['unknown-id'] }],
      })
      mockCreatePartnerBill.mockReturnValue({ unwrap: () => Promise.reject(realSdkError) })

      render(
        <Provider store={store}>
          <I18nextProvider i18n={createI18n('el')}>
            <MarkBilledDialog
              open
              partnerId="partner-1"
              month="2026-11"
              unbilled={sampleUnbilled}
              onOpenChange={mockOnOpenChange}
              onCloseAutoFocus={mockOnCloseAutoFocus}
            />
          </I18nextProvider>
        </Provider>
      )
      fireEvent.click(screen.getByRole('button', { name: /Επιβεβαίωση 2 γραμμών/ }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('κάποιες από αυτές τις γραμμές μόλις αναιρέθηκαν από άλλον')
      expect(alert).not.toHaveTextContent('μόλις τιμολογήθηκαν')
    })

    it('on 409 alreadyBilled parsed through BackendAdminSdk: still says "billed", not "waived"', async () => {
      const realSdkError = await sdkErrorFromEnvelope({
        error: true,
        result: [{ code: 'UNIQUE_CONSTRAINT', message: 'Some of these charges are already billed.', statusCode: 409, alreadyBilled: ['charge-2'] }],
      })
      const dispatchSpy = jest.spyOn(store, 'dispatch')
      mockCreatePartnerBill.mockReturnValue({ unwrap: () => Promise.reject(realSdkError) })

      renderDialog()
      fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 lines' }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Nothing was billed: someone else just billed 222222 (18/11/2026 13:00).')
      expect(alert).not.toHaveTextContent('waived')
      expect(dispatchSpy).toHaveBeenCalledWith(refreshPartnerCharges())
    })

    it('after 409 CHARGES_WAIVED empties the list, says no line is left to bill (never that every line is billed)', async () => {
      const realSdkError = await sdkErrorFromEnvelope({
        error: true,
        result: [{ code: 'CHARGES_WAIVED', message: 'Some of these charges are waived.', statusCode: 409, waived: ['charge-1'] }],
      })
      mockCreatePartnerBill.mockReturnValue({ unwrap: () => Promise.reject(realSdkError) })

      const onlyLine = [present(sampleUnbilled[0])]
      const { rerender } = render(
        <Provider store={store}>
          <I18nextProvider i18n={createI18n('en')}>
            <MarkBilledDialog
              open
              partnerId="partner-1"
              month="2026-11"
              unbilled={onlyLine}
              onOpenChange={mockOnOpenChange}
              onSaved={mockOnSaved}
              onCloseAutoFocus={mockOnCloseAutoFocus}
            />
          </I18nextProvider>
        </Provider>
      )

      fireEvent.click(screen.getByRole('button', { name: 'Confirm 1 line' }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Nothing was billed: someone else just waived ORD-1 · 111111 (18/11/2026 12:00).')

      // Simulate the reload triggered by refreshPartnerCharges() returning no unbilled lines.
      rerender(
        <Provider store={store}>
          <I18nextProvider i18n={createI18n('en')}>
            <MarkBilledDialog
              open
              partnerId="partner-1"
              month="2026-11"
              unbilled={[]}
              onOpenChange={mockOnOpenChange}
              onSaved={mockOnSaved}
              onCloseAutoFocus={mockOnCloseAutoFocus}
            />
          </I18nextProvider>
        </Provider>
      )

      const emptyMessage = screen.getByText('No line of this month is left to bill.')
      expect(before(screen.getByRole('alert'), emptyMessage)).toBe(true)
      expect(screen.queryByText(/Every line of this month is billed/i)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Confirm 0 lines' })).toBeDisabled()
    })

    it('in Greek, after 409 CHARGES_WAIVED empties the list, shows the empty-to-bill message under the alert', async () => {
      const realSdkError = await sdkErrorFromEnvelope({
        error: true,
        result: [{ code: 'CHARGES_WAIVED', message: 'Some of these charges are waived.', statusCode: 409, waived: ['charge-1'] }],
      })
      mockCreatePartnerBill.mockReturnValue({ unwrap: () => Promise.reject(realSdkError) })

      const onlyLine = [present(sampleUnbilled[0])]
      const greekI18n = createI18n('el')
      const { rerender } = render(
        <Provider store={store}>
          <I18nextProvider i18n={greekI18n}>
            <MarkBilledDialog
              open
              partnerId="partner-1"
              month="2026-11"
              unbilled={onlyLine}
              onOpenChange={mockOnOpenChange}
              onSaved={mockOnSaved}
              onCloseAutoFocus={mockOnCloseAutoFocus}
            />
          </I18nextProvider>
        </Provider>
      )

      fireEvent.click(screen.getByRole('button', { name: /Επιβεβαίωση 1 γραμμής/ }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('ORD-1 · 111111 (18/11/2026 12:00)')

      rerender(
        <Provider store={store}>
          <I18nextProvider i18n={greekI18n}>
            <MarkBilledDialog
              open
              partnerId="partner-1"
              month="2026-11"
              unbilled={[]}
              onOpenChange={mockOnOpenChange}
              onSaved={mockOnSaved}
              onCloseAutoFocus={mockOnCloseAutoFocus}
            />
          </I18nextProvider>
        </Provider>
      )

      const emptyMessage = screen.getByText('Δεν έμεινε γραμμή του μήνα προς τιμολόγηση.')
      expect(before(screen.getByRole('alert'), emptyMessage)).toBe(true)
      expect(screen.queryByText(/Όλες οι γραμμές του μήνα έχουν τιμολογηθεί/)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Επιβεβαίωση 0 γραμμών/ })).toBeDisabled()
    })

    it.each([
      [
        'waived',
        { code: 'CHARGES_WAIVED', message: 'Some of these charges are waived.', statusCode: 409, waived: ['charge-1'] },
        'Nothing was billed: someone else just waived ORD-1 · 111111 (18/11/2026 12:00).',
      ],
      [
        'alreadyBilled',
        { code: 'UNIQUE_CONSTRAINT', message: 'Some of these charges are already billed.', statusCode: 409, alreadyBilled: ['charge-1'] },
        'Nothing was billed: someone else just billed ORD-1 · 111111 (18/11/2026 12:00).',
      ],
    ] as const)(
      'after 409 %s: while isReloading is true Confirm is disabled and no "up to date" text shows; once reloaded, second Confirm sends only remaining ids',
      async (_kind, serverError, expectedStart) => {
        const realSdkError = await sdkErrorFromEnvelope({ error: true, result: [serverError] })
        mockCreatePartnerBill.mockReturnValueOnce({ unwrap: () => Promise.reject(realSdkError) })

        const enI18n = createI18n('en')
        const renderWith = (props: { unbilled: PartnerChargeBilledLineDto[]; isReloading: boolean; reloadFailed?: boolean }) => (
          <Provider store={store}>
            <I18nextProvider i18n={enI18n}>
              <MarkBilledDialog
                open
                partnerId="partner-1"
                month="2026-11"
                unbilled={props.unbilled}
                isReloading={props.isReloading}
                reloadFailed={props.reloadFailed}
                onOpenChange={mockOnOpenChange}
                onSaved={mockOnSaved}
                onCloseAutoFocus={mockOnCloseAutoFocus}
              />
            </I18nextProvider>
          </Provider>
        )

        const { rerender } = render(renderWith({ unbilled: sampleUnbilled, isReloading: false }))
        fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 lines' }))

        await waitFor(() => {
          expect(mockCreatePartnerBill).toHaveBeenCalledTimes(1)
        })

        // Reload is now in flight while unbilled still holds the old 2 lines.
        rerender(renderWith({ unbilled: sampleUnbilled, isReloading: true }))
        expect(screen.getByRole('button', { name: /Confirm 2 lines/ })).toBeDisabled()
        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.queryByText(/up to date/i)).toBeNull()

        // Reload finishes with only charge-2 left: alert names charge-1 and Confirm sends only charge-2.
        const remaining = [present(sampleUnbilled[1])]
        rerender(renderWith({ unbilled: remaining, isReloading: false }))
        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent(expectedStart)
        expect(alert).toHaveTextContent('The list is up to date now; check it and confirm again.')

        const confirmRemaining = screen.getByRole('button', { name: 'Confirm 1 line' })
        expect(confirmRemaining).toBeEnabled()

        mockCreatePartnerBill.mockReturnValueOnce({ unwrap: () => Promise.resolve({ id: 'bill-2' }) })
        fireEvent.click(confirmRemaining)
        await waitFor(() => {
          expect(mockCreatePartnerBill).toHaveBeenLastCalledWith({
            partnerId: 'partner-1',
            month: '2026-11',
            chargeIds: ['charge-2'],
          })
        })
        expect(mockOnSaved).toHaveBeenCalledTimes(1)
        expect(mockOnOpenChange).toHaveBeenCalledWith(false)
      }
    )

    it.each([
      [
        'en',
        'Confirm 2 lines',
        'Nothing was billed: some lines just changed, and the new list could not be read. Reload the page.',
        /up to date/i,
      ],
      [
        'el',
        'Επιβεβαίωση 2 γραμμών',
        'Δεν τιμολογήθηκε τίποτα: κάποιες γραμμές μόλις άλλαξαν και η νέα λίστα δεν διαβάστηκε. Ανανεώστε τη σελίδα.',
        /Η λίστα ενημερώθηκε/,
      ],
    ] as const)(
      'when reloadFailed is true after a 409 (%s): says the new list could not be read, keeps Confirm disabled, and never says up to date',
      async (language, confirmLabel, expectedText, upToDatePattern) => {
        const realSdkError = await sdkErrorFromEnvelope({
          error: true,
          result: [{ code: 'CHARGES_WAIVED', message: 'Some of these charges are waived.', statusCode: 409, waived: ['charge-1'] }],
        })
        mockCreatePartnerBill.mockReturnValueOnce({ unwrap: () => Promise.reject(realSdkError) })

        const i18n = createI18n(language)
        const renderWith = (reloadFailed: boolean) => (
          <Provider store={store}>
            <I18nextProvider i18n={i18n}>
              <MarkBilledDialog
                open
                partnerId="partner-1"
                month="2026-11"
                unbilled={sampleUnbilled}
                isReloading={false}
                reloadFailed={reloadFailed}
                onOpenChange={mockOnOpenChange}
                onSaved={mockOnSaved}
                onCloseAutoFocus={mockOnCloseAutoFocus}
              />
            </I18nextProvider>
          </Provider>
        )

        const { rerender } = render(renderWith(false))
        fireEvent.click(screen.getByRole('button', { name: confirmLabel }))
        await screen.findByRole('alert')

        rerender(renderWith(true))
        const alert = screen.getByRole('alert')
        expect(alert).toHaveClass('text-destructive')
        expect(alert).toHaveTextContent(expectedText)
        expect(screen.queryByText(upToDatePattern)).toBeNull()
        expect(screen.getByRole('button', { name: confirmLabel })).toBeDisabled()
      }
    )

    it('with no refusal, isReloading or reloadFailed alone does not disable Confirm or show an alert', () => {
      const renderWith = (props: { isReloading: boolean; reloadFailed: boolean }) => (
        <Provider store={store}>
          <MarkBilledDialog
            open
            partnerId="partner-1"
            month="2026-11"
            unbilled={sampleUnbilled}
            isReloading={props.isReloading}
            reloadFailed={props.reloadFailed}
            onOpenChange={mockOnOpenChange}
            onSaved={mockOnSaved}
            onCloseAutoFocus={mockOnCloseAutoFocus}
          />
        </Provider>
      )

      const { rerender } = render(renderWith({ isReloading: true, reloadFailed: false }))
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.getByRole('button', { name: 'Confirm 2 lines' })).toBeEnabled()

      rerender(renderWith({ isReloading: false, reloadFailed: true }))
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.getByRole('button', { name: 'Confirm 2 lines' })).toBeEnabled()
    })
  })
})
