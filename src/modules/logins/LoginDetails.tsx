import React, { useRef, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Badge, Button, DetailList } from '@/admin-web-components'
import { useGetDashboardLoginChangesQuery, useGetDashboardLoginsQuery } from '@/api/dashboardLoginApi'
import type { DashboardLoginAdminDto, DashboardLoginChangeAdminDto } from '@/backend-admin-sdk'
import { CardActions, DetailCard } from '@/components/details/DetailCard'
import { DetailColumns, DetailPage } from '@/components/details/DetailPage'
import { Timeline } from '@/components/details/Timeline'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useFormat } from '@/i18n/useFormat'
import { ConfirmLoginDialog, LoginPasswordDialog } from './LoginDialogs'
import { loginName } from './LoginsPage'

// Spec 0108 (AC-14 to AC-20, AC-22): one dashboard login, what can be done with it, and what happened to it.
export function LoginDetails({ loginId }: { loginId: string }) {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat formats dates in it.
  const { t } = useTranslation()
  const f = useFormat()
  // The list holds everything about a login, so there is no question for one alone.
  const query = useGetDashboardLoginsQuery()
  const login = query.currentData?.find((one) => one.id === loginId)

  const frame = {
    list: { label: t('logins.title'), href: EAdminRoutes.LOGINS },
    query,
    failed: t('logins.loadFailed'),
  }
  if (!login) {
    return (
      <DetailPage {...frame} title={t('logins.one')}>
        {/* The list came, and this address is in none of its rows. */}
        {query.currentData ? <p>{t('server.error.DASHBOARD_LOGIN_NOT_FOUND')}</p> : null}
      </DetailPage>
    )
  }

  return (
    <DetailPage
      {...frame}
      title={loginName(login)}
      badge={
        login.closedAt ? (
          <Badge variant="secondary">{t('logins.closed')}</Badge>
        ) : (
          <Badge variant="success">{t('logins.open')}</Badge>
        )
      }
      line={login.isMe ? t('logins.you') : undefined}
    >
      <DetailColumns
        main={
          <DetailCard title={t('logins.one')}>
            <DetailList
              items={[
                { label: t('logins.email'), value: login.email, mono: true },
                { label: t('logins.role'), value: t(`logins.roles.${login.role}`) },
                ...(login.closedAt ? [{ label: t('logins.closed'), value: f.dateTime(login.closedAt) }] : []),
              ]}
            />
            {/* key: another login's page starts afresh, with no dialog of the one before. */}
            <LoginActions key={login.id} login={login} />
          </DetailCard>
        }
        side={<LoginChangesCard loginId={login.id} />}
      />
    </DetailPage>
  )
}

type Act = 'role' | 'password' | 'close' | 'reopen'

function LoginActions({ login }: { login: DashboardLoginAdminDto }) {
  const { t } = useTranslation()
  const [act, setAct] = useState<Act | null>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)

  // Nobody changes their own login here, so an open admin always remains (AC-17).
  if (login.isMe) return null
  if (login.alsoRiderOrRestaurant) return <p>{t('server.error.DASHBOARD_LOGIN_MIXED')}</p>

  const dialog = {
    login,
    onClose: () => setAct(null),
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault()
      openerRef.current?.focus()
    },
  }
  const button = (which: Act, label: string) => (
    <Button
      type="button"
      variant="outline"
      onClick={(event) => {
        openerRef.current = event.currentTarget
        setAct(which)
      }}
    >
      {label}
    </Button>
  )

  return (
    <>
      <CardActions>
        {/* First, and one button for both: it keeps the keyboard's place when Close turns into Reopen. */}
        {login.closedAt ? button('reopen', t('logins.reopen.submit')) : button('close', t('logins.close.submit'))}
        {login.closedAt ? null : button('role', t('logins.changeRole.submit'))}
        {login.closedAt ? null : button('password', t('logins.password.submit'))}
      </CardActions>
      {act === 'close' || act === 'role' ? <ConfirmLoginDialog {...dialog} act={act} /> : null}
      {act === 'password' || act === 'reopen' ? <LoginPasswordDialog {...dialog} act={act} /> : null}
    </>
  )
}

// One change in words. A kind this page doesn't know shows as the server named it.
function changeText({ kind, oldRole, newRole }: DashboardLoginChangeAdminDto, t: TFunction): string {
  const role = (value: string | null) => (value ? t(`logins.roles.${value}`) : t('common.dash'))
  switch (kind) {
    case 'CREATED':
      return t('logins.change.CREATED', { role: role(newRole) })
    case 'ROLE_CHANGED':
      return t('logins.change.ROLE_CHANGED', { before: role(oldRole), after: role(newRole) })
    case 'CLOSED':
    case 'REOPENED':
    case 'PASSWORD_SET':
      return t(`logins.change.${kind}`)
    default:
      return kind
  }
}

// AC-20: who did what to this login and when, newest first as the server sends it.
function LoginChangesCard({ loginId }: { loginId: string }) {
  const { t } = useTranslation()
  const query = useGetDashboardLoginChangesQuery({ id: loginId })
  const changes = query.currentData
  return (
    <DetailCard title={t('logins.changes')}>
      {changes === undefined ? (
        query.error !== undefined ? (
          <p role="alert" className="text-destructive">
            {t('logins.changesFailed')}
          </p>
        ) : (
          <p className="text-muted-foreground">{t('common.loading')}</p>
        )
      ) : changes.length === 0 ? (
        <p className="text-muted-foreground">{t('logins.noChanges')}</p>
      ) : (
        <Timeline
          spread="days"
          items={changes.map((change) => ({
            id: `${change.createdAt}-${change.kind}`,
            at: change.createdAt,
            title: changeText(change, t),
            by: t('couriers.account.byWho', { who: change.actorLabel }),
          }))}
        />
      )}
    </DetailCard>
  )
}
