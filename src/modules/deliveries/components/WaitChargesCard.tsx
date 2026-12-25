import { DetailCard } from '@/components/details/DetailCard'
import React from 'react'
import { useTranslation } from 'react-i18next'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { useFormat } from '@/i18n/useFormat'
import { waivedText } from '@/modules/charges/chargeWording'
import { optionalDateTime } from '../utils/optionalDate'

// Spec 0033 (decision 23.20): what the restaurant was charged for keeping riders waiting. The rider's
// side of each one is the "Courier paid for wait" event in the timeline.
// Spec 0110: one the co-op took back is crossed out, with who and when. It is waived from the restaurant's month.
export const WaitChargesCard: React.FC<{ delivery: DeliveryAdminDto }> = ({ delivery }) => {
  // useTranslation gives t, which looks a key up in the reader's language. Hooks come before the
  // early return: React needs the same hooks in the same order on every render.
  const { t } = useTranslation()
  // Dates and money in the reader's language (spec 0054, AC-3).
  const f = useFormat()
  const charges = delivery.waitCharges ?? []
  if (charges.length === 0) return null

  return (
    <DetailCard title={t('deliveries.waitCharges.title')}>
      <dl className="grid grid-cols-[min(11rem,40%)_minmax(0,1fr)] gap-x-4 gap-y-2">
        {charges.map((charge, index) => (
          <React.Fragment key={`${charge.createdAt}-${index}`}>
            <dt className="min-w-0 break-words text-muted-foreground">{optionalDateTime(f, charge.createdAt)}</dt>
            <dd className="font-medium break-words">
              <span className={charge.waivedAt ? 'text-muted-foreground line-through' : undefined}>
                {f.money(charge.amount, charge.currencyCode)}
              </span>
              {charge.waivedAt ? (
                <span className="block font-normal">
                  {waivedText(t, { waivedByLabel: charge.waivedByLabel }, optionalDateTime(f, charge.waivedAt))}
                </span>
              ) : null}
            </dd>
          </React.Fragment>
        ))}
      </dl>
    </DetailCard>
  )
}
