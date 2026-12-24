import React, { useId, useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BOX_OVER_CAPACITY_WARNING_ID,
  BoxOverCapacity,
  BoxOverCapacityWarning,
  boxOverCapacityOf,
  overCapacityConfirmed,
} from './BoxOverCapacityWarning'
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
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useToast,
} from '@/admin-web-components'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { useReassignDeliveryMutation } from '@/api/deliveriesApi'
import { useGetAllCouriersQuery } from '@/api/couriersApi'
import { useGetDispatchStopsQuery } from '@/api/dispatchStopApi'
import { shortId } from '@/utils/shortId'
import { enumLabel } from '@/i18n/enumLabel'
import { payoutPolicyName } from '@/utils/payoutPolicyName'
import { canBeGivenWork, ridersForAssignment } from '../utils/ridersForAssignment'
import { useGetDispatchSettingsQuery } from '@/api/configApi'
import { listPayoutPolicies, previewReassignmentPayout } from '@/utils/reassignmentPayout'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { showMessage } from '@/i18n/shownMessage'

const ONGOING_DELIVERY_STATUSES: string[] = [
  'ACCEPTED',
  'DISPATCHED',
  'COURIER_ARRIVED_AT_PICKUP_LOCATION',
  'PICKED_UP',
  'ON_THE_WAY',
  'COURIER_ARRIVED_AT_DROPOFF_LOCATION',
]

// Mirrors DELIVERY_ONGOING_STATUSES in opencourier-backend/src/shared-types/stateMachine.ts (row 175 compares them).
// ASSIGNING_COURIER is deliberately absent — AssignCourierCell already covers that state.
export function canReassignDelivery(delivery: DeliveryAdminDto): boolean {
  if (!delivery.courierId) {
    return false
  }
  return ONGOING_DELIVERY_STATUSES.includes(delivery.status as string)
}

interface ReassignCourierDialogProps {
  delivery: DeliveryAdminDto
}

// Modal dialog allowing admins to reassign an ongoing delivery to a new rider and calculate compensation.
export const ReassignCourierDialog: React.FC<ReassignCourierDialogProps> = ({ delivery }) => {
  const [open, setOpen] = useState(false)
  const [newCourierId, setNewCourierId] = useState<string>('')
  const [selectedPolicy, setSelectedPolicy] = useState<string>('')
  const [message, setMessage] = useState<string>('')
  // Spec 0043 (AC-6): set when the backend said the new rider's box would overfill; the next tap confirms.
  const [overCapacity, setOverCapacity] = useState<BoxOverCapacity | null>(null)
  // The admin's tick under the warning; only with it does the next press confirm (review fix).
  const [confirmChecked, setConfirmChecked] = useState(false)
  // The warning shown is about the rider now chosen; then the button waits for the tick.
  const warningForChosen = overCapacity !== null && overCapacity.courierId === newCourierId

  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // Money in the reader's language (spec 0054, AC-3).
  const f = useFormat()
  // errorText: the server's refusal in the reader's language, else our own sentence.
  const { errorText } = useServerText()
  const [reassignDelivery, { isLoading }] = useReassignDeliveryMutation()

  // Row 219 review: read afresh each time the dialog opens, so each rider's status is the current one (the page keeps an
  // older copy of the list); the picker stays locked until the fresh list lands.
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

  const { data: config } = useGetDispatchSettingsQuery(undefined, { skip: !open })

  const policyOptions = listPayoutPolicies(config?.reassignmentPayoutPolicies, config?.reassignmentPayoutDefaultPolicy)

  useEffect(() => {
    if (open) {
      setNewCourierId('')
      setMessage('')
      setOverCapacity(null)
      setConfirmChecked(false)
      const options = listPayoutPolicies(config?.reassignmentPayoutPolicies, config?.reassignmentPayoutDefaultPolicy)
      const defaultPol = options.find((p) => p.isDefault)?.key || options[0]?.key || ''
      setSelectedPolicy(defaultPol)
    }
  }, [open, config])

  // An open dialog stays (spec 0100, AC-11): the server refuses a send that came too late.
  if (!canReassignDelivery(delivery) && !open) {
    return null
  }

  const currentCourier = couriers.find((c) => c.id === delivery.courierId)
  const currentCourierName = currentCourier
    ? `${currentCourier.firstName} ${currentCourier.lastName}`.trim()
    : delivery.courierId ?? ''

  // Spec 0051 (cross check 14, row 108 review): a deactivated rider is never offered as a choice.
  // Row 219: riders who can take the job first, Offline last; deactivated riders and the current one left out.
  const availableCouriers = ridersForAssignment(couriers, delivery.courierId)

  // The SDK types this `number | null`, but its FromJSON copies the key with no default, so a
  // response that omits it leaves `undefined` here. This is the piece-rate a dropped rider is
  // paid from: both cases stay checked, and the `as` widening is what keeps TypeScript
  // agreeing the `=== undefined` test below is real.
  const totalCompensation = delivery.totalCompensation as number | null | undefined

  const preview = previewReassignmentPayout(
    config?.reassignmentPayoutPolicies,
    config?.reassignmentPayoutDefaultPolicy,
    selectedPolicy || undefined,
    totalCompensation,
  )

  const currencyCode = delivery.currencyCode
  const formattedAmount = f.money(preview.ok ? preview.amount : 0, currencyCode)
  const formattedTotal = f.money(totalCompensation ?? 0, currencyCode)

  const handleReassign = async () => {
    if (!newCourierId || !preview.ok) return

    try {
      await reassignDelivery({
        deliveryId: delivery.id,
        courierId: newCourierId,
        payoutPolicy: selectedPolicy,
        message: message.trim() || undefined,
        confirmOverCapacity: overCapacityConfirmed(overCapacity, newCourierId, confirmChecked),
      }).unwrap()

      toast({
        title: t('deliveries.reassign.done', { name: currentCourierName, amount: formattedAmount }),
      })

      setOpen(false)
    } catch (err: any) {
      // The rider choice is locked while the request runs, so this answer is about `newCourierId`.
      const over = boxOverCapacityOf(err, newCourierId)
      if (over) {
        setOverCapacity(over)
        setConfirmChecked(false)
        return
      }
      toast({
        title: t('deliveries.reassign.failed'),
        description: errorText(err, t('deliveries.reassign.failedFallback')),
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="shrink-0">
            {t('deliveries.reassign.button')}
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md" onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>{t('deliveries.reassign.button')}</DialogTitle>
            <DialogDescription>{t('deliveries.reassign.description', { code: shortId(delivery.id) })}</DialogDescription>
            {/* `role="status"` reads the line out when it appears after the dialog opened; the button names it too. */}
            <div role="status">
              {stopped ? (
                <p id={stoppedId} className="text-sm font-medium text-destructive">
                  {t('deliveries.reassign.stopped')}
                </p>
              ) : null}
            </div>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs text-muted-foreground">{t('deliveries.reassign.currentRider')}</Label>
              <div className="font-medium text-sm mt-0.5">{currentCourierName}</div>
            </div>

            <div className="space-y-1">
              <Label>{t('deliveries.reassign.newRider')}</Label>
              <Select
                // Locked while a request runs, so an answer always belongs to the rider on screen.
                disabled={couriersLoading || isLoading}
                value={newCourierId}
                onValueChange={(value) => {
                  setNewCourierId(value)
                  // Another rider: their box is asked about afresh.
                  setOverCapacity(null)
                  setConfirmChecked(false)
                }}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      couriersLoading ? t('deliveries.reassign.loadingRiders') : t('deliveries.reassign.selectRider')
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {availableCouriers.map((c) => (
                    // Row 219: each rider's status is shown, and an Offline rider cannot be picked: they would never
                    // see the job (the server refuses it too).
                    <SelectItem key={c.id} value={c.id} disabled={!canBeGivenWork(c)}>
                      {c.firstName} {c.lastName}
                      {c.phoneNumber ? ` · ${c.phoneNumber}` : ''}
                      {` · ${enumLabel(t, 'courierStatus', c.status)}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>{t('deliveries.reassign.policyLabel')}</Label>
              <Select value={selectedPolicy} onValueChange={setSelectedPolicy}>
                <SelectTrigger>
                  <SelectValue placeholder={t('deliveries.reassign.selectPolicy')} />
                </SelectTrigger>
                <SelectContent>
                  {policyOptions.map((opt) => (
                    <SelectItem key={opt.key} value={opt.key}>
                      {t('deliveries.reassign.policyOption', {
                        policy: payoutPolicyName(t, opt.key),
                        percent: opt.percent,
                      })}{' '}
                      {opt.isDefault ? t('deliveries.reassign.default') : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="bg-muted/40 p-3 rounded-md text-sm border">
              <Label className="text-xs text-muted-foreground block mb-1">
                {t('deliveries.reassign.previewTitle')}
              </Label>
              {!preview.ok ? (
                <div className="text-destructive font-medium">{showMessage(preview.reason, t)}</div>
              ) : totalCompensation === null || totalCompensation === undefined ? (
                <div>{t('deliveries.reassign.noPieceRate')}</div>
              ) : (
                <div>
                  {t('deliveries.reassign.willBeAwarded', { name: currentCourierName })}{' '}
                  <span className="font-semibold">{formattedAmount}</span>{' '}
                  {t('deliveries.reassign.percentOfTotal', { percent: preview.percent, total: formattedTotal })}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="reassign-reason">{t('deliveries.reassign.reasonLabel')}</Label>
              <Input
                id="reassign-reason"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('deliveries.reassign.reasonPlaceholder')}
              />
            </div>
          </div>

          <BoxOverCapacityWarning
            value={warningForChosen ? overCapacity : null}
            checked={confirmChecked}
            onCheckedChange={setConfirmChecked}
          />

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant={warningForChosen ? 'destructive' : 'default'}
              disabled={isLoading || stopped || !newCourierId || !preview.ok || (warningForChosen && !confirmChecked)}
              aria-describedby={stopped ? stoppedId : warningForChosen ? BOX_OVER_CAPACITY_WARNING_ID : undefined}
              onClick={handleReassign}
            >
              {isLoading ? <Spinner className="mr-2" /> : null}
              {warningForChosen ? t('deliveries.reassign.anyway') : t('deliveries.reassign.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
