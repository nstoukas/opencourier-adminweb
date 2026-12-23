import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSubmitDeliveryEventMutation } from '@/api/deliveriesApi'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Menu,
  MenuItem,
  MenuItems,
  MenuTrigger,
  useToast,
} from '@/admin-web-components'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { useServerText } from '@/i18n/useServerText'
import { courierIdForAdminEvent } from '@/modules/deliveries/utils/adminEvents'
import { transitionsForStatus, type EnumDeliveryEventType } from '@/shared-types'
import { eventTypeLabel, statusText } from '@/utils/deliveryEventDisplay'

// What the admin was asked about, kept from the moment the question opened.
type Asked = { eventType: EnumDeliveryEventType; status: string; courierId: string | undefined }

// Spec 0100 (AC-10): the steps an admin may take by hand, each asked again before it is sent. The page asks the server
// again every 30 s, so the offer can move to another rider while the question is open: the answer then goes to nobody,
// rather than accept for a rider the admin never saw.
export function ChangeStatusMenu({
  delivery,
  events,
  riderName,
}: {
  delivery: DeliveryAdminDto
  // From adminEventsForStatus, without the cancel. No menu when empty.
  events: EnumDeliveryEventType[]
  // The words for a rider's id.
  riderName: (courierId: string) => string
}) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language, else our own sentence.
  const { errorText } = useServerText()
  const { toast } = useToast()
  const [submitDeliveryEvent, { isLoading }] = useSubmitDeliveryEventMutation()
  const [asked, setAsked] = useState<Asked | null>(null)
  // Kept while the dialog fades away, so its words do not change on the way out.
  const [open, setOpen] = useState(false)
  // The menu can be gone once the status changed; the box around it then takes the keyboard's place.
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  // The new status usually arrives after the dialog closed, and takes the button away with the keyboard's place on it.
  const gaveFocusBack = useRef(false)
  const noMenu = events.length === 0
  useEffect(() => {
    if (noMenu && gaveFocusBack.current && document.activeElement === document.body) {
      // Without a scroll: the reader may be far down the page by now.
      box.current?.focus({ preventScroll: true })
    }
    if (noMenu) gaveFocusBack.current = false
  }, [noMenu])

  const ask = (eventType: EnumDeliveryEventType) => {
    setAsked({ eventType, status: delivery.status, courierId: courierIdForAdminEvent(eventType, delivery) })
    setOpen(true)
  }

  const send = async () => {
    if (!asked) return
    const moved =
      delivery.status !== asked.status || courierIdForAdminEvent(asked.eventType, delivery) !== asked.courierId
    if (moved) {
      setOpen(false)
      toast({ title: t('deliveries.details.movedMeanwhile'), variant: 'destructive' })
      return
    }
    try {
      const updated = await submitDeliveryEvent({
        deliveryId: delivery.id,
        eventType: asked.eventType,
        courierId: asked.courierId,
      }).unwrap()
      // Row 347: when two people act at once the server can answer 200 and leave our step out, so its answer is read.
      // The words say only where the delivery stands now: a rider's next tap can also have moved it on already.
      const reached = updated.status === transitionsForStatus(asked.status)[asked.eventType]
      if (!reached && asked.courierId && updated.status === asked.status && updated.matchedCourierId === asked.courierId) {
        // An accept whose offer had just ended: the server then sends that rider a new offer instead.
        toast({
          title: t('deliveries.details.notAcceptedYet'),
          description: t('deliveries.details.offerOpenTo', { name: riderName(asked.courierId) }),
        })
      } else if (!reached) {
        const status = statusText(t, updated.status)
        const unchanged = updated.status === asked.status
        toast({
          title: unchanged ? t('deliveries.details.statusUnchanged') : t('deliveries.details.statusMovedMeanwhile'),
          description: unchanged
            ? t('deliveries.details.statusStill', { status })
            : t('deliveries.details.statusNow', { status }),
          variant: unchanged ? 'destructive' : undefined,
        })
      }
    } catch (error) {
      toast({
        title: t('deliveries.details.transitionFailed'),
        description: errorText(error, t('deliveries.details.transitionFailedDescription')),
        variant: 'destructive',
      })
    }
    setOpen(false)
  }

  return (
    <div ref={box} tabIndex={-1} className="focus:outline-none">
      {events.length ? (
        <Menu>
          <MenuTrigger ref={trigger} className="w-auto gap-2">
            {t('deliveries.details.changeStatus')}
          </MenuTrigger>
          <MenuItems>
            {events.map((eventType) => (
              <MenuItem key={eventType} onClick={() => ask(eventType)}>
                {eventTypeLabel(t, eventType)}
              </MenuItem>
            ))}
          </MenuItems>
        </Menu>
      ) : null}
      <AlertDialog open={open} onOpenChange={(next) => !next && !isLoading && setOpen(false)}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            gaveFocusBack.current = true
            ;(trigger.current ?? box.current)?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deliveries.details.changeStatus')}</AlertDialogTitle>
            <AlertDialogDescription>
              {asked ? t('deliveries.details.confirmEvent', { event: eventTypeLabel(t, asked.eventType) }) : null}
              {asked?.courierId
                ? ` ${t('deliveries.details.confirmEventFor', { name: riderName(asked.courierId) })}`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLoading}>{t('common.cancel')}</AlertDialogCancel>
            {/* A plain Button, so the dialog stays open until the server answers. */}
            <Button type="button" disabled={isLoading} onClick={() => void send()}>
              {t('deliveries.details.changeStatus')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
