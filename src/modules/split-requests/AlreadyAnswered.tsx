import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, Button } from '@/admin-web-components'
import type { SplitRequestAdminDto } from '@/backend-admin-sdk'
import { useGetDeliveryEventsQuery } from '@/api/deliveriesApi'
import { useServerText } from '@/i18n/useServerText'
import { shortId } from '@/utils/shortId'

// How a split request ended, by the code of its line in the order's record. A Map finds only the codes listed here.
const HOW = new Map([
  ['SPLIT_CONFIRMED', 'splitRequests.already.confirmed'],
  ['SPLIT_REFUSED', 'splitRequests.already.refused'],
  ['SPLIT_LEFT', 'splitRequests.already.left'],
  ['SPLIT_VOIDED', 'splitRequests.already.voided'],
])

type Props = { request: SplitRequestAdminDto; error: unknown; onClose: () => void }

// Row 394: someone answered first. The row leaves the list at once, so what happened is said here, above the list,
// until it is closed.
export function AlreadyAnswered({ request, error, onClose }: Props) {
  const { t } = useTranslation()
  const { errorText } = useServerText()
  // Read afresh each time: the colleague's line was written a moment ago.
  const { data: events } = useGetDeliveryEventsQuery(
    { deliveryId: request.deliveryId },
    { refetchOnMountOrArgChange: true },
  )
  // An order can be asked about twice, so only this request's own line counts.
  const ending = events?.find(
    (event) => event.messageParams?.splitId === request.id && HOW.has(event.messageCode ?? ''),
  )
  const how = HOW.get(ending?.messageCode ?? '')
  return (
    <Alert variant="warning">
      <AlertDescription className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-medium">
            {request.restaurantName || '—'}{' '}
            <Link href={`/deliveries/${request.deliveryId}`} className="font-mono underline">
              {shortId(request.deliveryId)}
            </Link>
          </p>
          <p>{errorText(error, t('splitRequests.saveFailed'))}</p>
          {how ? (
            <p>
              {t(how, {
                name: ending?.adminLabel ?? t('splitRequests.already.someone'),
                number: ending?.messageParams?.count,
              })}
            </p>
          ) : null}
        </div>
        <Button type="button" variant="outline" size="sm" className="max-md:min-h-12" onClick={onClose}>
          {t('common.close')}
        </Button>
      </AlertDescription>
    </Alert>
  )
}
