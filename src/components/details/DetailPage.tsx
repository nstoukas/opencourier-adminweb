import React, { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Breadcrumb, Skeleton } from '@/admin-web-components'
import { LoadNotice, type LoadQuery } from '@/components/LoadNotice'
import { PageHeader } from '@/components/layouts/PageHeader'
import { isNotFound } from '@/api/utils/errorCode'

type Props = {
  // The list the record is in: the way back.
  list: { label: string; href: string; onClick?: () => void }
  query: LoadQuery
  // The record's name; the kind of record ("Courier") while there is none to name.
  title: string
  badge?: React.ReactNode
  line?: React.ReactNode
  actions?: React.ReactNode
  // Stands under the head whatever became of the record: the month's arrows on a restaurant's charges.
  nav?: React.ReactNode
  failed: string
  // Said when the server has no such record; `failed` when left out.
  notFound?: string
  urgent?: boolean
  children?: React.ReactNode
}

// Spec 0100 (AC-1, AC-2, AC-9): the frame of every record page: the way back, the one h1 with its badge, the actions,
// and what stands below: grey boxes, a failure with Try again, or the page itself. Give the children only once there is
// a record, from `currentData`, so another record never shows.
export function DetailPage(props: Props) {
  const { list, query, title, badge, line, actions, nav, failed, notFound, urgent, children } = props
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // Try again goes away once it worked, so the keyboard's place moves here first.
  const box = useRef<HTMLDivElement>(null)
  const answered = query.currentData !== undefined
  const missing = !answered && isNotFound(query.error)

  return (
    <>
      <Breadcrumb steps={[list, { label: title }]} />
      <PageHeader title={title} badge={badge} description={line} action={actions} />
      {nav}
      <div ref={box} tabIndex={-1} className="focus:outline-none">
        <LoadNotice
          query={query}
          failed={missing && notFound ? notFound : failed}
          canRetry={!missing}
          urgent={urgent}
          onRetry={() => box.current?.focus({ preventScroll: true })}
          className={answered ? 'mb-4' : undefined}
        />
        {!answered && query.error === undefined ? (
          <div role="status" className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <span className="sr-only">{t('common.loading')}</span>
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        ) : null}
        {children}
      </div>
    </>
  )
}

// AC-3: the main and the side column, one under the other below 1024 px.
export function DetailColumns({ main, side }: { main: React.ReactNode; side: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <DetailColumn>{main}</DetailColumn>
      <DetailColumn>{side}</DetailColumn>
    </div>
  )
}

export function DetailColumn({ children }: { children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-4">{children}</div>
}
