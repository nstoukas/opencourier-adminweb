import React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { CaretLeft, CaretRight, DownloadSimple } from '@phosphor-icons/react'
import { Button, DataTable, type DataTableColumn } from '@/admin-web-components'
import { useGetPartnerChargeMonthQuery } from '@/api/partnerChargeApi'
import { ListBody } from '@/components/lists/ListBody'
import type { PartnerChargeMonthDto } from '@/backend-admin-sdk'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { toLanguage } from '@/i18n/language'
import { FIRST_MONTH, currentAthensMonth, isMonth, monthTitle, shiftMonth } from '@/utils/athensMonth'
import { buildChargesCsv, downloadCsv } from './chargesCsv'
import { formatTotals } from './chargeTotals'
import { DELIVERY_FEE_NOTE_KEY } from './chargeWording'

type RestaurantRow = PartnerChargeMonthDto['restaurants'][number]

// The month a Charges page shows: `?month=YYYY-MM`, else this month in Athens.
export function useChargesMonth(): { month: string; ready: boolean } {
  const router = useRouter()
  const fromUrl = router.query.month
  return { month: isMonth(fromUrl) ? fromUrl : currentAthensMonth(), ready: router.isReady }
}

// Spec 0036, AC-1, AC-4, AC-10. Every restaurant with a charge in the month, with what it was
// charged, what is billed and what is not, most unbilled first (the server's order). Charges are
// what a restaurant owes the co-op for cancellations, waits and removals: never a delivery fee.
export function ChargesOverviewPage() {
  const router = useRouter()
  // useTranslation gives t, which looks a key up in the reader's language, and i18n, which says which
  // language that is (month names and money follow it).
  const { t, i18n } = useTranslation()
  const language = toLanguage(i18n.language)
  // The CSV is a Greek document whatever the reader's language (spec 0054, cross check 11).
  const tGreek = i18n.getFixedT('el')
  const { month, ready } = useChargesMonth()
  const query = useGetPartnerChargeMonthQuery({ month }, { skip: !ready })
  // currentData: switching months never shows the previous month's rows (adminweb AGENTS.md).
  const data = query.currentData
  const title = monthTitle(month, language)

  const goToMonth = (next: string) => router.push({ pathname: EAdminRoutes.CHARGES, query: { month: next } })

  const columns: DataTableColumn<RestaurantRow>[] = [
    {
      id: 'restaurant',
      head: t('charges.columns.restaurant'),
      className: 'font-medium',
      cell: (restaurant) => (
        <Link
          className="underline underline-offset-2"
          href={{
            pathname: EAdminRoutes.CHARGES_PARTNER_MONTH,
            query: { month, partnerId: restaurant.partnerId },
          }}
        >
          {restaurant.partnerName}
        </Link>
      ),
    },
    { id: 'charges', head: t('charges.columns.charges'), numeric: true, cell: (restaurant) => restaurant.count },
    {
      id: 'charged',
      head: t('charges.columns.charged'),
      numeric: true,
      cell: (restaurant) => formatTotals(restaurant.totals, 'charged', language),
    },
    {
      id: 'billed',
      head: t('charges.columns.billed'),
      numeric: true,
      cell: (restaurant) => formatTotals(restaurant.totals, 'billed', language),
    },
    {
      id: 'unbilled',
      head: t('charges.columns.unbilled'),
      numeric: true,
      className: 'font-medium',
      cell: (restaurant) => formatTotals(restaurant.totals, 'unbilled', language),
    },
  ]

  return (
    <>
      <PageHeader
        title={t('charges.title')}
        description={t('charges.overview.description')}
        action={
          <Button
            type="button"
            variant="outline"
            disabled={!data || data.charges.length === 0}
            onClick={() => data && downloadCsv(`charges-${month}.csv`, buildChargesCsv(tGreek, data.charges))}
          >
            <DownloadSimple aria-hidden="true" className="mr-2 h-4 w-4" />
            {t('charges.downloadCsv')}
          </Button>
        }
      />

      <nav aria-label={t('charges.overview.monthNav')} className="mb-4 flex items-center gap-2 max-md:justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:size-12 max-md:p-0"
          disabled={month <= FIRST_MONTH}
          onClick={() => goToMonth(shiftMonth(month, -1))}
        >
          <CaretLeft aria-hidden="true" className="h-4 w-4 md:mr-1" />
          {/* On a phone the arrow alone, so the month fits between the two; the word is still read out. */}
          <span className="max-md:sr-only">{t('charges.previous')}</span>
        </Button>
        <h2 className="md:min-w-[10rem] text-center text-lg font-semibold" aria-live="polite">
          {title}
        </h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:size-12 max-md:p-0"
          onClick={() => goToMonth(shiftMonth(month, 1))}
        >
          <span className="max-md:sr-only">{t('charges.next')}</span>
          <CaretRight aria-hidden="true" className="h-4 w-4 md:ml-1" />
        </Button>
      </nav>

      {data && data.earlierUnbilled.length > 0 ? (
        <p className="mb-4 text-sm">
          {t('charges.overview.earlierUnbilled', { count: earlierCount(data.earlierUnbilled) })}{' '}
          {data.earlierUnbilled.map((earlier, index) => (
            <React.Fragment key={earlier.month}>
              {index > 0 ? ', ' : null}
              <Link
                className="underline underline-offset-2"
                href={{ pathname: EAdminRoutes.CHARGES, query: { month: earlier.month } }}
              >
                {monthTitle(earlier.month, language)}
              </Link>
            </React.Fragment>
          ))}
        </p>
      ) : null}

      <ListBody
        query={query}
        label={t('charges.title')}
        isEmpty={data?.restaurants.length === 0}
        empty={t('charges.noChargesIn', { month: title })}
        failed={t('charges.loadFailed')}
      >
        <DataTable
          label={t('charges.title')}
          columns={columns}
          data={data?.restaurants ?? []}
          rowKey={(restaurant) => restaurant.partnerId}
        />
        <p className="mt-4 text-sm text-muted-foreground">{t(DELIVERY_FEE_NOTE_KEY)}</p>
      </ListBody>
    </>
  )
}

function earlierCount(earlier: { count: number }[]): number {
  return earlier.reduce((sum, item) => sum + item.count, 0)
}
