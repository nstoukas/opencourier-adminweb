// Spec 0110 (AC-6, AC-7): ChargeChangeDialog and chargeChangeOf for waiving a restaurant charge or putting it back,
// in English and Greek, including reason validation (1 to 500 chars after trimming) and server error handling.
import React, { useState } from 'react'
import { Provider } from 'react-redux'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { Toaster } from '@/admin-web-components'
import { createI18n } from '@/i18n/createI18n'
import { makeStore } from '@/redux/store'
import { fakeServer, refused } from '@/test-utils/fakeServer'
import { ChargeChangeDialog, chargeChangeOf, type ChargeChange } from './ChargeChangeDialog'

const mockWaive = jest.fn()
const mockPutBack = jest.fn()
// Existing tests below use mockWaive/mockPutBack; the in-flight Escape test flips this to the real RTK Query hooks.
let useRealApi = false
const realApi = jest.requireActual<typeof import('../../api/partnerChargeApi')>('../../api/partnerChargeApi')

jest.mock('../../api/partnerChargeApi', () => ({
  useWaivePartnerChargeMutation: (...args: unknown[]) =>
    useRealApi ? realApi.useWaivePartnerChargeMutation(...(args as [])) : [mockWaive, { isLoading: false }],
  usePutBackPartnerChargeMutation: (...args: unknown[]) =>
    useRealApi ? realApi.usePutBackPartnerChargeMutation(...(args as [])) : [mockPutBack, { isLoading: false }],
}))

const server = fakeServer()

describe('chargeChangeOf (spec 0110, AC-6, AC-7)', () => {
  it('returns WAIVE for an unbilled counting charge, and null for a billed charge', () => {
    expect(chargeChangeOf({ waivedAt: null, bill: null, putBackRefusal: 'CHARGE_NOT_WAIVED' })).toBe('WAIVE')
    expect(chargeChangeOf({ waivedAt: null, bill: { id: 'b-1' }, putBackRefusal: 'CHARGE_NOT_WAIVED' })).toBeNull()
  })

  it('returns PUT_BACK only when waivedAt is set AND putBackRefusal is strictly null', () => {
    expect(chargeChangeOf({ waivedAt: '2026-12-25T10:00:00Z', putBackRefusal: null })).toBe('PUT_BACK')
    expect(chargeChangeOf({ waivedAt: '2026-12-25T10:00:00Z', putBackRefusal: 'CHARGE_PUT_BACK_TOO_LATE' })).toBeNull()
    expect(
      chargeChangeOf({ waivedAt: '2026-12-25T10:00:00Z', putBackRefusal: 'CHARGE_FOLLOWS_CANCELLATION' })
    ).toBeNull()
    expect(chargeChangeOf({ waivedAt: '2026-12-25T10:00:00Z', putBackRefusal: undefined })).toBeNull()
  })
})

describe('ChargeChangeDialog (spec 0110, AC-6, AC-7)', () => {
  const onClose = jest.fn()
  const onSaved = jest.fn()
  const onCloseAutoFocus = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
  })

  function renderDialog(change: ChargeChange, language: 'en' | 'el' = 'en') {
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <ChargeChangeDialog
          change={change}
          chargeId="ch-42"
          summary="€4.20 · ORD-7 · Cancelled after a rider accepted"
          onClose={onClose}
          onSaved={onSaved}
          onCloseAutoFocus={onCloseAutoFocus}
        />
        <Toaster />
      </I18nextProvider>
    )
  }

  it('rejects blank reason and >500 chars after trimming without calling the server, and accepts exactly 500 chars', async () => {
    mockWaive.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'ch-42' }) })
    renderDialog('WAIVE', 'en')

    const box = screen.getByLabelText('Why (required)')
    const confirm = screen.getByRole('button', { name: 'Waive' })

    // Blank / whitespace-only
    fireEvent.change(box, { target: { value: '   \n\t  ' } })
    fireEvent.click(confirm)
    expect(mockWaive).not.toHaveBeenCalled()
    expect(screen.getByText('Write why.')).toBeInTheDocument()
    expect(document.activeElement).toBe(box)

    // 501 characters after trimming
    fireEvent.change(box, { target: { value: 'a'.repeat(501) } })
    fireEvent.click(confirm)
    expect(mockWaive).not.toHaveBeenCalled()
    expect(screen.getByText('At most 500 characters.')).toBeInTheDocument()

    // Exactly 500 characters surrounded by whitespace -> trimmed and sent
    const exact500 = 'x'.repeat(500)
    fireEvent.change(box, { target: { value: `  ${exact500}  ` } })
    fireEvent.click(confirm)

    await waitFor(() => {
      expect(mockWaive).toHaveBeenCalledWith({ chargeId: 'ch-42', reason: exact500 })
      expect(onSaved).toHaveBeenCalledTimes(1)
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })

  it('on server refusal (409), stays open, keeps typed reason, and shows the server sentence', async () => {
    mockWaive.mockReturnValue({
      unwrap: () => Promise.reject({ code: 'CHARGE_ON_BILL', statusCode: 409, message: 'On bill' }),
    })
    renderDialog('WAIVE', 'en')

    const box = screen.getByLabelText('Why (required)')
    fireEvent.change(box, { target: { value: 'Disputed charge' } })
    fireEvent.click(screen.getByRole('button', { name: 'Waive' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('This charge is on a bill. Undo that bill first.')
    expect(box).toHaveValue('Disputed charge')
    expect(onClose).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('renders Greek wording for Waive and Put back dialogs, validation, and server refusal', async () => {
    mockWaive.mockReturnValue({
      unwrap: () => Promise.reject({ code: 'CHARGE_ON_BILL', statusCode: 409, message: 'On bill' }),
    })
    const { unmount } = renderDialog('WAIVE', 'el')

    expect(screen.getByRole('heading', { name: 'Αναίρεση αυτής της χρέωσης;' })).toBeInTheDocument()
    expect(
      screen.getByText('Το κατάστημα δεν την οφείλει πια. Μένει στο αρχείο, με το όνομά σας και τον λόγο.')
    ).toBeInTheDocument()
    const waiveBtn = screen.getByRole('button', { name: 'Αναίρεση χρέωσης' })
    fireEvent.click(waiveBtn)
    expect(screen.getByText('Γράψτε τον λόγο.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Λόγος (υποχρεωτικός)'), { target: { value: 'Λάθος χρέωση' } })
    fireEvent.click(waiveBtn)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Η χρέωση είναι σε τιμολόγηση. Αναιρέστε πρώτα την τιμολόγηση.'
    )
    unmount()

    mockPutBack.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'ch-42' }) })
    renderDialog('PUT_BACK', 'el')
    expect(screen.getByRole('heading', { name: 'Επαναφορά αυτής της χρέωσης;' })).toBeInTheDocument()
    expect(
      screen.getByText('Το κατάστημα την οφείλει ξανά, προς τιμολόγηση, στον μήνα που είχε χρεωθεί.')
    ).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Λόγος (υποχρεωτικός)'), { target: { value: 'Αναιρέθηκε κατά λάθος' } })
    fireEvent.click(screen.getByRole('button', { name: 'Επαναφορά χρέωσης' }))

    await waitFor(() => {
      expect(mockPutBack).toHaveBeenCalledWith({ chargeId: 'ch-42', reason: 'Αναιρέθηκε κατά λάθος' })
    })
  })
})

describe('ChargeChangeDialog in-flight save ignores Escape (spec 0110, AC-6, AC-7)', () => {
  beforeEach(() => {
    useRealApi = true
  })
  afterEach(() => {
    useRealApi = false
  })

  // Mirrors RestaurantChargeLines and ChargeLines: mounts the dialog only while open, and unmounts it on onClose.
  function Host({ change }: { change: ChargeChange }) {
    const [open, setOpen] = useState(true)
    return open ? (
      <ChargeChangeDialog
        change={change}
        chargeId="ch-42"
        summary="€4.20 · ORD-7 · Cancelled after a rider accepted"
        onClose={() => setOpen(false)}
        onCloseAutoFocus={() => {}}
      />
    ) : null
  }

  it.each([
    [
      'WAIVE',
      'Waive',
      '/api/admin/v1/partner-charges/ch-42/waive',
      'CHARGE_ON_BILL',
      'This charge is on a bill. Undo that bill first.',
    ],
    [
      'PUT_BACK',
      'Put back',
      '/api/admin/v1/partner-charges/ch-42/put-back',
      'CHARGE_PUT_BACK_TOO_LATE',
      'A waived charge can be put back for 30 days. They have passed.',
    ],
  ] as const)(
    '%s: Escape while POST is open does not close the dialog; a later 409 shows the sentence and keeps the text',
    async (change, buttonName, postPath, errorCode, expectedSentence) => {
      const pendingPost: { resolve?: (res: ReturnType<typeof refused>) => void } = {}
      server.answer = (req) => {
        if (req.method === 'POST' && req.path === postPath) {
          return new Promise((resolve) => {
            pendingPost.resolve = resolve
          })
        }
        return refused(500, 'UNEXPECTED', 'Unexpected')
      }

      const store = makeStore()
      store.dispatch({ type: 'auth/setAccessToken', payload: 'admin-token' })
      render(
        <Provider store={store}>
          <I18nextProvider i18n={createI18n('en')}>
            <Host change={change} />
          </I18nextProvider>
        </Provider>
      )

      const dialog = screen.getByRole('dialog')
      const reasonBox = within(dialog).getByLabelText('Why (required)')
      fireEvent.change(reasonBox, { target: { value: 'Keep my explanation' } })
      fireEvent.click(within(dialog).getByRole('button', { name: buttonName }))

      await waitFor(() => {
        expect(pendingPost.resolve).toBeDefined()
      })

      // Pressing Escape while the POST is in flight must not close the dialog.
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      // When the server then refuses, its sentence shows and the typed text is kept.
      pendingPost.resolve?.(refused(409, errorCode, expectedSentence))
      const alert = await within(dialog).findByRole('alert')
      expect(alert).toHaveTextContent(expectedSentence)
      expect(within(dialog).getByLabelText('Why (required)')).toHaveValue('Keep my explanation')

      // Once saving has settled, Escape closes the dialog (proves Escape reached Radix above).
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
      })
    }
  )
})
