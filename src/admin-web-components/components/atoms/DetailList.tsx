import * as React from 'react'

import { cn } from '../../../ui-shared-utils'

// One fact to show: the label a person reads, its value, and whether the value is an ID,
// key or coordinate that reads better in a fixed width font.
export interface DetailListItem {
  label: string
  // `React.ReactNode` is "anything React can render": text, a number, an element, or nothing.
  value?: React.ReactNode
  /** Set on IDs, keys and coordinates. */
  mono?: boolean
}

export interface DetailListProps {
  items: DetailListItem[]
  className?: string
}

// null, undefined and '' all mean "nothing to show", which reads as an em dash.
function isEmpty(value: React.ReactNode) {
  return value == null || value === ''
}

/**
 * Label and value pairs for the facts of one delivery, restaurant or courier
 * (design-system-new, DetailList in components.css). Labels muted, values in ink, always side
 * by side: the label takes 11rem, or 40% of a narrow card, and wraps (spec 0100, AC-5). An empty value shows an
 * em dash, never "N/A" or "null".
 */
function DetailList({ items, className }: DetailListProps) {
  return (
    <dl
      className={cn(
        // `min()` takes the smaller of the two, so the label never crowds out the value.
        'grid grid-cols-[min(11rem,40%)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm',
        className,
      )}
    >
      {items.map(({ label, value, mono }) => (
        // A Fragment groups the <dt> and <dd> without adding a wrapper element, which a
        // <dl> grid needs so each pair lands in its own two cells.
        <React.Fragment key={label}>
          <dt className="min-w-0 break-words text-muted-foreground">{label}</dt>
          <dd
            className={cn(
              // Row 235: `whitespace-pre-line` keeps the line breaks a note was written with (the restaurant's note is
              // typed in a box that takes Enter); runs of spaces still fold into one, as in any other text.
              'min-w-0 whitespace-pre-line break-words text-foreground',
              mono && 'font-mono',
              isEmpty(value) && 'text-muted-foreground',
            )}
          >
            {isEmpty(value) ? '—' : value}
          </dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

export { DetailList }
