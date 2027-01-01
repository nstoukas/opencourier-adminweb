import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { WaitChargesCard } from './WaitChargesCard'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { formatDateTime } from '../../../i18n/format'

// Base delivery object matching DeliveryAdminDto minimal structure
const baseDelivery = {
  id: 'del-wait-1',
  currencyCode: 'EUR',
} as DeliveryAdminDto

describe('WaitChargesCard component (spec 0033, AC-10, decision 23.20)', () => {
  it('renders nothing when waitCharges is undefined', () => {
    const { container } = render(
      <WaitChargesCard delivery={{ ...baseDelivery, waitCharges: undefined }} />
    )
    expect(container.firstChild).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Restaurant delay charges' })).toBeNull()
  })

  it('renders nothing when waitCharges is an empty list', () => {
    const { container } = render(
      <WaitChargesCard delivery={{ ...baseDelivery, waitCharges: [] }} />
    )
    expect(container.firstChild).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Restaurant delay charges' })).toBeNull()
  })

  it('renders card title and shows each charge amount and formatted time for a single charge', () => {
    const chargeTime = '2026-11-09T10:30:00.000Z'
    const delivery = {
      ...baseDelivery,
      waitCharges: [
        {
          amount: 150, // 150 cents = €1.50
          currencyCode: 'EUR',
          createdAt: chargeTime,
        },
      ],
    } as DeliveryAdminDto

    render(<WaitChargesCard delivery={delivery} />)

    expect(screen.getByRole('heading', { name: 'Restaurant delay charges' })).toBeInTheDocument()
    expect(screen.getByText('€1.50')).toBeInTheDocument()
    expect(screen.getByText(formatDateTime(chargeTime, 'en'))).toBeInTheDocument()
  })

  it('shows each charge amount and timestamp when there are multiple wait charges', () => {
    const time1 = '2026-11-09T10:15:00.000Z'
    const time2 = '2026-11-09T11:45:00.000Z'
    const delivery = {
      ...baseDelivery,
      waitCharges: [
        {
          amount: 200, // €2.00
          currencyCode: 'EUR',
          createdAt: time1,
        },
        {
          amount: 80, // €0.80
          currencyCode: 'EUR',
          createdAt: time2,
        },
      ],
    } as DeliveryAdminDto

    render(<WaitChargesCard delivery={delivery} />)

    expect(screen.getByRole('heading', { name: 'Restaurant delay charges' })).toBeInTheDocument()
    expect(screen.getByText('€2.00')).toBeInTheDocument()
    expect(screen.getByText(formatDateTime(time1, 'en'))).toBeInTheDocument()
    expect(screen.getByText('€0.80')).toBeInTheDocument()
    expect(screen.getByText(formatDateTime(time2, 'en'))).toBeInTheDocument()
  })

  it('formats amount using plain decimals when currencyCode is empty', () => {
    const chargeTime = '2026-11-09T12:00:00.000Z'
    const delivery = {
      ...baseDelivery,
      waitCharges: [
        {
          amount: 350,
          currencyCode: '',
          createdAt: chargeTime,
        },
      ],
    } as DeliveryAdminDto

    render(<WaitChargesCard delivery={delivery} />)

    expect(screen.getByText('3.50')).toBeInTheDocument()
    expect(screen.getByText(formatDateTime(chargeTime, 'en'))).toBeInTheDocument()
  })

  it('renders em-dash when formatMoney encounters non-finite amount', () => {
    const chargeTime = '2026-11-09T12:00:00.000Z'
    const delivery = {
      ...baseDelivery,
      waitCharges: [
        {
          amount: NaN,
          currencyCode: 'EUR',
          createdAt: chargeTime,
        },
      ],
    } as any

    render(<WaitChargesCard delivery={delivery} />)

    expect(screen.getByText('—')).toBeInTheDocument()
    expect(screen.getByText(formatDateTime(chargeTime, 'en'))).toBeInTheDocument()
  })

  it('renders a waived wait charge crossed out with who and when, and no button (spec 0110, AC-6, AC-15)', () => {
    const chargeTime = '2026-11-09T10:30:00.000Z'
    const waivedTime = '2026-11-10T12:15:00.000Z'
    const delivery = {
      ...baseDelivery,
      waitCharges: [
        {
          amount: 250,
          currencyCode: 'EUR',
          createdAt: chargeTime,
          waivedAt: waivedTime,
          waivedByLabel: 'Maria P.',
        },
        {
          amount: 100,
          currencyCode: 'EUR',
          createdAt: '2026-11-09T11:00:00.000Z',
          waivedAt: null,
          waivedByLabel: null,
        },
      ],
    } as DeliveryAdminDto

    const { unmount } = render(<WaitChargesCard delivery={delivery} />)

    expect(screen.getByText('€2.50')).toHaveClass('line-through')
    expect(screen.getByText(`Waived by Maria P., ${formatDateTime(waivedTime, 'en')}`)).toBeInTheDocument()
    expect(screen.queryByText(/text erased/i)).toBeNull()
    expect(screen.getByText('€1.00')).not.toHaveClass('line-through')
    expect(screen.queryByRole('button')).toBeNull()
    unmount()

    render(
      <I18nextProvider i18n={createI18n('el')}>
        <WaitChargesCard delivery={delivery} />
      </I18nextProvider>
    )
    expect(screen.getByText(/2,50\s€/)).toHaveClass('line-through')
    const greekWaived = screen.getByText(/^Η χρέωση αναιρέθηκε από Maria P\., /)
    expect(greekWaived.textContent).not.toContain('(το κείμενο διαγράφηκε)')
    expect(greekWaived.textContent).not.toContain('(')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
