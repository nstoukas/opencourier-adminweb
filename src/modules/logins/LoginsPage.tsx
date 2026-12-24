import React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { Plus } from '@phosphor-icons/react'
import { Badge, Button, DataTable, type DataTableColumn } from '@/admin-web-components'
import { useGetDashboardLoginsQuery } from '@/api/dashboardLoginApi'
import type { DashboardLoginAdminDto } from '@/backend-admin-sdk'
import { PageHeader } from '@/components/layouts/PageHeader'
import { ListBody } from '@/components/lists/ListBody'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'

// The name set for a login, or what the records show while it has none.
export const loginName = (login: DashboardLoginAdminDto): string => login.displayName?.trim() || login.label

// Spec 0108: everyone who can sign in to this dashboard, open logins first, as the server orders them. Admins only.
export function LoginsPage() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const router = useRouter()
  const query = useGetDashboardLoginsQuery()
  const logins = query.currentData ?? []
  const open = (login: DashboardLoginAdminDto) =>
    void router.push({ pathname: EAdminRoutes.LOGIN_DETAILS, query: { loginId: login.id } })

  const columns: DataTableColumn<DashboardLoginAdminDto>[] = [
    {
      id: 'name',
      head: t('logins.name'),
      cell: (login) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{loginName(login)}</span>
          {login.closedAt ? <Badge variant="secondary">{t('logins.closed')}</Badge> : null}
          {login.isMe ? <span className="text-xs text-muted-foreground">{t('logins.you')}</span> : null}
        </div>
      ),
    },
    {
      id: 'email',
      head: t('logins.email'),
      isEmpty: (login) => !login.email,
      cell: (login) => <span className="break-all font-mono">{login.email ?? t('common.dash')}</span>,
    },
    { id: 'role', head: t('logins.role'), cell: (login) => t(`logins.roles.${login.role}`) },
    {
      id: 'action',
      head: t('logins.action'),
      actions: true,
      // The row itself opens the login; this is the keyboard's way.
      cell: (login) => (
        <Button type="button" variant="outline" size="sm" onClick={() => open(login)}>
          {t('common.open')}
        </Button>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title={t('logins.title')}
        description={t('logins.description')}
        action={
          <Button asChild>
            <Link href={EAdminRoutes.LOGIN_NEW}>
              <Plus aria-hidden="true" className="mr-2 h-4 w-4" />
              {t('logins.add.title')}
            </Link>
          </Button>
        }
      />
      <ListBody
        query={query}
        label={t('logins.title')}
        isEmpty={logins.length === 0}
        empty={t('logins.empty')}
        failed={t('logins.loadFailed')}
      >
        <DataTable
          label={t('logins.title')}
          columns={columns}
          data={logins}
          rowKey={(login) => login.id}
          onRowClick={open}
        />
      </ListBody>
    </>
  )
}
