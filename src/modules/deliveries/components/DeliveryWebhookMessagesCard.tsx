import React from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/admin-web-components'
import { useGetDeliveryWebhookMessagesQuery } from '@/api/deliveriesApi'
import type { PartnerWebhookStatus } from '@/backend-admin-sdk'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useFormat } from '@/i18n/useFormat'
import { eventTypeLabel } from '@/utils/deliveryEventDisplay'
import { useTranslation } from 'react-i18next'

// The backend's EnumPartnerWebhookStatus, in the order the card's labels list them (handMirrors.test.ts compares
// the two, and the labels under deliveries.webhook.status).
export const WEBHOOK_STATUSES: PartnerWebhookStatus[] = ['WAITING', 'DELIVERED', 'GIVEN_UP']

// Spec 0079 (AC-12): this order's messages to its restaurant's own system, in sequence. Nothing shows for an order
// whose restaurant has no system (no message was ever written for it).
export function DeliveryWebhookMessagesCard({ deliveryId }: { deliveryId: string }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const f = useFormat()
  const pageVisible = usePageVisible()
  // The same 30 s poll as the rest of the page, while it is visible (adminweb AGENTS.md). `currentData`: never
  // another order's messages while this one's load.
  const query = useGetDeliveryWebhookMessagesQuery({ deliveryId }, { pollingInterval: pageVisible ? 30_000 : 0 })
  const messages = query.currentData

  if (query.isError) {
    return (
      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">{t('deliveries.webhook.title')}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-destructive">{t('deliveries.webhook.loadFailed')}</CardContent>
      </Card>
    )
  }
  if (!messages || messages.length === 0) return null

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{t('deliveries.webhook.title')}</CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        <ol className="divide-y" data-testid="delivery-webhook-messages">
          {messages.map((message) => {
            const when = message.deliveredAt ?? message.givenUpAt
            return (
              <li key={message.id} className="py-2 first:pt-0 last:pb-0">
                <p>
                  <span className="tabular-nums">#{message.sequence}</span> {eventTypeLabel(t, message.eventType)}
                  {' · '}
                  <span className={message.status === 'GIVEN_UP' ? 'font-medium text-destructive' : undefined}>
                    {t(`deliveries.webhook.status.${message.status}`)}
                  </span>
                  {when ? ` ${f.dateTime(when)}` : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('deliveries.webhook.tries', { count: message.tries })}
                  {message.lastAnswer ? ` · ${t('deliveries.webhook.lastAnswer', { answer: message.lastAnswer })}` : null}
                  {message.resentAt ? ` · ${t('deliveries.webhook.resentAt', { date: f.dateTime(message.resentAt) })}` : null}
                </p>
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}
