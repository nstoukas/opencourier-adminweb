import React, { useRef } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { useGetComplaintsQuery } from '@/api/complaintApi'
import { DetailCard } from '@/components/details/DetailCard'
import { ListPager } from '@/components/lists/ListPager'
import { useListPage, useListPager } from '@/components/lists/useListPage'
import { LoadNotice } from '@/components/LoadNotice'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { usePageVisible } from '@/hooks/usePageVisible'
import { athensDayTime } from '@/utils/athensMonth'
import { aboutText, categoryText, statusCellText } from './complaintDisplay'

const DELIVERY_COMPLAINTS_PAGE_SIZE = 5

// Row 413: the complaints about one order, newest first, each opening its own page. For admins only: the caller does
// not draw this for a dispatcher, so the list is never asked for (spec 0108, AC-9). The words of a complaint are read
// on its page, so none stand here. Asked by order, never by rider, and no total is shown (value 5).
export function DeliveryComplaintsCard({ deliveryId }: { deliveryId: string }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const pageVisible = usePageVisible()
  // Another order is another list, so it starts at page 1.
  const list = useListPage(deliveryId, DELIVERY_COMPLAINTS_PAGE_SIZE)
  const query = useGetComplaintsQuery(
    { deliveryId, page: list.page, perPage: list.perPage },
    // Riders and restaurants file from their own apps, which invalidates nothing here.
    { refetchOnFocus: true, pollingInterval: pageVisible ? 30_000 : 0 },
  )
  // `currentData`: never another order's complaints. A failed refresh keeps them, with LoadNotice's line above.
  const answer = query.currentData
  const pager = useListPager(list, answer?.pagination?.totalItems)
  const box = useRef<HTMLDivElement>(null)

  return (
    <DetailCard data-testid="delivery-complaints" title={t('complaints.title')}>
      <div ref={box} tabIndex={-1} className="space-y-4 focus:outline-none">
        {/* "Try again" goes away once pressed, so the keyboard's place moves to this box. */}
        <LoadNotice
          query={query}
          failed={t('complaints.list.loadFailed')}
          onRetry={() => box.current?.focus({ preventScroll: true })}
        />
        {answer === undefined ? (
          query.error === undefined ? (
            <p className="text-muted-foreground">{t('common.loading')}</p>
          ) : null
        ) : answer.data.length === 0 ? (
          <p className="text-muted-foreground">{t('complaints.list.emptyForDelivery')}</p>
        ) : (
          <ul className="divide-y">
            {answer.data.map((complaint) => (
              <li key={complaint.id} className="break-words py-2 first:pt-0 last:pb-0">
                <Link
                  href={{ pathname: EAdminRoutes.COMPLAINT_DETAILS, query: { complaintId: complaint.id } }}
                  className="font-medium underline underline-offset-2"
                >
                  {`${categoryText(t, complaint.category)}, ${athensDayTime(complaint.createdAt)}`}
                </Link>
                <p>{t('complaints.aboutOption', { label: aboutText(t, complaint) })}</p>
                <p className="text-muted-foreground">{statusCellText(t, complaint)}</p>
              </li>
            ))}
          </ul>
        )}
        <ListPager pager={pager} hideTotal />
      </div>
    </DetailCard>
  )
}
