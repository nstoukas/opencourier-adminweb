import { useRef } from 'react'
import Link from 'next/link'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { ArrowSquareOut } from '@phosphor-icons/react'
import { Button, Skeleton } from '@/admin-web-components'
import { LoadNotice } from '@/components/LoadNotice'
import type { PrivacyNoticeAudienceAdminDto } from '@/backend-admin-sdk'
import { useGetPrivacyNoticesQuery } from '@/api/privacyNoticeApi'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { athensDayTime } from '@/utils/athensMonth'
import { NOTICE_AUDIENCES, NOTICE_PATHS, publicNoticeUrl } from './noticeText'

// Spec 0078 (AC-21, AC-22): the three privacy notices, whether each is approved and by whom, and a way to edit each.
export function PrivacyNoticesCard() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t, i18n } = useTranslation()
  // A fresh answer each time the page opens: saving Instance configuration changes what the markers say.
  const query = useGetPrivacyNoticesQuery(undefined, { refetchOnMountOrArgChange: true })
  const language = i18n.language === 'en' ? 'en' : 'el'

  // Try again goes away once it worked, so the keyboard's place moves to the section.
  const section = useRef<HTMLElement>(null)

  return (
    <section ref={section} tabIndex={-1} aria-labelledby="privacy-notices-title" className="focus:outline-none">
      <h2 id="privacy-notices-title" className="text-lg font-semibold">
        {t('privacy.notices.title')}
      </h2>
      <p className="mb-4 mt-1 max-w-3xl text-sm text-muted-foreground">{t('privacy.notices.description')}</p>
      <LoadNotice
        query={query}
        failed={t('privacy.notices.loadFailed')}
        onRetry={() => section.current?.focus({ preventScroll: true })}
        className={query.currentData ? 'mb-3' : undefined}
      />
      {query.currentData ? (
        <ul className="divide-y border-y">
          {NOTICE_AUDIENCES.map((audience) => {
            const notice = query.currentData?.notices.find((candidate) => candidate.audience === audience)
            const name = t(`privacy.notices.audience.${audience}`)
            return (
              <li key={audience} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{name}</p>
                  {notice ? (
                    <>
                      <p className="text-muted-foreground">{noticeLine(notice, t)}</p>
                      {notice.published && notice.draft ? <p>{t('privacy.notices.pendingChanges')}</p> : null}
                    </>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild variant="ghost" className="max-md:min-h-12">
                    <a href={publicNoticeUrl(audience, language)} target="_blank" rel="noopener noreferrer">
                      <ArrowSquareOut aria-hidden="true" className="mr-2 size-4" />
                      {t('privacy.notices.publicPage')}
                      <span className="sr-only">
                        : {name} ({t('common.newTab')})
                      </span>
                    </a>
                  </Button>
                  <Button asChild variant="outline" className="max-md:min-h-12">
                    <Link href={{ pathname: EAdminRoutes.PRIVACY_NOTICE, query: { audience: NOTICE_PATHS[audience] } }}>
                      {t('common.edit')}
                      <span className="sr-only"> {name}</span>
                    </Link>
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : query.error === undefined ? (
        <div role="status">
          <span className="sr-only">{t('common.loading')}</span>
          <Skeleton className="h-40 w-full" />
        </div>
      ) : null}
    </section>
  )
}

// What readers see now, in one line: which text, since when, approved by whom.
export function noticeLine(notice: PrivacyNoticeAudienceAdminDto, t: TFunction): string {
  const published = notice.published
  if (!published?.approvedAt) return t('privacy.notices.neverApproved')
  const date = athensDayTime(published.approvedAt)
  return published.approvedBy
    ? t('privacy.notices.approved', { date, admin: published.approvedBy })
    : t('privacy.notices.approvedNoAdmin', { date })
}
