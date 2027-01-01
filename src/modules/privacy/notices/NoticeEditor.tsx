import React, { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Info, Warning } from '@phosphor-icons/react'
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useToast,
} from '@/admin-web-components'
import type {
  PrivacyNoticeAudience,
  PrivacyNoticeAudienceAdminDto,
  PrivacyNoticeMarkerAdminDto,
  PrivacyNoticesAdminDto,
} from '@/backend-admin-sdk'
import { useApproveNoticeMutation, useGetPrivacyNoticesQuery, useSaveNoticeDraftMutation } from '@/api/privacyNoticeApi'
import type { LoadQuery } from '@/components/LoadNotice'
import { DetailCard } from '@/components/details/DetailCard'
import { DetailColumns, DetailPage } from '@/components/details/DetailPage'
import { Timeline } from '@/components/details/Timeline'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useServerText } from '@/i18n/useServerText'
import { noticeLine } from './PrivacyNoticesCard'
import { audienceOfPath, fillNoticeMarkers, markerProblems } from './noticeText'

// Loaded after the editor is on screen, so the boxes do not wait for the markdown library (row 442).
const MarkdownPreview = dynamic(() => import('@/components/MarkdownPreview'), {
  loading: () => <Skeleton className="h-40 w-full" />,
})

type Language = 'el' | 'en'
type Texts = { contentEl: string; contentEn: string }

const LANGUAGES: Language[] = ['el', 'en']
const LANGUAGE_NAMES = { el: 'privacy.notices.greek', en: 'privacy.notices.english' } as const
const CONTENT_KEYS = { el: 'contentEl', en: 'contentEn' } as const

const OFF = 'aria-disabled:cursor-default aria-disabled:opacity-50'

// Spec 0078 (AC-21 to AC-23), in the look of spec 0104: one notice's editor. The admin edits both languages, sees the
// text as readers will (markers filled), saves a draft that readers do not see, and approves it.
export function NoticeEditor({ path }: { path: string }) {
  const audience = audienceOfPath(path)
  // A fresh answer each time the page opens: saving Instance configuration changes what the markers say.
  const query = useGetPrivacyNoticesQuery(undefined, { refetchOnMountOrArgChange: true, skip: !audience })
  // The moment this page opened. RTK Query shows its cached answer at once while the fresh one is on its way, and the
  // boxes are filled only once (a refresh never overwrites what the admin typed). So the editor waits for an answer
  // received after this moment, or it could start from text a colleague has since replaced (review of slice 4).
  const [openedAt] = useState(() => Date.now())
  const data = (query.fulfilledTimeStamp ?? 0) >= openedAt ? query.currentData : undefined
  const notice = data?.notices.find((candidate) => candidate.audience === audience)

  // The values of the markers are changed in another tab, so they are asked for again when this one comes back.
  const pageVisible = usePageVisible()
  const wasHidden = useRef(false)
  const { refetch } = query
  useEffect(() => {
    if (!pageVisible) wasHidden.current = true
    else if (wasHidden.current && audience) {
      wasHidden.current = false
      void refetch()
    }
  }, [pageVisible, audience, refetch])

  // Try again goes away with the page that said the load failed, so the keyboard's place moves to this box.
  const box = useRef<HTMLDivElement>(null)
  const hadFailed = useRef(false)
  useEffect(() => {
    if (!notice) hadFailed.current ||= query.error !== undefined
    else if (hadFailed.current) {
      hadFailed.current = false
      box.current?.focus({ preventScroll: true })
    }
  }, [notice, query.error])

  return (
    <div ref={box} tabIndex={-1} className="focus:outline-none">
      {notice && data ? (
        // `key`: a new React component for each notice, so moving from one to another starts with its own text.
        <EditorBody key={notice.audience} notice={notice} markers={data.markers} query={query} />
      ) : (
        <NoticeFrame
          audience={audience}
          // An address that names no notice is answered here, as if the server had said "not found".
          query={!audience && path ? NO_SUCH_NOTICE : { ...query, currentData: undefined }}
        />
      )}
    </div>
  )
}

const NO_SUCH_NOTICE: LoadQuery = { error: { statusCode: 404 }, isFetching: false, refetch: () => undefined }

// The head and the load states every notice's page has (spec 0104, AC-6).
function NoticeFrame({
  audience,
  query,
  ...rest
}: {
  audience: PrivacyNoticeAudience | null
  query: LoadQuery
  line?: string
  actions?: React.ReactNode
  children?: React.ReactNode
}) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  return (
    <DetailPage
      list={{ label: t('privacy.title'), href: EAdminRoutes.PRIVACY }}
      query={query}
      title={t(audience ? `privacy.notices.editorTitle.${audience}` : 'privacy.notices.oneNotice')}
      failed={t('privacy.notices.loadFailed')}
      notFound={t('privacy.notices.noSuchNotice')}
      {...rest}
    />
  )
}

// The text the editor starts from: the draft if there is one, else what readers see now.
function startingTexts(notice: PrivacyNoticeAudienceAdminDto): Texts {
  const source = notice.draft ?? notice.published
  return { contentEl: source?.contentEl ?? '', contentEn: source?.contentEn ?? '' }
}

function EditorBody({
  notice,
  markers,
  query,
}: {
  notice: PrivacyNoticeAudienceAdminDto
  markers: PrivacyNoticeMarkerAdminDto[]
  // `Omit` leaves one field out, `&` adds one: the frame's query, with RTK Query's own refetch, whose `.unwrap()` waits for the answer.
  query: Omit<LoadQuery, 'refetch'> & { refetch: () => { unwrap: () => Promise<PrivacyNoticesAdminDto> } }
}) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { errorText } = useServerText()
  const [saveDraft, { isLoading: saving }] = useSaveNoticeDraftMutation()
  // The boxes hold the admin's own text; a refreshed answer from the server never overwrites it (only "Load the
  // latest" does), so nothing typed is lost when the page reads the notices again.
  const [texts, setTexts] = useState<Texts>(() => startingTexts(notice))
  // The text as last saved or loaded, to tell whether there are unsaved changes.
  const [savedTexts, setSavedTexts] = useState<Texts>(() => startingTexts(notice))
  // The draft this page is editing: its id and `updatedAt` go back with a save or an approval, so a change made by
  // someone else meanwhile is refused instead of overwritten. Null when there is no draft yet.
  const [draft, setDraft] = useState(() =>
    notice.draft ? { id: notice.draft.id, updatedAt: notice.draft.updatedAt } : null,
  )
  // The approved version this page's text started from (null: none yet). It goes with every save, so the server can
  // refuse a new draft built on text a colleague has approved over since this page read it (409).
  const [basedOn, setBasedOn] = useState<string | null>(() => notice.published?.id ?? null)
  // Where focus goes after an approval: the versions, whose first now says that readers see it.
  const versions = useRef<HTMLDivElement>(null)
  // Where it goes when an approval is refused because the notice changed meanwhile.
  const problemBox = useRef<HTMLDivElement>(null)
  // The language of the text box and the preview, both turned by the same tabs.
  const [language, setLanguage] = useState<Language>('el')
  const [problem, setProblem] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [approving, setApproving] = useState(false)
  const approveButton = useRef<HTMLButtonElement>(null)
  // Which of the three takes the keyboard's place when the approve dialog has closed.
  const afterApproving = useRef<React.RefObject<HTMLElement>>(approveButton)

  const dirty = texts.contentEl !== savedTexts.contentEl || texts.contentEn !== savedTexts.contentEn
  const problems = {
    el: problemsOf(texts.contentEl, 'el', markers, t),
    en: problemsOf(texts.contentEn, 'en', markers, t),
  }
  const hasProblems = problems.el.words.length + problems.en.words.length > 0
  const canSave = dirty && !saving
  // The server refuses a blank text or a wrong marker, so it is not offered here either.
  const canApprove = !saving && !dirty && draft !== null && !hasProblems

  const openApproving = () => {
    afterApproving.current = approveButton
    setApproving(true)
  }

  const save = async () => {
    if (!canSave) return
    setProblem(null)
    setConflict(false)
    try {
      const saved = await saveDraft({
        audience: notice.audience,
        input: { ...texts, basedOnVersionId: basedOn, ...(draft ? { updatedAt: draft.updatedAt } : {}) },
      }).unwrap()
      setDraft({ id: saved.id, updatedAt: saved.updatedAt })
      setSavedTexts({ contentEl: saved.contentEl, contentEn: saved.contentEn })
      toast({ description: t(notice.published ? 'privacy.notices.savedPrivate' : 'privacy.notices.savedDraft') })
    } catch (error) {
      setProblem(errorText(error, t('privacy.notices.saveFailed')))
      // The SDK's ApiError carries the HTTP status as `statusCode` (as every other 409 check in adminweb reads it).
      setConflict((error as { statusCode?: number } | null)?.statusCode === 409)
    }
  }

  // After a 409: start again from what the server holds now. The admin's own text is dropped; the button says so.
  const loadLatest = async () => {
    let latest: PrivacyNoticeAudienceAdminDto | undefined
    try {
      latest = (await query.refetch().unwrap()).notices.find((candidate) => candidate.audience === notice.audience)
    } catch (error) {
      setProblem(errorText(error, t('privacy.notices.loadFailed')))
      return
    }
    if (!latest) return
    setTexts(startingTexts(latest))
    setSavedTexts(startingTexts(latest))
    setDraft(latest.draft ? { id: latest.draft.id, updatedAt: latest.draft.updatedAt } : null)
    setBasedOn(latest.published?.id ?? null)
    setProblem(null)
    setConflict(false)
    // The button that was pressed has gone with its message.
    document.getElementById(`notice-${language}`)?.focus()
  }

  const set = (key: keyof Texts, value: string) => setTexts((current) => ({ ...current, [key]: value }))

  return (
    <NoticeFrame
      audience={notice.audience}
      query={query}
      line={noticeLine(notice, t)}
      actions={
        // aria-disabled, not disabled: a button that turns off under the keyboard keeps the keyboard's place.
        <>
          <Button type="button" variant="outline" className={OFF} aria-disabled={!canSave} onClick={() => void save()}>
            {saving ? t('common.saving') : t('privacy.notices.saveDraft')}
          </Button>
          <Button
            ref={approveButton}
            type="button"
            className={OFF}
            aria-disabled={!canApprove}
            onClick={() => canApprove && openApproving()}
          >
            {t('privacy.notices.approve')}
          </Button>
        </>
      }
    >
      <div className="mb-4 space-y-3 empty:hidden">
        {notice.published && notice.draft ? (
          <Alert variant="info" role="note">
            <Info aria-hidden="true" className="size-4" />
            <AlertDescription>{t('privacy.notices.pendingChanges')}</AlertDescription>
          </Alert>
        ) : null}
        {/* Always on the page, so a screen reader hears its words change. */}
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {dirty ? t('privacy.notices.unsaved') : !draft ? t('privacy.notices.nothingToApprove') : null}
        </p>
        {hasProblems ? <TextProblems problems={problems} shown={language} /> : null}
        {problem ? (
          <Alert ref={problemBox} tabIndex={-1} variant="destructive" className="focus:outline-none">
            <AlertDescription className="space-y-3">
              <p>{problem}</p>
              {conflict ? (
                <Button type="button" variant="outline" className="h-auto max-md:min-h-12" onClick={loadLatest}>
                  {t('privacy.notices.loadLatest')}
                </Button>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
      </div>

      <DetailColumns
        main={
          <>
            <Tabs
              value={language}
              onValueChange={(next) => setLanguage(next as Language)}
              panels={LANGUAGES.map((choice) => (
                <TabsContent key={choice} value={choice} tabIndex={-1} className="mt-4 focus:outline-none">
                  <LanguageBox
                    id={`notice-${choice}`}
                    label={t('privacy.notices.contentOf', { language: t(LANGUAGE_NAMES[choice]) })}
                    lang={choice}
                    value={texts[CONTENT_KEYS[choice]]}
                    readOnly={saving}
                    onChange={(value) => set(CONTENT_KEYS[choice], value)}
                  />
                </TabsContent>
              ))}
            >
              <TabsList>
                {LANGUAGES.map((choice) => (
                  <TabsTrigger key={choice} value={choice} className="max-md:h-12">
                    {t(LANGUAGE_NAMES[choice])}
                    {choice !== language && problems[choice].words.length > 0 ? (
                      <>
                        <Warning aria-hidden="true" className="ml-2 size-4" />
                        <span className="sr-only">, {t('privacy.notices.tabProblem')}</span>
                      </>
                    ) : null}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <MarkersCard markers={markers} />
          </>
        }
        side={
          <>
            <Preview text={fillNoticeMarkers(texts[CONTENT_KEYS[language]], markers, language)} language={language} />
            <div
              ref={versions}
              tabIndex={-1}
              role="group"
              aria-label={t('privacy.notices.versions')}
              className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <VersionsCard notice={notice} />
            </div>
          </>
        }
      />

      {approving && draft ? (
        <ApproveNoticeDialog
          audience={notice.audience}
          draft={draft}
          firstApproval={!notice.published}
          onDone={() => {
            // The draft just approved is now what readers see, so it is what the next draft starts from.
            setBasedOn(draft.id)
            setDraft(null)
            setApproving(false)
            // Approve is off now (no draft), so focus goes to what the approval changed.
            afterApproving.current = versions
          }}
          onConflict={(message) => {
            // Someone else saved or approved meanwhile: the same way forward as a refused save.
            setApproving(false)
            setProblem(message)
            setConflict(true)
            afterApproving.current = problemBox
          }}
          onClose={() => setApproving(false)}
          onClosed={() => afterApproving.current.current?.focus()}
        />
      ) : null}
    </NoticeFrame>
  )
}

// What approval would refuse in one language's text, in words, and whether a setting without a value is among it.
type Problems = { words: string[]; blank: boolean; emptyValue: boolean }

function problemsOf(text: string, language: Language, markers: PrivacyNoticeMarkerAdminDto[], t: TFunction): Problems {
  if (text.trim() === '') {
    return {
      words: [t('privacy.notices.blankText', { language: t(LANGUAGE_NAMES[language]) })],
      blank: true,
      emptyValue: false,
    }
  }
  const { unknown, empty } = markerProblems([text], markers)
  return {
    words: [
      ...unknown.map((name) => t('privacy.notices.unknownMarker', { marker: `{{${name}}}` })),
      ...empty.map((name) => t('privacy.notices.emptyMarker', { marker: `{{${name}}}` })),
    ],
    blank: false,
    emptyValue: empty.length > 0,
  }
}

// Said while the admin writes (spec 0104, AC-9), once each. What is only in the text of the other tab names its language.
function TextProblems({ problems, shown }: { problems: Record<Language, Problems>; shown: Language }) {
  const { t } = useTranslation()
  const other = shown === 'el' ? 'en' : 'el'
  const elsewhere = problems[other].words.filter((words) => !problems[shown].words.includes(words))
  return (
    <Alert variant="warning" role="status">
      <Warning aria-hidden="true" className="size-4" />
      <AlertDescription className="space-y-1">
        {problems[shown].words.map((words) => (
          <p key={words}>{words}</p>
        ))}
        {elsewhere.map((words) => (
          <p key={words}>
            {
              // The sentence about a blank text names its language already.
              problems[other].blank
                ? words
                : t('privacy.notices.problemIn', { problem: words, language: t(LANGUAGE_NAMES[other]) })
            }
          </p>
        ))}
        {problems.el.emptyValue || problems.en.emptyValue ? (
          <SettingsLink className="underline underline-offset-2">{t('privacy.notices.fillDetails')}</SettingsLink>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}

// A new tab, so the text being written is not lost.
const SettingsLink = React.forwardRef<HTMLAnchorElement, { className?: string; children: React.ReactNode }>(
  // forwardRef hands on the ref that a <Button asChild> gives its child.
  function SettingsLink({ children, ...rest }, ref) {
    const { t } = useTranslation()
    return (
      <Link ref={ref} href={`${EAdminRoutes.INSTANCE_CONFIGURATION}#privacy`} target="_blank" {...rest}>
        {children}
        <span className="sr-only"> ({t('common.newTab')})</span>
      </Link>
    )
  },
)

function LanguageBox({
  id,
  label,
  lang,
  value,
  readOnly,
  onChange,
}: {
  id: string
  label: string
  lang: Language
  value: string
  readOnly: boolean
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div>
      <Label htmlFor={id} className="mb-2 block">
        {label}
      </Label>
      <Textarea
        id={id}
        lang={lang}
        value={value}
        readOnly={readOnly}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.value)}
        className="h-[32rem] resize-y px-4 py-3 font-mono"
      />
      <p id={`${id}-hint`} className="mt-2 text-xs text-muted-foreground">
        {t('privacy.notices.previewNote')}
      </p>
    </div>
  )
}

// The notice as a reader will see it, with every marker filled.
function Preview({ text, language }: { text: string; language: Language }) {
  const { t } = useTranslation()
  return (
    <DetailCard title={t('privacy.notices.preview')}>
      <div
        lang={language}
        className="prose prose-sm [&>:first-child]:mt-0 max-h-[40rem] max-w-none overflow-y-auto break-words"
      >
        {text.trim() ? (
          <MarkdownPreview text={text} />
        ) : (
          <p className="text-muted-foreground">{t('settings.publicPageEditor.empty')}</p>
        )}
      </div>
    </DetailCard>
  )
}

// Every marker a notice may hold and what it says now, so the admin knows what to write and what readers will see.
function MarkersCard({ markers }: { markers: PrivacyNoticeMarkerAdminDto[] }) {
  const { t } = useTranslation()
  return (
    <DetailCard title={t('privacy.notices.markersTitle')}>
      <p className="text-muted-foreground">{t('privacy.notices.markersHelp')}</p>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
        {markers.map((marker) => (
          <div key={marker.name} className="contents">
            <dt className="font-mono">{`{{${marker.name}}}`}</dt>
            <dd className={marker.en === '' ? 'text-destructive' : 'text-muted-foreground'}>
              {marker.en === '' ? (
                t('privacy.notices.markerEmpty')
              ) : marker.el === marker.en ? (
                // The co-op's details read the same in both languages.
                marker.en
              ) : (
                <>
                  <span lang="el">{marker.el}</span> · <span lang="en">{marker.en}</span>
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <Button asChild variant="outline" className="h-auto min-h-9 whitespace-normal max-md:min-h-12">
        <SettingsLink>{t('privacy.notices.changeValues')}</SettingsLink>
      </Button>
    </DetailCard>
  )
}

// AC-22: every approved version, with its date and who approved it. Its text opens in place.
function VersionsCard({ notice }: { notice: PrivacyNoticeAudienceAdminDto }) {
  const { t } = useTranslation()
  if (notice.versions.length === 0) {
    return (
      <DetailCard title={t('privacy.notices.versions')}>
        <p className="text-muted-foreground">{t('privacy.notices.noVersions')}</p>
      </DetailCard>
    )
  }
  return (
    <DetailCard title={t('privacy.notices.versions')}>
      <Timeline
        spread="days"
        // flatMap with an empty list leaves an item out: a version always has its date, but its type does not say so.
        items={notice.versions.flatMap((version, index) =>
          version.approvedAt
            ? [
                {
                  id: version.id,
                  at: version.approvedAt,
                  title: t(index === 0 ? 'privacy.notices.current' : 'privacy.notices.earlier'),
                  by: [version.approvedBy, version.showAgain ? t('privacy.notices.shownAgain') : null]
                    .filter(Boolean)
                    .join(' · '),
                  children: (
                    <details>
                      <summary className="cursor-pointer underline underline-offset-2 max-md:py-3.5">
                        {t('privacy.notices.showText')}
                      </summary>
                      <div className="mt-3 space-y-4">
                        <pre lang="el" className="whitespace-pre-wrap break-words font-mono text-xs">
                          {version.contentEl}
                        </pre>
                        <pre lang="en" className="whitespace-pre-wrap break-words border-t pt-4 font-mono text-xs">
                          {version.contentEn}
                        </pre>
                      </div>
                    </details>
                  ),
                },
              ]
            : [],
        )}
      />
    </DetailCard>
  )
}

// AC-22, AC-24: approving publishes the draft. Riders and restaurants are shown a notice once after its first approval,
// and again only when the admin ticks "Show this to everyone again"; customers are never shown one on its own.
function ApproveNoticeDialog({
  audience,
  draft,
  firstApproval,
  onDone,
  onConflict,
  onClose,
  onClosed,
}: {
  audience: PrivacyNoticeAudience
  draft: { id: string; updatedAt: string }
  firstApproval: boolean
  onDone: () => void
  // A 409: the draft changed or was approved by someone else since this page read it.
  onConflict: (message: string) => void
  onClose: () => void
  // The dialog has gone, and Radix would now give the keyboard's place back itself.
  onClosed: () => void
}) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { errorText } = useServerText()
  const [approve, { isLoading }] = useApproveNoticeMutation()
  const [showAgain, setShowAgain] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const shownOnScreen = audience !== 'CUSTOMER'

  const run = async () => {
    setProblem(null)
    try {
      await approve({ audience, input: { draftId: draft.id, updatedAt: draft.updatedAt, showAgain } }).unwrap()
      toast({ description: t('privacy.notices.approvedToast') })
      onDone()
    } catch (error) {
      const message = errorText(error, t('privacy.notices.approveFailed'))
      if ((error as { statusCode?: number } | null)?.statusCode === 409) onConflict(message)
      else setProblem(message)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (!open && !isLoading ? onClose() : undefined)}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onClosed()
        }}
        className="max-md:[&_[data-slot=foot]_button]:min-h-12"
      >
        <DialogHeader>
          <DialogTitle>{t('privacy.notices.approveTitle')}</DialogTitle>
          <DialogDescription>{t('privacy.notices.approveBody')}</DialogDescription>
        </DialogHeader>
        {shownOnScreen && firstApproval ? <p className="text-sm">{t('privacy.notices.firstApprovalShown')}</p> : null}
        {shownOnScreen && !firstApproval ? (
          <div className="flex items-start gap-2">
            <Checkbox
              id="notice-show-again"
              checked={showAgain}
              onCheckedChange={(checked) => setShowAgain(checked === true)}
              aria-describedby="notice-show-again-help"
            />
            <div>
              <label htmlFor="notice-show-again" className="text-sm font-medium">
                {t('privacy.notices.showAgain')}
              </label>
              <p id="notice-show-again-help" className="text-sm text-muted-foreground">
                {t('privacy.notices.showAgainHelp')}
              </p>
            </div>
          </div>
        ) : null}
        {problem ? (
          <Alert variant="destructive">
            <AlertDescription>{problem}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter data-slot="foot">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={run} disabled={isLoading}>
            {isLoading ? t('privacy.notices.approving') : t('privacy.notices.approve')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
