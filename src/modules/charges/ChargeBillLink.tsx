import React from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { billLabel } from './chargeWording'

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
  return (
    <Link
      className="underline underline-offset-2"
      href={{ pathname: EAdminRoutes.CHARGES_PARTNER_MONTH, query: { month: bill.month, partnerId } }}
    >
      {t('charges.waived.onBill', { bill: billLabel(t, bill) })}
    </Link>
  )
}
