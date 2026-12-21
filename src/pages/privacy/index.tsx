import type { NextPage } from 'next'
import { useTranslation } from 'react-i18next'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { PageHeader } from '@/components/layouts/PageHeader'
import { ErasingJobsCard } from '@/modules/privacy/ErasingJobsCard'
import { PrivacyNoticesCard } from '@/modules/privacy/notices/PrivacyNoticesCard'

// Spec 0078: what the co-op does with personal data, one card per subject.
const PrivacyPage: NextPage = () => {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  return (
    <DefaultLayout>
      <PageHeader title={t('privacy.title')} description={t('privacy.description')} />
      <div className="flex flex-col gap-6">
        <PrivacyNoticesCard />
        <ErasingJobsCard />
      </div>
    </DefaultLayout>
  )
}

export default PrivacyPage
