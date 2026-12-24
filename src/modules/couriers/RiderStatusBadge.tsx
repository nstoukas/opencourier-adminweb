import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/admin-web-components'
import type { CourierAdminDto } from '@/backend-admin-sdk'

// Whether the rider works now, or "Deactivated" for one who left: their stored status would read as a rider on a break
// (spec 0051, AC-6). The couriers list and the rider's page draw the same one.
// `Pick<Type, 'a' | 'b'>` is the same type with only the named fields kept.
export function RiderStatusBadge({ courier }: { courier: Pick<CourierAdminDto, 'status' | 'deactivatedAt'> }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  if (!courier.deactivatedAt) return <StatusBadge kind="courier" status={courier.status} />
  return (
    <span className="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-xs font-medium">
      {t('couriers.list.deactivated')}
    </span>
  )
}
