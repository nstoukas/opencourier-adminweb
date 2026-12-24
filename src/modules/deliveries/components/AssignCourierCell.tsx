import { useAssignDeliveryToCourierMutation } from '@/api/deliveriesApi'
import { useGetAllCouriersQuery } from '@/api/couriersApi'
import { useGetDispatchStopsQuery } from '@/api/dispatchStopApi'
import { shortId } from '@/utils/shortId'
import { enumLabel } from '@/i18n/enumLabel'
import { canBeGivenWork, ridersForAssignment } from '../utils/ridersForAssignment'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Spinner,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useToast,
} from '../../../admin-web-components'
import type { DeliveryAdminDto } from '../../../backend-admin-sdk'
import { DeliveryAdminDtoStatusEnum } from '../../../backend-admin-sdk'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useServerText } from '@/i18n/useServerText'
import {
  BOX_OVER_CAPACITY_WARNING_ID,
  BoxOverCapacity,
  BoxOverCapacityWarning,
  boxOverCapacityOf,
  overCapacityConfirmed,
} from './BoxOverCapacityWarning'

// Only the fields these read, so the Dispatch board can pass its row without fetching the delivery
// (spec 0034, AC-4). `Pick` makes a type from a few fields of another type.
type AssignableDelivery = Pick<DeliveryAdminDto, 'id' | 'status' | 'courierId'>

export function isDeliveryAwaitingCourierAssignment(delivery: AssignableDelivery): boolean {
  return delivery.status === DeliveryAdminDtoStatusEnum.AssigningCourier && !delivery.courierId
}

// `onOpenChange`: the Dispatch board keeps a row on screen while its dialog is open (spec 0101, AC-7).
export function AssignCourierCell({
  delivery,
  onOpenChange,
}: {
  delivery: AssignableDelivery
  onOpenChange?: (open: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [courierId, setCourierId] = useState<string>()
  // Spec 0043 (AC-6): set when the backend said this rider's box would overfill; the next tap confirms.
  const [overCapacity, setOverCapacity] = useState<BoxOverCapacity | null>(null)
  // The admin's tick under the warning; only with it does the next press confirm (review fix).
  const [confirmChecked, setConfirmChecked] = useState(false)
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language, else our own sentence.
  const { errorText } = useServerText()
  const [assignCourier, { isLoading }] = useAssignDeliveryToCourierMutation()
  // Row 219: read afresh each time the dialog opens, so each rider's status is the current one; the picker stays
  // locked until the fresh list lands.
  const { data: couriers = [], isFetching: couriersLoading } = useGetAllCouriersQuery(undefined, {
    skip: !open,
    refetchOnMountOrArgChange: true,
  })

  // Row 369: the server refuses this during a dispatch stop, so the dialog says so before anyone tries. Asked again each
  // time it opens and every 30 s while it is open; if it cannot be read, the server's own refusal still answers.
  const { data: stops, isError: stopsUnknown } = useGetDispatchStopsQuery(undefined, {
    skip: !open,
    refetchOnMountOrArgChange: true,
    pollingInterval: 30_000,
  })
  const stopped = !stopsUnknown && Boolean(stops?.current)
  // useId makes an id no other element on the page has, to tie the button to the line that explains it.
  const stoppedId = useId()

  const canAssign = isDeliveryAwaitingCourierAssignment(delivery)
  // The warning shown is about the rider now chosen; then the button waits for the tick.
  const warningForChosen = overCapacity !== null && overCapacity.courierId === courierId

  // Every way the dialog closes clears the choice and any warning, so reopening never confirms.
  const close = () => {
    setOpen(false)
    onOpenChange?.(false)
    setCourierId(undefined)
    setOverCapacity(null)
    setConfirmChecked(false)
  }

  const handleAssign = async () => {
    if (!courierId) {
      toast({ title: t('deliveries.assign.chooseCourier'), variant: 'destructive' })
      return
    }
    try {
      await assignCourier({
        deliveryId: delivery.id,
        courierId,
        confirmOverCapacity: overCapacityConfirmed(overCapacity, courierId, confirmChecked),
      }).unwrap()
      toast({ title: t('deliveries.assign.assigned') })
      close()
    } catch (error) {
      // The rider choice is locked while the request runs, so this answer is about `courierId`.
      const over = boxOverCapacityOf(error, courierId)
      if (over) {
        setOverCapacity(over)
        setConfirmChecked(false)
        return
      }
      toast({
        title: t('deliveries.assign.failed'),
        description: errorText(error, t('deliveries.assign.failedHint')),
        variant: 'destructive',
      })
    }
  }

  // An open dialog stays (spec 0100, AC-11): the server refuses a send that came too late.
  if (!canAssign && !open) {
    return null
  }

  return (
    <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) {
            setOpen(true)
            onOpenChange?.(true)
          } else close()
        }}
      >
        <DialogTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="shrink-0 whitespace-normal">
            {t('deliveries.assign.button')}
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md" onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>{t('deliveries.assign.button')}</DialogTitle>
            <DialogDescription>{t('deliveries.assign.description', { code: shortId(delivery.id) })}</DialogDescription>
            {/* `role="status"` reads the line out when it appears after the dialog opened; the button names it too. */}
            <div role="status">
              {stopped ? (
                <p id={stoppedId} className="text-sm font-medium text-destructive">
                  {t('deliveries.assign.stopped')}
                </p>
              ) : null}
            </div>
          </DialogHeader>
          <div className="grid gap-2 py-2">
            <Label>{t('deliveries.assign.courier')}</Label>
            <Select
              // Locked while a request runs, so an answer always belongs to the rider on screen.
              disabled={couriersLoading || isLoading}
              value={courierId ?? ''}
              onValueChange={(v) => {
                setCourierId(v)
                // Another rider: their box is asked about afresh.
                setOverCapacity(null)
                setConfirmChecked(false)
              }}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={couriersLoading ? t('common.loading') : t('deliveries.assign.selectCourier')}
                />
              </SelectTrigger>
              <SelectContent>
                {/* Spec 0051: a deactivated rider is never offered as a choice. Row 219: riders who can take the job
                    first, each with their status; an Offline rider would never see the job, so cannot be picked. */}
                {ridersForAssignment(couriers).map((c) => (
                  <SelectItem key={c.id} value={c.id} disabled={!canBeGivenWork(c)}>
                    {c.firstName} {c.lastName}
                    {c.phoneNumber ? ` · ${c.phoneNumber}` : ''}
                    {` · ${enumLabel(t, 'courierStatus', c.status)}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <BoxOverCapacityWarning
            value={warningForChosen ? overCapacity : null}
            checked={confirmChecked}
            onCheckedChange={setConfirmChecked}
          />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant={warningForChosen ? 'destructive' : 'default'}
              disabled={isLoading || stopped || !courierId || (warningForChosen && !confirmChecked)}
              aria-describedby={stopped ? stoppedId : warningForChosen ? BOX_OVER_CAPACITY_WARNING_ID : undefined}
              onClick={() => void handleAssign()}
            >
              {isLoading ? <Spinner className="mr-2" /> : null}
              {warningForChosen ? t('deliveries.assign.anyway') : t('deliveries.assign.button')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
