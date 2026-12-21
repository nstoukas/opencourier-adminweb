import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, Skeleton } from '@/admin-web-components'
import type { PrivacyNoticeAudienceAdminDto } from '@/backend-admin-sdk'
import { useGetPrivacyNoticesQuery } from '@/api/privacyNoticeApi'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useServerText } from '@/i18n/useServerText'
import { athensDayTime } from '@/utils/athensMonth'
import { NOTICE_AUDIENCES, NOTICE_PATHS, publicNoticeUrl } from './noticeText'

// Spec 0078 (AC-21, AC-22): the three privacy notices, whether each is approved and by whom, and a way to edit each.
export function PrivacyNoticesCard() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t, i18n } = useTranslation()
  const { errorText } = useServerText()
  // A fresh answer each time the page opens: saving Instance configuration changes what the markers say.
  const query = useGetPrivacyNoticesQuery(undefined, { refetchOnMountOrArgChange: true })
  const language = i18n.language === 'en' ? 'en' : 'el'

  return (
    <section aria-labelledby="privacy-notices-title">
      <Card>
        <CardHeader className="space-y-1">
          <h2 id="privacy-notices-title" className="text-2xl font-semibold">
            {t('privacy.notices.title')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('privacy.notices.description')}</p>
        </CardHeader>
        <CardContent>
          {query.data ? (
            <ul className="flex flex-col gap-2">
              {NOTICE_AUDIENCES.map((audience) => {
                const notice = query.data?.notices.find((candidate) => candidate.audience === audience)
                return (
                  <li
                    key={audience}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border px-4 py-3"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{t(`privacy.notices.audience.${audience}`)}</p>
                      {notice ? <NoticeStatus notice={notice} /> : null}
                    </div>
                    <div className="flex items-center gap-4">
                      <a
                        href={publicNoticeUrl(audience, language)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm underline underline-offset-2"
                      >
                        {t('privacy.notices.publicPage')}
                        <span className="sr-only">: {t(`privacy.notices.audience.${audience}`)}</span>
                      </a>
                      <Link
                        href={{ pathname: EAdminRoutes.PRIVACY_NOTICE, query: { audience: NOTICE_PATHS[audience] } }}
                        className="text-sm font-medium underline underline-offset-2"
                      >
                        {t('common.edit')}
                        <span className="sr-only"> {t(`privacy.notices.audience.${audience}`)}</span>
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : query.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {errorText(query.error, t('privacy.notices.loadFailed'))}
            </p>
          ) : (
            <div role="status" aria-label={t('common.loading')}>
              <Skeleton className="h-32 w-full" />
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

// One line on what readers see now, and one more when changes wait for approval.
export function NoticeStatus({ notice }: { notice: PrivacyNoticeAudienceAdminDto }) {
  const { t } = useTranslation()
  const published = notice.published
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {!published?.approvedAt
          ? t('privacy.notices.neverApproved')
          : published.approvedBy
            ? t('privacy.notices.approved', { date: athensDayTime(published.approvedAt), admin: published.approvedBy })
            : t('privacy.notices.approvedNoAdmin', { date: athensDayTime(published.approvedAt) })}
      </p>
      {published && notice.draft ? (
        <p className="text-sm font-medium">{t('privacy.notices.pendingChanges')}</p>
      ) : null}
    </>
  )
}
