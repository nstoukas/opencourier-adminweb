// Spec 0078 (AC-7): the cases listed on a delivery's page whose words were erased: rider reports, removal requests and
// product reports. Each says "(text erased)" once, whatever number of texts it had (decision 46.50), and keeps its kind,
// its decision and its dates. The reports go through the SDK's own reader, which would silently drop a field it
// does not name.
import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { RemovalRequestAdminDto } from '@/backend-admin-sdk'
import { DeliveryIssueAdminDtoFromJSON } from '@/backend-admin-sdk/src/models/DeliveryIssueAdminDto'
import { ProductReportAdminDtoFromJSON } from '@/backend-admin-sdk/src/models/ProductReportAdminDto'
import { DeliveryIssues } from '@/modules/deliveries/components/DeliveryIssues'
import { DeliveryRemovalRequests } from '@/modules/deliveries/components/DeliveryRemovalRequests'
import { ProductReportRow } from '@/modules/product-reports/ProductReportRow'

const mockIssues = jest.fn()
const mockRemovals = jest.fn()
jest.mock('../api/deliveriesApi', () => ({
  useGetDeliveryIssuesQuery: () => mockIssues(),
  useResolveProductReportMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../api/removalRequestApi', () => ({ useGetDeliveryRemovalRequestsQuery: () => mockRemovals() }))

type Language = 'en' | 'el'
const ERASED = { en: '(text erased)', el: '(το κείμενο διαγράφηκε)' }
const ERASED_AT = '2026-12-16T02:40:00.000Z'
// What an older server's answer looks like: no `textErasedAt` at all.
type Case = Record<string, unknown>

const issue = (overrides: Case = {}): Case => ({
  id: 'issue-1',
  deliveryId: 'del-1',
  courierId: 'c-1',
  courierName: 'Katerina M.',
  reason: 'WRONG_ADDRESS',
  note: null,
  createdAt: '2024-11-09T10:00:00.000Z',
  handledAt: '2024-11-09T11:30:00.000Z',
  handledBy: { id: 'u-1', email: 'anna@coop.gr', username: null },
  textErasedAt: ERASED_AT,
  ...overrides,
})

const removal = (overrides: Case = {}): Case => ({
  id: 'removal-1',
  courierId: 'c-1',
  courierName: 'Katerina M.',
  label: 'Moped breakdown or accident',
  paidToRider: true,
  chargedToRestaurant: false,
  note: null,
  status: 'APPROVED',
  createdAt: '2024-11-09T10:00:00.000Z',
  decidedAt: '2024-11-09T11:30:00.000Z',
  decidedBy: { id: 'u-1', email: 'anna@coop.gr', username: null },
  decisionNote: null,
  payAmount: 250,
  payPolicy: 'FULL_COMPENSATION',
  afterPickup: false,
  settledAt: null,
  textErasedAt: ERASED_AT,
  ...overrides,
})

const product = (overrides: Case = {}): Case => ({
  id: 'report-1',
  deliveryId: 'del-1',
  kind: 'WRONG_ITEM',
  source: 'COURIER',
  reporterEmail: 'rider@example.com',
  itemName: 'Burger Deluxe',
  note: null,
  resolvedAt: '2024-11-09T11:30:00.000Z',
  resolution: null,
  createdAt: '2024-11-09T10:00:00.000Z',
  textErasedAt: ERASED_AT,
  ...overrides,
})

function show(node: React.ReactNode, testId: string, language: Language) {
  render(<I18nextProvider i18n={createI18n(language)}>{node}</I18nextProvider>)
  return screen.getByTestId(testId)
}

const KINDS = [
  {
    name: 'a rider report',
    base: issue,
    // What must still be read in each language.
    stays: { en: ['Katerina M.', 'anna@coop.gr'], el: ['Λάθος διεύθυνση', 'Katerina M.', 'anna@coop.gr'] },
    texts: { note: 'The bell has another name.' },
    row: (json: Case, language: Language) => {
      mockIssues.mockReturnValue({ data: [DeliveryIssueAdminDtoFromJSON(json)], isLoading: false, isError: false, error: null })
      return show(<DeliveryIssues deliveryId="del-1" />, 'delivery-issue-row', language)
    },
  },
  {
    name: 'a removal request',
    base: removal,
    stays: { en: ['Katerina M.', 'Approved'], el: ['Katerina M.', 'Εγκρίθηκε', 'Με αμοιβή'] },
    texts: { note: 'Engine died.', decisionNote: 'Take the bus home.' },
    row: (json: Case, language: Language) => {
      mockRemovals.mockReturnValue({ currentData: [json as unknown as RemovalRequestAdminDto], isError: false })
      return show(<DeliveryRemovalRequests deliveryId="del-1" />, 'removal-request-row', language)
    },
  },
  {
    name: 'a product report',
    base: product,
    stays: { en: ['Wrong item: Burger Deluxe', 'rider@example.com'], el: ['Burger Deluxe', 'rider@example.com'] },
    texts: { note: 'Got a vegan one.', resolution: 'Sent a new one.' },
    row: (json: Case, language: Language) =>
      show(<ProductReportRow report={ProductReportAdminDtoFromJSON(json)} />, 'product-report-row', language),
  },
]

describe.each(KINDS)('$name on a delivery (spec 0078, AC-7)', ({ base, stays, texts, row }) => {
  it.each(['en', 'el'] as const)('%s: says once that the words were erased, and keeps the rest', (language) => {
    const shown = row(base(), language)
    expect(shown.textContent?.split(ERASED[language])).toHaveLength(2)
    for (const words of stays[language]) expect(shown).toHaveTextContent(words)
    // Made 12:00 and closed 13:30 on Athens time.
    expect(shown).toHaveTextContent(/12:00/)
    expect(shown).toHaveTextContent(/13:30/)
    expect(shown.querySelector('button, textarea, input, img')).toBeNull()
  })

  it('a case nobody wrote anything on claims nothing', () => {
    expect(row(base({ textErasedAt: null }), 'en')).not.toHaveTextContent('(text erased)')
  })

  it('an older server without the field: every text shows as before', () => {
    const json = base(texts)
    delete json.textErasedAt
    const shown = row(json, 'en')
    for (const words of Object.values(texts)) expect(shown).toHaveTextContent(words)
    expect(shown).not.toHaveTextContent('(text erased)')
  })
})
