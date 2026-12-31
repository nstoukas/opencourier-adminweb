import type { ReactElement } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Button } from '@/admin-web-components'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'

// Row 391: a wrong address. The menu stays, and one button leads back.
export function NotFoundPage() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  return (
    <>
      <PageHeader title={t('layout.notFound.title')} description={t('layout.notFound.line')} />
      {/* asChild: the Button's look on the Link itself, so it stays one real link. */}
      <Button asChild className="max-md:min-h-12">
        <Link href={EAdminRoutes.HOME}>{t('auth.toDispatch')}</Link>
      </Button>
    </>
  )
}

// Here and not in pages/404.tsx, which only hands this component on.
NotFoundPage.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>
