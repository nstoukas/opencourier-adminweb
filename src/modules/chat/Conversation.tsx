import { KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Package, PhoneCall } from '@phosphor-icons/react'
// useTranslation gives t, which looks a key up in the reader's language.
import { useTranslation } from 'react-i18next'
import type { ChatMessageAdminDto, ChatThreadAdminDto } from '../../backend-admin-sdk'
import {
  useGetChatMessagesQuery,
  useGetChatThreadQuery,
  useLazyGetChatMessagesQuery,
  useMarkChatThreadReadMutation,
  useSendChatMessageMutation,
} from '@/api/chatApi'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useFormat } from '@/i18n/useFormat'
import type { Language } from '@/i18n/language'
import { Button, Skeleton, StatusBadge, Textarea, statusLabel } from '../../admin-web-components'
import { cn } from '../../ui-shared-utils'
import { isNotFound } from '@/api/utils/errorCode'
import { LoadNotice } from '@/components/LoadNotice'
import { PartyIcon } from './PartyIcon'
import { useChatLive } from './ChatLive'
import { takeComposerFocus } from './composerFocus'
import { CHAT_MESSAGE_MAX_LENGTH, messageStamp, messageTime, newClientMessageId, orderLabel, roleLabel, sendableText } from './chatDisplay'

// Without the live connection, an open conversation asks again on this beat (AC-8).
export const CONVERSATION_POLL_MS = 10_000

// A message this admin sent that the server has not confirmed yet, or that failed (AC-19).
type Outgoing = { clientMessageId: string; body: string; state: 'sending' | 'failed'; serverId?: string }

// One conversation: who it is with and what they have going now (AC-3), the messages (AC-5, AC-6), and
// the box to answer in with dispatch's presets (AC-4, AC-13).
export function Conversation({ threadId }: { threadId: string }) {
  const { t } = useTranslation()
  const f = useFormat()
  const pageVisible = usePageVisible()
  const live = useChatLive()
  const poll = !live && pageVisible ? CONVERSATION_POLL_MS : 0

  // currentData: going from one thread to another never shows the previous one's data.
  const threadQuery = useGetChatThreadQuery(threadId, { refetchOnFocus: true, pollingInterval: poll })
  const messagesQuery = useGetChatMessagesQuery({ threadId }, { refetchOnFocus: true, pollingInterval: poll, refetchOnMountOrArgChange: true })
  const thread = threadQuery.currentData
  const threadShown = thread !== undefined
  const newest = messagesQuery.currentData

  const [older, setOlder] = useState<ChatMessageAdminDto[]>([])
  const [noMoreOlder, setNoMoreOlder] = useState(false)
  const [olderFailed, setOlderFailed] = useState(false)
  const [outgoing, setOutgoing] = useState<Outgoing[]>([])
  const [loadOlder, olderQuery] = useLazyGetChatMessagesQuery()

  const messages = useMemo(() => {
    const seen = new Set<string>()
    return [...older, ...(newest ?? [])].filter((message) => (seen.has(message.id) ? false : (seen.add(message.id), true)))
  }, [older, newest])
  const shownIds = useMemo(() => new Set(messages.map((message) => message.id)), [messages])
  // The ids this admin's screen gave its messages, as the server sends them back (AC-19).
  const shownClientIds = useMemo(() => new Set(messages.map((message) => message.clientMessageId).filter(Boolean)), [messages])
  // A sent message leaves the outgoing list once the server's list holds it. Matching on clientMessageId
  // also catches a send whose answer was lost on the way back: the message was stored, so its "Not sent"
  // copy goes instead of showing twice.
  const pending = outgoing.filter(
    (item) => !(item.serverId && shownIds.has(item.serverId)) && !shownClientIds.has(item.clientMessageId)
  )

  // AC-7: opening the thread in a visible tab reads it for every admin, and so does a message arriving
  // while it is open. Asked once per newest message.
  const [markRead] = useMarkChatThreadReadMutation()
  const newestId = newest?.at(-1)?.id ?? null
  const markedFor = useRef<string | null>(null)
  // Changes on every fetch of the messages (a poll, a live event, a refetch), so a failed mark is tried
  // again on the next one even when no new message came.
  const messagesFetchedAt = messagesQuery.fulfilledTimeStamp
  useEffect(() => {
    const key = `${threadId}:${newestId}`
    // Not before the conversation itself is on screen: with a failed head nobody has read anything.
    if (!threadShown || !pageVisible || !newestId || markedFor.current === key) return
    markedFor.current = key
    void markRead(threadId).then((result) => {
      // Failed: forget it, so the next fetch, event or return to the tab asks again.
      if ('error' in result && markedFor.current === key) markedFor.current = null
    })
  }, [markRead, messagesFetchedAt, newestId, pageVisible, threadId, threadShown])

  // A screen reader hears a new message from the rider or restaurant that arrives while the thread is
  // open, through the status line below, instead of the whole list being read out on every load.
  // `undefined` means the first page has not loaded yet: what is there on opening is not announced.
  // The state keeps who and when, not words: the sentence is made when it draws, in the reader's
  // current language (spec 0054).
  const newestFromParty = newest?.filter((message) => message.senderKind === 'COURIER' || message.senderKind === 'PARTNER').at(-1)
  const lastFromParty = useRef<string | null | undefined>(undefined)
  const [announced, setAnnounced] = useState<{ name: string | null; at: string } | null>(null)
  useEffect(() => {
    if (!newest) return
    const id = newestFromParty?.id ?? null
    if (lastFromParty.current !== undefined && newestFromParty && id !== lastFromParty.current) {
      setAnnounced({ name: newestFromParty.senderName ?? null, at: newestFromParty.createdAt })
    }
    lastFromParty.current = id
  }, [newest, newestFromParty])

  // Keep the newest message in view: on opening the thread (once it and its messages have drawn), when a
  // message arrives or is sent, and while the list's size still changes after that (fonts, the header,
  // the presets). Scrolling the list box itself, never the page, so the header and the box stay put.
  const listRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLOListElement>(null)
  // Whether the admin is at the newest message. True on opening; scrolling up to read older lines turns
  // it off, so a late size change does not pull them back down.
  const atNewest = useRef(true)
  const shown = Boolean(thread)
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    atNewest.current = true
    list.scrollTop = list.scrollHeight
  }, [shown, newestId, pending.length])
  useEffect(() => {
    const list = listRef.current
    const content = contentRef.current
    if (!list || !content) return
    // A ResizeObserver calls back whenever an observed element changes size: here the visible box
    // (the window or the header changed) and the messages inside it (a line drew or wrapped).
    const observer = new ResizeObserver(() => {
      if (atNewest.current) list.scrollTop = list.scrollHeight
    })
    observer.observe(list)
    observer.observe(content)
    return () => observer.disconnect()
  }, [shown])
  function onListScroll() {
    const list = listRef.current
    if (list) atNewest.current = list.scrollHeight - list.scrollTop - list.clientHeight < 8
  }

  const [send] = useSendChatMessageMutation()
  async function deliver(item: Outgoing) {
    setOutgoing((list) => list.map((entry) => (entry.clientMessageId === item.clientMessageId ? { ...entry, state: 'sending' } : entry)))
    const result = await send({ threadId, input: { body: item.body, clientMessageId: item.clientMessageId } })
    setOutgoing((list) =>
      list.map((entry) =>
        entry.clientMessageId !== item.clientMessageId
          ? entry
          : 'data' in result
            ? { ...entry, serverId: result.data.id }
            : { ...entry, state: 'failed' }
      )
    )
  }
  function sendText(text: string): boolean {
    const body = sendableText(text)
    if (!body) return false
    const item: Outgoing = { clientMessageId: newClientMessageId(), body, state: 'sending' }
    setOutgoing((list) => [...list, item])
    void deliver(item)
    return true
  }

  async function showOlder() {
    const oldest = messages[0]
    if (!oldest) return
    const result = await loadOlder({ threadId, before: oldest.id })
    // A failure is not "there are no more": the button stays, to try again (spec 0101, AC-15).
    setOlderFailed(!result.data)
    if (!result.data) return
    const page = result.data
    if (page.length === 0) setNoMoreOlder(true)
    setOlder((list) => [...page, ...list])
  }

  // Try again worked and its button is gone: the keyboard's place goes to the messages.
  const retriedRef = useRef(false)
  useEffect(() => {
    if (!threadShown || !retriedRef.current) return
    retriedRef.current = false
    listRef.current?.focus({ preventScroll: true })
  }, [threadShown])

  if (!thread) {
    return (
      <div className="flex h-full flex-col gap-4 p-4 sm:p-6">
        {/* The way back, always: below 1024 px the list is hidden (spec 0101, AC-16). */}
        <Link href="/chat" className="flex min-h-12 items-center gap-2 self-start underline underline-offset-2">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {t('chat.conversation.backToMessages')}
        </Link>
        {threadQuery.error === undefined ? (
          <LoadingLines words={t('chat.conversation.loading')} />
        ) : (
          <LoadNotice
            query={threadQuery}
            // "There is no such" only when the server said so; any other failure may pass.
            failed={t(isNotFound(threadQuery.error) ? 'chat.conversation.notFound' : 'chat.conversation.failed')}
            canRetry={!isNotFound(threadQuery.error)}
            onRetry={() => {
              retriedRef.current = true
            }}
          />
        )}
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">
      <ConversationHeader thread={thread} />

      {/* role="status" is a polite live region: a screen reader reads out what is put in it. */}
      <p role="status" className="sr-only">
        {announced
          ? t('chat.conversation.newMessage', {
              name: announced.name ?? t('chat.conversation.them'),
              time: messageTime(announced.at, f.language),
            })
          : ''}
      </p>

      <div
        ref={listRef}
        onScroll={onListScroll}
        // Reached with Tab, so the arrow keys can scroll the messages.
        tabIndex={0}
        role="group"
        aria-label={t('chat.conversation.messagesWith', { name: thread.name })}
        className="min-h-32 flex-1 space-y-4 overflow-y-auto p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:p-6"
      >
        {newest === undefined && messagesQuery.error === undefined ? (
          <LoadingLines words={t('common.loading')} />
        ) : null}
        <LoadNotice
          query={messagesQuery}
          failed={t('chat.conversation.messagesFailed')}
          onRetry={() => listRef.current?.focus({ preventScroll: true })}
        />
        {messages.length >= 50 && !noMoreOlder ? (
          <div className="flex flex-col items-center gap-1">
            {olderFailed ? (
              <p role="alert" className="text-sm text-destructive">
                {t('chat.conversation.earlierFailed')}
              </p>
            ) : null}
            <Button variant="outline" size="sm" className="max-md:min-h-12" onClick={() => void showOlder()} disabled={olderQuery.isFetching}>
              {olderQuery.isFetching ? t('common.loading') : t('chat.conversation.showEarlier')}
            </Button>
          </div>
        ) : null}
        {messagesQuery.isSuccess && messages.length === 0 && pending.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">{t('chat.conversation.empty')}</p>
        ) : null}
        <ol ref={contentRef} className="space-y-4">
          {messages.map((message) => (
            <MessageItem key={message.id} message={message} partyName={thread.name} language={f.language} />
          ))}
          {pending.map((item) => (
            <li key={item.clientMessageId} className="flex flex-col items-end gap-1">
              <p className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-primary/70 px-4 py-2 text-primary-foreground">{item.body}</p>
              {item.state === 'failed' ? (
                <button
                  type="button"
                  onClick={() => void deliver(item)}
                  className="text-xs font-medium text-destructive underline underline-offset-2 max-md:min-h-12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t('chat.conversation.retry')}
                </button>
              ) : (
                <span className="text-xs text-muted-foreground">{t('chat.conversation.sending')}</span>
              )}
            </li>
          ))}
        </ol>
      </div>

      <Composer thread={thread} onSend={sendText} />
    </div>
  )
}

function LoadingLines({ words }: { words: string }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{words}</span>
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="ml-auto h-10 w-1/2" />
      <Skeleton className="h-10 w-1/3" />
    </div>
  )
}

function ConversationHeader({ thread }: { thread: ChatThreadAdminDto }) {
  const { t } = useTranslation()
  const firstName = thread.name.split(' ')[0] || thread.name
  const offline = thread.kind === 'COURIER' && thread.courierStatus === 'OFFLINE'
  const page = thread.courierId
    ? `/couriers/${thread.courierId}`
    : thread.partnerId
      ? `/partners/${thread.partnerId}`
      : null
  return (
    <div className="shrink-0 border-b">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <Link
          href="/chat"
          className="flex size-12 items-center justify-center rounded-md hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:-ml-3 lg:hidden"
        >
          <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          <span className="sr-only">{t('chat.conversation.backToAll')}</span>
        </Link>
        <span className="max-md:hidden">
          <PartyIcon kind={thread.kind} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="min-w-0 break-words text-lg font-semibold">
              {page ? (
                <Link href={page} className="underline underline-offset-4">
                  {thread.name}
                </Link>
              ) : (
                thread.name
              )}
            </h2>
            {thread.courierStatus ? <StatusBadge status={thread.courierStatus} kind="courier" /> : null}
          </div>
          {/* The number never breaks or cuts: in a narrow pane it moves whole to its own line. */}
          <p className="text-sm text-muted-foreground">
            {roleLabel(thread.kind, t)}
            {thread.phoneNumber ? (
              <>
                {' · '}
                <span className="whitespace-nowrap">{thread.phoneNumber}</span>
              </>
            ) : null}
          </p>
        </div>
        {thread.phoneNumber ? (
          <Button asChild variant="outline" className="max-md:size-12 max-md:p-0">
            <a href={`tel:${thread.phoneNumber}`}>
              <PhoneCall aria-hidden="true" className="h-4 w-4 md:mr-2" />
              {/* On a phone the icon alone, so the whole name fits; a screen reader still hears the words. */}
              <span className="max-md:sr-only">{t('chat.conversation.call', { name: firstName })}</span>
            </a>
          </Button>
        ) : null}
      </div>

      {/* AC-10: a rider's time off stays off. The message is kept and no alert goes to the phone. */}
      {offline ? (
        <p className="mx-4 mb-3 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          {t('chat.conversation.offline', { name: firstName })}
        </p>
      ) : null}

      {/* AC-3: what they have going now, so dispatch can open it. No minutes and no position. On a phone the box scrolls
          inside itself, so five orders never take the messages' room; Tab reaches it through its links. */}
      {thread.activeDeliveries.length > 0 ? (
        <ul
          className="mx-4 mb-4 divide-y rounded-md bg-muted px-3 text-sm max-md:max-h-28 max-md:overflow-y-auto"
          aria-label={t('chat.conversation.activeDeliveries')}
        >
          {thread.activeDeliveries.map((delivery) => (
            <li key={delivery.id} className="flex items-center gap-2 py-2">
              <Package aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 break-words">
                <span className="font-medium">{orderLabel(delivery.orderReference, delivery.id)}</span>
                {` · ${statusLabel(delivery.status, 'delivery', t)}`}
              </span>
              <Button asChild size="sm" variant="outline" className="shrink-0 max-md:min-h-12">
                <Link href={`/deliveries/${delivery.id}`}>
                  {t('common.open')}
                  {/* Which one, for a list of links read on its own. */}
                  <span className="sr-only">{` ${orderLabel(delivery.orderReference, delivery.id)}`}</span>
                </Link>
              </Button>
            </li>
          ))}
          {thread.moreActiveDeliveries > 0 ? (
            <li className="py-2 text-muted-foreground">
              {t('chat.conversation.more', { number: thread.moreActiveDeliveries })}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  )
}

function MessageItem({ message, partyName, language }: { message: ChatMessageAdminDto; partyName: string; language: Language }) {
  const { t } = useTranslation()
  const order = orderLabel(message.orderReference, message.deliveryId)
  const orderLink = order && message.deliveryId ? (
    <Link href={`/deliveries/${message.deliveryId}`} className="underline-offset-2 hover:underline">
      {order}
    </Link>
  ) : null

  if (message.senderKind === 'SYSTEM') {
    return (
      <li className="flex justify-center">
        <p className="max-w-[90%] whitespace-pre-wrap break-words rounded-lg bg-muted px-3 py-1 text-center text-xs text-muted-foreground">
          {messageStamp(message.createdAt, new Date(), language)}
          {' · '}
          {message.body}
          {orderLink ? (
            <>
              {' · '}
              {orderLink}
            </>
          ) : null}
        </p>
      </li>
    )
  }

  const fromDispatch = message.senderKind === 'DISPATCH'
  const who = fromDispatch ? message.senderName ?? t('chat.conversation.dispatch') : message.senderName ?? partyName
  return (
    <li className={cn('flex flex-col gap-1', fromDispatch ? 'items-end' : 'items-start')}>
      <p
        className={cn(
          'max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2',
          fromDispatch ? 'bg-primary text-primary-foreground' : 'bg-muted'
        )}
      >
        {message.body}
      </p>
      <span className="text-xs text-muted-foreground">
        {who}
        {' · '}
        {messageStamp(message.createdAt, new Date(), language)}
        {orderLink ? (
          <>
            {' · '}
            {orderLink}
          </>
        ) : null}
        {/* "Sent" means the server stored it. Dispatch never sees whether a rider read it (AC-6). */}
        {fromDispatch ? ` · ${t('chat.conversation.sent')}` : ''}
      </span>
    </li>
  )
}

// The quick replies to offer, in the reader's current language (spec 0054, AC-7, decision 47.26): each
// preset's Greek or English, falling back to the other language when one is empty. An older backend sends
// no presets, only `quickReplies` (already in the admin's stored language), which are used as they are.
export function quickReplyTexts(thread: Pick<ChatThreadAdminDto, 'quickReplies' | 'quickReplyPresets'>, language: Language): string[] {
  if (!thread.quickReplyPresets) return thread.quickReplies
  return thread.quickReplyPresets
    .map((preset) => (language === 'el' ? preset.el || preset.en : preset.en || preset.el))
    .filter((text) => text !== '')
}

function Composer({ thread, onSend }: { thread: ChatThreadAdminDto; onSend: (text: string) => boolean }) {
  const { t } = useTranslation()
  const f = useFormat()
  const quickReplies = quickReplyTexts(thread, f.language)
  const [text, setText] = useState('')
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const firstName = thread.name.split(' ')[0] || thread.name
  const canSend = sendableText(text) !== null
  // Opened with the Message button: the cursor starts in the box (AC-15). Runs when the box first draws;
  // the note is spent then, so it never moves the cursor again.
  useEffect(() => {
    if (takeComposerFocus(thread.id)) boxRef.current?.focus()
  }, [thread.id])

  function submit() {
    if (onSend(text)) setText('')
  }
  // Enter sends, Shift and Enter starts a new line.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <form
      className="shrink-0 space-y-3 border-t p-4"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {/* AC-13: dispatch's presets. A tap puts the words in the box, to send as they are or edit first
          (decision 111.6). One row that scrolls sideways inside itself, so the presets never take the
          messages' room however many the co-op saves (verify run, 2026-11-18). */}
      {quickReplies.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto p-1 -m-1" aria-label={t('chat.composer.quickReplies')} role="group">
          {/* The index in the key too: the co-op may save the same preset twice. A long preset wraps inside
              a button at most 16rem wide instead of spilling out of it (presets may be 100 characters). */}
          {quickReplies.map((reply, index) => (
            <Button
              key={`${index}-${reply}`}
              type="button"
              variant="outline"
              size="sm"
              className="h-auto min-h-9 max-w-[16rem] shrink-0 whitespace-normal max-md:min-h-12 max-md:max-w-none max-md:whitespace-nowrap break-words py-1.5 text-left"
              onClick={() => {
                setText(reply)
                boxRef.current?.focus()
              }}
            >
              {reply}
            </Button>
          ))}
        </div>
      ) : null}
      {/* The box around the text and the Send button is the field: `focus-within:` applies while anything inside has the focus. */}
      <div className="rounded-md border border-input shadow-sm transition focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
        <label htmlFor="chat-message" className="sr-only">
          {t('chat.composer.messageTo', { name: thread.name })}
        </label>
        <Textarea
          id="chat-message"
          ref={boxRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t('chat.composer.placeholder', { name: firstName })}
          maxLength={CHAT_MESSAGE_MAX_LENGTH}
          rows={3}
          className="resize-none border-0 shadow-none focus-visible:ring-0 max-md:h-16 max-md:min-h-0"
        />
        <div className="flex items-center justify-between gap-2 px-3 pb-3 max-md:justify-end">
          <span className="text-xs text-muted-foreground max-md:sr-only">{t('chat.composer.hint')}</span>
          <Button type="submit" className="max-md:min-h-12" disabled={!canSend}>
            {t('chat.composer.send')}
          </Button>
        </div>
      </div>
    </form>
  )
}
