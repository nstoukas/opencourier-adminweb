import React, { useRef } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { Printer } from '@phosphor-icons/react'
import { Button } from '@/admin-web-components'
import { useGetPartnerBillStatementQuery } from '@/api/partnerChargeApi'
import type { PartnerBillStatementDto } from '@/backend-admin-sdk'
import { isNotFound } from '@/api/utils/errorCode'
import { LoadNotice } from '@/components/LoadNotice'
import { useCoopName } from '@/components/layouts/AdminSidebar'
import { formatMoney } from '@/i18n/format'
import { toLanguage } from '@/i18n/language'
import { athensDayTime, monthTitle } from '@/utils/athensMonth'
import { formatAmounts } from './chargeTotals'
import { greekBillLabel, greekReason, orderLabel } from './chargeWording'

// The statement's four column headings, in order (keys under charges.statement.columns).
const COLUMNS = ['when', 'order', 'reason', 'amount'] as const

// Spec 0036, AC-9. One bill's statement, in Greek, to send the restaurant: the co-op, the
// restaurant, the month, the bill and its own lines only. It is not a tax document (the accountant
// issues the invoice). The page has no sidebar, and printing shows the statement alone: the one
// button here is hidden on paper (`print:hidden`).
// Spec 0054, cross check 11: the statement stays Greek whatever the reader's language, because it is a
// Greek document. Only the admin's own words (Print, loading, errors) follow the reader's language.
export function BillStatementPage() {
  const router = useRouter()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const billId = typeof router.query.billId === 'string' ? router.query.billId : ''
  const query = useGetPartnerBillStatementQuery({ billId }, { skip: !billId })
  const statement = query.currentData
  // Try again goes away once it worked, so the keyboard's place moves to this box, which stays.
  const box = useRef<HTMLDivElement>(null)
  const missing = isNotFound(query.error)

  return (
    <div ref={box} tabIndex={-1} className="focus:outline-none">
      {statement ? (
        <BillStatement statement={statement} />
      ) : (
        <main className="mx-auto max-w-3xl p-4 sm:p-8">
          {query.error === undefined ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : (
            <LoadNotice
              query={query}
              failed={missing ? t('charges.statementPage.notFound') : t('charges.statementPage.loadFailed')}
              canRetry={!missing}
              onRetry={() => box.current?.focus({ preventScroll: true })}
            />
          )}
        </main>
      )}
    </div>
  )
}

// The sheet itself.
function BillStatement({ statement }: { statement: PartnerBillStatementDto }) {
  // useTranslation gives t (the reader's language) and i18n, whose getFixedT('el') always answers in
  // Greek: the statement's words come from that one.
  const { t, i18n } = useTranslation()
  const tGreek = i18n.getFixedT('el')
  const readerLanguage = toLanguage(i18n.language)
  const coopName = useCoopName()
  const { bill, partner, lines } = statement
  const label = greekBillLabel(tGreek, bill)

  return (
    <>
      <Head>
        <title>{`${tGreek('charges.statement.title')} · ${partner.name} · ${label}`}</title>
        <style>{'@page { size: A4; margin: 18mm }'}</style>
      </Head>
      {/* Black on white with thin lines and no grey, so it survives a cheap printer and a photocopy. */}
      <main lang="el" className="mx-auto max-w-3xl bg-white p-4 text-black sm:p-8 print:max-w-none print:p-0">
        <div className="mb-6 flex justify-end print:hidden">
          {/* The page is Greek, but this one admin control is in the reader's language: lang says which. */}
          <Button type="button" className="max-md:min-h-12" lang={readerLanguage} onClick={() => window.print()}>
            <Printer aria-hidden="true" className="mr-2 h-4 w-4" />
            {t('charges.statementPage.print')}
          </Button>
        </div>

        <header>
          <div className="mb-8 flex items-start justify-between gap-6">
            {/* A plain <img>, as in the menu: next/image on Next 13.5 hands React 18.2 a prop it warns about. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/opencourier-sign.png" alt="" width={56} height={64} className="h-16 w-auto shrink-0 grayscale" />
            <p className="min-w-0 break-words text-right font-semibold">{coopName}</p>
          </div>
          {bill.undoneAt ? (
            <div role="status" className="mb-8 border-2 border-black p-3">
              <p className="font-bold">{tGreek('charges.statement.undoneBanner')}</p>
              <p className="text-sm">{athensDayTime(bill.undoneAt)}</p>
            </div>
          ) : null}
          <h1 className="text-3xl font-bold">{tGreek('charges.statement.title')}</h1>
          <p className="mt-1">{monthTitle(statement.month, 'el')}</p>
          <dl className="my-8 grid grid-cols-[auto_minmax(0,1fr)] gap-x-8 gap-y-2 text-sm">
            <dt>{tGreek('charges.statement.csv.restaurant')}</dt>
            <dd>
              <p className="font-semibold">{partner.name}</p>
              {partner.pickupAddress ? <p>{partner.pickupAddress}</p> : null}
            </dd>
            <dt>{tGreek('charges.statement.csv.bill')}</dt>
            <dd>{[bill.reference?.trim(), athensDayTime(bill.createdAt)].filter(Boolean).join(', ')}</dd>
          </dl>
        </header>

        {/* On a phone's screen each line is a block: the time and the amount, then the order, then the reason. `print:`
            wins over `max-sm:`, so paper always gets the table. The roles are written out because `display: block` makes
            a browser forget it is a table. */}
        <table role="table" className="w-full border-collapse text-sm max-sm:block print:table">
          {/* The head comes again on every sheet by itself. */}
          <thead role="rowgroup" className="max-sm:sr-only print:not-sr-only print:table-header-group">
            <tr role="row" className="border-b border-black text-left">
              {COLUMNS.map((column) => (
                <th
                  key={column}
                  role="columnheader"
                  scope="col"
                  className={`py-2 font-semibold ${column === 'amount' ? 'text-right' : 'pr-4'}`}
                >
                  {tGreek(`charges.statement.columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup" className="max-sm:block print:table-row-group">
            {lines.map((line) => (
              <tr
                key={line.id}
                role="row"
                className="break-inside-avoid border-b border-black align-top max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-4 max-sm:py-3 print:table-row"
              >
                <td role="cell" className="whitespace-nowrap py-2 pr-4 tabular-nums max-sm:p-0 print:py-2 print:pr-4">
                  {athensDayTime(line.happenedAt)}
                </td>
                <td
                  role="cell"
                  className="py-2 pr-4 [overflow-wrap:anywhere] max-sm:col-span-2 max-sm:p-0 print:py-2 print:pr-4"
                >
                  {orderLabel(line)}
                </td>
                <td role="cell" className="py-2 pr-4 max-sm:col-span-2 max-sm:p-0 print:py-2 print:pr-4">
                  {greekReason(tGreek, line)}
                </td>
                <td
                  role="cell"
                  className="whitespace-nowrap py-2 text-right tabular-nums max-sm:col-start-2 max-sm:row-start-1 max-sm:p-0 print:py-2"
                >
                  {formatMoney(line.amount, line.currencyCode, 'el')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {/* Not in a table foot, which a browser prints again on every sheet. */}
        <p className="flex break-inside-avoid justify-between gap-4 pt-4 text-lg font-bold">
          <span>{tGreek('charges.statement.total')}</span>{' '}
          <span className="tabular-nums">{formatAmounts(statement.totals, 'el')}</span>
        </p>

        <footer className="mt-16 break-inside-avoid space-y-1 text-sm">
          <p className="font-semibold">{tGreek('charges.statement.notATaxDocument')}</p>
          <p>{tGreek('charges.statement.customerPaysDelivery')}</p>
        </footer>
      </main>
    </>
  )
}
