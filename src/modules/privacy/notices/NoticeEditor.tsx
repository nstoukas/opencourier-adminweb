import { useRef, useState } from 'react'
import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  useToast,
} from '@/admin-web-components'
import type {
  PrivacyNoticeAudience,
  PrivacyNoticeAudienceAdminDto,
  PrivacyNoticeMarkerAdminDto,
  PrivacyNoticesAdminDto,
} from '@/backend-admin-sdk'
import {
  useApproveNoticeMutation,
  useGetPrivacyNoticesQuery,
  useSaveNoticeDraftMutation,
} from '@/api/privacyNoticeApi'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useServerText } from '@/i18n/useServerText'
import { MARKDOWN_COMPONENTS } from '@/modules/instance-config/PublicPageEditor'
import { athensDayTime } from '@/utils/athensMonth'
import { NoticeStatus } from './PrivacyNoticesCard'
import { audienceOfPath, fillNoticeMarkers, markerProblems } from './noticeText'

type Language = 'el' | 'en'
type Texts = { contentEl: string; contentEn: string }

// Spec 0078 (AC-21 to AC-23): one notice's editor. The admin edits both languages, sees the text as readers will
// (markers filled), saves a draft that readers do not see, and approves it. Every approved version is listed below.
export function NoticeEditor({ path }: { path: string }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const audience = audienceOfPath(path)
  // A fresh answer each time the page opens: saving Instance configuration changes what the markers say.
  const query = useGetPrivacyNoticesQuery(undefined, { refetchOnMountOrArgChange: true, skip: !audience })
  const notice = query.data?.notices.find((candidate) => candidate.audience === audience)
  // The moment this page opened. RTK Query shows its cached answer at once while the fresh one is on its way, and the
  // boxes are filled only once (a refresh never overwrites what the admin typed). So the editor waits for an answer
  // received after this moment, or it could start from text a colleague has since replaced (review of slice 4).
  const [openedAt] = useState(() => Date.now())
  const fresh = (query.fulfilledTimeStamp ?? 0) >= openedAt

  return (
    <div className="space-y-6">
      <Link href={EAdminRoutes.PRIVACY} className="text-sm underline-offset-4 hover:underline">
        {t('privacy.notices.back')}
      </Link>
      {!audience && path ? (
        <p role="alert" className="text-sm text-destructive">
          {t('privacy.notices.noSuchNotice')}
        </p>
      ) : !notice || !query.data || !fresh ? (
        query.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText(query.error, t('privacy.notices.loadFailed'))}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        )
      ) : (
        // `key`: a new React component for each notice, so moving from one to another starts with its own text.
        <EditorBody key={notice.audience} notice={notice} markers={query.data.markers} refetch={query.refetch} />
      )}
    </div>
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
  refetch,
}: {
  notice: PrivacyNoticeAudienceAdminDto
  markers: PrivacyNoticeMarkerAdminDto[]
  // RTK Query's refetch: `.unwrap()` waits for the new answer (or throws its error).
  refetch: () => { unwrap: () => Promise<PrivacyNoticesAdminDto> }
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
  const [draft, setDraft] = useState(() => (notice.draft ? { id: notice.draft.id, updatedAt: notice.draft.updatedAt } : null))
  // The approved version this page's text started from (null: none yet). It goes with every save, so the server can
  // refuse a new draft built on text a colleague has approved over since this page read it (409).
  const [basedOn, setBasedOn] = useState<string | null>(() => notice.published?.id ?? null)
  // Where focus goes after an approval: the status line, which now says the notice is approved.
  const statusCard = useRef<HTMLDivElement>(null)
  const [previewLanguage, setPreviewLanguage] = useState<Language>('el')
  const [problem, setProblem] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [approving, setApproving] = useState(false)
  const approveButton = useRef<HTMLButtonElement>(null)

  const dirty = texts.contentEl !== savedTexts.contentEl || texts.contentEn !== savedTexts.contentEn
  const problems = markerProblems([texts.contentEl, texts.contentEn], markers)

  const save = async () => {
    setProblem(null)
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
      latest = (await refetch().unwrap()).notices.find((candidate) => candidate.audience === notice.audience)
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
  }

  const set = (key: keyof Texts, value: string) => setTexts((current) => ({ ...current, [key]: value }))

  return (
    <>
      <PageHeader title={t(`privacy.notices.editorTitle.${notice.audience}`)} />
      <Card ref={statusCard} tabIndex={-1} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <CardContent className="space-y-1 pt-6">
          <NoticeStatus notice={notice} />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <LanguageBox
          id="notice-el"
          label={t('privacy.notices.contentOf', { language: t('privacy.notices.greek') })}
          lang="el"
          value={texts.contentEl}
          disabled={saving}
          onChange={(value) => set('contentEl', value)}
        />
        <LanguageBox
          id="notice-en"
          label={t('privacy.notices.contentOf', { language: t('privacy.notices.english') })}
          lang="en"
          value={texts.contentEn}
          disabled={saving}
          onChange={(value) => set('contentEn', value)}
        />
      </div>

      {problems.unknown.length > 0 || problems.empty.length > 0 ? (
        <div className="space-y-1 rounded-md border border-warning p-4 text-sm" role="status">
          {problems.unknown.map((name) => (
            <p key={`unknown-${name}`}>{t('privacy.notices.unknownMarker', { marker: `{{${name}}}` })}</p>
          ))}
          {problems.empty.map((name) => (
            <p key={`empty-${name}`}>{t('privacy.notices.emptyMarker', { marker: `{{${name}}}` })}</p>
          ))}
          {problems.empty.length > 0 ? (
            <Link href={`${EAdminRoutes.INSTANCE_CONFIGURATION}#privacy`} className="underline underline-offset-2">
              {t('privacy.notices.fillDetails')}
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={save} disabled={saving || !dirty}>
          {saving ? t('common.saving') : t('privacy.notices.saveDraft')}
        </Button>
        <Button
          ref={approveButton}
          type="button"
          variant="outline"
          onClick={() => setApproving(true)}
          disabled={saving || dirty || !draft}
        >
          {t('privacy.notices.approve')}
        </Button>
        <span className="text-sm text-muted-foreground" aria-live="polite">
          {dirty ? t('privacy.notices.unsaved') : !draft ? t('privacy.notices.nothingToApprove') : null}
        </span>
      </div>
      {problem ? (
        <div role="alert" className="space-y-2 text-sm text-destructive">
          <p>{problem}</p>
          {conflict ? (
            <Button type="button" variant="outline" size="sm" onClick={loadLatest}>
              {t('privacy.notices.loadLatest')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Preview
          texts={texts}
          markers={markers}
          language={previewLanguage}
          onLanguage={setPreviewLanguage}
        />
        <MarkersCard markers={markers} />
      </div>

      <VersionsCard notice={notice} />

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
            // Approve is disabled now (no draft), so focus goes to the status line instead of falling to the page.
            requestAnimationFrame(() => statusCard.current?.focus())
          }}
          onConflict={(message) => {
            // Someone else saved or approved meanwhile: the same way forward as a refused save.
            setApproving(false)
            setProblem(message)
            setConflict(true)
          }}
          onClose={() => {
            setApproving(false)
            requestAnimationFrame(() => approveButton.current?.focus())
          }}
        />
      ) : null}
    </>
  )
}

function LanguageBox({
  id,
  label,
  lang,
  value,
  disabled,
  onChange,
}: {
  id: string
  label: string
  lang: Language
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="rounded-lg border border-border bg-muted p-6">
      <Label htmlFor={id} className="mb-2 block">
        {label}
      </Label>
      <textarea
        id={id}
        lang={lang}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-[32rem] w-full resize-y rounded-md border border-input bg-background px-4 py-3 font-mono text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <p className="mt-2 text-xs text-muted-foreground">{t('settings.publicPageEditor.hint')}</p>
    </div>
  )
}

// The notice as a reader will see it, in either language, with every marker filled.
function Preview({
  texts,
  markers,
  language,
  onLanguage,
}: {
  texts: Texts
  markers: PrivacyNoticeMarkerAdminDto[]
  language: Language
  onLanguage: (language: Language) => void
}) {
  const { t } = useTranslation()
  const text = fillNoticeMarkers(language === 'el' ? texts.contentEl : texts.contentEn, markers, language)
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2 space-y-0">
        <h2 className="text-lg font-semibold">{t('privacy.notices.preview')}</h2>
        <div className="flex gap-2" role="group" aria-label={t('privacy.notices.previewLanguage')}>
          {(['el', 'en'] as const).map((choice) => (
            <Button
              key={choice}
              type="button"
              size="sm"
              variant={choice === language ? 'default' : 'outline'}
              aria-pressed={choice === language}
              onClick={() => onLanguage(choice)}
            >
              {t(choice === 'el' ? 'privacy.notices.greek' : 'privacy.notices.english')}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <div lang={language} className="prose prose-sm max-h-[40rem] max-w-none overflow-y-auto rounded-md border border-border bg-background p-4">
          {text.trim() ? (
            <ReactMarkdown components={MARKDOWN_COMPONENTS}>{text}</ReactMarkdown>
          ) : (
            <p className="text-muted-foreground">{t('settings.publicPageEditor.empty')}</p>
          )}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{t('privacy.notices.previewNote')}</p>
      </CardContent>
    </Card>
  )
}

// Every marker a notice may hold and what it says now, so the admin knows what to write and what readers will see.
function MarkersCard({ markers }: { markers: PrivacyNoticeMarkerAdminDto[] }) {
  const { t } = useTranslation()
  return (
    <Card>
      <CardHeader className="space-y-1">
        <h2 className="text-lg font-semibold">{t('privacy.notices.markersTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('privacy.notices.markersHelp')}</p>
      </CardHeader>
      <CardContent>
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
        <Link
          href={`${EAdminRoutes.INSTANCE_CONFIGURATION}#privacy`}
          className="mt-4 inline-block text-sm underline underline-offset-2"
        >
          {t('privacy.notices.changeValues')}
        </Link>
      </CardContent>
    </Card>
  )
}

// AC-22: every approved version, with its date and who approved it. Its text opens in place.
function VersionsCard({ notice }: { notice: PrivacyNoticeAudienceAdminDto }) {
  const { t } = useTranslation()
  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold">{t('privacy.notices.versions')}</h2>
      </CardHeader>
      <CardContent>
        {notice.versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('privacy.notices.noVersions')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {notice.versions.map((version, index) => (
              <li key={version.id} className="rounded-lg border border-border px-4 py-3 text-sm">
                <details>
                  <summary className="cursor-pointer">
                    {version.approvedAt
                      ? version.approvedBy
                        ? t('privacy.notices.version', {
                            date: athensDayTime(version.approvedAt),
                            admin: version.approvedBy,
                          })
                        : t('privacy.notices.versionNoAdmin', { date: athensDayTime(version.approvedAt) })
                      : null}
                    {index === 0 ? ` · ${t('privacy.notices.current')}` : null}
                    {version.showAgain ? ` · ${t('privacy.notices.shownAgain')}` : null}
                  </summary>
                  <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <pre lang="el" className="whitespace-pre-wrap font-mono text-xs">
                      {version.contentEl}
                    </pre>
                    <pre lang="en" className="whitespace-pre-wrap font-mono text-xs">
                      {version.contentEn}
                    </pre>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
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
}: {
  audience: PrivacyNoticeAudience
  draft: { id: string; updatedAt: string }
  firstApproval: boolean
  onDone: () => void
  // A 409: the draft changed or was approved by someone else since this page read it.
  onConflict: (message: string) => void
  onClose: () => void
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('privacy.notices.approveTitle')}</DialogTitle>
          <DialogDescription>{t('privacy.notices.approveBody')}</DialogDescription>
        </DialogHeader>
        {shownOnScreen && firstApproval ? (
          <p className="text-sm">{t('privacy.notices.firstApprovalShown')}</p>
        ) : null}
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
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        <DialogFooter>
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
