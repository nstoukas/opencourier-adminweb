import React, { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { DownloadSimple, Printer, Receipt } from '@phosphor-icons/react'
import { Breadcrumb, Button, DataTable, type DataTableColumn } from '@/admin-web-components'
import type { PartnerBillDto, PartnerChargeBilledLineDto } from '@/backend-admin-sdk'
import { useGetPartnerChargePartnerMonthQuery } from '@/api/partnerChargeApi'
import { DetailPage } from '@/components/details/DetailPage'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { athensDayTime, isMonth, monthTitle } from '@/utils/athensMonth'
import { toLanguage } from '@/i18n/language'
import { useFormat } from '@/i18n/useFormat'
import { buildChargesCsv, downloadCsv } from './chargesCsv'
import { formatAmounts, formatTotals, lineCounts } from './chargeTotals'
import { DELIVERY_FEE_NOTE_KEY, adminOrderLabel, billLabel, reasonText } from './chargeWording'
import { MonthNav } from './MonthNav'
import { MarkBilledDialog } from './MarkBilledDialog'
import { UndoBillDialog } from './UndoBillDialog'

// Spec 0036, AC-3 to AC-8, AC-10. One restaurant's month: every charge oldest first, the totals, its
// bills newest first, Mark as billed, Undo, each bill's statement and the month's CSV.
export function PartnerMonthPage() {
  const router = useRouter()
  // useTranslation gives t (a key in the reader's language) and i18n (which language that is).
  const { t, i18n } = useTranslation()
  // useFormat gives money and numbers in the reader's language.
  const f = useFormat()
  const language = toLanguage(i18n.language)
  // The CSV is a Greek document whatever the reader's language (spec 0054, cross check 11).
  const tGreek = i18n.getFixedT('el')
  const month = typeof router.query.month === 'string' ? router.query.month : ''
  const partnerId = typeof router.query.partnerId === 'string' ? router.query.partnerId : ''
  const validMonth = isMonth(month)
  const query = useGetPartnerChargePartnerMonthQuery({ month, partnerId }, { skip: !validMonth || !partnerId })
  // currentData: another restaurant or month never shows the previous one's lines (adminweb AGENTS.md).
  const data = query.currentData

  // The Mark as billed dialog, and the bill being undone, each give focus back to their button.
  const [billOpen, setBillOpen] = useState(false)
  const [undoing, setUndoing] = useState<PartnerBillDto | null>(null)
  const billButtonRef = useRef<HTMLButtonElement>(null)
  const undoOpenerRef = useRef<HTMLElement | null>(null)
  // After a bill or an undo is saved, focus goes to the Bills heading, where the result shows: the
  // opening button may be disabled (every line billed) or gone (an undone bill has no Undo) once the
  // list reloads. A Cancel returns focus to the button that opened the dialog.
  const billsHeadingRef = useRef<HTMLHeadingElement>(null)
  const savedRef = useRef(false)
  const onSaved = () => {
    savedRef.current = true
  }
  const returnFocus = (target: React.RefObject<HTMLElement | null>) => (event: Event) => {
    const element = savedRef.current ? billsHeadingRef.current : target.current
    savedRef.current = false
    if (element?.isConnected) {
      event.preventDefault()
      element.focus()
    }
  }

  if (router.isReady && !validMonth) {
    return (
      <>
        <Breadcrumb
          steps={[
            { label: t('charges.title'), href: EAdminRoutes.CHARGES, onClick: () => router.push(EAdminRoutes.CHARGES) },
            { label: t('charges.partnerMonth.restaurant') },
          ]}
        />
        <PageHeader title={t('charges.partnerMonth.restaurant')} />
        <p className="text-sm text-destructive">{t('charges.partnerMonth.notAMonth')}</p>
      </>
    )
  }

  const title = validMonth ? monthTitle(month, language) : ''
  const unbilled = data ? data.charges.filter((line) => line.billId === null) : []

  const counts = lineCounts(data?.charges ?? [])

  const columns: DataTableColumn<PartnerChargeBilledLineDto>[] = [
    {
      id: 'when',
      head: t('charges.columns.when'),
      className: 'whitespace-nowrap tabular-nums',
      cell: (line) => <time dateTime={line.happenedAt}>{athensDayTime(line.happenedAt)}</time>,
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
    { id: 'reason', head: t('charges.columns.reason'), cell: (line) => reasonText(t, line) },
    {
      id: 'amount',
      head: t('charges.columns.amount'),
      numeric: true,
      className: 'whitespace-nowrap',
      cell: (line) => f.money(line.amount, line.currencyCode),
    },
    {
      id: 'billed',
      head: t('charges.columns.billing'),
      cell: (line) =>
        line.bill ? (
          billLabel(t, line.bill)
        ) : (
          <span className="text-muted-foreground md:whitespace-nowrap">{t('charges.partnerMonth.notBilled')}</span>
        ),
    },
  ]

  return (
    <>
      <DetailPage
        list={{
          label: t('charges.title'),
          href: `/charges?month=${month}`,
          onClick: () => router.push({ pathname: EAdminRoutes.CHARGES, query: { month } }),
        }}
        query={query}
        title={data ? data.partner.name : t('charges.partnerMonth.restaurant')}
        line={title ? t('charges.partnerMonth.description', { month: title }) : undefined}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={!data || data.charges.length === 0}
              onClick={() =>
                data &&
                downloadCsv(
                  `charges-${month}-${data.partner.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.csv`,
                  buildChargesCsv(
                    tGreek,
                    data.charges.map((line) => ({ ...line, partnerName: data.partner.name }))
                  )
                )
              }
            >
              <DownloadSimple aria-hidden="true" className="mr-2 h-4 w-4" />
              {t('charges.downloadCsv')}
            </Button>
            <Button ref={billButtonRef} type="button" disabled={unbilled.length === 0} onClick={() => setBillOpen(true)}>
              <Receipt aria-hidden="true" className="mr-2 h-4 w-4" />
              {t('charges.partnerMonth.markAsBilled')}
            </Button>
          </>
        }
        nav={
          validMonth ? (
            <MonthNav
              month={month}
              onMonth={(next) =>
                router.push({ pathname: EAdminRoutes.CHARGES_PARTNER_MONTH, query: { month: next, partnerId } })
              }
            />
          ) : null
        }
        failed={t('charges.loadFailed')}
        notFound={t('charges.partnerMonth.partnerNotFound')}
      >
        {data ? (
          <div className="space-y-10">
            <section aria-label={t('charges.partnerMonth.totals')}>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 border-y py-4 sm:grid-cols-3">
                {(['charged', 'billed', 'unbilled'] as const).map((key) => (
                  <div key={key}>
                    <dt className="text-sm text-muted-foreground">{t(`charges.columns.${key}`)}</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums">{formatTotals(data.totals, key, language)}</dd>
                    <dd className="text-sm text-muted-foreground">
                      {t('charges.partnerMonth.lineCount', { count: counts[key] })}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <section aria-labelledby="charge-lines">
              <h3 id="charge-lines" className="mb-2 text-lg font-semibold">
                {t('charges.partnerMonth.lines')}
              </h3>
              {data.charges.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('charges.noChargesIn', { month: title })}</p>
              ) : (
                <DataTable
                  label={t('charges.partnerMonth.lines')}
                  columns={columns}
                  data={data.charges}
                  rowKey={(line) => line.id}
                />
              )}
              <p className="mt-3 text-sm text-muted-foreground">{t(DELIVERY_FEE_NOTE_KEY)}</p>
            </section>

            <section aria-labelledby="charge-bills">
              {/* tabIndex -1: focus can be put here by code, but Tab never stops on it. */}
              <h3
                id="charge-bills"
                ref={billsHeadingRef}
                tabIndex={-1}
                className="mb-2 text-lg font-semibold focus:outline-none"
              >
                {t('charges.partnerMonth.bills')}
              </h3>
      {data.bills.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('charges.partnerMonth.noBills', { month: title })}</p>
      ) : (
        <ul className="divide-y border-y">
          {data.bills.map((bill) => (
            <li key={bill.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 space-y-1 text-sm">
                <p className={`font-medium ${bill.undoneAt ? 'text-muted-foreground line-through' : ''}`}>
                  {billLabel(t, bill)}
                </p>
                <p className="text-muted-foreground">
                  {t('charges.partnerMonth.billSummary', {
                    count: bill.lineCount,
                    name: bill.billedByLabel,
                    when: athensDayTime(bill.createdAt),
                    amounts: formatAmounts(bill.totals, language),
                  })}
                </p>
                {bill.undoneAt ? (
                  <p>
                    {/* The reason is erased after the co-op's period (spec 0078). */}
                    {t(bill.undoReason ? 'charges.partnerMonth.undoneBy' : 'charges.partnerMonth.undoneByNoReason', {
                      name: bill.undoneByLabel,
                      when: athensDayTime(bill.undoneAt),
                      reason: bill.undoReason,
                    })}
                  </p>
                ) : null}
              </div>
              <span className="flex gap-2 max-md:[&_:is(a,button)]:min-h-12">
                <Button asChild variant="outline" size="sm">
                  <Link
                    href={{ pathname: EAdminRoutes.CHARGES_STATEMENT, query: { billId: bill.id } }}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t('charges.partnerMonth.statementLabel', { bill: billLabel(t, bill) })}
                  >
                    <Printer aria-hidden="true" className="mr-2 h-4 w-4" />
                    {t('charges.partnerMonth.statement')}
                  </Link>
                </Button>
                {bill.undoneAt ? null : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t('charges.partnerMonth.undoLabel', { bill: billLabel(t, bill) })}
                    onClick={(event) => {
                      undoOpenerRef.current = event.currentTarget
                      setUndoing(bill)
                    }}
                  >
                    {t('charges.partnerMonth.undo')}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
            </section>
          </div>
        ) : null}
      </DetailPage>

      {data ? (
        <MarkBilledDialog
          open={billOpen}
          partnerId={partnerId}
          month={month}
          unbilled={unbilled}
          onOpenChange={setBillOpen}
          onSaved={onSaved}
          onCloseAutoFocus={returnFocus(billButtonRef)}
        />
      ) : null}
      {undoing ? (
        <UndoBillDialog
          bill={undoing}
          onClose={() => setUndoing(null)}
          onSaved={onSaved}
          onCloseAutoFocus={returnFocus(undoOpenerRef)}
        />
      ) : null}
    </>
  )
}
