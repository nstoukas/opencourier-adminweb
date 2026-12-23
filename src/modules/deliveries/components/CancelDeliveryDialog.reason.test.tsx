// Row 253 (adminweb half): the cancel dialog takes the admin's written reason, and that reason really
// leaves the browser. The review's blocker was a dialog that passed `reason` to a mutation that dropped
// it, so these tests never mock the hook: they render the real dialog against a real Redux store
// holding the real `deliveriesApi`, and the real hand edited SDK, and stop only at `fetch` (the network
// edge). What reaches `fetch` is what the backend would receive.
import React from 'react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { configureStore } from '@reduxjs/toolkit'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CancelDeliveryDialog, CANCEL_REASON_MAX_LENGTH } from './CancelDeliveryDialog'
import { deliveriesApi } from '@/api/deliveriesApi'
import { authSlice } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'

// A stand in for the browser's Response: just what the SDK and its middleware read.
function jsonResponse(body: unknown, status = 200): Response {
  const response = {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get: (header: string) => (header.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone: () => response,
  }
  return response as unknown as Response
}

// The answer the backend gives a successful cancel: the delivery, now CANCELED.
const cancelledAnswer = {
  id: 'del-253',
  status: 'CANCELED',
  pickupReadyAt: '2026-12-13T10:00:00.000Z',
  pickupDeadlineAt: '2026-12-13T10:30:00.000Z',
  dropoffReadyAt: '2026-12-13T10:15:00.000Z',
  dropoffEta: null,
  dropoffDeadlineAt: '2026-12-13T10:45:00.000Z',
  createdAt: '2026-12-13T09:55:00.000Z',
}

const heldDelivery = {
  id: 'del-253',
  status: 'DISPATCHED',
  courierId: 'c1',
  currencyCode: 'EUR',
} as DeliveryAdminDto

function setupStore() {
  return configureStore({
    reducer: {
      [deliveriesApi.reducerPath]: deliveriesApi.reducer,
      [authSlice.name]: authSlice.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(deliveriesApi.middleware),
    preloadedState: { auth: { accessToken: 'admin-token' } } as never,
  })
}

function renderDialog(language: 'en' | 'el' = 'en') {
  const i18n = createI18n(language)
  return render(
    <Provider store={setupStore()}>
      <I18nextProvider i18n={i18n}>
        <CancelDeliveryDialog delivery={heldDelivery} />
      </I18nextProvider>
    </Provider>
  )
}

// The submit-event calls that reached the network, with their parsed JSON bodies.
function submitCalls(fetchMock: jest.Mock) {
  return fetchMock.mock.calls
    .filter(([url]) => String(url).includes('/submit-event'))
    .map(([url, init]) => ({ url: String(url), init: init as RequestInit, body: JSON.parse(String(init.body)) }))
}

describe('CancelDeliveryDialog: the written reason (row 253)', () => {
  const originalFetch = global.fetch
  let fetchMock: jest.Mock

  beforeEach(() => {
    fetchMock = jest.fn().mockResolvedValue(jsonResponse(cancelledAnswer))
    global.fetch = fetchMock as unknown as typeof fetch
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  describe('the reason box, in both languages', () => {
    it('shows an optional reason box labelled in English, with the timeline hint and the 300 character limit', async () => {
      renderDialog('en')
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))

      const box = await screen.findByRole('textbox', { name: 'Reason (optional)' })
      expect(box).toHaveAttribute('maxLength', '300')
      expect(CANCEL_REASON_MAX_LENGTH).toBe(300)
      expect(box).toHaveAccessibleDescription(
        'Kept on the delivery’s timeline as you write it. Up to 300 characters.'
      )
    })

    it('shows the same box in Greek: «Λόγος (προαιρετικά)» with its hint', async () => {
      renderDialog('el')
      fireEvent.click(screen.getByRole('button', { name: 'Ακύρωση παραγγελίας' }))

      const box = await screen.findByRole('textbox', { name: 'Λόγος (προαιρετικά)' })
      expect(box).toHaveAttribute('maxLength', '300')
      expect(box).toHaveAccessibleDescription(
        'Μένει στο ιστορικό της παραγγελίας όπως τον γράψετε. Έως 300 χαρακτήρες.'
      )
    })
  })

  describe('the request that reaches the network (review blocker)', () => {
    it('sends the typed reason, trimmed, in the submit-event body with eventType CANCELED and who asked', async () => {
      renderDialog('en')
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))
      fireEvent.click(await screen.findByRole('radio', { name: 'The restaurant' }))
      fireEvent.change(screen.getByRole('textbox', { name: 'Reason (optional)' }), {
        target: { value: '   Restaurant closed early, called at 21:40   ' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))

      await waitFor(() => expect(submitCalls(fetchMock)).toHaveLength(1))
      const [call] = submitCalls(fetchMock)
      expect(call?.url).toMatch(/\/api\/admin\/v1\/deliveries\/del-253\/submit-event$/)
      expect(call?.init.method).toBe('POST')
      expect((call?.init.headers as Record<string, string>)['Authorization']).toBe('Bearer admin-token')
      expect(call?.body).toEqual({
        deliveryId: 'del-253',
        eventType: 'CANCELED',
        cancelledBy: 'RESTAURANT',
        reason: 'Restaurant closed early, called at 21:40',
      })
      // The dialog closes only after unwrap() resolved, so the answer came back through the real SDK.
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Cancel delivery' })).toBeNull())
    })

    it('sends a reason with Greek letters and the default co-op choice as typed', async () => {
      renderDialog('el')
      fireEvent.click(screen.getByRole('button', { name: 'Ακύρωση παραγγελίας' }))
      fireEvent.change(await screen.findByRole('textbox', { name: 'Λόγος (προαιρετικά)' }), {
        target: { value: 'Ο πελάτης δεν απαντά' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Ακύρωση παραγγελίας' }))

      await waitFor(() => expect(submitCalls(fetchMock)).toHaveLength(1))
      expect(submitCalls(fetchMock)[0]?.body).toEqual({
        deliveryId: 'del-253',
        eventType: 'CANCELED',
        cancelledBy: 'COOP',
        reason: 'Ο πελάτης δεν απαντά',
      })
    })

    it('leaves the reason key out of the body when the box holds only spaces', async () => {
      renderDialog('en')
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))
      fireEvent.change(await screen.findByRole('textbox', { name: 'Reason (optional)' }), {
        target: { value: '    ' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))

      await waitFor(() => expect(submitCalls(fetchMock)).toHaveLength(1))
      const body = submitCalls(fetchMock)[0]?.body
      expect(body).toEqual({ deliveryId: 'del-253', eventType: 'CANCELED', cancelledBy: 'COOP' })
      expect(body).not.toHaveProperty('reason')
    })

    it('leaves the reason key out of the body when the box is left empty', async () => {
      renderDialog('en')
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))
      await screen.findByRole('textbox', { name: 'Reason (optional)' })
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))

      await waitFor(() => expect(submitCalls(fetchMock)).toHaveLength(1))
      expect(submitCalls(fetchMock)[0]?.body).not.toHaveProperty('reason')
    })
  })

  // Row 347, through the real store and SDK: the answer's own status decides, in Greek here.
  it('stays open and says in Greek that it was not cancelled when the answer is a delivered order', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ...cancelledAnswer, status: 'DROPPED_OFF' }))
    renderDialog('el')
    fireEvent.click(screen.getByRole('button', { name: 'Ακύρωση παραγγελίας' }))
    await screen.findByRole('textbox', { name: 'Λόγος (προαιρετικά)' })
    fireEvent.click(screen.getByRole('button', { name: 'Ακύρωση παραγγελίας' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Η παραγγελία δεν ακυρώθηκε, γιατί άλλαξε στο μεταξύ. Κλείστε το παράθυρο και δείτε την.'
    )
    expect(screen.getByRole('heading', { name: 'Ακύρωση παραγγελίας' })).toBeInTheDocument()
  })

  describe('reopening the dialog', () => {
    it('empties the reason box, so an old reason is never sent with a later cancel', async () => {
      renderDialog('en')
      const trigger = screen.getByRole('button', { name: 'Cancel delivery' })
      fireEvent.click(trigger)
      fireEvent.change(await screen.findByRole('textbox', { name: 'Reason (optional)' }), {
        target: { value: 'Typed, then changed my mind' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Keep it' }))
      await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Reason (optional)' })).toBeNull())

      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))
      const box = await screen.findByRole('textbox', { name: 'Reason (optional)' })
      expect(box).toHaveValue('')

      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))
      await waitFor(() => expect(submitCalls(fetchMock)).toHaveLength(1))
      expect(submitCalls(fetchMock)[0]?.body).not.toHaveProperty('reason')
    })
  })

  describe('the backend refusing a reason (ADMIN_REASON_ONLY_ON_CANCEL)', () => {
    const refusal = {
      error: true,
      result: {
        statusCode: 400,
        code: 'ADMIN_REASON_ONLY_ON_CANCEL',
        message: 'A written reason can only be sent with a cancel.',
      },
    }

    it('words the refusal in English inside the dialog', async () => {
      fetchMock.mockResolvedValue(jsonResponse(refusal, 400))
      renderDialog('en')
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))
      fireEvent.change(await screen.findByRole('textbox', { name: 'Reason (optional)' }), {
        target: { value: 'any' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('A written reason can only be sent with a cancel.')
    })

    it('words the refusal in Greek inside the dialog, from the code rather than the English message', async () => {
      fetchMock.mockResolvedValue(jsonResponse(refusal, 400))
      renderDialog('el')
      fireEvent.click(screen.getByRole('button', { name: 'Ακύρωση παραγγελίας' }))
      fireEvent.change(await screen.findByRole('textbox', { name: 'Λόγος (προαιρετικά)' }), {
        target: { value: 'κάτι' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Ακύρωση παραγγελίας' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Γραπτός λόγος στέλνεται μόνο με ακύρωση.')
    })
  })
})
