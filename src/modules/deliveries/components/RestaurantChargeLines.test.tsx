// Spec 0110 (AC-4, AC-6, AC-7, AC-13, AC-15): CancellationCard + RestaurantChargeLines over the real Redux store,
// RTK Query and BackendAdminSdk (only fetch and next/link are faked).
import React from 'react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Toaster } from '@/admin-web-components'
import type { DeliveryAdminDto, DeliveryChargeAdmin } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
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
