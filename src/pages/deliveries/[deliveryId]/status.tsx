import { useGetDeliveryQuery, useSubmitDeliveryEventMutation } from '@/api/deliveriesApi'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { PageHeader } from '@/components/layouts/PageHeader'
import { useAdminPageNavigator } from '@/hooks/useAdminPageNavigator'
import { useOrderStatusForm } from '@/modules/deliveries/hooks/form/useOrderStatusForm'
import { OrderEventFormValues } from '@/modules/deliveries/types'
import { adminEventsForStatus, courierIdForAdminEvent } from '@/modules/deliveries/utils/adminEvents'
import { customerText } from '@/modules/deliveries/utils/customerErased'
import { CancelDeliveryDialog } from '@/modules/deliveries/components/CancelDeliveryDialog'
import { EnumDeliveryEventType } from '@/shared-types'
import { eventTypeLabel, statusText } from '@/utils/deliveryEventDisplay'
import { useServerText } from '@/i18n/useServerText'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Spinner,
  StatusBadge,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useToast,
} from '../../../admin-web-components'
import { omit } from 'lodash'
import type { NextPage } from 'next'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'

// The admin override: move one delivery by hand by submitting a DeliveryEvent.
// The backend's state machine decides the resulting status, never this page.
const DeliveryStatusPage: NextPage = () => {
  const router = useRouter()
  const { goToDeliveryDetails } = useAdminPageNavigator()
  // The file is named [deliveryId], so that is the query key Next.js fills in.
  const deliveryId = typeof router.query.deliveryId === 'string' ? router.query.deliveryId : ''
  const { data } = useGetDeliveryQuery({ id: deliveryId })
  const [submitDeliveryEvent, { isLoading }] = useSubmitDeliveryEventMutation()
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language, else our own sentence.
  const { errorText } = useServerText()

  const form = useOrderStatusForm()

  const handleFormSubmit = async (values: OrderEventFormValues) => {
    const eventType = values.eventType
    // The form's schema already refuses an empty choice; this check tells TypeScript so.
    if (!data || !eventType) return
    // People read words, not enum codes: the status in the badge's words, the event in the
    // timeline's words (an event is something that happened, so its name differs from a status).
    const eventName = eventTypeLabel(t, eventType)
    if (!confirm(t('deliveries.statusPage.confirm', { event: eventName, status: statusText(t, data.status) }))) return

    try {
      const updated = await submitDeliveryEvent({
        deliveryId: data.id,
        eventType,
        courierId: courierIdForAdminEvent(eventType, data),
      }).unwrap()
      // Report the status the server came back with, not the one we hoped for: the backend
      // ignores an event it has no transition for, and still answers with success.
      if (updated.status === data.status) {
        toast({
          title: t('deliveries.statusPage.nothingChanged'),
          description: t('deliveries.statusPage.notApplied', { event: eventName, status: statusText(t, updated.status) }),
        })
      } else {
        toast({
          title: t('deliveries.statusPage.submitted'),
          description: t('deliveries.statusPage.statusNow', { status: statusText(t, updated.status) }),
        })
      }
      form.reset()
    } catch (error: any) {
      toast({
        title: t('deliveries.statusPage.submitFailed'),
        // Show the backend's own reason (for example "courierId is required") when there is one.
        description: errorText(error, t('deliveries.details.transitionFailedDescription')),
        variant: 'destructive',
      })
    }
  }

  // Spec 0078 (AC-5): nothing moves a delivery whose customer is erased; there is nobody left to deliver to.
  const allowedEvents = data && !data.customerErasedAt ? adminEventsForStatus(data.status, data) : []
  // Row 254: a cancel goes only through its own dialog, which asks who asked for it (spec 0015, AC-5), as on the
  // delivery page; the menu here offers every other step.
  const canCancel = allowedEvents.includes(EnumDeliveryEventType.CANCELED)
  const possibleEvents = allowedEvents.filter((eventType) => eventType !== EnumDeliveryEventType.CANCELED)

  return (
    <DefaultLayout>
      {data ? (
        <Button variant="link" className="p-0" onClick={() => goToDeliveryDetails(data.id)}>
          {t('deliveries.statusPage.back')}
        </Button>
      ) : null}
      {/* The h1 is there in every state: "Delivery" until the delivery has loaded. */}
      <PageHeader title={data ? t('deliveries.details.title', { id: data.id }) : t('deliveries.details.pageTitle')} />
      {data ? (
        <>
          <Card className="mb-4">
            <CardHeader>
              <CardTitle>{t('deliveries.statusPage.detailsTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6">
              <div className="flex flex-col items-start space-y-1">
                <Label>{t('deliveries.list.status')}</Label>
                <StatusBadge status={data.status} />
              </div>
              <Label className="flex flex-col space-y-1">
                <span>{t('deliveries.technical.courierId')}</span>
                <span className="font-normal leading-snug text-muted-foreground break-all">
                  {data.courierId || '—'}
                </span>
              </Label>
              <Label className="flex flex-col space-y-1">
                <span>{t('deliveries.details.customer')}</span>
                <span className="font-normal leading-snug text-muted-foreground">
                  {customerText(data, t)}
                </span>
              </Label>
            </CardContent>
          </Card>
          <Card className="my-4">
            <CardHeader>
              <CardTitle>{t('deliveries.statusPage.changeTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6">
              {possibleEvents.length ? (
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(handleFormSubmit)} className="flex flex-col h-full space-y-4">
                    <FormField
                      control={form.control}
                      name="eventType"
                      render={({ field }) => (
                        <FormItem className="grid gap-1">
                          <FormLabel>{t('deliveries.statusPage.formLabel')}</FormLabel>
                          <Select {...omit(field, ['onChange', 'onBlur', 'ref'])} onValueChange={field.onChange}>
                            <FormControl>
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder={t('deliveries.statusPage.selectEvent')} />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {possibleEvents.map((eventType) => (
                                <SelectItem value={eventType} key={eventType}>
                                  {eventTypeLabel(t, eventType)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div>
                      <Button variant="destructive" disabled={isLoading}>
                        {isLoading && <Spinner className="mr-2" />}
                        {t('deliveries.statusPage.submit')}
                      </Button>
                    </div>
                  </form>
                </Form>
              ) : canCancel ? null : (
                <span className="text-muted-foreground">
                  {t('deliveries.statusPage.noChangePossible', { status: statusText(t, data.status) })}
                </span>
              )}
              {canCancel ? (
                <div className="flex flex-col items-start gap-2">
                  <span className="text-sm text-muted-foreground">{t('deliveries.statusPage.cancelThroughDialog')}</span>
                  <CancelDeliveryDialog delivery={data} />
                </div>
              ) : null}
            </CardContent>
          </Card>
        </>
      ) : null}
    </DefaultLayout>
  )
}

export default DeliveryStatusPage
