import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { PartnerCustomersCard } from './PartnerCustomersCard'
import { createI18n } from '@/i18n/createI18n'
import { api } from '@/api'
import { authSlice } from '@/modules/auth/slices/authSlice'

// Row 245: a saved customer no order has used yet has lastUsedAt null, and the Customers card
// must read it as "not used yet" (Greek «αχρησιμοποίητος», the same words as request-web), never as
// a time. These tests run the app's own path: the backend's JSON goes through the hand edited SDK,
// the RTK Query endpoint and the card. date-fns is NOT mocked here (the older card test mocks it),
// so a null turned into new Date(null) would show a real "almost 57 years ago".

// Next rewrites `import { formatDistanceToNow } from 'date-fns'` to the default import of
// 'date-fns/formatDistanceToNow' (its built in modularizeImports). The browser gets date-fns's .mjs,
// which has that default; Jest gets the CommonJS file, which does not. This hands Jest the REAL
// function as the default, so the words below are date-fns's own, not a stub.
jest.mock('date-fns/formatDistanceToNow', () => {
  const actual = jest.requireActual('date-fns/formatDistanceToNow')
  return { __esModule: true, ...actual, default: actual.formatDistanceToNow }
})

// Every SDK the app builds answers from this fake fetch, so the test controls the backend's JSON.
const mockFetch = jest.fn()
jest.mock('../../../api', () => {
  const actual = jest.requireActual('../../../api')
  return {
    ...actual,
    prepareAdminSdk: (accessToken: string) =>
      new (jest.requireActual('../../../backend-admin-sdk').BackendAdminSdk)({
        basePath: 'http://localhost:3000',
        accessToken: () => accessToken,
        fetchApi: (...args: unknown[]) => mockFetch(...args),
      }),
  }
})

jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: jest.fn() }) }
})

function jsonResponse(body: unknown): Response {
  return {
    status: 200,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone() {
      return this
    },
  } as unknown as Response
}

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000

// A customer as the backend's SavedCustomerDto sends it.
function backendCustomer(id: string, name: string, lastUsedAt: string | null | undefined) {
  const customer: Record<string, unknown> = {
    id,
    name,
    phone: `+30691${id.replace(/\D/g, '').padStart(7, '0')}`,
    notes: null,
    addressLine1: 'Iasonos 10',
    addressLine2: null,
    city: 'Volos',
    zipCode: '38221',
    latitude: 39.362,
    longitude: 22.942,
    formattedAddress: `Iasonos 10, Volos (${name})`,
    createdAt: new Date(Date.now() - TWO_DAYS_MS).toISOString(),
    updatedAt: new Date(Date.now() - TWO_DAYS_MS).toISOString(),
  }
  // undefined = the field left out of the JSON altogether.
  if (lastUsedAt !== undefined) customer.lastUsedAt = lastUsedAt
  return customer
}

function setupStore() {
  return configureStore({
    reducer: {
      [api.reducerPath]: api.reducer,
      [authSlice.name]: authSlice.reducer,
    },
    middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }).concat(api.middleware),
    preloadedState: { auth: { accessToken: 'admin-token' } } as never,
  })
}

function renderCard(language: 'en' | 'el') {
  return render(
    <Provider store={setupStore()}>
      <I18nextProvider i18n={createI18n(language)}>
        <PartnerCustomersCard partnerId="partner-1" restaurantName="Volos Test Kitchen" />
      </I18nextProvider>
    </Provider>,
  )
}

// The table row that holds a customer's name, and its "last used" line: since row 395 the second line of the address
// cell, not a column of its own.
async function lastUsedCell(name: string) {
  const nameCell = await screen.findByText(name)
  const row = nameCell.closest('tr') as HTMLElement
  return (within(row).getAllByRole('cell')[1] as HTMLElement).lastElementChild?.lastElementChild as HTMLElement
}

describe('PartnerCustomersCard, a customer never used (row 245)', () => {
  const usedAt = () => new Date(Date.now() - TWO_DAYS_MS).toISOString()

  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('reads the list through the app path and asks the admin route for this restaurant', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ items: [backendCustomer('c-1', 'Eleni New', null)], total: 1 }))
    renderCard('en')
    await lastUsedCell('Eleni New')
    expect(String(mockFetch.mock.calls[0][0])).toContain('/api/admin/v1/partners/partner-1/customers')
  })

  describe('point 1: lastUsedAt null reads "not used yet", never a time', () => {
    it('English: says "not used yet", with no <time> and no "years ago"', async () => {
      mockFetch.mockResolvedValue(jsonResponse({ items: [backendCustomer('c-1', 'Eleni New', null)], total: 1 }))
      renderCard('en')
      const cell = await lastUsedCell('Eleni New')
      expect(cell).toHaveTextContent(/^not used yet$/)
      expect(cell.querySelector('time')).toBeNull()
      expect(document.body.textContent).not.toMatch(/years ago|1970/)
    })

    it('Greek: says «αχρησιμοποίητος», with no <time> and no «χρόνια πριν»', async () => {
      mockFetch.mockResolvedValue(jsonResponse({ items: [backendCustomer('c-1', 'Eleni New', null)], total: 1 }))
      renderCard('el')
      const cell = await lastUsedCell('Eleni New')
      expect(cell).toHaveTextContent(/^αχρησιμοποίητος$/)
      expect(cell.querySelector('time')).toBeNull()
      expect(document.body.textContent).not.toMatch(/χρόνια|1970/)
    })
  })

  describe('point 2: a customer an order has used still shows when, inside <time>', () => {
    it('English: "2 days ago" in <time dateTime> with the server ISO time, beside a never used one', async () => {
      const iso = usedAt()
      mockFetch.mockResolvedValue(
        jsonResponse({
          items: [backendCustomer('c-1', 'Eleni New', null), backendCustomer('c-2', 'Nikos Regular', iso)],
          total: 2,
        }),
      )
      renderCard('en')
      const usedCell = await lastUsedCell('Nikos Regular')
      const time = usedCell.querySelector('time')
      expect(time).not.toBeNull()
      expect(time).toHaveAttribute('dateTime', iso)
      expect(time).toHaveTextContent(/^2 days ago$/)
      expect(usedCell).not.toHaveTextContent('not used yet')
      expect(await lastUsedCell('Eleni New')).toHaveTextContent(/^not used yet$/)
    })

    it('Greek: «2 ημέρες πριν» in <time dateTime>, beside «αχρησιμοποίητος»', async () => {
      const iso = usedAt()
      mockFetch.mockResolvedValue(
        jsonResponse({
          items: [backendCustomer('c-1', 'Eleni New', null), backendCustomer('c-2', 'Nikos Regular', iso)],
          total: 2,
        }),
      )
      renderCard('el')
      const usedCell = await lastUsedCell('Nikos Regular')
      const time = usedCell.querySelector('time')
      expect(time).toHaveAttribute('dateTime', iso)
      expect(time).toHaveTextContent(/^2 ημέρες πριν$/)
      expect(usedCell).not.toHaveTextContent('αχρησιμοποίητος')
      expect(await lastUsedCell('Eleni New')).toHaveTextContent(/^αχρησιμοποίητος$/)
    })
  })

  describe('point 3: a lastUsedAt the JSON leaves out is read as never used, not as a broken date', () => {
    it('English: a customer with no lastUsedAt field reads "not used yet"', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ items: [backendCustomer('c-1', 'Eleni New', undefined)], total: 1 }),
      )
      renderCard('en')
      const cell = await lastUsedCell('Eleni New')
      expect(cell).toHaveTextContent(/^not used yet$/)
      expect(cell.querySelector('time')).toBeNull()
    })
  })

  describe('point 5: the card keeps the order the backend sends (ruling: the backend sorts on last use, or the day added)', () => {
    it('shows the rows in the server order, a never used customer between used ones, not moved to either end', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({
          items: [
            backendCustomer('c-1', 'Anna Recent', new Date(Date.now() - 60 * 60 * 1000).toISOString()),
            backendCustomer('c-2', 'Eleni New', null),
            backendCustomer('c-3', 'Nikos Older', usedAt()),
          ],
          total: 3,
        }),
      )
      renderCard('en')
      await screen.findByText('Eleni New')
      const names = screen
        .getAllByRole('row')
        .slice(1)
        // The first cell holds the name and, under it, the phone (row 395).
        .map((row) => within(row).getAllByRole('cell')[0]?.lastElementChild?.firstElementChild?.textContent)
      expect(names).toEqual(['Anna Recent', 'Eleni New', 'Nikos Older'])
    })
  })
})
