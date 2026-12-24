import React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { useGetMeQuery } from '@/api/authApi'
import type { DashboardRole } from '@/backend-admin-sdk'
import { Button, Skeleton } from '@/admin-web-components'
import { LoadNotice } from '@/components/LoadNotice'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { PageHeader } from '@/components/layouts/PageHeader'
import { mayOpen } from '@/components/layouts/navGroups'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { selectAccessToken } from '@/modules/auth/slices/authSlice'
import { RoleContext } from '@/modules/auth/role'

/**
 * Spec 0108 (AC-23, AC-24): stands around every signed in page. It asks who this is, and draws the page only for someone who
 * may open it, so a refused page never sends its requests. Until the answer comes the menu is empty; the SOS strips stay.
 */
export function RoleGuard({ children }: { children: React.ReactNode }) {
  const accessToken = useSelector(selectAccessToken)
  // Skipped without a token, or signing out would fill the emptied cache again.
  const meQuery = useGetMeQuery(undefined, { skip: !accessToken })
  // The route's pattern ("/couriers/[courierId]"), not the address typed.
  const { pathname } = useRouter()
  // `data` stays when a later refresh fails, so a page never vanishes under someone's hands.
  const me = meQuery.data
  const role: DashboardRole | null = me ? (me.role.includes('ADMIN') ? 'ADMIN' : 'DISPATCHER') : null

  let page: React.ReactNode
  if (role === null) page = <RoleUnknown query={meQuery} />
  else if (mayOpen(role, pathname)) page = children
  else page = <AdminsOnly />
  return <RoleContext.Provider value={role}>{page}</RoleContext.Provider>
}

function RoleUnknown({ query }: { query: React.ComponentProps<typeof LoadNotice>['query'] }) {
  const { t } = useTranslation()
  return (
    <DefaultLayout>
      <LoadNotice query={query} failed={t('auth.meFailed')} />
      {query.error === undefined ? (
        <div role="status" className="space-y-4">
          <span className="sr-only">{t('common.loading')}</span>
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-48" />
        </div>
      ) : null}
    </DefaultLayout>
  )
}

// A 403 signs nobody out: the page says why, with the way back.
function AdminsOnly() {
  const { t } = useTranslation()
  return (
    <DefaultLayout>
      <PageHeader title={t('auth.adminsOnly')} />
      <Button asChild className="max-md:min-h-12">
        <Link href={EAdminRoutes.HOME}>{t('auth.toDispatch')}</Link>
      </Button>
    </DefaultLayout>
  )
}
