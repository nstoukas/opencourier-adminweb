import { LEG_ID, BARE_ID, QUOTE_ID, SPLIT_REFERENCE, expectNoMachineId } from '../../../test-utils/machineIds'
import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { DeliveryRow } from './DeliveryRow'
import { EnumDeliveryStatus } from '@/shared-types'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'

// The row shared by the courier page (spec 0012) and the restaurant page (spec 0024).
describe('DeliveryRow', () => {
  const delivery = {
    id: 'del-shared-abcdef',
    orderReference: 'ORD-9',
    status: EnumDeliveryStatus.ACCEPTED,
    pickupBusinessName: 'Souvlaki Bar',
    dropoffName: 'Giannis S.',
    createdAt: new Date('2026-10-31T18:05:00.000Z'),
  } as unknown as DeliveryAdminDto

  it('by default reads "restaurant → customer" under the reference (the courier page)', () => {
    render(
      <ul>
        <DeliveryRow delivery={delivery} onOpen={jest.fn()} />
      </ul>,
    )

    expect(screen.getByText('Souvlaki Bar → Giannis S.')).toBeInTheDocument()
  })

  it('shows the subtitle it is given instead (the restaurant page passes the customer only)', () => {
    render(
      <ul>
        <DeliveryRow delivery={delivery} onOpen={jest.fn()} subtitle="Giannis S." />
      </ul>,
    )

    expect(screen.getByText('Giannis S.')).toBeInTheDocument()
    expect(screen.queryByText(/Souvlaki Bar/)).toBeNull()
  })

  it('links to the delivery with its reference and short id, and opens it on a plain click', () => {
    const onOpen = jest.fn()
    render(
      <ul>
        <DeliveryRow delivery={delivery} onOpen={onOpen} extra={<span>right side</span>} />
      </ul>,
    )

    const link = screen.getByRole('link', { name: 'ORD-9 · abcdef' })
    expect(link).toHaveAttribute('href', '/deliveries/del-shared-abcdef')
    expect(screen.getByText('right side')).toBeInTheDocument()
    expect(screen.getByText('Accepted')).toBeInTheDocument()
    fireEvent.click(link)
    expect(onOpen).toHaveBeenCalledWith('del-shared-abcdef')
  })

  // Spec 0078 (AC-5): the name is empty once erased; the line says so instead of a dash.
  it('says the customer details were erased, in English and in Greek', () => {
    const erased = { ...delivery, dropoffName: '', customerErasedAt: new Date('2026-12-16T02:40:00.000Z') }
    const { unmount } = render(
      <ul>
        <DeliveryRow delivery={erased} onOpen={jest.fn()} />
      </ul>,
    )
    expect(screen.getByText('Souvlaki Bar → Customer details erased')).toBeInTheDocument()
    unmount()
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <ul>
          <DeliveryRow delivery={erased} onOpen={jest.fn()} />
        </ul>
      </I18nextProvider>,
    )
    expect(screen.getByText('Souvlaki Bar → Τα στοιχεία του πελάτη διαγράφηκαν')).toBeInTheDocument()
  })
})

// Row 397: a rider's and a restaurant's lists of deliveries.
describe('DeliveryRow has no machine made id (row 397)', () => {
  it.each([
    [LEG_ID, SPLIT_REFERENCE, 'T358-B · nxykvk'],
    [BARE_ID, QUOTE_ID, 'q2w3er'],
  ])('%s', (id, orderReference, name) => {
    const delivery = { id, orderReference, status: EnumDeliveryStatus.ACCEPTED, createdAt: new Date() } as unknown as DeliveryAdminDto
    const { container } = render(
      <ul>
        <DeliveryRow delivery={delivery} onOpen={jest.fn()} />
      </ul>,
    )
    expect(screen.getByRole('link', { name })).toBeInTheDocument()
    expectNoMachineId(container.textContent)
  })
})
