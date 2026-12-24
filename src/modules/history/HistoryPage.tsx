import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import {
  Badge,
  Button,
  DataTable,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type DataTableColumn,
} from '@/admin-web-components'
import { useGetAdminHistoryQuery, useGetAdminsQuery } from '@/api/adminHistoryApi'
import { useGetDispatchSettingsQuery } from '@/api/configApi'
import { useGetAllCouriersQuery } from '@/api/couriersApi'
import type { AdminHistoryEventDto } from '@/backend-admin-sdk'
import { EventSentence } from '@/components/details/EventSentence'
import { ListBody } from '@/components/lists/ListBody'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useAdminLabels } from '@/hooks/useAdminLabels'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { courierName } from '@/modules/couriers/courierDisplay'
import { eventTypeLabel } from '@/utils/deliveryEventDisplay'
import { adminIdsIn, namedEventParams } from '@/utils/eventPeople'
import { payoutPolicyName } from '@/utils/payoutPolicyName'
import { shownReference } from '@/utils/orderReference'
import { shortId } from '@/utils/shortId'
import { dayProblem, filtersFromQuery, type HistoryFilters } from './historyFilters'

// The picker's "Everyone": a select option can't have an empty value.
const EVERYONE = 'ALL'

// Spec 0107 (AC-10 to AC-12): what admins did on deliveries, newest first. To look something up, never to measure a
// colleague: no total, no count, no order by person. Do not add one.
export function HistoryPage() {
  const { t } = useTranslation()
  const router = useRouter()
  // The filters live in the address (an account id and days, never a name), so the page can be reloaded.
  const filters = filtersFromQuery(router.query)
  const problem = dayProblem(filters)
  const show = (next: HistoryFilters) => {
    // Only the filters that are set, so the address stays short.
    const query = Object.fromEntries(Object.entries(next).filter(([, value]) => value))
    // `replace`, not `push`: Back leaves the page instead of undoing one filter at a time.
    void router.replace({ pathname: EAdminRoutes.HISTORY, query }, undefined, { shallow: true })
  }

  return (
    <div>
      <PageHeader title={t('history.title')} description={t('history.description')} />
      <HistoryFilterRow filters={filters} onChange={show} />
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {t(problem)}
        </p>
      ) : (
        // `key`: other filters make another list, so React starts it afresh, on its newest page.
        <HistoryList
          key={JSON.stringify(filters)}
          filters={filters}
          ready={router.isReady}
          onClearFilters={() => show({})}
        />
      )}
    </div>
  )
}

function HistoryFilterRow({
  filters,
  onChange,
}: {
  filters: HistoryFilters
  onChange: (next: HistoryFilters) => void
}) {
  const { t } = useTranslation()
  const { data: admins = [], isError } = useGetAdminsQuery()
  // An account in the address that the list does not hold (not loaded yet, or no admin's) still needs an option.
  const chosen = filters.adminUserId
  const missing = chosen !== undefined && !admins.some((admin) => admin.id === chosen)
  return (
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor="history-admin">{t('history.admin')}</Label>
        <Select
          value={chosen ?? EVERYONE}
          onValueChange={(value) => onChange({ ...filters, adminUserId: value === EVERYONE ? undefined : value })}
        >
          <SelectTrigger id="history-admin" className="w-72 max-w-full max-md:h-12">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EVERYONE}>{t('history.everyone')}</SelectItem>
            {missing ? <SelectItem value={chosen}>{shortId(chosen)}</SelectItem> : null}
            {admins.map((admin) => (
              <SelectItem key={admin.id} value={admin.id}>
                {admin.closedAt ? t('history.closedLogin', { name: admin.label }) : admin.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <DayField id="history-from" label={t('history.from')} value={filters.from} onChange={(from) => onChange({ ...filters, from })} />
      <DayField id="history-to" label={t('history.to')} value={filters.to} onChange={(to) => onChange({ ...filters, to })} />
      {isError ? (
        <p role="alert" className="w-full text-sm text-destructive">
          {t('history.adminsFailed')}
        </p>
      ) : null}
    </div>
  )
}

function DayField({
  id,
  label,
  value = '',
  onChange,
}: {
  id: string
  label: string
  value?: string
  onChange: (day: string | undefined) => void
}) {
  // What is in the box while it has the focus; null when it shows the filter itself. A year being typed passes through
  // "0002", "0020"…, and the address answers a moment later, so the box keeps its own text until the focus leaves.
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="date"
        className="max-md:h-12"
        // Without a last day, Chrome takes a year of six digits.
        max="9999-12-31"
        value={typed ?? value}
        onChange={(event) => {
          const day = event.target.value
          setTyped(day)
          // Only a whole year asks the server.
          if (day === '' || day >= '2000') onChange(day || undefined)
        }}
        onBlur={() => setTyped(null)}
      />
    </div>
  )
}

function HistoryList({
  filters,
  ready,
  onClearFilters,
}: {
  filters: HistoryFilters
  ready: boolean
  onClearFilters: () => void
}) {
  const { t } = useTranslation()
  const f = useFormat()
  const { eventText, errorText } = useServerText()
  // The places of the pages passed on the way here, newest first; none on the newest page. Newer drops the last one.
  const [cursors, setCursors] = useState<string[]>([])
  const query = useGetAdminHistoryQuery(
    { ...filters, cursor: cursors[cursors.length - 1] },
    // `skip`: the address is read only once the page runs in the browser. Asked anew at each visit, since other
    // admins' acts change nothing here.
    { skip: !ready, refetchOnMountOrArgChange: true }
  )
  // `currentData`: never the last page's lines while the next one loads.
  const page = query.currentData
  const events = page?.events ?? []

  const { data: couriers = [] } = useGetAllCouriersQuery()
  const courierNameById = useMemo(() => new Map(couriers.map((c) => [c.id, courierName(c, t)])), [couriers, t])
  const adminLabel = useAdminLabels(events.flatMap((event) => adminIdsIn(event.messageParams)))
  const policyNames = useGetDispatchSettingsQuery().data?.reassignmentPayoutPolicyNames
  // The sentence names people, not ids, as on the delivery's own page.
  const sentenceOf = (event: AdminHistoryEventDto) => {
    if (!event.messageParams) return eventText(event)
    const names = {
      rider: (id: string) => courierNameById.get(id) || null,
      restaurant: (id: string) => (id === event.partnerId && event.pickupBusinessName ? event.pickupBusinessName : null),
      admin: adminLabel,
      policy: (name: string) => payoutPolicyName(t, name, policyNames, f.language),
    }
    return eventText({ ...event, messageParams: namedEventParams(event.messageParams, names) })
  }

  const columns: DataTableColumn<AdminHistoryEventDto>[] = [
    {
      id: 'when',
      head: t('history.when'),
      className: 'align-top md:whitespace-nowrap',
      // When it was recorded: the time the day filter goes by.
      cell: (event) => f.dateTime(event.createdAt),
    },
    {
      id: 'admin',
      head: t('history.admin'),
      className: 'align-top break-words',
      cell: (event) =>
        event.adminLabel ?? <span className="text-muted-foreground">{t('enums.eventActor.ADMIN')}</span>,
    },
    {
      id: 'act',
      head: t('history.act'),
      className: 'align-top md:w-2/5',
      cell: (event) => (
        <div className="space-y-1 break-words">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
            {eventTypeLabel(t, event.type)}
            {event.transitionSuccessful ? null : (
              <Badge variant="destructive">{t('deliveries.timeline.didNotTakeEffect')}</Badge>
            )}
          </p>
          <EventSentence message={sentenceOf(event)} />
        </div>
      ),
    },
    {
      id: 'order',
      head: t('history.order'),
      className: 'align-top break-words',
      cell: (event) => {
        const reference = shownReference(event.orderReference)
        return (
          <>
            <Link
              href={{ pathname: EAdminRoutes.DELIVERY_DETAILS, query: { deliveryId: event.deliveryId } }}
              className="underline underline-offset-2"
            >
              {/* The legs of one order share a reference, so the short id always stands beside it. */}
              {reference ? `${reference} · ` : ''}
              <span className="font-mono">{shortId(event.deliveryId)}</span>
            </Link>
            <span className="block text-muted-foreground">{event.pickupBusinessName}</span>
          </>
        )
      },
    },
  ]

  const filtered = Object.values(filters).some(Boolean)
  const older = page?.nextCursor
  return (
    <>
      <ListBody
        query={query}
        label={t('history.title')}
        isEmpty={page?.events.length === 0}
        empty={t('history.empty')}
        failed={errorText(query.error, t('history.loadFailed'))}
        onClearFilters={filtered ? onClearFilters : undefined}
      >
        <DataTable label={t('history.title')} columns={columns} data={events} rowKey={(event) => event.id} />
      </ListBody>
      {cursors.length > 0 || older ? (
        <div className="mt-4 flex justify-end gap-2 max-md:justify-between">
          {/* aria-disabled, not disabled: a disabled button drops the keyboard's place. */}
          <Button
            type="button"
            variant="outline"
            className="max-md:h-12 aria-disabled:cursor-default aria-disabled:opacity-50"
            aria-disabled={cursors.length === 0}
            onClick={() => setCursors((passed) => passed.slice(0, -1))}
          >
            {t('history.newer')}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="max-md:h-12 aria-disabled:cursor-default aria-disabled:opacity-50"
            aria-disabled={!older}
            onClick={() => (older ? setCursors((passed) => [...passed, older]) : undefined)}
          >
            {t('history.older')}
          </Button>
        </div>
      ) : null}
    </>
  )
}
