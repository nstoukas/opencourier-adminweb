import React from 'react'
import { cn } from '@/ui-shared-utils'
import { useFormat } from '@/i18n/useFormat'

export type TimelineItem = {
  id: string
  at: Date | string
  title: React.ReactNode
  // Who did it, muted under the title.
  by?: React.ReactNode
  // Anything more, under that.
  children?: React.ReactNode
  // `failed` only colours the dot: the words must say it too.
  tone?: 'done' | 'failed'
  testId?: string
}

const DOT = { done: 'bg-success', failed: 'bg-destructive' }

/**
 * Spec 0100 (AC-6): what happened to one record, a dot and a line per event. An ordered list, so a screen reader
 * hears how many there are. `spread="hours"` (a delivery) shows the time at each event and the day where it changes;
 * `spread="days"` (an account) shows day and time at each.
 */
export function Timeline({ items, spread }: { items: TimelineItem[]; spread: 'hours' | 'days' }) {
  // Days and times in the reader's language, on Athens time.
  const f = useFormat()
  return (
    <ol>
      {items.map((item, index) => {
        const day = f.date(item.at)
        const before = items[index - 1]
        const newDay = spread === 'hours' && (!before || f.date(before.at) !== day)
        return (
          <li key={item.id} data-testid={item.testId}>
            {newDay ? <p className="mb-2 text-xs font-medium text-muted-foreground">{day}</p> : null}
            <div className="flex gap-3">
              <time
                dateTime={new Date(item.at).toISOString()}
                className={cn(
                  'shrink-0 tabular-nums text-muted-foreground',
                  spread === 'days' ? 'w-20 text-xs leading-5' : 'w-11',
                )}
              >
                {spread === 'days' ? <span className="block">{day}</span> : null}
                {spread === 'days' ? ' ' : null}
                {f.time(item.at)}
              </time>
              <div aria-hidden="true" className="flex flex-col items-center">
                <span
                  className={cn(
                    'mt-1.5 size-2 shrink-0 rounded-full',
                    item.tone ? DOT[item.tone] : 'bg-muted-foreground',
                  )}
                />
                {index < items.length - 1 ? <span className="mt-1 w-px flex-1 bg-border-strong" /> : null}
              </div>
              <div className={cn('min-w-0 flex-1 space-y-1 break-words', index < items.length - 1 && 'pb-4')}>
                <div className="font-medium">{item.title}</div>
                {item.by ? <div className="text-muted-foreground">{item.by}</div> : null}
                {item.children}
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
