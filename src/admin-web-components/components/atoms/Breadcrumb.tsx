import * as React from 'react'
import Link from 'next/link'
// useTranslation gives t, which looks a key up in the reader's language.
import { useTranslation } from 'react-i18next'

import { cn } from '../../../ui-shared-utils'

// shadcn's Breadcrumb, trimmed: where this page sits ("Deliveries › Delivery 4822"). Plain markup,
// no Radix. Each earlier step is a link; the last is the current page (aria-current="page").
export type BreadcrumbStep = { label: string; href?: string; onClick?: () => void }

export function Breadcrumb({ steps, className }: { steps: BreadcrumbStep[]; className?: string }) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('components.breadcrumb.label')} className={cn('mb-2 text-sm text-muted-foreground', className)}>
      <ol className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
        {steps.map((step, index) => {
          const last = index === steps.length - 1
          return (
            <li key={`${step.label}-${index}`} className="flex items-center gap-1.5">
              {last ? (
                <span aria-current="page" className="text-foreground">
                  {step.label}
                </span>
              ) : (
                <Link
                  href={step.href ?? '#'}
                  onClick={(event) => {
                    // A ctrl, cmd, shift or middle click opens a new tab as the browser normally does.
                    const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey
                    if (step.onClick && plainClick) {
                      event.preventDefault()
                      step.onClick()
                    }
                  }}
                  className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  {step.label}
                </Link>
              )}
              {!last && <span aria-hidden="true">›</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
