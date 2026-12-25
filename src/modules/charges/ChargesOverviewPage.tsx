import React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { DownloadSimple, Receipt } from '@phosphor-icons/react'
import { Alert, AlertDescription, Button, DataTable, type DataTableColumn } from '@/admin-web-components'
import { useGetPartnerChargeMonthQuery } from '@/api/partnerChargeApi'
import { ListBody } from '@/components/lists/ListBody'
import type { PartnerChargeMonthDto } from '@/backend-admin-sdk'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { toLanguage } from '@/i18n/language'
import { currentAthensMonth, isMonth, monthTitle } from '@/utils/athensMonth'
import { buildChargesCsv, downloadCsv } from './chargesCsv'
import { countingLines, formatTotals } from './chargeTotals'
import { DELIVERY_FEE_NOTE_KEY } from './chargeWording'
import { MonthNav } from './MonthNav'

type RestaurantRow = PartnerChargeMonthDto['restaurants'][number]

// The month a Charges page shows: `?month=YYYY-MM`, else this month in Athens.
function useChargesMonth(): { month: string; ready: boolean } {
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

  // Spec 0110 (AC-12): what was taken back has columns of its own, only in a month that has some.
  const someWaived = !!data?.restaurants.some((restaurant) => restaurant.waivedCount)

  const goToMonth = (next: string) => router.push({ pathname: EAdminRoutes.CHARGES, query: { month: next } })

  const waivedColumns: DataTableColumn<RestaurantRow>[] = [
    {
      id: 'waivedCount',
      head: t('charges.columns.waivedCount'),
      numeric: true,
      isEmpty: (restaurant) => !restaurant.waivedCount,
      cell: (restaurant) => restaurant.waivedCount || t('common.dash'),
    },
    {
      id: 'waived',
      head: t('charges.columns.waived'),
      numeric: true,
      isEmpty: (restaurant) => !restaurant.waivedCount,
      cell: (restaurant) =>
        restaurant.waivedCount ? formatTotals(restaurant.totals, 'waived', language) : t('common.dash'),
    },
  ]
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
    ...(someWaived ? waivedColumns : []),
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
            disabled={!data || countingLines(data.charges).length === 0}
            onClick={() => data && downloadCsv(`charges-${month}.csv`, buildChargesCsv(tGreek, data.charges))}
          >
            <DownloadSimple aria-hidden="true" className="mr-2 h-4 w-4" />
            {t('charges.downloadCsv')}
          </Button>
        }
      />

      <MonthNav month={month} onMonth={goToMonth} />

      {data && data.earlierUnbilled.length > 0 ? (
        // Not an alert: it is part of the page and interrupts nobody.
        <Alert variant="info" role="note" className="mb-6">
          <Receipt aria-hidden="true" className="size-4" />
          <AlertDescription>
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
          </AlertDescription>
        </Alert>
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
      </ListBody>
      {data ? <p className="mt-4 text-sm text-muted-foreground">{t(DELIVERY_FEE_NOTE_KEY)}</p> : null}
    </>
  )
}

function earlierCount(earlier: { count: number }[]): number {
  return earlier.reduce((sum, item) => sum + item.count, 0)
}
