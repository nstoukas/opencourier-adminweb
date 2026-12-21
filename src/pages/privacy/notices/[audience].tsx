import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { NoticeEditor } from '@/modules/privacy/notices/NoticeEditor'
import { NextPageWithLayout } from '@/pages/_app'
import { useRouter } from 'next/router'
import { ReactElement } from 'react'

// One privacy notice's editor (spec 0078), at EAdminRoutes.PRIVACY_NOTICE: /privacy/notices/riders and the like.
const PrivacyNoticeRoute: NextPageWithLayout = () => {
  const router = useRouter()
  // Empty on the first render, before Next.js has read the audience from the URL.
  const path = (router.query.audience as string | undefined) ?? ''
  return <NoticeEditor path={path} />
}

PrivacyNoticeRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default PrivacyNoticeRoute
