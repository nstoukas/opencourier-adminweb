// One full row and one empty answer for each of the twelve lists (spec 0099).
import type { ComponentType } from 'react'
import OrdersPage from '../pages/deliveries'
import CouriersPage from '../pages/couriers'
import PartnersPage from '../pages/partners'
import SosPage from '../pages/sos'
import ProductReportsPage from '../pages/product-reports'
import AddressNotesPage from '../pages/address-notes'
import { ReviewsPage } from '../modules/reviews/ReviewsPage'
import { ComplaintsPage } from '../modules/complaints/ComplaintsPage'
import { SplitRequestsPage } from '../modules/split-requests/SplitRequestsPage'
import { DataRequestsPage } from '../modules/privacy/requests/DataRequestsPage'
import { TimeWorkedPage } from '../modules/time-worked/TimeWorkedPage'
import { ChargesOverviewPage } from '../modules/charges/ChargesOverviewPage'

type Page<Row> = {
  data: Row[]
  pagination: { totalItems: number; totalPages: number; currentPage: number; perPage: number }
}
type Fixture = Record<string, unknown>

export const paged = <Row,>(data: Row[], totalItems: number = data.length): Page<Row> => ({
  data,
  pagination: { totalItems, totalPages: Math.ceil(totalItems / 10), currentPage: 1, perPage: 10 },
})

export const delivery = (over: Fixture = {}): Fixture => ({
  id: 'del-aaaaaa-111111',
  orderReference: 'ORD-1',
  status: 'ASSIGNING_COURIER',
  courierId: null,
  matchedCourierId: 'c1',
  matchedCourierName: 'Ana Papadopoulou',
  offeredAt: new Date('2026-12-23T18:12:00Z'),
  offerExpiresAt: new Date('2026-12-23T18:20:00Z'),
  waitingForCourierSince: null,
  partnerId: 'p1',
  pickupBusinessName: 'Iasonos Grill',
  dropoffName: 'Giannis S.',
  totalCost: 1550,
  currencyCode: 'EUR',
  boxSize: 'MEDIUM',
  boxUnits: 50,
  boxSizeAssumed: true,
  legNumber: 1,
  legCount: 2,
  createdAt: new Date('2026-12-23T16:00:00Z'),
  ...over,
})

export const courier = (over: Fixture = {}): Fixture => ({
  id: 'c1',
  firstName: 'Ana',
  lastName: 'Papadopoulou',
  phoneNumber: '+306912345678',
  status: 'ONLINE',
  deliverySetting: 'AUTO_ACCEPT',
  createdAt: new Date('2026-03-10T10:00:00Z'),
  ...over,
})

export const partner = (over: Fixture = {}): Fixture => ({
  id: 'p1',
  name: 'Souvlaki Bar',
  phoneNumber: '+302421012345',
  email: 'bar@example.test',
  pickupAddress: { formattedAddress: 'Iasonos 1, 38221 Volos' },
  createdAt: new Date('2026-04-10T10:00:00Z'),
  ...over,
})

export const sos = (over: Fixture = {}): Fixture => ({
  id: 'sos-1',
  state: 'CLOSED',
  courier: { id: 'c-3', firstName: 'Dimitra', lastName: 'Kosta' },
  deliveryId: null,
  startedAt: '2026-12-23T06:00:00.000Z',
  createdAt: '2026-12-23T06:00:00.000Z',
  safeAt: null,
  falseAlarmAt: '2026-12-23T06:10:00.000Z',
  closedAt: '2026-12-23T06:15:00.000Z',
  closedBy: { id: 'u1', username: 'admin_petros', email: 'petros@example.test' },
  outcome: 'FALSE_ALARM',
  note: 'Phone pressed in a pocket',
  pointsDeletedAt: null,
  ...over,
})

export const review = (over: Fixture = {}): Fixture => ({
  id: 'req-1',
  topic: 'PAY',
  note: 'I was underpaid for the wait.',
  status: 'OPEN',
  createdAt: '2026-12-20T08:00:00Z',
  dueAt: '2026-12-27T08:00:00Z',
  overdue: false,
  outcome: null,
  answer: null,
  answeredAt: null,
  withdrawnAt: null,
  correctionCents: null,
  correctionCurrency: null,
  courierId: 'c-101',
  courierName: 'Nikos Arvanitis',
  answeredBy: null,
  delivery: { id: 'deliv-101', pickupName: 'Souvlaki Bar', createdAt: '2026-12-19T07:30:00Z' },
  ...over,
})

export const complaint = (over: Fixture = {}): Fixture => ({
  id: 'cmp-1',
  delivery: { id: 'del-101', pickupName: 'Souvlaki Bar', createdAt: '2026-12-20T10:00:00Z' },
  filedBy: 'RIDER',
  filerName: 'Manolis Rider',
  about: 'RESTAURANT',
  aboutCourierName: null,
  aboutCourierDeactivated: false,
  category: 'LONG_WAIT',
  text: 'Waited 40 minutes.',
  status: 'OPEN',
  createdAt: '2026-12-20T10:45:00Z',
  finding: null,
  ...over,
})

export const split = (over: Fixture = {}): Fixture => ({
  id: 'split-1',
  deliveryId: 'delivery-abcdef123456',
  courierId: 'rider-1',
  courierName: 'Nikos Rider',
  restaurantName: 'Volos Test Kitchen',
  orderReference: 'ORDER-77',
  currentBoxSize: 'LARGE',
  legNumber: 1,
  legCount: 2,
  proposedLegs: [{ boxSize: 'LARGE' }, { boxSize: 'SMALL' }],
  createdAt: '2026-12-23T18:00:00.000Z',
  waitedMinutes: 6,
  leaveFrom: '2026-12-23T18:30:00.000Z',
  ...over,
})

export const report = (over: Fixture = {}): Fixture => ({
  id: 'rep-1',
  deliveryId: 'del-bbbbbb-222222',
  kind: 'WRONG_ITEM',
  source: 'COURIER',
  reporterEmail: 'rider@example.test',
  itemName: 'Burger',
  note: 'The wrong burger',
  resolvedAt: null,
  resolution: null,
  createdAt: new Date('2026-12-20T10:00:00Z'),
  ...over,
})

export const note = (over: Fixture = {}): Fixture => ({
  id: 'note-1',
  note: 'Gate code is at the side door',
  latitude: 39.364,
  longitude: 22.948,
  address: 'Iasonos 40',
  actor: 'COURIER',
  authorCourierId: 'c-1',
  authorName: 'Kostas',
  upvotes: 3,
  flags: [{ id: 'f-1', reason: 'Out of date', createdAt: '2026-12-20T10:00:00Z' }],
  createdAt: '2026-12-10T10:00:00Z',
  updatedAt: '2026-12-10T10:00:00Z',
  lastConfirmedAt: '2026-12-18T10:00:00Z',
  ...over,
})

export const dataRequest = (over: Fixture = {}): Fixture => ({
  id: 'dr-1',
  kind: 'ERASURE',
  status: 'OPEN',
  subjectKind: 'RIDER',
  subjectName: 'Maria Papa',
  courierId: 'c-1',
  partnerId: null,
  phone: null,
  dueAt: '2026-12-30T21:59:59.000Z',
  receivedAt: '2026-12-01T08:00:00.000Z',
  outcome: null,
  closedAt: null,
  closedBy: null,
  createdAt: '2026-12-01T08:00:00.000Z',
  ...over,
})

export const timeRow = (over: Fixture = {}): Fixture => ({
  period: '2026-12-19',
  riderCount: 5,
  workSeconds: 18000,
  jobSeconds: 10800,
  paidWaitSeconds: 1800,
  unpaidSeconds: 5400,
  moneyCents: 6500,
  unlinkedMoneyCents: 500,
  centsPerHour: 1200,
  ...over,
})

export const restaurantCharge = (over: Fixture = {}): Fixture => ({
  partnerId: 'p1',
  partnerName: 'Global Bistro',
  count: 3,
  totals: [
    { currencyCode: 'EUR', charged: 3500, billed: 1500, unbilled: 2000 },
    { currencyCode: 'USD', charged: 5000, billed: 2000, unbilled: 3000 },
  ],
  ...over,
})

export const chargeMonth = (restaurants: unknown[]): Fixture => ({ restaurants, charges: [], earlierUnbilled: [] })

/** Answers that let every page draw its surroundings, whatever its list does. */
export const AROUND: Record<string, () => unknown> = {
  'config.getInstanceConfig': () => ({ currency: 'EUR', reviewCorrectionMaxCents: 1000 }),
  'partners.getPartners': () => paged([partner()]),
  'couriers.getManyCouriers': () => paged([courier()]),
  'sos.current': () => [],
  'sos.closed': () => paged([]),
  'addressNotes.flagged': () => [],
}

export type ListUnderTest = {
  name: string
  Page: ComponentType<any>
  /** The SDK call that brings the list. */
  call: string
  full: () => unknown
  empty: () => unknown
  /** Translation keys of the page's own sentences. */
  failed: string
  none: string
  noneValues?: Record<string, string>
}

export const LISTS: ListUnderTest[] = [
  { name: 'Deliveries', Page: OrdersPage, call: 'deliveries.getDeliveries', full: () => paged([delivery()]), empty: () => paged([]), failed: 'deliveries.list.loadFailed', none: 'deliveries.list.empty' },
  { name: 'Couriers', Page: CouriersPage, call: 'couriers.getManyCouriers', full: () => paged([courier()]), empty: () => paged([]), failed: 'couriers.list.loadFailed', none: 'couriers.list.empty' },
  { name: 'Restaurants', Page: PartnersPage, call: 'partners.getPartners', full: () => paged([partner()]), empty: () => paged([]), failed: 'partners.list.loadFailed', none: 'partners.list.empty' },
  { name: 'SOS open', Page: SosPage, call: 'sos.current', full: () => [sos({ id: 'sos-open', state: 'ACTIVE', closedAt: null, closedBy: null, outcome: null })], empty: () => [], failed: 'sos.list.unreachable', none: 'sos.list.none' },
  { name: 'SOS closed', Page: SosPage, call: 'sos.closed', full: () => paged([sos()]), empty: () => paged([]), failed: 'sos.list.closedFailed', none: 'sos.list.noneClosed' },
  { name: 'Reviews', Page: ReviewsPage, call: 'reviewRequests.list', full: () => paged([review()]), empty: () => paged([]), failed: 'reviews.list.loadFailed', none: 'reviews.list.noneOpen' },
  { name: 'Complaints', Page: ComplaintsPage, call: 'complaints.list', full: () => paged([complaint()]), empty: () => paged([]), failed: 'complaints.list.loadFailed', none: 'complaints.list.empty' },
  { name: 'Split requests', Page: SplitRequestsPage, call: 'splitRequests.list', full: () => [split()], empty: () => [], failed: 'splitRequests.loadFailed', none: 'splitRequests.empty' },
  { name: 'Product reports', Page: ProductReportsPage, call: 'deliveries.getProductReports', full: () => paged([report()]), empty: () => paged([]), failed: 'productReports.page.loadFailed', none: 'productReports.page.none' },
  { name: 'Address notes (flagged)', Page: AddressNotesPage, call: 'addressNotes.flagged', full: () => [note()], empty: () => [], failed: 'addressNotes.page.flaggedFailed', none: 'addressNotes.page.noFlagged' },
  { name: 'Data requests', Page: DataRequestsPage, call: 'dataRequests.list', full: () => ({ data: [dataRequest()], total: 1 }), empty: () => ({ data: [], total: 0 }), failed: 'privacy.requests.loadFailed', none: 'privacy.requests.empty.OPEN' },
  { name: 'Time worked', Page: TimeWorkedPage, call: 'timeWorked.totals', full: () => ({ currencyCode: 'EUR', rows: [timeRow()] }), empty: () => ({ currencyCode: 'EUR', rows: [] }), failed: 'timeWorked.page.loadFailed', none: 'timeWorked.page.noDays' },
  { name: 'Charges', Page: ChargesOverviewPage, call: 'partnerCharges.month', full: () => chargeMonth([restaurantCharge()]), empty: () => chargeMonth([]), failed: 'charges.loadFailed', none: 'charges.noChargesIn', noneValues: { month: 'December 2026' } },
]
