import React, { useRef, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Button, DataTable, type DataTableColumn } from '@/admin-web-components'
import type { PartnerChargeBilledLineDto } from '@/backend-admin-sdk'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { athensDayTime } from '@/utils/athensMonth'
import { ChargeChangeDialog, chargeChangeOf, type ChargeChange } from './ChargeChangeDialog'
import { DELIVERY_FEE_NOTE_KEY, adminOrderLabel, billLabel, reasonText, waivedText } from './chargeWording'

// Spec 0036, AC-3: a restaurant's charges in one month, oldest first.
// Spec 0110, AC-6, AC-7, AC-13: a line can be waived (taken back) and put back; a waived one stays in its place, crossed out.
export function ChargeLines({ lines, monthName }: { lines: PartnerChargeBilledLineDto[]; monthName: string }) {
  const { t } = useTranslation()
  const f = useFormat()
  // sentenceText: one of the server's sentences by its code, in the reader's language.
  const { sentenceText } = useServerText()
  // The line being waived or put back. Its result shows among the lines, so focus goes to their heading once it is saved,
  // or when its button is gone (someone else changed the line meanwhile).
  const [changing, setChanging] = useState<{ change: ChargeChange; line: PartnerChargeBilledLineDto } | null>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const savedRef = useRef(false)
  const returnFocus = (event: Event) => {
    const opener = savedRef.current ? null : openerRef.current
    savedRef.current = false
    event.preventDefault()
    if (opener?.isConnected) opener.focus()
    else headingRef.current?.focus()
  }

  // One line in words: the amount, the order and what it was for.
  const chargeSummary = (line: PartnerChargeBilledLineDto) =>
    `${f.money(line.amount, line.currencyCode)} · ${adminOrderLabel(line)} · ${reasonText(t, line)}`
  // A waived line is crossed out. Its words also say it was waived, so the line through is never the only sign.
  const crossedOut = (line: PartnerChargeBilledLineDto) => (line.waivedAt ? 'text-muted-foreground line-through' : undefined)

  const columns: DataTableColumn<PartnerChargeBilledLineDto>[] = [
    {
      id: 'when',
      head: t('charges.columns.when'),
      className: 'whitespace-nowrap tabular-nums',
      cell: (line) => (
        <time className={crossedOut(line)} dateTime={line.happenedAt}>
          {athensDayTime(line.happenedAt)}
        </time>
      ),
    },
    {
      id: 'order',
      head: t('charges.columns.order'),
      // A restaurant's own order number can be long, with no space to break at.
      className: '[overflow-wrap:anywhere]',
      cell: (line) => (
        <Link
          className="underline underline-offset-2"
          href={{ pathname: EAdminRoutes.DELIVERY_DETAILS, query: { deliveryId: line.deliveryId } }}
        >
          {adminOrderLabel(line)}
        </Link>
      ),
    },
    {
      id: 'reason',
      head: t('charges.columns.reason'),
      cell: (line) => <span className={crossedOut(line)}>{reasonText(t, line)}</span>,
    },
    {
      id: 'amount',
      head: t('charges.columns.amount'),
      numeric: true,
      className: 'whitespace-nowrap',
      cell: (line) => <span className={crossedOut(line)}>{f.money(line.amount, line.currencyCode)}</span>,
    },
    {
      id: 'billed',
      head: t('charges.columns.billing'),
      className: '[overflow-wrap:anywhere]',
      cell: (line) => {
        if (line.waivedAt) {
          return (
            <>
              <span className="block">{waivedText(t, line, athensDayTime(line.waivedAt))}</span>
              {line.putBackRefusal === 'CHARGE_FOLLOWS_CANCELLATION' ? (
                <span className="block text-muted-foreground">
                  {sentenceText('error', line.putBackRefusal, null, '')}
                </span>
              ) : null}
            </>
          )
        }
        return line.bill ? (
          billLabel(t, line.bill)
        ) : (
          <span className="text-muted-foreground md:whitespace-nowrap">{t('charges.partnerMonth.notBilled')}</span>
        )
      },
    },
    {
      id: 'actions',
      head: t('charges.columns.actions'),
      actions: true,
      isEmpty: (line) => chargeChangeOf(line) === null,
      cell: (line) => {
        const change = chargeChangeOf(line)
        if (!change) return null
        return (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t(`charges.waived.${change}.buttonLabel`, { charge: chargeSummary(line) })}
            onClick={(event) => {
              openerRef.current = event.currentTarget
              setChanging({ change, line })
            }}
          >
            {t(`charges.waived.${change}.button`)}
          </Button>
        )
      },
    },
  ]

  return (
    <section aria-labelledby="charge-lines">
      <h3
        id="charge-lines"
        ref={headingRef}
        tabIndex={-1}
        className="mb-2 text-lg font-semibold focus:outline-none"
      >
        {t('charges.partnerMonth.lines')}
      </h3>
      {lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('charges.noChargesIn', { month: monthName })}</p>
      ) : (
        <DataTable
          label={t('charges.partnerMonth.lines')}
          columns={columns}
          data={lines}
          rowKey={(line) => line.id}
        />
      )}
      <p className="mt-3 text-sm text-muted-foreground">{t(DELIVERY_FEE_NOTE_KEY)}</p>
      {changing ? (
        <ChargeChangeDialog
          change={changing.change}
          chargeId={changing.line.id}
          summary={chargeSummary(changing.line)}
          onClose={() => setChanging(null)}
          onSaved={() => {
            savedRef.current = true
          }}
          onCloseAutoFocus={returnFocus}
        />
      ) : null}
    </section>
  )
}
