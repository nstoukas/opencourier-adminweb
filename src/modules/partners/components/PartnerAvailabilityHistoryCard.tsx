import React from 'react'
import { useTranslation } from 'react-i18next'
// TFunction is the type of t, so a plain helper can take it as a parameter.
import type { TFunction } from 'i18next'
import { useGetPartnerAvailabilityChangesQuery } from '@/api/partnersApi'
import type { PartnerAvailabilityChangeAdminDto } from '@/backend-admin-sdk'
import { DetailCard } from '@/components/details/DetailCard'
import { Timeline } from '@/components/details/Timeline'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useFormat, type Formats } from '@/i18n/useFormat'
import { adminLabel } from '@/utils/adminLabel'

// Read again as the page's own state is, while the tab is visible.
const REFRESH_MS = 30_000

// One history line in the reader's language. It takes t and the formats because its sentences carry values.
function changeWords(change: PartnerAvailabilityChangeAdminDto, t: TFunction, f: Formats): string {
  switch (change.action) {
    case 'BUSY_ON':
      return t('partners.availability.change.busyOn', { minutes: change.extraMinutes })
    case 'BUSY_OFF':
      return t('partners.availability.change.busyOff')
    case 'PAUSED':
      // f.dateTime reads "—" for a missing date, as this line always did.
      return t('partners.availability.change.pausedUntil', { date: f.dateTime(change.pausedUntil) })
    case 'RESUMED':
      return t('partners.availability.change.resumed')
    case 'DISABLED':
      // The reason is the representative's own words, shown as written. It is erased after the co-op's period (spec 0078).
      return change.reason
        ? t('partners.availability.change.disabled', { reason: change.reason })
        : t('partners.availability.change.disabledNoReason')
    case 'ENABLED':
      return t('partners.availability.change.enabled')
  }
}

// Spec 0029 (AC-9): who paused, resumed, disabled or enabled this restaurant, newest first as the server sends it. A card
// of its own (spec 0100), last at the side, because a restaurant that pauses often makes it long.
export function PartnerAvailabilityHistoryCard({ partnerId }: { partnerId: string }) {
  const { t } = useTranslation()
  const f = useFormat()
  // 0 while the tab is in the background: RTK Query does not poll at 0.
  const pageVisible = usePageVisible()
  const changesQuery = useGetPartnerAvailabilityChangesQuery(
    { id: partnerId },
    { refetchOnFocus: true, pollingInterval: pageVisible ? REFRESH_MS : 0 },
  )
  // A failed refresh keeps the lines on screen.
  const changes = changesQuery.currentData

  return (
    <DetailCard title={t('partners.availability.history')}>
      {changes === undefined ? (
        changesQuery.isError ? (
          <p className="text-destructive">{t('partners.availability.historyFailed')}</p>
        ) : (
          <p className="text-muted-foreground">{t('common.loading')}</p>
        )
      ) : changes.length === 0 ? (
        <p className="text-muted-foreground">{t('partners.availability.noChanges')}</p>
      ) : (
        <Timeline
          spread="days"
          items={changes.map((change) => ({
            id: change.id,
            at: change.createdAt,
            title: changeWords(change, t, f),
            by: (
              <>
                {/* The role code as words; a role this copy does not know is shown as its code. */}
                {t(`partners.availability.actorRole.${change.actorRole}`, { defaultValue: change.actorRole })}
                {/* Row 268: "Name (login email)" when an admin set a name, else the login email alone. */}
                {change.actorName || change.actorEmail ? ` · ${adminLabel(change.actorName, change.actorEmail)}` : ''}
              </>
            ),
          }))}
        />
      )}
    </DetailCard>
  )
}
