// Spec 0110 (AC-4, AC-6, AC-7, AC-13, AC-15): CancellationCard + RestaurantChargeLines over the real Redux store,
// RTK Query and BackendAdminSdk (only fetch and next/link are faked).
import React from 'react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Toaster } from '@/admin-web-components'
import type { DeliveryAdminDto, DeliveryChargeAdmin } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import { formatDateTime, formatMoney } from '@/i18n/format'
import { makeStore } from '@/redux/store'
import { fakeServer, ok, refused } from '@/test-utils/fakeServer'
import { CancellationCard } from './CancellationCard'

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

const baseDelivery: DeliveryAdminDto = {
  id: 'del-cancel-1',
  status: 'CANCELED',
  partnerId: 'partner-55',
  currencyCode: 'EUR',
  cancelledAt: new Date('2026-12-20T10:00:00Z'),
  cancelledBy: 'RESTAURANT',
  cancelledFromStatus: 'ACCEPTED',
  payments: [],
  charges: [],
} as unknown as DeliveryAdminDto

function renderCard(charges: DeliveryChargeAdmin[], opts: { isAdmin?: boolean; language?: 'en' | 'el' } = {}) {
  const { isAdmin = true, language = 'en' } = opts
  const store = makeStore()
  store.dispatch({ type: 'auth/setAccessToken', payload: 'admin-token' })
  return render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <CancellationCard delivery={{ ...baseDelivery, charges }} isAdmin={isAdmin} />
        <Toaster />
      </I18nextProvider>
    </Provider>
  )
}

describe('CancellationCard restaurant charges: waive, put back, bill link, and removal cancel (spec 0110)', () => {
  it('waives an unbilled charge on the right route with trimmed reason, and Cancel returns focus to the button (AC-6)', async () => {
    server.answer = (req) => {
      if (req.method === 'GET' && req.path.endsWith('/cancellation-correction')) {
        return ok({ cancelledBy: 'RESTAURANT', blocked: null, choices: [], bill: null })
      }
      if (req.method === 'POST' && req.path === '/api/admin/v1/partner-charges/ch-unbilled/waive') {
        return ok({ id: 'ch-unbilled', waivedAt: '2026-12-25T10:00:00Z' })
      }
      return ok({})
    }

    renderCard([
      {
        id: 'ch-unbilled',
        reason: 'CANCELLATION',
        amount: 450,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T10:00:00Z',
        waivedAt: null,
        bill: null,
        putBackRefusal: 'CHARGE_NOT_WAIVED',
      },
    ])

    const waiveBtn = screen.getByRole('button', { name: /Waive €4\.50/ })
    fireEvent.click(waiveBtn)
    expect(screen.getByRole('heading', { name: 'Waive this charge?' })).toBeInTheDocument()

    // Cancel returns focus to the opening button.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(waiveBtn)
    })

    // Confirm sends trimmed reason to /partner-charges/ch-unbilled/waive.
    fireEvent.click(waiveBtn)
    fireEvent.change(screen.getByLabelText('Why (required)'), { target: { value: '  Co-op error  ' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Waive' }))

    await waitFor(() => {
      expect(server.count('POST /api/admin/v1/partner-charges/ch-unbilled/waive')).toBe(1)
    })
    const post = server.sent.find((r) => r.method === 'POST')
    expect(post?.body).toEqual({ reason: 'Co-op error' })
  })

  it('on a removal’s cancel (blocked): shows one line instead of Correct button, and its REMOVAL charge can still be waived (AC-4, AC-6)', async () => {
    server.answer = (req) => {
      if (req.method === 'GET' && req.path.endsWith('/cancellation-correction')) {
        return ok({ cancelledBy: 'COOP', blocked: 'CORRECTION_OF_REMOVAL', choices: [], bill: null })
      }
      if (req.method === 'POST' && req.path === '/api/admin/v1/partner-charges/ch-removal/waive') {
        return ok({ id: 'ch-removal', waivedAt: '2026-12-25T10:00:00Z' })
      }
      return ok({})
    }

    renderCard([
      {
        id: 'ch-removal',
        reason: 'REMOVAL',
        amount: 300,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T10:00:00Z',
        waivedAt: null,
        bill: null,
        putBackRefusal: 'CHARGE_NOT_WAIVED',
      },
    ])

    expect(
      await screen.findByText(
        "This order was cancelled because the rider was taken off it after pickup, so who cancelled can't be corrected. A charge for it can still be waived."
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Correct who cancelled' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Waive €3\.00/ }))
    fireEvent.change(screen.getByLabelText('Why (required)'), { target: { value: 'Waived removal fee' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Waive' }))

    await waitFor(() => {
      expect(server.count('POST /api/admin/v1/partner-charges/ch-removal/waive')).toBe(1)
    })
  })

  it('puts back a waived charge only when putBackRefusal is null, shows sentence for CHARGE_FOLLOWS_CANCELLATION, and links billed charge to bill’s month (AC-6, AC-7, AC-13)', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-25T12:00:00Z') })
    try {
      server.answer = (req) => {
        if (req.method === 'GET' && req.path.endsWith('/cancellation-correction')) {
          return ok({ cancelledBy: 'CUSTOMER', blocked: null, choices: [], bill: null })
        }
        if (req.method === 'POST' && req.path === '/api/admin/v1/partner-charges/ch-putback/put-back') {
          return ok({ id: 'ch-putback', waivedAt: null })
        }
        return ok({})
      }

      renderCard([
        // 1. Waived charge eligible for put back (putBackRefusal: null)
        {
          id: 'ch-putback',
          reason: 'WAITING',
          amount: 200,
          currencyCode: 'EUR',
          createdAt: '2026-12-20T10:00:00Z',
          waivedAt: '2026-12-21T10:00:00Z',
          waivedByLabel: 'Eleni D.',
          waiveReason: 'First thought it was ours',
          bill: null,
          putBackRefusal: null,
        },
        // 2. Waived cancellation charge with CHARGE_FOLLOWS_CANCELLATION and erased reason (null)
        {
          id: 'ch-follows',
          reason: 'CANCELLATION',
          amount: 500,
          currencyCode: 'EUR',
          createdAt: '2026-12-20T10:00:00Z',
          waivedAt: '2026-12-21T11:00:00Z',
          waivedByLabel: 'Nikos K.',
          waiveReason: null,
          bill: null,
          putBackRefusal: 'CHARGE_FOLLOWS_CANCELLATION',
        },
        // 3. Billed charge on an earlier month's bill -> no Waive/Put back button, names bill & links to its month
        {
          id: 'ch-billed',
          reason: 'SPLIT_LEG',
          amount: 400,
          currencyCode: 'EUR',
          createdAt: '2026-09-10T10:00:00Z',
          waivedAt: null,
          bill: { id: 'bill-sep', reference: 'INV-SEP-12', createdAt: '2026-09-20T10:00:00Z', month: '2026-09' },
          putBackRefusal: 'CHARGE_NOT_WAIVED',
        },
      ])

      const [item0, item1, item2] = screen.getAllByRole('listitem')
      if (!item0 || !item1 || !item2) throw new Error('Expected 3 charge items')

      // Item 0: crossed out, who/when/why, has Put back button
      expect(within(item0).getByText(/€2\.00/)).toHaveClass('line-through')
      expect(item0).toHaveTextContent(/Waived by Eleni D\., .*: First thought it was ours/)
      const putBackBtn = within(item0).getByRole('button', { name: /Put back €2\.00/ })

      // Item 1: crossed out, "(text erased)", CHARGE_FOLLOWS_CANCELLATION sentence, NO Put back button
      expect(within(item1).getByText(/€5\.00/)).toHaveClass('line-through')
      expect(item1).toHaveTextContent(/Waived by Nikos K\., .*: \(text erased\)/)
      expect(item1).toHaveTextContent(
        'This charge counts only while the restaurant is the one who cancelled. Correct who cancelled instead.'
      )
      expect(within(item1).queryByRole('button')).toBeNull()

      // Item 2: billed -> names bill, links to 2026-09 (not today's 2026-12), NO button
      const billLink = within(item2).getByRole('link', { name: 'On bill INV-SEP-12' })
      expect(billLink).toHaveAttribute('href', '/charges/2026-09/partner-55')
      expect(within(item2).queryByRole('button')).toBeNull()

      // Submit Put back on item 0 -> right route & trimmed reason
      fireEvent.click(putBackBtn)
      fireEvent.change(screen.getByLabelText('Why (required)'), { target: { value: '  Confirmed restaurant delay  ' } })
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Put back' }))

      await waitFor(() => {
        expect(server.count('POST /api/admin/v1/partner-charges/ch-putback/put-back')).toBe(1)
      })
      const post = server.sent.find((r) => r.method === 'POST')
      expect(post?.body).toEqual({ reason: 'Confirmed restaurant delay' })
    } finally {
      jest.useRealTimers()
    }
  })

  it('as a dispatcher (isAdmin false): shows crossed-out waived charge with who and when and no reason, and no buttons (AC-15)', () => {
    const waivedAt = '2026-12-21T10:00:00Z'
    const dispatcherCharges: DeliveryChargeAdmin[] = [
      {
        reason: 'CANCELLATION',
        amount: 450,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T10:00:00Z',
        waivedAt,
        waivedByLabel: 'Maria P.',
        // Server omits id, waiveReason, bill, putBackRefusal for a dispatcher.
      },
    ]

    const { unmount } = renderCard(dispatcherCharges, { isAdmin: false, language: 'en' })
    const card = screen.getByRole('heading', { name: 'Cancellation' }).closest('.bg-card') as HTMLElement
    expect(within(card).getByText(/€4\.50/)).toHaveClass('line-through')
    const waivedLineEn = within(card).getByText(/^Waived by Maria P\., /)
    expect(waivedLineEn.textContent).not.toContain('(text erased)')
    expect(waivedLineEn.textContent).not.toMatch(/:\s*$/)
    expect(within(card).queryByRole('button')).toBeNull()
    // Never even asks the server for cancellation-correction preview.
    expect(server.sent).toHaveLength(0)
    unmount()

    // Same in Greek: shows who and when, never "(το κείμενο διαγράφηκε)".
    renderCard(dispatcherCharges, { isAdmin: false, language: 'el' })
    const cardEl = screen.getByRole('heading', { name: 'Ακύρωση' }).closest('.bg-card') as HTMLElement
    const waivedLineEl = within(cardEl).getByText(/^Η χρέωση αναιρέθηκε από Maria P\., /)
    expect(waivedLineEl.textContent).not.toContain('(το κείμενο διαγράφηκε)')
    expect(within(cardEl).queryByRole('button')).toBeNull()
  })

  it('as a dispatcher (isAdmin false): hides Waive and Put back even when charges carry id, bill null, and putBackRefusal null (AC-15)', () => {
    renderCard(
      [
        // Counting unbilled charge that an admin could Waive.
        {
          id: 'ch-counting',
          reason: 'CANCELLATION',
          amount: 450,
          currencyCode: 'EUR',
          createdAt: '2026-12-20T10:00:00Z',
          waivedAt: null,
          bill: null,
          putBackRefusal: null,
        },
        // Waived charge eligible for Put back that an admin could Put back.
        {
          id: 'ch-waived',
          reason: 'WAITING',
          amount: 200,
          currencyCode: 'EUR',
          createdAt: '2026-12-20T10:05:00Z',
          waivedAt: '2026-12-21T10:00:00Z',
          waivedByLabel: 'Maria P.',
          bill: null,
          putBackRefusal: null,
        },
      ],
      { isAdmin: false }
    )

    const card = screen.getByRole('heading', { name: 'Cancellation' }).closest('.bg-card') as HTMLElement
    expect(within(card).getByText(/€4\.50/)).not.toHaveClass('line-through')
    expect(within(card).getByText(/€2\.00/)).toHaveClass('line-through')
    expect(within(card).queryByRole('button', { name: /Waive/i })).toBeNull()
    expect(within(card).queryByRole('button', { name: /Put back/i })).toBeNull()
    expect(within(card).queryByRole('button')).toBeNull()
  })

  it('as an admin with an erased waiveReason (null): shows "(text erased)" in English and Greek (AC-11, AC-15)', () => {
    server.answer = () => ok({ cancelledBy: 'RESTAURANT', blocked: null, choices: [], bill: null })
    const erasedCharge: DeliveryChargeAdmin[] = [
      {
        id: 'ch-erased',
        reason: 'CANCELLATION',
        amount: 450,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T10:00:00Z',
        waivedAt: '2026-12-21T10:00:00Z',
        waivedByLabel: 'Nikos K.',
        waiveReason: null,
        bill: null,
        putBackRefusal: 'CHARGE_PUT_BACK_TOO_LATE',
      },
    ]

    const { unmount } = renderCard(erasedCharge, { isAdmin: true, language: 'en' })
    expect(screen.getByText(/Waived by Nikos K\., .*: \(text erased\)$/)).toBeInTheDocument()
    unmount()

    renderCard(erasedCharge, { isAdmin: true, language: 'el' })
    expect(screen.getByText(/Η χρέωση αναιρέθηκε από Nikos K\., .*: \(το κείμενο διαγράφηκε\)$/)).toBeInTheDocument()
  })

  it('after a refused waive: returns focus to the button when it stays, or to the charges list when the reload removes it', async () => {
    server.answer = (req) => {
      if (req.method === 'GET' && req.path.endsWith('/cancellation-correction')) {
        return ok({ cancelledBy: 'RESTAURANT', blocked: null, choices: [], bill: null })
      }
      if (req.method === 'POST' && req.path === '/api/admin/v1/partner-charges/ch-unbilled/waive') {
        return refused(409, 'CHARGE_ON_BILL', 'This charge is on a bill. Undo that bill first.')
      }
      return ok({})
    }

    const unbilledCharge: DeliveryChargeAdmin = {
      id: 'ch-unbilled',
      reason: 'CANCELLATION',
      amount: 450,
      currencyCode: 'EUR',
      createdAt: '2026-12-20T10:00:00Z',
      waivedAt: null,
      bill: null,
      putBackRefusal: 'CHARGE_NOT_WAIVED',
    }
    const billedCharge: DeliveryChargeAdmin = {
      ...unbilledCharge,
      bill: { id: 'bill-1', reference: 'INV-1', createdAt: '2026-12-25T10:00:00Z', month: '2026-12' },
    }

    const store = makeStore()
    store.dispatch({ type: 'auth/setAccessToken', payload: 'admin-token' })
    const enI18n = createI18n('en')
    const tree = (charges: DeliveryChargeAdmin[]) => (
      <Provider store={store}>
        <I18nextProvider i18n={enI18n}>
          <CancellationCard delivery={{ ...baseDelivery, charges }} isAdmin />
          <Toaster />
        </I18nextProvider>
      </Provider>
    )

    const { rerender } = render(tree([unbilledCharge]))
    const card = screen.getByRole('heading', { name: 'Cancellation' }).closest('.bg-card') as HTMLElement
    const chargesList = within(card).getByRole('list')

    // 1. Waive is refused, but the opening button is still on the page -> Cancel puts focus back on the button.
    const waiveBtn = screen.getByRole('button', { name: /Waive €4\.50/ })
    fireEvent.click(waiveBtn)
    fireEvent.change(screen.getByLabelText('Why (required)'), { target: { value: 'Try to waive' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Waive' }))
    await within(screen.getByRole('dialog')).findByRole('alert')

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(waiveBtn)
    })

    // 2. Waive is refused and the reload updates the charge with a bill, removing the button -> Cancel focuses the charges list, not body.
    fireEvent.click(waiveBtn)
    fireEvent.change(screen.getByLabelText('Why (required)'), { target: { value: 'Try again' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Waive' }))
    await within(screen.getByRole('dialog')).findByRole('alert')

    rerender(tree([billedCharge]))
    expect(waiveBtn.isConnected).toBe(false)

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(chargesList)
      expect(document.activeElement).not.toBe(document.body)
    })
  })
})

// Row 420 (review finding 1): the order page's Cancellation card passes each charge (with its waivedCause)
// through waivedText so a split leg charge waived by the app never says "Waived by —: (text erased)".
describe('CancellationCard restaurant charges: split leg waived by the app (row 420, finding 1)', () => {
  // 10:00 UTC in December is 12:00 Athens time (UTC+2).
  const waivedAt = '2026-12-21T10:00:00Z'
  const whenEn = formatDateTime(waivedAt, 'en')
  const whenEl = formatDateTime(waivedAt, 'el')

  const adminLegEndedCanPutBack: DeliveryChargeAdmin = {
    id: 'ch-leg-ended-can-put-back',
    reason: 'SPLIT_LEG',
    amount: 450,
    currencyCode: 'EUR',
    createdAt: '2026-12-20T09:30:00Z',
    waivedAt,
    waivedCause: 'LEG_ENDED',
    waivedByLabel: null,
    waiveReason: null,
    bill: null,
    putBackRefusal: null,
  }

  const adminLegEndedRefused: DeliveryChargeAdmin = {
    ...adminLegEndedCanPutBack,
    id: 'ch-leg-ended-refused',
    amount: 350,
    createdAt: '2026-12-20T09:35:00Z',
    putBackRefusal: 'CHARGE_PUT_BACK_TOO_LATE',
  }

  // Server sends no id, waiveReason, bill, or putBackRefusal to a dispatcher, only waivedCause.
  const dispatcherLegEnded: DeliveryChargeAdmin = {
    reason: 'SPLIT_LEG',
    amount: 450,
    currencyCode: 'EUR',
    createdAt: '2026-12-20T09:30:00Z',
    waivedAt,
    waivedCause: 'LEG_ENDED',
    waivedByLabel: null,
  }

  it('shows a LEG_ENDED split leg charge as waived by the app with its time, crossed out, with no dash and no "text erased", in English and Greek', () => {
    server.answer = () => ok({ cancelledBy: 'RESTAURANT', blocked: null, choices: [], bill: null })

    const { unmount } = renderCard([adminLegEndedCanPutBack], { isAdmin: true, language: 'en' })
    const enItem = screen.getByRole('listitem')
    const enSummary = within(enItem).getByText(
      `${formatMoney(450, 'EUR', 'en')} (Extra rider: the order didn't fit the size it was sent as)`
    )
    expect(enSummary).toHaveClass('line-through')
    expect(enItem).toHaveTextContent(`Waived by the app, ${whenEn}: this leg ended with no rider to pay`)
    expect(enItem).not.toHaveTextContent('—')
    expect(enItem).not.toHaveTextContent('(text erased)')
    unmount()

    renderCard([adminLegEndedCanPutBack], { isAdmin: true, language: 'el' })
    const elItem = screen.getByRole('listitem')
    const elSummary = within(elItem).getByText(
      `${formatMoney(450, 'EUR', 'el')} (Επιπλέον διανομέας: η παραγγελία δεν χωρούσε στο μέγεθος που δηλώθηκε)`,
      // Keep the non-breaking space from Greek Intl currency formatting intact when matching.
      { normalizer: (text) => text }
    )
    expect(elSummary).toHaveClass('line-through')
    expect(elItem).toHaveTextContent(
      `Η χρέωση αναιρέθηκε από την εφαρμογή, ${whenEl}: δεν έμεινε διανομέας σε αυτό το σκέλος`
    )
    expect(elItem).not.toHaveTextContent('—')
    expect(elItem).not.toHaveTextContent('(το κείμενο διαγράφηκε)')
  })

  it('shows a dispatcher the same LEG_ENDED sentence in English and Greek with no buttons and no admin requests', () => {
    const { unmount } = renderCard([dispatcherLegEnded], { isAdmin: false, language: 'en' })
    const enCard = screen.getByRole('heading', { name: 'Cancellation' }).closest('.bg-card') as HTMLElement
    const enItem = within(enCard).getByRole('listitem')
    expect(within(enItem).getByText(/€4\.50/)).toHaveClass('line-through')
    expect(enItem).toHaveTextContent(`Waived by the app, ${whenEn}: this leg ended with no rider to pay`)
    expect(enItem).not.toHaveTextContent('—')
    expect(enItem).not.toHaveTextContent('(text erased)')
    expect(within(enCard).queryByRole('button')).toBeNull()
    expect(server.sent).toHaveLength(0)
    unmount()

    renderCard([dispatcherLegEnded], { isAdmin: false, language: 'el' })
    const elCard = screen.getByRole('heading', { name: 'Ακύρωση' }).closest('.bg-card') as HTMLElement
    const elItem = within(elCard).getByRole('listitem')
    expect(
      within(elItem).getByText(
        `${formatMoney(450, 'EUR', 'el')} (Επιπλέον διανομέας: η παραγγελία δεν χωρούσε στο μέγεθος που δηλώθηκε)`,
        { normalizer: (text) => text }
      )
    ).toHaveClass('line-through')
    expect(elItem).toHaveTextContent(
      `Η χρέωση αναιρέθηκε από την εφαρμογή, ${whenEl}: δεν έμεινε διανομέας σε αυτό το σκέλος`
    )
    expect(elItem).not.toHaveTextContent('—')
    expect(elItem).not.toHaveTextContent('(το κείμενο διαγράφηκε)')
    expect(within(elCard).queryByRole('button')).toBeNull()
    expect(server.sent).toHaveLength(0)
  })

  it('gives an admin Put back when putBackRefusal is null, none when it is a refusal or omitted, and submits put-back with trimmed reason', async () => {
    server.answer = (req) => {
      if (req.method === 'GET' && req.path.endsWith('/cancellation-correction')) {
        return ok({ cancelledBy: 'RESTAURANT', blocked: null, choices: [], bill: null })
      }
      if (req.method === 'POST' && req.path === '/api/admin/v1/partner-charges/ch-leg-ended-can-put-back/put-back') {
        return ok({ id: 'ch-leg-ended-can-put-back', waivedAt: null })
      }
      return ok({})
    }

    // Also include a charge where an older server omitted putBackRefusal (undefined): must not show Put back.
    const { putBackRefusal: _omitted, ...legEndedUnknownRefusal } = adminLegEndedCanPutBack
    const omittedRefusalCharge: DeliveryChargeAdmin = {
      ...legEndedUnknownRefusal,
      id: 'ch-leg-ended-unknown-refusal',
      amount: 250,
      createdAt: '2026-12-20T09:40:00Z',
    }

    renderCard([adminLegEndedCanPutBack, adminLegEndedRefused, omittedRefusalCharge], {
      isAdmin: true,
      language: 'en',
    })

    const [allowedItem, refusedItem, omittedRefusalItem] = screen.getAllByRole('listitem')
    if (!allowedItem || !refusedItem || !omittedRefusalItem) throw new Error('Expected 3 charge items')

    // Allowed LEG_ENDED charge: Put back button is shown.
    const putBackBtn = within(allowedItem).getByRole('button', { name: /Put back €4\.50/ })
    expect(putBackBtn).toBeInTheDocument()

    // Refused LEG_ENDED charge: crossed out with app-waived text, NO button.
    expect(within(refusedItem).getByText(/€3\.50/)).toHaveClass('line-through')
    expect(refusedItem).toHaveTextContent(`Waived by the app, ${whenEn}: this leg ended with no rider to pay`)
    expect(within(refusedItem).queryByRole('button')).toBeNull()

    // Omitted putBackRefusal: NO button.
    expect(within(omittedRefusalItem).queryByRole('button')).toBeNull()

    // Clicking Put back submits the trimmed reason to the charge's put-back endpoint.
    fireEvent.click(putBackBtn)
    fireEvent.change(screen.getByLabelText('Why (required)'), { target: { value: '  Restored on order page  ' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Put back' }))

    await waitFor(() => {
      expect(server.count('POST /api/admin/v1/partner-charges/ch-leg-ended-can-put-back/put-back')).toBe(1)
    })
    const post = server.sent.find((r) => r.method === 'POST')
    expect(post?.body).toEqual({ reason: 'Restored on order page' })
  })

  it('keeps the Put back dialog open with the server sentence when putting back a LEG_ENDED charge is refused', async () => {
    server.answer = (req) => {
      if (req.method === 'GET' && req.path.endsWith('/cancellation-correction')) {
        return ok({ cancelledBy: 'RESTAURANT', blocked: null, choices: [], bill: null })
      }
      if (req.method === 'POST' && req.path === '/api/admin/v1/partner-charges/ch-leg-ended-can-put-back/put-back') {
        return refused(409, 'CHARGE_PUT_BACK_TOO_LATE', '30 days have passed')
      }
      return ok({})
    }

    renderCard([adminLegEndedCanPutBack], { isAdmin: true, language: 'en' })

    fireEvent.click(screen.getByRole('button', { name: /Put back €4\.50/ }))
    const dialog = within(screen.getByRole('dialog'))
    const reasonInput = dialog.getByLabelText('Why (required)')
    fireEvent.change(reasonInput, { target: { value: 'Try to restore after 30 days' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Put back' }))

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'A waived charge can be put back for 30 days. They have passed.'
    )
    expect(reasonInput).toHaveValue('Try to restore after 30 days')
  })

  it('keeps ADMIN, CORRECTION, and missing-waivedCause charges reading as before in English and Greek', () => {
    server.answer = () => ok({ cancelledBy: 'RESTAURANT', blocked: null, choices: [], bill: null })

    const charges: DeliveryChargeAdmin[] = [
      // 0. Waived by an admin with a written reason.
      {
        id: 'ch-admin-reason',
        reason: 'WAITING',
        amount: 200,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:00:00Z',
        waivedAt,
        waivedCause: 'ADMIN',
        waivedByLabel: 'Maria P.',
        waiveReason: 'Kitchen delay was ours',
        bill: null,
        putBackRefusal: null,
      },
      // 1. Waived by a cancellation correction with erased reason.
      {
        id: 'ch-correction-erased',
        reason: 'CANCELLATION',
        amount: 500,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:05:00Z',
        waivedAt,
        waivedCause: 'CORRECTION',
        waivedByLabel: 'Nikos K.',
        waiveReason: null,
        bill: null,
        putBackRefusal: 'CHARGE_FOLLOWS_CANCELLATION',
      },
      // 2. ADMIN with null name and null reason: must still show dash and erased, never "Waived by the app".
      {
        id: 'ch-admin-nulls',
        reason: 'SPLIT_LEG',
        amount: 300,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:10:00Z',
        waivedAt,
        waivedCause: 'ADMIN',
        waivedByLabel: null,
        waiveReason: null,
        bill: null,
        putBackRefusal: null,
      },
      // 3. Older server sends no waivedCause property at all.
      {
        id: 'ch-old-omitted',
        reason: 'REMOVAL',
        amount: 350,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:15:00Z',
        waivedAt,
        waivedByLabel: 'Eleni D.',
        waiveReason: 'Before row 420',
        bill: null,
        putBackRefusal: null,
      },
      // 4. Server sends waivedCause: null with null name and reason: must not masquerade as LEG_ENDED.
      {
        id: 'ch-old-null',
        reason: 'SPLIT_LEG',
        amount: 400,
        currencyCode: 'EUR',
        createdAt: '2026-12-20T09:20:00Z',
        waivedAt,
        waivedCause: null,
        waivedByLabel: null,
        waiveReason: null,
        bill: null,
        putBackRefusal: null,
      },
    ]

    const { unmount } = renderCard(charges, { isAdmin: true, language: 'en' })
    const enItems = screen.getAllByRole('listitem')
    expect(enItems).toHaveLength(5)
    expect(enItems[0]).toHaveTextContent(`Waived by Maria P., ${whenEn}: Kitchen delay was ours`)
    expect(enItems[1]).toHaveTextContent(`Waived by Nikos K., ${whenEn}: (text erased)`)
    expect(enItems[2]).toHaveTextContent(`Waived by —, ${whenEn}: (text erased)`)
    expect(enItems[3]).toHaveTextContent(`Waived by Eleni D., ${whenEn}: Before row 420`)
    expect(enItems[4]).toHaveTextContent(`Waived by —, ${whenEn}: (text erased)`)
    for (const item of enItems) {
      expect(item).not.toHaveTextContent('Waived by the app')
    }
    unmount()

    renderCard(charges, { isAdmin: true, language: 'el' })
    const elItems = screen.getAllByRole('listitem')
    expect(elItems).toHaveLength(5)
    expect(elItems[0]).toHaveTextContent(`Η χρέωση αναιρέθηκε από Maria P., ${whenEl}: Kitchen delay was ours`)
    expect(elItems[1]).toHaveTextContent(`Η χρέωση αναιρέθηκε από Nikos K., ${whenEl}: (το κείμενο διαγράφηκε)`)
    expect(elItems[2]).toHaveTextContent(`Η χρέωση αναιρέθηκε από —, ${whenEl}: (το κείμενο διαγράφηκε)`)
    expect(elItems[3]).toHaveTextContent(`Η χρέωση αναιρέθηκε από Eleni D., ${whenEl}: Before row 420`)
    expect(elItems[4]).toHaveTextContent(`Η χρέωση αναιρέθηκε από —, ${whenEl}: (το κείμενο διαγράφηκε)`)
    for (const item of elItems) {
      expect(item).not.toHaveTextContent('από την εφαρμογή')
    }
  })

  it('for a dispatcher reading a charge from a server without waivedCause, omits the reason without showing "text erased" or app-waived wording', () => {
    const olderServerDispatcherCharge: DeliveryChargeAdmin = {
      reason: 'SPLIT_LEG',
      amount: 400,
      currencyCode: 'EUR',
      createdAt: '2026-12-20T09:20:00Z',
      waivedAt,
      waivedByLabel: 'Eleni D.',
    }

    renderCard([olderServerDispatcherCharge], { isAdmin: false, language: 'en' })
    const item = screen.getByRole('listitem')
    expect(item).toHaveTextContent(`Waived by Eleni D., ${whenEn}`)
    expect(item).not.toHaveTextContent('(text erased)')
    expect(item).not.toHaveTextContent('Waived by the app')
  })
})
