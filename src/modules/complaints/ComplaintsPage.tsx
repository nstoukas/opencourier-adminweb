import React, { useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import {
  Button,
  DataTable,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
  type DataTableColumn,
} from '@/admin-web-components'
import type { ComplaintAbout, ComplaintAdminDto, ComplaintFinding, ComplaintStatus } from '@/backend-admin-sdk'
import { useGetComplaintsQuery } from '@/api/complaintApi'
import { ListBody } from '@/components/lists/ListBody'
import { ListPager } from '@/components/lists/ListPager'
import { useListPage, useListPager } from '@/components/lists/useListPage'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { usePageVisible } from '@/hooks/usePageVisible'
import { athensDayTime } from '@/utils/athensMonth'
import { caseText } from '@/utils/caseText'
import {
  COMPLAINT_ABOUT_FILTERS,
  COMPLAINT_FINDING_FILTERS,
  COMPLAINT_STATUS_FILTERS,
  aboutText,
  categoryText,
  filerText,
  statusCellText,
} from './complaintDisplay'

export const COMPLAINTS_PAGE_SIZE = 20
export const COMPLAINTS_POLL_MS = 30_000

// Spec 0052 (AC-6, cross check 13): every complaint, newest first, one row each. The only filters are
// status, who it is about and (spec 0075, AC-6) the finding. Never grouped, counted or sorted by rider,
// and no rider filter or search: the backend's list takes no rider id (binding value 5). Each row opens
// the complaint's page.
export function ComplaintsPage() {
  const pageVisible = usePageVisible()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [status, setStatus] = useState<ComplaintStatus | 'ALL'>('ALL')
  const [about, setAbout] = useState<ComplaintAbout | 'ALL'>('ALL')
  // Spec 0075: only a decided complaint has a finding, so choosing one sets the status to Decided and
  // holds it there until the finding is back to "Any finding".
  const [finding, setFinding] = useState<ComplaintFinding | 'ALL'>('ALL')
  const list = useListPage(JSON.stringify([status, about, finding]), COMPLAINTS_PAGE_SIZE)
  // `currentData`, not `data`: after a filter or page change, the last list's rows must not sit under
  // the new filter while the new list loads (as Reviews).
  const query = useGetComplaintsQuery(
    {
      status: status === 'ALL' ? undefined : status,
      about: about === 'ALL' ? undefined : about,
      finding: finding === 'ALL' ? undefined : finding,
      page: list.page,
      perPage: list.perPage,
    },
    // Riders and restaurants file from their own apps, which invalidates nothing here.
    { refetchOnFocus: true, pollingInterval: pageVisible ? COMPLAINTS_POLL_MS : 0 }
  )

  const data = query.currentData
  const pager = useListPager(list, data?.pagination?.totalItems)

  const columns: DataTableColumn<ComplaintAdminDto>[] = [
    {
      id: 'made',
      head: t('complaints.fields.made'),
      className: 'align-top',
      cell: (complaint) => athensDayTime(complaint.createdAt),
    },
    {
      id: 'from',
      head: t('complaints.fields.from'),
      className: 'align-top',
      // An admin's email breaks when it must, instead of widening the column.
      cell: (complaint) => (
        <span className="block min-w-[6.5rem] [overflow-wrap:anywhere]">{filerText(t, complaint)}</span>
      ),
    },
    {
      id: 'about',
      head: t('complaints.fields.about'),
      className: 'align-top',
      cell: (complaint) => aboutText(t, complaint),
    },
    {
      id: 'what',
      head: t('complaints.fields.what'),
      className: 'align-top',
      cell: (complaint) => (
        <>
          <p className="font-medium">{categoryText(t, complaint.category)}</p>
          <p className="line-clamp-2 whitespace-pre-wrap break-words text-muted-foreground">
            {caseText(complaint.text, complaint.textErasedAt, t)}
          </p>
          {/* Row 395: the order stands here and not in a column of its own, so Open fits on a narrow screen. */}
          <p>
            {t('complaints.fields.delivery')}:{' '}
            <Link
              href={{ pathname: EAdminRoutes.DELIVERY_DETAILS, query: { deliveryId: complaint.delivery.id } }}
              className="underline underline-offset-2"
            >
              {`${complaint.delivery.pickupName}, ${athensDayTime(complaint.delivery.createdAt)}`}
            </Link>
          </p>
        </>
      ),
    },
    {
      // Spec 0075: the finding after the status ("Decided · Upheld"); never the note.
      id: 'status',
      head: t('complaints.fields.status'),
      className: 'align-top',
      cell: (complaint) => statusCellText(t, complaint),
    },
    {
      id: 'open',
      head: t('complaints.fields.open'),
      actions: true,
      className: 'align-top',
      cell: (complaint) => (
        <Button asChild size="sm" variant="outline">
          <Link href={{ pathname: EAdminRoutes.COMPLAINT_DETAILS, query: { complaintId: complaint.id } }}>
            {t('complaints.fields.open')}
          </Link>
        </Button>
      ),
    },
  ]

  // The status tabs are the page's own places, not a filter to clear.
  const filtered = about !== 'ALL' || finding !== 'ALL'
  const clearFilters = () => {
    setAbout('ALL')
    setFinding('ALL')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('complaints.title')}
        description={t('complaints.list.description')}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={status}
          onValueChange={(value) => {
            setStatus(value as ComplaintStatus | 'ALL')
          }}
        >
          <TabsList>
            {COMPLAINT_STATUS_FILTERS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                // Held at Decided while a finding is chosen.
                disabled={finding !== 'ALL' && tab.value !== 'DECIDED'}
              >
                {t(tab.labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Select
          value={about}
          onValueChange={(value) => {
            setAbout(value as ComplaintAbout | 'ALL')
          }}
        >
          <SelectTrigger className="w-56 max-md:h-12" aria-label={t('complaints.fields.about')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMPLAINT_ABOUT_FILTERS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {t('complaints.aboutOption', { label: t(option.labelKey) })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={finding}
          onValueChange={(value) => {
            const next = value as ComplaintFinding | 'ALL'
            setFinding(next)
            if (next !== 'ALL') setStatus('DECIDED')
          }}
        >
          <SelectTrigger className="w-56 max-md:h-12" aria-label={t('complaints.findingFilterLabel')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMPLAINT_FINDING_FILTERS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {t('complaints.findingOption', { label: t(option.labelKey) })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {finding !== 'ALL' ? (
          <p className="text-xs text-muted-foreground">{t('complaints.findingOnlyDecided')}</p>
        ) : null}
      </div>

      <div>
        <ListBody
          query={query}
          label={t('complaints.title')}
          isEmpty={data?.data.length === 0}
          empty={t('complaints.list.empty')}
          failed={t('complaints.list.loadFailed')}
          onClearFilters={filtered ? clearFilters : undefined}
        >
          <DataTable
            label={t('complaints.title')}
            columns={columns}
            data={data?.data ?? []}
            rowKey={(complaint) => complaint.id}
            rowTestId="complaint-row"
          />
        </ListBody>
        <ListPager pager={pager} />
      </div>
    </div>
  )
}
