import React from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { athensDayTime } from '@/utils/athensMonth'

// Spec 0110 (AC-6): a charge on a bill can't be waived. This names the bill and leads to the restaurant's month, where
// the bill can be undone.
export function ChargeBillLink({
  bill,
  partnerId,
}: {
  bill: { reference: string | null; createdAt: string; month: string }
  partnerId: string
}) {
  const { t } = useTranslation()
  // The invoice number typed on the bill; without one the bill is named by when it was made.
  const reference = bill.reference?.trim()
  return (
    <Link
      className="underline underline-offset-2"
      href={{ pathname: EAdminRoutes.CHARGES_PARTNER_MONTH, query: { month: bill.month, partnerId } }}
    >
      {reference
        ? t('charges.waived.onBill', { bill: reference })
        : t('charges.waived.onBillOf', { when: athensDayTime(bill.createdAt) })}
    </Link>
  )
}
