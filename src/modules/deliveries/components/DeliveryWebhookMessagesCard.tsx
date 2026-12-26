import { DetailCard } from '@/components/details/DetailCard'
import React from 'react'
import { useGetDeliveryWebhookMessagesQuery } from '@/api/deliveriesApi'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { eventTypeLabel } from '@/utils/deliveryEventDisplay'
import { useTranslation } from 'react-i18next'

// The status words are deliveries.webhook.status.<status>; handMirrors.test.ts checks one exists for every value of
// the SDK's PartnerWebhookStatus, which it compares with the backend's EnumPartnerWebhookStatus.
// Spec 0079 (AC-12): this order's messages to its restaurant's own system, in sequence. Nothing shows for an order
// whose restaurant has no system (no message was ever written for it).
export function DeliveryWebhookMessagesCard({ deliveryId }: { deliveryId: string }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const f = useFormat()
  // sentenceText: a reason the server sent by code, in the reader's language, else its text as stored.
  const { sentenceText } = useServerText()
  const pageVisible = usePageVisible()
  // The same 30 s poll as the rest of the page, while it is visible (adminweb AGENTS.md). `currentData`: never
  // another order's messages while this one's load.
  const query = useGetDeliveryWebhookMessagesQuery({ deliveryId }, { refetchOnFocus: true, pollingInterval: pageVisible ? 30_000 : 0 })
  const messages = query.currentData

  if (query.isError) {
    return <DetailCard title={t('deliveries.webhook.title')}>{t('deliveries.webhook.loadFailed')}</DetailCard>
  }
  if (!messages || messages.length === 0) return null

  return (
    <DetailCard title={t('deliveries.webhook.title')}>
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
                {message.lastAnswer
                  ? ` · ${t('deliveries.webhook.lastAnswer', {
                      answer: sentenceText('notice', message.lastAnswerCode, message.lastAnswerParams, message.lastAnswer),
                    })}`
                  : null}
                {message.resentAt
                  ? ` · ${t('deliveries.webhook.resentAt', { date: f.dateTime(message.resentAt) })}`
                  : null}
              </p>
            </li>
          )
        })}
      </ol>
    </DetailCard>
  )
}
