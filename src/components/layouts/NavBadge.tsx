import type { ReactNode } from 'react'
import { cn } from '../../ui-shared-utils'

// count: something waits for an answer. warning: something has stopped. unknown: it could not be counted.
type NavBadgeTone = 'count' | 'warning' | 'unknown'

const TONES: Record<NavBadgeTone, string> = {
  // Ink and never red: red in this app means SOS or an error (spec 0098, AC-5).
  count: 'bg-primary text-primary-foreground',
  warning: 'bg-warning text-warning-foreground',
  unknown: 'bg-secondary text-secondary-foreground',
}

/** The small round mark after a menu link's name. `label` says in words what the number or sign means. */
export function NavBadge({ tone, label, children }: { tone: NavBadgeTone; label: string; children: ReactNode }) {
  return (
    // role="img" makes screen readers read the label; on a plain span it is often skipped.
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn('ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-xs font-semibold leading-none tabular-nums', TONES[tone])}
    >
      {children}
    </span>
  )
}
