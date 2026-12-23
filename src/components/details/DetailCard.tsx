import React from 'react'
import { Card } from '@/admin-web-components'
import { cn } from '@/ui-shared-utils'

// `Omit<..., 'title'>`: every ordinary attribute of a <div> (a test id, an aria label), but `title` is our own.
type Props = Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> & {
  title: React.ReactNode
  // One small button or link at the right of the title.
  action?: React.ReactNode
}

// Spec 0100: one card of a record page, its heading an h2 under the page's h1.
export function DetailCard({ title, action, className, children, ...rest }: Props) {
  return (
    <Card className={cn('min-w-0 p-5', className)} {...rest}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h2 className="min-w-0 break-words text-base font-semibold">{title}</h2>
        {action}
      </div>
      {/* 48 px buttons on a phone. A radio, a tick box and a switch are buttons too, but they carry a role. */}
      <div className="space-y-4 text-sm max-md:[&_button:not([role])]:min-h-12">{children}</div>
    </Card>
  )
}

// The buttons of a card in a wrapping row.
export function CardActions({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 empty:hidden">{children}</div>
}
