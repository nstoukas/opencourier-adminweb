import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/admin-web-components'
import type { DeliveryChargeAdmin } from '@/backend-admin-sdk'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { ChargeBillLink } from '@/modules/charges/ChargeBillLink'
import { ChargeChangeDialog, chargeChangeOf, type ChargeChange } from '@/modules/charges/ChargeChangeDialog'
import { waivedText } from '@/modules/charges/chargeWording'
import { chargeLines } from '../utils/cancellationDisplay'
import { optionalDateTime } from '../utils/optionalDate'

// Spec 0110 (AC-6, AC-7, AC-15): the restaurant's charges on a cancelled order, one under the other. A waived one is
// crossed out, with who waived it and when. An admin can waive one, or put it back while the server allows it; one that is
// on a bill names the bill instead. A dispatcher is sent no id, reason or bill, and sees no button.
export function RestaurantChargeLines({
  charges,
  partnerId,
  isAdmin,
}: {
  charges: DeliveryChargeAdmin[]
  partnerId: string | null
  isAdmin: boolean
}) {
  const { t } = useTranslation()
  const f = useFormat()
  const { sentenceText } = useServerText()
  const [changing, setChanging] = useState<{ change: ChargeChange; chargeId: string; summary: string } | null>(null)
  // The button that opened the dialog. After a save the same button says the other act, so focus can go back to it.
  const openerRef = useRef<HTMLElement | null>(null)
  // Where focus goes when that button is gone: someone else billed or changed the charge meanwhile.
  const listRef = useRef<HTMLUListElement>(null)

  return (
    <ul ref={listRef} tabIndex={-1} className="space-y-3 focus:outline-none">
      {charges.map((charge, index) => {
        // chargeLines words a list; here each charge is asked for alone.
        const [summary = ''] = chargeLines([charge], t, f)
        const { id, bill } = charge
        const change = isAdmin && id ? chargeChangeOf(charge) : null
        return (
          <li key={id ?? `${charge.createdAt}-${index}`}>
            <span className={charge.waivedAt ? 'text-muted-foreground line-through' : undefined}>{summary}</span>
            {charge.waivedAt ? (
              <span className="block font-normal">{waivedText(t, charge, optionalDateTime(f, charge.waivedAt))}</span>
            ) : null}
            {isAdmin && charge.putBackRefusal === 'CHARGE_FOLLOWS_CANCELLATION' ? (
              <span className="block font-normal text-muted-foreground">
                {sentenceText('error', charge.putBackRefusal, null, '')}
              </span>
            ) : null}
            {isAdmin && bill && partnerId ? (
              <span className="block font-normal">
                <ChargeBillLink bill={bill} partnerId={partnerId} />
              </span>
            ) : null}
            {change && id ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-1 flex"
                aria-label={t(`charges.waived.${change}.buttonLabel`, { charge: summary })}
                onClick={(event) => {
                  openerRef.current = event.currentTarget
                  setChanging({ change, chargeId: id, summary })
                }}
              >
                {t(`charges.waived.${change}.button`)}
              </Button>
            ) : null}
          </li>
        )
      })}
      {changing ? (
        <ChargeChangeDialog
          {...changing}
          onClose={() => setChanging(null)}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (openerRef.current?.isConnected) openerRef.current.focus()
            else listRef.current?.focus()
          }}
        />
      ) : null}
    </ul>
  )
}
