import { useRef, useState } from 'react'
import Link from 'next/link'
import { useDispatch } from 'react-redux'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Input,
  Label,
  NativeSelect,
  useToast,
} from '@/admin-web-components'
import type {
  DataCopyFormat,
  DataCopyLanguage,
  DataRequestDetailsAdminDto,
  DataRequestOutcome,
  DataRequestRefusalReason,
} from '@/backend-admin-sdk'
import {
  downloadDataCopy,
  refreshDataRequests,
  useCloseDataRequestMutation,
  useConfirmDataRequestIdentityMutation,
  useEraseDataRequestMutation,
  useGetDataRequestQuery,
} from '@/api/dataRequestApi'
import { DetailCard } from '@/components/details/DetailCard'
import { DetailColumns, DetailPage } from '@/components/details/DetailPage'
import { Timeline } from '@/components/details/Timeline'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import useAppSelector from '@/hooks/useAppSelector'
import { useServerText } from '@/i18n/useServerText'
import { saveBlob } from '@/modules/couriers/CourierStatementsCard'
import { athensDay, athensDayTime } from '@/utils/athensMonth'
import { shortId } from '@/utils/shortId'
import { dueText, kindText, outcomeText, subjectText } from './dataRequestDisplay'

const OUTCOMES: DataRequestOutcome[] = ['DONE', 'PARTLY_DONE', 'NOTHING_FOUND', 'REFUSED', 'WITHDRAWN']
const REFUSALS: DataRequestRefusalReason[] = ['IDENTITY_NOT_CONFIRMED', 'KEPT_BY_LAW', 'MEMBERSHIP_ACTIVE']

// Spec 0078 (AC-13 to AC-20): one request. Reading it searches for its person, which the server records. Copy and
// erase stay locked until an admin confirmed who is asking; erase needs the word typed; closing erases a customer's
// phone from the request. Every act shows in the record at the bottom.
export function DataRequestDetails({ requestId }: { requestId: string }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const query = useGetDataRequestQuery({ id: requestId }, { skip: !requestId })
  const details = query.currentData

  const frame = {
    list: { label: t('privacy.requests.title'), href: EAdminRoutes.DATA_REQUESTS },
    query,
    // The server may say why it refuses.
    failed: errorText(query.error, t('privacy.requests.details.loadFailed')),
    notFound: t('privacy.requests.details.notFound'),
  }
  if (!details) return <DetailPage {...frame} title={t('privacy.requests.details.title')} />

  const { request } = details
  const isOpen = request.status === 'OPEN'
  const due = dueText(t, request.dueAt)
  const overdue = isOpen && due.overdue
  return (
    <DetailPage
      {...frame}
      title={kindText(t, request.kind)}
      badge={
        <Badge variant={overdue ? 'destructive' : isOpen ? 'warning' : 'outline'}>
          {t(`privacy.requests.details.state.${overdue ? 'OVERDUE' : isOpen ? 'OPEN' : 'CLOSED'}`)}
        </Badge>
      }
      // Due stands in the head: on a phone the facts come last.
      line={
        isOpen
          ? `${subjectText(t, request)} · ${t('privacy.requests.details.due')}: ${athensDayTime(request.dueAt)} (${
              due.text
            })`
          : subjectText(t, request)
      }
    >
      <RequestBody details={details} />
    </DetailPage>
  )
}

// Row 296: their erase ran, nothing waits any more, and yet their name is still there: only a return does that. `=== null`
// because a server from before this row sends no such field.
function cameBack({ request, records }: DataRequestDetailsAdminDto): boolean {
  return (
    request.subjectKind !== 'CUSTOMER' &&
    request.subjectErasedAt === null &&
    records.erased > 0 &&
    records.waiting === 0
  )
}

function RequestBody({ details }: { details: DataRequestDetailsAdminDto }) {
  const { t } = useTranslation()
  const { request } = details
  const isOpen = request.status === 'OPEN'
  const confirmed = !!request.identityConfirmedAt
  const due = dueText(t, request.dueAt)

  return (
    <DetailColumns
      main={
        <>
          {isOpen ? <IdentityCard details={details} /> : null}
          {/* Before the erase, on a phone too: it says what the erase will not reach yet. */}
          {isOpen ? <HoldsCard details={details} /> : null}
          {isOpen && confirmed ? <CopyCard request={request} /> : null}
          {isOpen && confirmed ? <EraseCard details={details} /> : null}
          {isOpen ? <CloseCard details={details} /> : null}
          {isOpen ? null : <RecordCard details={details} />}
        </>
      }
      side={
        <>
          <DetailCard title={t('privacy.requests.details.title')}>
            <SubjectLink request={request} />
            <p>
              {t('privacy.requests.details.received')}: {athensDay(request.receivedAt)}
            </p>
            {isOpen ? (
              <p>
                {t('privacy.requests.details.due')}: {athensDayTime(request.dueAt)}{' '}
                <span className={due.overdue ? 'font-semibold text-destructive' : 'text-muted-foreground'}>
                  ({due.text})
                </span>
              </p>
            ) : (
              <p>
                {request.outcome ? outcomeText(t, request.outcome) : null}
                {request.refusalReason
                  ? ` · ${t(`privacy.requests.details.refusal.${request.refusalReason}`, {
                      defaultValue: request.refusalReason,
                    })}`
                  : null}
                {request.closedAt
                  ? ` · ${
                      request.closedBy
                        ? t('privacy.requests.details.closed', {
                            admin: request.closedBy,
                            date: athensDayTime(request.closedAt),
                          })
                        : t('privacy.requests.details.closedNoAdmin', { date: athensDayTime(request.closedAt) })
                    }`
                  : null}
              </p>
            )}
            {/* Row 296: the name is gone for good, before this request or years after it. */}
            {request.subjectErasedAt ? (
              <p>{t('privacy.requests.details.nameErased', { date: athensDayTime(request.subjectErasedAt) })}</p>
            ) : null}
            {cameBack(details) ? <p>{t('privacy.requests.details.cameBack')}</p> : null}
            <p className="text-muted-foreground">
              {t('privacy.requests.details.records', {
                erased: details.records.erased,
                waiting: details.records.waiting,
              })}
            </p>
          </DetailCard>
          {isOpen ? <RecordCard details={details} /> : null}
        </>
      }
    />
  )
}

// Row 408: two riders can share a name, so the name leads to the page of the one this request is about.
function SubjectLink({ request }: { request: DataRequestDetailsAdminDto['request'] }) {
  const { t } = useTranslation()
  const id = request.courierId ?? request.partnerId
  if (!id) return null
  const href = request.courierId
    ? { pathname: EAdminRoutes.COURIER_DETAILS, query: { courierId: id } }
    : { pathname: EAdminRoutes.PARTNER_DETAILS, query: { partnerId: id } }
  return (
    <p>
      {t(request.courierId ? 'privacy.requests.open.rider' : 'privacy.requests.open.restaurant')}:{' '}
      <Link href={href} className="underline underline-offset-2">
        {subjectText(t, request)} · {shortId(id)}
      </Link>
    </p>
  )
}

function IdentityCard({ details }: { details: DataRequestDetailsAdminDto }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { errorText } = useServerText()
  const [confirm, { isLoading }] = useConfirmDataRequestIdentityMutation()
  const { request } = details
  const run = async () => {
    try {
      await confirm({ id: request.id }).unwrap()
      toast({ title: t('privacy.requests.details.identity.done') })
    } catch (error) {
      toast({ title: errorText(error, t('privacy.requests.details.identity.failed')), variant: 'destructive' })
    }
  }
  return (
    <DetailCard title={t('privacy.requests.details.identity.title')}>
      {request.identityConfirmedAt ? (
        <p>{t('privacy.requests.details.identity.checked', { date: athensDayTime(request.identityConfirmedAt) })}</p>
      ) : (
        <>
          <p>{t(`privacy.requests.details.identity.help.${request.subjectKind}`, { defaultValue: '' })}</p>
          <p className="text-muted-foreground">{t('privacy.requests.details.identity.notChecked')}</p>
          <Button type="button" disabled={isLoading} onClick={run}>
            {t('privacy.requests.details.identity.button')}
          </Button>
        </>
      )}
    </DetailCard>
  )
}

// AC-14: what matches a customer, counted, and what can't be erased yet and why.
function HoldsCard({ details }: { details: DataRequestDetailsAdminDto }) {
  const { t } = useTranslation()
  // A member or an enabled restaurant is said once, in the Erase card, where it blocks something.
  const blocked = details.blocked.filter((block) => block.reason === 'UNDER_WAY' || block.reason === 'OPEN_CASE')
  if (!details.matches && blocked.length === 0) return null
  const matches = details.matches
  return (
    <DetailCard title={t('privacy.requests.details.matches.title')}>
      {matches ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
          {(['deliveries', 'quotes', 'savedCustomers', 'complaintsAboutThem'] as const).map((key) => (
            <div key={key} className="contents">
              <dt className="text-muted-foreground">{t(`privacy.requests.details.matches.${key}`)}</dt>
              <dd>{matches[key]}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {blocked.length > 0 ? (
        <div>
          <p className="font-medium">{t('privacy.requests.details.blocked.title')}</p>
          <ul className="list-disc pl-5">
            {blocked.map((block) => (
              <li key={block.reason}>
                {t(`privacy.requests.details.blocked.${block.reason}`, {
                  count: block.count,
                  defaultValue: block.reason,
                })}
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground">{t('privacy.requests.details.blocked.later')}</p>
        </div>
      ) : null}
    </DetailCard>
  )
}

// AC-16: made on the admin's click only, since every download is recorded. The file never stays on the server.
function CopyCard({ request }: { request: DataRequestDetailsAdminDto['request'] }) {
  const requestId = request.id
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const { errorText } = useServerText()
  const accessToken = useAppSelector((state) => state.auth.accessToken)
  const [format, setFormat] = useState<DataCopyFormat>('pdf')
  // Starts from the language of the person who gets the file, not the admin's (spec 0078, row 408).
  const [language, setLanguage] = useState<DataCopyLanguage>(request.subjectLanguage ?? 'el')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const download = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const blob = await downloadDataCopy(accessToken || '', { id: requestId, format, language })
      // A proxy's error page passed on as an empty answer is not a copy.
      if (blob.size === 0 || !/pdf|octet-stream/.test(blob.type)) throw new Error('not a copy')
      saveBlob(blob, `data-copy-${requestId}.${format}`)
    } catch (error) {
      setProblem(errorText(error, t('privacy.requests.details.copy.failed')))
    } finally {
      setBusy(false)
      // The download is on the record now.
      dispatch(refreshDataRequests())
    }
  }

  return (
    <DetailCard title={t('privacy.requests.details.copy.title')}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="data-copy-format">{t('privacy.requests.details.copy.format')}</Label>
          <NativeSelect
            id="data-copy-format"
            value={format}
            onChange={(e) => setFormat(e.target.value as DataCopyFormat)}
          >
            <option value="pdf">{t('privacy.requests.details.copy.pdf')}</option>
            <option value="json">{t('privacy.requests.details.copy.json')}</option>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="data-copy-language">{t('privacy.requests.details.copy.language')}</Label>
          <NativeSelect
            id="data-copy-language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as DataCopyLanguage)}
          >
            <option value="el">{t('privacy.requests.details.copy.el')}</option>
            <option value="en">{t('privacy.requests.details.copy.en')}</option>
          </NativeSelect>
        </div>
        <Button type="button" variant="outline" disabled={busy} onClick={download}>
          {t('privacy.requests.details.copy.download')}
        </Button>
      </div>
      <p className="text-muted-foreground">{t('privacy.requests.details.copy.readFirst')}</p>
      {problem ? (
        <p role="alert" className="text-destructive">
          {problem}
        </p>
      ) : null}
    </DetailCard>
  )
}

// AC-17 to AC-19: erasing needs the word typed, in the reader's language. The dialog stays open until the server answers.
function EraseCard({ details }: { details: DataRequestDetailsAdminDto }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { errorText } = useServerText()
  const [erase, { isLoading: busy }] = useEraseDataRequestMutation()
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const { request } = details
  const word = t('privacy.requests.details.erase.word')
  // Focus goes back to the button that opened the dialog when it closes.
  const opener = useRef<HTMLButtonElement>(null)
  const blockedByMembership = details.blocked.some(
    (block) => block.reason === 'MEMBERSHIP_ACTIVE' || block.reason === 'RESTAURANT_ENABLED',
  )

  const run = async () => {
    setProblem(null)
    try {
      const result = await erase({ id: request.id }).unwrap()
      setAsking(false)
      toast({ title: t('privacy.requests.details.erase.done', { erased: result.erased, waiting: result.waiting }) })
    } catch (error) {
      setProblem(errorText(error, t('privacy.requests.details.erase.failed')))
    }
  }

  return (
    <DetailCard title={t('privacy.requests.details.erase.title')}>
      {request.kind !== 'ERASURE' ? (
        <p className="text-muted-foreground">{t('privacy.requests.details.erase.notErasure')}</p>
      ) : (
        <>
          <p>
            {request.subjectErasedAt
              ? t('privacy.requests.details.erase.explainNameGone')
              : t(`privacy.requests.details.erase.explain.${request.subjectKind}`, { defaultValue: '' })}
          </p>
          <Button
            type="button"
            ref={opener}
            variant="destructive"
            disabled={blockedByMembership}
            aria-describedby={blockedByMembership ? 'data-request-erase-blocked' : undefined}
            onClick={() => {
              setTyped('')
              setProblem(null)
              setAsking(true)
            }}
          >
            {t('privacy.requests.details.erase.button')}
          </Button>
          {blockedByMembership ? (
            <p id="data-request-erase-blocked" className="text-muted-foreground">
              {t(
                `privacy.requests.details.blocked.${
                  request.subjectKind === 'RIDER' ? 'MEMBERSHIP_ACTIVE' : 'RESTAURANT_ENABLED'
                }`,
              )}{' '}
              {t('privacy.requests.details.blocked.stillPossible')}
            </p>
          ) : null}
        </>
      )}
      <AlertDialog open={asking} onOpenChange={(open) => !open && !busy && setAsking(false)}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            opener.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t('privacy.requests.details.erase.dialogTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('privacy.requests.details.erase.dialogText')}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="data-request-erase-word">{t('privacy.requests.details.erase.typeWord', { word })}</Label>
            <Input
              id="data-request-erase-word"
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t('common.cancel')}</AlertDialogCancel>
            {/* A plain button, not AlertDialogAction: the dialog stays open until the server answers. */}
            <Button
              type="button"
              variant="destructive"
              disabled={busy || plainWord(typed) !== plainWord(word)}
              onClick={run}
            >
              {t('privacy.requests.details.erase.confirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DetailCard>
  )
}

// AC-20: closing with an outcome, and a reason only for a refusal.
function CloseCard({ details }: { details: DataRequestDetailsAdminDto }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { errorText } = useServerText()
  const [close, { isLoading: busy }] = useCloseDataRequestMutation()
  const [asking, setAsking] = useState(false)
  // Nothing picked in advance (rows 400 and 408): a closed request can't be reopened, so how it ended and why are always
  // the admin's own choice.
  const [outcome, setOutcome] = useState<DataRequestOutcome | ''>('')
  const [reason, setReason] = useState<DataRequestRefusalReason | ''>('')
  const [problem, setProblem] = useState<string | null>(null)
  const { request } = details
  const opener = useRef<HTMLButtonElement>(null)
  // Once who is asking was confirmed, that it could not be confirmed is no reason any more; the server refuses it too.
  const reasons = REFUSALS.filter((value) => value !== 'IDENTITY_NOT_CONFIRMED' || !request.identityConfirmedAt)
  const chosen = reasons.find((value) => value === reason) ?? null

  const run = async () => {
    if (!outcome) return
    setProblem(null)
    try {
      await close({ id: request.id, outcome, refusalReason: outcome === 'REFUSED' ? chosen : null }).unwrap()
      setAsking(false)
      toast({ title: t('privacy.requests.details.close.done') })
    } catch (error) {
      setProblem(errorText(error, t('privacy.requests.details.close.failed')))
    }
  }

  return (
    <DetailCard title={t('privacy.requests.details.close.title')}>
      {request.subjectKind === 'CUSTOMER' ? (
        <p className="text-muted-foreground">{t('privacy.requests.details.close.phoneNote')}</p>
      ) : null}
      <Button
        ref={opener}
        type="button"
        variant="outline"
        onClick={() => {
          setProblem(null)
          setOutcome('')
          setReason('')
          setAsking(true)
        }}
      >
        {t('privacy.requests.details.close.button')}
      </Button>
      <AlertDialog open={asking} onOpenChange={(open) => !open && !busy && setAsking(false)}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            opener.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t('privacy.requests.details.close.dialogTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {request.subjectKind === 'CUSTOMER' ? t('privacy.requests.details.close.phoneNote') : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="data-request-outcome">{t('privacy.requests.details.close.outcome')}</Label>
            <NativeSelect
              id="data-request-outcome"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as DataRequestOutcome)}
            >
              <option value="" disabled>
                {t('privacy.requests.details.close.chooseOutcome')}
              </option>
              {OUTCOMES.map((value) => (
                <option key={value} value={value}>
                  {outcomeText(t, value)}
                </option>
              ))}
            </NativeSelect>
          </div>
          {outcome === 'REFUSED' ? (
            <div className="space-y-2">
              <Label htmlFor="data-request-refusal">{t('privacy.requests.details.close.reason')}</Label>
              <NativeSelect
                id="data-request-refusal"
                value={chosen ?? ''}
                onChange={(e) => setReason(e.target.value as DataRequestRefusalReason)}
              >
                <option value="" disabled>
                  {t('privacy.requests.details.close.chooseReason')}
                </option>
                {reasons.map((value) => (
                  <option key={value} value={value}>
                    {t(`privacy.requests.details.refusal.${value}`)}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : null}
          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t('common.cancel')}</AlertDialogCancel>
            <Button type="button" disabled={busy || !outcome || (outcome === 'REFUSED' && !chosen)} onClick={run}>
              {t('privacy.requests.details.close.confirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DetailCard>
  )
}

// The typed word, in lower case and without accents: «ΔΙΑΓΡΑΦΗ» and «διαγραφη» both match «διαγραφή».
// `normalize('NFD')` splits each accent off its letter, and the pattern then drops the accents.
function plainWord(text: string): string {
  return text
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
}

// An act's numbers: a download as its rows in total, any other act by what it counted.
function countsText(t: TFunction, action: string, counts: Record<string, number>): string {
  if (action === 'DOWNLOADED') {
    const rows = Object.values(counts).reduce((sum, count) => sum + count, 0)
    return t('privacy.requests.details.counts.rows', { count: rows })
  }
  return Object.entries(counts)
    .map(([key, count]) => `${t(`privacy.requests.details.counts.${key}`, { defaultValue: key })}: ${count}`)
    .join(', ')
}

// AC-20: every act on the request, with the admin and the time. Numbers only, as the server keeps them.
function RecordCard({ details }: { details: DataRequestDetailsAdminDto }) {
  const { t } = useTranslation()
  return (
    <DetailCard title={t('privacy.requests.details.history.title')}>
      <Timeline
        spread="days"
        items={details.actions.map((action, index) => ({
          id: `${action.createdAt}-${index}`,
          at: action.createdAt,
          title: t(`privacy.requests.details.history.${action.action}`, { defaultValue: action.action }),
          by: action.admin ? t('privacy.requests.details.history.by', { admin: action.admin }) : null,
          children: action.counts ? <p>{countsText(t, action.action, action.counts)}</p> : null,
        }))}
      />
    </DetailCard>
  )
}
