import type { ReactElement } from 'react'
import type { NextPageWithLayout } from '@/pages/_app'
import { useTranslation } from 'react-i18next'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { PageHeader } from '@/components/layouts/PageHeader'
import { ErasingJobsCard, StoppedJobsAlert } from '@/modules/privacy/ErasingJobsCard'
import { PrivacyNoticesCard } from '@/modules/privacy/notices/PrivacyNoticesCard'

// Spec 0078: what the co-op does with personal data, one section per subject, and first of all a warning when an erasing job has stopped.
const PrivacyPage: NextPageWithLayout = () => {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  return (
    <>
      <PageHeader title={t('privacy.title')} description={t('privacy.description')} />
      <div className="space-y-10">
        <StoppedJobsAlert />
        <PrivacyNoticesCard />
        <ErasingJobsCard />
      </div>
    </>
  )
}

PrivacyPage.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default PrivacyPage
