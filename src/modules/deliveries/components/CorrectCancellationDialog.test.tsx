// Spec 0110 (AC-1, AC-3, AC-4, AC-5, AC-6): CorrectCancellationDialog over the real Redux store, RTK Query,
// and BackendAdminSdk (only fetch and next/link are faked), in English and Greek.
import React from 'react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Toaster } from '@/admin-web-components'
import type { CancellationCorrectionDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import { makeStore } from '@/redux/store'
import { fakeServer, ok, refused } from '@/test-utils/fakeServer'
import { CorrectCancellationDialog } from './CorrectCancellationDialog'

jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    let resolvedHref = href
    if (typeof href === 'object' && href !== null) {
      let path = href.pathname || ''
      const query = href.query || {}
      for (const [key, value] of Object.entries(query)) {
        if (path.includes(`[${key}]`)) {
          path = path.replace(`[${key}]`, String(value))
        }
      }
      resolvedHref = path
    }
    return (
      <a href={resolvedHref} {...rest}>
        {children}
      </a>
    )
  }
})

const server = fakeServer()
const PREVIEW_PATH = '/api/admin/v1/deliveries/del-1/cancellation-correction'

function renderDialog(language: 'en' | 'el' = 'en') {
  const store = makeStore()
  store.dispatch({ type: 'auth/setAccessToken', payload: 'admin-token' })
  return render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <CorrectCancellationDialog deliveryId="del-1" />
        <Toaster />
      </I18nextProvider>
    </Provider>
  )
}

describe('CorrectCancellationDialog (spec 0110, AC-1, AC-3, AC-4, AC-5, AC-6)', () => {
  it('shows today’s value, every chargeEffect (ADDED, WAIVED, PUT_BACK, NONE) with amounts, rider pay note, and sends exact POST body', async () => {
    const preview: CancellationCorrectionDto = {
      cancelledBy: 'COOP',
      blocked: null,
      choices: [
        { cancelledBy: 'RESTAURANT', chargeEffect: 'ADDED', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'CUSTOMER', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
      ],
      bill: null,
    }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === PREVIEW_PATH) return ok(preview)
      if (req.method === 'POST' && req.path === PREVIEW_PATH) {
        return ok({ cancelledBy: 'RESTAURANT', chargeEffect: 'ADDED' })
      }
      return ok({})
    }

    renderDialog('en')
    const openBtn = await screen.findByRole('button', { name: 'Correct who cancelled' })
    fireEvent.click(openBtn)

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('On record now: The co-op.')
    expect(dialog).toHaveTextContent('The rider’s pay doesn’t change.')
    expect(dialog).toHaveTextContent('The restaurant is charged €4.20.')
    expect(dialog).toHaveTextContent('No change to charges.')

    // Opens with focus on the first available choice (RESTAURANT).
    const restaurantRadio = within(dialog).getByRole('radio', { name: /The restaurant/ })
    await waitFor(() => {
      expect(document.activeElement).toBe(restaurantRadio)
    })

    // Pressing Correct with nothing chosen and blank reason sends nothing and reports what is missing.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))
    expect(within(dialog).getByText('Choose who cancelled.')).toBeInTheDocument()
    expect(within(dialog).getByText('Write why.')).toBeInTheDocument()
    expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(0)

    // Choose RESTAURANT, leave reason blank (spaces only) -> sends nothing.
    fireEvent.click(restaurantRadio)
    const reasonBox = within(dialog).getByLabelText('Why (required)')
    fireEvent.change(reasonBox, { target: { value: '    ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))
    expect(within(dialog).getByText('Write why.')).toBeInTheDocument()
    expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(0)

    // Over 500 characters after trimming -> sends nothing.
    fireEvent.change(reasonBox, { target: { value: 'z'.repeat(501) } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))
    expect(within(dialog).getByText('At most 500 characters.')).toBeInTheDocument()
    expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(0)

    // Exactly 500 characters after trimming -> sent with exact from, to, chargeEffect, and trimmed reason.
    const exact500 = 'r'.repeat(500)
    fireEvent.change(reasonBox, { target: { value: `  ${exact500}  ` } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))

    await waitFor(() => {
      expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(1)
    })
    const postReq = server.sent.find((r) => r.method === 'POST' && r.path === PREVIEW_PATH)
    expect(postReq?.body).toEqual({
      from: 'COOP',
      to: 'RESTAURANT',
      chargeEffect: 'ADDED',
      reason: exact500,
    })
  })

  it('shows WAIVED and PUT_BACK effect wordings and works when correcting from null (old order)', async () => {
    const previewFromNull: CancellationCorrectionDto = {
      cancelledBy: null,
      blocked: null,
      choices: [
        { cancelledBy: 'RESTAURANT', chargeEffect: 'PUT_BACK', amount: 350, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 350, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
      ],
      bill: null,
    }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === PREVIEW_PATH) return ok(previewFromNull)
      if (req.method === 'POST' && req.path === PREVIEW_PATH) {
        return ok({ cancelledBy: 'RESTAURANT', chargeEffect: 'PUT_BACK' })
      }
      return ok({})
    }

    renderDialog('en')
    fireEvent.click(await screen.findByRole('button', { name: 'Correct who cancelled' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('On record now: nobody.')
    expect(dialog).toHaveTextContent('The restaurant’s charge of €3.50 counts again.')
    expect(dialog).toHaveTextContent('The restaurant’s charge of €3.50 is taken back.')
    expect(dialog).toHaveTextContent('No change to charges.')

    fireEvent.click(within(dialog).getByRole('radio', { name: /^The restaurant/ }))
    fireEvent.change(within(dialog).getByLabelText('Why (required)'), { target: { value: 'Old order clarified' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))

    await waitFor(() => {
      expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(1)
    })
    const postReq = server.sent.find((r) => r.method === 'POST' && r.path === PREVIEW_PATH)
    expect(postReq?.body).toEqual({
      from: null,
      to: 'RESTAURANT',
      chargeEffect: 'PUT_BACK',
      reason: 'Old order clarified',
    })
  })

  it('on 409 CORRECTION_CHANGED: stays open, keeps choice and text, shows server sentence, re-reads choices, and blocks a newly refused choice (AC-5)', async () => {
    let previewCalls = 0
    const initialPreview: CancellationCorrectionDto = {
      cancelledBy: 'RESTAURANT',
      blocked: null,
      choices: [
        { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
      ],
      bill: null,
    }
    const updatedPreviewRefusingCustomer: CancellationCorrectionDto = {
      cancelledBy: 'RESTAURANT',
      blocked: null,
      choices: [
        { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: 'CHARGE_ON_BILL' },
        { cancelledBy: 'COOP', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
      ],
      bill: { id: 'bill-9', reference: 'INV-9', createdAt: '2026-08-15T10:00:00Z', month: '2026-08', partnerId: 'p-7' },
    }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === PREVIEW_PATH) {
        previewCalls += 1
        // 1st GET on button mount, 2nd GET on dialog open -> initial; 3rd GET after 409 invalidation -> updated!
        return ok(previewCalls <= 2 ? initialPreview : updatedPreviewRefusingCustomer)
      }
      if (req.method === 'POST' && req.path === PREVIEW_PATH) {
        return refused(409, 'CORRECTION_CHANGED', 'This order or its charge just changed, so nothing was saved. Look again.')
      }
      return ok({})
    }

    renderDialog('en')
    fireEvent.click(await screen.findByRole('button', { name: 'Correct who cancelled' }))
    const dialog = await screen.findByRole('dialog')

    fireEvent.click(within(dialog).getByRole('radio', { name: /The customer/ }))
    fireEvent.change(within(dialog).getByLabelText('Why (required)'), { target: { value: 'Customer called us' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))

    // Server sentence shown, dialog stays open, text kept, and choices re-read.
    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent('This order or its charge just changed, so nothing was saved. Look again.')
    expect(within(dialog).getByLabelText('Why (required)')).toHaveValue('Customer called us')

    // After the fresh GET lands, CUSTOMER is now refused (disabled) and cannot be sent again.
    await waitFor(() => {
      expect(within(dialog).getByRole('radio', { name: /The customer/ })).toBeDisabled()
    })
    expect(server.count(`GET ${PREVIEW_PATH}`)).toBeGreaterThanOrEqual(3)
    expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(1)

    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))
    expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(1)
    expect(within(dialog).getByText('Choose who cancelled.')).toBeInTheDocument()
  })

  it('after a 409 whose reloaded choices no longer hold the chosen one, does not show "Choose who cancelled." until Correct is pressed again (AC-5)', async () => {
    let previewCalls = 0
    const initialPreview: CancellationCorrectionDto = {
      cancelledBy: 'RESTAURANT',
      blocked: null,
      choices: [
        { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
      ],
      bill: null,
    }
    // Another admin already corrected who cancelled to CUSTOMER, so CUSTOMER is no longer in choices.
    const reloadedWithoutCustomer: CancellationCorrectionDto = {
      cancelledBy: 'CUSTOMER',
      blocked: null,
      choices: [
        { cancelledBy: 'RESTAURANT', chargeEffect: 'PUT_BACK', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
      ],
      bill: null,
    }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === PREVIEW_PATH) {
        previewCalls += 1
        return ok(previewCalls <= 2 ? initialPreview : reloadedWithoutCustomer)
      }
      if (req.method === 'POST' && req.path === PREVIEW_PATH) {
        return refused(409, 'CORRECTION_CHANGED', 'This order or its charge just changed, so nothing was saved. Look again.')
      }
      return ok({})
    }

    renderDialog('en')
    fireEvent.click(await screen.findByRole('button', { name: 'Correct who cancelled' }))
    const dialog = await screen.findByRole('dialog')

    fireEvent.click(within(dialog).getByRole('radio', { name: /The customer/ }))
    fireEvent.change(within(dialog).getByLabelText('Why (required)'), { target: { value: 'Customer called us' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))

    await within(dialog).findByRole('alert')
    await waitFor(() => {
      expect(dialog).toHaveTextContent('On record now: The customer.')
    })

    // The chosen option is gone from the reloaded choices, but no validation error shows until Correct is pressed again.
    expect(within(dialog).queryByText('Choose who cancelled.')).toBeNull()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))
    expect(within(dialog).getByText('Choose who cancelled.')).toBeInTheDocument()
    expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(1)
  })

  it('on 409 CORRECTION_CHANGED with a changed chargeEffect and from: second Correct sends the new from and chargeEffect with the typed reason and closes (AC-5)', async () => {
    let previewCalls = 0
    let postCalls = 0
    const initialPreview: CancellationCorrectionDto = {
      cancelledBy: 'RESTAURANT',
      blocked: null,
      choices: [
        { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
      ],
      bill: null,
    }
    // Meanwhile another admin corrected RESTAURANT -> COOP (waiving the charge), so CUSTOMER now has from: COOP and effect: NONE.
    const reloadedPreview: CancellationCorrectionDto = {
      cancelledBy: 'COOP',
      blocked: null,
      choices: [
        { cancelledBy: 'CUSTOMER', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
        { cancelledBy: 'RESTAURANT', chargeEffect: 'PUT_BACK', amount: 420, currencyCode: 'EUR', refusal: null },
      ],
      bill: null,
    }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === PREVIEW_PATH) {
        previewCalls += 1
        return ok(previewCalls <= 2 ? initialPreview : reloadedPreview)
      }
      if (req.method === 'POST' && req.path === PREVIEW_PATH) {
        postCalls += 1
        if (postCalls === 1) {
          return refused(409, 'CORRECTION_CHANGED', 'This order or its charge just changed, so nothing was saved. Look again.')
        }
        return ok({ cancelledBy: 'CUSTOMER', chargeEffect: 'NONE' })
      }
      return ok({})
    }

    renderDialog('en')
    fireEvent.click(await screen.findByRole('button', { name: 'Correct who cancelled' }))
    const dialog = await screen.findByRole('dialog')

    fireEvent.click(within(dialog).getByRole('radio', { name: /The customer/ }))
    fireEvent.change(within(dialog).getByLabelText('Why (required)'), { target: { value: 'Customer called us' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))

    await within(dialog).findByRole('alert')
    await waitFor(() => {
      expect(dialog).toHaveTextContent('On record now: The co-op.')
      expect(dialog).toHaveTextContent('No change to charges.')
      expect(within(dialog).getByRole('button', { name: 'Correct' })).toBeEnabled()
    })
    expect(within(dialog).getByRole('radio', { name: /The customer/ })).toBeChecked()
    expect(within(dialog).getByLabelText('Why (required)')).toHaveValue('Customer called us')

    // Second Correct sends the new from and chargeEffect with the preserved reason and closes the dialog.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    const posts = server.sent.filter((r) => r.method === 'POST' && r.path === PREVIEW_PATH)
    expect(posts).toHaveLength(2)
    expect(posts[0]?.body).toEqual({
      from: 'RESTAURANT',
      to: 'CUSTOMER',
      chargeEffect: 'WAIVED',
      reason: 'Customer called us',
    })
    expect(posts[1]?.body).toEqual({
      from: 'COOP',
      to: 'CUSTOMER',
      chargeEffect: 'NONE',
      reason: 'Customer called us',
    })
  })

  it('keeps the selected choice after a 409 when the re-read preview still allows that choice (AC-5)', async () => {
    const preview: CancellationCorrectionDto = {
      cancelledBy: 'RESTAURANT',
      blocked: null,
      choices: [
        { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
      ],
      bill: null,
    }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === PREVIEW_PATH) return ok(preview)
      if (req.method === 'POST' && req.path === PREVIEW_PATH) {
        return refused(409, 'CORRECTION_CHANGED', 'Changed')
      }
      return ok({})
    }

    renderDialog('en')
    fireEvent.click(await screen.findByRole('button', { name: 'Correct who cancelled' }))
    const dialog = await screen.findByRole('dialog')
    const customerRadio = within(dialog).getByRole('radio', { name: /The customer/ })
    fireEvent.click(customerRadio)
    fireEvent.change(within(dialog).getByLabelText('Why (required)'), { target: { value: 'Keep my text' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))

    await within(dialog).findByRole('alert')
    expect(customerRadio).toBeChecked()
    expect(within(dialog).getByLabelText('Why (required)')).toHaveValue('Keep my text')
  })

  it('disables refused choices (CHARGE_ON_BILL, CORRECTION_TOO_LATE), links to THE BILL’S month, and focuses first enabled choice (AC-3, AC-6)', async () => {
    // Fix today in December 2026 while the bill belongs to August 2026 to prove the link uses bill.month, not today.
    jest.useFakeTimers({ now: new Date('2026-12-25T12:00:00Z') })
    try {
      const preview: CancellationCorrectionDto = {
        cancelledBy: 'RESTAURANT',
        blocked: null,
        choices: [
          { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: 'CHARGE_ON_BILL' },
          { cancelledBy: 'COOP', chargeEffect: 'ADDED', amount: 420, currencyCode: 'EUR', refusal: 'CORRECTION_TOO_LATE' },
        ],
        bill: {
          id: 'bill-aug',
          reference: 'INV-AUG-77',
          createdAt: '2026-08-31T10:00:00Z',
          month: '2026-08',
          partnerId: 'partner-99',
        },
      }
      server.answer = () => ok(preview)

      const { unmount } = renderDialog('en')
      fireEvent.click(await screen.findByRole('button', { name: 'Correct who cancelled' }))
      const dialog = await screen.findByRole('dialog')

      expect(within(dialog).getByRole('radio', { name: /The customer/ })).toBeDisabled()
      expect(dialog).toHaveTextContent('This charge is on a bill. Undo that bill first.')
      expect(within(dialog).getByRole('radio', { name: /The co-op/ })).toBeDisabled()
      expect(dialog).toHaveTextContent('The 30 days to charge the restaurant for this cancellation have passed.')

      const billLink = within(dialog).getByRole('link', { name: 'On bill INV-AUG-77' })
      expect(billLink).toHaveAttribute('href', '/charges/2026-08/partner-99')
      unmount()

      // When first choice is refused and second is allowed, opening focuses the second (first enabled) choice.
      const mixedPreview: CancellationCorrectionDto = {
        cancelledBy: 'COOP',
        blocked: null,
        choices: [
          { cancelledBy: 'RESTAURANT', chargeEffect: 'ADDED', amount: 420, currencyCode: 'EUR', refusal: 'CORRECTION_TOO_LATE' },
          { cancelledBy: 'CUSTOMER', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
        ],
        bill: null,
      }
      server.answer = () => ok(mixedPreview)

      renderDialog('en')
      const openBtn = await screen.findByRole('button', { name: 'Correct who cancelled' })
      fireEvent.click(openBtn)
      const dialog2 = await screen.findByRole('dialog')

      const customerRadio = within(dialog2).getByRole('radio', { name: /The customer/ })
      await waitFor(() => {
        expect(document.activeElement).toBe(customerRadio)
      })

      // Pressing Cancel returns focus to the opening button.
      fireEvent.click(within(dialog2).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(openBtn)
      })
    } finally {
      jest.useRealTimers()
    }
  })

  it('shows one line instead of the button for a removal’s cancel (AC-4)', async () => {
    const blockedPreview: CancellationCorrectionDto = {
      cancelledBy: 'COOP',
      blocked: 'CORRECTION_OF_REMOVAL',
      choices: [],
      bill: null,
    }
    server.answer = () => ok(blockedPreview)

    renderDialog('en')
    expect(
      await screen.findByText(
        "This order was cancelled because the rider was taken off it after pickup, so who cancelled can't be corrected. A charge for it can still be waived."
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Correct who cancelled' })).toBeNull()
  })

  it('on a failed load, pressing Retry keeps the alert and aria-disabled button in place with focus, blocks a second GET, and loads choices when answered (AC-4)', async () => {
    let attempts = 0
    const pending: { resolve?: (value: ReturnType<typeof ok>) => void } = {}
    const okPreview: CancellationCorrectionDto = {
      cancelledBy: 'COOP',
      blocked: null,
      choices: [
        { cancelledBy: 'CUSTOMER', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
      ],
      bill: null,
    }

    server.answer = () => {
      attempts += 1
      if (attempts <= 2) return refused(500, 'SERVER_DOWN', 'Server unavailable')
      return new Promise((resolve) => {
        pending.resolve = resolve
      })
    }

    renderDialog('en')
    const openBtn = await screen.findByRole('button', { name: 'Correct who cancelled' })
    fireEvent.click(openBtn)

    const dialog = await screen.findByRole('dialog')
    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent('Server unavailable')

    // Focus Retry as a keyboard or pointer press does, then click it while the retry stays in flight.
    const retryBtn = within(dialog).getByRole('button', { name: 'Retry' })
    retryBtn.focus()
    fireEvent.click(retryBtn)
    await waitFor(() => {
      expect(pending.resolve).toBeDefined()
    })

    // The alert and Retry button stay mounted while fetching, Retry is aria-disabled (not disabled) and keeps focus.
    expect(within(dialog).getByRole('alert')).toBe(alert)
    expect(within(dialog).getByRole('button', { name: 'Retry' })).toBe(retryBtn)
    expect(retryBtn).toHaveAttribute('aria-disabled', 'true')
    expect(retryBtn).not.toBeDisabled()
    expect(document.activeElement).toBe(retryBtn)

    // Pressing Retry a second time while it is still reading sends no second GET.
    const getsDuringRetry = server.count(`GET ${PREVIEW_PATH}`)
    fireEvent.click(retryBtn)
    expect(server.count(`GET ${PREVIEW_PATH}`)).toBe(getsDuringRetry)

    // Resolve retry -> choices appear inside the same open dialog.
    pending.resolve?.(ok(okPreview))
    expect(await within(dialog).findByText('No change to charges.')).toBeInTheDocument()
  })

  it('renders Greek wording for choices, all four effects, rider pay note, and validation', async () => {
    const preview: CancellationCorrectionDto = {
      cancelledBy: 'COOP',
      blocked: null,
      choices: [
        { cancelledBy: 'RESTAURANT', chargeEffect: 'ADDED', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'CUSTOMER', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
      ],
      bill: null,
    }
    server.answer = () => ok(preview)

    const { unmount } = renderDialog('el')
    fireEvent.click(await screen.findByRole('button', { name: 'Διόρθωση: ποιος ακύρωσε' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Ποιος ακύρωσε στην πραγματικότητα;' })).toBeInTheDocument()
    expect(dialog).toHaveTextContent('Τώρα έχει καταγραφεί: Ο συνεταιρισμός.')
    expect(dialog).toHaveTextContent('Η αμοιβή του διανομέα δεν αλλάζει.')
    expect(dialog).toHaveTextContent(/Το κατάστημα χρεώνεται 4,20\s€\./)
    expect(dialog).toHaveTextContent('Καμία αλλαγή στις χρεώσεις.')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Διόρθωση' }))
    expect(within(dialog).getByText('Επιλέξτε ποιος ακύρωσε.')).toBeInTheDocument()
    expect(within(dialog).getByText('Γράψτε τον λόγο.')).toBeInTheDocument()
    unmount()

    const preview2: CancellationCorrectionDto = {
      cancelledBy: null,
      blocked: null,
      choices: [
        { cancelledBy: 'RESTAURANT', chargeEffect: 'PUT_BACK', amount: 350, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 350, currencyCode: 'EUR', refusal: null },
      ],
      bill: null,
    }
    server.answer = () => ok(preview2)
    renderDialog('el')
    fireEvent.click(await screen.findByRole('button', { name: 'Διόρθωση: ποιος ακύρωσε' }))
    const dialog2 = await screen.findByRole('dialog')
    expect(dialog2).toHaveTextContent('Τώρα έχει καταγραφεί: κανείς.')
    expect(dialog2).toHaveTextContent(/Η χρέωση του καταστήματος, 3,50\s€, ισχύει ξανά\./)
    expect(dialog2).toHaveTextContent(/Η χρέωση του καταστήματος, 3,50\s€, αναιρείται\./)
  })

  it('disables Correct and blocks form submit while re-reading choices, then sends the NEW effect once loaded (AC-5)', async () => {
    const cachedPreview: CancellationCorrectionDto = {
      cancelledBy: 'RESTAURANT',
      blocked: null,
      choices: [
        { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
      ],
      bill: null,
    }
    const freshPreview: CancellationCorrectionDto = {
      cancelledBy: 'RESTAURANT',
      blocked: null,
      choices: [
        // Between mount and opening the dialog, the charge was already waived, so the new effect is NONE.
        { cancelledBy: 'CUSTOMER', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'NONE', amount: null, currencyCode: null, refusal: null },
      ],
      bill: null,
    }

    let getCount = 0
    const pendingSecondGet: { resolve?: (res: ReturnType<typeof ok>) => void } = {}
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === PREVIEW_PATH) {
        getCount += 1
        if (getCount === 1) return ok(cachedPreview)
        if (getCount === 2) {
          return new Promise((resolve) => {
            pendingSecondGet.resolve = resolve
          })
        }
        return ok(freshPreview)
      }
      if (req.method === 'POST' && req.path === PREVIEW_PATH) {
        return ok({ cancelledBy: 'CUSTOMER', chargeEffect: 'NONE' })
      }
      return ok({})
    }

    renderDialog('en')
    const openBtn = await screen.findByRole('button', { name: 'Correct who cancelled' })
    expect(getCount).toBe(1)

    // Opening the dialog keeps the cached preview on screen while a second GET runs in the background.
    fireEvent.click(openBtn)
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => {
      expect(pendingSecondGet.resolve).toBeDefined()
    })

    const confirmBtn = within(dialog).getByRole('button', { name: 'Correct' })
    expect(confirmBtn).toBeDisabled()

    // Even after picking a choice, typing a reason, and submitting the form directly, no POST is sent while fetching.
    fireEvent.click(within(dialog).getByRole('radio', { name: /The customer/ }))
    fireEvent.change(within(dialog).getByLabelText('Why (required)'), { target: { value: 'Customer called' } })
    const form = dialog.querySelector('form')
    if (!form) throw new Error('Expected form inside CorrectCancellationDialog')
    fireEvent.submit(form)
    fireEvent.click(confirmBtn)
    expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(0)

    // Once the second GET answers, the new effect appears, Correct is enabled, and submitting sends the NEW effect.
    pendingSecondGet.resolve?.(ok(freshPreview))
    await waitFor(() => {
      expect(confirmBtn).toBeEnabled()
    })
    expect(dialog).toHaveTextContent('No change to charges.')

    fireEvent.click(confirmBtn)
    await waitFor(() => {
      expect(server.count(`POST ${PREVIEW_PATH}`)).toBe(1)
    })
    const postReq = server.sent.find((r) => r.method === 'POST' && r.path === PREVIEW_PATH)
    expect(postReq?.body).toEqual({
      from: 'RESTAURANT',
      to: 'CUSTOMER',
      chargeEffect: 'NONE',
      reason: 'Customer called',
    })
  })

  it('ignores Escape while saving is in flight, then shows the refusal sentence and keeps typed text (AC-5)', async () => {
    const preview: CancellationCorrectionDto = {
      cancelledBy: 'RESTAURANT',
      blocked: null,
      choices: [
        { cancelledBy: 'CUSTOMER', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
        { cancelledBy: 'COOP', chargeEffect: 'WAIVED', amount: 420, currencyCode: 'EUR', refusal: null },
      ],
      bill: null,
    }
    const pendingPost: { resolve?: (res: ReturnType<typeof refused>) => void } = {}
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === PREVIEW_PATH) return ok(preview)
      if (req.method === 'POST' && req.path === PREVIEW_PATH) {
        return new Promise((resolve) => {
          pendingPost.resolve = resolve
        })
      }
      return ok({})
    }

    renderDialog('en')
    fireEvent.click(await screen.findByRole('button', { name: 'Correct who cancelled' }))
    const dialog = await screen.findByRole('dialog')

    // Wait for the dialog's fresh GET to finish before submitting.
    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: 'Correct' })).toBeEnabled()
    })

    fireEvent.click(within(dialog).getByRole('radio', { name: /The customer/ }))
    fireEvent.change(within(dialog).getByLabelText('Why (required)'), { target: { value: 'Keep during save' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Correct' }))

    await waitFor(() => {
      expect(pendingPost.resolve).toBeDefined()
    })

    // Pressing Escape while the POST is open must not close the dialog.
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    // When the server then refuses, the sentence shows and the typed reason is still there.
    pendingPost.resolve?.(
      refused(409, 'CORRECTION_CHANGED', 'This order or its charge just changed, so nothing was saved. Look again.')
    )
    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent('This order or its charge just changed, so nothing was saved. Look again.')
    expect(within(dialog).getByLabelText('Why (required)')).toHaveValue('Keep during save')

    // Once saving has settled, Escape does close the dialog (proves Escape reached Radix above).
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
