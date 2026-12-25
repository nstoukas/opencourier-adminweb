// Spec 0109 (AC-9, AC-10, AC-13): the dispatch board's row for money still unfinished.
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { DispatchAttentionRowDto } from '@/backend-admin-sdk'
import { DeliveryAdminDtoStatusEnum } from '@/backend-admin-sdk'
import { AttentionList } from './AttentionList'

// The other kinds' buttons ask the server; this file only needs their icons.
jest.mock('../deliveries/components/AssignCourierCell', () => ({ AssignCourierCell: () => null }))
jest.mock('../deliveries/components/WithdrawOfferDialog', () => ({ WithdrawOfferDialog: () => null }))
jest.mock('./RemovalRequestActions', () => ({
  ApproveRemovalButton: () => null,
  DeclineRemovalButton: () => null,
}))
jest.mock('../../api/deliveriesApi', () => ({
  useMarkDeliveryIssueHandledMutation: () => [jest.fn(), { isLoading: false }],
}))

const nowMs = new Date('2027-02-15T12:00:00.000Z').getTime()

function moneyRow(over: Partial<DispatchAttentionRowDto> = {}): DispatchAttentionRowDto {
  return {
    id: 'MONEY_UNFINISHED:del-1',
    kind: 'MONEY_UNFINISHED',
    // 3 days and 4 hours before "now".
    since: '2027-02-12T08:00:00.000Z',
    deliveryId: 'del-1',
    sosId: null,
    issueId: null,
    threadId: null,
    status: DeliveryAdminDtoStatusEnum.Canceled,
    courierId: 'c-1',
    orderReference: 'M1',
    restaurantName: 'Pizza Mia',
    riderName: 'Nikos P',
    customerLabel: 'Maria',
    detail: 'Stored English of the row',
    detailCode: 'PAY_OWED',
    detailParams: {},
    held: false,
    ...over,
  }
}

const show = (rows: DispatchAttentionRowDto[], language: 'en' | 'el' = 'en') =>
  render(
    <I18nextProvider i18n={createI18n(language)}>
      <AttentionList rows={rows} more={0} nowMs={nowMs} />
    </I18nextProvider>,
  )

describe('AttentionList, the money row (spec 0109)', () => {
  it.each([
    ['en', 'PAY_OWED', 'Pay still owed to the rider. The app keeps trying.'],
    ['en', 'PAY_OWED_STOPPED', 'Pay still owed to the rider. The app stopped trying, it needs fixing by hand.'],
    ['en', 'MONEY_RECORDS_UNFINISHED', 'Payment records unfinished. The app keeps trying.'],
    [
      'en',
      'MONEY_RECORDS_UNFINISHED_STOPPED',
      'Payment records unfinished. The app stopped trying, they need fixing by hand.',
    ],
    ['el', 'PAY_OWED', 'Οφείλεται ακόμα αμοιβή στον διανομέα. Η εφαρμογή συνεχίζει να προσπαθεί.'],
    [
      'el',
      'PAY_OWED_STOPPED',
      'Οφείλεται ακόμα αμοιβή στον διανομέα. Η εφαρμογή σταμάτησε να προσπαθεί, χρειάζεται διόρθωση με το χέρι.',
    ],
    ['el', 'MONEY_RECORDS_UNFINISHED', 'Οι εγγραφές πληρωμής δεν έχουν ολοκληρωθεί. Η εφαρμογή συνεχίζει να προσπαθεί.'],
    [
      'el',
      'MONEY_RECORDS_UNFINISHED_STOPPED',
      'Οι εγγραφές πληρωμής δεν έχουν ολοκληρωθεί. Η εφαρμογή σταμάτησε να προσπαθεί, χρειάζεται διόρθωση με το χέρι.',
    ],
  ] as const)('AC-13: in %s, %s reads as the spec writes it', (language, detailCode, words) => {
    show([moneyRow({ detailCode })], language)

    expect(screen.getByText(words, { exact: false })).toBeInTheDocument()
    expect(screen.queryByText(/Stored English of the row/)).toBeNull()
  })

  it.each([
    ['en', 'Running.'],
    ['el', 'Σε εξέλιξη.'],
  ] as const)('AC-9: in %s it is a yellow row, not a red one', (language, meaning) => {
    show([moneyRow()], language)

    expect(screen.getByText(meaning)).toBeInTheDocument()
    const icon = screen.getByTestId('attention-icon')
    expect(icon).toHaveClass('bg-warning-soft')
    expect(icon).not.toHaveClass('bg-destructive-soft')
    expect(screen.getByTestId('attention-row')).not.toHaveClass('bg-destructive')
  })

  it('AC-9: has an icon of its own, not the unknown kind’s nor another kind’s', () => {
    const kinds = [
      'MONEY_UNFINISHED',
      'A_KIND_FROM_THE_FUTURE',
      'SOS',
      'WAITING_FOR_RIDER',
      'OFFER_UNANSWERED',
      'RESTAURANT_LATE',
      'RIDER_REPORT',
      'REMOVAL_REQUEST',
      'UNREAD_MESSAGE',
    ]
    show(kinds.map((kind) => moneyRow({ id: kind, kind })))

    const [money, ...others] = screen.getAllByTestId('attention-icon').map((icon) => icon.innerHTML)
    expect(money).toContain('<svg')
    expect(others).toHaveLength(kinds.length - 1)
    for (const other of others) expect(other).not.toBe(money)
  })

  it.each([
    ['en', 'Open'],
    ['el', 'Άνοιγμα'],
  ] as const)('AC-9: in %s it offers one button, Open, which goes to the order', (language, open) => {
    show([moneyRow()], language)

    const row = screen.getByTestId('attention-row')
    expect(within(row).getByRole('link', { name: open })).toHaveAttribute('href', '/deliveries/del-1')
    expect(within(row).queryByRole('button')).toBeNull()
  })

  it.each([
    ['en', ' · 3 d 4 h'],
    ['el', ' · 3 ημ. 4 ώρ.'],
  ] as const)('AC-10: in %s it says its age in days', (language, age) => {
    show([moneyRow()], language)

    expect(screen.getByTestId('attention-row').textContent).toContain(age)
  })

  it('AC-10: a 40 day old row is still drawn, with its age', () => {
    show([moneyRow({ since: '2027-01-06T12:00:00.000Z', detailCode: 'PAY_OWED_STOPPED' })])

    expect(screen.getByTestId('attention-row').textContent).toContain('40 d 0 h')
  })

  it('AC-13: shows the order, the sentence, the age and Open, and no amount', () => {
    show([moneyRow()])

    expect(screen.getByTestId('attention-row').textContent).toBe(
      'Running.#M1 · Pay still owed to the rider. The app keeps trying. · 3 d 4 hOpen',
    )
  })
})
