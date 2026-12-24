import React from 'react'
import { useTranslation } from 'react-i18next'
import { Button, DetailList, StatusBadge, useToast } from '@/admin-web-components'
import { useSetCourierStatusMutation } from '@/api/couriersApi'
import type { CourierAdminDto } from '@/backend-admin-sdk'
import { CardActions, DetailCard } from '@/components/details/DetailCard'
import { PhoneLink } from '@/components/details/PhoneLink'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { useIsAdmin } from '@/modules/auth/role'
import { isErasedRider } from './courierDisplay'

const CHOICES = ['ONLINE', 'OFFLINE'] as const

// Spec 0108 (AC-4): whether the rider works now, and setting them Online or Offline, for an admin and a dispatcher. The server
// records who did it, and the rider sees it. Going Offline ends their open offers.
export function CourierStatusCard({ courier, name }: { courier: CourierAdminDto; name: string }) {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat formats dates in it.
  const { t } = useTranslation()
  const f = useFormat()
  const { errorText } = useServerText()
  const { toast } = useToast()
  const isAdmin = useIsAdmin()
  const [setStatus, { isLoading }] = useSetCourierStatusMutation()
  const deactivatedAt = courier.deactivatedAt

  const change = async (status: (typeof CHOICES)[number]) => {
    if (isLoading) return
    try {
      await setStatus({ id: courier.id, status }).unwrap()
      toast({ title: t(`couriers.status.done.${status}`, { name }) })
    } catch (error: unknown) {
      toast({ title: errorText(error, t('couriers.status.failed')), variant: 'destructive' })
    }
  }

  return (
    <DetailCard title={t('couriers.list.status')}>
      {deactivatedAt ? (
        // The Account card, which only an admin sees, has the date.
        <p>
          {isAdmin
            ? t('couriers.account.deactivated')
            : t('couriers.account.deactivatedOn', { date: f.dateTime(deactivatedAt) })}
        </p>
      ) : (
        <StatusBadge kind="courier" status={courier.status} />
      )}
      {/* An admin has the phone on the Account card, which a dispatcher doesn't see. */}
      {isAdmin || isErasedRider(courier) ? null : (
        <DetailList
          items={[
            {
              label: t('couriers.field.phoneNumber'),
              value: courier.phoneNumber ? <PhoneLink phone={courier.phoneNumber} /> : t('couriers.details.noPhone'),
            },
          ]}
        />
      )}
      {deactivatedAt ? null : (
        <CardActions>
          {/* On Last Call both are a change. */}
          {CHOICES.filter((status) => status !== courier.status).map((status) => (
            <Button
              key={status}
              type="button"
              variant="outline"
              aria-disabled={isLoading}
              className="aria-disabled:cursor-default aria-disabled:opacity-50"
              onClick={() => void change(status)}
            >
              {t(`couriers.status.set.${status}`)}
            </Button>
          ))}
        </CardActions>
      )}
    </DetailCard>
  )
}
