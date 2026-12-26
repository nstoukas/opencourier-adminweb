import { DetailCard } from '@/components/details/DetailCard'
import React, { useRef, useState } from 'react'
import Link from 'next/link'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Spinner,
  useToast,
} from '@/admin-web-components'
import {
  useCreatePartnerWebhookSecretMutation,
  useGetPartnerWebhookMessagesQuery,
  useResendPartnerWebhookMessageMutation,
} from '@/api/partnersApi'
import type {
  PartnerAdminDto,
  PartnerWebhookMessageAdminDto,
  PartnerWebhookMessagesAdminDto,
} from '@/backend-admin-sdk'
import { isErasedRestaurant } from '../partnerErasure'
import { ApiKeyShownOnce } from './ApiKeyShownOnce'
import { useTranslation } from 'react-i18next'
// TFunction is the type of t, so a plain helper can take it as a parameter.
import type { TFunction } from 'i18next'
import { useServerText } from '@/i18n/useServerText'
import { useFormat, type Formats } from '@/i18n/useFormat'
import { eventTypeLabel } from '@/utils/deliveryEventDisplay'
import { shortId } from '@/utils/shortId'
import { usePageVisible } from '@/hooks/usePageVisible'

// The server lists at most this many given up messages (the newest); the count says how many there were.
const GIVEN_UP_SHOWN_MAX = 100

// Spec 0079 (AC-9, AC-11): the card's first sentence, whether messages are signed and since when.
function signingText(partner: PartnerAdminDto, t: TFunction, f: Formats): string {
  // An erased restaurant has no Edit details to add one in.
  if (!partner.webhookUrl) {
    return t(isErasedRestaurant(partner) ? 'partners.webhook.noAddressErased' : 'partners.webhook.noAddress')
  }
  if (partner.webhookSigning === 'UNAVAILABLE') return t('partners.webhook.unavailable')
  if (partner.webhookSigning === 'SIGNED') {
    return partner.webhookSecretCreatedAt
      ? t('partners.webhook.signed', { date: f.dateTime(partner.webhookSecretCreatedAt) })
      : t('partners.webhook.signedNoDate')
  }
  return t('partners.webhook.unsigned')
}

// Which step the dialog shows. Kept apart from `open`, so the title does not change while Radix animates the
// dialog closed (adminweb AGENTS.md).
type DialogMode = 'confirm-new' | 'shown'

// Spec 0079 (AC-8, AC-9, AC-11, AC-13): messages to the restaurant's own system (its webhook): whether they are
// signed, the last one delivered, how many wait, the ones given up in the last 7 days with Send again, and a new
// signing secret, shown once.
export function PartnerWebhookCard({ partner }: { partner: PartnerAdminDto }) {
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language, or our own sentence when it gave none.
  const { errorText } = useServerText()
  // Dates in the reader's language, on Athens time.
  const f = useFormat()
  // `currentData`: another restaurant's figures never show under this one's name while the new ones load.
  // Read again every 30 s while the page is visible, like the rest of the page, so a message sent again or given
  // up shows without a reload (row 291 review).
  const pageVisible = usePageVisible()
  const messagesQuery = useGetPartnerWebhookMessagesQuery(
    { id: partner.id },
    { refetchOnFocus: true, pollingInterval: pageVisible ? 30_000 : 0 },
  )
  const messages = messagesQuery.currentData
  const [createSecret, createState] = useCreatePartnerWebhookSecretMutation()
  const [resend, resendState] = useResendPartnerWebhookMessageMutation()
  const [open, setOpenState] = useState(false)
  const [mode, setMode] = useState<DialogMode>('confirm-new')
  const [shownSecret, setShownSecret] = useState<string | null>(null)
  // Words, not a key: the error shows only inside the modal dialog.
  const [error, setError] = useState('')
  const openRef = useRef(false)
  // The button that opened the dialog gets focus back when it closes (Radix does not do it here).
  const newButtonRef = useRef<HTMLButtonElement>(null)

  const hasAddress = !!partner.webhookUrl
  const canMake = hasAddress && partner.webhookSigning !== 'UNAVAILABLE'
  const shown = mode === 'shown' && shownSecret !== null

  const setOpen = (next: boolean) => {
    openRef.current = next
    setOpenState(next)
  }

  const makeSecret = async () => {
    setError('')
    // The request object, kept so its answer can be dropped from the Redux store right after it is read: the
    // secret must live only in this panel (adminweb AGENTS.md).
    const request = createSecret({ id: partner.id })
    try {
      const answer = await request.unwrap()
      setShownSecret(answer.secret)
      setMode('shown')
      setOpen(true)
    } catch (err: any) {
      const message = errorText(err, t('partners.webhook.makeFailed'))
      if (openRef.current) setError(message)
      else toast({ title: message, variant: 'destructive' })
    } finally {
      request.reset()
    }
  }

  const onNewSecret = () => {
    // A restaurant that signs already is asked first: its system must take the new secret within 24 hours.
    if (partner.webhookSigning === 'SIGNED') {
      setMode('confirm-new')
      setError('')
      setOpen(true)
    } else {
      void makeSecret()
    }
  }

  const onResend = async (message: PartnerWebhookMessageAdminDto) => {
    try {
      await resend({ id: partner.id, messageId: message.id }).unwrap()
      toast({ title: t('partners.webhook.resent', { sequence: message.sequence }) })
    } catch (err: any) {
      toast({ title: errorText(err, t('partners.webhook.resendFailed')), variant: 'destructive' })
    }
  }

  const title = mode === 'shown' ? t('partners.webhook.shownTitle') : t('partners.webhook.replaceTitle')
  const description =
    mode === 'shown'
      ? t('partners.webhook.shownDescription', { name: partner.name })
      : t('partners.webhook.replaceDescription', { name: partner.name })

  return (
    <DetailCard title={t('partners.webhook.title')}>
      <p id={`webhook-signing-${partner.id}`} data-testid="webhook-signing">
        {signingText(partner, t, f)}
      </p>
      {/* Only while messages are signed: with the server's key missing, no secret signs anything (AC-9). */}
      {partner.webhookSigning === 'SIGNED' && partner.webhookPreviousSecretUntil ? (
        <p className="text-muted-foreground">
          {t('partners.webhook.previousUntil', { date: f.dateTime(partner.webhookPreviousSecretUntil) })}
        </p>
      ) : null}

      {messagesQuery.isError ? (
        <p className="text-destructive">{t('partners.webhook.loadFailed')}</p>
      ) : !messages ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : (
        <>
          <WebhookFigures messages={messages} />
          <GivenUpList
            messages={messages}
            onResend={(message) => void onResend(message)}
            resending={resendState.isLoading}
            // With no address the server would give the message up again at once (AC-6).
            canResend={Boolean(partner.webhookUrl)}
          />
        </>
      )}

      <p className="text-muted-foreground">{t('partners.webhook.explainer')}</p>
      {/* No new secret once its name was erased: the server refuses it (row 296), as it does a new API key. */}
      {isErasedRestaurant(partner) ? null : (
        <Button
          ref={newButtonRef}
          type="button"
          variant="outline"
          disabled={!canMake || createState.isLoading}
          // When the button is off, the card's first sentence says why; a screen reader reads it with the button.
          aria-describedby={canMake ? undefined : `webhook-signing-${partner.id}`}
          onClick={onNewSecret}
        >
          {createState.isLoading && !open ? <Spinner className="mr-2" /> : null}
          {t('partners.webhook.newSecret')}
        </Button>
      )}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          // While the secret shows, nothing but Done closes the dialog (AC-8).
          if (!next && shown) return
          setOpen(next)
        }}
      >
        <DialogContent
          className="sm:max-w-lg"
          hideCloseButton={shown}
          onEscapeKeyDown={(event) => {
            if (shown) event.preventDefault()
          }}
          onPointerDownOutside={(event) => {
            if (shown) event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            // Forget the secret once the dialog has closed, and give focus back to the button.
            setShownSecret(null)
            if (newButtonRef.current) {
              event.preventDefault()
              newButtonRef.current.focus()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {error ? (
            <div role="alert" className="text-sm text-destructive font-medium">
              {error}
            </div>
          ) : null}
          {mode === 'shown' ? (
            shownSecret !== null ? (
              <ApiKeyShownOnce
                apiKey={shownSecret}
                label={t('partners.webhook.secretLabel')}
                warning={t('partners.webhook.secretWarning')}
                copyFailed={t('partners.form.copyFailed')}
                onDone={() => setOpen(false)}
              />
            ) : null
          ) : (
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="button" disabled={createState.isLoading} onClick={() => void makeSecret()}>
                {createState.isLoading ? <Spinner className="mr-2" /> : null}
                {t('partners.webhook.makeNew')}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </DetailCard>
  )
}

// AC-11, AC-13: the messages given up in the last 7 days (the newest 100), each with Send again while the restaurant
// has an address.
function GivenUpList({
  messages,
  onResend,
  resending,
  canResend,
}: {
  messages: PartnerWebhookMessagesAdminDto
  onResend: (message: PartnerWebhookMessageAdminDto) => void
  resending: boolean
  canResend: boolean
}) {
  const { t } = useTranslation()
  const f = useFormat()
  // sentenceText: a reason the server sent by code, in the reader's language, else its text as stored.
  const { sentenceText } = useServerText()
  if (messages.givenUpCount === 0) return <p className="text-muted-foreground">{t('partners.webhook.noneGivenUp')}</p>
  return (
    <div className="space-y-2">
      <p className="font-medium">
        {t('partners.webhook.givenUp', { count: messages.givenUpCount })}
        {messages.givenUpCount > GIVEN_UP_SHOWN_MAX
          ? ` ${t('partners.webhook.newestShown', { count: GIVEN_UP_SHOWN_MAX })}`
          : ''}
      </p>
      <ul className="divide-y rounded-md border" data-testid="webhook-given-up">
        {messages.givenUp.map((message) => (
          <li key={message.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div className="min-w-0 space-y-0.5">
              <p>
                <Link
                  href={`/deliveries/${message.deliveryId}`}
                  className="font-mono underline"
                  title={message.deliveryId}
                >
                  {shortId(message.deliveryId)}
                </Link>{' '}
                {t('partners.webhook.messageLine', {
                  sequence: message.sequence,
                  event: eventTypeLabel(t, message.eventType),
                })}
              </p>
              <p className="text-xs text-muted-foreground">
                {message.givenUpAt ? t('partners.webhook.givenUpAt', { date: f.dateTime(message.givenUpAt) }) : null}{' '}
                {message.lastAnswer
                  ? t('partners.webhook.lastAnswer', {
                      answer: sentenceText('notice', message.lastAnswerCode, message.lastAnswerParams, message.lastAnswer),
                    })
                  : null}
              </p>
            </div>
            {canResend ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resending}
                // Up to 100 buttons share the visible words, so each says which message it sends.
                aria-label={t('partners.webhook.sendAgainLabel', {
                  sequence: message.sequence,
                  order: shortId(message.deliveryId),
                })}
                onClick={() => onResend(message)}
              >
                {t('partners.webhook.sendAgain')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

// AC-11: the last message delivered, and how many wait.
function WebhookFigures({ messages }: { messages: PartnerWebhookMessagesAdminDto }) {
  const { t } = useTranslation()
  const f = useFormat()
  return (
    <p data-testid="webhook-figures">
      {messages.lastDeliveredAt
        ? t('partners.webhook.lastDelivered', { date: f.dateTime(messages.lastDeliveredAt) })
        : t('partners.webhook.noneDelivered')}{' '}
      {t('partners.webhook.waiting', { count: messages.waitingCount })}
    </p>
  )
}
